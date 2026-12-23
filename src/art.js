import * as T from 'three'
import blossoms from '../assets/blossom.webp'
import horizon from '../assets/horizon.webp'

let seed = 834671
export function rand(min = 0, max = 1) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return min + ((max - min) * seed) / 4294967296
}
export const pick = (values) => values[Math.floor(rand(0, values.length))]
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const pi = Math.PI
export const clamp = T.MathUtils.clamp
export const { sin, cos, abs, max, min, hypot } = Math

const loader = new T.TextureLoader()
export const [skyImage, flowers] = await Promise.all([horizon, blossoms].map((url) => loader.loadAsync(url)))
for (const image of [skyImage, flowers]) image.colorSpace = T.SRGBColorSpace
skyImage.wrapS = T.MirroredRepeatWrapping

export function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

function grain(ctx, w, h, count, size) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rand() < 0.48 ? 'rgba(255,255,255,.12)' : 'rgba(2,0,24,.1)'
    ctx.fillRect(rand(0, w), rand(0, h), rand(1, size), rand(0.4, 1.8))
  }
}
export const wood = paint(512, 128, (c, w, h) => {
  c.fillStyle = '#e7c8ae'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 125; i++) {
    const y = rand(0, h)
    c.beginPath()
    c.moveTo(0, y)
    for (let x = 0; x <= w; x += 4) c.lineTo(x, y + sin(x * 0.025 + y) * sin(y) * 2 + sin(x * 0.09 + y) * 0.3)
    c.strokeStyle = 'rgba(42,16,38,' + rand(0.01, 0.16) + ')'
    c.stroke()
  }
  grain(c, w, h, 4300, 14)
  c.fillStyle = '#39283b77'
  c.fillRect(0, 0, w, 2)
  c.fillStyle = '#ffeecd99'
  c.fillRect(0, 2, w, 1)
})
export function masonry(c, w, h) {
  c.fillStyle = '#665e71'
  c.fillRect(0, 0, w, h)
  for (let row = 0; row < 12; row++) {
    for (let col = -1; col < 6; col++) {
      const x = ((col + (row % 2) * 0.5) * w) / 6,
        y = (row * h) / 12
      c.fillStyle = 'hsl(' + rand(217, 260) + ' 10% ' + rand(62, 83) + '%)'
      c.beginPath()
      c.roundRect(x + 1, y + 1, w / 6 - 2, h / 12 - 2, rand(3, 8))
      c.fill()
      c.fillStyle = '#ffedd874'
      c.fillRect(x + 5, y + 2, w / 6 - 10, 2)
      c.fillStyle = '#36344d55'
      c.fillRect(x + 5, y + h / 12 - 4, w / 6 - 10, 3)
    }
  }
  grain(c, w, h, 53000, 4)
}
export const stone = paint(512, 512, masonry)
export const tiles = paint(512, 256, (c, w, h) => {
  for (let x = 0; x < w; x += 16) {
    const g = c.createLinearGradient(x, 0, x + 16, 0)
    ;['#74809d', '#c3d5ed', '#6a7798', '#455374', '#8393ab'].forEach((s, i) => g.addColorStop(i / 4, s))
    c.fillStyle = g
    c.fillRect(x, 0, 16, h)
  }
  for (let y = 0; y < h; y += 32) {
    c.fillStyle = '#19244399'
    c.fillRect(0, y, w, 3)
    c.fillStyle = '#ffeace88'
    c.fillRect(0, y + 3, w, 1)
  }
  grain(c, w, h, 7500, 3)
})
// Warm leaded glass: small diamond panes held in dark lead.
export const paper = paint(256, 256, (c, w, h) => {
  const g = c.createRadialGradient(110, 157, 2, 128, 124, 170)
  g.addColorStop(0, '#ffe9b4')
  g.addColorStop(0.52, '#f3a552')
  g.addColorStop(1, '#8a3f28')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 32)
    for (let x = 0; x < w; x += 32) {
      c.fillStyle = (x * 7 + y * 3) % 5 < 2 ? 'rgba(255,244,210,.13)' : 'rgba(84,34,22,.13)'
      c.beginPath()
      c.moveTo(x + 16, y)
      c.lineTo(x + 32, y + 16)
      c.lineTo(x + 16, y + 32)
      c.lineTo(x, y + 16)
      c.fill()
    }
  c.strokeStyle = '#2c1f20'
  c.lineWidth = 3
  for (let i = -h; i < w; i += 32) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i + h, h)
    c.moveTo(i, h)
    c.lineTo(i + h, 0)
    c.stroke()
  }
  c.fillStyle = '#2f2322'
  c.fillRect(122, 0, 12, h)
  c.fillRect(0, 122, w, 10)
  c.lineWidth = 12
  c.strokeRect(0, 0, w, h)
})
// Horn panes of an iron lantern with a candle burning behind them.
export const horn = paint(64, 128, (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h * 0.62, 2, w / 2, h * 0.55, h * 0.62)
  g.addColorStop(0, '#fff6cf')
  g.addColorStop(0.3, '#ffc864')
  g.addColorStop(1, '#a2521f')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
})
export function radial(stops) {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, a] of stops) g.addColorStop(at, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export const halo = radial([
  [0, 1],
  [0.12, 0.62],
  [0.3, 0.23],
  [0.6, 0.058],
  [1, 0],
])
export const soft = radial([
  [0, 1],
  [0.36, 0.72],
  [0.76, 0.21],
  [1, 0],
])
export const solid = new T.MeshLambertMaterial()
export const unlit = new T.MeshBasicMaterial()
export const timber = new T.MeshLambertMaterial({ map: wood })
export const brick = new T.MeshLambertMaterial({ map: stone })
export const panes = new T.MeshBasicMaterial({ map: paper })
export const lamp = new T.MeshBasicMaterial({ map: horn })
export const canopy = new T.MeshBasicMaterial({ map: flowers, side: T.DoubleSide, alphaTest: 0.43 })
canopy.onBeforeCompile = (shader) => {
  // Thin out edge-on sprays and branches that would occlude the follow camera.
  shader.vertexShader =
    'varying float branchView;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    vec3 face = mat3(modelViewMatrix) * instanceMatrix[2].xyz;
    vec3 center = (modelViewMatrix * instanceMatrix[3]).xyz;
    branchView = abs(dot(normalize(face),normalize(center)));
  `,
    )
  shader.fragmentShader = 'varying float branchView;\n' + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <alphatest_fragment>',
    `
    diffuseColor.a *= smoothstep(2.5,5.0,vFogDepth)*smoothstep(.20,.56,branchView);
    #include <alphatest_fragment>
  `,
  )
}
export const shade = new T.MeshBasicMaterial({
  map: soft,
  transparent: true,
  opacity: 0.58,
  depthWrite: false,
})
export const pool = new T.MeshBasicMaterial({
  map: halo,
  transparent: true,
  opacity: 0.72,
  blending: T.AdditiveBlending,
  depthWrite: false,
  fog: false,
})
const cube = new T.BoxGeometry()
const globe = new T.SphereGeometry(0.5, 12, 9)
const bead = new T.IcosahedronGeometry(0.5, 0)
const boulder = new T.DodecahedronGeometry(0.5)
const plane = new T.PlaneGeometry()
const tubes = new Map()
const up = V(0, 1, 0)
const transform = new T.Object3D()
const tint = new T.Color()

// Group repeated pieces by geometry and surface so a whole street shares draw calls.
export class Builder {
  constructor(group) {
    this.group = group
    this.batches = new Map()
    this.lights = []
  }
  piece(geometry, material, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    if (rx.isQuaternion) transform.quaternion.copy(rx)
    else transform.rotation.set(rx, ry, rz, 'YXZ')
    transform.updateMatrix()
    const key = geometry.id + ':' + material.id
    if (!this.batches.has(key)) this.batches.set(key, { geometry, material, matrices: [], colors: [] })
    const batch = this.batches.get(key)
    batch.matrices.push(transform.matrix.clone())
    batch.colors.push(color)
  }
  box(x, y, z, w, h, d, color, mat = solid, ry = 0, rx = 0, rz = 0) {
    this.piece(cube, mat, color, x, y, z, w, h, d, rx, ry, rz)
  }
  ball(x, y, z, w, h, d, color, mat = solid, rx = 0, ry = 0, rz = 0) {
    this.piece(max(w, h, d) < 0.27 ? bead : globe, mat, color, x, y, z, w, h, d, rx, ry, rz)
  }
  rock(x, y, z, w, h, d, color) {
    this.piece(boulder, solid, color, x, y, z, w, h, d, rand(-0.2, 0.2), rand(0, 6), rand(-0.28, 0.28))
  }
  card(x, y, z, w, h, color, mat, ry = 0, rx = 0, rz = 0) {
    this.piece(plane, mat, color, x, y, z, w, h, 1, rx, ry, rz)
  }
  shadow(x, y, z, w, d) {
    this.card(x, y + 0.022, z, w, d, 0x110d2b, shade, 0, -pi / 2)
  }
  glow(x, y, z, size, color = 0xff751e, opacity = 0.65) {
    this.lights.push({ x, y, z, size, color, opacity })
  }
  tube(x, y, z, top, bottom, h, color, n = 10, mat = solid, rotation = 0) {
    const ratio = Math.round((top / bottom) * 100) / 100
    const key = n + ':' + ratio
    if (!tubes.has(key)) tubes.set(key, new T.CylinderGeometry(ratio, 1, 1, n))
    this.piece(tubes.get(key), mat, color, x, y, z, bottom, h, bottom, rotation)
  }
  beam(a, b, r, color, end = r, n = 7, mat = solid) {
    const dir = b.clone().sub(a)
    const p = a.clone().lerp(b, 0.5)
    this.tube(
      p.x,
      p.y,
      p.z,
      end,
      r,
      dir.length(),
      color,
      n,
      mat,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
  }
  finish() {
    for (const { geometry, material, matrices, colors } of this.batches.values()) {
      // Keep small batches together. Group larger ones by location so trees
      // behind the camera don't render just because a distant tree is visible.
      const partition =
        (geometry.index?.count ?? geometry.attributes.position.count) * matrices.length > 54000
      const cells = new Map()
      for (let i = 0; i < matrices.length; i++) {
        const e = matrices[i].elements
        const key = partition ? Math.round(e[12] / 168) + 100 * Math.round(e[14] / 168) : 0
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(i)
      }
      for (const cell of cells.values()) {
        const mesh = new T.InstancedMesh(geometry, material, cell.length)
        cell.forEach((source, i) => {
          mesh.setMatrixAt(i, matrices[source])
          mesh.setColorAt(i, tint.set(colors[source]))
        })
        this.group.add(mesh)
      }
    }
    this.batches.clear()
    if (this.lights.length) this.group.add(lightSprites(this.lights))
  }
}
function lightSprites(lights) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  geo.instanceCount = lights.length
  const positions = [],
    colors = []
  for (const l of lights) {
    positions.push(l.x, l.y, l.z, l.size)
    const c = new T.Color(l.color)
    colors.push(c.r, c.g, c.b, l.opacity)
  }
  geo.setAttribute('source', new T.InstancedBufferAttribute(new Float32Array(positions), 4))
  geo.setAttribute('lightColor', new T.InstancedBufferAttribute(new Float32Array(colors), 4))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { map: { value: halo } },
      vertexShader: `
      attribute vec4 source, lightColor;
      varying vec2 vUv;
      varying vec4 vColor;
      void main(){
        vUv=uv;
        vec4 mv=modelViewMatrix*vec4(source.xyz,1.);
        mv.xy+=position.xy*source.w;
        mv.z+=source.w*.13;
        vColor=lightColor;
        vColor.a*=1.-smoothstep(65.,154.,-mv.z);
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;
      varying vec4 vColor;
      void main(){
        gl_FragColor=vec4(vColor.rgb, vColor.a*texture2D(map,vUv).a);
        #include <colorspace_fragment>
      }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}
