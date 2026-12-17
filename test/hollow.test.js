import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { strikePose } from '../src/ambush.js'
import { stalkerTrail } from '../src/stalker.js'
import { doors } from '../src/land.js'
import { generator } from '../src/north.js'
import { caveMouth, trailheads } from '../src/frontier.js'
import { terrainHeight, roadDistance } from '../src/terrain.js'
import {
  bell,
  caveExit,
  caveFloor,
  caveLanding,
  encounter,
  inCave,
  passages,
  blindPassages,
  chambers,
  ceiling,
  clearance,
  clearLine,
  coverSites,
  outcrops,
} from '../src/hollow.js'

test('the snowy trail reaches the cave and its return point', () => {
  const door = doors.at(-1)
  const start = trailheads.find((p) => p.name === caveMouth.name)
  assert.equal(door.style, 'cave')
  assert.equal(door.z, caveMouth.z)
  for (let z = start.z; z >= door.z; z -= 0.25) {
    assert.ok(roadDistance(door.x, z) < 0.1)
    assert.ok(Math.abs(terrainHeight(door.x, z) - terrainHeight(door.x, z - 0.25)) < 0.2)
  }
  assert.equal(terrainHeight(door.x, door.z + 3.45), caveMouth.level)
})

test('all passage centres stay walkable and the bell has no straight route', () => {
  let length = 0
  for (const path of [...passages, ...blindPassages]) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1],
        [bx, bz] = path[i]
      const d = Math.hypot(bx - ax, bz - az)
      length += d
      for (let step = 0; step <= Math.ceil(d * 5); step++) {
        const t = step / Math.ceil(d * 5)
        const x = ax + t * (bx - ax),
          z = az + t * (bz - az)
        assert.ok(inCave(x, z, 1), `tunnel obstructed at ${x},${z}`)
        assert.ok(ceiling(x, z) - caveFloor(x, z) > 4)
        assert.ok(Math.abs(caveFloor(x, z) - caveFloor(x, z - 0.1)) < 0.04)
      }
    }
  }
  assert.ok(length > 1200)
  assert.ok(!clearLine(0, 3, 0, bell.z + 3))
  for (const [x, z] of chambers) {
    const p = caveLanding(x + 2.5, z)
    assert.ok(inCave(p.x, p.z))
  }
  assert.ok(!inCave(0, 9))
  assert.ok(!inCave(0, -182))
  assert.ok(!inCave(0, -30))
})

test('every blind tunnel ends in rock, but the Watcher can pursue around each bend', () => {
  for (const path of blindPassages) {
    const [x, z] = path.at(-1),
      [u, v] = path.at(-2)
    const length = Math.hypot(x - u, z - v)
    assert.ok(!inCave(x + (2 * (x - u)) / length, z + (2 * (z - v)) / length))
    const hunt = encounter([], generator(734 + x))
    hunt.ring()
    let event
    for (let i = 0; i < 1400; i++) {
      const lastX = hunt.watcherX,
        lastZ = hunt.watcherZ
      event = hunt.step(0.05, { x, z })
      assert.ok(clearance(hunt.watcherX, hunt.watcherZ) >= 0.65, 'never enter a wall')
      assert.ok(Math.hypot(lastX - hunt.watcherX, lastZ - hunt.watcherZ) < 0.34, 'no teleporting')
      if (event === 'caught') break
    }
    assert.equal(event, 'caught', `unreachable tunnel at ${x},${z}`)
  }
})

test('the Watcher can follow a sprinting player through multiple escape routes', () => {
  for (const side of [-1, 1]) {
    const route = [
      [0, -163],
      [0, -140],
      [side * 28, -140],
      [side * 28, -110],
      [0, -110],
      [0, -80],
      [-28, -80],
      [-28, -48],
      [-28, -18],
      [-11, -18],
      [0, -14],
      [0, 7],
    ]
    const player = { x: 0, z: -163 },
      // Cover both bell variations, with and without a close-up before the turn.
      hunt = encounter([], generator(side === 1 ? 781 : 1567)),
      events = []
    assert.equal(hunt.ring(), true)
    assert.equal(hunt.ring(), false)
    for (const [x, z] of route) {
      const dx = x - player.x,
        dz = z - player.z
      const n = Math.ceil((Math.hypot(dx, dz) * 30) / 9.6)
      // Allow time for the camera turn at the bell and hesitation at forks.
      const pause = n === 0 ? 90 : 15
      for (let i = 0; i < n + pause; i++) {
        if (i < n) {
          player.x += dx / n
          player.z += dz / n
        }
        assert.ok(inCave(player.x, player.z))
        const event = hunt.step(1 / 30, player)
        if (hunt.time < 2 && hunt.watcherPhase !== 'strike') assert.equal(hunt.watcherPhase, 'hidden')
        if (event === 'turn') assert.equal(hunt.watcherPhase, 'chase')
        if (event) events.push(event)
        if (event === 'escaped') break
      }
    }
    assert.deepEqual(
      events.filter((event) => event !== 'collapse'),
      side === 1 ? ['awaken', 'turn', 'escaped'] : ['turn', 'escaped'],
    )
    assert.ok(events.includes('collapse'))
  }
})

test('the Watcher catches a stationary player and a fresh visit is safe', () => {
  const hunt = encounter([], generator(238)),
    player = { x: 0, z: bell.z + 3 }
  hunt.ring()
  const sequence = []
  for (let i = 0; i < 200; i++) {
    const event = hunt.step(0.05, player)
    if (event) sequence.push(event)
    if (event === 'caught') break
  }
  assert.deepEqual(sequence, ['awaken', 'turn', 'seized', 'caught'])
  assert.ok(hunt.time > 3.6)
  assert.equal(encounter().awake, false)
})

function explore(hunt, route, speed = 4.85) {
  const events = []
  const dt = 1 / 30
  let time = 0
  const [x, z] = route[0]
  assert.equal(hunt.step(dt, { x, z }), undefined)
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1],
      [bx, bz] = route[i]
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (dt * speed))
    for (let j = 1; j <= steps; j++) {
      const x = ax + ((bx - ax) * j) / steps,
        z = az + ((bz - az) * j) / steps
      time += dt
      const event = hunt.step(dt, { x, z })
      if (!event || event === 'whisper') continue
      const spot = hunt.scare
      assert.equal(spot.kind, event)
      if (event === 'pounce') {
        assert.ok(inCave(spot.x, spot.z, 0.42))
        assert.ok(clearLine(x, z, spot.x, spot.z, 0.2))
      } else {
        assert.ok(inCave(spot.x, spot.z, 1.75))
        assert.ok(clearLine(x, z, spot.x, spot.z))
      }
      events.push({ event, time, x, z, spot })
    }
  }
  return events
}

test('repeated trips along the same path change both the ghost locations and timing', () => {
  const route = [
    [0, 3.48],
    [0, -14],
    [-11, -18],
    [-28, -18],
    [-28, -48],
    [-28, -80],
    [0, -80],
    [0, -110],
    [-28, -110],
    [-28, -140],
    [0, -140],
    [0, -163],
  ]
  const random = generator(9823)
  let previous = []
  const types = new Set(),
    flanks = new Set(),
    directions = new Set(),
    times = new Set(),
    opening = new Set()
  for (const speed of [4.85, 9.6]) {
    for (let run = 0; run < 30; run++) {
      const hunt = encounter(previous, random)
      const events = explore(hunt, route, speed)
      const jumps = events.filter(({ event }) => event === 'lunge' || event === 'rush' || event === 'pounce')
      assert.ok(jumps.length > 0)
      times.add(Math.round(jumps[0].time * 10))
      opening.add(Math.floor(jumps[0].x / 5))
      let last = -Infinity
      for (const { event, time, spot, x, z } of events) {
        types.add(event)
        if (event === 'pounce') flanks.add(spot.cover + spot.side)
        for (const p of previous) {
          assert.ok(Math.hypot(p.x - spot.x, p.z - spot.z) >= 8)
          assert.ok(Math.hypot(p.x - x, p.z - z) >= 7)
        }
        if (event === 'lunge' || event === 'rush') {
          directions.add(spot.fromAbove)
          assert.ok(spot.fromAbove ? spot.y > ceiling(spot.x, spot.z) : spot.y < caveFloor(spot.x, spot.z))
        }
        assert.ok(time - last >= 3)
        last = time
      }
      assert.equal(hunt.awake, false)
      previous = hunt.history
    }
  }
  assert.ok(times.size >= 12)
  assert.ok(opening.size >= 4)
  assert.deepEqual(types, new Set(['rush', 'lunge', 'chains', 'collapse', 'pounce']))
  assert.deepEqual(flanks, new Set(['rock1', 'rock-1', 'corner1', 'corner-1']))
  assert.deepEqual(directions, new Set([true, false]))
})

test('a dead end can be ambushed or stay quiet, and waiting there cannot reroll it', () => {
  const random = generator(1121)
  let quiet = 0,
    haunted = 0
  for (let i = 0; i < 40; i++) {
    const hunt = encounter([], random)
    const events = explore(hunt, [
      [-56, -27],
      [-71, -27],
    ])
    // A single attack might still be waiting when we stop moving.
    for (let j = 0; j < 50; j++) {
      const event = hunt.step(0.05, { x: -71, z: -27 })
      if (event) events.push({ event })
    }
    assert.ok(events.length <= 1)
    if (events.length) haunted++
    else quiet++
    for (let j = 0; j < 240; j++) assert.equal(hunt.step(0.05, { x: -71, z: -27 }), undefined)
    assert.equal(hunt.awake, false)
  }
  assert.ok(quiet > 0 && haunted > 0)
})

test('standing at the entrance never reveals the next ambush', () => {
  const hunt = encounter([], generator(557))
  for (let i = 0; i < 1200; i++) assert.equal(hunt.step(0.05, { x: 0, z: 3.48 }), undefined)
  assert.equal(hunt.watcherPhase, 'hidden')
  assert.equal(hunt.scare, null)
})

function stalkedWalk(seed = 41) {
  const hunt = encounter([], generator(seed))
  const player = { x: 0, z: 3.48 }
  while (player.z > -12 && !hunt.stalker) {
    player.z -= 0.2
    assert.equal(hunt.step(0.04, player, 0), undefined)
  }
  assert.ok(hunt.stalker)
  return { hunt, player }
}

test('the Watcher stays out of view until a look back in either direction', () => {
  for (const side of [-1, 1]) {
    const { hunt, player } = stalkedWalk()
    const ghost = hunt.stalker
    assert.ok(ghost.back > 5 && Math.abs(ghost.right) < 0.01)
    const start = ghost.z
    for (let i = 0; i < 12; i++) {
      player.z -= 0.24
      assert.equal(hunt.step(0.05, player, 0), undefined)
      assert.ok(ghost.z > player.z)
    }
    assert.ok(ghost.z < start && ghost.walked > 2.8)
    const gap = ghost.distance
    for (let i = 0; i < 30; i++) assert.equal(hunt.step(0.05, player), undefined)
    assert.ok(ghost.distance < gap)
    assert.equal(hunt.watcherPhase, 'hidden')
    assert.equal(hunt.step(0.05, player, (side * Math.PI) / 2), undefined)
    assert.ok(ghost.right * side > 1)
    assert.equal(hunt.step(0.05, player, side * Math.PI), 'behind')
    assert.equal(hunt.stalker, null)
    assert.equal(hunt.scare.z, ghost.z)
    assert.equal(hunt.watcherPhase, 'strike')
    for (let i = 0; i < 25; i++) assert.equal(hunt.step(0.05, player, 0), undefined)
    assert.equal(hunt.watcherPhase, 'hidden')
  }
})

test('a false alarm leaves an empty tunnel until the player faces front again', () => {
  for (const side of [-1, 1]) {
    const { hunt, player } = stalkedWalk(39)
    const turn = (angle) => hunt.step(0.05, player, angle * side)
    // A glance to the side and back isn't enough to spring the trap.
    assert.equal(turn(Math.PI / 2), undefined)
    assert.equal(turn(0), undefined)
    assert.ok(hunt.stalker)
    for (let i = 1; i <= 30; i++) assert.equal(turn((Math.PI * i) / 30), undefined)
    assert.equal(hunt.stalker, null)
    for (let i = 0; i < 240; i++) assert.equal(turn(Math.PI), undefined)
    assert.equal(hunt.scare, null)
    assert.equal(hunt.watcherPhase, 'hidden')
    assert.equal(turn(Math.PI / 2), undefined)
    // Both turning back and continuing the spin return to the same heading.
    assert.equal(turn(side === 1 ? 2 * Math.PI : 0), 'front')
    assert.equal(hunt.watcherPhase, 'strike')
    assert.ok(hunt.scare.z < player.z)
    assert.ok(clearLine(player.x, player.z, hunt.scare.x, hunt.scare.z))
    for (let i = 0; i < 25; i++) assert.equal(turn(0), undefined)
    assert.equal(hunt.watcherPhase, 'hidden')
  }
})

test('the front scare follows the original tunnel bearing and works on a snap turn', () => {
  const trail = stalkerTrail(() => true)
  for (let i = 0; i <= 32; i++) trail.record(i * 0.2, 0, i === 0 ? 0 : 0.2)
  assert.ok(trail.begin(6.4, 0, Math.PI / 2, () => 0.9))
  assert.equal(trail.advance(0.016, 6.4, 0, -Math.PI / 2, 0), undefined)
  assert.equal(trail.current, null)
  assert.ok(trail.active)
  assert.equal(trail.advance(0.016, 6.4, 0, 0, 0), undefined)
  assert.equal(trail.advance(0.016, 6.4, 0, Math.PI / 2, 0), 'returned')
})

test('looking behind while walking does not shift the forward trigger off the path', () => {
  const { hunt, player } = stalkedWalk(39)
  for (let i = 1; i <= 30; i++) {
    player.z -= 0.12
    assert.equal(hunt.step(0.04, player, (i * Math.PI) / 30), undefined)
  }
  assert.equal(hunt.stalker, null)
  assert.equal(hunt.step(0.04, player, Math.PI / 4), undefined)
  assert.equal(hunt.step(0.04, player, 0), 'front')
})

test('a pending front scare is abandoned after leaving the area or ringing the bell', () => {
  const { hunt, player } = stalkedWalk(39)
  assert.equal(hunt.step(0.05, player, Math.PI), undefined)
  assert.equal(hunt.stalker, null)
  hunt.ring()
  assert.equal(hunt.step(0.05, player, 0), undefined)
  assert.equal(hunt.scare, null)
  const trail = stalkerTrail(() => true)
  for (let i = 0; i <= 40; i++) trail.record(0, -i * 0.2, i === 0 ? 0 : 0.2)
  trail.begin(0, -8, 0, () => 0.8)
  assert.equal(trail.advance(0.05, 0, -8, Math.PI, 0), undefined)
  for (let i = 1; i <= 29; i++) {
    trail.record(0, -8 + i * 0.5, 0.5)
    assert.equal(trail.advance(0.05, 0, -8 + i * 0.5, Math.PI, 0.5), i === 29 ? 'lost' : undefined)
  }
})

test('a reversal at a walk or a sprint cannot carry the traveler through the hidden Watcher', () => {
  for (const speed of [4.85, 9.6]) {
    const { hunt, player } = stalkedWalk()
    let event
    for (let i = 0; i < 20 && !event; i++) {
      player.z += speed * 0.05
      event = hunt.step(0.05, player, Math.min(Math.PI, i * 0.17))
    }
    assert.equal(event, 'behind')
    assert.ok(hunt.scare.z > player.z)
  }
})

test('the stalker follows a bend and never jumps through intervening rock', () => {
  let open = true
  const trail = stalkerTrail(() => open)
  for (let i = 0; i <= 40; i++) trail.record(0, -i * 0.2, i === 0 ? 0 : 0.2)
  assert.ok(trail.begin(0, -8, 0, () => 0))
  for (let i = 1; i <= 8; i++) {
    trail.record(i * 0.2, -8, 0.2)
    assert.equal(trail.advance(0.04, i * 0.2, -8, Math.PI / 2, 0.2), undefined)
  }
  assert.equal(trail.current.x, 0)
  assert.ok(trail.current.z > -8)
  open = false
  assert.equal(trail.advance(0.05, 1.6, -8, Math.PI, 0), undefined)
  assert.equal(trail.current.occluded, true)
  open = true
  assert.equal(trail.advance(0.05, 1.6, -8, Math.PI, 0), 'spotted')
})

test('ignoring the sounds or ringing the bell ends the stalking encounter', () => {
  const { hunt, player } = stalkedWalk()
  for (let i = 0; i < 240; i++) assert.equal(hunt.step(0.05, player, 0), undefined)
  assert.equal(hunt.stalker, null)
  assert.equal(hunt.step(0.05, player, Math.PI), undefined)
  const next = stalkedWalk().hunt
  next.ring()
  assert.equal(next.stalker, null)
  assert.equal(next.awake, true)
})

test('the turn-around lunge rises over the player and reaches the lens', () => {
  const { hunt, player } = stalkedWalk()
  hunt.step(0.05, player, Math.PI)
  const camera = new PerspectiveCamera(55, 1.7, 0.065, 1300)
  camera.position.set(0, 2.84, player.z - 5.5)
  camera.lookAt(0, 1.96, player.z)
  camera.updateMatrixWorld()
  function frame(p) {
    const pos = new Vector3()
    const pose = strikePose({ ...hunt.scare, age: p * hunt.scare.duration }, camera, pos)
    return { ...pose, distance: pos.distanceTo(camera.position), ...pos.project(camera) }
  }
  const start = frame(0),
    leap = frame(0.2),
    impact = frame(0.48),
    exit = frame(1)
  assert.ok(start.distance > 9 && start.light === 0)
  assert.ok(leap.y > 0.2 && leap.distance < start.distance)
  assert.ok(impact.distance < 1.1 && Math.abs(impact.y) < 0.2 && impact.reach === 1)
  assert.ok(exit.y < -1 && exit.light === 0)
})

test('all rock and corner hiding places are screened from the approaching camera', () => {
  for (const rock of outcrops) {
    assert.ok(!inCave(rock.x, rock.z))
    assert.ok(inCave(rock.cx, rock.cz, 1.75))
  }
  for (const { x, z, dx, dz, hideX, hideZ } of coverSites) {
    assert.ok(inCave(hideX, hideZ, 0.42))
    assert.ok(!clearLine(x - 5.5 * dx, z - 5.5 * dz, hideX, hideZ, 0))
    assert.ok(clearLine(x, z, hideX, hideZ, 0.2))
  }
})

test('a side attack waits for the player to pass cover and cannot repeat on backtracking', () => {
  for (const cover of ['rock', 'corner']) {
    const site = coverSites.find((s) => s.cover === cover)
    const { x, z, dx, dz, hideX, hideZ } = site
    for (const reverseView of [false, true]) {
      const hunt = encounter([], () => 0.2)
      const yaw = Math.atan2(dx, -dz) + (reverseView ? Math.PI : 0)
      const walk = (t) => hunt.step(0.05, { x: x + t * dx, z: z + t * dz }, yaw)
      for (const t of [-1, -0.7, -0.4, -0.1]) assert.equal(walk(t), undefined)
      for (let i = 0; i < 100; i++) assert.equal(walk(-0.1), undefined)
      assert.equal(hunt.watcherPhase, 'hidden')
      assert.equal(walk(0.24), 'pounce')
      assert.equal(hunt.watcherPhase, 'strike')
      assert.equal(hunt.scare.cover, cover)
      assert.equal(hunt.scare.x, hideX)
      assert.equal(hunt.scare.z, hideZ)
      assert.equal(hunt.scare.side, Math.sign((hideX - x) * Math.cos(yaw) + (hideZ - z) * Math.sin(yaw)))
      for (let i = 0; i < 150; i++) assert.equal(walk(0.24), undefined)
      assert.equal(hunt.watcherPhase, 'hidden')
      assert.equal(walk(-0.1), undefined)
      assert.equal(walk(0.15), undefined)
    }
  }
})

test('the pounce starts at cover, sweeps in from each side and clears the view', () => {
  for (const side of [-1, 1])
    for (const aspect of [0.5, 2]) {
      const camera = new PerspectiveCamera(aspect < 1 ? 70 : 55, aspect, 0.065, 1300)
      camera.position.set(0, 2.84, 5.5)
      camera.lookAt(0, 1.96, 0)
      camera.updateMatrixWorld()
      const origin = new Vector3(3.4 * side, 1.72, -2)
      function at(p) {
        const pos = new Vector3()
        const pose = strikePose(
          { kind: 'pounce', cover: 'rock', age: p * 0.8, duration: 0.8, side, ...origin },
          camera,
          pos,
        )
        if (p === 0) assert.ok(origin.distanceTo(pos) < 1e-6)
        return { ...pose, ...pos.project(camera) }
      }
      const entry = at(0.29),
        impact = at(0.5),
        exit = at(1)
      assert.equal(at(0).light, 0)
      assert.ok(entry.x * side > 0.3 && entry.x * side < 1 && Math.abs(entry.y) < 1)
      assert.ok(entry.lean * side > 0)
      assert.ok(Math.abs(impact.x) < 0.2 && Math.abs(impact.y) < 0.2 && impact.reach === 1)
      assert.ok(exit.x * side > 1 && exit.light === 0)
    }
})

test('an armed ambush gives no warning, appears only for the strike and then disappears', () => {
  const hunt = encounter([], () => 0.5)
  const player = { x: -56, z: -27 }
  hunt.step(0.05, player)
  while (!hunt.history.length && player.x > -71) {
    player.x -= 0.2
    assert.equal(hunt.step(0.05, player), undefined)
  }
  assert.ok(hunt.history.length)
  for (let i = 0; i < 25; i++) {
    assert.equal(hunt.step(0.05, player), undefined)
    assert.equal(hunt.watcherPhase, 'hidden')
    assert.equal(hunt.scare, null)
  }
  for (let i = 0; i < 6 && !hunt.scare; i++) hunt.step(0.05, player)
  assert.equal(hunt.watcherPhase, 'strike')
  for (let i = 0; i < 20; i++) hunt.step(0.05, player)
  assert.equal(hunt.watcherPhase, 'hidden')
})

test('the head sweeps into view from either edge and reaches the lens even during a turn', () => {
  for (const [fov, aspect] of [
    [55, 2],
    [70, 0.5],
  ]) {
    for (const direction of [1, -1]) {
      const camera = new PerspectiveCamera(fov, aspect, 0.1, 300)
      camera.position.set(0, 2.7, 0)
      const scare = {
        kind: 'lunge',
        duration: 0.82,
        x: -3,
        y: direction * 9,
        z: -12,
        side: -1,
        fromAbove: direction > 0,
      }
      function at(p) {
        camera.rotation.set(-0.16, Math.PI * p, 0, 'YXZ')
        camera.updateMatrixWorld()
        const position = new Vector3()
        const pose = strikePose({ ...scare, age: p * scare.duration }, camera, position)
        const distance = position.distanceTo(camera.position)
        return { ...pose, distance, ...position.project(camera) }
      }
      const start = at(0),
        entry = at(0.26),
        impact = at(0.6),
        exit = at(1)
      assert.ok(start.y * direction > 1 && start.light === 0)
      assert.ok(entry.y * direction > 0.2 && Math.abs(entry.y) < 1 && Math.abs(entry.x) < 1)
      assert.ok(start.distance > entry.distance && entry.distance > impact.distance)
      assert.ok(Math.abs(impact.y) < 0.18 && Math.abs(impact.x) < 0.18 && impact.distance < 1.1)
      assert.ok(impact.light > 0 && impact.reach === 1)
      assert.ok(exit.y * direction > 1 && exit.light === 0)
    }
  }
})
