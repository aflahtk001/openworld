export function soundscape(button) {
  let audio,
    output,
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
      const length = audio.sampleRate * 5
      const buffer = audio.createBuffer(1, length, audio.sampleRate)
      const channel = buffer.getChannelData(0)
      let prev = 0
      for (let i = 0; i < length; i++) {
        prev = 0.972 * prev + 0.005 * (Math.random() * 2 - 1)
        channel[i] = prev
      }
      const wind = audio.createBufferSource()
      wind.buffer = buffer
      wind.loop = true
      wind.connect(output)
      wind.start()
    }
    if (audio.state === 'suspended') audio.resume()
  }
  function note(freq, at, duration, volume) {
    const wave = audio.createOscillator(),
      env = audio.createGain()
    wave.frequency.value = freq
    wave.connect(env)
    env.connect(output)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(volume, at + 0.056)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    wave.start(at)
    wave.stop(at + duration)
  }
  function chime() {
    if (!audio || !enabled) return
    ;[523.25, 659.25, 783.99, 1046.5].forEach((v, i) => note(v, audio.currentTime + i * 0.118, 2, 0.17))
  }
  const melody = [
    293.66, 440, 587.33, 659.25, 554.37, 440, 369.99, 293.66, 246.94, 369.99, 493.88, 587.33, 440, 369.99,
    329.63, 246.94,
  ]
  function update() {
    if (!audio || !enabled || audio.currentTime < nextNote) return
    const t = audio.currentTime
    const f = melody[index]
    note(f, t, 3.8, 0.073)
    note(f * 2, t, 1.65, 0.019)
    if (index % 4 === 0) note(f / 2, t, 6, 0.099)
    nextNote = t + [0.83, 0.81, 1.16, 1.72][index % 4]
    index = (index + 1) % melody.length
  }
  function toggle() {
    enabled = !enabled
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
  return { chime, update, toggle }
}
