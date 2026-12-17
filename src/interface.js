import { islands, bridges, destinations, spirits, doors } from './land.js'
import { benches } from './seating.js'
import { bounds, terrainHeight, winter, roads } from './terrain.js'
import { basins, waterLevel } from './headwaters.js'
import { pi, clamp } from './art.js'
import { valley } from './bounds.js'
import { trailheads } from './frontier.js'
import { heath } from './north.js'

const $ = (id) => document.getElementById(id)
const USERNAME_KEY = 'lanterns-username-v1'
const AVATAR_KEY = 'lanterns-avatar-v1'
const COAT_PRESETS = new Set(['indigo', 'crimson', 'jade', 'violet', 'slate', 'amber'])
const SCARF_PRESETS = new Set(['crimson', 'gold', 'sakura', 'teal', 'ivory'])
const HAT_PRESETS = new Set(['straw', 'midnight', 'crimson'])
const DEFAULT_AVATAR = { coat: 'indigo', scarf: 'crimson', hat: 'straw' }

function sanitizeAvatar(raw) {
  return {
    coat: COAT_PRESETS.has(raw?.coat) ? raw.coat : DEFAULT_AVATAR.coat,
    scarf: SCARF_PRESETS.has(raw?.scarf) ? raw.scarf : DEFAULT_AVATAR.scarf,
    hat: HAT_PRESETS.has(raw?.hat) ? raw.hat : DEFAULT_AVATAR.hat,
  }
}

function loadAvatar() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AVATAR_KEY) || 'null')
    return sanitizeAvatar(parsed)
  } catch {
    return { ...DEFAULT_AVATAR }
  }
}

function saveAvatar(avatar) {
  try {
    localStorage.setItem(AVATAR_KEY, JSON.stringify(avatar))
  } catch {}
}

function hasSavedAvatar() {
  try {
    return Boolean(localStorage.getItem(AVATAR_KEY))
  } catch {
    return false
  }
}
const STATUS_LABELS = {
  connected: 'Valley online',
  connecting: 'Connecting to valley…',
  reconnecting: 'Reconnecting…',
  offline: 'Offline — solo exploration available',
  disconnected: 'Server ready',
}

function sanitizeName(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
}

function validateName(raw) {
  const clean = sanitizeName(raw)
  if (clean.length < 2) return { ok: false, name: clean, error: 'Name must be at least 2 characters.' }
  if (clean.length > 20) return { ok: false, name: clean, error: 'Name must be 20 characters or fewer.' }
  return { ok: true, name: clean, error: '' }
}

let joinController = null
export function createJoinScreen(options = {}) {
  if (joinController) {
    if (options.stop) joinController._setStop(options.stop)
    return joinController
  }
  const screen = $('joinScreen')
  const form = $('joinForm')
  const input = $('joinName')
  const errorEl = $('joinError')
  const submitBtn = $('joinSubmit')
  const soloBtn = $('joinSolo')
  const statusEl = $('joinStatus')
  const statusDot = statusEl?.querySelector('.status-dot')
  const statusText = $('joinStatusText')
  const coatSwatches = $('coatSwatches')
  const scarfSwatches = $('scarfSwatches')
  const hatChoices = $('hatChoices')

  let onJoinCb = null
  let onSoloCb = null
  let stopFn = options.stop ?? null
  let busy = false
  let touched = false
  let avatar = loadAvatar()
  let hasCustomOrSavedAvatar = hasSavedAvatar()

  function syncAvatarButtons() {
    if (coatSwatches) {
      for (const btn of coatSwatches.querySelectorAll('[data-coat]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.coat === avatar.coat))
      }
    }
    if (scarfSwatches) {
      for (const btn of scarfSwatches.querySelectorAll('[data-scarf]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.scarf === avatar.scarf))
      }
    }
    if (hatChoices) {
      for (const btn of hatChoices.querySelectorAll('[data-hat]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.hat === avatar.hat))
      }
    }
  }

  function bindAvatarGroup(container, attr, allowedSet, key) {
    container?.addEventListener('click', (e) => {
      const btn = e.target.closest(`[data-${attr}]`)
      if (!btn || busy) return
      const val = btn.dataset[attr]
      if (!allowedSet.has(val)) return
      hasCustomOrSavedAvatar = true
      avatar[key] = val
      saveAvatar(avatar)
      syncAvatarButtons()
    })
  }

  bindAvatarGroup(coatSwatches, 'coat', COAT_PRESETS, 'coat')
  bindAvatarGroup(scarfSwatches, 'scarf', SCARF_PRESETS, 'scarf')
  bindAvatarGroup(hatChoices, 'hat', HAT_PRESETS, 'hat')
  syncAvatarButtons()

  function getAvatar() {
    return { ...avatar }
  }

  function setError(msg) {
    if (msg && busy) setBusy(false)
    if (errorEl) errorEl.textContent = msg || ''
    if (msg && !busy && isOpen()) input?.focus()
  }

  function setBusy(flag) {
    busy = Boolean(flag)
    if (submitBtn) {
      submitBtn.disabled = busy
      submitBtn.textContent = busy ? 'Entering…' : 'Enter the Valley'
    }
    if (input) input.disabled = busy
  }

  function setStatus(status = 'disconnected') {
    const label = STATUS_LABELS[status] ?? status
    if (statusEl) statusEl.dataset.status = status
    if (statusDot) statusDot.dataset.status = status
    if (statusText) statusText.textContent = label
  }

  function isOpen() {
    return Boolean(screen && !screen.hidden)
  }

  function close() {
    if (!screen) return
    screen.hidden = true
    setBusy(false)
    setError('')
    if (document.activeElement && screen.contains(document.activeElement)) {
      document.activeElement.blur()
    }
  }

  function open(arg1, arg2) {
    if (!screen) return
    if (typeof arg1 === 'function') {
      onJoinCb = arg1
      onSoloCb = typeof arg2 === 'function' ? arg2 : null
    } else if (arg1 && typeof arg1 === 'object') {
      onJoinCb = arg1.onJoin ?? null
      onSoloCb = arg1.onSolo ?? null
    } else {
      onJoinCb = null
      onSoloCb = null
    }
    stopFn?.()
    const drawer = $('playersDrawer')
    const badge = $('onlineBadge')
    if (drawer) drawer.hidden = true
    if (badge) badge.setAttribute('aria-expanded', 'false')

    let saved = ''
    try {
      saved = sanitizeName(localStorage.getItem(USERNAME_KEY) || '')
    } catch {}
    hasCustomOrSavedAvatar = hasSavedAvatar()
    avatar = loadAvatar()
    syncAvatarButtons()
    touched = false
    if (input) input.value = saved
    setBusy(false)
    setError('')
    screen.hidden = false
    input?.focus()
  }

  if (input) {
    input.addEventListener('input', () => {
      if (input.value.length > 0) touched = true
      if (!touched) return
      const res = validateName(input.value)
      setError(res.ok ? '' : res.error)
    })
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
    })
    input.addEventListener('keyup', (e) => {
      e.stopPropagation()
    })
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault()
    if (busy) return
    touched = true
    const res = validateName(input?.value)
    if (!res.ok) {
      setError(res.error)
      input?.focus()
      return
    }
    setError('')
    try {
      localStorage.setItem(USERNAME_KEY, res.name)
    } catch {}
    if (hasCustomOrSavedAvatar) saveAvatar(avatar)
    onJoinCb?.(res.name, hasCustomOrSavedAvatar ? getAvatar() : null)
  })

  soloBtn?.addEventListener('click', () => {
    const cb = onSoloCb
    close()
    cb?.()
  })

  joinController = {
    open,
    close,
    isOpen,
    setError,
    setBusy,
    setStatus,
    getAvatar,
    _setStop(fn) {
      stopFn = fn
    },
  }
  return joinController
}
const mapWidth = bounds.east - bounds.west
const mapHeight = bounds.south - bounds.north
let chart
function terrainChart(walls) {
  const base = document.createElement('canvas')
  base.width = mapWidth
  base.height = mapHeight
  const c = base.getContext('2d')
  const pixels = c.createImageData(base.width, base.height)
  const data = pixels.data
  for (let row = 0; row < base.height; row++) {
    const z = bounds.north + row
    for (let col = 0; col < base.width; col++) {
      const x = bounds.west + col
      const k = (row * base.width + col) * 4
      const h = terrainHeight(x, z)
      const light = clamp((terrainHeight(x + 1, z + 1) - h) * 19, -42, 46)
      const grain = Math.random() * 12 - 6
      const level = waterLevel(x, z)
      if (h <= level) {
        const shallow = Math.max(0, h - level + 2) * 18
        data[k] = 16 + grain + shallow
        data[k + 1] = 60 + grain + shallow * 1.7
        data[k + 2] = 82 + grain + shallow * 1.72
      } else {
        const frost = Math.max(winter(x, z), clamp((h - 18) / 65, 0, 1))
        const contour = h > 14 && h % 8 < 0.92 ? 15 : 0
        const grass = heath(x, z, h)
        const shade = light + grain - contour + (h < 0.62 ? 41 : 0)
        data[k] = 99 + shade + frost * 86 + grass * 17
        data[k + 1] = 139 + shade + frost * 65 - grass * 37
        data[k + 2] = 104 + shade + frost * 113 - grass * 105
      }
      data[k + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  c.translate(-bounds.west, -bounds.north)
  for (const land of islands) {
    const { x, z, w, d } = land
    c.beginPath()
    c.roundRect(x - w / 2, z - d / 2, w, d, 2)
    c.fillStyle = x > 180 ? '#a4bdcb' : '#77a488'
    c.fill()
    c.strokeStyle = '#f9e7b977'
    c.lineWidth = 1
    c.stroke()
  }
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const road of roads) {
    c.beginPath()
    for (const [x, z] of road) c.lineTo(x, z)
    c.lineWidth = 7
    c.strokeStyle = '#354d5088'
    c.stroke()
    c.lineWidth = 3.7
    c.strokeStyle = '#f5d295db'
    c.stroke()
  }
  for (const b of bridges) {
    const w = b.across ? b.d : b.w,
      d = b.across ? b.w : b.d
    c.fillStyle = '#e5b378'
    c.fillRect(b.x - w / 2, b.z - d / 2, w, d)
  }
  const canopy = { spruce: '#205866ac', pine: '#22554cac', larch: '#d78b23c2', birch: '#89a4b2bd' }
  for (const { x, z, w, d, building, kind } of walls) {
    if (building) {
      c.fillStyle = '#754b43'
      c.fillRect(x - w, z - d, w * 2, d * 2)
      c.strokeStyle = '#ffdfae'
      c.lineWidth = 0.74
      c.strokeRect(x - w, z - d, w * 2, d * 2)
    } else if (w < 1.2) {
      if (x < valley.west || x > valley.east || z < valley.north || z > valley.south) {
        if (z < valley.north) {
          c.fillStyle = canopy[kind] ?? '#285e7055'
          c.beginPath()
          c.arc(x, z, 1.2 + w * 5.5, 0, pi * 2)
          c.fill()
        } else {
          c.fillStyle = x < valley.west && z < 180 ? '#ab50277a' : '#1951357a'
          c.fillRect(x - 2, z - 2, 4, 4)
        }
        continue
      }
      c.fillStyle = x < -174 ? '#b46134' : Math.abs(x) < 50 && z > -57 && z < 83 ? '#ecabc2' : '#144c45aa'
      c.beginPath()
      c.arc(x, z, 1.82, 0, pi * 2)
      c.fill()
    }
  }
  return base
}
function drawMap(canvas, player, yaw, progress, walls, remotes = [], event = null) {
  const c = canvas.getContext('2d')
  chart ??= terrainChart(walls)
  c.drawImage(chart, 0, 0)
  c.translate(-bounds.west, -bounds.north)
  for (const [i, light] of spirits.entries()) {
    const done = progress.found.includes(i)
    c.save()
    c.translate(light.x, light.z)
    c.rotate(pi / 4)
    c.lineWidth = 1.44
    c.fillStyle = done ? '#275656' : '#e49b15'
    c.strokeStyle = done ? '#dafff2' : '#fff4cd'
    c.fillRect(-4, -4, 8, 8)
    c.strokeRect(-4, -4, 8, 8)
    c.restore()
  }
  if (event?.active && Number.isFinite(event.x) && Number.isFinite(event.z)) {
    c.save()
    c.translate(event.x, event.z)
    c.beginPath()
    c.arc(0, 0, 14, 0, pi * 2)
    c.fillStyle = 'rgba(255, 220, 136, 0.24)'
    c.fill()
    c.beginPath()
    c.arc(0, 0, 10, 0, pi * 2)
    c.strokeStyle = event.completed ? '#76e3a8' : '#ffe28a'
    c.lineWidth = 1.9
    c.stroke()
    c.fillStyle = event.completed ? '#76e3a8' : '#fff3b8'
    c.beginPath()
    c.moveTo(0, -6.5)
    c.lineTo(1.8, -1.8)
    c.lineTo(6.5, 0)
    c.lineTo(1.8, 1.8)
    c.lineTo(0, 6.5)
    c.lineTo(-1.8, 1.8)
    c.lineTo(-6.5, 0)
    c.lineTo(-1.8, -1.8)
    c.closePath()
    c.fill()
    c.restore()
  }
  for (const r of remotes) {
    if (!r) continue
    const indoors = Number.isInteger(r.room) && r.room >= 0 && doors[r.room]
    const mx = indoors ? doors[r.room].x : r.x
    const mz = indoors ? doors[r.room].z : r.z
    if (!Number.isFinite(mx) || !Number.isFinite(mz)) continue
    c.save()
    c.translate(mx, mz)
    c.beginPath()
    c.arc(0, 0, 8.2, 0, pi * 2)
    c.fillStyle = 'rgba(118, 227, 232, 0.3)'
    c.fill()
    c.beginPath()
    c.arc(0, 0, 4.6, 0, pi * 2)
    c.fillStyle = '#76e3e8'
    c.strokeStyle = '#ffdc94'
    c.lineWidth = 1.5
    c.fill()
    c.stroke()
    const tag = indoors ? ' [Indoors]' : r.boatId !== null && r.boatId !== undefined ? ' [Boat]' : ''
    const label = (r.name || 'Traveler') + tag
    c.font = '600 9.5px Nunito, Arial, sans-serif'
    c.textAlign = 'center'
    c.lineWidth = 2.6
    c.strokeStyle = '#0c132be6'
    c.strokeText(label, 0, -9)
    c.fillStyle = '#e8fbff'
    c.fillText(label, 0, -9)
    c.restore()
  }
  c.translate(player.x, player.z)
  c.rotate(yaw)
  c.fillStyle = '#fff4da'
  c.strokeStyle = '#17253a'
  c.lineWidth = 1.7
  c.beginPath()
  c.moveTo(0, -11)
  c.lineTo(7.6, 8.4)
  c.lineTo(0, 5)
  c.lineTo(-7.6, 8.4)
  c.closePath()
  c.fill()
  c.stroke()
}
export function interfacePanels({
  progress,
  stop,
  travel,
  visitFalls,
  track,
  position,
  walls,
  remotePlayers,
  worldEvent,
  onMeetPlayer,
  onResetProgress,
}) {
  const panel = $('panel')
  function close() {
    panel.hidden = true
    panel.replaceChildren()
    $('hud').hidden = false
    canvasFocus()
  }
  function canvasFocus() {
    document.activeElement?.blur()
  }
  function show(content) {
    stop()
    $('hud').hidden = true
    panel.hidden = false
    panel.innerHTML =
      '<div class="dialog">' + content + '<button aria-label="Close" class="close">×</button></div>'
    panel.querySelector('.close').onclick = close
  }
  function map() {
    show(`<div class="map-window">
      <h1>Westeros</h1>
      <div class="atlas">
        <canvas width="${mapWidth}" height="${mapHeight}"></canvas>
        <button class="map-zoom">+ Valley</button>
      </div>
      <div class="legend"><span>◆</span> Spirit lantern <span>◇</span> Collected</div>
      <div id="mapPlayers" class="map-players" hidden></div>
      <p>Select a destination to teleport or track a lantern.</p>
      <div class="route" hidden></div>
    </div>`)
    const atlas = panel.querySelector('.atlas')
    const zoom = atlas.querySelector('.map-zoom')
    zoom.onclick = () => {
      const closeUp = atlas.classList.toggle('valley')
      zoom.textContent = closeUp ? '− World' : '+ Valley'
      selectPin(null)
      panel.querySelector('.route').hidden = true
    }
    const mapPlayersEl = panel.querySelector('#mapPlayers')
    const pos = position()
    const remotes =
      typeof remotePlayers === 'function'
        ? Array.from(remotePlayers() || [])
        : Array.isArray(remotePlayers)
          ? remotePlayers
          : []
    const event = typeof worldEvent === 'function' ? worldEvent() : worldEvent ?? null
    drawMap(atlas.firstElementChild, pos.player, pos.yaw, progress, walls, remotes, event)

    function selectPin(pin) {
      for (const p of panel.querySelectorAll('.pin')) {
        p.classList.toggle('chosen', p === pin)
        p.setAttribute('aria-pressed', String(p === pin))
      }
    }

    function addRouteAction(route, label, fn) {
      const button = document.createElement('button')
      button.textContent = label
      button.onclick = () => {
        close()
        fn()
      }
      route.appendChild(button)
    }

    destinations.forEach((d) => {
      const pin = document.createElement('button')
      pin.className = 'pin'
      pin.textContent = d.name
      pin.style.setProperty('--x', ((d.x - bounds.west) / mapWidth) * 100 + '%')
      pin.style.setProperty('--z', ((d.z - bounds.north) / mapHeight) * 100 + '%')
      if (trailheads.includes(d)) pin.classList.add('wilderness')
      pin.dataset.place = d.name
      atlas.appendChild(pin)
      pin.onclick = () => {
        const route = panel.querySelector('.route')
        route.hidden = false
        route.replaceChildren()
        selectPin(pin)
        addRouteAction(route, 'Teleport to ' + d.name, () => travel(d))
        const bench = benches.get(d.name)
        if (bench) addRouteAction(route, 'Visit seating area', () => travel(bench.places[1].stand))
        for (const b of basins) {
          const destination = b.name === 'Gods Eye' ? 'Oldtown' : b.name
          if (d.name !== destination) continue
          const label = b.name === 'King’s Landing' ? (b.x < 0 ? 'West falls' : 'East falls')
            : b.name === 'Gods Eye' ? 'Gods Eye falls' : 'Upper lake'
          addRouteAction(route, label + ' · 360°', () => visitFalls(b))
        }
        for (const n of d.lanterns ?? []) {
          if (!progress.found.includes(n)) addRouteAction(route, 'Track ' + spirits[n].name, () => track(n))
        }
        route.scrollIntoView({ block: 'nearest' })
      }
    })

    if (remotes.length && mapPlayersEl) {
      mapPlayersEl.hidden = false
      const lbl = document.createElement('span')
      lbl.className = 'map-players-label'
      lbl.textContent = 'Travelers:'
      mapPlayersEl.appendChild(lbl)
      for (const r of remotes) {
        if (!r) continue
        const tag =
          Number.isInteger(r.room) && r.room >= 0
            ? ' [Indoors]'
            : r.boatId !== null && r.boatId !== undefined
              ? ' [Boat]'
              : ''
        const pin = document.createElement('button')
        pin.type = 'button'
        pin.className = 'pin player-pin'
        pin.dataset.playerId = String(r.id ?? '')
        pin.textContent = (r.name || 'Traveler') + tag
        pin.onclick = () => {
          const route = panel.querySelector('.route')
          route.hidden = false
          route.replaceChildren()
          selectPin(pin)
          addRouteAction(route, 'Teleport to ' + (r.name || 'Traveler'), () => onMeetPlayer?.(r))
          route.scrollIntoView({ block: 'nearest' })
        }
        mapPlayersEl.appendChild(pin)
      }
    }
  }
  function paused(complete = false) {
    show(`<div class="pause-window">
      <div class="ornament">✧</div><h1>${complete ? 'The Seven Lights' : 'Veil of Lanterns'}</h1>
      <p>${complete ? 'All seven spirits have returned. Their lights now shine above King’s Landing. Explore freely or revisit the islands from your map.' : 'Follow the gold diamond to find the seven spirit lanterns. Some are hidden inside buildings.'}</p>
      <div class="instructions">
        <span>Move</span><b>W A S D</b><span>Look around</span><b>Drag or arrow keys</b>
        <span>Run · Jump</span><b>Shift · Space</b><span>Enter · Collect · Sail</span><b>E</b>
        <span>Sit by a bench · Stand up</span><b>E</b>
        <span>Zoom camera</span><b>Scroll</b><span>Map and teleport</span><b>M</b>
        <span>Sound · Pause</span><b>F · Esc</b>
      </div>
      <button class="primary" id="resume">Resume exploring</button>
      <button id="goMap">World map</button>
      <button id="return">Return to King’s Landing</button>
      <button id="resetProgress" class="reset-btn">Reset local progress</button>
      </div>`)
    $('resume').onclick = close
    $('goMap').onclick = map
    $('return').onclick = () => {
      close()
      travel(destinations[0])
    }
    let resetArmed = false
    const resetBtn = $('resetProgress')
    resetBtn.onclick = () => {
      if (!resetArmed) {
        resetArmed = true
        resetBtn.classList.add('armed')
        resetBtn.textContent = 'Click again to reset local progress'
        return
      }
      if (onResetProgress) {
        onResetProgress()
      } else {
        progress.found.length = 0
        progress.visited.splice(0, progress.visited.length, 'King’s Landing')
        try {
          localStorage.removeItem('lanterns-progress-v1')
        } catch {}
      }
      close()
    }
  }
  const joinScreen = createJoinScreen({ stop })
  $('mapButton').onclick = map
  $('pause').onclick = () => paused()
  panel.onpointerdown = (e) => {
    if (e.target === panel) close()
  }
  return { map, paused, close, joinScreen, showJoin: joinScreen.open }
}
