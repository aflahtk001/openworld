import * as T from 'three'
import { traveler } from './traveler.js'
import {
  BOOT_COLORS,
  CLOTH_COLORS,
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
    label: 'Body',
    rows: [
      { key: 'body', label: 'Build', options: [['male', 'Male'], ['female', 'Female']] },
      { key: 'skin', label: 'Skin', named: SKIN_TONES },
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
      { key: 'hatColor', label: 'Color', colors: HAT_COLORS },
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
      { key: 'cloakColor', label: 'Cloak color', colors: CLOTH_COLORS },
      { key: 'emblem', label: 'Emblem', options: [['none', 'None'], ['star', 'Star'], ['sun', 'Sun'], ['crown', 'Crown'], ['tree', 'Tree']] },
      { key: 'scarf', label: 'Scarf', options: [['none', 'None'], ['scarf', 'Scarf']] },
      { key: 'scarfColor', label: 'Scarf color', colors: SCARF_COLORS },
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
  const stage = el('div', { class: 'wardrobe-stage' }, canvas, motionBar)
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
    motionTime = 0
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
    renderRows()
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
      const group = el('div', { class: 'wardrobe-choices', role: 'radiogroup', 'aria-label': row.label })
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
    const next = sanitizeAvatar({ ...value, ...patch })
    if (patch.body === 'female') next.beard = 'none'
    if (JSON.stringify(next) === JSON.stringify(value)) return
    value = next
    renderRows()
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
  let motionTime = 0
  let yaw = Math.PI - 0.45
  let drag = null

  function setup() {
    if (renderer) return true
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      return false
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    scene = new T.Scene()
    camera = new T.PerspectiveCamera(28, 1, 0.1, 50)
    camera.position.set(0, 1.12, 4.6)
    camera.lookAt(0, 0.92, 0)
    const sun = new T.DirectionalLight(0xffdcc3, 2.1)
    sun.position.set(2.5, 4, 3)
    const fill = new T.DirectionalLight(0xffb3af, 0.6)
    fill.position.set(-3, 2, -2)
    scene.add(sun, fill, new T.HemisphereLight(0xd6dcff, 0x9178b9, 1.5))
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
    figure = traveler({ avatar: value })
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
    motionTime += dt
    resize()
    if (figure) {
      figure.root.rotation.y = yaw
      const emote = motion === 'wave' || motion === 'dance' ? motion : null
      figure.update(clock, dt, motion === 'walk' ? 2.2 : 0, false, false, emote)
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
