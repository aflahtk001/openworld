import * as T from 'three'
import bodies from '../assets/avatars/bodies.bin'
import motion from '../assets/avatars/motion.bin'
import cloth from '../assets/avatars/cloth.webp'
import clothFar from '../assets/avatars/cloth-far.webp'
import clothNormal from '../assets/avatars/cloth-normal.webp'
import boots from '../assets/avatars/boots.webp'
import bootsNormal from '../assets/avatars/boots-normal.webp'
import handsMale from '../assets/avatars/hands-male.webp'
import handsFemale from '../assets/avatars/hands-female.webp'
import { openBodies } from './figure.js'
import { openMotion } from './motion.js'

export const figure = openBodies(bodies)
export const recorded = openMotion(motion)
export const fabric = {}

const loader = new T.TextureLoader()
await Promise.all(Object.entries({ cloth, clothFar, clothNormal, boots, bootsNormal, male: handsMale, female: handsFemale })
  .map(async ([name, url]) => {
    const map = await loader.loadAsync(url)
    map.flipY = false
    map.anisotropy = 4
    if (!name.endsWith('Normal')) map.colorSpace = T.SRGBColorSpace
    fabric[name] = map
  }))
