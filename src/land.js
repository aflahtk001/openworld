import { basinAt, waterLevel } from './headwaters.js'
import { valley } from './bounds.js'
import { castles, crossings, lodges, trailheads, caveMouth } from './frontier.js'
import {
  atPeak,
  onMountain,
  terrainHeight,
  trailhead,
  summit,
  snowOffset,
  cottages,
  settlements,
} from './terrain.js'

const { abs, PI: pi, hypot } = Math
export const home = { x: 0, z: 22 }
export const islands = [
  { x: 0, z: -33, w: 84, d: 74, y: 1.3, type: 'town' },
  ...[-1, 1].map((s) => ({ x: 28 * s, z: 17, w: 28, d: 26, y: 1.3, type: 'quay' })),
  { x: 0, z: 62, w: 60, d: 44, y: 1.3, type: 'grove' },
  { x: -85, z: 1, w: 40, d: 48, y: 3.6, type: 'falls' },
  { x: 97 + snowOffset.x, z: -6 + snowOffset.z, w: 62, d: 72, y: 2.7, type: 'snow' },
  { x: 103 + snowOffset.x, z: -79 + snowOffset.z, w: 58, d: 38, y: 9.5, type: 'keep' },
]
export const bridges = [
  { x: 0, z: 22, w: 4.35, d: 36, y: 1.3, rise: 0, arch: 2.32 },
  { x: -53.5, z: -5, w: 5.6, d: 23, y: 3.6, rise: -2.3, arch: 1.15, across: true, stone: true },
  { x: 54, z: -10, w: 6.2, d: 24, y: 1.3, rise: 1.4, arch: 1.72, across: true, stone: true },
  { x: 103 + snowOffset.x, z: -51 + snowOffset.z, w: 7, d: 18, y: 9.5, rise: -6.8, arch: 0.33, stone: true },
  { x: 8, z: -210, w: 6, d: 38, y: 3.4, rise: 2.6, arch: 1.55, across: true, stone: true },
  ...crossings,
]
export function deck(bridge, t) {
  return bridge.y + bridge.rise * t + bridge.arch * 4 * t * (1 - t)
}
export function ground(x, z) {
  for (const b of bridges) {
    const side = b.across ? z - b.z : x - b.x
    const along = b.across ? x - b.x : z - b.z
    if (abs(side) <= b.w / 2 && abs(along) <= b.d / 2) {
      return deck(b, along / b.d + 0.5)
    }
  }
  for (const island of islands) {
    if (abs(x - island.x) <= island.w / 2 && abs(z - island.z) <= island.d / 2) return island.y
  }
  return Math.max(waterLevel(x, z) - 1.01, terrainHeight(x, z))
}
export function region(x, z) {
  for (const place of trailheads) {
    if (hypot(x - place.x, z - place.z) < 50) return place.name
  }
  for (const castle of castles) {
    if (hypot(x - castle.x, z - castle.z) < castle.radius + 6) return castle.name
  }
  if (z < valley.north) {
    if (x > -225 && x < -38 && z > -512) return 'Skagos'
    if (x > 245 && x < 393 && z < -445) return 'Bloody Gate'
    return x < -240 ? 'The Haunted Forest' : x > 370 ? 'The Kingswood' : 'The Frostfangs'
  }
  if (z > valley.south) return x < -310 ? 'Dornish Marshes' : x > 400 ? 'Red Mountains' : 'The Boneway'
  if (x < valley.west) return 'Casterly Rock'
  if (x > valley.east) return 'Driftmark'
  const basin = basinAt(x, z)
  if (basin) return basin.name
  if (atPeak(x, z)) return 'The Eyrie'
  if (onMountain(x, z)) return 'Mountains of the Moon'
  if (x > 191 && x < 277 && z < -64 && z > -213) return z < -152 ? 'Winterfell' : 'Wintertown'
  if (x >= -111 && x < -48 && abs(z) < 58) return 'Highgarden'
  if (abs(x) < 48 && z > 39 && z < 89) return 'Dragonstone'
  if (abs(x) < 48 && z <= -28 && z > -78) return 'Great Sept of Baelor'
  if (abs(x) < 61 && abs(z) < 50) return 'King’s Landing'
  if (hypot(x + 255, z - 42) < 44) return 'Oldtown'
  if (hypot(x - 248, z - 202) < 48) return 'Rosby'
  if (hypot(x - 47, z + 216) < 42) return 'Duskendale'
  if (hypot(x + 229, z - 144) < 42) return 'Hardhome'
  if (hypot(x + 155, z + 203) < 78) return 'Riverrun'
  if (hypot(x + 254, z + 46) < 91) return 'Gods Eye'
  if (hypot(x - 111, z - 133) < 98) return 'Shipbreaker Bay'
  if (x > 159 && z < -54) return 'Moat Cailin'
  if (x < -105) return 'The Wolfswood'
  if (z < -70) return 'The Trident'
  return 'The Crownlands'
}
export const doors = [
  { name: 'Great Sept of Baelor', room: 'Hall of Wishes', x: 2, z: -36.5 },
  { name: 'Tea House', room: 'Tea House', x: 21, z: -5.5 },
  { name: 'Hearthside Inn', room: 'Hearthside Inn', x: 91 + snowOffset.x, z: -5.5 + snowOffset.z },
  { name: 'Winterfell', room: 'Winter Ballroom', x: 103 + snowOffset.x, z: -67 + snowOffset.z },
  ...cottages.map(({ x, z, name, style }) => ({
    x,
    z: z + (style === 'round' ? 4.35 : 3.91),
    name,
    room: name,
    style,
  })),
  {
    name: 'Willow Library',
    room: 'Willow Library',
    style: 'library',
    x: settlements[0].x + 2,
    z: settlements[0].z - 20,
  },
  {
    name: 'Rosby Mill',
    room: 'Rosby Mill',
    style: 'mill',
    x: settlements[1].x - 2,
    z: settlements[1].z - 19,
  },
  {
    name: 'Acorn Inn',
    room: 'Acorn Inn',
    style: 'inn',
    x: settlements[2].x + 11,
    z: settlements[2].z - 10.5,
  },
  // Append new rooms so saved room numbers and multiplayer IDs stay stable.
  ...lodges.map(({ x, z, name, style }) => ({
    x,
    z: z + (style === 'round' ? 4.35 : 3.91),
    name,
    room: name,
    style,
  })),
  { name: 'Sunspear', room: 'Sunspear', x: 558, z: 462, style: 'mill' },
  { name: caveMouth.name, room: 'The Hollow', x: caveMouth.x, z: caveMouth.z, style: 'cave' },
]
export const spirits = [
  { name: 'The waterfront', x: -6, z: 0.9 },
  { name: 'Tea House', x: 21, z: -5.5, room: 1 },
  { name: 'Hall of Wishes', x: 2, z: -36.5, room: 0 },
  { name: 'Highgarden', x: -88, z: -16 },
  { name: 'Dragonstone', x: 0, z: 72 },
  { name: 'Hearthside Inn', x: doors[2].x, z: doors[2].z, room: 2 },
  { name: 'Winter Ballroom', x: doors[3].x, z: doors[3].z, room: 3 },
]
export const destinations = [
  { name: 'King’s Landing', ...home, lanterns: [0, 1] },
  { name: 'Great Sept of Baelor', x: 2, z: -28, lanterns: [2] },
  { name: 'Highgarden', x: -88, z: -4, lanterns: [3] },
  { name: 'Dragonstone', x: 0, z: 53, heading: pi, lanterns: [4] },
  { name: 'Wintertown', x: 103 + snowOffset.x, z: 17 + snowOffset.z, lanterns: [5] },
  { name: 'Winterfell', x: 103 + snowOffset.x, z: -62 + snowOffset.z, lanterns: [6] },
  { name: 'Oldtown', x: -255, z: 58 },
  { name: 'Duskendale', x: 47, z: -193 },
  { name: 'Rosby', x: 248, z: 224 },
  { name: 'Riverrun', x: -154, z: -152 },
  { name: 'Hardhome', x: -232, z: 178, heading: 0.35 },
  { name: 'Shipbreaker Bay', x: 108, z: 197 },
  { name: 'Mountains of the Moon', ...trailhead },
  { name: 'The Eyrie', x: summit.x, z: summit.z - 9, heading: 0.14 },
  ...trailheads,
]

export function collisionMap(builder, walls = [], offset = { x: 0, z: 0 }) {
  builder.block = (x, z, w, d, h, building = false, kind) =>
    walls.push({ x: x + offset.x, z: z + offset.z, w: w / 2, d: d / 2, h, building, kind })
  return walls
}

// Keep the full array for the atlas, but only test nearby trunks and buildings
// when moving or tracing the follow camera. Room walls are small, unindexed sets.
const spatial = new WeakMap()
const cell = (n) => Math.floor(n / 12)
const margin = 4
export function indexWalls(walls) {
  const grid = new Map()
  for (const o of walls) {
    for (let i = cell(o.x - o.w - margin); i <= cell(o.x + o.w + margin); i++)
      for (let j = cell(o.z - o.d - margin); j <= cell(o.z + o.d + margin); j++) {
        const id = i + 256 * j
        if (!grid.has(id)) grid.set(id, [])
        grid.get(id).push(o)
      }
  }
  spatial.set(walls, grid)
}
export function nearbyWalls(walls, x, z) {
  const grid = spatial.get(walls)
  return grid ? (grid.get(cell(x) + 256 * cell(z)) ?? []) : walls
}
export function blocked(walls, x, y, z, r = 0.33) {
  const candidates = r > margin ? walls : nearbyWalls(walls, x, z)
  return candidates.some((o) => y < o.h && abs(x - o.x) < o.w + r && abs(z - o.z) < o.d + r)
}
export function bridgeRails(x, z, y) {
  for (const b of bridges) {
    const side = abs(b.across ? z - b.z : x - b.x)
    const t = (b.across ? x - b.x : z - b.z) / b.d + 0.5
    if (t >= 0 && t <= 1 && abs(side - b.w / 2) < 0.33 && y > deck(b, t) - 1.16 && y < deck(b, t) + 0.96)
      return true
  }
  return false
}
