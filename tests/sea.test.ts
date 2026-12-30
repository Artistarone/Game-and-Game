import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aimAt, World, type Player } from '../src/sim/world.ts'
import { makeAnimal } from '../src/sim/animals.ts'
import { maxHp } from '../src/sim/fight.ts'
import { berth, CAMP, TREASURES } from '../src/sim/abroad.ts'
import { PIERS, QUAY, RED_SHORE, SNOW_SHORE, WHALER } from '../src/sim/lands.ts'
import { CARAVAN, HARBOUR, WHALERS } from '../src/sim/people.ts'
import { board, chart, launch, type Boat } from '../src/sim/sea.ts'
import { choices, choose } from '../src/sim/talk.ts'
import { startle, trusts, whaleOf, WHALE } from '../src/sim/whale.ts'
import type { ItemId, Stack } from '../src/sim/data.ts'
import type { LandId } from '../src/sim/land.ts'

const FACE = { skin: 0, hair: 0, hairColor: 0, build: 0 }
const made = (id: ItemId, parts: ItemId[], q = 1): Stack => ({ id, n: 1, make: { parts, q, by: '시험' } })
/** A world at ten in the morning of the second day with somebody standing on an island. */
function on(land: LandId, x: number, z: number): { w: World; p: Player } {
  const w = new World(7)
  w.days = 1.42
  const p = w.addPlayer('me', '시험', FACE)
  const l = w.terrain.land(land)
  Object.assign(p, { x: l.ox + x, z: l.oz + z })
  w.arriveAt(p.x, p.z)
  p.y = w.groundY(p.x, p.z)
  return { w, p }
}
const run = (w: World, s: number, each?: () => boolean | void) => {
  for (let i = 0; i < s * 20; i++) {
    w.tick(1 / 20)
    if (each?.()) return i / 20
  }
  return s
}
const who = (w: World, id: string) => w.players.find((q) => q.id === id)!
/** Puts a boat into the closest water. */
function afloat(w: World, p: Player, kind: 'raft' | 'sail'): Boat {
  for (let r = 3; r < 40; r++) for (let a = 0; a < 6.28; a += 0.2) {
    const [x, z] = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]
    for (const q of [0, 1]) if (w.canPlace(kind, x, z, q).ok) return launch(w, kind, x, z, q, 'oak', p.id, [{ id: 'oak', n: 4 }])
  }
  throw new Error('no water')
}

test('a raft made on the beach carries one across to the red island', () => {
  const { w, p } = on('home', 104, 38)
  w.give(p, { id: 'oak', n: 20 })
  w.give(p, { id: 'fiber', n: 20 })
  let at: [number, number] | null = null
  for (let r = 3; r < 16 && !at; r++) for (let a = 0; a < 6.28 && !at; a += 0.2) if (w.canPlace('raft', p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 0).ok) at = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]
  assert.ok(at, 'there is water for it close by')
  assert.equal(w.place(p, 'raft', at[0], at[1], 0, 'oak'), null)
  const b = [...w.boats.values()].find((q) => q.kind === 'raft')!
  w.use(p, { t: 'boat', id: b.id })
  run(w, 20, () => p.aboard === b.id)
  assert.equal(p.aboard, b.id)
  assert.equal(p.helm, 'raft')
  const l = w.terrain.land('red')
  assert.equal(l.ready, false, 'nobody has been there yet')
  const [x, z] = [l.ox + RED_SHORE.x, l.oz + RED_SHORE.z]
  w.goTo(p, x, z)
  const s = run(w, 130, () => {
    p.hp = 100
    return p.aboard === null && Math.hypot(p.x - x, p.z - z) < 2
  })
  assert.ok(s < 125, `took ${s} s`)
  assert.ok(w.terrain.at(p.x, p.z) === l && w.players.some((q) => q.id === 'n-sara'), 'and there are people there')
  assert.ok(p.saw.red?.some(Boolean), 'the map remembers its coast')
})
test('swimming takes breath, and a shark takes more', () => {
  const { w, p } = on('home', 100, 40)
  const b = afloat(w, p, 'raft')
  Object.assign(p, { x: b.x + 4, z: b.z + 4 })
  w.boats.delete(b.id)
  w.tick(0.05)
  assert.equal(p.swim, true)
  assert.match(w.cast(p, 'q', p.x, p.z) ?? '', /헤엄/)
  const was = p.breath
  run(w, 6)
  assert.ok(p.breath < was - 5)
  p.breath = 0
  run(w, 5)
  assert.ok(p.hp < 100, 'without breath it hurts')
  p.breath = 50
  p.hp = 100
  const s = makeAnimal(w, 'shark', p.x + 12, p.z + 12)
  if (w.terrain.deep(s.x, s.z)) {
    w.animals.push(s)
    run(w, 25, () => p.hp < 100)
    assert.ok(p.hp < 100)
  }
})
test('whoever drowns wakes on the shore of the island they were close to', () => {
  const { w, p } = on('snow', SNOW_SHORE.x, SNOW_SHORE.z)
  w.die(p)
  run(w, 6)
  const l = w.terrain.land('snow')
  assert.equal(p.dead, 0)
  assert.ok(Math.hypot(p.x - l.ox - SNOW_SHORE.x, p.z - l.oz - SNOW_SHORE.z) < 1)
})
test('a ship takes friends and beasts along, and all of it can be put away and taken out again', () => {
  const { w, p } = on('port', 28, -9)
  const b = afloat(w, p, 'sail')
  const mate = who(w, 'p-dogyeom')
  Object.assign(mate, { x: p.x - 1, z: p.z })
  Object.assign(mate.mind!, { with: p.id, until: 9 })
  const horn = makeAnimal(w, 'moose', p.x - 2, p.z + 1)
  Object.assign(horn, { owner: p.id, trust: 1 })
  w.animals.push(horn)
  assert.equal(board(w, p, b), null)
  assert.ok(mate.aboard === b.id && horn.aboard === b.id)
  b.hold[2] = { id: 'gold', n: 3 }
  const v = World.load(JSON.parse(JSON.stringify(w.save())))
  const [q, c] = [who(v, 'me'), v.boats.get(b.id)!]
  assert.equal(q.aboard, b.id)
  assert.deepEqual(c.hold[2], { id: 'gold', n: 3 })
  assert.ok(c.crew.includes('p-dogyeom') && c.crew.includes(horn.id))
  assert.ok(v.terrain.land('port').ready)
  v.goTo(q, v.terrain.land('port').ox + 90, v.terrain.land('port').oz + 6)
  run(v, 8)
  assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 15, 'and it sails on')
  assert.ok(Math.hypot(who(v, 'p-dogyeom').x - q.x, who(v, 'p-dogyeom').z - q.z) < 8)
})
test('cold bites, fur and fire keep it off; noon burns, and shade keeps that off', () => {
  const { w, p } = on('snow', 40, 2)
  const feel = (s: number) => {
    p.warm = 0
    p.hp = 100
    run(w, s, () => {
      w.animals = w.animals.filter((a) => Math.hypot(a.x - p.x, a.z - p.z) > 30)
      p.food = 80
    })
    return p.warm
  }
  assert.ok(feel(60) < -60, 'bare skin freezes')
  p.gear.body = made('fur', ['hideMammoth', 'bone', 'fiber'], 2)
  p.gear.head = made('hood', ['hideSeal', 'fiber'], 2)
  p.gear.back = made('cape', ['hideFrost', 'fiber'], 2)
  assert.ok(feel(60) > -45, 'fur keeps warm')
  p.gear = { hand: null, body: null, head: null, back: null, pack: null }
  w.raise('campfire', p.x + 2, p.z, 'spruce', 0)
  assert.ok(feel(40) > -30, 'and so does a fire')

  const d = on('red', -62, 30)
  d.w.days = 1.54
  run(d.w, 40, () => void (d.p.hp = 100))
  assert.ok(d.p.warm > 25, 'noon on the red island is hot')
})
test('everything buried can be reached, and digging it up wakes something', () => {
  const w = new World(7)
  for (const l of w.terrain.lands) w.arriveAt(l.ox, l.oz)
  for (const [x, z] of TREASURES) assert.ok(w.stands(x, z) && w.wet(x, z) === 0 && w.terrain.slope(x, z) < 0.5, `${x},${z}`)
  const p = w.addPlayer('me', '시험', FACE)
  const [tx, tz] = TREASURES[4]
  Object.assign(p, { x: w.terrain.land('red').ox + RED_SHORE.x, z: w.terrain.land('red').oz + RED_SHORE.z })
  p.bag[0] = { ...chart(w), make: { parts: ['fiber'], q: 1, by: '누군가', at: [tx, tz] } }
  p.bag[1] = made('pick', ['iron', 'oak', 'fiber'], 2)
  w.useSlot(p, 0)
  assert.deepEqual(p.crosses, [[tx, tz]])
  w.goTo(p, tx + 1, tz)
  run(w, 60, () => {
    p.hp = 100
    w.animals = w.animals.filter((a) => a.sp !== 'scorpion' || a.foe !== p.id)
    return Math.hypot(p.x - tx, p.z - tz) < 2.5
  })
  run(w, 3.2)
  const n = [...w.nodes.values()].find((q) => q.kind === 'cross')
  assert.ok(n, 'a mark on the ground shows once one is close')
  w.use(p, { t: 'node', id: n!.id })
  run(w, 40, () => {
    p.hp = 100
    return !p.crosses.length
  })
  assert.equal(p.crosses.length, 0)
  assert.ok(w.count(p, 'coin') >= 90 && w.count(p, 'gold') >= 3)
  assert.ok(w.animals.some((a) => a.foe === p.id), 'it was guarded')
})
test('everyone across the sea has a place to be at every hour', () => {
  const w = new World(7)
  for (const id of ['red', 'snow', 'port'] as const) w.arriveAt(w.terrain.land(id).ox, w.terrain.land(id).oz)
  const root = { p: [w.terrain.land('port').ox, w.terrain.land('port').oz], n: [w.terrain.land('red').ox + CAMP[0], w.terrain.land('red').oz + CAMP[1]], w: [w.terrain.land('snow').ox + WHALER.x, w.terrain.land('snow').oz + WHALER.z] } as Record<string, number[]>
  for (const t of [...HARBOUR, ...CARAVAN, ...WHALERS]) {
    const q = who(w, t.id)
    assert.ok(q, t.name)
    assert.ok(w.stands(root[t.id[0]][0] + t.post[0], root[t.id[0]][1] + t.post[1]), `${t.name} stands on firm ground`)
    assert.ok((t.hello?.length ?? 0) >= 3 && (t.tales?.length ?? 0) >= 4, `${t.name} has something to say`)
  }
})
test('one can walk out on the piers of the harbour, also where they were kept lying under water', () => {
  const { w } = on('port', 28, -9)
  const l = w.terrain.land('port')
  const docks = (v: World) => [...v.structs.values()].filter((s) => s.piece === 'dock')
  assert.equal(docks(w).length, PIERS.reduce((n, p) => n + p.n * p.w, 0))
  // That is how older versions kept them.
  const old = JSON.parse(JSON.stringify(w.save())) as ReturnType<World['save']>
  for (const s of old.structs) if (s.piece === 'dock') s.y = w.terrain.h(s.x, s.z) + 0.15
  for (const v of [w, World.load(old)]) {
    const p = v.players.find((q) => !q.mind)!
    v.arriveAt(l.ox, l.oz)
    for (const d of docks(v)) assert.ok(d.y > v.tide(4.8) + 0.3 && Math.abs(d.y - QUAY.y) < 0.3, `a pier at ${d.y}`)
    for (const e of PIERS) {
      const [x, z] = [l.ox + e.x + (e.n - 1) * 2, l.oz + e.z]
      Object.assign(p, { x: l.ox + 28, z, y: v.groundY(l.ox + 28, z), hp: 100, food: 100 })
      v.goTo(p, x, z)
      run(v, 14, () => Math.hypot(p.x - x, p.z - z) < 1)
      assert.ok(Math.hypot(p.x - x, p.z - z) < 1 && !p.swim, `came to ${(p.x - l.ox).toFixed(1)}, ${(p.z - l.oz).toFixed(1)}`)
      assert.ok(v.groundY(p.x, p.z) > 1)
    }
  }
})
test('in the harbour one can lose a bet, win a fight, and buy a ship', () => {
  const { w, p } = on('port', 21, 6)
  p.bag[0] = { id: 'coin', n: 100 }
  p.bag[1] = { id: 'coin', n: 400 }
  const hongi = who(w, 'p-hongi')
  let won = 0
  for (let i = 0; i < 60; i++) {
    const was = w.count(p, 'coin')
    choose(w, p, hongi, 'dice')
    const now = w.count(p, 'coin')
    assert.ok(now === was - 20 || now === was + 20)
    if (now > was) won++
    p.bag[2] = { id: 'coin', n: 60 }
  }
  assert.ok(won > 12 && won < 42, `won ${won} of 60`)
  assert.ok(berth(w))
  p.bag[3] = { id: 'coin', n: 400 }
  choose(w, p, who(w, 'p-mireu'), 'ship')
  assert.ok([...w.boats.values()].some((b) => b.own === 'me' && b.kind === 'sail'))
  // A bet on oneself.
  const fist = who(w, 'p-dogyeom')
  Object.assign(p, { x: fist.x + 2, z: fist.z })
  p.bag[4] = { id: 'coin', n: 60 }
  const had = w.count(p, 'coin')
  choose(w, p, fist, 'pit')
  assert.equal(w.count(p, 'coin'), had - 50)
  p.gear.hand = made('sword', ['iron', 'oak', 'fiber'], 3)
  fist.hp = 70
  run(w, 40, () => {
    p.hp = maxHp(p)
    if (!p.goal && p.duel) w.use(p, aimAt(fist))
    return !p.duel
  })
  assert.equal(w.count(p, 'coin'), had + 50)
  assert.equal(choices(w, p, fist).find((c) => c.id === 'pit')?.off, true, 'one fight a day')
})
test('the red sail asks first; those who pay go on, and those who fight may take the ship', () => {
  const meet = (pay: boolean) => {
    const { w, p } = on('port', 28, -9)
    run(w, 1)
    const b = afloat(w, p, 'sail')
    board(w, p, b)
    w.goTo(p, w.terrain.land('port').ox + 110, w.terrain.land('port').oz + 20)
    let asked = false
    run(w, 60, () => {
      asked ||= w.events.some((e) => e.t === 'talk' && e.arrest)
      w.events.length = 0
      return asked
    })
    assert.ok(asked, 'they come alongside and ask')
    assert.equal(p.hp, maxHp(p) > 100 ? p.hp : 100, 'before anything is thrown')
    const cap = who(w, 'x-biyeon')
    p.bag[0] = { id: 'coin', n: 60 }
    choose(w, p, cap, pay ? 'pay' : 'resist')
    return { w, p, b, cap }
  }
  const a = meet(true)
  assert.equal(a.w.count(a.p, 'coin'), 20)
  run(a.w, 40)
  assert.equal(a.b.hp, 420, 'and then they leave one alone')
  const c = meet(false)
  const red = c.w.boats.get(c.cap.aboard!)!
  run(c.w, 30, () => {
    c.p.hp = 100
    return c.b.hp < 420
  })
  assert.ok(c.b.hp < 420, 'refusing means a fight')
  for (const q of c.w.players.filter((o) => o.band === 'pirate')) q.hp = 1
  run(c.w, 40, () => {
    c.p.hp = 100
    c.b.hp = 420
    const q = c.w.players.find((o) => o.band === 'pirate' && !o.dead)
    if (q && c.p.act.k === 'idle') {
      c.p.gear.hand = made('bow', ['oak', 'iron', 'fiber'], 2)
      if (!c.p.goal) c.w.use(c.p, aimAt(q))
    }
    return !c.w.players.some((o) => o.band === 'pirate')
  })
  assert.equal(red.own, '')
  run(c.w, 2)
  assert.equal(board(c.w, c.p, red), null)
  assert.equal(red.own, 'me')
})

test('the red sail asks once more before it is too late, and has a heart for the poor', () => {
  const { w, p } = on('port', 28, -9)
  run(w, 1)
  const b = afloat(w, p, 'sail')
  b.hold.fill(null)
  p.bag.fill(null)
  board(w, p, b)
  w.goTo(p, w.terrain.land('port').ox + 110, w.terrain.land('port').oz + 20)
  let asked = 0
  const until = (n: number, s: number, hp?: number) => run(w, s, () => {
    asked += w.events.filter((e) => e.t === 'talk' && e.arrest).length
    w.events.length = 0
    if (hp) p.hp = Math.min(p.hp, hp)
    return asked >= n
  })
  until(1, 60)
  const cap = who(w, 'x-biyeon')
  choose(w, p, cap, 'resist')
  assert.equal(choices(w, p, cap)[1].label, '가방 열어 보이기')
  until(2, 20, 30)
  assert.equal(asked, 2, 'a second offer')
  const left = p.hp
  run(w, 6)
  assert.ok(p.hp >= left, 'and nobody shoots while there is time to answer')
  choose(w, p, cap, 'strip')
  assert.equal(w.count(p, 'squid'), 2, 'who has nothing is given something')
  run(w, 20)
  assert.ok(p.hp >= left)
})
test('the whale takes a friend on its back after three fish, and leaves whoever hurts it', () => {
  const w = new World(7)
  w.days = 1.42
  const p = w.addPlayer('me', '시험', FACE)
  w.arriveAt(p.x, p.z)
  const b = whaleOf(w)
  const beside = () => Object.assign(p, { x: b.x + Math.cos(b.dir) * 4.4, z: b.z - Math.sin(b.dir) * 4.4, breath: 50, hp: 100 })
  beside()
  run(w, 60, () => {
    beside()
    return w.whale.up > 0.8
  })
  w.give(p, { id: 'carp', n: 4 }, true)
  w.use(p, { t: 'boat', id: WHALE })
  run(w, 3)
  assert.equal(p.aboard, null, 'not at the first fish')
  for (let i = 0; i < 8 && p.aboard === null; i++) {
    p.breath = 50
    w.use(p, { t: 'boat', id: WHALE })
    run(w, 2.4)
  }
  assert.equal(p.aboard, WHALE)
  assert.equal(p.helm, 'whale')
  assert.ok(trusts(w, p))
  const [x, z] = [b.x, b.z]
  w.goTo(p, x + 60, z)
  run(w, 14)
  assert.ok(Math.hypot(b.x - x, b.z - z) > 25, 'it goes where one asks')
  const karma = p.deeds.karma
  startle(w, b, p)
  run(w, 1)
  assert.equal(p.aboard, null, 'nobody stays on a back that was struck')
  assert.ok(!trusts(w, p))
  assert.ok(p.deeds.karma < karma)
})
