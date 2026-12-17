import { doors, ground } from './land.js'
import { shelter } from './frontier.js'

// Shared by the scene, map and server. Angles follow the traveler's local -Z.
const north = 0, west = Math.PI / 2, south = Math.PI, east = -Math.PI / 2
export const benches = new Map()
export const seats = new Map()
const rows = new Map()
export const seatSpacing = 1.25

function row(name, room, x, y, z, rotY, count, options = {}) {
  const { spacing = seatSpacing, exit = 1.35, forward = 0.16, pose = 'bench' } = options
  const dx = Math.cos(rotY), dz = -Math.sin(rotY)
  const center = { x, z }
  const places = []
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * spacing
    const sx = x + dx * offset, sz = z + dz * offset
    const stand = { x: sx + dz * exit, z: sz - dx * exit, heading: Math.PI - rotY }
    // Sit far enough forward for the lower legs to clear the frame.
    const seat = {
      id: `${room}/${name}/${i}`, room, rotY, stand, center, pose,
      x: sx + dz * forward, y, z: sz - dx * forward,
    }
    seats.set(seat.id, seat)
    places.push(seat)
  }
  if (!rows.has(room)) rows.set(room, [])
  rows.get(room).push(places)
  return places
}

function bench(name, x, z, rotY, room = -1) {
  const y = room < 0 ? ground(x, z) : 0
  const places = row(name, room, x, y, z, rotY, room < 0 ? 4 : 2)
  benches.set(name, { room, x, y, z, rotY, places })
}

// Keep the center of each trail, bridge landing and arrival point open.
bench('King’s Landing', 10, 1.7, south)
bench('West waterfront', -10, 1.7, south)
bench('Great Sept of Baelor', -3.6, -31, east)
bench('Highgarden', -88, 2, north)
bench('Dragonstone', 7, 51, west)
bench('Wintertown', 234.3, -91, east)
bench('Winterfell', 244, -167, west)
bench('Oldtown', -249, 58, west)
bench('Duskendale', 53, -193, west)
bench('Rosby', 242, 224, east)
bench('Riverrun', -150, -145, north)
bench('Hardhome', -229, 177, north)
bench('Shipbreaker Bay', 104, 206, north)
bench('Mountains of the Moon', -51, 288, north)
bench('The Eyrie', -54, 183, north)
bench('Harrenhal', -331, -535, west)
bench('The Frostfangs', 180, -372, west)
bench('Last Hearth', -555, -435, west)
bench('Skagos', -116, -430, west)
bench('Bloody Gate', 314, -503, south)
bench('Stoney Sept', 548, -408, west)
bench('Casterly Rock', -591, -97, east)
bench('Driftmark', 604, 199, west)
bench('Dornish Marshes', -486, 441, north)
bench('Hellholt', 76, 462, south)
bench('Sunspear', 564, 471, west)

// Existing upholstered furniture uses the same pose, shifted by cushion height.
for (const s of [-1, 1]) {
  row('sofa' + s, -1, shelter.x + s * 5, shelter.level + 0.54, shelter.z, s * west, 3,
    { spacing: 1.59, exit: 1.65, forward: 0.51 })
}

export const roomFurniture = doors.map(({ style }, room) => {
  const chairs = [], lowTables = []
  if (style === 'cave') return
  const side = room % 2 === 0 ? 1 : -1
  for (const s of [-1, 1]) {
    if (room === 1) {
      lowTables.push([s * 3.45, -3.45], [s * 3.45, 2.45])
    } else {
      bench(`room-${room}-${s}`, s * 3.45, 4.82, north, room)
    }
    if (room === 2) chairs.push([s * 4.22, -1.63, s])
    else if (style === 'library' || style === 'inn') chairs.push([s * 4.11, -1.74, s])
  }
  if (style && !['library', 'inn', 'mill'].includes(style)) {
    chairs.push([-side * 3.63, style === 'round' ? -3.05 : -2.41, -side], [side * 3.97, 1.13, side])
    if (style === 'round') lowTables.push([-side * 3.35, 0.59])
  }
  chairs.forEach(([x, z, s], i) => row('chair' + i, room, x, 0.35, z, s * west, 1,
    { exit: 1.58, forward: 0.52 }))
  lowTables.forEach(([x, z], i) => {
    for (const s of [-1, 1]) {
      // Leave the cushion on the side away from the tea table.
      row(`tea${i}-${s}`, room, x, -0.25, z + s * 1.41, s > 0 ? north : south, 2,
        { spacing: 1.56, exit: -0.21, forward: 0, pose: 'cushion' })
    }
  })
  return { chairs, lowTables }
})

// Select the nearest row first, then the closest free spot along that row.
// A simultaneous request can take the next cushion even at the far end.
export function nearbySeating(player, players) {
  if (player.air || player.swimming || player.boatId != null) return null
  let closest = null, best = 2.65
  for (const places of rows.get(player.room) ?? []) {
    const first = places[0]
    if (Math.abs(first.y - player.y) > 1.2 || Math.abs(first.x - player.x) > 7 || Math.abs(first.z - player.z) > 7) continue
    for (const seat of places) {
      const distance = Math.hypot(seat.x - player.x, seat.z - player.z)
      if (distance < best) {
        closest = places
        best = distance
      }
    }
  }
  if (!closest) return null
  const taken = new Set()
  for (const p of players) if (p.seatId) taken.add(p.seatId)
  const free = closest.filter(s => !taken.has(s.id))
  const distance = s => Math.hypot(s.x - player.x, s.z - player.z)
  free.sort((a, b) => distance(a) - distance(b))
  return { seat: free[0], available: free.length, capacity: closest.length }
}
