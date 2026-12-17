import { approachingCover, hidingPlaces, placeOutcrops } from './caveCover.js'
import { stalkerTrail } from './stalker.js'

// The same signed distance field defines the walls, movement and pursuit.
// Each polyline is a tunnel centre line in metres. Adjacent tunnels merge
// into one open space at intersections, with no doors between chambers.
export const caveExit = { x: 0, z: 7.9 }
export const bell = { x: 0, z: -166 }
export const chambers = [
  [0, -15, 8, 'masks'],
  [-28, -48, 7.5, 'bones'],
  [28, -48, 6, 'well'],
  [0, -80, 8, 'cages'],
  [58, -80, 6, 'bones'],
  [-58, -80, 6.5, 'well'],
  [0, -110, 6.8, 'masks'],
  [-28, -140, 7, 'cages'],
  [28, -140, 7, 'well'],
  [0, -140, 6, 'bones'],
  [0, -166, 9.4, 'shrine'],
]

// prettier-ignore
export const passages = [
  [[0,6],[0,-3],[0,-11]],
  [[-28,-18],[-13,-18],[-8,-17],[0,-11],[8,-17],[13,-18],[28,-18]],
  [[-28,-18],[-29,-33],[-28,-48],[-27,-62],[-28,-80]],
  [[28,-18],[27,-32],[28,-48]],
  [[-28,-48],[-15,-47],[0,-48],[14,-49],[28,-48],[45,-46],[58,-48]],
  [[-28,-48],[-53,-48],[-64,-61],[-58,-80]],
  [[58,-48],[64,-62],[58,-80]],
  [[-58,-80],[-43,-81],[-28,-80],[-12,-79],[0,-80],[15,-81],[28,-80],[43,-78],[58,-80]],
  [[0,-80],[1,-92],[0,-110]],
  [[28,-80],[27,-96],[28,-110]],
  [[-58,-80],[-65,-100],[-52,-113],[-28,-110]],
  [[-28,-110],[-15,-111],[0,-110],[14,-109],[28,-110]],
  [[-28,-110],[-27,-126],[-28,-140]],
  [[28,-110],[29,-127],[28,-140]],
  [[28,-110],[51,-109],[62,-127],[56,-145],[28,-140]],
  [[-28,-140],[-15,-139],[0,-140],[14,-141],[28,-140]],
  [[0,-140],[1,-153],[0,-166]],
]

// Side tunnels terminate in sealed gates, collapsed shafts or false shrines.
// Their first segments are intentionally as inviting as the through routes.
// prettier-ignore
export const blindPassages = [
  [[-28,-18],[-47,-18],[-56,-27],[-71,-27]],
  [[28,-18],[47,-18],[60,-11],[73,-20]],
  [[0,-48],[2,-60],[-7,-65]],
  [[-53,-48],[-72,-44],[-82,-52]],
  [[58,-48],[73,-42],[80,-32]],
  [[28,-80],[27,-68],[18,-62]],
  [[-28,-80],[-29,-93],[-39,-96]],
  [[58,-80],[73,-83],[79,-101]],
  [[-28,-110],[-31,-103],[-18,-96]],
  [[0,-110],[-2,-122],[8,-126]],
  [[-28,-140],[-49,-144],[-66,-136],[-73,-147]],
  [[-28,-140],[-30,-159],[-46,-167]],
  [[28,-140],[29,-158],[44,-164],[59,-159]],
]

const { hypot, abs, sin, cos, floor, min, max, round } = Math
export const west = -90,
  north = -182,
  columns = 181,
  rows = 201
const size = columns * rows
const index = (x, z) => (z - north) * columns + x - west
const point = (i) => ({ x: west + (i % columns), z: north + floor(i / columns) })
const field = new Float32Array(size).fill(-10)
function carve(ax, az, bx, bz, width) {
  const dx = bx - ax,
    dz = bz - az
  const span = dx * dx + dz * dz || 1
  const reach = Math.ceil(width) + 2
  for (let z = min(az, bz) - reach; z <= max(az, bz) + reach; z++) {
    for (let x = min(ax, bx) - reach; x <= max(ax, bx) + reach; x++) {
      const t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / span))
      const k = index(x, z)
      field[k] = max(field[k], width - hypot(x - ax - t * dx, z - az - t * dz))
    }
  }
}
const tunnels = [...passages, ...blindPassages]
for (const path of tunnels) {
  for (let i = 1; i < path.length; i++) carve(...path[i - 1], ...path[i], 3.65 + 0.38 * cos(path[0][0] + i))
}
for (const [x, z, r] of chambers) carve(x, z, x, z, r)
// Flare the gate into the first fork so a sprinting player can cut the corner.
carve(0, -11, 0, -7, 4.6)
for (let k = 0; k < size; k++) {
  const { x, z } = point(k)
  field[k] +=
    0.32 * sin(0.58 * x + 0.28 * z) + 0.26 * cos(z * 0.64 - x * 0.22) + 0.12 * cos(1.8 * x + 1.5 * z)
  if (abs(x) < 8) field[k] = min(field[k], 9 - z)
}
// Cut the round tunnel caps flush with each terminal obstruction.
for (const path of blindPassages) {
  const [x, z] = path.at(-1),
    [u, v] = path.at(-2),
    length = hypot(x - u, z - v)
  for (let j = z - 6; j <= z + 6; j++)
    for (let i = x - 6; i <= x + 6; i++) {
      const d = ((i - x) * (x - u) + (j - z) * (z - v)) / length
      const k = index(i, j)
      field[k] = min(field[k], 1.28 - d)
    }
}

export function clearance(x, z) {
  const i = floor(x),
    j = floor(z)
  if (i < west || j < north || i >= west + columns - 1 || j >= north + rows - 1) return -10
  const k = index(i, j),
    u = x - i,
    v = z - j
  if (u + v <= 1) return field[k] * (1 - u - v) + field[k + 1] * u + field[k + columns] * v
  return field[k + columns + 1] * (u + v - 1) + field[k + 1] * (1 - v) + field[k + columns] * (1 - u)
}

export const outcrops = placeOutcrops(tunnels, clearance)
for (const rock of outcrops) {
  for (let z = floor(rock.z) - 4; z <= rock.z + 4; z++) {
    for (let x = floor(rock.x) - 4; x <= rock.x + 4; x++) {
      const k = index(x, z)
      field[k] = min(field[k], hypot(x - rock.x, z - rock.z) - 1.37)
    }
  }
}

export function inCave(x, z, margin = 0.8) {
  return clearance(x, z) >= margin
}
export function caveFloor(x, z) {
  const t = max(0, min(1, (-z - 2) / 151))
  const relief = min(1, t * 6, (1 - t) * 8)
  return (
    -7.5 * t +
    relief * (1.18 * sin(x * 0.083 + z * 0.069) + 0.54 * cos(z * 0.17) + 0.15 * sin(x * 0.48 + z * 0.23))
  )
}
export function ceiling(x, z, d = clearance(x, z)) {
  return caveFloor(x, z) + 3.85 + min(6.8, max(d, 0) * 0.98) + 0.32 * sin(x * 0.5 + z * 0.3)
}
function blocked(x, z, margin) {
  const side = abs(x),
    depth = abs(z - bell.z)
  return (
    (side < 1.75 + margin && depth < 1.47 + margin) ||
    (abs(side - 3.5) < 0.58 + margin && depth < 0.65 + margin)
  )
}
function open(x, z, margin = 1) {
  return inCave(x, z, margin) && !blocked(x, z, 0.4)
}

export function caveLanding(x, z) {
  if (open(x, z, 1.4)) return { x, z }
  for (let r = 0.5; r <= 6; r += 0.5)
    for (let i = 0; i < 16; i++) {
      const px = x + r * sin((i * Math.PI) / 8),
        pz = z + r * cos((i * Math.PI) / 8)
      if (open(px, pz, 1.4)) return { x: px, z: pz }
    }
  return { x: 0, z: 3.48 }
}

export function clearLine(x, z, tx, tz, margin = 0.7) {
  const steps = Math.ceil(hypot(tx - x, tz - z) / 0.4)
  for (let i = 1; i < steps; i++)
    if (!open(x + ((tx - x) * i) / steps, z + ((tz - z) * i) / steps, margin)) return false
  return true
}

// A flood from the target finds a route round bends and along loops.
// Pull the path taut only where there is an unobstructed line of sight.
const directions = [-columns, 1, columns, -1, 1 - columns, 1 + columns, -1 + columns, -1 - columns]
const paths = new Uint8Array(size)
for (let i = 0; i < size; i++) {
  if (field[i] < 1.15) continue
  const { x, z } = point(i)
  if (!open(x, z)) continue
  for (let j = 0; j < 8; j++) {
    const next = i + directions[j]
    if (field[next] < 1.15) continue
    const p = point(next)
    if (open(p.x, p.z) && open((p.x + x) / 2, (p.z + z) / 2, 0.95)) paths[i] |= 1 << j
  }
}
function nearest(x, z) {
  const k = index(round(x), round(z))
  if (paths[k]) return k
  let best = Infinity,
    found = -1
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const m = k + i * columns + j
      if (!paths[m]) continue
      const p = point(m),
        d = hypot(p.x - x, p.z - z)
      if (d < best && clearLine(x, z, p.x, p.z, 0.5)) {
        found = m
        best = d
      }
    }
  return found
}

export function routeFinder() {
  const queue = new Int32Array(size),
    next = new Int32Array(size)
  let last = -1
  return function route(x, z, tx, tz) {
    if (clearLine(x, z, tx, tz)) return { x: tx, z: tz }
    const from = nearest(x, z),
      to = nearest(tx, tz)
    if (from < 0 || to < 0) return null
    if (last !== to) {
      last = to
      next.fill(-1)
      next[to] = to
      queue[0] = to
      let count = 1
      for (let cursor = 0; cursor < count; cursor++) {
        const here = queue[cursor]
        for (let d = 0; d < 8; d++) {
          if (!(paths[here] & (1 << d))) continue
          const n = here + directions[d]
          if (next[n] !== -1) continue
          next[n] = here
          queue[count++] = n
        }
      }
    }
    if (next[from] === -1) return null
    let target = point(from),
      cur = from
    for (let i = 0; i < 12 && cur !== to; i++) {
      cur = next[cur]
      const p = point(cur)
      if (!clearLine(x, z, p.x, p.z, 0.9)) break
      target = p
    }
    return target
  }
}

// Look down the player's current tunnel, including the edges of the view at a
// bend. Only consider open ground with room for the Watcher and a clear view.
function ambushPoint(x, z, yaw, random, used, previous) {
  for (let i = 0; i < 14; i++) {
    const angle = yaw + (random() - 0.5) * (i < 8 ? 0.9 : 1.75)
    const distance = i < 8 ? 6 + random() * 8 : 3 + random() * 4
    const px = x + sin(angle) * distance,
      pz = z - cos(angle) * distance
    if (pz > -6 || pz < bell.z + 10 || !open(px, pz, 1.75)) continue
    if (near(used, px, pz, 14) || near(previous, px, pz, 8)) continue
    if (clearLine(x, z, px, pz)) return { x: px, z: pz }
  }
}
function near(spots, x, z, radius) {
  return spots.some((p) => hypot(p.x - x, p.z - z) < radius)
}

export const coverSites = hidingPlaces(tunnels, outcrops, clearance, clearLine)
const strikeDuration = {
  rush: 0.66,
  lunge: 0.82,
  pounce: 0.8,
  behind: 0.75,
  front: 0.62,
  charge: 0.71,
  awaken: 0.68,
  seized: 0.84,
}
const turnAt = 2

// Roll once per visit or encounter, never once per frame. Walking and running
// cover the same ground, but the cooldown also leaves time to recover at a sprint.
export function encounter(previous = [], random = Math.random, patrol) {
  const route = routeFinder()
  const trail = stalkerTrail(clearLine)
  const history = []
  // The bell always starts pursuit, but doesn't always reveal the face.
  const wakeAt = random() < 0.7 ? 0.42 + random() * 0.81 : Infinity
  const side = random() < 0.5 ? -1 : 1
  let chaseTime = null,
    watcherX = side * 2.36,
    watcherZ = bell.z - 2
  let gap = Infinity,
    target = null,
    refresh = 0
  let ambush = null,
    scare = null,
    quiet = 0,
    remaining = 5 + random() * 32,
    lastX,
    lastZ,
    lastYaw = 0,
    lastKind = null
  const ends = blindPassages.flatMap((path) => {
    if (random() < 0.43) return []
    const [x, z] = path.at(-1)
    return [{ x, z, radius: 6 + random() * 6 }]
  })
  const traps = coverSites.filter(
    (site) =>
      random() < (site.cover === 'rock' ? 0.48 : 0.65) &&
      !near(previous, site.hideX, site.hideZ, 8) &&
      !near(previous, site.x, site.z, 7),
  )

  let stalkNext = random() < 0.36
  function resetInterval() {
    quiet = 3.1 + random() * 3.4
    remaining = 19 + random() * 31
    ambush = null
    stalkNext = !trail.active && chaseTime === null && random() < 0.42
    trail.clear()
  }
  function fright(kind, spot) {
    scare = { kind, x: spot.x, z: spot.z, age: 0, side: spot.side ?? (random() < 0.5 ? -1 : 1) }
    if (strikeDuration[kind]) {
      scare.duration = strikeDuration[kind]
      if (patrol && chaseTime === null) scare.type = patrol.face(spot.type)
      if (kind === 'charge') {
        scare.attacker = spot
        scare.y = caveFloor(spot.x, spot.z) + (spot.type === 'crawler' ? 1 : 2)
      } else if (kind === 'front') {
        scare.y = caveFloor(spot.x, spot.z) + 2.35
      } else if (kind === 'behind') {
        scare.y = caveFloor(spot.x, spot.z) + 2.54
        scare.side = spot.right < 0 ? -1 : 1
      } else if (spot.cover) {
        scare.cover = spot.cover
        scare.y = caveFloor(spot.x, spot.z) + 1.72
      } else {
        scare.fromAbove = random() < 0.5
        scare.y = scare.fromAbove ? ceiling(spot.x, spot.z) + 1.4 : caveFloor(spot.x, spot.z) - 0.8
      }
    }
    lastKind = kind
    resetInterval()
    return kind
  }
  function surprise(x, z, yaw, travel, mx, mz) {
    if (ambush) {
      const spot = ambush
      if (!clearLine(x, z, spot.x, spot.z) || hypot(x - spot.x, z - spot.z) > 18) {
        resetInterval()
        return
      }
      if (spot.wait > 0 && hypot(x - spot.x, z - spot.z) > spot.reach) return
      // The player may have moved several metres since we picked the hiding place.
      if (spot.decoy || near(previous, x, z, 7)) {
        resetInterval()
        return spot.decoy ? 'whisper' : undefined
      }
      history.push({ x, z })
      return fright(spot.kind, spot)
    }
    if (quiet > 0 || travel < 0.001 || z > -2 || z < bell.z + 12) return
    const awake = chaseTime !== null
    let deadEnd = false
    if (!awake) {
      const { site, passed } = approachingCover(traps, x, z, mx, mz, travel)
      if (
        site &&
        !near(history, site.x, site.z, 12) &&
        !near(history, site.hideX, site.hideZ, 12) &&
        clearLine(x, z, site.x, site.z)
      ) {
        if (!passed || near(previous, x, z, 7) || near(history, x, z, 12)) return
        if (!clearLine(x, z, site.hideX, site.hideZ, 0.2)) return
        // The player can look sideways or backwards while crossing the trigger.
        const across = (site.hideX - x) * cos(yaw) + (site.hideZ - z) * sin(yaw)
        const spot = { x: site.hideX, z: site.hideZ, cover: site.cover, side: across < 0 ? -1 : 1 }
        history.push({ x, z }, spot)
        return fright('pounce', spot)
      }
      const end = ends.findIndex((p) => hypot(x - p.x, z - p.z) < p.radius && clearLine(x, z, p.x, p.z))
      if (end >= 0) {
        ends.splice(end, 1)
        deadEnd = true
      }
    }
    if (remaining > 0 && !deadEnd) return
    if (near(history, x, z, 12) || (!awake && near(previous, x, z, 7))) return
    if (!awake && !deadEnd && stalkNext && trail.begin(x, z, yaw, random)) {
      history.push({ x, z })
      return
    }
    const spot = ambushPoint(x, z, yaw, random, history, awake ? [] : previous)
    if (!spot) {
      // Retry farther along the passage if the player is facing a wall.
      remaining = 1 + random() * 2
      return
    }
    if (awake) return fright('collapse', spot)
    history.push({ x, z }, spot)
    const cages = chambers.some(
      ([cx, cz, r, theme]) => theme === 'cages' && hypot(cx - spot.x, cz - spot.z) < r + 3,
    )
    const canFall = !!strikeDuration[lastKind]
    if (!deadEnd && canFall && random() < (cages ? 0.7 : 0.29))
      return fright(cages ? 'chains' : 'collapse', spot)

    const kind = random() < 0.54 ? 'lunge' : 'rush'
    if (random() < 0.27) return fright(kind, spot)
    // Keep pending attacks private. Only a resolved decoy makes a whisper.
    ambush = {
      ...spot,
      kind,
      wait: 0.55 + random() * 1.85,
      reach: 2.4 + random() * 2.6,
      decoy: canFall && random() < 0.22,
    }
  }
  return {
    history,
    patrol,
    get scare() {
      return scare
    },
    get stalker() {
      return trail.current
    },
    get seized() {
      return scare?.kind === 'seized'
    },
    get awake() {
      return chaseTime !== null
    },
    get time() {
      return chaseTime ?? 0
    },
    get watcherX() {
      return watcherX
    },
    get watcherZ() {
      return watcherZ
    },
    get gap() {
      return gap
    },
    get watcherPhase() {
      if (scare?.duration && scare.age < scare.duration) return 'strike'
      return chaseTime !== null && chaseTime >= turnAt ? 'chase' : 'hidden'
    },
    ring() {
      if (chaseTime !== null) return false
      chaseTime = 0
      patrol?.clear()
      scare = null
      resetInterval()
      // Keep a clear head start, even on visits without a bell scare.
      quiet = 5.4
      return true
    },
    step(dt, player, yaw) {
      const { x, z } = player
      const dxMoved = x - (lastX ?? x),
        dzMoved = z - (lastZ ?? z)
      lastX = x
      lastZ = z
      const travel = hypot(dxMoved, dzMoved)
      yaw ??= travel ? Math.atan2(dxMoved, -dzMoved) : lastYaw
      lastYaw = yaw
      remaining -= travel
      quiet -= dt
      if (ambush) ambush.wait -= dt
      if (scare) {
        scare.age += dt
        if (scare.kind === 'seized') return scare.age >= scare.duration ? 'caught' : undefined
        if (scare.age > 2.8) scare = null
      }
      if (chaseTime === null) {
        trail.record(x, z, travel)
        // Keep residents moving while a rear feint is playing. If a visible
        // resident actually wakes, give it the chase and silence the decoy.
        const resident = patrol?.step(dt, player, yaw, !scare || scare.age > 1.6)
        if (patrol?.active) trail.clear()
        if (resident && !trail.active) {
          ambush = null
          if (resident === 'busy') return
          history.push({ x, z, type: resident.type })
          return fright('charge', resident)
        }
        if (trail.active) {
          const result = trail.advance(dt, x, z, yaw, travel)
          if (result === 'returned') {
            // Launch from the open ground ahead, even beside a wall at a bend.
            let distance = 2
            while (distance > 0) {
              const px = x + distance * sin(yaw),
                pz = z - distance * cos(yaw)
              if (open(px, pz) && clearLine(x, z, px, pz)) break
              distance -= 0.25
            }
            const spot = { x: x + distance * sin(yaw), z: z - distance * cos(yaw) }
            history.push({ x, z }, spot)
            return fright('front', spot)
          }
          if (result === 'spotted') {
            history.push({ x, z })
            return fright('behind', trail.current)
          }
          if (result === 'lost') resetInterval()
          return
        }
        return surprise(x, z, yaw, travel, dxMoved, dzMoved)
      }
      const before = chaseTime
      chaseTime += dt
      if (hypot(x - caveExit.x, z - caveExit.z) < 2.48) return 'escaped'
      if (chaseTime < 5.4) {
        watcherZ = bell.z - 2 + min(chaseTime / 1.8, 1) * 4.1
        if (before < wakeAt && chaseTime >= wakeAt) return fright('awaken', bell)
        if (before < turnAt && chaseTime >= turnAt) return 'turn'
        return
      }
      const d = hypot(x - watcherX, z - watcherZ)
      gap = d
      if (d < 1.5 && clearLine(watcherX, watcherZ, x, z, 0.3)) return fright('seized', player)
      refresh -= dt
      if (refresh <= 0 || !target) {
        target = route(watcherX, watcherZ, x, z)
        refresh = 0.24
      }
      if (!target) return
      const dx = target.x - watcherX,
        dz = target.z - watcherZ
      const length = hypot(dx, dz)
      const stride = dt * (4.65 + min(1.85, d * 0.052))
      if (length <= stride) {
        watcherX = target.x
        watcherZ = target.z
        target = null
      } else {
        watcherX += (dx * stride) / length
        watcherZ += (dz * stride) / length
      }
      // Scenery can crumble on the return trip. Never interrupt navigation
      // with a fake face while the real Watcher is in pursuit.
      if (d > 10) return surprise(x, z, yaw, travel, dxMoved, dzMoved)
    },
  }
}
