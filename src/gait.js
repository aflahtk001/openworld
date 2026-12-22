const { sin, cos, abs, min, max, atan2, hypot, sqrt, exp, PI } = Math
const TAU = PI * 2

export const GAIT_CONSTANTS = Object.freeze({
  HIP_HEIGHT: 0.94,
  HIP_JOINT: -0.06,
  THIGH: 0.42,
  CALF: 0.40,
  HEEL: Object.freeze([0, -0.07, 0.06]),
  TOE: Object.freeze([0, -0.07, -0.11]),
  HIP_W: Object.freeze({ male: 0.096, female: 0.1 }),
})

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (x) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
const wrap01 = (u) => ((u % 1) + 1) % 1
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}

export function runFactor(sp) {
  return smooth((max(0, sp) - 5.4) / 3.2)
}

export function createPose() {
  const side = () => ({
    hipX: 0, hipY: 0, hipZ: 0,
    kneeX: 0, ankleX: 0,
    shX: 0, shY: 0, shZ: 0,
    elX: 0, elY: 0,
    wrX: 0, wrY: 0, wrZ: 0,
    fingerCurl: 0,
  })
  return {
    bodyY: 0, bodyX: 0, bodyPitch: 0, bodyRoll: 0,
    pelvisX: 0, pelvisY: 0, pelvisZ: 0,
    spineX: 0, spineY: 0, spineZ: 0, chestX: 0,
    neckX: 0, headX: 0, headY: 0, headZ: 0,
    r: side(),
    l: side(),
  }
}

// Periodic Fritsch-Carlson monotone cubic Hermite spline on u in [0, 1).
// Guarantees C^1 continuity across wraparound and zero overshoot between knots.
function compilePeriodicSpline(knots) {
  const n = knots.length
  const ts = new Float64Array(n + 2)
  const vs = new Float64Array(n + 2)
  for (let i = 0; i < n; i++) {
    ts[i + 1] = knots[i][0]
    vs[i + 1] = knots[i][1]
  }
  ts[0] = knots[n - 1][0] - 1
  vs[0] = knots[n - 1][1]
  ts[n + 1] = knots[0][0] + 1
  vs[n + 1] = knots[0][1]

  const h = new Float64Array(n + 1)
  const d = new Float64Array(n + 1)
  for (let i = 0; i <= n; i++) {
    h[i] = ts[i + 1] - ts[i]
    d[i] = (vs[i + 1] - vs[i]) / h[i]
  }

  const m = new Float64Array(n + 2)
  for (let i = 1; i <= n; i++) {
    const d0 = d[i - 1]
    const d1 = d[i]
    if (d0 * d1 <= 0) {
      m[i] = 0
    } else {
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / d0 + w2 / d1)
    }
  }
  m[0] = m[n]
  m[n + 1] = m[1]

  return function evalSpline(uRaw) {
    const u = wrap01(uRaw)
    let seg = 0
    if (u < ts[1]) {
      // Between wrapped last knot (t_{n-1} - 1) and first knot (t_0)
      const hSeg = h[0]
      const s = (u - ts[0]) / hSeg
      const s2 = s * s
      const s3 = s2 * s
      return (
        (2 * s3 - 3 * s2 + 1) * vs[0] +
        (s3 - 2 * s2 + s) * hSeg * m[0] +
        (-2 * s3 + 3 * s2) * vs[1] +
        (s3 - s2) * hSeg * m[1]
      )
    }
    for (let i = 1; i <= n; i++) {
      if (u <= ts[i + 1] || i === n) {
        seg = i
        break
      }
    }
    const hSeg = h[seg]
    const s = (u - ts[seg]) / hSeg
    const s2 = s * s
    const s3 = s2 * s
    return (
      (2 * s3 - 3 * s2 + 1) * vs[seg] +
      (s3 - 2 * s2 + s) * hSeg * m[seg] +
      (-2 * s3 + 3 * s2) * vs[seg + 1] +
      (s3 - s2) * hSeg * m[seg + 1]
    )
  }
}

// Walking leg kinematics (phi = 0 is Heel Strike, 0..0.60 stance, 0.60..1.00 swing).
// Double support occurs during 0.00..0.10 and 0.50..0.60.
const WALK_CURVES = {
  male: {
    hipX: compilePeriodicSpline([
      [0.00, 0.44],
      [0.12, 0.27],
      [0.26, 0.00],
      [0.38, -0.22],
      [0.50, -0.36],
      [0.60, -0.18],
      [0.74, 0.16],
      [0.88, 0.47],
      [0.95, 0.46],
    ]),
    kneeX: compilePeriodicSpline([
      [0.00, -0.05],
      [0.12, -0.25],
      [0.26, -0.04],
      [0.38, -0.05],
      [0.45, -0.13],
      [0.50, -0.25],
      [0.60, -0.68],
      [0.73, -1.03],
      [0.86, -0.58],
      [0.95, -0.10],
    ]),
    ankleX: compilePeriodicSpline([
      [0.00, -0.06],  // worldPitch ~ +0.33 (heel down, toe up)
      [0.12, -0.02],  // worldPitch ~ 0.00 (flat foot)
      [0.26, 0.04],   // worldPitch ~ 0.00 (tibia rolls over ankle)
      [0.38, 0.25],   // worldPitch ~ -0.02 (max stance dorsiflexion)
      [0.45, 0.28],   // worldPitch ~ -0.15 (heel rise)
      [0.50, 0.29],   // worldPitch ~ -0.32 (ball/toe push-off)
      [0.59, -0.26],  // push-off plantarflexion peak before toe-off
      [0.66, -0.02],  // rapid swing dorsiflexion for toe clearance
      [0.75, 0.06],   // mid-swing dorsiflexed
      [0.88, 0.04],   // terminal swing dorsiflexed
      [0.96, -0.04],
    ]),
  },
  female: {
    hipX: compilePeriodicSpline([
      [0.00, 0.42],
      [0.12, 0.25],
      [0.26, 0.00],
      [0.38, -0.21],
      [0.50, -0.34],
      [0.60, -0.17],
      [0.74, 0.15],
      [0.88, 0.44],
      [0.95, 0.43],
    ]),
    kneeX: compilePeriodicSpline([
      [0.00, -0.05],
      [0.12, -0.24],
      [0.26, -0.04],
      [0.38, -0.05],
      [0.45, -0.13],
      [0.50, -0.25],
      [0.60, -0.66],
      [0.73, -1.01],
      [0.86, -0.56],
      [0.95, -0.10],
    ]),
    ankleX: compilePeriodicSpline([
      [0.00, -0.04],  // worldPitch ~ +0.33 (heel down, toe up)
      [0.12, -0.01],  // worldPitch ~ 0.00 (flat foot)
      [0.26, 0.04],   // worldPitch ~ 0.00 (tibia rolls over ankle)
      [0.38, 0.24],   // worldPitch ~ -0.02
      [0.45, 0.27],   // worldPitch ~ -0.15
      [0.50, 0.27],   // worldPitch ~ -0.32
      [0.59, -0.25],
      [0.66, -0.02],
      [0.75, 0.06],
      [0.88, 0.04],
      [0.96, -0.03],
    ]),
  },
}

// Running leg kinematics (phi = 0 is Foot Strike, 0..0.36 stance, 0.36..0.50 & 0.86..1.00 flight).
const RUN_CURVES = {
  male: {
    hipX: compilePeriodicSpline([
      [0.00, 0.38],
      [0.09, 0.22],
      [0.18, 0.04],
      [0.27, -0.24],
      [0.36, -0.46],
      [0.46, -0.36],
      [0.60, 0.06],
      [0.74, 0.56],
      [0.84, 0.76],
      [0.92, 0.62],
    ]),
    kneeX: compilePeriodicSpline([
      [0.00, -0.18],
      [0.09, -0.48],
      [0.18, -0.72],
      [0.27, -0.44],
      [0.36, -0.16],
      [0.46, -0.96],
      [0.60, -1.86],
      [0.74, -1.36],
      [0.84, -0.88],
      [0.93, -0.42],
    ]),
    ankleX: compilePeriodicSpline([
      [0.00, -0.08],
      [0.09, 0.22],
      [0.18, 0.44],
      [0.27, 0.14],
      [0.36, -0.24],
      [0.44, -0.34],
      [0.64, 0.06],
      [0.84, 0.06],
      [0.94, -0.02],
    ]),
  },
  female: {
    hipX: compilePeriodicSpline([
      [0.00, 0.36],
      [0.09, 0.21],
      [0.18, 0.04],
      [0.27, -0.22],
      [0.36, -0.43],
      [0.46, -0.33],
      [0.60, 0.06],
      [0.74, 0.52],
      [0.84, 0.70],
      [0.92, 0.58],
    ]),
    kneeX: compilePeriodicSpline([
      [0.00, -0.18],
      [0.09, -0.46],
      [0.18, -0.68],
      [0.27, -0.42],
      [0.36, -0.16],
      [0.46, -0.92],
      [0.60, -1.74],
      [0.74, -1.28],
      [0.84, -0.84],
      [0.93, -0.40],
    ]),
    ankleX: compilePeriodicSpline([
      [0.00, -0.07],
      [0.09, 0.20],
      [0.18, 0.41],
      [0.27, 0.12],
      [0.36, -0.22],
      [0.44, -0.32],
      [0.64, 0.06],
      [0.84, 0.06],
      [0.94, -0.02],
    ]),
  },
}

const rotX = (p, a) => {
  if (!a) return p
  const c = cos(a), s = sin(a)
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]
}
const rotY = (p, a) => {
  if (!a) return p
  const c = cos(a), s = sin(a)
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
}
const rotZ = (p, a) => {
  if (!a) return p
  const c = cos(a), s = sin(a)
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]
}

function anklePointToBodySpace(localPt, pose, side, hipW) {
  const S = pose[side]
  const s = side === 'r' ? 1 : -1
  let p = rotZ(localPt, S.ankleZ || 0)
  p = rotY(p, S.ankleY || 0)
  p = rotX(p, S.ankleX || 0)
  p = [p[0], p[1] - GAIT_CONSTANTS.CALF, p[2]]
  p = rotX(p, S.kneeX || 0)
  p = [p[0], p[1] - GAIT_CONSTANTS.THIGH, p[2]]
  // Hip Euler order 'XZY' -> Ry then Rz then Rx
  p = rotY(p, S.hipY || 0)
  p = rotZ(p, S.hipZ || 0)
  p = rotX(p, S.hipX || 0)
  p = [p[0] + s * hipW, p[1] + GAIT_CONSTANTS.HIP_JOINT, p[2]]
  // Pelvis Euler order 'XYZ' -> Rz then Ry then Rx
  p = rotZ(p, pose.pelvisZ || 0)
  p = rotY(p, pose.pelvisY || 0)
  p = rotX(p, pose.pelvisX || 0)
  // Body pitch/roll ('XYZ', yaw is root)
  p = rotZ(p, pose.bodyRoll || 0)
  p = rotX(p, pose.bodyPitch || 0)
  return [
    p[0] + (pose.bodyX || 0),
    p[1] + GAIT_CONSTANTS.HIP_HEIGHT + (pose.bodyY || 0),
    p[2] + (pose.bodyZ || 0),
  ]
}

/**
 * Exact 3D forward kinematics of a leg in model-local space (y = 0 is ground).
 * Matches the skeleton hierarchy and Euler orders ('XZY' hip, 'XYZ' pelvis) in traveler.js.
 */
export function computeFootKinematics(pose, side = 'r', hipW) {
  const resolvedHipW = hipW ?? GAIT_CONSTANTS.HIP_W.male
  const heel = anklePointToBodySpace(GAIT_CONSTANTS.HEEL, pose, side, resolvedHipW)
  const toe = anklePointToBodySpace(GAIT_CONSTANTS.TOE, pose, side, resolvedHipW)
  const ankle = anklePointToBodySpace([0, 0, 0], pose, side, resolvedHipW)

  const S = pose[side]
  const s = side === 'r' ? 1 : -1
  let knee = [0, -GAIT_CONSTANTS.THIGH, 0]
  knee = rotY(knee, S.hipY || 0)
  knee = rotZ(knee, S.hipZ || 0)
  knee = rotX(knee, S.hipX || 0)
  knee = [knee[0] + s * resolvedHipW, knee[1] + GAIT_CONSTANTS.HIP_JOINT, knee[2]]
  knee = rotZ(knee, pose.pelvisZ || 0)
  knee = rotY(knee, pose.pelvisY || 0)
  knee = rotX(knee, pose.pelvisX || 0)
  knee = rotZ(knee, pose.bodyRoll || 0)
  knee = rotX(knee, pose.bodyPitch || 0)
  knee = [
    knee[0] + (pose.bodyX || 0),
    knee[1] + GAIT_CONSTANTS.HIP_HEIGHT + (pose.bodyY || 0),
    knee[2] + (pose.bodyZ || 0),
  ]

  let hip = [s * resolvedHipW, GAIT_CONSTANTS.HIP_JOINT, 0]
  hip = rotZ(hip, pose.pelvisZ || 0)
  hip = rotY(hip, pose.pelvisY || 0)
  hip = rotX(hip, pose.pelvisX || 0)
  hip = rotZ(hip, pose.bodyRoll || 0)
  hip = rotX(hip, pose.bodyPitch || 0)
  hip = [
    hip[0] + (pose.bodyX || 0),
    hip[1] + GAIT_CONSTANTS.HIP_HEIGHT + (pose.bodyY || 0),
    hip[2] + (pose.bodyZ || 0),
  ]

  const dx = toe[0] - heel[0]
  const dy = toe[1] - heel[1]
  const dz = toe[2] - heel[2]
  const worldPitch = atan2(dy, hypot(dx, dz))
  return {
    hip,
    knee,
    ankle,
    heel,
    toe,
    minY: min(heel[1], toe[1]),
    worldPitch,
  }
}

/**
 * Computes natural step length and cadence tuned to game walk (4.85 m/s) and run (9.6 m/s) speeds.
 * At 4.85 m/s walk: ~3.9-4.0 steps/s (~1.95-2.0 Hz stride).
 * At 9.6 m/s run: ~5.6 steps/s (~2.8 Hz stride).
 */
export function gaitCycleAdvance(sp = 0, turnRate = 0, turning = false) {
  const speed = Number.isFinite(sp) ? max(0, sp) : 0
  const turn = Number.isFinite(turnRate) ? abs(turnRate) : 0
  const run = runFactor(speed)
  // Smooth step length: 0.62 m creeping -> ~1.21 m at 4.85 m/s -> ~1.71 m at 9.6 m/s
  const stepLength = clamp(0.62 + 0.128 * speed - 0.0015 * speed * speed, 0.62, 1.78)
  const rawSteps = speed > 0.02 ? speed / stepLength : 0
  const turnSteps = turning ? clamp(1.8 + turn * 0.28, 2.1, 2.8) : 0
  const stepsPerSec = turning ? max(rawSteps, turnSteps) : rawSteps
  const strideHz = stepsPerSec * 0.5
  return {
    stepsPerSec,
    strideHz,
    phaseRate: stepsPerSec * PI,
    cycleRate: strideHz,
    stepLength,
    run,
  }
}

/**
 * Two-bone inverse kinematics for one leg. Places the ankle `forward` metres in
 * front of the hip joint and `down` metres below it, with the knee bending the
 * way a knee does. `pitch` tips the foot (positive lifts the toes).
 */
export function reachLeg(S, forward, down, pitch = 0, tilt = 0) {
  const { THIGH: A, CALF: B } = GAIT_CONSTANTS
  const d = clamp(hypot(forward, down), 0.2, A + B - 0.0005)
  const atHip = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1))
  const atKnee = Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1))
  const thigh = atan2(forward, down) + atHip
  S.hipX = thigh - tilt
  S.kneeX = atKnee - PI
  S.ankleX = pitch - thigh - S.kneeX
  return S
}

// Extra joint angles that lower straight legs by `drop` over planted feet.
export function crouchAngles(drop) {
  const S = reachLeg({}, 0, GAIT_CONSTANTS.THIGH + GAIT_CONSTANTS.CALF - clamp(drop, 0, 0.45))
  const rest = reachLeg({}, 0, GAIT_CONSTANTS.THIGH + GAIT_CONSTANTS.CALF)
  // Straight legs carry a trace of bend; fade it out so the motion starts at zero.
  const k = 1 - clamp(drop / 0.05, 0, 1)
  return { hipX: S.hipX - rest.hipX * k, kneeX: S.kneeX - rest.kneeX * k, ankleX: S.ankleX - rest.ankleX * k }
}

function runFlightArc(u) {
  // Two symmetric flight windows: (0.36, 0.50) after R toe-off, (0.86, 1.00) after L toe-off.
  if (u > 0.36 && u < 0.5) {
    return sin((PI * (u - 0.36)) / 0.14)
  }
  if (u > 0.86 && u < 1.0) {
    return sin((PI * (u - 0.86)) / 0.14)
  }
  return 0
}

/**
 * Computes one instant of the biomechanical walking/running gait pose into `outPose`.
 */
export function computeGaitStep(state = {}, outPose) {
  const P = outPose || createPose()
  if (!P.r) P.r = createPose().r
  if (!P.l) P.l = createPose().l

  const rawSp = state.sp ?? state.speed ?? 0
  const sp = Number.isFinite(rawSp) ? max(0, rawSp) : 0
  const walkW = clamp(Number.isFinite(state.walkW) ? state.walkW : 1, 0, 1)
  const female = Boolean(state.female)
  const gown = Boolean(state.gown)
  const hipW = Number.isFinite(state.hipW)
    ? state.hipW
    : female
      ? GAIT_CONSTANTS.HIP_W.female
      : GAIT_CONSTANTS.HIP_W.male

  const u = state.u !== undefined && Number.isFinite(state.u)
    ? wrap01(state.u)
    : wrap01((Number.isFinite(state.phase) ? state.phase : 0) / TAU)

  const run = runFactor(sp)
  const styleKey = female ? 'female' : 'male'
  const wCurves = WALK_CURVES[styleKey]
  const rCurves = RUN_CURVES[styleKey]

  const twoPiU = TAU * u
  const gownClear = gown ? 0.08 : 0

  // 1. Pelvis, Spine, Chest, Neck, Head
  // Pelvis axial rotation peaks around heel strike (u=0 -> +pelvisY turns right hip forward).
  const pelvisYAmp = (female ? 0.148 : 0.092) * (1 - 0.28 * run)
  const pelvisY = pelvisYAmp * cos(twoPiU - 0.12) * walkW

  // Lateral weight transfer (+bodyX over right stance centered at u~0.25) and pelvic list (+pelvisZ drops left swing hip).
  const stanceWave = sin(twoPiU - 0.08)
  const listWave = sin(twoPiU + 0.35) // peaks ~0.16..0.20 during loading response / early mid-stance
  const bodyXAmp = (female ? 0.025 : 0.011) * (1 - 0.42 * run)
  const pelvisZAmp = (female ? 0.068 : 0.022) * (1 - 0.42 * run)

  P.bodyX = bodyXAmp * stanceWave * walkW
  P.bodyPitch = 0
  P.bodyRoll = 0
  P.pelvisX = -(0.015 + 0.055 * run) * walkW
  P.pelvisY = pelvisY
  P.pelvisZ = pelvisZAmp * listWave * walkW

  const spineCounterGain = female ? (1.16 + 0.22 * run) : (1.85 + 0.26 * run)
  P.spineY = -P.pelvisY * spineCounterGain
  P.spineZ = -P.pelvisZ * (female ? 0.86 : 0.72)
  P.spineX = -(female ? 0.018 + 0.125 * run : 0.042 + 0.165 * run) * walkW
  P.chestX = -(0.01 * run) * walkW
  P.neckX = -(P.spineX + P.pelvisX * 0.5) * 0.58
  P.headX = 0
  P.headY = -(P.spineY + P.pelvisY) * (female ? 0.88 : 0.82)
  P.headZ = -(P.spineZ + P.pelvisZ) * (female ? 0.85 : 0.75)

  // 2. Legs & Arms (right at phi=u, left at phi=(u+0.5)%1)
  for (const name of ['r', 'l']) {
    const isRight = name === 'r'
    const s = isRight ? 1 : -1
    const phi = isRight ? u : wrap01(u + 0.5)
    const S = P[name]

    const wHipX = wCurves.hipX(phi)
    const wKneeX = wCurves.kneeX(phi)
    const wAnkleX = wCurves.ankleX(phi)

    const rHipX = rCurves.hipX(phi)
    const rKneeX = rCurves.kneeX(phi)
    const rAnkleX = rCurves.ankleX(phi)

    S.hipX = lerp(wHipX, rHipX, run) * walkW
    S.kneeX = lerp(wKneeX, rKneeX, run) * walkW
    S.ankleX = lerp(wAnkleX, rAnkleX, run) * walkW
    S.hipY = 0

    // Female: narrower foot track (slight inward alignment toward midline), easing out slightly during mid-swing to avoid calf contact.
    // Male: broader athletic stance width.
    // Compensate for pelvisZ tilt so hip drop stays at the pelvis without swinging planted feet sideways.
    const swingOut = 0.012 * max(0, sin(TAU * (phi - 0.55)))
    const styleHipZ = female
      ? -s * (0.045 - 0.024 * run - swingOut) * walkW
      : s * (0.032 + 0.012 * run) * walkW
    S.hipZ = styleHipZ - P.pelvisZ * 0.9

    // Arms: counter-phase pendulum (at phi=0 right heel strike, right arm is back, left arm is forward).
    // Note: -cos(TAU * phi) is -1 at phi=0 (arm back), +1 at phi=0.5 (arm forward).
    const swingRaw = -cos(TAU * phi - 0.14)
    const forwardPhase = max(0, swingRaw)
    const baseArmAmp = female ? (0.28 + 0.54 * run) : (0.40 + 0.64 * run)
    const lanternScale = isRight ? (female ? 0.72 : 0.80) : 1.0
    const armForwardBias = isRight ? (0.10 + 0.06 * run) : (0.03 + 0.08 * run)

    S.shX = (baseArmAmp * lanternScale * swingRaw + armForwardBias) * walkW

    // Subtle inward diagonal swing as arm swings forward (+s*shY turns forearm toward midline).
    // Keep right lantern arm outward during running to preserve lantern-to-thigh clearance.
    const diagAmp = isRight ? 0.03 * (1 - 0.85 * run) : (female ? 0.13 : 0.11)
    S.shY = s * ((isRight ? 0.015 * (1 - run) : 0.02) + diagAmp * forwardPhase) * (0.5 + 0.5 * run) * walkW

    // Right arm keeps lantern clear of hips, thighs, and gown/skirt.
    const baseAbduct = isRight
      ? (female ? 0.165 : 0.165) + gownClear + (female ? 0.075 : 0.095) * run
      : (female ? 0.105 : 0.085) + (gown ? 0.065 : 0) + 0.055 * run
    const hipClear = isRight ? (0.03 + 0.05 * run) * max(0, -swingRaw) * walkW : 0
    S.shZ = s * (baseAbduct + hipClear)

    // Dynamic elbow flexion & inward carrying sweep:
    // Flexes cleanly on forward swing, extends naturally on backswing, and bends ~90 deg when running.
    const idleElbow = isRight ? (female ? 0.26 : 0.22) : (female ? 0.15 : 0.13)
    const runElbow = isRight ? 0.90 : (female ? 0.96 : 1.02)
    const swingFlex = (isRight ? 0.22 : (female ? 0.36 : 0.42)) * forwardPhase
    S.elX = idleElbow + (0.05 + runElbow * run + swingFlex) * walkW
    S.elY = s * (isRight ? 0.02 * forwardPhase * (1 - run) : 0.06 + 0.11 * forwardPhase) * walkW

    // Natural 3-axis wrist joint motion: pendulum lag in swing plane (wrX), forearm/wrist pronation (wrY),
    // and subtle inward palmar flexion (wrZ).
    const lagWave = sin(TAU * (phi - 0.16))
    const wrXAmp = isRight ? 0.11 : (female ? 0.27 : 0.23)
    S.wrX = (wrXAmp * lagWave * (1 - 0.22 * run) + (isRight ? 0.03 : 0.02)) * walkW
    S.wrY = -s * ((isRight ? 0.07 : 0.22) * swingRaw + (isRight ? 0.03 : 0.10)) * (1 - 0.25 * run) * walkW
    S.wrZ = -s * ((isRight ? 0.05 : 0.09) + (isRight ? 0.03 : 0.09) * forwardPhase) * (1 - 0.25 * run) * walkW

    // Articulated finger/knuckle curl: free hand relaxes on backswing and curls softly forward (firmer when running);
    // lantern hand wraps around the handle with a subtle grip pulse.
    S.fingerCurl = isRight
      ? 0.86 + 0.08 * forwardPhase * walkW
      : 0.32 + (0.36 * forwardPhase + 0.56 * run) * walkW
  }

  // 3. True Lever Ground-Contact bodyY
  // Measure exact foot sole heights at bodyY = 0, then anchor lowest foot contact to y = 0.
  P.bodyY = 0
  const rFoot = computeFootKinematics(P, 'r', hipW)
  const lFoot = computeFootKinematics(P, 'l', hipW)
  const lowestFootY = smin(rFoot.minY, lFoot.minY, 0.004)
  const groundAnchorY = -lowestFootY

  // During running, add ballistic flight arc during both flight phases.
  const flightAmp = female ? 0.085 : 0.098
  const flightLift = run * flightAmp * runFlightArc(u) * walkW

  P.bodyY = groundAnchorY + flightLift

  return P
}
