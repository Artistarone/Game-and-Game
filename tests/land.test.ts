import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, type Ev } from '../src/sim/world.ts'
import { makeAnimal } from '../src/sim/animals.ts'
import { castLine, grown, pull } from '../src/sim/field.ts'
import { feel } from '../src/sim/law.ts'
import { choices, choose, hear, mime } from '../src/sim/talk.ts'
import { startRaid } from '../src/sim/village.ts'
import { CROPS, type ItemId, type Stack } from '../src/sim/data.ts'

const LOOK = { skin: 0, hair: 0, hairColor: 0, build: 0 }
const S = (id: ItemId, n = 1): Stack => ({ id, n })
const isle = (hour = 10, x = 24, z = 44) => {
  const w = new World(7)
  w.animals = []
  w.days = hour / 24
  const p = w.addPlayer('me', '시험', LOOK)
  Object.assign(p, { x, z, y: w.groundY(x, z), dir: 0 })
  const seen: Ev[] = []
  const run = (t: number, until?: () => boolean, dt = 1 / 20) => {
    for (let k = 0; k < t; k += dt) {
      w.tick(dt)
      seen.push(...w.events.splice(0))
      if (until?.()) return true
    }
    return until ? until() : true
  }
  const who = (id: string) => w.players.find((q) => q.id === id)!
  return { w, p, run, seen, who }
}

test('what is sown grows, and is reaped when it is ripe', () => {
  const { w, p, run } = isle(8)
  w.clearGround(24, 44, 8)
  const a = w.raise('plot', 25, 45, 'branch', 0)
  const b = w.raise('plot', 27, 45, 'branch', 0)
  p.bag[0] = S('barley', 3)
  p.sow = 'barley'
  w.use(p, { t: 'struct', id: a.id })
  assert.ok(run(15, () => !!a.crop && !!b.crop), 'one press sows the whole field')
  assert.equal(w.count(p, 'barley'), 1)
  assert.ok(grown(w, a) < 0.1)
  w.days += CROPS.barley!.days * 1.2
  assert.equal(grown(w, a), 1)
  p.bag[0] = null
  w.use(p, { t: 'struct', id: a.id })
  assert.ok(run(15, () => !a.crop && !b.crop))
  assert.ok(w.count(p, 'barley') >= 4)
  assert.ok(p.skills.farm > 2)
})

test('an open field feeds the deer, a fenced one does not', () => {
  const field = (fenced: boolean) => {
    const { w, run } = isle(8, -90, -90)
    w.clearGround(24, 46, 12)
    const s = w.raise('plot', 25, 47, 'branch', 0)
    s.crop = { id: 'barley', from: w.days - 1, ripe: w.days + 0.05 }
    if (fenced) for (const [x, z, r] of [[25, 46, 0], [25, 48, 0], [24, 47, 1], [26, 47, 1]]) w.raise('fence', x, z, 'oak', r)
    const deer = makeAnimal(w, 'deer', 33, 46)
    deer.hunger = 0.9
    w.animals.push(deer)
    run(60, () => !s.crop)
    return !s.crop
  }
  assert.ok(field(false), 'eaten')
  assert.ok(!field(true), 'safe behind a fence')
})

test('fish come to whoever waits and pulls in time', () => {
  const { w, p, run, seen } = isle(8)
  p.gear.hand = { id: 'rod', n: 1, make: { parts: ['birch', 'fiber'], q: 1, by: '' } }
  // To the shore of the lake.
  let at: [number, number] | null = null
  for (let x = -20; x < 20 && !at; x += 0.5) for (let z = -20; z < 20; z += 0.5) if (w.terrain.canStand(x, z) && w.wet(x, z) < 0.1 && w.terrain.h(x + 4, z) < -0.6) at ??= [x, z]
  assert.ok(at)
  Object.assign(p, { x: at[0], z: at[1] })
  assert.ok(castLine(w, p, at[0] + 30, at[1]), 'too far')
  assert.equal(castLine(w, p, at[0] + 4, at[1]), null)
  assert.ok(!pull(w, p), 'too early')
  let n = 0
  for (let k = 0; k < 6; k++) {
    const had = seen.length
    assert.ok(run(20, () => seen.slice(had).some((e) => e.t === 'bite' && e.by === 'me')), 'something bites')
    if (pull(w, p)) n++
  }
  assert.equal(n, 6)
  assert.ok(p.bag.some((s) => s && ['carp', 'sweetfish', 'bream', 'squid', 'fiber', 'branch', 'pearl', 'moonfish'].includes(s.id)))
  assert.ok(run(24, () => seen.some((e) => e.t === 'slip' && e.by === 'me')), 'and gets away from whoever sleeps')
})

test('a favour done is paid for and remembered', () => {
  const { w, p, who } = isle(10, 0, 30)
  const q = who('s-bomi')
  q.mind!.ask = { t: 'bring', id: 'mushroom', n: 4, got: 0, pay: 20, by: null, until: 0 }
  assert.ok(choices(w, p, q).some((c) => c.id === 'ask'))
  assert.match(choose(w, p, q, 'ask').say!, /버섯/)
  choose(w, p, q, 'promise')
  assert.ok(choices(w, p, q).find((c) => c.id === 'give')!.off)
  p.bag[0] = S('mushroom', 5)
  choose(w, p, q, 'give')
  assert.equal(w.count(p, 'mushroom'), 1)
  assert.equal(w.count(p, 'coin'), 20)
  assert.ok(feel(q, p) > 8)
  assert.equal(q.mind!.ask, null)
})

test('what lies on a stall is bought while its owner is away', () => {
  const { w, run, seen } = isle(9, 90, -60)
  w.clearGround(20, 36, 3)
  const s = w.raise('stall', 20.6, 36.4, 'flowerRed', 0)
  s.box = [S('bread', 6), S('meat', 10), S('bandage', 6), ...Array<null>(13).fill(null)]
  assert.ok(run(36 * 9, () => seen.filter((e) => e.t === 'sold').length > 1), 'people come to buy')
  assert.ok(s.box.some((q) => q?.id === 'coin' && q.n > 2))
})

test('raiders come down on the village at night, and go home again', () => {
  const { w, run, seen } = isle(22, 100, -80)
  assert.ok(startRaid(w))
  assert.ok(run(120, () => seen.some((e) => e.t === 'bell')), 'the bell rings')
  assert.ok(run(300, () => w.raid === null), 'it ends')
  assert.ok(w.tales.some((t) => t.text.includes('약탈자')))
  run(120)
  for (const q of w.players) if (q.band === 'raider') assert.ok(q.mind!.base === undefined && Math.hypot(q.mind!.home[0] - w.camp![0], q.mind!.home[1] - w.camp![1]) < 40, `${q.name} knows the way home`)
})

test('words and gestures are understood', () => {
  const { w, p, who, run, seen } = isle(10, 0, 30)
  const q = who('s-bomi')
  Object.assign(q, { x: 1.5, z: 31 })
  w.halt(q)
  assert.ok(hear(w, p, '안녕하세요'))
  run(0.1)
  assert.ok(seen.some((e) => e.t === 'speak' && e.who === q.id))
  mime(w, p, 'dance')
  assert.equal(p.act.k, 'mime')
  w.steer(p, 1, 0)
  assert.equal(p.act.k, 'idle')
})

test('an island with all of this on it can be put away and taken out again', () => {
  const { w, p, who, run } = isle(9)
  run(5)
  w.clearGround(24, 44, 5)
  const plot = w.raise('plot', 25, 45, 'branch', 0)
  plot.crop = { id: 'pumpkin', from: w.days, ripe: w.days + 2 }
  const sign = w.raise('sign', 22.5, 44.5, 'oak', 0)
  sign.text = '여기 내 땅'
  p.deeds.bounty = 33
  who('s-bomi').mind!.feel.me = 44
  w.tell('무슨 일이 있었다.')
  const v = World.load(JSON.parse(JSON.stringify(w.save())))
  assert.deepEqual(v.village, w.village)
  assert.equal(v.structs.get(plot.id)!.crop!.id, 'pumpkin')
  assert.equal(v.structs.get(sign.id)!.text, '여기 내 땅')
  const me = v.players.find((q) => q.id === 'me')!
  assert.equal(me.deeds.bounty, 33)
  assert.equal(v.players.find((q) => q.id === 's-bomi')!.mind!.feel.me, 44)
  assert.equal(v.players.length + v.resting.length, w.players.length + w.resting.length)
  assert.ok(v.tales.some((t) => t.text === '무슨 일이 있었다.'))
  for (let k = 0; k < 200; k++) v.tick(0.05)
})
