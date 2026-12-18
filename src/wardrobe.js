import * as T from 'three'
import { traveler } from './traveler.js'
import { randomAvatar, sanitizeAvatar } from './avatar.js'

const STORE = 'lanterns-avatar-v2'
const LEGACY_STORE = 'lanterns-avatar-v1'

export function loadAvatar() {
  try {
    const raw = localStorage.getItem(STORE) ?? localStorage.getItem(LEGACY_STORE)
    const saved = raw && JSON.parse(raw)
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return sanitizeAvatar(saved)
  } catch {}
  return randomAvatar()
}

export function saveAvatar(avatar) {
  try {
    localStorage.setItem(STORE, JSON.stringify(sanitizeAvatar(avatar)))
  } catch {}
}

// The join screen and the in-game dialog share a single full-body preview.
let instance
export function wardrobe() {
  instance ??= createWardrobe()
  return instance
}

function createWardrobe() {
  const element = document.getElementById('travelerPreview')
  const canvas = document.getElementById('travelerCanvas')
  const gender = document.getElementById('travelerGender')
  const button = document.getElementById('randomizeAvatar')
  let value = loadAvatar()
  let onRoll = null
  let renderer, scene, camera, figure
  let frame = 0
  let last = 0
  let clock = 0
  let yaw = Math.PI
  let drag = null

  function randomize(body) {
    value = randomAvatar(Math.random, value, body)
    yaw = Math.PI
    rebuild()
    onRoll?.({ ...value })
  }
  const selectedGender = () => gender.querySelector('input:checked')?.value
  gender.addEventListener('change', (e) => randomize(e.target.value))
  button.addEventListener('click', () => randomize(selectedGender()))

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
    const sun = new T.DirectionalLight(0xfff0db, 2.05)
    sun.position.set(-2.5, 3, 4)
    const fill = new T.DirectionalLight(0xd3e4ff, 0.82)
    fill.position.set(3, 1, 3)
    const rim = new T.DirectionalLight(0xffdbad, 2.6)
    rim.position.set(2, 3, -3)
    scene.add(sun, fill, rim, new T.HemisphereLight(0xfff5ff, 0xd4bdb5, 1.04))
    const floor = new T.Mesh(
      new T.CircleGeometry(0.64, 40),
      new T.MeshBasicMaterial({ color: 0x0b1130, transparent: true, opacity: 0.55 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.scale.y = 0.5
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
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const ratio = renderer.getPixelRatio()
    if (canvas.width === Math.floor(w * ratio) && canvas.height === Math.floor(h * ratio)) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const distance = Math.max(2.12, 1.09 / camera.aspect) / (2 * Math.tan(camera.fov * Math.PI / 360))
    camera.position.set(0, 1.11, distance)
    camera.lookAt(0, 0.93, 0)
    camera.updateProjectionMatrix()
  }

  function tick(now) {
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
    last = now
    clock += dt
    resize()
    figure.root.rotation.y = yaw
    figure.update(clock, dt, 0, false, false, null)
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

  function start(container, avatar, onRandomize) {
    stop()
    container.append(element)
    value = sanitizeAvatar(avatar)
    for (const option of gender.elements) option.checked = option.value === value.body
    onRoll = onRandomize
    yaw = Math.PI
    if (!setup()) return
    rebuild()
    last = 0
    frame = requestAnimationFrame(tick)
  }
  function stop() {
    cancelAnimationFrame(frame)
    drag = null
    onRoll = null
  }

  return {
    get value() { return { ...value } },
    setBusy(busy) {
      gender.disabled = busy
      button.disabled = busy
    },
    start,
    stop,
  }
}
