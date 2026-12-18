import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BODIES, DEFAULT_AVATAR, EYE_COLORS, FACE_SHAPES, avatarKey, avatarFromTint, defaultAvatar, randomAvatar, sanitizeAvatar } from '../src/avatar.js'

test('missing or broken avatars fall back to the default outfit', () => {
  for (const raw of [null, undefined, 'x', 5, [], {}]) assert.deepEqual(sanitizeAvatar(raw), { ...DEFAULT_AVATAR })
})

test('every field is checked and unknown values are replaced', () => {
  const a = sanitizeAvatar({
    v: 2,
    body: 'female',
    face: 'toString',
    eyes: '__proto__',
    beard: 'full',
    skin: 'toString',
    hair: 'mohawk',
    hairColor: 'red',
    hat: 'crown',
    topColor: '#ABCDEF',
    cloak: 'long',
    emblem: '<script>',
    extra: 'dropped',
  })
  assert.equal(a.body, 'female')
  assert.equal(a.face, 'natural')
  assert.equal(a.eyes, 'brown')
  assert.equal(a.beard, 'none')
  assert.equal(a.skin, defaultAvatar('female').skin)
  assert.equal(a.hair, 'long')
  assert.equal(a.hairColor, defaultAvatar('female').hairColor)
  assert.equal(a.hat, 'none')
  assert.equal(a.topColor, '#abcdef')
  assert.equal(a.cloak, 'long')
  assert.equal(a.emblem, 'star')
  assert.equal('extra' in a, false)
})

test('older saves get face defaults without losing their wardrobe', () => {
  for (const body of BODIES) {
    const legacy = { v: 2, body, hair: 'braid', hat: 'straw', topColor: '#408034', scarf: 'none' }
    assert.deepEqual(sanitizeAvatar(legacy), { ...defaultAvatar(body), ...legacy, eyes: 'brown', face: 'natural' })
  }
})

test('all face shapes and eye colors survive multiplayer serialization with distinct avatar keys', () => {
  const keys = new Set()
  for (const body of BODIES) {
    for (const face of FACE_SHAPES) {
      for (const eyes of Object.keys(EYE_COLORS)) {
        const look = { ...defaultAvatar(body), face, eyes, hair: 'bun', hairColor: '#332244' }
        const received = sanitizeAvatar(JSON.parse(JSON.stringify(look)))
        assert.deepEqual(received, look)
        keys.add(avatarKey(received))
      }
    }
  }
  assert.equal(keys.size, BODIES.length * FACE_SHAPES.length * Object.keys(EYE_COLORS).length)
})

test('outfits saved by the first version keep their colors', () => {
  const a = sanitizeAvatar({ coat: 'jade', scarf: 'gold', hat: 'midnight' })
  assert.equal(a.topColor, '#1f5148')
  assert.equal(a.cloakColor, '#1f5148')
  assert.equal(a.scarfColor, '#ffc66d')
  assert.equal(a.scarf, 'scarf')
  assert.equal(a.hat, 'felt')
  assert.equal(a.hatColor, '#1e2545')
  assert.equal(sanitizeAvatar({ coat: 'indigo', scarf: 'crimson', hat: 'straw' }).hat, 'straw')
})

test('a sanitized avatar is stable and keys match for equal looks', () => {
  const a = randomAvatar(() => 0.37)
  assert.deepEqual(sanitizeAvatar(a), a)
  assert.equal(avatarKey(a), avatarKey(JSON.parse(JSON.stringify(a))))
  assert.notEqual(avatarKey(a), avatarKey({ ...a, trim: '#000000' }))
  assert.equal(avatarKey(null), '')
})

test('random villagers are always valid and include both bodies', () => {
  let seed = 1
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const bodies = new Set()
  for (let i = 0; i < 200; i++) {
    const a = randomAvatar(random)
    assert.deepEqual(sanitizeAvatar(a), a)
    if (a.body === 'female') assert.equal(a.beard, 'none')
    bodies.add(a.body)
  }
  assert.deepEqual([...bodies].sort(), ['female', 'male'])
})

test('a plain tint becomes a full outfit', () => {
  const a = avatarFromTint(0x3a6ea5)
  assert.equal(a.topColor, '#3a6ea5')
  assert.equal(a.cloakColor, '#3a6ea5')
})
