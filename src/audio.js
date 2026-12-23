import { caveAudio } from './caveAudio.js'

export function soundscape(button) {
  let audio,
    output,
    valley,
    hollow,
    effects,
    mood = 'valley',
    enabled = true,
    nextNote = 0,
    index = 0
  function unlock() {
    if (!enabled) return
    if (!audio) {
      audio = new AudioContext()
      output = audio.createGain()
      output.gain.value = 0.33
      output.connect(audio.destination)
      valley = audio.createGain()
      hollow = audio.createGain()
      hollow.gain.value = 0
      valley.connect(output)
      // Keep overlapping impacts, screams and the bell below clipping.
      const limiter = audio.createDynamicsCompressor()
      limiter.threshold.value = -9
      limiter.knee.value = 8
      limiter.ratio.value = 8
      limiter.attack.value = 0.004
      limiter.release.value = 0.22
      hollow.connect(limiter).connect(output)
      effects = caveAudio(audio, hollow)
    }
    if (audio.state === 'suspended') audio.resume()
  }
  function note(freq, at, duration, volume, bus = valley) {
    const wave = audio.createOscillator(),
      env = audio.createGain()
    wave.frequency.value = freq
    wave.connect(env)
    env.connect(bus)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(volume, at + 0.056)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration - 0.01)
    env.gain.linearRampToValueAtTime(0, at + duration)
    wave.start(at)
    wave.stop(at + duration)
  }
  function chime() {
    if (!audio || !enabled) return
    ;[523.25, 659.25, 783.99, 1046.5].forEach((v, i) => note(v, audio.currentTime + i * 0.118, 2, 0.17))
  }
  let crackleBuffer, lastPop = -1
  function crackle(radius) {
    if (!audio || !enabled || audio.currentTime - lastPop < 0.075) return
    lastPop = audio.currentTime
    if (!crackleBuffer) {
      const rate = audio.sampleRate
      crackleBuffer = audio.createBuffer(1, Math.ceil(rate * 0.55), rate)
      const samples = crackleBuffer.getChannelData(0)
      // Short low thump followed by scattered, quieter snaps.
      let snap = 0
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate
        if (Math.random() < 32 / rate) snap = 0.29 * (1 - t / 0.55)
        const noise = (Math.random() * 2 - 1) * (0.55 * Math.exp(-40 * t) + snap)
        const phase = 2 * Math.PI * (62 * t + 3.6 * (1 - Math.exp(-24 * t)))
        samples[i] = noise + 0.65 * Math.sin(phase) * Math.exp(-13 * t)
        snap *= Math.exp(-180 / rate)
      }
    }
    const source = audio.createBufferSource()
    source.buffer = crackleBuffer
    source.playbackRate.value = 1.42 - radius * 0.13
    source.connect(valley)
    source.start()
  }
  let hoofBuffer
  // A hoof: a dull knock with a little grit. Volume from 0 to 1.
  function hoof(speed, volume = 1) {
    if (!audio || !enabled || volume < 0.03) return
    if (!hoofBuffer) {
      const rate = audio.sampleRate
      hoofBuffer = audio.createBuffer(1, Math.ceil(rate * 0.13), rate)
      const samples = hoofBuffer.getChannelData(0)
      let low = 0
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate
        low += 0.16 * (Math.random() * 2 - 1 - low)
        samples[i] = 1.5 * low * Math.exp(-46 * t) + 0.55 * Math.sin(2 * Math.PI * (92 * t + 2.2 * (1 - Math.exp(-60 * t)))) * Math.exp(-38 * t)
      }
    }
    const source = audio.createBufferSource(), level = audio.createGain()
    source.buffer = hoofBuffer
    source.playbackRate.value = 0.9 + Math.random() * 0.3
    level.gain.value = volume * (0.22 + 0.3 * Math.min(1, speed / 11))
    source.connect(level).connect(valley)
    source.start()
  }
  const melody = [
    293.66, 440, 587.33, 659.25, 554.37, 440, 369.99, 293.66, 246.94, 369.99, 493.88, 587.33, 440, 369.99,
    329.63, 246.94,
  ]
  function toll() {
    if (!audio || !enabled) return
    for (const [i, f] of [97, 193, 243, 393, 568].entries()) {
      note(f, audio.currentTime, 6 - i * 0.62, 0.21 / (i + 1), hollow)
      note(f * 1.006, audio.currentTime + 0.24, 4, 0.085 / (i + 1), hollow)
    }
  }
  function whisper() {
    if (!audio || !enabled) return
    effects.breath()
    const t = audio.currentTime
    for (const [i, f] of [114, 117, 169, 228, 343].entries()) {
      note(f, t + 0.07 * i, 2.7, 0.09 / (1 + i), hollow)
    }
  }
  function update(hunt) {
    if (!audio || !enabled) return
    const t = audio.currentTime
    const nextMood = !hunt ? 'valley' : hunt.awake ? 'chase' : 'cave'
    if (mood !== nextMood) {
      mood = nextMood
      valley.gain.setTargetAtTime(hunt ? 0 : 1, t, 0.21)
      hollow.gain.setTargetAtTime(hunt ? 1 : 0, t, 0.17)
      nextNote = t
    }
    if (t < nextNote) return
    if (hunt) {
      if (hunt.awake) {
        const pressure = Math.max(0, 1 - hunt.gap / 26)
        note(62, t, 0.41, 0.12 + 0.14 * pressure, hollow)
        note(52, t + 0.17, 0.32, 0.09 + 0.11 * pressure, hollow)
        if (pressure > 0.48) note(88, t + 0.28, 0.56, pressure * 0.083, hollow)
        nextNote = t + 0.87 - 0.43 * pressure
      } else {
        // Detuned resonances below a single drop and its fading echoes.
        note(65.4, t, 5.4, 0.12, hollow)
        note(66.2, t, 5.1, 0.08, hollow)
        const drop = 410 + Math.sin(t * 6) * 105
        for (let i = 0; i < 3; i++) note(drop, t + 0.58 + i * 0.29, 0.72, 0.022 * 0.42 ** i, hollow)
        nextNote = t + 2.6 + Math.cos(t * 5) * 0.64
      }
      return
    }
    const f = melody[index]
    note(f, t, 3.8, 0.073)
    note(f * 2, t, 1.65, 0.019)
    if (index % 4 === 0) note(f / 2, t, 6, 0.099)
    nextNote = t + [0.83, 0.81, 1.16, 1.72][index % 4]
    index = (index + 1) % melody.length
  }
  function toggle() {
    enabled = !enabled
    if (!enabled) effects?.follow(null)
    unlock()
    if (audio) output.gain.setTargetAtTime(enabled ? 0.33 : 0, audio.currentTime, 0.05)
    document
      .getElementById('waves')
      .setAttribute('d', enabled ? 'M15.5 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12' : 'M16 9l6 6m0-6-6 6')
    button.setAttribute('aria-pressed', String(enabled))
  }
  window.addEventListener('keydown', unlock)
  window.addEventListener('pointerdown', unlock)
  button.onclick = toggle
  return {
    chime,
    crackle,
    hoof,
    toll,
    whisper,
    update,
    toggle,
    follow(stalker) {
      if (enabled) effects?.follow(stalker)
    },
    footstep(speed, side) {
      if (enabled) effects?.footstep(speed, side)
    },
    land() {
      if (enabled) effects?.land()
    },
    scare(kind, pan) {
      if (enabled) effects?.scare(kind, pan)
    },
  }
}
