import * as T from 'three'
import { generator } from './north.js'

const { sin, cos, PI, min } = Math
const species = {
  spruce: { height: 12.8, skirt: 1.8, span: 2.36, bark: 0x735747, column: 0 },
  pine: { height: 14.6, skirt: 4.55, span: 2.78, bark: 0x8c644e, column: 1 },
  larch: { height: 11.7, skirt: 2.2, span: 2.25, bark: 0x825e4b, column: 2 },
}

export const isConifer = (kind) => Object.hasOwn(species, kind)

// One shared texture sheet. Each bough has a face seen edge-on, a spray
// seen from above and a second, less heavily laden face. Keep the branch
// origins, tip directions and the weight of the snow consistent in both views.
function paintBough(c, random, gold, row) {
  const top = row === 1
  const y = top ? 128 : 92
  const green = gold
    ? ['#774120', '#b05a20', '#e8902c', '#ffbb4e']
    : ['#0c2529', '#113935', '#235346', '#47745d']
  const line = (x, z, dx, dz, w, color) => {
    c.strokeStyle = color
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, z)
    c.lineTo(x + dx, z + dz)
    c.stroke()
  }
  c.lineCap = 'round'
  line(0, y, 461, 0, 12, '#443328')
  // Secondary shoots droop under the snow. Each one has a dark core,
  // feathered bundles of needles and a broken ridge of powder on top.
  for (let i = 0; i < 40; i++) {
    const t = i / 40,
      x = 10 + t * 438,
      side = i % 2 ? -1 : 1
    const length = (0.58 + random() * 0.42) * min(1, (1 - t) * 2.7 + 0.18)
    const dx = min(478 - x, (54 + random() * 93) * length)
    const dz = top ? side * 98 * length : (side > 0 ? 119 : -50) * length
    const z = y + random() * 16 - 8
    line(x, z, dx, dz, 7, green[0])
    for (let j = 0; j < 14; j++) {
      const u = j / 14
      const px = x + u * dx,
        pz = z + u * dz
      const a = Math.atan2(dz, dx) + (j % 2 ? 1 : -1) * (0.35 + random() * 0.74)
      const r = (12 + random() * 26) * (1 - 0.55 * u)
      line(px, pz, r * cos(a), r * sin(a), 6, green[1])
      for (let k = 0; k < 12; k++) {
        const f = k / 12,
          angle = a + (k % 2 ? 1 : -1) * (0.3 + random())
        const n = (3 + random() * 11) * (1 - f * 0.5)
        line(
          px + r * f * cos(a),
          pz + r * f * sin(a),
          n * cos(angle),
          n * sin(angle),
          1 + random() * 2,
          green[Math.floor(random() * 4)],
        )
      }
    }
    if (random() < (gold ? 0.54 : row === 2 ? 0.47 : 0.12)) continue
    const cover = (top ? 0.88 : dz > 0 ? 0.39 : 0.81) * (0.7 + random() * 0.34)
    const thickness = (7 + random() * 15) * (gold ? 0.62 : 1)
    for (let j = 0; j < 18; j++) {
      const u = j / 18
      const px = x + dx * u * cover,
        pz = z + dz * u * cover - 6
      const r = thickness * (1.22 - u * 0.78) * (0.72 + random() * 0.54)
      for (let k = 0; k < 3; k++) {
        c.fillStyle = ['#7695aa', '#b4cfe0', '#edfbff'][k]
        c.beginPath()
        c.ellipse(px, pz + r * (0.44 - k * 0.39), r * 1.12, r * (0.8 - 0.16 * k), 0, 0, 2 * PI)
        c.fill()
      }
      c.fillStyle = '#e6f8ff'
      for (let k = 0; k < 6; k++)
        c.fillRect(px + (random() - 0.5) * 34, pz + (random() - 0.45) * 32, 1 + random() * 3, 2)
    }
  }
}

// The bottom strip holds furrowed bark and distant silhouettes made from
// the same snowy branches. No per-tree texture allocations or downloads.
export function coniferTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  const random = generator(3792)
  for (let col = 0; col < 2; col++)
    for (let row = 0; row < 3; row++) {
      c.save()
      c.translate(col * 512, row * 256)
      c.beginPath()
      c.rect(0, 3, 507, 250)
      c.clip()
      paintBough(c, random, col === 1, row)
      c.restore()
    }
  c.fillStyle = '#d4d0c9'
  c.fillRect(512, 768, 512, 256)
  for (let i = 0; i < 3500; i++) {
    c.fillStyle = i % 3 ? '#39252054' : '#fff5df88'
    c.fillRect(512 + random() * 512, 746 + random() * 290, random() * 6, random() * 55)
  }
  // A swatch of white for the drifts caught around the roots.
  c.fillStyle = 'white'
  c.fillRect(956, 768, 68, 256)
  // Crossed silhouettes are only used beyond the detailed forest.
  for (const [kind, { height, skirt, column }] of Object.entries(species)) {
    c.save()
    c.translate(80 + column * 160, 1016)
    c.fillStyle = '#543b30'
    c.fillRect(-3, -229, 6, 231)
    for (let i = 0; i < 64; i++) {
      const f = i / 64
      const size = 62 * spread(kind, f) * (0.78 + random() * 0.3)
      c.save()
      c.translate(0, -228 * (skirt / height + f * (1 - skirt / height)))
      c.scale(i % 2 ? 1 : -1, 1)
      c.rotate(0.48 - 0.93 * f + 0.3 * random())
      c.drawImage(
        canvas,
        kind === 'larch' ? 512 : 0,
        i % 3 ? 0 : 512,
        512,
        256,
        0,
        -size * 0.24,
        size,
        size * 0.65,
      )
      c.restore()
    }
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

function spread(kind, f) {
  if (kind === 'pine') return (0.69 + 0.32 * sin(f * PI)) * (1 - f ** 3) + 0.08
  return (1 - f) ** 0.73 + 0.07
}

// Real, fixed radial whorls. The centre of a limb arches, the end sags
// and each side folds down away from the snowy spine.
export function coniferModel(kind, detail) {
  const { height, skirt, span, bark, column } = species[kind]
  const xyz = [],
    uv = [],
    rgb = [],
    indices = []
  const color = new T.Color()
  const vertex = (x, y, z, u, v, light, tint = 0xffffff) => {
    xyz.push(x, y, z)
    uv.push(u / 1024, 1 - v / 1024)
    color.setHex(tint).multiplyScalar(light)
    rgb.push(color.r, color.g, color.b)
    return xyz.length / 3 - 1
  }
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d)
  if (!detail) {
    const width = span * 1.3
    for (let i = 0; i < 3; i++) {
      const x = width * cos((i * PI) / 3),
        z = width * sin((i * PI) / 3)
      const u = 160 * column
      quad(
        vertex(-x, -0.38, -z, u, 1023, 0.72),
        vertex(x, -0.38, z, u + 160, 1023, 0.72),
        vertex(x, height * 1.08, z, u + 160, 769, 1.16),
        vertex(-x, height * 1.08, -z, u, 769, 1.16),
      )
    }
  } else {
    const n = detail === 2 ? 9 : 5
    for (let i = 0; i <= n; i++) {
      const a = (i * 2 * PI) / n,
        u = 523 + (417 * i) / n
      const r = (kind === 'pine' ? 0.32 : 0.255) * (1 + 0.055 * sin(i * 13))
      const start = vertex(r * sin(a), -1, r * cos(a), u, 1019, 0.9, bark)
      vertex(0.033 * sin(a), height - 0.62, 0.033 * cos(a), u, 776, 0.55, bark)
      if (i) quad(start - 2, start, start + 1, start - 1)
    }
    if (detail === 2) {
      // Uneven skirts of wind-packed snow anchor trunks on sloping ground.
      for (let i = 0; i <= n; i++) {
        const a = (i * 2 * PI) / n
        const r = 0.78 + 0.17 * cos(a * 3)
        const h = 0.19 + 0.065 * sin(a * 4)
        const start = vertex(r * 1.26 * sin(a), -0.64, r * 1.26 * cos(a), 988, 900, 0.36)
        vertex(r * sin(a), 0.01, r * cos(a), 988, 900, 0.4)
        vertex(0.2 * sin(a), h, 0.2 * cos(a), 988, 900, 0.81)
        if (i) {
          quad(start - 3, start, start + 1, start - 2)
          quad(start - 2, start + 1, start + 2, start - 1)
        }
      }
    }
    const levels = detail === 2 ? 16 : 14
    for (let j = 0; j < levels; j++) {
      const f = j / (levels - 0.64)
      const arms = (detail === 2 ? 8 : 6) - Math.floor(f * 2.5)
      for (let k = 0; k < arms; k++) {
        const variation = sin(j * 35 + k * 97)
        const a = ((k + variation * 0.14) * 2 * PI) / arms + j * 2.4
        const length = span * spread(kind, f) * (0.88 + 0.13 * cos(k * 41 + j * 81))
        const y = skirt + (height - skirt) * f + variation * (0.39 - f * 0.23)
        const lift =
          length * (0.57 * f - 0.38 + variation * 0.17) + (kind === 'pine' ? 0.29 : 0) + f ** 9 * 0.42
        const breadth = 0.36 + length * 0.69
        const u = kind === 'larch' ? 512 : 0
        const light = 0.92 + 0.43 * f + 0.14 * variation
        function spray(top) {
          const steps = detail === 2 ? 2 : 1
          const sides = top && detail === 2 ? 2 : 1
          const v = top ? 256 : (k + j) % 3 === 1 ? 512 : 0
          for (let i = 0; i <= steps; i++) {
            const t = i / steps
            const bend = sin(t * PI)
            const center = y + lift * t + bend * (length * 0.12 + 0.05)
            for (let s = 0; s <= sides; s++) {
              const p = s / sides
              const offset = top ? (p - 0.5) * breadth : 0
              const h = top
                ? -Math.abs(offset) * 0.46 + 0.04
                : (0.36 - p) * breadth * (detail === 2 ? 0.91 : 1.22)
              const radius = length * t
              const l = light * (0.52 + 0.67 * t) * (top ? 1.1 : 1.08 - p * 0.33)
              const id = vertex(
                radius * sin(a) + offset * cos(a),
                center + h,
                radius * cos(a) - offset * sin(a),
                u + 4 + t * 504,
                v + 4 + p * 248,
                l,
              )
              if (i && s) quad(id - sides - 2, id - 1, id, id - sides - 1)
            }
          }
        }
        spray(false)
        if (detail === 2 || j % 3 === 0) spray(true)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
