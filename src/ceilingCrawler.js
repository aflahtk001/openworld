import { caveFloor, ceiling, clearance, clearLine, inCave, outcrops } from './hollow.js'

const { PI, atan, atan2, sin, cos, hypot, min, max, abs, sqrt } = Math
const mix = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)
const turn = (a) => atan2(sin(a), cos(a))
const gap = (a, b) => hypot(b.x - a.x, b.z - a.z)

// Find a wall on either side of the actual passage. Avoid the isolated
// pillars and inside corners where the long forelimbs would enter solid rock.
export function findWall(g, side) {
  const lane = atan2(g.b.x - g.a.x, g.b.z - g.a.z)
  for (const s of [side, -side]) {
    for (const skew of [0, 0.4, -0.4, 0.78, -0.78]) {
      const yaw = lane + (s * PI) / 2 + skew,
        dx = sin(yaw),
        dz = cos(yaw)
      let d = 0
      while (d < 6.5 && clearance(g.x + d * dx, g.z + d * dz) > 0) d += 0.12
      if (d < 1.23 || d >= 6.5) continue
      d -= 0.06
      const x = g.x + d * dx,
        z = g.z + d * dz
      if (outcrops.some((r) => hypot(r.x - x, r.z - z) < 2.9)) continue
      if (clearance(x - 0.92 * dx, z - 0.92 * dz) < 0.61 || clearance(x + 0.68 * dx, z + 0.68 * dz) > -0.27)
        continue
      if ([-1, 1].some((k) => abs(clearance(x + k * dz * 0.79, z - k * dx * 0.79)) > 0.61)) continue
      return { x, z, dx, dz, d, yaw, top: ceiling(x, z, 0), floor: caveFloor(x, z) }
    }
  }
}

function roofHeight(x, z) {
  // Allow space for the spine below the ridge where two slopes meet.
  return ceiling(x, z) - 1.12
}

function roofFrame(g) {
  const { x, z, yaw } = g
  const dx = (ceiling(x + 0.75, z) - ceiling(x - 0.75, z)) / 1.5
  const dz = (ceiling(x, z + 0.75) - ceiling(x, z - 0.75)) / 1.5
  const pitch = -atan(dx * sin(yaw) + dz * cos(yaw))
  return { y: roofHeight(x, z), pitch, roll: PI + atan((dx * cos(yaw) - dz * sin(yaw)) * cos(pitch)) }
}

export function beginClimb(g, random) {
  const wall = findWall(g, g.flank)
  if (!wall) return
  g.climb = { wall, time: 0, wait: 1.55 + random() * 2.28, initialYaw: g.yaw }
  g.state = 'climb'
  g.surface = { y: caveFloor(g.x, g.z) + 0.84, pitch: 0, roll: 0 }
}

// The anchor is the pelvis. Round each inside corner with the head leading,
// from the floor up the recessed rock, then along the sloping vault.
function ascend(g, c) {
  const { x, z, dx, dz, d, yaw, top, floor } = c.wall
  const run = (d - 1.19) / 6
  const t = c.time - 0.23
  if (t < 0) {
    g.yaw = c.initialYaw + turn(yaw - c.initialYaw) * ease(c.time / 0.23)
    return
  }
  g.yaw = yaw
  const height = top - floor
  const endX = x - dx * 1.62,
    endZ = z - dz * 1.62
  const path = [
    [0, d, caveFloor(x - dx * d, z - dz * d) + 0.84, 0],
    [run, 1.19, floor + 0.84, -0.29],
    [run + 0.24, 0.49, floor + 1.55, -1.24],
    [run + 0.52, 0.42, floor + height * 0.69, -PI / 2],
    [run + 0.74, 0.69, top - 0.24, -2.03],
    [run + 1.04, 1.62, roofHeight(endX, endZ), -2.39],
  ]
  for (let i = 1; i < path.length; i++) {
    const [end, r, y, pitch] = path[i]
    if (t >= end) continue
    const [start, r0, y0, p0] = path[i - 1]
    const f = (t - start) / (end - start),
      offset = mix(r0, r, f)
    g.x = x - dx * offset
    g.z = z - dz * offset
    g.surface = { y: mix(y0, y, f), pitch: mix(p0, pitch, ease(f)), roll: 0 }
    return
  }
  g.x = endX
  g.z = endZ
  g.yaw += PI
  g.state = 'ceiling'
  g.surface = { y: roofHeight(g.x, g.z), pitch: 2.39 - PI, roll: PI }
  c.time = 0
}

// Lead the player by the expected flight time. Shorten the jump in a
// dead end and skip it if a wall separates the takeoff and landing points.
function landing(player, yaw, c, flank) {
  // Bias the landing to one shoulder so the low silhouette clears the hat.
  // Reserve the distance the traveler will cover in flight, even at a sprint.
  const forward = max(0, c.vx * sin(yaw) - c.vz * cos(yaw))
  const across = c.vx * cos(yaw) + c.vz * sin(yaw)
  for (const distance of [4.3, 3.3, 2.1, 1.25]) {
    for (const side of [1.28 * flank, -1.28 * flank, 0]) {
      const ahead = forward * 0.71 + distance,
        lateral = side + 0.58 * across
      const px = player.x + sin(yaw) * ahead + cos(yaw) * lateral
      const pz = player.z - cos(yaw) * ahead + sin(yaw) * lateral
      if (inCave(px, pz, 1.16) && clearLine(player.x, player.z, px, pz)) return { x: px, z: pz }
    }
  }
}

function follow(g, c, player, yaw, route, dt) {
  const target = landing(player, yaw, c, g.flank)
  const close = gap(g, player) < 4 && clearLine(g.x, g.z, player.x, player.z)
  if (close) c.followed = (c.followed ?? 0) + dt
  const ready = c.followed >= c.wait || c.time > 6.4
  const goal = ready && target ? target : player
  const next = route(g.x, g.z, goal.x, goal.z)
  if (next) {
    const d = gap(g, next)
    const desired = atan2(next.x - g.x, next.z - g.z)
    const delta = turn(desired - g.yaw)
    if (d > 0.23) g.yaw += Math.sign(delta) * min(abs(delta), dt * 9)
    const travel = min(d, dt * (ready ? 15.4 : min(13.3, d * 3.3))) * max(0.1, cos(delta))
    if (d > 0.02) {
      g.x += ((next.x - g.x) * travel) / d
      g.z += ((next.z - g.z) * travel) / d
    }
  }
  const frame = roofFrame(g),
    blend = 1 - Math.exp(-dt * 11)
  frame.pitch = mix(g.surface.pitch, frame.pitch, blend)
  frame.roll = mix(g.surface.roll, frame.roll, blend)
  g.surface = frame
  if (!ready) return
  // When the traveler faces directly into rock, stay above them briefly,
  // then dismount on nearby open ground and resume the ordinary chase.
  const dest = target ?? (c.time > 7.5 && hypot(c.vx, c.vz) < 1 ? { x: g.x, z: g.z } : null)
  if (!dest || gap(g, dest) > 3.65 || !clearLine(g.x, g.z, dest.x, dest.z, 0.82)) return
  const ground = caveFloor(dest.x, dest.z) + 0.84
  const fall = g.surface.y - ground
  if (fall < 1.4) return
  for (let i = 1; i < 8; i++) {
    const f = i / 8,
      x = mix(g.x, dest.x, f),
      z = mix(g.z, dest.z, f)
    if (g.surface.y - fall * (0.25 * f + 0.75 * f * f) > ceiling(x, z) - 0.64) return
  }
  const duration = min(0.77, sqrt(fall / 13.3))
  const facing = atan2(player.x + c.vx * duration - dest.x, player.z + c.vz * duration - dest.z)
  c.flight = {
    from: { x: g.x, z: g.z, yaw: g.yaw, ...g.surface },
    dest,
    ground,
    duration,
    rotation: turn(facing - g.yaw),
  }
  c.time = 0
  g.state = 'drop'
}

function dive(g, c) {
  const { from, dest, ground, duration, rotation } = c.flight
  const f = min(1, c.time / duration),
    t = ease(f)
  g.x = mix(from.x, dest.x, f)
  g.z = mix(from.z, dest.z, f)
  g.yaw = from.yaw + rotation * t
  g.surface = {
    y: mix(from.y, ground, 0.25 * f + 0.75 * f * f),
    pitch: from.pitch * (1 - t) + 0.53 * sin(PI * f),
    roll: mix(from.roll, 0, ease(min(1, f * 1.25))),
  }
  if (f >= 1) {
    g.state = 'land'
    g.surface = null
    c.time = 0
  }
}

export function crawl(g, dt, player, yaw, route) {
  const c = g.climb
  c.time += dt
  // Reject teleports; damp the lead estimate over several simulation ticks.
  const gain = min(1, dt * 12)
  const vx = dt ? (player.x - (c.x ?? player.x)) / dt : 0,
    vz = dt ? (player.z - (c.z ?? player.z)) / dt : 0
  const scale = min(1, 9.6 / (hypot(vx, vz) || 1))
  c.vx = mix(c.vx ?? 0, vx * scale, gain)
  c.vz = mix(c.vz ?? 0, vz * scale, gain)
  c.x = player.x
  c.z = player.z
  const x = g.x,
    z = g.z,
    y = g.surface?.y
  if (g.state === 'climb') ascend(g, c)
  else if (g.state === 'ceiling') follow(g, c, player, yaw, route, dt)
  else if (g.state === 'drop') dive(g, c)
  else if (c.time >= 0.32) {
    g.climb = null
    g.state = 'run'
    g.age = g.windup
  }
  const travel = g.surface && g.state !== 'drop' ? hypot(x - g.x, y - g.surface.y, z - g.z) : 0
  g.speed = dt ? travel / dt : 0
  g.cycle += travel / (2.48 + min(1, g.speed / 12) * 2.87)
  g.distance = gap(g, player)
  g.above = g.surface ? max(0, g.surface.y - caveFloor(player.x, player.z) - 1.55) : 0
}
