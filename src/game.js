import './style.css'
import './fireworks.css'
import { createFireworks } from './fireworks.js'
import './panel.css'
import * as T from 'three'
import { V, pi, cos, sin, abs, min, max, clamp, hypot } from './art.js'
import { makeWorld } from './world.js'
import { traveler } from './traveler.js'
import { makeRoom, insideLight } from './rooms.js'
import { bell, caveExit, caveLanding, ceiling } from './hollow.js'
import { guests, spirit } from './people.js'
import { festival } from './details.js'
import { sailing, inBounds } from './sailing.js'
import { interfacePanels } from './interface.js'
import { createNetwork } from './network.js'
import { createChat } from './chat.js'
import { createVoice } from './voice.js'
import { placeName } from './names.js'
import { soundscape } from './audio.js'
import { ground, home, doors, spirits, region, blocked, bridgeRails, nearbyWalls } from './land.js'
import { atPeak, aurora, onMountain, summit, terrainHeight, winter } from './terrain.js'
import { basinAt, lakeArrival, waterLevel } from './headwaters.js'
import { nearbySeating, seats } from './seating.js'
import { avatarKey, sanitizeAvatar } from './avatar.js'
import { wardrobe, saveAvatar } from './wardrobe.js'
import { GALLOP, TROT, steer } from './horseGait.js'
import { stable } from './stable.js'
import { governor, onQuality, pixelRatio, plain, quality, setLevel, softwareRendering } from './quality.js'
import { seeAll } from './batch.js'

const $ = (id) => document.getElementById(id)
const canvas = $('world')
const context = canvas.getContext('webgl2', { antialias: !plain, powerPreference: 'high-performance' })
if (!context) {
  $('loading').lastElementChild.textContent = 'Enable WebGL 2 in your browser to play.'
  throw new Error('WebGL 2 is unavailable')
}
if (quality.choice === 'auto' && quality.level !== 'low' && softwareRendering(context)) setLevel('low')
const renderer = new T.WebGLRenderer({ canvas, context })
renderer.debug.checkShaderErrors = false
const camera = seeAll(new T.PerspectiveCamera(55, 1, 0.065, 1300))
// First-person view puts the camera at the traveler's eyes. The choice is
// remembered, but the chase camera still takes over on boats, seats and
// panoramas, and inside the Hollow whose scares are tuned for it.
const VIEW_KEY = 'lanterns-view-v1'
let firstPerson = false
try {
  firstPerson = localStorage.getItem(VIEW_KEY) === 'first'
} catch {}
function resize() {
  renderer.setPixelRatio(pixelRatio(devicePixelRatio, innerWidth, innerHeight))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = firstPerson ? (camera.aspect < 0.85 ? 82 : 75) : camera.aspect < 0.85 ? 70 : 55
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize', resize)
const pacer = governor(quality.level)
function applyQuality() {
  document.documentElement.dataset.graphics = quality.level
  // A level picked by hand is where automatic control carries on from.
  if (pacer.level !== quality.level) pacer.reset(quality.level, quality.scale)
  resize()
}
applyQuality()
onQuality(applyQuality)
const outside = makeWorld()
const villagers = guests(outside.scene)
const skyLanterns = festival(outside.scene)
const spiritsInWorld = spirits.map((light, i) => {
  if (light.room !== undefined) return
  return spirit(outside.scene, light.x, light.z, ground(light.x, light.z))
})
const music = soundscape($('sound'))
const hero = traveler()
let area = outside
area.scene.add(hero.root, hero.shadow)
const player = V(home.x, ground(home.x, home.z), home.z)
const sea = sailing(outside, hero, player)
const herd = stable(outside.scene, outside.walls)
const focus = player.clone()
let zoom = 7.45
let boomLength = zoom
let movementBasis = 0
let previousInput = null
let manualUntil = 0
let following = false
let panorama = null
let orbiting = false
let yaw = 0,
  pitch = 0.092,
  velocity = 0,
  air = false,
  elapsed = 0,
  last = 0,
  currentSpeed = 0
const held = new Set()
const stick = { x: 0, y: 0 }
const drag = { id: null, x: 0, y: 0 }
const floor = (x, z) => (area === outside ? ground(x, z) : area.floor?.(x, z) ?? 0)
const swimming = () => room < 0 && !sea.active && !riding && player.y < waterLevel(player.x, player.z)
const rooms = new Map()
const remotePlayers = new Map()
const boatStates = new Map()
const REMOTE_COLORS = [0x3a6ea5, 0x7b4b94, 0x2f7f6f, 0xb85c38, 0x4c5b9a, 0x9b4d6a, 0x3b7a57, 0x8f6b32]
const TIMED_EMOTES = new Set(['wave', 'bow', 'cheer'])
const EMOTE_KEYS = {
  Digit1: 'wave',
  Digit2: 'dance',
  Digit3: 'bow',
  Digit4: 'cheer',
  Digit5: 'sit',
  Digit6: 'lantern',
}
const meetTargetId = (() => {
  try {
    return new URLSearchParams(window.location.search).get('meet') || null
  } catch {
    return null
  }
})()
let room = -1,
  nearby = null,
  tracked = null,
  noticeTimer,
  localName = '',
  joinedOnline = false,
  joinPrompted = false,
  meetConsumed = false,
  lastDrawerRefresh = 0,
  lastEventRefresh = 0,
  localEmote = null,
  localEmoteUntil = 0,
  localSeat = null,
  seatRequest = null,
  currentHeroAvatar = null,
  sharedLanterns = [],
  currentWorldEvent = null,
  boatActionPending = false,
  // The horse under the player: { horse, speed, rotY, turn, tilt, since, seat }.
  riding = null,
  horsePending = false,
  dismounting = 0
const progress = { found: [], visited: ['King’s Landing'] }
const key = 'lanterns-progress-v1'
try {
  const data = JSON.parse(localStorage.getItem(key))
  if (Array.isArray(data?.found) && Array.isArray(data?.visited)) {
    progress.found = spirits.map((_, i) => i).filter((i) => data.found.includes(i))
    progress.visited.push(...data.visited.map(placeName).filter((name, i, all) => name !== 'King’s Landing' && all.indexOf(name) === i))
  }
} catch {}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(progress))
  } catch {}
}
function notify(message) {
  $('notice').textContent = message
  $('notice').classList.add('show')
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => $('notice').classList.remove('show'), 3000)
}
function resetCamera(heading, elevation) {
  yaw = heading
  pitch = elevation
  manualUntil = 0
  previousInput = null
  following = false
  hero.root.rotation.y = -heading
  focus.copy(player)
  boomLength = cameraDistance()
}
function setPanorama(view) {
  const previous = panorama
  panorama = view
  $('hud').classList.toggle('panorama', Boolean(view))
  if (view && view !== summit) {
    orbiting = !matchMedia('(prefers-reduced-motion: reduce)').matches
    yaw = -0.62
    pitch = 0.58
  } else if (!view && previous && previous !== summit) {
    resetCamera(lakeArrival(previous).heading, 0.29)
  } else {
    resetCamera(view ? 0.29 : 0.14, view ? 0.313 : 0.44)
  }
}
function teleport(index, location, heading = 0) {
  stop()
  clearSeat()
  dismount(false)
  dismounting = 0
  if (panorama) setPanorama(null)
  if (sea.active) {
    const bid = sea.boatId
    sea.reset()
    if (joinedOnline && bid >= 0) network.disembarkBoat(bid)
  } else {
    sea.reset()
  }
  room = index
  if (index >= 0 && !rooms.has(index)) {
    const roomData = makeRoom(index)
    if (spirits.some((l) => l.room === index))
      roomData.light = spirit(roomData.scene, insideLight.x, insideLight.z, 0)
    rooms.set(index, roomData)
  }
  area = room < 0 ? outside : rooms.get(room)
  $('veil').style.removeProperty('--dread')
  area.enter?.()
  if (area.hunt) location = caveLanding(location.x, location.z)
  area.scene.add(hero.root, hero.shadow)
  player.set(location.x, floor(location.x, location.z), location.z)
  let elevation = 0.092
  if (room >= 0) elevation = 0.14
  else if (atPeak(player.x, player.z)) elevation = 0.44
  else if (onMountain(player.x, player.z)) elevation = -0.36
  else if (aurora(player.x, player.z) > 0.8) elevation = location.pitch ?? -0.109
  resetCamera(heading, elevation)
  velocity = 0
  air = false
  nearby = null
  $('use').hidden = true
  $('notice').classList.remove('show')
  setLocalEmote(null, false)
  $('questName').textContent = area.hunt ? 'The Hollow Bell' : 'The Seven Lights'
  $('sharedProgress').hidden = Boolean(area.hunt)
  $('count').hidden = Boolean(area.hunt)
  if (area.hunt) notify('Remember the forks. The blue light marks the exit.')
  else if (index >= 0) notify('Walk back to the doors to leave')
  syncAllRemotesScene()
  if (joinedOnline) {
    refreshOnlinePlayers()
    network.sendMove(getLocalState(), true)
  }
}

function meetPlayer(target) {
  if (!target) return
  const live = (target.id != null ? remotePlayers.get(target.id) : null) || target
  const seat = seats.get(live.seatId)
  if (seat) {
    teleport(seat.room, seat.stand, seat.stand.heading)
    notify(`Joined near ${live.name || 'friend'}`)
    return
  }
  const angle = typeof live.rotY === 'number' && Number.isFinite(live.rotY) ? live.rotY : 0
  const fx = typeof live.pos?.x === 'number' ? live.pos.x : typeof live.x === 'number' ? live.x : home.x
  const fz = typeof live.pos?.z === 'number' ? live.pos.z : typeof live.z === 'number' ? live.z : home.z
  const targetRoom = Number.isInteger(live.room) && live.room >= 0 && live.room < doors.length ? live.room : -1
  let tx = fx + Math.cos(angle) * 2.5
  let tz = fz + Math.sin(angle) * 2.5
  if (targetRoom >= 0 && doors[targetRoom].style !== 'cave') {
    tx = clamp(tx, -6.8, 6.8)
    tz = clamp(tz, -7.8, 7.8)
  }
  teleport(targetRoom, { x: tx, z: tz }, angle)
  notify(`Joined near ${live.name || 'friend'}`)
}

const panels = interfacePanels({
  progress,
  stop,
  walls: outside.walls,
  position: () => ({ player: room < 0 ? player : doors[room], yaw }),
  travel: (d) => teleport(-1, d, d.heading ?? 0),
  visitFalls: (basin) => {
    const landing = lakeArrival(basin)
    teleport(-1, landing, landing.heading)
    setPanorama(basin)
  },
  track: (i) => {
    tracked = i
    notify('Tracking ' + spirits[i].name)
  },
  remotePlayers: () =>
    Array.from(remotePlayers.values()).map((r) => ({
      id: r.id,
      name: r.name,
      x: r.pos.x,
      y: r.pos.y,
      z: r.pos.z,
      room: r.room,
      boatId: r.boatId,
      avatar: r.avatarData,
    })),
  worldEvent: () => currentWorldEvent,
  onMeetPlayer: meetPlayer,
  onResetProgress: () => {
    progress.found.length = 0
    progress.visited.splice(0, progress.visited.length, 'King’s Landing')
    tracked = null
    save()
    if (joinedOnline) {
      network.syncProgress({ found: progress.found, visited: progress.visited })
    }
    updateQuest()
    notify('Local progress reset')
  },
})

let heroLook = sanitizeAvatar(null)
function applyHeroAvatar(nextAvatar) {
  if (!nextAvatar) return
  const key = avatarKey(nextAvatar)
  if (currentHeroAvatar === key) return
  currentHeroAvatar = key
  heroLook = sanitizeAvatar(nextAvatar)
  const next = traveler({ avatar: nextAvatar })
  next.root.position.copy(hero.root.position)
  next.root.rotation.copy(hero.root.rotation)
  next.root.visible = hero.root.visible
  next.shadow.position.copy(hero.shadow.position)
  next.shadow.quaternion.copy(hero.shadow.quaternion)
  next.shadow.visible = hero.shadow.visible
  const parent = hero.root.parent || area.scene
  hero.dispose()
  hero.root = next.root
  hero.shadow = next.shadow
  hero.update = next.update
  hero.dispose = next.dispose
  hero.ride = next.ride
  hero.rein = next.rein
  parent.add(hero.root, hero.shadow)
}

function replaceRemoteAvatar(remote, nextAvatar) {
  if (!remote || !nextAvatar) return
  const key = avatarKey(nextAvatar)
  if (remote.avatarKey === key) return
  remote.avatarKey = key
  remote.avatarData = { ...nextAvatar }
  const next = traveler({ avatar: nextAvatar })
  next.root.position.copy(remote.pos)
  next.root.rotation.y = remote.rotY
  next.shadow.position.set(remote.pos.x, remote.pos.y + 0.045, remote.pos.z)
  const parent = remote.avatar.root.parent
  remote.avatar.dispose()
  remote.avatar = next
  if (parent) syncRemoteScene(remote)
}

applyHeroAvatar(panels.joinScreen.getAvatar())

function setLocalEmote(emote, broadcast = true) {
  const next = emote || null
  if (localEmote === next) return
  localEmote = next
  localEmoteUntil = next && TIMED_EMOTES.has(next) ? performance.now() + 2400 : 0
  chat.setActiveEmote(next)
  if (broadcast && joinedOnline) {
    network.sendEmote(next, null)
  }
}

function triggerEmoteOrReaction(emote, reaction) {
  if (reaction) {
    chat.showReaction(network.getSelfId() || 'local', reaction)
    if (joinedOnline) network.sendEmote(null, reaction)
    return
  }
  if (!emote || seatRequest || riding) return
  if (localSeat) {
    standUp()
    if (emote === 'sit') return
  } else if (emote === 'sit' && !panorama && !sea.active && !boatActionPending && seatingHere()) {
    sitDown()
    return
  }
  if (localEmote === emote) setLocalEmote(null, true)
  else setLocalEmote(emote, true)
}

function pickRemoteColor(id) {
  const s = String(id ?? '')
  let hash = 0
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0
  return REMOTE_COLORS[hash % REMOTE_COLORS.length]
}

function getLocalState() {
  return {
    x: player.x,
    y: player.y,
    z: player.z,
    rotY: hero.root.rotation.y,
    speed: currentSpeed,
    air,
    swimming: swimming(),
    room,
    boatId: sea.active && sea.boatId >= 0 ? sea.boatId : null,
    seat: sea.active ? sea.seat : -1,
  }
}

// Get into the saddle. Online, the server decides who has the horse.
async function mount(horse) {
  if (riding || horsePending || horse.rider !== null) return
  if (joinedOnline) {
    horsePending = true
    const result = await network.mountHorse(horse.id, horse, getLocalState())
    horsePending = false
    if (!result?.ok) return notify(result?.error || 'Could not mount the horse.')
    if (room >= 0 || sea.active || localSeat) return network.dismountHorse(horse)
  }
  stop()
  setLocalEmote(null)
  herd.take(horse.id, 'self')
  riding = { horse, speed: 0, rotY: horse.rotY, turn: 0, tilt: herd.tiltAt(horse.x, horse.z, horse.rotY), since: 0, seat: null }
  velocity = currentSpeed = 0
  air = false
  player.set(horse.x, floor(horse.x, horse.z), horse.z)
  hero.root.rotation.y = horse.rotY
  herd.body(horse).root.position.copy(player)
  resetCamera(-horse.rotY, 0.2)
  if (!localStorage.getItem('lanterns-rode-v1')) {
    localStorage.setItem('lanterns-rode-v1', '1')
    notify('Hold Shift to gallop  ·  Space to jump')
  }
  if (joinedOnline) refreshOnlinePlayers()
}

function dismount(step = true) {
  if (!riding) return
  const { horse, rotY } = riding
  const at = { x: player.x, z: player.z, rotY }
  riding = null
  herd.leave(horse.id, at, elapsed)
  velocity = currentSpeed = 0
  let stand = null
  if (step) {
    stand = herd.besideSpot(at.x, at.z, rotY, (x, z) =>
      inBounds(x, z) && !blocked(area.walls, x, player.y, z) && abs(floor(x, z) - player.y) < 0.8 && !bridgeRails(x, z, player.y))
    player.set(stand.x, floor(stand.x, stand.z), stand.z)
    dismounting = 1.15
    air = false
  }
  nearby = null
  $('use').hidden = true
  if (joinedOnline) {
    network.dismountHorse(at, stand)
    if (step) network.sendMove(getLocalState(), true)
    refreshOnlinePlayers()
  }
}

function applyHorseState(state) {
  const horse = herd.horses[state?.id]
  if (!horse) return
  const self = network.getSelfId()
  if (state.riderId != null && state.riderId === self) return
  if (riding?.horse === horse) {
    // Our own release echoes back only after we have already let go.
    if (state.riderId == null) return
    riding = null
    notify('Someone else took this horse.')
  }
  for (const remote of remotePlayers.values()) if (remote.horseId === horse.id && remote.id !== state.riderId) remote.horseId = null
  if (state.riderId == null) {
    herd.leave(horse.id, state.home ? null : state, elapsed)
    const remote = remotePlayers.get(state.stand?.id)
    if (remote) {
      remote.pos.set(state.stand.x, ground(state.stand.x, state.stand.z), state.stand.z)
      remote.targetPos.copy(remote.pos)
      remote.speed = 0
    }
    return
  }
  herd.take(horse.id, state.riderId)
  const remote = remotePlayers.get(state.riderId)
  if (!remote) return
  remote.horseId = horse.id
  remote.pos.set(state.x, ground(state.x, state.z), state.z)
  remote.targetPos.copy(remote.pos)
  remote.rotY = remote.targetRotY = state.rotY
}

function seatingHere() {
  return nearbySeating(getLocalState(), remotePlayers.values())
}

function clearSeat() {
  if (!localSeat && !seatRequest) return
  localSeat = seatRequest = null
  chat.setActiveEmote(null)
  nearby = null
  $('use').hidden = true
}

function standUp() {
  if (localSeat) {
    const { x, z } = localSeat.stand
    player.set(x, floor(x, z), z)
  }
  clearSeat()
  // Resuming movement also releases the reservation, including a pending one.
  if (joinedOnline) network.sendMove(getLocalState(), true)
}

async function sitDown() {
  if (seatRequest || localSeat || frozen()) return
  const choice = seatingHere()
  if (!choice) return
  if (!choice.seat) return notify('All seats here are taken.')
  stop()
  setLocalEmote(null)
  currentSpeed = velocity = 0
  let seat = choice.seat
  if (joinedOnline) {
    const request = network.sit(getLocalState())
    seatRequest = request
    const result = await request
    if (seatRequest !== request) return
    seatRequest = null
    seat = seats.get(result.seatId)
    if (!result.ok || !seat) return notify(result.error || 'Could not sit down.')
  }
  localSeat = seat
  player.set(seat.x, seat.y, seat.z)
  resetCamera(pi - seat.rotY, 0.16)
  hero.root.rotation.y = seat.rotY
  chat.setActiveEmote('sit')
}

function syncRemoteScene(remote) {
  const sameRoom = remote.room === room
  if (sameRoom) {
    if (remote.avatar.root.parent !== area.scene) area.scene.add(remote.avatar.root)
    if (remote.avatar.shadow.parent !== area.scene) area.scene.add(remote.avatar.shadow)
    remote.avatar.root.visible = true
    remote.avatar.shadow.visible = remote.pos.y >= 0
  } else {
    remote.avatar.root.removeFromParent()
    remote.avatar.shadow.removeFromParent()
  }
}

function syncAllRemotesScene() {
  for (const remote of remotePlayers.values()) {
    syncRemoteScene(remote)
  }
}

function addOrUpdateRemote(p) {
  if (!p || p.id == null || p.id === network.getSelfId()) return
  const x = typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : 0
  const y = typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : 0
  const z = typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0
  const rotY = typeof p.rotY === 'number' && Number.isFinite(p.rotY) ? p.rotY : 0
  const speed = typeof p.speed === 'number' && Number.isFinite(p.speed) ? p.speed : 0
  const remoteAir = Boolean(p.air)
  const swimming = Boolean(p.swimming)
  const remoteRoom = Number.isInteger(p.room) ? p.room : -1
  const remoteBoatId = Number.isInteger(p.boatId) ? p.boatId : p.boatId === null ? null : undefined
  const remoteSeat = Number.isInteger(p.seat) ? p.seat : undefined

  const existing = remotePlayers.get(p.id)
  if (!existing) {
    const avatarData = p.avatar && typeof p.avatar === 'object' ? { ...p.avatar } : null
    const avatar = traveler(avatarData ? { avatar: avatarData } : { color: pickRemoteColor(p.id) })
    const pos = V(x, y, z)
    const targetPos = V(x, y, z)
    avatar.root.position.copy(pos)
    avatar.root.rotation.y = rotY
    avatar.shadow.position.set(pos.x, pos.y + 0.045, pos.z)
    const voiceState = p.voice
      ? {
          muted: Boolean(p.voice.muted),
          speaking: Boolean(p.voice.speaking),
          voiceReady: Boolean(p.voice.voiceReady),
        }
      : { muted: true, speaking: false, voiceReady: false }
    const remote = {
      id: p.id,
      name: p.name || 'Traveler',
      avatar,
      avatarData,
      avatarKey: avatarKey(avatarData),
      pos,
      targetPos,
      rotY,
      targetRotY: rotY,
      speed,
      air: remoteAir,
      swimming,
      room: remoteRoom,
      boatId: remoteBoatId ?? null,
      seat: remoteSeat ?? -1,
      seatId: p.seatId ?? null,
      horseId: Number.isInteger(p.horseId) ? p.horseId : null,
      emote: p.emote ?? null,
      emoteUntil: p.emote && TIMED_EMOTES.has(p.emote) ? performance.now() + 2600 : 0,
      voice: voiceState,
    }
    remotePlayers.set(p.id, remote)
    syncRemoteScene(remote)
    return
  }

  if (p.name) existing.name = p.name
  if (p.avatar) replaceRemoteAvatar(existing, p.avatar)
  if (p.voice) {
    existing.voice = {
      muted: Boolean(p.voice.muted),
      speaking: Boolean(p.voice.speaking),
      voiceReady: Boolean(p.voice.voiceReady),
    }
  }
  if (remoteBoatId !== undefined) existing.boatId = remoteBoatId
  if (remoteSeat !== undefined) existing.seat = remoteSeat
  if (p.horseId !== undefined) existing.horseId = Number.isInteger(p.horseId) ? p.horseId : null
  const changedSeat = (p.seatId ?? null) !== existing.seatId
  existing.seatId = p.seatId ?? null
  existing.targetPos.set(x, y, z)
  existing.targetRotY = rotY
  existing.speed = speed
  existing.air = remoteAir
  existing.swimming = swimming
  if (changedSeat || speed > 0.25 || remoteAir || swimming) {
    existing.emote = null
    existing.emoteUntil = 0
  }
  if (changedSeat || existing.room !== remoteRoom) {
    existing.room = remoteRoom
    existing.pos.copy(existing.targetPos)
    existing.rotY = existing.targetRotY
    existing.avatar.root.position.copy(existing.pos)
    existing.avatar.root.rotation.y = existing.rotY
    existing.avatar.shadow.position.set(existing.pos.x, existing.pos.y + 0.045, existing.pos.z)
    syncRemoteScene(existing)
  }
}

function removeRemote(id) {
  const remote = remotePlayers.get(id)
  if (!remote) return
  if (herd.horses[remote.horseId]?.rider === id) herd.leave(remote.horseId, { x: remote.pos.x, z: remote.pos.z, rotY: remote.rotY }, elapsed)
  remote.avatar.dispose()
  remotePlayers.delete(id)
}

function refreshOnlinePlayers() {
  const selfId = network.getSelfId()
  if (!selfId || !joinedOnline) {
    chat.setOnlinePlayers([], null)
    return
  }
  const vs = voice.getState()
  const list = [
    {
      id: selfId,
      name: localName || 'Traveler',
      x: player.x,
      y: player.y,
      z: player.z,
      room,
      boatId: sea.active && sea.boatId >= 0 ? sea.boatId : null,
      voice: { muted: vs.muted, speaking: vs.speaking, voiceReady: vs.enabled },
    },
  ]
  for (const r of remotePlayers.values()) {
    list.push({
      id: r.id,
      name: r.name,
      x: r.pos.x,
      y: r.pos.y,
      z: r.pos.z,
      room: r.room,
      boatId: r.boatId,
      voice: r.voice,
    })
  }
  chat.setOnlinePlayers(list, selfId)
}

const eventBeacon = new T.Group()
const eventPillarMat = new T.MeshBasicMaterial({
  color: 0xffdf88,
  transparent: true,
  opacity: 0.22,
  blending: T.AdditiveBlending,
  depthWrite: false,
  side: T.DoubleSide,
})
const eventPillar = new T.Mesh(new T.CylinderGeometry(0.45, 1.8, 36, 24, 1, true), eventPillarMat)
eventPillar.position.y = 18
const eventRingMat = new T.MeshBasicMaterial({
  color: 0xffe28a,
  transparent: true,
  opacity: 0.42,
  blending: T.AdditiveBlending,
  depthWrite: false,
  side: T.DoubleSide,
})
const eventRing = new T.Mesh(new T.RingGeometry(11.3, 12, 64), eventRingMat)
eventRing.rotation.x = -pi / 2
eventRing.position.y = 0.12
const eventCoreMat = new T.MeshBasicMaterial({
  color: 0xfff3b8,
  transparent: true,
  opacity: 0.85,
  blending: T.AdditiveBlending,
  depthWrite: false,
})
const eventCore = new T.Mesh(new T.OctahedronGeometry(0.65, 0), eventCoreMat)
eventCore.position.y = 3.2
eventBeacon.add(eventPillar, eventRing, eventCore)
eventBeacon.visible = false
outside.scene.add(eventBeacon)

function applyBoatState(boat) {
  if (!boat || !Number.isInteger(boat.id)) return
  boatStates.set(boat.id, boat)
  const selfId = network.getSelfId()
  if (selfId) {
    if (boat.driverId === selfId) {
      if (sea.active && sea.boatId === boat.id && sea.role !== 'driver') {
        sea.setRole('driver', -1)
        notify('You took the helm!')
        chat.addSystem('You took the helm of the boat!')
        network.sendMove(getLocalState())
      }
    }
    const driverRemote = boat.driverId && boat.driverId !== selfId ? remotePlayers.get(boat.driverId) : null
    if (driverRemote) {
      driverRemote.boatId = boat.id
      driverRemote.seat = -1
    }
    if (Array.isArray(boat.passengers)) {
      boat.passengers.forEach((pid, idx) => {
        if (pid === selfId) return
        const r = remotePlayers.get(pid)
        if (r) {
          r.boatId = boat.id
          r.seat = idx
        }
      })
    }
    for (const r of remotePlayers.values()) {
      if (r.boatId === boat.id && r.id !== boat.driverId && !boat.passengers?.includes(r.id)) {
        r.boatId = null
        r.seat = -1
      }
    }
  }
  if (!sea.active || sea.boatId !== boat.id || sea.role !== 'driver') {
    sea.applyRemoteBoat(boat.id, boat)
  }
}

function applyWorldFestival(data, isInitial = false) {
  const prevCount = sharedLanterns.length
  sharedLanterns = Array.isArray(data?.sharedLanterns) ? [...data.sharedLanterns] : []
  chat.setFestivalProgress(sharedLanterns, data?.total ?? 7)
  if (!isInitial && data?.lastLitBy && sharedLanterns.length > prevCount) {
    notify(`${data.lastLitBy} lit a spirit lantern (${sharedLanterns.length}/${data.total ?? 7})`)
    chat.addSystem(`${data.lastLitBy} lit a spirit lantern (${sharedLanterns.length}/${data.total ?? 7}).`)
  }
}

function applyWorldEvent(ev, isInitial = false) {
  const prevActive = Boolean(currentWorldEvent?.active)
  const prevCompleted = Boolean(currentWorldEvent?.completed)
  const next = ev && ev.active ? { ...ev } : null
  if (next && !prevActive && !isInitial) {
    notify(`Gathering started: ${next.name}`)
    chat.addSystem(`Gathering started: ${next.name} (${next.startedBy || 'A traveler'}).`)
  }
  if (next?.completed && !prevCompleted && !isInitial) {
    music.chime()
    notify(`${next.name} — Gathering complete!`)
    chat.addSystem(`✦ ${next.name} — Gathering complete!`)
  }
  currentWorldEvent = next
  if (currentWorldEvent) {
    const gy = ground(currentWorldEvent.x, currentWorldEvent.z)
    eventBeacon.position.set(currentWorldEvent.x, gy, currentWorldEvent.z)
    eventBeacon.visible = true
  } else {
    eventBeacon.visible = false
  }
  const dist =
    currentWorldEvent && room < 0 ? hypot(player.x - currentWorldEvent.x, player.z - currentWorldEvent.z) : null
  chat.setWorldEvent(currentWorldEvent, dist)
}

function maybeJoinNearFriend(selfId, players) {
  if (!meetTargetId || meetConsumed) return
  meetConsumed = true
  const friend = (players || []).find((p) => p && String(p.id) === String(meetTargetId) && p.id !== selfId)
  if (!friend) {
    chat.addSystem('Invited friend is no longer in the valley.')
    return
  }
  meetPlayer(friend)
  chat.addSystem(`Joined near ${friend.name || 'your friend'}!`)
}

function applyProfile(profile, reconnected = false) {
  if (!profile || typeof profile !== 'object') return
  let changed = false
  if (Array.isArray(profile.found)) {
    for (const idx of profile.found) {
      if (Number.isInteger(idx) && idx >= 0 && idx < spirits.length && !progress.found.includes(idx)) {
        progress.found.push(idx)
        changed = true
      }
    }
  }
  if (Array.isArray(profile.visited)) {
    for (const place of profile.visited) {
      if (typeof place === 'string' && place && !progress.visited.includes(place)) {
        progress.visited.push(place)
        changed = true
      }
    }
  }
  if (profile.avatar) {
    applyHeroAvatar(profile.avatar)
    saveAvatar(profile.avatar)
  }
  if (changed) save()
  if (profile.returning && !reconnected) {
    const msg = `Welcome back, ${profile.name || localName}! (${progress.found.length} / ${spirits.length} lanterns)`
    notify(msg)
    chat.addSystem(msg)
  }
}

function applyWelcome({ id, iceServers, players, boats, horses, festival, worldEvent, profile, reconnected = false }) {
  joinedOnline = true
  voice.setIceServers(iceServers)
  const activeIds = new Set()
  for (const p of players || []) {
    if (!p || p.id == null) continue
    if (p.id === id) {
      if (p.name) localName = p.name
      if (p.avatar) applyHeroAvatar(p.avatar)
      continue
    }
    activeIds.add(p.id)
    addOrUpdateRemote(p)
  }
  for (const existingId of Array.from(remotePlayers.keys())) {
    if (!activeIds.has(existingId)) removeRemote(existingId)
  }
  if (Array.isArray(boats)) {
    for (const b of boats) applyBoatState(b)
  }
  if (Array.isArray(horses)) {
    // The server's list is complete: any horse it leaves out is at its post.
    for (const h of herd.horses) if (h !== riding?.horse && !horses.some((s) => s?.id === h.id)) herd.leave(h.id, null)
    for (const h of horses) applyHorseState(h)
  }
  if (riding) {
    const { horse } = riding
    network.mountHorse(horse.id, { x: player.x, z: player.z, rotY: riding.rotY }, getLocalState()).then((result) => {
      if (result?.ok || riding?.horse !== horse) return
      notify(result?.error || 'You lost your horse.')
      dismount()
    })
  }
  if (festival) applyWorldFestival(festival, true)
  if (worldEvent !== undefined) applyWorldEvent(worldEvent, true)
  if (profile) applyProfile(profile, reconnected)
  if (!reconnected) {
    maybeJoinNearFriend(id, players)
  }
  updateQuest()
  refreshOnlinePlayers()
  voice.syncPeers(id, remotePlayers)
  if (reconnected) {
    const vs = voice.getState()
    if (vs.enabled) {
      network.sendVoiceState({ muted: vs.muted, speaking: vs.speaking, voiceReady: true })
    }
    chat.addSystem('Reconnected to the valley.')
  }
}

const voice = createVoice({
  sendSignal: (to, signal) => network.sendVoiceSignal(to, signal),
  onStateChange: (vs) => {
    chat.setVoiceUi(vs)
    if (joinedOnline) {
      network.sendVoiceState({
        muted: vs.muted,
        speaking: vs.speaking,
        voiceReady: vs.enabled,
      })
      chat.setPlayerVoice(network.getSelfId(), {
        muted: vs.muted,
        speaking: vs.speaking,
        voiceReady: vs.enabled,
      })
    }
  },
})

const chat = createChat({
  onSend: async (channel, text) => {
    const res = await network.sendChat(channel, text)
    if (!res?.ok) {
      chat.addSystem(res?.error || 'Could not send message.')
    }
  },
  onFocusChange: (focused) => {
    if (focused) stop()
  },
  onEmote: (emote, reaction) => {
    triggerEmoteOrReaction(emote, reaction)
  },
  onVoiceToggle: async () => {
    const vs = voice.getState()
    if (!vs.enabled) {
      const ok = await voice.enable()
      if (ok) {
        voice.syncPeers(network.getSelfId(), remotePlayers)
      } else {
        const err = voice.getState().error
        if (err) chat.addSystem(err)
      }
      return
    }
    if (vs.ptt) {
      voice.disable()
      voice.syncPeers(network.getSelfId(), remotePlayers)
      return
    }
    if (!vs.muted) {
      voice.setMuted(true)
    } else {
      voice.setMuted(false)
      voice.disable()
      voice.syncPeers(network.getSelfId(), remotePlayers)
    }
  },
  onPttToggle: () => {
    const vs = voice.getState()
    voice.setPushToTalk(!vs.ptt)
  },
  onInvite: () => {
    const selfId = network.getSelfId()
    if (!selfId) return
    const url = new URL(window.location.href)
    url.searchParams.set('meet', selfId)
    const link = url.toString()
    navigator.clipboard?.writeText(link).catch(() => {})
    notify('Invite link copied!')
    chat.addSystem(`Invite link copied: ${link}`)
  },
  onMutePlayer: () => {
    voice.updateProximity(player, room, remotePlayers, (id) => chat.isVoiceMuted(id))
  },
  onBlockPlayer: () => {
    voice.updateProximity(player, room, remotePlayers, (id) => chat.isVoiceMuted(id))
  },
  onReportPlayer: async (targetId, reason) => {
    const res = await network.reportPlayer(targetId, reason)
    if (res?.ok) {
      chat.addSystem('Report submitted. Thank you.')
    } else {
      chat.addSystem(res?.error || 'Could not submit report.')
    }
  },
  onStartEvent: async () => {
    const res = await network.startWorldEvent()
    if (!res?.ok) {
      chat.addSystem(res?.error || 'Could not start gathering event.')
    } else if (res.event) {
      applyWorldEvent(res.event, false)
    }
  },
})

const network = createNetwork({
  onFirework: change => fireworks.receive(change),
  onStatus: (status) => {
    if ((status === 'disconnected' || status === 'reconnecting') && (localSeat || seatRequest)) standUp()
    chat.setConnectionStatus(status)
    panels.joinScreen.setStatus(status)
  },
  onWelcome: applyWelcome,
  onPlayerJoin: (p) => {
    if (!p || p.id == null || p.id === network.getSelfId()) return
    const isNew = !remotePlayers.has(p.id)
    addOrUpdateRemote(p)
    refreshOnlinePlayers()
    voice.syncPeers(network.getSelfId(), remotePlayers)
    if (isNew) {
      chat.addSystem(`${p.name || 'A traveler'} entered the valley.`)
    }
  },
  onPlayerMove: (state) => {
    if (!state || state.id == null || state.id === network.getSelfId()) return
    const prev = remotePlayers.get(state.id)
    const prevRoom = prev?.room
    const prevBoat = prev?.boatId
    addOrUpdateRemote(state)
    const cur = remotePlayers.get(state.id)
    if (prevRoom !== cur?.room || prevBoat !== cur?.boatId) {
      refreshOnlinePlayers()
    }
  },
  onPlayerLeave: (info) => {
    if (!info || info.id == null || info.id === network.getSelfId()) return
    const existing = remotePlayers.get(info.id)
    const name = info.name || existing?.name || 'A traveler'
    removeRemote(info.id)
    refreshOnlinePlayers()
    voice.syncPeers(network.getSelfId(), remotePlayers)
    chat.addSystem(`${name} left the valley.`)
  },
  onPlayerAvatar: (data) => {
    if (!data || data.id == null) return
    if (data.id === network.getSelfId()) {
      applyHeroAvatar(data.avatar)
      return
    }
    const remote = remotePlayers.get(data.id)
    if (remote && data.avatar) replaceRemoteAvatar(remote, data.avatar)
  },
  onPlayerEmote: (data) => {
    if (!data || data.id == null) return
    if (data.reaction) {
      chat.showReaction(data.id, data.reaction)
    }
    if (data.id === network.getSelfId()) return
    const remote = remotePlayers.get(data.id)
    if (!remote) return
    if (data.emote !== null || data.reaction == null) {
      remote.emote = data.emote ?? null
      remote.emoteUntil = remote.emote && TIMED_EMOTES.has(remote.emote) ? performance.now() + 2600 : 0
    }
  },
  onVoiceState: (data) => {
    if (!data || data.id == null || data.id === network.getSelfId()) return
    const nextVoice = {
      muted: Boolean(data.muted),
      speaking: Boolean(data.speaking),
      voiceReady: Boolean(data.voiceReady),
    }
    const remote = remotePlayers.get(data.id)
    if (remote) remote.voice = nextVoice
    chat.setPlayerVoice(data.id, nextVoice)
    voice.syncPeers(network.getSelfId(), remotePlayers)
  },
  onVoiceSignal: (data) => {
    if (!data || !data.from || !data.signal) return
    voice.handleSignal(data.from, data.signal)
  },
  onBoatState: (boat) => {
    applyBoatState(boat)
    refreshOnlinePlayers()
  },
  onHorseState: (horse) => {
    applyHorseState(horse)
    refreshOnlinePlayers()
  },
  onBoatMoved: (data) => {
    if (!data || !Number.isInteger(data.boatId)) return
    const existing = boatStates.get(data.boatId)
    if (existing) {
      existing.x = data.x
      existing.z = data.z
      existing.rotY = data.rotY
    }
    sea.applyRemoteBoat(data.boatId, data)
  },
  onWorldFestival: (data) => applyWorldFestival(data, false),
  onWorldEvent: (ev) => applyWorldEvent(ev, false),
  onChat: (msg) => {
    if (!msg) return
    chat.addMessage({
      ...msg,
      isSelf: msg.id != null && msg.id === network.getSelfId(),
    })
  },
})

chat.setConnectionStatus(network.getStatus())
panels.joinScreen.setStatus(network.getStatus())
chat.setVoiceUi(voice.getState())
chat.setFestivalProgress([], 7)
chat.setWorldEvent(null)
chat.setOnlinePlayers([], null)
window.__lanterns = {
  voice,
  remotePlayers,
  boatStates,
  sea,
  progress,
  getSharedLanterns: () => [...sharedLanterns],
  getWorldEvent: () => currentWorldEvent,
  getLocalState,
  teleport,
  collect,
  herd,
  getRiding: () => riding,
}

const fireworks = createFireworks(outside.scene, camera, player, music, network, () => joinedOnline, () => {
  if (room >= 0 || sea.active || panorama || swimming() || air) return null
  return {
    yaw,
    land(x, z) {
      if (!inBounds(x, z)) return
      const y = ground(x, z)
      if (y >= waterLevel(x, z) && abs(y - player.y) < 1.3 && !blocked(outside.walls, x, y, z, 0.22)) return y
    },
  }
})
$('bagButton').onclick = $('fuse').onclick = () => {
  stop()
  fireworks.open()
}
const frozen = () =>
  $('bag').open || !$('panel').hidden || !$('wardrobeScreen').hidden || panels.joinScreen.isOpen() || chat.isFocused()

// Only publish the new traveler when the player confirms the preview.
function openWardrobe() {
  if (panels.joinScreen.isOpen() || !$('wardrobeScreen').hidden) return
  stop()
  const closet = wardrobe()
  $('wardrobeScreen').hidden = false
  $('wardrobeDone').disabled = true
  closet.start($('wardrobeMount'), heroLook, () => {
    $('wardrobeDone').disabled = false
  })
  $('randomizeAvatar').focus()
}
function closeWardrobe(wear) {
  const screen = $('wardrobeScreen')
  if (screen.hidden) return
  const closet = wardrobe()
  closet.stop()
  screen.hidden = true
  if (!wear) return
  const look = closet.value
  saveAvatar(look)
  applyHeroAvatar(look)
  if (joinedOnline) {
    network.sendAvatar(look).then((res) => {
      if (!res?.ok) chat.addSystem(res?.error || 'Could not update your traveler.')
    })
  }
  notify('Traveler updated.')
}
$('wardrobeButton').onclick = (e) => {
  e.currentTarget.blur()
  openWardrobe()
}
$('wardrobeDone').onclick = () => closeWardrobe(true)
$('wardrobeCancel').onclick = () => closeWardrobe(false)

function openJoinPrompt() {
  if (window.location?.protocol === 'file:') {
    panels.joinScreen.close()
    return
  }
  panels.joinScreen.open({
    onJoin: async (name, avatar) => {
      const chosenAvatar = avatar ?? null
      if (chosenAvatar) applyHeroAvatar(chosenAvatar)
      panels.joinScreen.setBusy(true)
      panels.joinScreen.setError('')
      const res = await network.join(name, getLocalState, chosenAvatar, {
        found: progress.found,
        visited: progress.visited,
      })
      panels.joinScreen.setBusy(false)
      if (!res.ok) {
        panels.joinScreen.setError(res.error || 'Could not join the valley.')
        return
      }
      localName = name
      try {
        localStorage.setItem('lanterns-username-v1', name)
      } catch {}
      applyWelcome({
        id: res.id,
        iceServers: res.iceServers,
        players: res.players,
        boats: res.boats,
        festival: res.festival,
        worldEvent: res.worldEvent,
        profile: res.profile,
        reconnected: false,
      })
      panels.joinScreen.close()
      if (!res.profile?.returning) {
        chat.addSystem(`Welcome to Westeros, ${name}.`)
      }
    },
    onSolo: () => {
      joinedOnline = false
      applyHeroAvatar(panels.joinScreen.getAvatar())
      panels.joinScreen.close()
      chat.addSystem('Exploring solo.')
    },
  })
}
function collect(i) {
  if (progress.found.includes(i)) return
  progress.found.push(i)
  if (i === tracked) tracked = null
  save()
  music.chime()
  if (joinedOnline) {
    network.sendLanternLit(i)
    network.syncProgress({ found: progress.found, visited: progress.visited })
    if (!sharedLanterns.includes(i)) {
      sharedLanterns = [...sharedLanterns, i]
      chat.setFestivalProgress(sharedLanterns, 7)
    }
  }
  if (progress.found.length === spirits.length) panels.paused(true)
  else notify(spirits[i].name + '  ·  Spirit lantern collected')
}
function interact() {
  if (frozen() || !nearby) return
  const action = nearby
  nearby = null
  $('use').hidden = true
  action.run()
}
$('use').onclick = interact
function distance(target) {
  return hypot(player.x - target.x, player.z - target.z)
}
function leaveRoom(message) {
  const door = doors[room]
  teleport(-1, { x: door.x, z: door.z + 3.45 }, pi)
  if (message) notify(message)
}
function updateQuest() {
  const name = room < 0 ? region(player.x, player.z) : doors[room].room
  if (room < 0 && !progress.visited.includes(name)) {
    progress.visited.push(name)
    save()
    notify(name + ' discovered')
    if (joinedOnline) {
      network.syncProgress({ found: progress.found, visited: progress.visited })
    }
  }
  if ($('region').textContent !== name) {
    $('region').textContent = name
    if (joinedOnline) refreshOnlinePlayers()
  }
  const weather = area.hunt
    ? area.hunt.awake
      ? 'The Watcher wakes'
      : 'Underground'
    : room >= 0
      ? 'Indoors'
      : onMountain(player.x, player.z)
        ? Math.round(player.y) + ' m elevation'
        : winter(player.x, player.z) > 0.55
          ? 'Snowfall'
          : 'Twilight'
  if ($('weather').textContent !== weather) $('weather').textContent = weather
  const next = tracked ?? spirits.findIndex((_, i) => !progress.found.includes(i))
  const target = spirits[next]
  const count = progress.found.length + ' / ' + spirits.length
  if ($('count').textContent !== count) $('count').textContent = count
  const objective = area.hunt
    ? area.hunt.awake
      ? 'Escape to the blue light'
      : 'Find the bell'
    : room >= 0 && !area.light
      ? 'Explore or return outside'
      : !target
        ? 'All spirits reunited'
        : room >= 0 || next === 0
          ? 'Collect spirit lanterns'
          : 'Find ' + target.name
  if ($('goal').textContent !== objective) $('goal').textContent = objective
  let action = null
  if (room < 0) {
    compass(target)
    const boat = outside.boats.find((b) => distance(b.position) < 5.18)
    if (sea.active)
      action = {
        label: 'Disembark',
        run: async () => {
          const bid = sea.boatId
          sea.disembark()
          resetCamera(yaw, 0.2)
          if (joinedOnline && bid >= 0) {
            await network.disembarkBoat(bid)
            network.sendMove(getLocalState())
            refreshOnlinePlayers()
          }
        },
      }
    else if (boat && !air && !riding) {
      const bid = sea.getBoatIndex(boat)
      const bState = boatStates.get(bid)
      const selfId = network.getSelfId()
      const hasDriver = Boolean(bState?.driverId && bState.driverId !== selfId)
      const isFull = hasDriver && Array.isArray(bState?.passengers) && bState.passengers.length >= 3
      action = {
        label: isFull ? 'Boat full' : hasDriver ? 'Join boat (passenger)' : 'Sail boat',
        run: async () => {
          if (isFull) {
            notify('This boat is full.')
            return
          }
          if (!joinedOnline) {
            sea.board(boat, 'driver', -1)
            resetCamera(-boat.rotation.y, 0.29)
            return
          }
          if (boatActionPending) return
          boatActionPending = true
          try {
            const res = await network.boardBoat(bid, boat.position.x, boat.position.z, boat.rotation.y)
            if (!res?.ok) {
              notify(res?.error || 'Could not board boat.')
              return
            }
            if (res.boat) applyBoatState(res.boat)
            sea.board(boat, res.role || 'driver', res.seat ?? -1)
            resetCamera(-boat.rotation.y, 0.29)
            network.sendMove(getLocalState())
            refreshOnlinePlayers()
          } finally {
            boatActionPending = false
          }
        },
      }
    }
    if (!riding && !sea.active && !air && !horsePending && !dismounting) {
      const horse = herd.nearest(player)
      if (horse) action = { label: 'Ride horse', run: () => mount(horse) }
    }
    if (riding && !air) action = { label: 'Dismount', run: () => dismount() }
    if (!riding) doors.forEach((d, i) => {
      if (distance(d) < 3.35) action = { label: 'Enter ' + d.name, run: () => teleport(i, { x: 0, z: 3.48 }) }
    })
    spiritsInWorld.forEach((show, i) => {
      if (!show) return
      const visible = !progress.found.includes(i)
      show(elapsed, visible)
      if (visible && distance(spirits[i]) < 2.45)
        action = { label: 'Collect spirit lantern', run: () => collect(i) }
    })
  } else {
    const i = spirits.findIndex((l) => l.room === room)
    const visible = i >= 0 && !progress.found.includes(i)
    area.light?.(elapsed, visible)
    const exit = area.hunt ? caveExit : { x: 0, z: 7.93 }
    const seekingBell = area.hunt && !area.hunt.awake
    compass(area.hunt ? (seekingBell ? bell : null) : visible ? insideLight : exit)
    if (seekingBell && distance(bell) < 4.15) {
      action = {
        label: 'Ring the hollow bell',
        run: () => {
          if (!area.hunt.ring()) return
          music.toll()
          notify('Something heard you.')
        },
      }
    }
    if (visible && distance(insideLight) < 2.32)
      action = { label: 'Collect spirit lantern', run: () => collect(i) }
    if (distance(exit) < 2.36)
      action = {
        label: 'Leave ' + doors[room].room,
        run: () => leaveRoom(),
      }
  }
  if (panorama && panorama !== summit) {
    action = { label: 'Explore upper lake', run: () => setPanorama(null) }
  }
  if (localSeat) {
    action = { label: 'Stand up', run: standUp }
  } else if (seatRequest) {
    action = null
  } else if (!action && !panorama && !sea.active && !boatActionPending) {
    const choice = seatingHere()
    if (choice) {
      const label = choice.seat ? (choice.capacity === 1 ? 'Sit down' : `Sit · ${choice.available} free`) : 'Seats full'
      action = { label, run: sitDown }
    }
  }
  if (!action && !seatRequest && !riding && room < 0 && !air && atPeak(player.x, player.z)) {
    action = {
      label: panorama ? 'Return to trail' : 'Take in the view',
      run: () => setPanorama(panorama ? null : summit),
    }
  }
  if (action?.label !== nearby?.label) {
    $('use').hidden = !action
    if (action) $('use').innerHTML = '<kbd>E</kbd>' + action.label
  }
  nearby = action
}

function jump() {
  if (air || frozen() || sea.active || panorama) return
  if (localSeat || seatRequest) standUp()
  if (dismounting) return
  if (riding) {
    if (riding.since < MOUNTING || player.y < waterLevel(player.x, player.z) - 0.3) return
    velocity = 5 + 1.6 * clamp(riding.speed / 7, 0, 1)
    air = true
    return
  }
  velocity = 6.7
  air = true
}
function releaseStick() {
  previousInput = null
  stick.x = stick.y = 0
  $('stick').firstElementChild.style.transform = ''
}
function stop() {
  held.clear()
  drag.id = null
  releaseStick()
  voice.setPttHeld(false)
}
window.addEventListener('blur', stop)
window.addEventListener('keydown', (e) => {
  if (!$('wardrobeScreen').hidden) {
    if (e.code === 'Escape') closeWardrobe(false)
    return
  }
  if ($('bag').open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  const tag = document.activeElement?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (panels.joinScreen.isOpen()) return
  if (e.code === 'Escape' || e.code === 'KeyM') {
    if (!$('panel').hidden) panels.close()
    else if (e.code === 'KeyM') panels.map()
    else if (panorama) setPanorama(null)
    else panels.paused()
    return
  }
  if (e.code === 'KeyF') music.toggle()
  if (frozen()) return
  if (e.code === 'KeyB') return $('bagButton').click()
  if (e.code === 'KeyO') return openWardrobe()
  if (e.code === 'KeyC') return setView(!firstPerson)
  if (e.code === 'KeyT' || e.code === 'Enter') {
    e.preventDefault()
    stop()
    chat.openInput()
    return
  }
  if (EMOTE_KEYS[e.code]) {
    triggerEmoteOrReaction(EMOTE_KEYS[e.code], null)
    return
  }
  if (e.code === 'KeyV') {
    const vs = voice.getState()
    if (vs.enabled && vs.ptt) voice.setPttHeld(true)
    return
  }
  if (e.code === 'KeyE') interact()
  held.add(e.code)
  if (e.code === 'Space') {
    e.preventDefault()
    jump()
  }
})
window.addEventListener('keyup', (e) => {
  held.delete(e.code)
  if (e.code === 'KeyV') voice.setPttHeld(false)
})
function turnCamera(horizontal, vertical) {
  orbiting = false
  fireworks.releaseCamera()
  yaw += horizontal
  movementBasis += horizontal
  pitch = firstPerson ? clamp(pitch + vertical, -1.4, 1.4) : clamp(pitch + vertical, -0.54, 1.18)
  following = false
  manualUntil = elapsed + 1.15
}
canvas.addEventListener('pointerdown', (e) => {
  if (frozen()) return
  canvas.setPointerCapture(e.pointerId)
  Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY })
})
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag.id) return
  turnCamera((e.clientX - drag.x) * 0.005, (e.clientY - drag.y) * 0.004)
  drag.x = e.clientX
  drag.y = e.clientY
})
canvas.addEventListener('lostpointercapture', () => (drag.id = null))
canvas.addEventListener(
  'wheel',
  (e) => {
    if (frozen() || e.ctrlKey) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
    const horizontal = e.deltaX || (e.shiftKey ? e.deltaY : 0)
    if (abs(horizontal) >= abs(e.deltaY)) turnCamera(horizontal * unit * 0.004, 0)
    else if (firstPerson) {
      if (e.deltaY > 0) setView(false)
    } else if (e.deltaY < 0 && zoom <= 2.61 && !localSeat && !sea.active && !area.hunt) setView(true)
    else zoom = clamp(zoom + e.deltaY * unit * 0.004, 2.6, 10)
  },
  { passive: false },
)
$('jump').onclick = jump
$('viewButton').setAttribute('aria-pressed', String(firstPerson))
$('viewButton').onclick = (e) => {
  setView(!firstPerson)
  e.currentTarget.blur()
}
function joystick(e) {
  if (!$('stick').hasPointerCapture(e.pointerId)) return
  const rect = $('stick').getBoundingClientRect()
  const x = e.clientX - rect.x - rect.width / 2,
    y = e.clientY - rect.y - rect.height / 2
  const length = max(38, hypot(x, y))
  stick.x = x / length
  stick.y = y / length
  $('stick').firstElementChild.style.transform = 'translate(' + stick.x * 36 + 'px,' + stick.y * 36 + 'px)'
}
$('stick').onpointerdown = (e) => {
  if (frozen()) return
  $('stick').setPointerCapture(e.pointerId)
  joystick(e)
}
$('stick').onpointermove = joystick
$('stick').onlostpointercapture = releaseStick

function press(code) {
  return held.has(code) ? 1 : 0
}
function angleDifference(to, from) {
  return Math.atan2(sin(to - from), cos(to - from))
}
// Human speeds in metres per second. The cave chase keeps its sprint, because
// the creatures there are faster than a person really runs.
function footSpeed(across, running) {
  if (running && area.hunt) return 9.6
  const [ahead, aside, behind] = running ? [5.5, 2.2, 2] : [1.8, 1.1, 1.2]
  const turn = across / (Math.PI / 2)
  return turn < 1 ? ahead + (aside - ahead) * turn : aside + (behind - aside) * (turn - 1)
}
const MOUNTING = 1.4
// A ridden horse follows the held direction, but turns and gathers speed like
// an animal of its size. In first person the rider steers with left and right.
function ride(dt, side, forward, running) {
  riding.since += dt
  const ready = riding.since > MOUNTING, length = ready ? min(1, hypot(side, forward)) : 0
  const ownEyes = firstPerson && fpActive()
  let heading = null, want = 0
  if (length > 0.1) {
    want = length * (running ? GALLOP : TROT)
    if (ownEyes) {
      if (drag.id === null) turnCamera(side * dt * 1.7, 0)
      heading = -yaw
      if (forward <= 0.1) want = 0
    } else {
      const input = Math.atan2(side, forward)
      if (previousInput === null || (!stick.x && !stick.y && input !== previousInput)) movementBasis = yaw
      previousInput = input
      heading = -(movementBasis + input)
      following = drag.id === null && elapsed >= manualUntil
    }
  } else previousInput = null
  const depth = waterLevel(player.x, player.z) - player.y
  if (depth > 0.35) want = min(want, 2.6)
  // Steep climbs take the pace out of a gallop.
  want *= clamp(1.12 - max(0, riding.tilt) * 1.5, 0.35, 1)
  const next = air ? { ...riding, turn: 0 } : steer(riding, dt, { want, heading })
  const x = player.x, z = player.z
  Object.assign(riding, { speed: next.speed, rotY: next.rotY, turn: next.turn })
  const step = riding.speed * dt
  if (step > 0) walk(-sin(riding.rotY) * step, -cos(riding.rotY) * step, riding.rotY)
  // Brought up short by a wall.
  const went = hypot(player.x - x, player.z - z) / max(dt, 0.001)
  if (went < riding.speed * 0.6) riding.speed = max(went, riding.speed - 30 * dt)
  currentSpeed = riding.speed
  riding.tilt = air ? riding.tilt : herd.tiltAt(player.x, player.z, riding.rotY)
  hero.root.rotation.y = riding.rotY
}
// Pose a horse and the traveler on it.
function poseRider(horse, avatar, dt, { pos, rotY, speed, turn, inAir, vy }) {
  const model = herd.body(horse)
  model.root.visible = true
  model.root.position.copy(pos)
  model.root.rotation.y = rotY
  const loud = 1 - hypot(pos.x - player.x, pos.z - player.z) / 45
  const seat = model.update(elapsed, dt, {
    speed, turn, air: inAir, vy, tilt: herd.tiltAt(pos.x, pos.z, rotY), ridden: true, above: max(0, pos.y - ground(pos.x, pos.z)), hand: avatar.rein(),
    onStep: loud > 0 ? () => music.hoof(speed, loud * loud) : null,
  })
  avatar.root.position.copy(pos)
  avatar.root.rotation.y = rotY
  avatar.shadow.visible = false
  avatar.ride(seat)
  avatar.update(elapsed, dt, 0, false, false, 'ride')
  return seat
}
function move(dt) {
  dismounting = max(0, dismounting - dt)
  const inputFrozen = frozen() || area.hunt?.seized || dismounting > 0
  const wasAirborne = air,
    startX = player.x,
    startZ = player.z
  const horizontal = inputFrozen ? 0 : press('ArrowRight') - press('ArrowLeft')
  const vertical = inputFrozen ? 0 : press('ArrowDown') - press('ArrowUp')
  if (horizontal || vertical) turnCamera(horizontal * dt * 2, vertical * dt * 1.35)
  const side = inputFrozen ? 0 : press('KeyD') - press('KeyA') + stick.x
  const forward = inputFrozen ? 0 : press('KeyW') - press('KeyS') - stick.y
  const length = hypot(side, forward)
  const moving = !inputFrozen && length > 0.1
  if (moving && (localSeat || seatRequest)) standUp()
  if (localSeat) {
    hero.root.position.copy(player)
    hero.shadow.visible = false
    hero.update(elapsed, dt, 0, false, false, localSeat.pose)
    return
  }
  if (panorama) {
    if (!moving) {
      currentSpeed = 0
      return
    }
    setPanorama(null)
  }
  const running = held.has('ShiftLeft') || held.has('ShiftRight') || hypot(stick.x, stick.y) > 0.86
  if (riding) ride(dt, side, forward, running)
  const input = Math.atan2(side, forward)
  const onFoot = !sea.active && !swimming()
  const ownEyes = firstPerson && fpActive()
  // Walking straight left or right steps sideways without turning the body.
  const sidestep = onFoot && !ownEyes && !running && abs(side) > 2.5 * abs(forward)
  // How far the body travels from where it faces: people are slower sideways and backward.
  const across = ownEyes ? abs(input) : sidestep ? Math.PI / 2 : 0
  const maxSpeed = sea.active ? 12 : swimming() ? 4 : footSpeed(across, running)
  const speed = riding ? riding.speed : moving ? maxSpeed * min(1, length) : 0
  currentSpeed = sea.active ? 0 : speed
  if ((moving || air || sea.active) && localEmote) {
    setLocalEmote(null, true)
  }
  if (riding) {
    // Steering is done; the camera and the ground below still apply.
  } else if (moving) {
    // Keep a held direction steady in world space as the camera catches up.
    // Recomputing it from the following camera every frame would steer in circles.
    const keyboardTurn = !stick.x && !stick.y && input !== previousInput
    if (previousInput === null || keyboardTurn) movementBasis = yaw
    previousInput = input
    const heading = movementBasis + input
    const dx = sin(heading)
    const dz = -cos(heading)
    hero.root.rotation.y += angleDifference(sidestep ? -movementBasis : -heading, hero.root.rotation.y) * (1 - Math.exp(-dt * 10))
    if (sea.active) sea.sail(dx * speed * dt, dz * speed * dt, dt)
    else walk(dx * speed * dt, dz * speed * dt)
    following = drag.id === null && elapsed >= manualUntil
  } else previousInput = null
  if (firstPerson && fpActive()) {
    following = false
    if (!riding) hero.root.rotation.y = -yaw
  }
  if (following && drag.id === null) {
    const turn = angleDifference(-hero.root.rotation.y, yaw)
    yaw += clamp(turn * (1 - Math.exp(-dt * 4.6)), -3.4 * dt, 3.4 * dt)
    let elevation = sea.active ? 0.29 : room < 0 ? 0.21 : 0.16
    const north = room < 0 && !sea.active ? aurora(player.x, player.z) : 0
    const mountain = room < 0 && (onMountain(player.x, player.z) || north > 0.5)
    if (mountain) {
      const { x, z } = player
      const dx = 4 * sin(yaw),
        dz = -4 * cos(yaw)
      const slope = (terrainHeight(x + dx, z + dz) - terrainHeight(x - dx, z - dz)) / 8
      elevation = atPeak(x, z) ? 0.44 : clamp(0.21 - Math.atan(slope) * 0.84, -0.5, 1.12)
    }
    elevation -= 0.15 * north
    pitch = T.MathUtils.damp(pitch, elevation, mountain ? 5.2 : 2.1, dt)
  }
  if (sea.active) {
    hero.shadow.visible = false
    hero.update(elapsed, dt, 0, false, false)
    return
  }
  const y = surface()
  if (air || player.y - y > max(0.22, speed * dt * 2.4)) {
    velocity -= 18 * dt
    player.y += velocity * dt
    air = player.y > y
  }
  if (!air) {
    velocity = 0
    player.y = y
  }
  if (riding) {
    riding.seat = poseRider(riding.horse, hero, dt, { pos: player, rotY: riding.rotY, speed, turn: riding.turn, inAir: air, vy: velocity })
    return
  }
  hero.root.position.copy(player)
  hero.shadow.visible = (room >= 0 || y >= waterLevel(player.x, player.z)) && !(firstPerson && fpActive())
  hero.shadow.position.set(player.x, y + 0.045, player.z)
  const { x, z } = player
  hero.shadow.quaternion.setFromUnitVectors(
    V(0, 0, 1),
    V(floor(x - 0.1, z) - floor(x + 0.1, z), 0.2, floor(x, z - 0.1) - floor(x, z + 0.1)).normalize(),
  )
  if (area.hunt) {
    const pace = Math.min(speed, hypot(x - startX, z - startZ) / Math.max(dt, 0.001))
    if (wasAirborne && !air) music.land()
    hero.update(elapsed, dt, pace, air, false, localEmote, music.footstep)
  } else hero.update(elapsed, dt, speed, air, swimming(), localEmote)
}
// `facing` is given on horseback, where the horse's head and chest reach ahead.
function walk(dx, dz, facing = null) {
  const onRail = room < 0 && bridgeRails(player.x, player.z, player.y)
  const limit = (x, z) =>
    area === outside
      ? inBounds(x, z) && (onRail || !bridgeRails(x, z, player.y))
      : area.contains
        ? area.contains(x, z)
        : abs(x) < 7.3 && abs(z) < 8.3
  const reachX = facing === null ? 0 : -sin(facing) * 1.05, reachZ = facing === null ? 0 : -cos(facing) * 1.05
  const except = riding ? riding.horse.id : -1
  const chest = (x, z) => blocked(area.walls, x + reachX, player.y, z + reachZ, 0.42)
  const animal = (x, z) => room < 0 && herd.blocks(x + reachX, player.y, z + reachZ, except)
  const free = (x, z) => {
    if (!limit(x, z) || blocked(area.walls, x, player.y, z)) return false
    // Already touching is no reason to be stuck.
    if (facing !== null && chest(x, z) && !chest(player.x, player.z)) return false
    if (animal(x, z) && !animal(player.x, player.z)) return false
    // A swimmer can go over the brink, but cannot walk back up the vertical face.
    const basin = room < 0 && basinAt(x, z, 9)
    if (basin && player.z > basin.z && z < player.z) {
      const rise = ground(x, z) - max(player.y, ground(player.x, player.z))
      if (rise > (player.z - z) * 2.5) return false
    }
    return true
  }
  const nextX = player.x + dx,
    nextZ = player.z + dz
  if (free(nextX, player.z)) player.x = nextX
  if (free(player.x, nextZ)) player.z = nextZ
}
function surface() {
  let y = floor(player.x, player.z)
  for (const o of nearbyWalls(area.walls, player.x, player.z)) {
    if (o.h <= player.y + 0.01 && abs(o.x - player.x) < o.w + 0.33 && abs(o.z - player.z) < o.d + 0.33)
      y = max(y, o.h)
  }
  return y
}

function cameraDistance() {
  if (sea.active) return zoom + 6
  if (riding) return zoom + 1.4
  if (localSeat && room < 0) {
    const fit = 3.1 / (Math.tan(camera.fov * pi / 360) * camera.aspect)
    return min(zoom * max(1, fit / 7.45), max(6.55, fit))
  }
  return room < 0 ? zoom : min(zoom, area.hunt ? 5.55 : 4.3)
}
const fpActive = () => !panorama && !localSeat && !sea.active && !area.hunt
function setView(first) {
  if (first === firstPerson) return
  firstPerson = first
  try {
    localStorage.setItem(VIEW_KEY, first ? 'first' : 'third')
  } catch {}
  if (!first) pitch = clamp(pitch, -0.54, 1.18)
  boomLength = first ? 0.3 : boomLength
  resize()
  $('viewButton')?.setAttribute('aria-pressed', String(first))
  notify(first ? 'First-person view (C or scroll out to leave)' : 'Third-person view')
}
function look(dt) {
  if (panorama) {
    hero.root.visible = hero.shadow.visible = false
    if (panorama !== summit) {
      const b = panorama
      if (orbiting && drag.id === null) yaw -= dt * 0.16
      // Rise above the mountain on the return leg, keeping the lake in view.
      const back = T.MathUtils.smoothstep(-cos(yaw), -0.63, 0.87)
      const tilt = clamp(pitch + back * 0.63, 0.03 + back * 1.14, 1.52)
      const radius = max(1.77 * b.radius, b.level * 1.45, b.length * 1.68)
      const distance = radius / Math.tan((camera.fov * pi) / 360) / min(camera.aspect, 1.27)
      const target = V(b.x, b.level * (0.79 + 0.18 * back), b.z - b.length * (0.35 + 0.27 * back))
      camera.position.set(-sin(yaw) * cos(tilt), sin(tilt), cos(yaw) * cos(tilt))
      camera.position.multiplyScalar(distance).add(target)
      camera.lookAt(target)
      return
    }
    camera.position.set(summit.x, terrainHeight(summit.x, summit.z) + 4, summit.z - 11)
    camera.rotation.set(-pitch, -yaw, 0, 'YXZ')
    return
  }
  const damp = T.MathUtils.damp
  focus.x = damp(focus.x, player.x, 17, dt)
  focus.z = damp(focus.z, player.z, 17, dt)
  focus.y = damp(focus.y, player.y, air ? 5 : 10, dt)
  if (firstPerson && fpActive()) {
    hero.root.visible = false
    boomLength = 0.3
    const saddle = riding?.seat
    const eye = saddle ? saddle.y + 0.86 : 1.62
    const level = room < 0 ? waterLevel(focus.x, focus.z) : -Infinity
    camera.position.set(focus.x, max((saddle ? player.y : focus.y) + eye, level + 0.4), focus.z)
    camera.position.x += sin(yaw) * 0.12
    camera.position.z -= cos(yaw) * 0.12
    camera.rotation.set(-pitch, -yaw, 0, 'YXZ')
    return
  }
  const dir = V(-sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
  const target = focus.clone()
  if (localSeat) {
    // Keep the whole row in frame even when sitting on an end cushion.
    target.x = localSeat.center.x
    target.z = localSeat.center.z
    target.y += localSeat.pose === 'cushion' ? 1.5 : 1.18
  } else target.y += riding ? 2.15 : 1.58
  const distance = cameraDistance()
  let clearance = distance
  for (let i = 0.24; i <= distance + 0.16; i += 0.16) {
    const x = target.x + i * dir.x,
      z = target.z + i * dir.z,
      y = target.y + i * (dir.y + 0.12)
    const outsideRoom = area.contains
      ? !area.contains(x, z, 0.95)
      : room >= 0 && (abs(x) > 6.96 || abs(z) > 7.84)
    if (outsideRoom || y < floor(x, z) + 0.32 || blocked(area.walls, x, y, z, 0.55)) {
      clearance = max(0.08, i - 0.2)
      break
    }
  }
  // Retract immediately in tight spaces, then ease back out once the path clears.
  boomLength = min(clearance, damp(boomLength, clearance, 7, dt))
  hero.root.visible = boomLength > (riding ? 2.7 : 2.05)
  if (riding?.horse.model) riding.horse.model.root.visible = hero.root.visible
  const lift = localSeat ? 0 : sea.active ? 2.74 : room >= 0 ? 0.38 : clamp(1.58 - pitch * 3, 0.6, 1.3)
  target.y += clamp((boomLength - 2.4) * 0.258, 0, lift)
  camera.position.copy(target).addScaledVector(dir, boomLength)
  const level = room < 0 ? waterLevel(camera.position.x, camera.position.z) : -Infinity
  camera.position.y = max(camera.position.y, floor(camera.position.x, camera.position.z) + 0.35, level + 0.36)
  if (area.hunt) {
    camera.position.y = min(camera.position.y, ceiling(camera.position.x, camera.position.z) - 0.83)
  }
  camera.lookAt(target)
  // Once the boom reaches the floor, let a deliberate upward drag keep
  // tilting the view so the traveler can inspect the vault directly above.
  if (area.hunt) camera.rotateX(0.61 * T.MathUtils.smoothstep(-pitch, 0.16, 0.54))
}
const ctx = $('compass').getContext('2d')
function compass(target) {
  ctx.setTransform(2, 0, 0, 2, 420, 65)
  ctx.clearRect(-210, -32.5, 420, 76)
  const grad = ctx.createLinearGradient(-210, 0, 210, 0)
  for (const n of [0, 0.3, 0.5, 0.7, 1]) grad.addColorStop(n, n === 0 || n === 1 ? '#fff0' : '#fff1cfca')
  ctx.fillStyle = grad
  ctx.fillRect(-210, 1, 420, 1)
  ctx.textAlign = 'center'
  const rel = (a) => Math.atan2(sin(a - yaw), cos(a - yaw)) * 180
  for (let i = 0; i < 48; i++) {
    const x = rel((i * pi) / 24)
    if (abs(x) > 210) continue
    const major = i % 6 === 0
    ctx.fillStyle = grad
    ctx.fillRect(x, 0, 1, major ? 8 : 4)
    if (major) {
      ctx.fillStyle = '#fff6dd'
      ctx.font = '600 15px Cinzel'
      ctx.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 6], x, -7)
    }
  }
  ctx.fillStyle = '#fff4d3'
  ctx.beginPath()
  ctx.moveTo(-4, 11)
  ctx.lineTo(4, 11)
  ctx.lineTo(0, 6)
  ctx.fill()
  if (!target) return
  const x = target.x - player.x,
    z = target.z - player.z
  const u = clamp(rel(Math.atan2(x, -z)), -183, 183)
  ctx.save()
  ctx.translate(u, 2)
  ctx.rotate(pi / 4)
  ctx.strokeStyle = '#ffe5a0'
  ctx.lineWidth = 1.5
  ctx.fillStyle = '#9d5519'
  ctx.fillRect(-6, -6, 12, 12)
  ctx.strokeRect(-6, -6, 12, 12)
  ctx.fillStyle = '#ffe8a2'
  ctx.fillRect(-3, -3, 6, 6)
  ctx.restore()
  ctx.fillStyle = '#ffedb4'
  ctx.font = '600 14px Nunito'
  ctx.fillText(Math.round(hypot(x, z)) + ' m', u, 27)
}

function updateRemotes(dt) {
  const now = performance.now()
  const posAlpha = 1 - Math.exp(-dt * 14)
  for (const remote of remotePlayers.values()) {
    if (remote.emoteUntil && now > remote.emoteUntil) {
      remote.emote = null
      remote.emoteUntil = 0
    }
    const sameRoom = remote.room === room
    if (!sameRoom) {
      const away = herd.horses[remote.horseId]
      if (away?.model && away.rider === remote.id) away.model.root.visible = false
      remote.pos.copy(remote.targetPos)
      remote.rotY = remote.targetRotY
      if (remote.avatar.root.parent) remote.avatar.root.removeFromParent()
      if (remote.avatar.shadow.parent) remote.avatar.shadow.removeFromParent()
      continue
    }
    if (remote.avatar.root.parent !== area.scene) area.scene.add(remote.avatar.root)
    if (remote.avatar.shadow.parent !== area.scene) area.scene.add(remote.avatar.shadow)

    if (remote.boatId != null && remote.boatId >= 0 && outside.boats[remote.boatId]) {
      const boat = outside.boats[remote.boatId]
      const seatPos = sea.getSeatWorldPos(boat, remote.seat ?? -1)
      remote.pos.set(seatPos.x, seatPos.y, seatPos.z)
      remote.targetPos.copy(remote.pos)
      remote.rotY += angleDifference(remote.targetRotY, remote.rotY) * posAlpha
      remote.avatar.root.visible = true
      remote.avatar.root.position.copy(remote.pos)
      remote.avatar.root.rotation.y = remote.rotY
      remote.avatar.shadow.visible = false
      remote.avatar.update(elapsed, dt, 0, false, false, remote.emote)
      continue
    }

    const horse = room < 0 ? herd.horses[remote.horseId] : null
    if (horse && horse.rider === remote.id) {
      const before = remote.rotY, height = remote.pos.y
      if (remote.pos.distanceTo(remote.targetPos) > 25) remote.pos.copy(remote.targetPos)
      else remote.pos.lerp(remote.targetPos, posAlpha)
      remote.rotY += angleDifference(remote.targetRotY, remote.rotY) * posAlpha
      remote.avatar.root.visible = true
      poseRider(horse, remote.avatar, dt, {
        pos: remote.pos, rotY: remote.rotY, speed: remote.speed, turn: angleDifference(remote.rotY, before) / max(dt, 0.001),
        inAir: remote.air, vy: (remote.pos.y - height) / max(dt, 0.001),
      })
      horse.x = remote.pos.x
      horse.z = remote.pos.z
      horse.rotY = remote.rotY
      continue
    }

    if (remote.pos.distanceTo(remote.targetPos) > 12) {
      remote.pos.copy(remote.targetPos)
    } else {
      remote.pos.lerp(remote.targetPos, posAlpha)
    }
    remote.rotY += angleDifference(remote.targetRotY, remote.rotY) * posAlpha

    remote.avatar.root.visible = true
    remote.avatar.root.position.copy(remote.pos)
    remote.avatar.root.rotation.y = remote.rotY
    remote.avatar.shadow.position.set(remote.pos.x, remote.pos.y + 0.045, remote.pos.z)
    remote.avatar.shadow.visible = !remote.seatId && !remote.swimming && remote.pos.y >= 0
    const pose = seats.get(remote.seatId)?.pose ?? remote.emote
    remote.avatar.update(elapsed, dt, remote.speed, remote.air, remote.swimming, pose)
  }
}

function updateChatOverlays() {
  const entities = []
  const selfId = network.getSelfId()
  const vs = voice.getState()
  if (selfId && !panorama) {
    entities.push({
      id: selfId,
      name: localName || 'Traveler',
      x: player.x,
      y: player.y + (riding ? 0.75 : 0),
      z: player.z,
      isSelf: true,
      speaking: Boolean(vs.enabled && !vs.muted && vs.speaking),
    })
  } else if (!selfId && !panorama) {
    entities.push({
      id: 'local',
      name: 'Traveler',
      x: player.x,
      y: player.y + (riding ? 0.75 : 0),
      z: player.z,
      isSelf: true,
      speaking: false,
    })
  }
  for (const remote of remotePlayers.values()) {
    if (remote.room !== room) continue
    entities.push({
      id: remote.id,
      name: remote.name,
      x: remote.pos.x,
      y: remote.pos.y + (herd.horses[remote.horseId]?.rider === remote.id ? 0.75 : 0),
      z: remote.pos.z,
      isSelf: false,
      speaking: Boolean(remote.voice && !remote.voice.muted && remote.voice.speaking),
    })
  }
  chat.updateOverlays(entities, camera, innerWidth, innerHeight)
}

function frame(now) {
  requestAnimationFrame(frame)
  const started = performance.now(), gap = now - last
  const dt = min((now - last) / 1000, 0.05)
  last = now
  if (!$('panel').hidden) {
    fireworks.update(false)
    music.follow(null)
    pacer.rest()
    return
  }
  if (localEmote && localEmoteUntil && performance.now() > localEmoteUntil) {
    setLocalEmote(null, true)
  }
  elapsed += dt
  move(dt)
  if (joinedOnline) {
    if (!localSeat && !seatRequest) network.sendMove(getLocalState())
    if (sea.active && sea.role === 'driver' && sea.boatId >= 0 && sea.vessel) {
      network.sendBoatMove(sea.boatId, sea.vessel.position.x, sea.vessel.position.z, sea.vessel.rotation.y)
    }
    voice.updateProximity(player, room, remotePlayers, (id) => chat.isVoiceMuted(id))
    if (currentWorldEvent && now - lastEventRefresh > 200) {
      lastEventRefresh = now
      const dist = room < 0 ? hypot(player.x - currentWorldEvent.x, player.z - currentWorldEvent.z) : null
      chat.setWorldEvent(currentWorldEvent, dist)
    }
    if (now - lastDrawerRefresh > 1500 && !$('playersDrawer').hidden) {
      lastDrawerRefresh = now
      refreshOnlinePlayers()
    }
  }
  updateRemotes(dt)
  if (area.hunt && !frozen()) {
    const event = area.hunt.step(dt, player, yaw)
    if (area.hunt.awake) {
      const proximity = clamp(1 - area.hunt.gap / 22, 0, 1)
      $('veil').style.setProperty('--dread', (0.18 + 0.79 * proximity).toFixed(2))
    }
    if (event === 'whisper') music.whisper()
    if (event && event === area.hunt.scare?.kind) {
      const { x, z, side, cover } = area.hunt.scare
      const dx = x - player.x,
        dz = z - player.z
      music.scare(event, cover ? side : (dx * cos(yaw) + dz * sin(yaw)) / Math.max(1, hypot(dx, dz)))
    }
    if (event === 'turn') {
      resetCamera(pi, 0.16)
      notify('Run! Find the blue light.')
    } else if (event === 'escaped') leaveRoom('You escaped the Watcher.')
    else if (event === 'caught') leaveRoom('The Watcher cast you out.')
  }
  look(dt)
  if (room < 0) {
    area.update(elapsed, player)
    sea.update(elapsed, dt)
    villagers(elapsed, player)
    herd.idle(elapsed, dt, player, !joinedOnline)
    skyLanterns(elapsed, max(progress.found.length, sharedLanterns.length))
    if (eventBeacon.visible) {
      const done = Boolean(currentWorldEvent?.completed)
      eventCore.rotation.y = elapsed * (done ? 2.2 : 1.1)
      eventCore.position.y = 3.2 + 0.35 * sin(elapsed * 2.5)
      eventPillarMat.color.setHex(done ? 0x76e3a8 : 0xffdf88)
      eventRingMat.color.setHex(done ? 0x76e3a8 : 0xffe28a)
      eventCoreMat.color.setHex(done ? 0xb4ffd6 : 0xfff3b8)
      eventPillarMat.opacity = 0.16 + 0.08 * sin(elapsed * 2.8)
      eventRingMat.opacity = 0.32 + 0.14 * sin(elapsed * 3.1)
    }
  } else {
    let dancingCount = room === 3 && localEmote === 'dance' ? 1 : 0
    if (room === 3) {
      for (const r of remotePlayers.values()) {
        if (r.room === 3 && r.emote === 'dance') dancingCount++
      }
    }
    if (area.hunt) area.update(elapsed, player, camera)
    else area.update(elapsed, dancingCount)
  }
  updateQuest()
  music.follow(frozen() ? null : area.hunt?.stalker ?? area.hunt?.patrol?.speaker)
  music.update(area.hunt)
  fireworks.update(room < 0 && !panorama && !sea.active)
  if (area.draw) area.draw(renderer, camera)
  else renderer.render(area.scene, camera)
  updateChatOverlays()
  if (quality.choice === 'auto' && !document.hidden) {
    const advice = pacer.step(gap, performance.now() - started)
    if (advice) setLevel(advice.level, advice.scale)
  }
  if (!$('loading').hidden) {
    $('loading').hidden = true
    pacer.rest(4000)
    if (!joinPrompted) {
      joinPrompted = true
      openJoinPrompt()
    }
  }
}
requestAnimationFrame(frame)
