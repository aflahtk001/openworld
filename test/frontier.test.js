import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { bounds, valley } from '../src/bounds.js'
import { growForest, forest } from '../src/forest.js'
import { lodges, trails, trailheads } from '../src/frontier.js'
import { blocked, collisionMap, ground, indexWalls, region } from '../src/land.js'
import { roadDistance } from '../src/terrain.js'

const trees = growForest()
const builder = { group: new Scene() }
const walls = collisionMap(builder)
forest(builder, trees)
indexWalls(walls)

test('the world spans four valley areas, one of them northern forest', () => {
  const area = (box) => (box.east - box.west) * (box.south - box.north)
  assert.equal(area(bounds), area(valley) * 4)
  assert.ok(Math.abs(area({ ...bounds, south: valley.north }) / area(valley) - 1) < 0.01)
  assert.ok(trees.filter((t) => t.kind === 'spruce' && t.z < valley.north).length > 20000)
})

test('trunks use the same collision positions and leave the trail open', () => {
  for (const tree of trees) {
    const { x, y, z } = tree
    assert.ok(roadDistance(x, z) > 3.49)
    assert.ok(blocked(walls, x, y, z))
    assert.ok(!blocked(walls, x, y + 35, z))
  }
})

test('trailheads land on footpaths with room for the follow camera', () => {
  for (const { name, x, z } of trailheads) {
    assert.equal(region(x, z), name)
    assert.ok(roadDistance(x, z) < 0.1)
    for (let i = 0; i < 8; i++) assert.ok(!blocked(walls, x, ground(x, z + i), z + i, 0.55), name)
  }
  for (const { name, x, z } of lodges) assert.ok(!blocked(walls, x, ground(x, z + 4), z + 4), name)
})

test('new trails stay walkable across rivers and between trees', () => {
  for (const path of trails) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [c, d] = path[i]
      const n = Math.ceil(Math.hypot(c - a, d - b) * 2)
      for (let k = 0; k <= n; k++) {
        const x = a + ((c - a) * k) / n,
          z = b + ((d - b) * k) / n
        const h = ground(x, z)
        assert.ok(h > 0 && !blocked(walls, x, h, z), `blocked trail at ${x}, ${z}`)
      }
    }
  }
})
