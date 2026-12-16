import * as T from 'three'
import { bounds, valley } from './bounds.js'
import { landmarks, lodges, outposts, trailheads } from './frontier.js'
import { terrainHeight, roadDistance, winter } from './terrain.js'

const { abs, cos, sin, floor, PI } = Math
const reserves = [...landmarks.filter((p) => !p.wooded), ...lodges, ...outposts]
const tile = 48

// A separate seed keeps tree collisions identical across clients even if the
// order in which the rest of the scenery is built changes.
export function growForest() {
  const trees = []
  let seed = 38957
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const spacing = 3.9
  for (let i = bounds.west; i < bounds.east; i += spacing)
    for (let j = bounds.north; j < bounds.south; j += spacing) {
      const x = i + (0.12 + random() * 0.76) * spacing
      const z = j + (0.12 + random() * 0.76) * spacing
      if (x > valley.west && x < valley.east && z > valley.north && z < valley.south) continue
      const frost = winter(x, z)
      const snowy = frost > random()
      const cover =
        sin(x * 0.043 + z * 0.021) + 0.74 * cos(z * 0.06 - x * 0.016) + 0.5 * sin(x * 0.104 - z * 0.09)
      const woodland = x < valley.west || (x > valley.east && z < 370)
      if (random() > (snowy ? 0.89 + cover * 0.1 : woodland ? 0.51 + cover * 0.33 : 0.21 + cover * 0.28))
        continue
      const y = terrainHeight(x, z)
      const road = roadDistance(x, z)
      if (y < 0.85 || road < 3.5 + random() * 0.9 || y > 43) continue
      if (reserves.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + 2) ** 2)) continue
      if (trailheads.some((p) => abs(p.x - x) < 3 && abs(p.z - z) < 10)) continue
      const kind = snowy
        ? 'spruce'
        : x < valley.west && z < 180
          ? 'maple'
          : z < -180 || y > 15
            ? 'fir'
            : 'oak'
      const scale = 0.54 + random() * 0.87
      const width = Math.min(0.62 + scale * 0.38 + random() * 0.24, (road - 1.4) * 0.39)
      const angle = random() * PI * 2,
        tint = random()
      // Keep the water and boats visible from both lakeside paths.
      if (abs(x - 542) < 15 && z < -408 && z > -435) continue
      if (abs(x + 481) < 12 && z < 434 && z > 410) continue
      trees.push({ x, y, z, kind, scale, width, angle, tint })
    }
  return trees
}

// Build vertex-coloured tree prototypes so a whole stand needs only one draw
// call per species. Snow sits on the upper faces of the drooping boughs.
function model(kind, detail) {
  const positions = [],
    colors = []
  const tint = new T.Color()
  function triangle(a, b, c, color) {
    positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = tint.setHex(color)
    colors.push(r, g, blue, r, g, blue, r, g, blue)
  }
  function point(angle, radius, y) {
    return [sin(angle) * radius, y, cos(angle) * radius]
  }
  const cluster = new T.IcosahedronGeometry(1, 0).attributes.position
  function clump(x, y, z, w, h, color) {
    const vertex = (k) => [x + w * cluster.getX(k), y + h * cluster.getY(k), z + w * cluster.getZ(k)]
    for (let k = 0; k < cluster.count; k += 3) triangle(vertex(k), vertex(k + 1), vertex(k + 2), color)
  }
  function trunk(height) {
    const n = detail === 2 ? 6 : 4
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * PI) / n,
        b = a + (2 * PI) / n
      const p = point(a, 0.28, -1),
        q = point(b, 0.28, -1)
      const top = point(a, 0.08, height)
      triangle(p, q, top, 0x493739)
      triangle(q, point(b, 0.08, height), top, 0x493739)
    }
  }
  const snow = kind === 'spruce'
  if (detail === 2) {
    // Small wind drifts, low brush and split sprays of fern at the tree line.
    clump(0, -0.12, 0, 1.12, 0.47, snow ? 0xc2dcf5 : 0x385839)
    clump(0.73, -0.04, 0.46, 0.57, 0.39, snow ? 0xd7ebff : 0x607949)
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4
      const [x, , z] = point(a, 0.75 + 0.27 * cos(i), 0)
      const height = 0.46 + 0.3 * sin(i * 57)
      const stem = [x, -0.13, z]
      const blade = point(a, 1.34, height)
      const left = point(a - 0.105, 1.01, height * 0.65)
      const right = point(a + 0.105, 1.01, height * 0.65)
      const green = kind === 'maple' ? 0xac782d : i % 2 ? 0x447246 : 0x86aa50
      triangle(stem, left, blade, snow ? 0x446056 : green)
      triangle(stem, blade, right, snow ? 0xaecae4 : green)
    }
  }
  if (kind === 'maple' || kind === 'oak') {
    trunk(6)
    const autumn = kind === 'maple'
    const palette = autumn
      ? [0xb74321, 0xdf6324, 0xf29b31, 0xa73624]
      : [0x215841, 0x33754c, 0x659749, 0x326244]
    const count = [1, 3, 7][detail]
    for (let i = 0; i < count; i++) {
      const a = 2.4 * i
      const [x, y, z] = point(a, i ? 1.56 : 0, i ? 5.5 + cos(a * 3) : 7.25)
      const size = detail === 0 ? 3.72 : i ? 2.12 : 2.88
      clump(x, y, z, size, size, palette[(i + 1) % 4])
    }
  } else {
    if (detail > 0) trunk(10.8)
    const tiers = [2, 5, 12][detail]
    for (let j = 0; j < tiers; j++) {
      const f = j / tiers
      const h = 1.24 + f * 10.83
      const branches = [5, 7, 9][detail] - (f > 0.7 ? 2 : 0)
      const top = [0, Math.min(12.65, h + 10.4 / tiers + (1 - f) * 2.7 + 0.6), 0]
      for (let i = 0; i < branches; i++) {
        const step = (2 * PI) / branches
        const offset = sin(i * 73 + j * 14)
        const a = step * (i + 0.39 * j + 0.09 * offset)
        const r = (2.18 - f * 1.81) * (1 + 0.24 * cos(j * 52 + i * 83))
        const tip = point(a, r, h + 0.47 * sin(i * 61 + j * 17))
        const foliage = j % 2 ? 0x164338 : 0x235244
        const cap = snow
          ? offset > 0.65
            ? 0x80adc0
            : j % 2
              ? 0xccedff
              : 0xeaffff
          : j % 2
            ? 0x2e694a
            : 0x3c7954
        if (detail < 2) {
          const right = point(a + step, r, h + 0.31)
          triangle(top, tip, right, snow ? (detail ? 0x81acc2 : 0x638b9b) : foliage)
          if (detail) triangle([0, h + 0.65, 0], right, tip, foliage)
          continue
        }
        const left = point(a - 0.42 * step, r * 0.68, h + 0.21)
        const right = point(a + 0.42 * step, r * 0.68, h + 0.27)
        const crest = point(a, r * 0.61, h + 0.63 + 0.17 * offset)
        const underside = [0, h + 0.24, 0]
        const low = point(a, r * 1.06, tip[1] - 0.21)
        const root = j === tiers - 1 ? top : point(a, 0.06, h + 1.38)
        triangle(root, left, crest, cap)
        triangle(root, crest, right, cap)
        triangle(crest, left, tip, cap)
        triangle(crest, tip, right, cap)
        triangle(left, low, tip, foliage)
        triangle(right, tip, low, foliage)
        triangle(underside, low, left, foliage)
        triangle(underside, right, low, foliage)
        // Smaller outer sprays break up the silhouette of each whorl.
        for (const side of [-1, 1]) {
          const twig = point(a + side * step * 0.31, r * (0.94 + offset * 0.08), tip[1] - 0.13)
          const join = side < 0 ? left : right
          triangle(crest, side < 0 ? join : twig, side < 0 ? twig : join, cap)
          triangle(low, side < 0 ? twig : join, side < 0 ? join : twig, foliage)
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export function forest(b, trees) {
  const cells = new Map()
  const stands = []
  const scene = b.group
  const forms = new Map()
  const surface = new T.MeshLambertMaterial({ vertexColors: true })
  const pose = new T.Object3D()
  const color = new T.Color()
  for (const tree of trees) {
    const { x, y, z, kind, width, scale } = tree
    const i = floor(x / tile),
      j = floor(z / tile)
    const key = kind + ':' + i + ':' + j
    if (!cells.has(key)) cells.set(key, { x: (i + 0.5) * tile, z: (j + 0.5) * tile, kind, trees: [] })
    cells.get(key).trees.push(tree)
    b.block(x, z, width * 0.53, width * 0.53, y + 7 * scale)
  }
  for (const cell of cells.values()) {
    if (!forms.has(cell.kind))
      forms.set(
        cell.kind,
        [0, 1, 2].map((detail) => model(cell.kind, detail)),
      )
    const models = forms.get(cell.kind)
    const mesh = new T.InstancedMesh(models[0], surface, cell.trees.length)
    cell.trees.forEach(({ x, y, z, scale, width, angle, tint, kind }, i) => {
      pose.position.set(x - cell.x, y, z - cell.z)
      pose.scale.set(width, scale, width)
      pose.rotation.y = angle
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
      color.setRGB(0.69 + tint * 0.44, 0.77 + tint * 0.36, 0.77 + tint * 0.4)
      if (kind === 'maple') color.g *= 0.54 + tint * 0.82
      mesh.setColorAt(i, color)
    })
    mesh.position.set(cell.x, 0, cell.z)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 25, 0), 55)
    stands.push({ mesh, models })
    scene.add(mesh)
  }
  return (time, player) => {
    const range = (2.14 / scene.fog.density + tile) ** 2
    for (const { mesh, models } of stands) {
      const d = (player.x - mesh.position.x) ** 2 + (player.z - mesh.position.z) ** 2
      mesh.visible = d < range
      if (mesh.visible) mesh.geometry = models[d < 52 ** 2 ? 2 : d < 142 ** 2 ? 1 : 0]
    }
  }
}
