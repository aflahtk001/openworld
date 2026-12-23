import assert from 'node:assert/strict'
import test from 'node:test'
import { FEET, GALLOP, LEGS, TROT, steer, stride } from '../src/horseGait.js'

test('hooves stay planted while they carry the horse', () => {
  for (const speed of [1.2, 1.7, 3.1, 4.5, 7.2, 12]) {
    const N = 240
    for (const name of FEET) {
      const L = LEGS[name[0]], miss = [], heel = [L.joints[3][0], L.joints[3][1] - L.toe[1]]
      for (let i = 0; i < N; i++) {
        const P = stride(speed, i / N), leg = P.legs[name]
        for (const v of [leg.upper, leg.mid, leg.low, leg.foot]) assert.ok(Number.isFinite(v))
        // The toe the bent leg really reaches, from its fetlock.
        const y = leg.fetlock[0] - (heel[0] * Math.cos(leg.foot) - heel[1] * Math.sin(leg.foot))
        const z = leg.fetlock[1] - (heel[0] * Math.sin(leg.foot) + heel[1] * Math.cos(leg.foot))
        miss.push(Math.hypot(y - leg.toe[0], z - leg.toe[1]) * (P.down[name] ? 1 : 0))
      }
      assert.ok(Math.max(...miss) < 0.07, `${name} at ${speed} misses by ${Math.max(...miss)}`)
    }
  }
})

test('legs swing without snapping', () => {
  for (const speed of [1.7, 4.5, 12]) for (const name of FEET) for (const joint of ['upper', 'mid', 'low', 'foot']) {
    let last = stride(speed, 0).legs[name][joint]
    for (let i = 1; i <= 200; i++) {
      const now = stride(speed, i / 200).legs[name][joint]
      assert.ok(Math.abs(now - last) < 0.3, `${name} ${joint} at ${speed} jumps ${(now - last).toFixed(2)} at ${i}`)
      last = now
    }
  }
})

test('a horse gathers speed, pulls up and turns wider at a gallop', () => {
  const run = (state, seconds, order) => {
    for (let i = 0; i < seconds * 60; i++) state = steer(state, 1 / 60, order)
    return state
  }
  let horse = run({ speed: 0, rotY: 0 }, 1, { want: GALLOP, heading: 0 })
  assert.ok(horse.speed > 2 && horse.speed < 6)
  horse = run(horse, 4, { want: GALLOP, heading: 0 })
  assert.ok(Math.abs(horse.speed - GALLOP) < 0.1)
  assert.ok(run(horse, 2, { want: 0 }).speed < 0.05)
  const quick = steer({ speed: TROT, rotY: 0 }, 1 / 60, { want: TROT, heading: 2 })
  const wide = steer({ speed: GALLOP, rotY: 0 }, 1 / 60, { want: GALLOP, heading: 2 })
  assert.ok(quick.turn > wide.turn && wide.turn > 0)
  // It turns the short way round and settles on the heading.
  const settled = run({ speed: TROT, rotY: 3 }, 3, { want: TROT, heading: -3 })
  assert.ok(Math.abs(Math.sin((settled.rotY + 3) / 2)) < 0.02)
})
