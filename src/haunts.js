import { bell, blindPassages, passages, encounter, clearLine, inCave, routeFinder } from './hollow.js'
import { beginClimb, crawl } from './ceilingCrawler.js'

const { sin, cos, min, max, hypot, atan2, PI } = Math
// Length of a complete left/right cycle in metres, including the airborne
// part of a sprint. Animation and spatial footfalls share this clock.
export const spirits = {
  bride: { pace: 1.06, sprint: 13.8, stride: 1.68, bound: 4.35, voice: 'wail', pitch: 1.19 },
  elder: { pace: 0.72, sprint: 12.4, stride: 1.46, bound: 4.18, voice: 'howl', pitch: 0.7 },
  revenant: { pace: 0.87, sprint: 13, stride: 1.58, bound: 4.4, voice: 'breath', pitch: 0.78 },
  crawler: { pace: 1.75, sprint: 16.6, stride: 2.48, bound: 5.35, voice: 'gasp', pitch: 0.86 },
}
const types = Object.keys(spirits)
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)
const turn = (angle) => atan2(sin(angle), cos(angle))
const pick = (list, random) => list[Math.floor(random() * list.length)]

function place(path, index, still, random) {
  const [x, z] = path[index],
    [tx, tz] = path[index + 1]
  const length = hypot(tx - x, tz - z)
  if (length < 11) return
  const dx = (tx - x) / length,
    dz = (tz - z) / length
  // Leave the central lane to walkers. Statues stand off to one side.
  const offset = still ? (random() < 0.5 ? -1 : 1) * (0.7 + random() * 0.7) : 0
  const at = (d) => ({ x: x + dx * d - dz * offset, z: z + dz * d + dx * offset })
  const a = at(2.8),
    b = at(length - 2.8)
  const position = at(3.2 + random() * (length - 6.4))
  if (position.z < bell.z + 14 || !inCave(position.x, position.z, 1.25)) return
  if (!still && (!inCave(a.x, a.z, 1) || !inCave(b.x, b.z, 1) || !clearLine(a.x, a.z, b.x, b.z, 1))) return
  const target = random() < 0.5 ? a : b
  const yaw = still ? atan2(dz * offset, -dx * offset) : atan2(target.x - position.x, target.z - position.z)
  return {
    ...position,
    a,
    b,
    target,
    yaw,
    gaze: 0,
    state: still ? 'still' : 'walk',
    age: 0,
    cycle: still ? 0 : random(),
    speed: 0,
    distance: Infinity,
    trigger: (still ? 6.8 : 9) + random() * 2.1,
    windup: 0.36 + random() * 0.31,
  }
}

function populate(random, previous) {
  const ghosts = []
  function add(path, index, still) {
    const g = place(path, index, still, random)
    if (!g || ghosts.some((o) => distance(o, g) < 23)) return
    // Even two neighbouring tunnels seen from a junction have different residents.
    const last = previous.find((o) => o.type && distance(o, g) < 15)
    const choices = types.filter((type) => type !== last?.type)
    const fresh = choices.filter((type) => !ghosts.some((o) => o.type === type && distance(o, g) < 42))
    g.type = pick(fresh.length ? fresh : choices, random)
    ghosts.push(g)
  }
  const leftStill = random() < 0.5
  for (const i of [0, 5]) {
    const n = ghosts.length
    add(passages[1], i, i === 0 ? leftStill : !leftStill)
    if (n === ghosts.length) add(passages[1], i, false)
  }
  const lanes = []
  for (const path of [...passages.slice(2), ...blindPassages])
    for (let i = 0; i < path.length - 1; i++) lanes.push([path, i])
  while (lanes.length && ghosts.length < 15) {
    const [path, i] = lanes.splice(Math.floor(random() * lanes.length), 1)[0]
    const count = ghosts.length
    add(path, i, random() < 0.44)
    if (ghosts.length > count && random() < 0.36) ghosts.at(-1).spawnAfter = 5 + random() * 22
  }
  const crawlers = ghosts.filter((g) => g.type === 'crawler')
  const climber = pick(crawlers, random)
  for (const g of crawlers) {
    if (g !== climber && random() > 0.62) continue
    g.climber = true
    g.trigger = 12 + random() * 2.6
  }
  return ghosts
}

// Update the skeleton clock by distance travelled. Stop and pivot at a lane
// end rather than sliding sideways while the feet still face the other way.
function advance(g, target, speed, dt) {
  const dx = target.x - g.x,
    dz = target.z - g.z,
    d = hypot(dx, dz)
  const sprint = g.state === 'run',
    profile = spirits[g.type]
  const angle = turn(atan2(dx, dz) - g.yaw)
  g.yaw += Math.sign(angle) * min(Math.abs(angle), dt * (sprint ? 15 : 5))
  const step = min(d, speed * dt * (sprint ? 1 : max(0, cos(angle))))
  g.speed = dt ? step / dt : 0
  if (d > 0) {
    g.x += (step * dx) / d
    g.z += (step * dz) / d
    g.cycle += step / (sprint ? profile.bound : profile.stride)
  }
  return step >= d
}

export function haunting(random = Math.random, previous = []) {
  const ghosts = populate(random, previous)
  const route = routeFinder()
  let active = null,
    speaker = null,
    lastFace = null
  return {
    ghosts,
    get active() {
      return active
    },
    get speaker() {
      return speaker
    },
    face(type) {
      lastFace =
        type ??
        pick(
          [...types, 'watcher'].filter((t) => t !== lastFace),
          random,
        )
      return lastFace
    },
    clear() {
      ghosts.length = 0
      active = speaker = null
    },
    step(dt, player, yaw, ready) {
      speaker = null
      let nearby = null
      for (const g of ghosts) {
        // Late arrivals wait until their stretch of tunnel is out of view.
        if (g.spawnAfter !== undefined) {
          g.spawnAfter -= dt
          if (g.spawnAfter > 0 || distance(g, player) < 27) continue
          delete g.spawnAfter
        }
        if (g.state === 'walk') {
          const pace = spirits[g.type].pace * (g.type === 'revenant' ? 1 + 0.41 * sin(g.cycle * 2 * PI) : 1)
          if (advance(g, g.target, pace, dt)) g.target = g.target === g.a ? g.b : g.a
        }
        g.distance = distance(g, player)
        if (g.distance > 18 || (nearby && g.distance >= nearby.distance)) continue
        if (clearLine(g.x, g.z, player.x, player.z, 0.45)) nearby = g
      }
      if (!active && ready && nearby && nearby.distance <= nearby.trigger) {
        active = nearby
        active.state = 'wake'
        active.speed = 0
        active.flank = random() < 0.5 ? 1 : -1
        if (active.climber) beginClimb(active, random)
      }
      if (active) {
        const g = active
        g.age += dt
        if (g.climb) {
          crawl(g, dt, player, yaw, route)
          if (g.age > 15 || g.distance > 34) {
            ghosts.splice(ghosts.indexOf(g), 1)
            active = null
            return
          }
        } else if (g.age < g.windup) {
          const delta = turn(atan2(player.x - g.x, player.z - g.z) - g.yaw)
          const pivot = delta * min(1, dt * 7)
          g.yaw += pivot
          g.gaze = max(-1.25, min(1, delta - pivot)) * min(1, g.age * 12)
        } else {
          g.state = 'run'
          g.gaze *= max(0, 1 - 14 * dt)
          let target = route(g.x, g.z, player.x, player.z)
          // A low crawler charging straight up the centre disappears behind
          // the avatar. Pass beside a shoulder, then spring inward at contact.
          if (g.type === 'crawler' && g.distance > 3 && target?.x === player.x && target.z === player.z) {
            const side = g.flank * min(1.64, (g.distance - 3) * 0.52)
            const x = player.x + side * cos(yaw),
              z = player.z + side * sin(yaw)
            if (inCave(x, z, 1) && clearLine(g.x, g.z, x, z, 1)) target = { x, z }
          }
          if (target) advance(g, target, spirits[g.type].sprint * min(1, 0.23 + (g.age - g.windup) * 5), dt)
          g.distance = distance(g, player)
          const hit =
            g.distance < (g.type === 'crawler' ? 2.32 : 1.85) && clearLine(g.x, g.z, player.x, player.z, 0.3)
          if (hit || g.age > 7 || g.distance > 29) {
            ghosts.splice(ghosts.indexOf(g), 1)
            active = null
            return hit ? g : undefined
          }
        }
      }
      speaker = active ?? (nearby?.state === 'walk' ? nearby : null)
      if (speaker) {
        const dx = speaker.x - player.x,
          dz = speaker.z - player.z
        speaker.right = dx * cos(yaw) + dz * sin(yaw)
        speaker.back = dz * cos(yaw) - dx * sin(yaw)
        speaker.occluded =
          !!active && nearby !== active && !clearLine(speaker.x, speaker.z, player.x, player.z, 0.35)
      }
      return active || (nearby && nearby.distance < 13) ? 'busy' : undefined
    },
  }
}

export function hauntedVisit(previous = [], random = Math.random) {
  return encounter(previous, random, haunting(random, previous))
}
