import * as T from 'three'
import { traveler } from './traveler.js'
import {
  BOOT_COLORS,
  CLOTH_COLORS,
  EYE_COLORS,
  HAIR_COLORS,
  HAT_COLORS,
  SCARF_COLORS,
  SKIN_TONES,
  TRIM_COLORS,
  defaultAvatar,
  randomAvatar,
  sanitizeAvatar,
} from './avatar.js'

const STORE = 'lanterns-avatar-v2'
const LEGACY_STORE = 'lanterns-avatar-v1'

export function hasSavedAvatar() {
  try {
    return Boolean(localStorage.getItem(STORE) || localStorage.getItem(LEGACY_STORE))
  } catch {
    return false
  }
}
export function loadAvatar() {
  try {
    const raw = localStorage.getItem(STORE) ?? localStorage.getItem(LEGACY_STORE)
    return sanitizeAvatar(raw ? JSON.parse(raw) : null)
  } catch {
    return defaultAvatar()
  }
}
export function saveAvatar(avatar) {
  try {
    localStorage.setItem(STORE, JSON.stringify(sanitizeAvatar(avatar)))
  } catch {}
}

const SECTIONS = [
  {
    id: 'body',
    label: 'Face & body',
    rows: [
      { key: 'body', label: 'Build', options: [['male', 'Male'], ['female', 'Female']] },
      { key: 'face', label: 'Face shape', options: [['natural', 'Natural'], ['angular', 'Angular'], ['soft', 'Soft']] },
      { key: 'skin', label: 'Skin tone', named: SKIN_TONES },
      { key: 'eyes', label: 'Eye color', named: EYE_COLORS },
    ],
  },
  {
    id: 'hair',
    label: 'Hair',
    rows: [
      { key: 'hair', label: 'Style', options: [['short', 'Short'], ['long', 'Long'], ['braid', 'Braid'], ['bun', 'Bun'], ['shaved', 'Shaved']] },
      { key: 'hairColor', label: 'Color', colors: HAIR_COLORS },
      { key: 'beard', label: 'Beard', options: [['none', 'None'], ['stubble', 'Stubble'], ['full', 'Full']], only: 'male' },
    ],
  },
  {
    id: 'head',
    label: 'Headwear',
    rows: [
      { key: 'hat', label: 'Style', options: [['none', 'None'], ['straw', 'Straw'], ['felt', 'Felt'], ['hood', 'Hood'], ['circlet', 'Circlet']] },
      { key: 'hatColor', label: 'Color', colors: HAT_COLORS, requires: 'hat' },
    ],
  },
  {
    id: 'outfit',
    label: 'Outfit',
    rows: [
      { key: 'top', label: 'Top', options: [['tunic', 'Tunic'], ['doublet', 'Doublet']] },
      { key: 'topColor', label: 'Top color', colors: CLOTH_COLORS },
      { key: 'lower', label: 'Bottom', options: [['trousers', 'Trousers'], ['gown', 'Gown']] },
      { key: 'lowerColor', label: 'Bottom color', colors: CLOTH_COLORS },
      { key: 'boots', label: 'Boots', colors: BOOT_COLORS },
      { key: 'trim', label: 'Details', colors: TRIM_COLORS },
    ],
  },
  {
    id: 'cloak',
    label: 'Cloak',
    rows: [
      { key: 'cloak', label: 'Cloak', options: [['none', 'None'], ['short', 'Short'], ['long', 'Long']] },
      { key: 'cloakColor', label: 'Cloak color', colors: CLOTH_COLORS, requires: 'cloak' },
      { key: 'emblem', label: 'Emblem', requires: 'cloak', options: [['none', 'None'], ['star', 'Star'], ['sun', 'Sun'], ['crown', 'Crown'], ['tree', 'Tree']] },
      { key: 'scarf', label: 'Scarf', options: [['none', 'None'], ['scarf', 'Scarf']] },
      { key: 'scarfColor', label: 'Scarf color', colors: SCARF_COLORS, requires: 'scarf' },
    ],
  },
]
const MOTIONS = [
  ['idle', 'Stand'],
  ['walk', 'Walk'],
  ['wave', 'Wave'],
  ['dance', 'Dance'],
]

const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v
    else if (k === 'dataset') Object.assign(node.dataset, v)
    else if (k in node) node[k] = v
    else node.setAttribute(k, v)
  }
  node.append(...children)
  return node
}

let instance = null
// One wardrobe is shared by the join screen and the in-game dressing room,
// so only one preview renderer ever exists.
export function wardrobe() {
  instance ??= createWardrobe()
  return instance
}

function createWardrobe() {
  let value = loadAvatar()
  let tab = 'body'
  let motion = 'idle'
  const listeners = new Set()

  const canvas = el('canvas', { class: 'wardrobe-canvas', 'aria-label': 'Character preview. Drag to turn.' })
  const motionBar = el('div', { class: 'wardrobe-motions', role: 'group', 'aria-label': 'Preview motion' })
  const views = el('div', { class: 'wardrobe-views', role: 'group', 'aria-label': 'Camera view' })
  for (const [id, label] of [['face', 'Face'], ['full', 'Full body'], ['back', 'Back']]) {
    views.append(el('button', { type: 'button', class: 'wardrobe-chip', dataset: { view: id }, textContent: label }))
  }
  const stage = el('div', { class: 'wardrobe-stage' }, views, el('div', { class: 'wardrobe-frame' }, canvas), motionBar)
  const tabs = el('div', { class: 'wardrobe-tabs', role: 'tablist', 'aria-label': 'Outfit sections' })
  const rows = el('div', { class: 'wardrobe-rows' })
  const randomBtn = el('button', { type: 'button', class: 'wardrobe-tool', textContent: 'Randomize' })
  const resetBtn = el('button', { type: 'button', class: 'wardrobe-tool', textContent: 'Reset' })
  const panel = el('div', { class: 'wardrobe-panel' }, tabs, rows, el('div', { class: 'wardrobe-tools' }, randomBtn, resetBtn))
  const element = el('div', { class: 'wardrobe' }, stage, panel)

  for (const [id, label] of MOTIONS) {
    motionBar.append(el('button', { type: 'button', class: 'wardrobe-chip', dataset: { motion: id }, textContent: label }))
  }
  motionBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-motion]')
    if (!btn) return
    motion = btn.dataset.motion
    if (motion !== 'idle' && view === 'face') setView('full')
    syncMotion()
  })
  function syncMotion() {
    for (const b of motionBar.children) b.setAttribute('aria-pressed', String(b.dataset.motion === motion))
  }

  for (const section of SECTIONS) {
    tabs.append(el('button', { type: 'button', role: 'tab', class: 'wardrobe-tab', dataset: { tab: section.id }, textContent: section.label }))
  }
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]')
    if (!btn) return
    tab = btn.dataset.tab
    if (tab !== 'outfit' && tab !== 'cloak') {
      motion = 'idle'
      syncMotion()
    }
    setView(tab === 'cloak' ? 'back' : tab === 'outfit' ? 'full' : 'face')
    renderRows()
  })
  tabs.addEventListener('keydown', e => {
    const i = SECTIONS.findIndex(section => section.id === tab)
    const count = SECTIONS.length
    const index = { ArrowLeft: (i + count - 1) % count, ArrowRight: (i + 1) % count, Home: 0, End: count - 1 }[e.key]
    if (index === undefined) return
    e.preventDefault()
    tabs.children[index].click()
    tabs.children[index].focus()
  })

  function swatch(key, hex, label) {
    return el('button', {
      type: 'button',
      class: 'swatch',
      dataset: { key, value: hex },
      style: `--swatch:${hex}`,
      title: label,
      'aria-label': label,
    })
  }
  function renderRows() {
    for (const b of tabs.children) {
      const on = b.dataset.tab === tab
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    }
    const section = SECTIONS.find((s) => s.id === tab)
    rows.replaceChildren()
    for (const row of section.rows) {
      if (row.only && value.body !== row.only) continue
      if (row.requires && value[row.requires] === 'none') continue
      const group = el('div', { class: 'wardrobe-choices', role: 'group', 'aria-label': row.label })
      if (row.options) {
        for (const [v, text] of row.options) {
          group.append(el('button', { type: 'button', class: 'wardrobe-chip', dataset: { key: row.key, value: v }, textContent: text }))
        }
      } else if (row.named) {
        for (const [name, hex] of Object.entries(row.named)) group.append(swatch(row.key, name, name[0].toUpperCase() + name.slice(1)))
        for (const b of group.children) b.style.setProperty('--swatch', row.named[b.dataset.value])
      } else {
        for (const hex of row.colors) group.append(swatch(row.key, hex, hex))
        const picker = el('input', { type: 'color', dataset: { key: row.key }, 'aria-label': row.label + ' custom color' })
        group.append(el('label', { class: 'swatch custom', title: 'Any color' }, picker))
      }
      rows.append(el('div', { class: 'wardrobe-row' }, el('span', { class: 'wardrobe-label', textContent: row.label }), group))
    }
    syncRows()
  }
  function syncRows() {
    for (const b of rows.querySelectorAll('[data-key][data-value]')) {
      b.setAttribute('aria-pressed', String(value[b.dataset.key] === b.dataset.value))
    }
    for (const picker of rows.querySelectorAll('input[type=color]')) {
      const current = value[picker.dataset.key]
      picker.value = current
      const known = [...picker.closest('.wardrobe-choices').querySelectorAll('[data-value]')].some((b) => b.dataset.value === current)
      picker.parentElement.setAttribute('aria-pressed', String(!known))
      picker.parentElement.style.setProperty('--swatch', current)
    }
  }
  function change(patch) {
    if (Object.keys(patch).length === 1 && patch.body && patch.body !== value.body) {
      const previous = defaultAvatar(value.body), next = defaultAvatar(patch.body)
      for (const key of ['hair', 'lower']) {
        if (value[key] === previous[key]) patch[key] = next[key]
      }
    }
    const next = sanitizeAvatar({ ...value, ...patch })
    if (JSON.stringify(next) === JSON.stringify(value)) return
    const rebuildRows = ['body', 'cloak', 'scarf', 'hat'].some(k => next[k] !== value[k])
    value = next
    // Preserve the native color picker and keyboard focus during live changes.
    if (rebuildRows) renderRows()
    else syncRows()
    rebuild()
    for (const fn of listeners) fn(value)
  }
  rows.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-key]')
    if (btn) change({ [btn.dataset.key]: btn.dataset.value })
  })
  rows.addEventListener('input', (e) => {
    if (e.target.matches('input[type=color]')) change({ [e.target.dataset.key]: e.target.value })
  })
  randomBtn.addEventListener('click', () => change(randomAvatar()))
  resetBtn.addEventListener('click', () => change(defaultAvatar(value.body)))

  // Preview
  let renderer = null
  let scene = null
  let camera = null
  let figure = null
  let running = false
  let frame = 0
  let last = 0
  let clock = 0
  let view = 'face'
  let yaw = Math.PI
  let drag = null
  const focus = new T.Vector3()
  function setView(id) {
    view = id
    yaw = id === 'back' ? 0 : Math.PI
    for (const b of views.children) b.setAttribute('aria-pressed', String(b.dataset.view === view))
  }
  views.addEventListener('click', e => {
    const btn = e.target.closest('[data-view]')
    if (btn) setView(btn.dataset.view)
  })
  setView(view)

  function setup() {
    if (renderer) return true
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      return false
    }
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
    scene = new T.Scene()
    camera = new T.PerspectiveCamera(28, 1, 0.1, 50)
    camera.position.set(0, 1.12, 4.6)
    camera.lookAt(0, 0.92, 0)
    const sun = new T.DirectionalLight(0xfff0db, 2.05)
    sun.position.set(-2.5, 3, 4)
    const fill = new T.DirectionalLight(0xd3e4ff, 0.82)
    fill.position.set(3, 1, 3)
    const rim = new T.DirectionalLight(0xffdbad, 2.6)
    rim.position.set(2, 3, -3)
    scene.add(sun, fill, rim, new T.HemisphereLight(0xfff5ff, 0xd4bdb5, 1.04))
    const floor = new T.Mesh(
      new T.CircleGeometry(0.85, 40),
      new T.MeshBasicMaterial({ color: 0x0b1130, transparent: true, opacity: 0.55 }),
    )
    floor.rotation.x = -Math.PI / 2
    scene.add(floor)
    return true
  }
  function rebuild() {
    if (!scene) return
    figure?.dispose()
    figure = traveler({ avatar: value, preview: true })
    figure.root.rotation.y = yaw
    figure.shadow.position.y = 0.005
    scene.add(figure.root, figure.shadow)
  }
  function resize() {
    if (!renderer) return
    const w = canvas.clientWidth || 260,
      h = canvas.clientHeight || 340
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = w / h < 0.62 ? 34 : 28
      camera.updateProjectionMatrix()
    }
  }
  function tick(now) {
    if (!running) return
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
    last = now
    clock += dt
    resize()
    if (figure) {
      figure.root.rotation.y = yaw
      const emote = motion === 'wave' || motion === 'dance' ? motion : null
      figure.update(clock, dt, motion === 'walk' ? 2.2 : 0, false, false, emote)
      const portrait = view === 'face'
      const hat = value.hat === 'felt' || value.hat === 'straw'
      if (portrait) {
        figure.head.getWorldPosition(focus)
        focus.y += hat ? 0.115 : 0.078
      } else focus.set(0, 0.93, 0)
      const height = portrait ? (hat ? 0.54 : 0.395) : 2.12
      const width = portrait ? (hat ? 0.63 : 0.33) : 1.09
      const distance = Math.max(height, width / camera.aspect) / (2 * Math.tan(camera.fov * Math.PI / 360))
      camera.position.set(0, focus.y + (portrait ? 0.048 : 0.18), distance)
      camera.lookAt(focus)
    }
    renderer.render(scene, camera)
  }
  canvas.addEventListener('pointerdown', (e) => {
    drag = { id: e.pointerId, x: e.clientX }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    yaw += (e.clientX - drag.x) * 0.012
    drag.x = e.clientX
  })
  canvas.addEventListener('lostpointercapture', () => (drag = null))

  function start() {
    if (running || !setup()) return
    tab = 'body'
    motion = 'idle'
    setView('face')
    renderRows()
    syncMotion()
    if (!figure) rebuild()
    running = true
    last = 0
    frame = requestAnimationFrame(tick)
  }
  function stop() {
    running = false
    cancelAnimationFrame(frame)
  }

  renderRows()
  syncMotion()
  return {
    element,
    get value() {
      return { ...value }
    },
    set(next) {
      value = sanitizeAvatar(next)
      renderRows()
      rebuild()
    },
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    mount(container) {
      if (container && element.parentElement !== container) container.append(element)
    },
    start,
    stop,
  }
}
