import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GAIT_CONSTANTS, computeFootKinematics, createPose } from '../src/gait.js'
import { openMotion, placeFoot, strideRate, travel } from '../src/motion.js'

const M = openMotion(new Uint8Array(readFileSync(new URL('../assets/avatars/motion.bin', import.meta.url))))
const STEPS = 160
const CASES = [
  ['walk', 1.8, 0], ['slow walk', 1.2, 0], ['run', 5.5, 0], ['sprint', 9.6, 0], ['jog', 3.4, 0],
  ['left', 1, -Math.PI / 2], ['right', 1, Math.PI / 2], ['quick right', 2.2, Math.PI / 2], ['quick left', 2.2, -Math.PI / 2],
  ['back', 1, Math.PI], ['quick back', 2, Math.PI], ['diagonal', 1.8, 0.7],
]

test('recorded strides plant the feet without sliding, floating or jumping', () => {
  for (const female of [false, true]) {
    for (const [label, sp, drift] of CASES) {
      const hipW = GAIT_CONSTANTS.HIP_W[female ? 'female' : 'male']
      const dt = (Math.PI * 2) / STEPS / strideRate(M, sp, drift)
      const frames = Array.from({ length: STEPS }, (_, i) => {
        const pose = createPose()
        travel(M, { phase: (i / STEPS) * Math.PI * 2, sp, drift, female, hipW }, pose)
        return { pose, r: computeFootKinematics(pose, 'r', hipW), l: computeFootKinematics(pose, 'l', hipW) }
      })
      let slip = 0, planted = 0, lowest = 1
      frames.forEach((f, i) => {
        const next = frames[(i + 1) % STEPS]
        for (const side of ['r', 'l']) {
          const a = f[side], b = next[side]
          lowest = Math.min(lowest, a.minY)
          const spot = a.worldPitch > 0 ? 'heel' : 'toe'
          if (a.minY < 0.003 && b.minY < 0.003 && a.worldPitch > 0 === b.worldPitch > 0) {
            slip += Math.hypot(b[spot][0] - a[spot][0] + Math.sin(drift) * sp * dt, b[spot][2] - a[spot][2] - Math.cos(drift) * sp * dt)
            planted++
          }
          if (!process.env.SHOW) for (const key of ['hipX', 'hipY', 'hipZ', 'kneeX', 'ankleX', 'shX', 'elX']) {
            assert.ok(Math.abs(next.pose[side][key] - f.pose[side][key]) < 0.24, `${label} ${side}.${key} jumps at ${i}: ${f.pose[side][key]} to ${next.pose[side][key]}`)
          }
          assert.ok(f.pose[side].kneeX <= 0, `${label} knee bends backward only`)
        }
      })
      const rate = slip / planted / dt / sp
      if (process.env.SHOW) console.log(label.padEnd(12), female ? 'f' : 'm', 'slip', rate.toFixed(3), 'planted', (planted / STEPS / 2).toFixed(2), 'low', lowest.toFixed(3), 'steps/s', (2 / dt / STEPS).toFixed(2), 'knee', Math.min(...frames.map((f) => f.pose.r.kneeX)).toFixed(2), 'body', Math.min(...frames.map((f) => f.pose.bodyY)).toFixed(3), Math.max(...frames.map((f) => f.pose.bodyY)).toFixed(3))
      if (process.env.SHOW) continue
      assert.ok(planted > STEPS * 0.3, `${label} feet touch the ground`)
      assert.ok(rate < (label.startsWith('quick') ? 0.28 : 0.18), `${label} feet slide at ${(rate * 100).toFixed(0)}% of travel speed`)
      assert.ok(lowest > -0.02, `${label} feet sink to ${lowest}`)
    }
  }
})

test('left and right sidesteps mirror each other', () => {
  const left = createPose(), right = createPose()
  let error = 0
  for (let i = 0; i < 40; i++) {
    const { clips } = M
    travel(M, { phase: (i / 40) * Math.PI * 2, sp: 1.3, drift: -Math.PI / 2 }, left)
    travel(M, { phase: (i / 40 + clips.SR.start.l) * Math.PI * 2, sp: 1.3, drift: Math.PI / 2 }, right)
    error = Math.max(error, Math.abs(left.r.kneeX - right.l.kneeX), Math.abs(left.r.hipZ + right.l.hipZ))
  }
  assert.ok(error < 0.06, `mirror error ${error}`)
})

test('placeFoot puts the sole exactly where asked from any hip angle', () => {
  const P = Object.assign(createPose(), { bodyY: -0.1, pelvisX: -0.2, pelvisY: 0.3, pelvisZ: 0.08, bodyPitch: -0.1 })
  for (const [x, z, yaw] of [[0.1, -0.3, 0], [0.2, 0.2, -0.4], [0.05, 0, 0.5]]) {
    placeFoot(P, 'r', { x, y: 0, z, pitch: 0, yaw, roll: 0, knee: 0 }, 0.096)
    const { ankle, minY, worldPitch } = computeFootKinematics(P, 'r', 0.096)
    assert.ok(Math.hypot(ankle[0] - x, ankle[1] - 0.07, ankle[2] - z) < 1e-6, String(ankle))
    assert.ok(Math.abs(minY) < 1e-6 && Math.abs(worldPitch) < 1e-6)
  }
})
