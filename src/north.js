import { MathUtils } from 'three'
import { valley } from './bounds.js'

const { sin, cos, abs, floor, max, min } = Math
const { lerp, smoothstep: smooth } = MathUtils

// Independent seeds for tree placement and for the shared needle textures.
export function generator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Continuous fields keep the borders between meadow, scrub and woodland
// irregular. High and low frequencies set the size of groves and their gaps.
function hash(x, z) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function noise(x, z, size) {
  const i = floor(x / size),
    j = floor(z / size)
  const u = smooth(x / size - i, 0, 1),
    v = smooth(z / size - j, 0, 1)
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

function patch(x, z, w, d) {
  return 1 - smooth((x / w) ** 2 + (z / d) ** 2, 0.28, 1)
}

export function openness(x, z) {
  const u = x + 9 * sin(z * 0.08),
    v = z + 6 * cos(x * 0.053)
  return max(
    patch(u + 119, v + 427, 121, 109),
    patch(u - 301, v + 405, 99, 71),
    patch(u + 488, v + 363, 119, 57),
    patch(u - 664, v + 492, 77, 96),
    patch(u + 284, v + 547, 142, 52),
  )
}

// Overlapping, wind-eroded spurs. Parameters are centre, two radii, rise.
const ridges = [
  [-692, -533, 121, 104, 74],
  [-585, -564, 100, 83, 53],
  [-460, -508, 94, 101, 61],
  [-350, -565, 82, 61, 36],
  [-162, -554, 119, 72, 64],
  [-97, -542, 64, 60, 42],
  [103, -450, 61, 72, 34],
  [151, -565, 96, 75, 51],
  [239, -455, 51, 58, 24],
  [287, -563, 119, 117, 77],
  [360, -548, 81, 85, 52],
  [485, -583, 88, 47, 32],
  [636, -348, 91, 72, 43],
  [742, -475, 61, 124, 56],
]

export function northernHeight(x, z, water, base, road) {
  const blend = smooth(valley.north - z, 0, 36) * smooth(water, 0, 24)
  if (!blend) return base
  const plain = openness(x, z)
  const rolling = 3.8 + 11 * noise(x, z, 65) + 3.8 * noise(x + 84, z, 28)
  const drifts = sin(x * 0.12 + z * 0.032) * 0.15 + cos(z * 0.16) * 0.15
  const low = lerp(rolling, 5.1 + drifts, plain)
  const u = x + 7 * sin(0.071 * z) + 4 * sin(x * 0.077 + z * 0.05)
  const v = z + 5 * sin(0.063 * x)
  let rise = 0
  for (const [cx, cz, w, d, h] of ridges) {
    if (abs(u - cx) > w || abs(v - cz) > d) continue
    const dx = abs(u - cx) / w,
      dz = abs(v - cz) / d
    const r = max(dx, dz) + 0.4 * min(dx, dz)
    rise = max(rise, h * (1 - r) * smooth(1 - r, 0, 0.36))
  }
  // Leave a broad saddle and a gentler approach on the climbing trail.
  const saddle = patch(x - 303, z + 522, 48, 33)
  const rock = (noise(x, z, 11) - 0.5) * 6 + (noise(x + 9, z, 5) - 0.5) * 2
  const roughness = smooth(road, 1.5, 6) * smooth(rise, 5, 28)
  const height = lerp(low + rise + rock * roughness, 39 + drifts, saddle)
  return lerp(base, height, blend)
}

// Ochre grass on the exposed foothills, with snow retained on high ground.
export function heath(x, z, h) {
  if (z >= valley.north || h < 0.5 || h > 33) return 0
  const wind = max(
    patch(x + 513, z + 387, 200, 112),
    patch(x - 315, z + 431, 145, 128),
    patch(x - 664, z + 480, 105, 114),
  )
  const cover = smooth(noise(x, z, 30) * 0.7 + noise(x, z, 8) * 0.3, 0.27, 0.69)
  return wind * cover * smooth(valley.north - z, 0, 27) * smooth(h, 0.5, 4) * (1 - smooth(h, 18, 33))
}

// Groves in the lee of the ridges. Keep open uplands and lakeshores separate
// from the stretches of trail that wind between close stands of evergreens.
export const snowWoods = [
  [-622, -433, 103, 81],
  [175, -398, 59, 85],
  [421, -427, 62, 76],
]

export function woodland(x, z) {
  if (z >= valley.north) return 0
  let density = 0
  for (const [cx, cz, w, d] of snowWoods) {
    if (abs(x - cx) < w && abs(z - cz) < d) density = max(density, patch(x - cx, z - cz, w, d))
  }
  return density
}

// Trunk setback is measured from the centre line. Branches can reach closer.
export function trailSetback(x, z) {
  return 3.5 - 1.38 * woodland(x, z)
}

export function treeCover(x, z, h) {
  const grove = noise(x + 136, z - 312, 51) * 0.66 + noise(x, z, 19) * 0.34
  const thicket = max(
    patch(x + 612, z + 430, 114, 93),
    patch(x - 170, z + 363, 48, 46),
    patch(x - 445, z + 388, 65, 65),
  )
  const density = max(thicket * 0.85, smooth(grove, 0.29, 0.72))
  return density * (1 - openness(x, z)) * (1 - smooth(h, 21, 35))
}
