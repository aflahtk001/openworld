import * as T from 'three'
import { EYE_COLORS, SKIN_TONES } from './avatar.js'
import packed from '../assets/avatars/portraits.bin'
import male from '../assets/avatars/male.webp'
import female from '../assets/avatars/female.webp'
import eye from '../assets/avatars/brown_eye.webp'
import browArch from '../assets/avatars/eyebrow002.webp'
import browStraight from '../assets/avatars/eyebrow004.webp'
import lashes from '../assets/avatars/eyelashes01.webp'
import short from '../assets/avatars/short02.webp'
import long from '../assets/avatars/long01.webp'
import braid from '../assets/avatars/braid01.webp'
import bun from '../assets/avatars/ponytail01.webp'

// Reuse the same UVs, index buffers and fitted meshes in both renderers.
// Each part has a 16-byte name, vertex/index/stream counts, uint16 triangle
// indices and UVs, then int16 XYZ streams (male, female, each with optional blink).
function unpack(bytes) {
  const parts = new Map()
  const decoder = new TextDecoder()
  let offset = 0
  function read(ArrayType, count) {
    const data = new ArrayType(bytes.buffer, bytes.byteOffset + offset, count)
    offset += data.byteLength
    return data
  }
  while (offset < bytes.length) {
    const name = decoder.decode(read(Uint8Array, 16)).replace(/\0+$/, '')
    const [count, indices, streams] = read(Uint16Array, 3)
    const index = new T.BufferAttribute(read(Uint16Array, indices), 1)
    const uv = new T.BufferAttribute(read(Uint16Array, count * 2), 2, true)
    const xyz = Array.from({ length: streams }, () => read(Int16Array, count * 3))
    parts.set(name, { index, uv, xyz })
  }
  return parts
}

const parts = unpack(packed)
const loader = new T.TextureLoader()
const textures = {}
await Promise.all(Object.entries({ male, female, eye, browArch, browStraight, lashes, short, long, braid, bun })
  .map(async ([name, url]) => {
    const map = await loader.loadAsync(url)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    textures[name] = map
  }))

const geometries = new Map()
function surface(name, look) {
  const shape = name === 'face' ? look.face : 'natural'
  const tucked = look.hat === 'hood' && (name === 'long01' || name === 'braid01' || name === 'ponytail01')
  const key = [name, look.body, shape, tucked].join('/')
  if (geometries.has(key)) return geometries.get(key)
  const { index, uv, xyz } = parts.get(name)
  const start = look.body === 'male' ? 0 : xyz.length / 2
  const decode = stream => new T.BufferAttribute(Float32Array.from(stream, n => n / 50000), 3)
  const position = decode(xyz[start])
  if (tucked) {
    // Gather long locks at the nape while keeping the hairline in place.
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const gather = T.MathUtils.smoothstep(-y, -0.08, 0.04)
      position.setXYZ(i, x * (1 - gather * 0.52), Math.max(-0.055, y), Math.min(0.124 - 0.05 * gather, z))
    }
  }
  if (shape !== 'natural') {
    // Keep eye sockets, brow attachments and the neck seam in place.
    const angular = shape === 'angular'
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const front = T.MathUtils.smoothstep(-z, 0.01, 0.065)
      const jaw = front * Math.exp(-(((y - 0.032) / 0.042) ** 2))
      const cheek = front * Math.exp(-(((y - 0.074) / 0.026) ** 2))
      position.setX(i, x * (1 + jaw * (angular ? 0.088 : -0.06) + cheek * (angular ? -0.025 : 0.075)))
      position.setY(i, y + (angular ? -0.004 : 0.006) * jaw)
      position.setZ(i, z + (angular ? -0.005 : 0.004) * jaw)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('position', position)
  geometry.computeVertexNormals()
  if (xyz.length === 4) {
    geometry.morphTargetsRelative = true
    geometry.morphAttributes.position = [decode(xyz[start + 1])]
  }
  geometries.set(key, geometry)
  return geometry
}

// Use the luminance of the strand textures for shading while the player's
// color controls the pigment. Keep the original transparency around each lock.
function fibers(map, color, brightness, fine = false) {
  const material = new T.MeshStandardMaterial({
    map, color, roughness: 0.79, side: T.DoubleSide,
    transparent: fine, depthWrite: !fine, alphaTest: fine ? 0.025 : 0.33,
    alphaToCoverage: !fine,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.strength = { value: brightness }
    shader.fragmentShader = 'uniform float strength;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 strand = texture2D(map, vMapUv);
      float grain = dot(strand.rgb, vec3(0.35, 0.55, 0.10));
      diffuseColor.rgb *= clamp(pow(grain * strength, 0.7), 0.16, 2.4);
      diffuseColor.a *= strand.a;
    `)
  }
  return material
}

function eyes(look) {
  const material = new T.MeshStandardMaterial({ map: textures.eye, roughness: 0.24 })
  material.onBeforeCompile = shader => {
    shader.uniforms.iris = { value: new T.Color(EYE_COLORS[look.eyes]) }
    shader.fragmentShader = 'uniform vec3 iris;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 p = vMapUv - (vMapUv.x > 0.5 ? vec2(0.706, 0.701) : vec2(0.29, 0.29));
      float r = length(p);
      float mask = smoothstep(0.034,0.041,r) * (1.0-smoothstep(0.098,0.112,r));
      diffuseColor.rgb = mix(diffuseColor.rgb, iris * (0.35 + 4.8*diffuseColor.r), mask);
      diffuseColor.rgb += 0.85 * (1.0-smoothstep(0.006,0.016,length(p-vec2(0.031,0.039))));
    `)
  }
  return material
}

function skin(look) {
  const tint = new T.Color(SKIN_TONES[look.skin])
  const reference = new T.Color(look.body === 'male' ? '#e1a787' : '#daaf96')
  tint.setRGB(tint.r / reference.r, tint.g / reference.g, tint.b / reference.b)
  const material = new T.MeshStandardMaterial({ map: textures[look.body], color: tint, roughness: 0.68 })
  if (look.beard === 'none') return material
  // Follow the jaw and upper lip in head space. The same mask controls the
  // extra volume of a full beard and short, close-cropped stubble.
  material.onBeforeCompile = shader => {
    shader.uniforms.fullBeard = { value: look.beard === 'full' ? 1 : 0 }
    shader.uniforms.beardColor = { value: new T.Color(look.hairColor) }
    shader.vertexShader = 'varying vec3 facePoint; uniform float fullBeard;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        facePoint = position;
        float chin = (1.0-smoothstep(0.0,0.036,position.y))*smoothstep(0.04,0.085,-position.z);
        transformed += fullBeard * chin * vec3(position.x*0.15,-0.021,-0.008);
      `)
    shader.fragmentShader = 'varying vec3 facePoint; uniform float fullBeard; uniform vec3 beardColor;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float x = abs(facePoint.x), y = facePoint.y, depth = -facePoint.z;
        float fuzz = fract(sin(dot(floor(facePoint.xy*vec2(2400.,1250.)),vec2(12.9898,78.233))) * 43758.5453);
        float edge = 0.028 + smoothstep(0.015,0.074,x)*0.04 + 0.003*fuzz;
        float jaw = (1.0-smoothstep(edge-0.004,edge+0.003,y)) * smoothstep(0.006,0.041,depth);
        jaw *= mix(smoothstep(0.055,0.08,depth),1.0,smoothstep(-0.01,0.007,y));
        float upperLip = 1.0-smoothstep(0.003,0.008,abs(y-0.051+0.011*smoothstep(0.0,0.029,x)));
        float side = smoothstep(0.018,0.026,x) * (1.0-smoothstep(0.038,0.044,y));
        float moustache = max(upperLip,side) * (1.0-smoothstep(0.024,0.034,x)) * smoothstep(0.086,0.104,depth);
        float coverage = max(jaw,moustache) * (fullBeard > 0.5 ? 0.96 : 0.25+fuzz*0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb,beardColor*(0.45+fuzz),coverage);
      `)
  }
  return material
}

export function addPortrait(head, look, materials) {
  const add = (name, material) => {
    materials.push(material)
    const mesh = new T.Mesh(surface(name, look), material)
    head.add(mesh)
    return mesh
  }
  const face = add('face', skin(look))
  add('high-poly', eyes(look))
  const arch = look.body === 'female'
  const browColor = new T.Color(look.hairColor).multiplyScalar(0.5)
  add(arch ? 'eyebrow002' : 'eyebrow004', fibers(arch ? textures.browArch : textures.browStraight, browColor, 175, true))
  const lids = add('eyelashes01', fibers(textures.lashes, '#321c19', 110, true))
  const hair = {
    short: ['short02', 7], long: ['long01', 20], braid: ['braid01', 72], bun: ['ponytail01', 9],
  }[look.hair]
  if (hair) add(hair[0], fibers(textures[look.hair], look.hairColor, hair[1]))
  return amount => {
    face.morphTargetInfluences[0] = amount
    lids.morphTargetInfluences[0] = amount
  }
}
