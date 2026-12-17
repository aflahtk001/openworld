import { Ray, Vector3 } from 'three'

// Index the triangles actually used for the vault and the recessed walls.
// Each hand or foot only tests rock in the cells along its short reach.
export function caveGrip(geometry) {
  const positions = geometry.attributes.position,
    indices = geometry.index.array
  const buckets = new Map()
  const cell = (n) => Math.floor(n / 2)
  const key = (i, j) => i + 256 * j
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    hit = new Vector3()
  const ray = new Ray()
  function load(i) {
    a.fromBufferAttribute(positions, indices[i])
    b.fromBufferAttribute(positions, indices[i + 1])
    c.fromBufferAttribute(positions, indices[i + 2])
  }
  for (let i = 0; i < indices.length; i += 3) {
    load(i)
    for (let j = cell(Math.min(a.z, b.z, c.z)); j <= cell(Math.max(a.z, b.z, c.z)); j++)
      for (let k = cell(Math.min(a.x, b.x, c.x)); k <= cell(Math.max(a.x, b.x, c.x)); k++) {
        const id = key(k, j)
        if (!buckets.has(id)) buckets.set(id, [])
        buckets.get(id).push(i)
      }
  }
  return function contact(origin, rotation, x, z) {
    ray.origin.set(x, 0.24, z).applyQuaternion(rotation).add(origin)
    ray.direction.set(0, -1, 0).applyQuaternion(rotation)
    const ox = ray.origin.x,
      oz = ray.origin.z,
      ex = ox + ray.direction.x * 2,
      ez = oz + ray.direction.z * 2
    let nearest = 2
    for (let j = cell(Math.min(oz, ez)); j <= cell(Math.max(oz, ez)); j++)
      for (let k = cell(Math.min(ox, ex)); k <= cell(Math.max(ox, ex)); k++) {
        const batch = buckets.get(key(k, j))
        if (!batch) continue
        for (const index of batch) {
          load(index)
          if (ray.intersectTriangle(a, b, c, false, hit))
            nearest = Math.min(nearest, ray.origin.distanceTo(hit))
        }
      }
    return nearest < 2 ? 0.24 - nearest : -0.87
  }
}
