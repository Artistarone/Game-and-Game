// Creatures. They eat, hunt, flee and breed whether or not anyone is watching.

import { clamp, range, turn } from './rng.ts'
import { SPECIES, NODES, type ItemId, type Species } from './data.ts'
import { KEEPER_ROUTE, RUINS, SPAWN } from './terrain.ts'
import { DAWN, HALL, MIST_GATES, MIST_SHORE, RIBS } from './lands.ts'
import { makeNode } from './populate.ts'
import { ARTS, type ArtId } from './arts.ts'
import { aura, begin, bound, girth, heal, hostile, isPerson, maxHp, pace, tickAuras, tickCast, type Aura, type Body, type Cast, type Ref } from './fight.ts'
import { felled, master, stir } from './law.ts'
import { tickShark } from './sea.ts'
import { darken, tickFox, tickHart, tickLurker, type Lead } from './mist.ts'
import { RIDES } from './rides.ts'
import { answer, lieDown, rest, tickDown } from './riding.ts'
import { josa, type Player, type World } from './world.ts'

export type AnimalState = 'idle' | 'graze' | 'walk' | 'flee' | 'hunt' | 'eat' | 'chase' | 'cast' | 'recover' | 'rest' | 'bow'

export interface Animal {
  id: number
  sp: Species
  x: number
  z: number
  dir: number
  hp: number
  /** 0 newborn, 1 grown. */
  age: number
  st: AnimalState
  /** Time left in this state. */
  t: number
  /** 0 full, 1 starving. */
  hunger: number
  tx: number
  tz: number
  prey: number | null
  /** Whoever it is fighting. */
  foe: Ref | null
  /** Hit by a person, so no longer afraid of fire. */
  angry: number
  speed: number
  hurt: number
  stuck: number
  kx: number
  kz: number
  /** Colour variation. */
  tint: number
  /** 0 to 1, how much it has got used to people who feed it. */
  trust?: number
  /** Whoever won it over. It follows, carries or fights for that person. */
  owner?: string | null
  /** Told to wait where it is. */
  stay?: boolean
  /** Where it belongs. */
  home?: [number, number]
  /** Larger than its kind, and harder to bring down. */
  big?: number
  /** Seconds it still lies there after it has had enough. */
  down?: number
  /** Whistled for: seconds left in which it looks for whoever called, and whether it has to go round something. */
  call?: number
  detour?: boolean
  /** From 0 to 100: how well it knows its person. */
  bond?: number
  /** Seconds of gallop it still has in it. */
  wind?: number
  /** What it is called. */
  name?: string
  /** The boat it stands on. */
  aboard?: number | null
  /** Seconds it stays beneath the sand, where nothing reaches it. */
  under?: number
  /** Passes for something that does not live. */
  guise?: boolean
  /** Shows somebody the way. */
  lead?: Lead | null
  auras: Aura[]
  cds: Record<string, number>
  cast: Cast | null
}

export interface Keeper {
  x: number
  z: number
  dir: number
  /** Next waypoint. */
  at: number
  st: 'walk' | 'rest' | 'sleep'
  t: number
  speed: number
  stride: number
  look: number
}

export function makeAnimal(w: World, sp: Species, x: number, z: number, age = 1): Animal {
  return {
    id: w.nextId++, sp, x, z, dir: w.rng() * 6.28, hp: SPECIES[sp].hp * (0.4 + 0.6 * age), age, st: 'idle', t: range(w.rng, 0, 4),
    hunger: w.rng() * 0.5, tx: x, tz: z, prey: null, foe: null, angry: 0, speed: 0, hurt: 0, stuck: 0, kx: 0, kz: 0, tint: w.rng(),
    auras: [], cds: {}, cast: null,
  }
}
const make = makeAnimal

/** The island a species lives on, once it has risen. */
const landOf = (w: World, sp: Species) => {
  const id = SPECIES[sp].land ?? 'home'
  const l = id === 'sea' ? undefined : w.terrain.land(id)
  return l?.ready ? l : undefined
}
/** A spot where a species lives, away from people. */
function haunt(w: World, sp: Species, away: number): [number, number] | null {
  const homes = SPECIES[sp].home as string[]
  const l = landOf(w, sp)
  if (!l) return null
  const R = l === w.terrain.home ? 95 : 112
  for (let k = 0; k < 240; k++) {
    const x = l.ox + range(w.rng, -R, R)
    const z = l.oz + range(w.rng, -R, R)
    if (!homes.includes(w.terrain.biome(x, z)) || !w.terrain.canStand(x, z) || w.floorAt(x, z)) continue
    if (w.players.some((p) => Math.hypot(p.x - x, p.z - z) < away)) continue
    if (l !== w.terrain.home) {
      // Whoever has just come ashore is given time to look round.
      if (SPECIES[sp].fierce && LANDINGS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) continue
      return [x, z]
    }
    if (SPECIES[sp].fierce && Math.hypot(x - SPAWN.x, z - SPAWN.z) < 70) continue
    if (sp === 'bear' && Math.hypot(x - RUINS.x, z - RUINS.z) < 34) continue
    if (w.village && Math.hypot(x - w.village[0], z - w.village[1]) < YARD) continue
    return [x, z]
  }
  return null
}
/** Places on the other islands that the fierce ones keep away from. */
const LANDINGS: [number, number, number][] = [[480 - 93, 130 - 8, 30], [480 + 9, 130 - 6, 30], [480 + RIBS.x, 130 + RIBS.z, 26], [-90 + 8, -520 + 92, 34], [-90 + 24, -520 + 64, 24], [-90 + 47, -520 + 27, 16], [-90 + HALL.x, -520 + HALL.z, 26],
  [-560 + MIST_SHORE.x, -260 + MIST_SHORE.z, 22], ...MIST_GATES.map((g): [number, number, number] => [-560 + g.x, -260 + g.z, 13])]
/** Metres around the village that wild animals leave to people. */
const YARD = 20
/** Whether a step would take a wild one into the village, or no further out of it. */
function lived(w: World, a: Animal, x: number, z: number): boolean {
  if (!w.village) return false
  const [vx, vz] = w.village
  const d = Math.hypot(x - vx, z - vz)
  return d < YARD && d <= Math.hypot(a.x - vx, a.z - vz)
}
/** Leads the wild ones off a piece of ground on which people have just settled. */
export function shoo(w: World, x: number, z: number, r: number) {
  for (const a of w.animals) {
    if (a.owner || a.home || Math.hypot(a.x - x, a.z - z) > r) continue
    const at = haunt(w, a.sp, 30)
    if (at) Object.assign(a, { x: at[0], z: at[1], tx: at[0], tz: at[1], st: 'idle', t: 1 })
  }
}

const HERDS: [Species, number][] = [['rabbit', 13], ['deer', 7], ['boar', 5], ['wolf', 5], ['moose', 3], ['horse', 5], ['runner', 5], ['scorpion', 6], ['mammoth', 4], ['frostwolf', 5], ['seal', 6], ['lurker', 6], ['fox', 3], ['hare', 9]]
/** Brings life to an island on which nothing lives yet. */
export function populateAnimals(w: World, land = 'home') {
  for (const [sp, n] of HERDS) if ((SPECIES[sp].land ?? 'home') === land && !w.animals.some((a) => a.sp === sp && !a.owner)) {
    let first: [number, number] | null = null
    for (let i = 0; i < n; i++) {
      const at: [number, number] | null = (sp === 'horse' && first && beside(w, first)) || haunt(w, sp, 0)
      first ??= at
      if (at) w.animals.push(make(w, sp, at[0], at[1]))
    }
    crown(w, sp)
  }
  for (const a of w.animals) if (a.sp === 'lurker') a.guise = true
  settleBeasts(w)
}
/** Kinds that came to the first island after somebody had already made it their home. */
export function newcomers(w: World) {
  if (w.animals.some((a) => a.sp === 'horse')) return
  let first: [number, number] | null = null
  for (let i = 0; i < 5; i++) {
    const at: [number, number] | null = (first && beside(w, first)) || haunt(w, 'horse', 0)
    first ??= at
    if (at) w.animals.push(make(w, 'horse', at[0], at[1]))
  }
}
/** Close by one of its kind, for those that live in herds. */
function beside(w: World, [x, z]: [number, number]): [number, number] | null {
  for (let k = 0; k < 20; k++) {
    const [a, d] = [w.rng() * 6.283, range(w.rng, 2.5, 7)]
    const [px, pz] = [x + Math.sin(a) * d, z + Math.cos(a) * d]
    if (w.terrain.canStand(px, pz) && w.terrain.h(px, pz) > 0.3 && !w.floorAt(px, pz) && !w.blocked(px, pz)) return [px, pz]
  }
  return null
}
/** Of those that are too small to carry anybody there is always one that is not: it leads the others. */
function crown(w: World, sp: Species) {
  const R = RIDES[sp]
  if (!R || R.needs < 1) return
  const all = w.animals.filter((a) => a.sp === sp && !a.owner && a.age >= 0.95)
  if (!all.length || all.some((a) => (a.big ?? 1) >= R.needs)) return
  const a = all[Math.floor(w.rng() * all.length)]
  a.big = R.size
  a.hp = maxHp(a)
}

/** Lies in wait, or sits and dreams, in one place until somebody comes. */
function lair(w: World, sp: Species, x: number, z: number) {
  const l = landOf(w, sp)
  if (!l || w.animals.some((a) => a.sp === sp) || w.days < (w.beastBack[sp] ?? 0)) return
  const a = make(w, sp, l.ox + x, l.oz + z)
  Object.assign(a, { home: [a.x, a.z], dir: 0, st: 'rest' })
  if (sp === 'worm') a.under = DEEP
  // The one after the one that was struck down is young, and so is its sun.
  if (sp === 'hart' && w.beastBack.hart) {
    a.age = 0.1
    a.hp = maxHp(a)
  }
  w.animals.push(a)
}
/** Far down in the sand. */
export const DEEP = 9999
/** The great ones: a bear in the pines, the heap of stones in the ruins, and one on each island across the sea. */
export function settleBeasts(w: World) {
  lair(w, 'worm', RIBS.x, RIBS.z)
  lair(w, 'giant', HALL.x, HALL.z)
  lair(w, 'hart', DAWN.x, DAWN.z)
  if (!w.animals.some((a) => a.sp === 'bear')) {
    const at = haunt(w, 'bear', 30)
    if (at) w.animals.push(make(w, 'bear', at[0], at[1]))
  }
  if (!w.animals.some((a) => a.sp === 'golem') && w.days >= w.stoneBack) {
    const g = make(w, 'golem', RUINS.x, RUINS.z)
    g.home = [RUINS.x, RUINS.z]
    g.dir = 0
    g.st = 'rest'
    w.animals.push(g)
  }
}
/** Small ones that get up when the great one calls. */
export function wakeStones(w: World, by: Animal, n: number) {
  for (let i = 0; i < n; i++) {
    const a = by.dir + (i / n) * 6.283 + 0.5
    const [x, z] = [by.x + Math.sin(a) * 3.6, by.z + Math.cos(a) * 3.6]
    if (!w.stands(x, z)) continue
    const q = make(w, 'sprite', x, z)
    Object.assign(q, { home: by.home, foe: by.foe, st: 'recover', t: 0.9, dir: a })
    w.animals.push(q)
    w.emit({ t: 'fx', k: 'rise', x, z, r: 1 })
  }
}

/** For the maker's tools: a tame mount, brought to someone's side. */
export function summonMount(w: World, p: Player, sp: Species = 'horse') {
  if (p.ride) w.dismount(p)
  let a = w.animals.find((q) => q.sp === sp && q.owner === p.id && (q.aboard ?? null) === null)
  if (!a) w.animals.push((a = make(w, sp, p.x, p.z)))
  Object.assign(a, { owner: p.id, trust: 1, big: Math.max(a.big ?? 1, RIDES[sp]?.size ?? 1), bond: Math.max(a.bond ?? 0, 20), down: 0, wind: undefined, angry: 0, foe: null, prey: null, speed: 0, st: 'idle', t: 3 })
  a.hp = maxHp(a)
  for (let k = 0; k < 16; k++) {
    const turn = p.dir + 0.7 + k * 0.8
    const [x, z] = [p.x + Math.sin(turn) * 2.6, p.z + Math.cos(turn) * 2.6]
    if (k < 15 && (!w.terrain.canStand(x, z) || w.floorAt(x, z))) continue
    Object.assign(a, { x, z, tx: x, tz: z, dir: turn + Math.PI / 2 })
    return
  }
}

export function set(a: Animal, st: AnimalState, t: number) {
  a.st = st
  a.t = t
}

/** Walks towards a point; returns true once there. */
export function head(w: World, a: Animal, x: number, z: number, speed: number, dt: number, near = 0.6): boolean {
  const dx = x - a.x
  const dz = z - a.z
  const d = Math.hypot(dx, dz)
  if (d < near) {
    a.speed = 0
    return true
  }
  // Turn like a body, not like a compass.
  const want = Math.atan2(dx, dz) + (a.stuck > 0.25 ? 1.3 * Math.sign(a.tint - 0.5) : 0)
  a.dir += clamp(turn(a.dir, want), -7 * dt, 7 * dt)
  const v = speed * pace(a) * (0.55 + 0.45 * Math.max(0, Math.cos(turn(a.dir, want)))) * (0.75 + 0.25 * a.age)
  const went = w.slide(a, Math.sin(a.dir) * v * dt, Math.cos(a.dir) * v * dt, SPECIES[a.sp].radius * 0.8, a.sp === 'shark' ? 'fish' : 'beast')
  a.speed = dt > 0 ? went / dt : 0
  if (went < v * dt * 0.3) a.stuck += dt
  else a.stuck = Math.max(0, a.stuck - dt * 1.5)
  return false
}

export function wander(w: World, a: Animal, r: number) {
  for (let k = 0; k < 12; k++) {
    const g = a.dir + range(w.rng, -1.9, 1.9)
    const d = range(w.rng, r * 0.35, r)
    const x = a.x + Math.sin(g) * d
    const z = a.z + Math.cos(g) * d
    if (w.terrain.canStand(x, z) && w.terrain.h(x, z) > 0.25 && !w.floorAt(x, z) && !lived(w, a, x, z)) {
      a.tx = x
      a.tz = z
      set(a, 'walk', 9)
      return
    }
  }
  a.dir += Math.PI * range(w.rng, 0.6, 1.4)
  set(a, 'idle', 1)
}

export function away(a: Animal, x: number, z: number, w: World) {
  const g = Math.atan2(a.x - x, a.z - z)
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
    const tx = a.x + Math.sin(g + off) * 10
    const tz = a.z + Math.cos(g + off) * 10
    if (w.terrain.canStand(tx, tz) && w.terrain.h(tx, tz) > 0.1) {
      a.tx = tx
      a.tz = tz
      return
    }
  }
  a.tx = a.x + Math.sin(g + 3) * 6
  a.tz = a.z + Math.cos(g + 3) * 6
}

function nearestPerson(w: World, a: Animal): [Player | null, number] {
  let best: Player | null = null
  let bd = Infinity
  for (const p of w.players) {
    if (p.dead) continue
    const d = Math.hypot(p.x - a.x, p.z - a.z) * (aura(p, 'hidden') ? 5 : 1)
    if (d < bd) {
      bd = d
      best = p
    }
  }
  return [best, bd]
}

/** Fire keeps wolves off. */
function fireNear(w: World, x: number, z: number, r: number): { x: number; z: number } | null {
  for (const s of w.propsNear(x, z, r)) if ((s.piece === 'campfire' || s.piece === 'lamp' || s.piece === 'moonlamp') && Math.hypot(s.x - x, s.z - z) < (s.piece === 'lamp' ? r * 0.6 : r)) return s
  for (const p of w.players) if (p.gear.hand?.id === 'torch' && Math.hypot(p.x - x, p.z - z) < r * 0.7) return p
  return null
}

/** What a creature makes of being struck. */
export function provoke(w: World, a: Animal, by: Body) {
  if (a.guise) {
    a.guise = false
    w.emit({ t: 'fx', k: 'wakes', x: a.x, z: a.z, r: 1.8, who: a.id })
  }
  if (!a.cast) w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'hurt' })
  if (a.owner) {
    if (hostile(w, a, by) || by.id !== a.owner) a.foe = by.id
    if (a.st !== 'cast') set(a, 'chase', 12)
    return
  }
  a.trust = Math.max(0, (a.trust ?? 0) - 0.5)
  if (SPECIES[a.sp].dmg && a.age > 0.7) {
    // It stays with whoever it is already fighting, unless that one is far.
    const now = a.foe === null ? undefined : w.body(a.foe)
    if (a.sp === 'hart' && a.foe === null) w.emit({ t: 'boss', sp: a.sp, on: true, x: a.x, z: a.z })
    if (!now || w.rng() < 0.3 || Math.hypot(now.x - a.x, now.z - a.z) > 6) a.foe = by.id
    a.angry = 14
    if (!a.cast && a.st !== 'recover') set(a, 'chase', 14)
    // Wolves hunt together, a herd stands by its own, and the small stones follow the great one.
    const pack = wolfish(a.sp) || a.sp === 'mammoth' ? a.sp : a.sp === 'golem' || a.sp === 'sprite' ? 'sprite' : null
    if (pack) for (const q of w.animals) if (q !== a && q.sp === pack && !q.owner && q.foe === null && Math.hypot(q.x - a.x, q.z - a.z) < 16) {
      q.foe = by.id
      q.angry = 10
      set(q, 'chase', 12)
    }
  } else {
    away(a, by.x, by.z, w)
    set(a, 'flee', 5)
  }
}
/** The last blow. What it leaves goes to whoever struck it, or to that one's person. */
export function fellAnimal(w: World, a: Animal, by: Body | null) {
  // Those that belong to somebody get up again.
  if (a.owner && RIDES[a.sp] && w.players.concat(w.away).some((p) => p.id === a.owner && !p.mind)) return lieDown(w, a)
  const i = w.animals.indexOf(a)
  if (i >= 0) w.animals.splice(i, 1)
  const to = by && (isPerson(by) ? by : (w.players.find((p) => p.id === by.owner) ?? null))
  w.emit({ t: 'animalGone', id: a.id, sp: a.sp, x: a.x, z: a.z, by: to ? 'player' : 'wolf' })
  w.marks = w.marks.filter((m) => m.by !== a.id)
  w.emit({ t: 'unmark', by: a.id })
  const big = a.age > 0.7
  const left: { id: ItemId; n: number }[] = []
  for (const y of SPECIES[a.sp].drops) {
    const n = big ? Math.round(range(w.rng, y.n[0], y.n[1]) * (a.big ?? 1)) : 1
    if (n <= 0) continue
    if (to && !SPECIES[a.sp].boss) w.give(to, { id: y.id, n })
    else if (to || w.rng() < 0.5) left.push({ id: y.id, n })
  }
  if (left.length) w.leave(a.x, a.z, left, '')
  const p = master(w, by)
  if (p) {
    felled(w, p, a.sp)
    const { boss, name } = SPECIES[a.sp]
    stir(p, { fame: boss ? 20 : a.sp === 'bear' || a.sp === 'mammoth' ? 4 : 0.1 })
    if (boss && a.sp !== 'hart') w.tell(`${p.name}${josa(p.name, '이', '가')} ${name}${josa(name, '을', '를')} 쓰러뜨렸다.`)
  }
  if (to) {
    w.gain(to, 'fight', 2)
    if (to.mind) to.mind.kills++
    if (to.goal?.t === 'animal' && to.goal.id === a.id) to.goal = null
  }
  if (a.sp === 'golem') {
    w.stoneBack = w.days + 1.6
    for (const q of [...w.animals]) if (q.sp === 'sprite') fellAnimal(w, q, null)
  } else if (a.sp === 'hart') darken(w, p)
  else if (SPECIES[a.sp].boss) w.beastBack[a.sp] = w.days + 1.8
  if (SPECIES[a.sp].boss) w.emit({ t: 'boss', sp: a.sp, on: false, x: a.x, z: a.z })
}
/** Hunts in a pack, and shies away from fire. */
const wolfish = (sp: Species) => sp === 'wolf' || sp === 'frostwolf'
/** Runs before it fights. */
const SHY: Partial<Record<Species, number>> = { rabbit: 4.6, deer: 7.5, horse: 7, seal: 5, runner: 6.5, hare: 4.2 }
/** Small ones that hop. */
const hops = (sp: Species) => sp === 'rabbit' || sp === 'hare'

export function tickAnimals(w: World, dt: number) {
  const day = (dt / 840)
  for (const a of [...w.animals]) {
    if (!w.awake(a.x, a.z)) continue
    a.t -= dt
    a.hurt = Math.max(0, a.hurt - dt * 4)
    a.angry = Math.max(0, a.angry - dt)
    if (a.under) a.under = Math.max(0, a.under - dt)
    a.hunger = clamp(a.hunger + day * (wolfish(a.sp) || a.sp === 'bear' ? 1.5 : 2.6))
    if (a.age < 1) a.age = Math.min(1, a.age + day / (a.sp === 'hart' ? 5 : 1.1))
    if (a.down) {
      tickDown(w, a, dt)
      continue
    }
    tickAuras(w, a, dt)
    if (a.hp <= 0 || a.down) continue
    if (a.owner && RIDES[a.sp]) rest(a, dt, true)
    if (bound(a)) {
      a.speed = 0
      continue
    }
    if ((a.aboard ?? null) !== null) {
      // On deck it lies down and waits for land.
      if (!w.boats.has(a.aboard!)) a.aboard = null
      else {
        a.speed = 0
        a.st = 'rest'
        a.t = 2
        a.foe = null
      }
    } else if (a.cast) tickArt(w, a, dt)
    else if (a.call && answer(w, a, dt)) continue
    else if (a.sp === 'shark') tickShark(w, a, dt)
    else if (a.sp === 'worm') tickWorm(w, a, dt)
    else if (a.owner) tickTame(w, a, dt)
    else if (a.sp === 'lurker') tickLurker(w, a, dt)
    else if (a.sp === 'fox') tickFox(w, a, dt)
    else if (a.sp === 'hart') tickHart(w, a, dt)
    else if (SHY[a.sp] && a.foe === null) tickPrey(w, a, dt)
    else tickBeast(w, a, dt)
  }
  // The balance of the island, looked at a few times a day.
  if (Math.floor(w.days * 9) !== Math.floor((w.days - day) * 9)) balance(w)
}

/**
 * Creatures breed when there is room and food, and a few wander in when a kind
 * runs low. That keeps heavy hunting felt for days without emptying the island.
 */
export function balance(w: World) {
  settleBeasts(w)
  for (const sp of Object.keys(SPECIES) as Species[]) {
    const d = SPECIES[sp]
    const l = landOf(w, sp)
    if (!d.cap || !l || !w.awake(l.ox, l.oz)) continue
    const all = w.animals.filter((a) => a.sp === sp && !a.owner)
    if (all.length < d.floor) {
      const near = sp === 'horse' && all.length ? beside(w, [all[0].x, all[0].z]) : null
      const at = (near && !w.players.some((p) => Math.hypot(p.x - near[0], p.z - near[1]) < 34) && near) || haunt(w, sp, 34)
      if (at) w.animals.push(make(w, sp, at[0], at[1]))
      if (at && sp === 'lurker') w.animals.at(-1)!.guise = true
      continue
    }
    crown(w, sp)
    const fed = all.filter((a) => a.age >= 1 && a.hunger < 0.62)
    if (all.length < d.cap && fed.length > 1 && sp !== 'lurker') {
      const quick = hops(sp) ? 0.75 : sp === 'mammoth' ? 0.08 : 0.2
      if (w.rng() < quick * (1 - all.length / d.cap)) {
        const m = fed[Math.floor(w.rng() * fed.length)]
        w.animals.push(make(w, sp, m.x + 0.4, m.z + 0.4, 0))
        m.hunger = Math.min(1, m.hunger + 0.25)
      }
    }
  }
}

function tickPrey(w: World, a: Animal, dt: number) {
  const d = SPECIES[a.sp]
  const [p, pd] = nearestPerson(w, a)
  const shy = SHY[a.sp]!
  // People who move slowly get closer, and closer still those who hold something out to it.
  const kind = p?.goal?.t === 'animal' && p.goal.id === a.id && !p.goal.hit
  const scare = !p || kind || p.gear.head?.id === 'crown' ? 0 : shy * (p.speed > 3 ? 1 : 0.62)
  let threat: { x: number; z: number } | null = p && pd < scare ? p : null
  if (!threat) for (const q of w.animals) if (wolfish(q.sp) && !q.owner && Math.hypot(q.x - a.x, q.z - a.z) < 8) {
    threat = q
    break
  }
  if (threat && a.st !== 'flee') {
    away(a, threat.x, threat.z, w)
    set(a, 'flee', range(w.rng, 2, 3.4))
    if (!hops(a.sp)) w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'alarm' })
    // Where one of the herd runs, all of them run.
    if (a.sp === 'horse') for (const q of w.animals) if (q !== a && q.sp === 'horse' && !q.owner && q.foe === null && q.st !== 'flee' && Math.hypot(q.x - a.x, q.z - a.z) < 14) {
      Object.assign(q, { tx: a.tx + q.x - a.x, tz: a.tz + q.z - a.z })
      set(q, 'flee', a.t)
    }
  }
  if (kind && !threat && p && pd < 9 && a.st !== 'flee') return regard(a, p, dt)
  switch (a.st) {
    case 'flee':
      if (head(w, a, a.tx, a.tz, d.speed, dt, 1.2) || a.stuck > 0.6) {
        if (threat) away(a, threat.x, threat.z, w)
        else set(a, 'idle', 1.2)
        a.stuck = 0
      }
      if (a.t <= 0 && !threat) set(a, 'idle', range(w.rng, 0.8, 2))
      break
    case 'walk':
      if (head(w, a, a.tx, a.tz, hops(a.sp) ? 2.1 : a.sp === 'runner' ? 1.9 : a.sp === 'seal' ? 0.8 : 1.35, dt) || a.t <= 0 || a.stuck > 0.8) {
        a.stuck = 0
        if (a.hunger > 0.25) set(a, 'graze', range(w.rng, 4, 8))
        else set(a, 'idle', range(w.rng, 1.5, 5))
      }
      break
    case 'graze':
      a.speed = 0
      a.hunger = Math.max(0, a.hunger - dt * 0.09)
      if (a.t <= 0) set(a, 'idle', range(w.rng, 0.6, 2.5))
      break
    default:
      a.speed = 0
      if (a.t <= 0) {
        const mate = a.sp === 'horse' ? w.animals.find((q) => q.sp === 'horse' && !q.owner && q.id > a.id) : undefined
        if (w.night && w.rng() < 0.6) set(a, 'rest', range(w.rng, 5, 12))
        else if (mate && Math.hypot(mate.x - a.x, mate.z - a.z) > 9) {
          // They keep together.
          const way = w.route('beast', a.x, a.z, mate.x, mate.z, 4, 3000)
          const next = way[Math.min(3, way.length - 1)] ?? [mate.x, mate.z]
          ;[a.tx, a.tz] = [next[0] + range(w.rng, -2, 2), next[1] + range(w.rng, -2, 2)]
          set(a, 'walk', 9)
        } else wander(w, a, hops(a.sp) ? 7 : a.sp === 'seal' ? 5 : 11)
      }
  }
}

/** One that has been won over keeps close to its person, fights beside them and grazes when they stay. */
function tickTame(w: World, a: Animal, dt: number) {
  const p = w.players.find((q) => q.id === a.owner)
  const d = p && !p.dead ? Math.hypot(p.x - a.x, p.z - a.z) : 999
  if (p && a.hp < maxHp(a) && w.now - p.hurtAt > 8) heal(w, a, dt * 2.5, true)
  if (p && MOVES[a.sp] && a.age > 0.7 && !a.stay) {
    // It goes for whoever its person fights, or whoever goes for its person.
    if (a.foe === null && d < 18) {
      const g = p.goal && (p.goal.t === 'animal' || p.goal.t === 'person') && p.heat > 0 ? w.body(p.goal.id) : undefined
      if (g && hostile(w, p, g)) a.foe = g.id
      else for (const q of w.animals) if (q.foe === p.id && !q.owner && Math.hypot(q.x - p.x, q.z - p.z) < 14) a.foe = q.id
      if (a.foe === null) for (const q of w.players) if (q.mind?.foe === p.id && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < 14) a.foe = q.id
    }
    if (a.foe !== null) {
      const foe = w.body(a.foe)
      if (!foe || foe.hp <= 0 || (isPerson(foe) && foe.dead > 0) || d > 24) a.foe = null
      else return fight(w, a, foe, dt)
    }
  }
  if (a.stay) {
    if (a.st === 'chase' || a.st === 'walk') set(a, 'idle', 2)
    a.speed = 0
    if (a.t <= 0) set(a, a.st === 'rest' ? 'idle' : 'rest', range(w.rng, 6, 14))
    return
  }
  const far = a.st === 'chase' ? 4.5 : 10
  if (p && d > far && d < 90) {
    if (a.st !== 'chase') set(a, 'chase', 0)
    const v = d > 16 ? SPECIES[a.sp].speed * 1.15 : 3.2
    if (a.stuck > 0.6 || a.t > 0) {
      // Around whatever is in the way.
      if (a.t <= 0) {
        const way = w.route('beast', a.x, a.z, p.x, p.z, 3)
        const next = way[Math.min(2, way.length - 1)] ?? [p.x, p.z]
        a.tx = next[0]
        a.tz = next[1]
        a.t = 1.6
        a.stuck = 0
      }
      head(w, a, a.tx, a.tz, v, dt, 0.8)
    } else head(w, a, p.x, p.z, v, dt, 3)
    return
  }
  if (a.st === 'chase') set(a, 'idle', range(w.rng, 0.6, 1.6))
  if (a.st === 'walk') {
    if (head(w, a, a.tx, a.tz, 1.3, dt) || a.t <= 0 || a.stuck > 0.8) {
      a.stuck = 0
      set(a, 'graze', range(w.rng, 4, 9))
    }
    return
  }
  a.speed = 0
  if (a.t > 0) return
  if (a.st === 'idle' && w.rng() < 0.45) set(a, w.night || MOVES[a.sp]?.includes('bite') ? 'rest' : 'graze', range(w.rng, 5, 11))
  else if (w.rng() < 0.4) wander(w, a, 4)
  else set(a, 'idle', range(w.rng, 2, 5))
}

/** What each kind can do, the rarest first. */
const MOVES: Partial<Record<Species, ArtId[]>> = {
  wolf: ['howl', 'bite'],
  boar: ['toss', 'gore'],
  moose: ['stamp', 'antlers', 'gore'],
  bear: ['bearRoar', 'pounce', 'claws'],
  golem: ['summon', 'gaze', 'rings', 'hail', 'slab', 'pound'],
  sprite: ['bump'],
  runner: ['talons'],
  horse: ['stamp'],
  scorpion: ['sting', 'pincer'],
  worm: ['sandBreath', 'dive', 'spit', 'gulp'],
  mammoth: ['trample', 'stampede', 'tusks'],
  frostwolf: ['howl', 'bite'],
  giant: ['whiteout', 'frostBreath', 'iceRain', 'leapCrush', 'snowball', 'crush'],
  lurker: ['rootSnare', 'rootLine', 'trunkSlam'],
  hart: ['noon', 'daybreak', 'sunfall', 'sunCharge', 'hornSweep'],
}
function choose(w: World, a: Animal, foe: Body): ArtId | null {
  const d = Math.hypot(foe.x - a.x, foe.z - a.z)
  const left = a.hp / maxHp(a)
  for (const id of MOVES[a.sp] ?? []) {
    if (a.cds[id]) continue
    const [lo, hi] = ARTS[id].use ?? [0, 3]
    if (d < lo || d > hi + girth(foe)) continue
    if (id === 'howl' && (left > 0.8 || w.animals.filter((q) => q.sp === a.sp && q.foe !== null && Math.hypot(q.x - a.x, q.z - a.z) < 14).length < 2)) continue
    if (id === 'bearRoar' && left > 0.7) continue
    if ((id === 'gaze' || id === 'whiteout' || id === 'sandBreath' || id === 'noon') && left > 0.62) continue
    // It does not go down again right away while someone is within reach of its jaws.
    if (id === 'dive' && d < 6 && w.rng() < 0.7) continue
    if (id === 'summon' && (left > 0.78 || w.animals.filter((q) => q.sp === 'sprite').length > 1)) continue
    if ((id === 'stamp' || id === 'rings' || id === 'hail' || id === 'iceRain' || id === 'spit' || id === 'sunfall' || id === 'daybreak') && w.rng() < 0.35) continue
    return id
  }
  return null
}
export function strikeOut(w: World, a: Animal, id: ArtId, foe: Body) {
  a.speed = 0
  a.stuck = 0
  a.cast = begin(w, a, id, foe.x, foe.z)
  a.cast.foe = foe.id
  a.st = 'cast'
}
/** Runs what it has begun. */
function tickArt(w: World, a: Animal, dt: number) {
  const c = a.cast!
  const v = tickCast(w, a, c, dt)
  if (v) {
    const went = w.slide(a, v[0] * dt, v[1] * dt, SPECIES[a.sp].radius * 0.8, a.sp === 'shark' ? 'fish' : 'beast')
    const want = Math.hypot(v[0], v[1]) * dt
    a.speed = dt > 0 ? went / dt : 0
    a.stuck = went < want * 0.35 ? a.stuck + dt : 0
  } else {
    a.speed = 0
    // While it gathers itself, the heavy ones still turn a little.
    const foe = c.foe !== undefined && w.body(c.foe)
    if (foe && a.sp === 'golem' && c.art === 'rings') a.dir += clamp(turn(a.dir, Math.atan2(foe.x - a.x, foe.z - a.z)), -dt, dt)
  }
}
/** Closes in, circles, and strikes when it can. */
export function fight(w: World, a: Animal, foe: Body, dt: number) {
  const d = SPECIES[a.sp]
  const fd = Math.hypot(foe.x - a.x, foe.z - a.z)
  if (a.st === 'recover') {
    a.speed = 0
    if (a.t <= 0) set(a, 'chase', 14)
    return
  }
  if (a.st !== 'chase') set(a, 'chase', 14)
  const id = choose(w, a, foe)
  if (id && (fd < 5 || ARTS[id].aim === 'self' || w.sees('beast', a.x, a.z, foe.x, foe.z))) return strikeOut(w, a, id, foe)
  if (a.stuck > 0.5) {
    const way = w.route('beast', a.x, a.z, foe.x, foe.z, 1.5)
    const next = way[Math.min(1, way.length - 1)]
    if (next) {
      a.tx = next[0]
      a.tz = next[1]
    }
    if (a.stuck > 3) {
      a.foe = null
      a.stuck = 0
      return set(a, 'idle', 3)
    }
    head(w, a, a.tx, a.tz, d.speed, dt, 0.4)
    return
  }
  const near = d.radius + girth(foe) + 0.7
  if (wolfish(a.sp) && a.cds.bite && fd < 6) {
    // Round the prey, just out of reach.
    const side = a.tint > 0.5 ? 1 : -1
    const g = Math.atan2(a.x - foe.x, a.z - foe.z) + side * 0.7
    head(w, a, foe.x + Math.sin(g) * 3.3, foe.z + Math.cos(g) * 3.3, d.speed * 0.62, dt, 0.3)
  } else if (head(w, a, foe.x, foe.z, d.speed, dt, near)) a.dir += clamp(turn(a.dir, Math.atan2(foe.x - a.x, foe.z - a.z)), -5 * dt, 5 * dt)
}

/** The one under the sand. It never walks: it goes down and comes up again somewhere else. */
function tickWorm(w: World, a: Animal, dt: number) {
  const [hx, hz] = a.home!
  const foe = a.foe === null ? undefined : w.body(a.foe)
  if (foe) {
    const gone = foe.hp <= 0 || (isPerson(foe) && foe.dead > 0) || Math.hypot(foe.x - hx, foe.z - hz) > 34 || !w.terrain.canStand(foe.x, foe.z)
    if (!gone) {
      if (a.st === 'recover') {
        if (a.t <= 0) set(a, 'chase', 14)
        return
      }
      a.dir += clamp(turn(a.dir, Math.atan2(foe.x - a.x, foe.z - a.z)), -1.9 * dt, 1.9 * dt)
      const id = a.t > 13.4 ? null : choose(w, a, foe)
      if (id && Math.abs(turn(a.dir, Math.atan2(foe.x - a.x, foe.z - a.z))) < 0.9) strikeOut(w, a, id, foe)
      else if (a.t <= 0) set(a, 'chase', 14)
      return
    }
    a.foe = null
    const [q, qd] = nearestPerson(w, a)
    if (q && qd < 16 && Math.hypot(q.x - hx, q.z - hz) < 30) {
      a.foe = q.id
      return
    }
    w.emit({ t: 'fx', k: 'burrow', x: a.x, z: a.z, r: 3, who: a.id })
    w.emit({ t: 'boss', sp: a.sp, on: false, x: a.x, z: a.z })
    a.st = 'rest'
    a.under = DEEP
  }
  // It drifts back home through the sand, and its wounds close.
  a.under = DEEP
  a.st = 'rest'
  const d = Math.hypot(hx - a.x, hz - a.z)
  if (d > 0.5) {
    a.x += ((hx - a.x) / d) * 3 * dt
    a.z += ((hz - a.z) / d) * 3 * dt
  }
  heal(w, a, dt * 45, true)
  for (const p of w.players) {
    if (p.dead || p.aboard !== null) continue
    // It feels steps. Whoever walks softly comes much closer.
    if (Math.hypot(p.x - a.x, p.z - a.z) > (p.speed > 3 || p.act.k === 'roll' ? 13 : 5)) continue
    a.foe = p.id
    a.cds = { spit: 4, sandBreath: 9 }
    a.st = 'cast'
    a.cast = begin(w, a, 'dive', p.x, p.z)
    a.cast.foe = p.id
    w.emit({ t: 'boss', sp: a.sp, on: true, x: a.x, z: a.z })
    w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'attack' })
    return
  }
}

/** It has seen the hand that is held out, and looks at who it belongs to. */
function regard(a: Animal, p: Player, dt: number) {
  a.speed = 0
  a.dir += clamp(turn(a.dir, Math.atan2(p.x - a.x, p.z - a.z)), -2.4 * dt, 2.4 * dt)
  if (a.st !== 'eat') set(a, 'idle', Math.max(a.t, 1.2))
}
/** From how far each kind takes offence, by day and by night. */
const NERVE: Partial<Record<Species, [number, number]>> = { wolf: [6.5, 12], frostwolf: [9, 13], bear: [7, 7], golem: [0, 9], sprite: [14, 14], scorpion: [6, 8], giant: [11, 11] }
function tickBeast(w: World, a: Animal, dt: number) {
  const d = SPECIES[a.sp]
  const wolf = wolfish(a.sp)
  const great = a.sp === 'golem' || a.sp === 'giant'
  const stone = great || a.sp === 'sprite'
  const [p, pd] = nearestPerson(w, a)

  // Even a fierce one waits and sees if somebody comes slowly and has brought it something to eat.
  if (p && pd < 10 && a.st !== 'flee' && p.goal?.t === 'animal' && p.goal.id === a.id && !p.goal.hit && !p.goal.sly && w.treat(p, a)) {
    if (a.st !== 'idle' && a.st !== 'eat') w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'alarm' })
    return regard(a, p, dt)
  }
  // Notice people.
  if (d.fierce && a.foe === null && p && a.age > 0.7 && a.st !== 'flee') {
    const nerve = (NERVE[a.sp] ?? [8, 8])[w.night ? 1 : 0]
    // Whoever comes softly from behind gets much closer.
    const sly = p.goal?.t === 'animal' && p.goal.id === a.id && !!p.goal.sly
    if (pd < nerve * (sly ? (Math.abs(turn(a.dir, Math.atan2(p.x - a.x, p.z - a.z))) < 1.2 ? 0.5 : 0) : 1) && !(wolf && fireNear(w, p.x, p.z, 7)) && !(p.gear.head?.id === 'crown' && !d.boss && a.sp !== 'sprite') && (stone || w.sees('beast', a.x, a.z, p.x, p.z))) {
      a.foe = p.id
      set(a, 'chase', 14)
      w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'attack' })
      if (great) {
        set(a, 'recover', 1.6)
        w.emit({ t: 'boss', sp: a.sp, on: true, x: a.x, z: a.z })
      }
    }
  }
  const foe = a.foe === null ? undefined : w.body(a.foe)
  const home = a.home
  const lost = foe && (foe.hp <= 0 || (isPerson(foe) && (foe.dead > 0 || !!aura(foe, 'hidden'))) || Math.hypot(foe.x - a.x, foe.z - a.z) > 26 || (home && Math.hypot(foe.x - home[0], foe.z - home[1]) > 27))
  if (a.foe !== null && (!foe || lost)) {
    a.foe = null
    set(a, 'idle', 1)
    // Another one close by will do.
    const [q, qd] = nearestPerson(w, a)
    if (q && qd < 12 && a.angry > 0 && d.fierce) a.foe = q.id
  }
  const fire = wolf && !a.angry ? fireNear(w, a.x, a.z, 7) : null
  if (fire && a.st !== 'flee') {
    away(a, fire.x, fire.z, w)
    set(a, 'flee', 2.2)
    a.foe = null
  }
  if (a.st === 'flee') {
    if (head(w, a, a.tx, a.tz, d.speed * 0.8, dt, 1) || a.t <= 0) set(a, 'idle', 1)
    return
  }
  if (foe && a.foe !== null) return fight(w, a, foe, dt)

  // The old stones go back to where they lay, and lie there.
  if (stone && home) {
    if (Math.hypot(home[0] - a.x, home[1] - a.z) > (great ? 0.7 : 5)) {
      if (head(w, a, home[0], home[1], d.speed * 0.7, dt, 0.6)) a.stuck = 0
      a.st = 'walk'
      return
    }
    a.speed = 0
    if (great) a.dir += clamp(turn(a.dir, 0), -1.2 * dt, 1.2 * dt)
    if (a.st !== 'rest') set(a, 'rest', 0)
    heal(w, a, dt * 30, true)
    if (a.sp === 'sprite' && !w.animals.some((q) => q.sp === 'golem' && q.foe !== null)) fellAnimal(w, a, null)
    return
  }

  switch (a.st) {
    case 'recover':
      a.speed = 0
      if (a.t <= 0) set(a, 'idle', 1.5)
      return
    case 'hunt': {
      const prey = w.animals.find((q) => q.id === a.prey)
      if (!prey || a.t <= 0) {
        a.prey = null
        return set(a, 'rest', 5)
      }
      if (head(w, a, prey.x, prey.z, d.speed * 1.07, dt, 0.9)) {
        w.animals.splice(w.animals.indexOf(prey), 1)
        w.emit({ t: 'animalGone', id: prey.id, sp: prey.sp, x: prey.x, z: prey.z, by: 'wolf' })
        a.prey = null
        a.hunger = prey.sp === 'deer' || prey.sp === 'seal' ? 0 : 0.2
        set(a, 'eat', 7)
      }
      return
    }
    case 'walk':
      if (head(w, a, a.tx, a.tz, wolf ? 1.9 : a.sp === 'bear' || a.sp === 'scorpion' ? 1.5 : 1.1, dt) || a.t <= 0 || a.stuck > 0.8) {
        a.stuck = 0
        set(a, !wolf && a.sp !== 'scorpion' && a.hunger > 0.2 ? 'graze' : 'idle', range(w.rng, 2, 6))
      }
      return
    case 'graze':
    case 'eat':
      a.speed = 0
      if (!wolf) a.hunger = Math.max(0, a.hunger - dt * 0.09)
      if (a.t <= 0) set(a, 'idle', 1.5)
      return
    default:
      a.speed = 0
      if (a.st === 'chase') set(a, 'idle', 1)
      if (a.t > 0) return
      if (a.hp < maxHp(a) && a.angry <= 0) a.hp = Math.min(maxHp(a), a.hp + maxHp(a) * 0.12)
      if (wolf && a.hunger > 0.7) {
        let best: Animal | null = null
        let bd = 30
        for (const q of w.animals) if (!q.owner && (q.sp === 'rabbit' || (q.sp === 'deer' && a.hunger > 0.85) || (q.sp === 'seal' && a.sp === 'frostwolf'))) {
          const e = Math.hypot(q.x - a.x, q.z - a.z)
          if (e < bd) {
            bd = e
            best = q
          }
        }
        if (best) {
          a.prey = best.id
          return set(a, 'hunt', 7)
        }
      }
      if (wolf && w.night && w.rng() < 0.12) w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'call' })
      wander(w, a, wolf ? 16 : a.sp === 'bear' ? 14 : 8)
  }
}
export const canFight = (sp: Species) => !!MOVES[sp]

// -------------------------------------------------------------------- the Keeper

export function makeKeeper(): Keeper {
  const i = 8
  return { x: KEEPER_ROUTE[i][0], z: KEEPER_ROUTE[i][1], dir: 0, at: i + 1, st: 'walk', t: 0, speed: 0, stride: 0, look: 0 }
}

export function tickKeeper(w: World, dt: number) {
  const k = w.keeper
  k.t -= dt
  const n = KEEPER_ROUTE.length
  if (w.night && k.st !== 'sleep') {
    k.st = 'sleep'
    k.speed = 0
  }
  if (!w.night && k.st === 'sleep') {
    k.st = 'walk'
    w.emit({ t: 'cry', sp: 'keeper', x: k.x, z: k.z, mood: 'call' })
  }
  if (k.st === 'sleep') return
  // It waits when someone stands in front of it.
  let watching = 0
  for (const p of w.players) {
    const d = Math.hypot(p.x - k.x, p.z - k.z)
    const side = turn(k.dir, Math.atan2(p.x - k.x, p.z - k.z))
    if (d < 6.5 && Math.abs(side) < 1.5) watching = side
    if (d < 5.2 && Math.abs(side) < 0.6 && k.st === 'walk') {
      k.st = 'rest'
      k.t = 3.5
      w.emit({ t: 'cry', sp: 'keeper', x: k.x, z: k.z, mood: 'call' })
    }
  }
  k.look += (clamp(watching, -0.9, 0.9) - k.look) * clamp(dt * 1.6)
  if (k.st === 'rest') {
    k.speed = Math.max(0, k.speed - dt * 0.8)
    if (k.t <= 0) k.st = 'walk'
    return
  }
  const [tx, tz] = KEEPER_ROUTE[k.at % n]
  const d = Math.hypot(tx - k.x, tz - k.z)
  if (d < 0.8) {
    k.at = (k.at + 1) % n
    if (w.rng() < 0.12) {
      k.st = 'rest'
      k.t = range(w.rng, 6, 13)
    }
    return
  }
  k.dir += clamp(turn(k.dir, Math.atan2(tx - k.x, tz - k.z)), -0.32 * dt, 0.32 * dt)
  k.speed = Math.min(0.95, k.speed + dt * 0.5)
  k.x += Math.sin(k.dir) * k.speed * dt
  k.z += Math.cos(k.dir) * k.speed * dt
  const was = Math.floor(k.stride)
  k.stride += (k.speed * dt) / 1.35
  if (Math.floor(k.stride) !== was) {
    w.emit({ t: 'stomp', x: k.x, z: k.z })
    // Flowers open where it has stepped.
    if (Math.floor(k.stride) % 5 === 0) bloom(w, k)
  }
}

function bloom(w: World, k: Keeper) {
  const mine = [...w.nodes.values()].filter((n) => n.id > w.baseCount && n.kind.startsWith('flower') && !n.gone)
  if (mine.length > 16) w.dropNode(mine[0])
  const side = w.rng() < 0.5 ? 1 : -1
  const x = k.x - Math.sin(k.dir) * 1.4 + Math.cos(k.dir) * 1.1 * side
  const z = k.z - Math.cos(k.dir) * 1.4 - Math.sin(k.dir) * 1.1 * side
  if (w.floorAt(x, z) || w.terrain.h(x, z) < 0.5) return
  for (const n of w.nodesNear(x, z, 1)) if (!n.gone && Math.hypot(n.x - x, n.z - z) < 0.8 + NODES[n.kind].solid) return
  const kind = (['flowerRed', 'flowerBlue', 'flowerYellow'] as const)[Math.floor(w.rng() * 3)]
  const f = makeNode(w.nextId++, kind, x, z, w.rng, 1.1)
  w.addNode(f)
  w.emit({ t: 'bloom', id: f.id })
}
