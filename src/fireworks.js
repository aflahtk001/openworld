import * as T from 'three'
import {
  finaleStart, findPlaces, flight, istInput, launchTime, lifetimeMs, randomSequence, readFinaleCount, skyMessage,
} from './fuses.js'
import { createFinale } from './fireworkFinale.js'

const $ = (id) => document.getElementById(id)
const smooth = T.MathUtils.smoothstep
const tube = new T.CylinderGeometry(0.115, 0.115, 0.56, 12)
const cap = new T.ConeGeometry(0.17, 0.25, 12)
const band = new T.CylinderGeometry(0.122, 0.122, 0.06, 12)
const brass = new T.MeshBasicMaterial({ color: 0xffdf91 })
function color(ink, hue) {
  if (ink === 'rainbow') return new T.Color().setHSL(hue, 1, 0.54)
  const c = new T.Color(ink)
  return c.multiplyScalar(1 / (Math.max(c.r, c.g, c.b) || 1)).addScalar(0.035)
}

const trailGeometry = new T.BufferGeometry()
const tail = []
for (let i = 0; i < 65; i++) {
  const t = i / 65
  tail.push((Math.random() - 0.5) * t * 0.35, -0.3 - 2 * t, (Math.random() - 0.5) * t * 0.35)
}
trailGeometry.setAttribute('position', new T.Float32BufferAttribute(tail, 3))

function rocket(scene, spot, tint) {
  const body = new T.Mesh(tube, new T.MeshBasicMaterial({ color: tint }))
  const top = new T.Mesh(cap, brass)
  top.position.y = 0.405
  body.add(top)
  for (const height of [-0.21, 0.21]) {
    const ring = new T.Mesh(band, brass)
    ring.position.y = height
    body.add(ring)
  }
  body.position.copy(spot)
  body.position.y += 0.28
  const trail = new T.Points(
    trailGeometry,
    new T.PointsMaterial({
      color: tint,
      size: 0.065,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  )
  trail.visible = false
  body.add(trail)
  body.userData.trail = trail
  scene.add(body)
  return body
}

// Sample the browser's shaped glyphs, including scripts with combining marks.
function lettering(name) {
  const lines = name.split('\n')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const font = 'bold 52px Arial, sans-serif'
  ctx.font = font
  const w = Math.ceil(Math.max(...lines.map((line) => ctx.measureText(line).width))) + 24
  const h = 96 + (lines.length - 1) * 64
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ctx.textAlign = 'center'
  lines.forEach((line, i) => ctx.fillText(line, w / 2, 66 + i * 64))
  const pixels = ctx.getImageData(0, 0, w, h).data
  const dots = []
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) if (pixels[(y * w + x) * 4 + 3] > 90) dots.push([x - w / 2, h / 2 - y])
  if (!dots.length) throw new Error('Enter a visible message.')
  return { dots, w, h }
}

// Spectators can see the show even when indoors or facing away from the launch.
function skyPreview(batch, label, height) {
  if (!batch.remote) return null
  const preview = document.createElement('canvas')
  preview.width = 600
  preview.height = Math.ceil(height)
  preview.setAttribute('aria-label', label)
  $('spectatorSky').append(preview)
  return preview
}

function sparks(scene, batch) {
  const { dots, w, h } = batch.mask
  const count = dots.length + Math.min(600, 100 * batch.shells.length)
  const points = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const random = randomSequence(batch.id || 1)
  const palette = []
  const velocities = []
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2
    const speed = 1 + random() * 4
    velocities.push([Math.cos(a) * speed, Math.sin(a) * speed, random() * 4 - 2])
    const tint = color(batch.ink, dots[i] ? 0.8 * (dots[i][0] / w + 0.5) : random())
    tint.toArray(colors, i * 3)
    palette.push(tint.getStyle())
  }
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(points, 3)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  const material = new T.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { age: { value: 0 }, size: { value: 1 } },
    vertexShader: `
      uniform float age, size;
      varying vec3 tint;
      void main(){
        float flicker = .76 + .24*sin(age*13. + float(gl_VertexID)*41.7);
        tint = color * flicker;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = size * flicker;
      }`,
    fragmentShader: `
      uniform float age;
      varying vec3 tint;
      void main(){
        float d = length(gl_PointCoord-.5)*2.;
        float glow = exp(-5.*d*d);
        gl_FragColor = vec4(tint, glow*(1.-smoothstep(3.3,5.4,age)));
      }`,
  })
  const cloud = new T.Points(geometry, material)
  cloud.frustumCulled = false
  scene.add(cloud)
  const previewScale = Math.min(2, 550 / w, 340 / h)
  const preview = skyPreview(batch, batch.name + ' fireworks', Math.max(184, h * previewScale + 20))
  const ctx = preview?.getContext('2d')
  return {
    update(age, camera) {
      cloud.position.copy(batch.center)
      cloud.quaternion.copy(camera.quaternion)
      const range = camera.position.distanceTo(batch.center)
      const height = 2 * range * Math.tan((camera.fov * Math.PI) / 360)
      const scale = Math.min(0.074, (0.76 * height * camera.aspect) / w, (0.58 * height) / h, 19 / w, 12 / h)
      material.uniforms.age.value = age
      material.uniforms.size.value = T.MathUtils.clamp(((scale * $('world').height) / height) * 5, 3, 15)
      const expand = 1 - (1 - smooth(age, 0, 0.95)) ** 2
      const fall = Math.max(0, age - 2.8)
      for (let i = 0; i < count; i++) {
        const [vx, vy, vz] = velocities[i]
        if (dots[i]) {
          const drift = (1 - expand) * age + fall * 0.11
          position.setXYZ(
            i,
            dots[i][0] * scale * expand + vx * drift,
            dots[i][1] * scale * expand + vy * drift - fall * fall * 0.65,
            vz * drift,
          )
        } else {
          const shell = batch.shells[(i - dots.length) % batch.shells.length]
          const radius = 1 - Math.exp(-age * 2)
          position.setXYZ(i, shell.side + vx * radius, vy * radius - age * age * 1.15, vz * radius)
        }
      }
      if (ctx) {
        const factor = previewScale / Math.max(scale, 0.001)
        ctx.clearRect(0, 0, preview.width, preview.height)
        ctx.globalCompositeOperation = 'lighter'
        preview.style.opacity = 1 - smooth(age, 3.3, 5.4)
        for (let i = 0; i < count; i++) {
          ctx.fillStyle = palette[i]
          ctx.globalAlpha = 0.75 + 0.25 * Math.sin(age * 13 + i * 41.7)
          const size = i < dots.length ? Math.max(1, 2 * previewScale) : 3
          ctx.fillRect(300 + points[i * 3] * factor, preview.height / 2 - points[i * 3 + 1] * factor, size, size)
        }
      }
      position.needsUpdate = true
    },
    dispose() {
      preview?.remove()
      cloud.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createFireworks(scene, camera, player, music, network, online, placement) {
  const batches = new Set()
  const bag = $('bag'),
    timing = $('timing'),
    fuse = $('fuse')
  let tracking = null,
    self = null
  const clock = () => (online() ? network.serverNow() : Date.now())
  async function send(request) {
    const result = await network.changeFirework(request)
    if (!result.ok) {
      $('bagError').textContent = result.error
      return false
    }
    return true
  }
  function receive({ snapshot, self: owner, removed, batch }) {
    if (snapshot) {
      self = owner
      for (const b of batches) if (b.id) remove(b)
      for (const item of snapshot) receive({ batch: item })
      return
    }
    const existing = [...batches].find((b) => b.id === (removed ?? batch.id))
    if (removed) {
      if (existing) remove(existing)
      return
    }
    const at = batch.at ?? Infinity
    if (existing) {
      existing.at = at
      return
    }
    let mask
    try {
      mask = lettering(batch.name)
    } catch {
      return
    }
    add({ ...batch, at, mask, remote: batch.owner !== self })
  }
  function remove(batch) {
    for (const { body } of batch.shells) {
      body.removeFromParent()
      body.material.dispose()
      body.userData.trail.material.dispose()
    }
    batch.cloud?.dispose()
    batch.row.remove()
    batches.delete(batch)
    if (tracking === batch) tracking = null
  }
  function open() {
    $('bagError').textContent = ''
    $('finaleCount').disabled = !$('showMultiple').checked
    bag.showModal()
    $('skyName').select()
  }
  bag.querySelector('.close').onclick = () => bag.close()
  $('showMultiple').onchange = () => {
    $('finaleCount').disabled = !$('showMultiple').checked
  }
  timing.onchange = () => {
    for (const [mode, field] of [
      ['delay', 'delay'],
      ['ist', 'instant'],
    ]) {
      $(mode + 'Row').hidden = $(field).disabled = mode !== timing.value
    }
    if (timing.value === 'ist') $('instant').value = istInput(clock() + 60000)
  }
  $('ink').onchange = () => {
    $('tint').hidden = $('ink').value === 'rainbow'
    if ($('ink').value.startsWith('#')) $('tint').value = $('ink').value
  }
  $('tint').oninput = () => {
    $('ink').value = 'custom'
  }
  $('setup').onsubmit = async (event) => {
    event.preventDefault()
    $('bagError').textContent = ''
    try {
      const site = placement()
      if (!site) throw new Error('Stand on dry ground outdoors to place fireworks.')
      const name = skyMessage($('skyName').value)
      const mask = lettering(name)
      const count = $('quantity').valueAsNumber
      const finaleCount = readFinaleCount($('showMultiple').checked, $('finaleCount').valueAsNumber)
      const occupied = [...batches].flatMap((b) => b.shells.map((s) => s.start))
      if (!online() && occupied.length + count > 24)
        throw new Error('Up to 24 rockets can be active across all shows.')
      const spots = findPlaces(player, site, count, occupied)
      const at = launchTime(
        timing.value,
        timing.value === 'ist' ? $('instant').value : $('delay').value,
        clock(),
      )
      const ink = $('ink').value === 'custom' ? $('tint').value : $('ink').value
      const config = { name, ink, spots, yaw: site.yaw, finale: finaleCount > 0, finaleCount }
      if (online()) {
        $('placeBatch').disabled = true
        const mode = timing.value
        const value = mode === 'delay' ? $('delay').valueAsNumber : at
        if (!(await send({ ...config, action: 'place', mode, value }))) return
      } else add({ ...config, at, mask })
      bag.close()
    } catch (error) {
      $('bagError').textContent = error.message
    } finally {
      $('placeBatch').disabled = false
    }
  }
  function add({ name, ink, spots, yaw, at, mask, id, finale, finaleCount, remote = false }) {
    const count = spots.length
    const spacing = Math.min(1.45, 10 / Math.max(1, count - 1))
    const center = new T.Vector3()
    const shells = spots.map((spot, i) => {
      const body = rocket(scene, spot, color(ink, i / count))
      center.add(body.position)
      return { body, start: body.position.clone(), side: (i - (count - 1) / 2) * spacing }
    })
    center.divideScalar(count)
    center.y += 16
    const row = document.createElement('div')
    const label = document.createElement('span')
    const light = document.createElement('button'),
      cancel = document.createElement('button')
    const batch = {
      name, at, center, shells, mask, ink, row, label, yaw, id, remote,
      finaleCount: readFinaleCount(finale, finaleCount),
    }
    light.type = cancel.type = 'button'
    light.textContent = 'Light'
    cancel.textContent = 'Cancel'
    light.onclick = async () => {
      if (id) {
        if (!(await send({ action: 'light', id }))) return
      } else batch.at = Date.now()
      bag.close()
    }
    cancel.onclick = () => (id ? send({ action: 'cancel', id }) : remove(batch))
    row.append(label, light, cancel)
    if (!remote) $('pending').append(row)
    batches.add(batch)
  }
  function update(outdoors) {
    if (!batches.size && fuse.hidden && !$('hud').classList.contains('watchingFireworks')) return
    const now = clock()
    let next
    for (const b of batches) {
      const t = (now - b.at) / 1000
      const duration = lifetimeMs(b.finaleCount) / 1000
      if (t >= duration) {
        remove(b)
        continue
      }
      if (t < 0) {
        if (b.remote) continue
        const seconds = Math.ceil(-t)
        const remaining = Number.isFinite(seconds)
          ? [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
              .map((n) => String(n).padStart(2, '0'))
              .join(':')
          : 'Ready to light'
        const title = b.name.split('\n')[0]
        const summary = [...title].slice(0, 12).join('')
        const text = summary + (summary === b.name ? '' : '…') + ' ×' + b.shells.length + ' · ' + remaining
        if (text !== b.label.textContent) b.label.textContent = text
        if (!next || b.at < next.at) next = b
        continue
      }
      if (!b.launched) {
        // Choose a free height at ignition, including when a timer is lit early.
        const nearby = [...batches].filter(
          (other) =>
            other.launched &&
            now - other.at < lifetimeMs(other.finaleCount) &&
            Math.hypot(other.center.x - b.center.x, other.center.z - b.center.z) < 6,
        )
        while (nearby.some((other) => Math.abs(other.center.y - b.center.y) < 7)) b.center.y += 10
        b.launched = true
        b.row.remove()
        if (!b.remote && outdoors && player.distanceTo(b.shells[0].start) < 14) tracking = b
      }
      const rise = 1 - (1 - Math.min(t / flight, 1)) ** 2
      for (const { body, start, side } of b.shells) {
        body.visible = t < flight
        body.userData.trail.visible = true
        body.userData.trail.rotation.y = 14 * t
        body.position.lerpVectors(start, b.center, rise)
        body.position.x += Math.cos(b.yaw) * side * rise
        body.position.z += Math.sin(b.yaw) * side * rise
      }
      if (tracking === b && outdoors) {
        const normal = camera.quaternion.clone()
        camera.lookAt(b.center.x, T.MathUtils.lerp(b.shells[0].start.y, b.center.y, rise), b.center.z)
        camera.quaternion.slerp(normal, 1 - smooth(t, 0, 0.48) + smooth(t, duration - 1, duration))
      }
      if (b.finaleCount && t >= finaleStart && !b.showingFinale) {
        b.cloud?.dispose()
        b.showingFinale = true
        b.cloud = createFinale(scene, b, skyPreview(b, 'Fireworks finale', 320))
      } else if (t >= flight && !b.cloud) {
        b.cloud = sparks(scene, b)
        if (t - flight < 0.3 && outdoors && player.distanceTo(b.shells[0].start) < 45) music.chime()
      }
    }
    $('hud').classList.toggle('watchingFireworks', Boolean(tracking && outdoors))
    for (const b of batches) {
      if (!b.cloud) continue
      const age = (now - b.at) / 1000 - (b.showingFinale ? finaleStart : flight)
      const distance = player.distanceTo(b.shells[0].start)
      b.cloud.update(age, camera, outdoors && distance < 45 ? music : null)
    }
    fuse.hidden = !next
    if (next && fuse.textContent !== next.label.textContent) fuse.textContent = next.label.textContent
  }
  return {
    open,
    receive,
    update,
    releaseCamera() {
      tracking = null
    },
  }
}
