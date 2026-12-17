import * as T from 'three'
import { Builder, V, pi, cos, sin, timber, unlit, solid, pool, paint } from './art.js'
import { collisionMap } from './land.js'
import { caveMouth } from './frontier.js'
import { generator } from './north.js'
import { watcher } from './watcher.js'
import { hauntedVisit, spirits } from './haunts.js'
import { spirit } from './spirits.js'
import { caveGrip } from './caveGrip.js'
import { strikePose } from './ambush.js'
import { caveAir } from './caveAir.js'
import {
  chambers,
  passages,
  blindPassages,
  outcrops,
  clearance,
  clearLine,
  west,
  north,
  columns,
  rows,
  ceiling,
  caveFloor,
  inCave,
  bell,
} from './hollow.js'

const iron = 0x261b23,
  bone = 0xebdbbc,
  ember = 0xff4223,
  cedar = 0x64302b
const basalt = new T.DodecahedronGeometry(0.5)

function redLamp(b, x, y, z) {
  b.tube(x, y, z, 0.255, 0.255, 0.65, 0xc61b14, 10, unlit)
  b.ball(x, y, z, 0.55, 0.66, 0.55, 0xff5324, unlit)
  for (let j = -2; j <= 2; j++)
    b.tube(x, y + j * 0.16, z, 0.29, 0.29, Math.abs(j) === 2 ? 0.09 : 0.018, iron, 10)
  b.tube(x, y - 0.53, z, 0.045, 0.02, 0.35, 0xa91310)
  b.glow(x, y, z + 0.18, 3.8, 0xff2110, 0.85)
}

// A sagging braided cord with paper wards marks the boundary of the shrine.
function wards(b, x, y, z, r) {
  const at = (t) => V(x + t * r, y - (1 - t * t) * 0.65, z)
  for (let j = -14; j < 14; j++) {
    const a = at(j / 14)
    b.beam(a, at((j + 1) / 14), 0.052, 0xa47347, 0.052, 6)
    if (j % 3) continue
    const h = 0.42 + 0.1 * cos(j)
    b.box(a.x, a.y - h / 2, z, 0.16, h, 0.022, bone, solid, 0, 0, 0.16 * sin(j))
    for (let k = 1; k <= 3; k++)
      b.box(a.x, a.y - 0.09 * k, z + 0.014, k === 2 ? 0.1 : 0.045, 0.053, 0.012, 0x96160e)
  }
}

export function caveEntrance(b) {
  const { x, z, level: y } = caveMouth
  const random = generator(431)
  // Recess the mouth into the rock face. The approach and return share the same clear aisle.
  b.box(x, y + 2.5, z - 3.3, 8, 6.3, 0.4, 0x020309, unlit)
  b.box(x, y + 5.64, z - 2.61, 8, 1.42, 5.18, 0x161824)
  b.block(x, z - 3.3, 8, 0.5, y + 7)
  for (const s of [-1, 1]) {
    b.box(x + s * 3.5, y + 2.3, z - 1.6, 2, 5.9, 5, 0x242534)
    b.block(x + s * 5.1, z - 1, 5.4, 5.2, y + 7)
    b.box(x + s * 2.5, y + 2.3, z + 0.77, 0.38, 5.1, 0.49, cedar, timber, 0, 0, s * 0.055)
    b.beam(V(x + s * 2.5, y + 3.4, z + 1), V(x + s * 1.26, y + 4.71, z + 1), 0.14, cedar)
    b.tube(x + s * 2.22, y + 3.9, z + 1.32, 0.026, 0.026, 1.56, iron)
    redLamp(b, x + s * 2.22, y + 2.85, z + 1.32)
    b.card(x + s * 2.22, y + 0.055, z + 1.32, 4.8, 4.8, 0xfa3111, pool, 0, -pi / 2)
    for (let i = 0; i < 14; i++) {
      const u = random(),
        h = 3.5 + random() * 5.1 - 3 * u
      const px = x + s * (4.95 + u * 6),
        pz = z + random() * 3 - 2.7
      b.piece(basalt, solid, 0x495162, px, y + h * 0.32, pz, 3.7, h * 1.5, 4, 0.07, i, s * 0.17)
      b.piece(basalt, solid, 0xc9dbec, px, y + h * 0.93, pz, 3.8, h * 0.29, 4.1, 0.07, i, s * 0.17)
    }
    // Two pinpricks deep inside the tunnel.
    b.ball(x + s * 0.19, y + 2.26, z - 3, 0.122, 0.055, 0.065, ember, unlit)
    b.glow(x + s * 0.19, y + 2.26, z - 2.95, 0.72, ember)
  }
  for (let j = -4; j <= 4; j++) {
    const h = 6.5 + random() * 1.1
    b.piece(basalt, solid, 0x404256, x + j * 1.32, y + h, z - 1.35, 4, 3.8, 5.9, 0.12, j, 0.24 * sin(j))
    b.piece(
      basalt,
      solid,
      0xd3e4f6,
      x + j * 1.32,
      y + h + 1.44,
      z - 1.35,
      4.1,
      1.32,
      6,
      0.12,
      j,
      0.24 * sin(j),
    )
  }
  // Fractured lintel and ice-covered ribs overlap the edges of the timber frame.
  for (let i = -5; i <= 5; i++) {
    const px = x + i * 0.83,
      h = 1.28 + random() * 1.15
    b.piece(basalt, solid, 0x505061, px, y + 5.04 + h * 0.43, z + 0.19, 2.05, h, 2.72, 0.18, i, 0.18 * sin(i))
    b.piece(basalt, solid, 0xaebfda, px, y + 5 + h * 0.87, z + 0.23, 1.99, 0.52, 2.86, 0.18, i, 0.18 * sin(i))
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const px = x + s * (3.68 + random() * 0.56)
      b.piece(basalt, solid, 0x3a3e52, px, y + i * 0.92, z + 1, 2.52, 2.45, 1.78, -0.11, i, -s * 0.22)
      if (i % 2 === 0)
        b.piece(basalt, solid, 0xb9cee0, px, y + i * 0.92 + 0.69, z + 1.08, 2.64, 0.69, 1.92, 0, i, -s * 0.22)
    }
  b.shadow(x, y, z - 1.25, 7, 6)
  b.box(x, y + 4.81, z + 1, 6.9, 0.48, 0.62, cedar, timber, 0, 0, -0.034)
  b.box(x, y + 5.1, z + 1, 6.97, 0.15, 0.66, 0xdfe9ff, solid, 0, 0, -0.034)
  wards(b, x, y + 4.5, z + 1.17, 2.54)
  for (let i = 0; i < 23; i++) {
    const h = 0.18 + random() ** 2 * 0.95
    b.tube(x + random() * 6.7 - 3.35, y + 5 - h / 2, z + 1.35, 0.1, 0.005, h, 0xbcd7e9, 5)
  }
}

// Clip every floor triangle to the tunnel boundary. Join each cut edge
// to the vault using the very same vertices, including at forks and bends.
function cavern(scene, b, random) {
  const texture = paint(256, 256, (c, w, h) => {
    c.fillStyle = '#b1b1b7'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 13500; i++) {
      c.fillStyle = i % 2 ? '#11132238' : '#ffffff30'
      c.fillRect(random() * w, random() * h, 1 + random() * 11, 1 + random() * 2)
    }
  })
  const xyz = [],
    uv = [],
    rgb = [],
    faces = [],
    edges = [],
    ground = [],
    seams = new Map()
  function vertex(x, y, z, u, v, color) {
    xyz.push(x, y, z)
    uv.push(u, v)
    rgb.push(...color)
    return xyz.length / 3 - 1
  }
  function surface(p) {
    if (p.base !== undefined) return p.base
    const { x, z, d } = p,
      floor = caveFloor(x, z)
    const worn = Math.min(1, d / 2.8)
    const shade = 0.73 + 0.22 * random() + 0.15 * sin(x * 0.6 + z * 0.4)
    const grey = shade * (0.11 + worn * 0.16)
    p.base = vertex(x, floor, z, x * 0.29, z * 0.29, [grey, grey * 0.96, grey * 1.09])
    vertex(x, ceiling(x, z, d) + d * 0.076 * random(), z, x * 0.22, z * 0.22, [
      shade * 0.13,
      shade * 0.15,
      shade * 0.18,
    ])
    return p.base
  }
  function crossing(a, b) {
    const id = Math.min(a.id, b.id) * columns * rows + Math.max(a.id, b.id)
    if (seams.has(id)) return seams.get(id)
    const t = a.d / (a.d - b.d)
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, d: 0 }
    surface(p)
    p.wall = []
    const y = caveFloor(p.x, p.z),
      height = ceiling(p.x, p.z, 0) - y
    const across = clearance(p.x + 0.45, p.z) - clearance(p.x - 0.45, p.z)
    const along = clearance(p.x, p.z + 0.45) - clearance(p.x, p.z - 0.45)
    const horizontal = (p.x + p.z) * 0.35
    for (const f of [0, 0.18, 0.5, 0.8, 1]) {
      const jitter = f === 0 || f === 1 ? 0 : 0.57
      const grey = (0.48 + random() * 0.52) * (f === 0 ? 0.12 : 0.23)
      const recess = sin(f * pi) * (0.54 + 0.3 * cos(p.x * 1.7 + p.z))
      const x = p.x + jitter * (random() - 0.5) - across * recess,
        z = p.z + jitter * (random() - 0.5) - along * recess
      p.wall.push(
        vertex(x, y + height * f + jitter * (random() - 0.5), z, horizontal, f * 1.35, [
          grey,
          grey * 1.04,
          grey * 1.22,
        ]),
      )
    }
    seams.set(id, p)
    return p
  }
  function triangle(a, b, c) {
    if (a.d < 0 && b.d < 0 && c.d < 0) return
    const polygon = [],
      cuts = []
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if (p.d >= 0) polygon.push(surface(p))
      if (p.d >= 0 !== q.d >= 0) {
        const cross = crossing(p, q)
        polygon.push(cross.base)
        cuts[p.d >= 0 ? 0 : 1] = cross
      }
    }
    for (let i = 2; i < polygon.length; i++) {
      const [s, t, u] = [polygon[0], polygon[i - 1], polygon[i]]
      faces.push(s, t, u, s + 1, u + 1, t + 1)
    }
    if (!cuts.length) return
    const [p, q] = cuts
    for (let i = 0; i < 4; i++) {
      const l = p.wall[i],
        r = q.wall[i],
        upper = p.wall[i + 1],
        top = q.wall[i + 1]
      faces.push(l, r, top, l, top, upper)
    }
    edges.push(p)
  }
  let previous
  for (let z = north; z < north + rows; z++) {
    const line = []
    for (let x = west; x < west + columns; x++) {
      const i = x - west,
        d = clearance(x, z)
      const p = { x, z, d, id: (z - north) * columns + i }
      line.push(p)
      if (d > 0) ground.push(p)
      if (i && previous) {
        triangle(previous[i - 1], line[i - 1], previous[i])
        triangle(line[i - 1], p, previous[i])
      }
    }
    previous = line
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  scene.add(
    new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map: texture, roughness: 0.68, vertexColors: true, side: T.DoubleSide }),
    ),
  )
  for (const { x, z } of edges) {
    if (
      random() > 0.34 ||
      (z > 6 && Math.abs(x) < 4) ||
      blindPassages.some((path) => {
        const [u, v] = path.at(-1)
        return Math.hypot(x - u, z - v) < 3.2
      })
    )
      continue
    const h = 0.32 + random() ** 2 * 3.4
    b.piece(
      basalt,
      solid,
      0x484654,
      x,
      caveFloor(x, z) + h * 0.31,
      z,
      0.6 + random() * 0.91,
      h * 1.59,
      0.7 + random() * 0.8,
      0.2 * random(),
      random() * pi,
      0.24 * random(),
    )
  }
  // Jagged basalt at the same outcrops that narrow the passage and block sight.
  for (const { x, z, height: h, dx, dz } of outcrops) {
    const y = caveFloor(x, z)
    b.piece(basalt, solid, 0x504b54, x, y + h * 0.37, z, 3.45, h * 1.43, 3.42, 0.09, x - z, 0.12 * sin(z))
    for (const s of [-1, 1]) {
      const v = 0.64 + 0.26 * sin(z + s)
      b.piece(
        basalt,
        solid,
        0x443f4a,
        x + s * dx,
        y + v * 0.58,
        z + s * dz,
        2.19,
        v * 2.78,
        2.21,
        0.2 * s,
        z,
        0.14,
      )
    }
  }
  for (const { x, z, d } of ground) {
    if (random() < 0.18) {
      const h = 0.22 + random() ** 2 * Math.min(3.6, 0.8 + d * 0.8)
      b.tube(x, ceiling(x, z, d) - h * 0.33, z, h * 0.16 + 0.1, 0.006, h, 0x494956, 6)
    }
    if (d < 1.76 && random() < 0.42)
      b.piece(
        basalt,
        solid,
        0x766a72,
        x,
        caveFloor(x, z) + 0.04,
        z,
        0.18 + random() * 0.32,
        0.27,
        0.35,
        0,
        random() * 6,
        0,
      )
  }
  // The only daylight is at the original gate.
  b.box(0, 2.33, 8.76, 4.6, 4.68, 0.14, 0xa7e5fa, unlit)
  b.glow(0, 2.5, 8.55, 9, 0x92dbff)
  for (const s of [-1, 1]) b.box(2.25 * s, 2.2, 8.52, 0.33, 4.8, 0.4, cedar, timber)
  wards(b, 0, 4.6, 8.42, 2.25)
  return { ground, grip: caveGrip(geo) }
}

// The bell and its yoke are separate so that only the casting swings.
function shrine(scene, b) {
  const y = caveFloor(0, bell.z),
    z = bell.z
  for (const s of [-1, 1]) {
    b.box(3.5 * s, y + 2.7, z, 0.57, 5.5, 0.65, cedar, timber)
    b.beam(V(3.5 * s, y + 3.5, z), V(2 * s, y + 5.3, z), 0.24, cedar)
    b.box(3.5 * s, y + 0.38, z, 1.14, 0.76, 1.2, 0x514855)
    b.block(3.5 * s, z, 1.16, 1.3, y + 5.5)
    b.tube(3 * s, y + 4, z + 0.61, 0.02, 0.02, 2.6, iron)
    redLamp(b, 3 * s, y + 2.7, z + 0.61)
  }
  b.box(0, y + 5.49, z, 8.98, 0.51, 0.78, cedar, timber)
  b.box(0, y + 5.9, z, 9.45, 0.32, 1, iron)
  wards(b, 0, y + 5.32, z + 0.88, 3.5)
  b.block(0, z, 3.5, 2.94, y + 5.6)
  const group = new T.Group()
  scene.add(group)
  group.position.set(0, y + 5.24, z)
  const cast = new Builder(group)
  const bronze = 0x897054,
    rim = 0xf3bf71
  cast.tube(0, -0.64, 0, 0.14, 0.14, 1.32, iron)
  cast.ball(0, -1.67, 0, 2.32, 1.35, 2.32, bronze)
  cast.tube(0, -2.48, 0, 1.14, 1.32, 1.75, bronze, 32)
  cast.tube(0, -3.49, 0, 1.3, 1.63, 0.39, bronze, 32)
  for (const [h, r] of [
    [1.7, 1.17],
    [2.3, 1.26],
    [2.42, 1.27],
    [3.22, 1.37],
    [3.68, 1.65],
  ]) {
    cast.tube(0, -h, 0, r, r, 0.066, rim, 32)
  }
  for (let i = 0; i < 22; i++) {
    const a = (i * 2 * pi) / 22
    cast.ball(1.18 * sin(a), -2, 1.18 * cos(a), 0.14, 0.14, 0.14, rim)
    cast.box(1.32 * sin(a), -2.83, 1.32 * cos(a), 0.2, 0.2, 0.058, 0xff7e34, unlit, a, 0, pi / 4)
  }
  cast.tube(0, -3.98, 0, 0.071, 0.05, 0.8, iron)
  cast.ball(0, -4.43, 0, 0.38, 0.43, 0.38, bronze)
  cast.finish()
  return group
}

function candles(b, x, z, random, count = 6) {
  for (let j = 0; j < count; j++) {
    const px = x + random() - 0.5,
      pz = z + random() - 0.5
    const h = 0.16 + random() * 0.57,
      y = caveFloor(px, pz)
    b.tube(px, y + h / 2, pz, 0.069, 0.089, h, bone, 6)
    b.ball(px, y + h + 0.072, pz, 0.072, 0.19, 0.072, 0xffcd75, unlit)
    b.glow(px, y + h + 0.08, pz, 1.12, 0xff4c0a, 0.61)
  }
  b.card(x, caveFloor(x, z) + 0.084, z, 3.7, 3.7, 0xff480e, pool, 0, -pi / 2)
}

// Hollow ceramic faces stare out of the recesses and from the hanging cages.
function mask(b, x, y, z, angle, scale) {
  const dot = (dx, dy, dz, w, h, d, color, mat) => {
    b.ball(
      x + scale * (dx * cos(angle) + dz * sin(angle)),
      y + scale * dy,
      z + scale * (dz * cos(angle) - dx * sin(angle)),
      w * scale,
      h * scale,
      d * scale,
      color,
      mat,
      0,
      angle,
    )
  }
  dot(0, 0, 0, 0.71, 1.07, 0.33, bone)
  for (const side of [-1, 1]) {
    dot(side * 0.151, 0.1, 0.145, 0.225, 0.274, 0.058, 0x08040b, unlit)
    dot(side * 0.151, 0.1, 0.184, 0.05, 0.065, 0.04, 0xff220b, unlit)
    dot(side * 0.151, -0.1, 0.15, 0.035, 0.32, 0.03, 0x68121b)
  }
  dot(0, -0.23, 0.154, 0.21, 0.36, 0.05, 0x08040b, unlit)
}

function landmarks(b, random) {
  for (const [x, z, r, theme] of chambers) {
    const y = caveFloor(x, z)
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6,
        dx = sin(a),
        dz = cos(a)
      // Set the posts into the irregular wall, clear of the running line.
      let radius = r - 0.66
      while (radius < r + 1.5 && clearance(x + radius * dx, z + radius * dz) > 0.35) radius += 0.1
      const px = x + radius * dx,
        pz = z + radius * dz
      if (clearance(px, pz) > 0.45) continue
      const base = caveFloor(px, pz)
      if (i % 2 === 0) candles(b, px - dx * 0.6, pz - dz * 0.6, random)
      if (theme === 'masks') {
        for (let j = 0; j < 3; j++) {
          const h = 1.11 + 1.09 * j,
            scale = 0.76 + 0.46 * random()
          mask(b, px, base + h, pz, pi + a, scale)
          if (j === 2) b.tube(px, base + h * 0.5, pz, 0.035, 0.061, h, iron, 5)
        }
      } else if (theme === 'bones') {
        const root = V(px, base, pz),
          joint = V(px - dx * 0.42, base + 3.32, pz - dz * 0.42)
        const top = V(px - dx * 1.63, base + 4.91, pz - dz * 1.63)
        b.beam(root, joint, 0.4, 0xa59481, 0.23)
        b.beam(joint, top, 0.24, bone, 0.17)
        b.beam(top, V(x + dx * 1.5, y + 5.53, z + dz * 1.5), 0.174, bone, 0.013)
      } else if (theme === 'well' || theme === 'shrine') {
        for (let j = 0; j < 11; j++) {
          const h = 0.24 + random() * 1.67
          b.tube(
            px + random() - 0.5,
            base + 0.36 * h,
            pz + random() - 0.5,
            0.009,
            0.15,
            h,
            j % 3 ? 0x793327 : 0xff993a,
            5,
            unlit,
            new T.Quaternion().setFromEuler(new T.Euler(-dz * 0.65, 0, dx * 0.65)),
          )
        }
        b.glow(px, base + 0.72, pz, 3.9, 0xff5512, 0.5)
      }
    }
    if (theme === 'well') {
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4,
          u = x + sin(a) * random() * 3.4,
          v = z + cos(a) * random() * 3.4
        b.ball(u, caveFloor(u, v) - 0.05, v, 2.56, 0.18, 2.2, 0x1b4e64)
      }
    }
    if (theme === 'cages') {
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4,
          px = x + sin(a) * r * 0.64,
          pz = z + cos(a) * r * 0.64
        const h = y + 3.97 + random() * 1.77
        b.beam(V(px, h + 0.7, pz), V(px, ceiling(px, pz) + 0.6, pz), 0.035, iron)
        for (const s of [-1, 1]) b.tube(px, h + s * 0.75, pz, 0.61, 0.61, 0.09, 0x6c4435, 10)
        for (let k = 0; k < 10; k++)
          b.tube(px + 0.55 * sin((k * pi) / 5), h, pz + 0.55 * cos((k * pi) / 5), 0.027, 0.027, 1.5, iron, 4)
        mask(b, px, h, pz, a + pi, 1.18)
        b.glow(px, h, pz, 2.7, 0xff1d13, 0.5)
      }
    }
  }
  // Keep the fork markers above the chase camera when looking down either lane.
  for (const s of [-1, 1]) {
    const x = s * 6.9,
      z = -16.1,
      y = caveFloor(x, z)
    b.beam(V(x, y + 4.59, z), V(x, ceiling(x, z) + 0.45, z), 0.03, iron)
    redLamp(b, x, y + 4.29, z)
  }
  for (const z of [-5, -153]) {
    const h = caveFloor(0, z)
    for (const s of [-1, 1]) {
      b.box(s * 2.87, h + 2.25, z, 0.37, 4.85, 0.47, cedar, timber)
      b.beam(V(s * 2.87, h + 3.02, z), V(s * 1.62, h + 4.2, z), 0.16, cedar)
      b.tube(s * 2.39, h + 3.43, z, 0.025, 0.025, 1.78, iron, 5)
      redLamp(b, s * 2.39, h + 2.48, z + 0.14)
    }
    b.box(0, h + 4.4, z, 7.4, 0.46, 0.59, cedar, timber)
    wards(b, 0, h + 4.18, z + 0.36, 2.69)
  }
  for (const path of [...passages, ...blindPassages]) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1],
        [bx, bz] = path[i]
      const length = Math.hypot(bx - ax, bz - az)
      const dx = (bx - ax) / length,
        dz = (bz - az) / length
      for (let t = 4; t < length; t += 9) {
        const s = random() > 0.5 ? 1 : -1
        const x = ax + t * dx + s * dz * 2.42,
          z = az + t * dz - s * dx * 2.42
        if (clearance(x, z) > 2.35) continue
        candles(b, x, z, random, 3)
      }
    }
  }
  // These structures sit at the blind ends. No signs at the entrances
  // give away which turn leads to one.
  blindPassages.forEach((path, i) => {
    const [px, pz] = path.at(-1),
      [u, v] = path.at(-2)
    const a = Math.atan2(u - px, v - pz),
      side = cos(a),
      across = -sin(a)
    const x = px - 1.31 * sin(a),
      z = pz - 1.31 * cos(a),
      y = caveFloor(x, z)
    for (const s of [-1, 1]) candles(b, x + s * side * 2, z + s * across * 2, random)
    if (i % 3 === 0) {
      b.box(x, y + 2, z, 4, 4.3, 0.54, 0x341621, timber, a)
      for (const s of [-1, 1]) {
        b.box(x + s * side * 1.93, y + 2, z + s * across * 1.93, 0.37, 4.74, 0.54, iron, solid, a)
        b.box(x + sin(a) * 0.34, y + 1.78, z + cos(a) * 0.34, 4.5, 0.32, 0.12, cedar, timber, a, 0, s * 0.68)
      }
      b.box(x, y + 4.18, z, 4.85, 0.4, 0.58, iron, solid, a)
    } else if (i % 3 === 1) {
      for (let k = 0; k < 15; k++) {
        const t = random() * 5.6 - 2.8
        b.piece(
          basalt,
          solid,
          0x504756,
          x + side * t,
          y + random() * 1.9,
          z + across * t,
          2.34,
          3.41,
          2.3,
          0.4,
          k,
          0.5,
        )
      }
    } else {
      mask(b, x + 0.47 * sin(a), y + 2, z + 0.47 * cos(a), a, 2.8)
      b.beam(V(x, y, z), V(x, y + 4, z), 0.16, iron)
    }
  })
}

export function makeCave() {
  const scene = new T.Scene(),
    b = new Builder(scene),
    walls = collisionMap(b)
  const random = generator(781)
  const dark = new T.Color(0x130e10),
    red = new T.Color(0x340809)
  scene.background = dark
  scene.fog = new T.FogExp2(dark, 0.064)
  const { ground, grip } = cavern(scene, b, random)
  landmarks(b, random)
  const casting = shrine(scene, b)
  const shadow = watcher(scene)
  // Build one rig per type on entry so a first close-up never has to
  // generate a face in the middle of its opening frames.
  const visitors = Object.keys(spirits).map((type) => ({ type, ...spirit(scene, type, grip) }))
  function resident(type) {
    let rig = visitors.find((v) => v.type === type && !v.root.visible)
    if (!rig) {
      rig = { type, ...spirit(scene, type, grip) }
      visitors.push(rig)
    }
    rig.root.visible = true
    return rig
  }
  const air = caveAir(scene, ground)
  b.finish()
  const ambient = new T.HemisphereLight(0x9592ab, 0x994534, 0.25)
  const lamp = new T.PointLight(0xffb268, 12, 8.6)
  const vault = new T.PointLight(0xff812b, 0, 13)
  const altar = new T.PointLight(0xff6122, 84, 14)
  altar.position.set(0, caveFloor(0, bell.z) + 4.6, bell.z + 4)
  const ghost = new T.PointLight(0xd6e5ef, 0, 5)
  const entry = new T.PointLight(0x80dfff, 75, 12)
  entry.position.set(0, 2.5, 7.3)
  scene.add(ambient, lamp, vault, altar, ghost, entry)
  const hues = { masks: 0xde5932, well: 0xff973b, cages: 0xad3625, bones: 0xec7130, shrine: 0xff4816 }
  const offset = V()
  return {
    scene,
    walls,
    floor: caveFloor,
    contains: inCave,
    enter() {
      this.hunt = hauntedVisit(this.hunt?.history)
      shadow.root.visible = false
      for (const rig of visitors) rig.root.visible = false
      ghost.intensity = 0
    },
    update(t, player, camera) {
      const { awake, time, watcherPhase, watcherZ: z, watcherX: x, gap, scare } = this.hunt
      const panic = awake ? Math.min(1, time * 1.6) : 0
      const pressure = Math.max(0, 1 - gap / 23)
      const shock = scare ? Math.exp(-scare.age * 3.5) : 0
      const flame = 1 - 0.75 * shock - 0.25 * pressure + 0.075 * sin(t * 9) + 0.042 * cos(t * 15)
      scene.fog.color.copy(dark).lerp(red, panic * (0.48 + pressure * 0.5))
      scene.fog.density = 0.064 + 0.011 * pressure + 0.01 * shock
      air(t, panic, scare)
      casting.rotation.z = sin(time * 5.7) * Math.exp(-time * 0.62) * 0.32
      lamp.position.set(player.x + 0.35, player.y + 1.92, player.z + 0.14)
      lamp.intensity = 12.5 * flame
      altar.intensity = (75 + 6 * sin(t * 5) + 20 * panic) * flame
      let nearest = Infinity
      for (const [x, z, , theme] of chambers) {
        const d = Math.hypot(player.x - x, player.z - z)
        if (d >= nearest) continue
        nearest = d
        vault.position.set(x, caveFloor(x, z) + 4.7, z)
        vault.color.setHex(hues[theme]).lerp(red, 0.42 * panic)
      }
      vault.intensity = (57 + 8 * sin(t * 1.7)) * (1 - T.MathUtils.smoothstep(nearest, 6, 13)) * flame
      const figure = shadow.root
      figure.visible = false
      for (const rig of visitors) rig.root.visible = false
      if (watcherPhase === 'hidden') {
        ghost.intensity = 0
        let nearest = 26
        for (const g of this.hunt.patrol.ghosts) {
          if (
            g.distance > 26 ||
            (g.distance > 11 && !clearLine(camera.position.x, camera.position.z, g.x, g.z, -0.9))
          )
            continue
          const rig = resident(g.type)
          rig.contact.visible = !g.surface
          rig.pose(g)
          if (g.distance >= nearest) continue
          nearest = g.distance
          ghost.position
            .copy(rig.root.position)
            .add(
              offset
                .set(-0.51, g.surface ? 0.96 : 0.24, g.surface ? 0.78 : 1.27)
                .applyQuaternion(rig.root.quaternion),
            )
          ghost.intensity =
            (g.state === 'still' ? 3.1 : g.state === 'walk' ? 5.4 : 8.6) *
            (1 - T.MathUtils.smoothstep(nearest, 15, 26))
        }
        return
      }
      if (watcherPhase === 'strike') {
        const rig = scare.type && scare.type !== 'watcher' ? resident(scare.type) : shadow
        const { root } = rig
        root.visible = true
        if (rig.contact) rig.contact.visible = false
        const actor = scare.attacker ?? {
          cycle: 0,
          state: 'run',
          age: 1,
          windup: 0,
          x: scare.x,
          z: scare.z,
          yaw: 0,
          gaze: 0,
        }
        if (scare.attacker && !scare.origin) {
          rig.pose(actor)
          scare.origin = root.position.clone()
        }
        const { reach, dive, tilt, light, lean } = strikePose(scare, camera, offset)
        rig.pose(rig === shadow ? t : actor, reach, tilt, dive, lean)
        root.position.copy(offset)
        root.quaternion.copy(camera.quaternion)
        ghost.position
          .copy(root.position)
          .add(offset.set(-0.26 * scare.side, -0.18, 0.72).applyQuaternion(camera.quaternion))
        ghost.intensity = light
        return
      }
      figure.visible = true
      const distance = Math.hypot(player.x - x, player.z - z)
      // A hunched figure above the smoke. Its face turns before it reaches out.
      const h = 3.29 + 0.11 * sin(2.4 * t) - 0.49 * pressure
      figure.position.set(x, caveFloor(x, z) + h, z)
      figure.rotation.set(0, Math.atan2(player.x - x, player.z - z), 0)
      shadow.pose(t, 0.43 + 0.57 * pressure, 0.15 + 0.16 * sin(1.51 * t))
      ghost.position
        .copy(figure.position)
        .add(offset.set(-0.28, -0.29, 1.03).applyQuaternion(figure.quaternion))
      ghost.intensity = 5.7 * (1 - T.MathUtils.smoothstep(distance, 19, 28))
    },
  }
}
