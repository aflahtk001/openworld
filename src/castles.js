import { pi, sin, cos } from './art.js'
import { castles } from './frontier.js'
import { summit } from './terrain.js'
import { Site, between, chance, oak, plaster, rose, stained, stir, wall } from './stonework.js'

// Stone and roof colours, warm in the south and grey in the north.
const looks = {
  'Casterly Rock': [0xe8c79c, 0x9a4a35, 0], Driftmark: [0xcfd6dc, 0x3f6076, 1], Riverrun: [0xd3b29c, 0x4e6170, 1],
  Sunspear: [0xf0cf9e, 0xb8663a, 4], 'Last Hearth': [0xa9abb2, 0x4a4d58, 3], Harrenhal: [0x7d7880, 0x3a3a42, 3],
  'Moat Cailin': [0x8f968c, 0x40464a, 2], 'Stoney Sept': [0xd9d3c8, 0x5a6470, 5], 'Shipbreaker Bay': [0xb0b3ba, 0x46505e, 1],
  Skagos: [0x9ba3ad, 0x3f4550, 3], 'The Frostfangs': [0xb4bcc8, 0x47566a, 5], 'Dornish Marshes': [0xd2bd98, 0x7a5236, 4],
  Hellholt: [0xa88f7c, 0x5a4038, 4], Oldtown: [0xdcd0bc, 0x5d7050, 2], Rosby: [0xdab69a, 0x8f4636, 0],
}

function yard(s, a, stone) {
  // A well, carts of supplies and a forge shed keep the courtyard lived in.
  s.tube(-a * 0.5, 0.45, a * 0.28, 1.05, 1.15, 0.95, stone, 14, wall)
  s.tube(-a * 0.5, 0.94, a * 0.28, 0.82, 0.82, 0.03, 0x10242e, 14)
  for (const k of [-1, 1]) s.box(-a * 0.5 + k, 1.7, a * 0.28, 0.16, 2.6, 0.16, 0x6b4a32, oak)
  s.gable(-a * 0.5, 2.9, a * 0.28, 2.2, 1.9, 0.9, 0x77716f, { end: oak, stone: 0x6b4a32, over: 0.3 })
  s.block(-a * 0.5, a * 0.28, 2.3, 2.3, 3.6, false)
  for (let i = 0; i < 7; i++) {
    const u = a * 0.62 + between(-1.1, 1.1), v = a * 0.2 + between(-1.6, 1.6)
    s.tube(u, 0.5, v, 0.34, 0.34, 1, 0x8a5b38, 10, oak)
    for (const h of [0.2, 0.8]) s.tube(u, h, v, 0.36, 0.36, 0.06, 0x2f2a2c, 10)
  }
  s.block(a * 0.62, a * 0.2, 2.8, 3.8, 1.2, false)
}

/** Lean-to stores against the inside of a side wall. */
function stores(s, u, v, long, side, roof) {
  s.box(u, 1.35, v, 2.6, 2.7, long, 0xd8c6a8, plaster)
  s.box(u - side * 0.15, 3.05, v, 3.4, 0.2, long + 0.6, roof, oak, 0, 0, side * 0.26)
  for (let i = 0; i <= 3; i++) s.box(u - side * 1.33, 1.35, v + (i / 3 - 0.5) * long, 0.12, 2.7, 0.22, 0x4a3022, oak)
  s.box(u - side * 1.34, 1.05, v, 0.1, 2.1, 1.1, 0x6b4229, oak)
  s.block(u, v, 2.8, long + 0.3, 3.4)
}

function fortress(b, place) {
  const { x, z, level, radius, turn, plan, name } = place
  const [stone, roof, house] = looks[name]
  const s = new Site(b, x, level, z, turn), a = radius * 0.68
  const gate = { stone, house, opening: 5, r: 2.3, h: 9 }
  const look = { stone, house }
  if (plan === 'court') {
    // A square court with roofed drum towers and a hall across the back.
    const h = 7.2
    for (const k of [-1, 1]) {
      s.curtain(k * 5.6, a, k * a, a, h, stone, { out: k })
      s.curtain(k * a, a, k * a, -a, h, stone, { out: k })
      s.tower(k * a, a, 2.8, 12, { ...look, roof })
      s.tower(k * a, -a, 3.1, 14.5, { ...look, roof })
      s.tower(k * a, 0, 2.1, 9.6, look)
    }
    s.curtain(a, -a, -a, -a, h, stone)
    s.gatehouse(0, a, { ...gate, roof })
    s.hall(-1.5, -a + 6, a * 1.05, 8, 9.5, { stone, roof, across: true, house })
    s.square(a * 0.62, -a + 5.6, 6.2, 21, { ...look, roof, spire: 1.3 })
    for (const k of [-1, 1]) s.banner(-1.5 + k * a * 0.2625, 8, -a + 10.95, 1.3, 2.7, house)
    stores(s, -a + 2.4, 0.5, 7, -1, roof)
    yard(s, a, stone)
  } else if (plan === 'round') {
    // Eight straight walls between towers, around one mighty drum keep.
    const h = 7.4, ring = [], r = a * 1.13
    for (let i = 0; i < 8; i++) ring.push([r * sin(((i + 0.5) * pi) / 4), r * cos(((i + 0.5) * pi) / 4)])
    ring.forEach(([u, v], i) => {
      const [p, q] = ring[(i + 7) % 8]
      if (i === 0) {
        s.curtain(-5.4, v, p, v, h, stone, { out: -1 })
        s.curtain(5.4, v, u, v, h, stone)
      } else s.curtain(p, q, u, v, h, stone, { out: 1 })
      s.tower(u, v, 2.1, i % 2 ? 11.5 : 10, { ...look, roof: i % 2 ? roof : null })
    })
    s.gatehouse(0, r * cos(pi / 8), { ...gate, roof })
    s.tower(0, -3.5, 5.6, 17, { ...look, windows: 4, flag: false })
    s.tower(0, -3.5, 3.7, 25, { ...look, roof, solid: false, deep: -15.5, windows: 0 })
    s.tower(4.8, -7.6, 1.6, 21, { ...look, roof, solid: false })
    s.door(0, 3, 0xd4cdc2, { porch: 1.4 })
    for (const k of [-1, 1]) s.banner(k * 2.6, 9.6, 1.55, 1.3, 2.8, house, k * 0.45)
    yard(s, a * 1.05, stone)
  } else if (plan === 'keep') {
    // A low outer wall and a great square keep that fills the court.
    const h = 6.2
    for (const k of [-1, 1]) {
      s.curtain(k * 5.6, a, k * a, a, h, stone, { out: k })
      s.curtain(k * a, a, k * a, -a, h, stone, { out: k })
      s.square(k * a, a, 4.2, 9.5, { ...look, windows: 2 })
      s.square(k * a, -a, 4.6, 11, { ...look, windows: 2 })
    }
    s.curtain(a, -a, -a, -a, h, stone)
    s.gatehouse(0, a, gate)
    s.square(0, -a * 0.36, a * 0.82, 18, { ...look, windows: 4, flag: false })
    for (const k of [-1, 1]) for (const t of [-1, 1])
      s.tower(k * a * 0.41, -a * 0.36 + t * a * 0.41, 1.75, 21.5, { ...look, roof, windows: 4, solid: false, flag: k * t > 0 })
    s.door(0, a * 0.05 + 0.5, 0xd4cdc2, { porch: 0.7 })
    s.banner(0, 11, a * 0.05 + 0.15, 1.9, 4.6, house)
    stores(s, a - 2.4, -a * 0.2, 6, 1, 0x5a4436)
    yard(s, a, stone)
  } else if (plan === 'abbey') {
    abbey(s, a, stone, roof, house)
  } else ruin(s, a, stone, house)
}

function abbey(s, a, stone, roof, house) {
  for (const k of [-1, 1]) {
    s.curtain(k * 4.6, a, k * a, a, 3.4, stone, { out: k, thick: 1, slits: false })
    s.curtain(k * a, a, k * a, -a, 3.4, stone, { out: k, thick: 1, slits: false })
    s.tower(k * a, a, 1.7, 6, { stone, house, windows: 1 })
  }
  s.curtain(a, -a, -a, -a, 3.4, stone, { thick: 1, slits: false })
  s.gatehouse(0, a, { stone, house, opening: 5, r: 1.4, h: 8, depth: 2.4, flag: false })
  s.hall(0, -4.5, 8.4, 13, 9, { stone, roof, glass: stained, front: false, house })
  s.hall(-6.4, -6, 5, 6, 5, { stone, roof, across: true, front: false, house })
  s.square(0, 3.6, 5.4, 19, { stone, roof, house, spire: 2.1, flag: false, glass: stained })
  s.door(0, 6.8, 0xd4cdc2, { porch: 0.7 })
  // Rows of plain headstones beside the church.
  for (let i = 0; i < 12; i++) {
    const u = 7 + (i % 3) * 1.7, v = -8 + Math.floor(i / 3) * 2.5
    s.box(u, 0.45, v, 0.62, 1, 0.16, stone, wall, between(-0.1, 0.1), between(-0.08, 0.08), between(-0.08, 0.08))
  }
}

/** Shattered towers and gaps in the wall. Visitors can wander through. */
function ruin(s, a, stone, house) {
  const gap = (u0, v0, u1, v1, out) => {
    const parts = 4
    for (let i = 0; i < parts; i++) {
      if (i === 1 + Math.floor(chance() * 2)) {
        const t = (i + 0.5) / parts
        s.rubble(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, 2.4, 12, stone)
        continue
      }
      const at = (t) => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t], p = at(i / parts), q = at((i + 1) / parts)
      const h = between(3.2, 7), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      const w = Math.abs(q[0] - p[0]) + 1.5, d = Math.abs(q[1] - p[1]) + 1.5
      s.box(mid[0], h / 2 - 1.5, mid[1], w, h + 3, d, stone, wall)
      s.box(mid[0], -1, mid[1], w + 0.6, 3.4, d + 0.6, stone, wall)
      for (let k = 0; k < 6; k++) {
        const f = (k + 0.5) / 6 - 0.5, tall = between(0.3, 1.9), along = w > d
        s.box(mid[0] + (along ? f * w : 0), h + tall / 2 - 0.05, mid[1] + (along ? 0 : f * d), along ? w / 6 : 1.4, tall, along ? 1.4 : d / 6, stone, wall)
      }
      s.block(mid[0], mid[1], w, d, h + 1)
    }
  }
  for (const k of [-1, 1]) {
    gap(k * 6.4, a, k * a, a, k)
    gap(k * a, a - 3, k * a, -a + 3, k)
    s.brokenTower(k * a, a, 3, between(11, 15), stone)
    s.brokenTower(k * a, -a, 3.6, between(17, 25), stone)
  }
  gap(-a + 3, -a, a - 3, -a, 1)
  s.gatehouse(0, a, { stone, house, opening: 5, r: 2.2, h: 9, flag: false })
  // The roofless hall: two rows of arches still stand open to the sky.
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
    const v = -a * 0.62 + i * 3.6, h = between(4.5, 9.5)
    s.box(k * 4.4, h / 2 - 1, v, 1.1, h + 2, 1.1, stone, wall)
    s.box(k * 4.4, h + 0.1, v, 1.35, 0.3, 1.35, 0xc4bdb2, wall, between(-0.1, 0.1))
    s.block(k * 4.4, v, 1.2, 1.2, h)
    if (i < 3 && chance() < 0.7) for (let j = 0; j < 5; j++) {
      const t = (j / 4 - 0.5) * 1.6
      s.box(k * 4.4, 4.2 + 1.3 * cos(t), v + 1.8 + 1.9 * sin(t), 0.9, 0.62, 1.1, stone, wall, 0, t)
    }
  }
  s.brokenTower(-a * 0.05, -a * 0.72, 4.4, 27, stone)
  s.rubble(0, 0, a * 0.8, 26, stone)
}

/** The great cathedral that looks down over the city. */
export function cathedral(b, x, y, z) {
  const s = new Site(b, x, y, z), stone = 0xf0e2cb, roof = 0x5b7384, trim = 0xd8cdb8
  s.shadow(0, -2, 26, 34)
  // The nave runs back from the west front, with lower aisles on each side.
  s.hall(0, -3.5, 9.4, 19, 17, { stone, roof, glass: stained, front: false, solid: false })
  for (const k of [-1, 1]) {
    s.box(k * 6.1, 3.6, -3.5, 3.4, 8.2, 18, stone, wall)
    s.box(k * 6.2, 8.1, -3.5, 4.2, 0.26, 18.4, roof, wall, 0, 0, -k * 0.42)
    for (let i = 0; i < 5; i++) {
      const v = -11.2 + i * 3.7
      s.window(k * 7.8, 1.8, v + 1.8, 1.25, 2.9, stone, (k * pi) / 2, stained, i % 2 ? 0.25 : 0)
      // Flying buttresses carry the weight of the vault out to tall piers.
      s.box(k * 8.5, 5.2, v, 1.1, 11.4, 0.9, stone, wall)
      s.box(k * 8.5, 11.1, v, 1.3, 0.4, 1.1, trim, wall)
      s.tube(k * 8.5, 12.4, v, 0.02, 0.5, 2.3, stone, 4, wall)
      for (let j = 0; j < 5; j++) {
        const t = j / 4
        s.box(k * (8.1 - 3 * t), 10.1 + 3.6 * t - 0.7 * sin(t * pi), v, 1.05, 0.62, 0.55, stone, wall, 0, 0, -k * 0.86)
      }
    }
    // Twin towers with tall stone spires.
    s.square(k * 5.6, 5, 4.9, 25, { stone, roof, spire: 2.7, glass: stained, windows: 4, flag: false, solid: false })
    for (const m of [-1, 1]) for (const n of [-1, 1]) s.tube(k * 5.6 + m * 2.4, 27.6, 5 + n * 2.4, 0.02, 0.42, 4.2, trim, 6, wall)
    s.torch(k * 2.7, 3.4, 7.9)
    s.banner(k * 5.6, 8.2, 7.75, 1.5, 3.4, 5)
  }
  // West front: a deep porch under the rose window.
  s.box(0, 9.4, 6.1, 7, 18.8, 1.8, stone, wall)
  s.gable(0, 18.8, 6.1, 7, 1.8, 4.4, trim, { stone, over: 0.3, cover: wall })
  const p = s.at(0, 12.2, 7.08)
  b.card(p.x, p.y, p.z, 5.4, 5.4, 0xffffff, rose)
  s.glow(0, 12.2, 7.9, 8, 0xe58a5c, 0.34)
  for (let i = 0; i < 5; i++) s.window((i - 2) * 1.25, 6.9, 7.02, 0.74, 2.6, stone, 0, stained)
  for (let i = 0; i < 3; i++) s.door(0, 7 + i * 0.26, i % 2 ? trim : stone, { w: 3.4 - i * 0.3, lights: false })
  for (let i = 0; i < 3; i++) s.box(0, 0.1 + i * 0.02, 8.8 - i * 0.4, 6.6 - i * 0.7, 0.16, 1.4, trim, wall)
  s.glow(0, 2.6, 8.8, 5, 0xffa04a, 0.4)
  // Round apse and a slender spire above the crossing.
  s.tube(0, 7, -13, 4.4, 4.6, 17, stone, 16, wall)
  s.tube(0, 17.6, -13, 0.05, 4.9, 4.2, roof, 16)
  for (let i = -2; i <= 2; i++) s.window(4.5 * sin(pi + i * 0.6), 4.6, -13 + 4.5 * cos(pi + i * 0.6), 1.1, 4, stone, pi + i * 0.6, stained, 0.2)
  s.square(0, -5, 3.6, 28, { stone, roof, spire: 3.4, from: 18, windows: 1, glass: stained, flag: false, solid: false })
  s.block(0, 0, 15.4, 15.4, 28)
  s.block(0, -11.5, 15.4, 8, 20)
  s.block(0, -16, 9, 3, 20)
}

/** Walls, corner drums and gates around the harbour city. */
export function cityWalls(b) {
  const s = new Site(b, 0, 1.3, 0), stone = 0xe6c9a8, roof = 0xa24d38, look = { stone, roof, house: 0, deep: 2.5 }
  const h = 6.4, side = 40.9
  const run = (u0, v0, u1, v1, out) => s.curtain(u0, v0, u1, v1, h, stone, { out, thick: 1.2, deep: 2.5 })
  // North wall, broken by the king's road.
  run(-side, -69, 17.2, -69, -1)
  run(28.8, -69, side, -69, -1)
  s.gatehouse(23, -69, { stone, roof, opening: 5.4, r: 2.1, h: 9, house: 0, depth: 3.2 })
  run(-side, -69, -side, -11.4, -1)
  run(side, -69, side, -16.4, 1)
  for (const k of [-1, 1]) {
    s.tower(k * side, -69, 2.7, 12.5, look)
    s.tower(k * side, -40, 2, 9.6, { ...look, roof: null })
    s.tower(k * 40.7, 28.7, 1.9, 11, look)
  }
  // Water gates, where the stone bridges reach the town.
  for (const v of [-9.9, -0.1]) s.tower(-side, v, 1.5, 9, look)
  for (const v of [-15, -5]) s.tower(side, v, 1.5, 9, look)
  run(-side, 1.6, -side, 26.6, -1)
  run(side, -3.3, side, 26.6, 1)
}

/** An inner gate across a street or a path. */
export function archway(b, x, y, z, scale = 1, { stone = 0xe2cdb2, roof = 0x8e4a38, house = 0, turn = 0 } = {}) {
  const s = new Site(b, x, y, z, turn), opening = 4.7 * scale
  s.gatehouse(0, 0, { opening, r: 0.95 * scale, h: 7.4 * scale, stone, roof, house, depth: 1.7 * scale, deep: 1, flag: false })
}

/** A sea fort: a covered arcade leads to a tower raised on four great piers. */
export function seaFort(b) {
  const s = new Site(b, 0, 1.3, 0), stone = 0xa29da6, roof = 0x3c4252
  archway(b, 0, 1.3, 45, 1.12, { stone, roof, house: 3 })
  for (let i = 1; i < 6; i++) {
    s.arch(0, 45 + i * 4, { stone })
    for (const k of [-1, 1]) s.torch(k * 2.9, 2.7, 45.6 + i * 4)
  }
  for (const k of [-1, 1]) for (const t of [-1, 1]) {
    s.box(k * 3.6, 2.8, 73 + t * 3.4, 1.7, 6.6, 1.7, stone, wall)
    s.box(k * 3.6, 0.5, 73 + t * 3.4, 2.1, 1.2, 2.1, stone, wall)
    s.box(k * 3.6, 5.1, 73 + t * 3.4, 2, 0.3, 2, 0xb8b2ab, wall)
    s.block(k * 3.6, 73 + t * 3.4, 1.8, 1.8, 6.5)
    s.torch(k * 2.7, 3, 73 + t * 3.4, (-k * pi) / 2)
    s.tower(k * 4.6, 73 + t * 4.6, 1.5, 17, { stone, roof, house: 3, deep: -5.4, solid: false, windows: 3, flag: t < 0 })
  }
  s.square(0, 73, 9.2, 15, { stone, house: 3, from: 5.6, solid: false, windows: 3, flag: false })
  s.square(0, 73, 5, 22, { stone, roof, house: 3, from: 14.6, solid: false, windows: 1, spire: 1.5 })
  for (const k of [-1, 1]) {
    s.curtain(k * 29.2, 42, k * 29.2, 82.6, 4.6, stone, { out: k, thick: 1.1, deep: 2.5 })
    s.curtain(k * 8, 83.2, k * 29.2, 83.2, 4.6, stone, { out: k, thick: 1.1, deep: 2.5 })
    for (const v of [41.6, 83]) s.tower(k * 29.2, v, 1.9, 9, { stone, roof, house: 3, deep: 2.5 })
    s.tower(k * 7.2, 83.2, 1.6, 7.6, { stone, house: 3, deep: 2.5 })
  }
}

/** A garden manor on the western isle, open on the side of the falls. */
export function manor(b) {
  const s = new Site(b, -85, 3.6, 1), stone = 0xf2e8d2, roof = 0x5f7d5c, look = { stone, roof, house: 2, deep: 2.5 }
  const run = (u0, v0, u1, v1, out) => s.curtain(u0, v0, u1, v1, 3.6, stone, { out, thick: 1, deep: 2.5, slits: false })
  for (const k of [-1, 1]) {
    s.tower(k * 19, 23, 2, 10, look)
    s.tower(k * 19, -10.4, 1.5, 8, look)
    s.tower(k * 19, -1.6, 1.5, 8, look)
    run(k * 19, 0, k * 19, 21, k)
  }
  run(-17, 23.2, 17, 23.2, 1)
  s.hall(-3, 16, 14, 8, 8, { stone, roof, across: true, house: 2, front: false, entry: -1 })
  s.door(-3, 11.5, 0xf0e8da, { angle: pi, porch: 0.6 })
  s.tower(5.8, 17, 3, 16, { ...look, windows: 4 })
  for (const k of [-1, 1]) s.banner(-3 + k * 3.5, 6.9, 11.15, 1.3, 2.4, 2, pi)
}

/** The northern stronghold: a towered hall inside its own walls. */
export function stronghold(b) {
  const s = new Site(b, 103, 9.5, -81), stone = 0xd2d4dc, roof = 0x5a6c84, look = { stone, roof, house: 3 }
  s.shadow(0, 0, 44, 32)
  s.hall(0, 0, 32, 21, 15, { stone, roof, across: true, house: 3, front: false, solid: false })
  s.block(0, 0, 33, 22, 22)
  for (const k of [-1, 1]) {
    s.tower(k * 16, 9, 3.5, 20, { ...look, windows: 4 })
    s.tower(k * 17, -10, 4.2, 26, { ...look, windows: 5 })
    s.tower(k * 7.4, 10.6, 1.9, 21, { ...look, windows: 5, solid: false })
    s.banner(k * 7.4, 13.6, 12.5, 1.7, 4, 3)
    s.torch(k * 3, 3.6, 12.1)
    // Outer walls stand at the very edge of the rock.
    s.curtain(k * 6, 20.9, k * 28, 20.9, 2.6, stone, { out: k, thick: 1, slits: false })
    s.curtain(k * 28.2, 20.2, k * 28.2, -16, 4.8, stone, { out: k, thick: 1.2 })
    s.tower(k * 28, 20, 2.4, 10, look)
    s.tower(k * 28, -16.4, 2.8, 13, look)
    s.tower(k * 5.2, 21.5, 1.3, 5.6, { ...look, windows: 1 })
  }
  s.curtain(28, -16.6, -28, -16.6, 4.8, stone, { thick: 1.2 })
  s.square(0, -5, 10.5, 34, { ...look, from: 10, windows: 4, spire: 1.2, solid: false })
  for (const k of [-1, 1]) for (const t of [-1, 1]) s.tower(k * 5.2, -5 + t * 5.2, 1.5, 37, { ...look, deep: -17, windows: 0, solid: false, flag: t > 0 })
  // A projecting porch with a great window over the door.
  s.box(0, 6.4, 10.9, 7.4, 12.8, 1.4, stone, wall)
  s.gable(0, 12.8, 10.9, 7.4, 1.4, 4.4, roof, { stone, over: 0.4 })
  for (const k of [-1, 0, 1]) s.window(k * 1.9, 5.6, 11.6, 1.35, k ? 3.2 : 4, stone, 0, stained, 0.4)
  s.door(0, 11.6, 0xd2d2d6, { w: 3, lights: false })
  // The lower gate guards the foot of the bridge in Wintertown.
  const g = new Site(b, 103, 2.7, -39.6)
  g.gatehouse(0, 0, { stone, roof, house: 3, opening: 6.2, r: 2.2, h: 9.6, depth: 3.6 })
}

/** A slender mountain hold on the highest summit. */
function eyrie(b) {
  const s = new Site(b, summit.x, 96, summit.z), stone = 0xf1eef0, roof = 0x5a7aa0, look = { stone, roof, house: 1 }
  s.gatehouse(0, 9.5, { stone, roof, house: 1, opening: 5, r: 1.5, h: 8, depth: 2.4, deep: 8 })
  for (const k of [-1, 1]) {
    s.tower(k * 8.6, 1.5, 2.1, 19, { ...look, deep: 14, windows: 4 })
    s.tower(k * 8.2, -5.6, 1.6, 13, { ...look, deep: 20, windows: 3 })
    s.tower(k * 10.8, 6, 1.3, 25, { ...look, deep: 16, windows: 5 })
    s.curtain(k * 8.6, 1.5, k * 8.2, -5.6, 3.4, stone, { out: k, thick: 0.9, deep: 14, slits: false })
    s.curtain(k * 6, 9.5, k * 8.6, 3, 3.4, stone, { out: k, thick: 0.9, deep: 12, slits: false })
  }
}

/** A fortified gate where the high trail squeezes through the pass. */
function passGate(b, ground) {
  const x = 308, z = -510.5
  const s = new Site(b, x, ground(x, z), z, 0)
  s.gatehouse(0, 0, { stone: 0x8d929e, house: 0, opening: 6, r: 2.8, h: 11, depth: 4.4, deep: 8 })
  for (const k of [-1, 1]) {
    s.curtain(k * 8.4, 0, k * 18, 0, 7.5, 0x8d929e, { out: k, deep: 12, thick: 1.8 })
    s.tower(k * 19.5, 0, 2.6, 13, { stone: 0x8d929e, house: 0, deep: 14 })
  }
}

export function buildCastles(b, updates, ground) {
  for (const place of castles) fortress(b, place)
  eyrie(b)
  passGate(b, ground)
  updates.push(stir)
}
