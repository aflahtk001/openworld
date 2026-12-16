import * as T from 'three'
import { Builder, pi, sin, cos, unlit, V, rand, pick } from './art.js'
import { ground } from './land.js'
import { snowOffset } from './terrain.js'

function citizen(group, cloak, height) {
  const body = new T.Group()
  group.add(body)
  const b = new Builder(body)
  const hair = pick([0x2c1626, 0x22213a, 0x502935])
  const sash = 0xffca73
  b.tube(0, 0.58, 0, 0.19, 0.365, 0.98, cloak, 12)
  b.tube(0, 0.14, 0, 0.344, 0.36, 0.051, sash, 12)
  b.tube(0, 1.215, 0, 0.25, 0.197, 0.42, cloak, 12)
  b.tube(0, 1.064, 0, 0.22, 0.215, 0.086, sash, 12)
  b.tube(0, 1.44, 0, 0.138, 0.238, 0.093, sash, 12)
  b.ball(0, 1.62, 0, 0.367, 0.441, 0.374, 0xecad86)
  b.ball(0, 1.698, 0.064, 0.402, 0.411, 0.389, hair)
  b.ball(0, 1.915, 0.091, 0.206, 0.209, 0.197, hair)
  b.tube(0, 1.84, 0.092, 0.095, 0.09, 0.065, sash)
  for (let s of [-1, 1]) {
    b.ball(s * 0.075, 1.638, -0.171, 0.034, 0.056, 0.027, hair)
    b.ball(s * 0.161, 1.591, 0, 0.071, 0.281, 0.218, hair)
    b.beam(V(s * 0.218, 1.37, 0), V(s * 0.284, 1.03, -0.147), 0.12, cloak, 0.149)
    b.ball(s * 0.285, 1, -0.181, 0.136, 0.145, 0.154, 0xf4bc94)
    b.ball(s * 0.117, 0.071, -0.063, 0.19, 0.144, 0.28, hair)
  }
  b.shadow(0, 0, 0, 1.55, 1.25)
  b.finish()
  body.scale.setScalar(height)
  return body
}

export function guests(scene, dance = false) {
  const updates = []
  const colors = [0x378995, 0xbf425e, 0x74479a, 0x3863a2, 0x3f7964, 0xaa503a]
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
      for (const s of [-1, 1]) {
        const guest = citizen(pair, colors[i + (s > 0 ? 2 : 0)], 1 + 0.063 * s)
        guest.position.z = s * 0.57
        if (s < 0) guest.rotation.y = pi
      }
      updates.push((t) => {
        pair.rotation.y = t * 0.76 + i
        pair.position.z = z + 0.43 * sin(t + i)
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
      const person = citizen(scene, colors[i % 6], rand(0.89, 1.09))
      person.position.set(x, ground(x, z), z)
      updates.push((t, player) => {
        person.visible = Math.hypot(player.x - x, player.z - z) < 115
        if (!person.visible) return
        const a = i * 2.4 + (t * 1.24) / range
        person.position.z = z + sin(a) * range
        person.position.x = x + 0.86 * cos(a)
        person.rotation.y = Math.atan2(sin(a) * 0.86, -cos(a) * range)
        person.position.y = ground(person.position.x, person.position.z) + 0.024 * (1 + sin(t * 6 + i))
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
