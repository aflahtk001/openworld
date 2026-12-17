import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  burstLifetime, finaleBursts, finaleStart, findPlaces, istInput, launchTime, lifetimeMs, readFinaleCount, skyMessage,
} from '../src/fuses.js'
import { fireworkRegistry } from '../src/fireworkRegistry.js'
import { ground, home } from '../src/land.js'

test('IST crosses midnight independent of the device timezone', () => {
  const now = Date.UTC(2026, 11, 31, 18, 29, 59)
  assert.equal(istInput(now + 2000), '2027-01-01T00:00:01')
  assert.equal(launchTime('ist', '2027-01-01T00:00:01', now), now + 2000)
  assert.equal(launchTime('ist', '2027-01-01T00:00', now), now + 1000)
  assert.throws(() => launchTime('ist', istInput(now), now))
  assert.throws(() => launchTime('ist', '', now))
})

test('manual waits indefinitely and countdown uses wall time', () => {
  assert.equal(launchTime('manual', '', 100), Infinity)
  assert.equal(launchTime('delay', '5', 100), 5100)
  assert.throws(() => launchTime('delay', '-1', 100))
})

test('placement reserves separate ground for each batch and rejects partial placement', () => {
  const player = { x: 0, z: 0 }
  const site = { yaw: 0, land: (x, z) => (z < -2 ? 1 : undefined) }
  const first = findPlaces(player, site, 8, [])
  const second = findPlaces(player, site, 8, first)
  assert.equal(new Set([...first, ...second].map((p) => [p.x, p.z].join())).size, 16)
  assert.throws(() => findPlaces(player, { yaw: 0, land: () => undefined }, 2, []))
})

const host = { id: 'host', room: -1, x: 0, y: 1, z: 0 }
const guest = { ...host, id: 'guest' }
const display = {
  action: 'place',
  name: 'AFLAH',
  ink: 'rainbow',
  spots: [{ x: 0, y: 1, z: -2 }],
  yaw: 0,
  mode: 'delay',
  value: 3,
}

test('a full batch fits on the starting bridge and all positions pass the server range checks', () => {
  const player = { ...host, ...home, y: ground(home.x, home.z) }
  const land = (x, z) => Math.abs(ground(x, z) - player.y) < 1.3 ? ground(x, z) : undefined
  for (let count = 1; count <= 10; count++) {
    const spots = findPlaces(player, { yaw: 0, land }, count, [])
    assert.equal(spots.length, count)
    for (const [i, p] of spots.entries()) {
      assert.ok(spots.slice(0, i).every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= 0.55))
    }
    const { batch } = fireworkRegistry().change(player, { ...display, spots }, 0)
    assert.deepEqual(batch.spots, spots)
  }
})

test('both client and server reject rocket counts outside 1–10', () => {
  for (const count of [0, 11, 20]) {
    assert.throws(() => findPlaces(host, { yaw: 0, land: () => 1 }, count, []), /1 and 10/)
    const spots = Array(count).fill(display.spots[0])
    assert.throws(() => fireworkRegistry().change(host, { ...display, spots }, 0), /1 and 10/)
  }
})

test('the finale accepts 1–100 independently of the number of rockets', () => {
  for (const [rockets, finaleCount] of [[10, 1], [1, 100], [10, 100]]) {
    const spots = findPlaces(host, { yaw: 0, land: () => 1 }, rockets, [])
    const { batch } = fireworkRegistry().change(host, { ...display, spots, finaleCount }, 0)
    assert.equal(batch.spots.length, rockets)
    assert.equal(batch.finaleCount, finaleCount)
  }
  for (const finaleCount of [-1, 0, 1.5, 101, '10', null, NaN]) {
    assert.throws(() => readFinaleCount(true, finaleCount), /1 and 100/)
    assert.throws(() => fireworkRegistry().change(host, { ...display, finaleCount }, 0), /1 and 100/)
  }
})

test('every total plays in waves of three or four without overlapping the previous trails', () => {
  for (let count = 1; count <= 100; count++) {
    const bursts = finaleBursts(123456789, count, count)
    assert.equal(bursts.length, count)
    const sizes = []
    let previousEnd = 0
    for (const { delay } of bursts) {
      if (delay >= previousEnd) sizes.push(0)
      sizes[sizes.length - 1]++
      previousEnd = delay + burstLifetime
    }
    if (count < 3) assert.deepEqual(sizes, [count])
    else if (count === 5) assert.deepEqual(sizes, [3, 2])
    else assert.ok(sizes.every((n) => n === 3 || n === 4))
    const remaining = lifetimeMs(count) / 1000 - finaleStart - previousEnd
    assert.ok(remaining > 0 && remaining < 1)
  }
})

test('multiline text is normalized and preserved in join snapshots', () => {
  const name = '  Good night\r\nSakura Bay\n\n✨  '
  const registry = fireworkRegistry()
  const { batch } = registry.change(host, { ...display, name }, 0)
  assert.equal(batch.name, 'Good night\nSakura Bay\n\n✨')
  assert.equal(registry.snapshot(1000)[0].name, batch.name)
  assert.equal(skyMessage('🌙'.repeat(24)), '🌙'.repeat(24))
  for (const invalid of ['  \n ', 'a\nb\nc\nd\ne', 'a'.repeat(25), 'a\tb', 'a\u0000b'])
    assert.throws(() => registry.change(host, { ...display, name: invalid }, 0))
})

test('the random finale starts after the text, stays synchronized, and varies across launches', () => {
  const registry = fireworkRegistry()
  const { batch } = registry.change(host, { ...display, finaleCount: 100 }, 0)
  assert.equal(batch.finale, true)
  const [late] = registry.snapshot(batch.at + 65000)
  const sequence = (b) => finaleBursts(b.at, b.id, b.finaleCount)
  const bursts = sequence(batch)
  assert.equal(bursts.length, 100)
  assert.deepEqual(bursts, sequence(late))
  assert.notDeepEqual(bursts, sequence({ ...batch, at: batch.at + 100 }))
  assert.deepEqual(registry.snapshot(batch.at + lifetimeMs(100)), [])
  for (const [i, burst] of bursts.entries()) {
    assert.ok(burst.delay >= 0 && (!i || burst.delay > bursts[i - 1].delay))
    assert.ok((finaleStart + burst.delay + burstLifetime) * 1000 < lifetimeMs(100))
    assert.ok(burst.depth > 0 && Math.abs(burst.x) <= 1 && Math.abs(burst.y) <= 1)
  }
})

test('disabling the finale frees the batch when the message finishes', () => {
  const registry = fireworkRegistry()
  const { batch } = registry.change(host, { ...display, finale: false, finaleCount: 100, mode: 'manual' }, 0)
  registry.change(host, { action: 'light', id: batch.id }, 300)
  assert.equal(batch.finale, false)
  assert.equal(batch.finaleCount, 0)
  assert.ok(lifetimeMs(0) < lifetimeMs(1))
  assert.deepEqual(registry.snapshot(batch.at + lifetimeMs(0)), [])
})

test('late joins receive original launch time and expired displays are removed', () => {
  const registry = fireworkRegistry()
  const { batch } = registry.change(host, display, 1000)
  assert.equal(batch.at, 4000)
  assert.deepEqual(registry.leave(host.id), [])
  assert.deepEqual(registry.snapshot(6000), [batch])
  assert.equal(batch.finaleCount, 6)
  assert.deepEqual(registry.snapshot(4000 + lifetimeMs(batch.finaleCount)), [])
})

test('manual light has a shared lead time and only the owner can light or cancel', () => {
  const registry = fireworkRegistry()
  const { batch } = registry.change(host, { ...display, mode: 'manual' }, 1000)
  const { id } = batch
  assert.equal(batch.at, null)
  for (const action of ['cancel', 'light']) assert.throws(() => registry.change(guest, { action, id }, 2000))
  assert.equal(registry.change(host, { action: 'light', id }, 2000).batch.at, 2750)
  assert.throws(() => registry.change(host, { action: 'cancel', id }, 2751))
  const pending = registry.change(host, display, 3000).batch
  assert.deepEqual(registry.change(host, { action: 'cancel', id: pending.id }, 3100), { removed: pending.id })
  assert.deepEqual(registry.snapshot(3100), [batch])
})

test('server keeps absolute IST timestamps and rejects malformed or distant placements', () => {
  const registry = fireworkRegistry()
  const at = Date.parse('2027-01-01T00:00:00+05:30')
  assert.equal(registry.change(host, { ...display, mode: 'ist', value: at }, at - 2000).batch.at, at)
  for (const fields of [
    { name: '' },
    { ink: 'bad' },
    { spots: [{ x: 90, y: 1, z: 0 }] },
    { value: 0 },
    { mode: 'ist', value: at - 1 },
  ])
    assert.throws(() => registry.change(host, { ...display, ...fields }, at))
})
