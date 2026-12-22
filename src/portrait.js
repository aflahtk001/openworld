import * as T from 'three'
import { EYE_COLORS, SKIN_TONES } from './avatar.js'
import packed from '../assets/avatars/portraits.bin'
import male from '../assets/avatars/male.webp'
import female from '../assets/avatars/female.webp'
import eye from '../assets/avatars/brown_eye.webp'
import browArch from '../assets/avatars/eyebrow002.webp'
import browStraight from '../assets/avatars/eyebrow004.webp'
import lashes from '../assets/avatars/eyelashes01.webp'
import short from '../assets/avatars/short02.webp'
import long from '../assets/avatars/long01.webp'
import braid from '../assets/avatars/braid01.webp'
import bun from '../assets/avatars/ponytail01.webp'
import packedHair from '../assets/avatars/hair.bin'
import afro from '../assets/avatars/afro01.webp'
import bobbed from '../assets/avatars/bob02.webp'
import cropped from '../assets/avatars/short01.webp'
import swept from '../assets/avatars/short03.webp'

// Reuse the same UVs, index buffers and fitted meshes in both renderers.
// Each part has a 16-byte name, vertex/index/stream counts, uint16 triangle
// indices and UVs, then int16 XYZ streams (male, female, each with optional blink).
function unpack(bytes) {
  const parts = new Map()
  const decoder = new TextDecoder()
  let offset = 0
  function read(ArrayType, count) {
    const data = new ArrayType(bytes.buffer, bytes.byteOffset + offset, count)
    offset += data.byteLength
    return data
  }
  while (offset < bytes.length) {
    const name = decoder.decode(read(Uint8Array, 16)).replace(/\0+$/, '')
    const [count, indices, streams] = read(Uint16Array, 3)
    const index = new T.BufferAttribute(read(Uint16Array, indices), 1)
    const uv = new T.BufferAttribute(read(Uint16Array, count * 2), 2, true)
    const xyz = Array.from({ length: streams }, () => read(Int16Array, count * 3))
    parts.set(name, { index, uv, xyz })
  }
  return parts
}

const parts = new Map([...unpack(packed), ...unpack(packedHair)])
const loader = new T.TextureLoader()
const textures = {}
await Promise.all(Object.entries({ male, female, eye, browArch, browStraight, lashes, short, long, braid, bun, afro, bobbed, cropped, swept })
  .map(async ([name, url]) => {
    const map = await loader.loadAsync(url)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    textures[name] = map
  }))

const { sin, cos, abs, min, max, exp, hypot, sqrt, PI: pi } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smoothstep = (x, a, b) => T.MathUtils.smoothstep(x, a, b)

const HAT_FIT = hat => (hat === 'hood' || hat === 'straw' || hat === 'felt' || hat === 'circlet' ? hat : 'none')
// Modelled hair: mesh, texture and how much to brighten its strands.
const PACKED_HAIR = {
  short: ['short02', 'short', 7],
  parted: ['short03', 'swept', 8],
  quiff: ['short01', 'cropped', 42],
  curly: ['afro01', 'afro', 150],
  bob: ['bob02', 'bobbed', 1.1],
  waves: ['long01', 'long', 20],
  long: ['long01', 'long', 20],
  halfup: ['long01', 'long', 20],
  braid: ['braid01', 'braid', 72],
  bun: ['ponytail01', 'bun', 9],
}
const PROCEDURAL_HAIR = {
  twinbraids: ['braid', 70],
  ponytail: ['bun', 9.5],
}
const DYNAMIC_STYLES = new Set(['waves', 'long', 'braid', 'twinbraids', 'ponytail', 'halfup'])

// Fit any hairstyle cleanly under hoods, straw/felt hats, and circlets.
function fitHat(position, body, hat, style) {
  if (!hat || hat === 'none') return
  const female = body === 'female'
  if (hat === 'hood') {
    const rx = (female ? 0.097 : 0.102) * 1.12
    const ry = (female ? 0.118 : 0.124) * 1.05
    const rz = (female ? 0.11 : 0.114) * 1.13
    for (let i = 0; i < position.count; i++) {
      let x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      // Gather medium/long locks & front braids neatly inside the hood nape.
      const gather = smoothstep(-y, -0.08, 0.04)
      if (gather > 0) {
        x *= 1 - gather * 0.56
        y = max(-0.048, y)
        if (z < 0 && y < 0.06) z = T.MathUtils.lerp(z, 0.045, gather * 0.9)
        z = min(0.116 - 0.045 * gather, z)
      }
      // Flatten high brow/forehead hair (e.g. quiff crest) so nothing pokes past the hood's front rim.
      if (y > 0.155 && z < -0.025) {
        const browTuck = smoothstep(y, 0.155, 0.215) * smoothstep(-z, 0.025, 0.095)
        y -= browTuck * 0.022
        z += browTuck * 0.024
      }
      // Keep crown, bun, brow volume, and back locks inside the hood dome (excluding lower open face).
      if (y > 0.135 || z > -0.045 || abs(x) > 0.064) {
        const r = hypot(x / rx, (y - 0.115) / ry, (z - 0.012) / rz)
        if (r > 0.92) {
          const s = 0.92 / r
          x *= s
          y = 0.115 + (y - 0.115) * s
          z = 0.012 + (z - 0.012) * s
        }
      }
      position.setXYZ(i, x, y, z)
    }
    return
  }
  if (hat === 'straw' || hat === 'felt') {
    const crownHeavy = style === 'quiff' || style === 'curly' || style === 'ponytail' || style === 'bun' || style === 'halfup'
    const limitR = hat === 'felt' ? 0.093 : 0.105
    for (let i = 0; i < position.count; i++) {
      let x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const top = smoothstep(y, 0.16, 0.235)
      if (top > 0) {
        y = y > 0.188 ? 0.188 + (y - 0.188) * 0.24 : y - top * 0.014
        const r = hypot(x, z - 0.005)
        if (r > limitR) {
          const pull = smoothstep(y, 0.172, 0.205)
          const s = T.MathUtils.lerp(1, limitR / r, pull)
          x *= s
          z = 0.005 + (z - 0.005) * s
        }
      }
      // Lower high back gathers/buns slightly so hat brims rest cleanly over them.
      if (crownHeavy && z > 0.065 && y > 0.12) {
        const back = smoothstep(z, 0.065, 0.14) * smoothstep(y, 0.12, 0.2)
        y -= back * 0.032
        z = min(z, 0.128)
      }
      position.setXYZ(i, x, y, z)
    }
    return
  }
  if (hat === 'circlet') {
    for (let i = 0; i < position.count; i++) {
      let x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      if (z < -0.04 && y > 0.132 && y < 0.174) {
        const band = smoothstep(0.022 - abs(y - 0.153), 0, 0.022) * smoothstep(-z, 0.05, 0.105)
        if (z < -0.103) z = T.MathUtils.lerp(z, -0.101, band)
      }
      position.setXYZ(i, x, y, z)
    }
  }
}

// Compute a point on the male/female cranium at spherical angles (phi around Y,
// theta above equator; phi=0 is face -Z, +-pi is back +Z).
function skullPoint(body, phi, theta, offset = 0.008, earClear = 0) {
  const female = body === 'female'
  const ct = cos(theta), st = sin(theta)
  const dx = ct * sin(phi), dy = st, dz = -ct * cos(phi)
  const parietal = exp(-(((theta - 0.35) / 0.32) ** 2))
  const brow = smoothstep(-dz, 0.1, 0.9) * smoothstep(dy, 0.05, 0.55)
  const rx = (female ? 0.079 : 0.08) * (1 + 0.045 * parietal)
  const ry = 0.102
  const rz = (female ? 0.102 : 0.107) + 0.004 * brow
  const ear = earClear * exp(-(((abs(phi) - 1.48) / 0.36) ** 2) - (((theta + 0.06) / 0.24) ** 2))
  const cy = 0.126, cz = female ? -0.011 : -0.005
  return [
    dx * (rx + offset + ear),
    cy + dy * (ry + offset),
    cz + dz * (rz + offset),
  ]
}

// Accumulates indexed strand ribbons, caps, and braided/curly tube locks.
function hairBuilder() {
  const pos = []
  const uv = []
  const idx = []
  const flex = []
  const side = []
  const part = [] // 0: cap/back, 1: front braid, 2: ponytail, 3: curtain half

  function pushVertex(x, y, z, u, v, f = 0, s = 0, p = 0) {
    const id = pos.length / 3
    pos.push(x, y, z)
    uv.push(u, v)
    flex.push(f)
    side.push(s)
    part.push(p)
    return id
  }

  function addGrid(cols, rows, sample, uvRect, weightFn, sideFn, partId = 0) {
    const [u0, u1, v0, v1] = uvRect
    const base = pos.length / 3
    for (let r = 0; r <= rows; r++) {
      const vt = r / rows
      for (let c = 0; c <= cols; c++) {
        const ut = c / cols
        const [x, y, z] = sample(ut, vt)
        const s = sideFn ? sideFn(ut, vt, x) : (x >= 0 ? 1 : -1)
        pushVertex(x, y, z, u0 + (u1 - u0) * ut, v1 + (v0 - v1) * vt, weightFn(ut, vt, y), s, partId)
      }
    }
    const stride = cols + 1
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = base + r * stride + c
        const b = a + 1
        const d = a + stride
        const e = d + 1
        idx.push(a, d, b, b, d, e)
      }
    }
  }

  function addTube(points, radiusFn, lobes, segs, radialSegs, uvRect, weightFn, partId = 0, sideVal = 0) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    const [u0, u1, v0, v1] = uvRect
    const base = pos.length / 3
    const frames = curve.computeFrenetFrames(segs, false)
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const c = curve.getPoint(t)
      const n = frames.normals[i]
      const b = frames.binormals[i]
      const rBase = radiusFn(t)
      const weave = lobes ? 0.0025 * sin(t * 18) : 0
      const f = weightFn(t, c.y)
      for (let j = 0; j <= radialSegs; j++) {
        const a = (j / radialSegs) * pi * 2
        const mod = lobes ? 1 + 0.25 * cos(lobes * a + t * 18) : 1
        const r = rBase * mod
        const cx = cos(a) * r + weave
        const cy = sin(a) * r
        const x = c.x + n.x * cx + b.x * cy
        const y = c.y + n.y * cx + b.y * cy
        const z = c.z + n.z * cx + b.z * cy
        const s = sideVal || (x >= 0 ? 1 : -1)
        pushVertex(x, y, z, u0 + (u1 - u0) * t, v0 + (v1 - v0) * (j / radialSegs), f, s, partId)
      }
    }
    const stride = radialSegs + 1
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = base + i * stride + j
        const b = a + stride
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }

  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(idx)
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geometry.userData.rawFlex = flex
    geometry.userData.rawSide = side
    geometry.userData.rawPart = part
    return geometry
  }

  return { addGrid, addTube, finish }
}

function buildProceduralHair(style, body, hat) {
  const b = hairBuilder()
  const female = body === 'female'
  const hatLow = hat === 'straw' || hat === 'felt'

  if (style === 'twinbraids') {
    // Center-parted scalp cap sweeping smoothly behind the temples/ears into the braid roots.
    b.addGrid(26, 10, (u, v) => {
      const phi = (u - 0.5) * pi * 2
      const forehead = smoothstep(cos(phi), 0.35, 0.95)
      const sideBack = smoothstep(-cos(phi), -0.25, 0.75)
      const templeDip = 0.22 * exp(-(((abs(phi) - 1.35) / 0.42) ** 2))
      const thetaBot = 0.45 * forehead - 0.58 * sideBack - 0.14 * (1 - forehead - sideBack) - templeDip
      const theta = T.MathUtils.lerp(pi * 0.495, thetaBot, v)
      return skullPoint(body, phi, theta, 0.009 + 0.003 * v * sideBack, 0.011)
    }, [0.06, 0.33, 0.38, 0.7], () => 0)

    // Left & right 3D braided ropes emerging seamlessly behind the ears over collarbone/chest.
    const chestZ = female ? -0.142 : -0.132
    const shX = female ? 0.106 : 0.116
    for (const s of [-1, 1]) {
      const pts = [
        [s * 0.07, 0.088, 0.056],
        [s * 0.092, 0.038, 0.022],
        [s * (shX - 0.008), -0.022, -0.024],
        [s * (shX + 0.008), -0.098, -0.095],
        [s * shX, -0.185, chestZ],
        [s * (shX - 0.004), -0.278, chestZ - 0.004],
        [s * (shX - 0.006), -0.342, chestZ + 0.002],
      ]
      b.addTube(
        pts,
        t => (t > 0.86 ? 0.019 * (1 - (t - 0.86) / 0.14 * 0.72) : 0.019 - 0.002 * t),
        2, 22, 8, [0.47, 0.91, 0.59, 0.72],
        t => smoothstep(t, 0.2, 0.88), 1, s,
      )
    }
  } else if (style === 'ponytail') {
    const tieY = hatLow ? 0.112 : 0.144
    const tieZ = hatLow ? 0.102 : 0.106
    // Swept-back fitted crown cap converging toward tie point.
    for (const s of [-1, 1]) {
      b.addGrid(12, 10, (u, v) => {
        const phi = s * T.MathUtils.lerp(0.02, pi, u)
        const forehead = smoothstep(cos(phi), 0.35, 0.95)
        // The hairline drops in front of the ear, then sweeps down behind it.
        const nape = smoothstep(-cos(phi), 0.02, 0.5)
        const thetaBot = 0.44 * forehead - 0.5 * nape * (1 - forehead) + 0.02 * (1 - forehead) * (1 - nape)
        const theta = T.MathUtils.lerp(pi * 0.48, thetaBot, v)
        const p = skullPoint(body, phi, theta, 0.008, 0.004)
        const gather = smoothstep(-cos(phi), 0.35, 0.98) * smoothstep(theta, -0.35, 0.4)
        return [
          T.MathUtils.lerp(p[0], 0, gather * 0.85),
          T.MathUtils.lerp(p[1], tieY, gather * 0.55),
          T.MathUtils.lerp(p[2], tieZ, gather * 0.45),
        ]
      }, s < 0 ? [0.15, 0.32, 0.63, 0.79] : [0.65, 0.85, 0.63, 0.73], () => 0)
    }
    // Hair tie band.
    b.addTube(
      [[0, tieY + 0.004, tieZ - 0.004], [0, tieY, tieZ + 0.014], [0, tieY - 0.004, tieZ + 0.028]],
      () => 0.024, 0, 4, 8, [0.47, 0.51, 0.28, 0.38], () => 0,
    )
    // Flowing multi-ribbon trailing ponytail cascading behind head/upper back.
    for (const [wScale, zOff, xOff, uLock] of [
      [1.0, 0, 0, [0.455, 0.525]],
      [0.82, -0.012, -0.014, [0.055, 0.115]],
      [0.82, -0.012, 0.014, [0.885, 0.945]],
    ]) {
      b.addGrid(8, 14, (u, v) => {
        const across = u - 0.5
        const arch = sin(v * pi)
        const width = (0.042 + 0.088 * smoothstep(v, 0.05, 0.65) * (1 - 0.35 * smoothstep(v, 0.72, 1))) * wScale
        const x = across * width + xOff * smoothstep(v, 0.1, 0.6)
        const y = tieY - 0.018 * v - 0.39 * (v ** 1.28)
        const z = tieZ + 0.015 + 0.082 * sin(v * pi * 0.78) + 0.018 * sin(v * 7) * v + zOff - arch * 0.015 * (1 - 4 * across * across)
        return [x, y, z]
      }, [uLock[0], uLock[1], 0.05, 0.45], (_u, v) => smoothstep(v, 0.04, 0.9), () => 0, 2)
    }
  }

  return b.finish()
}

// Procedural styles are fitted to an idealized skull. Push them out wherever the
// actual scalp is larger, so no bare patches show through.
function clearScalp(position, face) {
  const skull = face.attributes.position, index = face.index
  const center = new T.Vector3(0, 0.12, 0), ray = new T.Ray(center.clone())
  const p = new T.Vector3(), hit = new T.Vector3()
  // Sort the skull's triangles by direction so each hair point tests only a few.
  const COLS = 24, ROWS = 12
  const cell = (v) => {
    const col = Math.floor(((Math.atan2(v.x, v.z) / (2 * pi)) + 0.5) * COLS) % COLS
    return min(ROWS - 1, Math.floor((v.y / v.length() + 1) / 2 * ROWS)) * COLS + col
  }
  const cells = Array.from({ length: COLS * ROWS }, () => [])
  const around = new T.Vector3()
  for (let j = 0; j < index.count; j += 3) {
    const corners = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(skull, index.getX(j + k)))
    const near = new Set()
    for (let a = 0; a <= 3; a++)
      for (let b = 0; a + b <= 3; b++) {
        around.set(0, 0, 0).addScaledVector(corners[0], a / 3).addScaledVector(corners[1], b / 3)
          .addScaledVector(corners[2], (3 - a - b) / 3).sub(center)
        near.add(cell(around))
      }
    for (const c of near) cells[c].push(corners)
  }
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).sub(center)
    const reach = p.length()
    if (p.y < -0.05 || reach > 0.17 || reach < 1e-4) continue
    ray.direction.copy(p).divideScalar(reach)
    let far = 0
    for (const corners of cells[cell(p)])
      if (ray.intersectTriangle(...corners, false, hit)) far = max(far, hit.distanceTo(center))
    // Ears stand well proud of the skull; hair passes over them already.
    if (far && far < reach + 0.03 && reach < far + 0.007) p.setLength(far + 0.007)
    position.setXYZ(i, center.x + p.x, center.y + p.y, center.z + p.z)
  }
}

// Compute per-vertex deformation metadata once per base geometry.
function buildDeformMeta(geometry, style, hat) {
  if (hat === 'hood' || !DYNAMIC_STYLES.has(style)) return null
  const pos = geometry.attributes.position
  const rawFlex = geometry.userData.rawFlex
  const rawSide = geometry.userData.rawSide
  const rawPart = geometry.userData.rawPart
  const idx = [], bx = [], by = [], bz = [], flex = [], side = [], part = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    let f = 0, s = x >= 0 ? 1 : -1, p = 0
    if (rawFlex) {
      f = rawFlex[i]
      s = rawSide[i]
      p = rawPart[i]
    } else if (style === 'long' || style === 'waves' || style === 'halfup') {
      f = smoothstep(-y, -0.05, 0.25)
      p = 0
    } else if (style === 'braid') {
      f = smoothstep(-y, -0.05, 0.22)
      p = 2
    }
    if (f > 0.005) {
      idx.push(i)
      bx.push(x)
      by.push(y)
      bz.push(z)
      flex.push(f)
      side.push(s)
      part.push(p)
    }
  }
  if (!idx.length) return null
  return {
    idx: Uint16Array.from(idx),
    bx: Float32Array.from(bx),
    by: Float32Array.from(by),
    bz: Float32Array.from(bz),
    flex: Float32Array.from(flex),
    side: Int8Array.from(side),
    part: Uint8Array.from(part),
  }
}

// Loose waves: long hair swings from side to side more and more toward the ends.
function wave(position) {
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const loose = smoothstep(-y, -0.13, 0.06), turn = Math.atan2(x, z)
    const swing = 0.011 * loose * sin(y * 88 + turn * 2.6), fuller = 1 + 0.1 * loose
    position.setXYZ(i, x * fuller + swing * cos(turn), y, z + swing * sin(turn) * (z > 0 ? 1 : 0.3) + (z > 0 ? 0.008 * loose * (0.5 + 0.5 * sin(y * 88 + turn * 2.6)) : 0))
  }
}

// Lift the fringe above the eyes.
function trimFringe(position) {
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const over = smoothstep(-z, 0.055, 0.08) * (1 - smoothstep(abs(x), 0.052, 0.068))
    if (y < 0.155) position.setY(i, y + (0.155 - y) * 0.72 * over)
  }
}

// Half up: the front locks are drawn behind the ears and tied at the crown.
function sweepBack(position) {
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const low = smoothstep(-y, -0.16, -0.06), front = smoothstep(-z, -0.03, 0.06)
    const tie = exp(-(((y - 0.13) / 0.035) ** 2)) * smoothstep(z, 0.03, 0.09)
    position.setXYZ(i, x * (1 - 0.16 * tie), y, z + low * front * (0.05 - z * 0.75) - 0.012 * tie)
  }
}

const geometries = new Map()
function surface(name, look) {
  const isHair = name !== 'face' && name !== 'high-poly' && !name.startsWith('eyebrow') && !name.startsWith('eyelashes')
  const shape = name === 'face' ? look.face : 'natural'
  const hatFit = isHair ? HAT_FIT(look.hat) : 'none'
  const key = [name, look.body, shape, hatFit, isHair ? look.hair : ''].join('/')
  if (geometries.has(key)) return geometries.get(key)

  let geometry
  if (PROCEDURAL_HAIR[name]) {
    geometry = buildProceduralHair(name, look.body, look.hat)
    clearScalp(geometry.attributes.position, surface('face', { ...look, face: 'natural' }))
    fitHat(geometry.attributes.position, look.body, look.hat, name)
    geometry.computeVertexNormals()
    geometry.userData.deform = buildDeformMeta(geometry, name, look.hat)
  } else {
    const { index, uv, xyz } = parts.get(name)
    const start = look.body === 'male' ? 0 : xyz.length / 2
    const decode = stream => new T.BufferAttribute(Float32Array.from(stream, n => n / 50000), 3)
    const position = decode(xyz[start])
    if (isHair) {
      if (look.hair === 'waves') wave(position)
      if (look.hair === 'halfup') sweepBack(position)
      if (look.hair === 'bob' || look.hair === 'parted') trimFringe(position)
      fitHat(position, look.body, look.hat, look.hair)
      clearScalp(position, surface('face', { ...look, face: 'natural' }))
    }
    if (shape !== 'natural') {
      // Keep eye sockets, brow attachments and the neck seam in place.
      const angular = shape === 'angular'
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        const front = T.MathUtils.smoothstep(-z, 0.01, 0.065)
        const jaw = front * Math.exp(-(((y - 0.032) / 0.042) ** 2))
        const cheek = front * Math.exp(-(((y - 0.074) / 0.026) ** 2))
        position.setX(i, x * (1 + jaw * (angular ? 0.088 : -0.06) + cheek * (angular ? -0.025 : 0.075)))
        position.setY(i, y + (angular ? -0.004 : 0.006) * jaw)
        position.setZ(i, z + (angular ? -0.005 : 0.004) * jaw)
      }
    }
    geometry = new T.BufferGeometry()
    geometry.setIndex(index)
    geometry.setAttribute('uv', uv)
    geometry.setAttribute('position', position)
    geometry.computeVertexNormals()
    if (xyz.length === 4) {
      geometry.morphTargetsRelative = true
      geometry.morphAttributes.position = [decode(xyz[start + 1])]
    }
    if (isHair) {
      geometry.userData.deform = buildDeformMeta(geometry, look.hair, look.hat)
    }
  }
  geometries.set(key, geometry)
  return geometry
}

// Per-traveler deformable hair clone sharing index/uv buffers while owning
// its own position and normal arrays.
function cloneDeformable(base) {
  const g = new T.BufferGeometry()
  g.setIndex(base.getIndex())
  g.setAttribute('uv', base.getAttribute('uv'))
  g.setAttribute('position', base.getAttribute('position').clone())
  g.setAttribute('normal', base.getAttribute('normal').clone())
  g.userData.deform = base.userData.deform
  return g
}

function createHairUpdater(geometry, style) {
  const meta = geometry.userData.deform
  if (!meta) return () => {}
  const pos = geometry.attributes.position
  const { idx, bx, by, bz, flex, side, part } = meta
  const isLongSingle = style === 'long' || style === 'waves' || style === 'halfup' || style === 'braid' || style === 'ponytail'
  const isCurlyOrBob = style === 'curly' || style === 'bob'

  return function updateHair(state = {}) {
    const {
      headX = 0, headY = 0, neckX = 0, spineX = 0,
      walkW = 0, run = 0, airW = 0,
      seated = 0, seatKind = null, t = 0,
      hasCloak = false, hasScarf = false, hasHood = false,
      female = false,
    } = state
    if (hasHood) return

    const pitch = headX + neckX + spineX * 0.45
    const yaw = headY
    const flow = walkW * (0.45 + 0.55 * run) + airW * 0.55
    const seatW = clamp(seated, 0, 1)
    const seatSweep = seatKind === 'bench' ? seatW : seatKind ? seatW * 0.72 : 0
    const swayFreq = 3.2 + 3.4 * run
    const swayAmp = (0.011 + 0.022 * run) * walkW + 0.015 * airW
    const scarfR = hasScarf ? (female ? 0.128 : 0.138) : 0.068

    for (let k = 0; k < idx.length; k++) {
      const i = idx[k]
      const x0 = bx[k], y0 = by[k], z0 = bz[k]
      const w = flex[k]
      const pKind = part[k]
      const s = side[k]

      let x = x0, y = y0, z = z0

      // Counter-tilt lower hair toward world gravity when the head pitches/turns.
      const pivotY = 0.085
      const dy = y - pivotY
      const tilt = -pitch * (isCurlyOrBob ? 0.32 : 0.68) * w
      if (abs(tilt) > 0.001 && dy < 0) {
        const ct = cos(tilt), st = sin(tilt)
        const ny = pivotY + dy * ct - z * st
        const nz = dy * st + z * ct
        y = ny
        z = nz
      }

      // Head yaw inertia & shoulder deflection: keep back hair from stabbing opposite shoulder.
      const yawShift = -yaw * (pKind === 1 ? 0.032 : 0.048) * w
      x += yawShift

      // Walk/run/air sway and ripple.
      const wave = sin(t * swayFreq - y * 6.5 + x0 * 5)
      if (!isCurlyOrBob) {
        x += wave * swayAmp * w + sin(t * 1.4 + s) * 0.004 * w
        const trail = (0.028 + 0.075 * run) * walkW + 0.055 * airW
        if (pKind === 1) {
          // Front twinbraids bounce softly outward/forward when running.
          z -= (0.012 + 0.035 * run) * walkW * w + 0.028 * airW * w
          y += (0.014 * run * walkW + 0.03 * airW) * w * abs(wave)
        } else {
          z += trail * w + 0.012 * flow * w * cos(t * swayFreq * 1.1 - y * 5)
          y += (0.014 * run * walkW + 0.035 * airW) * w
        }
      } else {
        x += wave * swayAmp * 0.4 * w
        y += (0.008 * run * walkW + 0.018 * airW) * w * abs(wave)
        z += 0.015 * flow * w
      }

      // Cloak & scarf clearance while standing/moving.
      if (hasCloak && pKind !== 1 && y < -0.04 && z > 0.05) {
        const cloakClear = smoothstep(-y, 0.04, 0.22) * (1 - seatSweep * 0.85)
        z += 0.045 * cloakClear
      }
      if (hasScarf && y < 0.01 && y > -0.15) {
        const r = hypot(x, z)
        if (r > 0.001 && r < scarfR) {
          const push = (scarfR - r) * smoothstep(0.01, -0.05, y)
          x += (x / r) * push
          z += (z / r) * push
        }
      }

      // Seated interaction: sweep back hair forward over shoulders so it clears
      // bench backrests, cushions, cloaks, and gowns; keep twinbraids resting on chest.
      if (seatSweep > 0.001) {
        if (pKind === 1) {
          // Twinbraids: drape cleanly forward above bodice/lap.
          x += s * 0.015 * w * seatW
          y += 0.048 * w * seatW
          z -= 0.028 * w * seatW
        } else if (isLongSingle || pKind === 2) {
          // Continuous back hair (long, braid, ponytail, halfup tail): sweep over left shoulder.
          x = x * (1 - 0.48 * w * seatSweep) - 0.122 * w * seatSweep
          z -= 0.255 * w * seatSweep
          y += 0.088 * w * seatSweep
        } else if (pKind === 3) {
          // Split waves/halfup curtains: part smoothly over both left & right shoulders.
          const shTarget = s * 0.128
          x = T.MathUtils.lerp(x, shTarget, 0.68 * w * seatSweep)
          // Come to rest on the chest; locks already in front stay where they hang.
          z = T.MathUtils.lerp(z, min(z, -0.125), w * seatSweep)
          y += 0.02 * w * seatSweep
        }
      }

      // Keep hair outside neck/scarf & female/male bodice torso envelope.
      if (y < -0.03) {
        const rNeck = hypot(x, z)
        const minNeck = hasScarf && y > -0.14 ? scarfR : 0.068
        if (rNeck > 0.001 && rNeck < minNeck) {
          x *= minNeck / rNeck
          z *= minNeck / rNeck
        }
      }
      if (y < -0.1 && z < -0.01 && abs(x) < 0.125) {
        const bust = female ? 0.026 * exp(-(((y + 0.24) / 0.09) ** 2)) : 0.008
        const frontLimit = -0.118 - bust
        if (z > frontLimit) z = frontLimit
      }
      if (seatKind === 'bench' && seatW > 0.05 && y < 0.04 && z > 0.115) {
        // Hard bench backrest clearance in torso-aligned range.
        const excess = (z - 0.115) * seatW
        z -= excess
        y += excess * 0.35
      }

      pos.setXYZ(i, x, y, z)
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

// Use the luminance of the strand textures for shading while the player's
// color controls the pigment. Keep the original transparency around each lock.
function fibers(map, color, brightness, fine = false) {
  const material = new T.MeshStandardMaterial({
    map, color, roughness: 0.79, side: T.DoubleSide,
    transparent: fine, depthWrite: !fine, alphaTest: fine ? 0.025 : 0.33,
    alphaToCoverage: !fine,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.strength = { value: brightness }
    shader.fragmentShader = 'uniform float strength;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 strand = texture2D(map, vMapUv);
      float grain = dot(strand.rgb, vec3(0.35, 0.55, 0.10));
      diffuseColor.rgb *= clamp(pow(grain * strength, 0.7), 0.16, 2.4);
      diffuseColor.a *= strand.a;
    `)
  }
  return material
}

function eyes(look) {
  const material = new T.MeshStandardMaterial({ map: textures.eye, roughness: 0.24 })
  material.onBeforeCompile = shader => {
    shader.uniforms.iris = { value: new T.Color(EYE_COLORS[look.eyes]) }
    shader.fragmentShader = 'uniform vec3 iris;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 p = vMapUv - (vMapUv.x > 0.5 ? vec2(0.706, 0.701) : vec2(0.29, 0.29));
      float r = length(p);
      float mask = smoothstep(0.034,0.041,r) * (1.0-smoothstep(0.098,0.112,r));
      diffuseColor.rgb = mix(diffuseColor.rgb, iris * (0.35 + 4.8*diffuseColor.r), mask);
      diffuseColor.rgb += 0.85 * (1.0-smoothstep(0.006,0.016,length(p-vec2(0.031,0.039))));
    `)
  }
  return material
}

/** Bare skin for the neck, or for the hands with their own map. */
export function skinMaterial(look, map) {
  const material = skin({ ...look, beard: 'none' })
  if (map) material.map = map
  return material
}

function skin(look) {
  const tint = new T.Color(SKIN_TONES[look.skin])
  const reference = new T.Color(look.body === 'male' ? '#e1a787' : '#daaf96')
  tint.setRGB(tint.r / reference.r, tint.g / reference.g, tint.b / reference.b)
  const material = new T.MeshStandardMaterial({ map: textures[look.body], color: tint, roughness: 0.68 })
  if (look.beard === 'none') return material
  // Follow the jaw and upper lip in head space. The same mask controls the
  // extra volume of a full beard and short, close-cropped stubble.
  material.onBeforeCompile = shader => {
    shader.uniforms.fullBeard = { value: look.beard === 'full' ? 1 : 0 }
    shader.uniforms.beardColor = { value: new T.Color(look.hairColor) }
    shader.vertexShader = 'varying vec3 facePoint; uniform float fullBeard;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        facePoint = position;
        float chin = (1.0-smoothstep(0.0,0.036,position.y))*smoothstep(0.04,0.085,-position.z);
        transformed += fullBeard * chin * vec3(position.x*0.15,-0.021,-0.008);
      `)
    shader.fragmentShader = 'varying vec3 facePoint; uniform float fullBeard; uniform vec3 beardColor;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float x = abs(facePoint.x), y = facePoint.y, depth = -facePoint.z;
        float fuzz = fract(sin(dot(floor(facePoint.xy*vec2(2400.,1250.)),vec2(12.9898,78.233))) * 43758.5453);
        float edge = 0.028 + smoothstep(0.015,0.074,x)*0.04 + 0.003*fuzz;
        float jaw = (1.0-smoothstep(edge-0.004,edge+0.003,y)) * smoothstep(0.006,0.041,depth);
        jaw *= mix(smoothstep(0.055,0.08,depth),1.0,smoothstep(-0.01,0.007,y));
        float upperLip = 1.0-smoothstep(0.003,0.008,abs(y-0.051+0.011*smoothstep(0.0,0.029,x)));
        float side = smoothstep(0.018,0.026,x) * (1.0-smoothstep(0.038,0.044,y));
        float moustache = max(upperLip,side) * (1.0-smoothstep(0.024,0.034,x)) * smoothstep(0.086,0.104,depth);
        float coverage = max(jaw,moustache) * (fullBeard > 0.5 ? 0.96 : 0.25+fuzz*0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb,beardColor*(0.45+fuzz),coverage);
      `)
  }
  return material
}

export function addPortrait(head, look, materials) {
  const add = (name, material, cloneForDeform = false) => {
    materials.push(material)
    const base = surface(name, look)
    const geo = cloneForDeform && base.userData.deform ? cloneDeformable(base) : base
    const mesh = new T.Mesh(geo, material)
    head.add(mesh)
    return mesh
  }
  const face = add('face', skin(look))
  add('high-poly', eyes(look))
  const arch = look.body === 'female'
  const browColor = new T.Color(look.hairColor).multiplyScalar(0.5)
  add(arch ? 'eyebrow002' : 'eyebrow004', fibers(arch ? textures.browArch : textures.browStraight, browColor, 175, true))
  const lids = add('eyelashes01', fibers(textures.lashes, '#321c19', 110, true))

  let updateHair = () => {}
  const packed = PACKED_HAIR[look.hair]
  const proc = PROCEDURAL_HAIR[look.hair]
  if (packed) {
    const hairMesh = add(packed[0], fibers(textures[packed[1]], look.hairColor, packed[2]), true)
    updateHair = createHairUpdater(hairMesh.geometry, look.hair)
  } else if (proc) {
    const hairMesh = add(look.hair, fibers(textures[proc[0]], look.hairColor, proc[1]), true)
    updateHair = createHairUpdater(hairMesh.geometry, look.hair)
  }

  const blink = amount => {
    face.morphTargetInfluences[0] = amount
    lids.morphTargetInfluences[0] = amount
  }
  return { blink, updateHair }
}
