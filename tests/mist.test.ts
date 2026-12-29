import assert from 'node:assert/strict'
import test from 'node:test'
import { SPECIES } from '../src/sim/data.ts'
import { makeAnimal } from '../src/sim/animals.ts'
import { aura, hit } from '../src/sim/fight.ts'
import { beyond, door, doors, EVE, leads, MORN, nightOf, order } from '../src/sim/gates.ts'
import { DAWN, MIST_GATES, MIST_SHORE } from '../src/sim/lands.ts'
import { bright, sunAt } from '../src/sim/mist.ts'
import { World, type Player } from '../src/sim/world.ts'

const DT = 1 / 20
const run = (w: World, s: number, f?: () => void) => {
  for (let i = 0; i < s / DT; i++) {
    w.tick(DT)
    f?.()
  }
}
/** Sets the clock to an hour of a day. */
const at = (w: World, day: number, hour: number) => (w.days = day + hour / 24)
const look = { skin: 0, hair: 0, hairColor: 0, build: 0 }
/** A world in which nobody but one person moves about. */
function alone(day = 0, hour = 19) {
  const w = new World(7)
  const p = w.addPlayer('me', '바다', look)
  p.act = { k: 'idle' }
  w.players = [p]
  w.animals = []
  at(w, day, hour)
  return { w, p }
}
/** The same on the island in the mist, in an open place. */
function over(hour: number, x = 6, z = 8) {
  const { w, p } = alone(1, hour)
  const l = w.terrain.land('mist')
  w.arriveAt(l.ox, l.oz)
  Object.assign(p, { x: l.ox + x, z: l.oz + z })
  p.y = w.groundY(p.x, p.z)
  w.animals = []
  w.events = []
  return { w, p, l }
}
const face = (p: Player, x: number, z: number) => (p.dir = Math.atan2(x - p.x, z - p.z))

test('a door of mist opens every evening somewhere else, and closes before the sun is up', () => {
  const { w } = alone(0, 12)
  assert.equal(w.door, null)
  const seen = new Set<string>()
  for (let day = 0; day < 6; day++) {
    at(w, day, EVE + 0.1)
    run(w, 0.2)
    const d = w.door as World['door']
    assert.ok(d, `no door on the evening of day ${day}`)
    const [x, z, r] = d
    seen.add(`${x} ${z}`)
    // One can walk through it, but not through the roots beside it.
    assert.ok(!w.blocked(x, z) && w.stands(x, z))
    assert.ok(w.blocked(x + Math.cos(r) * 2.1, z - Math.sin(r) * 2.1))
    assert.ok(w.route('person', 5, 78, x, z, 0.6, 60000).length, 'there is a way there')
    at(w, day + 1, 1)
    run(w, 0.2)
    assert.deepEqual(w.door, [x, z, r], 'it stays where it is all night')
    at(w, day + 1, MORN + 0.05)
    run(w, 0.2)
    assert.equal(w.door, null)
    assert.ok(!w.blocked(x + Math.cos(r) * 2.1, z - Math.sin(r) * 2.1), 'nothing stays behind')
  }
  assert.equal(seen.size, 6)
})

test('it does not open where somebody has built', () => {
  const { w } = alone(0, 12)
  w.raise('campfire', -39.5, 16, 'oak', 0)
  at(w, 0, 19)
  run(w, 0.2)
  assert.ok(w.door && Math.hypot(w.door[0] + 39.5, w.door[1] - 16) > 20)
})

test('the four doors lead round in a circle, and by night the one nobody comes out of leads home', () => {
  const { w } = alone(0, 12)
  const l = w.terrain.land('mist')
  w.arriveAt(l.ox, l.oz)
  const homes = new Set<number>()
  for (let day = 0; day < 8; day++) {
    at(w, day, 14)
    w.hang(null)
    // By day all four are one circle.
    let n = 1
    const ring = new Set<number>()
    for (let i = 0; i < 4; i++) ring.add((n = leads(w, n)))
    assert.deepEqual([...ring].sort(), [1, 2, 3, 4])
    w.hang([0, 0, 0])
    const list = order(w)
    const back = [1, 2, 3, 4].filter((k) => leads(w, k) === 0)
    assert.equal(back.length, 1)
    homes.add(back[0])
    assert.ok(![0, 1, 2, 3, 4].some((k) => leads(w, k) === back[0]), 'nobody ever comes out of it')
    assert.equal(leads(w, 0), list[0])
    // The ways stay the same until the next noon.
    at(w, day + 1, 3)
    assert.equal(nightOf(w.days), day)
    assert.deepEqual(order(w), list)
  }
  assert.ok(homes.size > 1, 'it is not always the same one')
  w.hang(null)
})

test('one goes through, with whoever belongs to one, and back again by the way home', () => {
  const { w, p } = alone(0, 19)
  run(w, 0.1)
  const d = door(w, 0)!
  const pet = makeAnimal(w, 'wolf', d.x + Math.sin(d.r) * 4, d.z + Math.cos(d.r) * 4)
  pet.owner = 'me'
  w.animals.push(pet)
  Object.assign(p, { x: d.x + Math.sin(d.r) * 5, z: d.z + Math.cos(d.r) * 5 })
  assert.equal(beyond(w, p)?.id, 'mist')
  // The island behind it rises while one is still on the way.
  run(w, 20)
  assert.ok(w.terrain.land('mist').ready)
  at(w, 0, 19.4)
  w.goTo(p, d.x - Math.sin(d.r) * 3, d.z - Math.cos(d.r) * 3)
  w.events = []
  run(w, 4)
  const gone = w.events.find((e) => e.t === 'gate')
  assert.ok(gone && gone.t === 'gate' && gone.far && gone.to === 'mist')
  assert.equal(w.terrain.over(p.x, p.z)?.id, 'mist')
  assert.ok(w.stands(p.x, p.z) && !w.blocked(p.x, p.z))
  assert.ok(Math.hypot(pet.x - p.x, pet.z - p.z) < 6, 'the wolf came along')
  const first = [...doors(w, p.x, p.z)].find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 3)!
  assert.equal(first.n, order(w)[0])
  run(w, 2)
  assert.ok(Math.hypot(first.x - p.x, first.z - p.z) < 3, 'one is not taken back at once')
  // Whoever comes after is put beside the first, not into them.
  const q = w.addPlayer('you', '하늘', look)
  q.act = { k: 'idle' }
  Object.assign(q, { x: d.x, z: d.z })
  run(w, 0.1)
  assert.equal(w.terrain.over(q.x, q.z)?.id, 'mist')
  assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 1 && w.stands(q.x, q.z) && !w.blocked(q.x, q.z))
  // Through the one that smells of home.
  const back = door(w, order(w)[3])!
  Object.assign(p, { x: back.x + Math.sin(back.r) * 3, z: back.z + Math.cos(back.r) * 3 })
  run(w, 0.2)
  assert.ok(w.events.some((e) => e.t === 'say' && e.text.startsWith('솔바람')))
  w.goTo(p, back.x - Math.sin(back.r) * 2.5, back.z - Math.cos(back.r) * 2.5)
  run(w, 3)
  assert.equal(w.terrain.over(p.x, p.z)?.id, 'home')
  assert.ok(Math.hypot(p.x - w.door![0], p.z - w.door![1]) < 3)
})

test('all doors of the island can be reached and have room in front of them', () => {
  const { w, l } = over(13)
  for (const g of MIST_GATES) {
    const way = w.route('person', l.ox + MIST_SHORE.x - 2, l.oz + MIST_SHORE.z - 1, l.ox + g.x, l.oz + g.z, 0.7, 60000)
    const end = way.at(-1)
    assert.ok(end && Math.hypot(end[0] - l.ox - g.x, end[1] - l.oz - g.z) < 1.5, `the one at ${g.x}, ${g.z}`)
  }
  for (const d of doors(w, l.ox, l.oz)) for (const [a, b] of [[0, 1.5], [0, 3], [1, 2], [-1, 2]]) assert.ok(!w.blocked(d.x + Math.cos(d.r) * a + Math.sin(d.r) * b, d.z - Math.sin(d.r) * a + Math.cos(d.r) * b), `room before ${d.n}`)
})

test('a stump comes closer behind one\'s back, stands still when looked at, and shuns light', () => {
  const { w, p } = over(22)
  const a = makeAnimal(w, 'lurker', p.x, p.z - 11)
  a.guise = true
  w.animals.push(a)
  const far = () => Math.hypot(a.x - p.x, a.z - p.z)
  face(p, a.x, a.z)
  run(w, 4)
  assert.ok(far() > 10.8 && a.guise, 'it does not move while one looks')
  p.dir += Math.PI
  run(w, 2)
  assert.ok(far() < 8.5, 'it comes')
  face(p, a.x, a.z)
  const held = far()
  run(w, 3)
  assert.ok(Math.abs(far() - held) < 0.3, 'and stops')
  // With a torch in the hand it keeps its distance.
  p.gear.hand = { id: 'torch', n: 1, make: { parts: ['branch', 'fiber'], q: 1, by: '' } }
  assert.ok(bright(p))
  p.dir += Math.PI
  run(w, 5)
  assert.ok(far() > 4.5, `kept off, at ${far().toFixed(1)}`)
  p.gear.hand = null
  w.events = []
  run(w, 6)
  assert.ok(!a.guise && a.foe === 'me')
  assert.ok(w.events.some((e) => e.t === 'cry' && e.sp === 'lurker' && e.mood === 'attack'))
  // By day it is nothing but a stump.
  const b = over(12)
  const q = makeAnimal(b.w, 'lurker', b.p.x, b.p.z - 8)
  q.guise = true
  b.w.animals.push(q)
  b.p.dir = 0
  run(b.w, 5)
  assert.ok(Math.hypot(q.x - b.p.x, q.z - b.p.z) > 7.8 && q.guise)
  hit(b.w, b.p, q, 5)
  assert.ok(!q.guise && q.foe === 'me', 'until somebody strikes it')
})

test('the fox leads whoever follows to what others have lost', () => {
  const { w, p } = over(14, -4, -12)
  const lost = [...w.nodes.values()].filter((n) => n.kind === 'bundle')
  assert.ok(lost.length >= 7, `${lost.length} bundles`)
  const a = makeAnimal(w, 'fox', p.x + 7, p.z)
  w.animals.push(a)
  let sat = 0
  run(w, 70, () => {
    if (a.lead && Math.hypot(a.x - p.x, a.z - p.z) > 5 && !p.path) w.goTo(p, a.x, a.z)
    if (a.st === 'rest') sat++
  })
  assert.ok(sat > 0)
  assert.ok(lost.some((n) => Math.hypot(n.x - p.x, n.z - p.z) < 9), 'one stands before it')
  assert.ok((a.trust ?? 0) > 0)
})

test('whoever waits on the hill with empty hands gets a horn, once', () => {
  const { w, p, l } = over(4.7, DAWN.x + 3, DAWN.z + 3.5)
  const a = makeAnimal(w, 'hart', l.ox + DAWN.x, l.oz + DAWN.z)
  w.animals.push(a)
  p.gear.hand = { id: 'axe', n: 1, make: { parts: ['flint', 'branch', 'fiber'], q: 1, by: '' } }
  run(w, 7)
  assert.equal(w.count(p, 'sunhorn'), 0, 'not with an axe in the hand')
  p.gear.hand = null
  run(w, 6)
  assert.equal(w.count(p, 'sunhorn'), 1)
  assert.equal(a.st, 'bow')
  assert.ok(aura(p, 'glow'))
  run(w, 10)
  assert.equal(w.count(p, 'sunhorn'), 1)
  assert.ok(w.tales.some((t) => t.text.includes('고개를 숙였다')))
})

test('without the one that carries the sun it stays dark until the third morning', () => {
  const { w, p, l } = over(12, 10, 10)
  const a = makeAnimal(w, 'hart', p.x + 3, p.z)
  w.animals.push(a)
  hit(w, p, a, 99999)
  assert.ok(w.gloom > w.days + 2 && w.gloom < w.days + 3)
  assert.ok(w.night, 'dark at noon')
  const v = World.load(JSON.parse(JSON.stringify(w.save())))
  assert.equal(v.gloom, w.gloom)
  at(w, Math.floor(w.gloom), 5.18)
  assert.ok(w.gloom)
  w.events = []
  run(w, 1.5)
  assert.equal(w.gloom, 0)
  assert.ok(w.events.some((e) => e.t === 'gloom' && !e.on))
  at(w, w.day, 13)
  run(w, 4)
  // The balance of the island is looked at a few times a day.
  run(w, 90)
  const young = w.animals.find((q) => q.sp === 'hart')
  assert.ok(young && young.age < 0.5, 'a young one stands there')
  assert.ok(l.ready)
})

test('the sun rests between the antlers by night', () => {
  assert.equal(sunAt(2), 0)
  assert.equal(sunAt(22), 0)
  assert.equal(sunAt(12), 1)
  assert.ok(sunAt(5.8) > 0 && sunAt(5.8) < 1)
  assert.ok(SPECIES.hart.boss)
})

test('an island forgotten by one version comes back with everybody on it', () => {
  const { w, p, l } = over(15)
  Object.assign(p, { x: l.ox + 9, z: l.oz + 14 })
  run(w, 1)
  const v = World.load(JSON.parse(JSON.stringify(w.save())))
  const q = v.players.find((o) => o.id === 'me')!
  assert.equal(v.terrain.over(q.x, q.z)?.id, 'mist')
  const kinds = new Set(v.animals.map((a) => a.sp))
  for (const sp of ['lurker', 'fox', 'hart', 'hare'] as const) assert.ok(kinds.has(sp), sp)
  assert.ok(v.animals.filter((a) => a.sp === 'lurker').every((a) => a.guise))
})
