// The other people of the island. They are made of the same stuff as you: the same bodies, bags, tools and arts.
// Only where a click would come from you, theirs comes from a mind.

import { SKILL_IDS, SPECIES, type GearSlot, type ItemId, type PieceId, type SkillId, type Stack } from './data.ts'
import { range } from './rng.ts'
import { ARTS, SIGNS, artAt, wounded } from './arts.ts'
import { aura, bound, far, foesOf, girth, hostile, inMark, isPerson, maxHp, put, SLOTS, type Body, type Ref, type Slot } from './fight.ts'
import { LINES, RAIDERS, type Job, type Person } from './people.ts'
import { aimAt, BAG_SLOTS, tileOf, type Player, type Struct, type World } from './world.ts'

export type { Band, Job } from './people.ts'

export interface Mind {
  job: Job
  home: [number, number]
  /** Fighting whom. */
  foe: Ref | null
  /** Seconds the anger still lasts. */
  angry: number
  nerve: number
  st: 'idle' | 'go' | 'sit'
  /** Seconds until the next idea, the next look round, the next word. */
  wait: number
  look: number
  hush: number
  /** The last sign on the ground this one has made up their mind about. */
  seen: number
  /** A few steps to one side in the middle of a fight. */
  step: { x: number; z: number; t: number } | null
  /** Has already drawn back once in this fight. */
  spent: boolean
  /** Seconds left of pressing the foe; below nothing, seconds of standing back while others do. */
  turn: number
  /** The chief has stepped in himself. */
  called?: boolean
  /** Day on which they get up again after falling. */
  back: number
}

/** Whether these two are on the same side, so that nothing one swings about strikes the other. */
export function friends(_w: World, a: Player, b: Player): boolean {
  if (a.mind?.foe === b.id || b.mind?.foe === a.id) return false
  for (const [p, q] of [[a, b], [b, a]]) if (p.goal?.t === 'person' && p.goal.hit && p.goal.id === q.id) return false
  if (a.band === 'raider' || b.band === 'raider') return a.band === b.band
  return true
}

const say = (w: World, p: Player, mood: keyof (typeof LINES)['raider'], chance = 1) => {
  const m = p.mind!
  const list = LINES[p.band][mood]
  if (!list || m.hush > 0 || w.rng() > chance) return
  m.hush = mood === 'idle' ? 14 : 5
  // One at a time.
  for (const q of w.players) if (q.mind && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 16) q.mind.hush = Math.max(q.mind.hush, 2.4)
  w.emit({ t: 'speak', who: p.id, text: list[Math.floor(w.rng() * list.length)] })
}

/** What a person makes of being struck. */
export function attacked(w: World, p: Player, by: Body) {
  const m = p.mind
  if (!m || by === p) return
  const now = m.foe === null ? undefined : w.body(m.foe)
  if (!now || w.rng() < 0.2 || Math.hypot(now.x - p.x, now.z - p.z) > 7) m.foe = by.id
  m.angry = 18
  say(w, p, 'hurt', 0.25)
  rally(w, p, by)
}
/** Everyone of the same band close by joins in. */
function rally(w: World, p: Player, foe: Body) {
  for (const q of w.players) {
    if (q === p || !q.mind || q.band !== p.band || q.mind.foe !== null || q.dead || Math.hypot(q.x - p.x, q.z - p.z) > 14) continue
    q.mind.foe = foe.id
    q.mind.angry = 14
    q.mind.wait = range(w.rng, 0.3, 1)
    say(w, q, 'help', 0.35)
  }
}

/** The last blow. */
export function fellPerson(w: World, p: Player, by: Body | null) {
  const m = p.mind
  if (by && isPerson(by) && by.mind) {
    by.mind.foe = null
    by.mind.hush = 0
    say(w, by, 'win')
  }
  if (!m) return w.die(p)
  m.hush = 0
  say(w, p, 'fall', 0.7)
  // What they carry stays with them, and now and then something they wore.
  for (const k of ['hand', 'body', 'head', 'back'] as GearSlot[]) {
    const g = p.gear[k]
    if (g && w.rng() < (m.job === 'chief' ? 0.65 : 0.22)) p.bag[p.bag.indexOf(null)] = g
  }
  w.die(p)
  p.dead = 9
  m.foe = null
  m.back = w.days + (m.job === 'chief' ? 1.8 : range(w.rng, 0.7, 1.1))
}

// ------------------------------------------------------------------------- minds

export function tickFolk(w: World, dt: number) {
  for (const p of [...w.players]) {
    if (!p.mind) continue
    if (p.dead > 0) {
      if (p.dead <= dt * 2) {
        w.players.splice(w.players.indexOf(p), 1)
        p.dead = 0
        w.resting.push(p)
        w.emit({ t: 'personGone', id: p.id })
      }
      continue
    }
    think(w, p, dt)
  }
  for (const p of [...w.resting]) {
    const m = p.mind!
    // Nobody appears out of thin air while someone is watching.
    if (w.days < m.back || w.players.some((q) => !q.mind && Math.hypot(q.x - m.home[0], q.z - m.home[1]) < 30)) continue
    w.resting.splice(w.resting.indexOf(p), 1)
    const t = RAIDERS.find((q) => q.id === p.id)
    if (t) w.players.push(makePerson(w, t, [m.home[0] - t.post[0], m.home[1] - t.post[1]]))
  }
}

function think(w: World, p: Player, dt: number) {
  const m = p.mind!
  m.wait -= dt
  m.look -= dt
  m.hush -= dt
  m.angry = Math.max(0, m.angry - dt)
  if (bound(p)) {
    if (w.rng() < dt * 1.6 * m.nerve) for (const s of SLOTS) {
      const id = artAt(p, s)
      if (id && ARTS[id].when === 'bound' && !p.cds[id]) w.cast(p, s, p.x, p.z)
    }
    return
  }
  if (m.look <= 0) {
    m.look = range(w.rng, 0.25, 0.4)
    if (m.foe === null) notice(w, p)
  }
  const foe = m.foe === null ? undefined : w.body(m.foe)
  if (foe && !lost(w, p, foe)) return brawl(w, p, foe, dt)
  if (m.foe !== null) {
    m.foe = null
    m.step = null
    m.spent = false
    m.turn = 0
    m.called = false
    w.steer(p, 0, 0)
    w.halt(p)
    if (foe && foe.hp > 0) say(w, p, 'lost', 0.5)
    m.wait = range(w.rng, 0.8, 1.8)
    notice(w, p)
    return
  }
  camp(w, p)
}

const away = (p: Player, x: number, z: number) => Math.hypot(p.x - x, p.z - z)

/** Looks round for someone to pick a fight with. */
function notice(w: World, p: Player) {
  const m = p.mind!
  if (p.band !== 'raider' || away(p, ...m.home) > 26) return
  const sight = w.night ? 9 : 13
  let best: Body | null = null
  let bd = sight
  for (const q of w.players) {
    if (q === p || q.dead || !hostile(w, p, q)) continue
    const d = Math.hypot(q.x - p.x, q.z - p.z) * (aura(q, 'hidden') ? 6 : 1)
    if (d < bd && w.sees('person', p.x, p.z, q.x, q.z)) [best, bd] = [q, d]
  }
  for (const a of w.animals) {
    if (!SPECIES[a.sp].fierce || a.owner) continue
    const d = Math.hypot(a.x - p.x, a.z - p.z) * 1.6
    if (d < bd) [best, bd] = [a, d]
  }
  if (!best) return
  m.foe = best.id
  m.angry = 14
  m.wait = range(w.rng, 0.2, 0.9)
  say(w, p, 'see', 0.75)
  rally(w, p, best)
}
function lost(w: World, p: Player, foe: Body): boolean {
  const m = p.mind!
  if (foe.hp <= 0 || (isPerson(foe) && (foe.dead > 0 || !!aura(foe, 'hidden')))) return true
  const d = Math.hypot(foe.x - p.x, foe.z - p.z)
  return d > 24 || away(p, ...m.home) > 36 || (m.angry <= 0 && d > 15) || !hostile(w, p, foe)
}

/** One moment of a fight. */
function brawl(w: World, p: Player, foe: Body, dt: number) {
  const m = p.mind!
  const d = Math.hypot(foe.x - p.x, foe.z - p.z)
  const gun = far(p.gear.hand)
  if (d < 10) m.angry = Math.max(m.angry, 6)
  const on = pressing(w, p, foe, d, gun, dt)

  // Get out of the way of what is about to land.
  if (p.rollWait <= 0 && !(p.act.k === 'cast' && p.act.i > 0)) for (const k of w.marks) {
    if (k.t > 0.5 || k.t < 0.06 || m.seen === k.id || !inMark(k, p, 0.15)) continue
    const by = w.body(k.by)
    if (!by || !hostile(w, by, p)) continue
    m.seen = k.id
    if (w.rng() > m.nerve) continue
    const side = Math.sign((p.x - k.x) * Math.cos(k.dir) - (p.z - k.z) * Math.sin(k.dir)) || 1
    const a = k.k === 'disc' ? Math.atan2(p.x - k.x, p.z - k.z) : k.dir + side * 1.57
    w.roll(p, Math.sin(a), Math.cos(a))
    return
  }
  if (m.step) {
    m.step.t -= dt
    if (m.step.t > 0) {
      if (p.act.k === 'idle') w.steer(p, m.step.x, m.step.z)
      return
    }
    m.step = null
    w.steer(p, 0, 0)
  }
  if (p.act.k !== 'idle') return
  const back = Math.atan2(p.x - foe.x, p.z - foe.z)
  const go = (a: number, t: number) => {
    m.step = { x: Math.sin(a), z: Math.cos(a), t }
  }
  // Badly hurt, one draws back once to catch breath.
  if (!m.spent && wounded(p) > 0.68) {
    m.spent = true
    if (m.job !== 'chief' && w.rng() < 0.6) {
      put(w, p, 'mend', 4, 5)
      return go(back + range(w.rng, -0.5, 0.5), 1.2)
    }
  }
  if (m.wait <= 0 && on) {
    const s = pickArt(w, p, foe, d)
    if (s) {
      const id = artAt(p, s)!
      // Everyone sees a heavy blow coming.
      const wind = SIGNS[id] ? 0.62 - 0.22 * m.nerve : 0
      const lead = foe.speed * (wind + 0.15) * 0.6
      w.cast(p, s, foe.x + Math.sin(foe.dir) * lead, foe.z + Math.cos(foe.dir) * lead, wind)
      m.wait = range(w.rng, 0.9, 2.3) * (1.5 - 0.6 * m.nerve)
      return
    }
  }
  if (!on) return circle(w, p, foe, d, m.job === 'chief' ? 8 : gun ? 8.5 : 5, dt, go)
  if (gun && d < 4 && w.rng() < dt * 2.2) return go(back + range(w.rng, -0.6, 0.6), 0.7)
  if (!gun && p.beat > 1 && w.rng() < dt * 0.9 * (0.4 + m.nerve)) {
    p.beat = 0
    return go(back + (w.rng() < 0.5 ? 1.2 : -1.2), 0.35)
  }
  if (!(p.goal && 'hit' in p.goal && p.goal.hit && p.goal.id === foe.id)) w.use(p, aimAt(foe))
}

/**
 * A band does not fall on one person all at once. Two press, and one more from afar,
 * while the rest go round and wait to take over: so that a fight against many can be read.
 */
function pressing(w: World, p: Player, foe: Body, d: number, gun: boolean, dt: number): boolean {
  const m = p.mind!
  if (!isPerson(foe) && SPECIES[foe.sp].boss) return true
  let busy = 0
  let nearer = 0
  let others = 0
  let band = 0
  for (const q of w.players) {
    if (q === p || !q.mind || q.dead || q.mind.foe !== foe.id) continue
    band++
    if (far(q.gear.hand) !== gun) continue
    others++
    if (q.mind.turn > 0 && !bound(q)) busy++
    else if (q.mind.turn === 0 && Math.hypot(foe.x - q.x, foe.z - q.z) < d) nearer++
  }
  // Their chief looks on until it goes badly, or until someone dares to touch him.
  if (m.job === 'chief' && band > 1 && wounded(p) < 0.04) {
    m.turn = 0
    return false
  }
  if (m.job === 'chief' && !m.called) {
    m.called = true
    m.hush = 0
    say(w, p, 'chief')
  }
  const crew = gun ? 1 : 2
  if (m.turn > 0) {
    m.turn = Math.max(0, m.turn - dt)
    // Tired, one lets another at them.
    if (m.turn === 0) m.turn = others >= crew ? -range(w.rng, 1.4, 2.8) : range(w.rng, 3, 5)
  } else if (m.turn < 0) m.turn = Math.min(0, m.turn + dt)
  else if (busy < crew && busy + nearer < crew) m.turn = range(w.rng, 3, 5.5)
  return m.turn > 0
}
/** Waits for one's turn: at arm's length, always moving a little, eyes on the foe. */
function circle(w: World, p: Player, foe: Body, d: number, ring: number, dt: number, go: (a: number, t: number) => void) {
  const back = Math.atan2(p.x - foe.x, p.z - foe.z)
  if (p.goal) w.halt(p)
  if (d > ring + 5) return w.use(p, aimAt(foe))
  p.dir = back + Math.PI
  if (d < ring - 1) return go(back + range(w.rng, -0.5, 0.5), 0.4)
  if (d > ring + 1.6) return go(back + Math.PI + range(w.rng, -0.4, 0.4), 0.4)
  if (w.rng() < dt * 1.1) go(back + (w.rng() < 0.5 ? 1.75 : -1.75), range(w.rng, 0.35, 0.8))
  else if (w.rng() < dt * 0.12) say(w, p, 'help', 0.5)
}

/** What would do most good right now. */
function pickArt(w: World, p: Player, foe: Body, d: number): Slot | null {
  for (const s of ['d', 'r', 'e', 'w', 'q'] as Slot[]) {
    const id = artAt(p, s)
    if (!id || p.cds[id]) continue
    const a = ARTS[id]
    if (a.when === 'bound') continue
    if (a.when === 'hurt') {
      if (wounded(p) > 0.45 && d > 1.2) return s
      continue
    }
    if (a.when === 'start') {
      if (d < 8) return s
      continue
    }
    if (!a.use) continue
    const [lo, hi] = a.use
    if (d < lo || d > hi + girth(foe)) continue
    if (a.when === 'crowd' && [...foesOf(w, p, p.x, p.z, hi)].length < 2 && w.rng() < 0.55) continue
    if (id === 'parry' && !(isPerson(foe) ? foe.act.k === 'swing' || foe.act.k === 'cast' : foe.cast)) continue
    if (d > 3 && w.walled(p.x, p.z, foe.x, foe.z)) continue
    return s
  }
  return null
}

/** Life by the fire, when there is nobody to rob. */
function camp(w: World, p: Player) {
  const m = p.mind!
  if (p.act.k === 'sit') p.speed = 0
  if (p.path || m.wait > 0) return
  const [hx, hz] = m.home
  if (away(p, hx, hz) > 9) {
    w.goTo(p, hx + range(w.rng, -1.5, 1.5), hz + range(w.rng, -1.5, 1.5))
    m.wait = 1.5
    return
  }
  const near = w.players.some((q) => !q.mind && Math.hypot(q.x - p.x, q.z - p.z) < 20)
  if (near) say(w, p, 'idle', 0.3)
  if (w.rng() < 0.45) {
    for (let i = 0; i < 6; i++) {
      const [x, z] = [hx + range(w.rng, -5, 5), hz + range(w.rng, -5, 5)]
      if (!w.open(Math.floor(x) + 128, Math.floor(z) + 128)) continue
      w.goTo(p, x, z)
      break
    }
    m.wait = range(w.rng, 2, 5)
  } else {
    // Sits down facing the fire.
    let fire: Struct | null = null
    for (const s of w.propsNear(p.x, p.z, 4)) if (s.piece === 'campfire') fire = s
    if (fire) p.dir = Math.atan2(fire.x - p.x, fire.z - p.z)
    if (fire && w.rng() < 0.7) p.act = { k: 'sit' }
    m.wait = range(w.rng, 5, 12)
  }
}

// ------------------------------------------------------------------------ settling in

const piece = (g: [ItemId, ItemId[], number?, number?], by: string): Stack => ({ id: g[0], n: 1, make: { parts: g[1], q: g[2] ?? 1, by, ...(g[3] === undefined ? {} : { dye: g[3] }) } })

export function makePerson(w: World, t: Person, at: [number, number]): Player {
  const home: [number, number] = [at[0] + t.post[0], at[1] + t.post[1]]
  const [skin, hair, hairColor, build, beard] = t.look
  const p = w.newPerson(t.id, t.name, { skin, hair, hairColor, build, beard })
  for (const s of SKILL_IDS) p.skills[s] = s === 'fight' || s === 'bow' || s === 'spell' ? t.skill : 0
  Object.assign(p.skills, t.also as Partial<Record<SkillId, number>>)
  Object.assign(p, { x: home[0], z: home[1], y: w.groundY(...home), dir: w.rng() * 6.28, band: t.band, max: t.max, food: 100 })
  for (const [k, g] of Object.entries(t.gear)) p.gear[k as GearSlot] = piece(g, t.name)
  p.hp = maxHp(p)
  p.mind = { job: t.job, home, foe: null, angry: 0, nerve: t.nerve, st: 'idle', wait: range(w.rng, 0, 4), look: w.rng(), hush: range(w.rng, 0, 8), seen: 0, step: null, spent: false, turn: 0, back: 0 }
  stockUp(w, p)
  return p
}
/** What someone has on them. */
function stockUp(w: World, p: Player) {
  const pool: [ItemId, number, number][] = [
    ['meat', 1, 3], ['fiber', 3, 8], ['bandage', 1, 2], ['hideDeer', 1, 2], ['hideBoar', 1, 2], ['copper', 1, 3], ['flint', 1, 3], ['bone', 1, 3], ['berry', 2, 5],
    ['iron', 1, 2], ['obsidian', 1, 1], ['dyeInk', 1, 1], ['dyeWhite', 1, 1],
  ]
  const n = p.mind!.job === 'chief' ? 5 : 2
  for (let i = 0; i < n; i++) {
    const [id, a, b] = pool[Math.floor(w.rng() * pool.length * (p.mind!.job === 'chief' ? 1 : 0.85))]
    w.give(p, { id, n: Math.round(range(w.rng, a, b)) }, true)
  }
}

/** Sites for a camp, the best first. The first one nobody lives on is taken. */
const CAMPS: [number, number][] = [[75, 12], [84, 8], [62, -4]]
export function settleFolk(w: World) {
  let at = w.camp
  if (!at) {
    at = CAMPS.find(([x, z]) => w.free(x, z, 15)) ?? null
    if (!at) return
    w.camp = at
    pitch(w, at)
  }
  for (const t of RAIDERS) if (!w.players.some((p) => p.id === t.id) && !w.resting.some((p) => p.id === t.id)) w.players.push(makePerson(w, t, at))
}
/** The raiders' camp: a fire, tents turned towards it, chests full of what was other people's. */
function pitch(w: World, [cx, cz]: [number, number]) {
  w.clearGround(cx, cz, 9)
  const set = (piece: PieceId, x: number, z: number, mat: ItemId, r = 0) => w.raise(piece, cx + x, cz + z, mat, r, 'raider')
  set('campfire', 0, 0, 'oak')
  set('tent', -5.5, -4.5, 'hideBoar', 3)
  set('tent', 6.5, -5.5, 'hideBear', 0)
  set('tent', 7.5, 3, 'hideDeer', 1)
  set('tent', -4, 6.5, 'hideWolf', 2)
  set('chest', 4.5, -7, 'oak')
  set('chest', 8.5, -4, 'pine', 1)
  set('lamp', -7, 0.5, 'oak')
  set('lamp', 2.5, 7.5, 'oak')
  // Stakes on the sides the wind and other people come from.
  const [tx, tz] = [tileOf(cx), tileOf(cz)]
  for (const [i, j, e] of [[-4, -4, 1], [-4, -3, 1], [-4, 2, 1], [-4, 3, 1], [-3, 5, 0], [-2, 5, 0], [1, 5, 0], [2, 5, 0], [-4, -4, 0], [-3, -4, 0], [0, -5, 0], [1, -5, 0]]) w.raise('fence', (tx + i) * 2 + (e ? 0 : 1), (tz + j) * 2 + (e ? 1 : 0), 'oak', e, 'raider')
  hoard(w)
}
/** Every morning the raiders' chests hold a little more. */
export function hoard(w: World) {
  const pool: [ItemId, number, number][] = [
    ['iron', 2, 4], ['copper', 2, 5], ['crystal', 1, 2], ['obsidian', 1, 3], ['hideMoose', 1, 2], ['hideWolf', 2, 3], ['dyeJade', 1, 1], ['dyeWhite', 1, 1], ['dyeInk', 1, 2],
    ['bandage', 2, 4], ['coconut', 2, 5], ['bone', 3, 6], ['fiber', 8, 14], ['oak', 6, 12],
  ]
  for (const s of w.structs.values()) {
    if (s.own !== 'raider' || !s.box) continue
    for (let i = 0; i < 3; i++) {
      const at = s.box.indexOf(null)
      if (at < 0 || at > 8) break
      const [id, a, b] = pool[Math.floor(w.rng() * pool.length)]
      const same = s.box.find((q) => q?.id === id)
      const n = Math.round(range(w.rng, a, b))
      if (same) same.n = Math.min(40, same.n + n)
      else s.box[at] = { id, n }
    }
  }
}
export const emptyBox = (): (Stack | null)[] => Array(BAG_SLOTS).fill(null)
