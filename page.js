import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'

const packers = {
  br: (body) => promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }),
  gzip: (body) => promisify(gzip)(body, { level: 7 }),
}
const accepts = (header, name) =>
  String(header ?? '').split(',').some((part) => {
    const [coding, ...rest] = part.trim().toLowerCase().split(/\s*;\s*/)
    return coding === name && !rest.some((r) => /^q=0(\.0*)?$/.test(r))
  })

/** Serves one built page packed small. It is packed once per build, not per visit. */
export function pageStore(file) {
  let current = null
  return {
    async get(encodings) {
      const { mtimeMs, size } = await stat(file)
      const stamp = mtimeMs + ':' + size
      if (current?.stamp !== stamp) {
        const body = await readFile(file)
        current = { stamp, body, hash: createHash('sha256').update(body).digest('base64url').slice(0, 22), packed: {} }
      }
      const { body, hash, packed } = current
      const encoding = ['br', 'gzip'].find((name) => accepts(encodings, name))
      if (!encoding) return { body, etag: `"${hash}"` }
      packed[encoding] ??= packers[encoding](body)
      return { body: await packed[encoding], encoding, etag: `"${hash}-${encoding}"` }
    },
  }
}
