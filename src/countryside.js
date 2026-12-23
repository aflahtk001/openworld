import * as T from 'three'
import { basinAt } from './headwaters.js'
import {
  V,
  Builder,
  abs,
  cos,
  sin,
  pi,
  hypot,
  rand,
  pick,
  timber,
  brick,
  panes,
  solid,
  unlit,
  pool,
} from './art.js'
import { pine, lantern, post } from './scenery.js'
import { archway } from './castles.js'
import { oak, plaster, roundPlaster, roundSlate, roundThatch, roundWall, slate, thatch, wall as stonework } from './stonework.js'
import { tuft } from './details.js'
import { terrainHeight, settlements, cottages, camps, roadDistance, summit, winter } from './terrain.js'
import { islands } from './land.js'
import { bounds, valley } from './bounds.js'
import { castles, lodges, trails, shelter, outposts, trailheads, caveMouth } from './frontier.js'
import { generator, heath, noise, woodland, snowWoods } from './north.js'

const bark = 0x522f2c,
  cream = 0xffdd9b,
  amber = 0xffad43
const gable = new T.ExtrudeGeometry(
  new T.Shape([new T.Vector2(-0.5, 0), new T.Vector2(0.5, 0), new T.Vector2(0, 0.5)]),
  { depth: 1, bevelEnabled: false },
)
function windowFrame(b, x, y, z, angle) {
  const dx = sin(angle),
    dz = cos(angle)
  b.box(x, y, z, 1.58, 1.63, 0.21, bark, solid, angle)
  b.box(x + dx * 0.12, y, z + dz * 0.12, 1.32, 1.42, 0.08, cream, panes, angle)
  b.box(x + dx * 0.1, y - 0.86, z + dz * 0.1, 1.84, 0.14, 0.53, 0x995832, timber, angle)
  b.glow(x, y, z, 2.8, 0xff9025, 0.33)
}
function entrance(b, x, y, z) {
  b.box(x, y + 1.26, z, 1.85, 2.53, 0.4, 0x352738)
  b.box(x, y + 1.17, z + 0.22, 1.49, 2.33, 0.11, 0xba6332, timber)
  b.box(x, y + 1.71, z + 0.29, 0.9, 0.89, 0.09, cream, panes)
  b.ball(x + 0.5, y + 1.06, z + 0.32, 0.14, 0.14, 0.16, amber)
  b.box(x, y + 0.09, z + 0.5, 2.68, 0.2, 1.2, 0xcfc4b4, stonework)
  lantern(b, x - 1.23, y + 2.12, z + 0.5, 0.74)
}
function homestead(b, x, y, z, style) {
  const w = style === 2 ? 10 : 8,
    d = style === 2 ? 7 : 6
  const h = style === 0 ? 5.95 : 3.64
  const wall = [0xf0dfc2, 0xa57f5c, 0xf2ddb4][style]
  const roof = [0x62717e, 0xc2a060, 0xa8553c][style]
  b.block(x, z, w + 0.14, d + 0.53, y + h + 3, true)
  b.shadow(x, y, z, w + 5, d + 5)
  b.box(x, y + 0.09, z, w + 0.49, 0.76, d + 0.44, 0xcfc4b4, stonework)
  b.box(x, y + h / 2, z, w, h, d, wall, style === 1 ? oak : plaster)
  b.piece(gable, style === 1 ? oak : plaster, wall, x, y + h, z - d / 2, w, w, d)
  for (const level of [0.39, 3.15, h]) b.box(x, y + level, z, w + 0.26, 0.19, d + 0.22, bark)
  if (style === 1)
    for (let j = 0; j < 9; j++) b.box(x, y + j * 0.37 + 0.39, z, w + 0.14, 0.059, d + 0.15, 0x724835)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1])
      b.box(x + s * (w / 2 - 0.09), y + h / 2, z + t * (d / 2 - 0.04), 0.28, h, 0.31, bark)
    const tilt = (-s * pi) / 4
    const center = x + s * (w / 4 + 0.1)
    b.box(center, y + h + w / 4 - 0.055, z, w * 0.707 + 1.38, 0.36, d + 1.51, roof, style === 1 ? thatch : slate, 0, 0, tilt)
    for (const dz of [-1, 1]) {
      b.box(
        center,
        y + h + w / 4 - 0.15,
        z + dz * (d / 2 + 0.81),
        w * 0.707 + 1.49,
        0.42,
        0.18,
        bark,
        oak,
        0,
        0,
        tilt,
      )
      windowFrame(b, x + s * w * 0.32, y + 1.86, z + (dz * d) / 2, dz === 1 ? 0 : pi)
      windowFrame(b, x + (s * w) / 2, y + 1.86, z + dz * 1.47, (s * pi) / 2)
      if (!style) {
        windowFrame(b, x + s * w * 0.32, y + 4.52, z + (dz * d) / 2, dz === 1 ? 0 : pi)
        b.box(x + s * 1.32, y + h / 2, z + (dz * d) / 2, 0.17, h, 0.23, bark)
        b.box(x + s * w * 0.33, y + h + 0.77, z + (dz * d) / 2, 0.18, 1.47, 0.2, bark)
      }
    }
    windowFrame(b, x, y + h + 1.42, z + (s * d) / 2, s > 0 ? 0 : pi)
  }
  b.box(x + w * 0.27, y + h + w * 0.25, z - 1.27, 1.1, w * 0.59, 1.17, 0xc9b09c, stonework)
  b.box(x + w * 0.27, y + h + w * 0.54, z - 1.27, 1.36, 0.33, 1.45, bark)
  b.box(x, y + h + w * 0.5 + 0.19, z, 0.35, 0.32, d + 1.81, bark)
  entrance(b, x, y, z + d / 2)
  if (style === 1) {
    b.box(x, y + 3.09, z + d / 2 + 0.84, w + 0.42, 0.17, 1.84, roof, thatch, 0, 0.14)
    for (const s of [-1, 1]) b.box(x + s * 3.72, y + 1.52, z + d / 2 + 1.6, 0.16, 3.04, 0.16, bark)
  }
}
function roundhouse(b, x, y, z) {
  b.shadow(x, y, z, 13, 13)
  b.block(x, z, 6.55, 6.55, y + 6, true)
  b.tube(x, y + 1.78, z, 3.74, 4, 3.58, 0xf2dcb2, 18, roundPlaster)
  b.tube(x, y + 0.24, z, 4.04, 4.15, 0.55, 0xcfc4b4, 18, roundWall)
  for (let j = 0; j < 6; j++) {
    const r = 5.19 - j * 0.69
    b.tube(x, y + 3.58 + j * 0.56, z, r - 1.05, r, 0.81, j % 2 ? 0xc9a566 : 0xd8b678, 20, roundThatch)
  }
  b.tube(x, y + 6.89, z, 0.06, 1.51, 1.01, 0x86532f, 20)
  b.ball(x, y + 7.36, z, 0.32, 0.54, 0.32, amber)
  for (let j = 1; j < 8; j++) {
    const a = (j * pi) / 4
    windowFrame(b, x + sin(a) * 3.9, y + 1.91, z + cos(a) * 3.9, a)
  }
  entrance(b, x, y, z + 3.94)
}

function windmill(b, updates, x, y, z) {
  b.tube(x, y + 6.85, z, 2.81, 4.4, 13.72, 0xe8d8c0, 20, roundWall)
  b.block(x, z, 8, 8, y + 15, true)
  b.tube(x, y + 15.28, z, 0.14, 3.76, 3.9, 0x9a4e3c, 20, roundSlate)
  b.tube(x, y + 13.24, z, 3.62, 3.64, 0.41, bark, 20)
  b.tube(x, y + 5.81, z, 4.27, 4.27, 0.38, 0x714132, 20)
  entrance(b, x, y, z + 4.23)
  for (let j = 0; j < 8; j++) {
    const angle = (j * pi) / 4
    windowFrame(b, x + sin(angle) * 3.4, y + 8.5, z + cos(angle) * 3.4, angle)
  }
  const rotor = new T.Group()
  b.group.add(rotor)
  rotor.position.set(x, y + 11, z + 4.68)
  const blades = new Builder(rotor)
  blades.ball(0, 0, 0, 1.65, 1.65, 1.65, bark)
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2
    const arm = (u, v, h, w, color) =>
      blades.box(u * cos(a) - v * sin(a), u * sin(a) + v * cos(a), 0, w, h, 0.22, color, solid, 0, 0, a)
    arm(0, 4.6, 9.25, 0.25, bark)
    arm(1.04, 6.02, 6.26, 1.84, 0xffebc9)
    arm(1.95, 6.02, 6.54, 0.11, bark)
    for (let j = 0; j <= 6; j++)
      blades.box(
        cos(a) - sin(a) * (3 + j),
        sin(a) + cos(a) * (3 + j),
        0.14,
        2.22,
        0.089,
        0.11,
        bark,
        solid,
        0,
        0,
        a,
      )
  }
  blades.finish()
  updates.push((t) => (rotor.rotation.z = -t * 0.26))
}
function cart(b, x, y, z) {
  b.box(x, y + 0.76, z, 2.65, 0.24, 1.6, 0xbd8243, timber)
  for (const s of [-1, 1]) {
    b.box(x, y + 1.04, z + s * 0.76, 2.74, 0.52, 0.09, 0xa86634, timber)
    b.box(x + s * 1.48, y + 0.81, z, 0.12, 0.12, 1.67, bark)
    const wheelZ = z + s * 0.956
    for (let k = 0; k < 10; k++) {
      const a = (k * pi) / 5
      const pt = (t) => V(x + 0.68 * cos(t), y + 0.7 + 0.68 * sin(t), wheelZ)
      b.beam(pt(a), pt(a + pi / 5), 0.078, bark)
      b.beam(V(x, y + 0.7, wheelZ), pt(a), 0.037, 0xb67636)
    }
    b.box(x + 2.52, y + 0.66, z + s * 0.56, 2.53, 0.13, 0.12, bark)
  }
  for (let i = 0; i < 12; i++)
    b.ball(
      x + ((i % 4) - 1.5) * 0.55,
      y + 1.25,
      z + (Math.floor(i / 4) - 1) * 0.45,
      0.62,
      0.59,
      0.6,
      0xf47d18,
    )
  b.block(x, z, 2.8, 2, 1.7 + y)
}
function well(b, x, y, z) {
  b.tube(x, y + 0.5, z, 1.45, 1.45, 1, 0xd0c5b5, 14, roundWall)
  b.tube(x, y + 1, z, 1.21, 1.21, 0.035, 0x134859, 14)
  for (const s of [-1, 1]) {
    b.box(x + s * 1.24, y + 2, z, 0.18, 2.91, 0.18, bark)
    b.box(x + s * 0.86, y + 3.5, z, 2.17, 0.1, 2.91, 0x765144, timber, 0, 0, -s * 0.49)
  }
  b.beam(V(x - 1.44, y + 2.24, z), V(x + 1.44, y + 2.24, z), 0.106, bark)
  b.tube(x, y + 1.77, z, 0.024, 0.024, 0.94, bark)
  b.tube(x, y + 1.4, z, 0.31, 0.226, 0.44, 0xb86d40)
  b.block(x, z, 2.78, 2.78, y + 3.8)
}
function field(b, x, z) {
  for (let row = -5; row <= 5; row++) {
    for (let j = 0; j < 15; j++) {
      const px = x + row * 1.19,
        pz = z + j * 0.91
      const h = terrainHeight(px, pz)
      b.rock(px, h + 0.23, pz, 1.24, 0.7, 1.3, 0x719349)
      if (j % 2 === 0) b.ball(px, h + 0.56, pz, 0.65, 0.55, 0.65, pick([0xf09619, 0xc15f18, 0xef8123]))
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j <= 5; j++) {
      const px = x + s * 7.24,
        pz = z + j * 2.6,
        ground = terrainHeight(px, pz)
      b.box(px, ground + 0.48, pz, 0.19, 1.32, 0.19, bark)
      if (j < 5)
        for (const dy of [0.35, 0.9])
          b.beam(V(px, ground + dy, pz), V(px, terrainHeight(px, pz + 2.6) + dy, pz + 2.6), 0.081, 0x9c6436)
    }
  }
}

function flowers(b, x, y, z, w) {
  const colors = [0xf04755, 0xffdf63, 0xe88694, 0xefcfff, 0xed7021]
  b.box(x, y + 0.22, z, w, 0.47, 0.78, 0x81452f, timber)
  b.box(x, y + 0.42, z, w + 0.09, 0.14, 0.88, 0xa76231)
  for (let j = 0; j < Math.round(w * 5); j++) {
    const px = x + rand(-0.47, 0.47) * w,
      pz = z + rand(-0.31, 0.31),
      h = y + rand(0.52, 0.79)
    b.rock(px, y + 0.56, pz, 0.51, 0.48, 0.48, pick([0x336239, 0x599838, 0x748235]))
    b.rock(px, h + 0.16, pz, 0.29, 0.24, 0.28, pick(colors))
  }
}
function flowerStall(b, x, y, z) {
  b.block(x, z, 4.7, 2.3, y + 3.5)
  b.shadow(x, y, z, 6, 5)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) b.box(x + s * 2, y + 1.54, z + t * 0.85, 0.13, 3.14, 0.13, bark)
    lantern(b, x + s * 1.88, y + 2.31, z + 1.21, 0.83)
  }
  for (let i = -5; i <= 5; i++) {
    const color = i % 2 ? 0xab3546 : 0xffe2a1
    b.box(x + i * 0.46, y + 3.21, z, 0.461, 0.1, 2.93, color, solid, 0, 0.19)
    b.box(x + i * 0.46, y + 2.81, z + 1.4, 0.46, 0.31, 0.09, color)
  }
  b.box(x, y + 0.49, z, 4.38, 0.96, 1.65, 0xa96435, timber)
  flowers(b, x, y + 0.89, z - 0.28, 4.37)
  flowers(b, x, y + 0.02, z + 1.09, 4.43)
}
function lanternOak(b, x, y, z) {
  broadleaf(b, x, y, z, 2.94, 1)
  b.shadow(x, y, z, 23, 20)
  for (let j = 0; j < 10; j++) {
    const angle = (j * pi) / 5
    b.beam(V(x, y + 2.7, z), V(x + cos(angle) * 3, y - 0.09, z + sin(angle) * 3), 0.56, bark, 0.18)
    const end = V(x + cos(angle) * 6, y + rand(7.8, 10.2), z + sin(angle) * 6)
    b.beam(V(x, y + 5, z), end, 0.37, bark, 0.135)
    for (let i = 0; i < 3; i++) {
      const top = end.clone().lerp(V(x, y + 5, z), i * 0.22)
      const hook = top.clone()
      hook.y -= rand(0.88, 3.04)
      b.beam(top, hook, 0.028, bark)
      lantern(b, hook.x, hook.y - 0.44, hook.z, 1.13, i === 1)
    }
  }
}
function villages(b, updates) {
  settlements.forEach(({ x, z, level }, i) => {
    for (const s of [-1, 1]) {
      for (const row of [-1, 0, 1]) {
        const inn = i === 2 && s === 1 && row === -1
        const px = inn ? x + 11 : x + s * ((i === 2 ? 17 - abs(row) * 6 : 13) + rand(0, 2)),
          pz = inn ? z - 15 : z + row * 15 + rand(-1.8, 1.8)
        if (i === 2 || (i === 0 && row === 1 && s < 0)) roundhouse(b, px, level, pz)
        else homestead(b, px, level, pz, i === 0 ? 0 : row === -1 ? 1 : 2)
        post(b, x + s * 7, level, pz + 4, 1.06)
        if (i === 0 || row === 0) flowers(b, px - s * 2.76, level, pz + 4.37, 2.51)
      }
    }
    if (i === 0) {
      well(b, x - 5, level, z - 7)
      flowerStall(b, x + 6.3, level, z - 6)
      broadleaf(b, x - 6.7, level, z + 12, 1.34, 1)
      homestead(b, x + 2, level, z - 24, 1)
    }
    if (i === 1) {
      windmill(b, updates, x - 2, level, z - 24)
      field(b, x + 28, z - 10)
      cart(b, x + 5, level, z + 12)
      for (let k = 0; k < 8; k++) {
        const px = x - 5.29 + rand(-1.1, 1.1),
          pz = z + rand(-10, -4.5)
        b.tube(px, level + 0.63, pz, 0.75, 0.76, 1.26, 0xe8b648, 10)
        for (const h of [0.2, 0.99]) b.tube(px, level + h, pz, 0.77, 0.77, 0.06, 0x935a35, 10)
      }
    }
    if (i === 2) {
      lanternOak(b, x, level, z - 18)
      well(b, x - 6, level, z - 6)
      for (const s of [-1, 1]) {
        for (const dz of [-2, 11]) {
          const px = x + s * 7,
            pz = z + dz
          b.box(px, level + 2.84, pz, 0.16, 5.68, 0.16, bark)
        }
      }
      for (const dz of [-2, 11]) {
        const knot = (k) => V(x + k, level + 4.34 + k * k * 0.026, z + dz)
        for (let k = -7; k < 7; k++) {
          b.beam(knot(k), knot(k + 1), 0.022, bark)
          const p = knot(k)
          if (k % 2 === 0) lantern(b, p.x, p.y - 0.41, p.z, 0.79, k % 4 === 0)
        }
      }
    }
  })
  for (const { x, z, level, style } of [...cottages, ...lodges]) {
    if (style === 'round') roundhouse(b, x, level, z)
    else homestead(b, x, level, z, style === 'farm' ? 2 : 1)
    post(b, x - 5.22, level, z + 4, 0.96)
  }
}
function tent(b, updates, { x, y, z }) {
  for (const s of [-1, 1]) {
    b.box(x + s * 0.92, y + 1.25, z, 3.12, 0.069, 4.86, 0xedaf62, solid, 0, 0, -s * 0.943)
    for (const side of [-1, 1]) {
      b.beam(V(x + s * 2.13, y, z + 2.34 * side), V(x - s * 0.21, y + 2.82, z + side * 2.34), 0.066, bark)
      b.beam(V(x + s * 0.86, y + 1.46, z + 2.41 * side), V(x + s * 2.67, y, z + 2.97 * side), 0.018, cream)
    }
  }
  b.box(x, y + 0.071, z, 2.86, 0.138, 4.26, 0x7d2b28, timber)
  b.box(x, y + 0.18, z + 1.46, 2.6, 0.26, 0.51, cream)
  b.beam(V(x, y + 2.51, z - 2.61), V(x, y + 2.51, z + 2.61), 0.083, bark)
  lantern(b, x, y + 1.85, z + 2.55, 0.62)
  const fx = x - 3.94,
    fz = z + 0.98
  for (let j = 0; j < 10; j++) {
    const a = (j * pi) / 5
    b.rock(fx + 0.82 * cos(a), y + 0.13, fz + 0.82 * sin(a), 0.49, 0.36, 0.43, 0x64565a)
  }
  for (let k = 0; k < 4; k++) b.box(fx, y + 0.23 + k * 0.084, fz, 1.22, 0.19, 0.22, bark, timber, k * 1.3)
  const flame = new T.Group()
  b.group.add(flame)
  flame.position.set(fx, y + 0.33, fz)
  const fire = new Builder(flame)
  for (let k = 0; k < 13; k++) {
    const h = rand(0.61, 1.24)
    fire.tube(
      rand(-0.38, 0.38),
      h * 0.5,
      rand(-0.27, 0.27),
      0.008,
      0.212,
      h,
      pick([0xff6e15, 0xffda52, 0xff982a]),
      6,
      unlit,
    )
  }
  fire.glow(0, 0.61, 0, 4.35, 0xff6d14, 0.81)
  fire.finish()
  b.card(fx, y + 0.042, fz, 9, 9, 0xff8c20, pool, 0, -pi / 2)
  updates.push((t) => (flame.scale.y = 1 + 0.13 * sin(t * 11) + 0.08 * sin(t * 19)))
}
function trail(b) {
  const x = summit.x
  for (let z = 281; z > 197; z -= 0.77) {
    const y = terrainHeight(x, z),
      slope = terrainHeight(x, z - 0.5) - terrainHeight(x, z + 0.5)
    const angle = Math.atan(slope)
    b.box(
      x + rand(-0.18, 0.18),
      y - 0.045,
      z,
      rand(3.23, 4),
      0.178,
      0.35,
      pick([0x927355, 0x856953, 0x756255]),
      timber,
      0,
      angle * 0.6,
    )
  }
  for (let z = 282; z >= 199; z -= 7) {
    for (const s of [-1, 1]) {
      const px = x + s * 3.14,
        y = terrainHeight(px, z)
      b.tube(px, y + 1.07, z, 0.074, 0.12, 2.54, bark)
      b.box(px + s * 0.57, y + 2.02, z, 1.15, 0.59, 0.044, z % 2 ? 0xbd2339 : 0xe68b27)
      b.ball(px, y + 2.38, z, 0.21, 0.21, 0.21, cream, unlit)
      b.glow(px, y + 2.36, z, 1.9)
      if (z % 2 === 0) lantern(b, px, y + 1.45, z + 0.23, 0.59)
      if (z < 282) {
        const top = V(px, y + 1.1, z)
        const bottom = V(px, terrainHeight(px, z + 7) + 1.1, z + 7)
        const knot = top.clone().lerp(bottom, 0.5)
        knot.y -= 0.32
        b.beam(top, knot, 0.049, 0xcda279)
        b.beam(knot, bottom, 0.049, 0xcda279)
      }
      for (let j = 0; j < 8; j++) {
        const rx = x + s * rand(3.93, 11.6),
          rz = z + rand(-4.65, 4.65)
        const ry = terrainHeight(rx, rz)
        b.rock(
          rx,
          ry - 0.26,
          rz,
          rand(1.2, 3.9),
          rand(1.3, 4.1),
          rand(1.24, 3.1),
          pick([0x6e6573, 0x585468, 0x97939e]),
        )
      }
      if (z > 214) {
        const tx = x + s * rand(5.9, 11.4),
          tz = z + rand(-3.9, 3.9),
          ty = terrainHeight(tx, tz)
        pine(b, tx, ty - 0.61, tz, rand(0.85, 1.98), ty > 48)
      }
    }
  }
  for (const s of [-1, 1]) {
    post(b, x + s * 4.84, 96, 182, 1.06)
    for (let j = 0; j < 12; j++)
      b.rock(
        x + s * rand(4.76, 8),
        95.97,
        rand(181, 190),
        rand(0.5, 1.7),
        rand(0.3, 1.43),
        rand(0.7, 1.72),
        0x9aacc7,
      )
  }
  b.tube(x + 4.1, 97.82, 186, 0.066, 0.121, 3.85, bark)
  for (let i = 0; i < 6; i++)
    b.box(
      x + 4.33 + i * 0.43,
      99.38 + 0.09 * sin(i * 1.5),
      186 + 0.09 * sin(i * 1.5),
      0.5,
      0.86,
      0.14,
      0xcd2536,
    )
}

function broadleaf(b, x, y, z, s, kind) {
  const autumn = kind === 1,
    birch = kind === 2
  const colors = autumn
    ? [0xbf4c21, 0xe87623, 0xf4a83a, 0x9b3528]
    : birch
      ? [0xb5b549, 0xb3cb6a, 0x87a441]
      : [0x296442, 0x558c47, 0x367553, 0x70983e]
  const trunk = birch ? 0xf3dfbd : bark
  b.tube(x, y + 2.16 * s, z, 0.105 * s, 0.29 * s, 5.2 * s, trunk, 7)
  if (birch)
    for (let j = 0; j < 5; j++)
      b.tube(
        x,
        y + (0.46 + 0.56 * j) * s,
        z,
        (0.26 - 0.02 * j) * s,
        (0.26 - 0.02 * j) * s,
        0.108 * s,
        0x584b49,
        7,
      )
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + x,
      r = birch ? 0.82 : 1.72
    const px = x + cos(a) * r * s,
      pz = z + sin(a) * r * s
    const py = y + rand(3.36, 4.95) * s
    b.beam(V(x, y + 2.2 * s, z), V(px, py, pz), 0.13 * s, trunk, 0.052 * s, 5)
    b.rock(px, py, pz, r * 2.22 * s, (birch ? 4 : 3) * s, r * 2.35 * s, pick(colors))
  }
  b.rock(
    x,
    y + (birch ? 6.2 : 5.38) * s,
    z,
    (birch ? 2.52 : 4.91) * s,
    3.52 * s,
    (birch ? 2.53 : 4.42) * s,
    colors[1],
  )
  b.block(x, z, 0.49 * s, 0.49 * s, y + 4.8 * s)
}
function poplar(b, x, y, z, s) {
  b.tube(x, y + 1.68 * s, z, 0.09 * s, 0.26 * s, 4 * s, bark, 6)
  b.rock(x, y + 4.1 * s, z, 2.3 * s, 6.34 * s, 2.07 * s, 0x356942)
  b.rock(x, y + 6.24 * s, z, 1.86 * s, 5.1 * s, 1.92 * s, 0x699744)
  b.block(x, z, 0.41 * s, 0.41 * s, y + 6 * s)
}
function reserved(x, z) {
  if (basinAt(x, z, 4)) return true
  if (
    basinAt(x, z, 28) &&
    (abs(terrainHeight(x - 1, z) - terrainHeight(x + 1, z)) > 1.6 ||
      abs(terrainHeight(x, z - 1) - terrainHeight(x, z + 1)) > 1.6)
  )
    return true
  if (roadDistance(x, z) < 4) return true
  if (islands.some((l) => abs(x - l.x) < l.w / 2 + 2 && abs(z - l.z) < l.d / 2 + 2)) return true
  if (settlements.some((site) => hypot(x - site.x, z - site.z) < site.radius + 1)) return true
  if (cottages.some((site) => hypot(x - site.x, z - site.z) < 12)) return true
  if (castles.some((site) => hypot(x - site.x, z - site.z) < site.radius + 3)) return true
  if (camps.some((site) => hypot(x - site.x, z - site.z) < 13)) return true
  return false
}
function groves(b) {
  // Dense, uneven groves surround broad stretches of open grassland.
  for (let i = 0; i < 3500; i++) {
    const x = rand(valley.west, valley.east),
      z = rand(valley.north, valley.south)
    const y = terrainHeight(x, z)
    const density = sin(x * 0.064 + z * 0.025) + cos(z * 0.083) + 0.75 * sin(x * 0.047 - z * 0.062)
    if (y < 1 || y > 49 || density < 0.73 || reserved(x, z)) continue
    const scale = rand(0.68, 1.59)
    if (winter(x, z) > 0.52 || z < -180 || y > 25) pine(b, x, y - 0.22, z, scale, winter(x, z) > 0.53)
    else if (x > 110 && z > 65) poplar(b, x, y, z, scale)
    else broadleaf(b, x, y, z, scale, x < -170 ? 1 : z > 45 ? 2 : 0)
  }
  for (let i = 0; i < 7700; i++) {
    const x = rand(valley.west, valley.east),
      z = rand(valley.north, valley.south)
    const y = terrainHeight(x, z)
    if (y < 0.1 || y > 37 || winter(x, z) > 0.48 || reserved(x, z)) continue
    if (i % 13 === 0)
      b.rock(
        x,
        y - 0.12,
        z,
        rand(0.7, 2.53),
        rand(0.6, 1.41),
        rand(0.8, 2.3),
        pick([0x687075, 0x798080, 0x666071]),
      )
    else tuft(b, x, y, z, rand(0.32, 1.12))
  }
  for (const { x, z, level } of settlements) {
    for (const side of [-1, 1])
      for (const dz of [-8, 11, 23]) {
        const px = x + side * 20
        if (x > 100) poplar(b, px, level, z + dz, 1.36)
        else broadleaf(b, px, level, z + dz, 1.28, x < 0 ? 1 : 0)
      }
  }
}
// An open-front glass shelter with a clear central aisle.
function glassShelter(b) {
  const { x, z, level: y } = shelter
  const frame = 0x192635,
    cedar = 0xc57841,
    warm = 0xffcb76
  const glass = new T.MeshLambertMaterial({
    color: 0x8cdde8,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  })
  const pane = (px, pz, w, d) => {
    b.box(px, y + 2.18, pz, w, 4.36, d, 0xffffff, glass)
    b.block(px, pz, w, d, y + 4.8, true)
  }
  b.box(x, y - 0.11, z + 0.7, 18, 0.28, 12, cedar, timber)
  b.box(x, y + 4.62, z + 0.4, 19, 0.38, 12, frame)
  b.box(x, y + 4.88, z + 0.4, 18.9, 0.19, 11.9, 0xe1f2ff)
  b.box(x, y + 4.36, z + 0.4, 18.45, 0.15, 11.65, cedar, timber)
  b.box(x, y + 4.27, z + 5.84, 17.85, 0.07, 0.09, warm, unlit)
  pane(x, z - 4.31, 16, 0.12)
  for (let i = -4; i <= 4; i++) b.box(x + i * 2, y + 2.18, z - 4.31, 0.16, 4.36, 0.17, frame)
  for (const s of [-1, 1]) {
    const edge = x + s * 8
    pane(edge, z, 0.12, 8.6)
    for (let j = -2; j <= 2; j++) b.box(edge, y + 2.18, z + j * 2.15, 0.2, 4.36, 0.2, frame)
    pane(x + s * 4.97, z + 4.3, 6.12, 0.12)
    for (let j = 0; j < 4; j++) b.box(x + s * (1.93 + j * 2), y + 2.18, z + 4.3, 0.15, 4.36, 0.21, frame)
    for (let j = 0; j < 7; j++)
      b.box(x + s * (7.8 - j * 0.31), y + 2.18, z + 4.54, 0.14, 4.36, 0.3, cedar, timber)
    const seat = x + s * 5
    b.box(seat, y + 0.48, z, 1.52, 0.86, 4.84, 0x8e4434)
    b.box(seat + s * 0.57, y + 1.05, z, 0.39, 0.74, 4.85, 0xcd6437)
    b.block(seat, z, 1.52, 4.84, y + 1.4)
    for (let j = -1; j <= 1; j++) b.box(seat, y + 0.94, z + j * 1.59, 1.2, 0.19, 1.53, 0xeabd82)
    b.tube(seat, y + 3.75, z, 0.024, 0.024, 1.1, frame)
    b.tube(seat, y + 3.03, z, 0.21, 0.56, 0.41, warm, 10, unlit)
    b.glow(seat, y + 2.87, z, 3.8, 0xff922d)
    for (const dz of [7, 14, 21]) {
      const px = x + s * 3.25,
        pz = z + dz,
        py = terrainHeight(px, pz)
      b.box(px, py + 0.42, pz, 0.25, 0.88, 0.25, frame)
      b.box(px, py + 0.78, pz, 0.28, 0.14, 0.28, warm, unlit)
      b.glow(px, py + 0.78, pz, 1.7)
    }
  }
  b.box(x, y + 2.42, z - 3.91, 4.68, 5.1, 0.83, 0x626575, brick)
  b.box(x, y + 1.05, z - 3.44, 3.52, 1.56, 0.19, frame)
  b.box(x, y + 5.42, z - 3.96, 1.02, 1.35, 0.96, frame)
  b.block(x, z - 3.8, 4.68, 1.25, y + 5)
  for (let i = -6; i <= 6; i++) {
    const h = 0.44 + 0.49 * abs(cos(2.5 * i))
    b.tube(x + i * 0.224, y + 0.31 + h / 2, z - 3.31, 0.023, 0.22, h, i % 2 ? 0xff7925 : warm, 6, unlit)
  }
  b.glow(x, y + 0.97, z - 3.1, 5.2, 0xff6817)
  b.card(x, y + 0.051, z - 2, 7, 6, 0xff8521, pool, 0, -pi / 2)
}

function northernGround(b) {
  // Tufts favour thawed patches. Higher up the same pockets hold scree.
  const clearings = [shelter, caveMouth, ...castles, ...lodges, ...outposts]
  // Low forked shoots poke through the banks between the taller trunks.
  const random = generator(5421)
  for (const [cx, cz, w, d] of snowWoods) {
    for (let i = 0; i < (w * d) / 2; i++) {
      const x = cx + (random() * 2 - 1) * w,
        z = cz + (random() * 2 - 1) * d
      const edge = roadDistance(x, z)
      if (edge < 1.85 || edge > 3.15 || random() > woodland(x, z)) continue
      const y = terrainHeight(x, z)
      if (y < 1 || clearings.some((p) => hypot(x - p.x, z - p.z) < p.radius)) continue
      const base = V(x, y - 0.18, z),
        size = 0.34 + random() * 0.6
      for (let j = 0; j < 7; j++) {
        const a = random() * 2 * pi,
          r = (0.25 + random() * 0.56) * size
        const tip = V(x + r * sin(a), y + size * (0.58 + random() * 0.6), z + r * cos(a))
        b.beam(base, tip, 0.023, 0x554853, 0.008, 3)
        const fork = base.clone().lerp(tip, 0.62)
        const end = tip.clone().add(V(0.23 * cos(a), -0.09, -0.23 * sin(a)))
        b.beam(fork, end, 0.016, j % 3 ? 0x63585c : 0xc2dfed, 0.006, 3)
      }
    }
  }
  const blade = new T.ConeGeometry(0.068, 1, 3)
  for (let i = 0; i < 4200; i++) {
    const x = rand(bounds.west, bounds.east),
      z = rand(bounds.north, valley.north)
    const y = terrainHeight(x, z)
    if (y < 0.5 || roadDistance(x, z) < 3.9 || clearings.some((p) => hypot(x - p.x, z - p.z) < p.radius))
      continue
    if (heath(x, z, y) > 0.26 || (y < 9 && noise(x, z, 16) > 0.68)) {
      for (let j = 0; j < 14; j++) {
        const a = rand(0, pi * 2),
          r = rand(0.16, 1.58)
        const px = x + r * sin(a),
          pz = z + r * cos(a),
          h = rand(0.28, 0.82)
        b.piece(
          blade,
          solid,
          pick([0xd8ab57, 0xffda85, 0x9e793a]),
          px,
          terrainHeight(px, pz) + h * 0.36,
          pz,
          1,
          h,
          1,
          0.44,
          a,
          0,
        )
      }
    } else if (y > 24 || rand() < 0.075) {
      const size = rand(0.5, y > 24 ? 3.8 : 1.7)
      b.rock(x, y - 0.12, z, size * 1.27, size, size * 0.94, 0x525e72)
      b.rock(x, y + 0.23 * size, z, size * 1.14, size * 0.44, size * 0.88, 0xd6e6ee)
    }
  }
}

function waypoints(b, updates) {
  windmill(b, updates, 558, 9, 457)
  cart(b, 566, 9, 460)
  well(b, -589, 7, -103)
  archway(b, -584, 7, -99, 1.05, { stone: 0xe8c79c, roof: 0x9a4a35 })
  // A ring of weathered standing stones with a clear southern approach.
  for (let i = 1; i < 12; i++) {
    const angle = (i * pi) / 6,
      x = 76 + 11 * sin(angle),
      z = 454 + 11 * cos(angle)
    const h = rand(4.2, 8.4)
    b.rock(x, 30 + h * 0.39, z, 2.96, h * 1.31, 2.44, 0x686177)
    b.block(x, z, 1.86, 1.69, 30 + h)
    lantern(b, 76 + 9.18 * sin(angle), 32, 454 + 9.18 * cos(angle), 0.85)
  }
  archway(b, 76, 30, 449, 1.2, { stone: 0xa88f7c, roof: null, house: 4 })
  // Alternate cairns and warm lanterns by distance, independent of the
  // number of control points along each winding trail.
  for (const path of trails) {
    let next = 14
    let side = 1
    for (let i = 1; i < path.length; i++) {
      const [a, c] = path[i - 1],
        [x, z] = path[i]
      const distance = hypot(x - a, z - c)
      while (next <= distance) {
        const u = a + ((x - a) * next) / distance,
          v = c + ((z - c) * next) / distance
        const verge = 3.04 - 1.47 * woodland(u, v)
        const px = u - (side * (z - c) * verge) / distance
        const pz = v + (side * (x - a) * verge) / distance
        const y = terrainHeight(px, pz)
        const arrival =
          pz < valley.north &&
          (trailheads.some((p) => hypot(px - p.x, pz - p.z) < 6) ||
            hypot(px - caveMouth.x, pz - caveMouth.z) < 9)
        if (y > 0.6 && !arrival && roadDistance(px, pz) > verge * 0.8) {
          if (side > 0) post(b, px, y, pz, 0.84)
          else {
            for (let k = 0; k < 4; k++) {
              const w = 1.25 - k * 0.25
              b.rock(px, y + 0.27 * k, pz, w, 0.48, w, k === 3 ? 0xf3dfac : 0x746c7a)
            }
          }
        }
        next += rand(36, 59)
        side *= -1
      }
      next -= distance
    }
  }
  // Fireflies move in small, independently drifting groups above the reeds.
  const lights = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.047),
    new T.MeshBasicMaterial({ color: 0xffef86 }),
    140,
  )
  const pose = new T.Object3D()
  const sparks = Array.from({ length: lights.count }, () => {
    const x = rand(-531, -439),
      z = rand(412, 436)
    return { x, z, y: Math.max(0, terrainHeight(x, z)) + rand(0.6, 3.6) }
  })
  lights.position.set(-481, 0, 434)
  lights.boundingSphere = new T.Sphere(V(0, 4, 0), 62)
  b.group.add(lights)
  updates.push((time, player) => {
    lights.visible = hypot(player.x + 481, player.z - 434) < 120
    if (!lights.visible) return
    sparks.forEach(({ x, y, z }, i) => {
      pose.position.set(x + 481 + sin(i + time), y + 0.46 * cos(time * 1.6 + i), z - 434 + cos(time + i * 6))
      pose.scale.setScalar(0.88 + 0.78 * sin(time * 2.3 + i * 47))
      pose.updateMatrix()
      lights.setMatrixAt(i, pose.matrix)
    })
    lights.instanceMatrix.needsUpdate = true
  })
}

export function countryside(b, updates) {
  villages(b, updates)
  for (const site of camps) tent(b, updates, { x: site.x, y: site.level, z: site.z })
  trail(b)
  groves(b)
  waypoints(b, updates)
  glassShelter(b)
  northernGround(b)
}
