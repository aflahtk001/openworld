import * as T from 'three'
import { Builder, V, sin, cos, pi, clamp, solid, unlit, paint } from './art.js'
import { generator } from './north.js'

const { abs, pow, exp, sqrt } = Math
const { smoothstep } = T.MathUtils
const bellCurve = (n) => exp(-n * n)
const shade = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t, 0, 1))

// Smooth skin and cloth share a lathe, with each ring sculpted in local space.
// v increases from the hem/chin to the crown. The front seam faces local +Z.
export function sculpt(parent, nx, ny, material, sample) {
  const positions = [],
    uv = [],
    colors = [],
    indices = []
  for (let j = 0; j <= ny; j++) {
    const v = j / ny
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        [x, y, z, c] = sample((u * 2 - 1) * pi, v)
      positions.push(x, y, z)
      uv.push(u, v)
      colors.push(c.r, c.g, c.b)
      if (!i || !j) continue
      const d = j * (nx + 1) + i,
        a = d - nx - 2
      indices.push(a, a + 1, d, a, d, d - 1)
    }
  }
  const g = new T.BufferGeometry()
  for (const [key, array, n] of [
    ['position', positions, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ]) {
    g.setAttribute(key, new T.Float32BufferAttribute(array, n))
  }
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, material)
  parent.add(mesh)
  return mesh
}

// Uneven pigment, fine crazing and irregular branching veins, wrapped around the skull.
function skinMap(random) {
  return paint(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eee9dc'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 22000; i++) {
      const r = 0.3 + random() ** 6 * 16
      ctx.fillStyle = r > 2 ? '#47282409' : '#260f182a'
      ctx.beginPath()
      ctx.ellipse(random() * w, random() * h, r, r * 0.7, random() * pi, 0, 2 * pi)
      ctx.fill()
    }
    function vein(x, y, dir, length, weight) {
      ctx.strokeStyle = '#29162780'
      ctx.lineWidth = weight
      ctx.beginPath()
      ctx.moveTo(x, y)
      const branches = []
      for (let j = 0; j < length; j++) {
        dir += (random() - 0.5) * 1.3
        x += cos(dir) * 3
        y += sin(dir) * 2
        ctx.lineTo(x, y)
        if (random() < 0.09 && weight > 0.6) branches.push([x, y, dir + 1.1, length * 0.55, weight * 0.6])
      }
      ctx.stroke()
      for (const args of branches) vein(...args)
    }
    for (let i = 0; i < 64; i++)
      vein(w * (0.25 + 0.5 * random()), random() * h, random() * 2 * pi, 8 + random() * 22, random() * 1.25)
  })
}

let complexion
export function skull(head, random, type = 'watcher') {
  const old = type === 'elder',
    feral = type === 'crawler',
    dead = type === 'revenant',
    bride = type === 'bride'
  const iris = feral ? 0xff7649 : dead ? 0xc8ffca : bride ? 0xffb391 : old ? 0xd4efff : 0xffe9b4
  const bone = old ? 0xc9ae88 : dead ? 0x9eac83 : feral ? 0xd2d4d0 : bride ? 0xffefeb : 0xf3e9d1
  const shadow = dead ? 0x1b2721 : feral ? 0x615263 : old ? 0x5b4438 : 0x817361
  const width = feral ? 0.152 : dead ? 0.132 : bride ? 0.084 : 0.103
  const height = feral ? 0.146 : dead ? 0.087 : old ? 0.072 : bride ? 0.082 : 0.127
  const lipLine = (x) => -0.234 + (dead ? 0.28 * x : bride || feral ? 2.2 * x * x : 0) - 0.009 * sin(22 * x)
  const map = (complexion ??= skinMap(generator(2711)))
  const skin = new T.MeshPhongMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.004,
    specular: 0x090805,
    shininess: 26,
  })
  const sockets = 0x0a0609
  sculpt(head, 152, 106, skin, (a, v) => {
    const y = (v - 0.5) * 0.84
    const skull = pow(4 * v * (1 - v), 0.43)
    const jaw = 1 - (dead || feral ? 0.06 : bride ? 0.49 : 0.32) * (1 - smoothstep(v, 0.04, 0.53))
    const x = 0.312 * sin(a) * skull * jaw
    const u = abs(x),
      front = smoothstep(cos(a), 0.15, 0.62)
    const eyeY = y - 0.052 - 0.1 * (u - 0.12) - 0.009 * sin(12 * x)
    const socket = Math.hypot((u - 0.12) / (feral ? 0.08 : 0.099), eyeY / (old ? 0.055 : 0.074))
    const mouth = Math.hypot(x / (width + 0.13 * (y + 0.22)), (y - lipLine(x)) / height)
    const hollow = 1 - smoothstep(mouth, 0.62, 1.02)
    const lip = bellCurve((mouth - 1.04) / 0.11)
    const nose = bellCurve(x / 0.038) * bellCurve((y - 0.014) / 0.118)
    const nostril = bellCurve((u - 0.032) / 0.013) * bellCurve((y + 0.077) / 0.009)
    const cheek = bellCurve((u - 0.183) / 0.075) * bellCurve((y + 0.045) / 0.05)
    const brow = bellCurve((eyeY - 0.086) / 0.042) * bellCurve((u - 0.117) / 0.106)
    const gaunt = bellCurve((u - 0.177) / 0.044) * bellCurve((y + 0.165) / 0.09)
    const wrinkle =
      sin(171 * y + 24 * u + 2 * sin(x * 35)) * bellCurve((socket - 1.24) / 0.47) +
      (old ? 2.3 * sin(156 * y - 2 * cos(19 * x)) * bellCurve((y - 0.22) / 0.083) + sin(270 * y) * gaunt : 0)
    let z = 0.302 * skull * cos(a)
    z +=
      front *
      ((old || dead ? 0.079 : 0.045) * brow +
        0.044 * cheek -
        (old || dead ? 0.076 : 0.038) * gaunt -
        0.087 * bellCurve(socket) +
        0.003 * wrinkle +
        (feral ? -0.024 : old ? 0.1 : 0.077) * nose +
        0.044 * bellCurve((y + 0.054) / 0.025) * bellCurve(x / 0.057) -
        0.023 * nostril -
        0.156 * hollow +
        0.018 * lip +
        0.035 * bellCurve((y + 0.34) / 0.11))
    const stains = 0.15 * sin(51 * x + sin(85 * y)) + 0.07 * sin(121 * y + 32 * x)
    const c = shade(shadow, bone, 0.65 + stains + cheek * 0.28 - 0.6 * gaunt + 0.09 * wrinkle)
    if (dead)
      c.lerp(
        new T.Color(0x241015),
        smoothstep(sin(x * 26 + y * 13) + sin(y * 38 - x * 6) + stains * 3, 0.97, 1.85),
      )
    if (bride) c.lerp(new T.Color(0x870807), front * bellCurve(x / 0.023) * bellCurve((y - 0.236) / 0.081))
    const tear = abs(sin((u + 0.012 * sin(14 * y + 3 * x)) * 97))
    const trail =
      smoothstep(-eyeY, 0, 0.06) * bellCurve((u - 0.135) / 0.05) * (1 - smoothstep(-eyeY, 0.08, 0.32))
    c.lerp(
      new T.Color(0x351827),
      front * clamp(1.2 * bellCurve(socket / 1.39) + trail * (0.47 + 0.7 * tear ** 8) + nostril, 0, 1),
    )
    c.lerp(new T.Color(0x321017), front * (1 - smoothstep(mouth, 1.04, 1.32 + stains)))
    c.lerp(
      new T.Color(sockets),
      front * clamp(1 - smoothstep(socket, 0.91, 1.18) + 1 - smoothstep(mouth, 0.96, 1.04) + nostril, 0, 1),
    )
    if (!feral && !dead && !old)
      c.lerp(new T.Color(0x100a0c), smoothstep(y + abs(a) * 0.16 + 0.016 * sin(x * 31), 0.29, 0.39))
    return [x, y, z, c]
  })
  const b = new Builder(head)
  const round = new T.SphereGeometry(0.5, 24, 16)
  const tooth = new T.SphereGeometry(0.5, 12, 10)
  const enamel = tooth.attributes.position
  for (let i = 0; i < enamel.count; i++) {
    const y = enamel.getY(i)
    enamel.setXYZ(
      i,
      enamel.getX(i) * (1 + 0.63 * y),
      Math.sign(y) * 0.5 * pow(2 * abs(y), 0.67),
      enamel.getZ(i),
    )
  }
  tooth.computeVertexNormals()
  for (const s of [-1, 1]) {
    const x = s * 0.119,
      y = 0.053 + s * 0.008
    b.piece(round, unlit, 0x050408, x, y, 0.207, 0.142, 0.094, 0.097, 0, 0.19 * s, 0.14 * s)
    if (dead && s < 0) {
      b.piece(round, solid, 0x847a61, x, y, 0.243, 0.096, 0.085, 0.066)
    } else if (!(old && s > 0)) {
      const r = feral ? 0.027 : dead ? 0.065 : old ? 0.047 : 0.035
      b.piece(round, unlit, iris, x, y, 0.257, r, r, 0.014)
      b.piece(round, unlit, 0x17070b, x, y, 0.264, feral ? 0.006 : 0.019, feral ? 0.026 : 0.02, 0.005)
      b.piece(round, unlit, 0xffffff, x - 0.007, y + 0.007, 0.268, 0.006, 0.006, 0.005)
      b.glow(x, y, 0.254, 0.17, iris, 0.44)
    }
    // Ragged, recessed teeth just inside the lips.
    const count = feral ? 9 : dead ? 6 : 5
    for (let i = 0; i < count; i++) {
      if ((old || dead) && random() < 0.39) continue
      const f = (i + 0.5) / count,
        u = s * f * width
      const y = lipLine(u) + height * (0.93 - 0.4 * f * f),
        h = (feral ? 0.051 : 0.023) + random() * (feral ? 0.055 : 0.022)
      b.piece(
        tooth,
        solid,
        i > 2 ? 0x867763 : 0xb9ae8d,
        u,
        y - h / 2,
        0.26 - 0.034 * f * f,
        width / count,
        h * 1.42,
        0.025,
        0,
        0,
        s * random() * 0.28,
      )
      if (f < 0.8)
        b.piece(
          tooth,
          solid,
          0xa08a6e,
          u,
          lipLine(u) - height * (0.76 - 0.3 * f * f),
          0.218,
          (0.92 * width) / count,
          h * 0.86,
          0.026,
          pi,
        )
    }
  }
  b.finish()
}

// Tapered locks spring from a centre part and hang in uneven ropes. The fine
// strips share a single geometry and drift from the ends, leaving the roots fixed.
function hair(head, random) {
  const pos = [],
    cols = [],
    idx = []
  for (let i = 0; i < 272; i++) {
    const s = i % 2 ? 1 : -1
    const angle = s * (0.78 + random() * 2.4)
    const length = 0.72 + random() ** 0.64 * 1.48
    const veil = i % 13 === 0
    const width = (veil ? 0.0017 : i % 3 ? 0.006 : 0.034) * (0.5 + random())
    const phase = random() * pi * 2
    const dark = shade(0x070509, 0x332628, random() ** 2)
    for (let k = 0; k <= 25; k++) {
      const t = k / 25
      const arc = Math.min(1, t * 3.5) * 1.54
      const d = Math.max(0, t - 1 / 3.5) * 1.4
      const loose = d ** 0.7
      const r = sin(arc) * (0.335 + 0.004 * sin(i))
      let x = r * sin(angle) + s * (0.12 * loose + 0.032 * sin(14 * d + phase) * loose)
      let z = r * cos(angle) + 0.035 + loose * (0.22 * cos(angle) + 0.056 * sin(phase + d * 9))
      if (veil) {
        x = s * r * (0.49 + 0.24 * cos(i)) + 0.036 * sin(phase + 6 * d) * loose
        z = 0.31 * sin(arc) + 0.05 + loose * 0.13
      }
      const y = 0.44 * cos(arc) + 0.01 * sin(i) - length * d
      const w = width * (1 - d * d) * 0.85
      const base = pos.length / 3
      for (const edge of [-1, 1]) {
        pos.push(x + edge * w * cos(angle), y, z - edge * w * sin(angle))
        cols.push(dark.r, dark.g, dark.b)
      }
      if (k) idx.push(base - 2, base, base + 1, base - 2, base + 1, base - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: T.DoubleSide })
  head.add(new T.Mesh(geo, mat))
  const vertices = geo.attributes.position
  return (t, dive, lean) => {
    // Loose hair trails the head on a dive, then falls back around the face.
    const lift = 1 - cos(dive * 1.64)
    const trail = sin(dive * 1.64)
    for (let i = 0; i < vertices.count; i++) {
      const f = Math.max(0, -pos[i * 3 + 1])
      if (f > 0)
        vertices.setXYZ(
          i,
          pos[i * 3] + f * (0.037 * sin(3 * t + f * 3 + 0.2 * Math.floor(i / 52)) + lean * 0.57),
          pos[i * 3 + 1] + lift * f,
          pos[i * 3 + 2] - trail * f,
        )
    }
    vertices.needsUpdate = true
  }
}

function arm(body, s, cloth) {
  const shoulder = new T.Group()
  shoulder.position.set(0.43 * s, -0.56, -0.16)
  body.add(shoulder)
  const b = new Builder(shoulder)
  // Sleeves trail behind the forearms. Hand and finger joints share the wrist.
  sculpt(shoulder, 44, 25, cloth, (a, v) => {
    const folds = sin(11 * a + v * 1.8)
    const r = 0.135 + v * 0.045 + 0.018 * folds + 0.09 * (1 - v) ** 3
    const y = v * 1.17 - 1.04 - (1 - v) ** 6 * (0.07 + 0.23 * cos(a * 4) ** 6) - 0.06 * sin(a) * s * v ** 4
    return [
      s * 0.19 * (1 - v) + r * sin(a),
      y,
      r * cos(a),
      shade(0x231c1a, 0xb2a38b, v * 0.88 + folds * 0.11),
    ]
  })
  const elbow = V(s * 0.19, -0.85, 0),
    wrist = V(0.22 * s, -1.54, 0.22)
  b.beam(elbow, wrist, 0.105, 0xa3927a, 0.052, 12)
  b.ball(wrist.x, wrist.y - 0.082, wrist.z + 0.038, 0.171, 0.28, 0.11, 0xbdab90, undefined, -0.3, 0, s * 0.08)
  for (let i = 0; i < 5; i++) {
    const l = [0.19, 0.31, 0.348, 0.301, 0.229][i]
    const root = wrist.clone().add(V(s * (i - 2.5) * 0.042, i === 0 ? -0.083 : -0.174, 0.07))
    const joint = root.clone().add(V(s * (i - 2.1) * 0.045, -l * 0.51, 0.069))
    const end = joint.clone().add(V(-0.022 * s, -l * 0.38, 0.081))
    b.beam(root, joint, 0.024, 0xbdae94, 0.019)
    b.ball(joint.x, joint.y, joint.z, 0.044, 0.054, 0.045, 0x988071)
    b.beam(joint, end, 0.019, 0x897569, 0.014)
    b.beam(end, end.clone().add(V(-0.014 * s, -0.012, 0.087)), 0.015, 0x251a16, 0.001)
  }
  b.finish()
  return shoulder
}

// The same rig is used for close encounters and the pursuing figure.
// Its origin is between the eyes, so lunges can be framed at any camera pitch.
export function watcher(scene) {
  const random = generator(8391),
    root = new T.Group(),
    body = new T.Group(),
    head = new T.Group()
  root.add(body, head)
  scene.add(root)
  skull(head, random)
  const flow = hair(head, random)
  const linen = paint(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cfc6b1'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = i % 2 ? '#2a1e1c26' : '#f0e8d51a'
      ctx.fillRect(random() * w, random() * h, random() * 2, 1 + random() ** 3 * 100)
    }
  })
  const cloth = new T.MeshStandardMaterial({
    map: linen,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.92,
  })
  const gown = sculpt(body, 152, 48, cloth, (a, v) => {
    const f = sin(18 * a + 2.3 * v + sin(7 * a + 3 * v)) + 0.47 * cos(31 * a + v)
    const shoulders = bellCurve((v - 0.935) / 0.069)
    const r = 0.31 + 0.41 * (1 - v) ** 2 + 0.193 * shoulders + 0.047 * f - 0.24 * smoothstep(v, 0.94, 1)
    const rag = (1 - v) ** 9 * (0.27 + 0.27 * sin(7 * a) + 0.33 * sin(17 * a) ** 8 + 0.08 * sin(51 * a))
    const y = -3.36 + 3.02 * v + rag
    const color = shade(0x0b090b, 0xd8c6a9, clamp(v - 0.07 + 0.064 * f, 0, 1) ** 1.36 * (0.84 + 0.13 * f))
    return [r * sin(a), y, r * cos(a) * 0.73 - 0.15 - 0.4 * (1 - v) ** 2, color]
  })
  const origin = gown.geometry.attributes.position.array.slice()
  const neck = new Builder(body)
  neck.beam(V(0, -0.69, -0.14), V(0, -0.16, -0.054), 0.176, 0x948069, 0.115, 12)
  neck.finish()
  const arms = [arm(body, -1, cloth), arm(body, 1, cloth)]
  return {
    root,
    pose(t, reach, tilt, dive = 0, lean = 0) {
      head.rotation.set(
        0.1 + 0.12 * sin(1.13 * t) - 0.08 * reach + 0.27 * dive,
        0.052 * sin(1.32 * t),
        tilt + 0.057 * sin(2 * t),
      )
      body.rotation.x = 0.045 + 0.14 * reach + 2.25 * dive
      body.rotation.z = lean
      arms.forEach((arm, i) => {
        const s = i ? 1 : -1
        arm.rotation.set(
          -0.1 - 1.07 * reach - 0.45 * dive + s * lean * 0.8 + 0.14 * cos(t * 2 + i * 3),
          s * 0.13,
          s * (0.14 + 0.08 * sin(t * 1.7 + i) + 0.15 * reach),
        )
      })
      flow(t, dive, lean)
      const pos = gown.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const h = origin[3 * i + 1]
        pos.setX(i, origin[3 * i] + 0.013 * h * h * sin(t * 2.72 + h * 2.16))
      }
      pos.needsUpdate = true
    },
  }
}
