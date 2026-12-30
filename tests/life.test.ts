import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, aimAt, type Ev, type Player } from '../src/sim/world.ts'
import { SETTLERS } from '../src/sim/people.ts'
import { accord, betray, deft, feel, loot, pinch, repute, surrender, warm, watchers } from '../src/sim/law.ts'
import { ask, bid, deal, weigh } from '../src/sim/trade.ts'
import { choices, choose, greet } from '../src/sim/talk.ts'
import type { ItemId, Stack } from '../src/sim/data.ts'

const LOOK = { skin: 0, hair: 0, hairColor: 0, build: 0 }
/** An island at a given hour with one more person on it, standing where asked. */
const isle = (hour = 10, x = 12, z = 32, wild = false) => {
  const w = new World(7)
  if (!wild) w.animals = []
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
  const got = (t: Ev['t']) => seen.some((e) => e.t === t)
  return { w, p, run, who, seen, got }
}
/** Puts somebody somewhere, with nothing on their mind. */
const put = (w: World, q: Player, x: number, z: number, dir = 0) => {
  w.halt(q)
  q.act = { k: 'idle' }
  Object.assign(q, { x, z, y: w.groundY(x, z), dir })
  if (q.mind) Object.assign(q.mind, { foe: null, flee: null, hunt: null, held: null, wait: 99 })
}
const S = (id: ItemId, n = 1): Stack => ({ id, n })
const slot = (p: Player, id: ItemId) => p.bag.findIndex((s) => s?.id === id)

test('the village has a day of its own: people sleep in beds, work by day and gather at dusk', () => {
  const { w, run } = isle(6.2, 60, 60)
  const folk = () => w.players.filter((p) => p.band === 'settler')
  assert.equal(folk().length, SETTLERS.length)
  const did = new Map<string, Set<string>>(folk().map((p) => [p.id, new Set()]))
  const look = () => {
    for (const p of folk()) did.get(p.id)!.add(p.act.k === 'toil' ? `toil:${p.act.what}` : p.act.k)
    return w.hour > 23.3
  }
  assert.ok(run(1000, look))
  const all = [...did.values()].reduce((s, d) => new Set([...s, ...d]), new Set<string>())
  for (const k of ['toil:forge', 'toil:stir', 'toil:sew', 'toil:hoe', 'fish', 'sit', 'sleep', 'work']) assert.ok(all.has(k), `someone does ${k}`)
  for (const [id, d] of did) assert.ok(d.has('sleep'), `${id} goes to bed`)
  assert.ok(folk().every((p) => Math.hypot(p.x - w.village![0], p.z - w.village![1]) < 40), 'nobody is lost')
})

test('things have a price that depends on who asks, what for, and how many there are', () => {
  const { w, p, who } = isle()
  const smith = who('s-mujin')
  const cook = who('s-bomi')
  assert.ok(ask(p, smith, S('iron'), 1) > bid(p, smith, S('iron'), 1), 'nobody buys dear to sell cheap')
  assert.ok(bid(p, smith, S('iron'), 1) > bid(p, cook, S('iron'), 1), 'a smith gives more for iron than a cook')
  assert.ok(bid(p, smith, S('iron'), 40) < bid(p, smith, S('iron'), 1) * 30, 'the fortieth is worth less than the first')
  const before = ask(p, smith, S('iron'), 1)
  warm(w, smith, p, 80)
  assert.ok(ask(p, smith, S('iron'), 1) < before, 'a friend asks less')

  p.bag[0] = S('coin', 200)
  const iron = slot(smith, 'iron')
  assert.ok(iron >= 0)
  assert.ok(deal(w, p, smith, [], [[iron, 1]]), 'nothing for nothing')
  const need = Math.ceil(weigh(p, smith, [], [[iron, 1]]).take)
  assert.equal(deal(w, p, smith, [[0, need]], [[iron, 1]]), null)
  assert.equal(w.count(p, 'iron'), 1)
  assert.equal(w.count(p, 'coin'), 200 - need)
})

test('a present warms the heart, most of all the right one', () => {
  const { w, p, who } = isle()
  const cook = who('s-bomi')
  p.bag[0] = S('stone', 20)
  p.bag[1] = S('coin', 20)
  assert.equal(deal(w, p, cook, [[1, 20]], []), null)
  const f = feel(cook, p)
  assert.ok(f > 3, `${f}`)
  assert.ok(p.deeds.karma > 0)
  assert.ok(greet(w, p, cook).length > 0)
})

test('who takes what belongs to others is only a thief if somebody saw it', () => {
  const chest = (w: World) => [...w.structs.values()].find((s) => s.own === 'village' && s.piece === 'chest' && Math.hypot(s.x - 7, s.z - 24.7) < 1)!
  {
    const { w, p } = isle(23, 7, 26)
    for (const q of w.players) if (q.mind) put(w, q, -60, -60)
    loot(w, p, chest(w), chest(w).box!.findIndex(Boolean))
    assert.ok(p.bag.some(Boolean))
    assert.equal(p.deeds.bounty, 0, 'nobody saw it')
  }
  let caught = 0
  for (let k = 0; k < 12; k++) {
    const { w, p, who, got, run } = isle(12, 7, 26)
    w.rng()
    for (let i = 0; i < k; i++) w.rng()
    for (const q of w.players) if (q.mind) put(w, q, -60, -60)
    put(w, who('s-mujin'), 7, 27.5, Math.PI)
    assert.equal(watchers(w, p).length, 1)
    loot(w, p, chest(w), chest(w).box!.findIndex(Boolean))
    run(0.1)
    if (p.deeds.bounty > 0) caught++
    assert.equal(p.deeds.bounty > 0, got('crime'))
  }
  assert.ok(caught >= 7, `${caught} of 12`)
})

test('pockets are easier to pick from behind, and easiest while their owner sleeps', () => {
  const { w, p, who } = isle(12, 0, 30)
  const cook = who('s-bomi')
  put(w, cook, 0, 31, Math.PI)
  const i = slot(cook, 'bread')
  const face = deft(p, cook, i)
  cook.dir = 0
  const back = deft(p, cook, i)
  cook.act = { k: 'sleep', t: 0, len: 9 }
  const asleep = deft(p, cook, i)
  assert.ok(face < back && back < asleep, `${face} ${back} ${asleep}`)
  let got = 0
  for (let k = 0; k < 20; k++) {
    const j = cook.bag.findIndex(Boolean)
    cook.act = { k: 'sleep', t: 0, len: 9 }
    p.act = { k: 'idle' }
    if (pinch(w, p, cook, j) === 'got') got++
  }
  assert.ok(got > 8 && p.skills.sneak > 0)
  assert.ok(p.bag.some(Boolean))
})

test('a guard comes to have a word, and one can pay, sit it out, or run', () => {
  const caught = () => {
    const all = isle(11, 12, 34)
    all.p.deeds.bounty = 40
    assert.ok(all.run(40, () => all.seen.some((e) => e.t === 'talk' && !!e.arrest)), 'the guard comes')
    const g = all.who(all.p.talking!)
    assert.equal(g.mind!.job, 'guard')
    return { ...all, g }
  }
  {
    const { w, p, g } = caught()
    p.bag[0] = S('coin', 60)
    assert.deepEqual(choices(w, p, g, true).map((c) => c.id), ['pay', 'jail', 'resist'])
    choose(w, p, g, 'pay')
    assert.equal(p.deeds.bounty, 0)
    assert.equal(w.count(p, 'coin'), 20)
  }
  {
    const { w, p, g, run } = caught()
    const day = w.day
    choose(w, p, g, 'jail')
    run(4)
    assert.equal(p.deeds.bounty, 0)
    assert.equal(w.day, day + 1)
    assert.equal(p.deeds.caught, 1)
  }
  {
    const { p, g, run, w } = caught()
    w.steer(p, 1, 0)
    assert.ok(run(12, () => g.mind!.foe === p.id), 'running away makes it worse')
    assert.ok(p.deeds.bounty > 40)
  }
})

test('a killing seen by others is not forgotten, and nobody stays dead', () => {
  const { w, p, who, run } = isle(12, -1, 34)
  const tailor = who('s-saebyeok')
  for (const q of w.players) if (q.mind) put(w, q, -60, -60)
  put(w, tailor, -1, 35.2, Math.PI)
  put(w, who('s-bomi'), 2, 34, -1.57)
  p.gear.hand = { id: 'sword', n: 1, make: { parts: ['iron', 'oak', 'hideWolf'], q: 3, by: '' } }
  tailor.hp = 5
  w.use(p, aimAt(tailor))
  assert.ok(run(30, () => tailor.dead > 0))
  assert.ok(p.deeds.bounty >= 160, `${p.deeds.bounty}`)
  assert.equal(p.deeds.blood, 1)
  assert.equal(repute(p), '쫓기는 자')
  assert.ok(feel(who('s-bomi'), p) < -30)
  assert.ok(w.tales.some((t) => t.text.includes('새벽')))
  run(12)
  assert.ok(!w.players.includes(tailor))
  // Whoever is killed in the meantime would wake on the very beach.
  Object.assign(p, { x: 80, z: -60, hp: 9999, max: 9999 })
  w.halt(p)
  w.days += 0.5
  assert.ok(run(36 * 13, () => !!who('s-saebyeok')), 'back from the sea within a day')
  assert.ok(feel(who('s-saebyeok'), p) < -30, 'and remembers')
})

test('raiders can be bought, joined and betrayed', () => {
  const { w, p, run, who } = isle(12, 75, 20)
  const near = () => w.players.filter((q) => q.band === 'raider' && q.mind!.foe === p.id).length
  assert.ok(run(12, () => near() > 0), 'they come at a stranger')
  p.hp = p.max = 9999
  p.bag[0] = S('iron', 6)
  w.putDown(p, 0)
  run(0.2)
  assert.equal(near(), 0, 'thrown goods buy a truce')
  assert.ok(accord(w, p))
  p.bag[1] = S('coin', 90)
  const chief = who('r-mugyeom')
  assert.ok(choices(w, p, chief).some((c) => c.id === 'pact' && !c.off))
  choose(w, p, chief, 'pact')
  w.days += 3
  assert.ok(accord(w, p), 'one of them now')
  assert.equal(repute(p), '약탈자 한패')
  run(6)
  assert.equal(near(), 0)
  betray(w, p, 30)
  assert.ok(!accord(w, p) && near() > 0)
})

test('hands up: a beaten player loses the best of the bag and keeps their life', () => {
  const { w, p, run } = isle(12, 75, 20)
  p.bag[0] = S('iron', 6)
  p.bag[1] = S('branch', 6)
  assert.ok(run(12, () => w.players.some((q) => q.mind?.foe === p.id)))
  p.hp = p.max = 9999
  assert.ok(surrender(w, p))
  assert.equal(w.count(p, 'iron'), 0)
  assert.ok(p.deeds.truce > w.days)
  assert.ok(!w.players.some((q) => q.mind?.foe === p.id))
})

test('a duel ends before anyone comes to harm', () => {
  for (const strong of [true, false]) {
    const { w, p, who, run, seen } = isle(12, 14, 40)
    const g = who('s-hangyeol')
    put(w, g, 14, 42)
    p.gear.hand = { id: 'sword', n: 1, make: { parts: ['iron', 'oak', 'hideWolf'], q: 3, by: '' } }
    if (strong) p.max = 2000
    choose(w, p, g, 'duel')
    w.use(p, aimAt(g))
    assert.ok(run(90, () => seen.some((e) => e.t === 'duel' && !e.on)), 'it comes to an end')
    assert.ok(p.hp > 0 && g.hp > 0 && !p.dead && !g.dead)
    assert.equal(p.deeds.bounty, 0, 'nobody calls it a crime')
    assert.equal(p.duel, null)
    if (strong) assert.ok(feel(g, p) > 4 && p.deeds.fame > 1)
  }
})

test('friends come along, help in a fight and go home the next day', () => {
  const { w, p, who, run } = isle(9, 12, 38, true)
  const sol = who('s-sol')
  put(w, sol, 12, 39)
  sol.mind!.wait = 0
  assert.ok(choices(w, p, sol).find((c) => c.id === 'with')!.off, 'not with a stranger')
  warm(w, sol, p, 45)
  assert.ok(!choices(w, p, sol).find((c) => c.id === 'with')!.off)
  choose(w, p, sol, 'with')
  w.goTo(p, 16, 56)
  run(9)
  assert.ok(Math.hypot(sol.x - p.x, sol.z - p.z) < 7, 'keeps up')
  const boar = w.animals.find((a) => a.sp === 'boar')!
  Object.assign(boar, { x: p.x + 3, z: p.z + 1 })
  p.hp = p.max = 999
  w.use(p, aimAt(boar))
  assert.ok(run(8, () => sol.mind!.foe === boar.id), 'their fight is one’s own')
  w.days += 1.1
  w.halt(p)
  p.heat = 0
  assert.ok(run(20, () => sol.mind!.with === null))
})
