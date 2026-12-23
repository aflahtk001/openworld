// How the horse moves. Works in the plane of travel: points are [y, z], the
// horse faces -Z and a positive angle swings a hanging leg forward.
const { abs, sin, cos, atan2, acos, hypot, exp, min, max, PI } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const mix = (a, b, t) => a + (b - a) * t
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }
const turn = ([y, z], a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)]
const heading = (y, z) => atan2(-z, -y)

export const WITHERS = [1.25, 0.05]
export const CROUP = [1.38, 0.28]
// Joints of each leg: upper, middle, lower, fetlock, then the toe on the ground.
export const LEGS = {
  f: { joints: [[1.15, -0.62], [0.93, -0.5], [0.495, -0.507], [0.195, -0.5]], toe: [0, -0.64], gain: 1.15, bend: 1 },
  h: { joints: [[1.22, 0.56], [0.92, 0.47], [0.585, 0.76], [0.2, 0.757]], toe: [0, 0.61], gain: 0.72, bend: -1 },
}
export const FEET = ['hl', 'fl', 'hr', 'fr']

// speed, strides per second, share of the stride on the ground, lift of the
// fore and hind feet, and when each foot lands: walk, trot, gallop.
const GAITS = [
  { v: 0.4, rate: 0.5, duty: 0.72, lift: [0.07, 0.05], at: [0, 0.25, 0.5, 0.75], bob: 0.008, rock: 0, nod: 0.05, low: 0.012 },
  { v: 1.7, rate: 0.96, duty: 0.6, lift: [0.12, 0.08], at: [0, 0.25, 0.5, 0.75], bob: 0.014, rock: 0, nod: 0.085, low: 0.03 },
  { v: 3.1, rate: 1.4, duty: 0.44, lift: [0.17, 0.11], at: [0, 0.5, 0.5, 1], bob: 0.034, rock: 0, nod: 0.02, low: 0.04 },
  { v: 5.0, rate: 1.72, duty: 0.35, lift: [0.21, 0.14], at: [0, 0.5, 0.5, 1], bob: 0.042, rock: 0, nod: 0.02, low: 0.045 },
  { v: 7.2, rate: 1.82, duty: 0.3, lift: [0.26, 0.19], at: [0, 0.36, 0.3, 0.72], bob: 0.012, rock: 0.07, nod: 0.06, low: 0.06 },
  { v: 12, rate: 2.35, duty: 0.2, lift: [0.34, 0.25], at: [0, 0.34, 0.13, 0.5], bob: 0.008, rock: 0.085, nod: 0.1, low: 0.085 },
]
export function gaitAt(speed) {
  let i = 0
  while (i < GAITS.length - 2 && speed > GAITS[i + 1].v) i++
  const a = GAITS[i], b = GAITS[i + 1], t = clamp((speed - a.v) / (b.v - a.v), 0, 1)
  const out = {}
  for (const k in a) out[k] = Array.isArray(a[k]) ? a[k].map((v, n) => mix(v, b[k][n], t)) : mix(a[k], b[k], t)
  if (speed > GAITS.at(-1).v) out.rate *= speed / GAITS.at(-1).v
  return out
}

// Where the toe is during one stride, and how far the foot is tipped.
export function footPath(gait, speed, phase, front) {
  const p = ((phase % 1) + 1) % 1, half = (speed * gait.duty) / gait.rate / 2
  if (p < gait.duty) {
    const s = p / gait.duty
    return { y: 0, z: -half + 2 * half * s, tip: 0.14 * (1 - smooth(s / 0.25)) - 0.85 * smooth((s - 0.55) / 0.45), down: true }
  }
  const q = (p - gait.duty) / (1 - gait.duty)
  // Leave and land at the speed of the ground, so the hoof never jerks.
  const slope = 2 * half * (1 - gait.duty) / gait.duty, q2 = q * q, q3 = q2 * q
  const z = (2 * q3 - 3 * q2 + 1) * half + (q3 - 2 * q2 + q) * slope * 0.8 + (3 * q2 - 2 * q3) * -half + (q3 - q2) * slope * 0.8
  return {
    y: gait.lift[front ? 0 : 1] * sin(PI * q ** 0.85) ** 1.3, z,
    tip: q < 0.35 ? mix(-0.85, -1.45, smooth(q / 0.35)) : mix(-1.45, 0.14, smooth((q - 0.35) / 0.6)), down: false,
  }
}

/** Bends one leg so its toe reaches a point; `base` places the upper joint. */
export function bendLeg(kind, toe, tip, base, lean) {
  const L = LEGS[kind], [U, M, K, F] = L.joints
  const heel = turn([F[0] - L.toe[0], F[1] - L.toe[1]], tip)
  const target = [toe[0] + heel[0], toe[1] + heel[1]]
  const upper = lean * 0.5 - L.gain * (target[1] - F[1])
  const arm = turn([M[0] - U[0], M[1] - U[1]], clamp(upper, -0.5, 0.65))
  const m = [base[0] + arm[0], base[1] + arm[1]]
  const a = hypot(K[0] - M[0], K[1] - M[1]), b = hypot(F[0] - K[0], F[1] - K[1])
  const dy = target[0] - m[0], dz = target[1] - m[1], full = (a + b) * 0.9995
  let d = max(hypot(dy, dz), 0.2)
  const ease = 0.02
  if (d > full - ease) d = full - ease * exp(-(d - full + ease) / ease)
  const line = heading(dy, dz), open = acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  const first = line + L.bend * open, k = [m[0] - a * cos(first), m[1] - a * sin(first)]
  const end = [m[0] - d * cos(line), m[1] - d * sin(line)]
  const second = heading(end[0] - k[0], end[1] - k[1])
  return {
    upper: clamp(upper, -0.5, 0.65),
    mid: first - heading(K[0] - M[0], K[1] - M[1]),
    low: second - heading(F[0] - K[0], F[1] - K[1]),
    foot: tip,
    fetlock: end,
  }
}

/** Whole-body pose for a speed and a stride position (0 to 1). */
export function stride(speed, u, { jump = 0, climb = 0 } = {}) {
  const gait = gaitAt(speed), go = smooth(speed / 0.5), wave = 2 * PI * u
  const run = smooth((speed - 5.5) / 3)
  const pose = {
    y: -gait.low * go + go * (gait.bob * cos(2 * wave + 0.6) + gait.rock * 0.55 * sin(wave + 3.6)),
    lean: go * gait.rock * sin(wave + 0.3) + jump * climb * 0.3,
    arch: run * 0.13 * sin(wave + 1.3),
    nod: go * gait.nod * (run > 0.5 ? sin(wave + 0.2) : sin(2 * wave + 1.1)),
    legs: {}, down: {},
  }
  for (const [i, name] of FEET.entries()) {
    const kind = name[0], front = kind === 'f', L = LEGS[kind]
    const path = footPath(gait, max(speed, 0.4), u - gait.at[i], front)
    let toe = [L.toe[0] + path.y * go, L.toe[1] + path.z * go], tip = path.tip * go
    if (jump > 0) {
      // Forelegs tuck on the way up, everything reaches for the ground coming down.
      const up = smooth(climb), fold = front ? 0.42 * up + 0.12 : 0.34 * (1 - up) + 0.12
      const lag = name[1] === 'l' ? 0.06 : -0.06
      const reach = front ? mix(-0.42, -0.1, up) : mix(0.1, 0.46, up)
      toe = [mix(toe[0], L.toe[0] + fold, jump), mix(toe[1], L.toe[1] + reach + lag, jump)]
      tip = mix(tip, front ? mix(0.1, -1.5, up) : -0.9, jump)
    }
    const upper = L.joints[0]
    // The hind end also swings about the loins.
    let from = upper, lean = pose.lean
    if (!front) {
      const o = turn([upper[0] - CROUP[0], upper[1] - CROUP[1]], pose.arch)
      from = [CROUP[0] + o[0], CROUP[1] + o[1]]
      lean += pose.arch
    }
    const o = turn([from[0] - WITHERS[0], from[1] - WITHERS[1]], pose.lean)
    pose.legs[name] = bendLeg(kind, toe, tip, [WITHERS[0] + o[0] + pose.y, WITHERS[1] + o[1]], lean)
    pose.legs[name].toe = toe
    pose.down[name] = path.down && jump < 0.5
  }
  return pose
}

export const TROT = 4.4
export const GALLOP = 11.5
/** Pace and heading of a ridden horse: it gathers speed, and turns wider the faster it goes. */
export function steer(state, dt, { want, heading = null }) {
  let speed = state.speed, turn = 0
  if (heading !== null) {
    const off = Math.atan2(sin(heading - state.rotY), cos(heading - state.rotY))
    const most = 2.9 - 1.5 * clamp(speed / GALLOP, 0, 1)
    turn = clamp(off * 5, -most, most)
    // Slow down for sharp turns.
    want *= clamp(1.25 - abs(off) * 0.75, 0.12, 1)
  }
  const change = want > speed ? 3.8 : want < 0.1 ? 7 : 5.5
  speed += clamp(want - speed, -change * dt, change * dt)
  return { speed, rotY: state.rotY + turn * dt, turn }
}
