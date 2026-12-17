import * as T from 'three'
import { Builder, V, solid, sin, cos, pi, clamp, shade } from './art.js'
import { sculpt, skull } from './watcher.js'
import { generator } from './north.js'
import { caveFloor } from './hollow.js'
import { spirits } from './haunts.js'

const { abs, max, min, sqrt } = Math
const { lerp, smoothstep } = T.MathUtils
const sides = [-1, 1]
const up = V(0, 1, 0)
const jointShape = new T.SphereGeometry(0.5, 12, 10)
const palette = {
  // skin, textile, trim, hair
  elder: [0xa18d73, 0x7c4926, 0xba9657, 0xd8d5c7],
  bride: [0xe4dad6, 0x8c1622, 0xe1b479, 0x170f17],
  revenant: [0x817f60, 0x394448, 0x645038, 0x302620],
  crawler: [0xb7afba, 0x766272, 0x403541, 0x2f202c],
}
function group(parent) {
  const node = new T.Group()
  parent.add(node)
  return node
}
const surface = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const tint = (color, amount) => new T.Color(color).multiplyScalar(max(0.04, amount))
const peak = (t) => Math.exp(-t * t)

// Ragged locks, not a solid helmet. Narrow ribbons curl away from the
// temples and taper individually. The elder's beard splits below the chin.
function portrait(head, type, random) {
  const [skin, , trim, hair] = palette[type]
  const b = new Builder(head)
  const old = type === 'elder',
    bride = type === 'bride',
    dead = type === 'revenant'
  skull(head, random, type)
  head.scale.set(
    ...(old ? [0.91, 1.08, 1] : bride ? [0.84, 0.96, 0.94] : dead ? [1.12, 0.98, 1] : [1.12, 0.91, 1.14]),
  )
  for (const s of sides) {
    b.ball(0.29 * s, -0.012, -0.025, 0.092, 0.174, 0.08, skin, solid, 0.25, 0, -s * 0.26)
    if (bride) {
      b.ball(0.303 * s, -0.136, 0.01, 0.045, 0.164, 0.038, trim)
      b.ball(0.303 * s, -0.218, 0.01, 0.065, 0.093, 0.06, 0xae1520)
    }
  }
  if (bride) {
    b.ball(0, 0.322, -0.18, 0.684, 0.365, 0.569, hair)
    b.ball(0.13, 0.47, -0.19, 0.373, 0.302, 0.353, hair)
    b.beam(V(-0.44, 0.26, -0.13), V(0.52, 0.5, -0.13), 0.009, trim, 0.017)
    for (let i = 0; i < 7; i++)
      b.ball(0.371 + 0.066 * cos(i), 0.449 + 0.061 * sin(i), 0.024, 0.09, 0.089, 0.078, 0xb82822)
    b.ball(0.377, 0.45, 0.066, 0.07, 0.076, 0.074, trim)
  }
  const locks = [],
    colors = [],
    triangles = []
  for (let i = 0; i < (bride ? 215 : old ? 309 : dead ? 43 : 0); i++) {
    const beard = old && i > 112,
      s = i % 2 ? 1 : -1
    const a = s * (beard ? 0.25 + random() * 0.99 : (old ? 1.19 : 0.78) + random() * 2.36)
    const hairline = old ? 0.69 + random() * 0.61 : dead ? random() * 1.25 : 0
    const x0 = s * (0.024 + random() * 0.161)
    const length = beard
      ? 0.32 + random() * 0.37 - abs(x0)
      : bride
        ? 0.46 + random() * 0.48
        : old
          ? 0.22 + random() * 0.26
          : 0.04 + random() * 0.117
    const phase = random() * 6.28,
      width = (0.004 + random() ** 2 * 0.031) * (beard ? 0.69 : 1)
    const color = tint(hair, 0.23 + random() * 0.84)
    for (let j = 0; j <= 14; j++) {
      const t = j / 14
      let x, y, z
      if (beard) {
        x = x0 * (1 - 0.35 * t) + s * (0.042 + 0.022 * sin(11 * t + phase)) * t
        y = -0.28 + 0.084 * abs(x0) * 5 - length * t
        z = 0.24 - 2.3 * x0 * x0 + 0.074 * sin(pi * t) + 0.06 * t + 0.015 * cos(phase + 8 * t)
      } else {
        const arc = lerp(hairline, 1.58, min(1, t * 2))
        const d = max(0, t * 2 - 1)
        const angle = a + 0.136 * sin(5 * t + phase) + (bride ? 0.36 * (1 - t) ** 4 : 0)
        x = (0.329 * sin(arc) + 0.081 * d) * sin(angle) + 0.026 * sin(phase + 9 * d) * d
        z = (0.343 * sin(arc) + 0.09 * d) * cos(angle) + 0.03 * sin(phase + 5 * d) * d
        y = 0.441 * cos(arc) - d * length + 0.009 * sin(phase)
        if (dead) y += 0.047 * sin(17 * t + phase)
      }
      const h = width * (1 - t ** 3),
        n = locks.length / 3
      for (const k of sides) {
        locks.push(x + h * k * cos(a), y, z - h * k * sin(a))
        colors.push(color.r, color.g, color.b)
      }
      if (j) triangles.push(n - 2, n, n + 1, n - 2, n + 1, n - 1)
    }
  }
  if (locks.length) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(locks, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(triangles)
    geometry.computeVertexNormals()
    head.add(new T.Mesh(geometry, surface))
  }
  if (old)
    for (const s of sides) {
      for (let i = 0; i < 12; i++) {
        const p = V(s * (0.052 + random() * 0.067), 0.12 + random() * 0.026, 0.294)
        b.beam(p, V(0.222 * s, 0.125 - random() * 0.036, 0.232), 0.008, hair, 0.001)
        b.beam(V(s * 0.017, -0.123, 0.283), V(0.151 * s, -0.24 - random() * 0.063, 0.215), 0.016, hair, 0.004)
      }
    }
  b.finish()
}

function torso(body, type) {
  const [skin, cloth, trim] = palette[type]
  const crawler = type === 'crawler',
    old = type === 'elder',
    bride = type === 'bride',
    dead = type === 'revenant'
  const upper = dead ? 0.494 : bride ? 0.341 : 0.402
  const b = new Builder(body)
  // Shoulder blades and the ribs of a narrow waist give the crawler an
  // arched back even when it is motionless on the tunnel floor.
  sculpt(body, 56, 38, surface, (a, v) => {
    const chest = peak((v - 0.76) / 0.23)
    const rib = sin(39 * v + 0.9 * cos(2 * a)) * chest
    const fold = sin(a * 14 + 2 * sin(3 * v)) + sin(a * 31 + v)
    const fray = crawler ? 0.018 * rib : 0.015 * fold
    const r =
      (0.246 + 0.067 * peak(v / 0.2) + (upper - 0.246) * chest + fray) * (1 - 0.55 * smoothstep(v, 0.86, 1))
    const torn = dead && abs(a + 0.35) < 0.48 + 0.18 * fold && v > 0.32
    const base = crawler || torn ? skin : bride && v > 0.18 && v < 0.42 ? 0x391b22 : cloth
    return [
      sin(a) * r,
      v * 0.988 - 0.09,
      cos(a) * r * 0.65 - (crawler ? 0.1 * chest : 0),
      tint(base, 0.61 + 0.17 * fold + 0.19 * v + 0.26 * rib),
    ]
  })
  b.ball(0, -0.015, 0, 0.611, 0.361, 0.429, crawler ? skin : 0x2b2221)
  if (crawler || dead) {
    for (let i = 0; i < 10; i++) {
      const y = 0.052 + i * 0.081,
        r = 0.188 + 0.167 * peak((y - 0.64) / 0.21)
      b.ball(0, y, -r, 0.112, 0.106, 0.134, 0xdac9af)
      if (crawler) b.beam(V(0, y, -r), V(0, y - 0.103, -r - 0.14), 0.05, trim, 0.002)
    }
    for (const s of sides)
      for (let i = 0; i < 6; i++) {
        const y = 0.28 + i * 0.077
        const r = 0.2 + 0.121 * sin(i * 0.49)
        const start = V(0.039 * s, y, 0.197),
          joint = V(0.69 * r * s, y + 0.067, 0.186)
        b.beam(start, joint, 0.026, 0xb9ab97, 0.032)
        b.beam(joint, V(1.22 * r * s, y + 0.098, 0.04), 0.032, 0xa09576, 0.016)
      }
  }
  if (!crawler) {
    // Splits in the hem clear the knees during the stride.
    const length = bride ? 0.978 : old ? 0.69 : 0.351
    sculpt(body, 74, 22, surface, (a, v) => {
      const folds = sin(16 * a + v * 2) + 0.5 * sin(33 * a + v * 3)
      const split = peak(sin(a - 0.38) * 4)
      const rag = 0.108 * sin(9 * a) + 0.123 * sin(19 * a) ** 8 + 0.29 * split
      const r = 0.316 + 0.22 * (1 - v) ** 1.2 + 0.033 * folds
      return [
        sin(a) * r,
        0.245 - length * (1 - v) + rag * (1 - v) ** 6,
        0.72 * r * cos(a) - 0.084 * (1 - v),
        tint(v > 0.93 || (bride && v < 0.06) ? trim : cloth, 0.32 + 0.59 * v + 0.16 * folds),
      ]
    })
    // A frayed shoulder mantle on the elder, crossed lapels and a sash on
    // the bride. The revenant's coat hangs open across the breastbone.
    if (old) {
      sculpt(body, 56, 20, surface, (a, v) => {
        const r = 0.246 + 0.374 * (1 - v) ** 0.65 + 0.024 * sin(11 * a)
        return [
          r * sin(a),
          0.912 - (1 - v) * (0.31 + 0.293 * sin(a * 2) ** 4 + 0.082 * sin(a * 15)),
          0.66 * r * cos(a),
          tint(0x594034, 0.67 + 0.24 * cos(11 * a)),
        ]
      })
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * pi
        b.ball(
          0.295 * cos(a),
          0.83 - 0.421 * sin(a),
          0.083 + 0.241 * sin(a),
          0.062,
          0.067,
          0.068,
          i % 4 ? 0x321a11 : trim,
        )
      }
      b.ball(0, 0.351, 0.335, 0.102, 0.139, 0.074, trim)
    } else {
      for (const s of sides) {
        b.beam(
          V(s * 0.205, 0.834, 0.166),
          V(s * (bride ? -0.16 : 0.115), 0.226, 0.206),
          0.054,
          bride ? 0xd8bb96 : 0x232526,
          0.034,
        )
      }
      b.ball(0, 0.199, 0.231, 0.128, 0.105, 0.064, trim)
    }
  }
  b.finish()
  return upper
}

function limb(parent, type, arm, s) {
  const [skin, cloth, trim] = palette[type]
  const crawler = type === 'crawler',
    dead = type === 'revenant',
    bride = type === 'bride'
  const upper = group(parent),
    lower = group(parent),
    end = group(parent)
  const radius = (arm ? 0.109 : 0.145) * (crawler ? 0.85 : 1)
  for (const part of [upper, lower]) {
    const first = part === upper
    sculpt(part, 16, 15, surface, (a, v) => {
      const joint = peak((v - 0.13) / 0.16)
      const muscle = peak((v - (first ? 0.39 : 0.32)) / 0.253)
      const sleeved = !crawler && first && !(dead && arm && s < 0)
      const fabric = sin(10 * a + sin(v * 6))
      const r =
        radius *
        (0.77 +
          0.16 * joint +
          0.31 * muscle -
          0.26 * v +
          (first ? 0.31 * v ** 4 : 0) +
          (sleeved ? 0.34 + 0.073 * fabric : 0)) *
        (0.45 + 0.55 * smoothstep(v, 0, 0.13))
      const color = sleeved ? cloth : arm || crawler ? skin : 0x302825
      const rag = sleeved ? 0.21 * sin(4 * a) ** 6 * v ** 5 : 0
      return [
        r * sin(a),
        1.09 * v - 0.083 + rag,
        r * cos(a),
        tint(color, 0.74 + 0.14 * fabric + 0.13 * muscle),
      ]
    })
    const b = new Builder(part)
    b.piece(
      jointShape,
      solid,
      crawler || (arm && !first) ? skin : cloth,
      0,
      0,
      0,
      radius * 1.97,
      0.25,
      radius * 1.97,
    )
    if (!first && !crawler && !dead) b.tube(0, 0.821, 0, radius * 0.76, radius * 0.79, 0.082, trim)
    b.finish()
  }
  const b = new Builder(end)
  if (arm || crawler) {
    b.ball(0, 0, 0.049, 0.181, 0.108, 0.211, skin)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.042 * s
      const len = [0.157, 0.255, 0.299, 0.266, 0.213][i] * (crawler ? 1.18 : 1)
      const base = V(x, 0, 0.096),
        knuckle = V(x * 1.55, 0.032, len * 0.68 + 0.086),
        nail = V(x * 1.87, -0.018, len + 0.074)
      b.beam(base, knuckle, 0.025, skin, 0.021)
      b.beam(knuckle, nail, 0.021, skin, 0.014)
      b.beam(nail, V(nail.x, -0.071, nail.z + 0.041), 0.016, 0x271920, 0.001)
    }
  } else {
    b.ball(0, -0.019, 0.071, 0.231, 0.192, 0.413, bride ? cloth : 0x201b18, solid, 0.1, 0, 0)
    b.ball(0, -0.068, 0.089, 0.241, 0.089, 0.436, 0x140f11)
  }
  b.finish()
  const start = V(),
    finish = V(),
    hinge = V(),
    axis = V(),
    bend = V()
  const length = crawler ? (arm ? 0.699 : 0.652) : arm ? 0.637 : 0.698
  function bone(part, a, b) {
    axis.subVectors(b, a)
    part.position.copy(a)
    part.scale.y = axis.length()
    part.quaternion.setFromUnitVectors(up, axis.normalize())
  }
  // Solve two equal links in a pole plane. Feet and palms stay planted
  // during stance while the shoulder and hip bob over them.
  function solve() {
    axis.subVectors(finish, start)
    const d = axis.length()
    axis.normalize()
    bend.set(s * (crawler ? 0.85 : arm ? 0.47 : 0.17), crawler ? 0.14 : 0, arm ? -1 : 1)
    bend.addScaledVector(axis, -axis.dot(bend)).normalize()
    hinge.lerpVectors(start, finish, 0.5).addScaledVector(bend, sqrt(max(0, length * length - d * d * 0.25)))
    bone(upper, start, hinge)
    bone(lower, hinge, finish)
    end.position.copy(finish)
  }
  return { start, finish, solve, s, arm, end }
}

// Pivot the whole figure at eye level for a continuous transition from the
// physical run to the close-up. The legs and torso are posed in hip space.
export function spirit(scene, type, grip) {
  const profile = spirits[type]
  const crawler = type === 'crawler',
    dead = type === 'revenant',
    bride = type === 'bride',
    old = type === 'elder'
  const root = group(scene),
    head = group(root),
    hips = group(root),
    body = group(hips)
  root.visible = false
  const contact = new T.Mesh(new T.PlaneGeometry(crawler ? 2.65 : 1.72, crawler ? 3.15 : 1.3), shade)
  root.add(contact)
  portrait(head, type, generator(388 + Object.keys(spirits).indexOf(type)))
  const shoulder = torso(body, type)
  const limbs = sides.flatMap((s) => [limb(hips, type, false, s), limb(hips, type, true, s)])
  const neck = new T.Mesh(
    new T.CylinderGeometry(0.119, 0.153, 1, 12),
    new T.MeshLambertMaterial({ color: palette[type][0] }),
  )
  hips.add(neck)
  const face = V(),
    base = V(),
    axis = V()
  function pose(g, reach = 0, tilt = 0, dive = 0, lean = 0) {
    const { cycle, age, state, x, z, yaw, gaze } = g
    const falling = state === 'drop',
      attached = g.surface && !falling
    const moving = state === 'walk' || state === 'run' || attached
    const impact = state === 'land' ? sin((pi * g.climb.time) / 0.32) ** 0.65 : 0
    const wake = state === 'wake' ? min(1, age / g.windup) : 0
    const run = attached ? min(1, g.speed / 12) : state === 'run' ? smoothstep(age - g.windup, 0, 0.17) : 0
    const effort = max(run, reach)
    const angle = cycle * 2 * pi,
      sway = moving ? sin(angle) : 0
    const hunch = old ? 0.403 : dead ? 0.31 : bride ? 0.074 : 1.36
    const bow = state === 'still' ? 0.45 : wake ? 0.45 * (1 - min(1, wake * 3)) : 0
    const bob = moving ? (0.047 + 0.083 * run) * sin(angle * 2 - 0.78) + (dead ? 0.067 * sway : 0) : 0
    const height =
      (crawler ? 0.839 : bride ? 1.18 : 1.26) + bob - 0.116 * effort - 0.19 * wake - 0.29 * impact
    const pitch = hunch + (crawler ? -0.17 : 0.39) * effort + 0.26 * wake
    const roll = lean * 0.38 + (dead ? 0.145 : old ? -0.081 : 0) + sway * (dead ? 0.106 : 0.036)
    body.rotation.set(pitch, (crawler ? 0.183 : 0.135) * sway, roll, 'YXZ')
    face.set(0, 1.21, crawler ? 0.048 : old ? 0.153 : 0.105).applyQuaternion(body.quaternion)
    base.set(0, 0.715, 0).applyQuaternion(body.quaternion)
    axis.subVectors(face, base)
    neck.position.lerpVectors(base, face, 0.5)
    neck.scale.y = axis.length()
    neck.quaternion.setFromUnitVectors(up, axis.normalize())
    hips.position.copy(face).negate()
    head.rotation.set(
      bow + (crawler ? -0.129 : 0.048) + 0.065 * bob + 0.12 * dive - (state === 'ceiling' ? 0.59 : 0),
      gaze,
      tilt + roll * (1 - effort) + (dead ? -0.22 : bride ? 0.096 : 0) + 0.09 * sway,
    )
    const stride = lerp(profile.stride, profile.bound, run)
    const stance = lerp(0.54, 0.236, run)
    root.rotation.set(g.surface?.pitch ?? 0, yaw, g.surface?.roll ?? 0, 'YXZ')
    root.position.set(x, g.surface?.y ?? caveFloor(x, z) + height, z)
    for (const { arm, s, start, finish, end, solve } of limbs) {
      if (arm) start.set(s * shoulder * 0.9, 0.71, 0).applyQuaternion(body.quaternion)
      else start.set(s * 0.164, 0, 0)
      const phase = (cycle + (s > 0 ? 0.5 : 0) + (arm ? 0.5 : 0) + (arm && crawler ? 0.087 : 0)) % 1
      const swing = clamp((phase - stance) / (1 - stance), 0, 1)
      const step = moving
        ? stride * stance * (0.5 - (phase < stance ? phase / stance : 1 - smoothstep(swing, 0, 1)))
        : 0
      const lift = moving ? sin(pi * swing) * (0.212 + 0.318 * run) * (dead && s < 0 ? 0.37 : 1) : 0
      if (attached) {
        const px = s * (arm ? 0.548 : 0.38),
          pz = (arm ? 0.891 : -0.431) + step
        const contactY = grip(root.position, root.quaternion, px, pz)
        finish.set(px, clamp(contactY + 0.066, -1.26, -0.22) + lift, pz)
        end.rotation.set(lift * 0.72, s * 0.152, 0)
      } else if (falling) {
        const f = g.climb.time / g.climb.flight.duration,
          spread = sin(pi * f)
        finish.set(
          s * ((arm ? 0.548 : 0.38) + 0.32 * spread),
          -0.77 + 0.45 * spread,
          (arm ? 0.891 : -0.431) + (arm ? 0.43 : -0.25) * spread,
        )
        end.rotation.set(0.38 * spread, s * 0.18, 0)
      } else if (!arm || crawler) {
        const px = s * (crawler ? (arm ? 0.548 : 0.38) : 0.203)
        const pz = (crawler ? (arm ? 0.891 : -0.431) : 0) + step
        const floor =
          caveFloor(x + px * cos(yaw) + pz * sin(yaw), z + pz * cos(yaw) - px * sin(yaw)) - caveFloor(x, z)
        finish.set(px, (crawler ? 0.07 : 0.116) + floor + lift - height, pz)
        if (crawler && arm) {
          finish.y = lerp(finish.y, 0.11, reach)
          finish.z += 0.77 * reach
        }
        end.rotation.set(lift * 0.92, s * 0.152, 0)
      } else {
        const extended = dead && s > 0 ? 0.91 : 0.04
        const grab = max(reach, 0.49 * wake, extended * (1 - run))
        const pump = moving ? step * (dead && s < 0 ? 0.39 : 1.17) : 0
        const high = max(grab, run * 0.48)
        finish.set(
          s * (shoulder + 0.077 + 0.172 * high),
          start.y - 1.194 + high * 1.29 + abs(pump) * 0.51,
          start.z + 0.08 + grab * 0.927 + pump * (1 - grab) + 0.17 * run,
        )
        end.rotation.set(1.51 - high * 1.53, s * 0.11, s * 0.22)
      }
      solve()
    }
    root.position.add(axis.copy(face).applyQuaternion(root.quaternion))
    // Tilt the contact shadow to the same slope sampled for the limb targets.
    const dx = caveFloor(x + 0.5, z) - caveFloor(x - 0.5, z),
      dz = caveFloor(x, z + 0.5) - caveFloor(x, z - 0.5)
    contact.position.set(-face.x, 0.034 - height - face.y, -face.z)
    contact.rotation.set(
      -pi / 2 - Math.atan(dx * sin(yaw) + dz * cos(yaw)),
      -Math.atan(dx * cos(yaw) - dz * sin(yaw)),
      0,
    )
    if (dive) hips.rotation.x = 2.25 * dive
    else hips.rotation.x = 0
  }
  return { root, pose, contact }
}
