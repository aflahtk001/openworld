// Graphics quality. Every device draws the same world; weaker ones draw fewer
// pixels, hide small things sooner and refresh the water's mirror less often.
export const levels = ['low', 'medium', 'high']
export const presets = {
  low: { ratio: 1, pixels: 900000, reach: 0.6, detail: 0.55, haze: 1.3, mirror: 0.45, every: 3, mirrored: 0, petals: 0.3, crowd: 55 },
  medium: { ratio: 1.3, pixels: 1700000, reach: 0.8, detail: 0.8, haze: 1.1, mirror: 0.7, every: 2, mirrored: 0, petals: 0.65, crowd: 85 },
  high: { ratio: 1.6, pixels: 2600000, reach: 1.1, detail: 1, haze: 1, mirror: 1, every: 1, mirrored: 1, petals: 1, crowd: 115 },
}

const CHOICE = 'lanterns-graphics-v1', LEARNED = 'lanterns-graphics-auto-v1'
const recall = (key) => {
  try { return localStorage.getItem(key) } catch { return null }
}
const store = (key, value) => {
  try { localStorage.setItem(key, value) } catch {}
}

/** A first guess, before a single frame has been timed. */
export function guess({ memory, cores, touch, software } = {}) {
  if (software || memory <= 2 || cores <= 2) return 'low'
  if (touch || memory <= 4 || cores <= 4) return 'medium'
  return 'high'
}

/** Only WebGL knows that a computer has no working graphics chip. */
export function softwareRendering(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name)
}

const nav = globalThis.navigator ?? {}
const chosen = recall(CHOICE), learned = recall(LEARNED)
export const quality = {
  choice: levels.includes(chosen) ? chosen : 'auto',
  level: 'high',
  scale: 1,
  ...presets.high,
}
quality.level = quality.choice !== 'auto' ? quality.choice
  : levels.includes(learned) ? learned
  : globalThis.document ? guess({
      memory: nav.deviceMemory,
      cores: nav.hardwareConcurrency,
      touch: globalThis.matchMedia?.('(pointer: coarse)').matches,
    }) : 'high'
Object.assign(quality, presets[quality.level])
/** Fixed for the visit: surfaces and smoothing cannot change once built. */
export const plain = quality.level === 'low'

const listeners = new Set()
export const onQuality = (fn) => { listeners.add(fn) }
export function setLevel(level, scale = 1) {
  Object.assign(quality, presets[level], { level, scale })
  if (quality.choice === 'auto') store(LEARNED, level)
  listeners.forEach((fn) => fn(quality))
}
export function chooseQuality(choice) {
  quality.choice = levels.includes(choice) ? choice : 'auto'
  store(CHOICE, quality.choice)
  setLevel(quality.choice === 'auto' ? quality.level : quality.choice)
}

export function pixelRatio(device, width, height, q = quality) {
  return Math.max(0.5, Math.min(device, q.ratio, Math.sqrt(q.pixels / (width * height))) * q.scale)
}

/**
 * Watches the pace of the game and answers with a gentler or richer setting.
 * `spent` is the time the processor needed; the rest of a slow frame is the
 * graphics chip, which is helped most by drawing fewer pixels.
 */
export function governor(level = 'high', scale = 1) {
  const SLOW = 1000 / 48, SMOOTH = 1000 / 56
  let time = 0, work = 0, frames = 0, quiet = 2500, smooth = 0
  // Once a richer setting has proved too slow, wait longer before trying again.
  let patience = 15000
  let raised = false
  function answer(next, nextScale) {
    level = next
    scale = nextScale
    quiet = 1500
    smooth = 0
    return { level, scale }
  }
  return {
    get level() { return level },
    /** Loading, travelling and menus say nothing about the usual pace. */
    rest(ms = 1500) {
      quiet = Math.max(quiet, ms)
      time = work = frames = 0
    },
    reset(nextLevel, nextScale = 1) {
      level = nextLevel
      scale = nextScale
      this.rest()
    },
    step(elapsed, spent) {
      if (quiet > 0) {
        quiet -= elapsed
        return null
      }
      if (elapsed > 400) return null // another tab or window had the screen
      time += elapsed
      work += spent
      frames++
      if (time < 1500) return null
      const pace = time / frames, busy = work / frames
      time = work = frames = 0
      // Some phones hold every page to 30 pictures a second to save power.
      const capped = Math.abs(pace - 1000 / 30) < 0.8 && busy < 11
      if (pace > SLOW && !capped) {
        smooth = 0
        const i = levels.indexOf(level)
        if (raised) patience = Math.min(patience * 3, 600000)
        raised = false
        if (busy < pace * 0.55 && scale > 0.75) return answer(level, scale > 0.9 ? 0.85 : 0.7)
        if (i > 0) return answer(levels[i - 1], 1)
        if (scale > 0.55) return answer(level, Math.max(0.55, scale - 0.15))
        return null
      }
      if (pace > SMOOTH) {
        smooth = 0
        return null
      }
      smooth += 1500
      if (smooth < patience || busy > 9) return null
      raised = true
      if (scale < 1) return answer(level, Math.min(1, scale + 0.15))
      const i = levels.indexOf(level)
      if (i < levels.length - 1) return answer(levels[i + 1], 0.85)
      return null
    },
  }
}
