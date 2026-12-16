import * as T from 'three'
import { abs, clamp, cos, sin, pi, hypot } from './art.js'
import { islands, bridges, ground, blocked } from './land.js'
import { bounds, terrainHeight } from './terrain.js'
import { waterLevel } from './headwaters.js'

const boundaries = [...islands, ...bridges.map((b) => (b.across ? { x: b.x, z: b.z, w: b.d, d: b.w } : b))]
export function inBounds(x, z, margin = 0) {
  return (
    x >= bounds.west + margin &&
    x <= bounds.east - margin &&
    z >= bounds.north + margin &&
    z <= bounds.south - margin
  )
}
export function getSeatWorldPos(boat, seat = -1) {
  const a = boat.rotation.y
  const s = boat.scale.y || 1
  const lx = seat < 0 ? 0 : seat % 2 ? 0.34 : -0.34
  const lz = seat < 0 ? 1.0 : -0.45 - Math.floor(seat / 2) * 0.72
  return {
    x: boat.position.x + lx * cos(a) + lz * sin(a),
    y: boat.position.y + 0.82 * s,
    z: boat.position.z - lx * sin(a) + lz * cos(a),
  }
}

export function sailing(world, hero, player) {
  let vessel = null
  let currentBoatId = -1
  let currentRole = 'driver'
  let currentSeat = -1
  const remoteTargets = new Map()
  const wake = []
  for (let i = 0; i < 4; i++) {
    const ring = new T.Mesh(
      new T.RingGeometry(0.97, 1, 48),
      new T.MeshBasicMaterial({
        color: 0xb9fff8,
        depthWrite: false,
        transparent: true,
        side: T.DoubleSide,
      }),
    )
    ring.rotation.x = -pi / 2
    world.scene.add(ring)
    wake.push(ring)
  }
  function syncPlayerToSeat() {
    if (!vessel) return
    const p = getSeatWorldPos(vessel, currentSeat)
    player.set(p.x, p.y, p.z)
    hero.root.position.set(p.x, p.y, p.z)
  }
  function board(boat, role = 'driver', seat = -1) {
    vessel = boat
    currentBoatId = world.boats.indexOf(boat)
    currentRole = role === 'passenger' ? 'passenger' : 'driver'
    currentSeat = Number.isInteger(seat) ? seat : -1
    if (currentBoatId >= 0) remoteTargets.delete(currentBoatId)
    syncPlayerToSeat()
  }
  function setRole(role, seat = -1) {
    currentRole = role === 'passenger' ? 'passenger' : 'driver'
    currentSeat = Number.isInteger(seat) ? seat : -1
    if (currentRole === 'driver' && currentBoatId >= 0) {
      remoteTargets.delete(currentBoatId)
    }
    syncPlayerToSeat()
  }
  function disembark() {
    let closest = 5.34,
      shore = null
    for (const land of islands) {
      const x = clamp(player.x, land.x - land.w / 2 + 1, land.x + land.w / 2 - 1)
      const z = clamp(player.z, land.z - land.d / 2 + 1, land.z + land.d / 2 - 1)
      const dist = hypot(x - player.x, z - player.z)
      if (dist < closest && !blocked(world.walls, x, 0, z)) {
        closest = dist
        shore = { x, z }
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * pi) / 8
      for (let r = 2; r < closest; r += 0.5) {
        const x = player.x + r * cos(a),
          z = player.z + r * sin(a)
        if (inBounds(x, z) && ground(x, z) > 0.1 && !blocked(world.walls, x, 0, z)) {
          closest = r
          shore = { x, z }
        }
      }
    }
    const x = shore?.x ?? vessel.position.x + cos(vessel.rotation.y) * 2
    const z = shore?.z ?? vessel.position.z - sin(vessel.rotation.y) * 2
    player.set(x, ground(x, z), z)
    vessel = null
    currentBoatId = -1
    currentRole = 'driver'
    currentSeat = -1
  }
  function navigable(x, z) {
    const gap = vessel.scale.x * 2.92
    if (!inBounds(x, z, gap) || blocked(world.walls, x, 0, z, gap)) return false
    for (const dx of [-gap, 0, gap])
      for (const dz of [-gap, 0, gap]) {
        if (terrainHeight(x + dx, z + dz) > -0.08) return false
      }
    if (boundaries.some((b) => abs(x - b.x) < b.w / 2 + gap && abs(z - b.z) < b.d / 2 + gap)) return false
    return world.boats.every((b) => b === vessel || hypot(x - b.position.x, z - b.position.z) > 5.46)
  }
  function sail(dx, dz, dt) {
    if (!vessel || currentRole !== 'driver') return
    if (navigable(vessel.position.x + dx, vessel.position.z)) vessel.position.x += dx
    if (navigable(vessel.position.x, vessel.position.z + dz)) vessel.position.z += dz
    const rotation = hero.root.rotation.y - vessel.rotation.y
    vessel.rotation.y += Math.atan2(sin(rotation), cos(rotation)) * (1 - Math.exp(-dt * 5))
    syncPlayerToSeat()
  }
  function applyRemoteBoat(boatId, { x, z, rotY }) {
    if (!Number.isInteger(boatId) || boatId < 0 || boatId >= world.boats.length) return
    if (vessel && currentBoatId === boatId && currentRole === 'driver') return
    const boat = world.boats[boatId]
    if (!boat) return
    const nx = typeof x === 'number' && Number.isFinite(x) ? x : boat.position.x
    const nz = typeof z === 'number' && Number.isFinite(z) ? z : boat.position.z
    const nrot = typeof rotY === 'number' && Number.isFinite(rotY) ? rotY : boat.rotation.y
    const firstSync = !remoteTargets.has(boatId)
    remoteTargets.set(boatId, { x: nx, z: nz, rotY: nrot })
    if (firstSync || hypot(boat.position.x - nx, boat.position.z - nz) > 10) {
      boat.position.x = nx
      boat.position.z = nz
      boat.rotation.y = nrot
    }
  }
  function update(t, dt = 0.016) {
    const alpha = 1 - Math.exp(-dt * 12)
    for (const [id, target] of remoteTargets.entries()) {
      if (vessel && currentBoatId === id && currentRole === 'driver') continue
      const boat = world.boats[id]
      if (!boat) continue
      boat.position.x += (target.x - boat.position.x) * alpha
      boat.position.z += (target.z - boat.position.z) * alpha
      const diff = Math.atan2(sin(target.rotY - boat.rotation.y), cos(target.rotY - boat.rotation.y))
      boat.rotation.y += diff * alpha
    }
    if (vessel) {
      syncPlayerToSeat()
    }
    const level = vessel ? 0 : waterLevel(player.x, player.z)
    wake.forEach((ring, i) => {
      ring.visible = !!vessel || player.y < level
      if (!ring.visible) return
      const phase = (t * 0.64 + i * 0.25) % 1
      const wx = vessel ? vessel.position.x : player.x
      const wz = vessel ? vessel.position.z : player.z
      ring.position.set(wx, level + 0.038, wz)
      const radius = vessel ? 1.1 + phase * 2 : 0.38 + phase * 0.98
      ring.scale.set(radius, vessel ? radius * 1.35 : radius, 1)
      ring.material.opacity = 0.48 * (1 - phase)
    })
  }
  return {
    board,
    setRole,
    disembark,
    sail,
    applyRemoteBoat,
    getSeatWorldPos,
    getBoatIndex: (b) => world.boats.indexOf(b),
    update,
    get active() {
      return !!vessel
    },
    get vessel() {
      return vessel
    },
    get boatId() {
      return currentBoatId
    },
    get role() {
      return currentRole
    },
    get seat() {
      return currentSeat
    },
    reset() {
      vessel = null
      currentBoatId = -1
      currentRole = 'driver'
      currentSeat = -1
    },
  }
}
