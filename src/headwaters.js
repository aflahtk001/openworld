import { MathUtils } from 'three'
import { bounds } from './bounds.js'

const { abs, cos, hypot, max, min, sin } = Math
const { lerp, smoothstep: smooth } = MathUtils

// The lip and the outlets lie on terrain vertices. Local u points east,
// v runs upstream from the lip, and outlet pairs are [offset, half-width].
export const gridStep = 1.5
export const basins = [
  {
    name: 'Mistveil Falls',
    x: -157.5,
    z: -240,
    level: 29,
    radius: 30,
    length: 28.5,
    stream: 21,
    rise: 13,
    slope: 20,
    outlets: [
      [-18, 3],
      [-1.5, 6],
      [12, 3],
    ],
  },
  {
    name: 'Jade Falls',
    x: -87,
    z: -43.5,
    level: 21,
    radius: 21,
    length: 22.5,
    stream: 16.5,
    rise: 10,
    slope: 6,
    outlets: [
      [-12, 3],
      [0, 4.5],
      [12, 1.5],
    ],
  },
  {
    name: 'Lake Willow',
    x: -265.5,
    z: -88.5,
    level: 19,
    radius: 16.5,
    length: 18,
    stream: 15,
    rise: 9,
    slope: 17,
    outlets: [[0, 4.5]],
  },
  ...[-1, 1].map((side) => ({
    name: 'Sakura Bay',
    x: side * 51,
    z: -34.5,
    level: side < 0 ? 23 : 26,
    radius: 6,
    length: 16.5,
    stream: 12,
    rise: 7,
    slope: 3,
    outlets: [[0, 3]],
  })),
]

export function lakeArrival(b) {
  return {
    x: b.x + b.radius * 0.8,
    z: b.z - 5,
    heading: -Math.atan2(b.radius * 0.8, b.length * 0.54),
  }
}

export function basinAt(x, z, margin = 0) {
  if (z > -34.5 + margin || x > 57 + margin) return null
  for (const b of basins) {
    const v = b.z - z
    if (v >= -margin && v <= b.length + b.stream + margin && abs(x - b.x) <= b.radius + margin) return b
  }
  return null
}

export function streamCenter(b, v) {
  const f = (v - b.length) / b.stream
  return min(5, b.radius * 0.23) * sin(f * 5.5 + b.x * 0.5)
}

// Alternating rapids and shelves between the mountain spring and the lake.
function riseAt(b, v) {
  const t = (v - b.length) / b.stream
  return b.rise * (0.39 * smooth(t, 0, 0.36) + 0.22 * smooth(t, 0.28, 0.7) + 0.39 * smooth(t, 0.66, 1))
}

function shelfWidth(b, v) {
  const neck = min(6 + b.radius * 0.17, b.radius)
  return lerp(b.radius, neck, smooth(v, b.length * 0.58, b.length + 6))
}

export function surfaceLevel(b, v) {
  if (v <= b.length) return b.level
  const row = Math.floor(v / gridStep) * gridStep
  return b.level + lerp(riseAt(b, row), riseAt(b, row + gridStep), (v - row) / gridStep)
}

export function waterLevel(x, z) {
  const b = basinAt(x, z)
  if (!b || abs(x - b.x) > shelfWidth(b, b.z - z) + 0.5) return 0
  return surfaceLevel(b, b.z - z)
}

// Sculpt the lake bed, stream, ridges and downstream cliff directly into
// the walkable height field. The water mesh intersects the same triangles.
export function shapeBasins(x, z, ground) {
  if (z > -21 || x > 70) return ground
  for (const b of basins) {
    const u = x - b.x,
      v = b.z - z
    const { radius, length, stream, slope, level, rise } = b
    const end = length + stream
    const back = min(28, b.z - end - bounds.north)
    if (abs(u) >= radius + slope || v <= -13 || v >= end + back) continue
    const rough = 0.5 * sin(x * 0.51 + z * 0.36) + 0.31 * cos(x * 0.32 - z * 0.64) + 0.19 * sin(x * 1.7)
    const shelf = shelfWidth(b, v)
    const rim = max(0, abs(u) - shelf)
    let outlet = Infinity
    for (const [center, width] of b.outlets) outlet = min(outlet, abs(u - center) - width)
    if (v < 0) {
      // Leave space under the falling water and carve a deep plunge pool.
      const toe = 1.5 + smooth(outlet, 0, 4.5) * (6 + rough * 3)
      const face = (level + 2) * (1 - smooth(-v, 0, toe)) * (1 - smooth(rim, 0, slope))
      const scour = (1 - smooth(-v, 6, 13)) * (1 - smooth(rim, 0, slope))
      ground = max(lerp(ground, -2, scour), face - 2)
      continue
    }
    const wide = radius * (0.79 + 0.07 * rough + 0.035 * sin(x * 0.58))
    const lake = (hypot(u / wide, (v / length - 0.55) / 0.48) - 1) * min(wide, length * 0.48)
    const channel = max(outlet - v * 0.085, v - length * 0.56)
    const creek = max(
      abs(u - streamCenter(b, v)) - min(2.6, radius * 0.36) + rough * 0.45,
      length * 0.78 - v,
      v - end + 1.4,
    )
    const bank = v === 0 ? outlet : min(lake, channel, creek)
    const ridge = smooth(v, length * 0.65, end) * (0.64 + 0.28 * sin(u * 0.38 + v * 0.12) + rough * 0.27)
    const cliffs = 1.2 + 1.12 * rough + rise * ridge
    const shore = min(1.15, bank * 0.75) + smooth(bank, 1.3, 6) * cliffs
    const bed = max(-2.85, bank * (v > length ? 0.46 : 0.65))
    const h = level + riseAt(b, v) + (bank < 0 ? bed : shore)
    const edge = hypot(rim / (slope + radius - shelf), max(0, v - end) / back)
    const ridgeNoise = rough * 0.44 + sin(x * 0.24 + z * 0.14) * 0.39
    ground = lerp(h, ground, smooth(edge + ridgeNoise * edge * (1 - edge), 0, 1))
  }
  return ground
}
