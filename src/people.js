import * as T from 'three'
import { Builder, pi, sin, cos, unlit, V, rand, pick } from './art.js'
import { ground } from './land.js'
import { quality } from './quality.js'
import { snowOffset } from './terrain.js'
import { traveler } from './traveler.js'
import { randomAvatar } from './avatar.js'

// Villagers use the same jointed figures as players, each with its own
// everyday outfit. The same seed gives the same people on every visit.
function seeded(n) {
  let a = (n * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const heading = (dx, dz) => Math.atan2(-dx, -dz)
const turnToward = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

export function guests(scene, dance = false) {
  const updates = []
  if (dance) {
    for (const [i, [x, z]] of [
      [-3, 1.3],
      [3.5, -0.3],
      [1, 3.56],
      [-3.82, -2.8],
    ].entries()) {
      const pair = new T.Group()
      pair.position.set(x, 0, z)
      scene.add(pair)
      const dancers = [-1, 1].map((s, k) => {
        rand() // keep the shared world seed in step with the earlier figures
        const random = seeded(101 + i * 2 + k)
        const look = randomAvatar(random)
        const person = traveler({ crowd: true, avatar: { ...look, body: k ? 'female' : 'male', cloak: 'none', hat: 'none' } })
        person.root.position.z = s * 0.57
        if (s < 0) person.root.rotation.y = pi
        person.shadow.position.set(0, 0.03, s * 0.57)
        pair.add(person.root, person.shadow)
        return person
      })
      let last = null
      updates.push((t) => {
        const dt = last === null ? 0 : Math.min(0.1, t - last)
        last = t
        pair.rotation.y = t * 0.76 + i
        pair.position.z = z + 0.43 * sin(t + i)
        for (const person of dancers) person.update(t, dt, 0, false, false, 'dance')
      })
    }
  } else {
    for (const [i, [x, z, range]] of [
      [-3.8, -10, 7],
      [7, -10, 6],
      [2, -26, 6],
      [-7, -22, 5],
      [19, 21, 5],
      [100 + snowOffset.x, -17 + snowOffset.z, 10],
      [106 + snowOffset.x, 1 + snowOffset.z, 17],
      [93 + snowOffset.x, 1 + snowOffset.z, 2],
      [-253, 41, 10],
      [251, 204, 9],
      [44, -213, 7],
    ].entries()) {
      rand(), rand() // keep the shared world seed in step with the earlier figures
      const random = seeded(7 + i)
      const person = traveler({ crowd: true, avatar: randomAvatar(random) })
      scene.add(person.root, person.shadow)
      // Walk between two ends of a short path at a person's pace, stop for a
      // while at each end, glance around, then turn and walk back.
      const ends = [
        { x: x - 0.45, z: z - range },
        { x: x + 0.45, z: z + range },
      ]
      const pace = 1.05 + random() * 0.4
      const state = { at: { ...ends[0] }, goal: 1, wait: random() * 3, greeted: false, waving: 0 }
      state.at.z += random() * range
      person.root.rotation.y = heading(ends[1].x - ends[0].x, ends[1].z - ends[0].z)
      let last = null
      updates.push((t, player) => {
        const dt = last === null ? 0 : Math.min(0.1, t - last)
        last = t
        const away = Math.hypot(player.x - state.at.x, player.z - state.at.z)
        const visible = away < quality.crowd
        // Someone out of sight costs nothing at all.
        if (visible !== Boolean(person.root.parent)) {
          if (visible) scene.add(person.root, person.shadow)
          else scene.remove(person.root, person.shadow)
        }
        if (!visible) return
        let speed = 0
        const goal = ends[state.goal]
        const dx = goal.x - state.at.x,
          dz = goal.z - state.at.z
        const left = Math.hypot(dx, dz)
        if (away > 12) state.greeted = false
        if (state.wait > 0) {
          state.wait -= dt
          // Face a traveler who comes close, and greet them once.
          if (away < 5) {
            person.root.rotation.y = turnToward(person.root.rotation.y, heading(player.x - state.at.x, player.z - state.at.z), 1 - Math.exp(-dt * 4))
            if (!state.greeted) {
              state.greeted = true
              state.waving = 2.2
              state.wait = Math.max(state.wait, 3)
            }
          } else if (state.wait < 0.8) {
            person.root.rotation.y = turnToward(person.root.rotation.y, heading(dx, dz), 1 - Math.exp(-dt * 5))
          }
        } else if (left < 0.1) {
          state.goal = 1 - state.goal
          state.wait = 1.5 + random() * 4
        } else if (away < 2.2) {
          // Step aside rather than walking through the traveler.
          state.wait = 1.2
        } else {
          const step = Math.min(left, pace * dt)
          state.at.x += (dx / left) * step
          state.at.z += (dz / left) * step
          speed = pace
          person.root.rotation.y = turnToward(person.root.rotation.y, heading(dx, dz), 1 - Math.exp(-dt * 6))
        }
        state.waving = Math.max(0, state.waving - dt)
        const y = ground(state.at.x, state.at.z)
        person.root.position.set(state.at.x, y, state.at.z)
        person.shadow.position.set(state.at.x, y + 0.04, state.at.z)
        person.update(t, dt, speed, false, false, state.waving > 0 ? 'wave' : null)
      })
    }
  }
  return (t, player) => updates.forEach((f) => f(t, player))
}

export function spirit(scene, x, z, y) {
  const group = new T.Group()
  scene.add(group)
  const b = new Builder(group)
  const gold = 0xffdb65
  b.ball(0, 0, 0, 0.62, 0.83, 0.62, 0xfff8c2, unlit)
  for (const s of [-1, 1]) {
    b.tube(0, 0.35 * s, 0, 0.217, 0.24, 0.105, gold, 12, unlit)
    b.tube(0, 0.43 * s, 0, 0.137, 0.137, 0.06, 0x713029)
  }
  b.tube(0, -0.557, 0, 0.024, 0.066, 0.22, gold, 6, unlit)
  b.glow(0, 0, 0, 4.2, 0xff9722, 0.97)
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4
    b.ball(0.57 * sin(a), rand(-0.66, 0.66), 0.57 * cos(a), 0.045, 0.047, 0.045, gold, unlit)
  }
  b.finish()
  const hoop = new T.Mesh(new T.TorusGeometry(0.69, 0.019, 7, 4), new T.MeshBasicMaterial({ color: gold }))
  group.add(hoop)
  return (t, visible) => {
    group.visible = visible
    group.position.set(x, y + 1.3 + 0.15 * sin(t * 2), z)
    group.rotation.y = t * 0.93
    hoop.rotation.y = -t * 0.93 + 0.27 * sin(t)
  }
}
