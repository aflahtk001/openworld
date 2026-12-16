import * as T from 'three'
import {
  V,
  rand,
  pick,
  pi,
  cos,
  sin,
  abs,
  max,
  solid,
  unlit,
  timber,
  brick,
  tiles,
  shoji,
  lamp,
  canopy,
  pool,
} from './art.js'

const ink = 0x24192c,
  beam = 0x682631,
  red = 0xb63220,
  gold = 0xffbb52
const roofs = new T.MeshLambertMaterial({ map: tiles, side: T.DoubleSide })
const roofForms = new Map()
function hipRoof(ridge) {
  if (roofForms.has(ridge)) return roofForms.get(ridge)
  const vertices = [],
    uv = [],
    indices = []
  for (let side = 0; side < 4; side++) {
    const start = vertices.length / 3
    for (let row = 0; row <= 8; row++) {
      const v = row / 8
      for (let col = 0; col <= 24; col++) {
        const t = col / 12 - 1
        const x = [t, 1, -t, -1][side],
          z = [1, -t, -1, t][side]
        const lift = 0.34 * Math.pow(abs(t), 4) * v * v
        vertices.push(x * (v + ridge * (1 - v)), Math.pow(1 - v, 1.68) + lift, z * v)
        uv.push(col / 12, 1 - v)
        if (row && col) {
          const i = start + row * 25 + col
          indices.push(i - 26, i - 1, i, i - 26, i, i - 25)
        }
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  roofForms.set(ridge, geometry)
  return geometry
}
export function roof(b, x, y, z, w, d, h, temple = false) {
  const ridge = temple ? 0.04 : 0.52
  b.piece(hipRoof(ridge), roofs, 0x8ebbdf, x, y, z, w / 2, h, d / 2)
  b.box(x, y - 0.13, z, w * 0.89, 0.25, d * 0.89, ink)
  b.box(x, y - 0.32, z, w * 0.82, 0.17, d * 0.82, temple ? red : beam)
  b.box(x, y - 0.42, z, w * 0.79, 0.075, d * 0.79, temple ? gold : 0xb2774a)
  b.box(x, y + h, z, w * ridge + 0.38, 0.18, 0.25, 0x273557)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      function edge(u) {
        return V(x + s * w * u * 0.5, y + 0.34 * h * u ** 4, z + t * d * 0.5)
      }
      function end(u) {
        return V(x + s * w * 0.5, y + 0.34 * h * u ** 4, z + t * d * u * 0.5)
      }
      function hip(u) {
        return V(
          x + s * w * 0.5 * (u + ridge * (1 - u)),
          y + h * ((1 - u) ** 1.68 + 0.34 * u * u) + 0.04,
          z + t * d * 0.5 * u,
        )
      }
      for (let i = 0; i < 5; i++) {
        const a = i / 5,
          c = (i + 1) / 5
        for (const f of [edge, end, hip]) {
          b.beam(f(a), f(c), 0.105, 0x203357, 0.105, 7)
          if (temple) {
            const offset = V(0, 0.094, 0)
            b.beam(f(a).add(offset), f(c).add(offset), 0.031, gold, 0.031, 6, unlit)
          }
        }
      }
      const tip = hip(1)
      b.beam(tip, V(tip.x + s * 0.34, tip.y + 0.42, tip.z + t * 0.34), 0.135, temple ? gold : ink, 0.015)
      if (temple) lantern(b, tip.x, tip.y - 0.64, tip.z, 0.73, true)
    }
  }
}

export function lantern(b, x, y, z, s = 1, scarlet = false) {
  b.ball(x, y, z, 0.54 * s, 0.67 * s, 0.54 * s, scarlet ? 0xff6749 : 0xffedbd, lamp)
  for (const sign of [-1, 1]) {
    b.tube(x, y + 0.315 * sign * s, z, 0.143 * s, 0.143 * s, 0.072 * s, ink, 10)
    b.tube(x, y + 0.282 * sign * s, z, 0.164 * s, 0.164 * s, 0.024 * s, gold, 10, unlit)
  }
  b.tube(x, y + 0.476 * s, z, 0.014 * s, 0.014 * s, 0.29 * s, ink, 5)
  b.tube(x, y - 0.46 * s, z, 0.025 * s, 0.052 * s, 0.23 * s, red, 6)
  b.ball(x, y - 0.385 * s, z, 0.08 * s, 0.08 * s, 0.08 * s, gold, unlit)
  b.glow(x, y, z, s * 2.8, scarlet ? 0xff3511 : 0xff8523, 0.83)
}

export function post(b, x, y, z, s = 1) {
  b.box(x, y + 0.81 * s, z, 0.18 * s, 1.62 * s, 0.18 * s, beam, timber)
  for (const h of [0.13, 1.48, 1.65]) b.box(x, y + h * s, z, 0.32 * s, 0.13 * s, 0.32 * s, ink)
  b.box(x, y + 1.95 * s, z, 0.43 * s, 0.54 * s, 0.43 * s, 0xfff0bf, lamp)
  for (let a of [-1, 1])
    for (let d of [-1, 1])
      b.box(x + a * 0.215 * s, y + 1.95 * s, z + d * 0.215 * s, 0.04 * s, 0.55 * s, 0.04 * s, ink)
  b.box(x, y + 2.25 * s, z, 0.62 * s, 0.08 * s, 0.62 * s, ink)
  b.tube(x, y + 2.4 * s, z, 0.04 * s, 0.47 * s, 0.25 * s, 0x253657, 4)
  b.ball(x, y + 2.58 * s, z, 0.11 * s, 0.16 * s, 0.11 * s, gold)
  b.glow(x, y + 1.95 * s, z, 3 * s)
  b.card(x, y + 0.036, z, 5 * s, 5 * s, 0xff8a3c, pool, 0, -pi / 2)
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
export function gate(b, x, y, z, s = 1) {
  for (let side of [-1, 1]) {
    const px = x + side * 2.56 * s
    b.tube(px, y + 2.65 * s, z, 0.18 * s, 0.24 * s, 5.3 * s, red, 12)
    b.tube(px, y + 0.45 * s, z, 0.25 * s, 0.34 * s, 0.9 * s, ink)
    b.tube(px, y + 1 * s, z, 0.25 * s, 0.25 * s, 0.11 * s, gold)
    lantern(b, px + side * 0.68 * s, y + 3.46 * s, z, s, true)
    b.block(px, z, 0.42 * s, 0.42 * s, y + 5 * s)
    b.box(x + side * 3.47 * s, y + 5.32 * s, z, 1.8 * s, 0.32 * s, 0.63 * s, ink, solid, 0, 0, 0.18 * side)
  }
  b.box(x, y + 4.16 * s, z, 7.6 * s, 0.22 * s, 0.27 * s, red)
  b.box(x, y + 4.94 * s, z, 7.1 * s, 0.31 * s, 0.42 * s, red)
  b.box(x, y + 5.19 * s, z, 5.4 * s, 0.32 * s, 0.63 * s, ink)
  b.box(x, y + 4.59 * s, z, 0.73 * s, 1.05 * s, 0.52 * s, gold)
  b.box(x, y + 4.59 * s, z, 0.62 * s, 0.91 * s, 0.56 * s, ink)
  b.box(x, y + 4.59 * s, z, 0.29 * s, 0.29 * s, 0.58 * s, gold, unlit, 0, 0, pi / 4)
}

function story(b, x, y, z, w, d, h, temple) {
  const frame = temple ? red : beam
  b.box(x, y + h / 2, z, w, h, d, temple ? 0x7d1523 : 0x583842, timber)
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const len = k ? d : w
      const along = (k ? w : d) / 2
      const n = Math.max(3, Math.round(len / 2))
      const at = (u, v, out, width, height, depth, c, m = solid) => {
        if (k) b.box(x + (along + out) * side, y + v, z + u, width, height, depth, c, m, pi / 2)
        else b.box(x + u, y + v, z + (along + out) * side, width, height, depth, c, m)
      }
      for (let i = 0; i <= n; i++) {
        const u = (i / n - 0.5) * len
        at(u, h / 2, 0.1, 0.2, h, 0.24, frame)
        if (i === n) continue
        const mid = u + len / n / 2
        at(
          mid,
          h * 0.54,
          0.025,
          len / n - 0.25,
          h * 0.61,
          0.12,
          pick([0xfff8b4, 0xffcd94, 0xff9658, 0xffe3ae, 0xffa466]),
          shoji,
        )
        if (!k && i % 2 === 0) lantern(b, x + mid, y + h - 0.83, z + side * (along + 0.67), 0.94, true)
        if (temple) at(u, h * 0.89, 0.24, 0.59, 0.22, 0.61, gold)
      }
      for (const dy of [0.12, h * 0.23, h * 0.83, h - 0.15]) at(0, dy, 0.14, len + 0.32, 0.15, 0.22, frame)
      at(0, 0.04, 0.37, len + 1.55, 0.23, 0.83, ink)
      at(0, 0.84, 0.77, len + 1.56, 0.1, 0.11, frame)
      for (let i = 0; i <= n * 3; i++)
        at((i / n / 3 - 0.5) * (len + 1.4), 0.46, 0.77, 0.066, 0.76, 0.07, frame)
    }
  }
}
export function house(b, x, y, z, w, d, floors = 2, temple = false) {
  b.shadow(x, y, z, w + 6, d + 6)
  b.block(x, z, w + 1.38, d + 1.38, y + floors * 4 + 2, true)
  b.box(x, y + 0.24, z, w + 1, 0.48, d + 1, 0x706179, brick)
  let level = y + 0.48
  const h = temple ? 3.55 : 3.12
  for (let floor = 0; floor < floors; floor++) {
    story(b, x, level, z, w, d, h, temple)
    const last = floor === floors - 1
    const rh = last ? (temple ? 3.75 : 1.95) : 1.62
    roof(b, x, level + h + 0.36, z, w + 3.3, d + 3.3, rh, temple)
    level += h + 0.36 + rh
    if (!last) {
      level -= 0.62
      w -= temple ? 1.56 : 0.8
      d -= temple ? 1.56 : 0.8
    }
  }
  if (temple) {
    b.tube(x, level + 1.96, z, 0.03, 0.23, 4, gold)
    for (let i = 0; i < 7; i++)
      b.tube(x, level + 0.37 + i * 0.38, z, 0.12, 0.55 - i * 0.054, 0.19, gold, 12, unlit)
    b.ball(x, level + 3.97, z, 0.31, 0.4, 0.31, gold, unlit)
    b.glow(x, level + 3.96, z, 2)
  }
  door(b, x, y, z + d / 2 + (floors - 1) * (temple ? 0.78 : 0.4))
}

export function door(b, x, y, z) {
  b.box(x, y + 1.54, z + 0.57, 2.51, 3.08, 1.28, ink)
  b.box(x, y + 1.43, z + 1.245, 2.09, 2.84, 0.08, 0xbd5c30, timber)
  b.box(x, y + 1.88, z + 1.297, 1.86, 1.34, 0.065, 0xffe0ac, shoji)
  b.box(x, y + 1.45, z + 1.35, 0.1, 2.9, 0.08, ink)
  for (const a of [-1, 1]) {
    b.ball(x + 0.18 * a, y + 1.14, z + 1.37, 0.12, 0.12, 0.12, gold)
    lantern(b, x + a * 1.39, y + 2.25, z + 1.47, 0.71)
  }
  b.card(x, y + 0.03, z + 1.7, 6, 6, 0xff973e, pool, 0, -pi / 2)
}
