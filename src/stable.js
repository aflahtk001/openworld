import { quality } from './quality.js'
import { createHorse } from './horse.js'
import { blocked, bridges, doors, ground, home } from './land.js'
import { waterLevel } from './headwaters.js'
import { inBounds } from './sailing.js'
import { abs, clamp, cos, hypot, pi, sin } from './art.js'

// The horses of the land: where they wait, who rides them, and how they move.

// Where each horse waits, and its coat. Append only: the position in this list
// is the number every player and the server use for the horse.
export const posts = [
  { x: 20, z: 14, coat: 0 }, { x: -20, z: 14, coat: 3 },
  { x: -90, z: 8, coat: 1 },
  { x: 232, z: -92, coat: 2 }, { x: 226, z: -128, coat: 3 },
  { x: -250, z: 58, coat: 1 }, { x: -262, z: 54, coat: 4 },
  { x: 243, z: 220, coat: 0 }, { x: 254, z: 218, coat: 2 },
  { x: 42, z: -196, coat: 4 },
  { x: -158, z: 80, coat: 0 }, { x: 88, z: 248, coat: 1 },
  { x: -146, z: -140, coat: 2 }, { x: -224, z: 184, coat: 3 },
  { x: -50, z: 288, coat: 4 }, { x: 562, z: 474, coat: 4 },
]
const NEAR = 90, HOME_AFTER = 300
const along = (rotY, d) => [-sin(rotY) * d, -cos(rotY) * d]

export function stable(scene, walls) {
  const open = (x, z) => {
    const y = ground(x, z)
    if (!inBounds(x, z) || y < waterLevel(x, z) + 0.15) return false
    if (doors.some((d) => hypot(d.x - x, d.z - z) < 4.5) || hypot(home.x - x, home.z - z) < 4) return false
    if (bridges.some((b) => abs(x - b.x) < (b.across ? b.d : b.w) / 2 + 1.5 && abs(z - b.z) < (b.across ? b.w : b.d) / 2 + 1.5)) return false
    for (let i = 0; i < 8; i++) {
      const px = x + 1.7 * cos((i * pi) / 4), pz = z + 1.7 * sin((i * pi) / 4)
      if (blocked(walls, px, y, pz, 0.5) || abs(ground(px, pz) - y) > 0.5 || ground(px, pz) < waterLevel(px, pz)) return false
    }
    return !blocked(walls, x, y, z, 0.6)
  }
  // Face the way with the most room to set off.
  const outlook = (at, first) => {
    let best = first, room = 0
    for (let i = 0; i < 12; i++) {
      const rotY = (first + (i * pi) / 6) % (2 * pi)
      let d = 1.2, y = ground(at.x, at.z)
      for (; d < 14; d += 0.6) {
        const [dx, dz] = along(rotY, d), x = at.x + dx, z = at.z + dz, next = ground(x, z)
        if (!inBounds(x, z) || abs(next - y) > 0.6 || next < waterLevel(x, z) || blocked(walls, x, next, z, 0.55)) break
        y = next
      }
      if (d > room + 0.1) { best = rotY; room = d }
    }
    return best
  }
  const taken = []
  const horses = posts.map((post, id) => {
    // Step outward from the post to the first clear, level, dry spot.
    let at = { x: post.x, z: post.z }
    for (let i = 0; i < 700; i++) {
      const r = 0.55 * Math.sqrt(i), x = post.x + r * cos(i * 2.4), z = post.z + r * sin(i * 2.4)
      if (open(x, z) && taken.every((t) => hypot(t.x - x, t.z - z) > 4)) { at = { x, z }; break }
    }
    taken.push(at)
    const rotY = outlook(at, (id * 2.4) % (2 * pi))
    return { id, coat: post.coat, home: { ...at, rotY }, x: at.x, z: at.z, rotY, rider: null, left: null, model: null }
  })

  /** The horse's body, made the first time someone comes near it. */
  function body(horse) {
    if (!horse.model) {
      horse.model = createHorse(horse.coat)
      scene.add(horse.model.root)
    }
    return horse.model
  }
  const tiltAt = (x, z, rotY) => {
    const [dx, dz] = along(rotY, 0.8)
    return clamp(Math.atan2(ground(x + dx, z + dz) - ground(x - dx, z - dz), 1.6), -0.5, 0.5)
  }

  function nearest(player) {
    let best = null, reach = 2.6
    for (const h of horses) {
      const d = hypot(h.x - player.x, h.z - player.z)
      if (h.rider === null && d < reach && abs(ground(h.x, h.z) - player.y) < 1.5) { best = h; reach = d }
    }
    return best
  }
  /** True where a standing horse is in the way. */
  function blocks(x, y, z, except = -1) {
    for (const h of horses) {
      if (h.rider !== null || h.id === except) continue
      const dx = x - h.x, dz = z - h.z
      if (abs(dx) > 1.6 || abs(dz) > 1.6) continue
      const side = dx * cos(h.rotY) - dz * sin(h.rotY), front = -dx * sin(h.rotY) - dz * cos(h.rotY)
      if (abs(side) < 0.52 && abs(front) < 1.15 && abs(y - ground(h.x, h.z)) < 1.6) return true
    }
    return false
  }
  function place(h, { x, z, rotY }) {
    Object.assign(h, { x, z, rotY })
  }
  function take(id, rider) {
    const h = horses[id]
    if (h) { h.rider = rider; h.left = null }
    return h
  }
  function leave(id, at, now) {
    const h = horses[id]
    if (!h) return
    h.rider = null
    if (at) { place(h, at); h.left = now }
    else { place(h, h.home); h.left = null }
  }
  /** Where to stand after getting down: the left side, or the right if blocked. */
  function besideSpot(x, z, rotY, free) {
    for (const s of [-1, 1]) for (const d of [0.95, 1.25]) {
      const px = x + s * d * cos(rotY), pz = z - s * d * sin(rotY)
      if (free(px, pz)) return { x: px, z: pz }
    }
    return { x, z }
  }

  let beat = 0
  /** Horses nobody rides. `local` also sends strays home when playing alone. */
  function idle(t, dt, player, local) {
    beat++
    for (const h of horses) {
      if (h.rider !== null) continue
      const d = hypot(h.x - player.x, h.z - player.z)
      if (local && h.left !== null && t - h.left > HOME_AFTER && d > 60) leave(h.id, null)
      if (d > Math.min(NEAR, quality.crowd)) {
        if (h.model) h.model.root.visible = false
        continue
      }
      const model = body(h)
      model.root.visible = true
      model.root.position.set(h.x, ground(h.x, h.z), h.z)
      model.root.rotation.y = h.rotY
      h.wait = (h.wait || 0) + dt
      if (d < 30 || beat % 3 === h.id % 3) {
        model.update(t, h.wait, { tilt: tiltAt(h.x, h.z, h.rotY) })
        h.wait = 0
      }
    }
  }
  return { horses, body, tiltAt, nearest, blocks, take, leave, besideSpot, idle }
}
