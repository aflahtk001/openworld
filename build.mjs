import { build } from 'esbuild'
import { bakedHeights } from './heights.js'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// The live preview works the land out afresh so edits to it show at once.
export async function bundle({ finished = true } = {}) {
  const result = await build({
    entryPoints: ['src/game.js'],
    bundle: true,
    format: 'esm',
    write: false,
    minify: true,
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl', '.mp3': 'binary', '.bin': 'binary' },
    outfile: 'game.js',
    plugins: finished ? [bakedHeights] : [],
  })
  const html = await readFile('src/page.html', 'utf8')
  const licenses = await Promise.all(
    ['three', '@fontsource/cinzel', '@fontsource/nunito-sans', 'socket.io-client'].map((name) =>
      readFile('node_modules/' + name + '/LICENSE', 'utf8'),
    ),
  )
  const sheet = result.outputFiles.find((file) => file.path.endsWith('.css')).text
  const script = result.outputFiles.find((file) => file.path.endsWith('.js')).text
  return html
    .replace('<!-- styles -->', () => '<style>' + sheet + '</style>')
    .replace(
      '<!-- game -->',
      () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>',
    )
    .concat('\n<!--\n' + licenses.join('\n') + '\n-->')
}

export async function buildDist() {
  await mkdir('dist', { recursive: true })
  const html = await bundle()
  await writeFile('dist/index.html', html)
  return html
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  if (process.argv.includes('--serve')) {
    const port = Number(process.env.PORT || 5173)
    createServer(async (req, res) => {
      if (req.url.startsWith('/favicon')) return res.writeHead(204).end()
      try {
        const html = await bundle({ finished: false })
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(html)
      } catch (err) {
        res.writeHead(500).end(err.message)
      }
    }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
  } else {
    await buildDist()
  }
}
