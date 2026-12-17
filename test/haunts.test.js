import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { generator } from '../src/north.js'
import { inCave, clearLine } from '../src/hollow.js'
import { hauntedVisit, haunting, spirits } from '../src/haunts.js'
import { strikePose } from '../src/ambush.js'

const entrance = { x: 0, z: 3.48 }
const dt = 1 / 50

test('cave visits mix walking and stationary ghosts and late spawns stay out of view', () => {
  const seen = new Set(),
    starts = new Set()
  const random = generator(2322)
  for (let visit = 0; visit < 25; visit++) {
    const patrol = haunting(random)
    for (const g of patrol.ghosts) {
      seen.add(g.type + '-' + g.state)
      assert.ok(inCave(g.x, g.z, 1))
      assert.ok(g.z < -10)
    }
    starts.add(patrol.ghosts[0].x)
    for (let i = 0; i < 250; i++) patrol.step(0.05, entrance, 0, true)
    assert.ok(patrol.ghosts.every((g) => inCave(g.x, g.z, 0.85)))
    assert.equal(patrol.active, null)
  }
  assert.equal(starts.size, 25)
  assert.equal(seen.size, 2 * Object.keys(spirits).length)
  const patrol = haunting(generator(1))
  const late = patrol.ghosts.find((g) => g.spawnAfter)
  const waiting = { x: late.x, z: late.z }
  for (let i = 0; i < 600; i++) patrol.step(0.05, waiting, 0, false)
  assert.equal(late.distance, Infinity)
  patrol.step(dt, entrance, 0, true)
  assert.ok(Number.isFinite(late.distance))
})

test('a motionless figure turns to the traveler, accelerates and attacks with its own face', () => {
  const hunt = hauntedVisit([], generator(1)),
    patrol = hunt.patrol
  const dummy = patrol.ghosts.find((g) => g.state === 'still')
  const walker = patrol.ghosts.find((g) => g.state === 'walk')
  const start = { ...dummy },
    cycle = walker.cycle
  for (let i = 0; i < 130; i++) hunt.step(dt, entrance, 0)
  assert.equal(dummy.x, start.x)
  assert.equal(dummy.z, start.z)
  assert.equal(dummy.yaw, start.yaw)
  assert.equal(dummy.cycle, 0)
  assert.ok(walker.cycle > cycle)
  const player = { x: dummy.x + 6, z: -18 }
  hunt.step(dt, player, -Math.PI / 2)
  assert.equal(dummy.state, 'wake')
  assert.ok(Math.abs(dummy.gaze) > 0)
  assert.equal(patrol.speaker, dummy)
  assert.ok(dummy.back < 0)
  let event,
    fastest = 0
  for (let i = 0; i < 130 && !event; i++) {
    event = hunt.step(dt, player, -Math.PI / 2)
    fastest = Math.max(fastest, dummy.speed)
  }
  assert.ok(fastest > 9.6)
  assert.equal(event, 'charge')
  assert.equal(hunt.scare.type, dummy.type)
  assert.equal(hunt.scare.attacker, dummy)
  assert.equal(patrol.speaker, null)
  assert.equal(hunt.watcherPhase, 'strike')
  const camera = new PerspectiveCamera(55, 1.8, 0.065, 100)
  const position = new Vector3()
  strikePose({ ...hunt.scare, age: 0.38 }, camera, position)
  assert.ok(Math.abs(position.x) < 0.15 && Math.abs(position.y) < 0.15 && position.z < -0.9)
  assert.ok(!patrol.ghosts.includes(dummy))
  for (let i = 0; i < 200; i++) assert.equal(hunt.step(dt, player, 0), undefined)
})

test('walls block detection and a running crawler follows a retreat around the corner', () => {
  const patrol = haunting(generator(12)),
    ghost = patrol.ghosts[0]
  patrol.ghosts.splice(1)
  Object.assign(ghost, { type: 'crawler', state: 'still', x: -22, z: -18, trigger: 10 })
  const beyond = { x: -28, z: -24 }
  assert.ok(!clearLine(ghost.x, ghost.z, beyond.x, beyond.z, 0.45))
  patrol.step(dt, beyond, 0, true)
  assert.equal(patrol.active, null)
  patrol.step(dt, { x: -28, z: -21 }, 0, true)
  assert.equal(patrol.active, ghost)
  let hit,
    muffled = false
  for (let frame = 0; frame < 200; frame++) {
    const player = { x: -28, z: Math.max(-35, -21 - 9.6 * frame * dt) }
    const result = patrol.step(dt, player, 0, true)
    assert.ok(inCave(ghost.x, ghost.z, 0.61))
    if (patrol.speaker?.occluded) muffled = true
    if (result === ghost) {
      assert.ok(clearLine(ghost.x, ghost.z, player.x, player.z, 0.3))
      hit = frame
      break
    }
  }
  assert.ok(muffled)
  assert.ok(hit)
})

test('the bell cancels an incoming attack and reserves the chase for the Watcher', () => {
  const hunt = hauntedVisit([], generator(1))
  const g = hunt.patrol.ghosts[0]
  const player = { x: g.x + 5, z: -18 }
  hunt.step(dt, player, 0)
  assert.ok(hunt.patrol.active)
  assert.ok(hunt.ring())
  assert.equal(hunt.patrol.active, null)
  assert.equal(hunt.patrol.speaker, null)
  assert.equal(hunt.patrol.ghosts.length, 0)
  for (let i = 0; i < 160; i++) assert.notEqual(hunt.step(dt, player, 0), 'charge')
  assert.equal(hunt.watcherPhase, 'chase')
})
