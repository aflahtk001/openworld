import * as T from 'three'

// Real human bodies: MakeHuman's clothed figure, fitted to the traveler's
// joints in the bind pose (arms held slightly out) and skinned with its own
// anatomical weights. See assets/avatars/CREDITS.md for sources and layout.

const { sin, cos, max, floor, PI: pi } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const BIND_ARM = 0.42
export const BONES = ['pelvis', 'spine', 'chest', 'neck',
  'rHip', 'rKnee', 'rAnkle', 'rToe', 'rShoulder', 'rElbow', 'rWrist', 'rKnuckle', 'rTip', 'rThumb',
  'lHip', 'lKnee', 'lAnkle', 'lToe', 'lShoulder', 'lElbow', 'lWrist', 'lKnuckle', 'lTip', 'lThumb']
export const BUILD = {
  male: { hipW: 0.096, shoulderW: 0.187, wrist: 0.034 },
  female: { hipW: 0.1, shoulderW: 0.163, wrist: 0.03 },
}
const LOW = 0.78, STEP = 0.01

/** Reads bodies.bin into `figure(body, crowd)`. */
export function openBodies(bytes) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const [count, levels, turns] = new Uint16Array(buffer, 0, 4)
  let at = 8
  const take = (Type, length) => {
    const data = new Type(buffer, at, length)
    at += data.byteLength
    return data
  }
  const joints = take(Float32Array, 2 * 4 * 3)
  const outline = take(Uint16Array, 2 * 2 * levels * turns)
  const text = new TextDecoder()
  const parts = { male: {}, female: {} }
  for (let p = 0; p < count; p++) {
    const name = text.decode(take(Uint8Array, 16)).replace(/\0+$/, '')
    const [points, corners] = take(Uint16Array, 2)
    const index = new T.BufferAttribute(take(Uint16Array, corners), 1)
    const uv = new T.BufferAttribute(take(Uint16Array, points * 2), 2, true)
    const skinIndex = new T.BufferAttribute(take(Uint8Array, points * 4), 4)
    const skinWeight = new T.BufferAttribute(take(Uint8Array, points * 4), 4, true)
    for (const body of ['male', 'female']) {
      const position = Float32Array.from(take(Int16Array, points * 3), (v) => v / 20000)
      const packed = take(Int8Array, points * 4)
      const geometry = new T.BufferGeometry()
      geometry.setIndex(index)
      geometry.setAttribute('position', new T.BufferAttribute(position, 3))
      geometry.setAttribute('normal', new T.BufferAttribute(packed, 4, true))
      geometry.setAttribute('uv', uv)
      geometry.setAttribute('skinIndex', skinIndex)
      geometry.setAttribute('skinWeight', skinWeight)
      geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.5)
      parts[body][name] = geometry
    }
    at += (4 - (at % 4)) % 4
  }

  // How far the clothed trunk reaches at a height and angle, measured from the front.
  function reach(body, layer, y, angle) {
    const start = ((body === 'female' ? 2 : 0) + layer) * levels * turns
    const v = clamp((y - LOW) / STEP, 0, levels - 1.001), i = floor(v), f = v - i
    const u = (((angle / (2 * pi)) % 1) + 1) % 1 * turns, j = floor(u) % turns, g = u - floor(u), k = (j + 1) % turns
    const cell = (a, b) => outline[start + a * turns + b]
    return ((cell(i, j) * (1 - g) + cell(i, k) * g) * (1 - f) + (cell(i + 1, j) * (1 - g) + cell(i + 1, k) * g) * f) / 50000
  }

  const cache = new Map()
  // `crowd` picks lighter clothes for people seen from a distance.
  return function figure(body, crowd = false) {
    const key = body + (crowd ? '-crowd' : '')
    if (!cache.has(key)) {
      const set = parts[body], base = body === 'female' ? 12 : 0
      const joint = (n) => [...joints.slice(base + n * 3, base + n * 3 + 3)]
      const knuckle = joint(0)
      cache.set(key, {
        shirt: set[crowd ? 'shirt-far' : 'shirt'], trousers: set[crowd ? 'trousers-far' : 'trousers'],
        boots: set.boots, neck: set.neck, rHand: set.rHand, lHand: set.lHand,
        crowd, build: BUILD[body],
        knuckle, tip: joint(1).map((v, i) => v - knuckle[i]), thumb: joint(2),
        surface: (y, angle, clothed = false) => reach(body, clothed ? 1 : 0, y, angle),
      })
    }
    return cache.get(key)
  }
}

// A band wrapped around the trunk, following the cloth beneath it.
export function band(shape, low, high, thick, { segments = 44, tilt = 0 } = {}) {
  const rows = [[low, 0.001], [low + 0.003, thick], [high - 0.003, thick], [high, 0.001]]
  const position = [], index = [], uv = []
  rows.forEach(([y, out], j) => {
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * pi * 2
      const r = max(shape.surface(low, a, true), shape.surface((low + high) / 2, a, true), shape.surface(high, a, true)) + out + 0.002
      position.push(sin(a) * r, y + tilt * cos(a), -cos(a) * r)
      uv.push((i / segments) * 6, j / 3)
      if (j && i) {
        const n = (segments + 1) * j + i
        index.push(n - 1, n - segments - 2, n, n, n - segments - 2, n - segments - 1)
      }
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return geometry
}
