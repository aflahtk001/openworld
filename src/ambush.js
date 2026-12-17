import { MathUtils, Quaternion } from 'three'

const { clamp, lerp, smoothstep } = MathUtils
const inverse = new Quaternion()

// The rig pivots between the eyes. Sweep from the chosen hiding place into
// the current view, so a last-second camera turn can't leave the face behind.
export function strikePose(scare, camera, position) {
  const p = scare.age / scare.duration
  const direction = scare.fromAbove ? 1 : -1
  const { side } = scare
  const attack = smoothstep(p, 0, 0.49)
  const retreat = scare.kind === 'seized' ? 0 : smoothstep(p, 0.79, 1)
  const reach = attack * (1 - retreat)
  position
    .copy(scare.origin ?? scare)
    .sub(camera.position)
    .applyQuaternion(inverse.copy(camera.quaternion).invert())
  if (scare.cover) return pounce(camera, position, p, side, retreat)
  if (scare.kind === 'behind' || scare.kind === 'front' || scare.kind === 'charge')
    return overShoulder(camera, position, p, side, retreat)

  // Cross the edge of the frustum head first, then pull in past the avatar.
  // Use the actual projection so the sweep also works in portrait mode.
  const far = clamp(-position.z, 3.5, 16)
  const near = scare.kind === 'rush' ? 1.32 : 1.04
  const depth = lerp(near, far, (1 - attack) ** 2) + 1.65 * retreat
  const halfHeight = depth / camera.projectionMatrix.elements[5]
  const halfWidth = halfHeight * camera.aspect
  const start = Math.max(direction * position.y, (far / camera.projectionMatrix.elements[5]) * 1.12 + 0.65)
  const edge = lerp(start, halfHeight * 1.12 + 0.65, smoothstep(p, 0, 0.17))
  const sweep = 1 - smoothstep(p, 0, 0.44)
  const offset = clamp((position.x / far) * depth, -0.55 * halfWidth, 0.55 * halfWidth)
  const arc = Math.sin(Math.PI * attack)
  const recoil = Math.sin(Math.PI * smoothstep(p, 0.37, 0.68))
  position
    .set(
      offset * (1 - attack) +
        side * (Math.min(0.58, halfWidth * 0.34) * arc + 0.04 * recoil + 0.32 * retreat),
      direction * (edge * sweep - 0.08 * recoil + (halfHeight + 1.5) * retreat),
      -depth,
    )
    .applyQuaternion(camera.quaternion)
    .add(camera.position)

  return {
    reach,
    dive: scare.fromAbove ? 1 - smoothstep(p, 0.15, 0.53) + retreat : 0,
    tilt: side * (0.25 * reach - 0.36 * arc - 0.13 * recoil),
    light: smoothstep(p, 0.06, 0.2) * (1 - retreat) * lerp(4.3, 1.68, attack),
  }
}

// Rise over the traveler's hat, throw both arms forward and close the
// remaining distance. The frontal surprise has a shorter windup.
function overShoulder(camera, position, p, side, retreat) {
  const leap = smoothstep(p, 0, 0.43)
  const arc = Math.sin(Math.PI * leap)
  const recoil = Math.sin(Math.PI * smoothstep(p, 0.37, 0.72))
  const depth = lerp(1.01, Math.max(1.01, -position.z), (1 - leap) ** 2) + 1.9 * retreat
  const height = depth / camera.projectionMatrix.elements[5]
  const width = height * camera.aspect
  const reach = leap * (1 - retreat)
  position
    .set(
      clamp(position.x * (1 - leap) ** 2, -width * 0.8, width * 0.8) +
        side * (Math.min(width * 0.28, 0.47) * arc - 0.045 * recoil),
      clamp(position.y * (1 - leap) ** 2, -height * 0.32, height * 0.46) +
        Math.min(height * 0.48, 0.85) * arc -
        0.06 * recoil -
        (height + 0.85) * retreat,
      -depth,
    )
    .applyQuaternion(camera.quaternion)
    .add(camera.position)
  return {
    reach,
    lean: side * (0.32 * arc - 0.1 * recoil),
    tilt: side * (0.36 - 0.61 * reach + 0.16 * recoil),
    light: smoothstep(p, 0, 0.09) * (1 - retreat) * lerp(5, 1.65, leap),
  }
}

// Start crouched at the actual rock or side passage, break sideways out of
// cover, then spring past the player's shoulder and across the lens.
function pounce(camera, position, p, side, retreat) {
  const emerge = smoothstep(p, 0, 0.22)
  const leap = smoothstep(p, 0.11, 0.48)
  const cross = smoothstep(p, 0.21, 0.5)
  const reach = leap * (1 - retreat)
  const depth = lerp(1.06, Math.max(1.06, -position.z), (1 - leap) ** 2) + retreat * 1.7
  const halfWidth = depth / camera.projectionMatrix.elements[0]
  const arc = Math.sin(Math.PI * leap)
  const recoil = Math.sin(Math.PI * smoothstep(p, 0.4, 0.72))
  const edge = lerp(position.x, side * Math.min(1.87, halfWidth * 0.84), emerge)
  position
    .set(
      edge * (1 - cross) + side * (-0.075 * recoil + (halfWidth + 1.5) * retreat),
      lerp(position.y, 0.31 * arc - 0.055 * recoil - 0.4 * retreat, emerge),
      -depth,
    )
    .applyQuaternion(camera.quaternion)
    .add(camera.position)
  return {
    reach,
    lean: side * (0.45 * (1 - cross) - 0.12 * recoil - 0.4 * retreat),
    tilt: side * (0.34 - 0.61 * reach + 0.1 * recoil),
    light: smoothstep(p, 0.07, 0.2) * (1 - retreat) * lerp(4.1, 1.68, leap),
  }
}
