import assert from 'node:assert/strict'
import test from 'node:test'
import { basins, gridStep, lakeArrival, shapeBasins, waterLevel } from '../src/headwaters.js'

for (const b of basins) {
  test(`${b.name} (${b.x}) has continuous water from spring to every outlet`, () => {
    const wet = new Map()
    const key = (x, z) => `${x},${z}`
    let spring
    for (let x = b.x - b.radius; x <= b.x + b.radius; x += gridStep) {
      for (let z = b.z; z >= b.z - b.length - b.stream; z -= gridStep) {
        const level = waterLevel(x, z)
        if (level <= shapeBasins(x, z, 0)) continue
        assert.ok(Math.abs(x - b.x) < b.radius && z > b.z - b.length - b.stream, 'open side or rear bank')
        if (z === b.z) {
          assert.ok(
            b.outlets.some(([offset, width]) => Math.abs(x - b.x - offset) < width),
            'unintended spill',
          )
        }
        const point = { x, z, level }
        wet.set(key(x, z), point)
        if (!spring || level > spring.level) spring = point
      }
    }
    assert.ok(spring.level > b.level, 'spring must be higher than the lake')

    // Follow downhill or level edges of the same triangles as the terrain.
    const queue = [spring]
    const reached = new Set([key(spring.x, spring.z)])
    for (const point of queue) {
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, -1],
        [-1, 1],
      ]) {
        const id = key(point.x + dx * gridStep, point.z + dz * gridStep)
        const next = wet.get(id)
        if (next && next.level <= point.level && !reached.has(id)) {
          queue.push(next)
          reached.add(id)
        }
      }
    }
    for (const [offset, width] of b.outlets) {
      const x = b.x + offset
      assert.ok(reached.has(key(x, b.z)), 'disconnected outlet')
      assert.equal(shapeBasins(x - width, b.z, 0), b.level)
      assert.equal(shapeBasins(x + width, b.z, 0), b.level)
      assert.ok(shapeBasins(x, b.z + 4.5, 0) < 0, 'missing plunge pool')
    }
    const { x, z } = lakeArrival(b)
    assert.ok(shapeBasins(x, z, 0) >= waterLevel(x, z), 'arrival must be on dry land')
  })
}
