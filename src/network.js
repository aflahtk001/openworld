import { io } from 'socket.io-client'

const SESSION_KEY = 'lanterns-session-id-v1'
const MOVE_INTERVAL_MS = 50
const ACK_TIMEOUT_MS = 6000

function getOrCreateSessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY)
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'tab_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    sessionStorage.setItem(SESSION_KEY, created)
    return created
  } catch {
    return 'tab_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  }
}

function normalizeMoveState(s) {
  const out = {
    x: typeof s.x === 'number' && Number.isFinite(s.x) ? s.x : 0,
    y: typeof s.y === 'number' && Number.isFinite(s.y) ? s.y : 0,
    z: typeof s.z === 'number' && Number.isFinite(s.z) ? s.z : 0,
    rotY: typeof s.rotY === 'number' && Number.isFinite(s.rotY) ? s.rotY : 0,
    speed: typeof s.speed === 'number' && Number.isFinite(s.speed) ? s.speed : 0,
    air: Boolean(s.air),
    swimming: Boolean(s.swimming),
    room: Number.isInteger(s.room) ? s.room : -1,
  }
  if (s.boatId !== undefined) {
    out.boatId = Number.isInteger(s.boatId) ? s.boatId : null
  }
  if (s.seat !== undefined) {
    out.seat = Number.isInteger(s.seat) ? s.seat : -1
  }
  return out
}

export function createNetwork({
  onWelcome,
  onFirework,
  onPlayerJoin,
  onPlayerMove,
  onPlayerLeave,
  onPlayerAvatar,
  onPlayerEmote,
  onVoiceState,
  onVoiceSignal,
  onBoatState,
  onBoatMoved,
  onHorseState,
  onWorldFestival,
  onWorldEvent,
  onChat,
  onStatus,
} = {}) {
  const isFile = typeof window !== 'undefined' && window.location?.protocol === 'file:'
  const sessionId = getOrCreateSessionId()

  let status = isFile ? 'offline' : 'disconnected'
  let joinedName = null
  let joinedAvatar = null
  let joinedProgress = null
  let stateGetter = null
  let hasJoinedOnce = false
  let joined = false
  let selfId = null
  let joinInFlight = false
  let lastSent = null
  let lastSentAt = 0
  let pendingMove = null
  let moveTimer = null
  let lastBoatSentAt = 0
  let pendingBoatMove = null
  let boatMoveTimer = null

  function setStatus(next) {
    if (status === next) return
    status = next
    onStatus?.(status)
  }

  function clearMoveTimer() {
    if (moveTimer) {
      clearTimeout(moveTimer)
      moveTimer = null
    }
    pendingMove = null
  }

  function clearBoatMoveTimer() {
    if (boatMoveTimer) {
      clearTimeout(boatMoveTimer)
      boatMoveTimer = null
    }
    pendingBoatMove = null
  }

  function readState() {
    try {
      const state = typeof stateGetter === 'function' ? stateGetter() : null
      return state && typeof state === 'object' ? normalizeMoveState(state) : undefined
    } catch {
      return undefined
    }
  }

  const socket = isFile
    ? null
    : io({
        autoConnect: false,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
      })

  function emitWithAck(event, payload, fallbackError) {
    return new Promise((resolve) => {
      if (!socket) {
        resolve({ ok: false, error: 'Offline mode (local file).' })
        return
      }
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        resolve({ ok: false, error: 'Request timed out.' })
      }, ACK_TIMEOUT_MS)

      socket.emit(event, payload, (res) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (res && res.ok) {
          resolve(res)
        } else {
          resolve({ ok: false, error: res?.error || fallbackError })
        }
      })
    })
  }

  let clockBase = Date.now() - performance.now()
  let bestLatency = Infinity
  let supportsFireworks = false
  let supportsHorses = false
  function calibrate(start, stamp) {
    const end = performance.now()
    if (Number.isFinite(stamp) && end - start <= bestLatency) {
      bestLatency = end - start
      clockBase = stamp - (start + end) / 2
    }
  }
  function sampleClock() {
    if (!supportsFireworks || !socket?.connected) return
    const start = performance.now()
    socket.timeout(3000).emit('firework:clock', (error, stamp) => {
      if (!error) calibrate(start, stamp)
    })
  }
  async function emitJoin(name, avatar, progress) {
    const start = performance.now()
    const res = await emitWithAck(
      'player:join',
      {
        name,
        sessionId,
        state: readState(),
        avatar: avatar ?? undefined,
        found: Array.isArray(progress?.found) ? progress.found : undefined,
        visited: Array.isArray(progress?.visited) ? progress.visited : undefined,
      },
      'Unable to join server.',
    )
    if (!res.ok) return res
    // A server with fireworks always returns a snapshot, even when no batches are active.
    supportsFireworks = Array.isArray(res.fireworks)
    supportsHorses = Array.isArray(res.horses)
    bestLatency = Infinity
    calibrate(start, res.serverTime)
    sampleClock()
    setTimeout(sampleClock, 400)
    onFirework?.({ snapshot: supportsFireworks ? res.fireworks : [], self: res.id })
    return {
      ok: true,
      id: res.id,
      iceServers: Array.isArray(res.iceServers) ? res.iceServers : null,
      players: Array.isArray(res.players) ? res.players : [],
      boats: Array.isArray(res.boats) ? res.boats : [],
      horses: Array.isArray(res.horses) ? res.horses : [],
      festival: res.festival ?? null,
      worldEvent: res.worldEvent ?? null,
      profile: res.profile ?? null,
    }
  }

  if (socket) {
    socket.on('firework:update', (change) => onFirework?.(change))
    setInterval(() => {
      if (joined) {
        bestLatency = Math.min(250, bestLatency + 10)
        sampleClock()
      }
    }, 20000)
    socket.on('connect', async () => {
      setStatus('connected')
      if (hasJoinedOnce && joinedName && !joinInFlight) {
        const res = await emitJoin(joinedName, joinedAvatar, joinedProgress)
        if (res.ok) {
          joined = true
          selfId = res.id
          lastSent = null
          onWelcome?.({
            id: res.id,
            iceServers: res.iceServers,
            players: res.players,
            boats: res.boats,
            horses: res.horses,
            festival: res.festival,
            worldEvent: res.worldEvent,
            profile: res.profile,
            reconnected: true,
          })
        }
      }
    })

    socket.on('disconnect', (reason) => {
      joined = false
      clearMoveTimer()
      clearBoatMoveTimer()
      if (reason === 'io client disconnect') {
        setStatus('disconnected')
      } else if (socket.active) {
        setStatus('reconnecting')
      } else {
        setStatus('disconnected')
      }
    })

    socket.on('connect_error', () => {
      if (hasJoinedOnce) setStatus('reconnecting')
    })

    socket.io.on('reconnect_attempt', () => {
      if (hasJoinedOnce) setStatus('reconnecting')
    })

    socket.io.on('reconnect_failed', () => {
      setStatus('offline')
    })

    socket.on('player:joined', (player) => onPlayerJoin?.(player))
    socket.on('player:moved', (state) => onPlayerMove?.(state))
    socket.on('player:left', (info) => onPlayerLeave?.(info))
    socket.on('player:avatar', (data) => onPlayerAvatar?.(data))
    socket.on('player:emote', (data) => onPlayerEmote?.(data))
    socket.on('voice:state', (data) => onVoiceState?.(data))
    socket.on('voice:signal', (data) => onVoiceSignal?.(data))
    socket.on('boat:state', (boat) => onBoatState?.(boat))
    socket.on('boat:moved', (data) => onBoatMoved?.(data))
    socket.on('horse:state', (horse) => onHorseState?.(horse))
    socket.on('world:festival', (data) => onWorldFestival?.(data))
    socket.on('world:event', (data) => onWorldEvent?.(data))
    socket.on('chat:message', (msg) => onChat?.(msg))
  }

  async function join(name, getStateFn, avatar = null, progress = null) {
    if (isFile || !socket) {
      setStatus('offline')
      return { ok: false, error: 'Offline mode (local file).' }
    }

    joinedName = name
    joinedAvatar = avatar ?? joinedAvatar
    joinedProgress = progress ?? joinedProgress
    stateGetter = getStateFn
    joinInFlight = true

    try {
      if (!socket.connected) {
        setStatus('connecting')
        const connected = await new Promise((resolve) => {
          let settled = false
          const cleanup = () => {
            clearTimeout(timer)
            socket.off('connect', onConn)
            socket.off('connect_error', onErr)
          }
          const onConn = () => {
            if (settled) return
            settled = true
            cleanup()
            resolve(true)
          }
          const onErr = () => {
            if (settled) return
            settled = true
            cleanup()
            resolve(false)
          }
          const timer = setTimeout(() => {
            if (settled) return
            settled = true
            cleanup()
            resolve(false)
          }, ACK_TIMEOUT_MS)

          socket.on('connect', onConn)
          socket.on('connect_error', onErr)
          socket.connect()
        })

        if (!connected) {
          socket.disconnect()
          setStatus('disconnected')
          if (!hasJoinedOnce) joinedName = null
          return { ok: false, error: 'Unable to reach server.' }
        }
      }

      const res = await emitJoin(name, joinedAvatar, joinedProgress)
      if (res.ok) {
        hasJoinedOnce = true
        joined = true
        selfId = res.id
        lastSent = null
        return res
      }

      if (!hasJoinedOnce) joinedName = null
      return res
    } finally {
      joinInFlight = false
    }
  }

  function sendMove(state, force = false) {
    if (!socket || !socket.connected || !joined || !state) return
    const next = normalizeMoveState(state)
    const now = performance.now()
    const changedState =
      !lastSent ||
      next.room !== lastSent.room ||
      next.air !== lastSent.air ||
      next.swimming !== lastSent.swimming ||
      next.boatId !== lastSent.boatId ||
      next.seat !== lastSent.seat
    const elapsed = now - lastSentAt

    if (force || changedState || elapsed >= MOVE_INTERVAL_MS) {
      clearMoveTimer()
      socket.emit('player:move', next)
      lastSent = next
      lastSentAt = now
      return
    }

    pendingMove = next
    if (!moveTimer) {
      moveTimer = setTimeout(() => {
        moveTimer = null
        if (!pendingMove || !socket?.connected || !joined) {
          pendingMove = null
          return
        }
        socket.emit('player:move', pendingMove)
        lastSent = pendingMove
        lastSentAt = performance.now()
        pendingMove = null
      }, MOVE_INTERVAL_MS - elapsed)
    }
  }

  function syncProgress({ found, visited } = {}) {
    joinedProgress = {
      found: Array.isArray(found) ? [...found] : joinedProgress?.found,
      visited: Array.isArray(visited) ? [...visited] : joinedProgress?.visited,
    }
    if (!socket || !socket.connected || !joined) return
    socket.emit('player:progress', {
      found: Array.isArray(found) ? found : undefined,
      visited: Array.isArray(visited) ? visited : undefined,
    })
  }

  function boardBoat(boatId, x, z, rotY) {
    if (isFile || !socket) {
      return Promise.resolve({ ok: false, error: 'You are offline.' })
    }
    if (!socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('boat:board', { boatId, x, z, rotY }, 'Could not board boat.')
  }

  function sendBoatMove(boatId, x, z, rotY) {
    if (!socket || !socket.connected || !joined || !Number.isInteger(boatId)) return
    const payload = {
      boatId,
      x: Number.isFinite(x) ? x : 0,
      z: Number.isFinite(z) ? z : 0,
      rotY: Number.isFinite(rotY) ? rotY : 0,
    }
    const now = performance.now()
    const elapsed = now - lastBoatSentAt
    if (elapsed >= MOVE_INTERVAL_MS) {
      clearBoatMoveTimer()
      socket.emit('boat:move', payload)
      lastBoatSentAt = now
      return
    }
    pendingBoatMove = payload
    if (!boatMoveTimer) {
      boatMoveTimer = setTimeout(() => {
        boatMoveTimer = null
        if (!pendingBoatMove || !socket?.connected || !joined) {
          pendingBoatMove = null
          return
        }
        socket.emit('boat:move', pendingBoatMove)
        lastBoatSentAt = performance.now()
        pendingBoatMove = null
      }, MOVE_INTERVAL_MS - elapsed)
    }
  }

  function disembarkBoat(boatId) {
    clearBoatMoveTimer()
    if (isFile || !socket) {
      return Promise.resolve({ ok: false, error: 'You are offline.' })
    }
    if (!socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('boat:disembark', { boatId }, 'Could not disembark.')
  }

  function mountHorse(horseId, { x, z, rotY }, state) {
    if (!socket?.connected || !joined) return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    if (!supportsHorses) return Promise.resolve({ ok: false, error: 'Restart the server to ride horses.' })
    sendMove(state, true)
    return emitWithAck('horse:mount', { horseId, x, z, rotY }, 'Could not mount the horse.')
  }

  function dismountHorse(at, stand = null) {
    if (!socket?.connected || !joined) return
    clearMoveTimer()
    socket.emit('horse:dismount', { x: at.x, z: at.z, rotY: at.rotY, stand })
  }

  function sendLanternLit(index) {
    if (!socket || !socket.connected || !joined) return
    socket.emit('lantern:lit', { index })
  }

  function startWorldEvent(spotId = null) {
    if (isFile || !socket) {
      return Promise.resolve({ ok: false, error: 'You are offline.' })
    }
    if (!socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('event:start', { spotId }, 'Could not start gathering event.')
  }

  function sendChat(channel, text) {
    if (isFile || !socket) {
      return Promise.resolve({ ok: false, error: 'You are offline.' })
    }
    if (!socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('chat:send', { channel, text }, 'Could not send message.').then((res) =>
      res.ok ? { ok: true } : { ok: false, error: res.error },
    )
  }

  function sendEmote(emote, reaction = null) {
    if (!socket || !socket.connected || !joined) return
    socket.emit('player:emote', {
      emote: emote ?? null,
      reaction: reaction ?? null,
    })
  }

  function sendVoiceState({ muted, speaking, voiceReady }) {
    if (!socket || !socket.connected || !joined) return
    socket.emit('voice:state', {
      muted: Boolean(muted),
      speaking: Boolean(speaking),
      voiceReady: Boolean(voiceReady),
    })
  }

  function sendVoiceSignal(to, signal) {
    if (!socket || !socket.connected || !joined || !to || !signal) return
    socket.emit('voice:signal', { to, signal })
  }

  function sendAvatar(avatar) {
    if (!avatar) return Promise.resolve({ ok: false, error: 'Invalid avatar.' })
    joinedAvatar = avatar
    if (isFile || !socket || !socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('player:avatar', avatar, 'Could not update avatar.')
  }

  function reportPlayer(targetId, reason, details = '') {
    if (isFile || !socket) {
      return Promise.resolve({ ok: false, error: 'You are offline.' })
    }
    if (!socket.connected || !joined) {
      return Promise.resolve({ ok: false, error: 'Not connected to server.' })
    }
    return emitWithAck('player:report', { targetId, reason, details }, 'Could not submit report.').then(
      (res) => (res.ok ? { ok: true } : { ok: false, error: res.error }),
    )
  }

  function disconnect() {
    hasJoinedOnce = false
    joined = false
    joinedName = null
    joinedAvatar = null
    joinedProgress = null
    stateGetter = null
    selfId = null
    lastSent = null
    clearMoveTimer()
    clearBoatMoveTimer()
    if (socket) {
      socket.disconnect()
      setStatus('disconnected')
    } else {
      setStatus('offline')
    }
  }

  return {
    sessionId,
    serverNow: () => clockBase + performance.now(),
    async changeFirework(request) {
      if (!joined || !socket?.connected) return { ok: false, error: 'Waiting for the server to reconnect.' }
      if (!supportsFireworks)
        return { ok: false, error: 'This server needs an update for fireworks. Try Explore Solo for now.' }
      return emitWithAck('firework:change', request, 'Could not update fireworks.')
    },
    join,
    sendMove,
    sit(state) {
      if (!joined || !socket?.connected) return { ok: false, error: 'Waiting for the server to reconnect.' }
      // Flush the last walking position before asking the server to choose a seat.
      sendMove(state, true)
      return emitWithAck('player:sit', {}, 'Could not sit down.')
    },
    syncProgress,
    boardBoat,
    sendBoatMove,
    disembarkBoat,
    mountHorse,
    dismountHorse,
    sendLanternLit,
    startWorldEvent,
    sendChat,
    sendEmote,
    sendVoiceState,
    sendVoiceSignal,
    sendAvatar,
    reportPlayer,
    getSelfId: () => selfId,
    getStatus: () => status,
    disconnect,
  }
}
