// Two people in one world: one whose world it is, and one who sees its likeness through a slow and leaky line.

import test from 'node:test'
import assert from 'node:assert/strict'
import { World, aimAt, type Player } from '../src/sim/world.ts'
import { hostile } from '../src/sim/fight.ts'
import { carryOut } from '../src/sim/orders.ts'
import { Hall } from '../src/net/link.ts'
import { Hearth } from '../src/net/hearth.ts'
import { Visit } from '../src/net/visit.ts'
import { mulberry } from '../src/sim/rng.ts'
import { idOf, LETTERS, tidy, write as writeInk } from '../src/sim/ink.ts'
import { PART } from '../src/sim/pictures.ts'
import { makeAnimal } from '../src/sim/animals.ts'

const LOOK = { skin: 1, hair: 0, hairColor: 1, build: 0 }
/** Both screens, moving on together. */
class Two {
  readonly hall: Hall
  readonly w = new World(7)
  readonly me: Player
  readonly hearth: Hearth
  readonly visits: Visit[] = []
  readonly heard: Map<Visit, string[]> = new Map()
  /** What the one whose world it is asks for between two moments. */
  each: () => void = () => {}

  constructor(air = { delay: 0.06, jitter: 0.04, loss: 0.08 }) {
    this.hall = new Hall(air, mulberry(5))
    this.w.days = 9.4 / 24
    this.me = this.w.addPlayer('me', '주인', { ...LOOK })
    this.hearth = new Hearth(this.w, this.me, this.hall.enter('lobby', 'host').join('w-1'), 't')
  }
  async join(soul: string, name = soul): Promise<Visit> {
    const v = new Visit(this.hall.enter('lobby', `peer-${soul}-${this.visits.length}`).join('w-1'), 'host', 't', { soul, name, look: { ...LOOK, hair: 2 } })
    this.visits.push(v)
    this.heard.set(v, [])
    for (let i = 0; i < 400 && v.state !== 'in'; i++) {
      this.run(0.05)
      // Packing and unpacking take real time.
      await new Promise((r) => setTimeout(r, 1))
      if (v.state === 'fetch' && v.part >= 1 && await v.unpack()) v.enter()
    }
    assert.equal(v.state, 'in', 'did not get in')
    this.run(4)
    return v
  }
  run(sec: number, dt = 1 / 30) {
    for (let t = 0; t < sec; t += dt) {
      this.hall.pass(dt)
      this.each()
      this.hearth.hear(dt)
      this.w.tick(dt)
      this.hearth.tell(dt, this.w.events.splice(0))
      for (const v of this.visits) {
        if (v.state === 'gone') continue
        if (v.state === 'in') {
          v.tick(dt)
          const h = this.heard.get(v)!
          for (const e of v.w.events.splice(0)) h.push(e.t === 'say' ? `say ${e.text}` : e.t)
        } else v.breathe(dt)
      }
    }
  }
  /** The visitor, as they are in the world itself. */
  real(v: Visit): Player {
    return this.w.players.find((p) => p.id === v.me.id)!
  }
}
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

test('somebody comes to visit, walks about, and both see it the same', async () => {
  const g = new Two()
  const v = await g.join('a', '하늘')
  const p = g.real(v)
  assert.equal(p.name, '하늘')
  assert.ok(far(p, v.me) < 0.3, `apart by ${far(p, v.me)}`)
  // On the visitor's screen the other one stands where they are.
  const host = v.w.players.find((q) => q.id === 'me')!
  assert.equal(host.name, '주인')
  assert.ok(far(host, g.me) < 0.3)
  const from = { x: p.x, z: p.z }
  v.ask('steer', [0, -1])
  g.run(3)
  // Here the own feet are ahead, there they follow close behind.
  assert.ok(far(p, v.me) < 1.6, `trailing by ${far(p, v.me)}`)
  v.ask('steer', [0, 0])
  g.run(1)
  assert.ok(far(from, p) > 11, `only ${far(from, p)} m`)
  assert.ok(far(p, v.me) < 0.1)
  v.ask('goTo', [from.x + 4, from.z - 3])
  g.run(5)
  assert.ok(far(p, { x: from.x + 4, z: from.z - 3 }) < 0.4)
  assert.ok(far(p, v.me) < 0.1)
  // The other way round.
  g.w.goTo(g.me, g.me.x + 5, g.me.z - 6)
  g.run(4)
  assert.ok(far(host, g.me) < 0.15)
  assert.ok(g.hall.largest <= 4096)
})

test('work, crafting, building and what is in the bag', async () => {
  const g = new Two()
  const v = await g.join('b')
  const p = g.real(v)
  const n = [...v.w.nodes.values()].filter((q) => q.kind === 'driftwood' || q.kind === 'fiber').sort((a, b) => far(a, v.me) - far(b, v.me))[0]
  v.ask('use', [{ t: 'node', id: n.id }])
  g.run(12)
  assert.ok(g.w.nodes.get(n.id)?.gone !== false, 'nothing was taken')
  assert.ok(v.w.nodes.get(n.id)?.gone !== false, 'the visitor still sees it')
  assert.ok(p.bag.some(Boolean))
  assert.deepEqual(v.me.bag, p.bag)
  g.w.give(p, { id: 'oak', n: 40 })
  g.w.give(p, { id: 'fiber', n: 30 })
  g.w.give(p, { id: 'stone', n: 20 })
  v.ask('halt', [])
  g.run(1)
  assert.deepEqual(v.me.bag, p.bag)
  // A chest, and something in it.
  let why: string | null | undefined
  const at = { x: Math.round(p.x), z: Math.round(p.z) }
  for (let r = 1; r < 6 && why !== null; r++) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    if (!g.w.canPlace('chest', at.x + a, at.z + b, 0).ok || why === null) continue
    v.ask('place', ['chest', at.x + a, at.z + b, 0, 'oak'], (w) => (why = w))
    g.run(0.6)
  }
  assert.equal(why, null)
  const s = [...g.w.structs.values()].filter((q) => q.piece === 'chest').sort((a, b) => far(a, p) - far(b, p))[0]
  assert.ok(v.w.structs.get(s.id))
  v.ask('use', [{ t: 'struct', id: s.id }])
  g.run(3)
  assert.ok(g.heard.get(v)!.includes('open'))
  v.look(['s', s.id])
  const i = p.bag.findIndex((q) => q?.id === 'oak')
  v.ask('carry', [['s', s.id], 'in', i, null])
  g.run(0.8)
  assert.ok(s.box!.some((q) => q?.id === 'oak'))
  assert.deepEqual(v.w.structs.get(s.id)!.box, s.box)
  assert.deepEqual(v.me.bag, p.bag)
  // Nothing that is not there can be asked for.
  v.ask('carry', [['s', s.id], 'out', 900, 3])
  v.ask('carry', [['s', 999999], 'out', 0, 3])
  v.ask('place', ['wall', Number.NaN, 3, 0, 'oak'])
  g.run(1)
  assert.deepEqual(v.me.bag, p.bag)
  assert.equal(g.w.players.length, new Set(g.w.players.map((q) => q.id)).size)
})

test('a drawing goes from one screen to the other, a piece at a time', async () => {
  const g = new Two()
  // As much as goes into one: rough all over.
  const rng = mulberry(3)
  const rough = tidy({ w: 120, h: 90, pal: Array.from({ length: 31 }, (_, i) => 0x203040 + i * 0x050301), px: Uint8Array.from({ length: 120 * 90 }, () => 1 + Math.floor(rng() * 31)) })
  const data = writeInk(rough)
  assert.ok(data.length > 5 * PART && data.length <= LETTERS, `${data.length} letters`)
  const id = idOf(data)
  const n = Math.ceil(data.length / PART)
  for (let i = 0; i < n; i++) assert.equal(carryOut(g.w, g.me, 'lend', [id, '모래', i, n, data.slice(i * PART, (i + 1) * PART)]), null)
  const s = g.w.raise('banner', g.me.x + 3, g.me.z, 'flowerBlue', 0)
  s.art = { id, title: '모래', by: '주인', q: 2, no: 1 }
  const v = await g.join('a', '하늘')
  // The visitor knows of it, but not what it looks like.
  assert.equal(v.w.structs.get(s.id)?.art?.title, '모래')
  assert.equal(v.w.pictures.get(id)?.data, '')
  assert.equal(v.w.pictures.get(id)?.name, '모래')
  const got: string[] = []
  const fetch = (i: number) => v.ask('sketch', [id, i], (r) => {
    assert.ok(r, 'nothing came back')
    got.push(r[1])
    if (i + 1 < r[0]) fetch(i + 1)
  })
  fetch(0)
  let sec = 0
  for (; sec < 30 && got.length < n; sec += 0.5) g.run(0.5)
  assert.equal(got.join(''), data)
  assert.ok(sec < 12, `took ${sec} seconds`)
  // And the other way round.
  const p = g.real(v)
  const own = writeInk(tidy({ w: 40, h: 40, pal: [0xd23b2f, 0xf2b43c], px: Uint8Array.from({ length: 1600 }, (_, i) => 1 + (((i % 40) >> 3) & 1)) }))
  const mine = idOf(own)
  const no: (string | null)[] = []
  v.ask('lend', [mine, '줄무늬', 0, 1, own], (r) => no.push(r))
  g.run(1.5)
  assert.equal(no.join(), '', 'refused')
  assert.equal(no.length, 1)
  assert.equal(g.w.pictures.get(mine)?.by, p.id)
  g.run(0.5)
  assert.equal(v.w.pictures.get(mine)?.name, '줄무늬')
  const easel = g.w.raise('easel', p.x + 1.5, p.z, 'oak', 0)
  for (const [q, k] of [['flowerRed', 4], ['fiber', 8]] as const) g.w.give(p, { id: q, n: k }, true)
  g.run(1)
  v.ask('paint', ['s', easel.id, mine], (r) => no.push(r))
  g.run(6)
  assert.equal(no.join(''), '', 'refused')
  assert.equal(no.length, 2)
  assert.equal(easel.art?.id, mine)
  assert.equal(v.w.structs.get(easel.id)?.art?.by, '하늘')
  // Somebody who comes later sees all of it.
  const u = await g.join('b', '바다')
  assert.deepEqual([...u.w.pictures.keys()].sort(), [id, mine].sort())
  assert.equal(u.w.structs.get(easel.id)?.art?.id, mine)
})

test('a fight looks the same on both sides', async () => {
  const g = new Two()
  const v = await g.join('c')
  const p = g.real(v)
  p.max = 400
  p.hp = 400
  const wolf = makeAnimal(g.w, 'wolf', p.x + 6, p.z - 6)
  g.w.animals.push(wolf)
  g.run(0.6)
  const seen = v.w.animals.find((a) => a.id === wolf.id)!
  assert.ok(seen, 'nobody told the visitor of the wolf')
  assert.ok(far(seen, wolf) < 1)
  v.ask('use', [{ t: 'animal', id: wolf.id, hit: true }])
  g.run(25)
  assert.ok(wolf.hp <= 0, `the wolf has ${wolf.hp} left`)
  assert.ok(!v.w.animals.some((a) => a.id === wolf.id))
  const h = g.heard.get(v)!
  for (const t of ['hurt', 'swing', 'animalGone']) assert.ok(h.includes(t), `heard nothing of ${t}`)
  g.run(1)
  assert.ok(far(p, v.me) < 0.3)
  // Wounds close while the word is on its way.
  assert.ok(Math.abs(v.me.hp - Math.ceil(p.hp)) <= 1, `${v.me.hp} and ${p.hp}`)
})

test('thrown about, killed, and back on the beach', async () => {
  const g = new Two()
  const v = await g.join('d')
  const p = g.real(v)
  p.safe = 0
  p.kx = 9
  g.run(0.2)
  assert.ok(far(p, v.me) < 1.5)
  g.run(1)
  assert.ok(far(p, v.me) < 0.1, `apart by ${far(p, v.me)}`)
  // And on they go from there.
  v.ask('steer', [-1, 0])
  g.run(1.5)
  v.ask('steer', [0, 0])
  g.run(0.8)
  assert.ok(far(p, v.me) < 0.1)
  g.w.give(p, { id: 'oak', n: 5 })
  const at = { x: p.x, z: p.z }
  g.w.die(p)
  g.run(1)
  assert.ok(v.me.dead > 0)
  assert.ok([...v.w.piles.values()].some((q) => q.kind === 'grave' && far(q, at) < 0.1 && q.owner === v.me.id))
  g.run(8)
  assert.equal(v.me.dead, 0)
  assert.ok(far(p, v.me) < 0.1)
  assert.ok(v.me.bag.every((s) => !s))
})

test('whoever leaves is remembered, and finds everything as it was', async () => {
  const g = new Two()
  const v = await g.join('e')
  const p = g.real(v)
  g.w.give(p, { id: 'copper', n: 3 })
  p.skills.mine = 12.5
  const at = { x: p.x, z: p.z }
  v.leave()
  g.run(0.5)
  assert.ok(!g.w.players.includes(p))
  assert.equal(g.w.away.length, 1)
  // The world is put away and opened again in between.
  const kept = World.load(JSON.parse(JSON.stringify(g.w.save())))
  assert.equal(kept.away.length, 1)
  assert.equal(kept.away[0].id, 'v-e')
  const again = await g.join('e')
  assert.ok(!again.fresh)
  assert.ok(far(again.me, at) < 0.5)
  assert.equal(again.me.skills.mine, 12.5)
  assert.ok(again.me.bag.some((s) => s?.id === 'copper' && s.n === 3))
})

test('three visitors at once, and one of them on a very bad line', async () => {
  const g = new Two({ delay: 0.12, jitter: 0.15, loss: 0.3 })
  const a = await g.join('x')
  const b = await g.join('y')
  const c = await g.join('z')
  a.ask('steer', [0, -1])
  b.ask('steer', [0.7, -0.7])
  c.ask('steer', [-0.7, -0.7])
  g.run(4)
  for (const v of [a, b, c]) v.ask('steer', [0, 0])
  b.ask('speak', ['안녕하세요'])
  g.run(2)
  for (const v of [a, b, c]) {
    assert.ok(far(g.real(v), v.me) < 0.1)
    for (const o of [a, b, c]) if (o !== v) assert.ok(far(v.w.players.find((q) => q.id === o.me.id)!, o.me) < 0.2)
    assert.ok(g.heard.get(v)!.includes('speak'))
  }
  assert.ok(g.hall.largest <= 4096)
})

test('two who play trade with each other, and only when both agree', async () => {
  const g = new Two()
  const v = await g.join('t', '하늘')
  const p = g.real(v)
  const { me, w } = g
  Object.assign(me, { x: p.x + 1.5, z: p.z })
  w.give(p, { id: 'stone', n: 12 })
  w.give(me, { id: 'berry', n: 9 })
  g.run(1)
  let why: string | null | undefined
  v.ask('plead', ['me', 'swap'], (r) => (why = r))
  g.run(0.8)
  assert.equal(why, null)
  assert.equal(me.asked?.by, p.id)
  // The one whose world it is says yes.
  carryOut(w, me, 'reply', [true])
  g.run(0.6)
  assert.equal(v.me.swap?.with, 'me')
  const i = v.me.bag.findIndex((s) => s?.id === 'stone')
  v.ask('layOut', [[[i, 10]]])
  carryOut(w, me, 'layOut', [[[me.bag.findIndex((s) => s?.id === 'berry'), 5]]])
  g.run(0.6)
  assert.deepEqual(me.swap!.theirs, [{ id: 'stone', n: 10 }])
  assert.deepEqual(v.me.swap!.theirs, [{ id: 'berry', n: 5 }])
  v.ask('seal', [true])
  g.run(0.6)
  assert.ok(me.swap!.agreed && !me.swap!.ok)
  // Something is taken back at the last moment: whoever had agreed is asked again.
  carryOut(w, me, 'layOut', [[[me.bag.findIndex((s) => s?.id === 'berry'), 4]]])
  carryOut(w, me, 'seal', [true])
  g.run(0.6)
  assert.ok(v.me.swap && !v.me.swap.ok && v.me.swap.agreed)
  assert.equal(w.count(p, 'berry'), 0)
  v.ask('seal', [true])
  g.run(0.8)
  assert.equal(v.me.swap, null)
  assert.equal(me.swap, null)
  assert.deepEqual([w.count(p, 'berry'), w.count(p, 'stone'), w.count(me, 'berry'), w.count(me, 'stone')], [4, 2, 5, 10])
  assert.deepEqual(v.me.bag, p.bag)
  // Walking off puts everything back.
  carryOut(w, me, 'plead', [p.id, 'swap'])
  g.run(0.5)
  assert.equal(v.me.asked?.what, 'swap')
  v.ask('reply', [true])
  g.run(0.5)
  assert.ok(me.swap)
  v.ask('steer', [1, 0])
  g.run(3)
  v.ask('steer', [0, 0])
  g.run(0.5)
  assert.equal(me.swap, null)
  assert.equal(v.me.swap, null)
})

test('a fair fight between two who play, and an unfair one', async () => {
  const g = new Two({ delay: 0.05, jitter: 0.03, loss: 0.03 })
  const v = await g.join('u', '바다')
  const p = g.real(v)
  const { me, w } = g
  w.animals = []
  Object.assign(me, { x: p.x + 1.5, z: p.z })
  me.gear.hand = { id: 'sword', n: 1, make: { parts: ['iron', 'oak', 'fiber'], q: 1, by: '' } }
  g.run(6)
  assert.ok(!hostile(w, me, p) && !hostile(v.w, v.me, v.w.players.find((q) => q.id === 'me')!))
  carryOut(w, me, 'plead', [p.id, 'duel'])
  g.run(0.5)
  v.ask('reply', [true])
  g.run(0.5)
  assert.equal(me.duel, p.id)
  assert.equal(v.me.duel, 'me')
  assert.ok(hostile(v.w, v.me, v.w.players.find((q) => q.id === 'me')!))
  g.each = () => {
    if (me.duel) w.use(me, aimAt(p))
  }
  for (let i = 0; i < 80 && me.duel; i++) g.run(0.5)
  g.each = () => {}
  assert.equal(me.duel, null)
  assert.ok(p.hp > 0 && !p.dead && !v.me.dead, 'nobody dies of it')
  assert.ok(g.heard.get(v)!.includes('duel'))
  assert.ok(!hostile(w, me, p))
  assert.equal(me.deeds.bounty, 0)
  // Now without asking, and out of anybody's sight.
  g.run(1)
  p.hp = 100
  w.give(p, { id: 'coin', n: 7 })
  const karma = me.deeds.karma
  g.each = () => {
    if (!p.dead) w.use(me, aimAt(p))
  }
  for (let i = 0; i < 80 && !p.dead; i++) g.run(0.5)
  g.each = () => {}
  assert.ok(p.dead > 0)
  assert.ok(me.deeds.karma < karma - 20, `${me.deeds.karma}`)
  assert.equal(me.deeds.blood, 1)
  assert.equal(p.wronged?.by, 'me')
  assert.equal(me.deeds.bounty, 0, 'nobody has seen it')
  assert.ok(w.tales.some((t) => t.text.includes('본 사람은 없다')))
  g.run(1)
  assert.ok(v.me.dead > 0)
})

test('shown the door, and an island that is full', async () => {
  const t = new Two()
  const v = await t.join('e')
  t.hearth.bar('v-e')
  t.run(1)
  assert.equal(v.state, 'gone')
  assert.equal(v.why, 'barred')
  assert.equal(t.w.players.filter((p) => !p.mind).length, 1)
  // Somebody else may come, the same person may not.
  const knock = (soul: string) => {
    const q = new Visit(t.hall.enter('lobby', `again-${soul}`).join('w-1'), 'host', 't', { soul, name: soul, look: LOOK })
    t.visits.push(q)
    return q
  }
  const [same, other] = [knock('e'), knock('f')]
  t.run(1.5)
  assert.deepEqual([same.state, same.why], ['gone', 'barred'])
  assert.equal(other.state, 'fetch')
  for (const s of ['g', 'h', 'i', 'j', 'k', 'l']) knock(s)
  t.run(1.5)
  assert.equal(t.hearth.guests.size, 7)
  const late = knock('m')
  t.run(1.5)
  assert.deepEqual([late.state, late.why], ['gone', 'full'])
  // They come by another name and with other hair the next time: it is still them.
  const g = [...t.hearth.guests.values()][0]
  assert.equal(g.p.name, 'f')
})

test('a world whose window is out of sight is heard of once a second, and still moves smoothly', async () => {
  const t = new Two({ delay: 0.05, jitter: 0.03, loss: 0 })
  const v = await t.join('e')
  const link = (t.hearth as unknown as { link: { quick(): boolean } }).link
  link.quick = () => false
  t.run(3)
  // Its owner walks up and down the beach.
  const q = v.w.players.find((p) => p.id === 'me')!
  const steps: number[] = []
  let was = [q.x, q.z]
  let way = 0
  t.each = () => {
    way += 1 / 30
    t.w.steer(t.me, Math.sin(way / 2), 0)
    steps.push(Math.hypot(q.x - was[0], q.z - was[1]) * 30)
    was = [q.x, q.z]
  }
  t.run(8)
  assert.ok(Math.hypot(t.me.x - q.x, t.me.z - q.z) < 8, 'not left far behind')
  // Never faster than a running person by much, and not standing still between two words.
  assert.ok(Math.max(...steps) < 11, `leaps at ${Math.max(...steps).toFixed(1)} m/s`)
  assert.ok(steps.filter((s) => s < 0.2).length < steps.length * 0.3, `stands still ${steps.filter((s) => s < 0.2).length} of ${steps.length}`)
  // What they ask for is done all the same.
  t.w.give(v.w.players.length ? t.w.players.find((p) => p.id === 'v-e')! : t.me, { id: 'berry', n: 3 })
  t.each = () => {}
  v.ask('useSlot', [0])
  t.run(4)
  assert.equal(v.me.bag[0]?.n, 2)
  assert.ok(t.hall.largest < 4096)
})
