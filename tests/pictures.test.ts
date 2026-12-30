// What people draw themselves: kept in few letters, painted on things, hung on walls, shown to others.

import test from 'node:test'
import assert from 'node:assert/strict'
import { World, type Ev, type Player, type Struct } from '../src/sim/world.ts'
import { carryOut, obey } from '../src/sim/orders.ts'
import { hueOf, idOf, LETTERS, moodOf, read, tidy, write, type Shown } from '../src/sim/ink.ts'
import { ALL, asItem, EACH, flowers, PART, spots, stretch, sweep } from '../src/sim/pictures.ts'
import { adores, admire, before, daubed, mainHue, opinion, scrub } from '../src/sim/tastes.ts'
import { bid, deal, worth } from '../src/sim/trade.ts'
import { choices } from '../src/sim/talk.ts'
import { bedOf, customer } from '../src/sim/village.ts'
import { SETTLERS } from '../src/sim/people.ts'
import { mulberry } from '../src/sim/rng.ts'
import { nameOf, type ItemId, type PieceId, type Stack } from '../src/sim/data.ts'

const LOOK = { skin: 0, hair: 0, hairColor: 0, build: 0 }
const S = (id: ItemId, n = 1): Stack => ({ id, n })
const RED = 0xd23b2f
const BLUE = 0x2f5fc0
const GOLD = 0xf2b43c
const DARK = 0x1c1a24
const PALE = 0xf4ead4
const shape = (w: number, h: number, pal: number[], f: (x: number, y: number) => number): Shown =>
  tidy({ w, h, pal, px: Uint8Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w))) })
/** A round sign in two colours, a little different every time. */
const sign = (k = 0, pal = [RED, GOLD]) => shape(64, 64, pal, (x, y) => (Math.hypot(x - 31.5, y - 32) > 30 ? 0 : Math.hypot(x - 31.5, y - 32 + (k % 9)) < 6 + (k % 11) ? 2 : ((x === 31 || x === 32) && y === 40 + (k % 13) ? 2 : 1)))
const letters = (s: Shown) => {
  const data = write(s)
  return { id: idOf(data), data }
}
/** Hands a drawing to the world as a window does. */
const bring = (w: World, p: Player, s: Shown, name: string) => {
  const { id, data } = letters(s)
  const n = Math.ceil(data.length / PART)
  let no: string | null = null
  for (let i = 0; i < n; i++) no ??= carryOut(w, p, 'lend', [id, name, i, n, data.slice(i * PART, (i + 1) * PART)])
  return { id, no }
}
const room = (x = -50, z = -50) => {
  const w = new World(7)
  w.animals = []
  w.days = 10 / 24
  for (const n of [...w.nodesNear(x, z, 9)]) w.dropNode(n)
  const a = Object.assign(w.addPlayer('me', '돌이', LOOK), { x, z, y: w.groundY(x, z), dir: 0 })
  const seen: Ev[] = []
  const run = (t: number, until?: () => boolean, dt = 1 / 20) => {
    for (let k = 0; k < t; k += dt) {
      w.tick(dt)
      seen.push(...w.events.splice(0))
      if (until?.()) return true
    }
    return until ? until() : true
  }
  const build = (p: Player, piece: PieceId, i: number, k: number, mat: ItemId = 'oak', r = 0): Struct => {
    for (const q of w.bill(piece, mat, p)) w.give(p, S(q.id, q.n), true)
    assert.equal(w.place(p, piece, i, k, r, mat), null)
    return [...w.structs.values()].at(-1)!
  }
  const paints = (p: Player, n = 40) => (w.give(p, S('flowerRed', n), true), w.give(p, S('fiber', n), true))
  return { w, a, run, seen, build, paints }
}

test('a drawing goes into few letters and comes back the same', () => {
  const rng = mulberry(9)
  const many = Array.from({ length: 31 }, (_, i) => (i * 7919 * 577) & 0xffffff)
  const all: [string, Shown, number][] = [
    ['sign', sign(), 260],
    ['large', shape(256, 256, [RED, GOLD, DARK, PALE], (x, y) => (Math.hypot(x - 128, y - 128) < 90 ? 1 + ((x >> 5) & 1) : (x + y) % 256 < 128 ? 3 : 4)), 1200],
    ['thin', shape(256, 16, [BLUE], (x) => (x & 32 ? 1 : 0)), 80],
    ['least', shape(16, 16, [BLUE], () => 1), 20],
    ['many', shape(120, 90, many, (x, y) => 1 + ((x * y) >> 4) % 31), LETTERS],
    ['dust', shape(96, 96, many, () => Math.floor(rng() * 32)), LETTERS],
  ]
  for (const [name, s, most] of all) {
    const d = write(s)
    assert.ok(d.length <= most, `${name}: ${d.length}`)
    const b = read(d)!
    assert.deepEqual([b.w, b.h, b.pal], [s.w, s.h, s.pal], name)
    assert.ok(b.px.every((v, i) => v === s.px[i]), name)
    // Whoever writes it down again writes the same.
    assert.equal(write(b), d)
  }
  // The same drawing with its colours in another order is still the same drawing.
  const s = sign()
  const swapped = tidy({ ...s, pal: [s.pal[1], 0x00ff00, s.pal[0]], px: s.px.map((v) => [0, 3, 1][v]) })
  assert.equal(letters(swapped).id, letters(s).id)
})

test('letters that somebody has tampered with do no harm', () => {
  const rng = mulberry(4)
  const good = write(sign(3))
  for (let i = 0; i < 300; i++) {
    const a = good.split('')
    for (let k = 0; k <= i % 20; k++) a[Math.floor(rng() * a.length)] = 'AZaz09-_'[Math.floor(rng() * 8)]
    const r = read(a.slice(0, i % 3 ? undefined : Math.floor(rng() * a.length)).join(''))
    if (r) assert.ok(r.px.length === r.w * r.h && r.px.every((v) => v <= r.pal.length))
  }
  for (const bad of ['', 'A', '한글한글한글한글', 'A'.repeat(LETTERS + 1), '!'.repeat(40), 'A'.repeat(40)]) assert.equal(read(bad), null)
})

test('what one would say about a drawing', () => {
  assert.deepEqual([RED, BLUE, GOLD, 0x3f8a45, 0x7b3fae, 0xf39ac0, 0x6b4226, DARK, PALE, 0x8a8a90].map(hueOf), ['red', 'blue', 'orange', 'green', 'purple', 'pink', 'brown', 'black', 'white', 'gray'])
  const warm = moodOf(sign(0, [RED, GOLD]))
  const cold = moodOf(sign(0, [BLUE, 0xa9c8f0]))
  assert.ok(warm.warm > 0.7 && cold.warm < -0.7)
  assert.ok(warm.even > 0.95 && warm.busy < 0.2 && warm.full > 0.6 && warm.full < 0.75)
  assert.equal(warm.hues[0][0], 'red')
  assert.ok(moodOf(shape(64, 64, [DARK, PALE], (x, y) => 1 + ((x ^ y) & 1))).busy > 0.9)
  assert.ok(moodOf(shape(64, 64, [DARK], () => 1)).light < 0.3)
})

test('a drawing comes along in pieces and is only what its letters say', () => {
  const { w, a } = room()
  const { id, no } = bring(w, a, shape(200, 150, [RED, BLUE, GOLD, DARK, PALE], (x, y) => 1 + ((x * 7 + y * y) >> 6) % 5), '  큰   물결  ')
  assert.equal(no, null)
  assert.ok(Math.ceil(w.pictures.get(id)!.data.length / PART) > 1, 'too small to test')
  assert.equal(w.pictures.get(id)!.name, '큰 물결')
  // The letters of one under the name of another.
  const other = letters(sign(1))
  const forged = letters(sign(2)).id
  assert.match(carryOut(w, a, 'lend', [forged, 'x', 0, 1, other.data])!, /읽을 수 없/)
  assert.ok(!w.pictures.has(forged))
  // Orders that make no sense are not even looked at.
  assert.equal(obey(w, a, 'lend', ['../x', 'x', 0, 1, 'AAAA']), undefined)
  assert.equal(obey(w, a, 'lend', [other.id, 'x', 0, 1, 'A'.repeat(PART + 1)]), undefined)
  assert.match(String(obey(w, a, 'lend', [other.id, 'x', 0, 4000, 'A'])), /너무 큽니다/)
  // Another name for the same drawing.
  assert.equal(carryOut(w, a, 'lend', [id, '파도', 0, 1, '']), null)
  assert.equal(w.pictures.get(id)!.name, '파도')
  // It can be fetched from there again, piece by piece.
  let text = ''
  for (let i = 0, n = 1; i < n; i++) {
    const [k, s] = carryOut(w, a, 'sketch', [id, i])!
    n = k
    text += s
  }
  assert.equal(text, w.pictures.get(id)!.data)
})

test('an easel, a frame and a wall take a drawing, and flowers for it', () => {
  const { w, a, run, build, paints, seen } = room()
  for (const x of [-49, -47]) build(a, 'floor', x, -47)
  build(a, 'wall', -49, -47.9)
  build(a, 'wall', -47, -47.9)
  const easel = build(a, 'easel', -52, -50)
  const { id } = bring(w, a, sign(), '해')
  // Without flowers there is no paint.
  a.bag = a.bag.map(() => null)
  assert.match(carryOut(w, a, 'paint', ['s', easel.id, id])!, /꽃/)
  paints(a)
  assert.equal(carryOut(w, a, 'paint', ['s', easel.id, id]), null)
  assert.equal(a.act.k, 'toil')
  assert.equal(easel.art, undefined)
  assert.ok(run(6, () => !!easel.art))
  assert.deepEqual([easel.art!.id, easel.art!.title, easel.art!.by, easel.art!.no], [id, '해', '돌이', 1])
  assert.equal(w.count(a, 'flowerRed'), 38)
  assert.equal(w.count(a, 'fiber'), 36)
  assert.ok(a.skills.paint > 0)
  assert.ok(seen.some((e) => e.t === 'painted' && e.on === 's' && e.id === easel.id))
  // Off the easel and onto the wall.
  assert.equal(carryOut(w, a, 'takeDown', [easel.id]), null)
  const i = a.bag.findIndex((s) => s?.id === 'painting')
  assert.equal(nameOf(a.bag[i]!), '그림 ‘해’')
  // The side one points at is the side it hangs on.
  const inside = build(a, 'frame', -49, -47.8)
  const outside = build(a, 'frame', -49, -48.2)
  assert.deepEqual([inside.r, inside.tz, outside.r, outside.tz], [0, -24, 2, -25])
  assert.ok(inside.z > -48 && outside.z < -48)
  const k = a.bag.findIndex((s) => s?.id === 'painting')
  assert.equal(carryOut(w, a, 'hang', [outside.id, k]), null)
  assert.equal(a.bag[k], null)
  assert.equal(outside.art!.id, id)
  // One steps in front of it, on the side where it hangs.
  Object.assign(a, { x: -49, z: -44 })
  w.use(a, { t: 'struct', id: outside.id })
  seen.length = 0
  assert.ok(run(12, () => seen.some((e) => e.t === 'open' && e.id === outside.id)))
  assert.ok(a.z < -48.2, `stood at ${a.z}`)
  assert.ok(Math.abs(Math.cos(a.dir) - 1) < 1e-6, 'does not look at the wall')
  // Two walls side by side with one drawing.
  Object.assign(a, { x: -48, z: -45.8 })
  const m1 = build(a, 'mural', -47, -47.8)
  assert.equal(carryOut(w, a, 'paint', ['s', m1.id, id]), null)
  assert.ok(run(6, () => !!m1.art))
  assert.equal(m1.art!.no, 2)
  // It can be wiped off, and the wall can be exchanged under what hangs there, but not taken away.
  assert.equal(carryOut(w, a, 'paint', ['s', m1.id, null]), null)
  assert.equal(m1.art, undefined)
  build(a, 'window', -47, -47.9)
  assert.ok(!w.structs.has(m1.id), 'a mural on a window')
  assert.match(w.place(a, 'frame', -47, -47.8, 0, 'oak')!, /벽이 있어야/)
  w.give(a, S('stone', 3), true)
  const paintings = () => a.bag.filter((s) => s?.id === 'painting').length
  const had = paintings()
  const wall = w.edges.get('-25,-24,0')!
  assert.equal(w.dismantle(a, wall.id), null)
  assert.ok(!w.structs.has(outside.id) && !w.structs.has(inside.id) && !w.hangs.size)
  assert.equal(paintings(), had + 1)
})

test('a drawing flies on a flag, lies on a rug and is worn on a cape', () => {
  const { w, a, run, build, paints } = room()
  paints(a)
  const { id } = bring(w, a, sign(4), '매')
  for (const piece of ['banner', 'rug', 'sign'] as const) {
    const s = build(a, piece, -48, piece === 'rug' ? -52 : piece === 'sign' ? -54 : -48, piece === 'banner' ? 'flowerBlue' : piece === 'rug' ? 'hideDeer' : 'oak')
    assert.equal(carryOut(w, a, 'paint', ['s', s.id, id]), null)
    assert.ok(run(6, () => s.art?.id === id), piece)
    assert.equal(carryOut(w, a, 'takeDown', [s.id]), null)
    assert.ok(s.art, 'cloth cannot be taken off like a painting')
  }
  assert.match(carryOut(w, a, 'paint', ['w', 0, id])!, /망토/)
  a.gear.back = { id: 'cape', n: 1, make: { parts: ['hideDeer', 'fiber'], q: 1, by: '돌이', dye: RED } }
  assert.equal(carryOut(w, a, 'paint', ['w', 0, id]), null)
  assert.ok(run(6, () => a.gear.back!.make!.art === id))
  assert.equal(a.gear.back!.make!.dye, RED)
  assert.match(carryOut(w, a, 'paint', ['b', 5, id])!, /돛배/)
  // Whoever walks off leaves it undone.
  const s = [...w.structs.values()].find((q) => q.piece === 'banner' && q.by === 'me')!
  const next = bring(w, a, sign(5), '매 둘')
  Object.assign(a, { x: s.x + 1, z: s.z + 1 })
  assert.equal(carryOut(w, a, 'paint', ['s', s.id, next.id]), null)
  run(1)
  w.steer(a, 1, 0)
  run(6)
  assert.equal(s.art!.id, id)
})

test('one drawing goes across as many walls as it needs, one after the other', () => {
  const { w, a, run, build, paints } = room()
  paints(a, 12)
  for (let i = 0; i < 5; i++) {
    build(a, 'floor', -51 + i * 2, -49)
    build(a, 'wall', -51 + i * 2, -48, 'oak')
  }
  Object.assign(a, { x: -47, z: -49.6 })
  const walls = Array.from({ length: 5 }, (_, i) => build(a, 'mural', -51 + i * 2, -48.3, 'stone', 2))
  assert.ok(walls.every((s) => s.r === 2 && s.z < -48), 'not on the side one stands on')
  const wide = bring(w, a, shape(96, 40, [RED, GOLD], (x) => (x < 40 ? 1 : 2)), '긴 간판').id
  const x = (list: Struct[]) => list.map((s) => Math.round(s.x))
  // As high as it is wide it needs one, and two and a half times as wide three of them, from the end one stands closer to.
  assert.deepEqual(x(stretch(w, a, walls[2], 1)), [-47])
  assert.deepEqual(x(stretch(w, a, walls[2], 2.4)).sort(), [-45, -47, -49])
  assert.deepEqual(x(stretch(w, a, walls[0], 2.4)), [-47, -49, -51])
  // No further than where something else has been painted.
  walls[1].art = { id: wide, title: '', by: '', q: 1, no: 1 }
  assert.deepEqual(x(stretch(w, a, walls[0], 2.4)), [-51])
  walls[1].art = undefined
  const all = stretch(w, a, walls[1], 2.4).map((s) => s.id)
  a.bag = a.bag.map((s) => (s?.id === 'flowerRed' ? { ...s, n: 5 } : s))
  assert.match(carryOut(w, a, 'across', [all, wide])!, /6송이/)
  paints(a, 7)
  assert.equal(carryOut(w, a, 'across', [all, wide]), null)
  assert.ok(run(40, () => all.every((n) => w.structs.get(n)!.art?.id === wide)), 'it was not finished')
  assert.deepEqual(all.map((n) => w.structs.get(n)!.art!.no), [1, 2, 3])
  assert.equal(flowers(w, a), 6)
  assert.equal(walls.filter((s) => s.art).length, 3)
  // Whoever walks off leaves the rest of it bare.
  for (const s of walls) s.art = undefined
  assert.equal(carryOut(w, a, 'across', [all, wide]), null)
  assert.ok(run(20, () => walls.some((s) => s.art)))
  w.steer(a, 0, -1)
  run(1)
  w.steer(a, 0, 0)
  run(12)
  assert.equal(walls.filter((s) => s.art).length, 1)
  assert.equal(a.goal, null)
  // Not on anything that is no wall, nor far away.
  assert.match(carryOut(w, a, 'across', [[1, 2], wide])!, /그릴 수 없습니다/)
  assert.match(carryOut(w, a, 'across', [[], wide])!, /그릴 수 없습니다/)
  Object.assign(a, { x: -47, z: -70 })
  assert.match(carryOut(w, a, 'across', [all, wide])!, /그릴 수 없습니다/)
})

test('what is within reach is known, and what somebody paints on the easel of another is still theirs', () => {
  const { w, a, run, build, paints, seen } = room()
  const b = Object.assign(w.addPlayer('v-sol', '솔', LOOK), { x: -49, z: -49, y: w.groundY(-49, -49), dir: 0 })
  paints(b)
  const easel = build(a, 'easel', -48, -48)
  const flag = build(a, 'banner', -52, -52, 'flowerBlue')
  assert.deepEqual(spots(w, b).map((q) => q.key), ['easel'])
  assert.deepEqual(spots(w, a).map((q) => q.key), ['easel', 'banner'])
  b.gear.back = { id: 'cape', n: 1, make: { parts: ['hideDeer', 'fiber'], q: 1, by: '솔' } }
  assert.deepEqual(spots(w, b).map((q) => [q.key, q.on]), [['easel', 's'], ['cape', 'w']])
  const { id } = bring(w, b, sign(3), '솔잎')
  assert.match(carryOut(w, b, 'paint', ['s', flag.id, id])!, /돌이가 지은/)
  assert.equal(carryOut(w, b, 'paint', ['s', easel.id, id]), null)
  assert.ok(run(6, () => !!easel.art))
  // The one whose easel it is may use it again at any time, and so may the painter until the picture has been taken along.
  assert.equal(spots(w, b)[0].art, id)
  const had = b.skills.sneak
  seen.length = 0
  assert.equal(carryOut(w, b, 'takeDown', [easel.id]), null)
  run(0.5)
  assert.ok(b.bag.some((s) => s?.make?.art === id))
  assert.equal(b.skills.sneak, had, 'as if it had been stolen')
  assert.ok(!seen.some((e) => e.t === 'news' && /훔|가져갔/.test(e.text)))
  // Nothing comes along with an order that has no place in it.
  carryOut(w, b, 'use', [{ t: 'struct', id: easel.id, art: id, rest: 'all of them' } as never])
  assert.deepEqual(b.goal, { t: 'struct', id: easel.id })
})

test('an island keeps its pictures, lets go of those that are nowhere, and has room for so many', () => {
  const { w, a, run, build, paints } = room()
  paints(a, 40)
  const s = build(a, 'banner', -48, -48, 'flowerBlue')
  const kept = bring(w, a, sign(1), '남는 것')
  carryOut(w, a, 'paint', ['s', s.id, kept.id])
  assert.ok(run(6, () => !!s.art))
  const loose = bring(w, a, sign(2), '안 그린 것')
  sweep(w)
  assert.ok(w.pictures.has(loose.id), 'just handed over')
  w.now += 200
  sweep(w)
  assert.ok(!w.pictures.has(loose.id) && w.pictures.has(kept.id))
  w.give(a, asItem({ id: kept.id, title: '남는 것', by: '돌이', q: 2, no: 2 }), true)
  const d = JSON.parse(JSON.stringify(w.save()))
  const v = World.load(d)
  assert.equal(v.structs.get(s.id)!.art!.id, kept.id)
  assert.equal(v.pictures.get(kept.id)!.data, w.pictures.get(kept.id)!.data)
  assert.ok(v.players[0].bag.some((q) => q?.make?.art === kept.id))
  // An island from before there were pictures, and one whose pictures are gone.
  const { pictures, ...old } = d
  assert.ok(pictures.length)
  const u = World.load(old)
  assert.equal(u.structs.get(s.id)!.art, undefined)
  assert.ok(!u.players[0].bag.some((q) => q?.id === 'painting'))
  // No more than so many from one person.
  for (let i = 0; i < EACH + 3; i++) {
    const { no } = bring(w, a, shape(32, 32, [RED, 0x100000 + i * 997], (x, y) => 1 + ((x + y) & 1)), `${i}`)
    if (i < EACH - 1) assert.equal(no, null, `${i}: ${no}`)
    else assert.match(no!, /40가지/)
  }
  assert.ok(w.pictures.size <= ALL)
})

// ----------------------------------------------------------------- what people make of them

/** Drawings of which this person loves the first and does not care for the second. */
const two = (w: World, p: Player, q: Player) => {
  let love = ''
  let cold = ''
  const pals = [[RED, GOLD], [BLUE, 0xa9c8f0], [DARK, RED], [0xf7f3e8, 0xe8c46a], [0x3f8a45, 0x6b4226], [0xf39ac0, 0x7b3fae], [0x8a8a90, DARK], [0xff2a8a, 0x20e0ff]]
  for (let k = 0; k < 60 && (!love || !cold); k++) {
    const s = k % 2 ? sign(k, pals[k % pals.length]) : shape(64, 64, pals[k % pals.length], (x, y) => 1 + (((x * (k + 3)) >> 5) ^ (y >> (k % 4))) % 2)
    const { id, no } = bring(w, p, s, `그림 ${k}`)
    if (no) break
    const o = opinion(q, id)!
    if (o.how === 'love') love ||= id
    else if (o.how === 'cold') cold ||= id
  }
  assert.ok(love && cold, `${q.name}: nothing found`)
  return { love, cold }
}
const village = () => {
  const r = room(20, 40)
  const at = r.w.village!
  assert.ok(at, 'no village')
  r.w.days = 9.5 / 24
  const by = (id: string) => r.w.players.find((q) => q.id === id)!
  return { ...r, at, by }
}

test('everybody has a taste, says it in words of their own and stays by it', () => {
  const { w, a, by } = village()
  assert.ok(SETTLERS.every((s) => by(s.id)), 'somebody is missing')
  const lines = new Set<string>()
  for (const s of SETTLERS) {
    const q = by(s.id)
    const { love, cold } = two(w, a, q)
    const [x, y] = [opinion(q, love)!, opinion(q, cold)!]
    assert.ok(x.score > y.score)
    assert.deepEqual(opinion(q, love), x)
    lines.add(x.line).add(y.line)
    assert.ok(!/[{}]/.test(x.line + y.line))
  }
  assert.equal(lines.size, SETTLERS.length * 2)
  assert.equal(mainHue(moodOf(shape(64, 64, [0xf7f3e8, BLUE], (x) => (x < 48 ? 1 : 2)))), 'blue')
})

test('showing a drawing wins the heart of whoever loves it, once', () => {
  const { w, a, by } = village()
  const q = by('s-saebyeok')
  Object.assign(a, { x: q.x + 1, z: q.z })
  const { love, cold } = two(w, a, q)
  assert.ok(choices(w, a, q).some((c) => c.id === 'show'))
  assert.equal(carryOut(w, a, 'show', [q.id, cold]), opinion(q, cold)!.line)
  const f = q.mind!.feel[a.id] ?? 0
  const said = carryOut(w, a, 'show', [q.id, love])!
  assert.ok(said.startsWith(opinion(q, love)!.line) && said.length > opinion(q, love)!.line.length)
  const g = q.mind!.feel[a.id]
  assert.ok(g >= f + 3)
  carryOut(w, a, 'show', [q.id, love])
  assert.equal(q.mind!.feel[a.id], g)
  // She would like to see it on every flag of the village.
  const c = choices(w, a, q).find((o) => o.id === 'flag')
  assert.ok(c)
  carryOut(w, a, 'choose', [q.id, 'flag'])
  const flags = [...w.structs.values()].filter((s) => s.piece === 'banner' && s.own === 'village')
  assert.ok(flags.length > 2 && flags.every((s) => s.art?.id === love))
  assert.ok(w.tales.some((t) => t.text.startsWith('마을 깃발에')))
  assert.ok(!choices(w, a, q).some((o) => o.id === 'flag'))
})

test('a painting somebody loves is worth more to them, and goes up on their wall', () => {
  const { w, a, by, run, at } = village()
  const q = by('s-noeul')
  Object.assign(a, { x: q.x + 1, z: q.z })
  const { love, cold } = two(w, a, q)
  const art = (id: string, no = 1): Stack => asItem({ id, title: '새벽 바다', by: '돌이', q: 1, no })
  assert.ok(adores(q, art(love)) && !adores(q, art(cold)))
  assert.ok(bid(a, q, art(love), 1) > bid(a, q, art(cold), 1) * 8)
  assert.ok(worth(art(love)) > worth(art(love, 4)), 'copies are worth less')
  a.bag = a.bag.map(() => null)
  a.bag[0] = art(love)
  assert.equal(deal(w, a, q, [[0, 1]], []), null)
  assert.equal(q.mind!.hang?.make?.art, love)
  // Home, a nail, and there it hangs, where one can see it from outside.
  Object.assign(a, { x: at[0], z: at[1] + 3 })
  const up = () => [...w.hangs.values()].find((s) => s.by === q.id)
  assert.ok(run(90, () => !!up()), 'never hung it up')
  const s = up()!
  assert.deepEqual([s.piece, s.own, s.art!.id, s.art!.title], ['frame', 'village', love, '새벽 바다'])
  const bed = bedOf(w, q)!
  assert.ok(Math.hypot(s.x - bed.x, s.z - bed.z) < 9)
  assert.ok(!w.roofs.has(`${s.tx},${s.tz}`), 'hangs inside')
  assert.ok(w.tales.some((t) => t.text.includes('집에 걸었다')))
  // It is theirs now. Whoever takes it takes it from them.
  Object.assign(a, { x: before(s)[0], z: before(s)[1] })
  assert.match(carryOut(w, a, 'paint', ['s', s.id, null])!, /남의/)
  assert.equal(carryOut(w, a, 'takeDown', [s.id]), null)
  assert.ok(!s.art && a.bag.some((b) => b?.make?.art === love))
  // Off a stall they buy only what they like.
  const stall = { box: [art(cold), null, null, null] } as unknown as Struct
  q.mind!.hang = null
  w.give(q, S('coin', 200), true)
  assert.equal(customer(w, q, stall), null)
  stall.box![1] = art(love)
  assert.ok(customer(w, q, stall)!.coins >= Math.round(worth(art(love))))
})

test('people walk up to a picture out in the open, say what they think and leave shells', () => {
  const { w, a, run, build, paints, at, seen, by } = village()
  const q = by('s-bomi')
  // Only she is up and about.
  w.players = [a, q]
  Object.assign(a, { x: at[0] + 1, z: at[1] + 4 })
  const { love } = two(w, a, q)
  paints(a)
  const s = build(a, 'easel', at[0] + 1, at[1] + 5.5)
  carryOut(w, a, 'paint', ['s', s.id, love])
  assert.ok(run(6, () => !!s.art))
  Object.assign(a, { x: at[0] + 20, z: at[1] + 20 })
  const had = w.count(q, 'coin')
  let n = 0
  assert.ok(run(240, () => {
    // It would happen by itself, only later.
    if (n++ % 20 === 0 && !q.path && !q.goal && q.act.k === 'idle') q.mind!.wait = 0
    return seen.some((e) => e.t === 'admired')
  }), 'never came')
  const e = seen.find((o) => o.t === 'admired')!
  assert.ok(e.t === 'admired' && e.how === 'love' && e.n > 2 && e.by === 'me')
  assert.ok(seen.some((o) => o.t === 'speak' && o.who === q.id && o.text === opinion(q, love)!.line))
  assert.equal(w.count(q, 'coin'), had - e.n)
  const pile = [...w.piles.values()].find((p) => p.owner === 'me')!
  assert.deepEqual([pile.items[0].id, pile.items[0].n], ['coin', e.n])
  const [x, z] = before(s)
  assert.ok(Math.hypot(q.x - x, q.z - z) < 1.5)
  // Once is enough.
  q.mind!.gaze = null
  for (let k = 0; k < 300; k++) admire(w, q)
  assert.equal(q.mind!.gaze, null)
})

test('whoever paints on the walls of the village had better paint well', () => {
  const { w, a, paints, by, at } = village()
  const q = by('s-bomi')
  const { love, cold } = two(w, a, q)
  paints(a)
  w.give(a, S('stone', 8), true)
  // The back of the house where she sleeps.
  const bed = bedOf(w, q)!
  const [x, z] = [bed.x, at[1] - 8.2]
  assert.match(w.place(a, 'frame', x, z, 0, 'oak') ?? '', /너무 멉니다|남의 벽/)
  Object.assign(a, { x, z: z - 1.4 })
  assert.match(w.place(a, 'frame', x, z, 0, 'oak')!, /남의 벽/)
  assert.equal(w.place(a, 'mural', x, z, 0, 'stone'), null)
  const s = [...w.hangs.values()][0]
  for (const o of w.players) if (o !== a) Object.assign(o, { x: at[0], z: at[1] + 6, dir: 0 })
  Object.assign(q, { x: x + 1, z: z - 5, dir: 0, act: { k: 'idle' }, path: null, goal: null })
  // She sees it and does not like it.
  const others = w.players.filter((o) => o !== a && o !== q)
  w.players = [a, q]
  s.art = { id: cold, title: 'x', by: '돌이', q: 1, no: 1 }
  daubed(w, a, s)
  assert.ok(a.deeds.bounty > 0, 'nobody minded')
  a.deeds.bounty = 0
  s.art = { ...s.art, id: love }
  daubed(w, a, s)
  assert.equal(a.deeds.bounty, 0)
  assert.ok(w.events.some((e) => e.t === 'speak' && e.text === opinion(q, love)!.line))
  // In the morning it is up to whoever lives there. Without anybody else she is the only one.
  scrub(w)
  assert.deepEqual([w.structs.get(s.id)?.own, s.by], ['village', q.id])
  s.own = undefined
  s.art = { ...s.art, id: cold }
  scrub(w)
  assert.ok(!w.structs.has(s.id))
  w.players.push(...others)
})
