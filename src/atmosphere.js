import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { skyImage, paint, rand, pi, cos, sin, clamp } from './art.js'
import { aurora, winter } from './terrain.js'
import { onQuality, quality } from './quality.js'

function makeSky() {
  const sky = new T.Mesh(
    new T.SphereGeometry(350, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: skyImage }, winter: { value: 0 }, night: { value: 0 }, time: { value: 0 } },
      vertexShader: `
      varying vec3 worldDir;
      void main() {
        worldDir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
      fragmentShader: `
      varying vec3 worldDir;
      uniform sampler2D sky;
      uniform float winter, night, time;
      float starField(vec2 p) {
        vec2 id=floor(p);
        vec3 q=fract(id.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        vec3 h=fract((q.xxy+q.yzz)*q.zyx);
        float r=distance(fract(p),.15+h.xy*.7);
        return smoothstep(.88,1.,h.z)*(1.-smoothstep(.01,.145,r));
      }
      // Project rippling curtains onto the sky dome. Rays fan out towards
      // the zenith, so the lights also read as ribbons in lake reflections.
      vec3 polarSky(vec3 ray) {
        float y=max(ray.y,0.);
        vec2 p=ray.xz/(y+.17);
        float t=time*.067;
        vec3 skyColor=mix(vec3(.046,.125,.195),vec3(.002,.008,.035),smoothstep(.0,.47,y));
        vec2 st=ray.xz/(1.+y);
        float stars=starField(st*165.)+.45*starField(st*336.);
        skyColor+=stars*smoothstep(.04,.36,y)*vec3(.75,.91,1.);
        float curl=sin(p.x*2.1+t)+.32*sin(p.x*5.-t+.46*sin(p.y*4.))+.14*sin(10.*p.x+t);
        float d=abs(p.y+.14*p.x)+.87*p.x-.35*curl-1.42-.12*sin(t);
        float rays=.73+.17*sin(37.*p.x+3.*curl+t)+.1*sin(109.*p.x+curl-t);
        float veil=exp(-abs(d)*3.45)*(.58+.42*rays);
        float edge=exp(-abs(d-.16)*9.)*smoothstep(-.72,.2,d);
        float bloom=exp(-abs(d+.48)*2.3)*rays;
        vec3 light=vec3(.014,.72,.29)*veil+vec3(.18,.68,.23)*edge;
        light+=vec3(.12,.065,.33)*bloom+vec3(.005,.16,.12)*exp(-abs(d-1.12)*3.);
        return skyColor+light*smoothstep(.03,.21,y);
      }
      void main(){
        vec3 ray=normalize(worldDir);
        float u=atan(ray.x,-ray.z)/3.14159+.31;
        float v=asin(ray.y)*1.04+.236;
        vec3 col=texture2D(sky,vec2(u,clamp(v,.005,.995))).rgb;
        col=mix(col,vec3(.006,.009,.075),smoothstep(.85,1.1,v));
        col=mix(col,vec3(.22,.32,.61),1.-smoothstep(.174,.268,v));
        float r=distance(ray,normalize(vec3(.33,.28,-1.)));
        col+=vec3(1.,.55,.23)*(.22*exp(-r*5.)+.7*exp(-r*24.));
        col=mix(col,vec3(1.,.96,.79),1.-smoothstep(.037,.039,r));
        col=mix(col,col*vec3(.42,.67,.87)+vec3(.024,.052,.085),winter);
        if(night>.001) col=mix(col,polarSky(ray),night);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -100
  return sky
}

function makeWater() {
  const noise = paint(256, 256, (c) => {
    const img = c.createImageData(256, 256)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rand(0, 255)
      img.data[i + 1] = rand(0, 255)
      img.data[i + 3] = 255
    }
    c.putImageData(img, 0, 0)
  })
  noise.colorSpace = T.NoColorSpace
  noise.anisotropy = 1
  const shader = {
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      time: { value: 0 },
      noise: { value: noise },
      range: { value: 225 },
      night: { value: 0 },
      haze: { value: new T.Color() },
    },
    vertexShader: `
      varying vec4 vUv;
      varying vec3 world;
      uniform mat4 textureMatrix;
      void main(){
        vec4 pos=vec4(position,1.);
        vUv=textureMatrix*pos;
        world=(modelMatrix*pos).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*pos;
      }`,
    fragmentShader: `
      varying vec4 vUv;
      varying vec3 world;
      uniform sampler2D tDiffuse, noise;
      uniform float time,range,night;
      uniform vec3 haze;
      void main(){
        vec2 p=world.xz;
        float dist=length(world-cameraPosition);
        vec2 uv=vUv.xy/vUv.w;
        vec2 a=texture2D(noise,p*vec2(.006,.019)+vec2(.004,.009)*time).rg;
        vec2 b=texture2D(noise,p*vec2(.012,.047)-vec2(.005,.012)*time+a*.002).rg;
        vec2 ripple=(a+.65*b-.825);
        ripple.y+=sin(p.x*1.6+time+sin(p.y*5.))*.16;
        uv+=ripple*vec2(.024,.078)*min(1.,14./dist+.32);
        vec3 reflected=sRGBTransferEOTF(texture2D(tDiffuse,clamp(uv,.001,.999))).rgb;
        float angle=clamp(1.-cameraPosition.y/dist,0.,1.);
        vec3 sea=mix(vec3(.003,.17,.23),vec3(.014,.045,.15),angle);
        vec3 col=sea*(1.+ripple.y*.38)+reflected*vec3(.89,.81,.87)*(.35+.51*angle);
        float sparkle=smoothstep(.54,.69,ripple.y)*smoothstep(.55,.85,b.x);
        col+=vec3(.94,.87,.58)*sparkle;
        vec3 gaze=(world-cameraPosition)/dist;
        vec3 sunReflection=normalize(vec3(.33,-.28,-1.));
        vec2 delta=gaze.xy-sunReflection.xy+ripple*.13;
        float path=exp(-delta.x*delta.x*115.-delta.y*delta.y*9.)*smoothstep(.7,.93,-gaze.z);
        col+=vec3(1.,.55,.22)*path*(.08+1.42*smoothstep(.12,.4,ripple.x))*(1.-night);
        col=mix(col,haze,smoothstep(range*.29,range,dist));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }
  const water = new Reflector(new T.PlaneGeometry(2400, 2400), {
    textureWidth: 960,
    textureHeight: 540,
    multisample: 0,
    shader,
  })
  water.rotation.x = -pi / 2
  // Draw the sea after the land, and ask the graphics chip whether any of it
  // showed. The costly second view of the world is skipped while it is hidden.
  water.renderOrder = 1
  const reflect = water.onBeforeRender
  const target = water.getRenderTarget()
  // Paint the mirror in the same colour format as the screen. With any other,
  // every surface in the world needs a second shader and swaps twice a frame.
  target.isXRRenderTarget = true
  target.texture.type = T.UnsignedByteType
  target.texture.colorSpace = T.SRGBColorSpace
  let query = null, waiting = false, showing = true, turn = 0
  function resize() {
    target.setSize(Math.round(960 * quality.mirror), Math.round(540 * quality.mirror))
    for (const layer of [1, 2]) {
      if (layer > 2 - quality.mirrored) water.camera.layers.enable(layer)
      else water.camera.layers.disable(layer)
    }
    turn = 0
  }
  resize()
  onQuality(resize)
  // Painted ahead of the main picture, never inside it: a nested pass makes
  // the renderer think the lights changed and prepare every surface again.
  water.mirror = (renderer, scene, camera) => {
    const gl = renderer.getContext()
    query ??= gl.createQuery()
    if (waiting && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      const seen = gl.getQueryParameter(query, gl.QUERY_RESULT) > 0
      if (seen && !showing) turn = 0
      showing = seen
      waiting = false
    }
    // From a mountain top the far-off reflections hardly move.
    const every = camera.position.y > 40 ? Math.max(3, quality.every * 2) : quality.every
    if (!showing || turn++ % every !== 0) return false
    camera.updateMatrixWorld()
    reflect.call(water, renderer, scene, camera)
    return true
  }
  water.onBeforeRender = (renderer) => {
    const gl = renderer.getContext()
    if (waiting || !query) return
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query)
    water.userData.asking = true
  }
  water.onAfterRender = (renderer) => {
    if (!water.userData.asking) return
    const gl = renderer.getContext()
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
    water.userData.asking = false
    waiting = true
  }
  return water
}

// Small flocks glide above the waterways. Use one draw call for both wings
// of every bird and skip the flap for part of each circuit.
function birds(scene) {
  const wing = new T.BufferGeometry()
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0.29, 0.56, 0.19, 0.04, 0, 0, -0.18, 0.56, 0.19, 0.04, 0.54, 0.17, -0.21, 0, 0, -0.18, 0.56,
        0.19, 0.04, 1.17, 0.21, -0.41, 0.54, 0.17, -0.21,
      ],
      3,
    ),
  )
  const flock = new T.InstancedMesh(
    wing,
    new T.MeshBasicMaterial({ color: 0x292237, side: T.DoubleSide }),
    36,
  )
  const pose = new T.Object3D()
  flock.frustumCulled = false
  scene.add(flock)
  const routes = [
    [-14, 60, 45, 56, 31],
    [132, 123, 31, 49, 30],
    [-228, -32, 36, 73, 40],
  ]
  return (time) => {
    let index = 0
    for (const [x, z, y, rx, rz] of routes) {
      for (let i = 0; i < 6; i++) {
        const a = time * 0.105 + i * 0.087 + x * 0.07
        const r = 1 - 0.056 * i
        pose.position.set(x + rx * r * cos(a), y + i * 0.87 + sin(3 * a + i), z + rz * r * sin(a))
        const heading = Math.atan2(-rx * sin(a), rz * cos(a))
        const flap = 0.13 + Math.max(0, sin(time * 0.83 + i)) * sin(time * 8 + i) * 0.43
        for (const side of [-1, 1]) {
          pose.rotation.set(0, heading + (side < 0 ? pi : 0), flap + side * 0.16, 'YXZ')
          pose.scale.set(1, 1, side)
          pose.updateMatrix()
          flock.setMatrixAt(index++, pose.matrix)
        }
      }
    }
    flock.instanceMatrix.needsUpdate = true
  }
}
export function atmosphere(scene) {
  const glide = birds(scene)
  const sky = makeSky(),
    water = makeWater()
  const sun = new T.DirectionalLight(0xffdcc3, 2.05)
  sun.position.set(-45, 58, -30)
  const fill = new T.DirectionalLight(0xffb3af, 0.54)
  fill.position.set(20, 9, 25)
  scene.add(sky, water, sun, fill, new T.HemisphereLight(0xd6dcff, 0x9178b9, 1.48))
  scene.fog = new T.FogExp2(0x8298d7, 0.0073)
  water.material.uniforms.haze.value = scene.fog.color
  const polarFog = new T.Color(0x3c637a)
  const moon = new T.Color(0x9acffe)

  const petals = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 3),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    420,
  )
  const flakes = []
  const shape = new T.Object3D()
  petals.frustumCulled = false
  for (let i = 0; i < petals.count; i++) {
    flakes.push({
      x: rand(-19, 19),
      y: rand(0, 19),
      z: rand(-19, 19),
      v: rand(0.62, 1.62),
      size: rand(0.019, 0.064),
    })
    petals.setColorAt(i, new T.Color().setHSL(0.94, rand(0.65, 1), rand(0.72, 0.94)))
  }
  scene.add(petals)
  let ice = false
  function wrap(x, period) {
    return x - period * Math.floor(x / period)
  }
  function tick(time, player) {
    glide(time)
    const snow = winter(player.x, player.z)
    const night = aurora(player.x, player.z)
    sky.material.uniforms.night.value = night
    sky.material.uniforms.time.value = time
    water.material.uniforms.night.value = night
    sun.color.setHex(0xffdcc3).lerp(moon, night)
    sun.intensity = 2.05 - night * 0.98
    fill.intensity = 0.54 - night * 0.41
    scene.fog.color.setHex(0x8298d7).lerp(polarFog, night)
    const altitude = clamp((player.y - 14) / 72, 0, 1)
    const rural = clamp((Math.hypot(player.x, player.z) - 55) / 80, 0, 1)
    sky.material.uniforms.winter.value = snow
    const haze = 0.0073 - 0.0037 * rural + 0.0021 * snow + 0.00045 * night
    scene.fog.density = T.MathUtils.lerp(haze, 0.00205, altitude) * quality.haze
    water.material.uniforms.range.value = 1.65 / scene.fog.density
    water.material.uniforms.time.value = time
    if (ice !== snow > 0.55) {
      ice = !ice
      flakes.forEach((f, i) => petals.setColorAt(i, new T.Color(ice ? 0xfffaff : 0xffafd5)))
      petals.instanceColor.needsUpdate = true
    }
    petals.count = Math.round(420 * quality.petals * (1 - rural * (1 - snow)))
    for (let i = 0; i < petals.count; i++) {
      const f = flakes[i]
      const t = time * f.v
      shape.position.set(
        player.x + wrap(f.x + t * 0.85 - player.x, 38) - 19 + sin(i + t),
        player.y + wrap(f.y - t - player.y, 19) - 3,
        player.z + wrap(f.z + t * 0.21 - player.z, 38) - 19 + cos(t + i),
      )
      shape.rotation.set(t * 2, i + t, t * 1.8)
      const s = f.size
      if (ice) shape.scale.setScalar(s * 0.58)
      else shape.scale.set(s, s * 0.51, s * 0.09)
      shape.updateMatrix()
      petals.setMatrixAt(i, shape.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
  tick.mirror = water.mirror
  return tick
}
