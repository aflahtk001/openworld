import { spirits } from './haunts.js'
import step1 from '../assets/hollow/step1.mp3'
import step2 from '../assets/hollow/step2.mp3'
import step3 from '../assets/hollow/step3.mp3'
import step4 from '../assets/hollow/step4.mp3'
import rattle from '../assets/hollow/rattle.mp3'
import crack from '../assets/hollow/crack.mp3'
import stone from '../assets/hollow/stone.mp3'
import chains from '../assets/hollow/chains.mp3'
import wail from '../assets/hollow/wail.mp3'
import gasp from '../assets/hollow/gasp.mp3'
import breath from '../assets/hollow/breath.mp3'
import shock from '../assets/hollow/shock.mp3'
import shriek from '../assets/hollow/shriek.mp3'
import howl from '../assets/hollow/howl.mp3'
import rumble from '../assets/hollow/rumble.mp3'

// The samples are bundled with the game. Each clip is decoded once on audio unlock.
const recordings = {
  step1,
  step2,
  step3,
  step4,
  rattle,
  crack,
  stone,
  chains,
  wail,
  gasp,
  breath,
  shock,
  shriek,
  howl,
  rumble,
}

export function caveAudio(ctx, bus) {
  const buffers = {}
  for (const [name, bytes] of Object.entries(recordings)) {
    ctx
      .decodeAudioData(bytes.slice().buffer)
      .then((buffer) => (buffers[name] = buffer))
      .catch((error) => console.warn('Could not decode cave audio', name, error))
  }
  // A single damped reflection path shared by all nearby sounds.
  const echo = ctx.createDelay(),
    stoneWall = ctx.createBiquadFilter(),
    decay = ctx.createGain()
  echo.delayTime.value = 0.152
  stoneWall.frequency.value = 2400
  decay.gain.value = 0.27
  echo.connect(stoneWall).connect(decay)
  decay.connect(echo)
  decay.connect(bus)

  function play(name, volume, rate = 1, pan = 0, delay = 0, destination) {
    if (!buffers[name]) return
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    src.buffer = buffers[name]
    src.playbackRate.value = rate
    gain.gain.value = volume
    src.connect(gain)
    if (destination) gain.connect(destination)
    else {
      const panner = ctx.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, pan))
      gain.connect(panner)
      panner.connect(bus)
      panner.connect(echo)
    }
    src.start(ctx.currentTime + delay)
  }
  let index = 0
  const steps = ['step1', 'step2', 'step3', 'step4']
  const vary = () => 0.94 + Math.random() * 0.12
  let pursuit
  function follow(ghost) {
    const now = ctx.currentTime
    if (pursuit && pursuit.ghost !== ghost) {
      // Fade even the tail of an exhale on a reveal, pause or room change.
      pursuit.level.gain.setTargetAtTime(0, now, 0.015)
      pursuit = null
    }
    if (!ghost) return
    if (!pursuit) {
      // A shared moving source keeps sounds already playing in the right
      // place during a turn. The listener is the traveler, not the boom camera.
      const source = ctx.createPanner(),
        level = ctx.createGain(),
        filter = ctx.createBiquadFilter()
      source.panningModel = 'HRTF'
      source.refDistance = 2.2
      source.rolloffFactor = 0.54
      source.positionX.value = ghost.right
      source.positionY.value = ghost.above ?? 0
      source.positionZ.value = ghost.back
      source.connect(filter).connect(level)
      level.connect(bus)
      level.connect(echo)
      pursuit = {
        ghost,
        source,
        level,
        filter,
        nextFoot: ghost.walked,
        nextBreath: ghost.age + 0.22,
        foot: 0,
        contact: Math.floor(ghost.cycle * 2),
        alerted: false,
      }
    }
    const { source, level, filter } = pursuit
    source.positionX.setTargetAtTime(ghost.right, now, 0.025)
    source.positionY.setTargetAtTime(ghost.above ?? 0, now, 0.025)
    source.positionZ.setTargetAtTime(ghost.back, now, 0.025)
    filter.frequency.setTargetAtTime(ghost.occluded ? 800 : 12500, now, 0.065)
    const profile = spirits[ghost.type]
    const fade = profile
      ? Math.min(1, Math.max(0, (18 - ghost.distance) / 5))
      : Math.min(1, ghost.duration - ghost.age)
    level.gain.setTargetAtTime(fade * (ghost.occluded ? 0.42 : 1), now, 0.065)
    if (profile) {
      if (ghost.state !== pursuit.state) {
        pursuit.state = ghost.state
        if (ghost.state === 'drop') {
          play('crack', 0.47, 1.26 * vary(), 0, 0, source)
          play('gasp', 0.63, 1.14 * vary(), 0, 0.04, source)
        }
        if (ghost.state === 'land') {
          play('stone', 0.7, 0.79 * vary(), 0, 0, source)
          play('step3', 0.83, 0.64, 0, 0.026, source)
        }
      }
      if (!pursuit.alerted && ghost.state !== 'walk') {
        play(profile.voice, 0.59, profile.pitch * vary(), 0, 0, source)
        pursuit.alerted = true
      }
      const contact = Math.floor(ghost.cycle * 2)
      if (contact !== pursuit.contact) {
        pursuit.contact = contact
        if (ghost.surface) {
          play(contact % 2 ? 'step4' : 'step2', 0.62, 1.35 * vary(), 0, 0, source)
          if (contact % 4 === 0) play('rattle', 0.31, 1.53 * vary(), 0, 0.048, source)
          return
        }
        const running = ghost.state === 'run'
        play(steps[contact % 4], running ? 0.69 : 0.46, (running ? 1.1 : 0.83) * vary(), 0, 0, source)
        if (ghost.type === 'crawler') play('step4', 0.33, 1.34 * vary(), 0, running ? 0.039 : 0.12, source)
      }
      return
    }
    if (ghost.walked >= pursuit.nextFoot && buffers.step1) {
      const foot = pursuit.foot++ % 2
      play(foot ? 'step3' : 'step1', foot ? 0.61 : 0.7, 0.68 * vary(), 0, 0, source)
      pursuit.nextFoot = ghost.walked + (ghost.gap > 3 ? 2.84 : 2.63) * vary()
    }
    if (ghost.age >= pursuit.nextBreath && buffers.breath) {
      const rate = (ghost.distance < 3 ? 1.07 : 0.91) * vary()
      play('breath', 0.46, rate, 0, 0, source)
      pursuit.nextBreath = ghost.age + buffers.breath.duration / rate
    }
  }
  function footstep(speed, side) {
    index = (index + 1 + Math.floor(Math.random() * 3)) % 4
    const run = Math.min(1, speed / 9.6)
    play(
      steps[index],
      (0.43 + run * 0.45) * [0.87, 1.18, 1, 0.69][index],
      (0.86 + run * 0.26) * vary(),
      side * 0.17,
    )
  }
  function land() {
    play('step3', 0.61, 0.76, -0.14)
    play('step4', 0.46, 0.83, 0.16, 0.036)
    play('stone', 0.26, 1.1, 0.23, 0.08)
  }
  function scare(kind, pan) {
    const pitch = vary()
    if (kind === 'collapse' || kind === 'chains') {
      play('crack', 0.71, 0.81 * pitch, pan)
      play('rumble', 0.36, 1.34, pan, 0.11)
      play('shock', 0.33, 1.23 * pitch, pan, 0.43)
      // The first fragments strike the ground roughly half a second after the fracture.
      if (kind === 'chains') play('chains', 0.5, 0.7 * pitch, pan, 0.5)
      for (let i = 0; i < 6; i++) {
        play(
          i % 2 ? 'rattle' : 'stone',
          0.75 - i * 0.085,
          0.55 + Math.random() * 0.55,
          pan + (Math.random() - 0.5) * 0.5,
          0.52 + i * 0.128,
        )
      }
    } else if (kind === 'charge') {
      play('shock', 0.68, 0.98 * pitch, pan * 0.35)
      play('shriek', 0.58, 0.89 * pitch, 0, 0.08)
      play('breath', 0.32, 0.82, -pan * 0.3, 0.36)
    } else if (kind === 'front') {
      play('shock', 0.72, 1.22 * pitch)
      play('wail', 0.78, 1.06 * pitch, 0, 0.04)
      play('shriek', 0.38, 0.94 * pitch, 0, 0.14)
    } else if (kind === 'behind') {
      play('gasp', 0.59, 0.92 * pitch, pan * 0.6)
      play('shock', 0.75, 1.1 * pitch, pan * 0.23, 0.065)
      play('wail', 0.76, 0.89 * pitch, 0, 0.15)
      play('shriek', 0.37, 0.97 * pitch, 0, 0.22)
    } else if (kind === 'pounce') {
      // The scrape starts at the hiding place. The voice closes in with the face.
      play('stone', 0.47, 1.28 * pitch, pan * 0.9)
      play('wail', 0.69, 1.05 * pitch, pan * 0.6, 0.06)
      play('shock', 0.65, 1.12 * pitch, pan * 0.2, 0.18)
      play('shriek', 0.39, 0.87 * pitch, 0, 0.27)
      play('breath', 0.3, 0.9, -pan * 0.16, 0.49)
    } else if (kind === 'rush') {
      play('howl', 0.54, 1.1 * pitch, pan * 0.65)
      play('gasp', 0.48, 0.74 * pitch, pan * 0.28, 0.16)
    } else if (kind === 'lunge' || kind === 'seized' || kind === 'awaken') {
      const last = kind === 'seized'
      play('shock', 0.72, last ? 0.8 : 1.18 * pitch)
      play(kind === 'awaken' ? 'gasp' : 'wail', 0.85, (last ? 0.64 : 0.96) * pitch, 0, 0.065)
      play('shriek', last ? 0.44 : 0.37, 0.75 * pitch, 0, 0.2)
      play('breath', 0.32, 0.87, -0.32, 0.44)
    }
  }
  return {
    follow,
    footstep,
    land,
    scare,
    breath: () => play('breath', 0.27, vary(), Math.random() < 0.5 ? -0.63 : 0.63),
  }
}
