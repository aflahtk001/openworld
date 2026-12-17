import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { bounds, valley } from '../src/bounds.js'
import { growForest, forest } from '../src/forest.js'
import { coniferModel } from '../src/conifers.js'
import { lodges, trails, trailheads, shelter } from '../src/frontier.js'
import { blocked, collisionMap, ground, indexWalls, region } from '../src/land.js'
import { roadDistance, terrainHeight } from '../src/terrain.js'
import { snowWoods, trailSetback, woodland } from '../src/north.js'

const trees = growForest()
const builder = { group: new Scene() }
const walls = collisionMap(builder)
forest(builder, trees)
indexWalls(walls)

test('the north still spans one of four valley-sized areas', () => {
  const area = (box) => (box.east - box.west) * (box.south - box.north)
  assert.equal(area(bounds), area(valley) * 4)
  assert.ok(Math.abs(area({ ...bounds, south: valley.north }) / area(valley) - 1) < 0.01)
})

test('the same mixed groves, open plain and high pass appear for every player', () => {
  const north = trees.filter((t) => t.z < valley.north)
  assert.deepEqual(
    north,
    growForest().filter((t) => t.z < valley.north),
  )
  for (const kind of ['spruce', 'birch', 'larch', 'pine']) {
    assert.ok(north.filter((t) => t.kind === kind).length > north.length * 0.1, kind)
  }
  const grove = north.filter((t) => Math.hypot(t.x - 174, t.z + 370) < 34)
  assert.ok(grove.length > 90 && new Set(grove.map((t) => t.kind)).size >= 3)
  assert.ok(!north.some((t) => Math.hypot(t.x + 124, t.z + 424) < 35))
  for (let x = -150; x <= -100; x += 3)
    for (let z = -449; z <= -399; z += 3) {
      assert.ok(Math.abs(terrainHeight(x, z) - 5) < 1, 'Silver Plain must stay level')
    }
  assert.ok(terrainHeight(303, -522) > 35)
  const pass = trailheads.find((place) => place.name === 'Larch Pass')
  const height = terrainHeight(pass.x, pass.z)
  assert.ok(height > 36)
  for (let d = 1; d <= 45; d++) {
    const ahead = terrainHeight(pass.x + d * Math.sin(pass.heading), pass.z - d * Math.cos(pass.heading))
    assert.ok(ahead <= height + 0.5, 'The trail has to end above the valley')
  }
  assert.ok(terrainHeight(287, -563) > 65)
})

test('snowbanks stay below the entire floor of the glass shelter', () => {
  for (let dx = -9; dx <= 9; dx += 0.5)
    for (let dz = -5.3; dz <= 6.7; dz += 0.5)
      assert.ok(terrainHeight(shelter.x + dx, shelter.z + dz) <= shelter.level + 0.02)
})

test('snow woods have dense evergreen stands and narrow, clear trails', () => {
  for (const [x, z, w, d] of snowWoods) {
    const grove = trees.filter((t) => ((t.x - x) / w) ** 2 + ((t.z - z) / d) ** 2 < 1)
    const evergreen = grove.filter((t) => t.kind === 'pine' || t.kind === 'spruce')
    assert.ok(evergreen.length > Math.PI * w * d * 0.05)
    const verge = evergreen.filter((t) => roadDistance(t.x, t.z) < 3.5)
    assert.ok(verge.length > 25)
    for (const t of verge) assert.ok(roadDistance(t.x, t.z) - t.width * 2.85 >= 1)
  }
})

test('winter crowns stay full height and use fewer triangles in the distance', () => {
  for (const kind of ['spruce', 'pine', 'larch']) {
    const models = [0, 1, 2].map((level) => coniferModel(kind, level))
    const heights = models.map((geo) => {
      geo.computeBoundingBox()
      assert.ok(geo.attributes.uv.array.every((u) => u >= 0 && u <= 1))
      assert.ok(geo.attributes.normal.array.every(Number.isFinite))
      return geo.boundingBox.max.y
    })
    assert.ok(Math.min(...heights) > 10 && Math.max(...heights) - Math.min(...heights) < 1.8)
    assert.ok(models[0].index.count < models[1].index.count && models[1].index.count < models[2].index.count)
  }
})

test('trunks use the same collision positions and leave the trail open', () => {
  for (const tree of trees) {
    const { x, y, z } = tree
    assert.ok(roadDistance(x, z) >= trailSetback(x, z))
    assert.ok(blocked(walls, x, y, z))
    assert.ok(!blocked(walls, x, y + 35, z))
  }
})

test('trailheads land on footpaths with room for the follow camera', () => {
  for (const { name, x, z, heading = 0 } of trailheads) {
    assert.equal(region(x, z), name)
    assert.ok(roadDistance(x, z) < 0.1)
    for (let i = 0; i < 8; i++) {
      const px = x - i * Math.sin(heading),
        pz = z + i * Math.cos(heading)
      assert.ok(!blocked(walls, px, ground(px, pz), pz, 0.55), name)
    }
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
        if (z < valley.north && k < n) {
          if (woodland(x, z) > 0.5)
            assert.ok(!blocked(walls, x, h, z, 1.1), 'room on both sides of the narrow path')
          const next = ground(x + (c - a) / n, z + (d - b) / n)
          assert.ok(Math.abs(next - h) < 0.54, `steep step at ${x}, ${z}`)
        }
      }
    }
  }
})
