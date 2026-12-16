import * as T from 'three'
import { V, pi, rand, pick, cos, sin, solid, unlit, brick, timber, shoji } from './art.js'
import { door, lantern, post } from './scenery.js'
import { deck } from './land.js'

const dark = 0x261c33,
  gold = 0xffc26d,
  red = 0xb93423
export function bridge(b, span) {
  const { x, z, d, w, stone, across } = span
  const p = (side, t, h) =>
    V(x + (across ? (t - 0.5) * d : side), deck(span, t) + h, z + (across ? side : (t - 0.5) * d))
  const steps = Math.round(d / (stone ? 0.72 : 0.37))
  const rot = across ? pi / 2 : 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const slope = -Math.atan((span.rise + 4 * span.arch * (1 - 2 * t)) / d)
    const a = p(0, t, -0.11)
    const color = stone ? 0xb6b8cd : pick([0xa2604e, 0xb57858, 0x9a604e, 0xa46d57, 0x975d4e])
    b.box(
      a.x,
      a.y,
      a.z,
      w + 0.27,
      0.22,
      d / steps / Math.cos(slope) - 0.007,
      color,
      stone ? brick : timber,
      rot,
      slope,
    )
    if (!stone)
      for (let j = 0; j < 7; j++) {
        const u = rand(-1, 1)
        const pt = p(u * w * 0.5, t + rand(-0.4, 0.4) / steps, 0.019)
        const size = rand(0.026, 0.076)
        b.ball(
          pt.x,
          pt.y,
          pt.z,
          size * 1.52,
          0.012,
          size,
          pick([0xffaadd, 0xf79dc9, 0xffccce]),
          unlit,
          0,
          rand(0, 6),
        )
      }
  }
  const segments = stone ? 10 : 12
  for (const side of [-1, 1]) {
    const edge = (side * w) / 2
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        a = p(edge, t, 0)
      const major = i % 2 === 0
      const h = major ? 1.33 : 1.08
      const column = stone ? 0x8789a2 : 0x982a21
      b.box(a.x, a.y + h / 2 - 0.06, a.z, 0.246, h + 0.12, 0.246, column)
      for (const y of [0.12, h - 0.06]) {
        b.box(a.x, a.y + y, a.z, 0.3, 0.147, 0.3, dark)
        b.box(a.x, a.y + y + 0.078, a.z, 0.303, 0.024, 0.303, gold)
      }
      if (major) {
        b.box(a.x, a.y + h + 0.26, a.z, 0.47, 0.54, 0.47, 0xfff7bd, shoji)
        for (const dx of [-1, 1])
          for (const dz of [-1, 1])
            b.box(a.x + 0.223 * dx, a.y + h + 0.26, a.z + 0.223 * dz, 0.047, 0.54, 0.047, dark)
        b.box(a.x, a.y + h + 0.55, a.z, 0.61, 0.07, 0.61, dark)
        b.tube(a.x, a.y + h + 0.69, a.z, 0.061, 0.44, 0.25, 0x273451, 4)
        b.ball(a.x, a.y + h + 0.85, a.z, 0.1, 0.15, 0.1, gold)
        b.glow(a.x, a.y + h + 0.24, a.z, 3.8, 0xff7524, 0.84)
      } else b.ball(a.x, a.y + h + 0.14, a.z, 0.23, 0.29, 0.23, gold)
      if (i === segments) continue
      const t2 = (i + 1) / segments
      for (const level of [-0.21, 0.22, 0.86, 0.965]) {
        const color = level < 0 || level > 0.9 ? dark : stone ? 0xbcc3da : red
        const r = level < 0 ? 0.19 : level > 0.9 ? 0.064 : 0.112
        b.beam(p(edge, t, level), p(edge, t2, level), r, color, r, 8)
      }
      for (let k = 1; k <= 5; k++) {
        const q = p(edge, t + k / 6 / segments, 0.52)
        b.box(q.x, q.y, q.z, 0.085, 0.71, 0.085, column)
      }
      if (major) {
        const q = p(edge, t, -0.42)
        b.tube(
          q.x,
          q.y / 2 - 0.1,
          q.z,
          stone ? 0.59 : 0.31,
          stone ? 0.8 : 0.38,
          q.y + 0.45,
          stone ? 0x797589 : dark,
          8,
        )
      }
    }
  }
}

const gableProfile = new T.Shape([new T.Vector2(-0.5, 0), new T.Vector2(0.5, 0), new T.Vector2(0, 0.5)])
const gable = new T.ExtrudeGeometry(gableProfile, { depth: 1, bevelEnabled: false })
export function cottage(b, x, y, z, w, d, floors = 2) {
  const wall = pick([0xb58368, 0xb69485, 0x94716a, 0xac7661])
  const h = floors * 3
  b.block(x, z, w, d, y + h + 2, true)
  b.shadow(x, y, z, w + 4, d + 4)
  b.box(x, y + h / 2, z, w, h, d, wall, timber)
  const top = y + h
  b.piece(gable, timber, wall, x, top, z - d / 2, w, w, d)
  for (let j = 0; j <= floors; j++) b.box(x, y + 3 * j + 0.05, z, w + 0.3, 0.23, d + 0.28, 0x432638)
  for (let side of [-1, 1]) {
    const slope = (-side * pi) / 4
    const a = x + side * (w / 4 + 0.2)
    b.box(a, top + w / 4 - 0.22, z, w * 0.707 + 1, 0.39, d + 1.46, dark, solid, 0, 0, slope)
    b.box(a, top + w / 4 + 0.04, z, w * 0.707 + 1.1, 0.38, d + 1.56, 0xe1efff, solid, 0, 0, slope)
    for (let j = 0; j < floors; j++) {
      for (let k of [-1, 0, 1]) {
        if (k === 0 && j === 0 && side === 1) continue
        const wx = x + k * w * 0.31,
          wz = z + side * (d / 2 + 0.05),
          wy = y + 1.66 + j * 3
        b.box(wx, wy, wz, 1.57, 1.98, 0.28, dark)
        b.box(wx, wy, wz + 0.15 * side, 1.29, 1.63, 0.07, 0xffe9b1, shoji)
        b.box(wx, wy - 0.91, wz + 0.15 * side, 1.75, 0.12, 0.41, 0xe4edff)
        if (j === 0) b.glow(wx, wy, wz, 3.1, 0xff9b31, 0.46)
      }
      for (let k of [-1, 1]) {
        b.box(x + (side * w) / 2, y + 1.55 + j * 3, z + k * d * 0.24, 0.32, 1.82, 1.47, dark)
        b.box(
          x + side * (w / 2 + 0.17),
          y + 1.55 + j * 3,
          z + k * d * 0.24,
          1.24,
          1.6,
          0.08,
          0xffdbab,
          shoji,
          pi / 2,
        )
      }
    }
    b.box(x + (side * w) / 2, y + h / 2, z, 0.24, h, 0.25 + d, 0x502f34)
    b.box(x, top + 1.25, z + side * (d / 2 + 0.03), 1.65, 1.95, 0.19, 0xffdfb7, shoji)
  }
  b.box(x + w * 0.24, top + w * 0.34, z - 1, 0.97, w * 0.46, 0.97, 0x957078, brick)
  b.box(x + w * 0.24, top + w * 0.57, z - 1, 1.21, 0.28, 1.22, 0xeaf4ff)
  door(b, x, y, z + d / 2)
}

function turret(b, x, y, z, r, h) {
  b.block(x, z, r * 1.84, r * 1.84, y + h, true)
  b.tube(x, y + h / 2, z, r, r * 1.08, h, 0x887f94, 16, brick)
  for (let k of [0.04, 0.68, 0.94, 1]) {
    b.tube(x, y + h * k, z, r + 0.29, r + 0.16, 0.35, 0x554f6a, 16)
    b.tube(x, y + h * k + 0.21, z, r + 0.26, r + 0.34, 0.15, 0xcadcf7, 16)
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * pi) / 5
    for (let j = 0; j < 3; j++) {
      const d = r * (1.04 - 0.019 * j)
      const cx = x + sin(a) * d,
        cz = z + cos(a) * d,
        cy = y + h * (0.31 + j * 0.255)
      b.box(cx, cy, cz, 0.68, 2.24, 0.32, dark, solid, a)
      b.box(cx + sin(a) * 0.18, cy, cz + cos(a) * 0.18, 0.46, 1.96, 0.13, 0xffecb1, shoji, a)
      if (j === 2) b.glow(cx, cy, cz, 2.45, 0xffad52, 0.48)
    }
  }
  b.tube(x, y + h + r * 1.66, z, 0.04, r * 1.21, r * 3.38, 0x293959, 16)
  b.tube(x, y + h + 0.44, z, r * 1.14, r * 1.29, 0.52, 0xd7ecff, 16)
  b.tube(x, y + h + r * 3.41, z, 0.035, 0.156, 1.86, gold)
  b.ball(x, y + h + r * 3.55, z, 0.41, 0.41, 0.41, gold, unlit)
}
export function castle(b) {
  const x = 103,
    y = 9.5,
    z = -81
  b.block(x, z, 33, 22, y + 22, true)
  b.box(x, y + 8, z, 33, 16, 22, 0xaaa2a7, brick)
  for (const k of [-1, 1]) {
    turret(b, x + k * 16, y, z + 9, 3.57, 19)
    turret(b, x + k * 17, y, z - 10, 4.28, 25)
    turret(b, x + k * 8, y + 14, z - 2, 3.57, 13)
    for (let j = 1; j <= 5; j++) {
      const u = x + k * j * 2.26
      b.box(u, y + 9, z + 11, 1.38, 9, 0.58, dark)
      b.box(u, y + 9, z + 11.36, 1.02, 8.69, 0.21, 0xffdcaa, shoji)
      b.box(u, y + 9, z + 11.5, 0.095, 9, 0.1, dark)
      b.box(u, y + 15.25, z + 11.23, 1.31, 1.33, 0.44, dark, solid, 0, 0, pi / 4)
    }
    post(b, x + k * 3, y, z + 13, 1.55)
    b.box(x + k * 2.1, y + 4, z + 11.4, 1, 8.03, 1.6, 0x79768b, brick)
  }
  for (let j = 0; j < 16; j++) b.box(x - 15 + j * 2, y + 16.59, z + 10.4, 1.18, 1.32, 1.4, 0x8a8599, brick)
  turret(b, x, y + 15, z - 7, 5.5, 20)
  door(b, x, y, -70)
}
