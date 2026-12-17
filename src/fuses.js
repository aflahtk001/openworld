export const maxRockets = 10
export const maxFinaleCount = 100
export const flight = 1.65
export const finaleStart = flight + 5.5
export const burstFade = 1.85
export const burstLifetime = burstFade + 0.16
export const maxSimultaneous = 4
const waveSeconds = 2.4

export function readFinaleCount(enabled, count = 6) {
  if (enabled === false) return 0
  if (!Number.isInteger(count) || count < 1 || count > maxFinaleCount)
    throw new Error('Choose between 1 and 100 finale crackers.')
  return count
}

// Balance the total across waves, avoiding a lone leftover burst.
function waveCount(count) {
  return Math.max(Math.ceil(count / maxSimultaneous), Math.round(count / 3.5))
}

export function lifetimeMs(count) {
  if (!count) return 7250
  return Math.round((finaleStart + waveSeconds * waveCount(count) + 0.5) * 1000)
}

// Use the same message for the browser's glyphs, the server snapshot and late joiners.
export function skyMessage(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Enter a sky message.')
  const text = value.replace(/\r\n?/g, '\n')
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(text))
    throw new Error('Use plain text and line breaks.')
  const lines = text.trim().split('\n').map((line) => line.trim())
  if (lines.length > 4 || lines.some((line) => [...line].length > 24))
    throw new Error('Use up to 4 lines with 24 characters per line.')
  return lines.join('\n')
}

// Every viewer derives the same random sequence from the shared ignition time.
export function randomSequence(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
}

export function finaleBursts(at, id, count) {
  const random = randomSequence(at ^ Math.imul(id || 0, 0x9e3779b1))
  const waves = waveCount(count)
  const bursts = []
  for (let wave = 0; wave < waves; wave++) {
    const size = Math.round(((wave + 1) * count) / waves) - bursts.length
    const first = Math.floor(random() * size)
    for (let i = 0; i < size; i++) {
      // Give each burst its own patch of sky. Even the last trail ends before the next wave.
      const slot = (first + i) % size
      bursts.push({
        delay: wave * waveSeconds + i * 0.11 + random() * 0.03,
        x: ((slot + 0.1 + random() * 0.8) / size) * 2 - 1,
        y: random() * 2 - 1,
        depth: 3 + random() * 4,
        radius: 2.3 + random() * 1.7,
        hue: random(),
        seed: Math.floor(random() * 4294967296),
      })
    }
  }
  return bursts
}

export function istInput(ms) {
  return new Date(ms + 330 * 60000).toISOString().slice(0, 19)
}

export function launchTime(mode, value, now) {
  if (mode === 'manual') return Infinity
  const time = mode === 'ist' ? Date.parse(value + '+05:30') : now + Number(value) * 1000
  if (!Number.isFinite(time) || time <= now) throw new Error('Choose a future launch time.')
  return time
}

export function findPlaces(player, { yaw, land }, count, occupied) {
  if (!Number.isInteger(count) || count < 1 || count > maxRockets)
    throw new Error('Choose between 1 and 10 rockets.')
  const spots = []
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  // A five-wide rack fits on the starting bridge. Search wider only if the ground is occupied.
  for (const width of [5, 13]) {
    for (const distance of [2.6, 3.4, 4.2, 5, 1.8, 5.8, 1]) {
      const columns = width === 5 ? Math.min(width, count - spots.length) : width
      for (let i = 0; i < columns; i++) {
        const offset = (i - (columns - 1) / 2) * 0.8
        if (Math.hypot(offset, distance) > 7) continue
        const x = player.x + distance * s + offset * c
        const z = player.z - distance * c + offset * s
        const tooClose = (p) => Math.hypot(p.x - x, p.z - z) < 0.55
        if (occupied.some(tooClose) || spots.some(tooClose)) continue
        const y = land(x, z)
        if (!Number.isFinite(y)) continue
        spots.push({ x, y, z })
        if (spots.length === count) return spots
      }
    }
  }
  throw new Error('Find more open ground or place fewer rockets.')
}
