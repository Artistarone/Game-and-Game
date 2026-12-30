// An island that is there for all: whose things are whose, what becomes of it while nobody is there,
// and how it goes from the hands of one into those of the next.

import test from 'node:test'
import assert from 'node:assert/strict'
import { World, type Ev, type Player, type Struct } from '../src/sim/world.ts'
import { carryOut } from '../src/sim/orders.ts'
import { lapse } from '../src/sim/lapse.ts'
import { homes, odds, shut } from '../src/sim/locks.ts'
import { nameOf, statsOf, type ItemId, type PieceId, type Stack } from '../src/sim/data.ts'
import { grown } from '../src/sim/field.ts'
import { idOf } from '../src/sim/ink.ts'
import { PART, sweep } from '../src/sim/pictures.ts'
import { Desk, Shelf, ShelfError } from '../src/net/shelf.ts'
import { idle, wake, type Keep } from '../src/net/keep.ts'
import { unfold } from '../src/net/pack.ts'
import { STARTERS } from '../src/client/starters.ts'

const LOOK = { skin: 0, hair: 0, hairColor: 0, build: 0 }
const S = (id: ItemId, n = 1): Stack => ({ id, n })
/** Two who play on one island, out in the open and out of sight of everybody else. */
const pair = (x = -50, z = -50) => {
  const w = new World(7)
  w.animals = []
  w.days = 10 / 24
  const at = (p: Player, i: number, k: number) => Object.assign(p, { x: i, z: k, y: w.groundY(i, k), dir: 0 })
  // Nothing grows where they mean to build.
  for (const n of [...w.nodesNear(x, z, 7)]) w.dropNode(n)
  const a = at(w.addPlayer('me', '돌이', LOOK), x, z)
  const b = at(w.addPlayer('v-sol', '솔', LOOK), x + 1, z + 1)
  const seen: Ev[] = []
  const run = (t: number, until?: () => boolean, dt = 1 / 20) => {
    for (let k = 0; k < t; k += dt) {
      w.tick(dt)
      seen.push(...w.events.splice(0))
      if (until?.()) return true
    }
    return until ? until() : true
  }
  /** Puts something up for somebody, whatever it takes. */
  const build = (p: Player, piece: PieceId, i: number, k: number, mat: ItemId = 'oak', r = 0): Struct => {
    for (const q of w.bill(piece, mat, p)) w.give(p, S(q.id, q.n), true)
    assert.equal(w.place(p, piece, i, k, r, mat), null)
    return [...w.structs.values()].at(-1)!
  }
  return { w, a, b, run, seen, build }
}
const LOCK = (metal: ItemId): Stack => ({ id: 'lock', n: 1, make: { parts: [metal, metal], q: 1, by: '돌이' } })

test('a lock keeps others out of a chest until they pick it, and its owner reads of it', () => {
  const { w, a, b, run, seen, build } = pair()
  const s = build(a, 'chest', -49, -48)
  s.box![0] = S('iron', 5)
  // Open to all as long as it stands open.
  w.use(b, { t: 'struct', id: s.id })
  assert.ok(run(5, () => seen.some((e) => e.t === 'open' && e.by === b.id)))
  a.bag = a.bag.map(() => null)
  assert.match(carryOut(w, a, 'fasten', [s.id])!, /자물쇠가 없습니다/)
  a.bag[0] = LOCK('iron')
  assert.match(carryOut(w, b, 'fasten', [s.id])!, /돌이의 상자/)
  assert.equal(carryOut(w, a, 'fasten', [s.id]), null)
  assert.equal(a.bag[0], null)
  assert.ok(shut(w, b, s) && !shut(w, a, s))
  // Neither by hand nor by order.
  carryOut(w, b, 'carry', [['s', s.id], 'out', 0, null])
  carryOut(w, b, 'loot', [s.id, 0])
  assert.equal(s.box![0]!.n, 5)
  assert.match(w.dismantle(b, s.id)!, /돌이가 지은/)
  seen.length = 0
  w.use(b, { t: 'struct', id: s.id })
  assert.ok(run(5, () => seen.some((e) => e.t === 'lock' && e.k === 'shut')))
  assert.ok(!seen.some((e) => e.t === 'open'))
  // With a bent wire and some patience.
  w.give(b, S('wire', 40), true)
  Object.assign(a, { x: -50, z: 0, y: w.groundY(-50, 0) })
  assert.ok(odds(w, b, s) < 0.4)
  for (let k = 0; k < 30 && shut(w, b, s); k++) {
    w.use(b, { t: 'struct', id: s.id })
    run(12, () => !shut(w, b, s))
  }
  assert.ok(!shut(w, b, s), 'nobody gets this lock open')
  assert.ok(w.count(b, 'wire') <= 40 && b.skills.sneak > 0)
  carryOut(w, b, 'loot', [s.id, 0])
  assert.equal(s.box![0], null)
  assert.equal(w.count(b, 'iron'), 5)
  const told = w.heard(a).filter((t) => t.of === a.id)
  assert.equal(told.length, 1)
  assert.match(told[0].text, /누군가 당신의 상자에서 쇠 5개를 가져갔습니다/)
  assert.ok(!w.heard(b).some((t) => t.of === a.id))
  // It falls shut again by itself, and only its owner takes it off.
  run(45)
  assert.ok(shut(w, b, s))
  assert.equal(carryOut(w, b, 'loosen', [s.id]), null)
  assert.ok(s.lock)
  Object.assign(a, { x: -50, z: -50 })
  carryOut(w, a, 'loosen', [s.id])
  assert.ok(!s.lock && w.count(a, 'lock') === 1)
})

test('a house is known by whoever has built most of it', () => {
  const { w, a, b, build } = pair()
  build(a, 'floor', -49, -49)
  build(a, 'floor', -47, -49)
  build(b, 'floor', -45, -49)
  assert.deepEqual(homes(w), [])
  build(a, 'wall', -49, -50)
  build(a, 'roof', -49, -49)
  const [h, ...more] = homes(w)
  assert.ok(h.by === 'me' && Math.abs(h.x + 47) < 1.1 && Math.abs(h.z + 49) < 1.1, JSON.stringify(h))
  assert.equal(more.length, 0)
})

test('better metal makes a better lock, and it is called by its metal', () => {
  const hold = (m: ItemId) => statsOf(LOCK(m)).hold!
  assert.ok(hold('gold') < hold('copper') || hold('gold') < hold('iron'))
  assert.ok(hold('copper') < hold('iron') && hold('iron') < hold('frostIron'))
  assert.match(nameOf(LOCK('iron')), /자물쇠/)
  assert.notEqual(nameOf(LOCK('iron')), nameOf(LOCK('copper')))
})

test('one may tidy up what is one\'s own, what stands on one\'s own floor, and at home everything', () => {
  const { w, a, b, build } = pair()
  const f = build(b, 'floor', -47, -47)
  const mine = build(b, 'chest', -52, -47)
  const his = build(a, 'wall', -47, -47.9)
  // The walls of others are not simply swapped for a door of one's own.
  const c = pair()
  const f2 = c.build(c.a, 'floor', -47, -47)
  const w2 = c.build(c.a, 'wall', -47, -47.9)
  c.w.give(c.b, S('oak', 40), true)
  c.w.give(c.b, S('fiber', 40), true)
  assert.match(c.w.place(c.b, 'door', -47, -47.9, 0, 'oak')!, /돌이가 지은/)
  assert.match(c.w.dismantle(c.b, w2.id)!, /돌이가 지은/)
  assert.match(c.w.dismantle(c.b, f2.id)!, /돌이가 지은/)
  // What others put up on one's own floor may go.
  assert.equal(w.dismantle(b, his.id), null)
  assert.equal(w.dismantle(b, f.id), null)
  // Whoever the island belongs to is at home everywhere on it.
  assert.equal(w.dismantle(a, mine.id), null)
})

test('a stall sells to others who play, whether its owner is there or not', () => {
  const { w, a, b, build } = pair()
  const s = build(b, 'stall', -49, -47)
  s.box![0] = S('iron', 6)
  w.give(a, S('coin', 200), true)
  carryOut(w, a, 'carry', [['s', s.id], 'out', 0, null])
  assert.equal(s.box![0]!.n, 6)
  carryOut(w, a, 'buy', [s.id, 0])
  assert.ok(w.count(a, 'iron') > 0)
  assert.ok(s.box!.some((q) => q?.id === 'coin'))
  // It is their own, so they simply take what they have earned.
  carryOut(w, b, 'carry', [['s', s.id], 'out', s.box!.findIndex((q) => q?.id === 'coin'), null])
  assert.ok(w.count(b, 'coin') > 0)
})

test('while nobody is there the days go by: fields ripen, stalls sell, trees grow, and there is something to tell', () => {
  const { w, a, b, build } = pair(35, 10)
  const plot = build(a, 'plot', 37, 13, 'oak')
  plot.crop = { id: 'barley', from: w.days, ripe: w.days + 1.5 }
  const stall = build(b, 'stall', 33, 8)
  stall.box![0] = S('bandage', 8)
  stall.box![1] = S('skewer', 6)
  const tree = [...w.nodes.values()].find((n) => n.kind === 'oak' && !n.gone && Math.hypot(n.x + 50, n.z) < 40)!
  Object.assign(tree, { gone: true, hp: 0, back: w.days + 1.2 })
  ;(w as unknown as { gone: Set<number> }).gone.add(tree.id)
  const from = w.days
  const at = performance.now()
  assert.ok(Math.abs(lapse(w, 5 * 840) - 5) < 1e-9)
  assert.ok(performance.now() - at < 1500, `took ${performance.now() - at} ms`)
  assert.ok(Math.abs(w.days - from - 5) < 1e-9)
  assert.equal(w.events.length, 0)
  assert.ok(grown(w, plot) >= 1)
  assert.ok(!w.nodes.get(tree.id)!.gone, 'the tree has not grown again')
  assert.ok(stall.box!.some((q) => q?.id === 'coin'), 'nobody bought anything')
  assert.ok(w.heard(b).some((t) => t.of === b.id && /좌판/.test(t.text)))
  assert.ok(!w.heard(a).some((t) => /좌판/.test(t.text)))
  // And it goes on as if nothing had been.
  for (let k = 0; k < 400; k++) w.tick(1 / 20)
  assert.ok(w.players.filter((p) => p.mind).every((p) => Number.isFinite(p.x) && p.hp > 0))
})

test('a year without anybody is gone through in a moment', () => {
  const { w } = pair()
  const at = performance.now()
  lapse(w, 365 * 840)
  assert.ok(performance.now() - at < 4000, `took ${performance.now() - at} ms`)
  assert.ok(w.day >= 365)
  assert.ok(w.tales.length <= 80 && w.tales.every((t) => t.day <= w.days))
  const raids = w.tales.filter((t) => /털어 갔다/.test(t.text))
  assert.ok(raids.length > 1 && raids.every((t) => /마을의 .+[을를] 털어 갔다/.test(t.text) && !/undefined/.test(t.text)), raids.map((t) => t.text).join(' '))
  const n = w.animals.length
  assert.ok(n > 20 && n < 400, `${n} beasts`)
  JSON.parse(JSON.stringify(w.save()))
})

test('a few words can be left on the notice board of the village', () => {
  const { w, a, b, seen, run } = pair()
  const sign = [...w.structs.values()].find((s) => s.piece === 'sign' && s.own === 'village')!
  assert.equal(carryOut(w, a, 'post', ['멀리서']), null)
  assert.equal(w.pins.length, 0)
  for (const p of [a, b]) Object.assign(p, { x: sign.x + 1, z: sign.z + 1 })
  carryOut(w, a, 'post', ['  쇠   삽니다 '])
  for (let k = 0; k < 5; k++) carryOut(w, b, 'post', [`${k}번째`])
  assert.deepEqual(w.pins.map((q) => q.text), ['쇠 삽니다', '2번째', '3번째', '4번째'])
  run(0.1)
  assert.equal(seen.filter((e) => e.t === 'pin').length, 6)
  const d = World.load(JSON.parse(JSON.stringify(w.save())))
  assert.deepEqual(d.pins, w.pins)
})

test('a kept island opens for whoever comes first, not only for the one who made it', () => {
  const { w, a, b, build } = pair()
  const s = build(a, 'chest', -49, -48)
  a.bag[0] = LOCK('iron')
  carryOut(w, a, 'fasten', [s.id])
  w.give(b, S('pearl', 3), true)
  const d = World.load(JSON.parse(JSON.stringify(w.save())), 'v-sol')
  assert.deepEqual(d.players.filter((p) => !p.mind).map((p) => p.id), ['v-sol'])
  assert.deepEqual(d.away.map((p) => p.id), ['me'])
  assert.equal(d.count(d.players.find((p) => p.id === 'v-sol')!, 'pearl'), 3)
  const t = d.structs.get(s.id)!
  assert.equal(t.by, 'me')
  assert.equal(t.lock!.by, 'me')
  assert.equal(t.lock!.with.make!.parts[0], 'iron')
  // Nobody at all: everybody waits.
  const e = World.load(JSON.parse(JSON.stringify(w.save())), '')
  assert.equal(e.players.filter((p) => !p.mind).length, 0)
  assert.equal(e.away.length, 2)
})

// ------------------------------------------------------------------ on the shelf

const WHO = (id: string, name = id) => ({ id: `v-${id}`, name, look: { ...LOOK } })
const moment = () => new Promise((r) => setTimeout(r, 25))
/** Lets a keeper go on for some seconds, by the clock on the desk. */
async function goOn(desk: Desk, k: Keep, sec: number, dt = 1) {
  for (let t = 0; t < sec && !k.lost; t += dt) {
    desk.now += dt * 1000
    k.w.tick(0.05)
    k.w.events.length = 0
    k.tick()
    await new Promise((r) => setTimeout(r, 1))
  }
  await moment()
}

test('the first one finds a new island, and the next one goes on where it was left', async () => {
  const desk = new Desk()
  const shelf = new Shelf(desk.as())
  const clock = () => desk.now
  assert.equal(await shelf.look(), null)
  const a = (await wake(shelf, 'window-a', WHO('sol', '솔'), null, clock))!
  assert.ok(a.fresh && a.me.id === 'v-sol' && a.days === 0)
  assert.ok(a.w.heard(a.me).some((t) => /솔이 낯선 해변에/.test(t.text)))
  // Nobody else can have it now.
  assert.equal(await wake(shelf, 'window-b', WHO('dol'), null, clock), null)
  a.w.give(a.me, S('pearl', 7), true)
  await goOn(desk, a.keep, 40)
  assert.equal(a.keep.lost, null)
  assert.equal(await wake(shelf, 'window-b', WHO('dol'), null, clock), null)
  assert.ok(await a.keep.leave())
  desk.now += 1500
  const k = (await shelf.look())!
  assert.deepEqual(k.folk.map((q) => q[1]), ['솔'])
  assert.deepEqual(k.last, ['솔'])
  // Eight hours later.
  desk.now += 8 * 3600 * 1000
  const b = (await wake(shelf, 'window-b', WHO('dol', '돌'), null, clock))!
  assert.ok(b.fresh && b.w.away.some((p) => p.id === 'v-sol' && p.left !== undefined))
  assert.ok(b.days > 7 && b.days < 15, `${b.days} days`)
  assert.ok(Math.abs((b.w.days % 1) - 7.6 / 24) < 0.01, 'does not begin in the morning')
  await b.keep.leave()
  desk.now += 1500
  const c = (await wake(shelf, 'window-c', WHO('sol', '솔'), null, clock))!
  assert.ok(!c.fresh)
  assert.equal(c.w.count(c.me, 'pearl'), 7)
  assert.ok(c.w.heard(c.me, c.me.left).some((t) => /돌이 낯선 해변에/.test(t.text)))
  assert.equal(c.keep.turn, 3)
})

test('whoever vanishes without a word is followed by the next one, and does not write any more', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  const a = (await wake(new Shelf(desk.as()), 'a', WHO('sol'), null, clock))!
  await goOn(desk, a.keep, 20)
  a.w.give(a.me, S('gold', 3), true)
  await a.keep.save()
  // The machine falls asleep.
  const shelf = new Shelf(desk.as())
  desk.now += 10_000
  assert.equal(await wake(shelf, 'b', WHO('dol'), null, clock), null)
  desk.now += 20_000
  const b = (await wake(shelf, 'b', WHO('dol'), null, clock))!
  assert.ok(b)
  assert.equal(b.w.count(b.w.away.find((p) => p.id === 'v-sol')!, 'gold'), 3)
  const turn = (await shelf.look())!.turn
  // It wakes up again and thinks nothing has happened.
  desk.now += 3000
  a.w.give(a.me, S('gold', 90), true)
  a.keep.tick()
  await moment()
  assert.equal(a.keep.lost, 'taken')
  assert.equal(await a.keep.save(), false)
  assert.equal((await shelf.look())!.turn, turn)
})

test('a window that is loaded anew goes on with what it knew itself, unless somebody else has been there', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  const shelf = new Shelf(desk.as())
  const a = (await wake(shelf, 'a', WHO('sol'), null, clock))!
  await goOn(desk, a.keep, 3)
  a.w.give(a.me, S('pearl', 2), true)
  // Not on the shelf yet.
  const mine = JSON.parse(JSON.stringify(a.keep.mine()))
  desk.now += 9000
  const again = (await wake(shelf, 'a', WHO('sol'), mine, clock))!
  assert.equal(again.w.count(again.me, 'pearl'), 2)
  await again.keep.leave()
  desk.now += 2000
  const b = (await wake(shelf, 'b', WHO('dol'), null, clock))!
  b.w.give(b.w.away[0], S('coin', 5), true)
  await b.keep.leave()
  desk.now += 2000
  const late = (await wake(shelf, 'a', WHO('sol'), mine, clock))!
  assert.equal(late.w.count(late.me, 'coin'), 5)
})

test('nothing is put over an island that cannot be read, and an older one takes the place of a broken one', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  const shelf = new Shelf(desk.as())
  const a = (await wake(shelf, 'a', WHO('sol'), null, clock))!
  a.w.give(a.me, S('pearl', 4), true)
  await a.keep.leave()
  desk.now += 2000
  const b = (await wake(shelf, 'b', WHO('dol'), null, clock))!
  await b.keep.leave()
  desk.now += 2000
  // The shelf is out of reach: no new world, and no word of one.
  desk.trouble = 'reach'
  await assert.rejects(wake(shelf, 'c', WHO('dol'), null, clock))
  desk.trouble = null
  const d = JSON.parse(desk.sheets.get('isle/now')!)
  desk.sheets.set('isle/now', JSON.stringify({ ...d, s: `z${btoa('nonsense')}` }))
  desk.now += 2000
  const c = (await wake(shelf, 'c', WHO('sol'), null, clock))!
  assert.equal(c.w.count(c.me, 'pearl'), 4)
  await c.keep.leave()
  desk.now += 2000
  // With nothing at all that can be read, all of it is left as it is.
  for (const n of [...desk.sheets.keys()]) desk.sheets.set(n, JSON.stringify({ ...JSON.parse(desk.sheets.get(n)!), s: 'z!!' }))
  const before = desk.sheets.get('isle/now')
  await assert.rejects(wake(shelf, 'd', WHO('dol'), null, clock))
  assert.equal(desk.sheets.get('isle/now'), before)
})

test('whoever may only look never writes, and a large island goes on several sheets', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  await assert.rejects(wake(new Shelf(desk.as(false)), 'g', WHO('gast'), null, clock), (e: ShelfError) => e.why === 'may')
  assert.equal(desk.writes, 0)
  const shelf = new Shelf(desk.as())
  const s = Array.from({ length: 60_000 }, (_, i) => String.fromCharCode(65 + ((i * 7919) % 57))).join('')
  const big = s.repeat(10)
  await shelf.put({ turn: 4, at: 5, day: 6, last: ['솔'], folk: [['v-a', '솔', '떠돌이', 5.2, [1, 2, 3, 0, -1]]], s: big })
  const k = (await shelf.look())!
  assert.equal(k.s.length, big.length)
  assert.ok(k.s === big && k.turn === 4)
  await shelf.put({ ...k, turn: 5, s: `${big}x` })
  assert.equal((await shelf.look())!.s.length, big.length + 1)
})

test('out of reach for a moment it goes on, for long it does not', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  const a = (await wake(new Shelf(desk.as()), 'a', WHO('sol'), null, clock))!
  desk.trouble = 'reach'
  await goOn(desk, a.keep, 12)
  desk.trouble = null
  await goOn(desk, a.keep, 20)
  assert.equal(a.keep.lost, null)
  assert.ok((await new Shelf(desk.as()).look())!.at > desk.now - 20_000)
  desk.trouble = 'reach'
  await goOn(desk, a.keep, 90)
  assert.equal(a.keep.lost, 'cut')
})

test('time passes more slowly where nobody is', () => {
  const days = (h: number) => idle(h * 3600) / 840
  assert.ok(Math.abs(days(0.25) - 900 / 840) < 1e-9)
  assert.ok(days(1) > 3 && days(8) < 12 && days(24) < 17 && days(24 * 365) < 45)
  for (let h = 0.1; h < 5000; h *= 1.3) assert.ok(days(h * 1.3) > days(h) || days(h) >= 43)
})

test('drawings lie on sheets of their own, are written once, and come back with the island', async () => {
  const desk = new Desk()
  const clock = () => desk.now
  const papers = desk.as()
  const { write } = papers
  const wrote: string[] = []
  let full = false
  papers.write = (name, what) => {
    if (full && name.startsWith('isle/art')) return Promise.reject(new ShelfError('room'))
    wrote.push(name)
    return write(name, what)
  }
  const shelf = new Shelf(papers)
  const arts = () => wrote.filter((n) => n.startsWith('isle/art')).length
  /** Brings a drawing along and hangs it up. */
  const bring = (w: World, p: Player, k: number) => {
    const [name, data] = STARTERS[k]
    const id = idOf(data)
    const n = Math.ceil(data.length / PART)
    for (let i = 0; i < n; i++) assert.equal(carryOut(w, p, 'lend', [id, name, i, n, data.slice(i * PART, (i + 1) * PART)]), null)
    const s = w.raise('easel', p.x + k * 2, p.z + 3, 'oak', 0)
    s.by = p.id
    s.art = { id, title: name, by: p.name, q: 1, no: 1 }
    return { id, data, s: s.id }
  }
  const a = (await wake(shelf, 'a', WHO('sol', '솔'), null, clock))!
  const one = bring(a.w, a.me, 0)
  await goOn(desk, a.keep, 70)
  assert.equal(arts(), 1)
  assert.ok(desk.sheets.get('isle/art-0')!.includes(one.data))
  assert.ok(!(await unfold((await shelf.look())!.s)).includes(one.data))
  // A window that is loaded anew does not carry them along either.
  const mine = JSON.parse(JSON.stringify(a.keep.mine()))
  assert.ok(!JSON.stringify(mine).includes(one.data))
  desk.now += 2000
  const again = (await wake(shelf, 'a', WHO('sol', '솔'), mine, clock))!
  assert.equal(again.w.pictures.get(one.id)?.data, one.data)
  await again.keep.leave()
  desk.now += 2000
  const b = (await wake(shelf, 'b', WHO('dol', '돌'), null, clock))!
  assert.equal(b.w.pictures.get(one.id)?.data, one.data)
  assert.equal(b.w.structs.get(one.s)?.art?.id, one.id)
  assert.equal(arts(), 1)
  // Another one comes along, and the first is taken down.
  const two = bring(b.w, b.me, 1)
  b.w.structs.get(one.s)!.art = undefined
  sweep(b.w)
  await goOn(desk, b.keep, 40)
  assert.equal(arts(), 2)
  // It is not thrown away before the island on the shelf has forgotten it.
  assert.ok(desk.sheets.get('isle/art-0')!.includes(one.data) && desk.sheets.get('isle/art-0')!.includes(two.data))
  const three = bring(b.w, b.me, 2)
  await goOn(desk, b.keep, 40)
  assert.ok(!desk.sheets.get('isle/art-0')!.includes(one.data) && desk.sheets.get('isle/art-0')!.includes(three.data))
  // Where there is no room for another sheet it stays with the island.
  full = true
  const four = bring(b.w, b.me, 3)
  await b.keep.leave()
  assert.equal(b.keep.trouble, null)
  desk.now += 2000
  full = false
  const c = (await wake(shelf, 'c', WHO('sol', '솔'), null, clock))!
  for (const q of [two, three, four]) assert.equal(c.w.pictures.get(q.id)?.data, q.data)
  await c.keep.leave()
  desk.now += 2000
  assert.ok(desk.sheets.get('isle/art-0')!.includes(four.data))
  // A sheet that is gone takes its drawings with it, and nothing else.
  desk.sheets.delete('isle/art-0')
  const d = (await wake(shelf, 'd', WHO('dol', '돌'), null, clock))!
  assert.equal(d.w.pictures.size, 0)
  assert.ok(d.w.structs.has(two.s) && !d.w.structs.get(two.s)!.art)
})
