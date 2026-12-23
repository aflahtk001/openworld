import test from 'node:test'
import assert from 'node:assert/strict'
import { castles } from '../src/frontier.js'
import { growForest } from '../src/forest.js'
import { ground, region } from '../src/land.js'
import { waterLevel } from '../src/headwaters.js'
import { roadDistance } from '../src/terrain.js'

const trees = growForest()

test('every castle stands on level, dry ground in its own land', () => {
  for (const { name, x, z, level, radius } of castles) {
    assert.equal(region(x, z), name)
    for (let i = 0; i < 80; i++) {
      const r = (radius - 2) * Math.sqrt(i / 80), px = x + r * Math.cos(i * 2.4), pz = z + r * Math.sin(i * 2.4)
      assert.ok(Math.abs(ground(px, pz) - level) < 0.3, `${name} is uneven at ${px}, ${pz}`)
      assert.ok(ground(px, pz) > waterLevel(px, pz), name)
    }
    assert.ok(!trees.some((t) => Math.hypot(t.x - x, t.z - z) < radius), `trees inside ${name}`)
  }
})

test('a gentle path leads from the trail through every castle gate', () => {
  for (const { name, x, z, turn, radius, from } of castles) {
    const gate = [x + (radius + 2) * Math.sin(turn), z + (radius + 2) * Math.cos(turn)]
    assert.ok(roadDistance(x + radius * 0.68 * Math.sin(turn), z + radius * 0.68 * Math.cos(turn)) < 1.5, name)
    let last = ground(...from)
    const n = Math.ceil(Math.hypot(gate[0] - from[0], gate[1] - from[1]) * 2)
    for (let k = 1; k <= n; k++) {
      const h = ground(from[0] + ((gate[0] - from[0]) * k) / n, from[1] + ((gate[1] - from[1]) * k) / n)
      assert.ok(Math.abs(h - last) < 0.54, `${name} has a steep step`)
      last = h
    }
  }
})
