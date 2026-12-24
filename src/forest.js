import * as T from 'three'
import { bounds, valley } from './bounds.js'
import { quality } from './quality.js'
import { settle } from './batch.js'
import { landmarks, lodges, outposts, trailheads } from './frontier.js'
import { terrainHeight, roadDistance, winter } from './terrain.js'
import { generator, noise, treeCover, snowWoods, woodland, trailSetback } from './north.js'
import { isConifer, coniferModel } from './conifers.js'

const { abs, cos, sin, floor, PI } = Math
const reserves = [...landmarks.filter((p) => !p.wooded), ...lodges, ...outposts]
const tile = 48, wood = tile * 3

function reserved(x, z) {
  if (reserves.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + 2) ** 2)) return true
  if (abs(x - 563) < 4 && abs(z - 471) < 4) return true // the bench at Sunspear
  if (trailheads.some((p) => abs(p.x - x) < 3 && abs(p.z - z) < 10)) return true
  if (abs(x - 542) < 15 && z < -408 && z > -435) return true
  return abs(x + 481) < 12 && z < 434 && z > 410
}

function* northernSamples(random) {
  // Oversample just the snowy woods. The same spacing and clearance checks
  // apply to the main canopy and to the younger trees between them.
  for (const [x, z, w, d, areaPerSample, infill] of [
    [bounds.west, bounds.north, bounds.east - bounds.west, valley.north - bounds.north, 8, false],
    ...snowWoods.map(([x, z, w, d]) => [x - w, z - d, 2 * w, 2 * d, 3.2, true]),
  ]) {
    for (let i = 0; i < (w * d) / areaPerSample; i++) {
      const px = x + random() * w,
        pz = z + random() * d
      if (!infill || random() < woodland(px, pz)) yield [px, pz]
    }
  }
}

function northernTrees(trees) {
  const random = generator(71693)
  // Scatter freely, using buckets only for the minimum trunk separation.
  // A young tree can fit between two much wider mature crowns.
  const neighbors = new Map()
  for (const [x, z] of northernSamples(random)) {
    const y = terrainHeight(x, z)
    if (y < 1.3 || y > 35) continue
    const wood = woodland(x, z)
    if (random() > Math.max(treeCover(x, z, y), wood * (1 - T.MathUtils.smoothstep(y, 21, 35)))) continue
    const road = roadDistance(x, z)
    if (road < trailSetback(x, z) + random() * (1.15 - 0.89 * wood) || reserved(x, z)) continue
    if (
      abs(terrainHeight(x + 1, z) - terrainHeight(x - 1, z)) > 1.48 ||
      abs(terrainHeight(x, z + 1) - terrainHeight(x, z - 1)) > 1.48
    )
      continue
    const scale = random() < 0.18 + 0.19 * wood ? 0.16 + random() * 0.44 : 0.64 + random() * 0.84
    // A clear aisle through the hanging tips, even where saplings crowd the banks.
    const width = Math.min((road - 1.02) / 2.85, scale * (0.71 + random() * 0.46))
    const radius = 0.62 + 0.65 * width - 0.14 * wood
    const key = floor(x / 4) + 512 * floor(z / 4)
    let crowded = false
    for (let j = -1; j <= 1 && !crowded; j++)
      for (let k = -1; k <= 1; k++) {
        const others = neighbors.get(key + j * 512 + k)
        if (others?.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (radius + o.radius) ** 2)) {
          crowded = true
          break
        }
      }
    if (crowded) continue
    if (!neighbors.has(key)) neighbors.set(key, [])
    neighbors.get(key).push({ x, z, radius })
    // Golden stands favour the eastern pass and pale birches the shoreline.
    const stand = noise(x - 240, z + 73, 39)
    const mix = random()
    let kind = 'spruce'
    if (random() < wood) {
      if (mix > 0.96) kind = 'birch'
      else if (mix > 0.72 && scale > 0.55 && road > 3.6) kind = 'pine'
    } else if (mix < (x > 220 && x < 405 ? 0.63 : 0.09 + 0.31 * (1 - stand) ** 2)) kind = 'larch'
    else if (mix > (y < 5 ? 0.44 : 0.99 - stand * 0.38)) kind = 'birch'
    else if (noise(x + 315, z, 31) + random() * 0.43 > 0.81) kind = 'pine'
    trees.push({
      x,
      y,
      z,
      kind,
      scale: Math.min(scale, width * 1.55),
      width,
      angle: random() * PI * 2,
      tint: random(),
    })
  }
}

export function growForest() {
  const trees = []
  const random = generator(38957)
  const spacing = 3.9
  for (let i = bounds.west; i < bounds.east; i += spacing)
    for (let j = valley.north; j < bounds.south; j += spacing) {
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
      if (reserved(x, z)) continue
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
      trees.push({ x, y, z, kind, scale, width, angle, tint })
    }
  northernTrees(trees)
  return trees
}

// Build vertex-coloured tree prototypes so a whole stand needs only one draw
// call per species. Snow sits on the upper faces of the drooping boughs.
function model(kind, detail) {
  if (isConifer(kind)) return coniferModel(kind, detail)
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
  function branch(base, end, r, color) {
    // A tapered, three-sided branch joined to the trunk at its thick end.
    const dir = new T.Vector3(...end).sub(new T.Vector3(...base)).normalize()
    const side = new T.Vector3(dir.y, -dir.x, 0).normalize()
    const across = dir.clone().cross(side)
    const ring = [0, 1, 2].map((i) => {
      const a = (i * PI * 2) / 3
      return new T.Vector3(...base)
        .addScaledVector(side, r * cos(a))
        .addScaledVector(across, r * sin(a))
        .toArray()
    })
    for (let i = 0; i < 3; i++) triangle(ring[i], ring[(i + 1) % 3], end, color)
  }
  function trunk(height, color = 0x493739, radius = 0.28) {
    const n = detail === 2 ? 6 : 4
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * PI) / n,
        b = a + (2 * PI) / n
      const p = point(a, radius, -1),
        q = point(b, radius, -1)
      const top = point(a, 0.08, height)
      triangle(p, q, top, color)
      triangle(q, point(b, 0.08, height), top, color)
      if (kind === 'birch' && detail === 2) {
        for (let j = 0; j < 5; j++) {
          const h = 0.43 + j * 1.16 + 0.32 * sin(i * 9 + j * 3)
          const r = radius + ((0.08 - radius) * (h + 1)) / (height + 1) + 0.012
          triangle(point(a, r, h), point(b, r, h + 0.06), point(a, r, h + 0.2), 0x393849)
        }
      }
    }
  }
  const snow = kind === 'birch'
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
  if (kind === 'birch') {
    // A fine ivory trunk, forked twigs and a sparse crown of rimed shoots.
    trunk(8.7, 0xeee6d9, 0.21)
    if (!detail) clump(0, 7, 0, 1.72, 2.54, 0xbbcdd7)
    for (let i = 0; i < (detail === 2 ? 12 : detail * 7); i++) {
      const a = i * 2.4
      const y = 2.15 + i * (detail === 2 ? 0.48 : 0.84)
      const tip = point(a, 2.04 - 0.11 * y + sin(i * 3.5) * 0.5, y + 2.17)
      branch([0, y, 0], tip, 0.132, 0xc3bcb2)
      branch([0, y + 0.09, 0], [tip[0], tip[1] + 0.045, tip[2]], 0.096, 0xddefff)
      if (detail === 2) {
        const joint = [tip[0] * 0.62, y + 1.34, tip[2] * 0.62]
        for (const side of [-1, 1]) {
          const twig = point(a + side * 0.47, 2.28 - 0.1 * y, y + 2.08 + cos(i) * 0.4)
          branch(joint, twig, 0.059, 0x685967)
          for (let j = 0; j < 3; j++) {
            const end = point(
              a + side * (0.28 + j * 0.22),
              2.8 - 0.11 * y,
              twig[1] + 0.4 + 0.45 * sin(j * 2.7 + i),
            )
            branch(twig, end, 0.032, 0xb0bed1)
            clump(...end, 0.11, 0.065, 0xe6f8ff)
          }
        }
      }
    }
  } else if (kind === 'maple' || kind === 'oak') {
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
        const cap = j % 2 ? 0x2e694a : 0x3c7954
        if (detail < 2) {
          const right = point(a + step, r, h + 0.31)
          triangle(top, tip, right, foliage)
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

export function forest(b, trees, atlas = null) {
  const cells = new Map()
  const stands = []
  const scene = b.group
  const forms = new Map()
  const surface = new T.MeshLambertMaterial({ vertexColors: true })
  const needles = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: atlas,
    alphaTest: 0.34,
    alphaToCoverage: true,
  })
  // A low bough can swing between the follow camera and the player on a
  // tight bend. Thin only the foreground, accounting for zoom and slope.
  const focus = { value: new T.Vector3() }
  needles.onBeforeCompile = (shader) => {
    shader.uniforms.traveler = focus
    shader.vertexShader =
      'uniform vec3 traveler; varying float travelerDepth;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         travelerDepth = -(viewMatrix * vec4(traveler, 1.0)).z;`,
      )
    shader.fragmentShader =
      'varying float travelerDepth;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `float depth = vViewPosition.z;
         if (depth < travelerDepth) {
           vec2 offset = vec2(vViewPosition.x, (vViewPosition.y - depth * 0.13) * 0.55);
           float sight = smoothstep(0.95, 2.35, length(offset)) * smoothstep(1.0, 2.6, depth);
           diffuseColor.a *= mix(sight, 1.0, smoothstep(travelerDepth - 0.65, travelerDepth, depth));
         }
         #include <alphatest_fragment>`,
      )
  }
  const pose = new T.Object3D()
  const color = new T.Color()
  for (const tree of trees) {
    const { x, y, z, kind, width, scale } = tree
    const size = kind === 'spruce' ? tile / 2 : tile
    const i = floor(x / size),
      j = floor(z / size)
    const key = kind + ':' + i + ':' + j
    if (!cells.has(key)) cells.set(key, { x: (i + 0.5) * size, z: (j + 0.5) * size, kind, trees: [] })
    cells.get(key).trees.push(tree)
    b.block(x, z, width * 0.53, width * 0.53, y + 7 * scale, false, kind)
  }
  function plant(kind, group, x, z, geometry) {
    const mesh = new T.InstancedMesh(geometry, isConifer(kind) ? needles : surface, group.length)
    let low = Infinity, high = -Infinity, wide = 0
    group.forEach((tree, i) => {
      const { scale, width, angle, tint } = tree
      pose.position.set(tree.x - x, tree.y, tree.z - z)
      pose.scale.set(width, scale, width)
      pose.rotation.y = angle
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
      color.setRGB(0.69 + tint * 0.44, 0.77 + tint * 0.36, 0.77 + tint * 0.4)
      if (kind === 'maple') color.g *= 0.54 + tint * 0.82
      if (kind === 'larch') color.g *= 0.67 + tint * 0.67
      mesh.setColorAt(i, color)
      low = Math.min(low, tree.y - 1)
      high = Math.max(high, tree.y + 14 * scale)
      wide = Math.max(wide, Math.hypot(tree.x - x, tree.z - z) + 4 * width)
    })
    mesh.position.set(x, 0, z)
    settle(mesh)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, (low + high) / 2, 0), Math.hypot(wide, (high - low) / 2))
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  // Neighbouring stands of one species share a single draw call once they are
  // all far enough away for the simplest shape.
  const woods = new Map()
  for (const cell of cells.values()) {
    const { kind, x, z } = cell
    if (!forms.has(kind))
      forms.set(
        kind,
        [0, 1, 2].map((detail) => model(kind, detail)),
      )
    const models = forms.get(kind)
    const key = kind + ':' + floor(x / wood) + ':' + floor(z / wood)
    if (!woods.has(key))
      woods.set(key, { kind, x: (floor(x / wood) + 0.5) * wood, z: (floor(z / wood) + 0.5) * wood, trees: [], stands: [] })
    const group = woods.get(key)
    group.trees.push(...cell.trees)
    group.stands.push({ mesh: plant(kind, cell.trees, x, z, models[0]), models })
  }
  for (const group of woods.values()) {
    group.near = group.kind === 'spruce' ? 33 : 52
    group.middle = isConifer(group.kind) ? 93 : 142
    if (group.stands.length > 1) group.far = plant(group.kind, group.trees, group.x, group.z, forms.get(group.kind)[0])
  }
  return (time, player) => {
    focus.value.copy(player)
    focus.value.y += 1.2
    const range = 2.14 / scene.fog.density + tile
    for (const { x, z, far, stands, near, middle } of woods.values()) {
      const away = Math.hypot(Math.max(0, abs(player.x - x) - wood / 2), Math.max(0, abs(player.z - z) - wood / 2))
      const together = far && away > middle * quality.detail
      if (far) far.visible = together && away < range
      for (const { mesh, models } of stands) {
        const d = Math.hypot(player.x - mesh.position.x, player.z - mesh.position.z)
        mesh.visible = !together && d < range
        if (mesh.visible) mesh.geometry = models[d < near * quality.detail ? 2 : d < middle * quality.detail ? 1 : 0]
      }
    }
  }
}
