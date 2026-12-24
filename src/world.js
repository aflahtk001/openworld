import * as T from 'three'
import { buildBenches } from './benches.js'
import { Builder, V, pi, rand, pick, cos, sin, abs, timber, brick, unlit, paint, stone } from './art.js'
import { horizon } from './batch.js'
import { atmosphere } from './atmosphere.js'
import { islands, bridges, collisionMap, ground, indexWalls } from './land.js'
import { bounds } from './bounds.js'
import { forest, growForest } from './forest.js'
import { coniferTexture } from './conifers.js'
import { caveEntrance } from './cave.js'
import { cherry, house, lantern, pine, post } from './scenery.js'
import { bridge } from './architecture.js'
import { archway, buildCastles, cathedral, cityWalls, manor, seaFort, stronghold } from './castles.js'
import { wall } from './stonework.js'
import { decorate } from './details.js'
import { waterfalls } from './waterfalls.js'
import { terrainMesh, snowOffset } from './terrain.js'
import { countryside } from './countryside.js'

function island(b, land) {
  const { x, y, z, w, d, type } = land
  const snowy = type === 'snow' || type === 'keep'
  const garden = type === 'falls' || type === 'grove'
  b.box(x, y / 2 - 0.3, z, w, y + 0.54, d, snowy ? 0xb2b6c4 : 0xcbb9a4, wall)
  const tex = stone.clone()
  tex.repeat.set(w / 7, d / 7)
  const m = new T.MeshLambertMaterial({ map: tex, color: snowy ? 0xc8dcff : garden ? 0x749887 : 0x9293ae })
  if (snowy || garden) {
    m.map = paint(128, 128, (c) => {
      c.fillStyle = '#f2f2ff'
      c.fillRect(0, 0, 128, 128)
      for (let i = 0; i < 6200; i++) {
        c.fillStyle = pick(['#ffffff77', '#3840661a', '#66719018'])
        c.fillRect(rand(0, 128), rand(0, 128), rand(1, 5), 1)
      }
    })
    m.map.repeat.set(w / 5, d / 5)
  }
  b.card(x, y, z, w, d, 0xffffff, m, 0, -pi / 2)
  for (const s of [-1, 1]) {
    for (let i = 0; i < w; i += 2)
      b.box(
        x - w / 2 + i + 1,
        y - 0.13,
        z + s * (d / 2 - 0.15),
        1.97,
        0.31,
        0.52,
        snowy ? 0xd8e1ff : 0x807b90,
      )
    for (let i = 0; i < d; i += 2)
      b.box(
        x + s * (w / 2 - 0.16),
        y - 0.13,
        z - d / 2 + i + 1,
        0.52,
        0.31,
        1.97,
        snowy ? 0xd8e1ff : 0x807b90,
      )
    if (snowy || garden)
      for (let i = 0; i < d; i += 2) {
        const pz = z - d / 2 + i
        if (abs(pz + 5) < 5 || abs(pz + 10) < 5) continue
        b.rock(
          x + s * (w / 2 + 0.2),
          y * 0.29,
          pz,
          rand(2, 5),
          y * rand(1.25, 1.65),
          rand(2, 5),
          pick([0x454569, 0x524762, 0x4c526d]),
        )
      }
  }
}

function cliff(b, x, z, w, h, snow = false) {
  const rock = pick([0x323d5b, 0x424064, 0x4f526e, 0x414566])
  b.rock(x, h * 0.28, z, w * 1.2, h * 1.3, w * 1.11, rock)
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4
    const r = rand(0.24, 0.44) * w
    const y = h * rand(0.56, 0.92)
    const cx = x + cos(a) * r,
      cz = z + sin(a) * r
    b.rock(
      cx,
      y * 0.38,
      cz,
      w * rand(0.2, 0.54),
      y * 1.38,
      w * rand(0.2, 0.53),
      pick([rock, 0x424966, 0x5b5672, 0x373c5b]),
    )
    if (snow) b.rock(cx, y * 0.78, cz, w * 0.29, y * 0.39, w * 0.27, 0xcddeff)
  }
}
function boat(b, x, z, s, boats) {
  const craft = new T.Group()
  b.group.add(craft)
  craft.position.set(x, 0, z)
  craft.rotation.y = -0.63
  craft.scale.setScalar(s)
  boats.push(craft)
  const hull = new Builder(craft)
  hull.ball(0, 0.19, 0, 2.42, 1.22, 5.94, 0x603333, timber)
  hull.box(0, 0.73, 0, 1.6, 0.18, 4.1, 0xb47d51, timber)
  for (const sign of [-1, 1]) {
    hull.box(sign * 0.83, 0.83, 0, 0.11, 0.29, 4.25, 0x5d3036, timber)
    hull.box(sign * 0.83, 0.98, 0, 0.12, 0.041, 4.25, 0xd8a359)
    hull.beam(V(sign * 0.83, 0.89, -2.12), V(0, 1.2, -2.94), 0.079, 0x5d3036)
    hull.beam(V(0, 6.52, 0), V(sign * 0.83, 0.9, 1.47), 0.017, 0x583039)
  }
  hull.tube(0, 3.88, 0, 0.047, 0.1, 6.6, 0x45202a)
  for (let i = 0; i < 3; i++) {
    hull.beam(V(-1.55, 2 + i * 1.95, 0), V(1.55, 2 + i * 1.95, 0), 0.055, 0x5d3227)
  }
  const sail = new T.PlaneGeometry(2.95, 3.82, 10, 18)
  const v = sail.attributes.position
  for (let i = 0; i < v.count; i++) {
    v.setZ(i, 0.51 * abs(cos((v.getY(i) * pi) / 1.91 + pi / 2)))
    v.setX(i, v.getX(i) * (1 - v.getY(i) * 0.149))
  }
  sail.computeVertexNormals()
  const cloth = new T.Mesh(
    sail,
    new T.MeshLambertMaterial({ color: 0xffe6b4, emissive: 0x472818, side: T.DoubleSide }),
  )
  cloth.position.y = 3.98
  craft.add(cloth)
  hull.box(0.62, 6.78, 0, 1.23, 0.51, 0.04, 0xc72a28)
  lantern(hull, -0.71, 1.39, 1.87, 0.72)
  hull.finish()
  return (t) => {
    craft.position.y = 0.08 * sin(t * 1.45 + x)
    craft.rotation.z = 0.03 * sin(t + x)
  }
}

function town(b) {
  cathedral(b, 2, 1.3, -46)
  archway(b, 2, 1.3, -22, 1.05)
  cityWalls(b)
  for (const s of [-1, 1]) {
    house(b, 21 * s, 1.3, -12, 10, 8, s === 1 ? 2 : 3)
    house(b, 34 * s, 1.3, -25, 9, 9, 2)
    house(b, 20 * s, 1.3, -39, 9, 8, 2)
    house(b, 23 * s, 1.3, 10, 9, 7, 2)
    house(b, 34 * s, 1.3, 22, 9, 8, 2)
    house(b, 35 * s, 1.3, -52, 8, 8, 3)
    cherry(b, s * 15, 1.3, 17, s < 0 ? 2.6 : 2.05)
    cherry(b, s * 19, 1.3, 27, 1.59)
    cherry(b, s * 11, 1.3, -1.2, s === -1 ? 1.84 : 1.52)
    cherry(b, s * 10, 1.3, -17, 1.35)
    cherry(b, s * 13, 1.3, -32, 1.54)
    cherry(b, s * 30, 1.3, -1.25, 1.63)
    cherry(b, s * 28, 1.3, -32, 1.2)
    cherry(b, s * 24, 1.3, -55, 2.12)
    for (let z of [1, -8, -16, -26, -34]) post(b, s * 5.2, 1.3, z, 1.17)
    for (let z of [7, 21, 28]) post(b, s * 14.8, 1.3, z, 1.25)
    for (let i = 0; i < 18; i++) {
      const x = s * rand(8, 39),
        z = rand(-67, -60)
      const size = rand(0.87, 2.6)
      // Keep the road to the north gate open.
      if (abs(x - 23) > 4.6) pine(b, x, 1.3, z, size, false)
    }
    for (let j = 0; j < 16; j++) {
      const x = s * rand(4.5, 13),
        z = rand(5, 39)
      b.box(x, 0.094, z, 0.54, 0.18, 0.54, 0x643338)
      b.box(x, 0.365, z, 0.39, 0.46, 0.39, pick([0xffac51, 0xff7753, 0xffe89d]), unlit)
      b.glow(x, 0.38, z, 1.87, 0xff8025, 0.69)
    }
    for (let j = 0; j < 5; j++) {
      const x = s * rand(7, 28)
      cherry(b, x, 1.3, rand(44, 80), rand(1.24, 2.14))
    }
  }
  seaFort(b)
}

function highlands(b) {
  const cottage = (b, x, y, z, w, d, floors = 2) => house(b, x, y, z, w, d, floors, { snow: true, reach: 0.4 })
  stronghold(b)
  for (const s of [-1, 1]) {
    for (let z of [-31, -12, 9]) {
      cottage(b, 103 + s * 12, 2.7, z, 9, 8, z === -31 ? 3 : 2)
      post(b, 103 + s * 5.2, 2.7, z + 4, 1.28)
      pine(b, 103 + s * 8.6, 2.7, z + 7, 1)
    }
    cottage(b, 103 + s * 18, 2.7, 22, 7, 7)
    for (let i = 0; i < 18; i++) {
      const z = rand(-41, 29)
      const x = s < 0 ? rand(67, 81) : rand(122, 127)
      if (s < 0 && abs(z + 10) < 4) continue
      pine(b, x, 2.7, z, rand(0.74, 2.2))
    }
    for (let i = 0; i < 9; i++) pine(b, 103 + s * rand(21, 27), 9.5, rand(-95, -62), rand(1.2, 2.05))
    for (let i = 0; i < 28; i++) {
      const x = rand(68, 126),
        z = rand(-41, 28)
      if (abs(x - 103) > 6) b.rock(x, 2.64, z, rand(1.9, 4.1), rand(0.32, 0.95), rand(2, 6), 0xd4e7ff)
    }
  }
  cottage(b, 77, 2.7, -29, 7, 7, 1)
  cottage(b, 76, 2.7, 5, 8, 8, 2)
}

export function makeWorld() {
  const scene = new T.Scene()
  const b = new Builder(scene)
  const walls = collisionMap(b)
  const air = atmosphere(scene)
  const updates = [air]
  const boats = []
  islands.forEach((land) => island(b, land))
  bridges.slice(0, 4).forEach((span) => bridge(b, span))
  town(b)
  const snowGroup = new T.Group()
  scene.add(snowGroup)
  snowGroup.position.set(snowOffset.x, 0, snowOffset.z)
  const snow = new Builder(snowGroup)
  collisionMap(snow, walls, snowOffset)
  highlands(snow)
  for (const [x, z] of [
    [-101, -19],
    [-95, -10],
    [-98, 5],
    [-101, 19],
    [-101, 12],
    [-72, 13],
    [-77, -14],
    [-68, 17],
    [-72, -2],
    [-72, 4],
  ]) {
    cherry(b, x, 3.6, z, rand(1.07, 1.68))
  }
  for (let x of [-100, -88, -75]) {
    post(b, x + 4, 3.6, -20)
  }
  archway(b, -88, 3.6, -12, 0.95, { stone: 0xf2e8d2, roof: 0x5f7d5c, house: 2 })
  manor(b)
  for (let x = bounds.west; x <= bounds.east + 24; x += 42) {
    cliff(b, x, bounds.north - 58, rand(57, 88), rand(18, 49), true)
    cliff(b, x, bounds.south + 49, rand(47, 83), rand(26, 86))
  }
  for (let z = bounds.north; z <= bounds.south + 24; z += 42) {
    cliff(b, bounds.west - 48, z, rand(46, 74), rand(23, 76), z < -300)
    cliff(b, bounds.east + 48, z, rand(51, 79), rand(31, 90), z < -200)
  }
  for (let s of [-1, 1]) {
    updates.push(boat(b, s * 18, 34, 1.08, boats))
    updates.push(boat(b, s * 54, 12, 1.24, boats))
  }
  decorate(b, snow)
  snow.finish(true)
  for (const span of bridges.slice(4)) bridge(b, span)
  const grain = paint(256, 256, (c, w, h) => {
    c.fillStyle = '#f1f1eb'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 12500; i++) {
      c.fillStyle = i % 2 ? '#413b541e' : '#ffffff80'
      c.fillRect(rand(0, w), rand(0, h), rand(1, 4), rand(1, 2))
    }
  })
  const trees = growForest()
  updates.push(terrainMesh(scene, grain, trees), forest(b, trees, coniferTexture()))
  updates.push(waterfalls(b))
  for (const [x, z] of [
    [108, 170],
    [-248, -17],
    [545, -436],
    [-503, 411],
    [-294, -420],
    [360, 424],
  ])
    updates.push(boat(b, x, z, 1.13, boats))
  countryside(b, updates)
  buildCastles(b, updates, ground)
  caveEntrance(b)
  buildBenches(b, -1)
  b.finish(true)
  indexWalls(walls)
  updates.push(horizon(scene))
  return {
    scene,
    walls,
    boats,
    update(time, player) {
      updates.forEach((tick) => tick(time, player))
    },
    draw(renderer, camera) {
      // The mirror has already put everything in its place for this frame.
      scene.matrixWorldAutoUpdate = !air.mirror(renderer, scene, camera)
      renderer.render(scene, camera)
      scene.matrixWorldAutoUpdate = true
    },
  }
}
