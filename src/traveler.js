import * as T from 'three'
import { paint, rand, soft, halo, ribbed } from './art.js'
import { SKIN_TONES, avatarFromTint, sanitizeAvatar } from './avatar.js'

// A traveler is a small jointed figure built from simple shapes. Every joint
// is a pivot so the body can be posed like a person: hips, knees, ankles,
// shoulders, elbows, wrists, spine, neck and head. The figure faces -Z.

const { sin, cos, abs, min, max, exp, atan2, PI: pi } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const damp = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt))
const smooth = (x) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
const angleDiff = (a, b) => atan2(sin(a - b), cos(a - b))

const SPHERE = new T.SphereGeometry(1, 20, 14)
const BEAD = new T.SphereGeometry(1, 10, 8)
const strawMap = paint(512, 128, (c, w, h) => {
  c.fillStyle = '#bb743d'
  c.fillRect(0, 0, w, h)
  for (let j = 0; j < 256; j++) {
    c.fillStyle = rand() < 0.5 ? '#ffe8a36b' : '#49183777'
    c.fillRect(j * 2, 0, rand(0.5, 2), h)
  }
  for (let j = 0; j < 20; j++) {
    c.fillStyle = '#30142988'
    c.fillRect(0, j * 7, w, 1.1)
  }
})

// Built at male height; a female figure is narrower, has wider hips and is
// scaled down slightly as a whole.
const FRAMES = {
  male: {
    scale: 1,
    hipW: 0.096,
    shoulderW: 0.19,
    chestX: 1.18,
    chestZ: 0.74,
    torso: [[0.13, -0.08], [0.135, 0], [0.147, 0.1], [0.166, 0.22], [0.175, 0.31], [0.165, 0.37], [0.118, 0.43], [0.058, 0.46], [0.001, 0.465]],
    pelvis: [[0.001, -0.14], [0.08, -0.135], [0.134, -0.09], [0.15, -0.02], [0.14, 0.04], [0.13, 0.07]],
    thigh: [0.08, 0.06],
    calf: [0.057, 0.036],
    upperArm: [0.05, 0.039],
    forearm: [0.041, 0.029],
    neck: 0.054,
    head: [0.102, 0.124, 0.114],
    hand: 0.04,
  },
  female: {
    scale: 0.955,
    hipW: 0.1,
    shoulderW: 0.168,
    chestX: 1.13,
    chestZ: 0.74,
    torso: [[0.14, -0.08], [0.122, 0], [0.118, 0.1], [0.138, 0.22], [0.146, 0.31], [0.138, 0.37], [0.1, 0.43], [0.05, 0.455], [0.001, 0.46]],
    pelvis: [[0.001, -0.14], [0.09, -0.135], [0.15, -0.09], [0.168, -0.02], [0.155, 0.04], [0.14, 0.07]],
    thigh: [0.083, 0.057],
    calf: [0.053, 0.032],
    upperArm: [0.041, 0.032],
    forearm: [0.034, 0.025],
    neck: 0.046,
    head: [0.097, 0.118, 0.11],
    hand: 0.034,
  },
}
const HIP_HEIGHT = 0.94
const HIP_JOINT = -0.06

function sidePose() {
  return { hipX: 0, hipZ: 0, kneeX: 0, ankleX: 0, shX: 0, shY: 0, shZ: 0, elX: 0, elY: 0, wrX: 0 }
}
function newPose() {
  return {
    bodyY: 0, bodyX: 0, bodyPitch: 0, bodyRoll: 0,
    pelvisX: 0, pelvisY: 0, pelvisZ: 0,
    spineX: 0, spineY: 0, spineZ: 0, chestX: 0,
    neckX: 0, headX: 0, headY: 0, headZ: 0,
    r: sidePose(), l: sidePose(),
  }
}
function copyPose(dst, src) {
  for (const k in src) {
    if (typeof src[k] === 'object') copyPose(dst[k], src[k])
    else dst[k] = src[k]
  }
  return dst
}
function blendPose(out, target, w) {
  for (const k in out) {
    if (typeof out[k] === 'object') blendPose(out[k], target[k], w)
    else out[k] += (target[k] - out[k]) * w
  }
  return out
}

function drawEmblem(c, kind, cx, cy, r, ink) {
  c.save()
  c.translate(cx, cy)
  c.strokeStyle = ink
  c.fillStyle = ink
  c.lineWidth = r * 0.07
  if (kind === 'star') {
    for (let i = 0; i < 8; i++) {
      c.rotate(pi / 4)
      c.beginPath()
      c.moveTo(0, -r)
      c.lineTo(r * 0.18, -r * 0.5)
      c.lineTo(0, -r * 0.18)
      c.lineTo(-r * 0.18, -r * 0.5)
      c.closePath()
      if (i % 2) c.fill()
      else c.stroke()
    }
    c.beginPath()
    c.arc(0, 0, r * 1.12, 0, pi * 2)
    c.stroke()
  } else if (kind === 'sun') {
    c.beginPath()
    c.arc(0, 0, r * 0.42, 0, pi * 2)
    c.fill()
    for (let i = 0; i < 12; i++) {
      c.rotate(pi / 6)
      c.beginPath()
      c.moveTo(-r * 0.09, -r * 0.55)
      c.lineTo(0, -r * (i % 2 ? 0.85 : 1.05))
      c.lineTo(r * 0.09, -r * 0.55)
      c.fill()
    }
  } else if (kind === 'crown') {
    c.beginPath()
    c.moveTo(-r * 0.8, r * 0.45)
    c.lineTo(-r * 0.8, -r * 0.25)
    c.lineTo(-r * 0.45, r * 0.05)
    c.lineTo(0, -r * 0.6)
    c.lineTo(r * 0.45, r * 0.05)
    c.lineTo(r * 0.8, -r * 0.25)
    c.lineTo(r * 0.8, r * 0.45)
    c.closePath()
    c.fill()
    for (const x of [-0.8, 0, 0.8]) {
      c.beginPath()
      c.arc(r * x, x ? -r * 0.36 : -r * 0.72, r * 0.11, 0, pi * 2)
      c.fill()
    }
  } else if (kind === 'tree') {
    c.lineCap = 'round'
    c.lineWidth = r * 0.14
    c.beginPath()
    c.moveTo(0, r)
    c.lineTo(0, -r * 0.1)
    c.stroke()
    c.lineWidth = r * 0.08
    for (const [x, y] of [[-0.6, -0.5], [0.6, -0.5], [-0.3, -0.85], [0.3, -0.85], [0, -0.95]]) {
      c.beginPath()
      c.moveTo(0, -r * 0.05)
      c.quadraticCurveTo(r * x * 0.3, -r * 0.4, r * x, r * y)
      c.stroke()
      c.beginPath()
      c.arc(r * x, r * y, r * 0.16, 0, pi * 2)
      c.fill()
    }
  }
  c.restore()
}

// An open tube of cloth hanging from the waist. Each frame its vertices are
// swung with the legs, so a tunic or gown moves as the knees come forward.
function skirt(parent, material, { yTop, length, rTop, rBot, sx, sz, follow, flare }) {
  const geometry = new T.CylinderGeometry(rTop, rBot, length, 22, 5, true)
  geometry.translate(0, yTop - length / 2, 0)
  geometry.scale(sx, 1, sz)
  const base = geometry.attributes.position.array.slice()
  const mesh = new T.Mesh(geometry, material)
  parent.add(mesh)
  mesh.frustumCulled = false
  function update(hipR, hipL, back, t, spread) {
    const pos = geometry.attributes.position
    const arr = pos.array
    for (let i = 0; i < arr.length; i += 3) {
      const x = base[i],
        y = base[i + 1],
        z = base[i + 2]
      const h = clamp((yTop - y) / length, 0, 1)
      const wR = clamp(0.5 + x / 0.16, 0, 1)
      const a = (wR * hipR + (1 - wR) * hipL) * follow * smooth(h * 1.8)
      const dy = y - HIP_JOINT
      const ca = cos(a),
        sa = sin(a)
      const f = 1 + (flare + spread) * h * h
      arr[i] = x * f + 0.012 * h * sin(t * 2.3 + z * 20)
      arr[i + 1] = HIP_JOINT + dy * ca - z * sa
      arr[i + 2] = (dy * sa + z * ca) * f + back * h * h
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, geometry, update }
}

export function traveler(options = {}) {
  const geometries = []
  const materials = []
  const track = (thing, list) => (list.push(thing), thing)
  const look =
    options.avatar && typeof options.avatar === 'object'
      ? sanitizeAvatar(options.avatar)
      : options.color !== undefined && options.color !== null
        ? avatarFromTint(options.color)
        : sanitizeAvatar(null)
  const F = FRAMES[look.body]
  const female = look.body === 'female'

  const cache = new Map()
  function mat(hex, extra = {}) {
    const key = hex + JSON.stringify(extra)
    if (!cache.has(key)) {
      cache.set(key, track(new T.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, ...extra }), materials))
    }
    return cache.get(key)
  }
  const skinHex = SKIN_TONES[look.skin]
  const skin = mat(skinHex, { roughness: 0.7 })
  const hairMat = mat(look.hairColor, { roughness: 0.6, side: T.DoubleSide })
  const top = mat(look.topColor)
  const lowerMat = mat(look.lowerColor)
  const boots = mat(look.boots, { roughness: 0.55 })
  const trim = mat(look.trim, { roughness: 0.4, metalness: 0.25 })
  const leather = mat('#4a2a20', { roughness: 0.6 })
  const cloth = (hex) => mat(hex, { side: T.DoubleSide })

  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function ball(parent, x, y, z, sx, sy, sz, material, geo = SPHERE) {
    const m = mesh(parent, geo, material, x, y, z)
    m.scale.set(sx, sy, sz)
    return m
  }
  function pivot(parent, x, y, z) {
    const g = new T.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }
  function limb(parent, length, rTop, rBot, material, y0 = 0) {
    const g = track(new T.CylinderGeometry(rTop, rBot, length, 14, 1), geometries)
    return mesh(parent, g, material, 0, y0 - length / 2, 0)
  }
  function lathe(parent, profile, material, sx, sz) {
    const g = track(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 22), geometries)
    const m = mesh(parent, g, material)
    m.scale.set(sx, 1, sz)
    return m
  }
  function partSphere(parent, material, scale, pos, phiStart, phiLength, thetaStart, thetaLength) {
    const g = track(new T.SphereGeometry(1, 22, 14, phiStart, phiLength, thetaStart, thetaLength), geometries)
    const m = mesh(parent, g, material, ...pos)
    m.scale.set(...scale)
    return m
  }

  // Skeleton
  const root = new T.Group()
  const model = pivot(root, 0, 0, 0)
  model.scale.setScalar(F.scale)
  const body = pivot(model, 0, HIP_HEIGHT, 0)
  const pelvis = pivot(body, 0, 0, 0)
  const spine = pivot(pelvis, 0, 0.08, 0)
  const chest = pivot(spine, 0, 0.26, 0)
  const neck = pivot(chest, 0, 0.18, 0)
  const head = pivot(neck, 0, 0.085, 0)
  const sides = {}
  for (const [name, s] of [['r', 1], ['l', -1]]) {
    const hip = pivot(pelvis, s * F.hipW, HIP_JOINT, 0)
    const knee = pivot(hip, 0, -0.42, 0)
    const ankle = pivot(knee, 0, -0.4, 0)
    const shoulder = pivot(chest, s * F.shoulderW, 0.13, 0.005)
    const elbow = pivot(shoulder, 0, -0.29, 0)
    elbow.rotation.order = 'YXZ'
    const wrist = pivot(elbow, 0, -0.255, 0)
    sides[name] = { s, hip, knee, ankle, shoulder, elbow, wrist }
  }

  // Legs, trousers and boots
  const gown = look.lower === 'gown'
  for (const { s, hip, knee, ankle } of Object.values(sides)) {
    limb(hip, 0.43, F.thigh[0], F.thigh[1], lowerMat)
    ball(knee, 0, 0, 0, F.thigh[1] * 0.98, F.thigh[1] * 0.98, F.thigh[1] * 0.98, lowerMat)
    limb(knee, 0.2, F.calf[0], F.calf[0] * 0.9, lowerMat)
    limb(knee, 0.24, F.calf[0] * 1.08, F.calf[1] * 1.12, boots, -0.17)
    mesh(knee, track(new T.CylinderGeometry(F.calf[0] * 1.16, F.calf[0] * 1.1, 0.035, 14), geometries), boots, 0, -0.165, 0)
    ball(ankle, 0, -0.012, 0, F.calf[1] * 1.1, F.calf[1] * 1.1, F.calf[1] * 1.1, boots)
    ball(ankle, 0, -0.03, -0.055, 0.047, 0.036, 0.118, boots)
    ball(ankle, 0, -0.058, -0.04, 0.05, 0.012, 0.125, mat('#1d1519'))
    hip.userData.side = s
  }
  lathe(pelvis, female ? FRAMES.female.pelvis : F.pelvis, lowerMat, 1.08, 0.8)

  // Torso and the details on it
  lathe(spine, F.torso, top, F.chestX, F.chestZ)
  if (female) {
    for (const s of [-1, 1]) ball(spine, s * 0.06, 0.25, -0.085, 0.07, 0.066, 0.058, top)
  }
  const belt = mesh(spine, track(new T.CylinderGeometry(0.132, 0.134, 0.05, 22), geometries), leather, 0, -0.035, 0)
  belt.scale.set(F.chestX * (female ? 0.94 : 1), 1, F.chestZ * 1.05)
  ball(spine, 0, -0.035, -0.1, 0.026, 0.02, 0.008, trim)
  const buttonCount = look.top === 'doublet' ? 5 : 3
  for (let i = 0; i < buttonCount; i++) {
    const y = 0.06 + i * (look.top === 'doublet' ? 0.065 : 0.1)
    const z = -(female && y > 0.18 && y < 0.32 ? 0.142 : 0.128) * (y > 0.33 ? 0.9 : 1)
    ball(spine, 0, y, z, 0.011, 0.011, 0.007, trim, BEAD)
  }
  const collar = mesh(chest, track(new T.TorusGeometry(F.neck * 1.25, 0.016, 8, 22), geometries), trim, 0, 0.175, 0)
  collar.rotation.x = pi / 2
  limb(neck, 0.13, F.neck, F.neck * 1.12, skin, 0.1)

  // Tunic or doublet hem, and a gown below it
  const hems = []
  if (gown) {
    hems.push(skirt(pelvis, cloth(look.lowerColor), {
      yTop: 0.05, length: 0.93, rTop: female ? 0.14 : 0.13, rBot: 0.35, sx: 1.08, sz: 0.88, follow: 0.62, flare: 0.08,
    }))
  }
  hems.push(skirt(pelvis, cloth(look.topColor), look.top === 'tunic'
    ? { yTop: 0.07, length: 0.36, rTop: 0.14, rBot: 0.205, sx: 1.12, sz: 0.84, follow: 0.85, flare: 0.12 }
    : { yTop: 0.07, length: 0.15, rTop: 0.14, rBot: 0.165, sx: 1.12, sz: 0.84, follow: 0.85, flare: 0.08 }))

  for (const hem of hems) geometries.push(hem.geometry)

  // Arms
  for (const { shoulder, elbow, wrist } of Object.values(sides)) {
    ball(shoulder, 0, -0.02, 0, F.upperArm[0] * 1.25, F.upperArm[0] * 1.15, F.upperArm[0] * 1.2, top)
    limb(shoulder, 0.3, F.upperArm[0], F.upperArm[1], top)
    ball(elbow, 0, 0, 0, F.upperArm[1], F.upperArm[1], F.upperArm[1], top)
    limb(elbow, 0.23, F.forearm[0], F.forearm[1], top)
    const cuff = mesh(elbow, track(new T.CylinderGeometry(F.forearm[1] * 1.3, F.forearm[1] * 1.35, 0.04, 14), geometries), trim, 0, -0.215, 0)
    cuff.userData.cuff = true
    ball(wrist, 0, -0.045, -0.004, F.hand * 0.75, F.hand * 1.25, F.hand * 0.45, skin)
    ball(wrist, 0, -0.095, -0.01, F.hand * 0.62, F.hand * 0.55, F.hand * 0.4, skin)
    const thumb = ball(wrist, 0, -0.04, -0.03, F.hand * 0.22, F.hand * 0.55, F.hand * 0.22, skin)
    thumb.rotation.x = 0.5
  }

  // Head and face
  const [hx, hy, hz] = F.head
  const hc = 0.105
  ball(head, 0, hc, 0, hx, hy, hz, skin)
  ball(head, 0, hc - 0.058, -0.022, hx * (female ? 0.74 : 0.84), 0.064, hz * (female ? 0.76 : 0.82), skin)
  for (const s of [-1, 1]) ball(head, s * hx * 0.97, hc - 0.005, 0.004, 0.017, 0.028, 0.012, skin)
  ball(head, 0, hc - 0.008, -hz * 0.99, 0.013, 0.021, 0.017, mat(skinHex, { roughness: 0.6 }))
  const jawZ = hz * (female ? 0.76 : 0.82)
  ball(head, 0, hc - 0.05, -0.021 - jawZ, female ? 0.02 : 0.022, 0.006, 0.006, mat(female ? '#a8545a' : '#8a4c46'))
  const eyes = []
  const eyeWhite = mat('#f4f1ea', { roughness: 0.3 })
  const iris = mat('#2b1d17', { roughness: 0.2 })
  for (const s of [-1, 1]) {
    const eye = pivot(head, s * 0.035, hc + 0.017, -hz * 0.86)
    ball(eye, 0, 0, 0, 0.016, 0.0125, 0.009, eyeWhite)
    ball(eye, 0, 0, -0.008, 0.0085, 0.0085, 0.004, iris)
    eyes.push(eye)
    const brow = ball(head, s * 0.037, hc + 0.042, -hz * 0.9, 0.021, female ? 0.0035 : 0.005, 0.006, hairMat)
    brow.rotation.z = -s * (female ? 0.16 : 0.08)
    if (female) {
      const lash = ball(eye, s * 0.006, 0.009, -0.004, 0.016, 0.0025, 0.004, mat('#1a1214'))
      lash.rotation.z = -s * 0.2
    }
  }

  // Hair
  const hood = look.hat === 'hood'
  const hairScale = look.hair === 'shaved' ? 1.02 : 1.07
  const hairCapMat = look.hair === 'shaved'
    ? mat('#' + new T.Color(look.hairColor).lerp(new T.Color(skinHex), 0.45).getHexString(), { roughness: 0.8 })
    : hairMat
  let braid = null
  if (!hood || look.hair === 'long') {
    const cap = [hx * hairScale, hy * hairScale, hz * hairScale]
    partSphere(head, hairCapMat, cap, [0, hc + 0.006, 0.006], 0, pi * 2, 0, look.hair === 'shaved' ? pi * 0.3 : pi * 0.36)
    const nape = { short: 0.68, shaved: 0.64, long: 0.86, braid: 0.74, bun: 0.72 }[look.hair]
    partSphere(head, hairCapMat, cap, [0, hc + 0.006, 0.01], -0.08, pi + 0.16, 0, pi * nape)
  }
  if (look.hair === 'long') {
    const drape = track(new T.CapsuleGeometry(0.07, female ? 0.24 : 0.14, 4, 12), geometries)
    const back = mesh(head, drape, hairMat, 0, hc - (female ? 0.17 : 0.12), hz * 0.72)
    back.scale.set(1.35, 1, 0.45)
    for (const s of [-1, 1]) {
      const lock = mesh(head, track(new T.CapsuleGeometry(0.022, female ? 0.17 : 0.1, 3, 8), geometries), hairMat, s * hx * 0.86, hc - 0.08, -0.02)
      lock.rotation.z = s * 0.08
    }
  } else if (look.hair === 'braid') {
    braid = pivot(head, 0, hc - 0.07, hz * 0.95)
    let link = braid
    for (let i = 0; i < 6; i++) {
      ball(link, 0, -0.022, 0, 0.026 - i * 0.002, 0.03, 0.024 - i * 0.002, hairMat)
      link = pivot(link, 0, -0.044, 0)
    }
    ball(link, 0, 0.005, 0, 0.014, 0.012, 0.014, trim)
  } else if (look.hair === 'bun' && !hood) {
    ball(head, 0, hc + 0.09, hz * 0.8, 0.058, 0.052, 0.055, hairMat)
  }
  if (look.beard !== 'none') {
    const full = look.beard === 'full'
    const beardMat = full ? hairMat : mat(look.hairColor, { transparent: true, opacity: 0.42, roughness: 0.9 })
    const s = full ? 1.1 : 1.025
    partSphere(head, beardMat, [hx * s, hy * s, hz * s], [0, hc, 0], pi * 0.92, pi * 1.16, pi * 0.56, pi * 0.3)
    ball(head, 0, hc - 0.07, -0.055, hx * 0.68 * s, 0.07 * s, hz * 0.6 * s, beardMat)
    if (full) {
      ball(head, 0, hc - 0.115, -0.06, 0.05, 0.05, 0.045, beardMat)
      const stache = ball(head, 0, hc - 0.037, -hz * 0.93, 0.032, 0.009, 0.01, beardMat)
      stache.rotation.x = 0.2
    }
  }

  // Headwear
  if (look.hat === 'straw') {
    const tint = look.hatColor === '#bb743d' ? 0xffffff : new T.Color(look.hatColor).lerp(new T.Color(0xffffff), 0.35)
    const straw = track(new T.MeshStandardMaterial({ map: strawMap, color: tint, roughness: 0.9 }), materials)
    const hat = pivot(head, 0, hc + 0.1, 0.008)
    hat.rotation.x = -0.08
    mesh(hat, track(new T.CylinderGeometry(0.06, 0.36, 0.17, 40), geometries), straw, 0, 0.065, 0)
    mesh(hat, track(new T.CylinderGeometry(0.36, 0.364, 0.018, 40), geometries), mat('#4c2330'), 0, -0.02, 0)
    mesh(hat, track(new T.CylinderGeometry(0.12, 0.13, 0.024, 30), geometries), mat(look.scarfColor), 0, 0.12, 0)
    ball(hat, 0, 0.158, 0, 0.032, 0.024, 0.032, trim)
  } else if (look.hat === 'felt') {
    const felt = mat(look.hatColor, { roughness: 0.75 })
    const hat = pivot(head, 0, hc + 0.095, 0.005)
    hat.rotation.set(-0.06, 0, 0.05)
    mesh(hat, track(new T.CylinderGeometry(0.098, 0.112, 0.13, 30), geometries), felt, 0, 0.07, 0)
    ball(hat, 0, 0.135, 0, 0.098, 0.028, 0.098, felt)
    mesh(hat, track(new T.CylinderGeometry(0.235, 0.24, 0.012, 36), geometries), felt, 0, 0.004, 0)
    mesh(hat, track(new T.CylinderGeometry(0.114, 0.115, 0.032, 30), geometries), trim, 0, 0.03, 0)
  } else if (hood) {
    const fabric = cloth(look.hatColor)
    partSphere(head, fabric, [hx * 1.28, hy * 1.2, hz * 1.3], [0, hc + 0.012, 0.012], pi * 1.72, pi * 1.56, 0, pi * 0.8)
    const mantle = mesh(chest, track(new T.CylinderGeometry(0.1, 0.27, 0.17, 24, 1, true), geometries), fabric, 0, 0.12, 0.01)
    mantle.scale.z = 0.82
    ball(chest, 0, 0.19, -0.115, 0.022, 0.022, 0.012, trim)
  } else if (look.hat === 'circlet') {
    const band = mesh(head, track(new T.TorusGeometry(1, 0.06, 8, 40), geometries), trim, 0, hc + 0.045, 0.004)
    band.scale.set(hx * 1.04, hz * 1.04, 0.16)
    band.rotation.x = pi / 2 - 0.1
    ball(head, 0, hc + 0.06, -hz * 1.03, 0.012, 0.016, 0.008, mat(look.scarfColor, { roughness: 0.2, metalness: 0.3 }))
  }

  // Scarf wrapped at the neck, with two tails behind
  const tails = []
  if (look.scarf === 'scarf') {
    const scarfMat = mat(look.scarfColor)
    for (let j = 0; j < 3; j++) {
      const wrap = ball(chest, 0, 0.17 + j * 0.03, 0.004, F.neck * (2.25 - j * 0.15), 0.035, F.neck * 2.05, scarfMat)
      wrap.rotation.z = (j - 1) * 0.12
    }
    const tailMat = [cloth(look.scarfColor), cloth('#' + new T.Color(look.scarfColor).multiplyScalar(0.78).getHexString())]
    for (let k = 0; k < 2; k++) {
      const tail = mesh(chest, track(new T.PlaneGeometry(1, 1, 2, 12), geometries), tailMat[k])
      tail.frustumCulled = false
      tails.push(tail)
    }
  }

  // Cloak, cut long or short, with a border and a sewn emblem
  let cloak = null
  let cloakPivot = null
  let cloakTexture = null
  if (look.cloak !== 'none') {
    const long = look.cloak === 'long'
    cloakTexture = track(
      paint(256, long ? 384 : 224, (c, w, h) => {
        const base = new T.Color(look.cloakColor)
        const g = c.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, '#' + base.clone().multiplyScalar(0.62).getHexString())
        g.addColorStop(1, '#' + base.getHexString())
        c.fillStyle = g
        c.fillRect(0, 0, w, h)
        c.strokeStyle = look.trim
        c.lineWidth = 7
        c.strokeRect(9, -10, w - 18, h - 1)
        c.lineWidth = 2
        c.strokeRect(20, -10, w - 40, h - 14)
        if (look.emblem !== 'none') drawEmblem(c, look.emblem, w / 2, long ? h * 0.3 : h * 0.45, w * 0.2, look.trim)
      }),
      materials,
    )
    cloakPivot = pivot(chest, 0, 0.13, 0.1)
    cloak = mesh(
      cloakPivot,
      track(new T.PlaneGeometry(1, 1, 10, 16), geometries),
      track(new T.MeshStandardMaterial({ map: cloakTexture, side: T.DoubleSide, roughness: 0.9 }), materials),
    )
    cloak.userData.length = long ? 1.2 : 0.62
    cloak.frustumCulled = false
    for (const s of [-1, 1]) ball(chest, s * 0.12, 0.15, -0.085, 0.022, 0.022, 0.014, trim)
  }

  // The lantern every traveler carries in the right hand
  const lantern = new T.Group()
  sides.r.wrist.add(lantern)
  lantern.position.set(0, -0.09, -0.02)
  const brass = mat('#ffc66d', { roughness: 0.35, metalness: 0.4 })
  const lanternBody = pivot(lantern, 0, 0, 0)
  mesh(lanternBody, track(new T.CylinderGeometry(0.008, 0.008, 0.12, 6), geometries), brass, 0, -0.06, 0)
  mesh(lanternBody, track(new T.CylinderGeometry(0.085, 0.075, 0.17, 8), geometries), track(new T.MeshBasicMaterial({ map: ribbed }), materials), 0, -0.2, 0)
  for (const y of [-0.11, -0.29]) mesh(lanternBody, track(new T.CylinderGeometry(0.095, 0.095, 0.026, 8), geometries), mat('#1d1930'), 0, y, 0)
  const glow = new T.Sprite(
    track(new T.SpriteMaterial({ map: halo, color: 0xff9519, blending: T.AdditiveBlending, opacity: 0.85, depthWrite: false }), materials),
  )
  glow.position.set(0, -0.2, 0)
  lanternBody.add(glow)

  const shadow = new T.Mesh(
    track(new T.PlaneGeometry(1.4, 1.0), geometries),
    track(new T.MeshBasicMaterial({ map: soft, color: 0x07031b, transparent: true, opacity: 0.8, depthWrite: false }), materials),
  )
  shadow.rotation.x = -pi / 2

  // Animation state
  const pose = newPose()
  const base = newPose()
  const act = newPose()
  const from = newPose()
  const target = newPose()
  let phase = 0
  let sp = 0
  let walkW = 0
  let airW = 0
  let airT = 0
  let landT = 0
  let swimW = 0
  let swimMove = 0
  let turnRate = 0
  let lastRot = null
  let lastT = null
  let emote = null
  let emoteT = 0
  let fade = 1
  let weight = 0
  let weightGoal = 0
  let weightTimer = 2 + Math.random() * 4
  let lookYaw = 0
  let lookPitch = 0
  let lookGoal = [0, 0]
  let lookTimer = 1 + Math.random() * 3
  let blinkTimer = 1 + Math.random() * 4
  let blink = 0
  const seed = Math.random() * 10
  const swing = { a: 0, v: 0, b: 0, w: 0 }
  const lastHand = new T.Vector3()
  const handVel = new T.Vector3()
  const tmpV = new T.Vector3()
  const qWrist = new T.Quaternion()
  const qRoot = new T.Quaternion()
  const qSwing = new T.Quaternion()
  const qInverse = new T.Quaternion()
  const eSwing = new T.Euler()
  let handReady = false

  function gait(P, t) {
    const run = smooth((sp - 5.4) / 3.2)
    const A = (0.42 + 0.32 * run) * walkW
    const armA = (0.3 + 0.55 * run) * walkW
    for (const name of ['r', 'l']) {
      const S = P[name]
      const s = sides[name].s
      const ph = phase + (name === 'r' ? 0 : pi)
      const forward = cos(ph)
      S.hipX = A * sin(ph)
      S.kneeX = -(0.06 + (0.85 + 0.75 * run) * max(0, forward) ** 1.4 + 0.12 * run) * walkW
      S.ankleX = -(S.hipX + S.kneeX) * 0.82 - 0.32 * max(0, -forward) * max(0, -sin(ph)) * walkW
      S.hipZ = s * 0.015
      S.shX = -armA * sin(ph) + 0.05 * walkW
      S.shZ = s * (0.07 + 0.06 * run)
      S.elX = 0.16 + walkW * (0.18 + 1.15 * run) + 0.28 * max(0, -sin(ph)) * walkW
    }
    P.pelvisY = 0.12 * sin(phase) * walkW * (1 - 0.35 * run)
    P.pelvisZ = 0.025 * sin(2 * phase) * walkW
    P.spineY = -P.pelvisY * 1.7
    P.spineX = -(0.035 + 0.17 * run) * walkW
    P.bodyY = ((0.02 + 0.045 * run) * cos(2 * phase) - 0.035 * run) * walkW
    P.neckX = -P.spineX * 0.55
    P.headY = -(P.spineY + P.pelvisY) * 0.8
    return run
  }

  function idle(P, t) {
    const breath = sin(t * 1.65 + seed)
    P.bodyX = 0.022 * weight
    P.pelvisZ = -0.035 * weight
    P.spineZ = 0.03 * weight
    P.chestX = 0.012 * breath
    for (const name of ['r', 'l']) {
      const S = P[name]
      const s = sides[name].s
      const relaxed = max(0, -s * weight)
      S.hipZ = 0.035 * weight + s * 0.02
      S.hipX = 0.04 * relaxed
      S.kneeX = -0.02 - 0.17 * relaxed
      S.ankleX = 0.1 * relaxed
      S.shX = 0.04 + 0.015 * breath
      S.shZ = s * (0.085 + 0.008 * breath)
      S.elX = 0.14 + (name === 'r' ? 0.12 : 0)
    }
  }

  function emotePose(P, kind, t) {
    const r = P.r,
      l = P.l
    if (kind === 'wave') {
      r.shX = 2.15
      r.shZ = 0.45 + 0.28 * sin(t * 9)
      r.elX = 0.55 + 0.25 * sin(t * 9 + 1)
      r.elY = 0
      P.headZ = 0.07
      P.headY = 0.08
      P.spineZ = -0.04
    } else if (kind === 'dance') {
      const b = t * 6.2
      P.bodyY = -0.035 - 0.035 * abs(sin(b))
      P.bodyX = 0.05 * sin(b / 2)
      P.pelvisZ = 0.09 * sin(b / 2)
      P.pelvisY = 0.12 * sin(b / 4)
      P.spineZ = -0.1 * sin(b / 2)
      P.spineY = 0.15 * sin(b / 4 + 0.6)
      P.headX = 0.07 * sin(b)
      P.headZ = 0.06 * sin(b / 2)
      for (const [S, s] of [[r, 1], [l, -1]]) {
        const lift = max(0, sin(b / 2 + (s > 0 ? 0 : pi)))
        S.kneeX = -0.22 - 0.35 * lift
        S.hipX = 0.15 + 0.3 * lift
        S.ankleX = -(S.hipX + S.kneeX) * 0.8
        S.hipZ = s * 0.06
        S.shX = 0.9 + 0.55 * sin(b / 2 + (s > 0 ? 0 : pi))
        S.shZ = s * (0.45 + 0.35 * sin(b / 2))
        S.elX = 1.1
      }
    } else if (kind === 'bow') {
      const b = smooth(emoteT * 3)
      P.pelvisX = -0.42 * b
      P.spineX = -0.32 * b
      P.neckX = -0.1 * b
      r.hipX = l.hipX = 0.42 * b
      r.kneeX = l.kneeX = -0.04
      r.shX = 0.55
      r.shZ = -0.3
      r.elX = 1.95
      l.shX = -0.25
      l.elX = 0.4
    } else if (kind === 'cheer') {
      const hop = abs(sin(t * 5.6))
      P.bodyY = 0.08 * hop - 0.02
      P.headX = 0.22
      P.spineX = 0.06
      for (const [S, s] of [[r, 1], [l, -1]]) {
        S.shZ = s * (2.55 + 0.15 * sin(t * 11.2))
        S.shX = 0.25
        S.elX = 0.3 + 0.2 * sin(t * 11.2)
        S.kneeX = -0.3 * (1 - hop)
        S.hipX = 0.18 * (1 - hop)
        S.ankleX = -(S.hipX + S.kneeX) * 0.8
      }
    } else if (kind === 'sit') {
      P.bodyY = -0.78
      P.bodyX = 0
      P.pelvisZ = 0
      P.spineX = -0.14
      for (const [S, s] of [[r, 1], [l, -1]]) {
        S.hipX = 1.95
        S.hipZ = s * 0.2
        S.kneeX = -2.3
        S.ankleX = 0.4
        S.shX = 0.72
        S.shZ = s * 0.16
        S.elX = 0.55
      }
    } else if (kind === 'bench' || kind === 'cushion') {
      const low = kind === 'cushion'
      P.bodyY = low ? -0.52 : -0.36
      P.bodyX = 0
      P.pelvisZ = 0
      P.spineX = 0.02
      for (const [S, s] of [[r, 1], [l, -1]]) {
        S.hipX = low ? 1.55 : 1.52
        S.hipZ = s * 0.05
        S.kneeX = low ? -0.62 : -1.52
        S.ankleX = low ? 0.3 : 0
        S.shX = 0.58
        S.shZ = s * 0.12
        S.elX = 0.5
      }
    } else if (kind === 'lantern') {
      r.shX = 2.65
      r.shZ = 0.25
      r.elX = 0.25
      P.headX = 0.32
      P.spineX = 0.05
    }
  }

  function apply(P) {
    body.position.set(P.bodyX, HIP_HEIGHT + P.bodyY, 0)
    body.rotation.set(P.bodyPitch, 0, P.bodyRoll)
    pelvis.rotation.set(P.pelvisX, P.pelvisY, P.pelvisZ)
    spine.rotation.set(P.spineX, P.spineY, P.spineZ)
    chest.rotation.set(P.chestX, 0, 0)
    neck.rotation.set(P.neckX, P.headY * 0.35, 0)
    head.rotation.set(P.headX, P.headY * 0.65, P.headZ)
    for (const name of ['r', 'l']) {
      const S = P[name]
      const J = sides[name]
      J.hip.rotation.set(S.hipX, 0, S.hipZ)
      J.knee.rotation.set(S.kneeX, 0, 0)
      J.ankle.rotation.set(S.ankleX, 0, 0)
      J.shoulder.rotation.set(S.shX, S.shY, S.shZ)
      J.elbow.rotation.set(S.elX, S.elY, 0)
      J.wrist.rotation.set(S.wrX, 0, 0)
    }
  }

  function update(t, dt, speed = 0, jumping = false, swimming = false, nextEmote = null, footstep = null) {
    if (lastT !== null && (dt === undefined || dt === null)) dt = t - lastT
    lastT = t
    dt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.1)
    speed = Number.isFinite(speed) ? max(0, speed) : 0

    sp = damp(sp, speed, 9, dt)
    const rot = root.rotation.y
    if (lastRot === null) lastRot = rot
    const rawTurn = dt > 0 ? angleDiff(rot, lastRot) / dt : 0
    lastRot = rot
    turnRate = damp(turnRate, clamp(rawTurn, -8, 8), 10, dt)
    const turning = abs(turnRate) > 1.4 && sp < 0.6
    const moving = !swimming && !jumping && (sp > 0.25 || turning)
    walkW = damp(walkW, moving ? (sp > 0.25 ? 1 : 0.35) : 0, 7, dt)

    // One half cycle per step, sized to the pace, so feet travel with the ground.
    const stepLength = clamp(0.62 + 0.085 * sp, 0.62, 1.5)
    const cadence = turning ? 2.4 : sp / stepLength
    const before = Math.floor(phase / pi + 0.5)
    if (!jumping && !swimming) phase += cadence * pi * dt
    if (footstep && !jumping && !swimming && sp > 0.15) {
      const after = Math.floor(phase / pi + 0.5)
      if (after !== before) footstep(speed, after % 2 ? -1 : 1)
    }

    // Jumping, landing and swimming
    if (jumping) airT += dt
    else {
      if (airT > 0.18) landT = min(1, 0.45 + airT * 0.6)
      airT = 0
    }
    landT = max(0, landT - dt * 3.2)
    airW = damp(airW, jumping ? 1 : 0, 12, dt)
    swimW = damp(swimW, swimming ? 1 : 0, 5, dt)
    swimMove = damp(swimMove, swimming ? smooth(sp / 2.5) : 0, 3, dt)

    // Small habits: breathing, blinking, shifting weight and looking about.
    weightTimer -= dt
    if (weightTimer <= 0) {
      weightTimer = 3.5 + Math.random() * 5
      weightGoal = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? -1 : 1
    }
    weight = damp(weight, weightGoal, 1.6, dt)
    lookTimer -= dt
    if (lookTimer <= 0) {
      lookTimer = 2.5 + Math.random() * 4.5
      lookGoal = Math.random() < 0.35 ? [0, 0] : [(Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.3]
    }
    lookYaw = damp(lookYaw, lookGoal[0] * (1 - 0.75 * walkW) + clamp(turnRate * 0.12, -0.45, 0.45), 3, dt)
    lookPitch = damp(lookPitch, lookGoal[1] * (1 - 0.7 * walkW), 3, dt)
    blinkTimer -= dt
    if (blinkTimer <= 0) {
      blink = 0.14
      blinkTimer = 2 + Math.random() * 4.5
    }
    blink = max(0, blink - dt)
    const lid = blink > 0 ? 0.1 : 1
    for (const eye of eyes) eye.scale.y = lid

    // Base pose: standing or moving, then air, landing and water layered on top.
    copyPose(base, newPoseZero)
    idle(base, t)
    copyPose(act, newPoseZero)
    const run = gait(act, t)
    blendPose(base, act, walkW)
    base.headY += lookYaw
    base.headX += lookPitch
    base.bodyRoll = clamp(turnRate * max(sp, 1) * 0.018, -0.28, 0.28)
    base.chestX += 0.012 * sin(t * 1.65 + seed)

    if (airW > 0.01) {
      copyPose(act, base)
      act.r.hipX = 0.55
      act.r.kneeX = -1.05
      act.r.ankleX = 0.35
      act.l.hipX = -0.2
      act.l.kneeX = -0.6
      act.l.ankleX = 0.2
      for (const [S, s] of [[act.r, 1], [act.l, -1]]) {
        S.shX = s > 0 ? -0.35 : 0.65
        S.shZ = s * 0.5
        S.elX = 0.6
      }
      act.spineX = -0.06
      act.bodyY = 0.02
      blendPose(base, act, airW)
    }
    if (landT > 0) {
      const k = smooth(landT)
      base.bodyY -= 0.13 * k
      base.spineX -= 0.18 * k
      for (const S of [base.r, base.l]) {
        S.hipX += 0.45 * k
        S.kneeX -= 0.75 * k
        S.ankleX += 0.3 * k
        S.elX += 0.35 * k
      }
    }
    if (swimW > 0.01) {
      copyPose(act, base)
      const k = swimMove
      act.bodyPitch = -1.15 * k
      act.bodyY = 0.05 * sin(t * 3)
      act.headX = 0.95 * k + 0.05
      act.bodyRoll = 0
      const sw = t * 3.3
      for (const [S, s] of [[act.r, 1], [act.l, -1]]) {
        const tread = 1 - k
        S.hipX = tread * (0.35 + 0.3 * sin(t * 2.8 + (s > 0 ? 0 : pi))) + k * 0.25 * sin(t * 7 + s)
        S.kneeX = -tread * (0.6 + 0.35 * sin(t * 2.8 + (s > 0 ? 0 : pi))) - k * (0.2 + 0.2 * sin(t * 7 + s + 1))
        S.ankleX = 0.5 * k
        S.shX = tread * (0.55 + 0.15 * sin(t * 3)) + k * (2.25 + 0.5 * cos(sw))
        S.shZ = s * (tread * (0.7 + 0.25 * sin(t * 3 + 1)) + k * (0.25 + 0.95 * max(0, sin(sw))))
        S.elX = tread * 0.7 + k * (0.3 + 0.85 * max(0, -cos(sw)))
      }
      blendPose(base, act, swimW)
    }

    // Emotes and seated poses fade in from whatever the body was doing.
    const wanted = jumping || swimming ? null : nextEmote || null
    if (wanted !== emote) {
      copyPose(from, pose)
      emote = wanted
      emoteT = 0
      fade = 0
    }
    emoteT += dt
    fade = min(1, fade + dt / 0.38)
    copyPose(target, base)
    if (emote) emotePose(target, emote, t)
    if (fade < 1) blendPose(copyPose(pose, from), target, smooth(fade))
    else copyPose(pose, target)
    apply(pose)

    // Breathing swells the chest a little.
    const breath = 1 + 0.012 * sin(t * 1.65 + seed)
    chest.scale.set(1, 1, breath)

    // Clothing follows the legs and trails behind when moving.
    const trail = (0.05 + 0.12 * run) * walkW + 0.04 * airW
    for (const hem of hems) hem.update(pose.r.hipX, pose.l.hipX, trail, t + seed, 0.05 * abs(pose.bodyRoll))
    if (braid) {
      braid.rotation.x = 0.25 * walkW * (0.5 + run) + 0.06 * sin(phase * 2) * walkW - pose.spineX - pose.neckX
      braid.rotation.z = 0.08 * sin(phase) * walkW - pose.bodyRoll * 0.6
    }
    if (cloak) {
      const L = cloak.userData.length
      const lean = pose.pelvisX + pose.spineX + pose.chestX
      cloakPivot.rotation.set(-lean * (1 - swimW), -pose.spineY * 0.5, 0)
      const wTop = female ? 0.33 : 0.37
      const wBot = L > 1 ? 0.64 : 0.5
      const flow = (0.3 + 0.7 * run) * walkW + airW * 0.4 + swimMove * 0.3
      const seated = emote === 'bench' || emote === 'cushion' || emote === 'sit' ? smooth(fade) : 0
      const { position, uv } = cloak.geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = 1 - uv.getY(i)
        const wave = sin(u * 9 + v * 4 - t * (2.5 + 3 * flow)) * v
        const x = u * (wTop + (wBot - wTop) * v) + v * v * clamp(-turnRate * 0.05, -0.2, 0.2)
        let y = -v * L * (1 - 0.25 * flow * v)
        let z = 0.035 + 0.1 * v - 0.13 * 4 * u * u * (1 - v) ** 3 + v ** 1.6 * flow * 0.55 + wave * (0.02 + 0.05 * flow)
        if (seated) {
          const floor = -0.5 - 0.1 * (1 - seated)
          if (y < floor) {
            z += (floor - y) * 0.9 * seated
            y = y + (floor - y) * 0.85 * seated
          }
        }
        position.setXYZ(i, x, y, z)
      }
      position.needsUpdate = true
      cloak.geometry.computeVertexNormals()
    }
    tails.forEach((tail, k) => {
      const { position, uv } = tail.geometry.attributes
      const flow = walkW * (0.4 + 0.6 * run) + airW * 0.5
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = 1 - uv.getY(i)
        position.setXYZ(
          i,
          -0.07 + u * 0.06 - v * 0.04 * (k ? 1 : 0.5),
          0.2 - v * (k ? 0.34 : 0.46) * (1 - 0.4 * flow) + 0.03 * v * sin(v * 7 - t * 3),
          0.11 + v * (0.05 + flow * 0.45) + 0.04 * sin(v * 8 - t * 3.2 + k) * v,
        )
      }
      position.needsUpdate = true
      tail.geometry.computeVertexNormals()
    })

    // The lantern hangs from the hand and swings like a pendulum.
    root.updateWorldMatrix(true, true)
    lantern.getWorldPosition(tmpV)
    if (handReady && dt > 0) handVel.subVectors(tmpV, lastHand).divideScalar(dt)
    else handVel.set(0, 0, 0)
    lastHand.copy(tmpV)
    handReady = true
    root.getWorldQuaternion(qRoot)
    const local = tmpV.copy(handVel).applyQuaternion(qInverse.copy(qRoot).invert())
    const pushA = clamp(local.z * 0.05, -0.5, 0.5)
    const pushB = clamp(-local.x * 0.05, -0.5, 0.5)
    swing.v += (-38 * (swing.a - pushA) - 3.2 * swing.v) * dt
    swing.a += swing.v * dt
    swing.w += (-38 * (swing.b - pushB) - 3.2 * swing.w) * dt
    swing.b += swing.w * dt
    sides.r.wrist.getWorldQuaternion(qWrist)
    eSwing.set(clamp(swing.a, -0.7, 0.7), 0, clamp(swing.b, -0.7, 0.7))
    qSwing.setFromEuler(eSwing)
    lantern.quaternion.copy(qWrist.invert().multiply(qRoot).multiply(qSwing))
    const raised = emote === 'lantern' ? smooth(fade) : 0
    glow.scale.setScalar(0.95 + raised * (0.6 + 0.15 * sin(t * 5.5)) + 0.04 * sin(t * 7.3 + seed))
    glow.material.opacity = 0.82 + 0.12 * raised
  }

  function dispose() {
    root.removeFromParent()
    shadow.removeFromParent()
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
  }
  update(0, 0)
  return { root, shadow, update, dispose, avatar: look }
}

const newPoseZero = newPose()
