import { solid, timber, unlit } from './art.js'
import { benches, seatSpacing } from './seating.js'

export function buildBenches(b, room) {
  const wood = 0x78382c, rim = 0xe9ad58, lacquer = 0x412338
  for (const { room: index, x, y, z, rotY, places } of benches.values()) {
    if (index !== room) continue
    const cos = Math.cos(rotY), sin = Math.sin(rotY)
    const width = places.length * seatSpacing + 0.3
    const cloth = z < -80 ? 0x31758a : room >= 0 ? 0x924462 : 0xbb3846
    function box(u, h, v, w, height, d, color, material = solid, tilt = 0) {
      b.box(x + u * cos + v * sin, y + h, z + v * cos - u * sin, w, height, d, color, material, rotY, 0, tilt)
    }
    const alongX = Math.abs(cos) > 0.5
    b.block(x, z, alongX ? width : 1, alongX ? 1 : width, y + 1.1)
    b.shadow(x, y, z, alongX ? width + 2 : 2.4, alongX ? 2.4 : width + 2)
    box(0, 0.28, 0, width, 0.18, 0.91, wood, timber)
    box(0, 0.3, -0.46, width, 0.035, 0.03, rim)
    box(0, 0.82, 0.4, width, 0.34, 0.12, wood, timber)
    box(0, 1.04, 0.4, width + 0.08, 0.11, 0.19, lacquer)
    box(0, 0.98, 0.328, width, 0.035, 0.04, rim)
    for (let i = 0; i < places.length; i++) {
      const u = (i - (places.length - 1) / 2) * seatSpacing
      box(u, 0.425, -0.06, 1.12, 0.14, 0.73, cloth)
      for (const side of [-1, 1]) box(u + side * 0.49, 0.45, -0.06, 0.035, 0.1, 0.74, rim)
      box(u, 0.82, 0.326, 0.17, 0.17, 0.035, rim, solid, Math.PI / 4)
      box(u, 0.82, 0.3, 0.08, 0.08, 0.025, lacquer, solid, Math.PI / 4)
    }
    for (const side of [-1, 1]) {
      const u = side * (width / 2 - 0.1)
      box(u, 0.17, -0.34, 0.16, 0.94, 0.16, lacquer)
      box(u, 0.44, 0.38, 0.16, 1.48, 0.16, lacquer)
      box(u, 0.65, 0, 0.19, 0.1, 0.94, wood, timber)
      box(u, 1.17, 0.38, 0.21, 0.08, 0.21, rim)
      box(u, 1.34, 0.38, 0.21, 0.26, 0.21, 0xffdf90, unlit)
      box(u, 1.5, 0.38, 0.3, 0.07, 0.3, lacquer)
      b.glow(x + u * cos + 0.38 * sin, y + 1.34, z + 0.38 * cos - u * sin, 1.45, 0xff9b35)
    }
  }
}
