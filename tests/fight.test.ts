import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, aimAt, type Player } from '../src/sim/world.ts'
import { makeAnimal, type Animal } from '../src/sim/animals.ts'
import { ARTS, artAt, artsOf } from '../src/sim/arts.ts'
import { aura, hit, hostile, maxHp, put, type Body, type Slot } from '../src/sim/fight.ts'
import { makePerson } from '../src/sim/folk.ts'
import { RAIDERS } from '../src/sim/people.ts'
import type { GearSlot, ItemId, Species, Stack } from '../src/sim/data.ts'

const S = (id: ItemId, ...parts: ItemId[]): Stack => ({ id, n: 1, make: { parts, q: 1, by: '' } })
const arena = (gear: Partial<Record<GearSlot, Stack>> = {}) => {
  const w = new World(7)
  w.animals = []
  w.players = []
  w.days = 0.45
  const p = w.addPlayer('me', '시험', { skin: 0, hair: 0, hairColor: 0, build: 0 })
  Object.assign(p, { x: 4, z: 36, dir: 0 })
  Object.assign(p.gear, gear)
  p.hp = maxHp(p)
  w.clearGround(4, 36, 20)
  const beast = (sp: Species, d: number, side = 0): Animal => {
    const a = makeAnimal(w, sp, 4 + side, 36 + d)
    w.animals.push(a)
    return a
  }
  const run = (t: number, until?: () => boolean) => {
    for (let k = 0; k < t; k += 1 / 30) {
      w.tick(1 / 30)
      if (until?.()) return true
    }
    return until ? until() : true
  }
  return { w, p, beast, run }
}
/** Stands still and takes it. */
const post = (a: Animal) => {
  a.hp = 99999
  put({ emit() {} } as never, a, 'stun', 999)
  return a
}

test('every weapon carries three arts of its own, and each of them reaches its mark', () => {
  const hands: Stack[] = [
    S('sword', 'copper', 'oak', 'fiber'), S('twin', 'copper', 'oak', 'fiber'), S('hammer', 'stone', 'oak', 'fiber'), S('spear', 'flint', 'oak', 'fiber'), S('axe', 'flint', 'oak', 'fiber'),
    S('bow', 'oak', 'flint', 'fiber'), S('torch', 'oak', 'fiber'), ...(['obsidian', 'crystal', 'copper', 'bone', 'star'] as ItemId[]).map((g) => S('staff', g, 'oak', 'fiber')),
  ]
  const seen = new Set<string>()
  for (const hand of hands) for (const [i, slot] of (['q', 'w', 'e'] as Slot[]).entries()) {
    const { w, p, beast, run } = arena({ hand })
    const id = artsOf(hand)[i]
    seen.add(id)
    const [lo, hi] = ARTS[id].use!
    const d = id === 'gallop' || id === 'harpoon' ? 6 : id === 'shadow' ? 3.5 : Math.max(lo + 0.5, Math.min(hi, 2.2))
    const a = post(beast('boar', d))
    const was = a.hp
    assert.equal(w.cast(p, slot, a.x, a.z), null, id)
    if (id === 'parry') hit(w, a, p, 10)
    run(4)
    assert.ok(a.hp < was || id === 'grit', `${id} hurts`)
    assert.equal(p.act.k === 'cast', false, `${id} ends`)
    assert.ok(p.cds[id] === undefined || p.cds[id] < ARTS[id].cd, `${id} rests`)
  }
  assert.ok(seen.size >= 24, `${seen.size} different arts`)
})

test('what one wears brings arts of its own', () => {
  for (const [slot, g] of [['r', S('grass', 'fiber')], ['r', S('leather', 'hideDeer', 'fiber')], ['r', S('fur', 'hideWolf', 'bone', 'fiber')], ['r', S('plate', 'iron', 'hideDeer', 'fiber')], ['d', S('hat', 'fiber')], ['d', S('hood', 'hideDeer', 'fiber')], ['d', S('skull', 'hideWolf', 'bone', 'fiber')], ['d', S('helm', 'iron', 'hideDeer', 'fiber')], ['f', S('cape', 'hideDeer', 'fiber')]] as [Slot, Stack][]) {
    const { w, p, beast, run } = arena({ [slot === 'r' ? 'body' : slot === 'd' ? 'head' : 'back']: g })
    const a = post(beast('boar', 4))
    p.hp = 40
    const id = artAt(p, slot)!
    assert.ok(id && ARTS[id], `${g.id} has one`)
    assert.equal(w.cast(p, slot, 4, 42), null)
    run(1.2)
    assert.ok(p.auras.length > 0 || aura(a, 'weak') || p.hp > 45 || Math.hypot(p.x - 4, p.z - 36) > 4, `${id} does something`)
  }
})

test('a blow met with a parry goes back to whoever struck', () => {
  const { w, p, beast, run } = arena({ hand: S('sword', 'copper', 'oak', 'fiber') })
  const a = beast('boar', 2)
  w.cast(p, 'w', a.x, a.z)
  run(0.2)
  assert.equal(hit(w, a, p, 50), 0)
  assert.ok(a.hp < maxHp(a) && aura(a, 'stun'))
  assert.equal(p.hp, maxHp(p))
})

test('three touches of frost freeze, and nobody can be held for ever', () => {
  const { w, p, beast, run } = arena({ hand: S('staff', 'crystal', 'oak', 'fiber') })
  const a = beast('boar', 3)
  a.hp = 9999
  for (let i = 0; i < 3; i++) hit(w, p, a, 5, { el: 'frost' })
  assert.ok(aura(a, 'ice'))
  run(1.4)
  assert.ok(!aura(a, 'ice') && aura(a, 'steady'))
  hit(w, p, a, 5, { stun: 3 })
  assert.ok(!aura(a, 'stun'), 'has a moment to breathe')
})

test('a roll through a blow leaves one unhurt, an art asked for too early waits its turn', () => {
  const { w, p, beast, run } = arena({ hand: S('sword', 'copper', 'oak', 'fiber') })
  const a = post(beast('boar', 2.4))
  w.roll(p, 1, 0)
  assert.equal(hit(w, a, p, 50), 0)
  w.cast(p, 'q', a.x, a.z)
  assert.equal(p.act.k, 'roll')
  assert.ok(run(0.7, () => p.act.k === 'cast'), 'follows the roll')
})

test('the raiders do not hurt each other, but they do hurt you, and they get up again', () => {
  const { w, p, run } = arena()
  const [a, b] = [RAIDERS[1], RAIDERS[2]].map((t, i) => makePerson(w, { ...t, post: [0, 0] }, [4 + i, 39]))
  w.players.push(a, b)
  assert.ok(!hostile(w, a, b) && hostile(w, a, p))
  p.max = 4000
  p.hp = 4000
  run(12)
  assert.ok(p.hp < 3950, 'they came')
  const own = [a.id, b.id] as unknown[]
  assert.ok(!w.events.some((e) => e.t === 'hurt' && own.includes(e.by) && own.includes(e.who)))
  const items = w.piles.size
  hit(w, p, a, 9999)
  assert.ok(a.dead > 0 && w.piles.size === items + 1, 'what they carried lies there')
  run(12)
  assert.ok(!w.players.includes(a) && w.resting.includes(a))
  Object.assign(p, { x: 60, z: 90 })
  w.days += 1.2
  run(1)
  assert.ok(w.players.some((q) => q.id === a.id && q.hp === maxHp(q)))
})

test('a wolf won over with meat fights at your side', () => {
  const { w, p, beast, run } = arena({ hand: S('spear', 'flint', 'oak', 'fiber') })
  const wolf = beast('wolf', 1)
  Object.assign(wolf, { owner: 'me' })
  const boar = beast('boar', 6)
  boar.hp = 4000
  w.use(p, aimAt(boar))
  let by = false
  run(9, () => {
    by ||= w.events.some((e) => e.t === 'hurt' && e.who === boar.id && e.by === wolf.id)
    w.events.length = 0
    return by
  })
  assert.ok(by)
  assert.ok(!hostile(w, p, wolf) && !hostile(w, wolf, p))
})

test('the great stones wake at night, call the small ones, fall, and lie down again', () => {
  const { w, p, run } = arena({ hand: S('hammer', 'star', 'oak', 'hideWolf'), body: S('plate', 'iron', 'hideDeer', 'fiber') })
  w.days = 0.95
  const g = makeAnimal(w, 'golem', 4, 43)
  Object.assign(g, { home: [4, 43], st: 'rest' })
  w.animals.push(g)
  p.max = 9000
  p.hp = 9000
  assert.ok(run(4, () => g.foe === 'me'), 'notices')
  g.hp = 700
  const arts = new Set<string>()
  const see = () => {
    for (const e of w.events) if (e.t === 'art') arts.add(e.art)
    w.events.length = 0
    return arts.size >= 5
  }
  run(60, see)
  assert.ok(arts.has('summon') && arts.has('gaze') && arts.size >= 5, [...arts].join(' '))
  hit(w, p, g, 99999)
  assert.ok(!w.animals.some((a) => a.sp === 'golem' || a.sp === 'sprite'))
  assert.ok([...w.piles.values()].some((q) => q.items.some((s) => s.id === 'star')))
  assert.ok(w.stoneBack > w.days + 1)
})

test('someone with a mind can best any beast they are ready for', () => {
  const { w } = arena()
  const fighter = (gear: Player['gear'], skill: number) => {
    const q = makePerson(w, { ...RAIDERS[1], id: 'x', band: 'settler', gear: {}, max: 100, skill, nerve: 0.7, post: [0, 0] }, [4, 30])
    q.gear = gear
    q.hp = maxHp(q)
    return q
  }
  const q = fighter({ hand: S('sword', 'iron', 'oak', 'fiber'), body: S('plate', 'iron', 'hideDeer', 'fiber'), head: S('helm', 'iron', 'hideDeer', 'fiber'), back: null, pack: null }, 35)
  w.players = [q]
  const a: Body = makeAnimal(w, 'bear', 4, 38)
  w.animals = [a]
  q.mind!.foe = a.id
  q.mind!.angry = 99
  a.foe = q.id
  for (let t = 0; t < 60 && a.hp > 0 && q.hp > 0; t += 1 / 30) w.tick(1 / 30)
  assert.ok(a.hp <= 0 && q.hp > 0, `${Math.round(q.hp)} against ${Math.round(a.hp)}`)
})
