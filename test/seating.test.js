import { test } from 'node:test'
import assert from 'node:assert/strict'
import { destinations, doors, ground, region, bridgeRails } from '../src/land.js'
import { waterLevel } from '../src/headwaters.js'
import { benches, seats, nearbySeating } from '../src/seating.js'

function approach({ room, stand: { x, z } }) {
  return { room, x, z, y: room < 0 ? ground(x, z) : 0 }
}

test('every map destination has four distinct seats with a dry approach in that region', () => {
  for (const { name } of destinations) {
    const { places } = benches.get(name)
    assert.equal(places.length, 4, name)
    for (const seat of places) {
      const { x, y, z } = approach(seat)
      assert.equal(region(x, z), name)
      assert.ok(y >= waterLevel(x, z) && !bridgeRails(x, z, y), seat.id)
      assert.ok(Math.abs(y - seat.y) < 0.5, seat.id)
    }
  }
})

test('every social interior has shared seating, with the cave seats outside the entrance', () => {
  doors.forEach(({ style, name }, room) => {
    const places = [...seats.values()].filter(s => s.room === room)
    if (style === 'cave') assert.equal(places.length, 0)
    else assert.ok(places.length >= 4, name)
  })
})

test('each spot is reachable from its own standing position without overlapping another traveler', () => {
  for (const seat of seats.values()) {
    assert.equal(nearbySeating(approach(seat), []).seat, seat, seat.id)
    for (const other of seats.values()) {
      if (seat === other || seat.room !== other.room) continue
      assert.ok(Math.hypot(seat.x - other.x, seat.z - other.z) >= 1.2, seat.id)
    }
  }
})

test('friends arriving together fill the nearest row and released seats become available again', () => {
  const { places } = benches.get('King’s Landing')
  const player = approach(places[1])
  const group = []
  for (let i = 0; i < 4; i++) {
    const { seat, available } = nearbySeating(player, group)
    assert.equal(available, 4 - i)
    assert.ok(places.includes(seat))
    group.push({ seatId: seat.id })
  }
  assert.equal(new Set(group.map(p => p.seatId)).size, 4)
  assert.equal(nearbySeating(player, group).seat, undefined)
  const departed = group.shift()
  assert.equal(nearbySeating(player, group).seat.id, departed.seatId)
})

test('requests require a nearby seat in the same room while on foot', () => {
  const player = approach(benches.get('King’s Landing').places[1])
  for (const changes of [{ x: 0 }, { y: 42 }, { air: true }, { swimming: true }, { boatId: 0 }, { room: 1 }]) {
    assert.equal(nearbySeating({ ...player, ...changes }, []), null)
  }
})
