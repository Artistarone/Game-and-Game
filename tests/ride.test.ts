import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, type Player } from '../src/sim/world.ts'
import { makeAnimal, type Animal } from '../src/sim/animals.ts'
import { ARTS, artAt } from '../src/sim/arts.ts'
import { aura, hit, maxHp, put, type Slot } from '../src/sim/fight.ts'
import { RIDES, RIDE_KINDS, carries, fullWind, hearts, windOf } from '../src/sim/rides.ts'
import { bolts, call, spoil } from '../src/sim/riding.ts'
import { SPECIES, type ItemId, type Species, type Stack } from '../src/sim/data.ts'

const S = (id: ItemId, ...parts: ItemId[]): Stack => ({ id, n: 1, make: { parts, q: 1, by: '' } })
const DT = 1 / 60
/** An empty plain without a shore, so that nothing but the animal decides how it goes. */
function plain(real = false) {
  const w = new World(7)
  w.animals = []
  w.players = []
  w.days = 0.45
  const p = w.addPlayer('me', '시험', { skin: 0, hair: 0, hairColor: 0, build: 0 })
  for (const s of [...w.structs.values()]) w.remove(s, null, true)
  Object.assign(p, { x: 4, z: 36, dir: 0 })
  w.clearGround(4, 36, real ? 30 : 200)
  w.keeper.x = 400
  if (!real) {
    w.terrain.walk.fill(1)
    Object.assign(w.terrain, { canStand: () => true, h: () => 2, deep: () => false })
    for (const l of w.terrain.lands) l.things.length = 0
  }
  const beast = (sp: Species, dx: number, dz: number, o: Partial<Animal> = {}) => {
    const a = makeAnimal(w, sp, p.x + dx, p.z + dz)
    Object.assign(a, o)
    a.hp = maxHp(a)
    w.animals.push(a)
    return a
  }
  const mine = (sp: Species, dx = 1.2, dz = 0) => beast(sp, dx, dz, { owner: 'me', trust: 1, big: RIDES[sp]!.size, tint: 0.4 })
  const run = (t: number, each?: () => boolean | void) => {
    for (let k = 0; k < t; k += DT) {
      w.tick(DT)
      if (each?.()) return k
    }
    return t
  }
  const up = (sp: Species) => {
    const a = mine(sp)
    assert.equal(call(w, p), null)
    assert.equal(p.ride, a, `${sp} carries nobody`)
    p.dir = 0
    return a
  }
  return { w, p, beast, mine, run, up }
}

test('every one of them has its own way of going, and all of them get where they are sent', () => {
  const wide: Partial<Record<Species, number>> = {}
  for (const sp of RIDE_KINDS) {
    const { w, p, run, up } = plain()
    up(sp)
    const R = RIDES[sp]!
    w.steer(p, 0, 1)
    const at = run(4, () => p.rein.run)
    assert.ok(at > 0.7 && at < 2.2, `${sp} breaks into a gallop after ${at.toFixed(2)} s`)
    run(2)
    assert.ok(p.speed > R.run * 0.95 && p.speed < R.run * 1.03, `${sp} runs ${p.speed.toFixed(1)}`)
    // It cannot turn on the spot at that speed.
    const z = p.z
    w.steer(p, 1, 0)
    let far = 0
    run(2.5, () => { far = Math.max(far, p.z - z) })
    wide[sp] = far
    assert.ok(Math.abs(p.dir - Math.PI / 2) < 0.1, `${sp} looks ${p.dir}`)
    w.steer(p, 0, 0)
    run(3)
    assert.equal(p.rein.run, false)
    assert.ok(p.speed < 0.05, `${sp} has not stopped`)
    // And with a click far away, round a corner, and close behind it.
    for (const [x, z2] of [[p.x + 23, p.z - 14], [p.x - 1.5, p.z - 1.2]] as const) {
      w.goTo(p, x, z2)
      const t = run(14, () => !p.path)
      assert.ok(t < 13 && Math.hypot(p.x - x, p.z - z2) < 1.3, `${sp} ends ${Math.hypot(p.x - x, p.z - z2).toFixed(2)} m away after ${t.toFixed(1)} s`)
    }
  }
  assert.ok(wide.mammoth! > wide.moose! && wide.moose! > wide.horse! && wide.horse! > wide.wolf!, JSON.stringify(wide))
})

test('breath runs out at a gallop, comes back in a trot, and lasts longer the better they know each other', () => {
  const { w, p, run, up } = plain()
  const a = up('horse')
  w.steer(p, 0, 1)
  run(3, () => p.rein.run)
  const t = run(20, () => !p.rein.run)
  assert.ok(Math.abs(t - RIDES.horse!.wind) < 0.3, `${t}`)
  run(1)
  assert.equal(p.rein.run, false)
  assert.ok(p.speed < RIDES.horse!.trot * 1.05)
  const again = run(9, () => p.rein.run)
  assert.ok(again > 1 && again < 6, `runs again after ${again.toFixed(1)} s`)
  const before = fullWind(a)
  a.bond = 60
  assert.equal(hearts(a), 3)
  assert.ok(fullWind(a) > before * 1.2)
  assert.ok(windOf(a) <= fullWind(a))
})

test('over a fence and a rock, but not through a wall or a tree', () => {
  const { w, p, run, up } = plain()
  up('horse')
  const mat = 'oak' as ItemId
  // A long fence across the way.
  for (let i = -6; i < 8; i++) w.addStruct({ id: w.nextId++, piece: 'fence', mat, x: i * 2 + 1, y: 2, z: 50, r: 0, tx: i, tz: 25, paid: [], born: 0 })
  const go = (until: number) => {
    w.steer(p, 0, 1)
    run(6, () => p.z > until || (p.rein.t > 2 && p.speed < 0.3))
  }
  Object.assign(p, { x: 5, z: 38 })
  go(46.5)
  w.roll(p, 0, 1, undefined)
  assert.equal(p.act.k, 'leap')
  let top = 0
  run(1.4, () => { top = Math.max(top, p.y - 2) })
  assert.ok(p.z > 51 && top > 1.2, `lands at ${p.z.toFixed(1)}, ${top.toFixed(2)} high`)
  assert.ok(p.speed > 9, 'and goes on running')
  // Without a leap it stops there.
  Object.assign(p, { x: 5, z: 38 })
  go(60)
  assert.ok(p.z < 50, `${p.z}`)
  // The same with a wall is no use.
  for (const s of [...w.structs.values()]) w.remove(s, null, true)
  for (let i = -6; i < 8; i++) w.addStruct({ id: w.nextId++, piece: 'wall', mat, x: i * 2 + 1, y: 2, z: 50, r: 0, tx: i, tz: 25, paid: [], born: 0 })
  Object.assign(p, { x: 5, z: 38 })
  w.steer(p, 0, 1)
  run(0.9)
  w.roll(p, 0, 1, undefined)
  run(1.2)
  assert.ok(p.z < 50, `${p.z}`)
})

test('the light ones side-step, the heavy ones bump, and the deer goes over the trees', () => {
  {
    const { w, p, run, up } = plain()
    up('wolf')
    w.steer(p, 0, 1)
    run(1)
    const x = p.x
    const dir = p.dir
    w.roll(p, 1, 0)
    run(0.6)
    assert.ok(p.x - x > 4 && Math.abs(p.dir - dir) < 0.2, `${(p.x - x).toFixed(1)}`)
  }
  {
    const { w, p, run, up, beast } = plain()
    up('boar')
    const foe = beast('bear', 0, 5)
    foe.hp = 9000
    put(w, foe, 'root', 99)
    w.roll(p, 0, 1)
    run(0.6)
    assert.ok(foe.hp < 9000 && foe.z > 41.4, 'the boar has not run it down')
  }
  {
    const { w, p, run, up } = plain()
    up('deer')
    for (let i = -8; i < 8; i++) for (let j = 0; j < 3; j++) w.addNode({ id: w.nextId++, kind: 'oak', x: 4 + i * 1.1, z: 42 + j * 1.4, r: 0, s: 1.1, hp: 40, gone: false, back: 0, bare: 0, tint: 0 } as never)
    assert.equal(w.cast(p, 'e', 4, 51), null)
    assert.equal(p.act.k, 'leap')
    let top = 0
    run(2, () => { top = Math.max(top, p.y - 2); return p.act.k !== 'leap' })
    assert.ok(p.z > 47 && top > 3.5, `${p.z.toFixed(1)}, ${top.toFixed(1)} high`)
    assert.ok(p.ride)
  }
})

test('a whistle: it comes from far away, and one gets on without anybody stopping', () => {
  const { w, p, run, mine } = plain()
  const a = mine('horse', 150, 60)
  a.stay = true
  assert.equal(call(w, p), null)
  assert.ok(Math.hypot(a.x - p.x, a.z - p.z) < 30, 'it is on its way')
  w.steer(p, 1, 0)
  const t = run(9, () => !!p.ride)
  assert.ok(t < 5, `takes ${t.toFixed(1)} s`)
  assert.equal(p.steed, a.id)
  run(0.5)
  assert.ok(p.speed > 4, `${p.speed}`)
  assert.equal(w.animals.includes(a), false)
  call(w, p)
  assert.equal(p.ride, null)
  assert.ok(w.animals.includes(a))
  assert.match(call(plain().w, plain().p) ?? '', /부를 짐승이 없습니다/)
})

test('one strikes from the saddle, harder the faster one goes, and stays up there', () => {
  const blow = (v: number, hand: ItemId, slot: Slot = 'q') => {
    const { w, p, run, up, beast } = plain()
    up('horse')
    p.gear.hand = hand === 'bow' ? S(hand, 'oak', 'flint', 'fiber') : hand === 'staff' ? S(hand, 'obsidian', 'oak', 'fiber') : S(hand, 'iron', 'oak', 'fiber')
    p.skills.fight = 0
    const foe = beast('bear', 1.6, 3)
    foe.hp = 9e5
    put(w, foe, 'stun', 99)
    p.rein.v = p.speed = v
    p.rein.run = v > 9
    Object.assign(p.rein, { vz: v })
    w.steer(p, 0, v ? 1 : 0)
    w.rng = (() => 0.5) as never
    assert.equal(w.cast(p, slot, foe.x, foe.z), null)
    run(slot === 'q' ? 1.9 : 0.7)
    assert.ok(p.ride, `${hand} throws its rider off`)
    return 9e5 - foe.hp
  }
  const [slow, fast] = [blow(0, 'sword'), blow(12, 'sword')]
  assert.ok(slow > 5 && fast > slow * 1.8, `${slow} and ${fast}`)
  assert.ok(blow(12, 'hammer') > fast)
  assert.ok(blow(0, 'bow') > 5)
  assert.ok(blow(0, 'staff') > 5)
  assert.ok(blow(0, 'sword', 'w') === 0, 'the horse kicks behind it')
  const { p, up } = plain()
  for (const sp of RIDE_KINDS) {
    p.ride = null
    const a = up(sp)
    p.gear.hand = S('spear', 'iron', 'oak', 'fiber')
    assert.equal(artAt(p, 'q'), 'couch')
    assert.deepEqual([artAt(p, 'w'), artAt(p, 'e')], RIDES[a.sp]!.arts)
    for (const id of RIDES[a.sp]!.arts) assert.ok(ARTS[id].beast && ARTS[id].text, id)
  }
})

test('all arts of the animals do something and leave nobody stuck', () => {
  for (const sp of RIDE_KINDS) for (const slot of ['w', 'e'] as const) {
    const { w, p, run, up, beast } = plain()
    up(sp)
    const id = artAt(p, slot)!
    const back = id === 'hindKick' ? -1 : 1
    const foe = beast('bear', 0.3, back * (id === 'crownCharge' || id === 'skyStep' ? 6 : 2.4))
    foe.hp = 9e5
    foe.dir = back < 0 ? 0 : Math.PI
    put(w, foe, 'stun', 99)
    w.steer(p, 0, back > 0 ? 1 : 0)
    assert.equal(w.cast(p, slot, foe.x, foe.z), null, id)
    run(0.3)
    assert.ok(p.cds[id] > 0, `${id} can be done again at once`)
    let quick = 0
    run(5, () => { quick = Math.max(quick, p.speed) })
    assert.ok(p.act.k === 'idle' || p.act.k === 'swing', `${id}: ${p.act.k}`)
    assert.ok(p.ride, `${id} ends on foot`)
    if (['swiftWind', 'windFeet'].includes(id)) assert.ok(quick > RIDES[sp]!.run * 1.15, `${id}: ${quick.toFixed(1)}`)
    else assert.ok(foe.hp < 9e5, `${id} does nothing`)
  }
})

test('the animal takes its share, goes down in the end, and gets up again', () => {
  const { w, p, run, up, beast } = plain()
  const a = up('bear')
  const foe = beast('wolf', 2, 0)
  foe.hp = 9e5
  put(w, foe, 'stun', 999)
  const [h, b] = [p.hp, a.hp]
  hit(w, foe, p, 40)
  assert.ok(p.ride, 'thrown off by a plain blow')
  assert.ok(h - p.hp > 4 && h - p.hp < 20 && b - a.hp > 15, `${h - p.hp} and ${b - a.hp}`)
  while (p.ride) {
    p.hp = maxHp(p)
    p.safe = 0
    hit(w, foe, p, 60)
  }
  assert.ok(a.down && a.hp > 0 && w.animals.includes(a))
  const had = a.hp
  hit(w, foe, a, 0)
  foe.hp = 0
  w.animals = [a]
  assert.match(call(w, p) ?? '', /쓰러져/)
  // Looked after, it is up again soon, and with something it likes at once.
  w.use(p, { t: 'animal', id: a.id })
  const t = run(20, () => !a.down)
  assert.ok(t < 9, `${t}`)
  assert.ok(a.hp > had)
  a.down = 60
  p.bag[0] = { id: 'meat', n: 2 }
  w.use(p, { t: 'animal', id: a.id })
  assert.ok(run(5, () => !a.down) < 3)
  assert.equal(p.bag[0]?.n, 1)
})

test('a heavy blow throws one out of the saddle, but not if the two know each other', () => {
  const { w, p, run, up, beast } = plain()
  const a = up('horse')
  const foe = beast('boar', 2, 0)
  put(w, foe, 'stun', 999)
  hit(w, foe, p, 5, { stun: 0.5 })
  assert.equal(p.ride, null)
  assert.ok(aura(p, 'stun'))
  run(3)
  let stays = 0
  for (let i = 0; i < 40; i++) {
    p.auras = []
    p.act = { k: 'idle' }
    p.hp = a.hp = 160
    a.bond = 70
    if (!p.ride) w.mount(p, a)
    hit(w, foe, p, 1, { stun: 0.1 })
    if (p.ride) stays++
  }
  assert.ok(stays > 8 && stays < 33, `${stays}`)
})

/** Holds on to a wild one the way a person would, who sees it a moment later than it happens. */
function hold(sp: Species, late: number, o: { trust?: number; skill?: number; seed?: number } = {}) {
  const { w, p, run, beast } = plain()
  for (let i = 0; i < (o.seed ?? 0); i++) w.rng()
  p.skills.tame = o.skill ?? 0
  const a = beast(sp, 0.9, 0, { big: RIDES[sp]!.size, trust: o.trust ?? 0 })
  call(w, p)
  assert.equal(p.act.k, 'cling', sp)
  const seen: number[] = []
  const t = run(60, () => {
    if (p.act.k !== 'cling') return true
    seen.push(p.act.tip)
    const v = seen[Math.max(0, seen.length - 1 - Math.round(late / DT))]
    p.input = { x: late < 0 || Math.abs(v) < 0.15 ? 0 : -Math.sign(v), z: 0 }
  })
  return { won: a.owner === 'me', t, a, p, w }
}
test('on the back of a wild one: whoever leans against it stays, whoever just sits there does not', () => {
  for (const sp of RIDE_KINDS) {
    const won = [1, 2, 3, 4].map((seed) => hold(sp, 0.3, { seed: seed * 7 }))
    const n = won.filter((q) => q.won).length
    assert.ok(n >= 3, `${sp}: ${n} of 4`)
    const { a, p, t } = won.find((q) => q.won)!
    assert.equal(p.ride, a)
    assert.ok(carries(a) && a.trust === 1 && (a.bond ?? 0) > 0)
    assert.ok(t > 3 && t < 40, `${sp} takes ${t.toFixed(1)} s`)
    const lost = hold(sp, -1)
    assert.equal(lost.won, false, sp)
    assert.equal(lost.p.ride, null)
    assert.ok(lost.t > 1.4 && lost.t < 9, `${sp} throws one off after ${lost.t.toFixed(1)} s`)
    assert.ok(lost.w.animals.includes(lost.a) && (lost.a.st === 'flee' || lost.a.foe === 'me'))
  }
  const [cold, warm] = [hold('horse', 0.2, { seed: 3 }), hold('horse', 0.2, { seed: 3, trust: 0.9 })]
  assert.ok(warm.t < cold.t * 0.75, `${warm.t} against ${cold.t}`)
  assert.equal(bolts(0.5), true)
})

test('small ones grow with every bite until they can carry somebody', () => {
  const { w, p, run, beast } = plain()
  const a = beast('wolf', 2, 0)
  a.st = 'rest'
  a.t = 99
  assert.equal(carries(a), false)
  p.bag[0] = { id: 'meat', n: 20 }
  const sizes: number[] = []
  for (let i = 0; i < 12 && !a.owner; i++) {
    a.foe = null
    w.use(p, { t: 'animal', id: a.id })
    run(4, () => p.act.k === 'eat')
    run(1.3)
    sizes.push(a.big ?? 1)
  }
  assert.equal(a.owner, 'me')
  assert.ok(sizes.every((v, i) => !i || v >= sizes[i - 1]) && a.big === RIDES.wolf!.size, sizes.join())
  assert.ok(carries(a))
  assert.equal(SPECIES.wolf.likes![0], 'meat')
  // From then on it is spoilt, and likes one the better for it.
  a.hunger = 0.8
  const b = a.bond ?? 0
  a.hp = 20
  assert.equal(spoil(w, p), null)
  assert.ok(a.bond! > b && a.hp > 20)
  p.bag = p.bag.map(() => null)
  assert.match(spoil(w, p)!, /고기/)
})

test('horses live in a herd on the first island, and an island from before gets them, too', () => {
  const w = new World(7)
  const herd = w.animals.filter((a) => a.sp === 'horse')
  assert.equal(herd.length, 5)
  assert.ok(herd.every((a) => herd.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 12)))
  // One of the pack is large enough to be ridden as it is.
  for (const sp of ['wolf', 'boar'] as const) assert.equal(w.animals.filter((a) => a.sp === sp && carries(a)).length, 1, sp)
  const p = w.addPlayer('me', '시험', { skin: 0, hair: 0, hairColor: 0, build: 0 })
  const wolf = w.animals.find((a) => a.sp === 'wolf' && !carries(a))!
  wolf.owner = 'me'
  wolf.trust = 1
  const moose = w.animals.find((a) => a.sp === 'moose')!
  moose.owner = 'me'
  w.mount(p, moose)
  const d = JSON.parse(JSON.stringify(w.save()))
  d.animals = d.animals.filter((a: Animal) => a.sp !== 'horse')
  for (const q of d.players) delete q.rein
  const v = World.load(d)
  const me = v.players.find((q: Player) => q.id === 'me')!
  assert.equal(me.ride?.sp, 'moose')
  assert.equal(me.rein.v, 0)
  assert.equal(v.animals.filter((a) => a.sp === 'horse').length, 5)
  assert.ok(carries(v.animals.find((a) => a.id === wolf.id)!))
  for (let i = 0; i < 60; i++) v.tick(1 / 30)
  assert.equal(me.ride?.sp, 'moose')
})
