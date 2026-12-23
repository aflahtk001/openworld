import * as T from 'three'
import {
  Builder,
  V,
  pi,
  paint,
  rand,
  pick,
  sin,
  cos,
  panes,
  brick,
  solid,
  unlit,
  timber,
  wood,
  skyImage,
} from './art.js'
import { lantern, pine } from './scenery.js'
import { Site, oak, plaster, rose, roundWall, stained, wall as stonework } from './stonework.js'
import { collisionMap, doors } from './land.js'
import { buildBenches } from './benches.js'
import { roomFurniture } from './seating.js'
import { guests } from './people.js'
import { makeCave } from './cave.js'

const walnut = 0x532734,
  brass = 0xeaa251,
  velvet = 0x911f35,
  cream = 0xffe9b3,
  black = 0x21172a
const carpet = paint(384, 512, (c, w, h) => {
  c.fillStyle = '#8e1c2c'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#ffb762'
  c.lineWidth = 4
  for (let i of [9, 18, 36]) c.strokeRect(i, i, w - 2 * i, h - 2 * i)
  for (let i = 0; i < 16; i++) {
    c.save()
    c.translate(w / 2, h / 2)
    c.rotate((i * pi) / 8)
    c.beginPath()
    c.moveTo(0, -21)
    c.lineTo(-25, -79)
    c.lineTo(0, -118)
    c.lineTo(25, -79)
    c.closePath()
    c.stroke()
    c.restore()
  }
  for (let y = 50; y < h - 50; y += 19) for (let x = 48; x < w - 32; x += 19) c.fillRect(x, y, 2, 2)
})
const checker = paint(256, 256, (c) => {
  c.fillStyle = '#46344c'
  c.fillRect(0, 0, 256, 256)
  c.fillStyle = '#edccb7'
  c.fillRect(0, 0, 128, 128)
  c.fillRect(128, 128, 128, 128)
})
function candle(b, x, y, z) {
  b.tube(x, y + 0.18, z, 0.064, 0.075, 0.36, cream)
  b.ball(x, y + 0.46, z, 0.087, 0.19, 0.087, 0xffeda3, unlit)
  b.glow(x, y + 0.46, z, 1.65, 0xff9820, 0.83)
}
function tree(b, x, z) {
  pine(b, x, 0, z, 1.02, false)
  for (let i = 0; i < 98; i++) {
    const y = 1.04 + i * 0.047,
      r = (6 - y) * 0.269 + 0.09
    const px = x + cos(i * 2.39) * r,
      pz = z + sin(i * 2.39) * r
    b.ball(px, y, pz, 0.134, 0.134, 0.134, i % 3 ? 0xffc063 : 0xf11d2c, unlit)
    if (i % 3) b.glow(px, y, pz, 0.91, 0xff971a, 0.88)
  }
  for (let i = 0; i < 2; i++) b.box(x, 6.24, z, 0.48, 0.48, 0.092, 0xffda71, unlit, 0, 0, (i * pi) / 4)
  b.glow(x, 6.21, z, 2.4)
  for (let i = 0; i < 9; i++) {
    const px = x + sin(i * 2.4) * 1.4,
      pz = z + cos(i * 2.4) * 1.4
    const h = rand(0.32, 0.86)
    b.box(px, h / 2, pz, 0.63, h, 0.55, pick([velvet, 0x226057, 0xd99548]))
    b.box(px, h / 2, pz, 0.115, h + 0.02, 0.56, brass)
    b.box(px, h / 2, pz, 0.65, h + 0.02, 0.093, brass)
  }
  b.block(x, z, 3.3, 3.3, 6)
}
function hearth(b, ticks) {
  b.box(0, 4.6, -8, 4.58, 9.2, 1.78, 0x765062, brick)
  b.box(0, 1.31, -6.86, 4.62, 2.62, 1.06, 0x996866, brick)
  b.box(0, 1.26, -6.27, 3.55, 2.52, 0.22, black)
  b.box(0, 2.7, -6.65, 5.25, 0.32, 2.14, 0xcb9173, brick)
  b.box(0, 0.17, -5.96, 4.66, 0.34, 1.73, 0x946e6f, brick)
  b.block(0, -7.1, 4.65, 4.1, 9)
  for (let i = 0; i < 6; i++) candle(b, -2 + i * 0.8, 2.86, -6.02)
  for (let i = 0; i < 5; i++)
    b.box(0, 0.44 + i * 0.075, -5.95, 2.75, 0.19, 0.26, walnut, timber, rand(-0.31, 0.31))
  const fire = new T.Group()
  b.group.add(fire)
  const flames = new Builder(fire)
  for (let i = 0; i < 47; i++) {
    const h = rand(0.32, 1.5)
    flames.tube(
      rand(-1.38, 1.38),
      0.64 + h / 2,
      rand(-6.17, -5.55),
      0.003,
      rand(0.148, 0.29),
      h,
      pick([0xff9921, 0xff5410, 0xffd370]),
      7,
      unlit,
    )
  }
  flames.glow(0, 1.24, -5.67, 7, 0xff7816)
  flames.finish()
  const light = new T.PointLight(0xff872d, 27, 11)
  b.group.add(light)
  light.position.set(0, 1.67, -4.91)
  ticks.push((t) => {
    fire.scale.y = 1 + 0.072 * sin(t * 9) + 0.088 * sin(t * 13)
    light.intensity = 29 + 3 * sin(t * 14)
  })
}
function chair(b, x, z, s) {
  for (let i of [-1, 1])
    for (let j of [-1, 1]) b.box(x + i * 0.54, 0.22, z + j * 0.54, 0.13, 0.44, 0.13, walnut)
  b.box(x, 0.56, z, 1.54, 0.56, 1.76, velvet)
  b.box(x + s * 0.7, 1.2, z, 0.37, 1.72, 1.91, velvet)
  b.ball(x, 1.12, z - 0.76, 1.6, 0.55, 0.42, velvet)
  b.ball(x, 1.12, z + 0.76, 1.6, 0.55, 0.42, velvet)
  b.block(x, z, 1.86, 1.92, 1.37)
  b.shadow(x, 0, z, 3.45, 3.45)
}
function teaTable(b, x, z, low) {
  const h = low ? 0.48 : 0.88
  for (let i of [-1, 1])
    for (let j of [-1, 1]) {
      b.box(x + i * 1.25, h * 0.5, z + j * 0.68, 0.15, h, 0.15, walnut)
      if (low) b.box(x + i * 0.78, 0.12, z + j * 1.41, 1.14, 0.24, 0.92, velvet)
      const tx = x + i * 0.76,
        tz = z + j * 0.51
      b.tube(tx, h + 0.125, tz, 0.23, 0.17, 0.05, cream)
      b.tube(tx, h + 0.22, tz, 0.105, 0.06, 0.18, cream)
      b.tube(tx, h + 0.315, tz, 0.089, 0.09, 0.012, walnut)
    }
  b.box(x, h, z, 3.2, 0.16, 1.78, 0x93412d, timber)
  b.block(x, z, 3.2, 1.78, h + 0.54)
  b.shadow(x, 0, z, 5.1, 3.82)
  candle(b, x + 0.5, h + 0.08, z)
  b.ball(x - 0.3, h + 0.26, z, 0.53, 0.41, 0.53, cream)
  b.tube(x - 0.3, h + 0.48, z, 0.089, 0.176, 0.07, brass)
}
function bookcase(b, x, z) {
  b.box(x, 2.44, z, 3.78, 4.88, 0.68, walnut, timber)
  b.block(x, z, 3.84, 1.74, 4.9)
  for (let row = 0; row < 5; row++) {
    const y = 0.42 + row * 0.88
    b.box(x, y, z + 0.46, 3.92, 0.13, 1.07, 0x884325, timber)
    for (let j = -7; j <= 7; j++) {
      const h = rand(0.43, 0.74),
        px = x + j * 0.23
      b.box(
        px,
        y + 0.07 + h / 2,
        z + 0.58,
        0.214,
        h,
        0.48,
        pick([0xad5437, 0x295a54, 0x823138, 0x274271, 0xe19736]),
      )
      b.box(px, y + 0.21, z + 0.83, 0.2, 0.04, 0.016, brass)
    }
  }
  b.box(x, 4.91, z + 0.34, 4.12, 0.18, 1.33, walnut, timber)
  for (const side of [-1, 1]) candle(b, x + 1.33 * side, 5, z + 0.5)
}
function millstone(b, ticks) {
  b.tube(0, 0.46, -4, 2.32, 2.61, 0.91, 0x807475, 28, brick)
  b.block(0, -4, 4.95, 4.95, 9)
  const spindle = new T.Group()
  spindle.position.set(0, 0, -4)
  b.group.add(spindle)
  const mill = new Builder(spindle)
  mill.tube(0, 1.24, 0, 2.23, 2.21, 0.65, 0xaaa39b, 28, brick)
  mill.tube(0, 4.64, 0, 0.27, 0.33, 8.35, walnut, 12, timber)
  mill.tube(0, 4.15, 0, 2.11, 2.29, 0.54, 0xa87546, 24, timber)
  for (let i = 0; i < 24; i++) {
    const a = (i * pi) / 12
    mill.box(2.26 * sin(a), 4.15, 2.26 * cos(a), 0.3, 0.55, 0.55, brass, timber, a)
    if (i % 4 === 0) mill.box(1.06 * sin(a), 1.6, 1.06 * cos(a), 0.13, 0.09, 2, walnut, timber, a)
  }
  mill.finish()
  ticks.push((t) => (spindle.rotation.y = 0.48 * t))
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const x = side * (row === 1 ? 3.66 : 4.63),
        z = -5.94 + row * 1.92
      b.tube(x, 1.19, z, 0.73, 0.81, 2.38, 0xbb7649, 14, timber)
      for (const h of [0.26, 1.83, 2.32]) b.tube(x, h, z, 0.835, 0.835, 0.11, walnut, 14)
      b.ball(x, 2.37, z, 1.43, 0.45, 1.42, 0xffda86)
      b.block(x, z, 1.5, 1.5, 2.56)
    }
  }
}
function furnish(b, ticks, style, id) {
  if (style === 'mill') {
    millstone(b, ticks)
    return
  }
  hearth(b, ticks)
  const side = id % 2 === 0 ? 1 : -1
  if (style === 'library' || style === 'inn') {
    for (const s of [-1, 1]) {
      if (style === 'library') bookcase(b, s * 4.68, -7.5)
      else teaTable(b, s * 3.86, -4.82, false)
      teaTable(b, s * 3.55, 1.74, false)
      if (style === 'library') bookcase(b, s * 4.68, 6.57)
    }
    return
  }
  bookcase(b, -side * 4.59, -7.42)
  if (style !== 'round') teaTable(b, -side * 3.35, 0.59, false)
  const x = side * 3.97
  b.box(x, 0.36, -4.17, 2.68, 0.72, 4.61, walnut, timber)
  b.box(x, 0.86, -4.17, 2.54, 0.41, 4.36, cream)
  b.box(
    x,
    1.08,
    -3.55,
    2.65,
    0.29,
    3.22,
    style === 'round' ? 0x338473 : style === 'farm' ? 0xb87c2f : 0x414e91,
  )
  b.box(x, 1.18, -5.65, 2.21, 0.29, 0.79, 0xffe6c7)
  b.box(x, 1.1, -6.45, 2.85, 2.18, 0.21, walnut, timber)
  b.block(x, -4.17, 2.74, 4.66, 1.33)
  for (const dx of [-1, 1]) {
    b.tube(x + dx * 1.34, 1.33, -6.47, 0.138, 0.138, 2.63, walnut)
    candle(b, x + dx * 1.34, 2.66, -6.47)
  }
}
export const insideLight = { x: 0, z: -3.55 }

export function makeRoom(id) {
  const style = doors[id].style
  if (style === 'cave') return makeCave()
  const winter = id === 2 || id === 3,
    ballroom = id === 3,
    tea = id === 1,
    chapel = id === 0
  const masonry = winter || chapel
  const scene = new T.Scene()
  scene.background = new T.Color(0x332443)
  const b = new Builder(scene),
    ticks = []
  const walls = collisionMap(b)
  const paved = ballroom || chapel
  const tile = (paved ? checker : wood).clone()
  tile.repeat.set(paved ? 7 : 3, paved ? 8 : 32)
  b.card(
    0,
    0,
    0,
    16,
    18,
    paved ? 0xe3daee : 0x995735,
    new T.MeshStandardMaterial({ map: tile }),
    0,
    -pi / 2,
  )
  const wallColor = winter ? 0xb4b0b6 : chapel ? 0xe6d8c2 : style ? 0xdcc096 : 0xe2c8a0
  b.box(0, 9.35, 0, 16, 0.32, 18, black)
  const view = skyImage.clone()
  view.offset.set(0.125, 0.115)
  view.repeat.set(0.24, 0.62)
  const glass = new T.MeshBasicMaterial({ map: view })
  for (const s of [-1, 1]) {
    b.box(s * 8, 4.5, 0, 0.46, 9, 18, wallColor, masonry ? stonework : plaster)
    b.box(0, 4.5, s * 9, 16, 9, 0.46, wallColor, masonry ? stonework : plaster)
    for (const h of [0.38, 3.53, 7.46, 8.77]) {
      b.box(s * 7.73, h, 0, 0.33, 0.29, 18, walnut)
      b.box(0, h, s * 8.72, 16, 0.29, 0.45, walnut)
      b.box(0, h - 0.17, s * 8.54, 16, 0.043, 0.24, brass)
    }
    for (const z of [-6, -2, 2, 6]) {
      b.box(s * 7.47, 4.5, z - 1.94, 0.48, 9, 0.59, walnut)
      b.box(s * 7.42, 4.23, z, 0.16, 6.52, 3.35, black)
      b.box(s * 7.33, 4.23, z, 3.11, 6.29, 0.08, chapel ? 0xffffff : 0xa2b6ff, chapel ? stained : glass, pi / 2)
      for (let k of [-1, 1]) b.box(s * 7.25, 4.23, z + k * 0.53, 0.11, 6.38, 0.097, walnut)
      for (let k = 0; k < 5; k++) b.box(s * 7.25, 1.4 + k * 1.31, z, 0.11, 0.093, 3.21, walnut)
      lantern(b, s * 6.65, 3.38, z, 1.13, !winter)
      b.beam(V(s * 7.55, 4.07, z), V(s * 6.65, 4.07, z), 0.064, brass)
    }
    b.box(s * 4.69, 4.78, -8.38, 3.42, 6.82, 0.23, black)
    b.box(s * 4.69, 4.78, -8.21, 3.22, 6.67, 0.16, 0xadcaff, glass)
    for (let k of [-1, 1]) b.box(s * 4.69 + k * 0.49, 4.78, -8.11, 0.095, 6.64, 0.16, walnut)
    for (let h = 2; h < 8; h += 1.62) b.box(s * 4.69, h, -8.11, 3.22, 0.095, 0.16, walnut)
    for (let z of [-4.5, 0, 4.5]) {
      b.tube(s * 5.83, 4.52, z, 0.22, 0.27, 9, masonry ? 0xcfc6b8 : walnut, 12, masonry ? roundWall : oak)
      b.block(s * 5.83, z, 0.53, 0.53, 9)
      for (let y of [0.19, 0.72, 6.9, 8.6]) b.tube(s * 5.83, y, z, 0.33, 0.33, 0.13, masonry ? 0xd8cfc0 : 0x2f2a2c)
      b.box(0, 8.5, z, 15.7, 0.56, 0.43, walnut)
    }
  }
  if (!ballroom)
    b.card(0, 0.012, 0.3, 8.6, 11.4, 0xffd9c2, new T.MeshLambertMaterial({ map: carpet }), 0, -pi / 2)
  b.box(0, 1.87, 8.55, 2.85, 3.75, 0.5, walnut)
  b.box(0, 1.95, 8.26, 2.44, 3.31, 0.16, 0xffebb3, panes)
  b.box(0, 1.95, 8.12, 0.11, 3.32, 0.19, walnut)
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6
    const x = cos(a) * 2.3,
      z = sin(a) * 2.3
    b.beam(V(0, 8.9, 0), V(x, 5.82, z), 0.034, brass)
    b.beam(V(x, 5.82, z), V(cos(a + pi / 6) * 2.3, 5.82, sin(a + pi / 6) * 2.3), 0.075, brass)
    if (winter || style) candle(b, x, 5.82, z)
    else lantern(b, x, 5.15, z, 1.05, true)
  }
  if (style) {
    furnish(b, ticks, style, id)
  } else if (winter) {
    hearth(b, ticks)
    tree(b, -4.58, -5.56)
    if (ballroom) {
      tree(b, 4.58, -5.56)
      ticks.push(guests(scene, true))
      const shimmerMat = new T.MeshBasicMaterial({
        color: 0xffdf9b,
        transparent: true,
        opacity: 0.14,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      })
      const shimmerRing = new T.Mesh(new T.RingGeometry(1.6, 4.4, 48), shimmerMat)
      shimmerRing.rotation.x = -pi / 2
      shimmerRing.position.set(0, 0.024, 0.5)
      const shimmerLight = new T.PointLight(0xffd480, 0, 12)
      shimmerLight.position.set(0, 3.6, 0.5)
      scene.add(shimmerRing, shimmerLight)
      ticks.push((t, dancingCount = 0) => {
        const active = dancingCount > 0
        const pulse = active ? 0.5 + 0.5 * sin(t * 4.2) : 0.5 + 0.5 * sin(t * 1.6)
        shimmerRing.rotation.z = t * (active ? 0.45 : 0.12)
        const s = active ? 1 + 0.09 * sin(t * 3.8) : 0.94
        shimmerRing.scale.setScalar(s)
        shimmerMat.opacity = active ? 0.24 + 0.16 * pulse : 0.08 + 0.04 * pulse
        shimmerLight.intensity = active ? 16 + 10 * pulse : 3 + 2 * pulse
      })
    } else {
      teaTable(b, -3.45, 0.91, false)
      teaTable(b, 3.45, 0.91, false)
    }
  } else {
    if (!tea) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const z = -6 + i * 1.8
          const h = 2.3 + sin(i * 3.41)
          lantern(b, s * 3.45, h, z, 1.42, true)
          b.tube(s * 3.45, (8.8 + h) / 2, z, 0.018, 0.018, 8.8 - h, brass)
        }
      }
    }
    for (let i = 0; i < 3; i++)
      b.box(0, 0.21 + i * 0.38, -6.95, 7 - i * 0.64, 0.42, 2.74 - i * 0.33, walnut, timber)
    b.block(0, -6.95, 7, 2.7, 1.6)
    for (let j = -4; j <= 4; j++) candle(b, j * 0.61, 1.19, -6.42)
    if (chapel) b.card(0, 4.6, -7.94, 4.2, 4.2, 0xffffff, rose)
    else for (const s of [-1, 0, 1]) new Site(b, 0, 0, 0).banner(s * 1.9, 7, -8.5, 1.5, 3, s + 1)
    b.glow(0, 4.6, -7.2, 6, 0xe58a5c, 0.4)
  }
  for (const args of roomFurniture[id].chairs) chair(b, ...args)
  for (const [x, z] of roomFurniture[id].lowTables) teaTable(b, x, z, true)
  buildBenches(b, id)
  const warm = new T.PointLight(0xffb45c, 89, 15)
  warm.position.set(0.25, 4.82, 0.2)
  scene.add(warm, new T.HemisphereLight(0xffedda, 0xc27c88, 1.34))
  b.finish()
  return { scene, walls, update: (t, dancingCount = 0) => ticks.forEach((f) => f(t, dancingCount)) }
}
