import * as T from 'three'
import { quality } from './quality.js'

// Small things are drawn only from as far away as they can be made out. Each
// size has its own grid, so near corners of the map stay in few batches.
const sizes = [
  { under: 0.3, reach: 75, cell: 48, layer: 1 },
  { under: 0.8, reach: 150, cell: 72, layer: 1 },
  { under: 2, reach: 300, cell: 120, layer: 2 },
  { under: Infinity, reach: Infinity, cell: 168, layer: 0 },
]
// Water mirrors layer 0 always, and the finer layers on stronger devices.
export const LAYERS = 3
export function seeAll(camera) {
  for (let i = 0; i < LAYERS; i++) camera.layers.enable(i)
  return camera
}

const twins = new Map()
/** The same surface for pieces whose place and colour are already baked in. */
function twin(material) {
  if (twins.has(material)) return twins.get(material)
  const { fit } = material.userData
  const copy = fit
    ? new T.MeshLambertMaterial({ map: material.map, normalMap: material.normalMap, normalScale: material.normalScale })
    : material.clone()
  copy.vertexColors = true
  copy.userData = {}
  twins.set(material, copy)
  return copy
}

const point = new T.Vector3(), tint = new T.Color()
const boundsOf = (geometry) => {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  return geometry
}
const scaleOf = (e) => [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])]

/** Roughly how large a piece looks; a long thin pole counts as small. */
function sizeOf({ x, y, z }, e) {
  const a = x * Math.hypot(e[0], e[1], e[2]), b = y * Math.hypot(e[4], e[5], e[6]), c = z * Math.hypot(e[8], e[9], e[10])
  const least = Math.min(a, b, c)
  return Math.sqrt(least === a ? b * c : least === b ? a * c : a * b)
}

function bake(parts, material) {
  const { fit } = material.userData
  const lit = Boolean(material.isMeshLambertMaterial), mapped = Boolean(material.map)
  let vertices = 0, corners = 0
  for (const { geometry, matrices } of parts) {
    vertices += geometry.attributes.position.count * matrices.length
    corners += (geometry.index?.count ?? geometry.attributes.position.count) * matrices.length
  }
  const position = new Float32Array(vertices * 3), color = new Uint16Array(vertices * 4)
  const normal = lit ? new Int8Array(vertices * 4) : null, uv = mapped ? new Float32Array(vertices * 2) : null
  const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(corners)
  let v = 0, c = 0
  for (const { geometry, matrices, colors } of parts) {
    const p = geometry.attributes.position.array, n = geometry.attributes.normal?.array, t = geometry.attributes.uv?.array
    const points = geometry.attributes.position.count, order = geometry.index?.array
    const count = order?.length ?? points
    matrices.forEach((matrix, k) => {
      const e = matrix.elements
      const size = scaleOf(e)
      tint.set(colors[k])
      const r = tint.r * 65535, g = tint.g * 65535, b = tint.b * 65535
      const first = v
      for (let i = 0; i < points; i++, v++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]
        position[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
        position[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
        position[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
        color[v * 4] = r; color[v * 4 + 1] = g; color[v * 4 + 2] = b; color[v * 4 + 3] = 65535
        const nx = n ? n[i * 3] : 0, ny = n ? n[i * 3 + 1] : 1, nz = n ? n[i * 3 + 2] : 0
        if (lit) {
          const a = nx / size[0] ** 2, d = ny / size[1] ** 2, f = nz / size[2] ** 2
          const px = e[0] * a + e[4] * d + e[8] * f, py = e[1] * a + e[5] * d + e[9] * f, pz = e[2] * a + e[6] * d + e[10] * f
          const k = 127 / (Math.sqrt(px * px + py * py + pz * pz) || 1)
          normal[v * 4] = Math.round(px * k); normal[v * 4 + 1] = Math.round(py * k); normal[v * 4 + 2] = Math.round(pz * k)
        }
        if (!mapped) continue
        let s = t ? t[i * 2] : 0, q = t ? t[i * 2 + 1] : 0
        if (fit) {
          // The same layout as the shader in stonework.js.
          const { tile, round } = fit
          const gx = x * size[0], gy = y * size[1], gz = z * size[2]
          if (round) {
            if (Math.abs(ny) > 0.97) { s = gx; q = gz }
            else {
              s *= Math.max(3, Math.floor((6.2832 * size[0]) / tile + 0.5)) * tile
              q = gy * (Math.abs(ny) > 0.2 ? 1.12 : 1)
            }
          } else {
            const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz)
            if (ay > 0.6 && ay > ax) { s = gx; q = gz }
            else if (ax > az) { s = gz; q = gy }
            else { s = gx; q = gy }
            s += e[12] + e[14]
          }
          s /= tile
          q = (q + e[13]) / tile
        }
        uv[v * 2] = s; uv[v * 2 + 1] = q
      }
      for (let i = 0; i < count; i++) index[c++] = first + (order ? order[i] : i)
    })
  }
  const merged = new T.BufferGeometry()
  merged.setAttribute('position', new T.BufferAttribute(position, 3))
  merged.setAttribute('color', new T.BufferAttribute(color, 4, true))
  if (lit) merged.setAttribute('normal', new T.BufferAttribute(normal, 4, true))
  if (mapped) merged.setAttribute('uv', new T.BufferAttribute(uv, 2))
  merged.setIndex(new T.BufferAttribute(index, 1))
  merged.computeBoundingSphere()
  return new T.Mesh(merged, twin(material))
}

function stamp({ geometry, matrices, colors }, material) {
  const mesh = new T.InstancedMesh(geometry, material, matrices.length)
  const middle = new T.Vector3()
  const { center, radius } = boundsOf(geometry).boundingSphere
  matrices.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, tint.set(colors[i]))
    middle.add(point.copy(center).applyMatrix4(matrix))
  })
  middle.divideScalar(matrices.length)
  let far = 0
  for (const matrix of matrices)
    far = Math.max(far, point.copy(center).applyMatrix4(matrix).distanceTo(middle) + radius * matrix.getMaxScaleOnAxis())
  mesh.boundingSphere = new T.Sphere(middle, far)
  return mesh
}

/**
 * Turn collected pieces into as few draw calls as possible. Many small batches
 * of one material are welded into one mesh; big repeats stay instanced, which
 * keeps them light in memory. `spread` splits a whole landscape into areas.
 */
export function assemble(batches, spread) {
  const cells = new Map()
  for (const { geometry, material, matrices, colors } of batches) {
    const box = boundsOf(geometry).boundingBox.getSize(new T.Vector3())
    matrices.forEach((matrix, i) => {
      const e = matrix.elements
      let size = 0
      if (spread) {
        const s = sizeOf(box, e)
        size = sizes.findIndex(({ under }) => s < under)
        // Lit windows and flames catch the eye from further off.
        if (material.isMeshBasicMaterial && size < 2) size++
      }
      const { cell } = sizes[size]
      const key = spread ? size + ':' + Math.round(e[12] / cell) + ':' + Math.round(e[14] / cell) + ':' + material.id : material.id
      if (!cells.has(key)) cells.set(key, { material, size, parts: new Map() })
      const { parts } = cells.get(key)
      if (!parts.has(geometry)) parts.set(geometry, { geometry, matrices: [], colors: [] })
      parts.get(geometry).matrices.push(matrix)
      parts.get(geometry).colors.push(colors[i])
    })
  }
  const meshes = []
  for (const { material, size, parts } of cells.values()) {
    const few = []
    const made = []
    for (const part of parts.values()) {
      const corners = part.geometry.index?.count ?? part.geometry.attributes.position.count
      if (material.userData.weld && corners * part.matrices.length < 9000) few.push(part)
      else made.push(stamp(part, material))
    }
    if (few.length === 1 && few[0].matrices.length > 1) made.push(stamp(few[0], material))
    else if (few.length) made.push(bake(few, material))
    for (const mesh of made) {
      if (spread) {
        mesh.userData.reach = sizes[size].reach
        mesh.layers.set(sizes[size].layer)
      }
      meshes.push(mesh)
    }
  }
  return meshes
}

const still = () => {}
/** For things that never move: place them once and leave them out of every frame. */
export function settle(mesh) {
  mesh.updateMatrix()
  mesh.updateMatrixWorld(true)
  mesh.matrixAutoUpdate = false
  mesh.updateMatrixWorld = still
}

/** Hides the batches of a finished landscape that are too far off to matter. */
export function horizon(scene) {
  scene.updateMatrixWorld(true)
  const areas = []
  scene.traverse((mesh) => {
    if (mesh.userData.reach === undefined) return
    const sphere = (mesh.boundingSphere ?? mesh.geometry.boundingSphere).clone().applyMatrix4(mesh.matrixWorld)
    settle(mesh)
    areas.push({ mesh, sphere, reach: mesh.userData.reach })
  })
  const last = new T.Vector3(Infinity, 0, 0)
  let seen = 0, wide = 0
  return (time, player) => {
    const fog = 2.4 / scene.fog.density
    if (last.distanceToSquared(player) < 4 && seen === quality.reach && Math.abs(wide - fog) < fog * 0.02) return
    last.copy(player)
    seen = quality.reach
    wide = fog
    for (const { mesh, sphere, reach } of areas)
      mesh.visible = sphere.center.distanceTo(player) - sphere.radius < Math.min(fog, reach * seen)
  }
}
