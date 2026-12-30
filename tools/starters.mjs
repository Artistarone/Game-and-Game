// node tools/starters.mjs: draws the first pages of the sketchbook anew and writes them down as letters.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PW ?? 'playwright')
const page = mkdtempSync(`${tmpdir()}/shot-`)
execFileSync('node', ['tools/build.mjs', 'tools/starters.ts', `--out=${page}`])
const b = await chromium.launch()
const p = await b.newPage()
await p.goto(`file://${page}/index.html`)
await p.waitForFunction('window.ready')
const all = await p.evaluate(() => window.look())
await b.close()
rmSync(page, { recursive: true })
writeFileSync('src/client/starters.ts', `// What is already in everybody's sketchbook: names and drawings. Drawn by tools/starters.ts.

export const STARTERS: [name: string, data: string][] = [
${all.map(([n, d]) => `  ['${n}', '${d}'],`).join('\n')}
]
`)
console.log(all.map(([n, d]) => `${n} ${d.length}`).join(', '))
