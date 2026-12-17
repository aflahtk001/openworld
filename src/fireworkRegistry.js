import { lifetimeMs, maxRockets, readFinaleCount, skyMessage } from './fuses.js'

export function fireworkRegistry() {
  const active = new Map()
  let serial = 0
  function snapshot(now) {
    for (const b of active.values()) {
      if (b.at !== null && b.at + lifetimeMs(b.finaleCount) <= now) active.delete(b.id)
    }
    return [...active.values()]
  }

  function change(player, request, now) {
    const current = snapshot(now)
    const { action, id, name, ink, spots, yaw, mode, value } = request || {}
    if (action === 'cancel' || action === 'light') {
      const b = active.get(id)
      if (!b || b.owner !== player.id || (b.at !== null && b.at <= now))
        throw new Error('This batch is unavailable.')
      if (action === 'cancel') {
        active.delete(id)
        return { removed: id }
      }
      b.at = Math.min(b.at ?? Infinity, now + 750)
      return { batch: b }
    }

    if (action !== 'place' || player.room !== -1 || player.air || player.boatId != null)
      throw new Error('Stand outside on dry ground.')
    const message = skyMessage(name)
    if (
      typeof ink !== 'string' ||
      !/^(rainbow|#[a-f0-9]{6})$/i.test(ink) ||
      !Number.isFinite(yaw)
    )
      throw new Error('Check the firework name and color.')
    if (!Array.isArray(spots) || !spots.length || spots.length > maxRockets)
      throw new Error('Choose between 1 and 10 rockets.')
    const finaleCount = readFinaleCount(request.finale, request.finaleCount)
    if (
      !spots.every(
        (p) =>
          p &&
          [p.x, p.y, p.z].every(Number.isFinite) &&
          Math.hypot(p.x - player.x, p.z - player.z) <= 7 &&
          Math.abs(p.y - player.y) <= 2,
      )
    )
      throw new Error('Place fireworks closer to your character.')
    const total = (list) => list.reduce((sum, b) => sum + b.spots.length, 0)
    if (
      total(current.filter((b) => b.owner === player.id)) + spots.length > 24 ||
      total(current) + spots.length > 96
    )
      throw new Error('Too many active rockets. Try again later.')
    let at = null
    if (mode === 'delay' && Number.isInteger(value) && value >= 1 && value <= 86400) at = now + value * 1000
    else if (
      mode === 'ist' &&
      Number.isSafeInteger(value) &&
      value >= now + 500 &&
      value <= now + 86400000 * 365
    )
      at = value
    else if (mode !== 'manual') throw new Error('Choose a future launch within one year.')
    const batch = {
      id: ++serial,
      owner: player.id,
      name: message,
      finale: finaleCount > 0,
      finaleCount,
      ink,
      yaw,
      at,
      spots: spots.map(({ x, y, z }) => ({ x, y, z })),
    }
    active.set(batch.id, batch)
    return { batch }
  }
  function leave(owner) {
    const removed = []
    for (const b of active.values()) {
      if (b.owner === owner && b.at === null) {
        active.delete(b.id)
        removed.push(b.id)
      }
    }
    return removed
  }
  return { snapshot, change, leave }
}
