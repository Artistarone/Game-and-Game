// How blows land. Everyone who fights goes through here: people, beasts and the old stones.

import { clamp, range, turn } from './rng.ts'
import { SPECIES, item, statsOf, type ItemId, type Stack } from './data.ts'
import { ARTS, SIGNS, type ArtId } from './arts.ts'
import { fellAnimal, provoke } from './animals.ts'
import { attacked, fellPerson, friends } from './folk.ts'
import { endDuel } from './law.ts'
import { boatOf, hurtBoats, overboard } from './sea.ts'
import { hearts } from './rides.ts'
import { mountPower, share, unseat } from './riding.ts'
import { HALF } from './terrain.ts'
import type { Animal, Player, World } from './world.ts'

/** People are known by a word, animals by a number. */
export type Ref = string | number
export type Body = Player | Animal
export const isPerson = (b: Body): b is Player => typeof b.id === 'string'

export type Slot = 'q' | 'w' | 'e' | 'r' | 'd' | 'f'
export const SLOTS: Slot[] = ['q', 'w', 'e', 'r', 'd', 'f']
export type Element = 'fire' | 'frost' | 'storm' | 'soul' | 'star' | 'moon' | 'sun'
export type HurtKind = 'hit' | 'big' | 'bleed' | Element

/** What a staff calls depends on the stone in its head. */
export const elementOf = (s: Stack | null): Element | undefined =>
  s?.id !== 'staff' ? undefined : (({ obsidian: 'fire', crystal: 'frost', frostHeart: 'frost', copper: 'storm', bone: 'soul', coral: 'soul', star: 'star', moonstone: 'moon', sunhorn: 'sun' } as Partial<Record<ItemId, Element>>)[s.make?.parts[0] ?? 'crystal'] ?? 'frost')

// --------------------------------------------------------------------- states

export type AuraKind =
  | 'stun' | 'ice' | 'air' | 'root' | 'slow' | 'chill' | 'bleed' | 'burn' | 'weak'
  | 'haste' | 'quick' | 'might' | 'leech' | 'shield' | 'guard' | 'steady' | 'mend' | 'hidden' | 'glow'
export interface Aura {
  k: AuraKind
  /** Seconds left, and how many it began with. */
  t: number
  len: number
  /** How strong: a share, or points per second, or points left. */
  v: number
  /** How many times over. */
  n: number
  by?: Ref
  due: number
}
export const AURAS: Record<AuraKind, { name: string; bad?: boolean }> = {
  stun: { name: '기절', bad: true },
  ice: { name: '얼어붙음', bad: true },
  air: { name: '띄움', bad: true },
  root: { name: '묶임', bad: true },
  slow: { name: '느려짐', bad: true },
  chill: { name: '한기', bad: true },
  bleed: { name: '출혈', bad: true },
  burn: { name: '화상', bad: true },
  weak: { name: '기운 빠짐', bad: true },
  haste: { name: '빠른 발' },
  quick: { name: '기세' },
  might: { name: '힘' },
  leech: { name: '흡혈' },
  shield: { name: '보호막' },
  guard: { name: '받아치기' },
  steady: { name: '버팀' },
  mend: { name: '회복' },
  hidden: { name: '숨음' },
  glow: { name: '빛남' },
}
export const aura = (b: Body, k: AuraKind): Aura | undefined => b.auras.find((a) => a.k === k)
/** Lays a state on someone. Laid again it lasts longer, and where it can, piles up. */
export function put(w: World, b: Body, k: AuraKind, t: number, v = 0, o: { by?: Ref; max?: number } = {}): Aura {
  let a = aura(b, k)
  if (a) {
    a.t = Math.max(a.t, t)
    a.len = Math.max(a.len, a.t)
    a.v = Math.max(a.v, v)
    a.n = Math.min(o.max ?? 1, a.n + 1)
    a.by = o.by ?? a.by
  } else b.auras.push((a = { k, t, len: t, v, n: 1, by: o.by, due: 0.5 }))
  w.emit({ t: 'aura', who: b.id, k, n: a.n, x: b.x, z: b.z })
  return a
}
export function off(b: Body, ...ks: AuraKind[]) {
  b.auras = b.auras.filter((a) => !ks.includes(a.k))
}
/** Cannot do anything at all. */
export const bound = (b: Body) => b.auras.some((a) => a.k === 'stun' || a.k === 'ice' || a.k === 'air')
/** How fast someone is, compared with usual. */
export function pace(b: Body): number {
  let v = 1
  for (const a of b.auras) {
    if (a.k === 'root' || a.k === 'stun' || a.k === 'ice' || a.k === 'air') return 0
    if (a.k === 'slow') v *= 1 - a.v
    if (a.k === 'chill') v *= 1 - a.v * a.n
    if (a.k === 'haste') v *= 1 + a.v
    if (a.k === 'quick') v *= 1 + 0.04 * a.n
    if (a.k === 'hidden') v *= 0.62
  }
  return v
}
/** How fast ordinary blows follow each other. */
export const tempo = (b: Body) => 1 + (aura(b, 'quick') ? aura(b, 'quick')!.v * aura(b, 'quick')!.n : 0) - (aura(b, 'chill') ? 0.1 * aura(b, 'chill')!.n : 0)

export function tickAuras(w: World, b: Body, dt: number) {
  if (Math.abs(b.kx) + Math.abs(b.kz) > 0.05) {
    if ((!isPerson(b) || !b.dead) && (b.aboard ?? null) === null) w.slide(b, b.kx * dt, b.kz * dt, girth(b) * 0.8, isPerson(b) ? (b.swim ? 'swimmer' : 'person') : b.sp === 'shark' ? 'fish' : 'beast')
    b.kx *= Math.exp(-9 * dt)
    b.kz *= Math.exp(-9 * dt)
  }
  for (const k in b.cds) if ((b.cds[k] -= dt) <= 0) delete b.cds[k]
  if (!b.auras.length) return
  let ended = false
  for (const a of [...b.auras]) {
    a.t -= dt
    if (a.k === 'bleed' || a.k === 'burn' || a.k === 'mend') {
      a.due -= dt
      if (a.due <= 0) {
        a.due += 0.5
        if (a.k === 'mend') heal(w, b, a.v * 0.5, true)
        else {
          const by = a.by === undefined ? null : (w.body(a.by) ?? null)
          hit(w, by, b, a.v * a.n * 0.5, { kind: a.k === 'bleed' ? 'bleed' : 'fire', dot: true })
          if (b.hp <= 0) return
        }
      }
    }
    if (a.t <= 0) {
      ended = true
      // Nobody is held forever: a moment to breathe follows.
      if (a.k === 'stun' || a.k === 'ice' || a.k === 'air') b.auras.push({ k: 'steady', t: 1.1, len: 1.1, v: 0, n: 1, due: 9 })
    }
  }
  if (ended) b.auras = b.auras.filter((a) => a.t > 0)
}

// --------------------------------------------------------------------- bodies

export const girth = (b: Body): number => (isPerson(b) ? (b.ride ? Math.max(0.35, SPECIES[b.ride.sp].radius * 0.85) : 0.35) : SPECIES[b.sp].radius * (0.5 + 0.5 * b.age))
/** Which way a blow goes: ahead, or, in the saddle, wherever the rider has turned to. */
export const facing = (b: Body): number => (isPerson(b) && b.ride && b.act.k === 'cast' && !ARTS[b.act.art].nose ? b.act.dir : b.dir)
/** How much of a push it shrugs off, together with whatever carries it. */
const massOf = (b: Body): number => SPECIES[isPerson(b) ? (b.ride?.sp ?? 'rabbit') : b.sp].mass ?? 0
export const maxHp = (b: Body): number => (isPerson(b) ? b.max + lifeOf(b) : SPECIES[b.sp].hp * (0.4 + 0.6 * b.age) * (b.big ?? 1))
function lifeOf(p: Player): number {
  let v = 0
  for (const s of Object.values(p.gear)) if (s) v += statsOf(s).life ?? 0
  return v
}
export const nameOfBody = (b: Body): string => (isPerson(b) ? b.name : b.age < 0.7 ? `어린 ${SPECIES[b.sp].name}` : SPECIES[b.sp].name)
/** Which skill a weapon trains. */
export const mastery = (s: Stack | null) => (s?.id === 'bow' ? 'bow' : s?.id === 'staff' ? 'spell' : 'fight')
export const far = (s: Stack | null) => s?.id === 'bow' || s?.id === 'staff'

/** What one plain blow is worth. */
export function power(w: World, b: Body): number {
  if (isPerson(b) && b.ride && b.act.k === 'cast' && ARTS[b.act.art].beast) return mountPower(w, b)
  let v: number
  if (isPerson(b)) {
    const st = b.gear.hand ? statsOf(b.gear.hand) : {}
    v = (st.dmg ?? 6) * (1 + b.skills[mastery(b.gear.hand)] / 110)
  } else v = SPECIES[b.sp].dmg * (b.owner ? 1.25 : 1) * (0.5 + 0.5 * b.age)
  const m = aura(b, 'might')
  if (m) v *= 1 + m.v * m.n
  const s = aura(b, 'weak')
  if (s) v *= 1 - s.v
  return v * range(w.rng, 0.92, 1.1)
}

export function heal(w: World, b: Body, n: number, quiet = false) {
  if (b.hp <= 0) return
  const was = b.hp
  b.hp = Math.min(maxHp(b), b.hp + n)
  if (b.hp - was >= 1 || (quiet && b.hp > was)) w.emit({ t: 'healed', who: b.id, n: b.hp - was, x: b.x, z: b.z })
}

/** Whether `a` means harm to `b`, so that what it swings about may strike them. */
export function hostile(w: World, a: Body, b: Body): boolean {
  if (a === b || b.hp <= 0) return false
  // Nothing reaches what lies beneath the sand, and nobody strikes what is down already.
  if (!isPerson(b) && (b.under || b.down)) return false
  if (isPerson(a) && isPerson(b)) return !b.dead && !friends(w, a, b)
  if (isPerson(a)) {
    const q = b as Animal
    if (q.owner) {
      const o = w.players.find((p) => p.id === q.owner)
      return q.owner !== a.id && (!o || !friends(w, a, o))
    }
    // People of the island do not cut down every rabbit that hops by.
    return !a.mind || q.foe === a.id || a.mind.foe === q.id || !!SPECIES[q.sp].fierce
  }
  if (isPerson(b)) {
    if (b.dead) return false
    if (a.owner) return a.foe === b.id
    return true
  }
  if (a.owner) return a.owner !== b.owner && (a.foe === b.id || b.foe === a.id || b.foe === a.owner)
  return !!b.owner || a.foe === b.id
}
/** Everyone in reach that `by` would strike. In a likeness nobody is struck: that is decided where the world itself is. */
export function* foesOf(w: World, by: Body, x: number, z: number, r: number): Generator<Body> {
  if (w.mirror) return
  for (const p of w.players) if (Math.hypot(p.x - x, p.z - z) < r + girth(p) && hostile(w, by, p)) yield p
  for (const a of [...w.animals]) if (Math.hypot(a.x - x, a.z - z) < r + girth(a) && hostile(w, by, a)) yield a
}

// ---------------------------------------------------------------------- blows

export interface Blow {
  kind?: HurtKind
  /** Metres thrown back, away from `at` or from whoever strikes. */
  push?: number
  at?: { x: number; z: number }
  /** Drawn in until this close to the one who strikes. */
  pull?: number
  stun?: number
  root?: number
  air?: number
  slow?: [number, number]
  weak?: [number, number]
  /** Share of the blow lost again every second, for five seconds. */
  bleed?: number
  burn?: number
  /** Breaks what the other was about to do. */
  stop?: boolean
  /** Share that comes back as life. */
  leech?: number
  el?: Element
  /** Comes from a wound, not from a blow. */
  dot?: boolean
  /** Nothing wards it off. */
  sure?: boolean
}

/** How much of their strength islanders use against a player. */
const HOLD = 0.38

export function hit(w: World, src: Body | null, dst: Body, amount: number, o: Blow = {}): number {
  if (dst.hp <= 0) return 0
  if (isPerson(dst)) {
    if (dst.dead > 0 || dst.act.k === 'wake' || (dst.act.k === 'sleep' && !dst.mind)) return 0
    if (dst.safe > 0 && !o.dot) {
      w.emit({ t: 'miss', who: dst.id, x: dst.x, z: dst.z })
      return 0
    }
  }
  // What a sting is still wet with stays in the wound.
  if (src && isPerson(src) && !o.dot && !o.bleed && src.gear.hand?.make?.parts.includes('sting')) o = { ...o, bleed: 0.1 }
  const from = o.at ?? src
  const guard = !o.dot && !o.sure && aura(dst, 'guard')
  if (guard && from && Math.abs(turn(dst.dir, Math.atan2(from.x - dst.x, from.z - dst.z))) < 1.8) {
    w.emit({ t: 'block', who: dst.id, x: dst.x, z: dst.z, dir: dst.dir })
    if (src && guard.v > 0 && Math.hypot(src.x - dst.x, src.z - dst.z) < 4.2 + girth(src)) {
      guard.v = 0
      put(w, dst, 'quick', 6, 0.09, { max: 3 })
      hit(w, dst, src, power(w, dst) * 1.5, { stun: 1.1, kind: 'big', sure: true, stop: true })
    }
    return 0
  }
  // Two who only want to know who is better pull their blows.
  const fair = isPerson(dst) && !!src && isPerson(src) && src.duel === dst.id
  let n = amount * (fair ? (src.mind ? 0.3 : 0.5) : 1)
  if (!o.dot) {
    const arm = isPerson(dst) ? w.armor(dst) : (SPECIES[dst.sp].armor ?? 0)
    n *= 1 - arm / (arm + 34)
    // Behind the rail of a ship half of it goes into the planks.
    if (src && isPerson(dst) && dst.aboard !== null && !(isPerson(src) && src.aboard === dst.aboard) && boatOf(w, dst)?.kind === 'sail') n *= 0.68
    // The people of the island hold back against a player: a fight should last long enough to be one.
    if (src && isPerson(src) && src.mind && !fair) n *= isPerson(dst) ? (dst.mind ? (src.mind.with ? 0.75 : src.band === 'raider' || src.band === 'pirate' ? 0.62 : 0.3) : HOLD) : dst.owner ? 0.6 : 1
  }
  const s = aura(dst, 'shield')
  if (s && !o.dot) {
    const k = Math.min(s.v, n)
    s.v -= k
    n -= k
    if (s.v <= 0.5) off(dst, 'shield')
    if (n < 0.5) {
      w.emit({ t: 'block', who: dst.id, x: dst.x, z: dst.z, dir: dst.dir })
      return 0
    }
  }
  // Whoever is in the saddle does not take all of it.
  if (isPerson(dst) && dst.ride && !o.dot) n = share(w, dst, src, n, o)
  n = Math.max(1, Math.round(n))
  // It is over before anyone comes to harm.
  if (fair && dst.hp - n < maxHp(dst) * 0.18) {
    dst.hp = Math.max(1, Math.round(maxHp(dst) * 0.18))
    w.emit({ t: 'hurt', who: dst.id, by: src.id, n, x: dst.x, z: dst.z, kind: o.kind ?? 'hit', dot: o.dot })
    endDuel(w, src, dst)
    return n
  }
  dst.hp -= n
  w.emit({ t: 'hurt', who: dst.id, by: src?.id, n, x: dst.x, z: dst.z, kind: o.kind ?? 'hit', dot: o.dot })
  if (isPerson(dst)) {
    dst.hurtAt = w.now
    dst.heat = 6
    if (!o.dot) {
      off(dst, 'hidden')
      // Hands that are busy holding on have nothing left for a blow.
      if (dst.act.k === 'cling') unseat(w, dst, 1)
      dst.talking = null
      if (['craft', 'work', 'eat', 'sit', 'sleep', 'toil', 'fish', 'mime'].includes(dst.act.k)) dst.act = { k: 'idle' }
    }
  } else dst.hurt = 1
  if (src && src.hp > 0) {
    if (isPerson(src)) {
      src.heat = 6
      if (!o.dot) w.gain(src, mastery(src.gear.hand), 0.7)
    }
    const l = (o.leech ?? 0) + (o.dot ? 0 : (aura(src, 'leech')?.v ?? 0))
    if (l) heal(w, src, n * l, true)
  }
  if (dst.hp <= 0) {
    fall(w, src, dst)
    return n
  }
  if (!o.dot) {
    knock(w, src, dst, n, o)
    if (o.el) touch(w, src, dst, n, o.el)
    if (o.pull !== undefined && isPerson(dst) && dst.aboard !== null && overboard(w, dst, src)) return n
  }
  if (src) react(w, dst, src)
  return n
}

/** What a blow does besides hurting. */
function knock(w: World, src: Body | null, b: Body, n: number, o: Blow) {
  const steady = aura(b, 'steady')
  const mass = massOf(b)
  const from = o.at ?? src
  const by = src?.id
  if (from && !steady) {
    const d = Math.hypot(b.x - from.x, b.z - from.z) || 1
    let k = (o.push ?? 0.25) * (1 - mass) * 9
    if (o.pull !== undefined) k = -Math.max(0, d - o.pull) * 9 * (1 - mass * 0.8)
    b.kx = ((b.x - from.x) / d) * k
    b.kz = ((b.z - from.z) / d) * k
  }
  const long = 1 - mass * 0.75
  if (o.bleed) put(w, b, 'bleed', 5, n * o.bleed, { by, max: 3 })
  if (o.burn) put(w, b, 'burn', 4, n * o.burn, { by, max: 3 })
  if (o.weak) put(w, b, 'weak', o.weak[1], o.weak[0], { by })
  if (o.slow) put(w, b, 'slow', o.slow[1] * (0.4 + 0.6 * long), o.slow[0], { by })
  if (o.stop) breakCast(w, b)
  if (steady || mass >= 1) return
  // What would knock one off one's feet knocks one out of the saddle, unless the two know each other very well.
  if (isPerson(b) && b.ride && (o.stun || o.air || o.pull !== undefined) && (hearts(b.ride) < 3 || o.pull !== undefined || w.rng() < 0.5)) unseat(w, b)
  if (o.root) put(w, b, 'root', o.root * long, 0, { by })
  if (o.stun) put(w, b, 'stun', o.stun * long, 0, { by })
  if (o.air) put(w, b, 'air', o.air * long, 0, { by })
  if (o.stun || o.air) breakCast(w, b)
}
/** The mark an element leaves. */
function touch(w: World, src: Body | null, b: Body, n: number, el: Element) {
  const by = src?.id
  if (el === 'fire' || el === 'star') put(w, b, 'burn', 4, n * 0.12, { by, max: 3 })
  if (el === 'frost') {
    const a = put(w, b, 'chill', 4, 0.14, { by, max: 3 })
    if (a.n >= 3 && !aura(b, 'steady') && (isPerson(b) || (SPECIES[b.sp].mass ?? 0) < 1)) {
      off(b, 'chill')
      put(w, b, 'ice', 1.3, 0, { by })
      breakCast(w, b)
    }
  }
  if (el === 'soul' && src) heal(w, src, n * 0.35)
  // Mist gets into the head. Light burns, and leaves nobody hidden.
  if (el === 'moon') {
    put(w, b, 'weak', 3.5, 0.16, { by })
    put(w, b, 'slow', 2, 0.2, { by })
  }
  if (el === 'sun') {
    put(w, b, 'burn', 3, n * 0.1, { by, max: 3 })
    off(b, 'hidden')
  }
  if (el === 'storm' && src) {
    // It jumps on to whoever stands close.
    let left = 2
    for (const q of foesOf(w, src, b.x, b.z, 4.4)) {
      if (q === b || left-- <= 0) continue
      w.emit({ t: 'fx', k: 'arc', x: b.x, z: b.z, tx: q.x, tz: q.z, el })
      hit(w, src, q, n * 0.45, { kind: 'storm', push: 0.1 })
    }
  }
}
function react(w: World, b: Body, src: Body) {
  if (isPerson(b)) attacked(w, b, src)
  else provoke(w, b, src)
}
function fall(w: World, src: Body | null, b: Body) {
  b.hp = 0
  if (isPerson(b)) fellPerson(w, b, src)
  else fellAnimal(w, b, src)
}

/** Stops whatever was being prepared. */
export function breakCast(w: World, b: Body) {
  if (isPerson(b)) {
    if (b.act.k === 'swing') b.act = { k: 'idle' }
    if (b.act.k !== 'cast') return
    const c = b.act
    if (c.t < (ARTS[c.art].bar ?? 0)) w.emit({ t: 'broken', who: b.id, x: b.x, z: b.z })
    b.act = { k: 'idle' }
  } else if (b.cast) {
    if (b.cast.t < (ARTS[b.cast.art].bar ?? 0)) w.emit({ t: 'broken', who: b.id, x: b.x, z: b.z })
    b.cast = null
    b.st = 'recover'
    b.t = 0.5
    w.marks = w.marks.filter((m) => m.by !== b.id)
    w.emit({ t: 'unmark', by: b.id })
  }
}

// --------------------------------------------------------------------- shapes

export const ahead = (b: { x: number; z: number; dir: number }, d: number): [number, number] => [b.x + Math.sin(b.dir) * d, b.z + Math.cos(b.dir) * d]
/** Strikes everyone in front. */
export function cone(w: World, b: Body, r: number, half: number, mul: number, o: Blow = {}, dir = facing(b)): Body[] {
  const out: Body[] = []
  // From up there one leans out over the animal.
  if (isPerson(b) && b.ride) r += girth(b) - 0.35
  const p = power(w, b) * mul
  for (const q of foesOf(w, b, b.x, b.z, r)) {
    const d = Math.hypot(q.x - b.x, q.z - b.z)
    const ease = Math.asin(clamp(girth(q) / Math.max(d, 0.01)))
    if (d > 0.7 && Math.abs(turn(dir, Math.atan2(q.x - b.x, q.z - b.z))) > half + ease) continue
    hit(w, b, q, p, o)
    out.push(q)
  }
  return out
}
export function disc(w: World, b: Body, x: number, z: number, r: number, mul: number, o: Blow = {}): Body[] {
  const p = power(w, b) * mul
  const out = [...foesOf(w, b, x, z, r)]
  for (const q of out) hit(w, b, q, p, { at: { x, z }, ...o })
  return out
}
/** Whether a body touches a strip that starts at x, z. */
export function onLine(q: Body, x: number, z: number, dir: number, from: number, to: number, width: number): boolean {
  const dx = q.x - x
  const dz = q.z - z
  const along = dx * Math.sin(dir) + dz * Math.cos(dir)
  const off = Math.abs(dx * Math.cos(dir) - dz * Math.sin(dir))
  const g = girth(q)
  return along > from - g && along < to + g && off < width / 2 + g
}
export function line(w: World, b: Body, x: number, z: number, dir: number, len: number, width: number, mul: number, o: Blow = {}): Body[] {
  const p = power(w, b) * mul
  const out = [...foesOf(w, b, x + Math.sin(dir) * len * 0.5, z + Math.cos(dir) * len * 0.5, len * 0.5 + width)].filter((q) => onLine(q, x, z, dir, 0, len, width))
  for (const q of out) hit(w, b, q, p, o)
  return out
}

/** A sign on the ground of where a blow is about to land. */
export interface Mark {
  id: number
  by: Ref
  k: 'disc' | 'cone' | 'line'
  x: number
  z: number
  dir: number
  /** Radius or length. */
  r: number
  /** Half angle of a cone, width of a strip. */
  w: number
  t: number
  time: number
}
export function mark(w: World, b: Body, k: Mark['k'], x: number, z: number, dir: number, r: number, wide: number, time: number) {
  const m: Mark = { id: w.nextId++, by: b.id, k, x, z, dir, r, w: wide, t: time, time }
  w.marks.push(m)
  w.emit({ t: 'mark', m: { ...m } })
}
export function inMark(m: Mark, q: Body, pad = 0): boolean {
  const g = girth(q) + pad
  if (m.k === 'line') return onLine(q, m.x, m.z, m.dir, -pad, m.r + pad, m.w + pad * 2)
  const d = Math.hypot(q.x - m.x, q.z - m.z)
  if (d > m.r + g) return false
  return m.k === 'disc' || d < 1 || Math.abs(turn(m.dir, Math.atan2(q.x - m.x, q.z - m.z))) < m.w + Math.asin(clamp(g / d))
}

// ----------------------------------------------------------------- things in flight

export type ShotKind = 'arrow' | 'orb' | 'axe' | 'spear' | 'crescent' | 'ember' | 'rock'
export interface Shot {
  id: number
  k: ShotKind
  by: Ref
  x: number
  z: number
  y: number
  dx: number
  dz: number
  v: number
  /** Metres still to go. */
  left: number
  r: number
  dmg: number
  blow: Blow
  /** Goes on through whoever it hits. */
  pierce: boolean
  /** Radius of the burst where it ends. */
  boom: number
  /** Turns round and flies back to the hand. */
  back: boolean
  seen: Ref[]
  el?: Element
  /** What the thing in flight is made of. */
  of?: ItemId
}
export function shoot(w: World, b: Body, k: ShotKind, dir: number, o: { range: number; v: number; mul: number; r?: number; blow?: Blow; pierce?: boolean; boom?: number; back?: boolean; el?: Element; from?: number }) {
  const from = o.from ?? 0.7
  const s: Shot = {
    id: w.nextId++, k, by: b.id, x: b.x + Math.sin(dir) * from, z: b.z + Math.cos(dir) * from, y: (isPerson(b) && b.aboard !== null ? b.y : w.surfaceY(b.x, b.z)) + (isPerson(b) && b.ride ? 2 : 1.25), dx: Math.sin(dir), dz: Math.cos(dir),
    v: o.v, left: o.range - from, r: o.r ?? 0.3, dmg: power(w, b) * o.mul, blow: { el: o.el, ...o.blow }, pierce: !!o.pierce, boom: o.boom ?? 0, back: !!o.back, seen: [], el: o.el,
    of: isPerson(b) ? b.gear.hand?.make?.parts[0] : undefined,
  }
  w.shots.push(s)
  return s
}
function tickShots(w: World, dt: number) {
  for (const s of [...w.shots]) {
    const by = w.body(s.by)
    if (!by) {
      w.shots.splice(w.shots.indexOf(s), 1)
      continue
    }
    let end = false
    // In short steps, so that nothing is flown through.
    for (let go = s.v * dt; go > 0 && !end; go -= 0.45) {
      const d = Math.min(go, 0.45, s.left)
      if (s.back && s.left <= 0) {
        const h = Math.hypot(by.x - s.x, by.z - s.z)
        if (h < 0.9) {
          end = true
          break
        }
        s.dx = (by.x - s.x) / h
        s.dz = (by.z - s.z) / h
        s.x += s.dx * Math.min(go, 0.45)
        s.z += s.dz * Math.min(go, 0.45)
      } else {
        s.x += s.dx * d
        s.z += s.dz * d
        s.left -= d
        if (s.left <= 0) {
          if (s.back) s.seen = []
          else end = true
        }
        // Cliffs and walls stop it.
        const g = w.surfaceY(s.x, s.z)
        if (g > s.y + 0.3 || w.walled(s.x - s.dx * d, s.z - s.dz * d, s.x, s.z)) {
          end = true
          if (s.back) s.left = 0
        }
        s.y = Math.max(s.y - 0.9 * d * Math.sign(Math.max(0, s.y - g - 1.35)), g + 0.7)
      }
      for (const q of foesOf(w, by, s.x, s.z, s.r)) {
        if (s.seen.includes(q.id)) continue
        s.seen.push(q.id)
        if (s.boom) {
          end = true
          break
        }
        hit(w, by, q, s.dmg, { ...s.blow, at: s.blow.pull === undefined ? { x: s.x - s.dx * 2, z: s.z - s.dz * 2 } : undefined })
        if (!s.pierce) {
          end = true
          break
        }
      }
    }
    if (!end) continue
    w.shots.splice(w.shots.indexOf(s), 1)
    if (w.mirror) continue
    if (s.boom) for (const q of foesOf(w, by, s.x, s.z, s.boom)) hit(w, by, q, s.dmg, { ...s.blow, at: { x: s.x - s.dx, z: s.z - s.dz } })
    if (s.boom) hurtBoats(w, s.x, s.z, s.boom, s.dmg * 0.6, by)
    w.emit({ t: 'fx', k: s.boom ? 'burst' : 'stick', x: s.x, z: s.z, y: s.y, r: s.boom, el: s.el, dir: Math.atan2(s.dx, s.dz), n: s.seen.length })
  }
}

// ------------------------------------------------------------ things that stay a while

export type ZoneKind = 'quake' | 'wave' | 'rain' | 'fire' | 'frost' | 'tornado' | 'storm' | 'drain' | 'beams' | 'fall' | 'haze' | 'sun'
export interface Zone {
  id: number
  k: ZoneKind
  by: Ref
  x: number
  z: number
  dir: number
  r: number
  /** Width of a strip, or number of beams. */
  w: number
  /** Metres or turns per second. */
  v: number
  t: number
  life: number
  tick: number
  due: number
  dmg: number
  blow: Blow
  el?: Element
  last: Record<string, number>
}
export function zone(w: World, b: Body, k: ZoneKind, x: number, z: number, o: { r: number; life: number; mul: number; dir?: number; w?: number; v?: number; tick?: number; blow?: Blow; el?: Element; wait?: number }): Zone {
  const q: Zone = {
    id: w.nextId++, k, by: b.id, x, z, dir: o.dir ?? b.dir, r: o.r, w: o.w ?? 1, v: o.v ?? 0, t: -(o.wait ?? 0), life: o.life, tick: o.tick ?? 0.5, due: 0,
    dmg: power(w, b) * o.mul, blow: { el: o.el, ...o.blow }, el: o.el, last: {},
  }
  w.zones.push(q)
  w.emit({ t: 'zone', z: { ...q } })
  return q
}
function tickZones(w: World, dt: number) {
  for (const z of [...w.zones]) {
    z.t += dt
    if (z.t < 0) continue
    const by = w.body(z.by)
    if (!by || z.t > z.life + dt) {
      w.zones.splice(w.zones.indexOf(z), 1)
      continue
    }
    const at = { x: z.x, z: z.z }
    const once = (q: Body, again = Infinity) => {
      if (z.t - (z.last[q.id] ?? -Infinity) < again) return false
      z.last[q.id] = z.t
      return true
    }
    if (z.k === 'quake') {
      const front = z.v * z.t
      for (const q of foesOf(w, by, z.x + Math.sin(z.dir) * z.r * 0.5, z.z + Math.cos(z.dir) * z.r * 0.5, z.r * 0.5 + z.w)) {
        if (onLine(q, z.x, z.z, z.dir, front - 2, Math.min(z.r, front + 0.5), z.w) && once(q)) hit(w, by, q, z.dmg, { ...z.blow, at: { x: q.x - Math.sin(z.dir), z: q.z - Math.cos(z.dir) } })
      }
      continue
    }
    if (z.k === 'wave') {
      const front = z.v * z.t
      for (const q of foesOf(w, by, z.x, z.z, Math.min(z.r, front + 0.3))) {
        if (Math.hypot(q.x - z.x, q.z - z.z) > front - 1.1 - girth(q) && once(q)) hit(w, by, q, z.dmg, { ...z.blow, at })
      }
      continue
    }
    if (z.k === 'fall') {
      if (w.mirror) continue
      if (z.t >= z.life && z.last.done === undefined) {
        z.last.done = 1
        for (const q of foesOf(w, by, z.x, z.z, z.r)) hit(w, by, q, z.dmg, { ...z.blow, at })
        hurtBoats(w, z.x, z.z, z.r, z.dmg, by)
        w.emit({ t: 'fx', k: 'crash', x: z.x, z: z.z, r: z.r, el: z.el })
      }
      continue
    }
    if (z.k === 'beams') {
      z.dir += z.v * dt
      z.x = by.x
      z.z = by.z
      for (const q of foesOf(w, by, z.x, z.z, z.r)) {
        for (let i = 0; i < z.w; i++) if (onLine(q, z.x, z.z, z.dir + (i / z.w) * Math.PI * 2, 1, z.r, 0.7) && once(q, z.tick)) hit(w, by, q, z.dmg, z.blow)
      }
      continue
    }
    if (z.k === 'tornado') {
      const [nx, nz] = [z.x + Math.sin(z.dir) * z.v * dt, z.z + Math.cos(z.dir) * z.v * dt]
      if (Math.abs(w.surfaceY(nx, nz) - w.surfaceY(z.x, z.z)) < 0.8) {
        z.x = nx
        z.z = nz
      }
    }
    if (z.k === 'drain') {
      z.x = by.x
      z.z = by.z
    }
    z.due -= dt
    if (z.due > 0 || w.mirror) continue
    z.due += z.tick
    if (z.k === 'storm') {
      const near = [...foesOf(w, by, z.x, z.z, z.r)].sort((a, b) => (z.last[a.id] ?? -1) - (z.last[b.id] ?? -1))[0]
      const a = w.rng() * 6.283
      const d = Math.sqrt(w.rng()) * z.r * 0.8
      const [x, y] = near ? [near.x, near.z] : [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]
      if (near) z.last[near.id] = z.t
      w.emit({ t: 'fx', k: 'bolt', x, z: y, r: 1.7, el: z.el })
      for (const q of foesOf(w, by, x, y, 1.7)) hit(w, by, q, z.dmg, { ...z.blow, at: { x, z: y } })
      continue
    }
    // In the haze one's own people get their breath back, and nobody finds them.
    if (z.k === 'haze') for (const q of w.players) if (!q.dead && (q === by || (isPerson(by) && !hostile(w, by, q))) && Math.hypot(q.x - z.x, q.z - z.z) < z.r) {
      put(w, q, 'mend', 0.8, 7)
      if (q.heat <= 0 || q.act.k === 'idle') put(w, q, 'hidden', 0.8)
    }
    // It grows, and burns more the higher it stands.
    if (z.k === 'sun') {
      const up = clamp(z.t / z.life)
      for (const q of foesOf(w, by, z.x, z.z, z.r * (0.45 + 0.55 * up))) hit(w, by, q, z.dmg * (0.6 + 0.9 * up), { ...z.blow, at: { x: q.x, z: q.z } })
      continue
    }
    if (z.k === 'fire') hurtBoats(w, z.x, z.z, z.r, z.dmg, by)
    for (const q of foesOf(w, by, z.x, z.z, z.r)) hit(w, by, q, z.dmg, { ...z.blow, at: z.k === 'tornado' ? at : { x: q.x, z: q.z } })
  }
}

// ---------------------------------------------------------------------- arts at work

export interface Cast {
  k: 'cast'
  art: ArtId
  t: number
  len: number
  /** Next step. */
  i: number
  /** Where it is meant to go. */
  x: number
  z: number
  /** Where it began. */
  sx: number
  sz: number
  dir: number
  /** Whatever the art wants to remember, and whom it has struck. */
  n: number
  seen: Ref[]
  el?: Element
  foe?: Ref
}
/** The farthest spot towards x, z on which one can come down after a leap. */
export function landing(w: World, b: Body, x: number, z: number, reach: number): [number, number] {
  const d = Math.min(reach, Math.hypot(x - b.x, z - b.z))
  const a = Math.atan2(x - b.x, z - b.z)
  const g = w.groundY(b.x, b.z)
  for (let k = d; k > 0.4; k -= 0.4) {
    const [px, pz] = [b.x + Math.sin(a) * k, b.z + Math.cos(a) * k]
    if (!w.open(Math.floor(px) + HALF, Math.floor(pz) + HALF, 'person') || w.groundY(px, pz) - g > 1.5 || w.walled(b.x, b.z, px, pz)) continue
    return [px, pz]
  }
  return [b.x, b.z]
}
/** `wait` holds everything back for a moment, so that the other can see it coming. */
export function begin(w: World, b: Body, art: ArtId, x: number, z: number, wait = 0): Cast {
  const a = ARTS[art]
  let dir = Math.hypot(x - b.x, z - b.z) > 0.1 ? Math.atan2(x - b.x, z - b.z) : b.dir
  if (a.aim === 'self') dir = b.dir
  const d = Math.hypot(x - b.x, z - b.z)
  if (a.aim === 'spot' && a.range && d > a.range) {
    x = b.x + ((x - b.x) / d) * a.range
    z = b.z + ((z - b.z) / d) * a.range
  }
  const c: Cast = { k: 'cast', art, t: -wait, len: a.len, i: 0, x, z, sx: b.x, sz: b.z, dir, n: 0, seen: [], el: isPerson(b) ? elementOf(b.gear.hand) : undefined }
  // In the saddle the rider turns, and the animal only for what it does itself.
  if (!(isPerson(b) && b.ride) || a.nose) b.dir = dir
  b.cds[art] = a.cd
  if (art !== 'hide') off(b, 'hidden')
  a.start?.(w, b, c)
  const sign = wait > 0 && SIGNS[art]
  if (sign) {
    const [k, r, wide, at, t] = sign
    const [mx, mz] = at === 'spot' ? [c.x, c.z] : at === 'ahead' ? ahead(b, 1.2) : [b.x, b.z]
    mark(w, b, k, mx, mz, dir, r, wide, wait + t)
  }
  w.emit({ t: 'art', who: b.id, art, x: b.x, z: b.z, dir, tx: c.x, tz: c.z, len: c.len, el: c.el, wait })
  return c
}
/** Runs an art on. Gives the speed it moves the body with, or nothing. */
export function tickCast(w: World, b: Body, c: Cast, dt: number): [number, number] | null {
  const a = ARTS[c.art]
  c.t += dt
  const mine = () => (isPerson(b) ? b.act === c : b.cast === c) && b.hp > 0
  while (a.steps && c.i < a.steps.length && c.t >= a.steps[c.i][0]) {
    a.steps[c.i++][1](w, b, c)
    if (!mine()) return null
  }
  const v = c.t < 0 ? null : (a.flow?.(w, b, c, dt) ?? null)
  if (!mine()) return null
  if (c.t >= c.len) {
    if (isPerson(b)) b.act = { k: 'idle' }
    else {
      b.cast = null
      b.st = 'recover'
      b.t = a.rest ?? 0.6
    }
    a.done?.(w, b, c)
  }
  return v
}
/** Moves in a straight line between two moments of the art. */
export const rush = (c: Cast, from: number, to: number, metres: number): [number, number] | null => {
  if (c.t < from || c.t > to) return null
  const v = metres / (to - from)
  return [Math.sin(c.dir) * v, Math.cos(c.dir) * v]
}
/** Carries a body through the air from where the art began to where it aims. */
export function fly(b: Body, c: Cast, from: number, to: number) {
  if (c.t < from) return
  const q = clamp((c.t - from) / (to - from))
  b.x = c.sx + (c.x - c.sx) * q
  b.z = c.sz + (c.z - c.sz) * q
}

export function tickFight(w: World, dt: number) {
  for (const m of w.marks) m.t -= dt
  if (w.marks.some((m) => m.t <= 0)) w.marks = w.marks.filter((m) => m.t > 0)
  tickShots(w, dt)
  tickZones(w, dt)
}

// --------------------------------------------------------------------- who has what

/** What an art is called with this staff in hand. */
export const artName = (id: ArtId) => ARTS[id].name
export const wears = (p: Player, id: ItemId) => Object.values(p.gear).some((s) => s && item(s.id) === item(id))
