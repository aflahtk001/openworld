import * as T from 'three'
import { V, paint, pi, sin, cos, abs, max, min, hypot, solid, unlit } from './art.js'
import { generator } from './north.js'
import { plain } from './quality.js'

// Castle parts: weathered stone, slate, timber and glass, and the towers,
// walls and gates made from them. Everything here has its own random stream,
// so changing a castle never moves the trees or rocks of the wider world.
export const chance = generator(40213)
const between = (a, b) => a + (b - a) * chance()
const choose = (list) => list[Math.floor(chance() * list.length)]

/** Paint a colour map and a height map together, then turn the heights into bumps. */
function surface(size, strength, draw) {
  const height = document.createElement('canvas')
  height.width = height.height = size
  const h = height.getContext('2d', { willReadFrequently: true })
  const map = paint(size, size, (c) => draw(c, h, size))
  if (plain) return { map }
  const from = new Uint32Array(h.getImageData(0, 0, size, size).data.buffer)
  const normalMap = paint(size, size, (c) => {
    const out = c.createImageData(size, size), { data } = out
    // Sizes are powers of two, so a mask wraps round the edges.
    const edge = size - 1
    const at = (x, y) => (from[(y & edge) * size + (x & edge)] & 255) / 255
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength
        const n = 127 / Math.sqrt(dx * dx + dy * dy + 1), i = 4 * (y * size + x)
        data[i] = 128 + dx * n
        data[i + 1] = 128 + dy * n
        data[i + 2] = 128 + n
        data[i + 3] = 255
      }
    c.putImageData(out, 0, 0)
  })
  normalMap.colorSpace = T.NoColorSpace
  return { map, normalMap }
}
const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`
function speckle(c, h, size, n, dark = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = chance() * size, y = chance() * size, r = between(0.4, 1.7)
    const pit = chance() < 0.55
    c.fillStyle = pit ? `rgba(28,24,30,${between(0.03, dark)})` : `rgba(255,250,238,${between(0.03, 0.15)})`
    c.fillRect(x, y, r * 1.6, r)
    if (pit && i % 3 === 0) { h.fillStyle = 'rgba(0,0,0,.2)'; h.fillRect(x, y, r, r) }
  }
}
// Uneven courses of squared blocks, each with its own tone and worn edges.
const ashlar = surface(512, 2.6, (c, h, size) => {
  c.fillStyle = '#8b847d'; c.fillRect(0, 0, size, size)
  h.fillStyle = grey(70); h.fillRect(0, 0, size, size)
  const rows = [0, 58, 126, 180, 250, 312, 384, 440, 512]
  for (let r = 0; r < 8; r++) {
    const y = rows[r], tall = rows[r + 1] - y
    const cuts = [], offset = (r % 2) * 46 + between(0, 26)
    for (let x = offset; x < offset + size - 40; x += between(66, 122)) cuts.push(x)
    cuts.push(offset + size)
    for (let k = 0; k < cuts.length - 1; k++) {
      const wide = cuts[k + 1] - cuts[k], tone = between(178, 236), warm = between(-5, 11), raise = between(165, 225)
      for (const wrap of [0, -size]) {
        const x = cuts[k] + wrap
        c.fillStyle = `rgb(${(tone + warm) | 0},${(tone + warm * 0.3) | 0},${(tone - warm) | 0})`
        c.beginPath(); c.roundRect(x + 2, y + 2, wide - 4, tall - 4, 6); c.fill()
        c.fillStyle = 'rgba(255,250,236,.2)'; c.fillRect(x + 6, y + 3, wide - 12, 3)
        c.fillStyle = 'rgba(30,24,34,.22)'; c.fillRect(x + 5, y + tall - 7, wide - 10, 4)
        h.fillStyle = grey(raise * 0.7); h.beginPath(); h.roundRect(x + 2, y + 2, wide - 4, tall - 4, 7); h.fill()
        h.fillStyle = grey(raise); h.beginPath(); h.roundRect(x + 5, y + 5, wide - 10, tall - 10, 7); h.fill()
      }
    }
  }
  // Rain streaks and lichen.
  for (let i = 0; i < 42; i++) {
    const x = chance() * size, y = chance() * size, long = between(40, 170)
    const g = c.createLinearGradient(0, y, 0, y + long)
    g.addColorStop(0, `rgba(44,40,46,${between(0.05, 0.17)})`); g.addColorStop(1, 'rgba(44,40,46,0)')
    c.fillStyle = g; c.fillRect(x, y, between(3, 15), long)
  }
  for (let i = 0; i < 90; i++) {
    c.fillStyle = choose(['rgba(112,122,82,.13)', 'rgba(196,176,122,.12)', 'rgba(72,78,70,.12)'])
    c.beginPath(); c.ellipse(chance() * size, chance() * size, between(3, 22), between(2, 12), chance() * 3, 0, 7); c.fill()
  }
  speckle(c, h, size, 15000)
})
const slates = surface(512, 2.2, (c, h, size) => {
  c.fillStyle = '#3c3b42'; c.fillRect(0, 0, size, size)
  h.fillStyle = grey(30); h.fillRect(0, 0, size, size)
  const tall = 32, wide = 32
  for (let r = 0; r < size / tall; r++)
    for (let k = -1; k < size / wide; k++) {
      const y = r * tall, x = (k + (r % 2) / 2) * wide
      const id = (k + size / wide) % (size / wide), tone = 142 + 78 * abs(sin(id * 12.9 + r * 78.2) * 43758.5 % 1)
      const g = h.createLinearGradient(0, y, 0, y + tall)
      g.addColorStop(0, grey(90)); g.addColorStop(1, grey(225))
      c.fillStyle = grey(tone); c.beginPath(); c.roundRect(x + 1, y, wide - 2, tall - 2, [0, 0, 7, 7]); c.fill()
      h.fillStyle = g; h.beginPath(); h.roundRect(x + 1, y, wide - 2, tall - 2, [0, 0, 7, 7]); h.fill()
      c.fillStyle = 'rgba(14,12,22,.34)'; c.fillRect(x + 1, y, wide - 2, 5)
      c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x + 4, y + tall - 6, wide - 8, 2)
    }
  speckle(c, h, size, 6500)
})
const boards = surface(512, 1.7, (c, h, size) => {
  c.fillStyle = '#8f8478'; c.fillRect(0, 0, size, size)
  h.fillStyle = grey(180); h.fillRect(0, 0, size, size)
  for (let x = 0; x < size; x += 64) {
    c.fillStyle = grey(between(150, 205)); c.fillRect(x, 0, 64, size)
    for (let i = 0; i < 24; i++) {
      const u = x + between(3, 61), phase = chance() * 6
      for (const [ctx, style] of [[c, `rgba(40,26,18,${between(0.06, 0.24)})`], [h, 'rgba(0,0,0,.24)']]) {
        ctx.strokeStyle = style; ctx.beginPath(); ctx.moveTo(u, 0)
        for (let y = 0; y <= size; y += 16) ctx.lineTo(u + 2.3 * sin((y / size) * 2 * pi + phase), y)
        ctx.stroke()
      }
    }
    c.fillStyle = 'rgba(20,12,10,.75)'; c.fillRect(x, 0, 3, size)
    h.fillStyle = grey(20); h.fillRect(x, 0, 4, size)
  }
  speckle(c, h, size, 4000)
})
const daub = surface(256, 1.2, (c, h, size) => {
  c.fillStyle = '#e4dccb'; c.fillRect(0, 0, size, size)
  h.fillStyle = grey(140); h.fillRect(0, 0, size, size)
  for (let i = 0; i < 520; i++) {
    const x = chance() * size, y = chance() * size, r = between(3, 20), light = chance() < 0.5
    for (const dx of [0, -size]) for (const dy of [0, -size]) {
      c.fillStyle = light ? 'rgba(255,250,236,.09)' : 'rgba(104,82,60,.065)'
      h.fillStyle = light ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)'
      for (const ctx of [c, h]) { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * 0.6, i, 0, 7); ctx.fill() }
    }
  }
  speckle(c, h, size, 2600, 0.1)
})
const straw = surface(256, 1.8, (c, h, size) => {
  c.fillStyle = '#b5a481'; c.fillRect(0, 0, size, size)
  h.fillStyle = grey(110); h.fillRect(0, 0, size, size)
  for (let i = 0; i < 5200; i++) {
    const x = chance() * size, y = chance() * size, long = between(12, 44), v = between(120, 235)
    c.strokeStyle = `rgba(${v | 0},${(v * 0.9) | 0},${(v * 0.68) | 0},.6)`
    h.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},.55)`
    for (const ctx of [c, h]) for (const dy of [0, -size]) {
      ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.lineTo(x + between(-3, 3), y + dy + long); ctx.stroke()
    }
  }
})

/**
 * Keep the pattern at its real size on every piece, however it is stretched.
 * `round` wraps it around towers and cones instead of laying it on flat faces.
 */
let kinds = 0
function fitted(textures, tile, round = false, bump = 1) {
  const material = new T.MeshLambertMaterial(plain ? { map: textures.map } : { ...textures, normalScale: new T.Vector2(bump, bump) })
  material.userData = { weld: true, fit: { tile, round } }
  const key = 'fitted' + kinds++
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader) => {
    const spread = round
      ? `vec2 fit = abs(normal.y) > .97 ? grown.xz : vec2(uv.x * max(3., floor(6.2832 * size.x / ${tile.toFixed(2)} + .5)) * ${tile.toFixed(2)}, grown.y * (abs(normal.y) > .2 ? 1.12 : 1.));`
      : `vec3 side = abs(normal);
         vec2 fit = side.y > .6 && side.y > side.x ? grown.xz : side.x > side.z ? grown.zy : grown.xy;`
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 shift = vec2(instanceMatrix[3].x + instanceMatrix[3].z, instanceMatrix[3].y);
      #else
        vec3 size = vec3(1.); vec2 shift = vec2(0.);
      #endif
      vec3 grown = position * size;
      ${spread}
      fit = (fit + ${round ? 'vec2(0., shift.y)' : 'shift'}) / ${tile.toFixed(2)};
      vMapUv = fit;
      ${plain ? '' : 'vNormalMapUv = fit;'}`)
  }
  return material
}
export const wall = fitted(ashlar, 3.3)
export const roundWall = fitted(ashlar, 3.3, true)
export const slate = fitted(slates, 3.4)
export const roundSlate = fitted(slates, 3.4, true)
export const oak = fitted(boards, 2.4)
export const plaster = fitted(daub, 3)
export const roundPlaster = fitted(daub, 3, true)
export const thatch = fitted(straw, 2, false, 1.5)
export const roundThatch = fitted(straw, 2, true, 1.5)

// Leaded lights: warm panes in a lattice of lead, brighter near the hearth.
export const leaded = new T.MeshBasicMaterial({ map: paint(128, 256, (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h * 0.7, 4, w / 2, h * 0.6, h * 0.62)
  g.addColorStop(0, '#ffe2a0'); g.addColorStop(0.45, '#f2a44c'); g.addColorStop(1, '#7c3d22')
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) {
    c.fillStyle = `rgba(${chance() < 0.5 ? '255,240,200' : '80,30,20'},${between(0, 0.2)})`
    c.beginPath(); c.moveTo(x * 16 + 8, y * 16); c.lineTo(x * 16 + 16, y * 16 + 8); c.lineTo(x * 16 + 8, y * 16 + 16); c.lineTo(x * 16, y * 16 + 8); c.fill()
  }
  c.strokeStyle = '#2a1d1c'; c.lineWidth = 2
  for (let i = -16; i < 32; i++) {
    c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + h, h); c.moveTo(i * 16, h); c.lineTo(i * 16 + h, 0); c.stroke()
  }
}), side: T.DoubleSide })
// Stained glass for the cathedral: tall coloured lights and a great rose.
const jewels = ['#a8283a', '#234f9c', '#d99a2b', '#2f7a58', '#6d3a8e', '#e8d9a0']
export const stained = new T.MeshBasicMaterial({ map: paint(128, 384, (c, w, h) => {
  c.fillStyle = '#1c1620'; c.fillRect(0, 0, w, h)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) {
    c.fillStyle = jewels[(x * 5 + y * 3 + (y >> 2)) % 6]
    c.globalAlpha = between(0.75, 1)
    c.fillRect(x * 21.4 + 1, y * 24 + 1, 19, 21)
  }
  c.globalAlpha = 1
  for (let i = 0; i < 4; i++) {
    const y = 48 + i * 96
    for (const [r, s] of [[34, '#1c1620'], [31, jewels[(i * 2) % 6]], [20, '#1c1620'], [17, '#f3dc9a']]) {
      c.fillStyle = s; c.beginPath(); c.arc(w / 2, y, r, 0, 7); c.fill()
    }
  }
}), side: T.DoubleSide })
export const rose = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, map: paint(512, 512, (c) => {
  c.clearRect(0, 0, 512, 512)
  c.translate(256, 256)
  const disc = (r, s, x = 0, y = 0) => { c.fillStyle = s; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
  disc(254, '#a49c94'); disc(232, '#1c1620')
  for (let i = 0; i < 16; i++) {
    c.save(); c.rotate((i * pi) / 8)
    c.fillStyle = jewels[i % 5]
    c.beginPath(); c.moveTo(-10, -82); c.lineTo(-29, -158); c.lineTo(29, -158); c.lineTo(10, -82); c.fill()
    disc(33, jewels[(i + 2) % 5], 0, -188); disc(17, '#f2d890', 0, -188)
    c.fillStyle = '#a49c94'; c.rotate(pi / 16); c.fillRect(-4, -232, 8, 160)
    c.restore()
  }
  disc(78, '#a49c94'); disc(68, '#1c1620')
  for (let i = 0; i < 8; i++) disc(18, jewels[i % 5], 44 * cos((i * pi) / 4), 44 * sin((i * pi) / 4))
  disc(24, '#f6e2a4')
}) })
for (const material of [leaded, stained, rose]) material.userData.weld = true

// House colours. Each device is plain and invented for this land.
const devices = [
  ['#7a1f2b', '#e2b659', (c) => { c.fillRect(-9, -46, 18, 92); c.beginPath(); c.arc(0, -52, 20, 0, 7); c.fill(); c.fillRect(0, 14, 26, 11); c.fillRect(0, 34, 20, 11) }], // key
  ['#1f3a5f', '#dfe5ea', (c) => { for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-50, -30 + i * 32); c.lineTo(0, -58 + i * 32); c.lineTo(50, -30 + i * 32); c.lineTo(50, -14 + i * 32); c.lineTo(0, -42 + i * 32); c.lineTo(-50, -14 + i * 32); c.fill() } }], // chevrons
  ['#24503a', '#e5cf8a', (c) => { c.fillRect(-34, -20, 68, 60); for (const x of [-34, -8, 18]) c.fillRect(x, -40, 16, 22); c.fillStyle = '#24503a'; c.fillRect(-9, 8, 18, 32) }], // tower
  ['#3c3a46', '#d9d3c4', (c) => { for (let i = 0; i < 8; i++) { c.rotate(pi / 4); c.beginPath(); c.moveTo(-8, 0); c.lineTo(0, i % 2 ? -36 : -60); c.lineTo(8, 0); c.fill() } }], // star
  ['#b0662a', '#fbe7bd', (c) => { c.beginPath(); c.moveTo(0, -56); c.bezierCurveTo(40, -10, 34, 46, 0, 46); c.bezierCurveTo(-34, 46, -40, -10, 0, -56); c.fill() }], // flame
  ['#4a2a5a', '#d8c069', (c) => { c.fillRect(-7, -58, 14, 116); c.fillRect(-42, -7, 84, 14); for (const [x, y] of [[-25, -34], [25, -34], [-25, 34], [25, 34]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill() } }], // cross and coins
]
const wind = { value: 0 }
export const stir = (time) => { wind.value = time }
const flags = devices.map(([field, metal, draw]) => {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: 0.5, map: paint(160, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h - 44); c.lineTo(w / 2, h); c.lineTo(0, h - 44); c.closePath()
    c.fillStyle = field; c.fill(); c.lineWidth = 12; c.strokeStyle = metal; c.stroke()
    c.save(); c.translate(w / 2, h * 0.42); c.fillStyle = metal; draw(c); c.restore()
    for (let i = 0; i < 1500; i++) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = i % 2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; c.fillRect(chance() * w, chance() * h, 2, 1) }
  }) })
  material.customProgramCacheKey = () => 'flag'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float loose = .5 - position.y;
      transformed.z += loose * .3 * sin(wind * 1.7 + position.y * 5. + position.x * 2. + instanceMatrix[3].x);`)
  }
  return material
})
const flagSheet = new T.PlaneGeometry(1, 1, 3, 8)

// Pointed arches. The window has a deep stone surround with a glass infill.
const lancetShape = (half, spring, target = new T.Shape()) => {
  const rise = half * 1.75
  target.moveTo(-half, 0)
  target.lineTo(half, 0)
  target.lineTo(half, spring)
  target.quadraticCurveTo(half, spring + rise * 0.62, 0, spring + rise)
  target.quadraticCurveTo(-half, spring + rise * 0.62, -half, spring)
  target.closePath()
  return target
}
const forms = new Map()
const form = (key, make) => forms.get(key) ?? forms.set(key, make()).get(key)
function lancetForms(ratio) {
  return form('lancet' + ratio, () => {
    const outer = lancetShape(0.68, ratio - 0.68), hole = lancetShape(0.5, ratio - 0.76, new T.Path())
    hole.curves.forEach((curve) => ['v1', 'v2', 'v0'].forEach((k) => curve[k] && (curve[k].y += 0.13)))
    outer.holes.push(hole)
    const frame = new T.ExtrudeGeometry(outer, { depth: 0.36, bevelEnabled: false, curveSegments: 5 })
    const pane = new T.ShapeGeometry(lancetShape(0.52, ratio - 0.72), 5)
    const at = pane.attributes.position, uv = pane.attributes.uv
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / 1.04 + 0.5, at.getY(i) / (ratio + 0.2))
    return { frame, pane }
  })
}
/** A wall with a pointed passage cut through it. Sizes are in metres. */
function archWall(width, height, opening, spring, depth) {
  return form(['arch', width, height, opening, spring, depth].join(), () => {
    const shape = new T.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, height], [-width / 2, height]].map(([x, y]) => new T.Vector2(x, y)))
    const half = opening / 2
    shape.holes.push(lancetShape(half, spring, new T.Path()))
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
    return g.translate(0, 0, -depth / 2)
  })
}
const prism = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.5, 0), new T.Vector2(0.5, 0), new T.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)
const pyramid = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(pi / 4).toNonIndexed()
pyramid.computeVertexNormals()

const iron = 0x2b272b, lead = 0x3d4048, gilt = 0xe0ac4c

/** Draws parts in a building's own frame: u to its left and right, v front to back. */
export class Site {
  constructor(b, x, y, z, turn = 0) {
    Object.assign(this, { b, x, y, z, turn, c: cos(turn), s: sin(turn) })
  }
  at(u, h, v) {
    return V(this.x + u * this.c + v * this.s, this.y + h, this.z + v * this.c - u * this.s)
  }
  piece(geometry, material, color, u, h, v, w, t, d, ry = 0, rx = 0, rz = 0) {
    const p = this.at(u, h, v)
    this.b.piece(geometry, material, color, p.x, p.y, p.z, w, t, d, rx, this.turn + ry, rz)
  }
  box(u, h, v, w, t, d, color, material = solid, ry = 0, rx = 0, rz = 0) {
    const p = this.at(u, h, v)
    this.b.box(p.x, p.y, p.z, w, t, d, color, material, this.turn + ry, rx, rz)
  }
  tube(u, h, v, top, bottom, tall, color, n = 12, material = solid) {
    const p = this.at(u, h, v)
    this.b.tube(p.x, p.y, p.z, top, bottom, tall, color, n, material)
  }
  ball(u, h, v, size, color, material = solid) {
    const p = this.at(u, h, v)
    this.b.ball(p.x, p.y, p.z, size, size, size, color, material)
  }
  beam(a, c, r, color) { this.b.beam(this.at(...a), this.at(...c), r, color) }
  glow(u, h, v, size, color = 0xff8d2e, opacity = 0.5) {
    const p = this.at(u, h, v)
    this.b.glow(p.x, p.y, p.z, size, color, opacity)
  }
  shadow(u, v, w, d) {
    const p = this.at(u, 0, v), across = abs(this.s) > 0.7
    this.b.shadow(p.x, p.y, p.z, across ? d : w, across ? w : d)
  }
  /** Solid ground plan. Buildings always stand square to the world. */
  block(u, v, w, d, h, building = true) {
    const p = this.at(u, 0, v), across = abs(this.s) > 0.7
    this.b.block(p.x, p.z, across ? d : w, across ? w : d, this.y + h, building)
  }

  window(u, h, v, w, ratio, stone, angle = 0, glass = leaded, bright = 0) {
    const { frame, pane } = lancetForms(ratio)
    this.piece(frame, wall, stone, u - 0.12 * sin(angle), h, v - 0.12 * cos(angle), w, w, 0.95, angle)
    this.piece(pane, glass, 0xffffff, u + 0.05 * sin(angle), h + 0.12 * w, v + 0.05 * cos(angle), w, w, 1, angle)
    this.box(u + 0.08 * sin(angle), h + (ratio * w) / 2, v + 0.08 * cos(angle), w * 0.07, ratio * w * 0.9, 0.06, lead, solid, angle)
    if (bright) this.glow(u + 0.4 * sin(angle), h + ratio * w * 0.45, v + 0.4 * cos(angle), w * 2.6, 0xff9a38, bright)
  }
  slit(u, h, v, angle = 0) {
    this.box(u, h, v, 0.5, 1.9, 0.12, 0xb9b3ab, wall, angle)
    this.box(u + 0.04 * sin(angle), h, v + 0.04 * cos(angle), 0.16, 1.55, 0.12, 0x120f14, solid, angle)
    this.box(u + 0.04 * sin(angle), h + 0.1, v + 0.04 * cos(angle), 0.44, 0.15, 0.12, 0x120f14, solid, angle)
  }
  banner(u, h, v, w, tall, house, angle = 0) {
    this.box(u, h + 0.05, v, w * 1.16, 0.09, 0.09, iron, solid, angle)
    this.piece(flagSheet, flags[house % flags.length], 0xffffff, u + 0.24 * sin(angle), h - tall / 2, v + 0.24 * cos(angle), w, tall, 1, angle)
  }
  pennant(u, h, v, house, tall = 3) {
    this.tube(u, h + tall / 2, v, 0.035, 0.07, tall, iron, 6)
    this.ball(u, h + tall + 0.08, v, 0.22, gilt)
    this.piece(flagSheet, flags[house % flags.length], 0xffffff, u + 0.85, h + tall - 0.62, v, 1.05, 1.6, 1, 0, 0, pi / 2)
  }
  torch(u, h, v, angle = 0) {
    const du = 0.42 * sin(angle), dv = 0.42 * cos(angle)
    this.beam([u, h - 0.42, v], [u + du, h, v + dv], 0.045, iron)
    this.tube(u + du, h + 0.05, v + dv, 0.17, 0.09, 0.34, iron, 8)
    this.tube(u + du, h + 0.42, v + dv, 0.01, 0.15, 0.52, 0xffa53c, 7, unlit)
    this.tube(u + du, h + 0.33, v + dv, 0.01, 0.08, 0.32, 0xfff0b4, 6, unlit)
    this.glow(u + du, h + 0.4, v + dv, 3.4, 0xff7a22, 0.72)
  }

  /** Battlements along a straight line. `out` is the side the defenders face. */
  merlons(u0, v0, u1, v1, h, stone, out = 1) {
    const du = u1 - u0, dv = v1 - v0, long = hypot(du, dv), angle = Math.atan2(-dv, du)
    const n = max(1, Math.round((long - 0.9) / 1.75)), step = (long - 0.9) / n
    this.box((u0 + u1) / 2, h + 0.3, (v0 + v1) / 2, long, 0.6, 0.42, stone, wall, angle)
    for (let i = 0; i <= n; i++) {
      const t = (0.45 + i * step) / long, u = u0 + du * t, v = v0 + dv * t
      this.box(u, h + 1.02, v, 0.92, 0.86, 0.42, stone, wall, angle)
      this.box(u, h + 1.5, v, 1.04, 0.14, 0.56, 0xd4cec4, wall, angle)
    }
    if (out) {
      const nu = (dv / long) * out, nv = (-du / long) * out
      this.box((u0 + u1) / 2 + nu * 0.1, h - 0.08, (v0 + v1) / 2 + nv * 0.1, long, 0.24, 0.62, 0xc9c2b7, wall, angle)
      for (let i = 0; i <= n * 1.6; i++) {
        const t = (0.4 + (i * (long - 0.8)) / (n * 1.6)) / long
        this.box(u0 + du * t + nu * 0.12, h - 0.42, v0 + dv * t + nv * 0.12, 0.3, 0.46, 0.5, stone, wall, angle)
      }
    }
  }

  /** A curtain wall with a sloping foot, buttresses and a walk behind the battlements. */
  curtain(u0, v0, u1, v1, h, stone, { out = 1, thick = 1.5, deep = 3, slits = true } = {}) {
    const du = u1 - u0, dv = v1 - v0, long = hypot(du, dv), angle = Math.atan2(-dv, du)
    if (long < 0.8) return
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2, nu = (dv / long) * out, nv = (-du / long) * out
    this.box(u, (h - deep) / 2, v, long, h + deep, thick, stone, wall, angle)
    this.box(u, 0.3 - deep / 2, v, long, 1.3 + deep, thick + 0.7, stone, wall, angle)
    this.box(u, 1.0, v, long, 0.2, thick + 0.86, 0xcbc4b8, wall, angle)
    this.box(u, h * 0.7, v, long, 0.16, thick + 0.18, 0xcbc4b8, wall, angle)
    const edge = thick / 2 - 0.1
    this.merlons(u0 + nu * edge, v0 + nv * edge, u1 + nu * edge, v1 + nv * edge, h, stone, out)
    this.box(u - nu * edge, h + 0.22, v - nv * edge, long, 0.44, 0.26, stone, wall, angle)
    const bays = Math.floor(long / 6.5)
    for (let i = 0; i < bays; i++) {
      const t = (i + 0.5) / bays, pu = u0 + du * t, pv = v0 + dv * t, off = thick / 2
      if (slits) this.slit(pu + nu * off, h * 0.52, pv + nv * off, Math.atan2(nu, nv))
      if (i) {
        const k = i / bays, bu = u0 + du * k + nu * off, bv = v0 + dv * k + nv * off
        this.box(bu, h * 0.36 - deep / 2, bv, 1.1, h * 0.72 + deep, 1.3, stone, wall, angle)
        this.box(bu, h * 0.72 + 0.1, bv, 1.16, 0.24, 1.36, 0xcbc4b8, wall, angle)
      }
    }
    if (abs(du) < 0.1 || abs(dv) < 0.1) this.block(u, v, abs(du) + thick, abs(dv) + thick, h + 1)
    else for (let i = 0, n = Math.ceil(long / 1.1); i <= n; i++) this.block(u0 + (du * i) / n, v0 + (dv * i) / n, thick, thick, h + 1)
  }

  /** A round tower: open battlements, or a steep slate cone rising inside them. */
  tower(u, v, r, h, { stone = 0xffffff, roof = null, house = 0, deep = 3, solid: hard = true, windows = 3, flag = true, lit = 0.35 } = {}) {
    const n = r > 2.4 ? 20 : 16
    this.tube(u, (h - deep) / 2, v, r * 0.96, r, h + deep, stone, n, roundWall)
    this.tube(u, 0.7 - deep / 2, v, r * 1.02, r * 1.22, 1.9 + deep, stone, n, roundWall)
    for (const k of [1.7, h * 0.42, h * 0.72]) this.tube(u, k, v, r * 1.03, r * 1.03, 0.2, 0xcbc4b8, n, roundWall)
    const rim = r + 0.36, corbels = Math.round(r * 7)
    for (let i = 0; i < corbels; i++) {
      const a = (i * 2 * pi) / corbels
      this.box(u + sin(a) * (r + 0.12), h - 0.55, v + cos(a) * (r + 0.12), 0.3, 0.62, 0.55, stone, wall, a)
    }
    this.tube(u, h - 0.06, v, rim, rim, 0.38, 0xcbc4b8, n, roundWall)
    this.tube(u, h + 0.42, v, rim, rim, 0.6, stone, n, roundWall)
    const teeth = max(7, Math.round((rim * 2 * pi) / 1.75))
    for (let i = 0; i < teeth; i++) {
      const a = (i * 2 * pi) / teeth
      this.box(u + sin(a) * (rim - 0.2), h + 1.12, v + cos(a) * (rim - 0.2), 0.95, 0.84, 0.42, stone, wall, a)
      this.box(u + sin(a) * (rim - 0.2), h + 1.6, v + cos(a) * (rim - 0.2), 1.04, 0.14, 0.54, 0xd4cec4, wall, a)
    }
    for (let j = 0; j < windows; j++) {
      const level = h * (0.26 + (0.56 * j) / max(1, windows - 1 || 1)), count = r > 2.6 ? 6 : 4
      for (let i = 0; i < count; i++) {
        const a = ((i + (j % 2) / 2) * 2 * pi) / count + 0.2, d = r * 0.97
        if (j === 0) this.slit(u + sin(a) * d, level, v + cos(a) * d, a)
        else this.window(u + sin(a) * d, level, v + cos(a) * d, 0.62, 2.6, stone, a, leaded, i % 2 ? 0 : lit)
      }
    }
    if (roof !== null) {
      const cone = r * 2.7
      this.tube(u, h + 1.2, v, r * 0.84, r * 0.86, 1.9, stone, n, roundWall)
      this.tube(u, h + 2.1 + cone / 2, v, r * 0.01, r * 0.99, cone, roof, n, roundSlate)
      this.tube(u, h + 2.06, v, r * 1.0, r * 0.9, 0.16, 0x4a3428, n)
      this.tube(u, h + 2.1 + cone, v, 0.06, 0.16, 0.9, lead, 8)
      if (flag) this.pennant(u, h + 2.3 + cone, v, house, 2.2)
      else this.ball(u, h + 2.6 + cone, v, 0.36, gilt)
    } else if (flag) this.pennant(u, h + 0.7, v, house, 4)
    if (hard) this.block(u, v, r * 1.92, r * 1.92, h + 1.6)
  }

  /** A square tower with corner buttresses. */
  square(u, v, w, h, { stone = 0xffffff, roof = null, house = 0, deep = 3, solid: hard = true, spire = 1.15, windows = 3, flag = true, glass = leaded, from = 0 } = {}) {
    const half = w / 2
    this.box(u, (h + from - (from ? 0 : deep)) / 2, v, w, h - from + (from ? 0 : deep), w, stone, wall)
    if (!from) this.box(u, 0.4 - deep / 2, v, w + 0.8, 1.7 + deep, w + 0.8, stone, wall)
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const low = from || -deep
      this.box(u + s * half, (h * 0.86 + low) / 2, v + t * half, w * 0.2, h * 0.86 - low, w * 0.2, stone, wall)
      this.piece(pyramid, wall, 0xd0c9be, u + s * half, h * 0.86 + 0.35, v + t * half, w * 0.2, 0.7, w * 0.2)
    }
    for (const k of [0.36, 0.66]) if (h * k > from + 1) this.box(u, h * k, v, w + 0.24, 0.2, w + 0.24, 0xcbc4b8, wall)
    this.box(u, h - 0.1, v, w + 0.62, 0.36, w + 0.62, 0xcbc4b8, wall)
    const e = half + 0.12
    this.merlons(u - e, v + e, u + e, v + e, h, stone, -1)
    this.merlons(u + e, v - e, u - e, v - e, h, stone, -1)
    this.merlons(u + e, v + e, u + e, v - e, h, stone, -1)
    this.merlons(u - e, v - e, u - e, v + e, h, stone, -1)
    for (let j = 0; j < windows; j++) {
      const y = max(from + 1, h * (0.14 + (0.6 * j) / max(1, windows - 1 || 1)))
      for (let i = 0; i < 4; i++) {
        const a = (i * pi) / 2, size = min(1.15, w * 0.2)
        if (w > 5) for (const k of [-1, 1]) this.window(u + sin(a) * half + cos(a) * k * w * 0.2, y, v + cos(a) * half - sin(a) * k * w * 0.2, size, 2.6, stone, a, glass, i ? 0 : 0.3)
        else this.window(u + sin(a) * half, y, v + cos(a) * half, size, 2.6, stone, a, glass, i ? 0 : 0.3)
      }
    }
    if (roof !== null) {
      const tall = w * spire
      this.piece(pyramid, slate, roof, u, h + 0.3 + tall / 2, v, w * 0.98, tall, w * 0.98)
      this.tube(u, h + tall + 0.6, v, 0.05, 0.14, 1.2, lead, 8)
      if (flag) this.pennant(u, h + tall + 0.6, v, house, 2.2)
      else this.ball(u, h + tall + 1.3, v, 0.4, gilt)
    } else if (flag) this.pennant(u, h + 0.2, v, house, 4)
    if (hard) this.block(u, v, w + 0.6, w + 0.6, h + 1.6)
  }

  /** A steep slate roof with a ridge along v (or along u when `across`). */
  gable(u, h, v, w, d, rise, color, { across = false, stone = 0xffffff, over = 0.7, cover = slate, end = wall } = {}) {
    const a = across ? pi / 2 : 0
    this.piece(prism, end, stone, u, h, v, w, rise, d, a)
    const slope = Math.atan2(rise, w / 2), long = hypot(rise, w / 2) + over
    for (const s of [-1, 1]) {
      const out = s * (w / 4 + (over / 2) * cos(slope)), y = h + rise / 2 - (over / 2) * sin(slope) + 0.13
      this.box(u + (across ? 0 : out), y, v - (across ? out : 0), long, 0.26, d + over * 1.6, color, cover, a, 0, -s * slope)
    }
    this.box(u, h + rise + 0.2, v, 0.34, 0.3, d + over * 1.6, 0x55565e, solid, a)
  }

  /** An arched oak door in a moulded stone porch, with a light on each side. */
  door(u, v, stone, { w = 2.3, angle = 0, lights = true, porch = 0 } = {}) {
    // A porch carries the doorway clear of a sloping foot.
    if (porch) this.box(u - (porch / 2) * sin(angle), 1.75, v - (porch / 2) * cos(angle), w * 1.5, 3.7, porch + 0.1, stone, wall, angle)
    const out = (d) => [u + d * sin(angle), v + d * cos(angle)], [du, dv] = out(0.02), scale = w / 1.36
    const { frame, pane } = lancetForms(1.6)
    this.piece(frame, wall, stone, du, 0, dv, scale * 1.35, scale * 1.22, 1.9, angle)
    const [pu, pv] = out(0.16)
    this.piece(pane, oak, 0x7a4a2c, pu, 0.12, pv, scale * 1.38, scale * 1.24, 1, angle)
    const side = (k, d) => [u + k * cos(angle) + d * sin(angle), v - k * sin(angle) + d * cos(angle)]
    for (const y of [0.55, 1.35, 2.05]) this.box(...[side(0, 0.2)].flatMap(([a, c]) => [a, y, c]), w * 0.94, 0.12, 0.06, iron, solid, angle)
    this.box(...[side(0, 0.22)].flatMap(([a, c]) => [a, 1.25, c]), 0.05, 2.5, 0.06, iron, solid, angle)
    for (const k of [-1, 1]) {
      const [a, c] = side(k * 0.2, 0.28)
      this.ball(a, 1.15, c, 0.14, iron)
      if (lights) { const [e, f] = side(k * w * 0.86, 0.1); this.torch(e, 2.25, f, angle) }
    }
    const [su, sv] = out(0.75)
    this.box(su, 0.07, sv, w * 1.6, 0.18, 1.5, 0xb8b1a6, wall, angle)
  }

  /** Twin drum towers either side of a deep pointed passage. Horses fit through. */
  gatehouse(u, v, { opening = 5, h = 9, r = 2.4, stone = 0xffffff, roof = null, house = 0, deep = 3, depth = 4.4, flag = true } = {}) {
    const width = opening + 2.4, spring = opening * 0.52
    const top = spring + opening * 0.875
    h = max(h, top + 2.4)
    this.piece(archWall(width, h - 0.4, opening, spring, depth), wall, stone, u, 0, v, 1, 1, 1)
    for (const s of [-1, 1]) {
      this.tower(u + s * (opening / 2 + r + 0.15), v, r, h + 2.4, { stone, roof, house, deep, flag, windows: 2, solid: false })
      this.block(u + s * (opening / 2 + r + 0.1), v, r * 2.1, max(depth, r * 1.92), h + 4)
      this.box(u + s * (opening / 2 + 0.6), -deep / 2, v, 1.2, deep + 0.2, depth, stone, wall)
      this.torch(u + s * (opening / 2 + 0.55), 3.1, v + depth / 2, 0)
      this.torch(u + s * (opening / 2 + 0.55), 3.1, v - depth / 2, pi)
      // Oak doors stand folded back against the passage walls.
      this.box(u + s * (opening / 2 - 0.09), spring * 0.58, v + 0.3, 0.14, spring * 1.16, 2.1, 0x6b4229, oak)
      for (const y of [0.5, 1.5, 2.4]) this.box(u + s * (opening / 2 - 0.17), y, v + 0.3, 0.05, 0.13, 2, iron)
    }
    for (const t of [-1, 1]) this.merlons(u - width / 2, v + (t * depth) / 2, u + width / 2, v + (t * depth) / 2, h - 0.2, stone, t > 0 ? -1 : 1)
    this.box(u, h - 0.3, v, width, 0.3, depth, stone, wall)
    // The raised portcullis hangs in the head of the arch.
    const low = spring + opening * 0.12
    for (let i = -4; i <= 4; i++) {
      const x = (i * opening) / 10, high = spring + opening * 0.875 * (1 - (abs(i) / 5) ** 1.5)
      if (high <= low + 0.2) continue
      this.box(u + x, (low + high) / 2, v - depth * 0.3, 0.09, high - low, 0.09, iron)
      this.tube(u + x, low - 0.12, v - depth * 0.3, 0.075, 0.01, 0.26, iron, 5)
    }
    for (const y of [0.24, 0.42]) this.box(u, spring + opening * y, v - depth * 0.3, opening * (0.93 - y * 0.42), 0.08, 0.1, iron)
    this.banner(u, h - 0.7, v + depth / 2 + 0.12, 1.3, 2, house)
    this.banner(u, h - 0.7, v - depth / 2 - 0.12, 1.3, 2, house, pi)
  }

  /** One plain arch of an open arcade, with a buttress on either side. */
  arch(u, v, { opening = 4.6, h = 6, stone = 0xffffff, depth = 1 } = {}) {
    const width = opening + 2
    this.piece(archWall(width, h, opening, opening * 0.52, depth), wall, stone, u, 0, v, 1, 1, 1)
    this.box(u, h + 0.1, v, width + 0.3, 0.26, depth + 0.35, 0xd4cec4, wall)
    for (const s of [-1, 1]) {
      this.box(u + s * (width / 2), h * 0.4, v, 0.8, h * 0.8, depth + 0.5, stone, wall)
      this.piece(pyramid, wall, 0xd4cec4, u + s * (width / 2), h * 0.8 + 0.4, v, 0.8, 0.8, depth + 0.5)
      this.block(u + s * (opening / 2 + 0.7), v, 1.4, depth + 0.3, h)
    }
  }

  /** The great hall: buttressed walls, tall windows and a steep roof. */
  hall(u, v, w, d, h, { stone = 0xffffff, roof = 0x5d6b7c, across = false, glass = leaded, deep = 3, house = 0, front = true, entry = front ? 1 : 0, solid: hard = true } = {}) {
    this.box(u, (h - deep) / 2, v, w, h + deep, d, stone, wall)
    this.box(u, 0.35 - deep / 2, v, w + 0.8, 1.5 + deep, d + 0.8, stone, wall)
    this.box(u, h - 0.05, v, w + 0.5, 0.34, d + 0.5, 0xcbc4b8, wall)
    const rise = (across ? d : w) * 0.62
    this.gable(u, h, v, across ? d : w, across ? w : d, rise, roof, { across, stone })
    const row = (n, long, place) => {
      for (let i = 0; i < n; i++) {
        const k = ((i + 0.5) / n - 0.5) * long
        place(k)
        if (i) place(((i / n) - 0.5) * long, true)
      }
    }
    for (const s of [-1, 1]) {
      row(max(1, Math.round(d / 3.4)), d, (k, post) => {
        if (post) {
          this.box(u + s * (w / 2 + 0.35), h * 0.4 - deep / 2, v + k, 1, h * 0.8 + deep, 0.8, stone, wall)
          this.box(u + s * (w / 2 + 0.3), h * 0.8 + 0.12, v + k, 1, 0.26, 0.9, 0xcbc4b8, wall, 0, 0, -s * 0.4)
        } else this.window(u + (s * w) / 2, h * 0.36, v + k, min(1.2, h * 0.16), 2.8, stone, (s * pi) / 2, glass, 0.22)
      })
      row(max(1, Math.round(w / 3.6)), w, (k, post) => {
        if (s === entry && abs(k) < 2) return
        if (post) this.box(u + k, h * 0.4 - deep / 2, v + s * (d / 2 + 0.3), 0.8, h * 0.8 + deep, 0.9, stone, wall)
        else this.window(u + k, h * 0.36, v + (s * d) / 2, min(1.2, h * 0.16), 2.8, stone, s > 0 ? 0 : pi, glass, 0.22)
      })
      for (const t of [-1, 1]) this.box(u + (s * w) / 2, (h + 0.8 - deep) / 2, v + (t * d) / 2, 1, h + deep + 0.8, 1, stone, wall)
    }
    if (front) this.door(u, v + d / 2 + 0.5, 0xd4cdc2, { porch: 0.6 })
    if (hard) this.block(u, v, w + 1, d + 1, h + rise * 0.6)
    return rise
  }

  /** Tumbled blocks from a broken wall. */
  rubble(u, v, reach, n, stone) {
    for (let i = 0; i < n; i++) {
      const a = chance() * 2 * pi, d = reach * Math.sqrt(chance()), size = between(0.35, 1.25)
      this.box(u + d * sin(a), size * 0.24, v + d * cos(a), size * 1.5, size, size, stone, wall, chance() * 3, between(-0.5, 0.5), between(-0.5, 0.5))
    }
  }
  /** A round tower with its crown gone and one side fallen away. */
  brokenTower(u, v, r, h, stone, deep = 3) {
    const n = 18
    this.tube(u, (h * 0.62 - deep) / 2, v, r * 0.97, r, h * 0.62 + deep, stone, n, roundWall)
    this.tube(u, 0.7 - deep / 2, v, r * 1.02, r * 1.24, 1.9 + deep, stone, n, roundWall)
    this.tube(u, h * 0.4, v, r * 1.03, r * 1.03, 0.22, 0xb9b2a7, n, roundWall)
    this.tube(u, h * 0.62, v, r * 0.72, r * 0.72, 0.1, 0x17131a, n)
    const fall = chance() * 2 * pi, parts = Math.round(r * 6)
    for (let i = 0; i < parts; i++) {
      const a = (i * 2 * pi) / parts, high = h * (0.1 + 0.36 * (0.5 + 0.5 * cos(a - fall)) ** 1.3) * between(0.8, 1.12)
      this.box(u + sin(a) * r * 0.85, h * 0.62 + high / 2 - 0.2, v + cos(a) * r * 0.85, (2 * pi * r) / parts + 0.12, high + 0.4, r * 0.24, stone, wall, a)
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; this.slit(u + sin(a) * r * 0.98, h * 0.3, v + cos(a) * r * 0.98, a) }
    this.rubble(u - sin(fall) * r * 1.3, v - cos(fall) * r * 1.3, r * 0.9, 9, stone)
    this.block(u, v, r * 1.92, r * 1.92, h)
  }
}
export { between, choose }
