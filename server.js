import { fireworkRegistry } from './src/fireworkRegistry.js'
import { nearbySeating } from './src/seating.js'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { pageStore } from './page.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { buildDist } from './build.mjs'
import { bounds } from './src/bounds.js'
import { createStorage } from './src/storage.js'
import { sanitizeAvatar } from './src/avatar.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function loadDotEnv() {
  try {
    const raw = readFileSync(path.join(__dirname, '.env'), 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const clean = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed
      const eq = clean.indexOf('=')
      if (eq <= 0) continue
      const key = clean.slice(0, eq).trim()
      let val = clean.slice(eq + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val
      }
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      console.warn('[env] Failed to read .env:', err?.message || err)
    }
  }
}

loadDotEnv()

const DIST_HTML = path.join(__dirname, 'dist', 'index.html')
const PORT = Number(process.env.PORT || 3000)
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || ''

const DEFAULT_STATE = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  rotY: 0,
  speed: 0,
  air: false,
  swimming: false,
  room: -1,
  boatId: null,
  seat: -1,
})

const DEFAULT_VOICE = Object.freeze({
  muted: true,
  speaking: false,
  voiceReady: false,
})

const EVENT_SPOTS = [
  { id: 'sakura', name: 'King’s Landing Lantern Gathering', x: 0, z: 20 },
  { id: 'shrine', name: 'Dragonstone Blessing', x: 0, z: 58 },
  { id: 'falls', name: 'Highgarden Chorus', x: -85, z: -2 },
  { id: 'summit', name: 'The Eyrie Beacon', x: -5, z: -286 },
]

const ALLOWED_EMOTES = new Set(['wave', 'dance', 'bow', 'cheer', 'sit', 'lantern'])
const ALLOWED_REACTIONS = new Set(['❤️', '❤', '🌸', '👏', '✨', '🏮', '👋', '😊', '🎉', '💫'])
const ALLOWED_REPORT_REASONS = new Set(['spam', 'harassment', 'inappropriate_name', 'other'])

const MOVE_WINDOW_MS = 1000
const MOVE_MAX_MESSAGES = 40
const CHAT_WINDOW_MS = 4000
const CHAT_MAX_MESSAGES = 6
const EMOTE_WINDOW_MS = 4000
const EMOTE_MAX_MESSAGES = 10
const REPORT_WINDOW_MS = 60000
const REPORT_MAX_COUNT = 3
const EVENT_WINDOW_MS = 15000
const EVENT_MAX_STARTS = 2
const BOAT_BOARD_WINDOW_MS = 4000
const BOAT_BOARD_MAX = 5
const NEARBY_RADIUS_M = 35
const MAX_BOAT_ID = 15
const MAX_BOAT_PASSENGERS = 3
const EVENT_RADIUS_M = 12
const EVENT_REQUIRED_PLAYERS = 2
const EVENT_CLEAR_DELAY_MS = 12000

// WebRTC voice needs a TURN relay for players behind strict NATs. Configure with
// TURN_URLS (comma separated) plus either TURN_USERNAME + TURN_CREDENTIAL (static,
// e.g. Metered/Twilio) or TURN_SECRET (coturn use-auth-secret, short-lived logins).
function buildIceServers() {
  const servers = [{ urls: 'stun:stun.l.google.com:19302' }]
  const urls = (process.env.TURN_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean)
  if (!urls.length) return servers
  if (process.env.TURN_SECRET) {
    const username = String(Math.floor(Date.now() / 1000) + 6 * 3600)
    const credential = createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64')
    servers.push({ urls, username, credential })
  } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    servers.push({ urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL })
  } else {
    console.warn('[voice] TURN_URLS is set but no TURN credentials were provided; ignoring TURN.')
  }
  return servers
}

const storage = createStorage()
await storage.init()

const players = new Map()
const socketsByPlayerId = new Map()
const boats = new Map()
// Horses that are ridden or were left away from their post.
const horses = new Map()
const HORSE_HOME_MS = 5 * 60 * 1000
const sharedLanterns = new Set(storage.getSharedLanterns())
const moveRateLimits = new Map()
const chatRateLimits = new Map()
const fireworks = fireworkRegistry()
const fireworkRates = new Map()
const emoteRateLimits = new Map()
const reportRateLimits = new Map()
const eventRateLimits = new Map()
const boatRateLimits = new Map()
const horseRateLimits = new Map()
let worldEvent = null
let worldEventClearTimer = null
let nextSpotIndex = 0
let pendingBuild = null

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

const page = pageStore(DIST_HTML)
async function getPage(encodings) {
  try {
    return await page.get(encodings)
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err
    pendingBuild ??= buildDist().finally(() => {
      pendingBuild = null
    })
    await pendingBuild
    return await page.get(encodings)
  }
}

function sanitizeSessionId(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) return null
  return trimmed
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return null
  const clean = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length < 2 || clean.length > 20) return null
  return clean
}

function isValidBoatId(id) {
  return Number.isInteger(id) && id >= 0 && id <= MAX_BOAT_ID
}

function isValidSeat(seat) {
  return Number.isInteger(seat) && seat >= -1 && seat < MAX_BOAT_PASSENGERS
}

function sanitizeFoundList(raw) {
  if (!Array.isArray(raw)) return []
  const out = new Set()
  for (const item of raw) {
    if (Number.isInteger(item) && item >= 0 && item <= 6) out.add(item)
  }
  return Array.from(out).sort((a, b) => a - b)
}

function sanitizeVisitedList(raw) {
  const out = new Set(['King’s Landing'])
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        const clean = item.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 48)
        if (clean) out.add(clean)
      }
      if (out.size >= 50) break
    }
  }
  return Array.from(out)
}

function sanitizeInitialState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return {
    x: typeof s.x === 'number' && Number.isFinite(s.x) ? clamp(s.x, bounds.west, bounds.east) : DEFAULT_STATE.x,
    y: typeof s.y === 'number' && Number.isFinite(s.y) ? clamp(s.y, -10, 180) : DEFAULT_STATE.y,
    z: typeof s.z === 'number' && Number.isFinite(s.z) ? clamp(s.z, bounds.north, bounds.south) : DEFAULT_STATE.z,
    rotY: typeof s.rotY === 'number' && Number.isFinite(s.rotY) ? s.rotY : DEFAULT_STATE.rotY,
    speed:
      typeof s.speed === 'number' && Number.isFinite(s.speed)
        ? clamp(s.speed, 0, 16)
        : DEFAULT_STATE.speed,
    air: typeof s.air === 'boolean' ? s.air : DEFAULT_STATE.air,
    swimming: typeof s.swimming === 'boolean' ? s.swimming : DEFAULT_STATE.swimming,
    room: Number.isInteger(s.room) && s.room >= -1 && s.room <= 30 ? s.room : DEFAULT_STATE.room,
    boatId: isValidBoatId(s.boatId) ? s.boatId : DEFAULT_STATE.boatId,
    seat: isValidSeat(s.seat) ? s.seat : DEFAULT_STATE.seat,
  }
}

function isValidMoveState(s) {
  if (
    s === null ||
    typeof s !== 'object' ||
    typeof s.x !== 'number' ||
    !Number.isFinite(s.x) ||
    typeof s.y !== 'number' ||
    !Number.isFinite(s.y) ||
    typeof s.z !== 'number' ||
    !Number.isFinite(s.z) ||
    typeof s.rotY !== 'number' ||
    !Number.isFinite(s.rotY) ||
    typeof s.speed !== 'number' ||
    !Number.isFinite(s.speed) ||
    typeof s.air !== 'boolean' ||
    typeof s.swimming !== 'boolean' ||
    !Number.isInteger(s.room) ||
    s.room < -1 ||
    s.room > 30
  ) {
    return false
  }
  if (s.boatId !== undefined && s.boatId !== null && !isValidBoatId(s.boatId)) return false
  if (s.seat !== undefined && !isValidSeat(s.seat)) return false
  return true
}

function allowAction(store, key, windowMs, maxCount) {
  const now = Date.now()
  const recent = (store.get(key) || []).filter((ts) => now - ts < windowMs)
  if (recent.length >= maxCount) {
    store.set(key, recent)
    return false
  }
  recent.push(now)
  store.set(key, recent)
  return true
}

function getFestivalPayload(lastLitBy = null, lastIndex = null) {
  const payload = {
    sharedLanterns: Array.from(sharedLanterns).sort((a, b) => a - b),
    total: 7,
  }
  if (lastLitBy !== null) {
    payload.lastLitBy = lastLitBy
    payload.lastIndex = lastIndex
  }
  return payload
}

function getWorldEventPayload() {
  return worldEvent ? { ...worldEvent, participants: [...worldEvent.participants] } : null
}

function isHorseSpot(p) {
  return Boolean(p) && ['x', 'z', 'rotY'].every((k) => typeof p[k] === 'number' && Number.isFinite(p[k]))
}

function horsePayload(horse) {
  return { id: horse.id, x: horse.x, z: horse.z, rotY: horse.rotY, riderId: horse.riderId }
}

// Leave a player's horse where it stands. Returns its new state, or null.
function releaseHorse(player, spot = null) {
  if (!player || player.horseId === null || player.horseId === undefined) return null
  const horse = horses.get(player.horseId)
  player.horseId = null
  if (!horse || horse.riderId !== player.id) return null
  if (spot) {
    horse.x = clamp(spot.x, bounds.west, bounds.east)
    horse.z = clamp(spot.z, bounds.north, bounds.south)
    horse.rotY = spot.rotY
  }
  horse.riderId = null
  horse.leftAt = Date.now()
  return horsePayload(horse)
}

setInterval(() => {
  for (const horse of horses.values()) {
    if (horse.riderId !== null || Date.now() - horse.leftAt < HORSE_HOME_MS) continue
    horses.delete(horse.id)
    io.to('joined').emit('horse:state', { id: horse.id, home: true, riderId: null })
  }
}, 30000).unref()

function cloneBoat(boat) {
  return {
    id: boat.id,
    x: boat.x,
    z: boat.z,
    rotY: boat.rotY,
    driverId: boat.driverId,
    passengers: [...boat.passengers],
  }
}

function securityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    ...extra,
  }
}

function isAdminAuthorized(req) {
  if (!ADMIN_TOKEN) return false
  const auth = req.headers.authorization || ''
  if (!auth.startsWith('Bearer ')) return false
  const candidate = Buffer.from(auth.slice(7))
  const expected = Buffer.from(ADMIN_TOKEN)
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

async function readJsonBody(req, maxBytes = 4096) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) throw new Error('Request body too large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

const httpServer = createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0]

  if (pathname.startsWith('/favicon')) {
    res.writeHead(204, securityHeaders()).end()
    return
  }

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(
      200,
      securityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    )
    res.end(
      JSON.stringify({
        ok: true,
        uptimeSec: Math.floor(process.uptime()),
        storageMode: storage.getMode(),
        players: players.size,
        boats: boats.size,
        sharedLanterns: sharedLanterns.size,
        savedProfiles: storage.getSavedProfileCount(),
        reportCount: storage.getReports().length,
      }),
    )
    return
  }

  if (ADMIN_TOKEN && pathname.startsWith('/api/moderation/')) {
    if (!isAdminAuthorized(req)) {
      res.writeHead(
        401,
        securityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      )
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }))
      return
    }

    if (req.method === 'GET' && pathname === '/api/moderation/reports') {
      res.writeHead(
        200,
        securityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      )
      res.end(
        JSON.stringify({
          ok: true,
          reports: storage.getReports(),
          bannedNames: storage.getBannedNames(),
        }),
      )
      return
    }

    if (req.method === 'POST' && pathname === '/api/moderation/ban') {
      try {
        const body = await readJsonBody(req)
        const name = sanitizeName(body?.name)
        const banned = Boolean(body?.banned)
        if (!name) {
          res.writeHead(400, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }))
          res.end(JSON.stringify({ ok: false, error: 'Invalid traveler name.' }))
          return
        }
        storage.setBanned(name, banned)
        await storage.flush()
        const key = name.toLowerCase()
        if (banned) {
          for (const p of players.values()) {
            if (p.name.toLowerCase() === key) {
              socketsByPlayerId.get(p.id)?.disconnect(true)
            }
          }
        }
        res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }))
        res.end(JSON.stringify({ ok: true, name: key, banned }))
      } catch (err) {
        res.writeHead(400, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }))
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Bad request' }))
      }
      return
    }
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/') {
    try {
      const { body, encoding, etag } = await getPage(req.headers['accept-encoding'])
      // Browsers keep the game but ask each visit whether it has changed.
      const headers = securityHeaders({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        Vary: 'Accept-Encoding',
        ETag: etag,
        ...(encoding && { 'Content-Encoding': encoding }),
      })
      if (req.headers['if-none-match']?.split(/\s*,\s*/).includes(etag)) {
        res.writeHead(304, headers)
        res.end()
        return
      }
      res.writeHead(200, { ...headers, 'Content-Length': body.length })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch (err) {
      res.writeHead(500, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }))
      res.end(err?.message || 'Failed to serve game')
    }
    return
  }

  res.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }))
  res.end('Not found')
})

const io = new Server(httpServer, {
  cors: { origin: false },
})

function syncPlayerSeats(boat) {
  if (boat.driverId && players.has(boat.driverId)) {
    const driver = players.get(boat.driverId)
    driver.boatId = boat.id
    driver.seat = -1
  }
  boat.passengers.forEach((pid, idx) => {
    const p = players.get(pid)
    if (p) {
      p.boatId = boat.id
      p.seat = idx
    }
  })
}

function removePlayerFromBoat(playerId, boat) {
  let changed = false
  if (boat.driverId === playerId) {
    boat.driverId = boat.passengers.length > 0 ? boat.passengers.shift() : null
    changed = true
  } else if (boat.passengers.includes(playerId)) {
    boat.passengers = boat.passengers.filter((id) => id !== playerId)
    changed = true
  }
  if (changed) {
    syncPlayerSeats(boat)
    const p = players.get(playerId)
    if (p && p.boatId === boat.id) {
      p.boatId = null
      p.seat = -1
    }
  }
  return changed
}

function removePlayerFromAllBoats(playerId, exceptBoatId = null) {
  const changedBoats = []
  for (const boat of boats.values()) {
    if (exceptBoatId !== null && boat.id === exceptBoatId) continue
    if (removePlayerFromBoat(playerId, boat)) {
      changedBoats.push(cloneBoat(boat))
    }
  }
  return changedBoats
}

function updateWorldEventParticipants(forceBroadcast = false) {
  if (!worldEvent || !worldEvent.active || worldEvent.completed) return
  const next = []
  for (const p of players.values()) {
    if (p.room < 0 && Math.hypot(p.x - worldEvent.x, p.z - worldEvent.z) <= worldEvent.radius) {
      next.push(p.id)
    }
  }
  next.sort()

  const prev = worldEvent.participants
  const changed = next.length !== prev.length || next.some((id, idx) => id !== prev[idx])

  if (!changed && !forceBroadcast) return

  worldEvent.participants = next
  if (worldEvent.participants.length >= worldEvent.required) {
    worldEvent.completed = true
    worldEvent.completedAt = Date.now()
    storage.incrementStat('eventsCompleted')
    if (worldEventClearTimer) clearTimeout(worldEventClearTimer)
    worldEventClearTimer = setTimeout(() => {
      worldEventClearTimer = null
      if (worldEvent && worldEvent.active) {
        worldEvent.active = false
        io.to('joined').emit('world:event', getWorldEventPayload())
      }
    }, EVENT_CLEAR_DELAY_MS)
  }

  io.to('joined').emit('world:event', getWorldEventPayload())
}

io.on('connection', (socket) => {
  let activePlayerId = null

  function getActivePlayer() {
    if (!activePlayerId || socketsByPlayerId.get(activePlayerId) !== socket) return null
    return players.get(activePlayerId) || null
  }

  socket.on('player:join', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const name = sanitizeName(payload?.name)
    if (!name) {
      reply({ ok: false, error: 'Name must be 2 to 20 characters.' })
      return
    }

    if (storage.isBanned(name)) {
      reply({ ok: false, error: 'That traveler name is not permitted in the valley.' })
      return
    }

    const sessionId = sanitizeSessionId(payload?.sessionId)
    const id = sessionId || socket.id
    const normalizedName = name.toLowerCase()

    for (const existing of players.values()) {
      if (existing.id !== id && existing.name.toLowerCase() === normalizedName) {
        reply({ ok: false, error: 'That traveler name is already online. Choose another name.' })
        return
      }
    }

    const prevSocket = socketsByPlayerId.get(id)
    const prevPlayer = players.get(id)

    activePlayerId = id
    socketsByPlayerId.set(id, socket)

    if (prevSocket && prevSocket.id !== socket.id) {
      prevSocket.disconnect(true)
    }

    const saved = storage.getProfile(name)
    const returning = Boolean(saved)
    const mergedFound = sanitizeFoundList([
      ...(saved?.found || []),
      ...(Array.isArray(payload?.found) ? payload.found : []),
    ])
    const mergedVisited = sanitizeVisitedList([
      ...(saved?.visited || ['King’s Landing']),
      ...(Array.isArray(payload?.visited) ? payload.visited : []),
    ])

    const state = sanitizeInitialState(payload?.state)
    const avatar = sanitizeAvatar(payload?.avatar ?? saved?.avatar ?? prevPlayer?.avatar)
    const visits = (saved?.stats?.visits || 0) + (prevPlayer ? 0 : 1)
    const savedProfile = storage.saveProfile({
      key: normalizedName,
      name,
      avatar,
      found: mergedFound,
      visited: mergedVisited,
      stats: { visits, lastSeen: Date.now() },
    })

    if (!prevPlayer) {
      storage.incrementStat('totalJoins')
    }

    const strayHorse = releaseHorse(prevPlayer)
    if (strayHorse) io.to('joined').emit('horse:state', strayHorse)

    const playerObj = {
      id,
      name,
      ...state,
      horseId: null,
      avatar,
      seatId: null,
      emote: null,
      voice: { ...DEFAULT_VOICE },
    }
    players.set(id, playerObj)
    socket.join('joined')

    reply({
      ok: true,
      id,
      serverTime: Date.now(),
      iceServers: buildIceServers(),
      fireworks: fireworks.snapshot(Date.now()),
      players: Array.from(players.values()),
      boats: Array.from(boats.values(), cloneBoat),
      horses: Array.from(horses.values(), horsePayload),
      festival: getFestivalPayload(),
      worldEvent: getWorldEventPayload(),
      profile: {
        name: savedProfile.name,
        avatar: savedProfile.avatar,
        found: savedProfile.found,
        visited: savedProfile.visited,
        returning,
        visits: savedProfile.stats.visits,
      },
    })
    socket.broadcast.emit('player:joined', playerObj)
  })

  socket.on('firework:clock', (ack) => {
    if (getActivePlayer() && typeof ack === 'function') ack(Date.now())
  })
  socket.on('firework:change', (request, ack) => {
    if (typeof ack !== 'function') return
    const player = getActivePlayer()
    if (!player || !allowAction(fireworkRates, player.id, 5000, 16))
      return ack({ ok: false, error: 'Please wait before changing fireworks.' })
    try {
      const change = fireworks.change(player, request, Date.now())
      io.to('joined').emit('firework:update', change)
      ack({ ok: true })
    } catch (error) {
      ack({ ok: false, error: error.message })
    }
  })

  socket.on('player:progress', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }
    const saved = storage.getProfile(player.name)
    const mergedFound = sanitizeFoundList([
      ...(saved?.found || []),
      ...(Array.isArray(payload?.found) ? payload.found : []),
    ])
    const mergedVisited = sanitizeVisitedList([
      ...(saved?.visited || ['King’s Landing']),
      ...(Array.isArray(payload?.visited) ? payload.visited : []),
    ])
    const updated = storage.saveProfile({
      key: player.name.toLowerCase(),
      name: player.name,
      avatar: player.avatar,
      found: mergedFound,
      visited: mergedVisited,
      stats: {
        visits: saved?.stats?.visits || 1,
        lastSeen: Date.now(),
      },
    })
    reply({
      ok: true,
      profile: {
        name: updated.name,
        avatar: updated.avatar,
        found: updated.found,
        visited: updated.visited,
        returning: true,
        visits: updated.stats.visits,
      },
    })
  })

  socket.on('player:avatar', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }
    player.avatar = sanitizeAvatar(payload)
    const saved = storage.getProfile(player.name)
    storage.saveProfile({
      key: player.name.toLowerCase(),
      name: player.name,
      avatar: player.avatar,
      found: saved?.found || [],
      visited: saved?.visited || ['King’s Landing'],
      stats: {
        visits: saved?.stats?.visits || 1,
        lastSeen: Date.now(),
      },
    })
    reply({ ok: true, avatar: player.avatar })
    socket.broadcast.emit('player:avatar', { id: player.id, avatar: player.avatar })
  })

  socket.on('player:sit', (_, ack) => {
    if (typeof ack !== 'function') return
    const player = getActivePlayer()
    if (!player) return ack({ ok: false, error: 'Join the valley first.' })
    if (player.seatId) return ack({ ok: true, seatId: player.seatId })
    if (!allowAction(moveRateLimits, player.id, MOVE_WINDOW_MS, MOVE_MAX_MESSAGES))
      return ack({ ok: false, error: 'Please wait before sitting again.' })

    // Assign synchronously from live players so two travelers cannot claim one spot.
    const choice = nearbySeating(player, players.values())
    if (!choice) return ack({ ok: false, error: 'Move closer to a seat.' })
    if (!choice.seat) return ack({ ok: false, error: 'All seats here are taken.' })
    const { id, x, y, z, rotY } = choice.seat
    Object.assign(player, { x, y, z, rotY, speed: 0, seatId: id, emote: null })
    broadcastMove(player)
    ack({ ok: true, seatId: id })
  })

  socket.on('player:move', (state) => {
    const player = getActivePlayer()
    if (!player || !isValidMoveState(state)) return
    if (!allowAction(moveRateLimits, player.id, MOVE_WINDOW_MS, MOVE_MAX_MESSAGES)) return

    // Seated clients pause movement updates until they stand or travel.
    player.seatId = null
    player.x = clamp(state.x, bounds.west, bounds.east)
    player.y = clamp(state.y, -10, 180)
    player.z = clamp(state.z, bounds.north, bounds.south)
    player.rotY = state.rotY
    player.speed = clamp(state.speed, 0, 16)
    player.air = state.air
    player.swimming = state.swimming
    player.room = state.room
    if (state.boatId !== undefined) player.boatId = state.boatId
    if (state.seat !== undefined) player.seat = state.seat
    const horse = player.horseId !== null ? horses.get(player.horseId) : null
    if (horse && player.room === -1) {
      horse.x = player.x
      horse.z = player.z
      horse.rotY = player.rotY
    } else if (horse) {
      io.to('joined').emit('horse:state', releaseHorse(player))
    }
    broadcastMove(player)
  })

  function broadcastMove(player) {
    socket.broadcast.emit('player:moved', {
      id: player.id,
      x: player.x,
      y: player.y,
      z: player.z,
      rotY: player.rotY,
      speed: player.speed,
      air: player.air,
      swimming: player.swimming,
      room: player.room,
      boatId: player.boatId,
      seat: player.seat,
      seatId: player.seatId,
      horseId: player.horseId,
    })

    updateWorldEventParticipants()
  }

  socket.on('horse:mount', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) return reply({ ok: false, error: 'Join the valley first.' })
    if (player.seatId || player.boatId !== null || player.room !== -1)
      return reply({ ok: false, error: 'You cannot ride from here.' })
    if (!allowAction(horseRateLimits, player.id, 5000, 10))
      return reply({ ok: false, error: 'Please wait before riding again.' })
    const id = payload?.horseId
    if (!Number.isInteger(id) || id < 0 || id > 63 || !isHorseSpot(payload))
      return reply({ ok: false, error: 'Invalid horse.' })
    const known = horses.get(id)
    if (known && known.riderId !== null && known.riderId !== player.id)
      return reply({ ok: false, error: 'Someone is riding this horse.' })
    if (player.horseId !== null && player.horseId !== id) {
      const left = releaseHorse(player)
      if (left) io.to('joined').emit('horse:state', left)
    }
    const horse = {
      id,
      x: clamp(payload.x, bounds.west, bounds.east),
      z: clamp(payload.z, bounds.north, bounds.south),
      rotY: payload.rotY,
      riderId: player.id,
      leftAt: 0,
    }
    horses.set(id, horse)
    player.horseId = id
    io.to('joined').emit('horse:state', horsePayload(horse))
    reply({ ok: true, horse: horsePayload(horse) })
  })

  socket.on('horse:dismount', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) return reply({ ok: false, error: 'Join the valley first.' })
    const left = releaseHorse(player, isHorseSpot(payload) ? payload : null)
    if (left) {
      const stand = payload?.stand
      if (stand && Number.isFinite(stand.x) && Number.isFinite(stand.z)) left.stand = { x: stand.x, z: stand.z, id: player.id }
      io.to('joined').emit('horse:state', left)
    }
    reply({ ok: true })
  })

  socket.on('boat:board', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }

    if (player.seatId) return reply({ ok: false, error: 'Stand up before boarding.' })
    if (player.horseId !== null) return reply({ ok: false, error: 'Dismount before boarding.' })
    if (!allowAction(boatRateLimits, player.id, BOAT_BOARD_WINDOW_MS, BOAT_BOARD_MAX)) {
      reply({ ok: false, error: 'Please wait before boarding again.' })
      return
    }

    const boatId = payload?.boatId
    const x = payload?.x
    const z = payload?.z
    const rotY = payload?.rotY
    if (
      !isValidBoatId(boatId) ||
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      typeof z !== 'number' ||
      !Number.isFinite(z) ||
      typeof rotY !== 'number' ||
      !Number.isFinite(rotY)
    ) {
      reply({ ok: false, error: 'Invalid boat state.' })
      return
    }

    const changedOtherBoats = removePlayerFromAllBoats(player.id, boatId)
    for (const changed of changedOtherBoats) {
      io.to('joined').emit('boat:state', changed)
    }

    let boat = boats.get(boatId)
    if (!boat) {
      boat = {
        id: boatId,
        x: clamp(x, bounds.west, bounds.east),
        z: clamp(z, bounds.north, bounds.south),
        rotY,
        driverId: null,
        passengers: [],
      }
      boats.set(boatId, boat)
    }

    let role
    let seat
    if (!boat.driverId || boat.driverId === player.id) {
      boat.driverId = player.id
      role = 'driver'
      seat = -1
    } else if (boat.passengers.includes(player.id)) {
      role = 'passenger'
      seat = boat.passengers.indexOf(player.id)
    } else if (boat.passengers.length < MAX_BOAT_PASSENGERS) {
      boat.passengers.push(player.id)
      role = 'passenger'
      seat = boat.passengers.length - 1
    } else {
      reply({ ok: false, error: 'Boat is full.' })
      return
    }

    player.boatId = boatId
    player.seat = seat
    const snapshot = cloneBoat(boat)

    io.to('joined').emit('boat:state', snapshot)
    reply({ ok: true, role, seat, boat: snapshot })
  })

  socket.on('boat:move', (payload) => {
    const player = getActivePlayer()
    if (!player || !payload || typeof payload !== 'object') return

    const { boatId, x, z, rotY } = payload
    if (
      !isValidBoatId(boatId) ||
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      typeof z !== 'number' ||
      !Number.isFinite(z) ||
      typeof rotY !== 'number' ||
      !Number.isFinite(rotY)
    ) {
      return
    }

    const boat = boats.get(boatId)
    if (!boat || boat.driverId !== player.id) return

    boat.x = clamp(x, bounds.west, bounds.east)
    boat.z = clamp(z, bounds.north, bounds.south)
    boat.rotY = rotY

    socket.broadcast.to('joined').emit('boat:moved', {
      boatId,
      x: boat.x,
      z: boat.z,
      rotY: boat.rotY,
    })
  })

  socket.on('boat:disembark', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }

    const boatId = isValidBoatId(payload?.boatId) ? payload.boatId : player.boatId
    if (!isValidBoatId(boatId)) {
      player.boatId = null
      player.seat = -1
      reply({ ok: true, boat: null })
      return
    }

    const boat = boats.get(boatId)
    if (!boat) {
      player.boatId = null
      player.seat = -1
      reply({ ok: true, boat: null })
      return
    }

    removePlayerFromBoat(player.id, boat)
    player.boatId = null
    player.seat = -1

    const snapshot = cloneBoat(boat)
    io.to('joined').emit('boat:state', snapshot)
    reply({ ok: true, boat: snapshot })
  })

  socket.on('lantern:lit', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }

    const index = payload?.index
    if (!Number.isInteger(index) || index < 0 || index > 6) {
      reply({ ok: false, error: 'Invalid lantern index.' })
      return
    }

    sharedLanterns.add(index)
    storage.addSharedLantern(index)

    const saved = storage.getProfile(player.name)
    storage.saveProfile({
      key: player.name.toLowerCase(),
      name: player.name,
      avatar: player.avatar,
      found: sanitizeFoundList([...(saved?.found || []), index]),
      visited: saved?.visited || ['King’s Landing'],
      stats: {
        visits: saved?.stats?.visits || 1,
        lastSeen: Date.now(),
      },
    })

    const festival = getFestivalPayload(player.name, index)
    io.to('joined').emit('world:festival', festival)
    reply({ ok: true, festival })
  })

  socket.on('event:start', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }

    if (worldEvent && worldEvent.active && !worldEvent.completed) {
      reply({ ok: true, event: getWorldEventPayload() })
      return
    }

    if (!allowAction(eventRateLimits, player.id, EVENT_WINDOW_MS, EVENT_MAX_STARTS)) {
      reply({ ok: false, error: 'Please wait before starting another gathering.' })
      return
    }

    if (worldEventClearTimer) {
      clearTimeout(worldEventClearTimer)
      worldEventClearTimer = null
    }

    let spot = null
    if (typeof payload?.spotId === 'string') {
      spot = EVENT_SPOTS.find((s) => s.id === payload.spotId) || null
    }
    if (!spot) {
      spot = EVENT_SPOTS[nextSpotIndex % EVENT_SPOTS.length]
      nextSpotIndex++
    }

    worldEvent = {
      active: true,
      id: spot.id,
      name: spot.name,
      x: spot.x,
      z: spot.z,
      radius: EVENT_RADIUS_M,
      participants: [],
      required: EVENT_REQUIRED_PLAYERS,
      completed: false,
      startedBy: player.name,
      startedAt: Date.now(),
    }

    updateWorldEventParticipants(true)
    reply({ ok: true, event: getWorldEventPayload() })
  })

  socket.on('event:clear', (ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley first.' })
      return
    }
    if (worldEventClearTimer) {
      clearTimeout(worldEventClearTimer)
      worldEventClearTimer = null
    }
    if (worldEvent && worldEvent.active) {
      worldEvent.active = false
      io.to('joined').emit('world:event', getWorldEventPayload())
    }
    reply({ ok: true, event: getWorldEventPayload() })
  })

  socket.on('player:emote', (payload) => {
    const player = getActivePlayer()
    if (!player || !payload || typeof payload !== 'object') return

    const rawEmote = payload.emote
    const rawReaction = payload.reaction

    let emote = null
    if (rawEmote !== null && rawEmote !== undefined) {
      if (typeof rawEmote !== 'string' || !ALLOWED_EMOTES.has(rawEmote)) return
      emote = rawEmote
    }

    let reaction = null
    if (rawReaction !== null && rawReaction !== undefined) {
      if (typeof rawReaction !== 'string' || !ALLOWED_REACTIONS.has(rawReaction)) return
      reaction = rawReaction
    }

    if (!allowAction(emoteRateLimits, player.id, EMOTE_WINDOW_MS, EMOTE_MAX_MESSAGES)) return

    if (emote !== null || reaction === null) {
      player.emote = emote
    }

    io.to('joined').emit('player:emote', {
      id: player.id,
      emote,
      reaction,
      ts: Date.now(),
    })
  })

  socket.on('voice:state', (payload) => {
    const player = getActivePlayer()
    if (!player || !payload || typeof payload !== 'object') return

    const nextVoice = {
      muted: typeof payload.muted === 'boolean' ? payload.muted : player.voice.muted,
      speaking: typeof payload.speaking === 'boolean' ? payload.speaking : player.voice.speaking,
      voiceReady:
        typeof payload.voiceReady === 'boolean' ? payload.voiceReady : player.voice.voiceReady,
    }
    player.voice = nextVoice

    socket.broadcast.emit('voice:state', {
      id: player.id,
      ...nextVoice,
    })
  })

  socket.on('voice:signal', (payload) => {
    const player = getActivePlayer()
    if (!player || !payload || typeof payload !== 'object') return

    const to = typeof payload.to === 'string' ? payload.to : ''
    if (!to || to === player.id || !players.has(to)) return

    const signal = payload.signal
    if (signal === null || typeof signal !== 'object' || Array.isArray(signal)) return

    const targetSocket = socketsByPlayerId.get(to)
    if (!targetSocket) return

    io.to(targetSocket.id).emit('voice:signal', {
      from: player.id,
      signal,
    })
  })

  socket.on('player:report', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley before reporting.' })
      return
    }

    const targetId = typeof payload?.targetId === 'string' ? payload.targetId.trim() : ''
    if (!targetId || targetId === player.id) {
      reply({ ok: false, error: 'Invalid target player.' })
      return
    }

    const reason = typeof payload?.reason === 'string' ? payload.reason : ''
    if (!ALLOWED_REPORT_REASONS.has(reason)) {
      reply({ ok: false, error: 'Invalid report reason.' })
      return
    }

    const details =
      typeof payload?.details === 'string'
        ? payload.details.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 200)
        : ''

    if (!allowAction(reportRateLimits, player.id, REPORT_WINDOW_MS, REPORT_MAX_COUNT)) {
      reply({ ok: false, error: 'Too many reports. Please wait a minute.' })
      return
    }

    const targetPlayer = players.get(targetId)
    const entry = {
      id: storage.getReports().length + 1,
      reporterId: player.id,
      reporterName: player.name,
      targetId,
      targetName: targetPlayer?.name || null,
      reason,
      details,
      ts: Date.now(),
    }
    storage.addReport(entry)

    console.warn(
      `[report] ${player.name} (${player.id}) reported ${entry.targetName || targetId}: ${reason}${details ? ' — ' + details : ''}`,
    )
    reply({ ok: true })
  })

  socket.on('chat:send', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {}
    const player = getActivePlayer()
    if (!player) {
      reply({ ok: false, error: 'Join the valley before chatting.' })
      return
    }

    const channel = payload?.channel
    if (channel !== 'global' && channel !== 'nearby') {
      reply({ ok: false, error: 'Invalid chat channel.' })
      return
    }

    const rawText = typeof payload?.text === 'string' ? payload.text : ''
    const text = rawText.replace(/[\u0000-\u001F\u007F]/g, '').trim()
    if (text.length < 1 || text.length > 240) {
      reply({ ok: false, error: 'Message must be 1 to 240 characters.' })
      return
    }

    if (!allowAction(chatRateLimits, player.id, CHAT_WINDOW_MS, CHAT_MAX_MESSAGES)) {
      reply({ ok: false, error: 'Sending too fast. Please wait a moment.' })
      return
    }

    const msg = {
      id: player.id,
      name: player.name,
      channel,
      text,
      ts: Date.now(),
    }

    if (channel === 'global') {
      io.to('joined').emit('chat:message', msg)
    } else {
      for (const [targetId, targetPlayer] of players) {
        const targetSocket = socketsByPlayerId.get(targetId)
        if (!targetSocket) continue
        if (
          targetId === player.id ||
          (targetPlayer.room === player.room &&
            Math.hypot(targetPlayer.x - player.x, targetPlayer.z - player.z) <= NEARBY_RADIUS_M)
        ) {
          targetSocket.emit('chat:message', msg)
        }
      }
    }

    reply({ ok: true })
  })

  socket.on('disconnect', () => {
    if (!activePlayerId || socketsByPlayerId.get(activePlayerId) !== socket) return
    const player = players.get(activePlayerId)
    const changedBoats = removePlayerFromAllBoats(activePlayerId)
    const leftHorse = releaseHorse(player)
    if (leftHorse) io.to('joined').emit('horse:state', leftHorse)
    socketsByPlayerId.delete(activePlayerId)
    players.delete(activePlayerId)
    fireworkRates.delete(activePlayerId)
    for (const removed of fireworks.leave(activePlayerId)) io.to('joined').emit('firework:update', { removed })

    for (const boat of changedBoats) {
      io.to('joined').emit('boat:state', boat)
    }
    if (player) {
      socket.broadcast.emit('player:left', { id: player.id, name: player.name })
    }
    updateWorldEventParticipants()
  })
})

let shuttingDown = false
async function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`Shutting down The Seven Kingdoms server (${signal})...`)
  try {
    await storage.flush()
  } catch (err) {
    console.error('Error flushing storage on shutdown:', err)
  }
  io.close(() => {
    httpServer.close(() => process.exit(0))
  })
  setTimeout(() => process.exit(0), 2000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`The Seven Kingdoms server listening on http://0.0.0.0:${PORT}`)
  console.log(`[storage] mode=${storage.getMode()}`)
})
