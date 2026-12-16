import * as T from 'three'
import { rand, pick, skyImage } from './art.js'
import { basins, gridStep, lakeArrival, streamCenter, surfaceLevel, waterLevel } from './headwaters.js'
import { terrainHeight } from './terrain.js'
import { pine } from './scenery.js'

const { abs, cos, max, min, sin, sqrt } = Math
const { smoothstep: smooth } = T.MathUtils

// A small, repeatable field of filtered random values supplies turbulence at
// several scales. All nine outlets share the texture, uniforms and materials.
function noiseMap() {
  const data = new Uint8Array(128 * 128 * 2)
  for (let i = 0; i < data.length; i++) data[i] = rand(0, 256)
  const map = new T.DataTexture(data, 128, 128, T.RGFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const common = `
  uniform float time, haze;
  uniform vec3 fogColor;
  uniform sampler2D field;
  varying vec3 world;
  varying vec2 coord;
  varying vec3 info;
  vec2 noise2(vec2 p) { return texture2D(field, p / 128.).rg; }
  vec3 fogged(vec3 color) {
    vec3 range = (world - cameraPosition) * haze;
    return mix(fogColor,color,exp(-dot(range,range)));
  }
`

function surface(uniforms, fragment, displace = '', transparent = false) {
  return new T.ShaderMaterial({
    uniforms,
    transparent,
    depthWrite: !transparent,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader:
      common +
      `
      attribute vec3 flow;
      void main(){
        world = (modelMatrix * vec4(position,1.)).xyz;
        coord = uv;
        info = flow;
        ` +
      displace +
      `
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: common + fragment,
  })
}

// Flow channels store water depth, current strength and distance to the lip.
// Match the terrain's diagonal on every quad so the stream meets both banks.
function upperLake(b, material) {
  const { x, z, radius, length, stream } = b
  const depth = length + stream
  const geo = new T.PlaneGeometry(radius * 2, depth, (radius * 2) / gridStep, depth / gridStep)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  const flow = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = depth / 2 - p.getZ(i)
    const y = surfaceLevel(b, v)
    const bed = terrainHeight(x + u, z - v)
    const outlet = b.outlets.some(([offset, width]) => abs(u - offset) < width + 1)
    const current = max(smooth(v, length - 4, length + 1), outlet ? 1 - smooth(v, 0, 6) : 0)
    p.setXYZ(i, x + u, y, z - v)
    flow.set([waterLevel(x + u, z - v) ? y - bed : -1, current, v], i * 3)
  }
  geo.setAttribute('flow', new T.BufferAttribute(flow, 3))
  return new T.Mesh(geo, material)
}

const lakeShader = `
  uniform sampler2D sky;
  void main(){
    if (info.x < 0.) discard;
    vec2 p = world.xz;
    float flow = info.y;
    p.y -= time * .28;
    vec2 a = noise2(p * vec2(.9,1.8) + vec2(time*.3,0.));
    vec2 b = noise2(p * vec2(2.8,6.) + a * 1.7 - vec2(.45,.35)*time);
    vec2 ripple = a + .57*b - .785;
    vec3 eye = normalize(world - cameraPosition);
    vec3 n = normalize(vec3(ripple.x*.17, 1., ripple.y*.24));
    vec3 ray = reflect(eye,n);
    vec2 uvSky = vec2(atan(ray.x,-ray.z)/3.14159+.31, asin(clamp(ray.y,-1.,1.))*1.04+.236);
    vec3 reflection = texture2D(sky,vec2(uvSky.x,clamp(uvSky.y,.005,.96))).rgb;
    float deep = smoothstep(0.,2.6,info.x + ripple.x*.27);
    vec3 color = mix(vec3(.04,.53,.49), vec3(.004,.15,.22),deep);
    color *= .94 + .33*ripple.y;
    float fresnel = pow(1.-clamp(-eye.y,0.,1.),3.);
    color += (.24+.62*fresnel)*reflection;
    float glint = smoothstep(.46,.63,ripple.y);
    color += glint*vec3(.72,.74,.61)*b.x;
    float wake = noise2((p-vec2(0.,time*2.))*vec2(5.,1.5)+a*2.).x;
    float streaks = noise2(vec2(p.x*6.,p.y-time*2.)+a*.4).x;
    float bank = 1.-smoothstep(.02,.34,info.x + .2*ripple.x);
    float foam = smoothstep(.61,.92,wake*.54+b.y*.46) * (.12 + flow + bank);
    float froth = flow*(.09+.21*a.x) + .22*bank + foam + (1.-smoothstep(0.,2.,info.z))*.21*streaks;
    color = mix(color,vec3(.74,.98,1.),clamp(froth,0.,1.));
    gl_FragColor = vec4(fogged(color),1.);
    #include <colorspace_fragment>
  }`

// A closed cross-section leaves a real underside and two side faces. Each
// column follows a ballistic arc. Its travel time also drives the shader,
// so the foam accelerates and stretches as it approaches the plunge pool.
function cascade(b, offset, radius, material) {
  const x = b.x + offset
  const steps = 32,
    across = radius * 10
  const positions = [],
    flow = [],
    uv = [],
    indices = []
  const stride = (across + 1) * 2
  const duration = sqrt((2 * (b.level + 0.55)) / 9.81)
  const speed = 1.6 + radius * 0.17
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      seconds = duration * t
    for (let k = 0; k < stride; k++) {
      const underside = k > across
      const i = underside ? stride - k - 1 : k
      const u = (2 * i) / across - 1
      const r = radius * u,
        seed = x + r
      const edge = 1 - u * u
      const fluting = 0.32 * sin(seed * 2.6) + 0.15 * sin(seed * 7.2) + 0.08 * sin(seed * 13)
      const vx = u * (0.2 + 0.09 * sin(x)) * t + 0.14 * sin(x)
      const vz = speed + fluting * 0.56 + edge * 0.27
      const thickness = underside ? (0.14 + 0.66 * edge) / (1 + 2.4 * t) : 0
      const angle = Math.atan2(9.81 * seconds, vz)
      positions.push(
        x + r + seconds * vx,
        b.level - 4.905 * seconds ** 2 - thickness * cos(angle),
        b.z + seconds * vz - thickness * sin(angle),
      )
      uv.push(seed, seconds)
      flow.push(t, u, underside ? 1 : 0)
      if (j === steps) continue
      const a = j * stride + k,
        c = j * stride + ((k + 1) % stride)
      indices.push(a, a + stride, c, c, a + stride, c + stride)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('flow', new T.Float32BufferAttribute(flow, 3))
  geo.setIndex(indices)
  return { mesh: new T.Mesh(geo, material), speed, range: speed * duration }
}

const fallMotion = `
  float t = info.x;
  float phase = (coord.y-time)*10.;
  float waves = sin(coord.x*3.4+phase) + .52*cos(coord.x*8.+phase*.75);
  world.z += waves * t * .21;
  world.x += t * (.13*sin(phase+coord.x) + .21*sin(world.y*.38+time*3.));
`

const fallShader = `
  void main(){
    float t = info.x;
    vec2 p = vec2(coord.x,coord.y-time);
    vec2 eddy = noise2(p * vec2(1.25,4.));
    vec2 streak = noise2(p*vec2(5.8,3.4) + eddy*.63);
    vec2 fine = noise2(p*vec2(17.,13.) + eddy*1.8);
    float strand = noise2(vec2(coord.x*2.2,t*.67)).x;
    float rim = smoothstep(.72,1.,abs(info.y));
    float froth = .21*eddy.x + .24*streak.x + .19*fine.y + .36*strand;
    float aeration = smoothstep(0.,.38,t)*.11 + .13*rim + .18*t*t;
    float cuts = smoothstep(.07,.45,t) * (.14+.35*rim+.13*t);
    if (froth + .11*strand < cuts) discard;
    vec3 deep = mix(vec3(.012,.23,.32),vec3(.045,.34,.49),eddy.y);
    vec3 color = mix(deep,vec3(.32,.69,.85),smoothstep(.38,.73,froth+aeration));
    color = mix(color,vec3(.94,.99,1.),smoothstep(.59,.93,froth+aeration));
    color += vec3(.15,.18,.14)*smoothstep(.55,.96,fine.x*streak.y);
    color *= 1. - .28*info.z - .15*(1.-strand);
    gl_FragColor = vec4(fogged(color),1.);
    #include <colorspace_fragment>
  }`

// Broken rings expand away from a churning, irregular line of whitewater.
const foamShader = `
  void main(){
    vec2 p = world.xz;
    vec2 a = noise2(p * .96 + vec2(time*.32,-time*.64));
    vec2 b = noise2(p * 3.6 + 2.*a - vec2(.4,time));
    float d = length(coord*2.-1.) + (a.x-.5)*.19 + (b.x-.5)*.085;
    float rings = .5+.5*sin(36.*d-5.*time);
    float boil = 1.-smoothstep(.32,.63,d);
    float foam = smoothstep(.37,.74,.39*a.y + .61*b.y + .32*boil);
    float opacity = (.19+.78*foam)*boil + rings*rings*(.15+.5*foam)*(1.-smoothstep(.4,1.,d));
    vec3 color = mix(vec3(.07,.53,.59),vec3(.92,1.,1.),foam+.12);
    gl_FragColor = vec4(fogged(color),opacity);
    #include <colorspace_fragment>
  }`

function splash(x, b, radius, speed, range, foam, spray) {
  const z = b.z + range
  const base = new T.PlaneGeometry(radius * 3.9 + 5, 11)
  base.rotateX(-Math.PI / 2)
  base.translate(x, 0.055, z + 0.6)
  const pool = new T.Mesh(base, foam)
  const particles = new T.BufferGeometry()
  const positions = [],
    seeds = []
  for (let i = 0; i < 95 * radius; i++) {
    const mist = i % 6 === 0
    positions.push(x + rand(-radius * 1.12, radius * 1.12), 0.1, z + rand(-0.85, 1.2))
    seeds.push(rand(), rand(-1, 1), rand(-1, 1), mist ? rand(2.5, 5.5) : rand(0.04, 0.17))
  }
  // Small rivulets leave the main sheet with different launch velocities.
  // Negative size distinguishes falling spray from upward splash and mist.
  for (let i = 0; i < 115 * radius; i++) {
    const side = i % 2 ? 1 : -1
    const u = side * (1 - rand() ** 3)
    positions.push(x + u * radius, b.level, b.z)
    seeds.push(rand(), speed * rand(0.87, 1.42), u * rand(0.13, 0.64), -rand(0.025, 0.1))
  }
  particles.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  particles.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  particles.computeBoundingSphere()
  particles.boundingSphere.radius += 5
  const plume = new T.Points(particles, spray)
  plume.renderOrder = 1
  return [pool, plume]
}

function sprayMaterial(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec4 seed;
      varying float alpha;
      void main(){
        vec3 p = position;
        bool mist = seed.w > 1.;
        float phase;
        if (seed.w < 0.) {
          float duration = sqrt(position.y/4.905);
          phase = fract(seed.x + time/duration);
          float t = phase * duration;
          p += vec3(seed.z,-4.905*t,seed.y)*t;
        } else {
          phase = fract(seed.x + time * (mist ? .41 : 1.17) * (1.+.28*seed.y));
          p.xz += seed.yz * phase * 2.75;
          p.y += mist ? phase*3.7 : phase*(1.-phase)*(3.8+seed.z*3.2);
        }
        vec4 view = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(abs(seed.w)*(mist ? .55+phase : 1.)*680./max(.1,-view.z),1.,155.);
        alpha = (mist ? .17 : .86)*sin(phase*3.14159)*(1.-smoothstep(73.,175.,-view.z));
      }`,
    fragmentShader: `
      varying float alpha;
      void main(){
        float d = length(gl_PointCoord-.5);
        gl_FragColor = vec4(.74,.91,1.,alpha*(1.-smoothstep(.0,.5,d)));
        #include <colorspace_fragment>
      }`,
  })
}

const rock = [0x445166, 0x535c72, 0x4b475f, 0x373e57, 0x606579]
function decorateBanks(builder, b) {
  const { x, z, radius, level, length, stream } = b
  const landing = lakeArrival(b)
  const nearLanding = (px, pz) => {
    // Leave room for both the arriving traveler and the follow camera.
    const dx = px - landing.x,
      dz = pz - landing.z
    return dx > -3 && dx < 9 && dz > -3 && dz < 7
  }
  // Strata jut out beside the channels. Keep the rock faces clear of each
  // arc, so the falls remain visible from both shores and from underneath.
  for (let u = -radius; u <= radius; u += 1.6) {
    let gap = Infinity
    for (const [offset, r] of b.outlets) gap = min(gap, abs(u - offset) - r)
    if (gap < 0.7) continue
    const w = min(gap * 1.8, rand(4, 8))
    const top = terrainHeight(x + u, z)
    const depth = min(gap, 4) * rand(0.85, 1.5)
    for (let j = 0; j < 5; j++) {
      const t = j / 4
      const y = top * (1 - t)
      const size = rand(0.76, 1.24)
      const dz = t * depth + rand(-0.25, 0.7)
      builder.rock(x + u, y - 0.85, z + dz, w * size, j === 0 ? 3.6 : level * 0.48, depth + 2.2, pick(rock))
      if (gap > 1.8 && rand() < 0.62)
        builder.rock(x + u, y + 0.33, z + dz, w * size, 1, depth + 2.28, pick([0x496953, 0x547256, 0x628056]))
    }
    for (let j = 0; j < 4; j++) {
      const width = rand(1.1, 3.6)
      builder.rock(
        x + u + rand(-0.5, 0.5),
        0.22,
        z + depth + rand(0, 2.5),
        width,
        rand(1, 3),
        width,
        pick(rock),
      )
    }
  }
  // Broken buttresses wrap around the sides and back of the mountain.
  const end = length + stream
  for (const side of [-1, 1]) {
    for (let i = 0; i < end * 2; i++) {
      const v = rand(-1, end + 9)
      const d = rand(0.13, 0.9)
      const px = x + side * (radius + b.slope * d),
        pz = z - v
      if (nearLanding(px, pz)) continue
      const y = terrainHeight(px, pz)
      if (y < 1.4) continue
      const w = min(b.slope * 0.92, rand(3.8, 10))
      const h = min(y * 1.7, rand(6, 16))
      builder.rock(px, y - h * 0.23, pz, w, h, w * 1.24, pick(rock))
      if (w > 4 && rand() < 0.4)
        builder.rock(px, y + h * 0.14, pz, w * 0.8, h * 0.22, w, pick([0x475f4c, 0x556952]))
    }
    for (let v = 0; v <= end; v += 1.5) {
      const pz = z - v
      if (v < length * 0.87) continue
      const high = smooth(v, length * 0.87, end)
      const size = min(radius * 0.61, rand(4, 9))
      const cx = x + streamCenter(b, v) + side * (3.6 + size * 0.48 + rand(0, 1.3))
      if (abs(cx - x) > radius + 1) continue
      const ground = terrainHeight(cx, pz)
      const h = 2 + high * rand(3, 10)
      builder.rock(cx, ground - h * 0.24, pz, size, h * 1.7, size * 1.2, pick(rock))
    }
  }
  for (let i = 0; i < radius * 4; i++) {
    const u = rand(-radius, radius),
      v = end + rand(0.4, 15)
    const y = terrainHeight(x + u, z - v)
    if (y < 2) continue
    const size = rand(4, 10)
    builder.rock(x + u, y - 2, z - v, size, rand(8, 18), size * 1.27, pick(rock))
  }
  // A shaded cleft where the stream first emerges.
  const spring = x + streamCenter(b, end)
  builder.rock(spring, level + b.rise + 1.65, z - end - 1.7, 7, 4.6, 6.4, 0x373e57)
  for (let i = 0; i < radius * 18; i++) {
    const px = x + rand(-radius, radius),
      pz = z - rand(1, end)
    if (nearLanding(px, pz)) continue
    const y = terrainHeight(px, pz)
    const dry = y - waterLevel(px, pz)
    if (dry < 0.4 || dry > 5) continue
    if (
      abs(terrainHeight(px + 1, pz) - terrainHeight(px - 1, pz)) > 1.4 ||
      abs(terrainHeight(px, pz + 1) - terrainHeight(px, pz - 1)) > 1.4
    )
      continue
    if (dry > 0.9 && rand() < 0.36) pine(builder, px, y - 0.27, pz, rand(0.65, 1.37), false)
    else builder.rock(px, y + 0.12, pz, 1.7, rand(0.6, 1.7), 1.5, pick([0x496953, 0x547246, 0x80a157]))
  }
  for (let i = 0; i < radius * 6; i++) {
    const px = x + rand(-radius, radius),
      pz = z - rand(1, length + stream)
    if (nearLanding(px, pz)) continue
    const y = terrainHeight(px, pz)
    if (abs(y - waterLevel(px, pz)) > 0.9) continue
    const size = rand(0.65, 2.4)
    builder.rock(px, y - 0.04, pz, size, size * rand(0.65, 1.14), size * 1.1, pick(rock))
  }
}

export function waterfalls(builder) {
  const scene = builder.group
  const uniforms = {
    time: { value: 0 },
    haze: { value: scene.fog.density },
    fogColor: { value: scene.fog.color },
    field: { value: noiseMap() },
    sky: { value: skyImage },
  }
  const lake = surface(uniforms, lakeShader)
  const curtain = surface(uniforms, fallShader, fallMotion)
  const foam = surface(uniforms, foamShader, '', true)
  const spray = sprayMaterial(uniforms)
  for (const b of basins) {
    decorateBanks(builder, b)
    scene.add(upperLake(b, lake))
    for (const [offset, radius] of b.outlets) {
      const { mesh, speed, range } = cascade(b, offset, radius, curtain)
      scene.add(mesh, ...splash(b.x + offset, b, radius, speed, range, foam, spray))
    }
  }
  return (time) => {
    uniforms.time.value = time
    uniforms.haze.value = scene.fog.density
  }
}
