import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { BONES, openBodies } from '../src/figure.js'
import { GAIT_CONSTANTS, computeFootKinematics, crouchAngles, reachLeg } from '../src/gait.js'

const figure = openBodies(readFileSync(new URL('../assets/avatars/bodies.bin', import.meta.url)))
const parts = ['shirt', 'trousers', 'boots', 'neck', 'rHand', 'lHand']

test('bodies are clean, skinned to real joints and light enough', () => {
  for (const body of ['male', 'female']) {
    for (const crowd of [false, true]) {
      const shape = figure(body, crowd)
      let triangles = 0
      for (const part of parts) {
        const { position, skinIndex, skinWeight } = shape[part].attributes
        triangles += shape[part].index.count / 3
        assert.ok(position.count > 100, `${body} ${part} has a surface`)
        assert.ok(position.array.every(Number.isFinite), `${body} ${part} has finite points`)
        for (let i = 0; i < position.count; i++) {
          let sum = 0
          for (let k = 0; k < 4; k++) {
            sum += skinWeight.getComponent(i, k)
            assert.ok(skinIndex.getComponent(i, k) < BONES.length)
          }
          assert.ok(Math.abs(sum - 1) < 1e-3, `${body} ${part} weights add up: ${sum}`)
        }
      }
      assert.ok(triangles < (crowd ? 15000 : 34000), `${body} uses ${triangles} triangles`)
    }
  }
})

test('leg reach plants the ankle where asked with the knee bending backward', () => {
  for (const [forward, down] of [[0, 0.8], [0.43, 0.48], [0.6, 0.24], [-0.2, 0.7]]) {
    const S = reachLeg({ hipY: 0, hipZ: 0 }, forward, down)
    const pose = { r: S, l: S }
    const { ankle, hip } = computeFootKinematics(pose, 'r')
    assert.ok(Math.abs(hip[2] - ankle[2] - forward) < 1e-3, `forward ${hip[2] - ankle[2]}`)
    assert.ok(Math.abs(hip[1] - ankle[1] - down) < 1e-3, `down ${hip[1] - ankle[1]}`)
    assert.ok(S.kneeX <= 0)
    assert.ok(Math.abs(S.hipX + S.kneeX + S.ankleX) < 1e-9, 'sole stays level')
  }
})

test('landing crouch lowers the hips over planted feet', () => {
  const S = { hipY: 0, hipZ: 0, ...crouchAngles(0.2) }
  const { ankle, hip } = computeFootKinematics({ r: S, l: S }, 'r')
  assert.ok(Math.abs(hip[1] - ankle[1] - (GAIT_CONSTANTS.THIGH + GAIT_CONSTANTS.CALF - 0.2)) < 0.01)
  assert.ok(Math.abs(hip[2] - ankle[2]) < 0.05)
})
