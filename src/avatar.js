// Shared description of a traveler's look. The client, the server and saved
// profiles all pass avatars through sanitizeAvatar, so every field always has
// a valid value and older saves keep working.

export const BODIES = ['male', 'female']
export const FACE_SHAPES = ['natural', 'angular', 'soft']
export const EYE_COLORS = {
  brown: '#75452a',
  hazel: '#987038',
  green: '#4e795b',
  blue: '#47789b',
  gray: '#7c8993',
}
export const SKIN_TONES = {
  porcelain: '#f3d2bd',
  fair: '#e8b895',
  honey: '#d49a6a',
  olive: '#b5815a',
  brown: '#8d5a3b',
  deep: '#5b3826',
}
export const HAIR_STYLES = ['short', 'parted', 'quiff', 'curly', 'bob', 'waves', 'long', 'braid', 'twinbraids', 'ponytail', 'halfup', 'bun', 'shaved']
export const BEARDS = ['none', 'stubble', 'full']
export const HATS = ['none', 'straw', 'felt', 'hood', 'circlet']
export const TOPS = ['tunic', 'doublet']
export const LOWERS = ['trousers', 'gown']
export const CLOAKS = ['none', 'short', 'long']
export const EMBLEMS = ['none', 'star', 'sun', 'crown', 'tree']
export const SCARVES = ['none', 'scarf']

export const HAIR_COLORS = ['#1c1716', '#3b2418', '#6b3b22', '#8f3a1f', '#c9a25a', '#e6dcc3', '#a9a6a2']
export const CLOTH_COLORS = [
  '#203056', '#7a2330', '#1f5148', '#422b64', '#3a556e', '#8a5624', '#1b1a22',
  '#e8dfca', '#2f4a2a', '#4a1726', '#5a86b0', '#b5677a', '#b79c72', '#6c6f78',
]
export const TRIM_COLORS = ['#ffc66d', '#cfd6e0', '#b07a3c', '#e32628', '#f3ead8', '#22202b']
export const SCARF_COLORS = ['#e32628', '#ffc66d', '#f08cae', '#34a89a', '#f3ead8', '#203056', '#1b1a22']
export const HAT_COLORS = ['#bb743d', '#1e2545', '#5c1824', '#3d2a1c', '#e8dfca', '#2f4a2a', '#6c6f78']
export const BOOT_COLORS = ['#673330', '#1d1930', '#8b5a34', '#4a4a52', '#2d2016']

const MALE = Object.freeze({
  v: 2,
  body: 'male',
  face: 'natural',
  eyes: 'brown',
  skin: 'fair',
  hair: 'short',
  hairColor: '#3b2418',
  beard: 'none',
  hat: 'none',
  hatColor: '#bb743d',
  top: 'tunic',
  topColor: '#203056',
  trim: '#ffc66d',
  lower: 'trousers',
  lowerColor: '#1d1930',
  boots: '#673330',
  cloak: 'long',
  cloakColor: '#203056',
  emblem: 'star',
  scarf: 'scarf',
  scarfColor: '#e32628',
})
const FEMALE = Object.freeze({
  ...MALE,
  body: 'female',
  hair: 'long',
  hairColor: '#6b3b22',
  hat: 'none',
  lower: 'gown',
  lowerColor: '#203056',
  cloak: 'short',
})
export const DEFAULT_AVATAR = MALE
export const defaultAvatar = (body = 'male') => ({ ...(body === 'female' ? FEMALE : MALE) })

// The first version stored three named presets.
const LEGACY_COATS = {
  indigo: '#203056',
  crimson: '#7a2330',
  jade: '#1f5148',
  violet: '#422b64',
  slate: '#3a556e',
  amber: '#8a5624',
}
const LEGACY_SCARVES = {
  crimson: '#e32628',
  gold: '#ffc66d',
  sakura: '#f08cae',
  teal: '#34a89a',
  ivory: '#f3ead8',
}
const LEGACY_HATS = {
  straw: ['straw', '#bb743d'],
  midnight: ['felt', '#1e2545'],
  crimson: ['felt', '#5c1824'],
}

const HEX = /^#[0-9a-f]{6}$/
function color(raw, fallback) {
  if (typeof raw !== 'string') return fallback
  const clean = raw.trim().toLowerCase()
  return HEX.test(clean) ? clean : fallback
}
function choice(raw, list, fallback) {
  return typeof raw === 'string' && list.includes(raw) ? raw : fallback
}

function fromLegacy(a) {
  const out = {}
  const coat = LEGACY_COATS[a.coat] ?? color(a.coat, null)
  if (coat) out.topColor = out.cloakColor = coat
  const scarf = LEGACY_SCARVES[a.scarf] ?? color(a.scarf, null)
  if (scarf) out.scarfColor = scarf
  const hat = LEGACY_HATS[a.hat]
  if (hat) [out.hat, out.hatColor] = hat
  return out
}

export function sanitizeAvatar(raw) {
  let a = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  if (a.v !== 2 && ('coat' in a || Object.hasOwn(LEGACY_HATS, a.hat))) a = { ...a, ...fromLegacy(a) }
  const body = choice(a.body, BODIES, 'male')
  const d = body === 'female' ? FEMALE : MALE
  return {
    v: 2,
    body,
    face: choice(a.face, FACE_SHAPES, d.face),
    eyes: typeof a.eyes === 'string' && Object.hasOwn(EYE_COLORS, a.eyes) ? a.eyes : d.eyes,
    skin: typeof a.skin === 'string' && Object.hasOwn(SKIN_TONES, a.skin) ? a.skin : d.skin,
    hair: choice(a.hair, HAIR_STYLES, d.hair),
    hairColor: color(a.hairColor, d.hairColor),
    beard: body === 'female' ? 'none' : choice(a.beard, BEARDS, d.beard),
    hat: choice(a.hat, HATS, d.hat),
    hatColor: color(a.hatColor, d.hatColor),
    top: choice(a.top, TOPS, d.top),
    topColor: color(a.topColor, d.topColor),
    trim: color(a.trim, d.trim),
    lower: choice(a.lower, LOWERS, d.lower),
    lowerColor: color(a.lowerColor, d.lowerColor),
    boots: color(a.boots, d.boots),
    cloak: choice(a.cloak, CLOAKS, d.cloak),
    cloakColor: color(a.cloakColor, d.cloakColor),
    emblem: choice(a.emblem, EMBLEMS, d.emblem),
    scarf: choice(a.scarf, SCARVES, d.scarf),
    scarfColor: color(a.scarfColor, d.scarfColor),
  }
}

export function avatarKey(raw) {
  if (!raw || typeof raw !== 'object') return ''
  return JSON.stringify(sanitizeAvatar(raw))
}

const FEMALE_HAIR_POOL = [
  'long', 'long', 'waves', 'waves', 'braid', 'braid',
  'twinbraids', 'twinbraids', 'ponytail', 'ponytail',
  'halfup', 'halfup', 'bun', 'bob', 'bob', 'curly', 'parted',
]
const MALE_HAIR_POOL = [
  'short', 'short', 'parted', 'parted', 'quiff', 'quiff',
  'curly', 'shaved', 'long', 'waves', 'ponytail', 'bun', 'halfup',
]

// Villagers and first-time players get a random body. Subsequent rolls keep
// the player's selection, including the matching hair, beard and clothing pools.
export function randomAvatar(random = Math.random, previous = null, selectedBody = previous?.body) {
  const pick = (list) => list[Math.floor(random() * list.length) % list.length]
  const body = BODIES.includes(selectedBody) ? selectedBody : (random() < 0.5 ? 'female' : 'male')
  const female = body === 'female'
  // A new tunic color guarantees a visible change even on two similar rolls.
  const cloth = pick(previous ? CLOTH_COLORS.filter(c => c !== previous.topColor) : CLOTH_COLORS)
  return sanitizeAvatar({
    v: 2,
    body,
    skin: pick(Object.keys(SKIN_TONES)),
    hair: pick(female ? FEMALE_HAIR_POOL : MALE_HAIR_POOL),
    hairColor: pick(HAIR_COLORS.slice(0, 6)),
    beard: female ? 'none' : pick(['none', 'none', 'stubble', 'full']),
    hat: pick(['none', 'none', 'straw', 'felt', 'hood', female ? 'circlet' : 'none']),
    hatColor: pick(HAT_COLORS),
    top: pick(TOPS),
    topColor: cloth,
    trim: pick(TRIM_COLORS),
    lower: female ? pick(['gown', 'gown', 'trousers']) : 'trousers',
    lowerColor: female && random() < 0.5 ? cloth : pick(['#1d1930', '#3d2a1c', '#2f4a2a', '#6c6f78', '#b79c72']),
    boots: pick(BOOT_COLORS),
    cloak: pick(['none', 'none', 'short', 'long']),
    cloakColor: pick(CLOTH_COLORS),
    emblem: pick(EMBLEMS),
    scarf: random() < 0.4 ? 'scarf' : 'none',
    scarfColor: pick(SCARF_COLORS),
    face: pick(FACE_SHAPES),
    eyes: pick(Object.keys(EYE_COLORS)),
  })
}

// A tint for players whose client sent no avatar at all.
export function avatarFromTint(hex) {
  const c = color(typeof hex === 'number' ? '#' + hex.toString(16).padStart(6, '0') : hex, MALE.topColor)
  return sanitizeAvatar({ ...MALE, topColor: c, cloakColor: c })
}
