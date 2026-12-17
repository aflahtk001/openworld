import * as T from 'three'
import { doors, region } from './land.js'

const $ = (id) => document.getElementById(id)
const BUBBLE_MS = 5500
const REACTION_MS = 3500
const MAX_LOG_LINES = 120
const MAX_OVERLAY_DISTANCE = 65
const BLOCKED_KEY = 'lanterns-blocked-v1'
const REPORT_REASONS = [
  ['spam', 'Spam'],
  ['harassment', 'Harassment'],
  ['inappropriate_name', 'Inappropriate Name'],
  ['other', 'Other'],
]
const STATUS_LABELS = {
  connected: 'Valley online',
  connecting: 'Connecting to valley…',
  reconnecting: 'Reconnecting…',
  offline: 'Offline — solo exploration available',
  disconnected: 'Server ready',
}

function loadBlockedSet() {
  try {
    const arr = JSON.parse(localStorage.getItem(BLOCKED_KEY) || '[]')
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set()
  } catch {
    return new Set()
  }
}

function saveBlockedSet(set) {
  try {
    localStorage.setItem(BLOCKED_KEY, JSON.stringify(Array.from(set)))
  } catch {}
}

function resolveRegion(player) {
  if (player.boatId !== null && player.boatId !== undefined) {
    return '[Sailing]'
  }
  if (Number.isInteger(player.room) && player.room >= 0 && doors[player.room]) {
    return `[Indoors: ${doors[player.room].room}]`
  }
  if (typeof player.region === 'string' && player.region) return player.region
  if (Number.isFinite(player.x) && Number.isFinite(player.z)) {
    return region(player.x, player.z)
  }
  return ''
}

export function createChat({
  onSend,
  onFocusChange,
  onEmote,
  onVoiceToggle,
  onPttToggle,
  onInvite,
  onStartEvent,
  onMutePlayer,
  onBlockPlayer,
  onReportPlayer,
} = {}) {
  const onlineBadge = $('onlineBadge')
  const onlineDot = onlineBadge?.querySelector('.status-dot')
  const onlineCount = $('onlineCount')
  const playersDrawer = $('playersDrawer')
  const joinStatus = $('joinStatus')
  const joinDot = joinStatus?.querySelector('.status-dot')
  const joinStatusText = $('joinStatusText')
  const sharedCount = $('sharedCount')
  const worldEventBanner = $('worldEventBanner')

  const voiceToggle = $('voiceToggle')
  const voiceLabel = $('voiceLabel')
  const voiceStatus = $('voiceStatus')
  const pttToggle = $('pttToggle')

  const chatDock = $('chatDock')
  const chatToggle = $('chatToggle')
  const chatTabs = $('chatTabs')
  const chatLog = $('chatLog')
  const chatForm = $('chatForm')
  const chatInput = $('chatInput')
  const emoteBar = $('emoteBar')
  const emoteToggle = $('emoteToggle')
  const nameplatesEl = $('nameplates')

  let activeChannel = 'global'
  let lastPlayers = []
  let currentSelfId = null
  let reportTargetId = null
  let reportedNoticeId = null
  let inviteFeedbackUntil = 0
  let inviteTimer = null

  const blockedPlayers = loadBlockedSet()
  const mutedPlayers = new Set()
  const playerVoices = new Map()
  const bubbles = new Map()
  const reactions = new Map()
  const plates = new Map()
  const worldPos = new T.Vector3()
  const projected = new T.Vector3()

  function setChatCollapsed(collapsed) {
    if (!chatDock || !chatToggle) return
    chatDock.classList.toggle('collapsed', collapsed)
    chatToggle.setAttribute('aria-expanded', String(!collapsed))
    chatToggle.textContent = collapsed ? 'Chat' : 'Hide'
  }

  function setEmoteCollapsed(collapsed) {
    if (!emoteBar || !emoteToggle) return
    emoteBar.classList.toggle('collapsed', collapsed)
    emoteToggle.setAttribute('aria-expanded', String(!collapsed))
  }

  if (chatDock && chatToggle) {
    setChatCollapsed(window.innerWidth <= 820)
    chatToggle.addEventListener('click', () => {
      setChatCollapsed(!chatDock.classList.contains('collapsed'))
    })
  }

  if (emoteBar && emoteToggle) {
    setEmoteCollapsed(window.innerWidth <= 820)
    emoteToggle.addEventListener('click', () => {
      setEmoteCollapsed(!emoteBar.classList.contains('collapsed'))
    })
  }

  chatDock?.addEventListener('pointerdown', (e) => e.stopPropagation())
  emoteBar?.addEventListener('pointerdown', (e) => e.stopPropagation())
  voiceToggle?.addEventListener('pointerdown', (e) => e.stopPropagation())
  pttToggle?.addEventListener('pointerdown', (e) => e.stopPropagation())

  voiceToggle?.addEventListener('click', () => {
    onVoiceToggle?.()
    voiceToggle.blur()
  })

  pttToggle?.addEventListener('click', () => {
    onPttToggle?.()
    pttToggle.blur()
  })

  emoteBar?.addEventListener('click', (e) => {
    const emoteBtn = e.target.closest('.emote-btn[data-emote]')
    if (emoteBtn) {
      onEmote?.(emoteBtn.dataset.emote, null)
      emoteBtn.blur()
      return
    }
    const reactBtn = e.target.closest('.reaction-btn[data-reaction]')
    if (reactBtn) {
      onEmote?.(null, reactBtn.dataset.reaction)
      reactBtn.blur()
    }
  })

  if (chatTabs) {
    chatTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.chat-tab')
      if (!tab) return
      const next = tab.dataset.channel === 'nearby' ? 'nearby' : 'global'
      activeChannel = next
      for (const btn of chatTabs.querySelectorAll('.chat-tab')) {
        const selected = btn.dataset.channel === next
        btn.classList.toggle('active', selected)
        btn.setAttribute('aria-selected', String(selected))
      }
    })
  }

  if (onlineBadge && playersDrawer) {
    onlineBadge.addEventListener('click', (e) => {
      e.stopPropagation()
      const nextHidden = !playersDrawer.hidden
      playersDrawer.hidden = nextHidden
      onlineBadge.setAttribute('aria-expanded', String(!nextHidden))
      if (!nextHidden) renderPlayersDrawer()
    })
    playersDrawer.addEventListener('pointerdown', (e) => e.stopPropagation())
    window.addEventListener('pointerdown', (e) => {
      if (playersDrawer.hidden) return
      if (playersDrawer.contains(e.target) || onlineBadge.contains(e.target)) return
      playersDrawer.hidden = true
      onlineBadge.setAttribute('aria-expanded', 'false')
    })

    playersDrawer.addEventListener('click', (e) => {
      const invite = e.target.closest('#inviteBtn')
      if (invite) {
        onInvite?.()
        inviteFeedbackUntil = performance.now() + 2000
        invite.textContent = 'Copied!'
        clearTimeout(inviteTimer)
        inviteTimer = setTimeout(() => {
          if (!playersDrawer.hidden) renderPlayersDrawer()
        }, 2050)
        return
      }

      const startEvt = e.target.closest('#startEventBtn')
      if (startEvt) {
        onStartEvent?.()
        return
      }

      const reasonBtn = e.target.closest('.report-reason-btn')
      if (reasonBtn) {
        const targetId = reasonBtn.dataset.targetId
        const reason = reasonBtn.dataset.reason
        if (targetId && reason) {
          onReportPlayer?.(targetId, reason)
          reportTargetId = null
          reportedNoticeId = targetId
          renderPlayersDrawer()
          setTimeout(() => {
            if (reportedNoticeId === targetId) {
              reportedNoticeId = null
              if (!playersDrawer.hidden) renderPlayersDrawer()
            }
          }, 2500)
        }
        return
      }

      if (e.target.closest('.report-cancel-btn')) {
        reportTargetId = null
        renderPlayersDrawer()
        return
      }

      const actionBtn = e.target.closest('.player-action-btn')
      if (!actionBtn) return
      const targetId = actionBtn.dataset.targetId
      const action = actionBtn.dataset.action
      if (!targetId) return

      if (action === 'mute') {
        const nextMuted = !mutedPlayers.has(targetId)
        if (nextMuted) mutedPlayers.add(targetId)
        else mutedPlayers.delete(targetId)
        onMutePlayer?.(targetId, nextMuted)
        renderPlayersDrawer()
      } else if (action === 'block') {
        const nextBlocked = !blockedPlayers.has(targetId)
        if (nextBlocked) blockedPlayers.add(targetId)
        else blockedPlayers.delete(targetId)
        saveBlockedSet(blockedPlayers)
        onBlockPlayer?.(targetId, nextBlocked)
        renderPlayersDrawer()
      } else if (action === 'report') {
        reportTargetId = reportTargetId === targetId ? null : targetId
        renderPlayersDrawer()
      }
    })
  }

  if (chatInput) {
    chatInput.addEventListener('focus', () => onFocusChange?.(true))
    chatInput.addEventListener('blur', () => onFocusChange?.(false))
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault()
        chatInput.blur()
      }
    })
    chatInput.addEventListener('keyup', (e) => {
      e.stopPropagation()
    })
  }

  chatForm?.addEventListener('submit', (e) => {
    e.preventDefault()
    if (!chatInput) return
    const text = chatInput.value.trim()
    if (text) {
      onSend?.(activeChannel, text)
    }
    chatInput.value = ''
    chatInput.blur()
  })

  function appendLogNode(node) {
    if (!chatLog) return
    chatLog.appendChild(node)
    while (chatLog.childElementCount > MAX_LOG_LINES) {
      chatLog.firstElementChild?.remove()
    }
    chatLog.scrollTop = chatLog.scrollHeight
  }

  function isBlocked(id) {
    return id != null && blockedPlayers.has(String(id))
  }

  function isVoiceMuted(id) {
    if (id == null) return false
    const key = String(id)
    return mutedPlayers.has(key) || blockedPlayers.has(key)
  }

  function addMessage({ id, name, channel = 'global', text, ts, isSelf = false } = {}) {
    if (!text) return
    if (!isSelf && isBlocked(id)) return

    const cleanChannel = channel === 'nearby' ? 'nearby' : 'global'
    const line = document.createElement('div')
    line.className = 'chat-line' + (isSelf ? ' self' : '')
    if (ts) line.dataset.ts = String(ts)

    const tag = document.createElement('span')
    tag.className = 'chat-tag'
    tag.dataset.channel = cleanChannel
    tag.textContent = cleanChannel === 'nearby' ? '[Nearby]' : '[Global]'

    const sender = document.createElement('span')
    sender.className = 'chat-name'
    sender.textContent = `${name || 'Traveler'}:`

    const body = document.createElement('span')
    body.className = 'chat-text'
    body.textContent = text

    line.append(tag, sender, body)
    appendLogNode(line)

    if (id != null) {
      bubbles.set(String(id), {
        text,
        expiresAt: performance.now() + BUBBLE_MS,
      })
    }
  }

  function showReaction(id, emoji) {
    if (!emoji || id == null) return
    const key = String(id)
    if (currentSelfId != null && key !== String(currentSelfId) && isBlocked(key)) return
    reactions.set(key, {
      emoji: String(emoji),
      expiresAt: performance.now() + REACTION_MS,
    })
  }

  function addSystem(text) {
    if (!text) return
    const line = document.createElement('div')
    line.className = 'chat-line chat-system'
    line.textContent = text
    appendLogNode(line)
  }

  function renderPlayersDrawer() {
    if (!playersDrawer) return
    playersDrawer.replaceChildren()

    const head = document.createElement('div')
    head.className = 'drawer-head'
    const headLeft = document.createElement('div')
    headLeft.className = 'drawer-head-left'
    const title = document.createElement('span')
    title.textContent = `Online Travelers (${lastPlayers.length})`
    headLeft.appendChild(title)
    head.appendChild(headLeft)
    playersDrawer.appendChild(head)

    const drawerActions = document.createElement('div')
    drawerActions.className = 'drawer-actions'

    const inviteBtn = document.createElement('button')
    inviteBtn.id = 'inviteBtn'
    inviteBtn.type = 'button'
    inviteBtn.textContent = performance.now() < inviteFeedbackUntil ? 'Copied!' : 'Invite Friend'
    inviteBtn.disabled = currentSelfId == null

    const startEventBtn = document.createElement('button')
    startEventBtn.id = 'startEventBtn'
    startEventBtn.type = 'button'
    startEventBtn.textContent = 'Start Gathering'
    startEventBtn.disabled = currentSelfId == null

    drawerActions.append(inviteBtn, startEventBtn)
    playersDrawer.appendChild(drawerActions)

    if (!lastPlayers.length) {
      const empty = document.createElement('div')
      empty.className = 'drawer-empty'
      empty.textContent = 'Exploring solo'
      playersDrawer.appendChild(empty)
      return
    }

    const sorted = [...lastPlayers].sort((a, b) => {
      const aSelf = currentSelfId != null && a.id === currentSelfId ? 0 : 1
      const bSelf = currentSelfId != null && b.id === currentSelfId ? 0 : 1
      if (aSelf !== bSelf) return aSelf - bSelf
      return String(a.name || '').localeCompare(String(b.name || ''))
    })

    const container = document.createElement('div')
    container.className = 'player-list'
    for (const p of sorted) {
      const pid = String(p.id)
      const isSelf = currentSelfId != null && p.id === currentSelfId
      const voice = playerVoices.get(pid) ?? p.voice
      const speaking = Boolean(voice?.speaking && !voice?.muted && !isVoiceMuted(pid))

      const row = document.createElement('div')
      row.className = 'player-row'

      const main = document.createElement('div')
      main.className = 'player-main'

      const nameWrap = document.createElement('span')
      nameWrap.className = 'player-name'
      nameWrap.textContent = p.name || 'Traveler'
      if (isSelf) {
        const you = document.createElement('span')
        you.className = 'player-you'
        you.textContent = '(You)'
        nameWrap.appendChild(you)
      }
      if (speaking) {
        const spk = document.createElement('span')
        spk.className = 'player-speaking speaking'
        spk.title = 'Speaking'
        spk.textContent = '🎙'
        nameWrap.appendChild(spk)
      }

      const loc = document.createElement('span')
      loc.className = 'player-region'
      loc.textContent = resolveRegion(p)
      main.append(nameWrap, loc)
      row.appendChild(main)

      if (!isSelf) {
        const actions = document.createElement('div')
        actions.className = 'player-actions'

        const locallyMuted = mutedPlayers.has(pid)
        const muteBtn = document.createElement('button')
        muteBtn.type = 'button'
        muteBtn.className = 'player-action-btn' + (locallyMuted ? ' active' : '')
        muteBtn.dataset.action = 'mute'
        muteBtn.dataset.targetId = pid
        muteBtn.textContent = locallyMuted ? 'Unmute' : 'Mute'

        const blocked = blockedPlayers.has(pid)
        const blockBtn = document.createElement('button')
        blockBtn.type = 'button'
        blockBtn.className = 'player-action-btn' + (blocked ? ' active' : '')
        blockBtn.dataset.action = 'block'
        blockBtn.dataset.targetId = pid
        blockBtn.textContent = blocked ? 'Unblock' : 'Block'

        const reportBtn = document.createElement('button')
        reportBtn.type = 'button'
        reportBtn.className = 'player-action-btn'
        reportBtn.dataset.action = 'report'
        reportBtn.dataset.targetId = pid
        reportBtn.textContent = reportedNoticeId === pid ? 'Reported ✓' : 'Report'

        actions.append(muteBtn, blockBtn, reportBtn)
        row.appendChild(actions)

        if (reportTargetId === pid) {
          const panel = document.createElement('div')
          panel.className = 'report-panel'
          const rTitle = document.createElement('div')
          rTitle.className = 'report-title'
          rTitle.textContent = `Report ${p.name || 'Traveler'}:`
          const rBtns = document.createElement('div')
          rBtns.className = 'report-reasons'
          for (const [code, label] of REPORT_REASONS) {
            const rBtn = document.createElement('button')
            rBtn.type = 'button'
            rBtn.className = 'report-reason-btn'
            rBtn.dataset.targetId = pid
            rBtn.dataset.reason = code
            rBtn.textContent = label
            rBtns.appendChild(rBtn)
          }
          const cancelBtn = document.createElement('button')
          cancelBtn.type = 'button'
          cancelBtn.className = 'report-cancel-btn'
          cancelBtn.textContent = 'Cancel'
          rBtns.appendChild(cancelBtn)
          panel.append(rTitle, rBtns)
          row.appendChild(panel)
        }
      }
      container.appendChild(row)
    }
    playersDrawer.appendChild(container)
  }

  function setOnlinePlayers(playersArray = [], selfId = null) {
    lastPlayers = Array.isArray(playersArray) ? playersArray : []
    currentSelfId = selfId
    const activeIds = new Set()
    for (const p of lastPlayers) {
      if (p?.id == null) continue
      const pid = String(p.id)
      activeIds.add(pid)
      if (p.voice) playerVoices.set(pid, p.voice)
    }
    for (const pid of playerVoices.keys()) {
      if (!activeIds.has(pid)) playerVoices.delete(pid)
    }
    if (onlineCount) {
      onlineCount.textContent = `${lastPlayers.length} online`
    }
    renderPlayersDrawer()
  }

  function setPlayerVoice(id, voiceState = {}) {
    if (id == null) return
    playerVoices.set(String(id), {
      muted: Boolean(voiceState.muted),
      speaking: Boolean(voiceState.speaking),
      voiceReady: Boolean(voiceState.voiceReady),
    })
    if (playersDrawer && !playersDrawer.hidden) {
      renderPlayersDrawer()
    }
  }

  function setVoiceStatus(enabled, link) {
    if (!voiceStatus) return
    const { connected = 0, connecting = 0, relayed = false, failed = false } = link || {}
    let state = ''
    let text = ''
    let title = ''
    if (connected) {
      state = 'ok'
      text = connected === 1 ? '1 linked' : connected + ' linked'
      if (relayed) text += ' · relay'
      title = 'Voice connected to ' + connected + (connected === 1 ? ' traveler' : ' travelers') + (relayed ? ' through a relay server' : ' directly')
    } else if (failed) {
      state = 'bad'
      text = 'No link'
      title = 'Voice could not connect. Network may block it, retrying.'
    } else if (connecting) {
      state = 'wait'
      text = 'Connecting…'
      title = 'Setting up voice connection'
    } else if (enabled) {
      state = 'idle'
      text = 'No one yet'
      title = 'Voice is on. No one else is using voice right now.'
    }
    voiceStatus.hidden = !text
    voiceStatus.dataset.state = state
    voiceStatus.textContent = text
    voiceStatus.title = title
  }

  function setVoiceUi({ enabled = false, muted = true, speaking = false, ptt = false, pttHeld = false, error = '', link = null } = {}) {
    setVoiceStatus(enabled, link)
    if (voiceToggle) {
      let state = 'off'
      let label = 'Voice Off'
      if (error) {
        state = 'error'
        label = 'Mic Blocked'
      } else if (!enabled) {
        state = 'off'
        label = 'Voice Off'
      } else if (ptt) {
        state = 'ptt'
        label = pttHeld && !muted ? 'PTT Live' : 'PTT [V]'
      } else if (muted) {
        state = 'muted'
        label = 'Muted'
      } else {
        state = 'live'
        label = 'Voice Live'
      }
      voiceToggle.dataset.voiceState = state
      voiceToggle.classList.toggle('speaking', Boolean(enabled && !muted && speaking))
      voiceToggle.title = error ? String(error) : 'Toggle proximity voice'
      if (voiceLabel) voiceLabel.textContent = label
    }
    if (pttToggle) {
      pttToggle.classList.toggle('active', Boolean(ptt))
      pttToggle.setAttribute('aria-pressed', String(Boolean(ptt)))
    }
  }

  function setActiveEmote(emote = null) {
    if (!emoteBar) return
    for (const btn of emoteBar.querySelectorAll('.emote-btn[data-emote]')) {
      const active = Boolean(emote && btn.dataset.emote === emote)
      btn.classList.toggle('active', active)
      btn.setAttribute('aria-pressed', String(active))
    }
  }

  function setConnectionStatus(status = 'disconnected') {
    if (onlineDot) onlineDot.dataset.status = status
    if (onlineBadge) onlineBadge.dataset.status = status
    if (joinStatus) joinStatus.dataset.status = status
    if (joinDot) joinDot.dataset.status = status
    if (joinStatusText) joinStatusText.textContent = STATUS_LABELS[status] ?? status
  }

  function openInput() {
    if (!chatInput) return
    setChatCollapsed(false)
    chatInput.focus()
  }

  function isFocused() {
    return Boolean(chatInput && document.activeElement === chatInput)
  }

  function getOrCreatePlate(key) {
    let plate = plates.get(key)
    if (plate) return plate
    const root = document.createElement('div')
    root.className = 'nameplate'
    const reactionEl = document.createElement('div')
    reactionEl.className = 'reaction'
    reactionEl.hidden = true
    const bubbleEl = document.createElement('div')
    bubbleEl.className = 'bubble'
    bubbleEl.hidden = true
    const nameEl = document.createElement('div')
    nameEl.className = 'plate-name'
    const nameText = document.createElement('span')
    nameText.className = 'plate-label'
    const speakEl = document.createElement('span')
    speakEl.className = 'plate-speak speaking'
    speakEl.textContent = '🎙'
    speakEl.hidden = true
    nameEl.append(nameText, speakEl)
    root.append(reactionEl, bubbleEl, nameEl)
    nameplatesEl.appendChild(root)
    plate = {
      root,
      reactionEl,
      bubbleEl,
      nameEl,
      nameText,
      speakEl,
      lastName: '',
      lastBubble: '',
      lastReaction: '',
    }
    plates.set(key, plate)
    return plate
  }

  function updateOverlays(entities = [], camera, width, height) {
    if (!nameplatesEl || !camera) return
    const now = performance.now()
    for (const [key, bubble] of bubbles) {
      if (bubble.expiresAt <= now) bubbles.delete(key)
    }
    for (const [key, reaction] of reactions) {
      if (reaction.expiresAt <= now) reactions.delete(key)
    }

    camera.updateMatrixWorld()
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()

    const seen = new Set()
    for (const entity of entities) {
      if (!entity || entity.id == null) continue
      const key = String(entity.id)
      const blocked = !entity.isSelf && isBlocked(key)
      const bubble = blocked ? null : bubbles.get(key)
      const reaction = blocked ? null : reactions.get(key)
      const voice = playerVoices.get(key)
      const speaking = !blocked && !isVoiceMuted(key) && Boolean(entity.speaking ?? (voice?.speaking && !voice?.muted))

      if (entity.isSelf && !bubble && !reaction) continue

      worldPos.set(entity.x, entity.y + 2.25, entity.z)
      const dist = camera.position.distanceTo(worldPos)
      if (dist > MAX_OVERLAY_DISTANCE) continue

      projected.copy(worldPos).project(camera)
      if (projected.z > 1 || projected.z < -1) continue

      const sx = (projected.x * 0.5 + 0.5) * width
      const sy = (-projected.y * 0.5 + 0.5) * height
      if (sx < -120 || sx > width + 120 || sy < -80 || sy > height + 80) continue

      seen.add(key)
      const plate = getOrCreatePlate(key)
      plate.root.hidden = false

      if (reaction) {
        plate.reactionEl.hidden = false
        if (plate.lastReaction !== reaction.emoji) {
          plate.reactionEl.textContent = reaction.emoji
          plate.lastReaction = reaction.emoji
        }
      } else {
        plate.reactionEl.hidden = true
      }

      if (bubble) {
        plate.bubbleEl.hidden = false
        if (plate.lastBubble !== bubble.text) {
          plate.bubbleEl.textContent = bubble.text
          plate.lastBubble = bubble.text
        }
      } else {
        plate.bubbleEl.hidden = true
      }

      if (entity.isSelf) {
        plate.nameEl.hidden = true
      } else {
        plate.nameEl.hidden = false
        const displayName = entity.name || 'Traveler'
        if (plate.lastName !== displayName) {
          plate.nameText.textContent = displayName
          plate.lastName = displayName
        }
        plate.nameEl.classList.toggle('speaking', speaking)
        plate.speakEl.hidden = !speaking
      }

      plate.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`
    }

    for (const [key, plate] of plates) {
      if (!seen.has(key)) {
        plate.root.remove()
        plates.delete(key)
      }
    }
  }

  function setFestivalProgress(foundArray, total = 7) {
    if (!sharedCount) return
    const count = Array.isArray(foundArray) ? foundArray.length : Number(foundArray) || 0
    sharedCount.textContent = `${count} / ${total}`
  }

  function setWorldEvent(event, distanceMeters = null) {
    if (!worldEventBanner) return
    if (!event || !event.active) {
      worldEventBanner.hidden = true
      worldEventBanner.classList.remove('completed')
      return
    }
    worldEventBanner.hidden = false
    worldEventBanner.classList.toggle('completed', Boolean(event.completed))
    if (event.completed) {
      worldEventBanner.textContent = `✦ ${event.name || 'Lantern Gathering'} — Complete!`
    } else {
      const count = Array.isArray(event.participants) ? event.participants.length : 0
      const req = event.required ?? 2
      const dist = Number.isFinite(distanceMeters) ? ` · ${Math.round(distanceMeters)} m` : ''
      worldEventBanner.textContent = `Gathering: ${event.name || 'Valley Gathering'} · ${count}/${req} nearby${dist}`
    }
  }

  return {
    addMessage,
    addSystem,
    showReaction,
    setOnlinePlayers,
    setPlayerVoice,
    setVoiceUi,
    setActiveEmote,
    setFestivalProgress,
    setWorldEvent,
    setConnectionStatus,
    openInput,
    isFocused,
    isBlocked,
    isVoiceMuted,
    updateOverlays,
  }
}
