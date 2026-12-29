// Opens the built game in a real browser and runs a script of steps against it.
// node tools/play.mjs <steps.mjs> <out-dir> [WxH] [touch]
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PW ?? 'playwright')
const [steps, dir, size = '1280x720', touch] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const [width, height] = size.split('x').map(Number)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: Number(process.env.SCALE ?? 1) })
ctx.setDefaultTimeout(Number(process.env.WAIT ?? 6000))
const p = await ctx.newPage()
const errors = []
p.on('console', (m) => {
  const t = m.text()
  if (/GPU stall|GL Driver|Automatic fallback/.test(t)) return
  if (m.type() === 'error' || m.type() === 'warning') errors.push(t.slice(0, 600))
  console.log(`  ${m.type()}:`, t.slice(0, 700))
})
p.on('pageerror', (e) => {
  errors.push(String(e.stack ?? e).slice(0, 900))
  console.log('  ERROR', String(e.stack ?? e).slice(0, 900))
})
const t0 = Date.now()
const open = async () => {
  await p.goto('file://' + process.cwd() + '/dist/index.html')
  await p.waitForFunction('window.ready', null, { timeout: 170000 })
  // From here on time only passes when a step asks for it.
  await p.evaluate(() => {
    const g = window.game
    g.loop = () => {}
    g.paint = g.stage.draw.bind(g.stage)
    g.stage.draw = () => {}
  })
}
const shot = async (name) => {
  await p.evaluate(() => {
    const g = window.game
    g.step(0.016, false)
    g.paint()
  })
  await p.screenshot({ path: `${dir}/${name}.png` })
  console.log(`  shot ${name} at ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}
/** Runs the game itself forward without waiting for the slow software picture. */
const run = (sec, dt = 0.05) => p.evaluate(([s, d]) => {
  const g = window.game
  for (let t = 0; t < s; t += d) g.step(d, false)
}, [sec, dt])
const { default: go } = await import(resolve(steps))
try {
  await go({ p, open, shot, run, ctx })
} catch (e) {
  console.log('FAILED', String(e).slice(0, 1200))
  await shot('failed').catch(() => {})
}
console.log(errors.length ? `${errors.length} problems` : 'no console problems')
await b.close()
