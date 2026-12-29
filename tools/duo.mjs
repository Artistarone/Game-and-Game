// Opens the built game in two windows that can meet, and runs a script of steps against both.
// node tools/duo.mjs <steps.mjs> <out-dir> [WxH] [touch]
// ROOM=1 lets them meet in a stand-in for the place the game is shown in, as two people with a browser each.
// What they keep there for each other lies in a stand-in, too. MAY=u-host lets only that person write it.
// Somebody whose window has closed is seen for another second, with GHOST=1 for ever. With NOBY=1 nobody is vouched for.
// Otherwise they are two windows of one browser.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PW ?? 'playwright')
const [steps, dir, size = '1280x720', touch] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const [width, height] = size.split('x').map(Number)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] })
const t0 = Date.now()
const errors = []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ------------------------------------------------- a stand-in for the room
const LAG = Number(process.env.LAG ?? 60)
const rooms = new Map()
let sent = 0
const tellAll = (name) => {
  const list = [...rooms.get(name).values()].map((q) => ({ peer: q.peer, by: process.env.NOBY ? null : q.by, presence: q.presence }))
  for (const q of rooms.get(name).values()) q.page.evaluate(([n, l]) => window.__seen?.(n, l), [name, list]).catch(() => {})
}
const due = new Set()
const soon = (name) => {
  if (due.has(name)) return
  due.add(name)
  setTimeout(() => {
    due.delete(name)
    if (rooms.has(name)) tellAll(name)
  }, LAG)
}
// ------------------------------------------------- and for what is kept there
const papers = new Map()
const leases = new Map()
const may = (by) => !process.env.MAY || process.env.MAY.split(',').includes(by)
async function keepFor(ctx, by) {
  await ctx.exposeBinding('__db', async (_from, op, path, a) => {
    await sleep(LAG * 1.5)
    if (papers.down) return { code: 'unavailable' }
    if (op === 'get') return papers.get(path) ?? null
    if (!may(by)) return { code: 'invalid_argument' }
    if (op === 'set') {
      const s = JSON.stringify(a)
      if (Buffer.byteLength(s) > 256 * 1024) return { code: 'invalid_argument' }
      papers.set(path, s)
      return {}
    }
    const l = leases.get(path)
    if (l && l.who !== a.holder && l.until > Date.now()) return { acquired: false }
    leases.set(path, { who: a.holder, until: Date.now() + Math.max(1000, a.ttlMs) })
    return { acquired: true }
  })
  await ctx.addInitScript(([by, may]) => {
    const ask = async (...a) => {
      const r = await window.__db(...a)
      if (r?.code) throw Object.assign(new Error(r.code), { code: r.code })
      return r
    }
    const doc = (path) => ({
      get: async () => {
        const s = await ask('get', path)
        if (s?.code) throw s
        return { exists: s !== null, data: () => (s === null ? undefined : JSON.parse(s)), metadata: { fromCache: false } }
      },
      set: async (d) => void (await ask('set', path, d)),
      acquire: (o) => ask('take', path, o),
    })
    const more = { db: { doc }, user: { id: async () => by, can: async () => may } }
    const { use } = window.claude
    window.claude = { use: async (what) => more[what] ?? use(what) }
  }, [by, may(by)])
}
async function stand(ctx, by) {
  await ctx.exposeBinding('__room', ({ page }, op, name, peer, patch) => {
    const r = rooms.get(name) ?? rooms.set(name, new Map()).get(name)
    if (op === 'leave') r.delete(peer)
    else {
      let q = r.get(peer)
      if (!q) {
        r.set(peer, (q = { peer, by, page, presence: {} }))
        page.once('close', () => setTimeout(() => {
          if (process.env.GHOST) return
          r.delete(peer)
          soon(name)
        }, 1000))
      }
      sent += JSON.stringify(patch ?? {}).length
      q.presence = { ...q.presence, ...patch }
      for (const k in q.presence) if (q.presence[k] === null) delete q.presence[k]
      const n = Buffer.byteLength(JSON.stringify(q.presence))
      if (n > 4096) errors.push(`a card of ${n} bytes`)
    }
    soon(name)
  })
  await ctx.addInitScript(() => {
    const me = Math.random().toString(36).slice(2, 10)
    const seen = new Map()
    window.__seen = (name, list) => seen.set(name, Object.freeze(list.map((p) => Object.freeze({ ...p, isMe: p.peer === me, sameTab: p.peer === me, kind: 'viewer', guest: false, updatedAt: 0 }))))
    const room = (name) => ({
      presence: async (patch) => void window.__room('show', name, me, patch),
      peers: () => seen.get(name) ?? Object.freeze([]),
      connected: () => true,
      onPeers: () => () => {},
      leave: async () => void window.__room('leave', name, me),
      join: async (to) => {
        await window.__room('show', to, me, {})
        return room(to)
      },
    })
    window.__room('show', 'main', me, {})
    addEventListener('pagehide', () => { for (const n of seen.keys()) window.__room('leave', n, me) })
    window.claude = { use: async (what) => (what === 'room' ? room('main') : null) }
  })
}

// ------------------------------------------------- two windows
async function browser(by) {
  const ctx = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: Number(process.env.SCALE ?? 1) })
  ctx.setDefaultTimeout(Number(process.env.WAIT ?? 6000))
  await ctx.route('http://game.test/**', (r) => r.fulfill({ path: 'dist/index.html', contentType: 'text/html; charset=utf-8' }))
  if (process.env.ROOM) {
    await stand(ctx, by)
    await keepFor(ctx, by)
  }
  return ctx
}
const first = await browser('u-host')
const second = process.env.ROOM ? await browser('u-guest') : first
async function windowOf(ctx, name) {
  const p = await ctx.newPage()
  p.on('console', (m) => {
    const t = m.text()
    if (/GPU stall|GL Driver|Automatic fallback|ERR_|fonts\.g/.test(t)) return
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`${name}: ${t.slice(0, 600)}`)
    console.log(`  ${name} ${m.type()}:`, t.slice(0, 700))
  })
  p.on('pageerror', (e) => {
    errors.push(`${name}: ${String(e.stack ?? e).slice(0, 900)}`)
    console.log(`  ${name} ERROR`, String(e.stack ?? e).slice(0, 900))
  })
  const self = {
    p, name,
    /** Waits until the game is there, and stops its clock. */
    async ready() {
      await p.waitForFunction('window.ready', null, { timeout: 170000 })
      await p.evaluate(() => {
        const g = window.game
        g.loop = () => {}
        if (!g.paint) {
          g.paint = g.stage.draw.bind(g.stage)
          g.stage.draw = () => {}
        }
      })
    },
    async open() {
      await p.goto('http://game.test/')
      await self.ready()
    },
    /** Lets the clock run by itself, as long as the other window is loading. */
    live: (on) => p.evaluate((on) => {
      clearInterval(window.held)
      if (on) window.held = setInterval(() => window.game.step(0.05, false), 50)
    }, on),
    run: (sec, dt = 0.05) => p.evaluate(([s, d]) => {
      for (let t = 0; t < s; t += d) window.game.step(d, false)
    }, [sec, dt]),
    async shot(as) {
      await p.evaluate(() => {
        window.game.step(0.016, false)
        window.game.paint()
      })
      await p.screenshot({ path: `${dir}/${as}.png` })
      console.log(`  shot ${as} at ${((Date.now() - t0) / 1000).toFixed(1)}s`)
    },
    ask: (f, a) => p.evaluate(f, a),
  }
  return self
}
const host = await windowOf(first, 'host')
const guest = await windowOf(second, 'guest')
/** Lets both windows go on side by side, and what they tell each other arrive. */
const both = async (sec, dt = 0.05) => {
  for (let t = 0; t < sec; t += dt) {
    await Promise.all([host.run(dt, dt), guest.run(dt, dt)])
    await sleep(process.env.ROOM ? dt * 1000 : 3)
  }
}
const { default: go } = await import(resolve(steps))
try {
  await go({ host, guest, both, sleep, first, second, papers, leases, say: (...a) => console.log(' ', ...a) })
} catch (e) {
  console.log('FAILED', String(e.stack ?? e).slice(0, 1500))
  await host.shot('failed-host').catch(() => {})
  await guest.shot('failed-guest').catch(() => {})
}
if (sent) console.log(`  ${(sent / 1024).toFixed(0)} KB told`)
console.log(errors.length ? `${errors.length} problems\n${errors.slice(0, 5).join('\n')}` : 'no console problems')
await b.close()
