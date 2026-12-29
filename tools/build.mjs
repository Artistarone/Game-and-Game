// Bundles the game into one HTML file: dist/index.html
import { build, context } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'

const serve = process.argv.includes('--serve')
const entry = process.argv.find((a) => a.endsWith('.ts')) ?? 'src/client/main.ts'
const dir = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'dist'
/** Names this very game: two windows only understand each other when it is the same in both. */
async function named() {
  const files = (await readdir('src', { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`).sort()
  const h = createHash('sha256')
  for (const f of files) h.update(f).update(await readFile(f))
  return h.digest('hex').slice(0, 10)
}
const opts = { entryPoints: [entry], bundle: true, write: false, format: 'iife', target: 'es2022', minify: !serve, legalComments: 'none', logLevel: 'warning', define: { BUILD: JSON.stringify(serve ? 'dev' : await named()) } }

async function page(js) {
  const html = await readFile('src/index.html', 'utf8')
  const css = await readFile('src/style.css', 'utf8')
  return html.replace('/*STYLE*/', () => css).replace('/*SCRIPT*/', () => js.replaceAll('</script', '<\\/script'))
}
if (serve) {
  const ctx = await context(opts)
  createServer(async (_q, res) => {
    try {
      const r = await ctx.rebuild()
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.end(await page(r.outputFiles[0].text))
    } catch (e) {
      res.statusCode = 500
      res.end(String(e))
    }
  }).listen(5173, () => console.log('http://localhost:5173'))
} else {
  const r = await build(opts)
  await mkdir(dir, { recursive: true })
  const out = await page(r.outputFiles[0].text)
  await writeFile(`${dir}/index.html`, out)
  console.log(`${dir}/index.html ${(out.length / 1024).toFixed(0)} KB`)
}
