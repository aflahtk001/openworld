import * as T from 'three'
import { basinAt, gridStep, shapeBasins, waterLevel } from './headwaters.js'
import { bounds, valley } from './bounds.js'
import { crossings, landmarks, lodges, outposts, ponds, trails } from './frontier.js'

const { abs, cos, hypot, max, min, PI: pi, sin } = Math
const { clamp } = T.MathUtils
export { bounds }
export const snowOffset = { x: 135, z: -104 }
export const summit = { x: -54, z: 186 }
export const trailhead = { x: -54, z: 283 }
export const lakes = [
  { x: -254, z: -46, w: 73, d: 50 },
  { x: 111, z: 133, w: 83, d: 56 },
  { x: -229, z: 144, w: 27, d: 22 },
  { x: -155, z: -203, w: 58, d: 45 },
  { x: 307, z: 78, w: 34, d: 50 },
  ...ponds,
]
export const settlements = [
  { x: -255, z: 42, level: 4, radius: 38 },
  { x: 248, z: 202, level: 6, radius: 40 },
  { x: 47, z: -216, level: 6, radius: 32 },
]
export const cottages = [
  { x: -323, z: -147, level: 7, radius: 10, name: 'Pine Lodge', style: 'cabin' },
  { x: -165, z: 71, level: 6, radius: 11, name: 'Maple Cabin', style: 'cabin' },
  { x: 331, z: -31, level: 8, radius: 11, name: 'Hilltop Cottage', style: 'round' },
  { x: 80, z: 239, level: 6, radius: 11, name: 'Sunmirror Farm', style: 'farm' },
  { x: -283, z: 240, level: 5, radius: 11, name: 'Clover Cottage', style: 'round' },
  { x: 145, z: -261, level: 8, radius: 11, name: 'Northwind Lodge', style: 'cabin' },
]
export const camps = [
  { x: -226, z: 173, level: 2, radius: 6 },
  { x: 281, z: 39, level: 3, radius: 6 },
  { x: -146, z: -149, level: 3, radius: 7 },
  ...outposts,
]
const clearings = [...settlements, ...cottages, ...camps, ...lodges, ...landmarks]
export const roads = [
  [
    [66, -10],
    [94, -10],
    [131, -36],
    [172, -41],
    [195, -64],
    [238, -69],
    [238, -85],
  ],
  [
    [-105, -5],
    [-133, 8],
    [-169, 31],
    [-211, 31],
    [-232, 49],
    [-282, 49],
    [-330, 63],
  ],
  [
    [-255, 62],
    [-269, 85],
    [-278, 130],
    [-263, 175],
    [-220, 189],
    [-164, 212],
    [-128, 259],
    [-79, 287],
    [-54, 287],
  ],
  [
    [-221, 189],
    [-222, 173],
  ],
  [
    [0, 84],
    [-2, 101],
    [-39, 121],
    [-108, 122],
    [-141, 154],
    [-164, 212],
  ],
  [
    [0, 84],
    [9, 102],
    [22, 126],
    [22, 164],
    [49, 209],
    [111, 216],
    [159, 204],
    [206, 207],
    [248, 209],
  ],
  [
    [238, -80],
    [240, -45],
    [214, 15],
    [232, 56],
    [207, 137],
    [216, 174],
    [222, 208],
    [248, 209],
    [279, 209],
    [335, 174],
  ],
  [
    [23, -69],
    [36, -104],
    [65, -155],
    [89, -186],
    [78, -210],
    [47, -210],
    [15, -210],
    [-17, -210],
    [-94, -138],
    [-146, -149],
  ],
  [
    [47, -210],
    [127, -210],
    [164, -181],
    [194, -112],
    [238, -104],
  ],
  [
    [-282, 49],
    [-337, 18],
    [-350, -83],
    [-317, -133],
    [-229, -155],
    [-181, -129],
    [-146, -149],
  ],
  [
    [-54, 287],
    [-54, 186],
    [-54, 178],
  ],
  [
    [-255, 62],
    [-255, 22],
  ],
  [
    [248, 229],
    [248, 183],
  ],
  [
    [47, -190],
    [47, -229],
  ],
  ...trails,
]
// Index nearby segments once. The terrain and vegetation both sample this
// field, including hundreds of short sections along the curved footpaths.
const segments = new Map()
const cell = (n) => Math.floor(n / 24)
for (const points of roads) {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z
    const segment = {
      x,
      z,
      dx,
      dz,
      length: dx * dx + dz * dz,
      west: min(x, x + dx) - 6,
      east: max(x, x + dx) + 6,
      north: min(z, z + dz) - 6,
      south: max(z, z + dz) + 6,
    }
    for (let ix = cell(segment.west); ix <= cell(segment.east); ix++)
      for (let iz = cell(segment.north); iz <= cell(segment.south); iz++) {
        const key = ix + 128 * iz
        if (!segments.has(key)) segments.set(key, [])
        segments.get(key).push(segment)
      }
  }
}
export function roadDistance(x, z) {
  const nearby = segments.get(cell(x) + 128 * cell(z))
  if (!nearby) return 6
  let best = 36
  for (const s of nearby) {
    if (x < s.west || x > s.east || z < s.north || z > s.south) continue
    const u = x - s.x,
      v = z - s.z
    const t = clamp((u * s.dx + v * s.dz) / s.length, 0, 1)
    best = min(best, (u - t * s.dx) ** 2 + (v - t * s.dz) ** 2)
  }
  return Math.sqrt(best)
}

const smooth = T.MathUtils.smoothstep
const mix = T.MathUtils.lerp
export function aurora(x, z) {
  return 1 - smooth(z + 9 * sin(x * 0.024), -352, -270)
}
export function winter(x, z) {
  const pass = smooth(x, 115, 222) * (1 - smooth(z, -83, 5)) * (1 - smooth(x, 394, 534))
  return max(pass, aurora(x, z))
}
export function onMountain(x, z) {
  return hypot(x - summit.x, (z - summit.z) * (z > summit.z ? 0.89 : 1.48)) < 102
}
export function atPeak(x, z) {
  return hypot(x - summit.x, z - summit.z) < 10
}
function basin(x, z, cx, cz, w, d) {
  return (hypot((x - cx) / w, (z - cz) / d) - 1) * min(w, d)
}
function northRiver(z) {
  // Pass under the stone bridge and skirt the western edge of Briar Glen.
  const river = 8 + 24 * sin((z + 210) * 0.041) + 8 * sin((z + 210) * 0.078)
  return mix(8 - 9 * sin((z + 210) * 0.07), river, smooth(abs(z + 210), 40, 76))
}
function waterDistance(x, z) {
  const ripple =
    1.52 * sin(x * 0.117 + z * 0.087) + 1.36 * cos(z * 0.181 - x * 0.037) + 0.47 * sin(x * 0.39 + z * 0.31)
  let bay = basin(x, z, 0, 0, 122, 104) + ripple
  // Land narrows to three paths at the original island boundaries.
  bay = max(
    bay,
    min(x - 60, 25 - abs(z + 10)),
    min(-x - 99, 16 - abs(z + 5)),
    min(z - 78, 18 - abs(x)),
    min(-z - 65, 12 - abs(x - 23 + 0.38 * (z + 69))),
  )
  let distance = bay
  for (const lake of lakes) {
    if (abs(x - lake.x) > lake.w + 100 || abs(z - lake.z) > lake.d + 100) continue
    distance = min(distance, basin(x, z, lake.x, lake.z, lake.w, lake.d) + ripple)
  }
  if (z < 0) distance = min(distance, abs(x - northRiver(z)) - 8 - 1.7 * sin(z * 0.13))
  if (x < 0 && x > -255)
    distance = min(distance, abs(z + 44 + sin(x * 0.052) * 10 + sin(x * 0.095) * 3) - 8.2)
  if (z > 0 && z < 147)
    distance = min(distance, abs(x - 93 - 15 * sin((z - 40) * 0.055)) - 10, basin(x, z, 86, 74, 19, 28))
  if (x > 300) distance = min(distance, abs(z - 76 - 18 * sin((x - 300) * 0.05)) - 6)
  // The castle stands on its own island beyond Snowbell.
  const sx = x - snowOffset.x,
    sz = z - snowOffset.z
  distance = min(distance, max(abs(sx - 103) - 45, abs(sz + 79) - 29))
  const coast = min(x - bounds.west, bounds.east - x, z - bounds.north, bounds.south - z)
  return min(distance, coast - 6 + ripple * 1.55)
}
function elevation(x, z) {
  const water = waterDistance(x, z)
  const noise =
    sin(x * 0.17 + z * 0.07) * 0.33 + cos(x * 0.06 - z * 0.119) * 0.56 + sin(z * 0.24) * cos(x * 0.27) * 0.26
  const hills = 5.6 + sin(x * 0.035 + z * 0.017) * 2.1 + cos(z * 0.041 - x * 0.013) * 1.9 + noise
  let h = max(-2, min(water * 0.31, hills))
  if (water > 0) h += smooth(water, 0, 30) * max(0, sin(x * 0.029 + 1.1) * cos(z * 0.053)) * 9
  const frontier = max(valley.west - x, x - valley.east, valley.north - z, z - valley.south)
  if (frontier > 0) {
    const weight = smooth(frontier, 0, 46) * smooth(water, 0, 38)
    const path = smooth(roadDistance(x, z), 1.8, 6)
    const ridge = max(0, 0.42 + sin(x * 0.016 + z * 0.035) * 0.36 + cos(x * 0.041 - z * 0.017) * 0.34)
    const peaks = 46 * (1 - smooth(z, -592, -521)) + 27 * smooth(abs(x), 664, 766)
    h += weight * ridge ** 2 * (10 + peaks)
    h += 24 * (1 - smooth(hypot(x - 76, z - 454), 17, 100))
    // Flatten the fine terrain noise along hiking trails. Leave shallow
    // depressions in the packed snow and higher drifts to either side.
    h -= (1 - path) * weight * (noise + 0.22)
    if (z < -340 && z > -432 && abs(x - 174) < 31) {
      const bank = smooth(abs(x - 174), 6, 31)
      h = mix(5 + 0.4 * sin((z + 370) * 0.13), h, max(bank, smooth(abs(z + 386), 30, 46)))
    }
  }
  for (const span of crossings) {
    const side = abs(span.across ? z - span.z : x - span.x)
    const end = abs(abs(span.across ? x - span.x : z - span.z) - span.d / 2)
    if (side < 10 && end < 7) h = mix(span.y, h, smooth(max(side - 3, end), 0.8, 7))
  }
  // Gentle banks connect the old level quays to the new terrain.
  for (const site of clearings) {
    if (abs(x - site.x) > site.radius + 14 || abs(z - site.z) > site.radius + 14) continue
    h = mix(site.level, h, smooth(hypot(x - site.x, z - site.z), site.radius, site.radius + 14))
  }
  const snowTown = max(abs(x - 232) - 31, abs(z + 110) - 36)
  h = mix(2.64, h, smooth(snowTown, 0, 11))
  const east = max(abs(z + 10) - 5, abs(x - 69) - 4)
  h = mix(2.7, h, smooth(east, 0, 5))
  h = mix(3.55, h, smooth(max(abs(z + 5) - 4, abs(x + 108) - 5), 0, 7))
  h = mix(1.26, h, smooth(max(abs(x) - 7, abs(z - 88) - 5), 0, 17))
  h = mix(2.56, h, smooth(hypot(x, z - 103), 3, 18))
  h = mix(3.4, h, smooth(max(abs(x + 11) - 2, abs(z + 210) - 4), 0, 6))
  // A broad southern ridge climbs to a level rim. The northern face drops
  // steeply to open a view across the bay without blocking the foreground.
  const u = x - summit.x,
    v = z - summit.z
  const r = hypot(u * (1 + 0.35 * smooth(u, 16, 69)), v * (v > 0 ? 0.88 : 1.54))
  if (r < 106) {
    const trail = smooth(abs(u), 3, 15)
    const crags =
      trail *
      (sin(u * 0.21 + v * 0.12) * 3.6 + sin(v * 0.31) * 2.4 + noise * 2.2 + 9 * cos(7 * Math.atan2(v, u)))
    const ridge = 96 - 1.24 * max(0, r - 10) + crags * smooth(r, 12, 29)
    h = max(h, ridge)
    if (abs(u) < 10 && v > 0) h = mix(h, max(h, 96 - max(0, v - 11) * 1.06), 1 - trail)
    if (v < 0) h = mix(96, h, smooth(hypot(u, v), 10, 18))
    h = mix(h, 3.3, smooth(v, 87, 101) * (1 - smooth(v, 101, 109)) * (1 - smooth(abs(u), 4, 38)))
  }
  if (z < -320 && h > 1) {
    const distance = roadDistance(x, z)
    const shoulder = smooth(distance, 1.3, 3.4) * (1 - smooth(distance, 3.4, 6))
    h += shoulder * (0.34 + 0.18 * sin(1.6 * x + z)) - (1 - smooth(distance, 0.9, 2.4)) * 0.12
  }
  return shapeBasins(x, z, h)
}

// Rendering and collision sample the same two triangles in every grid cell.
const step = gridStep
const cols = (bounds.east - bounds.west) / step
const rows = (bounds.south - bounds.north) / step
const stride = cols + 1
const heights = new Float32Array(stride * (rows + 1))
for (let j = 0; j <= rows; j++) {
  for (let i = 0; i <= cols; i++) {
    heights[j * stride + i] = elevation(bounds.west + i * step, bounds.north + j * step)
  }
}
export function terrainHeight(x, z) {
  const u = clamp((x - bounds.west) / step, 0, cols - 0.0001)
  const v = clamp((z - bounds.north) / step, 0, rows - 0.0001)
  const i = Math.floor(u),
    j = Math.floor(v),
    k = j * stride + i
  const dx = u - i,
    dz = v - j
  const a = heights[k],
    b = heights[k + 1],
    c = heights[k + stride],
    d = heights[k + stride + 1]
  if (dx + dz <= 1) return a + (b - a) * dx + (c - a) * dz
  return d + (b - d) * (1 - dz) + (c - d) * (1 - dx)
}
export function terrainMesh(scene, grain, trees) {
  const material = new T.MeshLambertMaterial({ map: grain, vertexColors: true })
  const color = new T.Color()
  const meadow = new T.Color(0x8eae65),
    grass = new T.Color(0x478465),
    rock = new T.Color(0x736984)
  const shore = new T.Color(0xe6bd81),
    slate = new T.Color(0x556176),
    moss = new T.Color(0x4a835e),
    snow = new T.Color(0xe2edff),
    drift = new T.Color(0x89a9c7),
    packed = new T.Color(0xa2bddb),
    path = new T.Color(0xd2a472)
  const colors = new Float32Array(heights.length * 3)
  // Bake canopy shade into the terrain so it follows slopes and snowbanks.
  const shade = new Float32Array(heights.length)
  for (const tree of trees) {
    const u = (tree.x - bounds.west) / step,
      v = (tree.z - bounds.north) / step
    const radius = (tree.width * 2.4 + 1) / step
    for (let j = Math.ceil(v - radius); j <= v + radius; j++)
      for (let i = Math.ceil(u - radius); i <= u + radius; i++) {
        const k = j * stride + i
        const shadow = 1 - ((i - u) ** 2 + (j - v) ** 2) / (radius * radius)
        shade[k] = max(shade[k], shadow * 0.58)
      }
  }
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = bounds.west + i * step,
        z = bounds.north + j * step,
        k = j * stride + i,
        h = heights[k]
      const patch =
        0.49 + 0.23 * sin(x * 0.05 + z * 0.023) + 0.18 * cos(z * 0.116) + 0.08 * sin(x * 0.31 + z * 0.17)
      color.copy(grass).lerp(meadow, patch)
      color.lerp(shore, 1 - smooth(h, 0, 1.65))
      color.lerp(rock, smooth(h, 16, 40))
      color.lerp(snow, max(winter(x, z), smooth(h + patch * 12, 68, 90)))
      const road = roadDistance(x, z)
      const north = aurora(x, z)
      color.lerp(drift, north * (0.28 + patch * 0.64))
      const track = (1 - smooth(road, 1.4, 3.6)) * smooth(h, 0.35, 1.2)
      color.lerp(path, track * (1 - north) * 0.91)
      color.lerp(packed, track * north)
      if (north > 0 && road < 5.5)
        color.lerp(snow, north * smooth(road, 1.5, 3.2) * (1 - smooth(road, 3.2, 5.5)) * 0.77)
      if (j > 0 && j < rows && basinAt(x, z, 28) && h > 0.4) {
        const gradient = max(
          abs(heights[k + 1] - heights[k - 1]),
          abs(heights[k + stride] - heights[k - stride]),
        )
        const water = waterLevel(x, z)
        if (water > 0) color.lerp(moss, 0.7)
        color.lerp(slate, smooth(gradient, 1.2, 4.2))
        if (water > 0)
          color.lerp(shore, 0.46 * (1 - smooth(abs(h - water), 0, 0.7)) * (1 - smooth(gradient, 2, 5)))
      }
      color.multiplyScalar(
        (1 - shade[k]) * (0.92 + 0.06 * sin(k * 12.353) + 0.056 * sin(x * 0.64 + z * 0.12)),
      )
      color.toArray(colors, k * 3)
    }
  const size = 48
  const tiles = []
  for (let j = 0; j < rows; j += size)
    for (let i = 0; i < cols; i += size) {
      const w = min(size, cols - i),
        d = min(size, rows - j)
      const geometry = new T.PlaneGeometry(w * step, d * step, w, d)
      geometry.rotateX(-pi / 2)
      const pos = geometry.attributes.position,
        uv = geometry.attributes.uv
      const tint = new Float32Array(pos.count * 3)
      for (let n = 0; n < pos.count; n++) {
        const ix = i + (n % (w + 1)),
          iz = j + Math.floor(n / (w + 1)),
          k = iz * stride + ix
        pos.setY(n, heights[k])
        uv.setXY(n, ix * 0.17, iz * 0.17)
        tint.set(colors.subarray(k * 3, k * 3 + 3), n * 3)
      }
      geometry.setAttribute('color', new T.BufferAttribute(tint, 3))
      geometry.computeVertexNormals()
      // Collapse interior vertices for distant tiles. Retain every edge vertex
      // so neighboring tiles can change detail independently without cracks.
      const coarse = []
      const rowWidth = w + 1
      for (let v = 0; v < d; v += 2)
        for (let u = 0; u < w; u += 2) {
          const a = v * rowWidth + u,
            b = a + 2,
            c = a + 2 * rowWidth,
            e = c + 2
          if (u > 0 && u < w - 2 && v > 0 && v < d - 2) {
            coarse.push(a, c, b, c, e, b)
            continue
          }
          const ring = [a]
          if (u === 0) ring.push(a + rowWidth)
          ring.push(c)
          if (v === d - 2) ring.push(c + 1)
          ring.push(e)
          if (u === w - 2) ring.push(b + rowWidth)
          ring.push(b)
          if (v === 0) ring.push(a + 1)
          ring.push(a)
          for (let p = 1; p < ring.length; p++) coarse.push(a + rowWidth + 1, ring[p - 1], ring[p])
        }
      const mesh = new T.Mesh(geometry, material)
      mesh.position.set(bounds.west + (i + w / 2) * step, 0, bounds.north + (j + d / 2) * step)
      scene.add(mesh)
      // Preserve the exact waterline on distant ridges and in reflections.
      const nearWater = basinAt(mesh.position.x, mesh.position.z, (size * step) / 2 + 2)
      tiles.push({
        mesh,
        full: geometry.index,
        reduced: nearWater ? geometry.index : new T.Uint16BufferAttribute(coarse, 1),
      })
    }
  return (time, player) => {
    const horizon = (2.4 / scene.fog.density + step * size) ** 2
    for (const { mesh, full, reduced } of tiles) {
      const dx = mesh.position.x - player.x,
        dz = mesh.position.z - player.z
      const distance = dx * dx + dz * dz
      mesh.visible = distance < horizon
      mesh.geometry.index = distance < 145 * 145 ? full : reduced
    }
  }
}
