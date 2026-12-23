import { V, pi, rand, pick, unlit } from './art.js'
import { lantern } from './scenery.js'
import { deck } from './land.js'
import { oak, wall } from './stonework.js'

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
    const color = stone ? 0xd6cbbb : pick([0x9a7657, 0xa98463, 0x8c6b50, 0x9c7a5e, 0x90705a])
    b.box(
      a.x,
      a.y,
      a.z,
      w + 0.27,
      0.22,
      d / steps / Math.cos(slope) - 0.007,
      color,
      stone ? wall : oak,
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
  // Solid stone parapets with lamps, over piers that part the water.
  const segments = 12, stoneColor = 0xd8c9b2
  for (const side of [-1, 1]) {
    const edge = side * (w / 2 + 0.06)
    for (let i = 0; i < segments * 2; i++) {
      const t = (i + 0.5) / segments / 2, tilt = -Math.atan((span.rise + 4 * span.arch * (1 - 2 * t)) / d)
      const long = d / segments / 2 / Math.cos(tilt) + 0.05, a = p(edge, t, 0)
      b.box(a.x, a.y + 0.36, a.z, 0.34, 0.92, long, stoneColor, wall, rot, tilt)
      b.box(a.x, a.y + 0.87, a.z, 0.5, 0.13, long, 0xe6ddcf, wall, rot, tilt)
      b.box(a.x, a.y - 0.36, a.z, 0.62, 0.52, long, stoneColor, wall, rot, tilt)
    }
    for (let i = 0; i <= segments; i += 2) {
      const a = p(edge, i / segments, 0)
      b.box(a.x, a.y + 0.55, a.z, 0.58, 1.3, 0.58, stoneColor, wall)
      b.box(a.x, a.y + 1.24, a.z, 0.72, 0.14, 0.72, 0xe6ddcf, wall)
      if (i % 4 === 0) {
        b.tube(a.x, a.y + 1.38, a.z, 0.05, 0.12, 0.2, 0x2a2629, 6)
        lantern(b, a.x, a.y + 1.74, a.z, 1.05)
      } else b.ball(a.x, a.y + 1.46, a.z, 0.36, 0.36, 0.36, 0xe6ddcf)
      if (i % 4 === 0) {
        const q = p(edge * 0.86, i / segments, -0.5), h = q.y + 2.6
        b.box(q.x, q.y - h / 2, q.z, across ? 1.5 : 1.2, h, across ? 1.2 : 1.5, stoneColor, wall)
        b.box(q.x, q.y - 0.24, q.z, across ? 1.8 : 1.4, 0.26, across ? 1.4 : 1.8, 0xe6ddcf, wall)
      }
    }
  }
}
