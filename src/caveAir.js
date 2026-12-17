import * as T from 'three'
import { sin, cos } from './art.js'
import { caveFloor, ceiling, inCave } from './hollow.js'
import { generator } from './north.js'

// A tiling density field lets the smoke roll inside each wisp. All plumes use
// one instanced draw call, with only the nearby ones reaching the fragment shader.
function smoke(scene, ground, random) {
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => random() * 256),
    128,
    128,
    T.RedFormat,
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  const positions = [],
    phases = []
  for (let i = 0; i < 2100; i++) {
    const { x, z, d } = ground[Math.floor(random() * ground.length)]
    const high = i % 4 === 0
    positions.push(
      x,
      high ? ceiling(x, z, d) - 1.15 : caveFloor(x, z) + 0.66 + random() * 0.84,
      z,
      2.9 + random() * 4.8,
    )
    phases.push(random() * 100, random(), high ? 1 : 0)
  }
  geometry.instanceCount = phases.length / 3
  geometry.setAttribute('plume', new T.InstancedBufferAttribute(new Float32Array(positions), 4))
  geometry.setAttribute('wind', new T.InstancedBufferAttribute(new Float32Array(phases), 3))
  const uniforms = { noiseTex: { value: noise }, time: { value: 0 }, alarm: { value: 0 } }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 plume;
      attribute vec3 wind;
      uniform float time;
      varying vec2 p;
      varying vec3 air;
      void main(){
        float phase=time*0.43+wind.x;
        vec3 anchor=plume.xyz+vec3(sin(phase),0.27*sin(phase*1.7),cos(phase))*0.78;
        vec4 mv=modelViewMatrix*vec4(anchor,1.);
        float z=-mv.z;
        air=vec3(wind.x,wind.y,smoothstep(1.1,4.,z)*(1.-smoothstep(13.,28.,z)));
        p=uv;
        mv.xy+=position.xy*plume.w*vec2(1.,0.36+wind.y*0.22+wind.z*0.21);
        gl_Position=air.z<0.001?vec4(2.,2.,2.,1.):projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D noiseTex;
      uniform float time, alarm;
      varying vec3 air;
      varying vec2 p;
      float n(vec2 at){return texture2D(noiseTex,at/128.).r;}
      void main(){
        float edge=(1.-smoothstep(0.09,0.5,length(p-0.5)))*smoothstep(0.12,0.41,p.y);
        if(edge<0.01)discard;
        vec2 q=vec2(p.x*4.,p.y*2.8)+air.x;
        vec2 drift=vec2(0.28,-0.12)*time;
        vec2 curl=vec2(n(q+drift),n(q*1.4+drift+21.));
        float density=0.52*n(q+curl+drift)+0.29*n(q*2.5+curl*2.-drift)
          +0.14*n(q*5.+drift)+0.05*n(q*11.-drift);
        vec3 color=mix(vec3(0.10,0.095,0.10),vec3(0.41,0.18,0.089),air.y*air.y);
        color=mix(color,vec3(0.33,0.062,0.021),alarm*0.52);
        gl_FragColor=vec4(color,0.26*air.z*edge*smoothstep(0.3,0.8,density));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  return (t, panic) => {
    uniforms.time.value = t
    uniforms.alarm.value = panic
  }
}

export function caveAir(scene, ground) {
  const random = generator(221)
  const haze = smoke(scene, ground, random)
  // Slow warm ash lifts from the rock and cools above the lanterns.
  const geometry = new T.BufferGeometry()
  const data = []
  for (let i = 0; i < 6300; i++) {
    const { x, z } = ground[Math.floor(random() * ground.length)]
    data.push(x, caveFloor(x, z), z)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  const embers = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time;
      varying float heat;
      void main(){
        float seed=dot(position.xz,vec2(2.354,1.734));
        float phase=fract(seed+time*0.123);
        vec3 pos=position+vec3(0.58*sin(time+seed),phase*4.5,0.38*cos(time*1.7+seed));
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        heat=smoothstep(0.,0.13,phase)*(1.-smoothstep(0.3,1.,phase))
             *(1.-smoothstep(6.,22.,-mv.z))*(0.67+0.33*sin(seed+time*4.));
        gl_PointSize=clamp(19./max(1.,-mv.z),1.,5.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying float heat;
      void main(){
        gl_FragColor=vec4(1.,0.4,0.09,heat*(1.-smoothstep(0.,0.5,length(gl_PointCoord-0.5))));
      }`,
  })
  scene.add(new T.Points(geometry, embers))
  const debris = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ color: 0x715648 }),
    22,
  )
  debris.frustumCulled = false
  scene.add(debris)
  const stone = new T.Object3D()
  return (t, panic, scare) => {
    haze(t, panic)
    embers.uniforms.time.value = t
    debris.visible = scare?.kind === 'collapse' || scare?.kind === 'chains'
    if (!debris.visible) return
    for (let i = 0; i < debris.count; i++) {
      const age = scare.age - (i % 7) * 0.067,
        r = 0.048 + 0.18 * (0.5 + 0.5 * cos(i * 7))
      const x = scare.x + cos(i * 5.3) * (0.9 + i * 0.054),
        z = scare.z + sin(i * 5.3) * (1.1 + i * 0.05)
      const groundY = caveFloor(x, z) + r
      const drop = ceiling(x, z) - groundY - 0.3
      const impact = (Math.sqrt(64 + 19.62 * drop) - 8) / 9.81
      const after = age - impact
      const bounce =
        after < 0
          ? drop - 8 * age - 4.905 * age * age
          : Math.abs(sin(after * 11)) * 0.55 * Math.exp(-after * 3.4)
      const scale = age < 0 || !inCave(x, z) ? 0 : r * (1 - T.MathUtils.smoothstep(age, 1.6, 2.3))
      stone.position.set(x, groundY + bounce, z)
      stone.scale.set(scale, scale * 0.77, scale * 1.23)
      stone.rotation.set(i + Math.min(age, impact + 0.31) * 7, i * 3, Math.min(age, impact) * 5)
      stone.updateMatrix()
      debris.setMatrixAt(i, stone.matrix)
    }
    debris.instanceMatrix.needsUpdate = true
  }
}
