const DEFAULT_ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }]
const RETRY_MS = 3000

export function computeProximityGain(distance, sameRoom, mutedOrBlocked = false) {
  if (!sameRoom || mutedOrBlocked || !Number.isFinite(distance) || distance >= 30) return 0
  if (distance <= 5) return 1
  if (distance <= 15) return 1 - ((distance - 5) / 10) * 0.65
  return 0.35 * (1 - (distance - 15) / 15)
}

export function createVoice({ sendSignal, onStateChange, onPeerState } = {}) {
  let audioCtx = null
  let localStream = null
  let analyser = null
  let localSource = null
  let vadTimer = null
  let vadData = null
  let lastSpeechAt = 0

  let enabled = false
  let muted = false
  let speaking = false
  let ptt = false
  let pttHeld = false
  let error = null
  let selfId = null
  let iceServers = DEFAULT_ICE_SERVERS
  let lastRemotes = null
  let retryTimer = null

  // Browsers keep audio suspended until the user interacts. Listeners never
  // press the mic button, so any first interaction must unlock playback.
  if (typeof window !== 'undefined') {
    const unlock = () => {
      if (!audioCtx) return
      ensureAudioContext()
      if (audioCtx.state === 'running') {
        for (const type of ['pointerdown', 'keydown', 'touchstart']) window.removeEventListener(type, unlock, true)
      }
    }
    for (const type of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(type, unlock, true)
  }

  function setIceServers(next) {
    if (Array.isArray(next) && next.length) iceServers = next
  }

  const peers = new Map()
  const debugGains = new Map()

  function effectiveMuted() {
    if (!enabled) return true
    return ptt ? !pttHeld : muted
  }

  // Summary of the peer links, for the on-screen status badge.
  let lastFailure = -Infinity
  function linkSummary() {
    let connected = 0
    let connecting = 0
    let relayed = false
    for (const peer of peers.values()) {
      if (peer.state === 'connected') {
        connected++
        if (peer.relayed) relayed = true
      } else if (peer.state !== 'failed' && peer.state !== 'closed') {
        connecting++
      }
    }
    const failed = !connected && performance.now() - lastFailure < 8000
    return { connected, connecting, relayed, failed }
  }

  function detectRelay(peer) {
    peer.pc
      .getStats()
      .then((report) => {
        let pair = null
        report.forEach((item) => {
          if (item.type === 'transport' && item.selectedCandidatePairId) pair = report.get(item.selectedCandidatePairId)
        })
        if (!pair) report.forEach((item) => { if (item.type === 'candidate-pair' && item.nominated && item.state === 'succeeded') pair = item })
        if (!pair) return
        const local = report.get(pair.localCandidateId)
        const remote = report.get(pair.remoteCandidateId)
        const relayed = local?.candidateType === 'relay' || remote?.candidateType === 'relay'
        if (relayed !== peer.relayed) {
          peer.relayed = relayed
          emitState()
        }
      })
      .catch(() => {})
  }

  function snapshotState() {
    return {
      link: linkSummary(),
      enabled,
      muted: effectiveMuted(),
      speaking: enabled && !effectiveMuted() && speaking,
      ptt,
      pttHeld,
      error,
    }
  }

  function emitState() {
    onStateChange?.(snapshotState())
  }

  function ensureAudioContext() {
    if (!audioCtx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (Ctx) audioCtx = new Ctx()
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx
  }

  function applyTrackEnabled() {
    if (!localStream) return
    const active = enabled && !effectiveMuted()
    for (const track of localStream.getAudioTracks()) {
      track.enabled = active
    }
    if (!active && speaking) {
      speaking = false
    }
  }

  function startVad() {
    stopVad()
    if (!analyser) return
    vadData = new Uint8Array(analyser.fftSize)
    vadTimer = setInterval(() => {
      if (!enabled || effectiveMuted() || !analyser) {
        if (speaking) {
          speaking = false
          emitState()
        }
        return
      }
      analyser.getByteTimeDomainData(vadData)
      let sum = 0
      for (let i = 0; i < vadData.length; i++) {
        const v = (vadData[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / vadData.length)
      const now = performance.now()
      let nextSpeaking = speaking
      if (rms > 0.02) {
        lastSpeechAt = now
        nextSpeaking = true
      } else if (speaking && now - lastSpeechAt > 300) {
        nextSpeaking = false
      }
      if (nextSpeaking !== speaking) {
        speaking = nextSpeaking
        emitState()
      }
    }, 80)
  }

  function stopVad() {
    if (vadTimer) {
      clearInterval(vadTimer)
      vadTimer = null
    }
    vadData = null
    speaking = false
  }

  function closePeer(peerId) {
    const peer = peers.get(peerId)
    if (!peer) return
    peers.delete(peerId)
    try {
      peer.source?.disconnect()
      peer.gainNode?.disconnect()
    } catch {}
    if (peer.audioEl) {
      try {
        peer.audioEl.pause()
        peer.audioEl.srcObject = null
      } catch {}
    }
    try {
      peer.pc.onicecandidate = null
      peer.pc.ontrack = null
      peer.pc.onconnectionstatechange = null
      peer.pc.close()
    } catch {}
    onPeerState?.(peerId, { connected: false })
    emitState()
  }

  function attachRemoteStream(peer, stream) {
    if (!stream || peer.remoteStream === stream) return
    peer.remoteStream = stream

    // Keep a muted HTMLAudioElement attached so Chromium pulls WebRTC audio into AudioContext.
    if (typeof Audio !== 'undefined') {
      try {
        const audioEl = peer.audioEl || new Audio()
        audioEl.srcObject = stream
        audioEl.muted = true
        audioEl.autoplay = true
        audioEl.playsInline = true
        audioEl.play().catch(() => {})
        peer.audioEl = audioEl
      } catch {}
    }

    const ctx = ensureAudioContext()
    if (ctx) {
      try {
        peer.source?.disconnect()
        peer.gainNode?.disconnect()
        const source = ctx.createMediaStreamSource(stream)
        const gainNode = ctx.createGain()
        gainNode.gain.value = debugGains.get(peer.id) ?? 0
        source.connect(gainNode)
        gainNode.connect(ctx.destination)
        peer.source = source
        peer.gainNode = gainNode
      } catch {}
    }
  }

  function getOrCreatePeer(peerId) {
    let peer = peers.get(peerId)
    if (peer) return peer
    if (typeof RTCPeerConnection === 'undefined') return null

    const pc = new RTCPeerConnection({ iceServers })
    peer = {
      id: peerId,
      pc,
      polite: selfId != null ? String(selfId) > String(peerId) : true,
      makingOffer: false,
      pendingCandidates: [],
      remoteStream: null,
      source: null,
      gainNode: null,
      audioEl: null,
      sender: null,
      state: 'new',
      relayed: false,
    }
    peers.set(peerId, peer)

    // Every connection is two-way from the start. Players without a microphone
    // simply have nothing in their sender, so they can still listen, and a
    // microphone switched on later is attached without renegotiating.
    const track = localStream?.getAudioTracks()[0] || null
    const transceiver = pc.addTransceiver(track || 'audio', { direction: 'sendrecv' })
    peer.sender = transceiver.sender

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendSignal?.(peerId, { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate })
      }
    }

    pc.ontrack = (e) => {
      const stream = e.streams?.[0] || new MediaStream([e.track])
      attachRemoteStream(peer, stream)
    }

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      peer.state = state
      onPeerState?.(peerId, { connected: state === 'connected', state })
      if (state === 'connected') detectRelay(peer)
      if (state === 'failed') {
        console.warn('[voice] connection to', peerId, 'failed; retrying')
        lastFailure = performance.now()
        setTimeout(emitState, 8100)
        closePeer(peerId)
        scheduleRetry()
      }
    }

    return peer
  }

  function scheduleRetry() {
    if (retryTimer || !selfId) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (lastRemotes) syncPeers(selfId, lastRemotes)
    }, RETRY_MS)
  }

  async function initiateOffer(peer) {
    if (!peer || peer.makingOffer) return
    try {
      peer.makingOffer = true
      const offer = await peer.pc.createOffer()
      if (peer.pc.signalingState !== 'stable') return
      await peer.pc.setLocalDescription(offer)
      sendSignal?.(peer.id, { description: peer.pc.localDescription.toJSON() })
    } catch (err) {
      console.warn('[voice] offer failed', err)
    } finally {
      peer.makingOffer = false
    }
  }

  async function handleSignal(fromId, signal) {
    if (!fromId || !signal || typeof signal !== 'object') return
    const peer = getOrCreatePeer(fromId)
    if (!peer) return

    try {
      if (signal.description) {
        const desc = signal.description
        const offerCollision = desc.type === 'offer' && (peer.makingOffer || peer.pc.signalingState !== 'stable')
        if (offerCollision && !peer.polite) return

        await peer.pc.setRemoteDescription(new RTCSessionDescription(desc))
        while (peer.pendingCandidates.length) {
          const cand = peer.pendingCandidates.shift()
          await peer.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {})
        }
        if (desc.type === 'offer') {
          const answer = await peer.pc.createAnswer()
          await peer.pc.setLocalDescription(answer)
          sendSignal?.(fromId, { description: peer.pc.localDescription.toJSON() })
        }
      } else if (signal.candidate) {
        if (peer.pc.remoteDescription) {
          await peer.pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {})
        } else {
          peer.pendingCandidates.push(signal.candidate)
        }
      }
    } catch (err) {
      console.warn('[voice] signal error', err)
    }
  }

  async function enable() {
    if (enabled) return true
    error = null

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      error = 'Microphone unavailable in this browser.'
      emitState()
      return false
    }
    if (typeof RTCPeerConnection === 'undefined') {
      error = 'WebRTC voice is not supported here.'
      emitState()
      return false
    }

    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      const name = err?.name || ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        error = 'Microphone permission denied.'
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        error = 'No microphone detected.'
      } else {
        error = 'Could not access microphone.'
      }
      enabled = false
      emitState()
      return false
    }

    const ctx = ensureAudioContext()
    if (ctx) {
      try {
        localSource = ctx.createMediaStreamSource(localStream)
        analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        localSource.connect(analyser)
      } catch {}
    }

    enabled = true
    error = null
    const micTrack = localStream.getAudioTracks()[0]
    for (const peer of peers.values()) peer.sender?.replaceTrack(micTrack).catch(() => {})
    applyTrackEnabled()
    startVad()
    emitState()
    return true
  }

  function disable() {
    stopVad()
    // Stop sending but keep the connections so this player can still listen.
    for (const peer of peers.values()) peer.sender?.replaceTrack(null).catch(() => {})
    try {
      localSource?.disconnect()
    } catch {}
    localSource = null
    analyser = null
    if (localStream) {
      for (const track of localStream.getAudioTracks()) {
        try {
          track.stop()
        } catch {}
      }
      localStream = null
    }
    enabled = false
    pttHeld = false
    error = null
    emitState()
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted)
    applyTrackEnabled()
    emitState()
  }

  function setPushToTalk(nextPtt) {
    ptt = Boolean(nextPtt)
    if (!ptt) pttHeld = false
    applyTrackEnabled()
    emitState()
  }

  function setPttHeld(held) {
    const next = Boolean(held)
    if (pttHeld === next) return
    pttHeld = next
    applyTrackEnabled()
    emitState()
  }

  function syncPeers(localSelfId, remotePlayersMap) {
    if (localSelfId != null) selfId = localSelfId
    lastRemotes = remotePlayersMap
    if (!selfId) {
      for (const peerId of Array.from(peers.keys())) {
        closePeer(peerId)
      }
      return
    }

    const activeVoicePeers = new Set()
    if (remotePlayersMap) {
      for (const [id, remote] of remotePlayersMap.entries()) {
        if (id === selfId) continue
        const ready = remote?.voice ? Boolean(remote.voice.voiceReady) : remote?.voiceReady !== false
        // Connect when either side has a microphone on. A listener with no
        // microphone only needs a link to players who are transmitting.
        if (!enabled && !ready) continue
        activeVoicePeers.add(id)
        if (!peers.has(id)) {
          const peer = getOrCreatePeer(id)
          if (peer && String(selfId) < String(id)) {
            initiateOffer(peer)
          }
        }
      }
    }

    for (const peerId of Array.from(peers.keys())) {
      if (!activeVoicePeers.has(peerId)) {
        closePeer(peerId)
      }
    }
  }

  function updateProximity(localPos, localRoom, remotePlayersMap, isBlockedOrMutedFn) {
    if (!remotePlayersMap) return
    const activeIds = new Set()
    for (const [id, remote] of remotePlayersMap.entries()) {
      activeIds.add(id)
      const rx = remote.pos?.x ?? remote.x ?? 0
      const ry = remote.pos?.y ?? remote.y ?? 0
      const rz = remote.pos?.z ?? remote.z ?? 0
      const dist = Math.hypot(rx - localPos.x, ry - localPos.y, rz - localPos.z)
      const sameRoom = (remote.room ?? -1) === localRoom
      const mutedOrBlocked = Boolean(isBlockedOrMutedFn?.(id))
      const gain = computeProximityGain(dist, sameRoom, mutedOrBlocked)
      debugGains.set(id, gain)

      const peer = peers.get(id)
      if (peer?.gainNode && audioCtx) {
        peer.gainNode.gain.setTargetAtTime(gain, audioCtx.currentTime, 0.06)
      }
    }
    for (const id of Array.from(debugGains.keys())) {
      if (!activeIds.has(id)) debugGains.delete(id)
    }
  }

  function getPeerDebugGain(id) {
    return debugGains.get(id) ?? 0
  }

  return {
    enable,
    disable,
    setMuted,
    setPushToTalk,
    setPttHeld,
    syncPeers,
    handleSignal,
    setIceServers,
    updateProximity,
    getPeerDebugGain,
    getState: snapshotState,
  }
}
