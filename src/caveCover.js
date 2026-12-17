const { hypot, sin, abs } = Math

// The same outcrops are used for the rock meshes, the collision field and
// the hiding places. Leave the centre of the tunnel clear for the chase.
export function placeOutcrops(paths, clearance) {
  const rocks = []
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1],
        [bx, bz] = path[i]
      const length = hypot(bx - ax, bz - az)
      if (length < 8) continue
      const dx = (bx - ax) / length,
        dz = (bz - az) / length
      const x = (ax + bx) / 2,
        z = (az + bz) / 2
      if (z > -7 || z < -150 || rocks.some((r) => hypot(x - r.cx, z - r.cz) < 13)) continue
      const side = sin(ax * 3 + bz) > 0 ? 1 : -1
      for (const s of [side, -side]) {
        // Follow the irregular wall, skipping open chambers and side passages.
        let width = 3.35
        while (width < 4.7 && clearance(x - s * dz * width, z + s * dx * width) > 0.46) width += 0.15
        if (width >= 4.7) continue
        const rx = x - s * dz * width,
          rz = z + s * dx * width
        if (clearance(rx, rz) < -0.4) continue
        rocks.push({ x: rx, z: rz, cx: x, cz: z, dx, dz, height: 3.65 + 0.48 * sin(ax + bz) })
        break
      }
    }
  }
  return rocks
}

export function hidingPlaces(paths, rocks, clearance, clearLine) {
  const sites = []
  for (const rock of rocks) {
    for (const sign of [-1, 1]) {
      const { cx: x, cz: z } = rock
      const dx = rock.dx * sign,
        dz = rock.dz * sign
      // Slide in from the wall only as far as the outcrop still conceals.
      for (let t = 0; t <= 0.4; t += 0.025) {
        const hideX = rock.x + dx * 2.05 + (x - rock.x) * t
        const hideZ = rock.z + dz * 2.05 + (z - rock.z) * t
        if (clearance(hideX, hideZ) < 0.42) continue
        if (!clearLine(x - dx * 5.5, z - dz * 5.5, hideX, hideZ, 0))
          sites.push({ x, z, dx, dz, hideX, hideZ, cover: 'rock' })
        break
      }
    }
  }
  // Trace each approach in both directions. A side tunnel qualifies only
  // where the player's route opens into it but the wall still screens it
  // from the normal follow camera, 5.5 metres back.
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      for (const sign of [-1, 1]) {
        const [ax, az] = path[sign > 0 ? i - 1 : i],
          [bx, bz] = path[sign > 0 ? i : i - 1]
        const length = hypot(bx - ax, bz - az)
        const dx = (bx - ax) / length,
          dz = (bz - az) / length
        for (const side of [-1, 1]) {
          for (let t = 0; t <= length; t += 0.5) {
            const x = ax + t * dx,
              z = az + t * dz
            if (z > -7 || z < -150) continue
            const hideX = x + dx * 2.1 - side * dz * 7.3,
              hideZ = z + dz * 2.1 + side * dx * 7.3
            if (clearance(hideX, hideZ) < 1.1 || !clearLine(x, z, hideX, hideZ, 0.8)) continue
            const backX = x - 5.5 * dx,
              backZ = z - 5.5 * dz
            if (clearance(backX, backZ) < 1 || clearLine(backX, backZ, hideX, hideZ, -0.42)) continue
            sites.push({ x, z, dx, dz, hideX, hideZ, cover: 'corner' })
            break
          }
        }
      }
    }
  }
  return sites
}

// Measure along the passage. Give an approaching trap priority over a
// timed scare, but only spring it on the step that crosses the hiding place.
export function approachingCover(sites, x, z, mx, mz, travel) {
  let nearest
  let distance = 12
  for (const site of sites) {
    const { dx, dz } = site
    const stride = mx * dx + mz * dz
    if (stride < 0.5 * travel) continue
    const ahead = (site.x - x) * dx + (site.z - z) * dz
    if (ahead <= -stride || ahead >= distance) continue
    if (abs((x - site.x) * dz - (z - site.z) * dx) > 3.1) continue
    nearest = site
    distance = ahead
  }
  return { site: nearest, passed: distance <= 0 }
}
