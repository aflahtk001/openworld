import { addPortrait, skinMaterial } from './portrait.js'
import { computeFootKinematics, crouchAngles, gaitCycleAdvance, reachLeg } from './gait.js'
import { jumpFrame, placeFoot, seatFrame, strideRate, swayFrame, travel } from './motion.js'
import { fabric, figure, recorded } from './dress.js'
import * as T from 'three'
import { BIND_ARM, BONES, BUILD, band } from './figure.js'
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
    shoulderW: BUILD.male.shoulderW,
    chestX: 1.18,
    chestZ: 0.74,
    torso: [[0.13, -0.08], [0.135, 0], [0.147, 0.1], [0.166, 0.22], [0.175, 0.31], [0.165, 0.37], [0.118, 0.43], [0.058, 0.46], [0.001, 0.465]],
    pelvis: [[0.001, -0.14], [0.08, -0.135], [0.134, -0.09], [0.15, -0.02], [0.14, 0.04], [0.13, 0.07]],
    thigh: [0.112, 0.084],
    calf: [0.06, 0.04],
    upperArm: [0.05, 0.039],
    forearm: [0.041, 0.029],
    neck: 0.054,
    head: [0.102, 0.124, 0.114],
    hand: 0.04,
  },
  female: {
    scale: 0.955,
    hipW: 0.1,
    shoulderW: BUILD.female.shoulderW,
    chestX: 1.13,
    chestZ: 0.74,
    torso: [[0.14, -0.08], [0.122, 0], [0.118, 0.1], [0.138, 0.22], [0.146, 0.31], [0.138, 0.37], [0.1, 0.43], [0.05, 0.455], [0.001, 0.46]],
    pelvis: [[0.001, -0.14], [0.09, -0.135], [0.15, -0.09], [0.168, -0.02], [0.155, 0.04], [0.14, 0.07]],
    thigh: [0.112, 0.08],
    calf: [0.057, 0.036],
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
  return {
    hipX: 0, hipY: 0, hipZ: 0,
    kneeX: 0, ankleX: 0, ankleY: 0, ankleZ: 0,
    shX: 0, shY: 0, shZ: 0,
    elX: 0, elY: 0,
    wrX: 0, wrY: 0, wrZ: 0,
    fingerCurl: 0,
  }
}
function newPose() {
  return {
    bodyY: 0, bodyX: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0,
    pelvisX: 0, pelvisY: 0, pelvisZ: 0,
    spineX: 0, spineY: 0, spineZ: 0, chestX: 0, chestY: 0, chestZ: 0,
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

// Resting arms, solved so the left palm lies on the thigh and the right hand
// steadies the lantern: shoulder XYZ, elbow XY, wrist XYZ.
const REST = {
  male: {
    bench: [[0.137, -0.541, -0.121, 0.816, -0.212, 0.275, -1.137, -0.5], [-0.077, 0.403, 0.113, 2.13, 0.041, -0.55, -0.099, 0.422]],
    cushion: [[-0.239, 0.206, -0.109, 1.643, -0.63, 0.616, -1.5, -0.484], [-0.13, 0.29, 0.398, 0.653, -0.246, 0.664, -0.383, -0.033]],
    sit: [[0.412, 0.26, -0.107, 0.708, -0.559, 0.505, -1.358, -0.499], [-0.124, -0.262, 0.802, 1.111, 0.349, 0.556, -0.769, 0.071]],
  },
  female: {
    bench: [[0.166, -0.343, -0.11, 0.723, -0.299, 0.331, -1.152, -0.5], [-0.12, 0.183, 0.106, 2.11, 0.121, -0.55, -0.114, 0.284]],
    cushion: [[-0.247, 0.135, -0.15, 1.641, -0.489, 0.602, -1.5, -0.46], [0.08, 0.081, 0.386, 0.385, -0.081, 0.814, -0.358, -0.137]],
    sit: [[0.363, -0.127, -0.105, 0.698, 0.001, 0.545, -1.428, -0.357], [-0.028, -0.196, 0.762, 0.807, 0.331, 0.732, -0.751, 0.034]],
  },
}
// Heights of each seat and of the floor before it, and where the feet go.
const SEATS = {
  bench: { top: 0.495, floor: 0, feet: [0.43, 0.38], stand: 0.4, splay: 0.05 },
  cushion: { top: 0.49, floor: 0.25, feet: [0.6, 0.52], stand: 0.56, splay: 0.1 },
}
const UP = new T.Vector3(0, 1, 0)
const SIT_TIME = 1.35, RISE_TIME = 1.1, MOUNT_TIME = 1.5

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

// Lift cloth out of the saddle and the barrel of the horse below it.
function clearHorse(v, top, gap) {
  const ry = 0.37 + gap, rx = 0.315 + gap, cy = top - 0.37
  const dx = v.x / rx, dy = (v.y - cy) / ry, d = Math.hypot(dx, dy)
  if (d >= 1) return
  if (v.y > cy + 0.1) v.y = cy + ry * Math.sqrt(max(0, 1 - dx * dx))
  else v.x = (v.x < 0 ? -1 : 1) * rx * Math.sqrt(max(0, 1 - dy * dy))
}

// Cloth lying across the horse's back falls down its sides past the edge.
function overBack(v) {
  const beyond = abs(v.x) - 0.23
  if (beyond <= 0) return
  v.x = (v.x < 0 ? -1 : 1) * (0.23 + 0.3 * beyond)
  v.y -= 0.95 * beyond
}

function skirt(parent, material, shape, { yTop, length, rTop, rBot, sx, sz, follow, flare, isGown = false, wornWithGown = false }) {
  const heightSegs = isGown ? 14 : length > 0.25 ? 10 : 6
  const geometry = new T.CylinderGeometry(rTop, rBot, length, shape.crowd ? 28 : 48, heightSegs, true)
  geometry.translate(0, yTop - length / 2, 0)
  geometry.scale(sx, 1, sz)
  // Start from the fitted waist, clear the hips, then fall in soft folds.
  const cut = geometry.attributes.position
  for (let i = 0; i < cut.count; i++) {
    const x = cut.getX(i), y = cut.getY(i), z = cut.getZ(i), r = Math.hypot(x, z), a = atan2(x, -z)
    const h = (yTop - y) / length
    const body = shape.surface(max(HIP_HEIGHT + y, 0.82), a, true) + (wornWithGown ? 0.016 : 0.008)
    const drape = smooth(h * 2.2) * h
    const fold = 1 + (isGown ? 0.075 : 0.05) * drape * sin(a * (isGown ? 11 : 9) + 0.8 * sin(a * 2))
    const out = (body + (max(r, body) - body) * smooth(h * 1.5)) * fold
    cut.setXYZ(i, sin(a) * out, y, -cos(a) * out)
  }
  const base = geometry.attributes.position.array.slice()
  const mesh = new T.Mesh(geometry, material)
  parent.add(mesh)
  mesh.frustumCulled = false
  const vPos = new T.Vector3()
  const vSeat = new T.Vector3()
  const vLap = new T.Vector3()
  const vLeft = new T.Vector3()
  const turnR = new T.Matrix4()
  const turnL = new T.Matrix4()
  const rideR = new T.Matrix4()
  const rideL = new T.Matrix4()
  const shinR = new T.Vector3()
  const shinL = new T.Vector3()
  const turn = new T.Euler(0, 0, 0, 'XZY')
  const short = !isGown && !wornWithGown

  function update(state) {
    const {
      pose, F, trail, t, spread, strideSpread,
      benchW, cushionW, sitW, rideW, rideTop, breeze, rKnee, rAnkle, rHeel, lKnee, lAnkle, lHeel,
    } = state
    const hipR = pose.r.hipX
    const hipL = pose.l.hipX
    const seatedTotal = clamp(benchW + cushionW + sitW, 0, 1)
    if (rideW > 0.001) {
      rideR.makeRotationFromEuler(turn.set(pose.r.hipX, pose.r.hipY, pose.r.hipZ))
      rideL.makeRotationFromEuler(turn.set(pose.l.hipX, pose.l.hipY, pose.l.hipZ))
      shinR.subVectors(rAnkle, rKnee).normalize()
      shinL.subVectors(lAnkle, lKnee).normalize()
    }
    const layerOut = wornWithGown && !isGown ? 0.022 : 0
    const pad = isGown ? 0.016 : wornWithGown ? 0.038 : 0.018
    const rHipX = F.hipW, lHipX = -F.hipW
    const benchTopP = 0.495 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const cushionTopP = 0.49 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const cushionFloorP = 0.25 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const sitFloorP = 0.015 / F.scale - (HIP_HEIGHT + pose.bodyY)
    const lapD = 0.43
    if (short && seatedTotal > 0.001) {
      turnR.makeRotationFromEuler(turn.set(pose.r.hipX, pose.r.hipY * 0.3, pose.r.hipZ * 0.3))
      turnL.makeRotationFromEuler(turn.set(pose.l.hipX, pose.l.hipY * 0.3, pose.l.hipZ * 0.3))
    }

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

      if (short && seatedTotal > 0.001) {
        // A tunic is carried by the thighs: the front lies over the lap and
        // falls between the knees, while the back gathers on the seat.
        const top = smooth((-z0 / rBase - 0.1) / 0.6)
        const carry = smooth(d / 0.09)
        const along = dy + (-0.115 - 0.95 * d - dy) * top
        const above = z0 + (-F.thigh[0] - 0.018 + 0.02 * h - z0) * top
        const out = 1 - 0.06 * top
        vLap.set(x0 * out - rHipX, along, above).applyMatrix4(turnR)
        vLap.x += rHipX
        vLeft.set(x0 * out - lHipX, along, above).applyMatrix4(turnL)
        vLeft.x += lHipX
        vLap.lerp(vLeft, 1 - smooth(wR))
        vLap.y += HIP_JOINT - 0.03 * h * (1 - abs(2 * wR - 1)) - (0.055 * cushionW + 0.05 * sitW) * h
        vLap.set(x0 + (vLap.x - x0) * carry, y0 + (vLap.y - y0) * carry, z0 + (vLap.z - z0) * carry)
        const seatY = (benchW * benchTopP + cushionW * cushionTopP + sitW * sitFloorP) / seatedTotal + 0.008
        vSeat.set(x0 * (1 + 0.16 * h), max(y0, seatY), z0 + 0.03 * h)
        vSeat.lerp(vLap, frontW)
        vSeat.y = max(vSeat.y, seatY)
        vPos.lerp(vSeat, seatedTotal)
      } else if (seatedTotal > 0.001) {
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

      if (rideW > 0.001) {
        // Astride: cloth parts over the saddle, follows each leg down its outer
        // side, and spreads over the horse's back behind.
        const held = min(d, 0.4), hang = d - held
        const lie = (out, turned, shin, hipX, s) => {
          out.set((x0 - hipX) * (1 + 0.12 * h) + s * layerOut, yTop - held - HIP_JOINT, z0 * (1 + 0.1 * h)).applyMatrix4(turned)
          out.x += hipX + shin.x * hang * 0.5 + s * 0.05 * hang
          out.y += HIP_JOINT - hang * 0.94
          out.z += shin.z * hang * 0.7 + breeze * hang * 0.5
        }
        lie(vLap, rideR, shinR, rHipX, 1)
        lie(vLeft, rideL, shinL, lHipX, -1)
        vLap.lerp(vLeft, 1 - smooth(wR))
        const rear = smooth((z0 / rBase - 0.05) / 0.7) * smooth(d / 0.12)
        vSeat.set(x0 * (1 + 1.1 * h), max(y0, rideTop + 0.02 + 0.05 * smooth((d - 0.2) / 0.3)), z0 + min(0.5, 0.62 * d) * smooth(d / 0.3))
        overBack(vSeat)
        vLap.lerp(vSeat, rear)
        clearHorse(vLap, rideTop, 0.012 + layerOut + (wornWithGown ? 0.004 : 0))
        const carried = smooth(d / 0.07)
        vLap.set(x0 + (vLap.x - x0) * carried, y0 + (vLap.y - y0) * carried, z0 + (vLap.z - z0) * carried)
        vPos.lerp(vLap, rideW)
      }

      // Capsule push-out against both thighs & shins so knees/legs never pierce cloth.
      const colW = smooth(h * 20)
      if (colW > 0.01) {
        const preferUp = seatedTotal > 0.25 && frontW > 0.25
        if (short) pushCapsule(vPos, 0.05, -0.05, 0.01, -0.05, -0.05, 0.01, 0.108, 0.108, false, colW * (1 - benchW) * (1 - rideW))
        pushCapsule(vPos, rHipX, HIP_JOINT, 0, rKnee.x, rKnee.y, rKnee.z, F.thigh[0] + pad, F.thigh[1] + pad, preferUp, colW)
        pushCapsule(vPos, lHipX, HIP_JOINT, 0, lKnee.x, lKnee.y, lKnee.z, F.thigh[0] + pad, F.thigh[1] + pad, preferUp, colW)
        pushCapsule(vPos, rKnee.x, rKnee.y, rKnee.z, rAnkle.x, rAnkle.y, rAnkle.z, F.calf[0] + pad, F.calf[1] * 1.15 + pad, false, colW)
        pushCapsule(vPos, lKnee.x, lKnee.y, lKnee.z, lAnkle.x, lAnkle.y, lAnkle.z, F.calf[0] + pad, F.calf[1] * 1.15 + pad, false, colW)
        if (isGown && seatedTotal < 0.5 && rideW < 0.5) {
          const heelW = colW * (1 - seatedTotal)
          pushCapsule(vPos, rAnkle.x, rAnkle.y, rAnkle.z, rHeel.x, rHeel.y, rHeel.z, F.calf[1] * 1.15 + pad, 0.058 + pad, false, heelW)
          pushCapsule(vPos, lAnkle.x, lAnkle.y, lAnkle.z, lHeel.x, lHeel.y, lHeel.z, F.calf[1] * 1.15 + pad, 0.058 + pad, false, heelW)
        }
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

// The cloak is gathered over the top of the shoulders.
const cloakRise = (v) => 0.066 * max(0, 1 - v * 5)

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
  const trim = mat(look.trim, { roughness: 0.4, metalness: 0.25 })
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
  const shape = figure(look.body, options.crowd)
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
    const shoulder = pivot(chest, s * F.shoulderW, 0.115, 0.005)
    const elbow = pivot(shoulder, 0, -0.29, 0)
    elbow.rotation.order = 'YXZ'
    const wrist = pivot(elbow, 0, -0.255, 0)
    wrist.rotation.order = 'XZY'
    const mirrored = ([x, y, z]) => [s * x, y, z]
    const knuckle = pivot(wrist, ...mirrored(shape.knuckle))
    const tip = pivot(knuckle, ...mirrored(shape.tip))
    const thumb = pivot(wrist, ...mirrored(shape.thumb))
    const toe = pivot(ankle, 0, -0.035, -0.09)
    sides[name] = { s, hip, knee, ankle, toe, shoulder, elbow, wrist, knuckle, tip, thumb }
  }

  // Dress the body around the joints, posed as it was fitted: standing straight
  // with both arms held a little out.
  const gown = look.lower === 'gown'
  for (const { s, shoulder } of Object.values(sides)) shoulder.rotation.z = s * BIND_ARM
  root.updateMatrixWorld(true)
  const joints = { pelvis, spine, chest, neck }
  for (const [name, J] of Object.entries(sides))
    for (const part of ['hip', 'knee', 'ankle', 'toe', 'shoulder', 'elbow', 'wrist', 'knuckle', 'tip', 'thumb'])
      joints[name + part[0].toUpperCase() + part.slice(1)] = J[part]
  const skeleton = new T.Skeleton(BONES.map((name) => joints[name]))
  function dress(geometry, material) {
    const m = new T.SkinnedMesh(geometry, material)
    model.add(m)
    m.updateMatrixWorld(true)
    m.bind(skeleton)
    m.boundingSphere = geometry.boundingSphere
    return m
  }
  // The photographed folds average mid grey, so brighten the dye to match.
  const folds = shape.crowd ? { map: fabric.clothFar } : { map: fabric.cloth, normalMap: fabric.clothNormal }
  const dyed = (hex, lift, extra) => {
    const material = track(new T.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0, ...extra }), materials)
    material.color.multiplyScalar(lift)
    if (material.normalMap) material.normalScale.set(1.15, -1.15)
    return material
  }
  dress(shape.shirt, dyed(look.topColor, 1.6, { ...folds, side: T.DoubleSide }))
  const trousers = dyed(look.lowerColor, 1.6, folds)
  // Judge depth as if the trousers were a finger's width deeper, so the cloth
  // hanging over them always wins where the two touch.
  const tuck = { value: 0.016 }
  trousers.onBeforeCompile = (shader) => {
    shader.uniforms.tuck = tuck
    shader.vertexShader = 'uniform float tuck;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 deeper = projectionMatrix * (mvPosition - vec4(0.0, 0.0, tuck, 0.0));
      gl_Position.z = deeper.z / deeper.w * gl_Position.w;`)
  }
  dress(shape.trousers, trousers)
  dress(shape.boots, dyed(look.boots, 1.55, { map: fabric.boots, normalMap: fabric.bootsNormal, roughness: 0.52, side: T.DoubleSide }))
  const flesh = track(skinMaterial(look, fabric[look.body]), materials)
  dress(shape.rHand, flesh)
  dress(shape.lHand, flesh)
  dress(shape.neck, track(skinMaterial(look), materials))

  // Belt, buckle and buttons rest on the finished cloth.
  const onCloth = (g, y) => track(g, geometries).translate(0, -y, 0)
  const spineY = HIP_HEIGHT + 0.08
  mesh(spine, onCloth(band(shape, 0.97, 1.018, 0.013, { tilt: 0.006 }), spineY), mat('#4a2a20', { roughness: 0.55, side: T.DoubleSide }))
  const front = (y) => -shape.surface(y, 0, true)
  const buckle = mesh(spine, track(new T.TorusGeometry(0.019, 0.0042, 6, 4), geometries), trim, 0, 0.994 - spineY + 0.006, front(0.994) - 0.017)
  buckle.rotation.z = pi / 4
  const buttonCount = look.top === 'doublet' ? 6 : 3
  for (let i = 0; i < buttonCount; i++) {
    const y = look.top === 'doublet' ? 1.075 + i * 0.066 : 1.23 + i * 0.075
    const parent = y > 1.28 ? chest : spine
    ball(parent, 0, y - (y > 1.28 ? spineY + 0.26 : spineY), front(y) - 0.002, 0.0085, 0.0085, 0.005, trim, BEAD)
  }
  // Tunic or doublet hem, and a gown below it
  const hems = []
  if (gown) {
    hems.push(skirt(pelvis, cloth(look.lowerColor), shape, {
      yTop: 0.048, length: 0.93, rTop: female ? 0.152 : 0.14, rBot: 0.36, sx: 1.12, sz: 0.88, follow: 0.72, flare: 0.08, isGown: true,
    }))
  }
  const hemFollow = gown ? 0.72 : 0.85
  hems.push(skirt(pelvis, cloth(look.topColor), shape, look.top === 'tunic'
    ? { yTop: 0.048, length: 0.36, rTop: gown ? (female ? 0.164 : 0.156) : 0.156, rBot: gown ? 0.262 : 0.212, sx: gown ? 1.15 : 1.12, sz: gown ? 0.92 : 0.88, follow: hemFollow, flare: 0.12, wornWithGown: gown }
    : { yTop: 0.048, length: 0.15, rTop: gown ? (female ? 0.164 : 0.156) : 0.156, rBot: gown ? 0.215 : 0.19, sx: gown ? 1.15 : 1.12, sz: gown ? 0.92 : 0.88, follow: hemFollow, flare: 0.08, wornWithGown: gown }))

  for (const hem of hems) geometries.push(hem.geometry)

  // Turned-back cuffs hide the join between sleeve and hand.
  for (const { elbow } of Object.values(sides)) {
    const w = BUILD[look.body].wrist
    lathe(elbow, [[w * 0.8, -0.243], [w * 1.04, -0.25], [w * 1.26, -0.247], [w * 1.36, -0.222], [w * 1.34, -0.2], [w * 1.1, -0.194]], trim, 1, 1)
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
    // Where the clothed back lies behind each point, so the cloak rests on it.
    const points = cloak.geometry.attributes.uv
    cloak.userData.back = Float32Array.from({ length: points.count }, (_, i) => {
      const x = abs(points.getX(i) - 0.5) * (female ? 0.36 : 0.4)
      const y = HIP_HEIGHT + 0.47 + cloakRise(1 - points.getY(i)) - (1 - points.getY(i)) * cloak.userData.length
      if (y < 0.95) return -1
      let near = pi / 2, far = pi
      for (let n = 0; n < 12; n++) {
        const a = (near + far) / 2
        if (shape.surface(y, a, true) * sin(a) > x) near = a
        else far = a
      }
      return -cos(far) * shape.surface(y, far, true) - 0.1 + 0.014
    })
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
  let dip = 0
  let dipV = 0
  let climb = 0
  let fall = 0
  let lastY = null
  let surge = 0
  let t0 = 0
  let swimW = 0
  let swimMove = 0
  let turnRate = 0
  let lastRot = null
  let lastT = null
  let emote = null
  let emoteT = 0
  let fade = 1
  let fadeTime = 0.38
  let stepped = 0
  let drift = 0
  let run = 0
  const course = new T.Vector3(0, 0, -1)
  const lastSpot = new T.Vector3()
  const moved = new T.Vector3()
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
  const rHeelPos = new T.Vector3()
  const lKneePos = new T.Vector3()
  const lAnklePos = new T.Vector3()
  const lHeelPos = new T.Vector3()
  let prevSeat = null
  let handReady = false

  function solveLeg(s, S, kneeOut, ankleOut, heelOut) {
    tmpE.set(S.hipX, S.hipY || 0, S.hipZ, 'XZY')
    tmpQ.setFromEuler(tmpE)
    kneeOut.set(0, -0.42, 0).applyQuaternion(tmpQ)
    kneeOut.x += s * F.hipW
    kneeOut.y += HIP_JOINT
    ankleOut.set(0, -0.42 - 0.4 * cos(S.kneeX), -0.4 * sin(S.kneeX)).applyQuaternion(tmpQ)
    ankleOut.x += s * F.hipW
    ankleOut.y += HIP_JOINT
    const ax = S.ankleX || 0, kx = S.kneeX || 0
    const hy = -0.055 * cos(ax) - 0.065 * sin(ax) - 0.4
    const hz = -0.055 * sin(ax) + 0.065 * cos(ax)
    heelOut.set(0, -0.42 + hy * cos(kx) - hz * sin(kx), hy * sin(kx) + hz * cos(kx)).applyQuaternion(tmpQ)
    heelOut.x += s * F.hipW
    heelOut.y += HIP_JOINT
  }

  function gait(P, pitch, roll) {
    return travel(recorded, { phase, sp: max(sp, 0.5), drift, female, gown, hipW: F.hipW, pitch, roll }, P)
  }

  const stand = { r: { y: 0, pitch: 0, roll: 0 }, l: { y: 0, pitch: 0, roll: 0 } }
  function idle(P, t) {
    // Slow sway recorded from a person standing still, plus shifts of weight.
    const sway = swayFrame(recorded, t + seed)
    const breath = sin(t * 1.65 + seed)
    P.bodyX = (female ? 0.032 : 0.028) * weight
    P.bodyY = -0.014 - 0.008 * abs(weight)
    P.pelvisX = 0.03 + sway.pelvisX
    P.pelvisY = 0.04 * weight + sway.pelvisY
    P.pelvisZ = (female ? -0.062 : -0.04) * weight + sway.pelvisZ
    P.spineX = -0.04 + sway.spineX
    P.spineY = -0.03 * weight + sway.spineY
    P.spineZ = (female ? 0.05 : 0.034) * weight + sway.spineZ
    P.chestX = -0.02 + 0.012 * breath + sway.chestX
    P.chestZ = sway.chestZ
    P.headX = 0.01 + sway.headX
    P.headY = sway.headY
    for (const name of ['r', 'l']) {
      const S = P[name]
      const s = sides[name].s
      const isRight = name === 'r'
      const relaxed = max(0, -s * weight)
      const foot = stand[name]
      foot.x = s * ((female ? 0.082 : 0.112) + 0.012 * relaxed)
      foot.z = (isRight ? 0.012 : -0.02) - 0.05 * relaxed
      foot.yaw = -s * (0.13 + 0.12 * relaxed)
      foot.knee = -s * (0.06 + 0.1 * relaxed)
      placeFoot(P, name, foot, F.hipW)
      S.shX = (isRight ? 0.1 : 0.07) + 0.015 * breath + sway[isRight ? 'rShX' : 'lShX']
      S.shZ = s * ((isRight ? 0.15 : 0.1) + (gown ? 0.075 : 0) + 0.008 * breath) + max(0, weight * s) * 0.03
      S.elX = 0.2 + (isRight ? 0.14 : 0)
      S.wrX = 0.02 * breath
      S.wrY = s * 0.3
      S.wrZ = -s * 0.04
      S.fingerCurl = isRight ? 0.88 : 0.3 + 0.03 * breath
    }
  }

  function restArms(P, kind) {
    const sigh = 0.012 * sin(t0 * 1.65 + seed)
    REST[look.body][kind].forEach(([shX, shY, shZ, elX, elY, wrX, wrY, wrZ], i) => {
      Object.assign(i ? P.r : P.l, { shX: shX + sigh, shY, shZ, elX: elX - sigh, elY, wrX, wrY, wrZ, fingerCurl: i ? 0.95 : 0.2 })
    })
  }

  // In the air the pose follows recorded jumps from take-off to touch-down.
  // Running jumps also split the legs.
  function leap(P, rise, stride) {
    const J = jumpFrame(recorded, clamp((1 - rise) / 2, 0, 1))
    const up = smooth(rise), down = smooth(-rise * 1.15), over = 1 - max(up, down)
    const lead = phase % (2 * pi) < pi ? P.l : P.r
    for (const [S, s] of [[P.r, 1], [P.l, -1]]) {
      const near = S === lead ? 1 : -1
      const split = stride * (up * (near > 0 ? 0.62 : -0.42) + over * 0.5 * near + down * 0.3 * near)
      S.hipX = J.hipX + split + 0.04 * near
      S.kneeX = J.kneeX - stride * (up * (near > 0 ? 0.55 : 0.05) + over * 0.35 + down * (near > 0 ? 0 : 0.3)) - 0.05 * (1 - near)
      S.ankleX = J.ankleX
      S.ankleY = S.ankleZ = S.hipY = 0
      S.hipZ = s * 0.05
      // Arms swing up with the push, then open for balance on the way down.
      S.shX = (J.shX + 0.55 * up - near * stride * (0.45 * up + 0.4 * over + 0.2 * down)) * (s > 0 ? 0.7 : 1)
      S.shY = 0
      S.shZ = s * (J.shZ * 0.8 + 0.1 * down)
      S.elX = J.elX * 0.85
      S.elY = 0
      S.wrX = 0.1 * down
      S.fingerCurl = s > 0 ? 0.9 : 0.3 + 0.2 * up
    }
    P.pelvisX = J.pelvis - 0.05 * stride
    P.spineX = J.trunk - 0.08 * stride * over
    P.neckX = J.neck * 0.4
    P.headX = J.neck * 0.6
    P.pelvisY = P.spineY = P.pelvisZ = P.spineZ = P.chestX = P.chestY = P.chestZ = 0
    P.bodyX = P.bodyY = P.bodyZ = 0
  }

  // Sitting down and standing up follow the timing of recorded people: bend
  // forward over the feet, move the hips, then straighten.
  function seatPose(P, kind, q, rising) {
    const seat = SEATS[kind]
    const now = seatFrame(recorded, q, rising), first = seatFrame(recorded, 0, rising), last = seatFrame(recorded, 1, rising)
    const extra = (key) => now[key] - first[key] - (last[key] - first[key]) * q
    const height = clamp(now.h, 0, 1)
    const down = 1 - height
    const floor = seat.floor / F.scale
    const seated = seat.top / F.scale + 0.075
    const back = clamp(rising ? now.back / first.back : now.back / last.back, 0, 1)
    P.bodyX = 0
    P.pelvisZ = P.pelvisY = P.spineY = P.spineZ = P.chestY = P.chestZ = 0
    P.bodyZ = -seat.stand * (1 - back)
    const hip = seated + (floor + 0.865 - seated) * height
    P.bodyY = hip - HIP_HEIGHT - HIP_JOINT
    P.bodyPitch = P.bodyRoll = 0
    P.pelvisX = clamp(extra('pelvis') * 1.15, -0.6, 0.1)
    P.spineX = (kind === 'bench' ? -0.05 : -0.07) * down + clamp(extra('trunk'), -0.5, 0.05) * 0.7
    P.chestX = clamp(extra('trunk'), -0.5, 0.05) * 0.3
    P.neckX = -(P.pelvisX + P.spineX) * 0.45
    P.headX = 0
    for (const [name, s, reach] of [['r', 1, seat.feet[0]], ['l', -1, seat.feet[1]]]) {
      placeFoot(P, name, {
        x: s * (F.hipW + reach * seat.splay * 0.9), y: floor, z: -reach, pitch: 0, roll: 0,
        yaw: -s * 0.14, knee: -s * (0.05 + seat.splay * down),
      }, F.hipW)
    }
    restArms(P, kind)
  }

  // Astride a horse: feet in the stirrups, weight down through the heels, the
  // left hand on the reins and the lantern held clear in the right.
  function ridePose(P) {
    const k = 1 / F.scale, fast = smooth((mount.speed - 5) / 4)
    const trot = smooth((mount.speed - 2.2) / 1) * (1 - fast)
    const beat = mount.beat * 2 * pi
    const rise = trot * 0.055 * max(0, sin(beat)) + fast * (0.055 + 0.015 * sin(beat))
    P.bodyX = mount.x * k
    P.bodyY = (mount.y + 0.105 + rise) * k - HIP_HEIGHT - HIP_JOINT
    P.bodyZ = (mount.z - 0.03 * fast) * k
    P.bodyPitch = P.bodyRoll = 0
    // Tip forward with the pace, and stay upright when the horse pitches.
    const tip = 0.05 + 0.08 * trot + 0.34 * fast + clamp(mount.lean, -0.3, 0.5) * 0.45
    const follow = 0.035 * sin(beat * (fast > 0.5 ? 1 : 2) + 0.8) * smooth(mount.speed / 1.2)
    P.pelvisX = -tip * 0.55 + follow
    P.spineX = -tip * 0.3 - follow * 1.4
    P.chestX = -tip * 0.15
    P.pelvisY = P.spineY = P.chestY = P.chestZ = 0
    P.pelvisZ = mount.roll * 0.5
    P.spineZ = -mount.roll * 0.3
    P.neckX = tip * 0.42
    P.headX = tip * 0.3 + lookPitch * 0.6
    P.headY = clamp(lookYaw * 0.8, -0.7, 0.7)
    P.headZ = 0
    for (const [name, s] of [['r', 1], ['l', -1]]) {
      placeFoot(P, name, {
        x: (mount.x + s * 0.372) * k, y: (mount.y - 0.61) * k, z: (mount.z - 0.13 + 0.05 * fast) * k,
        pitch: 0.12, roll: 0, yaw: -s * 0.3, knee: -s * 0.55,
      }, F.hipW)
    }
    const give = 0.07 * sin(beat * 2 + 0.6) * smooth(mount.speed / 1.5), S = P.l, L = P.r
    Object.assign(S, { shX: 0.42 + 0.3 * fast + tip * 0.5 + give, shY: 0, shZ: 0.2, elX: 1.22 - 0.3 * fast - give, elY: 0.2, wrX: 0.05, wrY: 0, wrZ: 0, fingerCurl: 0.95 })
    Object.assign(L, { shX: 0.34 + tip * 0.7 + give * 0.4, shY: 0, shZ: 0.42, elX: 1.12 - give, elY: 0, wrX: 0, wrY: 0, wrZ: 0, fingerCurl: 0.95 })
  }

  function emotePose(P, kind, t) {
    const r = P.r,
      l = P.l
    if (kind === 'wave') {
      r.shX = 2.15
      r.shZ = 0.45 + 0.28 * sin(t * 9)
      r.elX = 0.55 + 0.25 * sin(t * 9 + 1)
      r.elY = 0
      r.wrZ = 0.22 * sin(t * 9 + 0.8)
      r.fingerCurl = 0.14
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
      const settle = 1 - smooth(emoteT / SIT_TIME)
      P.bodyY = female ? -0.66 : -0.69
      P.bodyX = 0
      P.pelvisZ = 0
      P.spineX = -0.08 - 0.35 * sin(pi * settle)
      P.neckX = 0.05
      for (const [name, S, s] of [['r', r, 1], ['l', l, -1]]) {
        S.hipX = name === 'r' ? 1.66 : 1.58
        S.hipY = -s * 1.28
        S.hipZ = s * 0.28
        S.kneeX = -2.05
        S.ankleX = 0.1
      }
      restArms(P, kind)
    } else if (kind === 'ride') {
      ridePose(P)
    } else if (SEATS[kind]) {
      seatPose(P, kind, clamp(emoteT / SIT_TIME, 0, 1), false)
    } else if (kind === 'lantern') {
      r.shX = 2.65
      r.shZ = 0.25
      r.elX = 0.25
      r.fingerCurl = 0.9
      P.headX = 0.32
      P.spineX = 0.05
    }
  }

  function apply(P) {
    body.position.set(P.bodyX, HIP_HEIGHT + P.bodyY, P.bodyZ)
    body.rotation.set(P.bodyPitch, 0, P.bodyRoll)
    pelvis.rotation.set(P.pelvisX, P.pelvisY, P.pelvisZ)
    spine.rotation.set(P.spineX, P.spineY, P.spineZ)
    chest.rotation.set(P.chestX, P.chestY, P.chestZ)
    neck.rotation.set(P.neckX, P.headY * 0.35, 0)
    head.rotation.set(P.headX, P.headY * 0.65, P.headZ)
    for (const name of ['r', 'l']) {
      const S = P[name]
      const J = sides[name]
      J.hip.rotation.set(S.hipX, S.hipY || 0, S.hipZ)
      J.knee.rotation.set(S.kneeX, 0, 0)
      J.ankle.rotation.set(S.ankleX, S.ankleY, S.ankleZ)
      // The ball of the foot stays flat while the heel peels away.
      const sole = computeFootKinematics(P, name, F.hipW)
      const planted = 1 - smooth((sole.toe[1] - 0.012) / 0.07)
      J.toe.rotation.x = clamp(-sole.worldPitch, 0, 0.95) * planted * (1 - airW)
      J.shoulder.rotation.set(S.shX, S.shY, S.shZ)
      J.elbow.rotation.set(S.elX, S.elY, 0)
      J.wrist.rotation.set(S.wrX, S.wrY || 0, S.wrZ || 0)
      const curl = S.fingerCurl || 0
      J.knuckle.rotation.z = -J.s * curl
      J.tip.rotation.z = -J.s * curl * 1.05
      J.thumb.rotation.set(curl * 0.18, J.s * curl * 0.3, -J.s * curl * 0.35)
    }
  }

  const mount = { x: 0, y: 1.55, z: 0, lean: 0, roll: 0, speed: 0, beat: 0 }
  const grip = new T.Vector3()

  function update(t, dt, speed = 0, jumping = false, swimming = false, nextEmote = null, footstep = null) {
    if (lastT !== null && (dt === undefined || dt === null)) dt = t - lastT
    lastT = t
    dt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.1)
    speed = Number.isFinite(speed) ? max(0, speed) : 0

    t0 = t
    const eased = damp(sp, speed, 9, dt)
    // Lean into a start and sit back into a stop.
    surge = damp(surge, dt > 0 ? clamp((eased - sp) / dt, -30, 30) : 0, 8, dt)
    sp = eased
    const rot = options.preview ? 0 : root.rotation.y
    if (lastRot === null) lastRot = rot
    const rawTurn = dt > 0 ? angleDiff(rot, lastRot) / dt : 0
    lastRot = rot
    turnRate = damp(turnRate, clamp(rawTurn, -8, 8), 10, dt)
    const turning = abs(turnRate) > 1.4 && sp < 0.6
    const moving = !swimming && !jumping && (sp > 0.25 || turning)
    walkW = damp(walkW, moving ? (sp > 0.25 ? 1 : 0.35) : 0, 7, dt)

    // Advance gait phase at natural human cadence; u=0 (phase=2*PI*k) is Right Heel Strike,
    // u=0.5 (phase=PI*(2*k+1)) is Left Heel Strike.
    // Work out which way the body travels compared with where it faces.
    if (dt > 0 && !options.preview) {
      const dx = (root.position.x - lastSpot.x) / dt, dz = (root.position.z - lastSpot.z) / dt
      const pace = Math.hypot(dx, dz)
      if (pace > 0.2 && pace < 25 && speed > 0.1) {
        const c = cos(rot), s = sin(rot), blend = 1 - exp(-14 * dt)
        course.x += ((dx * c - dz * s) / pace - course.x) * blend
        course.z += ((dx * s + dz * c) / pace - course.z) * blend
      }
    }
    if (sp < 0.15) course.set(0, 0, -1)
    drift = atan2(course.x, -course.z)
    const phaseRate = turning ? gaitCycleAdvance(sp, turnRate, turning).phaseRate : strideRate(recorded, max(sp, 0.5), drift) * min(1, sp / 0.3)
    const before = Math.floor(phase / pi)
    if (!jumping && !swimming) phase += phaseRate * dt
    if (footstep && !jumping && !swimming && sp > 0.15) {
      const after = Math.floor(phase / pi)
      if (after !== before) footstep(speed, after % 2 ? -1 : 1)
    }

    // Jumping, landing and swimming. The climb comes from the actual height, so
    // hops, long falls and other players' jumps all read correctly.
    const height = root.position.y
    if (jumping) {
      const v = lastY === null || dt <= 0 || airT === 0 ? 6.7 : (height - lastY) / dt
      climb = airT === 0 ? 1 : damp(climb, clamp(v / 6.2, -1.3, 1), 22, dt)
      if (v < 0) fall = max(fall, -v)
      airT += dt
    } else {
      if (airT > 0.12) dipV += clamp(fall * 0.3, 0.7, 2.7)
      airT = fall = 0
    }
    lastY = height
    // Knees and hips give like a damped spring, then push back up.
    dipV += (-190 * dip - 19 * dipV) * dt
    dip = clamp(dip + dipV * dt, -0.01, 0.3)
    airW = damp(airW, jumping ? 1 : 0, jumping ? 20 : 16, dt)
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
    const roll = clamp(turnRate * max(sp, 1) * 0.018, -0.28, 0.28)
    run = gait(act, clamp(-surge * 0.0085, -0.17, 0.13), roll)
    blendPose(base, act, walkW)
    base.headY += lookYaw
    base.headX += lookPitch
    base.chestX += 0.012 * sin(t * 1.65 + seed)
    if (!jumping && !swimming) {
      const minFootY = min(
        computeFootKinematics(base, 'r', F.hipW).minY,
        computeFootKinematics(base, 'l', F.hipW).minY,
      )
      if (minFootY < 0) base.bodyY -= minFootY
    }

    if (airW > 0.01) {
      copyPose(act, base)
      act.bodyPitch *= 0.4
      leap(act, climb, smooth(sp / 5))
      blendPose(base, act, airW)
    }
    if (abs(dip) > 0.001) {
      const give = crouchAngles(dip), k = dip / 0.2
      for (const [S, s] of [[base.r, 1], [base.l, -1]]) {
        S.hipX += give.hipX
        S.kneeX += give.kneeX
        S.ankleX += give.ankleX
        S.shX -= 0.3 * k
        S.shZ += s * 0.16 * k
        S.elX += 0.45 * k
      }
      base.pelvisX -= 0.22 * k
      base.spineX -= 0.24 * k
      base.neckX += 0.3 * k
      for (const S of [base.r, base.l]) S.hipX += 0.22 * k
      base.bodyY -= dip
      if (!jumping && !swimming) {
        const low = min(computeFootKinematics(base, 'r', F.hipW).minY, computeFootKinematics(base, 'l', F.hipW).minY)
        base.bodyY -= low * (1 - airW)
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
    const isSeat = (k) => k === 'bench' || k === 'cushion' || k === 'sit' || k === 'ride'
    const wanted = jumping || swimming ? null : nextEmote || null
    if (wanted !== emote) {
      copyPose(from, pose)
      prevSeat = isSeat(emote) ? emote : null
      // Taking or leaving a seat moves the root in one frame. Carry the body over
      // from where it was, so it steps across instead of jumping.
      stepped = 0
      if (SEATS[wanted] || SEATS[prevSeat] || wanted === 'ride' || prevSeat === 'ride') {
        moved.copy(lastSpot).sub(root.position)
        if (moved.length() < 3.5) {
          moved.applyAxisAngle(UP, -root.rotation.y).divideScalar(F.scale)
          from.bodyX += moved.x
          from.bodyY += moved.y
          from.bodyZ += moved.z
          stepped = Math.hypot(moved.x, moved.z)
        }
      }
      emote = wanted
      emoteT = 0
      fade = 0
      fadeTime = wanted === 'ride' || prevSeat === 'ride' ? MOUNT_TIME : SEATS[wanted] ? 0.3 + 0.12 * stepped : wanted === 'sit' ? 0.8 : SEATS[prevSeat] && stepped < 1.2 ? RISE_TIME : prevSeat ? 0.6 + 0.15 * stepped : 0.38
    }
    emoteT += dt
    // Walking off hurries the last part of standing up.
    fade = min(1, fade + (dt / fadeTime) * (prevSeat && !isSeat(emote) && sp > 0.4 ? 1.9 : 1))
    const vaulting = fade < 1 && (emote === 'ride' || prevSeat === 'ride')
    copyPose(target, base)
    if (emote) emotePose(target, emote, t)
    if (vaulting) {
      // Up on the stirrup, over the horse's back, then down into the saddle;
      // getting down runs the same way in reverse.
      const up = emote === 'ride', q = up ? fade : 1 - fade
      const low = up ? from : target, high = up ? target : from
      blendPose(copyPose(pose, low), high, smooth((q - 0.3) / 0.7))
      const rise = smooth(q / 0.62), over = smooth((q - 0.38) / 0.5), swing = sin(pi * clamp((q - 0.3) / 0.65, 0, 1))
      pose.bodyY = low.bodyY + (high.bodyY - low.bodyY) * rise + 0.12 * swing
      pose.bodyX = low.bodyX + (high.bodyX - low.bodyX) * over
      pose.bodyZ = low.bodyZ + (high.bodyZ - low.bodyZ) * over
      pose.pelvisX -= 0.45 * swing
      pose.neckX += 0.25 * swing
      pose.r.hipX -= 0.75 * swing
      pose.r.hipZ += 0.95 * swing
      pose.r.kneeX -= 0.35 * swing
      pose.l.shX += 0.5 * swing
    } else if (fade < 1) blendPose(copyPose(pose, from), target, smooth(fade))
    else copyPose(pose, target)
    if (fade < 1 && !emote && SEATS[prevSeat] && stepped < 1.2) {
      copyPose(act, target)
      seatPose(act, prevSeat, fade, true)
      act.bodyX += moved.x
      act.bodyY += moved.y
      act.bodyZ += moved.z
      blendPose(copyPose(pose, act), target, smooth((fade - 0.62) / 0.38))
    } else if (fade < 1 && !vaulting && prevSeat && !isSeat(emote)) {
      // Weight goes over the feet before the legs straighten.
      const lean = sin(pi * fade) * 0.36
      pose.pelvisX -= lean
      pose.spineX -= lean * 0.6
      pose.neckX += lean * 0.9
      pose.r.hipX += lean
      pose.l.hipX += lean
    }
    if (fade < 1 && !vaulting && stepped > 0.3 && (isSeat(emote) || stepped >= 1.2)) {
      // One stride with each foot covers the distance.
      const stride = min(1, stepped)
      for (const [S, w] of [[pose.r, sin(pi * clamp(fade * 1.8 - 0.1, 0, 1))], [pose.l, sin(pi * clamp(fade * 1.8 - 0.7, 0, 1))]]) {
        S.hipX += 0.42 * w * stride
        S.kneeX -= 0.75 * w * stride
      }
    }
    lastSpot.copy(root.position)
    if (!jumping && !swimming && !isSeat(emote) && !(fade < 1 && isSeat(prevSeat))) {
      // Whatever the gesture, feet never sink below the ground.
      const low = min(computeFootKinematics(pose, 'r', F.hipW).minY, computeFootKinematics(pose, 'l', F.hipW).minY)
      if (low < 0) pose.bodyY -= low * (1 - airW) * (1 - swimW)
    }
    apply(pose)

    const fSeat = SEATS[emote] ? smooth((emoteT / SIT_TIME - 0.25) / 0.7) : smooth(fade)
    const benchW = (emote === 'bench' ? fSeat : 0) + (fade < 1 && prevSeat === 'bench' ? 1 - fSeat : 0)
    const cushionW = (emote === 'cushion' ? fSeat : 0) + (fade < 1 && prevSeat === 'cushion' ? 1 - fSeat : 0)
    const sitW = (emote === 'sit' ? fSeat : 0) + (fade < 1 && prevSeat === 'sit' ? 1 - fSeat : 0)
    const rideW = (emote === 'ride' ? smooth((fade - 0.45) / 0.5) : 0) + (fade < 1 && prevSeat === 'ride' ? 1 - smooth(fade / 0.5) : 0)
    const seated = clamp(benchW + cushionW + sitW, 0, 1)
    const breeze = rideW * smooth(mount.speed / 10)
    const rideTop = (mount.y + 0.015) / F.scale - (HIP_HEIGHT + pose.bodyY)
    const seatKind = isSeat(emote) && emote !== 'ride' ? emote : (seated > 0.01 ? prevSeat : null)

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
    solveLeg(1, pose.r, rKneePos, rAnklePos, rHeelPos)
    solveLeg(-1, pose.l, lKneePos, lAnklePos, lHeelPos)
    const trail = (0.05 + 0.12 * run) * walkW + 0.04 * airW
    const strideSpread = 0.18 * abs(pose.r.hipX - pose.l.hipX) * (1 - seated)
    tuck.value = 0.016 + 0.045 * clamp(cushionW + sitW, 0, 1) + 0.012 * benchW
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
      rideW,
      rideTop,
      breeze,
      rKnee: rKneePos,
      rAnkle: rAnklePos,
      rHeel: rHeelPos,
      lKnee: lKneePos,
      lAnkle: lAnklePos,
      lHeel: lHeelPos,
    }
    for (const hem of hems) hem.update(skirtState)
    if (cloak) {
      const L = cloak.userData.length
      const lean = pose.pelvisX + pose.spineX + pose.chestX
      const pivotX = lean < 0 ? -lean * 0.48 : -lean
      cloakPivot.rotation.set(pivotX * (1 - swimW), -pose.spineY * 0.5, 0)
      const wTop = female ? 0.34 : 0.38
      const wBot = L > 1 ? 0.64 : 0.5
      const flow = (0.3 + 0.7 * run) * walkW * (1 - rideW) + airW * 0.4 + swimMove * 0.3 + breeze * 0.95
      const backY = (mount.y + 0.03) / F.scale - (HIP_HEIGHT + pose.bodyY + 0.47)
      const bowClear = max(0, -lean - 0.1) * (1 - seated)
      const tunicMoveClear = (0.065 + 0.36 * trail + 0.18 * strideSpread) * (1 - seated)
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
        let y = cloakRise(v) - v * L * (1 - 0.25 * flow * v)
        let z = 0.038 + 0.095 * v - 0.125 * 4 * u * u * (1 - v) ** 3 + v ** 1.3 * flow * 0.56 + wave * (0.02 + 0.045 * flow)
        // Ease the cloak out over the tunic (including mid-stride/run back hem), gown hem, and bowed back.
        const midBand = sin(pi * clamp(v * L / 0.95, 0, 1))
        z += 0.08 * smooth(v * L * 1.8) + tunicMoveClear * midBand + (gown ? 0.065 * smooth(v * L - 0.18) : 0) + bowClear * 0.18 * v
        z = max(z, cloak.userData.back[i])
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
        if (rideW > 0.001) {
          // Falls behind the saddle and over the horse's flanks.
          const excess = max(0, backY - y), far = z + excess * 0.85 + 0.05 * v
          tmpV.set(x * (1 + 0.5 * v), y, far)
          if (excess > 0) {
            tmpV.y = backY + 0.07 * smooth((far - 0.2) / 0.25) - 0.12 * smooth((far - 0.75) / 0.4)
            overBack(tmpV)
          }
          x += (tmpV.x - x) * rideW
          y += (tmpV.y - y) * rideW
          z += (tmpV.z - z) * rideW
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
      const flow = walkW * (0.4 + 0.6 * run) * (1 - rideW) + airW * 0.5 + breeze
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
    sides.l.wrist.getWorldPosition(grip)
    root.getWorldQuaternion(qRoot)
    grip.sub(root.position).applyQuaternion(qInverse.copy(qRoot).invert())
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
    skeleton.dispose()
  }
  update(0, 0)
  return {
    root, head, shadow, update, dispose, avatar: look,
    /** Where the saddle is, from the horse, before updating with the 'ride' pose. */
    ride: (seat) => Object.assign(mount, seat),
    /** The hand on the reins, from the traveler's own spot, once settled. */
    rein: () => (emote === 'ride' && fade === 1 ? grip : null),
  }
}

const newPoseZero = newPose()
