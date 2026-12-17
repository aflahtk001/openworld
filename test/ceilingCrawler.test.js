import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Quaternion, Vector3 } from 'three'
import { caveGrip } from '../src/caveGrip.js'
import { hauntedVisit, haunting } from '../src/haunts.js'
import { caveFloor, ceiling, clearLine, inCave } from '../src/hollow.js'
import { generator } from '../src/north.js'

test('climbing is rolled per visit, and ordinary ground crawlers still appear', () => {
  const random = generator(887)
  const tactics = new Set()
  for (let i = 0; i < 30; i++) {
    for (const g of haunting(random).ghosts) {
      if (g.type === 'crawler') tactics.add(Boolean(g.climber))
      else assert.ok(!g.climber)
    }
  }
  assert.equal(tactics.size, 2)
})

test('claw contacts follow the mesh on both walls and on the inverted ceiling', () => {
  const grip = caveGrip(new BoxGeometry(2, 2, 4))
  for (const roll of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll)
    const y = grip(new Vector3(), rotation, 0.4, 0.6)
    assert.ok(Math.abs(y + 1) < 1e-6)
  }
})

for (const speed of [0, 4.85, 9.6]) {
  test('crawler climbs, trails overhead and drops ahead at ' + speed + ' m/s', () => {
    const hunt = hauntedVisit([], generator(2))
    const g = hunt.patrol.ghosts[1]
    assert.equal(g.type, 'crawler')
    assert.equal(g.climber, true)
    const dt = speed === 9.6 ? 0.05 : 0.016
    const states = new Set()
    let vertical = false,
      inverted = false,
      overhead = 0,
      landed = false,
      hit = false
    let previous = g.state
    for (let elapsed = 0; elapsed < 14; elapsed += dt) {
      const distance = speed * elapsed
      const player = {
        x: 12 + Math.min(distance, 16) + Math.max(0, distance - 46),
        z: -18 - Math.min(30, Math.max(0, distance - 16)),
      }
      const yaw = distance < 16 || distance >= 46 ? Math.PI / 2 : 0
      const event = hunt.step(dt, player, yaw)
      states.add(g.state)
      assert.ok(inCave(g.x, g.z, 0))
      if (g.surface) {
        const { pitch, roll, y } = g.surface
        assert.ok(y > caveFloor(g.x, g.z) && y < ceiling(g.x, g.z))
        if (g.state === 'climb' && Math.abs(pitch + Math.PI / 2) < 0.12) vertical = true
        if (g.state === 'ceiling') {
          assert.equal(hunt.patrol.speaker, g)
          assert.ok(g.above > 0)
          if (Math.cos(roll) < -0.45) inverted = true
          if (g.distance < 4) overhead += dt
        }
        if (g.state === 'drop') {
          const { from, dest } = g.climb.flight
          assert.ok(clearLine(from.x, from.z, dest.x, dest.z, 0.8))
        }
      }
      if (g.state === 'land' && previous !== 'land') {
        const ahead = (g.x - player.x) * Math.sin(yaw) - (g.z - player.z) * Math.cos(yaw)
        assert.ok(ahead > 0, 'landed in front of the camera direction')
        assert.equal(g.above, 0)
        assert.ok(clearLine(g.x, g.z, player.x, player.z))
        landed = true
      }
      previous = g.state
      if (event) {
        assert.equal(event, 'charge')
        assert.equal(hunt.scare.attacker, g)
        assert.ok(landed)
        hit = true
        break
      }
    }
    assert.deepEqual([...states], ['climb', 'ceiling', 'drop', 'land', 'run'])
    assert.ok(vertical && inverted && hit)
    assert.ok(overhead > 1.35)
  })
}

test('ringing the bell while the crawler is above clears the ambush and sound', () => {
  const hunt = hauntedVisit([], generator(3))
  for (let i = 0; i < 55; i++) hunt.step(0.05, { x: 12, z: -18 }, Math.PI / 2)
  assert.equal(hunt.patrol.active.state, 'ceiling')
  assert.ok(hunt.ring())
  assert.equal(hunt.patrol.speaker, null)
  assert.equal(hunt.patrol.active, null)
  assert.equal(hunt.patrol.ghosts.length, 0)
})
