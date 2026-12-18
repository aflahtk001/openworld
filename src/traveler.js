import { addPortrait } from './portrait.js'
import * as T from 'three'
import { paint, rand, soft, halo, ribbed } from './art.js'
import { SKIN_TONES, avatarFromTint, sanitizeAvatar } from './avatar.js'

// Jointed traveler with a fitted portrait. The figure faces -Z.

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
const weave = paint(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#fafafa'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#34251c26'
  for (let y = 0; y < h; y += 2) {
    for (let x = y % 4; x < w; x += 4) ctx.fillRect(x, y, 2, 1)
  }
  for (let i = -w; i < w; i += 16) {
    ctx.fillStyle = '#352a2417'
    for (let j = 0; j < h; j++) ctx.fillRect(i + j, j, 2, 1)
  }
})
weave.repeat.set(4, 2)
const strawMap = paint(512, 128, (c, w, h) => {
  c.fillStyle = '#b7b7b7'
  c.fillRect(0, 0, w, h)
  for (let j = 0; j < 256; j++) {
    c.fillStyle = rand() < 0.5 ? '#ffffff6b' : '#26262677'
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
  return { hipX: 0, hipY: 0, hipZ: 0, kneeX: 0, ankleX: 0, shX: 0, shY: 0, shZ: 0, elX: 0, elY: 0, wrX: 0 }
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
// articulated with the legs, draped over lap/knees when seated, and pushed out
// of leg capsules so thighs, knees and shins never poke through fabric.
function pushCapsule(v, ax, ay, az, bx, by, bz, rA, rB, preferUp, weight) {
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const lenSq = abx * abx + aby * aby + abz * abz
  const t = lenSq > 1e-6 ? clamp(((v.x - ax) * abx + (v.y - ay) * aby + (v.z - az) * abz) / lenSq, 0, 1) : 0
  const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t
  const rad = rA + (rB - rA) * t
  let dx = v.x - cx, dy = v.y - cy, dz = v.z - cz
  if (preferUp && abs(abz) > abs(aby) && v.y > cy - 0.035) dy = max(dy, 0.025)
  const dist = Math.hypot(dx, dy, dz)
  if (dist < rad) {
    if (dist > 1e-5) {
      const s = rad / dist
      v.x += (cx + dx * s - v.x) * weight
      v.y += (cy + dy * s - v.y) * weight
      v.z += (cz + dz * s - v.z) * weight
    } else {
      v.y += rad * weight
    }
  }
}

function skirt(parent, material, { yTop, length, rTop, rBot, sx, sz, follow, flare, isGown = false, wornWithGown = false }) {
  const heightSegs = isGown ? 14 : length > 0.25 ? 10 : 6
  const geometry = new T.CylinderGeometry(rTop, rBot, length, 28, heightSegs, true)
  geometry.translate(0, yTop - length / 2, 0)
  geometry.scale(sx, 1, sz)
  const base = geometry.attributes.position.array.slice()
  const mesh = new T.Mesh(geometry, material)
  parent.add(mesh)
  mesh.frustumCulled = false
  const vPos = new T.Vector3()
  const vSeat = new T.Vector3()

  function update(state) {
    const {
      pose, F, trail, t, spread, strideSpread,
      benchW, cushionW, sitW, rKnee, rAnkle, lKnee, lAnkle,
    } = state
    const hipR = pose.r.hipX
    const hipL = pose.l.hipX
    const seatedTotal = clamp(benchW + cushionW + sitW, 0, 1)
    const layerOut = wornWithGown && !isGown ? 0.022 : 0
    const pad = isGown ? 0.016 : wornWithGown ? 0.038 : 0.018
    const rHipX = F.hipW, lHipX = -F.hipW
    const benchTopP = 0.495 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const cushionTopP = 0.49 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const cushionFloorP = 0.25 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const sitFloorP = 0.015 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const lapD = 0.43

    const pos = geometry.attributes.position
    const arr = pos.array
    for (let i = 0; i < arr.length; i += 3) {
      const x0 = base[i], y0 = base[i + 1], z0 = base[i + 2]
      const d = yTop - y0
      const h = clamp(d / length, 0, 1)
      const rBase = Math.hypot(x0, z0) || 0.01
      const frontW = T.MathUtils.smoothstep(-z0 / rBase, -0.35, 0.45)
      const wR = clamp(0.5 + x0 / 0.16, 0, 1)

      // Standing / walking / running / bowing drape
      const a = (wR * hipR + (1 - wR) * hipL) * follow * smooth(h * 1.8)
      const dy = y0 - HIP_JOINT
      const ca = cos(a), sa = sin(a)
      const f = 1 + (flare + spread) * h * h
      const zStride = 1 + strideSpread * h
      vPos.set(
        x0 * f + 0.012 * h * sin(t * 2.3 + z0 * 20),
        HIP_JOINT + dy * ca - z0 * sa,
        (dy * sa + z0 * ca) * f * zStride + trail * h * h,
      )

      if (seatedTotal > 0.001) {
        let qx = 0, qy = 0, qz = 0
        const dirX = x0 / rBase

        if (benchW > 0.001) {
          const lat = 1 + (isGown ? 0.14 : 0.12) * h + 0.08 * h * h + (layerOut > 0 ? 0.04 * h : 0)
          const bx = x0 * lat + dirX * layerOut * smooth(h * 2)
          const uLap = smooth(d / lapD)
          const drop = max(0, d - lapD)
          const zFront = z0 * lat - 0.31 * uLap - 0.04 * smooth(drop * 4) + 0.03 * drop - layerOut * 0.8
          const yFront = d <= lapD
            ? yTop - 0.015 - 0.075 * uLap + layerOut
            : yTop - 0.09 + layerOut - drop * 0.96
          const zBack = min(0.25, z0 * lat - max(0, d - 0.18) * 0.45)
          const yBack = max(y0, benchTopP + 0.01 + layerOut)
          let by = yBack + (yFront - yBack) * frontW
          let bz = zBack + (zFront - zBack) * frontW
          if (bz > -0.25) by = max(by, benchTopP + 0.008 + layerOut)
          bz = min(bz, 0.25 + (layerOut > 0 ? 0.015 : 0))
          by = max(by, (0.02 / F.scale) - (HIP_HEIGHT + pose.bodyY))
          qx += bx * benchW; qy += by * benchW; qz += bz * benchW
        }

        if (cushionW > 0.001) {
          const lat = 1 + (isGown ? 0.16 : 0.13) * h + 0.09 * h * h + (layerOut > 0 ? 0.04 * h : 0)
          const cx = x0 * lat + dirX * layerOut * smooth(h * 2)
          const uLap = smooth(d / lapD)
          const drop = max(0, d - lapD)
          const zFront = z0 * lat - 0.31 * uLap - drop * 0.62 - layerOut * 0.8
          const yFront = d <= lapD
            ? yTop - 0.015 - 0.07 * uLap + layerOut
            : yTop - 0.085 + layerOut - drop * 0.68
          const zBack = min(0.26, z0 * lat - max(0, d - 0.18) * 0.35)
          const yBack = max(y0, cushionTopP + 0.01 + layerOut)
          let cy = yBack + (yFront - yBack) * frontW
          let cz = zBack + (zFront - zBack) * frontW
          if (cz > -0.44) cy = max(cy, cushionTopP + 0.008 + layerOut)
          cy = max(cy, cushionFloorP + 0.02 + layerOut * 0.5)
          qx += cx * cushionW; qy += cy * cushionW; qz += cz * cushionW
        }

        if (sitW > 0.001) {
          const lat = 1 + (isGown ? 0.56 : 0.42) * smooth(h * 1.2) + 0.24 * h * h
          const sxPos = x0 * lat + dirX * (0.045 * h + layerOut * smooth(h * 2))
          const zFront = z0 * lat - 0.28 * smooth(h * 1.35) - 0.07 * h * h - layerOut * 0.8
          const zBack = z0 * lat + 0.14 * h * h
          const szPos = zBack + (zFront - zBack) * frontW
          const minY = sitFloorP + (layerOut > 0 ? 0.012 : 0)
          const yDrop = yTop - 0.015 - d * (0.58 + 0.08 * (1 - frontW)) + layerOut
          const syPos = max(minY, yDrop)
          qx += sxPos * sitW; qy += syPos * sitW; qz += szPos * sitW
        }

        vSeat.set(qx / seatedTotal, qy / seatedTotal, qz / seatedTotal)
        vPos.lerp(vSeat, seatedTotal)
      }

      // Capsule push-out against both thighs & shins so knees/legs never pierce cloth.
      const colW = smooth(h * 20)
      if (colW > 0.01) {
        const preferUp = seatedTotal > 0.25 && frontW > 0.25
        pushCapsule(vPos, rHipX, HIP_JOINT, 0, rKnee.x, rKnee.y, rKnee.z, F.thigh[0] + pad, F.thigh[1] + pad, preferUp, colW)
        pushCapsule(vPos, lHipX, HIP_JOINT, 0, lKnee.x, lKnee.y, lKnee.z, F.thigh[0] + pad, F.thigh[1] + pad, preferUp, colW)
        pushCapsule(vPos, rKnee.x, rKnee.y, rKnee.z, rAnkle.x, rAnkle.y, rAnkle.z, F.calf[0] + pad, F.calf[1] * 1.15 + pad, false, colW)
        pushCapsule(vPos, lKnee.x, lKnee.y, lKnee.z, lAnkle.x, lAnkle.y, lAnkle.z, F.calf[0] + pad, F.calf[1] * 1.15 + pad, false, colW)
      }

      // Re-enforce seat / backrest / floor constraints after capsule push-out.
      if (benchW > 0.5) {
        if (vPos.z > -0.25) vPos.y = max(vPos.y, benchTopP + 0.008 + layerOut)
        vPos.z = min(vPos.z, 0.255 + (layerOut > 0 ? 0.015 : 0))
      }
      if (cushionW > 0.5) {
        if (vPos.z > -0.44) vPos.y = max(vPos.y, cushionTopP + 0.008 + layerOut)
        vPos.y = max(vPos.y, cushionFloorP + 0.02 + layerOut * 0.5)
      }
      if (sitW > 0.5) {
        vPos.y = max(vPos.y, sitFloorP + (layerOut > 0 ? 0.012 : 0))
      }

      arr[i] = vPos.x
      arr[i + 1] = vPos.y
      arr[i + 2] = vPos.z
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
    const key = hex + JSON.stringify({ ...extra, map: extra.map?.uuid })
    if (!cache.has(key)) {
      cache.set(key, track(new T.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, ...extra }), materials))
    }
    return cache.get(key)
  }
  const skinHex = SKIN_TONES[look.skin]
  const skin = mat(skinHex, { roughness: 0.7 })
  const top = mat(look.topColor, { map: weave })
  const lowerMat = mat(look.lowerColor, { map: weave })
  const boots = mat(look.boots, { roughness: 0.55 })
  const trim = mat(look.trim, { roughness: 0.4, metalness: 0.25 })
  const leather = mat('#4a2a20', { roughness: 0.6 })
  const cloth = (hex) => mat(hex, { side: T.DoubleSide, map: weave })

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
    hip.rotation.order = 'XZY'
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
  lathe(pelvis, F.pelvis, lowerMat, 1.08, 0.8)

  // Torso and the details on it
  // Shape a continuous fitted garment from waist to shoulders.
  const outline = new T.SplineCurve(F.torso.map(([r, y]) => new T.Vector2(r, y)))
  const bodice = lathe(spine, outline.getPoints(42).map(p => [p.x, p.y]), top, F.chestX, F.chestZ)
  const fabric = bodice.geometry.attributes.position
  const relief = y => (female ? 0.029 : 0.008) * exp(-(((y - 0.256) / 0.085) ** 2))
  for (let i = 0; i < fabric.count; i++) {
    const x = fabric.getX(i), y = fabric.getY(i), z = fabric.getZ(i)
    const front = T.MathUtils.smoothstep(-z, 0, 0.135)
    const shoulder = exp(-(((y - 0.39) / 0.045) ** 2))
    fabric.setX(i, x * (1 + 0.095 * shoulder))
    fabric.setZ(i, z - front * relief(y) / F.chestZ)
  }
  bodice.geometry.computeVertexNormals()
  const belt = mesh(spine, track(new T.CylinderGeometry(0.156, 0.172, 0.05, 22), geometries), leather, 0, -0.035, 0)
  belt.scale.set(1.16, 1, 0.89)
  ball(spine, 0, -0.035, -0.142, 0.026, 0.02, 0.008, trim)
  const buttonCount = look.top === 'doublet' ? 5 : 3
  for (let i = 0; i < buttonCount; i++) {
    const y = 0.06 + i * (look.top === 'doublet' ? 0.065 : 0.1)
    const section = F.torso.findIndex(([, height]) => height >= y)
    const [r, h] = F.torso[section]
    const [prevR, prevH] = F.torso[section - 1]
    const z = -(prevR + (r - prevR) * (y - prevH) / (h - prevH)) * F.chestZ - relief(y) - 0.004
    ball(spine, 0, y, z, 0.011, 0.011, 0.007, trim, BEAD)
  }
  const n = F.neck
  lathe(chest, [[n * 1.64, 0.17], [n * 1.28, 0.206], [n, 0.206]], top, 1.1, 1)
  lathe(chest, [[n * 1.38, 0.2], [n * 1.31, 0.207], [n, 0.207]], trim, 1.1, 1)
  // Taper the neck under the jaw and shade it where the chin blocks light.
  const neckMesh = lathe(neck, [[n * 1.25, -0.02], [n, 0.044], [n, 0.071], [n * 0.96, 0.103]],
    mat(skinHex, { vertexColors: true, roughness: 0.7 }), 1, 1)
  const points = neckMesh.geometry.attributes.position
  const tones = new T.BufferAttribute(new Float32Array(points.count * 3), 3)
  for (let i = 0; i < points.count; i++) {
    const shade = 0.92 - 0.43 * T.MathUtils.smoothstep(points.getY(i), 0.032, 0.093) * T.MathUtils.smoothstep(-points.getZ(i), -n, n)
    tones.setXYZ(i, shade, shade, shade)
  }
  neckMesh.geometry.setAttribute('color', tones)

  // Tunic or doublet hem, and a gown below it
  const hems = []
  if (gown) {
    hems.push(skirt(pelvis, cloth(look.lowerColor), {
      yTop: 0.048, length: 0.93, rTop: female ? 0.152 : 0.14, rBot: 0.36, sx: 1.12, sz: 0.88, follow: 0.72, flare: 0.08, isGown: true,
    }))
  }
  const hemFollow = gown ? 0.72 : 0.85
  hems.push(skirt(pelvis, cloth(look.topColor), look.top === 'tunic'
    ? { yTop: 0.048, length: 0.36, rTop: gown ? (female ? 0.164 : 0.156) : 0.156, rBot: gown ? 0.275 : 0.238, sx: gown ? 1.15 : 1.12, sz: gown ? 0.92 : 0.88, follow: hemFollow, flare: 0.12, wornWithGown: gown }
    : { yTop: 0.048, length: 0.15, rTop: gown ? (female ? 0.164 : 0.156) : 0.156, rBot: gown ? 0.215 : 0.19, sx: gown ? 1.15 : 1.12, sz: gown ? 0.92 : 0.88, follow: hemFollow, flare: 0.08, wornWithGown: gown }))

  for (const hem of hems) geometries.push(hem.geometry)

  // Arms
  for (const { shoulder, elbow, wrist } of Object.values(sides)) {
    const [a, b] = F.upperArm
    lathe(shoulder, [[b, -0.3], [b * 1.1, -0.235], [a * 1.06, -0.15],
      [a * 1.22, -0.065], [a * 1.22, -0.03], [a * 1.06, 0.003], [a * 0.72, 0.022],
      [0.001, 0.03]], top, 1, 1.22)
    ball(elbow, 0, 0, 0, F.upperArm[1], F.upperArm[1], F.upperArm[1], top)
    limb(elbow, 0.257, F.forearm[0], F.forearm[1], top)
    const cuff = mesh(elbow, track(new T.CylinderGeometry(F.forearm[1] * 1.3, F.forearm[1] * 1.35, 0.04, 14), geometries), trim, 0, -0.215, 0)
    cuff.userData.cuff = true
    ball(wrist, 0, -0.045, -0.004, F.hand * 0.75, F.hand * 1.25, F.hand * 0.45, skin)
    ball(wrist, 0, -0.095, -0.01, F.hand * 0.62, F.hand * 0.55, F.hand * 0.4, skin)
    const thumb = ball(wrist, 0, -0.04, -0.03, F.hand * 0.22, F.hand * 0.55, F.hand * 0.22, skin)
    thumb.rotation.x = 0.5
  }

  const [hx, hy, hz] = F.head
  const hc = 0.105
  const hood = look.hat === 'hood'
  const portrait = addPortrait(head, look, materials)
  const blinkEyes = typeof portrait === 'function' ? portrait : portrait.blink
  const updateHair = typeof portrait === 'function' ? null : portrait.updateHair

  // Headwear
  if (look.hat === 'straw') {
    const tint = new T.Color(look.hatColor).multiplyScalar(2.1)
    const straw = track(new T.MeshStandardMaterial({ map: strawMap, color: tint, roughness: 0.9 }), materials)
    const hat = pivot(head, 0, hc + 0.1, 0.008)
    hat.rotation.x = -0.08
    hat.scale.set(0.8, 0.86, 0.8)
    mesh(hat, track(new T.CylinderGeometry(0.06, 0.36, 0.17, 40), geometries), straw, 0, 0.065, 0)
    mesh(hat, track(new T.CylinderGeometry(0.36, 0.364, 0.018, 40), geometries), mat('#4c2330'), 0, -0.02, 0)
    mesh(hat, track(new T.CylinderGeometry(0.12, 0.13, 0.024, 30), geometries), mat(look.scarfColor), 0, 0.12, 0)
    ball(hat, 0, 0.158, 0, 0.032, 0.024, 0.032, trim)
  } else if (look.hat === 'felt') {
    const felt = mat(look.hatColor, { roughness: 0.75 })
    const hat = pivot(head, 0, hc + 0.077, 0.005)
    hat.rotation.set(-0.06, 0, 0.05)
    mesh(hat, track(new T.CylinderGeometry(0.098, 0.112, 0.13, 30), geometries), felt, 0, 0.07, 0)
    ball(hat, 0, 0.135, 0, 0.098, 0.028, 0.098, felt)
    mesh(hat, track(new T.CylinderGeometry(0.235, 0.24, 0.012, 36), geometries), felt, 0, 0.004, 0)
    mesh(hat, track(new T.CylinderGeometry(0.114, 0.115, 0.032, 30), geometries), trim, 0, 0.03, 0)
  } else if (hood) {
    const fabric = cloth(look.hatColor)
    const hoodTop = partSphere(head, fabric, [hx * 1.23, hy * 1.18, hz * 1.29], [0, hc + 0.012, 0.012], pi * 1.72, pi * 1.56, 0, pi * 0.8)
    // Drape the open hood over the collar when the head turns.
    const edge = hoodTop.geometry.attributes.position
    for (let i = 0; i < edge.count; i++) {
      const drop = Math.max(0, -edge.getY(i) - 0.22)
      edge.setXYZ(i, edge.getX(i) * (1 + drop * 0.85), edge.getY(i) - drop, edge.getZ(i) * (1 + drop * 0.7))
    }
    hoodTop.geometry.computeVertexNormals()
    const mantle = lathe(chest, [[0.245, 0.096], [0.217, 0.14], [0.165, 0.18], [0.128, 0.207], [0.114, 0.227], [0.065, 0.23]], fabric, 1, 0.73)
    if (look.scarf === 'scarf') {
      mantle.position.y = -0.023
      mantle.scale.z = 0.67
    }
    ball(chest, 0, 0.163 + mantle.position.y, -0.136, 0.019, 0.019, 0.012, trim)
  } else if (look.hat === 'circlet') {
    const band = mesh(head, track(new T.TorusGeometry(1, 0.06, 8, 40), geometries), mat(look.hatColor, { metalness: 0.35, roughness: 0.38 }), 0, hc + 0.045, 0.004)
    band.scale.set(hx * 0.9, hz * 1.03, 0.16)
    band.rotation.x = pi / 2 + 0.04
    ball(head, 0, hc + 0.05, -hz * 1.035, 0.012, 0.016, 0.008, trim)
  }

  // Scarf wrapped at the neck, with two tails behind
  const tails = []
  if (look.scarf === 'scarf') {
    const wrap = lathe(chest, [[0.083, 0.137], [0.118, 0.145], [0.121, 0.151],
      [0.114, 0.162], [0.106, 0.166], [0.113, 0.17], [0.109, 0.185], [0.099, 0.19],
      [0.104, 0.194], [0.101, 0.206], [0.089, 0.222], [0.055, 0.226], [0.04, 0.21]],
      cloth(look.scarfColor), female ? 1.04 : 1.16, 1.02)
    wrap.position.y = 0.018
    if (hood) wrap.scale.z = 1.19
    const folds = wrap.geometry.attributes.position
    for (let i = 0; i < folds.count; i++) {
      const x = folds.getX(i), y = folds.getY(i), z = folds.getZ(i)
      folds.setY(i, y - max(0, -z) * 0.22 + x * 0.08 * sin(y * 75))
    }
    wrap.geometry.computeVertexNormals()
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
  const tmpE = new T.Euler()
  const tmpQ = new T.Quaternion()
  const rKneePos = new T.Vector3()
  const rAnklePos = new T.Vector3()
  const lKneePos = new T.Vector3()
  const lAnklePos = new T.Vector3()
  let prevSeat = null
  let handReady = false

  function solveLeg(s, S, kneeOut, ankleOut) {
    tmpE.set(S.hipX, S.hipY || 0, S.hipZ, 'XZY')
    tmpQ.setFromEuler(tmpE)
    kneeOut.set(0, -0.42, 0).applyQuaternion(tmpQ)
    kneeOut.x += s * F.hipW
    kneeOut.y += HIP_JOINT
    ankleOut.set(0, -0.42 - 0.4 * cos(S.kneeX), -0.4 * sin(S.kneeX)).applyQuaternion(tmpQ)
    ankleOut.x += s * F.hipW
    ankleOut.y += HIP_JOINT
  }

  function gait(P, t) {
    const run = smooth((sp - 5.4) / 3.2)
    const A = (female ? 0.41 + 0.31 * run : 0.43 + 0.33 * run) * walkW
    const armA = (female ? 0.24 + 0.50 * run : 0.36 + 0.58 * run) * walkW
    const gownClear = gown ? 0.08 : 0
    for (const name of ['r', 'l']) {
      const S = P[name]
      const s = sides[name].s
      const isRight = name === 'r'
      const ph = phase + (isRight ? 0 : pi)
      const forward = cos(ph)
      S.hipX = A * sin(ph)
      S.kneeX = -(0.06 + (0.85 + 0.75 * run) * max(0, forward) ** 1.4 + 0.12 * run) * walkW
      S.ankleX = -(S.hipX + S.kneeX) * 0.82 - 0.32 * max(0, -forward) * max(0, -sin(ph)) * walkW
      // Female: narrower foot track (slight inward alignment); Male: broader athletic stance.
      S.hipZ = female
        ? -s * (0.036 - 0.024 * run) * walkW
        : s * (0.032 + 0.01 * run)
      S.shX = -armA * sin(ph) * (isRight && female ? 0.78 : 1) + (isRight ? 0.09 : 0.04) * walkW
      S.shZ = female
        ? s * ((isRight ? 0.14 : 0.11) + gownClear + 0.05 * run)
        : s * ((isRight ? 0.12 : 0.085) + (gown ? 0.07 : 0) + 0.06 * run)
      S.elX = female
        ? (isRight ? 0.26 : 0.18) + walkW * (0.14 + 1.05 * run) + 0.2 * max(0, -sin(ph)) * walkW
        : 0.16 + walkW * (0.2 + 1.15 * run) + 0.28 * max(0, -sin(ph)) * walkW
    }
    if (female) {
      P.pelvisY = 0.145 * sin(phase) * walkW * (1 - 0.3 * run)
      P.pelvisZ = -0.055 * cos(phase) * walkW * (1 - 0.35 * run)
      P.bodyX = -0.014 * cos(phase) * walkW * (1 - 0.4 * run)
      P.spineY = -P.pelvisY * (1.25 + 0.15 * run)
      P.spineZ = -P.pelvisZ * 0.85
      P.spineX = -(0.022 + 0.14 * run) * walkW
      P.bodyY = ((0.016 + 0.04 * run) * cos(2 * phase) - 0.028 * run) * walkW
      P.neckX = -P.spineX * 0.55
      P.headY = -(P.spineY + P.pelvisY) * 0.9
      P.headZ = -(P.spineZ + P.pelvisZ) * 0.85
    } else {
      P.pelvisY = 0.095 * sin(phase) * walkW * (1 - 0.25 * run)
      P.pelvisZ = -0.02 * cos(phase) * walkW * (1 - 0.3 * run)
      P.spineY = -P.pelvisY * (1.85 + 0.25 * run)
      P.spineZ = -P.pelvisZ * 0.65
      P.spineX = -(0.045 + 0.18 * run) * walkW
      P.bodyY = ((0.024 + 0.048 * run) * cos(2 * phase) - 0.036 * run) * walkW
      P.neckX = -P.spineX * 0.55
      P.headY = -(P.spineY + P.pelvisY) * 0.82
      P.headZ = -(P.spineZ + P.pelvisZ) * 0.7
    }
    return run
  }

  function idle(P, t) {
    const breath = sin(t * 1.65 + seed)
    P.bodyX = (female ? 0.02 : 0.024) * weight
    P.pelvisZ = (female ? -0.042 : -0.032) * weight
    P.spineZ = (female ? 0.036 : 0.028) * weight
    P.chestX = 0.012 * breath
    for (const name of ['r', 'l']) {
      const S = P[name]
      const s = sides[name].s
      const isRight = name === 'r'
      const relaxed = max(0, -s * weight)
      S.hipZ = (female ? 0.028 : 0.035) * weight + s * (female ? 0.004 : 0.026)
      S.hipX = 0.04 * relaxed
      S.kneeX = -0.02 - 0.17 * relaxed
      S.ankleX = 0.1 * relaxed
      S.shX = (isRight ? 0.08 : 0.03) + 0.015 * breath
      S.shZ = s * ((isRight ? 0.13 : 0.09) + (gown ? 0.075 : 0) + 0.008 * breath) + max(0, weight * s) * 0.03
      S.elX = 0.14 + (isRight ? 0.16 : 0)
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
      P.bodyY = female ? -0.66 : -0.69
      P.bodyX = 0
      P.pelvisZ = 0
      P.spineX = -0.08
      for (const [name, S, s] of [['r', r, 1], ['l', l, -1]]) {
        S.hipX = name === 'r' ? 1.66 : 1.58
        S.hipY = -s * 1.28
        S.hipZ = s * 0.28
        S.kneeX = -2.05
        S.ankleX = 0.1
      }
      r.shX = 0.52
      r.shZ = (female ? 0.34 : 0.30) + (gown ? 0.04 : 0)
      r.elX = 1.02
      l.shX = 0.68
      l.shZ = -0.18
      l.elX = 0.62
    } else if (kind === 'bench' || kind === 'cushion') {
      const low = kind === 'cushion'
      P.bodyY = female ? (low ? -0.27 : -0.31) : (low ? -0.285 : -0.34)
      P.bodyX = 0
      P.pelvisZ = 0
      P.spineX = 0.02
      for (const [S, s] of [[r, 1], [l, -1]]) {
        S.hipX = low ? 1.55 : 1.52
        S.hipY = 0
        S.hipZ = s * (female ? (low ? 0.026 : 0.018) : (low ? 0.055 : 0.05))
        S.kneeX = low ? -0.62 : -1.52
        S.ankleX = low ? -0.72 : 0
      }
      r.shX = 0.44
      r.shZ = (female ? 0.36 : 0.31) + (gown ? 0.06 : 0)
      r.elX = 0.98
      l.shX = 0.56
      l.shZ = -0.11
      l.elX = 0.55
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
      J.hip.rotation.set(S.hipX, S.hipY || 0, S.hipZ)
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
    const rot = options.preview ? 0 : root.rotation.y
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
    if (!options.preview) weightTimer -= dt
    if (!options.preview && weightTimer <= 0) {
      weightTimer = 3.5 + Math.random() * 5
      weightGoal = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? -1 : 1
    }
    weight = damp(weight, weightGoal, 1.6, dt)
    lookTimer -= dt
    if (!options.preview && lookTimer <= 0) {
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
    blinkEyes(sin(pi * blink / 0.14))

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
    const isSeat = (k) => k === 'bench' || k === 'cushion' || k === 'sit'
    const wanted = jumping || swimming ? null : nextEmote || null
    if (wanted !== emote) {
      copyPose(from, pose)
      prevSeat = isSeat(emote) ? emote : null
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

    const fSeat = smooth(fade)
    const benchW = (emote === 'bench' ? fSeat : 0) + (fade < 1 && prevSeat === 'bench' ? 1 - fSeat : 0)
    const cushionW = (emote === 'cushion' ? fSeat : 0) + (fade < 1 && prevSeat === 'cushion' ? 1 - fSeat : 0)
    const sitW = (emote === 'sit' ? fSeat : 0) + (fade < 1 && prevSeat === 'sit' ? 1 - fSeat : 0)
    const seated = clamp(benchW + cushionW + sitW, 0, 1)
    const seatKind = isSeat(emote) ? emote : (seated > 0.01 ? prevSeat : null)

    updateHair?.({
      headX: pose.headX,
      headY: pose.headY,
      neckX: pose.neckX,
      spineX: pose.spineX,
      walkW,
      run,
      sp,
      airW,
      seated,
      seatKind,
      t: t + seed,
      hasCloak: look.cloak !== 'none',
      hasScarf: look.scarf === 'scarf',
      hasHood: hood,
      gown,
      female,
    })

    // Breathing swells the chest a little.
    const breath = 1 + 0.012 * sin(t * 1.65 + seed)
    chest.scale.set(1, 1, breath)

    // Clothing follows the legs, wraps over lap/knees when seated, and avoids leg/seat clipping.
    solveLeg(1, pose.r, rKneePos, rAnklePos)
    solveLeg(-1, pose.l, lKneePos, lAnklePos)
    const trail = (0.05 + 0.12 * run) * walkW + 0.04 * airW
    const strideSpread = 0.18 * abs(pose.r.hipX - pose.l.hipX) * (1 - seated)
    const skirtState = {
      pose,
      F,
      trail,
      t: t + seed,
      spread: 0.05 * abs(pose.bodyRoll),
      strideSpread,
      benchW,
      cushionW,
      sitW,
      rKnee: rKneePos,
      rAnkle: rAnklePos,
      lKnee: lKneePos,
      lAnkle: lAnklePos,
    }
    for (const hem of hems) hem.update(skirtState)
    if (cloak) {
      const L = cloak.userData.length
      const lean = pose.pelvisX + pose.spineX + pose.chestX
      const pivotX = lean < 0 ? -lean * 0.48 : -lean
      cloakPivot.rotation.set(pivotX * (1 - swimW), -pose.spineY * 0.5, 0)
      const wTop = female ? 0.34 : 0.38
      const wBot = L > 1 ? 0.64 : 0.5
      const flow = (0.3 + 0.7 * run) * walkW + airW * 0.4 + swimMove * 0.3
      const bowClear = max(0, -lean - 0.1) * (1 - seated)
      const cloakRootY = HIP_HEIGHT + pose.bodyY + 0.47
      const benchSeatY = (0.495 / F.scale) - cloakRootY
      const cushionSeatY = (0.49 / F.scale) - cloakRootY
      const sitFloorY = (0.02 / F.scale) - cloakRootY
      const { position, uv } = cloak.geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = 1 - uv.getY(i)
        const wave = sin(u * 9 + v * 4 - t * (2.5 + 3 * flow)) * v
        let x = u * (wTop + (wBot - wTop) * v) + v * v * clamp(-turnRate * 0.05, -0.2, 0.2)
        let y = -v * L * (1 - 0.25 * flow * v)
        let z = 0.038 + 0.095 * v - 0.125 * 4 * u * u * (1 - v) ** 3 + v ** 1.6 * flow * 0.52 + wave * (0.02 + 0.045 * flow)
        // Ease the cloak out over the tunic, wider hem of a gown, and bowed back.
        z += 0.06 * smooth(v * L * 1.6) + (gown ? 0.065 * smooth(v * L - 0.18) : 0) + bowClear * 0.18 * v
        if (seated > 0.001) {
          let sx = 0, sy = 0, sz = 0
          if (benchW > 0.001) {
            const seatY = benchSeatY + 0.015 + 0.025 * abs(u) + 0.014 * (1 - v)
            const excess = max(0, seatY - y)
            const bx = x * (1 + 0.18 * excess)
            const by = y < seatY ? seatY : y
            const bz = min(0.24, z + 0.02 * excess) - 0.14 * smooth(abs(u) * 2) * min(0.35, excess)
            sx += bx * benchW; sy += by * benchW; sz += bz * benchW
          }
          if (cushionW > 0.001) {
            const seatY = cushionSeatY + 0.015 + 0.02 * abs(u)
            const excess = max(0, seatY - y)
            const cx = x * (1 + 0.2 * excess)
            const cy = y < seatY ? seatY : y
            const cz = min(0.35, z + excess * 0.22)
            sx += cx * cushionW; sy += cy * cushionW; sz += cz * cushionW
          }
          if (sitW > 0.001) {
            const floorY = sitFloorY + 0.012 + 0.015 * (1 - v)
            const excess = max(0, floorY - y)
            const fx = x * (1 + 0.28 * excess)
            const fy = y < floorY ? floorY : y
            const fz = z + excess * 0.42
            sx += fx * sitW; sy += fy * sitW; sz += fz * sitW
          }
          x += (sx / seated - x) * seated
          y += (sy / seated - y) * seated
          z += (sz / seated - z) * seated
        }
        position.setXYZ(i, x, y, z)
      }
      position.needsUpdate = true
      cloak.geometry.computeVertexNormals()
    }
    const hasCloak = Boolean(cloak)
    const bowLean = max(0, -(pose.pelvisX + pose.spineX + pose.chestX)) * (1 - seated)
    tails.forEach((tail, k) => {
      const { position, uv } = tail.geometry.attributes
      const flow = walkW * (0.4 + 0.6 * run) + airW * 0.5
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = 1 - uv.getY(i)
        let tz = 0.115 + (hasCloak ? 0.045 * smooth(v * 2) : 0) + v * (0.06 + flow * 0.42 + bowLean * 0.16) + 0.04 * sin(v * 8 - t * 3.2 + k) * v
        if (benchW > 0.01) tz = min(tz, 0.24)
        position.setXYZ(
          i,
          -0.075 + u * 0.06 - v * (0.045 * (k ? 1 : 0.5) + 0.04 * seated),
          0.2 - v * (k ? 0.34 : 0.46) * (1 - 0.4 * flow - 0.18 * seated) + 0.03 * v * sin(v * 7 - t * 3) + bowLean * 0.07 * v,
          tz,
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
  return { root, head, shadow, update, dispose, avatar: look }
}

const newPoseZero = newPose()
