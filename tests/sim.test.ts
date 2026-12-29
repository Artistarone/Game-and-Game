import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, tileOf, type Player } from '../src/sim/world.ts'
import { makeAnimal } from '../src/sim/animals.ts'
import { hit } from '../src/sim/fight.ts'
import { NODES, NOTES, nameOf, statsOf, type ItemId, type NodeKind } from '../src/sim/data.ts'
import { HILL, HUT, RUINS, SPAWN } from '../src/sim/terrain.ts'

const LOOK = { skin: 0, hair: 0, hairColor: 0, build: 0 }
const start = () => {
  const w = new World(7)
  return { w, p: w.addPlayer('me', '시험', LOOK) }
}
const run = (w: World, seconds: number, until?: () => boolean) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    w.tick(1 / 30)
    if (until?.()) return true
  }
  return until ? until() : true
}
const near = (w: World, p: Player, kind: NodeKind, r = 40) =>
  [...w.nodesNear(p.x, p.z, r)].filter((n) => n.kind === kind && !n.gone).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
/** Nothing on the island that means harm. */
const calm = (w: World) => {
  w.animals = w.animals.filter((a) => a.sp === 'rabbit')
  w.players = w.players.filter((p) => !p.mind)
}

test('the same seed gives the same island', () => {
  const a = new World(7)
  const b = new World(7)
  assert.deepEqual([...a.nodes.values()], [...b.nodes.values()])
  assert.ok(a.nodes.size > 800, `${a.nodes.size} things grow here`)
})

test('every landmark and every note can be walked to from the shore', () => {
  const { w, p } = start()
  calm(w)
  for (const [name, x, z] of [['ruins', RUINS.x, RUINS.z + 3], ['hill', HILL.x - 4, HILL.z], ['hut', HUT.x, HUT.z + 6], ...NOTES.map((n) => [n.id, n.x, n.z])] as [string, number, number][]) {
    const way = w.route('person', SPAWN.x, SPAWN.z, x, z, 1)
    const [ex, ez] = way[way.length - 1]
    assert.ok(Math.hypot(ex - x, ez - z) < 1.6, `${name}: path ends ${Math.hypot(ex - x, ez - z).toFixed(1)} m away`)
  }
  w.goTo(p, RUINS.x, RUINS.z + 3)
  run(w, 90, () => !p.path)
  assert.ok(Math.hypot(p.x - RUINS.x, p.z - RUINS.z - 3) < 1, `walked to ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
})

test('from bare hands to an axe within two minutes, using only what lies near the shore', () => {
  const { w, p } = start()
  calm(w)
  let clock = 0
  for (const [kind, id, want] of [['pebble', 'stone', 1], ['driftwood', 'branch', 1], ['fiber', 'fiber', 2]] as [NodeKind, ItemId, number][]) {
    while (w.count(p, id) < want) {
      const n = near(w, p, kind)
      assert.ok(n, `${kind} is close by`)
      w.use(p, { t: 'node', id: n.id })
      run(w, 20, () => { clock += 1 / 30; return n.gone || !w.nodes.has(n.id) })
    }
  }
  w.halt(p)
  assert.equal(w.craft(p, 'axe', ['stone', 'branch', 'fiber']), null)
  run(w, 3, () => { clock += 1 / 30; return p.gear.hand !== null })
  assert.equal(p.gear.hand?.id, 'axe')
  assert.ok(clock < 120, `took ${clock.toFixed(0)} s`)
  const tree = near(w, p, 'palm', 60) ?? near(w, p, 'oak', 60)
  w.use(p, { t: 'node', id: tree.id })
  assert.ok(run(w, 60, () => tree.gone), 'the tree comes down')
  assert.ok(w.count(p, 'palm') + w.count(p, 'oak') > 2)
  assert.ok(p.skills.wood > 0)
})

test('what a thing is made of decides what it is', () => {
  const mk = (id: ItemId, ...parts: ItemId[]) => ({ id, n: 1, make: { parts, q: 1, by: '' } })
  const stone = statsOf(mk('axe', 'stone', 'branch', 'fiber'))
  const glass = statsOf(mk('axe', 'obsidian', 'oak', 'fiber'))
  const quick = statsOf(mk('axe', 'obsidian', 'birch', 'fiber'))
  assert.ok(glass.chop! > stone.chop! * 1.5)
  assert.ok(quick.speed! > glass.speed!)
  assert.ok(glass.chop! > quick.chop!)
  assert.equal(nameOf(mk('axe', 'obsidian', 'oak', 'fiber')), '흑요석 도끼')
  assert.equal(nameOf(mk('skewer', 'berry', 'meat')), '산딸기 고기 꼬치')
})

test('a house can be built, walls stop bodies, doors let people in, and all of it comes back when taken apart', () => {
  const { w, p } = start()
  calm(w)
  p.bag[0] = { id: 'birch', n: 99 }
  p.bag[1] = { id: 'fiber', n: 40 }
  ;[p.x, p.z] = [30, 50]
  let spot: [number, number] | null = null
  for (let tx = 9; tx < 21 && !spot; tx++) for (let tz = 19; tz < 31 && !spot; tz++) {
    if ([0, 1].every((i) => [0, 1].every((j) => w.canPlace('floor', (tx + i) * 2 + 1, (tz + j) * 2 + 1, 0).ok))) spot = [tx, tz]
  }
  assert.ok(spot, 'there is open ground')
  const [tx, tz] = spot
  ;[p.x, p.z] = [tx * 2 + 2, tz * 2 + 7]
  const put = (piece: Parameters<World['place']>[1], x: number, z: number, mat: ItemId = 'birch') => assert.equal(w.place(p, piece, x, z, 0, mat), null, `${piece} at ${x},${z}`)
  assert.notEqual(w.place(p, 'wall', tx * 2 + 1, tz * 2 + 0.1, 0, 'birch'), null, 'no wall without a floor')
  for (const i of [0, 1]) for (const j of [0, 1]) put('floor', (tx + i) * 2 + 1, (tz + j) * 2 + 1)
  assert.notEqual(w.place(p, 'roof', tx * 2 + 1, tz * 2 + 1, 0, 'fiber'), null, 'no roof without a wall')
  for (const i of [0, 1]) {
    put('wall', (tx + i) * 2 + 1, tz * 2 + 0.05)
    put('wall', tx * 2 + 0.05, (tz + i) * 2 + 1)
    put('wall', (tx + 2) * 2 - 0.05, (tz + i) * 2 + 1)
  }
  put('door', tx * 2 + 1, (tz + 2) * 2 - 0.05)
  put('wall', (tx + 1) * 2 + 1, (tz + 2) * 2 - 0.05)
  for (const i of [0, 1]) for (const j of [0, 1]) put('roof', (tx + i) * 2 + 1, (tz + j) * 2 + 1, 'fiber')
  // In through the door.
  w.goTo(p, tx * 2 + 3, tz * 2 + 1)
  run(w, 12, () => !p.path)
  assert.ok(Math.hypot(p.x - tx * 2 - 3, p.z - tz * 2 - 1) < 0.8, `stands at ${(p.x - tx * 2).toFixed(1)}, ${(p.z - tz * 2).toFixed(1)}`)
  // Not out through the wall.
  w.steer(p, 0, -1)
  run(w, 2)
  assert.ok(p.z > tz * 2, 'the wall holds')
  w.steer(p, 0, 0)
  // Beasts cannot use the door.
  const way = w.route('beast', tx * 2 + 1, tz * 2 + 9, tx * 2 + 1, tz * 2 + 1, 0.6)
  const end = way[way.length - 1]
  assert.ok(end[0] < tx * 2 || end[0] > tx * 2 + 4 || end[1] < tz * 2 || end[1] > tz * 2 + 4, 'the wolf stays outside')
  const before = w.count(p, 'birch')
  const ids = [...w.structs.values()].filter((s) => s.tx >= tx && s.tx <= tx + 2 && s.tz >= tz && s.tz <= tz + 2).map((s) => s.id)
  for (const id of ids) if (w.structs.has(id)) assert.equal(w.dismantle(p, id), null)
  assert.ok(w.count(p, 'birch') > before)
  assert.equal(w.count(p, 'birch'), 99)
  assert.equal(w.count(p, 'fiber'), 40)
})

test('death leaves the bag behind, keeps clothes and skill, and the bag can be fetched', () => {
  const { w, p } = start()
  calm(w)
  p.bag[0] = { id: 'oak', n: 12 }
  p.gear.body = { id: 'grass', n: 1, make: { parts: ['fiber'], q: 1, by: '시험' } }
  p.skills.wood = 22
  ;[p.x, p.z] = [9, 66]
  hit(w, null, p, 999)
  assert.ok(p.dead > 0)
  run(w, 10, () => p.dead === 0 && p.act.k === 'idle')
  assert.ok(Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 1)
  assert.equal(w.count(p, 'oak'), 0)
  assert.equal(p.gear.body?.id, 'grass')
  assert.equal(p.skills.wood, 22)
  const grave = [...w.piles.values()].find((q) => q.kind === 'grave')!
  w.use(p, { t: 'pile', id: grave.id })
  run(w, 15, () => w.count(p, 'oak') > 0)
  assert.equal(w.count(p, 'oak'), 12)
})

test('a wolf warns before it leaps, and rolling aside saves you', () => {
  for (const dodge of [false, true]) {
    const { w, p } = start()
    calm(w)
    ;[p.x, p.z] = [24, 46]
    w.clearGround(24, 44, 7)
    w.animals.push({ ...makeAnimal(w, 'wolf', 24, 42), dir: 0, st: 'chase', t: 12, foe: 'me', angry: 14 })
    let warned = false
    run(w, 1.7, () => {
      if (w.marks.length && !warned) {
        warned = true
        if (dodge) run(w, 0.4, undefined)
        if (dodge) w.roll(p, 1, 0)
      }
      return false
    })
    assert.ok(warned)
    assert.equal(p.hp < 100, !dodge, dodge ? 'rolled clear' : 'was bitten')
  }
})

test('saving and loading gives back the same world', () => {
  const { w, p } = start()
  w.animals = w.animals.filter((q) => q.sp !== 'wolf')
  p.bag[0] = { id: 'pine', n: 30 }
  ;[p.x, p.z] = [10, 60]
  let ok = false
  for (let i = 0; i < 30 && !ok; i++) ok = w.place(p, 'floor', 4 + i, 58, 0, 'pine') === null
  assert.ok(ok)
  const tree = near(w, p, 'oak', 60)
  tree.hp = 1
  p.gear.hand = { id: 'axe', n: 1, make: { parts: ['stone', 'branch', 'fiber'], q: 1, by: '' } }
  w.use(p, { t: 'node', id: tree.id })
  run(w, 40, () => tree.gone)
  run(w, 3)
  w.halt(p)
  const json = JSON.stringify(w.save())
  const v = World.load(JSON.parse(json))
  assert.ok(JSON.stringify(v.save()) === json, 'nothing changes on the way')
  assert.equal(v.nodes.get(tree.id)!.gone, true)
  assert.ok(v.floors.size === w.floors.size && v.structs.size === w.structs.size)
  assert.ok(json.length < 200_000, `${(json.length / 1024).toFixed(0)} KB`)
  assert.equal(tileOf(-0.5), -1)
  assert.ok(Object.keys(NODES).length > 10)
})

test('an island kept by another version of the game still opens', () => {
  const { w, p } = start()
  calm(w)
  p.bag[0] = { id: 'pine', n: 30 }
  p.bag[1] = { id: 'stone', n: 2 }
  const tree = near(w, p, 'oak', 60)
  w.dropNode(tree)
  const d = JSON.parse(JSON.stringify(w.save()))
  d.lay++
  const me = d.players[0]
  me.bag[1] = { id: 'moonstone', n: 4 }
  me.bag[2] = { id: 'axe', n: 1, make: { parts: ['moonstone', 'branch'], q: 1, by: '' } }
  me.bag.length = 8
  me.gear.head = { id: 'crown', n: 1 }
  delete me.skills.cook
  d.structs.push({ id: 200001, piece: 'fountain', mat: 'stone', x: 1, y: 0, z: 1, r: 0, tx: 0, tz: 0, paid: [], born: 0 })
  d.animals.push({ ...d.animals[0], id: 200002, sp: 'unicorn' })
  d.piles.push({ id: 200003, kind: 'pile', x: p.x, z: p.z, items: [{ id: 'moonstone', n: 1 }, { id: 'stone', n: 1 }], owner: '', until: 99 })
  const v = World.load(d)
  const q = v.players.find((q) => q.id === 'me')!
  assert.deepEqual([q.bag.length, q.bag[0], q.bag[1], q.bag[2], q.gear.head, q.skills.cook], [p.bag.length, { id: 'pine', n: 30 }, null, null, null, 0])
  assert.ok(v.nodes.has(tree.id), 'numbers from another lay of the land are not used')
  assert.ok(!v.structs.has(200001) && !v.animals.some((a) => (a.sp as string) === 'unicorn'))
  assert.deepEqual(v.piles.get(200003)!.items, [{ id: 'stone', n: 1 }])
  run(v, 5)
})
