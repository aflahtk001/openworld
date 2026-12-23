import {
  V,
  rand,
  pick,
  pi,
  cos,
  sin,
  max,
  solid,
  unlit,
  lamp,
  panes,
  canopy,
  pool,
} from './art.js'
import { Site, oak, plaster, slate, wall } from './stonework.js'

const iron = 0x2a2629,
  beam = 0x4d3425

/** A wrought-iron lantern with horn panes. `scarlet` ones burn a little redder. */
export function lantern(b, x, y, z, s = 1, scarlet = false) {
  b.tube(x, y, z, 0.2 * s, 0.17 * s, 0.46 * s, scarlet ? 0xffb27c : 0xffe6b0, 6, lamp)
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3
    b.box(x + 0.185 * s * sin(a), y, z + 0.185 * s * cos(a), 0.032 * s, 0.5 * s, 0.032 * s, iron)
  }
  b.tube(x, y - 0.26 * s, z, 0.21 * s, 0.17 * s, 0.07 * s, iron, 6)
  b.tube(x, y + 0.25 * s, z, 0.24 * s, 0.24 * s, 0.05 * s, iron, 6)
  b.tube(x, y + 0.36 * s, z, 0.05 * s, 0.23 * s, 0.2 * s, iron, 6)
  b.tube(x, y + 0.54 * s, z, 0.018 * s, 0.018 * s, 0.2 * s, iron, 5)
  b.glow(x, y, z, s * 2.5, scarlet ? 0xff6a20 : 0xff8f30, 0.7)
}

/** A street lamp: an oak post on a stone foot with a lantern on an iron arm. */
export function post(b, x, y, z, s = 1) {
  b.box(x, y + 0.16 * s, z, 0.42 * s, 0.36 * s, 0.42 * s, 0xb9b1a6, wall)
  b.box(x, y + 1.3 * s, z, 0.17 * s, 2.5 * s, 0.17 * s, beam, oak)
  b.box(x + 0.28 * s, y + 2.46 * s, z, 0.74 * s, 0.07 * s, 0.07 * s, iron)
  b.beam(V(x + 0.06 * s, y + 2.1 * s, z), V(x + 0.42 * s, y + 2.43 * s, z), 0.025 * s, iron)
  b.tube(x, y + 2.62 * s, z, 0.02 * s, 0.13 * s, 0.2 * s, iron, 4)
  lantern(b, x + 0.52 * s, y + 1.9 * s, z, 1.02 * s)
  b.card(x + 0.4 * s, y + 0.036, z, 4.6 * s, 4.6 * s, 0xff8a3c, pool, 0, -pi / 2)
}

export function cherry(b, x, y, z, s = 1) {
  const bark = pick([0x332232, 0x322037, 0x392331])
  const lean = rand(-0.54, 0.54)
  const local = (dx, dy, dz) => V(x + s * dx, y + s * dy, z + s * dz)
  b.shadow(x, y, z, 6 * s, 5 * s)
  const trunk = local(lean, 2.1, 0.2)
  b.beam(local(0, -0.18, 0), trunk, 0.48 * s, bark, 0.29 * s)
  const turn = rand(0, 6)
  for (let i = 0; i < 7; i++) {
    const a = turn + i * 2.4
    const length = i === 0 ? 0.18 : rand(1.42, 2.72)
    const height = i === 0 ? 5.28 : rand(3.1, 4.9)
    const elbow = local(lean + cos(a) * length * 0.66, height * 0.68, sin(a) * length * 0.62)
    const tip = local(lean + cos(a) * length, height, sin(a) * length)
    b.beam(trunk, elbow, s * 0.226, bark, s * 0.135)
    b.beam(elbow, tip, s * 0.154, bark, s * 0.06)
    b.beam(local(0, 0.43, 0), local(cos(a) * 0.88, 0.02, sin(a) * 0.88), 0.19 * s, bark, 0.04 * s)
    const fork = tip.clone().add(V(s * cos(a + 1.38), s * rand(-0.65, 0.14), s * sin(a + 1.38)))
    b.beam(elbow, fork, 0.09 * s, bark, 0.03 * s)
    for (let k = 0; k < 3; k++) {
      const v = k === 2 ? fork : tip
      const size = rand(3.7, 5.3) * s * (k === 2 ? 0.73 : 1)
      const tint = pick([0xffe6f6, 0xfad1ff, 0xd3bbff, 0xffefff, 0xf4ceff])
      b.card(
        v.x,
        v.y,
        v.z,
        size,
        size * rand(0.47, 0.61),
        tint,
        canopy,
        turn + k * 1.26,
        rand(-0.7, 0.7),
        rand(-0.29, 0.29),
      )
    }
    if (i % 3 === 2) {
      lantern(b, elbow.x, elbow.y - 0.58 * s, elbow.z, 0.81 * s, true)
    }
  }
  b.block(x, z, 0.72 * s, 0.72 * s, y + 3.2 * s)
}

export function pine(b, x, y, z, s = 1, snow = true) {
  b.shadow(x, y, z, 3.8 * s, 3.8 * s)
  b.tube(x, y + s, z, 0.13 * s, 0.24 * s, 2 * s, 0x392538, 6)
  for (let j = 0; j < 6; j++) {
    const r = (1.54 - j * 0.195) * s
    const top = y + (2.78 + j * 0.63) * s
    b.tube(x, top - s, z, 0.02, r, 2 * s, pick([0x16354b, 0x1c4557, 0x102d40]), 9)
    if (snow) b.tube(x, top - 0.75 * s, z, 0.012, r * 0.94, 1.78 * s, 0xc7dbff, 9)
  }
  b.block(x, z, 0.5 * s, 0.5 * s, y + 4 * s)
}

function casement(s, u, h, v, angle, w = 1.15, tall = 1.45, lit = 0) {
  const du = sin(angle), dv = cos(angle)
  s.box(u, h, v, w + 0.26, tall + 0.26, 0.2, beam, oak, angle)
  s.box(u + du * 0.08, h, v + dv * 0.08, w, tall, 0.09, 0xffe0b0, panes, angle)
  s.box(u + du * 0.12, h - tall / 2 - 0.17, v + dv * 0.12, w + 0.44, 0.11, 0.36, 0xc9c1b4, wall, angle)
  for (const k of [-1, 1])
    s.box(u + du * 0.1 + k * cos(angle) * (w * 0.75 + 0.12), h, v + dv * 0.1 - k * sin(angle) * (w * 0.75 + 0.12), w * 0.46, tall + 0.12, 0.07, 0x5a4636, oak, angle)
  if (lit) s.glow(u + du * 0.4, h, v + dv * 0.4, 2.8, 0xff9a36, lit)
}

/** A merchant's house: stone below, jettied timber and plaster above. */
export function house(b, x, y, z, w, d, floors = 2, { snow = false, reach = 0.69 } = {}) {
  // Each house keeps the number of steps it takes from the shared stream, so
  // the trees planted after it stay where they have always been.
  const first = rand()
  if (!snow) {
    let steps = -1
    for (let i = 0; i < floors; i++) for (const k of [w, d]) steps += 2 * max(3, Math.round((k - 0.8 * i) / 2))
    for (let i = 0; i < steps; i++) rand()
  }
  const tone = (n) => Math.floor(first * 997 * n) % 6
  const stone = [0xe0cdb2, 0xd2c2b2, 0xdcc6a4, 0xc9bfb4, 0xd8c8b8, 0xcfbea4][tone(1)]
  const lime = [0xf4e6cc, 0xe8cfa6, 0xdcb99a, 0xf0dcc0, 0xd9d2c2, 0xe6c49a][tone(3)]
  const tile = [0xa65440, 0x8c4a3c, 0x66727e, 0xb0623f, 0x7c5a4c, 0x59656e][tone(7)]
  const s = new Site(b, x, y, z), low = 3.25, high = 2.85
  s.shadow(0, 0, w + 5, d + 5)
  s.box(0, low / 2, 0, w, low, d, stone, wall)
  s.box(0, 0.3, 0, w + 0.36, 0.6, d + 0.36, stone, wall)
  for (const p of [-1, 1]) for (const q of [-1, 1]) s.box((p * w) / 2, low / 2, (q * d) / 2, 0.62, low, 0.62, 0xe6dccd, wall)
  for (const q of [-1, 1]) for (const k of [-1, 1]) {
    if (w > 7.5 || q < 0) casement(s, k * w * 0.32, 1.85, (q * d) / 2, q > 0 ? 0 : pi, 1.05, 1.35, q > 0 ? 0.32 : 0)
    casement(s, (q * w) / 2, 1.85, k * d * 0.25, (q * pi) / 2, 1.05, 1.35)
  }
  let top = low, W = w, D = d
  for (let f = 1; f < floors; f++) {
    const step = reach / (floors - 1)
    W += step * 1.5; D += step * 1.5
    const mid = top + high / 2
    s.box(0, mid, 0, W, high, D, lime, plaster)
    for (const e of [0.1, high - 0.1]) s.box(0, top + e, 0, W + 0.18, 0.26, D + 0.18, beam, oak)
    s.box(0, top + high * 0.36, 0, W + 0.12, 0.15, D + 0.12, beam, oak)
    for (const q of [-1, 1]) {
      // Joist ends carry the jetty, with posts and braces between the windows.
      for (let i = 0; i <= Math.round(W / 0.8); i++) s.box((i / Math.round(W / 0.8) - 0.5) * (W - 0.3), top - 0.1, (q * D) / 2 - q * 0.1, 0.17, 0.2, 0.5, beam, oak)
      const face = (long, wide, angle) => {
        const n = max(2, Math.round(long / 2.7)), bay = long / n
        const put = (u, h, a, c, tilt = 0) => s.box(u * cos(angle) + (wide / 2 + 0.03) * sin(angle), h, (wide / 2 + 0.03) * cos(angle) - u * sin(angle), a, c, 0.16, beam, oak, angle, 0, tilt)
        for (let i = 0; i <= n; i++) {
          const u = (i / n - 0.5) * (long - 0.1)
          put(u, mid, 0.22, high)
          if (i === n) continue
          const m = u + bay / 2
          casement(s, m * cos(angle) + (wide / 2) * sin(angle), mid + 0.2, (wide / 2) * cos(angle) - m * sin(angle), angle, 0.95, 1.25, angle === 0 && i % 2 ? 0.26 : 0)
          for (const k of [-1, 1]) put(m + k * bay * 0.3, top + high * 0.18, 0.13, high * 0.4, k * 0.8)
        }
      }
      face(W, D, q > 0 ? 0 : pi)
      face(D, W, (q * pi) / 2)
    }
    top += high
  }
  const rise = W * 0.62, roof = snow ? 0xe9f1fb : tile
  s.gable(0, top, 0, W, D, rise, roof, { stone: floors > 1 ? lime : stone, end: floors > 1 ? plaster : wall, over: 0.75, cover: snow ? solid : slate })
  if (snow) s.gable(0, top - 0.16, 0, W, D, rise, 0x4a4650, { stone: lime, end: plaster, over: 0.85 })
  const slope = Math.atan2(rise, W / 2)
  for (const q of [-1, 1]) {
    const v = q * (D / 2 + 0.04)
    s.box(0, top + rise * 0.42, v, 0.2, rise * 0.84, 0.14, beam, oak)
    s.box(0, top + rise * 0.36, v, W * 0.62, 0.2, 0.14, beam, oak)
    casement(s, W * 0.0, top + rise * 0.2, v + q * 0.02, q > 0 ? 0 : pi, 0.95, 1, q > 0 ? 0.24 : 0)
    // Barge boards finish the edges of the roof.
    for (const k of [-1, 1]) s.box(k * (W / 4 + 0.2), top + rise / 2 - 0.2, q * (D / 2 + 0.55), Math.hypot(rise, W / 2) + 0.6, 0.34, 0.12, beam, oak, 0, 0, -k * slope)
    // A dormer looks out from each side of the roof.
    if (w > 8.5) {
      const u = q * W * 0.29, h = top + rise * 0.24
      s.box(u, h + 0.7, 0, 1.6, 1.9, 1.7, lime, plaster)
      casement(s, u + q * 0.8, h + 0.75, 0, (q * pi) / 2, 0.8, 0.95, 0.2)
      s.gable(u - q * 0.2, h + 1.6, 0, 1.9, 2.1, 0.95, roof, { across: true, stone: lime, end: plaster, over: 0.25, cover: snow ? solid : slate })
    }
  }
  s.box(W * 0.24, top + rise * 0.72, -D * 0.24, 0.98, rise * 0.95, 0.98, 0xc2a894, wall)
  s.box(W * 0.24, top + rise * 1.2, -D * 0.24, 1.22, 0.24, 1.22, snow ? 0xeaf2fb : 0xb5aca0, wall)
  for (const k of [-1, 1]) s.tube(W * 0.24 + k * 0.24, top + rise * 1.2 + 0.34, -D * 0.24, 0.13, 0.17, 0.5, 0x9c5a42, 8)
  s.door(0, d / 2, 0xe2d8c8, { w: 1.9 })
  s.b.card(x, y + 0.03, z + d / 2 + 1.6, 5.4, 5.4, 0xff973e, pool, 0, -pi / 2)
  s.block(0, 0, w + (snow ? 0.1 : 1.38), d + (snow ? 0.1 : 1.38), top + 2)
}
