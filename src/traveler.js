import * as T from 'three'
import { pi, sin, cos, paint, rand, soft, halo, ribbed } from './art.js'

const gold = 0xffc66d,
  ink = 0x1d1930,
  coat = 0x203056,
  red = 0xe32628,
  leather = 0x673330
const materials = new Map()
function part(parent, geometry, color, x, y, z) {
  let mat = color
  if (!color?.isMaterial) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color }))
    mat = materials.get(color)
  }
  const mesh = new T.Mesh(geometry, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function orb(parent, x, y, z, w, h, d, color) {
  const obj = part(parent, new T.SphereGeometry(1, 20, 14), color, x, y, z)
  obj.scale.set(w, h, d)
  return obj
}
function tube(parent, x, y, z, top, bot, height, color, n = 24) {
  return part(parent, new T.CylinderGeometry(top, bot, height, n), color, x, y, z)
}
function pivot(parent, x, y, z) {
  const group = new T.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function embroidery(c, w, h) {
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#111737')
  g.addColorStop(1, '#245590')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#ffc968'
  c.lineWidth = 6
  c.strokeRect(10, 0, w - 20, h - 23)
  c.lineWidth = 2
  c.strokeRect(20, 0, w - 40, h - 36)
  c.translate(w / 2, h * 0.4)
  for (let i = 0; i < 8; i++) {
    c.rotate(pi / 4)
    c.beginPath()
    c.moveTo(0, -109)
    c.lineTo(20, -54)
    c.lineTo(0, -19)
    c.lineTo(-20, -54)
    c.closePath()
    c.stroke()
    c.fillStyle = i % 2 ? '#f2b460' : '#fff2c5'
    c.fill()
  }
  for (let r of [124, 133]) {
    c.beginPath()
    c.arc(0, 0, r, 0, pi * 2)
    c.stroke()
  }
  for (let i = -2; i <= 2; i++) {
    c.beginPath()
    c.moveTo(i * 54, 150 - i * i * 13)
    c.lineTo(i * 54, 270 - i * i * 24)
    c.stroke()
    c.fillRect(i * 54 - 5, 270 - i * i * 24, 10, 10)
  }
}
const capeMap = paint(512, 640, embroidery)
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

const COAT_PRESETS = {
  indigo: 0x203056,
  crimson: 0x7a2330,
  jade: 0x1f5148,
  violet: 0x422b64,
  slate: 0x3a556e,
  amber: 0x8a5624,
}
const SCARF_PRESETS = {
  crimson: 0xe32628,
  gold: 0xffc66d,
  sakura: 0xf08cae,
  teal: 0x34a89a,
  ivory: 0xf3ead8,
}
const HAT_PRESETS = {
  straw: null,
  midnight: { crown: 0x1e2545, rim: 0x121024 },
  crimson: { crown: 0x5c1824, rim: 0x310c15 },
}

export function traveler(options = {}) {
  const ownGeometries = []
  const ownMaterials = []
  function trackGeo(geometry) {
    ownGeometries.push(geometry)
    return geometry
  }
  function trackMat(material) {
    ownMaterials.push(material)
    return material
  }
  function makePart(parent, geometry, color, x, y, z) {
    trackGeo(geometry)
    return part(parent, geometry, color, x, y, z)
  }
  function makeOrb(parent, x, y, z, w, h, d, color) {
    const obj = makePart(parent, new T.SphereGeometry(1, 20, 14), color, x, y, z)
    obj.scale.set(w, h, d)
    return obj
  }
  function makeTube(parent, x, y, z, top, bot, height, color, n = 24) {
    return makePart(parent, new T.CylinderGeometry(top, bot, height, n), color, x, y, z)
  }

  const avatar = options?.avatar && typeof options.avatar === 'object' ? options.avatar : null
  const coatHex = avatar?.coat && COAT_PRESETS[avatar.coat] !== undefined ? COAT_PRESETS[avatar.coat] : null
  const scarfHex = avatar?.scarf && SCARF_PRESETS[avatar.scarf] !== undefined ? SCARF_PRESETS[avatar.scarf] : null
  const hatPreset = avatar?.hat && HAT_PRESETS[avatar.hat] !== undefined ? HAT_PRESETS[avatar.hat] : null

  let coatColor = coat
  let scarfColor = red
  let tailColorA = 0xff3126
  let tailColorB = 0xbc1223
  let capeTint = 0xffffff
  if (coatHex !== null) {
    if (coatHex !== coat) {
      coatColor = trackMat(new T.MeshStandardMaterial({ color: coatHex }))
      capeTint = new T.Color(0xffffff).lerp(new T.Color(coatHex), 0.35)
    }
  } else if (options?.color !== undefined && options?.color !== null) {
    const tint = new T.Color(options.color)
    coatColor = trackMat(new T.MeshStandardMaterial({ color: new T.Color(coat).lerp(tint, 0.55) }))
    capeTint = new T.Color(0xffffff).lerp(tint, 0.22)
  }

  if (scarfHex !== null) {
    if (scarfHex !== red) {
      scarfColor = trackMat(new T.MeshStandardMaterial({ color: scarfHex }))
      tailColorA = scarfHex
      tailColorB = new T.Color(scarfHex).multiplyScalar(0.78)
    }
  } else if (!coatHex && options?.color !== undefined && options?.color !== null) {
    const tint = new T.Color(options.color)
    scarfColor = trackMat(new T.MeshStandardMaterial({ color: new T.Color(red).lerp(tint, 0.65) }))
    tailColorA = tint.clone().lerp(new T.Color(0xff3126), 0.35)
    tailColorB = tint.clone().lerp(new T.Color(0xbc1223), 0.4).multiplyScalar(0.85)
  }

  const hatMaterial = hatPreset
    ? trackMat(new T.MeshStandardMaterial({ color: hatPreset.crown, roughness: 0.48 }))
    : trackMat(new T.MeshStandardMaterial({ map: strawMap }))
  const hatRimColor = hatPreset ? hatPreset.rim : 0x4c2330

  const root = new T.Group()
  const body = pivot(root, 0, 0, 0)
  const torso = pivot(body, 0, 0.87, 0)
  const limbs = []
  for (const s of [-1, 1]) {
    const hip = pivot(body, s * 0.121, 0.88, 0)
    makeTube(hip, 0, -0.21, 0, 0.111, 0.094, 0.43, ink)
    const knee = pivot(hip, 0, -0.406, 0)
    makeTube(knee, 0, -0.195, 0, 0.098, 0.064, 0.39, 0x322134)
    for (const y of [-0.084, -0.29, -0.355]) makeTube(knee, 0, y, 0, 0.097, 0.092, 0.028, leather)
    makeTube(knee, 0, -0.11, 0, 0.096, 0.096, 0.018, gold)
    makeOrb(knee, 0, -0.39, -0.047, 0.098, 0.083, 0.168, ink)
    const shoulder = pivot(torso, 0.246 * s, 0.526, 0)
    shoulder.rotation.z = s * 0.18
    makeOrb(shoulder, 0, -0.064, 0, 0.129, 0.149, 0.155, coatColor)
    makeTube(shoulder, 0, -0.221, 0, 0.106, 0.146, 0.342, coatColor)
    makeTube(shoulder, 0, -0.36, 0, 0.145, 0.15, 0.038, gold)
    makeTube(shoulder, 0, -0.38, 0, 0.149, 0.149, 0.024, scarfColor)
    makeTube(shoulder, 0, -0.462, 0, 0.078, 0.056, 0.2, ink)
    makeOrb(shoulder, 0, -0.602, 0, 0.061, 0.09, 0.066, leather)
    limbs.push({ hip, knee, shoulder, s })
  }
  const tunic = makeTube(torso, 0, 0.314, 0, 0.271, 0.18, 0.52, coatColor)
  tunic.scale.z = 0.74
  const hem = makeTube(torso, 0, -0.069, 0, 0.19, 0.343, 0.457, coatColor)
  hem.scale.z = 0.86
  makeTube(torso, 0, -0.286, 0, 0.336, 0.349, 0.043, gold).scale.z = 0.86
  makeTube(torso, 0, 0.126, 0, 0.22, 0.216, 0.136, leather).scale.z = 0.81
  makeTube(torso, 0, 0.176, 0, 0.223, 0.223, 0.029, gold).scale.z = 0.81
  makeTube(torso, 0, 0.624, 0, 0.106, 0.112, 0.18, 0xffb593)
  makeOrb(torso, 0, 0.804, -0.03, 0.174, 0.216, 0.18, 0xe9a077)
  makeOrb(torso, 0, 0.856, 0.018, 0.188, 0.221, 0.186, ink)
  for (const s of [-1, 1]) {
    makeOrb(torso, 0.075 * s, 0.795, -0.19, 0.015, 0.023, 0.01, ink)
    makeOrb(torso, s * 0.153, 0.699, 0.049, 0.062, 0.173, 0.104, ink)
  }
  const hat = pivot(torso, 0, 0.936, 0)
  hat.rotation.x = -0.083
  makeTube(hat, 0, 0.108, 0, 0.074, 0.476, 0.225, hatMaterial, 48)
  makeTube(hat, 0, -0.007, 0, 0.474, 0.479, 0.024, hatRimColor, 48)
  makeTube(hat, 0, 0.009, 0, 0.466, 0.476, 0.009, gold, 48)
  makeTube(hat, 0, 0.205, 0, 0.077, 0.123, 0.028, scarfColor, 36)
  makeOrb(hat, 0, 0.238, 0, 0.044, 0.032, 0.044, gold)
  for (let j = 0; j < 3; j++) {
    const scarf = makeOrb(torso, 0, 0.604 + j * 0.038, 0, 0.256 - j * 0.016, 0.063, 0.219, scarfColor)
    scarf.rotation.z = (j - 1) * 0.15
  }
  const cloak = makePart(
    torso,
    new T.PlaneGeometry(1, 1, 22, 28),
    trackMat(new T.MeshStandardMaterial({ map: capeMap, color: capeTint, side: T.DoubleSide })),
    0,
    0,
    0,
  )
  const tails = [0, 1].map((i) =>
    makePart(
      torso,
      new T.PlaneGeometry(1, 1, 2, 20),
      trackMat(new T.MeshStandardMaterial({ color: i ? tailColorB : tailColorA, side: T.DoubleSide })),
      0,
      0,
      0,
    ),
  )
  const light = pivot(torso, 0.32, 0.12, 0.065)
  makeTube(light, 0, -0.12, 0, 0.012, 0.012, 0.24, gold)
  makeTube(light, 0, -0.305, 0, 0.104, 0.092, 0.205, trackMat(new T.MeshBasicMaterial({ map: ribbed })), 8)
  for (const h of [-0.19, -0.42]) makeTube(light, 0, h, 0, 0.117, 0.117, 0.035, ink, 8)
  const glow = new T.Sprite(
    trackMat(
      new T.SpriteMaterial({
        map: halo,
        color: 0xff9519,
        blending: T.AdditiveBlending,
        opacity: 0.89,
        depthWrite: false,
      }),
    ),
  )
  glow.scale.setScalar(1.13)
  glow.position.set(0, -0.29, 0.13)
  light.add(glow)

  const shadow = new T.Mesh(
    trackGeo(new T.PlaneGeometry(1.72, 1.12)),
    trackMat(
      new T.MeshBasicMaterial({
        map: soft,
        color: 0x07031b,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    ),
  )
  shadow.rotation.x = -pi / 2
  let stride = 0
  let prevEmote = null
  let emoteTime = 0
  function update(t, dt, speed = 0, jumping = false, swimming = false, emote = null, footstep = null) {
    if (emote !== prevEmote) {
      prevEmote = emote
      emoteTime = 0
    }
    if (emote) emoteTime += dt

    // In the cave the gait and the sound share one clock. A foot comes down
    // at each extreme of the leg swing, half a cycle apart.
    if (footstep) {
      const contact = Math.floor(stride / Math.PI + 0.5)
      if (!jumping && !swimming && speed > 0.15) {
        stride += dt * Math.PI * Math.min(speed * 0.55, 0.65 + 0.29 * speed)
        if (Math.floor(stride / Math.PI + 0.5) !== contact) footstep(speed, contact % 2 ? -1 : 1)
      }
    } else stride += dt * (speed * 1.58 + 2.3)
    const run = Math.min(speed / 5, 1)
    const activeEmote = jumping || swimming ? null : emote
    const danceBoost = activeEmote === 'dance' ? 0.45 : 0

    torso.rotation.set(-0.13 * run, 0, 0)
    hat.rotation.set(-0.083, 0, 0)
    body.position.set(
      0,
      swimming ? 0.065 * sin(t * 3) : 0.012 * sin(t * 2.47) + 0.06 * run * Math.abs(cos(stride)),
      0,
    )
    light.position.set(0.32, 0.12, 0.065)
    light.rotation.set(0.22 * sin(t * 2.4) + run * 0.46 * sin(stride), 0, 0)
    glow.scale.setScalar(1.13)
    glow.material.opacity = 0.89

    for (const { hip, knee, shoulder, s } of limbs) {
      const swing = s * sin(stride) * run
      hip.rotation.x = jumping ? s * 0.53 : 0.74 * swing
      knee.rotation.x = jumping ? -0.88 : -0.1 - 0.91 * Math.max(0, -s * cos(stride)) * run
      shoulder.rotation.x = jumping ? s * 0.65 : -swing * 0.58
      shoulder.rotation.z = s * (0.136 + (jumping ? 0.63 : 0.03 * cos(t * 2.17)) + (swimming ? 0.65 : 0))
    }

    if (activeEmote === 'wave') {
      torso.rotation.z = -0.06
      torso.rotation.y = 0.08 * sin(t * 4.5)
      for (const { shoulder, s } of limbs) {
        if (s > 0) {
          shoulder.rotation.z = 2.42 + 0.36 * sin(t * 9)
          shoulder.rotation.x = 0.45
        } else {
          shoulder.rotation.z = -0.18
        }
      }
    } else if (activeEmote === 'dance') {
      body.position.y += 0.075 * Math.abs(sin(t * 6.5))
      body.position.x = 0.06 * sin(t * 3.25)
      torso.rotation.y = 0.24 * sin(t * 3.25)
      torso.rotation.z = 0.12 * cos(t * 3.25)
      light.rotation.z = 0.22 * sin(t * 6.5)
      for (const { hip, knee, shoulder, s } of limbs) {
        hip.rotation.x = 0.35 * s * sin(t * 6.5)
        knee.rotation.x = -0.25 - 0.35 * Math.max(0, -s * cos(t * 6.5))
        shoulder.rotation.z = s * (1.25 + 0.65 * sin(t * 6.5 + (s > 0 ? 0 : pi)))
        shoulder.rotation.x = 0.45 * cos(t * 6.5)
      }
    } else if (activeEmote === 'bow') {
      const b = Math.min(1, emoteTime * 4)
      torso.rotation.x = -0.62 * b
      hat.rotation.x = -0.24 * b
      for (const { shoulder, s } of limbs) {
        shoulder.rotation.x = 0.25 * b
        shoulder.rotation.z = s * 0.08
      }
    } else if (activeEmote === 'cheer') {
      body.position.y += 0.14 * Math.abs(sin(t * 5.8))
      torso.rotation.x = 0.08
      light.position.set(0.38, 0.48, -0.1)
      glow.scale.setScalar(1.35 + 0.15 * sin(t * 10))
      for (const { shoulder, s } of limbs) {
        shoulder.rotation.z = s * (2.25 + 0.25 * sin(t * 11))
        shoulder.rotation.x = 0.35
      }
    } else if (activeEmote === 'sit' || activeEmote === 'bench' || activeEmote === 'cushion') {
      const seated = activeEmote !== 'sit'
      const low = activeEmote === 'cushion'
      body.position.y = (seated ? -0.28 : -0.46) + 0.012 * sin(t * 2)
      torso.rotation.x = 0.04
      for (const { hip, knee, shoulder, s } of limbs) {
        hip.rotation.x = low ? 1.55 : seated ? 1.42 : 1.32
        knee.rotation.x = low ? -0.58 : -1.45
        shoulder.rotation.x = seated ? 0.54 : 0.35
        shoulder.rotation.z = s * 0.22
      }
    } else if (activeEmote === 'lantern') {
      light.position.set(0.28, 0.72, -0.48)
      light.rotation.x = 0.12 * sin(t * 2.4)
      glow.scale.setScalar(1.65 + 0.22 * sin(t * 5.5))
      glow.material.opacity = 0.98
      for (const { shoulder, s } of limbs) {
        if (s > 0) {
          shoulder.rotation.x = 1.35
          shoulder.rotation.z = 0.55
        } else {
          shoulder.rotation.x = -0.12
          shoulder.rotation.z = -0.16
        }
      }
    }

    const { position, uv } = cloak.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i) - 0.5,
        v = 1 - uv.getY(i)
      position.setXYZ(
        i,
        u * (0.46 + 0.45 * v) + v * v * (0.053 * sin(t * 2) - 0.057),
        0.601 - v * 1.124 + 0.18 * u * u * v + 0.04 * sin(u * 7 + t * 3) * v,
        0.194 + 0.204 * v + 0.084 * sin(u * 14 + v * 3 + t * 2) * v - 0.324 * u * u + (run + danceBoost) * v * 0.34,
      )
    }
    position.needsUpdate = true
    cloak.geometry.computeVertexNormals()
    tails.forEach((tail, k) => {
      const { position, uv } = tail.geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = 1 - uv.getY(i)
        position.setXYZ(
          i,
          -0.083 - v * (k ? 0.71 : 1.02),
          0.659 + 0.096 * u - (0.09 + 0.28 * k) * v + 0.102 * v * sin(v * 7 - t * 3),
          0.225 + v * (0.28 + (run + danceBoost) * 0.65) + 0.07 * sin(v * 8 - t * 3) * v,
        )
      }
      position.needsUpdate = true
      tail.geometry.computeVertexNormals()
    })
  }
  function dispose() {
    root.removeFromParent()
    shadow.removeFromParent()
    for (const g of ownGeometries) g.dispose()
    for (const m of ownMaterials) m.dispose()
  }
  return { root, shadow, update, dispose }
}
