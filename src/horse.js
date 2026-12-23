import * as T from 'three'
import file from '../assets/horse/horse.bin'
import { CROUP, FEET, LEGS, WITHERS, gaitAt, stride } from './horseGait.js'

// A saddled riding horse. The sculpted mesh comes from tools/horse.mjs; the
// legs, neck and tail are posed here every frame.

const { sin, cos, abs, min, max, PI: pi } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const damp = T.MathUtils.damp
const step = (x, a, b) => T.MathUtils.smoothstep(x, a, b)

// Joints in metres; the order matches the bone numbers in the file.
const SKELETON = [
  ['trunk', null, [0, ...WITHERS]], ['croup', 'trunk', [0, ...CROUP]],
  ['neck1', 'trunk', [0, 1.32, -0.6]], ['neck2', 'neck1', [0, 1.65, -0.95]], ['head', 'neck2', [0, 1.93, -1.17]],
  ['tail1', 'croup', [0, 1.42, 0.87]], ['tail2', 'tail1', [0, 1.2, 0.99]], ['tail3', 'tail2', [0, 0.96, 1.03]], ['tail4', 'tail3', [0, 0.72, 1.02]],
  ...['fr', 'fl', 'hr', 'hl'].flatMap((name) => {
    const x = (name[1] === 'r' ? 1 : -1) * 0.14, at = LEGS[name[0]].joints.map((p) => [x, ...p])
    return [[name + 'Upper', name[0] === 'f' ? 'trunk' : 'croup', at[0]], [name + 'Mid', name + 'Upper', at[1]], [name + 'Low', name + 'Mid', at[2]], [name + 'Foot', name + 'Low', at[3]]]
  }),
]
const [BODY, TACK, HAIR] = (() => {
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), parts = []
  let at = 0
  const take = (Type, n) => { const a = new Type(buffer, at, n); at += a.byteLength; return a }
  while (at < buffer.byteLength) {
    const [n, corners] = take(Uint32Array, 2), g = new T.BufferGeometry()
    g.setAttribute('normal', new T.BufferAttribute(take(Int8Array, n * 4), 4, true))
    g.setAttribute('skinIndex', new T.BufferAttribute(take(Uint8Array, n * 4), 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(take(Uint8Array, n * 4), 4, true))
    g.userData.marks = take(Uint8Array, n * 4)
    g.setAttribute('uv', new T.BufferAttribute(take(Uint16Array, n * 2), 2, true))
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from(take(Int16Array, n * 3), (v) => v / 14000), 3))
    g.setIndex(new T.BufferAttribute(take(Uint16Array, corners), 1))
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.1, -0.2), 2.4)
    at += (4 - (at % 4)) % 4
    parts.push(g)
  }
  return parts
})()

export const COATS = [
  { name: 'bay', coat: '#6b3719', points: '#120e0d', hair: '#17110f', blaze: 0.012, socks: ['hl'], cloth: '#5c1824', trim: '#c69a4c' },
  { name: 'chestnut', coat: '#85431d', points: '#7a3d1b', hair: '#8f4d25', blaze: 0.03, socks: ['hl', 'hr', 'fl'], cloth: '#203056', trim: '#cfd6e0' },
  { name: 'black', coat: '#1d1816', points: '#100e0e', hair: '#131011', blaze: 0, socks: [], cloth: '#6c6f78', trim: '#e8dfca' },
  { name: 'grey', coat: '#b4b1ab', points: '#57534f', hair: '#8f8b86', blaze: 0, socks: [], cloth: '#1f5148', trim: '#ffc66d' },
  { name: 'palomino', coat: '#b98443', points: '#a9763a', hair: '#e6d8b8', blaze: 0.024, socks: ['fl', 'fr', 'hl', 'hr'], cloth: '#422b64', trim: '#ffc66d' },
]
const cache = new Map()
const paint = (geometry, color) => {
  const g = new T.BufferGeometry()
  for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k])
  g.setIndex(geometry.index)
  g.boundingSphere = geometry.boundingSphere
  const p = geometry.attributes.position, marks = geometry.userData.marks, colors = new Float32Array(p.count * 3), c = new T.Color()
  for (let i = 0; i < p.count; i++) {
    color(c, [0, 1, 2, 3].map((k) => marks[i * 4 + k] / 255), p.getX(i), p.getY(i), p.getZ(i))
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  return g
}
function dressed(index) {
  if (cache.has(index)) return cache.get(index)
  const look = COATS[index], coat = new T.Color(look.coat), points = new T.Color(look.points), hair = new T.Color(look.hair)
  const horn = new T.Color('#3a302a'), skin = new T.Color('#191314'), white = new T.Color('#e9e4da'), pale = coat.clone().lerp(white, 0.22)
  const leather = new T.Color('#4d2817'), metal = new T.Color('#c9c4b8'), cloth = new T.Color(look.cloth), trim = new T.Color(look.trim)
  const set = {
    body: paint(BODY, (c, [dark, hoof, bare, shade], x, y, z) => {
      c.copy(coat)
      // Belly, flanks and inner legs are lighter; the topline is darker.
      c.lerp(pale, 0.55 * step(-y, -1.05, -0.86) * step(z, -0.5, -0.2)).multiplyScalar(1 - 0.16 * step(y, 1.35, 1.56))
      c.lerp(points, dark)
      const side = (z < 0 ? 'f' : 'h') + (x > 0 ? 'r' : 'l')
      if (y < 0.45 && look.socks.includes(side)) c.lerp(white, 1 - step(y + 0.02 * sin(x * 160 + z * 90), 0.27, 0.31))
      if (look.blaze && z < -1.22 && y > 1.56) {
        const wide = look.blaze * (0.7 + 0.5 * step(y, 1.7, 1.9))
        const front = step((y - 1.75) * 0.66 - (z + 1.42) * 0.75, 0.035, 0.06)
        c.lerp(white, front * (1 - step(abs(x + 0.004 * sin(y * 40)), wide, wide + 0.01)) * (1 - step(y, 1.9, 1.94)))
      }
      c.lerp(horn, hoof).lerp(skin, bare * 0.92).multiplyScalar(shade)
    }),
    tack: paint(TACK, (c, [hide, iron, rug]) => c.copy(hide > 0.5 ? leather : iron > 0.5 ? metal : rug > 0.5 ? cloth : trim)),
    hair: paint(HAIR, (c, [light], x, y, z) => c.copy(hair).multiplyScalar(0.55 + 0.7 * light)),
  }
  cache.set(index, set)
  return set
}

let strands = null
function strandMap() {
  if (strands) return strands
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const c = canvas.getContext('2d')
  let seed = 11
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 190; i++) {
    const x = 12 + rand() * 104, end = 120 + rand() * 136, tone = 130 + rand() * 125
    c.strokeStyle = `rgba(${tone},${tone},${tone},${0.65 + rand() * 0.35})`
    c.lineWidth = 0.8 + rand() * 1.9
    c.beginPath()
    c.moveTo(x, 0)
    c.quadraticCurveTo(x + (rand() - 0.5) * 16, end * 0.6, 64 + (x - 64) * 0.72 + (rand() - 0.5) * 14, end)
    c.stroke()
  }
  strands = new T.CanvasTexture(canvas)
  strands.flipY = false
  strands.colorSpace = T.SRGBColorSpace
  return strands
}
// Short hair catches the light along the body and breaks it up a little.
function furry(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 coatPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoatPoint = position;')
    shader.fragmentShader = `varying vec3 coatPoint;
      float coatHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float coatNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(coatHash(i),coatHash(i+vec3(1,0,0)),f.x),mix(coatHash(i+vec3(0,1,0)),coatHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(coatHash(i+vec3(0,0,1)),coatHash(i+vec3(1,0,1)),f.x),mix(coatHash(i+vec3(0,1,1)),coatHash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }\n` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float grain = coatNoise(coatPoint * vec3(420.0, 150.0, 420.0));
      float mottle = coatNoise(coatPoint * 9.0) * 0.6 + coatNoise(coatPoint * 23.0) * 0.4;
      diffuseColor.rgb *= 0.86 + 0.16 * grain + 0.14 * mottle;`)
  }
  return material
}

const REIN_POINTS = 12
export function createHorse(coat = 0) {
  const look = dressed(((coat % COATS.length) + COATS.length) % COATS.length)
  const root = new T.Group(), model = new T.Group(), bones = {}, rest = {}
  root.add(model)
  const list = SKELETON.map(([name, parent, at]) => {
    const bone = (bones[name] = new T.Bone())
    rest[name] = at
    const from = parent ? rest[parent] : [0, 0, 0]
    bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
    ;(parent ? bones[parent] : model).add(bone)
    return bone
  })
  root.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(list), materials = []
  const own = (m) => (materials.push(m), m)
  const wear = (geometry, material) => {
    const mesh = new T.SkinnedMesh(geometry, material)
    mesh.castShadow = false
    model.add(mesh)
    mesh.updateMatrixWorld(true)
    mesh.bind(skeleton)
    mesh.boundingSphere = geometry.boundingSphere
    return mesh
  }
  wear(look.body, own(furry(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }))))
  const leather = own(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: T.DoubleSide }))
  wear(look.tack, leather)
  wear(look.hair, own(new T.MeshStandardMaterial({ vertexColors: true, map: strandMap(), alphaTest: 0.35, alphaToCoverage: true, roughness: 0.85, side: T.DoubleSide })))

  const ball = new T.SphereGeometry(1, 14, 10)
  const wet = own(new T.MeshStandardMaterial({ color: '#120a07', roughness: 0.08 }))
  for (const s of [-1, 1]) {
    const eye = new T.Mesh(ball, wet)
    eye.position.set(s * 0.0835, 1.85 - rest.head[1], -1.334 - rest.head[2])
    eye.scale.set(0.0155, 0.0165, 0.021)
    bones.head.add(eye)
  }
  // Reins run from the bit to the rider's hand, or rest on the neck.
  const reinGeometry = new T.BufferGeometry(), reinAt = new T.BufferAttribute(new Float32Array(2 * REIN_POINTS * 2 * 3), 3), reinIndex = []
  for (let s = 0; s < 2; s++) for (let i = 1; i < REIN_POINTS; i++) {
    const a = (s * REIN_POINTS + i) * 2
    reinIndex.push(a - 2, a - 1, a, a, a - 1, a + 1)
  }
  reinGeometry.setAttribute('position', reinAt)
  reinGeometry.setIndex(reinIndex)
  const reins = new T.Mesh(reinGeometry, own(new T.MeshStandardMaterial({ color: '#3a1d10', roughness: 0.6, side: T.DoubleSide })))
  reins.frustumCulled = false
  root.add(reins)

  const saddle = new T.Object3D()
  saddle.position.set(0, 1.548 - WITHERS[0], -0.075 - WITHERS[1])
  bones.trunk.add(saddle)

  const shadow = new T.Mesh(new T.CircleGeometry(1, 28), own(new T.MeshBasicMaterial({ color: 0x060414, transparent: true, opacity: 0.34, depthWrite: false })))
  shadow.rotation.x = -pi / 2
  shadow.scale.set(0.42, 1.15, 1)
  shadow.position.set(0, 0.03, 0)
  shadow.renderOrder = 1
  root.add(shadow)

  let u = Math.random(), pace = 0, bend = 0, airW = 0, climb = 0, slope = 0, graze = 0, grazeTo = 0, timer = 2 + Math.random() * 6, look2 = 0, lookTo = 0, flick = 0, lastU = u
  const a = new T.Vector3(), b = new T.Vector3(), m = new T.Matrix4(), seat = { y: 1.55, z: 0, lean: 0, speed: 0 }

  /** speed in m/s, turn in rad/s, air while jumping, tilt is the slope ahead. */
  function update(t, dt, { speed = 0, turn = 0, air = false, vy = 0, tilt = 0, ridden = false, above = 0, hand = null, onStep = null } = {}) {
    dt = clamp(dt, 0, 0.1)
    pace = damp(pace, speed, 7, dt)
    bend = damp(bend, clamp(turn, -2, 2), 5, dt)
    airW = damp(airW, air ? 1 : 0, 14, dt)
    climb = damp(climb, clamp(vy / 5, -1, 1), 12, dt)
    slope = damp(slope, clamp(tilt, -0.6, 0.6), 6, dt)
    // Turning on the spot still takes steps.
    const going = max(pace, min(0.7, abs(bend) * 0.45))
    if (!air && going > 0.08) u += gaitAt(max(going, 0.4)).rate * dt * step(going, 0, 0.35)
    const P = stride(going, u % 1, { jump: airW, climb })
    if (onStep && !air && going > 0.3) {
      const gait = gaitAt(going)
      for (let i = 0; i < 4; i++) if (Math.floor(u - gait.at[i]) > Math.floor(lastU - gait.at[i])) onStep(FEET[i])
    }
    lastU = u

    // At rest it looks about, drops its head to graze and flicks its tail.
    const calm = 1 - step(going, 0.1, 0.8)
    timer -= dt
    if (timer < 0) {
      timer = 3 + Math.random() * 6
      grazeTo = !ridden && Math.random() < 0.5 ? 1 : 0
      lookTo = (Math.random() - 0.5) * 0.9
      flick = 1
    }
    if (ridden) grazeTo = 0
    flick = max(0, flick - dt * 0.8)
    graze = damp(graze, grazeTo * calm, 1.6, dt)
    look2 = damp(look2, lookTo * calm, 1.8, dt)

    model.rotation.x = slope
    model.rotation.z = clamp(bend * pace * 0.012, -0.14, 0.14)
    bones.trunk.position.y = WITHERS[0] + P.y + 0.004 * sin(t * 1.5) * calm
    bones.trunk.rotation.x = P.lean
    bones.croup.rotation.set(P.arch, -bend * 0.05, 0)
    const fast = step(pace, 5, 11), nibble = 0.03 * graze * sin(t * 5.5)
    bones.neck1.rotation.set(-0.16 * fast - 0.92 * graze - P.lean * 0.6 + P.nod * 0.7 - 0.05 * step(pace, 1, 3) * (1 - fast), bend * 0.1 + look2 * 0.3 * (1 - graze), 0)
    bones.neck2.rotation.set(-0.12 * fast - 0.72 * graze + P.nod * 0.5, bend * 0.1 + look2 * 0.35 * (1 - graze), 0)
    bones.head.rotation.set(0.24 * fast + 0.2 * graze - P.nod * 0.7 + nibble + 0.02 * sin(t * 0.9), bend * 0.08 + look2 * 0.3, 0)
    const wind = step(pace, 1.5, 10), wag = sin(t * 7) * flick * 0.5 * calm + sin(u * 2 * pi) * 0.07 * (1 - calm)
    bones.tail1.rotation.set(-0.12 - 0.62 * wind - 0.2 * airW, 0, wag * 0.35 - bend * 0.06)
    bones.tail2.rotation.set(-0.22 * wind + 0.06 * sin(t * 1.3) + 0.09 * wind * sin(u * 2 * pi + 1), 0, wag * 0.5)
    bones.tail3.rotation.set(-0.02 + 0.12 * wind * sin(u * 2 * pi), 0, wag * 0.7)
    bones.tail4.rotation.set(0.05 + 0.16 * wind * sin(u * 2 * pi - 1), 0, wag * 0.8)
    for (const name of FEET) {
      const L = P.legs[name], base = P.lean + (name[0] === 'h' ? P.arch : 0)
      bones[name + 'Upper'].rotation.x = L.upper - base
      bones[name + 'Mid'].rotation.x = L.mid - L.upper
      bones[name + 'Low'].rotation.x = L.low - L.mid
      bones[name + 'Foot'].rotation.x = L.foot - L.low
    }
    shadow.position.y = 0.03 - above
    shadow.rotation.x = -pi / 2 + slope
    shadow.material.opacity = 0.34 * (1 - 0.5 * airW)
    root.updateMatrixWorld(true)

    // Reins, in the horse's own space.
    m.copy(root.matrixWorld).invert()
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1
      a.set(side * 0.074, 1.548 - rest.head[1], -1.51 - rest.head[2]).applyMatrix4(bones.head.matrixWorld).applyMatrix4(m)
      if (hand) b.copy(hand)
      else b.set(side * 0.05, 1.655 - WITHERS[0], -0.5 - WITHERS[1]).applyMatrix4(bones.trunk.matrixWorld).applyMatrix4(m)
      for (let i = 0; i < REIN_POINTS; i++) {
        const k = i / (REIN_POINTS - 1), n = (s * REIN_POINTS + i) * 2, bow = 4 * k * (1 - k)
        const x = a.x + (b.x - a.x) * k + side * 0.082 * bow, y = a.y + (b.y - a.y) * k - (hand ? 0.05 : 0.02) * bow, z = a.z + (b.z - a.z) * k
        reinAt.setXYZ(n, x, y + 0.008, z)
        reinAt.setXYZ(n + 1, x, y - 0.008, z)
      }
    }
    reinAt.needsUpdate = true
    reinGeometry.computeVertexNormals()

    saddle.getWorldPosition(a).applyMatrix4(m)
    seat.y = a.y
    seat.z = a.z
    seat.x = a.x
    seat.lean = slope + P.lean
    seat.roll = model.rotation.z
    seat.speed = pace
    seat.beat = u
    return seat
  }
  function dispose() {
    root.removeFromParent()
    skeleton.dispose()
    reinGeometry.dispose()
    ball.dispose()
    shadow.geometry.dispose()
    for (const x of materials) x.dispose()
  }
  update(0, 0)
  return { root, model, update, dispose, coat, seat, get speed() { return pace } }
}
