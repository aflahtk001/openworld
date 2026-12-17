const { hypot, cos, sin, max } = Math

// Retain a few metres of the actual walk. Following arc length keeps the
// Watcher on the player's side of the rock when a passage doubles back.
export function stalkerTrail(clearLine) {
  const trail = []
  let length = 0
  let ghost = null
  let waiting = null
  function clear() {
    ghost = null
    waiting = null
  }
  function record(x, z, travel) {
    if (travel > 1) {
      trail.length = 0
      clear()
    }
    length += travel
    if (trail.length && length - trail.at(-1).at < 0.2) return
    trail.push({ x, z, at: length })
    // Include room to back away for one camera turn at sprint speed.
    while (trail.length > 1 && length - trail[1].at > 20) trail.shift()
  }

  function locate(gap, x, z, yaw) {
    const at = length - gap
    const i = trail.findIndex((p) => p.at > at)
    if (i < 1) return
    const a = trail[i - 1],
      b = trail[i]
    const t = (at - a.at) / (b.at - a.at)
    const gx = a.x + (b.x - a.x) * t,
      gz = a.z + (b.z - a.z) * t
    const dx = gx - x,
      dz = gz - z
    // Listener coordinates, with the player's ears at the origin and -Z forward.
    return {
      x: gx,
      z: gz,
      right: dx * cos(yaw) + dz * sin(yaw),
      back: dz * cos(yaw) - dx * sin(yaw),
      distance: hypot(dx, dz),
      occluded: !clearLine(x, z, gx, gz, 0.35),
    }
  }

  return {
    record,
    clear,
    get active() {
      return !!(ghost || waiting)
    },
    get current() {
      return ghost
    },
    begin(x, z, yaw, random) {
      const start = locate(5.6, x, z, yaw)
      if (!start || start.occluded || start.distance < 4 || start.back < 0.78 * start.distance) return false
      ghost = {
        ...start,
        age: 0,
        walked: 0,
        behindYaw: yaw,
        duration: 7 + random() * 4,
        gap: 5.6,
        feint: random() >= 0.55,
      }
      return true
    },
    advance(dt, x, z, yaw, travel) {
      if (waiting) {
        // Stay silent for as long as the player studies the empty passage.
        // Walking away down another tunnel abandons this encounter.
        waiting.travel += travel
        if (waiting.travel > 14) return 'lost'
        if (cos(yaw - waiting.front) > 0.9) return 'returned'
        return
      }
      ghost.age += dt
      if (ghost.age >= ghost.duration) return 'lost'
      // When the player stops, take a few last steps, then breathe close by.
      let gap = 2.1 + 3.5 * max(0, 1 - ghost.age / 5) ** 2
      // Reversing movement (S) turns the camera more slowly than the
      // traveler. Step back along the trail instead of passing through them.
      if (ghost.reversing) gap = ghost.gap + travel
      let next = locate(gap, x, z, yaw)
      while (next && next.distance < 1.65) {
        ghost.reversing = true
        gap += 0.2
        next = locate(gap, x, z, yaw)
      }
      if (!next || next.distance > 7) return 'lost'
      ghost.walked += Math.abs(travel + ghost.gap - gap)
      ghost.gap = gap
      Object.assign(ghost, next)
      // Follow bends in the trail without mistaking the first part of a
      // camera swing for a change to the forward direction.
      if (ghost.back > 0.8 * ghost.distance && travel > 0.001)
        ghost.behindYaw = Math.atan2(x - ghost.x, ghost.z - z)
      if (!ghost.occluded && ghost.back < -0.67 * ghost.distance && cos(yaw - ghost.behindYaw) < 0.1) {
        if (!ghost.feint) return 'spotted'
        // Keep the last forward view. Turning in place must not move the
        // target heading partway around with the camera.
        waiting = { front: ghost.behindYaw, travel: 0 }
        ghost = null
      }
    },
  }
}
