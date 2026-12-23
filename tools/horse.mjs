// Sculpts the riding horse and writes assets/horse/horse.bin.
//   node tools/horse.mjs sculpt raw.obj          full-detail surface
//   (decimate raw.obj to about 16k triangles, e.g. in Blender, as low.obj)
//   node tools/horse.mjs pack low.obj            skin weights, markings, file
// The horse faces -Z and stands on y = 0; units are metres.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { abs, min, max, hypot, exp } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const mix = (a, b, t) => a + (b - a) * t
const step = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const union = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
const cut = (a, b, k) => -union(-a, b, k)

// Rounded limb between two points, optionally flattened from side to side.
const limb = (a, b, ra, rb, flat = 1) => {
  const dy = b[1] - a[1], dz = b[2] - a[2], dx = (b[0] - a[0]) / flat, l2 = dx * dx + dy * dy + dz * dz
  const scale = min(1, flat)
  return (x, y, z) => {
    const px = (x - a[0]) / flat, py = y - a[1], pz = z - a[2]
    const t = clamp((px * dx + py * dy + pz * dz) / l2, 0, 1)
    return (hypot(px - t * dx, py - t * dy, pz - t * dz) - mix(ra, rb, t)) * mix(scale, 1, 0.35)
  }
}
const blob = (c, r) => { const s = min(...r); return (x, y, z) => (hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * s }

// Trunk sections along the back: z, top, bottom, half width.
const SECTIONS = [
  [-0.80, 1.36, 1.06, 0.13], [-0.70, 1.46, 0.98, 0.195], [-0.58, 1.545, 0.91, 0.225], [-0.44, 1.585, 0.865, 0.235],
  [-0.28, 1.555, 0.845, 0.262], [-0.10, 1.505, 0.835, 0.288], [0.10, 1.485, 0.845, 0.297], [0.28, 1.505, 0.885, 0.285],
  [0.44, 1.545, 0.95, 0.268], [0.58, 1.555, 1.02, 0.262], [0.72, 1.515, 1.08, 0.235], [0.84, 1.43, 1.14, 0.17], [0.90, 1.36, 1.2, 0.1],
]
function section(z, out) {
  const n = SECTIONS.length
  let i = 0
  while (i < n - 2 && z > SECTIONS[i + 1][0]) i++
  const p = SECTIONS[max(0, i - 1)], a = SECTIONS[i], b = SECTIONS[i + 1], q = SECTIONS[min(n - 1, i + 2)]
  const t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), t2 = t * t, t3 = t2 * t
  for (let k = 1; k < 4; k++) {
    const m0 = (b[k] - p[k]) / (b[0] - p[0]) * (b[0] - a[0]), m1 = (q[k] - a[k]) / (q[0] - a[0]) * (b[0] - a[0])
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1
  }
}
function trunk(x, y, z) {
  const s = []
  section(clamp(z, -0.8, 0.9), s)
  const mid = mix(s[1], s[0], 0.46), up = y > mid
  const h = up ? s[0] - mid : mid - s[1]
  // The back is ridged, the ribs hang rounder below.
  const p = up ? 1.92 : 2.2
  const r = ((abs(x) / s[2]) ** p + (abs(y - mid) / h) ** p) ** (1 / p)
  const side = (r - 1) * min(s[2], h), cap = max(-0.8 - z, z - 0.9)
  return cap > 0 ? hypot(max(side + 0.05, 0), cap) - 0.05 + min(side + 0.05, 0) : side
}

const near = (f) => (x, y, z) => f(abs(x), y, z)
// [field, blend radius], added in order.
const FORM = [
  // Neck: crest, windpipe and the broad muscle between.
  [limb([0, 1.36, -0.56], [0, 1.70, -0.95], 0.225, 0.150, 0.58), 0.16],
  [limb([0, 1.24, -0.66], [0, 1.62, -1.02], 0.190, 0.118, 0.58), 0.12],
  [limb([0, 1.70, -0.95], [0, 1.915, -1.17], 0.150, 0.108, 0.58), 0.08],
  [limb([0, 1.62, -1.00], [0, 1.80, -1.17], 0.115, 0.095, 0.60), 0.08],
  [limb([0, 1.54, -0.50], [0, 1.93, -1.09], 0.050, 0.050, 0.8), 0.09],
  // Shoulder, breast, point of shoulder.
  [near(limb([0.125, 1.46, -0.44], [0.140, 1.17, -0.665], 0.105, 0.105, 0.72)), 0.10],
  [near(blob([0.080, 1.165, -0.715], [0.095, 0.125, 0.085])), 0.10],
  [near(limb([0.150, 1.20, -0.60], [0.150, 0.97, -0.475], 0.105, 0.100, 0.72)), 0.08],
  // Haunch, thigh, buttock.
  [near(blob([0.135, 1.33, 0.60], [0.150, 0.205, 0.235])), 0.09],
  [near(limb([0.150, 1.24, 0.62], [0.165, 0.97, 0.46], 0.175, 0.120, 0.72)), 0.09],
  [near(limb([0.125, 1.28, 0.79], [0.140, 0.95, 0.70], 0.105, 0.082, 0.76)), 0.08],
  // Foreleg: forearm, knee, cannon and tendon, fetlock, pastern, hoof.
  [near(limb([0.150, 0.93, -0.500], [0.142, 0.70, -0.505], 0.092, 0.062, 0.80)), 0.06],
  [near(limb([0.142, 0.72, -0.505], [0.137, 0.52, -0.505], 0.062, 0.044, 0.86)), 0.04],
  [near(blob([0.137, 0.495, -0.512], [0.042, 0.056, 0.045])), 0.03],
  [near(limb([0.136, 0.46, -0.510], [0.135, 0.22, -0.508], 0.0285, 0.0265, 0.9)), 0.03],
  [near(limb([0.136, 0.46, -0.480], [0.135, 0.21, -0.482], 0.0200, 0.0205, 0.8)), 0.016],
  [near(blob([0.135, 0.190, -0.500], [0.036, 0.041, 0.043])), 0.025],
  [near(limb([0.135, 0.175, -0.510], [0.135, 0.105, -0.545], 0.0300, 0.0330, 0.95)), 0.025],
  // Hind leg: gaskin, hamstring cord, hock with its point, cannon, foot.
  [near(limb([0.165, 0.95, 0.475], [0.150, 0.70, 0.665], 0.108, 0.058, 0.74)), 0.07],
  [near(limb([0.142, 0.93, 0.690], [0.142, 0.655, 0.800], 0.050, 0.0215, 0.70)), 0.05],
  [near(limb([0.150, 0.72, 0.655], [0.144, 0.585, 0.755], 0.056, 0.046, 0.80)), 0.035],
  [near(blob([0.143, 0.575, 0.760], [0.0400, 0.064, 0.056])), 0.03],
  [near(blob([0.143, 0.638, 0.806], [0.0230, 0.036, 0.024])), 0.025],
  [near(limb([0.143, 0.535, 0.760], [0.140, 0.225, 0.752], 0.0335, 0.0290, 0.88)), 0.03],
  [near(limb([0.143, 0.535, 0.792], [0.140, 0.215, 0.779], 0.0220, 0.0210, 0.8)), 0.016],
  [near(blob([0.140, 0.195, 0.758], [0.0370, 0.042, 0.045])), 0.025],
  [near(limb([0.140, 0.180, 0.748], [0.140, 0.105, 0.712], 0.0310, 0.0335, 0.95)), 0.025],
  // Head: brow, cheek, face, muzzle, chin.
  [limb([0, 1.935, -1.225], [0, 1.840, -1.335], 0.098, 0.090, 0.92), 0.055],
  [near(blob([0.042, 1.775, -1.265], [0.052, 0.112, 0.106])), 0.05],
  [limb([0, 1.845, -1.330], [0, 1.590, -1.555], 0.086, 0.056, 0.86), 0.05],
  [limb([0, 1.745, -1.330], [0, 1.555, -1.500], 0.078, 0.046, 0.74), 0.05],
  [limb([0, 1.585, -1.560], [0, 1.515, -1.590], 0.058, 0.050, 1.00), 0.04],
  [near(blob([0.029, 1.552, -1.590], [0.034, 0.041, 0.037])), 0.025],
  [blob([0, 1.497, -1.545], [0.036, 0.029, 0.037]), 0.03],
  [near(limb([0.077, 1.872, -1.312], [0.083, 1.838, -1.350], 0.022, 0.020)), 0.028],
  [near(limb([0.068, 1.765, -1.370], [0.052, 1.655, -1.475], 0.0135, 0.0100)), 0.03],
]
const EARS = near(limb([0.052, 2.005, -1.205], [0.066, 2.075, -1.222], 0.0290, 0.0270, 0.75))
const EAR_TIPS = near(limb([0.066, 2.075, -1.222], [0.060, 2.165, -1.246], 0.0270, 0.0050, 0.75))
const EAR_HOLLOW = near(limb([0.066, 2.055, -1.250], [0.063, 2.140, -1.262], 0.0165, 0.0050, 0.8))
const NOSTRIL = near(limb([0.052, 1.575, -1.606], [0.064, 1.540, -1.592], 0.0095, 0.0125))
const MOUTH = near(limb([0.004, 1.512, -1.618], [0.064, 1.556, -1.520], 0.0050, 0.0040))
const SOCKET = near(blob([0.0985, 1.850, -1.334], [0.018, 0.0175, 0.023]))
const hoof = (cx, cz) => near((x, y, z) => {
  const t = clamp(y / 0.092, 0, 1), c = cz + t * 0.034
  const r = mix(0.066, 0.044, t)
  return max((hypot((x - cx) / 0.93, (z - c) * (z < c ? 0.93 : 1.05)) - r) * 0.9, y - 0.096, 0.002 - y)
})
const HOOVES = [hoof(0.135, -0.590), hoof(0.140, 0.672)]
function horse(x, y, z) {
  let d = trunk(x, y, z)
  for (const [f, k] of FORM) d = union(d, f(x, y, z), k)
  d = union(d, EARS(x, y, z), 0.02)
  d = union(d, EAR_TIPS(x, y, z), 0.01)
  for (const f of HOOVES) d = union(d, f(x, y, z), 0.008)
  // Channels: throat groove, between the breast muscles, flank, belly line, thigh.
  d += 0.012 * exp(-(((abs(x) - 0.075) / 0.028) ** 2) - ((((y - 1.5) * 0.7 + (z + 0.93) * 0.71) / 0.045) ** 2)) * step(z, -0.62, -0.72) * step(-z, 1.12, 1.0)
  d += 0.011 * exp(-((x / 0.022) ** 2)) * step(-z, 0.70, 0.80) * step(y, 0.92, 1.0) * (1 - step(y, 1.17, 1.3))
  d += 0.012 * exp(-(((z - 0.36 - (y - 1.15) * 0.25) / 0.05) ** 2)) * step(y, 0.95, 1.1) * (1 - step(y, 1.28, 1.42))
  d += 0.010 * exp(-(((z + 0.335 + (y - 1.15) * 0.42) / 0.035) ** 2)) * step(y, 0.98, 1.1) * (1 - step(y, 1.36, 1.48))
  d += 0.008 * exp(-(((z - 0.735 - (y - 1.1) * 0.12) / 0.022) ** 2)) * step(y, 0.92, 1.0) * (1 - step(y, 1.22, 1.36))
  d = cut(d, EAR_HOLLOW(x, y, z), 0.012)
  d = cut(d, NOSTRIL(x, y, z), 0.010)
  d = cut(d, MOUTH(x, y, z), 0.006)
  return cut(d, SOCKET(x, y, z), 0.008)
}
function gradient(x, y, z, e = 0.002) {
  const g = [horse(x + e, y, z) - horse(x - e, y, z), horse(x, y + e, z) - horse(x, y - e, z), horse(x, y, z + e) - horse(x, y, z - e)]
  const l = hypot(...g) || 1
  return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]
}

function sculpt(file) {
  const size = 0.0085, x0 = -0.36, y0 = -0.02, z0 = -1.72, nx = 86, ny = 262, nz = 316
  const value = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => i + nx * (j + ny * k)
  // Test coarse blocks first, then fill only those near the surface.
  const B = 6
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = horse(x0 + (i + B / 2) * size, y0 + (j + B / 2) * size, z0 + (k + B / 2) * size)
    const far = abs(c) > size * B * 1.9
    for (let r = k; r < min(nz, k + B); r++) for (let q = j; q < min(ny, j + B); q++) for (let p = i; p < min(nx, i + B); p++)
      value[at(p, q, r)] = far ? c : horse(x0 + p * size, y0 + q * size, z0 + r * size)
  }
  const ids = new Int32Array(value.length).fill(-1), P = [], F = []
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, u = e & 1, v = (e >> 1) & 1, a = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0]
      const va = value[at(i + a[0], j + a[1], k + a[2])], vb = value[at(i + a[0] + (axis === 0), j + a[1] + (axis === 1), k + a[2] + (axis === 2))]
      if (va < 0 === vb < 0) continue
      const t = va / (va - vb)
      sx += a[0] + (axis === 0 ? t : 0); sy += a[1] + (axis === 1 ? t : 0); sz += a[2] + (axis === 2 ? t : 0); n++
    }
    if (!n) continue
    ids[at(i, j, k)] = P.length
    P.push([x0 + (i + sx / n) * size, y0 + (j + sy / n) * size, z0 + (k + sz / n) * size])
  }
  const quad = (a, b, c, d, flip) => F.push(flip ? [a, d, c, b] : [a, b, c, d])
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = value[at(i, j, k)] < 0
    if (v !== value[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !v)
    if (v !== value[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !v)
    if (v !== value[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !v)
  }
  for (const p of P) for (let n = 0; n < 2; n++) {
    const g = gradient(...p), d = clamp(horse(...p) / max(g[3], 0.4), -size * 0.4, size * 0.4)
    for (let a = 0; a < 3; a++) p[a] -= g[a] * d
  }
  writeFileSync(file, P.map((p) => 'v ' + p.map((v) => v.toFixed(5)).join(' ')).join('\n') + '\n' + F.map((f) => 'f ' + f.map((v) => v + 1).join(' ')).join('\n') + '\n')
  console.log('sculpted', P.length, 'points', F.length, 'quads')
}

// Same order as src/horse.js.
const BONES = ['trunk', 'croup', 'neck1', 'neck2', 'head', 'tail1', 'tail2', 'tail3', 'tail4', ...['fr', 'fl', 'hr', 'hl'].flatMap((s) => [s + 'Upper', s + 'Mid', s + 'Low', s + 'Foot'])]
function weigh(x, y, z) {
  const w = Object.fromEntries(BONES.map((b) => [b, 0])), side = x > 0 ? 'r' : 'l'
  // Along the neck, measured from its base toward the poll.
  const u = ((y - 1.30) * 0.68 + (-0.60 - z) * 0.73)
  const headward = step((1.93 - y) * 0.35 + (-1.17 - z) * 0.94, -0.035, 0.05) * step(u, 0.55, 0.72)
  const n1 = step(u, 0.02, 0.26) * step(-z, 0.5, 0.75) * step(y, 1.02, 1.25), n2 = step(u, 0.38, 0.62) * n1
  const ear = y > 2.0 && z < -1.1 ? 1 : 0, head = max(headward, ear)
  let left = 1 - max(n1, head)
  w.head = head; w.neck2 = (1 - head) * n2; w.neck1 = (1 - head) * (n1 - n2)
  const front = z < 0.05
  const legs = front
    ? { top: (1 - step(y - abs(z + 0.52) * 0.35, 0.90, 1.24)) * (1 - step(z, -0.36, -0.22)) * step(abs(x), 0.015, 0.085), mid: [0.93, 0.07], low: [0.495, 0.035], foot: [0.195, 0.022] }
    : { top: (1 - step(y - max(0, z - 0.6) * 0.2, 0.96, 1.36)) * step(z, 0.26, 0.42) * step(abs(x), 0.015, 0.085), mid: [0.92, 0.09], low: [0.585, 0.045], foot: [0.200, 0.022] }
  if (y < 0.8) legs.top = 1
  const p = (front ? 'f' : 'h') + side, leg = left * legs.top
  const below = ([c, r]) => 1 - step(y, c - r, c + r)
  const mid = below(legs.mid), low = below(legs.low), foot = below(legs.foot)
  w[p + 'Upper'] = leg * (1 - mid); w[p + 'Mid'] = leg * mid * (1 - low)
  w[p + 'Low'] = leg * low * (1 - foot); w[p + 'Foot'] = leg * foot
  left -= leg
  const back = step(z, 0.05, 0.45)
  w.croup += left * back; w.trunk += left * (1 - back)
  return w
}

// ---- Mane, tail and tack are laid onto the finished surface ----
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] },
  mix: (a, b, t) => a.map((v, i) => mix(v, b[i], t)),
}
let seed = 7
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647) }
// Walk a point onto the skin, then lift it.
function lay(p, lift = 0) {
  p = [...p]
  let g
  for (let n = 0; n < 14; n++) {
    g = gradient(...p)
    p = V.add(p, g, -clamp(horse(...p) / max(g[3], 0.5), -0.06, 0.06))
  }
  return { p: V.add(p, g, lift), n: g.slice(0, 3) }
}
function sheet() {
  const S = { P: [], N: [], UV: [], M: [], B: [], F: [] }
  S.point = (p, n, uv, m, b) => { S.P.push(p); S.N.push(n); S.UV.push(uv); S.M.push(m); S.B.push(b); return S.P.length - 1 }
  // Grid of rows x cols made by f(u, v) => { p, n, m }.
  S.grid = (rows, cols, f, bones) => {
    const start = S.P.length
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const c = f(i / cols, j / rows)
      S.point(c.p, c.n, [i / cols, j / rows], c.m, bones(c.p))
      if (i && j) { const a = start + j * (cols + 1) + i; S.F.push(a - 1, a - cols - 2, a, a, a - cols - 2, a - cols - 1) }
    }
  }
  // Leather band following a line of points over the skin.
  S.strap = (points, width, lift, m, bones, { per = 5, free = false } = {}) => {
    const line = []
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < per; k++) {
      const p0 = points[max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[min(points.length - 1, i + 2)], t = k / per
      line.push(p1.map((_, a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t ** 3)))
    }
    line.push(points.at(-1))
    const on = line.map((p) => free ? { p, n: gradient(...p).slice(0, 3) } : lay(p, lift))
    const frame = on.map((c, i) => {
      const dir = V.unit(V.sub(on[min(on.length - 1, i + 1)].p, on[max(0, i - 1)].p))
      return { ...c, w: V.unit(V.cross(dir, c.n)) }
    })
    S.grid(on.length - 1, 3, (u, v) => {
      const c = frame[Math.round(v * (on.length - 1))], e = abs(u - 0.5) > 0.4
      return { p: V.add(V.add(c.p, c.w, (u - 0.5) * width), c.n, e ? -0.004 : 0.003), n: V.unit(V.add(c.n, c.w, (u - 0.5) * 1.1)), m }
    }, bones)
  }
  return S
}
const LEATHER = [255, 0, 0, 255], METAL = [0, 255, 0, 255], CLOTH = [0, 0, 255, 255], TRIM = [0, 0, 0, 255]
const rigid = (b) => () => ({ [b]: 1 })

function tack() {
  const S = sheet()
  const around = (z, a, lift) => {
    // March in from outside, at angle a from straight up.
    const d = [Math.sin(a), Math.cos(a)]
    let r = 0.52
    for (let n = 0; n < 60; n++) { const v = horse(d[0] * r, 1.2 + d[1] * r, z); if (v < 0.0003) break; r -= v * 0.7 }
    const p = [d[0] * r, 1.2 + d[1] * r, z], n = gradient(...p).slice(0, 3)
    return { p: V.add(p, n, lift), n }
  }
  // Riding blanket.
  S.grid(18, 44, (u, v) => {
    const s = u * 2 - 1, z = -0.43 + v * 0.74, edge = min(1 - abs(s), v, 1 - v)
    const c = around(z, s * 1.58, mix(0.004, 0.014, step(edge, 0, 0.03)))
    return { ...c, m: edge < 0.05 ? TRIM : CLOTH }
  }, rigid('trunk'))
  // Saddle: seat with raised pommel and cantle, running down into the flaps.
  const saddle = (u, v) => {
    const s = u * 2 - 1, a = abs(s), half = mix(0.285, 0.165, step(a, 0.2, 0.62)), mid = mix(-0.075, -0.175, step(a, 0.2, 0.8))
    const round = 1 - 0.35 * step(a, 0.86, 1), z = mid + (v * 2 - 1) * half * round
    const edge = min(1 - a, v, 1 - v)
    let lift = 0.016 + 0.03 * step(edge, 0, 0.08) * (1 - step(a, 0.3, 0.6)) + 0.010 * step(edge, 0, 0.05)
    lift += 0.075 * exp(-(((z + 0.315) / 0.05) ** 2) - (s / 0.17) ** 2)
    lift += 0.100 * exp(-(((z - 0.170) / 0.055) ** 2) - (s / 0.30) ** 2)
    // The knee roll at the front of each flap.
    lift += 0.022 * exp(-(((v - 0.14) / 0.08) ** 2)) * step(a, 0.45, 0.6) * (1 - step(a, 0.85, 0.95))
    return around(z, s * 1.24, lift)
  }
  S.grid(22, 40, (u, v) => {
    const e = 0.012, c = saddle(u, v), a = saddle(min(1, u + e), v).p, b = saddle(max(0, u - e), v).p, f = saddle(u, min(1, v + e)).p, g = saddle(u, max(0, v - e)).p
    let n = V.unit(V.cross(V.sub(f, g), V.sub(a, b)))
    if (n[0] * c.n[0] + n[1] * c.n[1] + n[2] * c.n[2] < 0) n = n.map((q) => -q)
    return { p: c.p, n, m: LEATHER }
  }, rigid('trunk'))
  // Girth.
  const ring = Array.from({ length: 23 }, (_, i) => around(-0.235, 1.05 + (i / 22) * (2 * Math.PI - 2.1), 0).p)
  S.strap(ring, 0.075, 0.012, LEATHER, rigid('trunk'), { per: 2 })
  for (const s of [-1, 1]) {
    const m = (pts) => pts.map(([x, y, z]) => [x * s, y, z])
    // Breast collar.
    S.strap(m([[0.25, 1.36, -0.40], [0.235, 1.29, -0.55], [0.17, 1.24, -0.72], [0.0, 1.20, -0.80]]), 0.036, 0.009, LEATHER, (p) => ({ trunk: 1 }), { per: 7 })
    // Bridle: cheek piece, brow band, throat latch, nose band.
    const head = rigid('head')
    S.strap(m([[0.0, 2.02, -1.150], [0.060, 1.985, -1.165], [0.095, 1.90, -1.215], [0.088, 1.76, -1.335], [0.068, 1.66, -1.440], [0.060, 1.568, -1.520]]), 0.017, 0.005, LEATHER, head, { per: 6 })
    S.strap(m([[0.090, 1.935, -1.200], [0.080, 1.955, -1.262], [0.045, 1.975, -1.310], [0.0, 1.975, -1.325]]), 0.018, 0.005, LEATHER, head)
    S.strap(m([[0.095, 1.90, -1.200], [0.080, 1.79, -1.175], [0.045, 1.71, -1.185], [0.0, 1.70, -1.195]]), 0.013, 0.006, LEATHER, head)
    S.strap(m([[0.0, 1.785, -1.480], [0.050, 1.755, -1.465], [0.070, 1.690, -1.415], [0.050, 1.625, -1.375], [0.0, 1.605, -1.365]]), 0.022, 0.005, LEATHER, head)
    // Bit ring, stirrup leather and stirrup.
    const loop = (c, ry, rz, r, n, bone, arch) => S.grid(n, 5, (u, v) => {
      const a = v * 2 * Math.PI, b = u * 2 * Math.PI, o = [0, Math.cos(a), Math.sin(a)]
      let q = [c[0], c[1] + o[1] * ry, c[2] + o[2] * rz]
      if (arch) q = [c[0] + o[2] * rz, max(c[1] + o[1] * ry, c[1] - ry * 0.72), c[2]]
      const out = arch ? [o[2], o[1], 0] : o, across = arch ? [0, 0, 1] : [1, 0, 0]
      const k = arch && o[1] < -0.6 ? 2.6 : 1
      return { p: V.add(V.add(q, out, Math.cos(b) * r), across, Math.sin(b) * r * k), n: V.unit(V.add(out.map((e) => e * Math.cos(b)), across, Math.sin(b))), m: METAL }
    }, rigid(bone))
    loop([s * 0.068, 1.562, -1.520], 0.026, 0.026, 0.0038, 16, 'head')
    loop([s * 0.372, 0.985, -0.16], 0.072, 0.060, 0.0065, 20, 'trunk', true)
    S.strap([[s * 0.325, 1.30, -0.16], [s * 0.350, 1.20, -0.16], [s * 0.368, 1.12, -0.16], [s * 0.372, 1.05, -0.16]], 0.026, 0, LEATHER, rigid('trunk'), { free: true })
  }
  return S
}

function hair() {
  const S = sheet()
  const lock = (at, length, width, lift, lean) => {
    // Each lock slides down the neck as if pulled by its weight.
    const pts = [lay(at, 0.004)], segments = 6
    for (let i = 1; i <= segments; i++) {
      const last = pts.at(-1), t = i / segments
      let d = [0, -1, 0.18 + lean]
      const k = d[0] * last.n[0] + d[1] * last.n[1] + d[2] * last.n[2]
      if (k < 0) d = V.add(d, last.n, -k)
      if (last.n[1] > 0.5) d = V.add(d, [1, 0, 0], 1.6 * last.n[1])
      const next = lay(V.add(last.p, V.unit(d), length / segments), 0), hang = V.add(last.p, V.unit(d), length / segments)
      pts.push(horse(...hang) > lift ? { p: hang, n: next.n } : { p: V.add(next.p, next.n, lift * (0.4 + t)), n: next.n })
    }
    S.grid(segments, 2, (u, v) => {
      const i = Math.round(v * segments), c = pts[i], dir = V.unit(V.sub(pts[min(segments, i + 1)].p, pts[max(0, i - 1)].p))
      const w = V.unit(V.cross(c.n, dir))
      return { p: V.add(V.add(c.p, w, (u - 0.5) * width * (1 - 0.45 * v)), c.n, u === 0.5 ? 0.004 : 0), n: V.unit(V.add(c.n, w, (u - 0.5) * 0.9)), m: [Math.round(rand(90, 255)), 0, 0, 255] }
    }, (p) => {
      // Hair follows the neck below its root.
      const w = weigh(at[0], at[1], at[2])
      return w
    })
  }
  // The crest runs from behind the ears to the withers.
  const crest = [[0, 2.03, -1.13], [0, 1.93, -1.00], [0, 1.80, -0.84], [0, 1.67, -0.68], [0, 1.60, -0.52], [0, 1.585, -0.46]]
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 46; i++) {
    const t = (i + rand(0, 1)) / 46 * (crest.length - 1), a = min(crest.length - 2, Math.floor(t)), p = V.mix(crest[a], crest[a + 1], t - a)
    const fade = 1 - 0.55 * step(i / 46, 0.72, 1)
    lock(V.add(p, [0.004 + layer * 0.008, 0, 0]), rand(0.17, 0.27) * fade, rand(0.045, 0.07), 0.006 + layer * 0.005, rand(-0.12, 0.2))
  }
  // Forelock.
  for (let i = 0; i < 12; i++) {
    const x = rand(-0.026, 0.026), len = rand(0.12, 0.21)
    S.grid(5, 2, (u, v) => {
      const c = lay([x * (1 + v) + (u - 0.5) * 0.034 * (1 - 0.5 * v), 2.02 - v * len * 0.62, -1.225 - v * len * 0.68], 0.006 + 0.012 * Math.sin(v * 2.6) + i * 0.0006)
      return { p: c.p, n: c.n, m: [Math.round(rand(100, 255)), 0, 0, 255] }
    }, rigid('head'))
  }
  // Tail: locks around a hanging core, on four bones.
  const core = (v) => {
    const y = 1.435 - 0.95 * v ** 1.06, z = 0.885 + 0.155 * step(v, 0, 0.30) - 0.03 * step(v, 0.5, 1)
    return [0, y, z]
  }
  const tail = (p) => {
    const k = clamp((1.42 - p[1]) / 0.235, 0, 3.999), i = Math.floor(k), f = step(k - i, 0.2, 0.8)
    if (k < 0.12) return { croup: 1 - k / 0.12, tail1: k / 0.12 }
    return i >= 3 ? { tail4: 1 } : { ['tail' + (i + 1)]: 1 - f, ['tail' + (i + 2)]: f }
  }
  for (let i = 0; i < 54; i++) {
    const a = rand(0, 2 * Math.PI), from = i < 18 ? rand(0, 0.05) : rand(0.03, 0.34), to = min(1, from + rand(0.5, 0.8)), fat = rand(0.55, 1), w = rand(0.045, 0.075)
    S.grid(9, 2, (u, v) => {
      const t = mix(from, to, v), c = core(t), r = (0.022 + 0.062 * step(t, 0, 0.42) * (1 - 0.55 * step(t, 0.65, 1))) * fat
      const o = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
      return { p: V.add(V.add(c, o, r), side, (u - 0.5) * w * (1 - 0.4 * v)), n: V.unit(V.add(V.add(o, side, (u - 0.5) * 0.9), [0, 0.25, 0])), m: [Math.round(rand(90, 255)), 0, 0, 255] }
    }, tail)
  }
  return S
}

// Every part: counts, then normals, bones, weights, marks, uvs, positions, triangles.
function record({ P, N, UV, M, B, F }) {
  const n = P.length
  if (n > 65535) throw new Error('Too many points')
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), mark = new Uint8Array(n * 4), uv = new Uint16Array(n * 2)
  for (let i = 0; i < n; i++) {
    pos.set(P[i].map((v) => Math.round(v * 14000)), i * 3)
    nor.set(N[i].map((v) => Math.round(clamp(v, -1, 1) * 127)), i * 4)
    mark.set(M[i], i * 4)
    uv.set((UV[i] || [0, 0]).map((v) => Math.round(clamp(v, 0, 1) * 65535)), i * 2)
    const top = Object.entries(B[i]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0)
    let rest = 255
    top.forEach(([b, v], k) => { const q = Math.round(v / sum * 255); si[i * 4 + k] = BONES.indexOf(b); sw[i * 4 + k] = q; rest -= q })
    sw[i * 4] += rest
  }
  // Turn every triangle the way its normals point.
  F = F.slice()
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = F.slice(i, i + 3), n = V.cross(V.sub(P[b], P[a]), V.sub(P[c], P[a]))
    if (n[0] * N[a][0] + n[1] * N[a][1] + n[2] * N[a][2] < 0) { F[i + 1] = c; F[i + 2] = b }
  }
  const idx = new Uint16Array(F), size = pos.byteLength + idx.byteLength
  return [new Uint32Array([n, F.length]), nor, si, sw, mark, uv, pos, idx, new Uint8Array((4 - (size % 4)) % 4)]
}
function pack(file) {
  const P = [], F = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const [t, ...r] = line.trim().split(/\s+/)
    if (t === 'v') P.push(r.slice(0, 3).map(Number))
    else if (t === 'f') { const q = r.map((v) => parseInt(v) - 1); for (let i = 1; i < q.length - 1; i++) F.push(q[0], q[i], q[i + 1]) }
  }
  const body = { P, F, N: [], UV: [], M: [], B: P.map((p) => weigh(...p)) }
  for (const [x, y, z] of P) {
    const g = gradient(x, y, z)
    body.N.push(g.slice(0, 3))
    let open = 0
    for (const r of [0.02, 0.06, 0.13]) open += clamp(horse(x + g[0] * r, y + g[1] * r, z + g[2] * r) / r, 0, 1) / 3
    // Markings: dark points, hoof horn, open skin, shade.
    const leg = 1 - step(y + 0.02 * Math.sin(z * 60 + x * 90), 0.5, 0.78)
    const muzzle = z < -1.35 ? step((1.70 - y) * 0.75 + (-1.44 - z) * 0.66, 0.0, 0.13) : 0
    const ear = y > 2.07 ? step(y, 2.09, 2.15) : 0
    const skin = max(step(-NOSTRIL(x, y, z), -0.006, 0.004), z < -1.4 ? step(-MOUTH(x, y, z), -0.006, 0.002) : 0, step(-SOCKET(x, y, z), -0.004, 0.002), y > 2 ? step(-EAR_HOLLOW(x, y, z), -0.008, 0.003) * 0.8 : 0)
    body.M.push([max(leg, muzzle * 0.85, ear), y < 0.099 ? 1 : 0, skin, 0.35 + 0.65 * open].map((v) => Math.round(clamp(v, 0, 1) * 255)))
  }
  const parts = [body, tack(), hair()]
  mkdirSync('assets/horse', { recursive: true })
  const out = Buffer.concat(parts.flatMap(record).map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)))
  writeFileSync('assets/horse/horse.bin', out)
  console.log('packed', parts.map((p) => p.P.length + ' points ' + p.F.length / 3 + ' triangles').join(', '), out.length, 'bytes')
}
const [mode, file] = process.argv.slice(2)
if (mode === 'sculpt') sculpt(file)
else if (mode === 'pack') pack(file)
else console.log('usage: node tools/horse.mjs sculpt|pack file.obj')
