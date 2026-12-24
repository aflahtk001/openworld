import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
import * as T from 'three'
import { assemble, horizon } from '../src/batch.js'
import { governor, guess, pixelRatio, presets, quality, setLevel } from '../src/quality.js'
import { packHeights, unpackSource } from '../heights.js'
import { pageStore } from '../page.js'

const run = (watch, ms, pace, spent) => {
  let last = null
  for (let t = 0; t < ms; t += pace) last = watch.step(pace, spent) ?? last
  return last
}

test('a first guess suits the device', () => {
  assert.equal(guess({ memory: 2, cores: 8 }), 'low')
  assert.equal(guess({ memory: 8, cores: 8, software: true }), 'low')
  assert.equal(guess({ memory: 8, cores: 8, touch: true }), 'medium')
  assert.equal(guess({ memory: 8, cores: 12 }), 'high')
  assert.equal(guess({}), 'high')
})

test('slow devices step down, and the picture shrinks first when the graphics chip is behind', () => {
  assert.deepEqual(run(governor('high'), 4500, 40, 35), { level: 'medium', scale: 1 })
  assert.deepEqual(run(governor('high'), 4500, 40, 8), { level: 'high', scale: 0.85 })
  const watch = governor('high')
  run(watch, 120000, 90, 80)
  assert.equal(watch.level, 'low')
})

test('a smooth game is left alone, and only richer after a while', () => {
  assert.equal(run(governor('high'), 60000, 16.7, 6), null)
  assert.equal(run(governor('medium'), 10000, 16.7, 4), null)
  assert.deepEqual(run(governor('medium'), 30000, 16.7, 4), { level: 'high', scale: 0.85 })
  assert.equal(run(governor('medium'), 60000, 33.3, 4), null, 'a phone saving power at 30 a second')
})

test('a setting that proved too slow is not tried again at once', () => {
  const watch = governor('medium')
  run(watch, 20000, 16.7, 4)
  assert.equal(watch.level, 'high')
  run(watch, 5000, 40, 35)
  assert.equal(watch.level, 'medium')
  assert.equal(run(watch, 30000, 16.7, 4), null)
})

test('large screens stay within the pixel budget', () => {
  const ratio = pixelRatio(2, 3840, 2160, { ...presets.low, scale: 1 })
  assert.ok(ratio * ratio * 3840 * 2160 < 3840 * 2160 * 0.26)
  assert.equal(pixelRatio(1, 800, 600, { ...presets.high, scale: 1 }), 1)
})

test('welded pieces keep their place, colour and facing', () => {
  const solid = new T.MeshLambertMaterial()
  solid.userData.weld = true
  const at = (x, w) => new T.Matrix4().compose(new T.Vector3(x, 2, 3), new T.Quaternion().setFromEuler(new T.Euler(0, 0.6, 0)), new T.Vector3(w, 1, 1))
  const pieces = [
    { geometry: new T.BoxGeometry(), material: solid, matrices: [at(0, 1), at(4, 3)], colors: [0xff0000, 0x2b272b] },
    { geometry: new T.CylinderGeometry(), material: solid, matrices: [at(8, 1)], colors: [0x00ff00] },
  ]
  const [mesh, ...rest] = assemble(pieces, false)
  assert.equal(rest.length, 0)
  const { position, normal, color } = mesh.geometry.attributes
  const box = pieces[0].geometry.attributes
  const v = new T.Vector3(), n = new T.Vector3()
  for (let i = 0; i < 24; i++) {
    const k = 24 + i
    v.fromBufferAttribute(box.position, i).applyMatrix4(at(4, 3))
    assert.ok(v.distanceTo(new T.Vector3().fromBufferAttribute(position, k)) < 1e-5)
    n.fromBufferAttribute(box.normal, i).applyNormalMatrix(new T.Matrix3().getNormalMatrix(at(4, 3)))
    assert.ok(n.distanceTo(new T.Vector3().fromBufferAttribute(normal, k)) < 0.02)
  }
  const dark = new T.Color(0x2b272b)
  assert.ok(Math.abs(color.getX(24) - dark.r) < 1e-4 && Math.abs(color.getY(24) - dark.g) < 1e-4)
})

test('no piece is lost when scenery is split by area, and small ones hide first', () => {
  const material = new T.MeshLambertMaterial()
  const matrices = Array.from({ length: 400 }, (_, i) =>
    new T.Matrix4().makeScale(i % 2 ? 0.1 : 9, i % 2 ? 0.1 : 9, i % 2 ? 0.1 : 9).setPosition((i % 20) * 30, 0, (i / 20 | 0) * 30))
  const meshes = assemble([{ geometry: new T.BoxGeometry(), material, matrices, colors: matrices.map(() => 0xffffff) }], true)
  assert.equal(meshes.reduce((sum, m) => sum + m.count, 0), 400)
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0, 0.004)
  scene.add(...meshes)
  horizon(scene)(0, new T.Vector3(0, 0, 0))
  const seen = (reach) => meshes.filter((m) => m.visible && (m.userData.reach === Infinity) === reach).reduce((s, m) => s + m.count, 0)
  assert.ok(seen(true) > seen(false) * 4 && seen(false) > 0)
})

test('the packed land unpacks to the same heights', async () => {
  const stride = 40, heights = Float32Array.from({ length: stride * 30 }, (_, k) => 90 * Math.sin(k * 0.37) - 2 + (k % 7))
  const packed = packHeights(heights, stride)
  const source = unpackSource(stride).replace(/import packed.*\n/, `const packed = Uint8Array.from(atob('${packed.toString('base64')}'), (c) => c.charCodeAt(0))\n`)
  const { stored } = await import('data:text/javascript,' + encodeURIComponent(source))
  assert.equal(stored.length, heights.length)
  stored.forEach((h, k) => assert.ok(Math.abs(h - heights[k]) <= 1 / 256 + 1e-4))
})

test('the page is packed once and changes its mark when rebuilt', async () => {
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'page-')), 'index.html')
  await writeFile(file, '<p>one</p>'.repeat(500))
  const store = pageStore(file)
  const first = await store.get('gzip, deflate, br')
  assert.equal(first.encoding, 'br')
  assert.equal(brotliDecompressSync(first.body).toString(), '<p>one</p>'.repeat(500))
  assert.equal((await store.get('br')).body, first.body)
  assert.equal((await store.get('br;q=0, gzip')).encoding, 'gzip')
  assert.equal((await store.get('')).encoding, undefined)
  await writeFile(file, '<p>two</p>'.repeat(500))
  await utimes(file, new Date(), new Date(Date.now() + 5000))
  assert.notEqual((await store.get('br')).etag, first.etag)
})

test('changing the level changes every setting with it', () => {
  setLevel('low')
  assert.equal(quality.reach, presets.low.reach)
  setLevel('high')
  assert.equal(quality.every, 1)
})
