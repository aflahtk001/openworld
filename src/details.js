import * as T from 'three'
import { V, pi, sin, cos, abs, paint, rand, pick, unlit, timber, solid, brick, Builder } from './art.js'
import { lantern } from './scenery.js'

const meadow = paint(256, 128, (ctx, w, h) => {
  for (let i = 0; i < 260; i++) {
    const x = rand(18, 238)
    const lean = rand(-26, 26)
    const y = 128 - rand(45, 125) * sin((pi * x) / w)
    ctx.beginPath()
    ctx.moveTo(x, 128)
    ctx.quadraticCurveTo(x, y + 20, x + lean, y)
    ctx.lineTo(x + 4, 128)
    ctx.fillStyle = pick(['#437661', '#165262', '#66934f', '#446450', '#7dac75', '#27545a'])
    ctx.fill()
    if (rand() > 0.92) {
      ctx.beginPath()
      ctx.arc(x + lean, y, rand(2, 5), 0, pi * 2)
      ctx.fillStyle = pick(['#ffbe73', '#ffb6b6', '#f9edc4', '#f898dd'])
      ctx.fill()
    }
  }
})
const grass = new T.MeshLambertMaterial({ map: meadow, side: T.DoubleSide, alphaTest: 0.42 })
export function tuft(b, x, y, z, s) {
  for (let i = 0; i < 3; i++) b.card(x, y + s * 0.42, z, 2 * s, s, 0xffffff, grass, i * 1.05 + sin(x * z))
}
function flowerBox(b, x, z, w) {
  b.box(x, 1.51, z, w, 0.42, 0.95, 0x714034, timber)
  b.box(x, 1.73, z, w + 0.13, 0.1, 1, 0xbe8552, timber)
  for (let i = 0; i < w; i++) tuft(b, x - w / 2 + 0.5 + i, 1.74, z, rand(0.53, 0.93))
  b.shadow(x, 1.3, z, w + 2, 2.4)
  b.block(x, z, w, 1, 2.06)
}
function market(b, x, z, h, snow) {
  const cloth = snow ? 0x863534 : 0x204a72
  b.shadow(x, h, z, 6.1, 3.7)
  b.block(x, z, 4.6, 2, h + 3.3, true)
  b.box(x, h + 0.51, z, 4.35, 1.1, 1.66, 0x6c332a, timber)
  b.box(x, h + 1.1, z, 4.63, 0.14, 1.81, 0xdd965d, timber)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) b.box(x + 2.07 * s, h + 1.51, z + 0.71 * k, 0.13, 3, 0.13, 0x66261f)
    lantern(b, x + 2.16 * s, h + 2.09, z + 0.96, 0.78)
  }
  for (let i = -4; i <= 4; i++) {
    const color = i % 2 ? 0xffca96 : cloth
    b.box(x + i * 0.552, h + 3, z, 0.552, 0.11, 2.63, color, solid, 0, 0.17)
    b.box(x + i * 0.552, h + 2.61, z + 1.26, 0.55, 0.41, 0.084, color)
  }
  for (let i = -1; i <= 1; i++) {
    const cx = x + i * 1.23
    b.box(cx, h + 1.24, z, 1.1, 0.16, 1.03, 0xb87040, timber)
    const fruit = [0xd92f34, 0xff9d19, 0x88ad56][i + 1]
    for (let j = 0; j < 12; j++)
      b.ball(
        cx + ((j % 4) - 1.5) * 0.235,
        h + 1.42,
        z + (Math.floor(j / 4) - 1) * 0.25,
        0.248,
        0.23,
        0.25,
        fruit,
      )
    for (let j = -1; j <= 1; j++) b.ball(cx + j * 0.24, h + 1.6, z, 0.247, 0.23, 0.25, fruit)
  }
}

function fairyLights(b, x1, x2, z, y, drop) {
  const point = (t) => V(x1 + (x2 - x1) * t, y - drop * 4 * t * (1 - t), z)
  const n = 26
  for (let i = 0; i < n; i++) {
    const a = point(i / n),
      end = point((i + 1) / n)
    b.beam(a, end, 0.022, 0x392633, 0.022, 4)
    b.ball(a.x, a.y - 0.069, z, 0.109, 0.144, 0.109, 0xffe5a6, unlit)
    b.glow(a.x, a.y - 0.065, z, 0.93, 0xff9734, 0.77)
  }
}

export function decorate(b, snow) {
  for (const s of [-1, 1]) {
    for (const z of [1.83, -15.24, -29]) flowerBox(b, s * 10, z, 4.62)
    flowerBox(b, s * 18, 3.05, 5)
    flowerBox(b, s * 21, 23, 6)
    for (const z of [-20, 25]) market(snow, 103 + s * 6.76, z, 2.7, true)
    market(b, s * 30, 1.31, 1.3, false)
    market(b, s * 20, -26, 1.3, false)
    for (let i = 0; i < 105; i++) {
      const x = rand(3.52, 29) * s,
        z = rand(41, 83)
      tuft(b, x, 1.3, z, rand(0.28, 1.19))
    }
    for (let i = 0; i < 13; i++) {
      const x = rand(7, 27) * s,
        z = rand(43, 78)
      b.rock(x, 1.3, z, rand(1.2, 4.3), rand(0.5, 1.71), rand(1, 2.44), 0x565268)
    }
    for (const z of [-37, -17, 2, 18]) {
      for (let j = 0; j < 7; j++) {
        const x = 103 + s * rand(5.1, 7.33)
        snow.rock(x, 2.66, z + rand(-2, 2), rand(0.68, 1.8), rand(0.2, 0.86), rand(0.7, 2.3), 0xd5e5ff)
      }
    }
    for (let i = 0; i < 36; i++) {
      const x = 103 + s * rand(4.7, 6.37),
        z = rand(-41, 26)
      snow.rock(x, 2.67, z, rand(0.8, 1.72), rand(0.17, 0.41), rand(0.8, 2.3), 0xe5edff)
    }
  }
  for (const z of [-29, -10, 10]) fairyLights(snow, 95, 111, z, 8.3, 1.39)
  for (const z of [-7, -26, 14]) {
    for (let s of [-1, 1]) {
      const x = 103 + s * 8.6
      for (let i = 0; i < 25; i++) {
        const a = i * 2.43,
          y = i * 0.143,
          r = 1.13 - y * 0.261
        snow.ball(x + r * cos(a), 3.4 + y, z + 2 + r * sin(a), 0.109, 0.109, 0.109, 0xffdb9b, unlit)
        snow.glow(x + r * cos(a), 3.4 + y, z + 2 + r * sin(a), 0.71, 0xff8a29, 0.65)
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const z = 41 + i
    b.box(rand(-0.17, 0.17), 1.316, z, rand(3.2, 3.86), 0.053, 0.94, 0xa0a0b6, brick, rand(-0.032, 0.032))
  }
  for (let i = 0; i < 230; i++) {
    const x = rand(-104, -65),
      z = rand(-22, 24)
    if (abs(z + 5) > 2.75 && abs(x + 88) > 2.75) tuft(b, x, 3.6, z, rand(0.41, 1.17))
  }
  for (let i = 0; i < 40; i++) {
    const x = rand(-104, -66),
      z = rand(-22, 23)
    if (abs(z + 5) > 3.4 && abs(x + 88) > 3.7)
      b.rock(
        x,
        3.58,
        z,
        rand(1.2, 3.9),
        rand(0.3, 1.6),
        rand(0.88, 2.7),
        pick([0x42475f, 0x4b645d, 0x484760]),
      )
  }
  for (let i = 0; i < 37; i++) {
    const x = -104 + i * 1.05
    b.rock(x, 1.12, -23.7, rand(1.5, 3.84), rand(2.5, 5.35), rand(2.25, 4.8), 0x4a536a)
    tuft(b, x, 3.6, -22.51, rand(0.73, 1.33))
  }
  for (let i = 0; i < 25; i++) {
    const x = -100 + rand(0, 30),
      z = rand(-39, -29)
    b.rock(x, 0.03, z, rand(1, 3.72), rand(0.59, 2.3), rand(0.8, 3.74), 0x30405b)
  }
  for (let i = 0; i < 14; i++) {
    b.rock(-88 + rand(-0.42, 0.42), 3.584, -19 + i * 1.06, rand(2, 3.68), 0.22, 1.59, 0x939994)
  }
  for (let i = 0; i < 21; i++) {
    b.rock(-87 + i * 1.08, 3.584, -5 + rand(-0.42, 0.42), 1.77, 0.22, rand(2, 3.68), 0x939994)
  }
}

// The seven lights reappear as drifting sky lanterns over the arrival bridge.
export function festival(scene) {
  const lanterns = []
  for (let i = 0; i < 7; i++) {
    const lantern = new T.Group()
    scene.add(lantern)
    const b = new Builder(lantern)
    b.tube(0, 0, 0, 0.43, 0.34, 1.04, 0xffc979, 8, unlit)
    b.tube(0, -0.53, 0, 0.337, 0.337, 0.055, 0x842528)
    b.glow(0, 0, 0, 5.4, 0xff871d, 0.85)
    b.finish()
    lanterns.push(lantern)
  }
  return (time, count) =>
    lanterns.forEach((l, i) => {
      l.visible = i < count
      l.position.set(
        (i - 3) * 3.65 + sin(time * 0.39 + i),
        10.6 + Math.abs(i - 3) * 1.24 + sin(i + time * 0.72),
        6 + cos(time * 0.3 + i),
      )
      l.rotation.z = 0.12 * sin(i + time * 0.5)
    })
}
