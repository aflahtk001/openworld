import * as T from 'three'
import { burstFade, burstLifetime, finaleBursts, finaleStart, lifetimeMs, maxSimultaneous, randomSequence } from './fuses.js'

const starCount = 100
const trailSteps = 7

function makeStars(burst, ink) {
  const random = randomSequence(burst.seed)
  const tint = ink === 'rainbow'
    ? new T.Color().setHSL(burst.hue, 1, 0.6)
    : new T.Color(ink)
  tint.multiplyScalar(1 / (Math.max(tint.r, tint.g, tint.b) || 1))
  const stars = []
  for (let i = 0; i < starCount; i++) {
    // Evenly spaced directions on a sphere, with a shorter, warmer inner bloom.
    const z = (2 * i + 1) / starCount - 1
    const angle = i * 2.4 + random() * 0.14
    const inner = random() < 0.2
    const radius = burst.radius * (inner ? 0.52 : 1) * (0.85 + random() * 0.28)
    const ring = Math.sqrt(1 - z * z) * radius
    const color = tint.clone().lerp(new T.Color(0xffe5ac), inner ? 0.8 : random() * 0.24)
    stars.push({
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring,
      z: z * radius * 0.7,
      life: burstFade * (0.58 + 0.42 * random()),
      color,
      css: color.getStyle(),
    })
  }
  return stars
}

export function createFinale(scene, batch, preview) {
  const bursts = finaleBursts(batch.at, batch.id, batch.finaleCount)
  const duration = lifetimeMs(batch.finaleCount) / 1000 - finaleStart
  let first = 0
  const ctx = preview?.getContext('2d')
  // One dynamic draw call for all the overlapping bursts and their trails.
  const capacity = Math.min(bursts.length, maxSimultaneous) * starCount * trailSteps
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('spark', colors)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { size: { value: 1 } },
    vertexShader: `
      uniform float size;
      attribute vec4 spark;
      varying vec4 glow;
      void main(){
        glow = spark;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = size * (.4 + .85 * spark.w);
      }`,
    fragmentShader: `
      varying vec4 glow;
      void main(){
        vec2 p = 2. * gl_PointCoord - 1.;
        float r = dot(p, p);
        gl_FragColor = vec4(glow.rgb + .55 * exp(-24. * r), glow.w * exp(-4.5 * r));
      }`,
  })
  const cloud = new T.Points(geometry, material)
  cloud.frustumCulled = false
  scene.add(cloud)
  return {
    update(age, camera, music) {
      cloud.position.copy(batch.center)
      cloud.quaternion.copy(camera.quaternion)
      const range = camera.position.distanceTo(batch.center)
      const height = 2 * range * Math.tan((camera.fov * Math.PI) / 360)
      const halfWidth = Math.min(15, height * camera.aspect * 0.42)
      const halfHeight = Math.min(8, height * 0.4)
      const scale = Math.min(1, halfWidth / 7, halfHeight / 7)
      material.uniforms.size.value = T.MathUtils.clamp(0.21 * document.getElementById('world').height * scale / height, 3, 14)
      if (ctx) {
        ctx.clearRect(0, 0, preview.width, preview.height)
        ctx.globalCompositeOperation = 'lighter'
        preview.style.opacity = 1 - T.MathUtils.smoothstep(age, duration - 1.4, duration - 0.5)
      }
      let n = 0
      // Skip expired waves on a late join and release their stars as the show plays.
      while (first < bursts.length && age - bursts[first].delay >= burstLifetime) {
        bursts[first].stars = null
        first++
      }
      for (let i = first; i < bursts.length && bursts[i].delay <= age; i++) {
        const burst = bursts[i]
        const t = age - burst.delay
        if (!burst.stars) {
          burst.stars = makeStars(burst, batch.ink)
          if (t < 0.25) music?.crackle(burst.radius)
        }
        const x = burst.x * (halfWidth - burst.radius * scale * 0.8)
        const y = burst.y * halfHeight * 0.5
        for (const star of burst.stars) {
          if (t > star.life + 0.16) continue
          const { r, g, b } = star.color
          const twinkle = 0.86 + 0.14 * Math.sin(42 * t + star.life * 100)
          if (ctx) ctx.fillStyle = star.css
          for (let j = 0; j < trailSteps; j++) {
            // Sample earlier positions along a drag-limited trajectory with gravity.
            const u = t - j * 0.026
            if (u < 0) break
            if (u >= star.life) continue
            const radius = 1 - Math.exp(-3.1 * u)
            const dx = star.x * radius
            const dy = star.y * radius + 0.66 * u - 1.24 * u * u
            const alpha = twinkle * (1 - j / trailSteps) ** 2 * (1 - (u / star.life) ** 2)
            const flash = 0.85 * Math.exp(-12 * u)
            positions.setXYZ(n, x + dx * scale, y + dy * scale, -burst.depth + star.z * radius * scale)
            colors.setXYZW(n++, r + flash, g + flash, b + flash, alpha)
            if (ctx && j % 2 === 0) {
              ctx.globalAlpha = alpha
              const size = j ? 2 : 3.6
              ctx.fillRect(300 + 18 * (burst.x * 11 + dx), 160 - 18 * (burst.y * 3.6 + dy), size, size)
            }
          }
        }
      }
      geometry.setDrawRange(0, n)
      positions.needsUpdate = colors.needsUpdate = true
    },
    dispose() {
      preview?.remove()
      cloud.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}
