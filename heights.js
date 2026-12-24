import { deflateRawSync } from 'node:zlib'

const FINE = 128 // steps to the metre

/** Each point is stored as its difference from what its neighbours suggest. */
export function packHeights(heights, stride) {
  const n = heights.length
  const whole = Int32Array.from(heights, (h) => Math.round(h * FINE))
  const bytes = Buffer.alloc(n * 2)
  for (let k = 0; k < n; k++) {
    const left = k % stride ? whole[k - 1] : 0, up = k >= stride ? whole[k - stride] : 0
    const corner = k % stride && k >= stride ? whole[k - stride - 1] : 0
    const d = whole[k] - (left + up - corner)
    const code = d < 0 ? -2 * d - 1 : 2 * d
    if (code > 65535) throw new Error('The land is too steep to pack')
    bytes[k] = code & 255
    bytes[n + k] = code >> 8
  }
  return deflateRawSync(bytes, { level: 9 })
}

/** The same steps backwards, as source for the page. */
export const unpackSource = (stride) => `
import packed from 'packed-heights'
async function unpack() {
  if (!globalThis.DecompressionStream) return null
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  const n = bytes.length / 2, whole = new Int32Array(n), heights = new Float32Array(n), stride = ${stride}
  for (let k = 0; k < n; k++) {
    const code = bytes[k] | (bytes[n + k] << 8)
    const left = k % stride ? whole[k - 1] : 0, up = k >= stride ? whole[k - stride] : 0
    const corner = k % stride && k >= stride ? whole[k - stride - 1] : 0
    whole[k] = left + up - corner + (code & 1 ? -(code + 1) / 2 : code / 2)
    heights[k] = whole[k] / ${FINE}
  }
  return heights
}
export const stored = await unpack().catch(() => null)
`

/** An esbuild plugin that puts the packed land into the page. */
export const bakedHeights = {
  name: 'baked-heights',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/]heights\.js$/ }, async () => {
      const { grid } = await import('./src/terrain.js')
      return { contents: unpackSource(grid.stride) }
    })
    build.onResolve({ filter: /^packed-heights$/ }, () => ({ path: 'land', namespace: 'packed-heights' }))
    build.onLoad({ filter: /.*/, namespace: 'packed-heights' }, async () => {
      const { grid } = await import('./src/terrain.js')
      return { contents: packHeights(grid.heights, grid.stride), loader: 'binary' }
    })
  },
}
