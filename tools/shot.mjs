// node tools/shot.mjs <entry.ts> <out-dir> '<json list of views>'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PW ?? 'playwright')
const [entry, dir, json, size = '1280x720'] = process.argv.slice(2)
execFileSync('node', ['tools/build.mjs', entry], { stdio: 'inherit' })
mkdirSync(dir, { recursive: true })
const [width, height] = size.split('x').map(Number)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width, height } })
p.on('console', (m) => console.log('  page:', m.text().slice(0, 900)))
p.on('pageerror', (e) => console.log('  ERROR', String(e).slice(0, 900)))
await p.goto('file://' + process.cwd() + '/dist/index.html')
await p.waitForFunction('window.ready', null, { timeout: 170000 })
for (const v of JSON.parse(json)) {
  const t = Date.now()
  const info = await p.evaluate((q) => window.look(q), v)
  await p.screenshot({ path: `${dir}/${v.name}.png` })
  console.log(v.name, `${Date.now() - t}ms`, JSON.stringify(info))
}
await b.close()
