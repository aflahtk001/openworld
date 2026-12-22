import { GAIT_CONSTANTS, computeFootKinematics, computeGaitStep, createPose } from './gait.js'

// Plays motion recorded from real people (see assets/avatars/CREDITS.md).
// Each travel clip is one averaged stride of 48 samples that starts as the
// right foot lands. Feet are stored as paths over the ground instead of joint
// angles, so a stride can be stretched to any speed and still plant cleanly.

const { sin, cos, abs, min, max, sqrt, atan2, asin, acos, hypot, floor, sign, PI } = Math
const TAU = PI * 2
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (x) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
const wrapAngle = (a) => atan2(sin(a), cos(a))

const FRAMES = 48
const CORE = ['bodyX', 'bodyY', 'bodyZ', 'pelvisX', 'pelvisY', 'pelvisZ', 'spineX', 'spineY', 'spineZ',
  'chestX', 'chestY', 'chestZ', 'neckX', 'headX', 'headY', 'headZ']
const LEG = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'knee']
const ARM = ['shX', 'shY', 'shZ', 'elX', 'wrX', 'wrY', 'wrZ']
const WIDTH = CORE.length + 2 * (LEG.length + ARM.length)
const LEG_AT = { r: CORE.length, l: CORE.length + LEG.length + ARM.length }
const ARM_AT = { r: LEG_AT.r + LEG.length, l: LEG_AT.l + LEG.length }
const NAMES = ['FW', 'BW', 'FR', 'BR', 'SR', 'SL', 'RR', 'RL']
const SEAT = ['h', 'back', 'pelvis', 'trunk', 'neck', 'shX', 'shZ', 'elX']
const JUMP = ['h', 'pelvis', 'trunk', 'neck', 'shX', 'shZ', 'elX', 'hipX', 'kneeX', 'ankleX']
const SWAY = ['pelvisX', 'pelvisY', 'pelvisZ', 'spineX', 'spineY', 'spineZ', 'chestX', 'chestY', 'chestZ',
  'neckX', 'headX', 'headY', 'headZ', 'rShX', 'rShZ', 'lShX', 'lShZ']
const { THIGH, CALF, HIP_HEIGHT, HIP_JOINT, HEEL, TOE } = GAIT_CONSTANTS
const SOLE = 0.07
const REACH = THIGH + CALF - 0.016
const HEADING = { F: 0, R: PI / 2, B: PI, L: -PI / 2 }

export function openMotion(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 0
  const info = NAMES.map(() => Array.from({ length: 5 }, () => view.getFloat32((at += 4) - 4, true)))
  const read = (rows, width) => {
    const data = new Float32Array(rows * width)
    for (let i = 0; i < data.length; i++, at += 2) data[i] = view.getInt16(at, true) / 8000
    return { data, rows, width }
  }
  const clips = {}
  NAMES.forEach((name, i) => {
    const [time, stride, left, right, leftStance] = info[i]
    clips[name] = { ...read(FRAMES, WIDTH), time, stride, start: { r: 0, l: left }, stance: { r: right, l: leftStance } }
  })
  const table = (rows, names) => ({ ...read(rows, names.length), names })
  const M = { ride: new Map(), clips, sit: table(33, SEAT), rise: table(33, SEAT), jump: table(29, JUMP), sway: table(40, SWAY) }
  clips.FS = sprint(clips.FR)
  for (const clip of Object.values(clips)) {
    clip.mean = new Float32Array(WIDTH)
    for (let i = 0; i < clip.data.length; i++) clip.mean[i % WIDTH] += clip.data[i] / FRAMES
  }
  return M
}

// The recording room was too short for full speed, so a fast run takes its legs
// from the sprint curves and keeps the recorded trunk and arms.
function sprint(jog) {
  const data = jog.data.slice()
  const stance = 0.29, stride = 3.4
  const pose = createPose()
  const paths = { r: [], l: [] }
  for (let i = 0; i < FRAMES; i++) {
    computeGaitStep({ sp: 9.6, u: i / FRAMES }, pose)
    data[i * WIDTH + 1] = pose.bodyY - 0.02
    for (const side of ['r', 'l']) {
      const foot = computeFootKinematics(pose, side)
      const pivot = foot.worldPitch > 0 ? HEEL : TOE
      const contact = foot.worldPitch > 0 ? foot.heel : foot.toe
      paths[side].push([contact[0] - pivot[0], max(0, contact[1]), contact[2] - pivot[2], foot.worldPitch])
    }
  }
  for (const side of ['r', 'l']) {
    const shift = side === 'r' ? 0 : FRAMES / 2
    for (let i = 0; i < FRAMES; i++) {
      const [x, y, z, pitch] = paths[side][i]
      let n = (i - shift + FRAMES) % FRAMES
      if (n > FRAMES * 0.76) n -= FRAMES
      const u = n / FRAMES
      // A sprinter covers about a metre over each planted foot.
      const held = u < 0 ? smooth(1 + u / 0.24) : u <= stance ? 1 : smooth(1 - (u - stance) / 0.16)
      const line = max(-0.41, 0.075 + stride * (u - stance / 2))
      const lift = u < 0 ? max(y, 0.09 * sin(clamp(-u / 0.24, 0, 1) * 1.6)) * (1 - held) + 0.05 * sin(clamp(-u / 0.12, 0, 1) * PI) : y * smooth((u - stance) / 0.12)
      const tip = clamp(pitch, -1.15, 0.25)
      data.set([x * 0.8, lift, z + (min(line, 0.62) - z) * held, tip, 0, 0, 0], i * WIDTH + LEG_AT[side])
    }
  }
  return { ...jog, data, time: 0.62, stride, stance: { r: stance, l: stance } }
}

function sample(table, u, out, loop = true) {
  const { data, rows, width } = table
  const t = loop ? (((u % 1) + 1) % 1) * rows : clamp(u, 0, 1) * (rows - 1)
  const i = min(floor(t), rows - 1), f = t - i
  const a = i * width, b = (loop ? (i + 1) % rows : min(i + 1, rows - 1)) * width
  for (let k = 0; k < width; k++) out[k] = data[a + k] + (data[b + k] - data[a + k]) * f
  return out
}

const scratch = {}
function readNamed(table, u, loop) {
  const row = sample(table, u, (scratch.row ??= new Float32Array(WIDTH)), loop)
  const out = {}
  table.names.forEach((name, i) => (out[name] = row[i]))
  return out
}
export const seatFrame = (M, q, rising = false) => readNamed(rising ? M.rise : M.sit, q, false)
export const swayFrame = (M, seconds) => readNamed(M.sway, seconds / 10, true)
/** `u` runs 0 to 1 from take-off to touch-down, then on to 1.75 while standing up. */
export const jumpFrame = (M, u) => readNamed(M.jump, u <= 1 ? (u * 16) / 28 : (16 + ((u - 1) * 12) / 0.75) / 28, false)

// Which recordings to mix for a speed and travel direction, measured clockwise
// from straight ahead. In between, the hips and feet turn toward the travel.
export function strideMix(speed, drift = 0) {
  const d = wrapAngle(drift)
  const a = abs(d)
  const front = 1 - smooth((a - 1.05) / 0.3)
  const back = smooth((a - 1.8) / 0.3)
  const side = max(0, 1 - front - back)
  const list = []
  const add = (name, weight, heading) => weight > 0.001 && list.push({ name, weight, turn: wrapAngle(d - heading) })
  const run = smooth((speed - 2.1) / 0.9), fast = smooth((speed - 2) / 1.7)
  add('FW', front * (1 - run), HEADING.F)
  add('FR', front * run * (1 - fast), HEADING.F)
  add('FS', front * run * fast, HEADING.F)
  const hurry = smooth((speed - 1.5) / 0.7)
  add(d > 0 ? 'SR' : 'SL', side * (1 - hurry), d > 0 ? HEADING.R : HEADING.L)
  add(d > 0 ? 'RR' : 'RL', side * hurry, d > 0 ? HEADING.R : HEADING.L)
  add('BW', back * (1 - hurry), HEADING.B)
  add('BR', back * hurry, HEADING.B)
  return { list, run: front * run + (side + back) * hurry * 0.4 }
}

// People speed up by lengthening the stride and quickening it together.
function strideTime(clip, name, speed) {
  if (name === 'FS' || name === 'FR') return 0.62 * (5.5 / max(speed, 1.2)) ** 0.42
  const natural = clip.stride / clip.time
  return clamp(clip.time * (natural / max(speed, 0.15)) ** (name[0] === 'S' || name === 'RR' || name === 'RL' ? 0.85 : 0.5), 0.34, 1.75)
}

export function strideRate(M, speed, drift = 0) {
  if (speed < 0.02) return 0
  let time = 0
  for (const { name, weight } of strideMix(speed, drift).list) time += weight * strideTime(M.clips[name], name, speed)
  return TAU / time
}

// Small rotation helpers on row-major 3x3 arrays.
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]]
const flip = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
const turnX = (a) => { const c = cos(a), s = sin(a); return [1, 0, 0, 0, c, -s, 0, s, c] }
const turnY = (a) => { const c = cos(a), s = sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c] }
const turnZ = (a) => { const c = cos(a), s = sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1] }
const spin = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]

const hipsOf = (P) => mul(mul(turnX(P.bodyPitch || 0), turnZ(P.bodyRoll || 0)), mul(mul(turnX(P.pelvisX), turnY(P.pelvisY)), turnZ(P.pelvisZ)))
function hipPoint(P, hips, s, hipW) {
  const p = spin(hips, s * hipW, HIP_JOINT, 0)
  return [p[0] + P.bodyX, p[1] + HIP_HEIGHT + P.bodyY, p[2] + (P.bodyZ || 0)]
}
function footTurn(foot) {
  return mul(mul(turnY(foot.yaw), turnX(foot.pitch)), turnZ(foot.roll))
}
function ankleOf(foot, turn) {
  const pivot = foot.pitch > 0 ? HEEL : TOE
  const lifted = spin(turn, ...pivot), level = spin(turnY(foot.yaw), ...pivot)
  return [foot.x + level[0] - lifted[0], foot.y + SOLE + level[1] - lifted[1], foot.z + level[2] - lifted[2]]
}

/** Bends one leg so its foot rests exactly on `foot` {x, y, z, pitch, yaw, roll, knee}. */
export function placeFoot(P, side, foot, hipW, hips = hipsOf(P)) {
  const s = side === 'r' ? 1 : -1
  const S = P[side]
  const turn = footTurn(foot)
  const ankle = ankleOf(foot, turn)
  const hip = hipPoint(P, hips, s, hipW)
  const inHips = flip(hips)
  const [x, y, z] = spin(inHips, ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2])
  // Ease into full stretch so the knee never snaps straight.
  const full = THIGH + CALF - 0.0005, ease = 0.035
  let d = max(hypot(x, y, z), 0.25)
  if (d > full - ease) d = full - ease * Math.exp(-(d - full + ease) / ease)
  const atHip = acos(clamp((THIGH * THIGH + d * d - CALF * CALF) / (2 * THIGH * d), -1, 1))
  const atKnee = acos(clamp((THIGH * THIGH + CALF * CALF - d * d) / (2 * THIGH * CALF), -1, 1))
  // The knee hinge: level, turned toward where the knee points, square to the leg.
  const n = hypot(x, y, z) || 1
  const down = [x / n, y / n, z / n]
  let hinge = spin(inHips, cos(foot.knee), 0, -sin(foot.knee))
  const along = hinge[0] * down[0] + hinge[1] * down[1] + hinge[2] * down[2]
  hinge = hinge.map((v, i) => v - along * down[i])
  const h = hypot(...hinge) || 1
  hinge = hinge.map((v) => v / h)
  const up = down.map((v) => -v)
  const front = [hinge[1] * up[2] - hinge[2] * up[1], hinge[2] * up[0] - hinge[0] * up[2], hinge[0] * up[1] - hinge[1] * up[0]]
  const thigh = mul([hinge[0], up[0], front[0], hinge[1], up[1], front[1], hinge[2], up[2], front[2]], turnX(atHip))
  S.hipX = atan2(thigh[7], thigh[4])
  S.hipY = atan2(thigh[2], thigh[0])
  S.hipZ = asin(clamp(-thigh[1], -1, 1))
  S.kneeX = atKnee - PI
  const sole = mul(flip(mul(mul(hips, thigh), turnX(S.kneeX))), turn)
  S.ankleX = atan2(-sole[5], sole[8])
  S.ankleY = asin(clamp(sole[2], -1, 1))
  S.ankleZ = atan2(-sole[1], sole[0])
}

// How far the hips must sink for both planted legs to reach the ground.
function hipDrop(P, feet, hipW) {
  const hips = hipsOf(P)
  let drop = 0
  for (const side of ['r', 'l']) {
    const foot = feet[side]
    const planted = 1 - smooth(foot.y / 0.05)
    if (planted <= 0) continue
    const ankle = ankleOf(foot, footTurn(foot))
    const hip = hipPoint(P, hips, side === 'r' ? 1 : -1, hipW)
    const flat = hypot(ankle[0] - hip[0], ankle[2] - hip[2])
    const tall = sqrt(max(0.05, REACH * REACH - flat * flat))
    drop = max(drop, (hip[1] - ankle[1] - tall) * planted)
  }
  return drop
}

// Hips ride the whole stride at an even height instead of dipping at each step,
// so the drop is measured around the stride once per speed and then smoothed.
const PHASES = 24
function rideHeight(M, state, width) {
  const key = (speed) => [speed, Math.round(wrapAngle(state.drift || 0) * 8), state.female ? 1 : 0].join()
  const at = clamp(state.sp, 0, 12) * 5
  const curve = (step) => {
    const name = key(step)
    let table = M.ride.get(name)
    if (!table) {
      const P = createPose()
      const raw = Array.from({ length: PHASES }, (_, i) => {
        stride(M, { ...state, sp: max(step / 5, 0.02), drift: Math.round(wrapAngle(state.drift || 0) * 8) / 8, phase: (i / PHASES) * TAU, pitch: 0, roll: 0 }, P)
        return hipDrop(P, feet, width)
      })
      const near = (list, i, reach, mix) => mix(...Array.from({ length: reach * 2 + 1 }, (_, k) => list[(i + k - reach + PHASES) % PHASES]))
      const crest = raw.map((_, i) => near(raw, i, 1, max))
      const soft = (list) => list.map((_, i) => near(list, i, 2, (a, b, c, d, e) => (a + 2 * b + 3 * c + 2 * d + e) / 9))
      table = soft(soft(crest))
      M.ride.set(name, table)
    }
    const u = ((((state.phase / TAU) % 1) + 1) % 1) * PHASES
    const i = floor(u) % PHASES
    return table[i] + (table[(i + 1) % PHASES] - table[i]) * (u - floor(u))
  }
  const low = floor(at)
  return curve(low) + (curve(low + 1) - curve(low)) * (at - low)
}

const row = new Float32Array(WIDTH)
const feet = { r: {}, l: {} }

function stride(M, { phase, sp, drift = 0, female = false, gown = false, pitch = 0, roll = 0 }, P) {
  const { list, run } = strideMix(sp, drift)
  const u = phase / TAU
  for (const name of CORE) P[name] = 0
  P.bodyPitch = pitch
  P.bodyRoll = roll
  for (const side of ['r', 'l']) {
    for (const name of LEG) feet[side][name] = 0
    for (const name of ARM) P[side][name] = 0
    P[side].elY = 0
  }
  for (const { name, weight: w, turn } of list) {
    const clip = M.clips[name]
    const time = strideTime(clip, name, sp)
    const stretch = clamp((sp * time) / clip.stride, 0, 2.6)
    sample(clip, u, row)
    const swing = clamp(stretch, 0.35, name === 'FS' || name === 'FR' ? 1.7 : 1.75)
    const mean = clip.mean
    const around = (i, gain) => mean[i] + (row[i] - mean[i]) * gain
    CORE.forEach((key, i) => {
      const twist = key === 'pelvisY' || key === 'spineY' || key === 'chestY'
      const gain = i < 3 ? min(stretch, 1.3) : twist ? swing : sqrt(swing)
      P[key] += w * (key === 'bodyY' ? row[i] * (name === 'FS' ? 0.8 : gain) : around(i, gain))
    })
    // Hips take part of an angled path and the shoulders stay facing ahead.
    P.pelvisY -= w * turn * 0.45
    P.spineY += w * turn * 0.25
    P.chestY += w * turn * 0.2
    const c = cos(turn), s = sin(turn)
    const sideways = name[0] === 'S' || name === 'RR' || name === 'RL'
    for (const side of ['r', 'l']) {
      const i = LEG_AT[side], foot = feet[side]
      const x = (sideways ? around(i, stretch) : around(i, 1)) * (female && !sideways ? 0.72 : 1)
      const z = sideways ? row[i + 2] : around(i + 2, stretch)
      foot.x += w * (x * c - z * s)
      foot.z += w * (x * s + z * c)
      foot.y += w * row[i + 1] * clamp(sqrt(stretch), 0.5, 1.25)
      foot.pitch += w * row[i + 3] * clamp(stretch, 0.4, 1.1)
      foot.yaw += w * (row[i + 4] - turn * 0.8)
      foot.roll += w * row[i + 5] * 0.7
      foot.knee += w * (row[i + 6] - turn * 0.7)
      const j = ARM_AT[side], S = P[side]
      const right = side === 'r'
      ARM.forEach((key, k) => {
        // The right hand carries the lantern, so it swings less.
        const gain = (key === 'shX' ? swing : sqrt(swing)) * (right ? 0.62 : 1)
        S[key] += w * around(j + k, gain)
      })
    }
  }
  if (female) {
    P.pelvisY *= 1.12
    P.pelvisZ *= 1.3
  }
  for (const [side, s] of [['r', 1], ['l', -1]]) {
    const S = P[side]
    const ahead = clamp((S.shX + 0.1) / 0.6, 0, 1)
    S.shZ += s * ((female ? 0 : 0.03) + (gown ? 0.09 : 0) + (side === 'r' ? 0.05 : 0))
    S.elX = max(0.1, S.elX + (side === 'r' ? 0.1 : 0.06 + 0.1 * ahead) * (1 - run))
    S.fingerCurl = side === 'r' ? 0.88 : 0.3 + 0.42 * run + 0.08 * ahead
  }
  return run
}

/** One instant of walking, running or stepping sideways or backward. */
export function travel(M, state, P) {
  const width = state.hipW ?? GAIT_CONSTANTS.HIP_W.male
  const drop = rideHeight(M, state, width)
  const run = stride(M, state, P)
  P.bodyY -= drop
  const hips = hipsOf(P)
  placeFoot(P, 'r', feet.r, width, hips)
  placeFoot(P, 'l', feet.l, width, hips)
  return run
}
