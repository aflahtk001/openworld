import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import {
  GAIT_CONSTANTS,
  createPose,
  computeGaitStep,
  gaitCycleAdvance,
  computeFootKinematics,
  runFactor,
} from '../src/gait.js'

function assertPoseFinite(pose, label = '') {
  for (const [k, v] of Object.entries(pose)) {
    if (typeof v === 'object' && v !== null) {
      for (const [sk, sv] of Object.entries(v)) {
        assert.ok(Number.isFinite(sv), `${label} ${k}.${sk} should be finite, got ${sv}`)
      }
    } else {
      assert.ok(Number.isFinite(v), `${label} ${k} should be finite, got ${v}`)
    }
  }
}

function sampleCycle(opts, n = 100) {
  const frames = []
  const hipW = opts.female ? GAIT_CONSTANTS.HIP_W.female : GAIT_CONSTANTS.HIP_W.male
  for (let i = 0; i < n; i++) {
    const u = i / n
    const pose = computeGaitStep({ ...opts, u })
    const r = computeFootKinematics(pose, 'r', hipW)
    const l = computeFootKinematics(pose, 'l', hipW)
    frames.push({ u, pose, r, l })
  }
  return frames
}

test('src/gait.js is pure math with zero Three.js or asset imports', () => {
  const src = readFileSync(new URL('../src/gait.js', import.meta.url), 'utf8')
  assert.equal(/\bimport\b/.test(src), false, 'src/gait.js must not have any imports')
  assert.equal(/three/i.test(src), false, 'src/gait.js must not reference three')
})

test('computeFootKinematics matches Three.js traveler skeleton hierarchy exactly', () => {
  const model = new T.Group()
  const body = new T.Group()
  body.position.set(0, GAIT_CONSTANTS.HIP_HEIGHT, 0)
  model.add(body)
  const pelvis = new T.Group()
  body.add(pelvis)

  const hipW = GAIT_CONSTANTS.HIP_W.female
  const joints = {}
  for (const [name, s] of [['r', 1], ['l', -1]]) {
    const hip = new T.Group()
    hip.position.set(s * hipW, GAIT_CONSTANTS.HIP_JOINT, 0)
    hip.rotation.order = 'XZY'
    pelvis.add(hip)
    const knee = new T.Group()
    knee.position.set(0, -GAIT_CONSTANTS.THIGH, 0)
    hip.add(knee)
    const ankle = new T.Group()
    ankle.position.set(0, -GAIT_CONSTANTS.CALF, 0)
    knee.add(ankle)
    joints[name] = { hip, knee, ankle }
  }

  for (const u of [0, 0.12, 0.26, 0.44, 0.6, 0.74, 0.91]) {
    for (const sp of [4.85, 9.6]) {
      const pose = computeGaitStep({ sp, u, female: true, hipW })
      body.position.set(pose.bodyX, GAIT_CONSTANTS.HIP_HEIGHT + pose.bodyY, 0)
      body.rotation.set(pose.bodyPitch, 0, pose.bodyRoll)
      pelvis.rotation.set(pose.pelvisX, pose.pelvisY, pose.pelvisZ)
      for (const name of ['r', 'l']) {
        const S = pose[name]
        const J = joints[name]
        J.hip.rotation.set(S.hipX, S.hipY, S.hipZ)
        J.knee.rotation.set(S.kneeX, 0, 0)
        J.ankle.rotation.set(S.ankleX, 0, 0)
      }
      model.updateMatrixWorld(true)

      for (const name of ['r', 'l']) {
        const fk = computeFootKinematics(pose, name, hipW)
        const heelW = new T.Vector3(...GAIT_CONSTANTS.HEEL).applyMatrix4(joints[name].ankle.matrixWorld)
        const toeW = new T.Vector3(...GAIT_CONSTANTS.TOE).applyMatrix4(joints[name].ankle.matrixWorld)
        const ankleW = new T.Vector3(0, 0, 0).applyMatrix4(joints[name].ankle.matrixWorld)
        const kneeW = new T.Vector3(0, 0, 0).applyMatrix4(joints[name].knee.matrixWorld)
        const hipWPos = new T.Vector3(0, 0, 0).applyMatrix4(joints[name].hip.matrixWorld)

        for (const [got, exp, label] of [
          [fk.heel, [heelW.x, heelW.y, heelW.z], 'heel'],
          [fk.toe, [toeW.x, toeW.y, toeW.z], 'toe'],
          [fk.ankle, [ankleW.x, ankleW.y, ankleW.z], 'ankle'],
          [fk.knee, [kneeW.x, kneeW.y, kneeW.z], 'knee'],
          [fk.hip, [hipWPos.x, hipWPos.y, hipWPos.z], 'hip'],
        ]) {
          for (let axis = 0; axis < 3; axis++) {
            assert.ok(
              Math.abs(got[axis] - exp[axis]) < 1e-12,
              `${name}.${label}[${axis}] mismatch at u=${u}, sp=${sp}: ${got[axis]} vs ${exp[axis]}`,
            )
          }
        }
      }
    }
  }
})

test('full cycle produces zero NaNs and stays C0/C1 smooth across wraparound for walk, blend, and run', () => {
  for (const female of [false, true]) {
    for (const sp of [0, 2.5, 4.85, 6.8, 9.6]) {
      const frames = sampleCycle({ sp, female, walkW: sp > 0 ? 1 : 0 }, 120)
      for (let i = 0; i < frames.length; i++) {
        assertPoseFinite(frames[i].pose, `sp=${sp} female=${female} u=${frames[i].u}`)
        const next = frames[(i + 1) % frames.length]
        assert.ok(Math.abs(next.pose.bodyY - frames[i].pose.bodyY) < 0.025, `bodyY jump at sp=${sp} u=${frames[i].u}`)
        assert.ok(Math.abs(next.pose.r.hipX - frames[i].pose.r.hipX) < 0.08, `hipX jump at sp=${sp} u=${frames[i].u}`)
        assert.ok(Math.abs(next.pose.r.kneeX - frames[i].pose.r.kneeX) < 0.14, `kneeX jump at sp=${sp} u=${frames[i].u}`)
        assert.ok(Math.abs(next.pose.r.ankleX - frames[i].pose.r.ankleX) < 0.12, `ankleX jump at sp=${sp} u=${frames[i].u}`)
      }
    }
  }
  // Verify phase radians wrap cleanly too
  const p0 = computeGaitStep({ sp: 4.85, phase: 0 })
  const p2pi = computeGaitStep({ sp: 4.85, phase: Math.PI * 2 })
  assert.ok(Math.abs(p0.bodyY - p2pi.bodyY) < 1e-12)
  assert.ok(Math.abs(p0.r.hipX - p2pi.r.hipX) < 1e-12)
})

test('walking (4.85 m/s) exhibits true lever gait biomechanics and ground contact', () => {
  for (const female of [false, true]) {
    const frames = sampleCycle({ sp: 4.85, female }, 100)
    const at = (u) => frames[Math.round(u * 100) % 100]

    // 0.00 Heel Strike: hip flexed forward, knee nearly straight, heel down & toe up
    const hs = at(0.0)
    assert.ok(hs.pose.r.hipX >= 0.40 && hs.pose.r.hipX <= 0.48, `HS hipX=${hs.pose.r.hipX}`)
    assert.ok(hs.pose.r.kneeX >= -0.08 && hs.pose.r.kneeX <= -0.02, `HS kneeX=${hs.pose.r.kneeX}`)
    assert.ok(hs.r.worldPitch > 0.2, `HS worldPitch=${hs.r.worldPitch} should be > 0 (toe up)`)
    assert.ok(hs.r.heel[1] < hs.r.toe[1] - 0.03, 'heel must be lower than toe at heel strike')
    assert.ok(hs.r.heel[1] < 0.008 && hs.r.heel[1] > -0.004, `HS heel should contact ground: ${hs.r.heel[1]}`)

    // 0.12 Loading Response: stance knee cushions smoothly, foot rolls flat
    const lr = at(0.12)
    assert.ok(lr.pose.r.kneeX <= -0.20 && lr.pose.r.kneeX >= -0.30, `LR kneeX=${lr.pose.r.kneeX}`)
    assert.ok(Math.abs(lr.r.worldPitch) < 0.05, `LR foot should be flat: worldPitch=${lr.r.worldPitch}`)

    // 0.26 Mid-Stance: inverted-pendulum lever extends knee & vaults pelvis up
    const ms = at(0.26)
    assert.ok(ms.pose.r.kneeX >= -0.07 && ms.pose.r.kneeX <= -0.02, `MS kneeX=${ms.pose.r.kneeX}`)
    assert.ok(ms.pose.bodyY > hs.pose.bodyY + 0.03, `Mid-stance pelvis should vault above HS: ${ms.pose.bodyY} vs ${hs.pose.bodyY}`)
    assert.ok(Math.abs(ms.r.worldPitch) < 0.05, `MS foot stays flat: worldPitch=${ms.r.worldPitch}`)

    // 0.45..0.50 Terminal Stance: hip extends behind, heel rises while toe pushes ground
    const ts = at(0.46)
    const oppHs = at(0.5)
    assert.ok(oppHs.pose.r.hipX <= -0.32 && oppHs.pose.r.hipX >= -0.40, `TS hipX=${oppHs.pose.r.hipX}`)
    assert.ok(ts.r.worldPitch < -0.1, `TS worldPitch=${ts.r.worldPitch} should be < 0 (heel rise)`)
    assert.ok(ts.r.heel[1] > ts.r.toe[1] + 0.02, 'heel must lift above toe in terminal stance')
    assert.ok(ts.r.toe[1] < 0.006, `TS toe stays planted: ${ts.r.toe[1]}`)

    // 0.60 Pre-Swing / Toe-Off: knee flexes rapidly, ankle pushes off
    const to = at(0.6)
    assert.ok(to.pose.r.kneeX <= -0.55 && to.pose.r.kneeX >= -0.75, `Toe-off kneeX=${to.pose.r.kneeX}`)
    assert.ok(to.pose.r.ankleX < -0.12, `Toe-off plantarflexion ankleX=${to.pose.r.ankleX}`)

    // 0.72..0.75 Mid Swing: peak knee flexion clears toes, ankle dorsiflexes
    const swingSlice = frames.slice(68, 79)
    const minSwingKnee = Math.min(...swingSlice.map((f) => f.pose.r.kneeX))
    assert.ok(minSwingKnee <= -0.96 && minSwingKnee >= -1.08, `Mid-swing peak knee=${minSwingKnee}`)
    assert.ok(at(0.74).r.minY > 0.03, `Swing foot must clear ground: minY=${at(0.74).r.minY}`)
    assert.ok(at(0.75).pose.r.ankleX > 0.02, `Swing ankle dorsiflexes: ${at(0.75).pose.r.ankleX}`)

    // Continuous ground contact across all 100 samples (no floating, no sinking)
    for (const f of frames) {
      const lowest = Math.min(f.r.minY, f.l.minY)
      assert.ok(lowest >= -0.004 && lowest <= 0.006, `walk ground contact violated at u=${f.u}: minFootY=${lowest}`)
    }
  }
})

test('running (9.6 m/s) shows spring-mass absorption, high knee drive, and true flight clearance', () => {
  for (const female of [false, true]) {
    assert.ok(runFactor(4.85) === 0)
    assert.ok(runFactor(9.6) === 1)

    const frames = sampleCycle({ sp: 9.6, female }, 100)
    const at = (u) => frames[Math.round(u * 100) % 100]

    // Deeper mid-stance absorption at u~0.18
    assert.ok(at(0.18).pose.r.kneeX <= -0.58, `run mid-stance knee=${at(0.18).pose.r.kneeX}`)
    // High swing heel kick at u~0.60
    assert.ok(at(0.60).pose.r.kneeX <= -1.65, `run swing heel kick=${at(0.60).pose.r.kneeX}`)
    // High swing knee drive at u~0.84
    assert.ok(at(0.84).pose.r.hipX >= 0.65, `run knee drive=${at(0.84).pose.r.hipX}`)
    // Forward torso lean and ~90 deg arm drive
    assert.ok(at(0.25).pose.spineX < -0.10, `run forward lean spineX=${at(0.25).pose.spineX}`)
    const maxElX = Math.max(...frames.map((f) => f.pose.l.elX))
    assert.ok(maxElX >= 1.25 && maxElX <= 1.7, `run elbow drive ~90deg: maxElX=${maxElX}`)

    // Stance contact vs flight clearance
    const stanceMin = Math.min(at(0.18).r.minY, at(0.18).l.minY)
    assert.ok(stanceMin >= -0.004 && stanceMin <= 0.006, `run mid-stance foot should touch ground: ${stanceMin}`)
    for (const flightU of [0.43, 0.93]) {
      const f = at(flightU)
      const lowest = Math.min(f.r.minY, f.l.minY)
      assert.ok(lowest >= 0.05, `run flight clearance at u=${flightU}: minFootY=${lowest}`)
      assert.ok(f.pose.bodyY > at(0.18).pose.bodyY + 0.08, `flight COM should be above mid-stance compression`)
    }
    // Never sinks below ground
    for (const f of frames) {
      assert.ok(Math.min(f.r.minY, f.l.minY) >= -0.004, `run foot sank at u=${f.u}`)
    }
  }
})

test('female and male styles have distinct step width, pelvic motion, arm drive, and lantern clearance', () => {
  const maleFrames = sampleCycle({ sp: 4.85, female: false, gown: false }, 100)
  const femFrames = sampleCycle({ sp: 4.85, female: true, gown: false }, 100)
  const gownFrames = sampleCycle({ sp: 4.85, female: true, gown: true }, 100)

  const maxAbs = (frames, fn) => Math.max(...frames.map((f) => Math.abs(fn(f))))

  // Female narrower foot track (hipZ inward, smaller stance width at mid-stance)
  const mAnkleX = maleFrames[26].r.ankle[0]
  const fAnkleX = femFrames[26].r.ankle[0]
  assert.ok(fAnkleX < mAnkleX - 0.03, `female foot track (${fAnkleX}) should be narrower than male (${mAnkleX})`)
  assert.ok(femFrames[26].pose.r.hipZ < 0 && maleFrames[26].pose.r.hipZ > 0)

  // Female clearer lateral weight shift, pelvic list, and axial hip rotation
  assert.ok(maxAbs(femFrames, (f) => f.pose.bodyX) > maxAbs(maleFrames, (f) => f.pose.bodyX) * 1.5)
  assert.ok(maxAbs(femFrames, (f) => f.pose.pelvisZ) > maxAbs(maleFrames, (f) => f.pose.pelvisZ) * 2.0)
  assert.ok(maxAbs(femFrames, (f) => f.pose.pelvisY) > maxAbs(maleFrames, (f) => f.pose.pelvisY) * 1.3)

  // Male firmer shoulder counter-rotation & stronger arm drive
  assert.ok(maxAbs(maleFrames, (f) => f.pose.spineY) > maxAbs(femFrames, (f) => f.pose.spineY) * 0.95)
  assert.ok(maxAbs(maleFrames, (f) => f.pose.l.shX) > maxAbs(femFrames, (f) => f.pose.l.shX) * 1.25)

  // Active elbow, 3-axis wrist, and finger joint articulation during walking
  for (const frames of [maleFrames, femFrames]) {
    const lElRange = Math.max(...frames.map((f) => f.pose.l.elX)) - Math.min(...frames.map((f) => f.pose.l.elX))
    const lWrXRange = Math.max(...frames.map((f) => f.pose.l.wrX)) - Math.min(...frames.map((f) => f.pose.l.wrX))
    const lWrYRange = Math.max(...frames.map((f) => f.pose.l.wrY)) - Math.min(...frames.map((f) => f.pose.l.wrY))
    const lFingerRange = Math.max(...frames.map((f) => f.pose.l.fingerCurl)) - Math.min(...frames.map((f) => f.pose.l.fingerCurl))
    assert.ok(lElRange > 0.30, `left elbow must hinge actively during walk: ${lElRange}`)
    assert.ok(lWrXRange > 0.35, `left wrist must flex/lag actively during walk: ${lWrXRange}`)
    assert.ok(lWrYRange > 0.30, `left forearm/wrist must pronate/supinate during walk: ${lWrYRange}`)
    assert.ok(lFingerRange > 0.25, `left fingers must curl/relax during walk: ${lFingerRange}`)
    assert.ok(Math.min(...frames.map((f) => f.pose.r.fingerCurl)) > 0.8, 'right hand fingers stay curled around lantern')
  }

  // Right lantern hand steadier than left arm and clears gown
  assert.ok(maxAbs(femFrames, (f) => f.pose.r.shX) < maxAbs(femFrames, (f) => f.pose.l.shX) + 0.06)
  assert.ok(
    Math.min(...gownFrames.map((f) => f.pose.r.shZ)) > Math.max(...femFrames.map((f) => f.pose.r.shZ)) + 0.03,
    'gown must increase right shoulder abduction clearance',
  )
})

test('hanging right lantern clears right thigh across full walk and run cycles for male and female', () => {
  const segDist = (a, b, c, d) => {
    let minD = Infinity
    for (let i = 0; i <= 10; i++) {
      const p = a.clone().lerp(b, i / 10)
      for (let j = 0; j <= 10; j++) {
        const q = c.clone().lerp(d, j / 10)
        minD = Math.min(minD, p.distanceTo(q))
      }
    }
    return minD
  }
  const bodies = [
    { female: false, hipW: 0.096, shoulderW: 0.19, thighR: 0.08 },
    { female: true, hipW: 0.1, shoulderW: 0.168, thighR: 0.083 },
  ]
  for (const { female, hipW, shoulderW, thighR } of bodies) {
    for (const sp of [4.85, 9.6]) {
      let minClear = Infinity
      for (let i = 0; i < 60; i++) {
        const P = computeGaitStep({ sp, u: i / 60, female, gown: false })
        const body = new T.Group()
        body.position.set(P.bodyX, GAIT_CONSTANTS.HIP_HEIGHT + P.bodyY, 0)
        const pelvis = new T.Group()
        pelvis.rotation.set(P.pelvisX, P.pelvisY, P.pelvisZ)
        body.add(pelvis)
        const spine = new T.Group()
        spine.position.set(0, 0.08, 0)
        spine.rotation.set(P.spineX, P.spineY, P.spineZ)
        pelvis.add(spine)
        const chest = new T.Group()
        chest.position.set(0, 0.26, 0)
        chest.rotation.set(P.chestX, 0, 0)
        spine.add(chest)
        const hip = new T.Group()
        hip.position.set(hipW, GAIT_CONSTANTS.HIP_JOINT, 0)
        hip.rotation.order = 'XZY'
        hip.rotation.set(P.r.hipX, P.r.hipY, P.r.hipZ)
        pelvis.add(hip)
        const knee = new T.Group()
        knee.position.set(0, -GAIT_CONSTANTS.THIGH, 0)
        hip.add(knee)
        const sh = new T.Group()
        sh.position.set(shoulderW, 0.13, 0.005)
        sh.rotation.set(P.r.shX, P.r.shY, P.r.shZ)
        chest.add(sh)
        const el = new T.Group()
        el.position.set(0, -0.29, 0)
        el.rotation.order = 'YXZ'
        el.rotation.set(P.r.elX, P.r.elY, 0)
        sh.add(el)
        const wr = new T.Group()
        wr.position.set(0, -0.255, 0)
        wr.rotation.order = 'XZY'
        wr.rotation.set(P.r.wrX, P.r.wrY, P.r.wrZ)
        el.add(wr)
        body.updateMatrixWorld(true)

        const hW = new T.Vector3().setFromMatrixPosition(hip.matrixWorld)
        const kW = new T.Vector3().setFromMatrixPosition(knee.matrixWorld)
        const wW = new T.Vector3(0, -0.09, -0.02).applyMatrix4(wr.matrixWorld)
        const lTop = wW.clone().add(new T.Vector3(0, -0.11, 0))
        const lBot = wW.clone().add(new T.Vector3(0, -0.29, 0))
        const clr = segDist(hW, kW, lTop, lBot) - (thighR + 0.095)
        if (clr < minClear) minClear = clr
      }
      assert.ok(minClear > 0.005, `lantern-thigh clearance sp=${sp} female=${female}: ${minClear}`)
    }
  }
})

test('gaitCycleAdvance produces natural human cadence at walk (4.85 m/s) and run (9.6 m/s)', () => {
  const walk = gaitCycleAdvance(4.85, 0, false)
  assert.ok(walk.strideHz >= 1.8 && walk.strideHz <= 2.1, `walk strideHz=${walk.strideHz}`)
  assert.ok(walk.stepsPerSec >= 3.6 && walk.stepsPerSec <= 4.2, `walk stepsPerSec=${walk.stepsPerSec}`)
  assert.equal(walk.run, 0)

  const run = gaitCycleAdvance(9.6, 0, false)
  assert.ok(run.strideHz >= 2.5 && run.strideHz <= 3.1, `run strideHz=${run.strideHz}`)
  assert.ok(run.stepsPerSec >= 5.0 && run.stepsPerSec <= 6.2, `run stepsPerSec=${run.stepsPerSec}`)
  assert.equal(run.run, 1)

  const idle = gaitCycleAdvance(0, 0, false)
  assert.equal(idle.stepsPerSec, 0)
  assert.equal(idle.phaseRate, 0)

  const turn = gaitCycleAdvance(0, 3.0, true)
  assert.ok(turn.stepsPerSec >= 2.0 && turn.stepsPerSec <= 3.0, `turn stepsPerSec=${turn.stepsPerSec}`)
})

test('computeGaitStep mutates provided outPose cleanly without extra non-numeric fields', () => {
  const pose = createPose()
  const ret = computeGaitStep({ sp: 4.85, phase: 1.2, female: true }, pose)
  assert.equal(ret, pose)
  for (const [k, v] of Object.entries(pose)) {
    if (k === 'r' || k === 'l') {
      assert.equal(typeof v, 'object')
      for (const sv of Object.values(v)) assert.equal(typeof sv, 'number')
    } else {
      assert.equal(typeof v, 'number', `${k} should be a number`)
    }
  }
})
