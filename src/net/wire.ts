// How people, beasts and things are written down on the way from the world itself to its likenesses.
// Whatever is read here was written on somebody else's screen, so nothing in it is taken for granted.

import { ITEMS, PIECES, SPECIES, NODES, titleOf, type GearSlot, type ItemId, type Stack } from '../sim/data.ts'
import { ARTS, type ArtId } from '../sim/arts.ts'
import type { Asked, Swap, Wrong } from '../sim/company.ts'
import type { Aura, Shot, Zone, Mark, Ref } from '../sim/fight.ts'
import { MIND, type Mind } from '../sim/folk.ts'
import { HULLS, type Boat } from '../sim/sea.ts'
import { HUES, type Mood } from '../sim/ink.ts'
import { isId, TITLE, type Art, type Picture } from '../sim/pictures.ts'
import type { Act, Animal, Bag, Look, Player, Struct, World } from '../sim/world.ts'
import { get, put, round } from './pack.ts'

/** Where everybody meets who has the same game open. */
export const roomOf = (id: string) => `w-${id}`
/** Metres around a visitor in which they are told of whoever comes, and at which they lose sight of them. */
export const NEAR = 62
export const FAR = 70
/** How often a second something new is held up at most, and at least. */
export const RATE = 15
export const BEAT = 2
/** Seconds after which somebody who has not been heard of is taken to have left. */
export const LOST = 12

export type Fields = Record<string, unknown>
/** One line of what has happened. The first letter says what it is about. */
export type Line = [string, ...unknown[]]
/** Lines in a row, after the number of the first. */
export type Run = [number, ...Line[]]
/** What the world says to one visitor: whether they are in, how many orders are done, how often it has moved them, where they are, and the first line they need. */
export type Nod = [peer: string, state: 1 | 2 | 3 | 4, done: number, hop: number, x: number, z: number, from: number]
/** A piece of an island on its way to somebody: whose, which, of how many. */
export type Piece = [peer: string, i: number, n: number, ...text: string[]]

export interface HostCard {
  /** The one whose window it goes on in, or who has just closed it. */
  g?: 'host' | 'bye'
  v?: string
  /** Seconds the world has been running, and its days. */
  t?: [number, number]
  /** Where everything is. */
  m?: string
  l?: Run[]
  k?: Nod[]
  c?: Piece
  /** Seconds until the next card, if they are few. */
  z?: number | null
}
export interface GuestCard {
  g?: 'guest'
  v?: string
  /** A word that this person is known by, and what they are called. */
  s?: string
  n?: string
  lk?: number[]
  /** How many pieces of the island have come. */
  w?: number
  /** Everything is ready: they can be put into the world. */
  r?: number
  /** How late it is for them, in tenths of a second. */
  h?: number
  /** The last line up to which nothing is missing. */
  a?: number
  p?: [x: number, z: number, dir: number, hop: number, ix: number, iz: number, busy: number]
  q?: [number, string, ...unknown[]][]
  /** What they have open. */
  o?: ['s' | 'b', number] | ['p', string] | 0
}
export interface LobbyCard {
  /** An island is open here, somebody is on the way to the one for all, or wants to go on here with what they have open elsewhere. */
  g?: 'open' | 'way' | 'heir'
  v?: string
  /** By what the one who looks after the island for all is known. */
  s?: string
  /** Which world, whose, how many people play in it, and which day it is there. On the way: whether they may wake it. */
  i?: string
  n?: string
  c?: number
  d?: number
}

// ---------------------------------------------------------------------- motion

/** Letters for one body: who, where, which way, how fast. */
export const STEP = 11
const SPAN = 1300
export const motion = (tag: number, x: number, z: number, dir: number, v: number) =>
  put(tag, 2) + put((x + SPAN) * 100, 3) + put((z + SPAN) * 100, 3) + put(((((dir / (Math.PI * 2)) % 1) + 1) % 1) * 4095, 2) + put(v * 4 + 8, 1)
export const unmotion = (s: string, at: number) => ({
  tag: get(s, at, 2), x: get(s, at + 2, 3) / 100 - SPAN, z: get(s, at + 5, 3) / 100 - SPAN, dir: (get(s, at + 8, 2) / 4095) * Math.PI * 2, v: (get(s, at + 10, 1) - 8) / 4,
})

// ---------------------------------------------------------------------- things

export type Flat = 0 | [ItemId, number] | [ItemId, number, string, number, string, number, ([number, number] | 0)?, [string, string, number]?]
export const flat = (s: Stack | null | undefined): Flat =>
  !s ? 0 : s.make ? [s.id, s.n, s.make.parts.join(' '), s.make.q, s.make.by, s.make.dye ?? -1, ...(s.make.at || s.make.art ? [s.make.at ?? 0] : []), ...(s.make.art ? [[s.make.art, s.make.title ?? '', s.make.no ?? 1]] : [])] as Flat : [s.id, s.n]
const known = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id)
export function stack(v: unknown): Stack | null {
  if (!Array.isArray(v) || !known(v[0]) || !Number.isInteger(v[1]) || v[1] < 1) return null
  const s: Stack = { id: v[0], n: v[1] }
  if (typeof v[2] !== 'string') return s
  s.make = { parts: v[2].split(' ').filter(known), q: num(v[3], 1), by: String(v[4] ?? '').slice(0, 24) }
  if (num(v[5], -1) >= 0) s.make.dye = num(v[5])
  if (Array.isArray(v[6])) s.make.at = [num(v[6][0]), num(v[6][1])]
  if (Array.isArray(v[7]) && isId(v[7][0])) Object.assign(s.make, { art: v[7][0], title: word(v[7][1], TITLE), no: num(v[7][2], 1) })
  return s
}
export const num = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : or)
export const word = (v: unknown, max = 40): string => (typeof v === 'string' ? v.slice(0, max) : '')
/** Either of the two ways of knowing a body. */
export const ref = (v: unknown): Ref | null => (typeof v === 'string' || Number.isInteger(v) ? v as Ref : null)

export const GEAR: GearSlot[] = ['hand', 'body', 'head', 'back', 'pack']
export const flatLook = (l: Look) => [l.skin, l.hair, l.hairColor, l.build, l.beard ?? -1]
export function look(v: unknown): Look {
  const a = Array.isArray(v) ? v : []
  const at = (i: number, most: number) => Math.max(0, Math.min(most, Math.floor(num(a[i]))))
  return { skin: at(0, 9), hair: at(1, 9), hairColor: at(2, 9), build: at(3, 3), ...(num(a[4], -1) >= 0 ? { beard: at(4, 9) } : {}) }
}

// ------------------------------------------------------------------------ acts

/** What somebody is doing. When it began takes the place of how long it has gone on. */
export function flatAct(a: Act, now: number): Fields | 0 {
  if (a.k === 'idle') return 0
  const { t, seen, i, hit, picks, ...o } = { t: 0, seen: 0, i: 0, hit: 0, picks: 0, ...a } as Record<string, unknown>
  void seen, i, hit, picks
  for (const k in o) if (typeof o[k] === 'number') o[k] = round(o[k] as number)
  return { ...o, t0: round(now - (t as number)) }
}
const ACTS = ['work', 'swing', 'cast', 'craft', 'roll', 'eat', 'toil', 'fish', 'mime', 'sit', 'sleep', 'wake']
export function act(v: unknown, now: number): Act {
  if (!v || typeof v !== 'object') return { k: 'idle' }
  const { t0, ...o } = v as Record<string, unknown>
  if (!ACTS.includes(o.k as string) || (o.k === 'cast' && !Object.hasOwn(ARTS, o.art as string))) return { k: 'idle' }
  return { seen: [], i: 0, hit: true, picks: [], len: 1, ...o, t: now - num(t0, now) } as unknown as Act
}
export const flatCast = (c: Animal['cast'], now: number) => (c ? [c.art, round(now - c.t), round(c.len), round(c.x), round(c.z), round(c.dir), c.n] : 0)
export function cast(v: unknown, now: number): Animal['cast'] {
  if (!Array.isArray(v) || !Object.hasOwn(ARTS, v[0] as string)) return null
  return { k: 'cast', art: v[0] as ArtId, t: now - num(v[1], now), len: num(v[2], 1), i: 99, x: num(v[3]), z: num(v[4]), sx: 0, sz: 0, dir: num(v[5]), n: num(v[6]), seen: [] }
}

/** Ends of what wears off, kept as they were first said, so that the same end is not said again and again. */
export class Ends {
  private readonly at = new Map<string, number>()
  of(key: string, end: number): number {
    const had = this.at.get(key)
    if (had !== undefined && Math.abs(had - end) < 0.12) return had
    const v = round(end, 20)
    this.at.set(key, v)
    return v
  }
}
export const flatAuras = (list: Aura[], now: number, ends: Ends) => list.map((a) => [a.k, ends.of(`a${a.k}`, now + a.t), round(a.len, 10), round(a.v), a.n])
export const auras = (v: unknown, now: number): Aura[] =>
  (Array.isArray(v) ? v : []).filter((a): a is unknown[] => Array.isArray(a) && typeof a[0] === 'string').map((a) => ({ k: a[0] as Aura['k'], t: num(a[1]) - now, len: num(a[2], 1), v: num(a[3]), n: num(a[4], 1), due: 99 }))

// ---------------------------------------------------------------------- bodies

/** An animal somebody rides is not among the others. */
export const flatRide = (a: Animal | null) => (a ? [a.id, a.sp, round(a.tint), a.big ?? 0, round(a.age, 20)] : 0)
export function beast(id: number, sp: unknown): Animal | null {
  if (typeof sp !== 'string' || !Object.hasOwn(SPECIES, sp)) return null
  return { id, sp: sp as Animal['sp'], x: 0, z: 0, dir: 0, hp: 1, age: 1, st: 'idle', t: 1, hunger: 0, tx: 0, tz: 0, prey: null, foe: null, angry: 0, speed: 0, hurt: 0, stuck: 0, kx: 0, kz: 0, tint: 0.5, auras: [], cds: {}, cast: null }
}
export function ride(v: unknown): Animal | null {
  if (!Array.isArray(v)) return null
  const a = beast(num(v[0]), v[1])
  if (a) Object.assign(a, { tint: num(v[2], 0.5), big: num(v[3]) || undefined, age: num(v[4], 1) })
  return a
}
/** What people of the island remember of those who play. */
function flatMind(m: Mind, real: string[]) {
  const of = (d: Record<string, number>) => Object.fromEntries(real.filter((id) => d[id] !== undefined).map((id) => [id, round(d[id], 10)]))
  return { j: m.job, f: of(m.feel), m: of(m.met), o: of(m.told), k: m.ask, w: m.with, u: round(m.until), r: m.tricks, h: m.wish ?? 0 }
}
function mind(q: Player, v: unknown) {
  const o = (v ?? {}) as Record<string, unknown>
  Object.assign((q.mind ??= MIND()), { job: o.j ?? q.mind.job, feel: o.f ?? {}, met: o.m ?? {}, told: o.o ?? {}, ask: o.k ?? null, with: o.w ?? null, until: num(o.u), tricks: o.r ?? null, wish: isId(o.h) ? o.h : undefined })
}

/** Who struck first between two who play. */
export const flatWrong = (o: Wrong | null, now: number, ends: Ends) => (o && o.until > now ? [o.by, ends.of('wrong', o.until)] : 0)
export const wrong = (v: unknown): Wrong | null => (Array.isArray(v) ? { by: word(v[0]), until: num(v[1]) } : null)
export const flatAsked = (o: Asked | null) => (o ? [o.by, o.what, round(o.until, 10)] : 0)
export const asked = (v: unknown): Asked | null => (Array.isArray(v) && (v[1] === 'swap' || v[1] === 'duel') ? { by: word(v[0]), what: v[1], until: num(v[2]) } : null)
/** What lies between two who trade, as one of them sees it. */
export const flatSwap = (o: Swap | null) => (o ? [o.with, o.mine.map(flat), o.ok ? 1 : 0, o.theirs.map(flat), o.agreed ? 1 : 0, o.lay] : 0)
export function swap(v: unknown): Swap | null {
  if (!Array.isArray(v)) return null
  const goods = (q: unknown) => (Array.isArray(q) ? q : []).map(stack).filter((s): s is Stack => !!s)
  return { with: word(v[0]), mine: goods(v[1]), ok: !!v[2], theirs: goods(v[3]), agreed: !!v[4], lay: (Array.isArray(v[5]) ? v[5] : []).map((l: unknown) => (Array.isArray(l) ? [num(l[0]), num(l[1])] : [0, 0])) }
}

/** All that is seen of a person. */
export function person(w: World, p: Player, ends: Ends, real: string[]): Fields {
  const at = w.now
  return {
    n: p.name, l: flatLook(p.look), b: p.band, M: p.max, g: GEAR.map((k) => flat(p.gear[k])), h: Math.ceil(p.hp), d: p.dead > 0 ? ends.of('dead', at + p.dead) : 0,
    o: p.aboard, r: flatRide(p.ride), w: p.swim ? 1 : 0, u: flatAuras(p.auras, at, ends), H: p.heat > 0 ? 1 : 0, q: p.duel,
    t: p.goal?.t === 'person' && p.goal.hit ? p.goal.id : 0, f: p.mind?.foe ?? 0, m: p.mind ? flatMind(p.mind, real) : 0,
    ...(p.mind ? {} : { T: titleOf(p.skills), Y: Math.ceil(p.deeds.bounty / 10) * 10, G: flatWrong(p.wronged, at, ends) }),
  }
}
/** Writes down in a person what has been said about them. */
export function tellPerson(w: World, p: Player, f: Fields) {
  const at = w.now
  for (const k in f) {
    const v = f[k]
    if (k === 'n') p.name = word(v, 24)
    else if (k === 'l') p.look = look(v)
    else if (k === 'b') p.band = v as Player['band']
    else if (k === 'M') p.max = num(v, 100)
    else if (k === 'g' && Array.isArray(v)) GEAR.forEach((s, i) => (p.gear[s] = stack(v[i])))
    else if (k === 'h') p.hp = num(v)
    else if (k === 'd') p.dead = v ? Math.max(0.05, num(v) - at) : 0
    else if (k === 'o') p.aboard = v === null ? null : num(v)
    else if (k === 'r') p.ride = ride(v)
    else if (k === 'w') p.swim = !!v
    else if (k === 'u') p.auras = auras(v, at)
    else if (k === 'H') p.heat = v ? 1 : 0
    else if (k === 'q') p.duel = typeof v === 'string' ? v : null
    else if (k === 't') p.goal = typeof v === 'string' ? { t: 'person', id: v, hit: true } : null
    else if (k === 'm') { if (v) mind(p, v) }
    else if (k === 'a') p.act = act(v, at)
    else if (k === 'D') p.dir = num(v)
    else if (k === 'T') p.title = word(v)
    else if (k === 'Y') p.deeds.bounty = num(v)
    else if (k === 'G') p.wronged = wrong(v)
  }
  if ('f' in f && p.mind) p.mind.foe = f.f ? ref(f.f) : null
}
export function animal(w: World, a: Animal, ends: Ends): Fields {
  const at = w.now
  return {
    s: a.sp, T: round(a.tint), B: a.big ?? 0, A: round(a.age, 20), h: Math.ceil(a.hp), S: a.st, w: a.owner ?? 0, y: a.stay ? 1 : 0, f: a.foe ?? 0, G: a.angry > 0 ? 1 : 0,
    U: a.under ? ends.of('under', at + a.under) : 0, o: a.aboard ?? null, u: flatAuras(a.auras, at, ends), c: flatCast(a.cast, at), Z: a.guise ? 1 : 0,
  }
}
export function tellAnimal(w: World, a: Animal, f: Fields) {
  const at = w.now
  for (const k in f) {
    const v = f[k]
    if (k === 'T') a.tint = num(v, 0.5)
    else if (k === 'B') a.big = num(v) || undefined
    else if (k === 'A') a.age = num(v, 1)
    else if (k === 'h') a.hp = num(v)
    else if (k === 'S') a.st = v as Animal['st']
    else if (k === 'w') a.owner = typeof v === 'string' ? v : null
    else if (k === 'y') a.stay = !!v
    else if (k === 'f') a.foe = v ? ref(v) : null
    else if (k === 'G') a.angry = v ? 1 : 0
    else if (k === 'U') a.under = v ? Math.max(0.05, num(v) - at) : 0
    else if (k === 'o') a.aboard = v === null ? null : num(v)
    else if (k === 'u') a.auras = auras(v, at)
    else if (k === 'c') a.cast = cast(v, at)
    else if (k === 'Z') a.guise = !!v
  }
}
export const boat = (b: Boat): Fields => ({ k: b.kind, M: b.mat, w: b.own, c: b.crew, h: Math.ceil(b.hp), D: b.dye ?? -1, s: round(b.set, 5), R: b.rush > 0 ? 1 : 0, A: b.art ?? 0 })
export function tellBoat(b: Boat, f: Fields) {
  for (const k in f) {
    const v = f[k]
    if (k === 'M' && known(v)) b.mat = v
    else if (k === 'w') b.own = word(v)
    else if (k === 'c' && Array.isArray(v)) b.crew = HULLS[b.kind].seats.map((_, i) => ref(v[i]))
    else if (k === 'h') b.hp = num(v)
    else if (k === 'D') b.dye = num(v, -1) < 0 ? undefined : num(v)
    else if (k === 's') b.set = num(v)
    else if (k === 'R') b.rush = v ? 1 : 0
    else if (k === 'A') b.art = isId(v) ? v : undefined
  }
}

// ------------------------------------------------------------- what stands and lies about

export const struct = (s: Struct): Fields => ({ p: s.piece, m: s.mat, x: s.x, y: round(s.y, 1000), z: s.z, r: s.r, i: s.tx, j: s.tz, ...(s.own ? { w: s.own } : {}), ...(s.crop ? { c: [s.crop.id, round(s.crop.from, 10000), round(s.crop.ripe, 10000)] } : {}), ...(s.text ? { t: s.text } : {}), ...(s.box ? { b: s.box.length } : {}), ...(s.by ? { B: s.by } : {}), ...(s.lock ? { L: [s.lock.by, flat(s.lock.with)] } : {}), ...(s.art ? { A: [s.art.id, s.art.title, s.art.by, s.art.q, s.art.no] } : {}) })
const art = (v: unknown[]): Art => ({ id: v[0] as string, title: word(v[1], TITLE), by: word(v[2], 24), q: Math.max(0, Math.min(3, num(v[3], 1))), no: num(v[4], 1) })
/** What there is to say about a drawing. The drawing itself is sent for when somebody sees it. */
export const picture = (q: Picture): Fields => ({ b: q.by, n: q.name, m: q.mood, d: q.day, k: q.n })
export function newPicture(id: unknown, v: unknown): Picture | null {
  const f = (v ?? {}) as Record<string, unknown>
  if (!isId(id) || typeof f.m !== 'object') return null
  const m = (f.m ?? {}) as Record<string, unknown>
  const mood = Object.fromEntries(['full', 'light', 'warm', 'vivid', 'busy', 'even'].map((k) => [k, num(m[k])])) as unknown as Mood
  mood.hues = (Array.isArray(m.hues) ? m.hues : []).filter((h): h is Mood['hues'][number] => Array.isArray(h) && typeof h[0] === 'string' && Object.hasOwn(HUES, h[0])).map((h) => [h[0], num(h[1])])
  return { id, by: word(f.b, 48), name: word(f.n, TITLE), data: '', mood, day: num(f.d), n: num(f.k) }
}
export function newStruct(id: number, v: unknown, had: Struct | undefined, now: number): Struct | null {
  const f = (v ?? {}) as Record<string, unknown>
  if (typeof f.p !== 'string' || !Object.hasOwn(PIECES, f.p) || !known(f.m)) return null
  const c = Array.isArray(f.c) && known(f.c[0]) ? { id: f.c[0], from: num(f.c[1]), ripe: num(f.c[2]) } : undefined
  return {
    id, piece: f.p as Struct['piece'], mat: f.m, x: num(f.x), y: num(f.y), z: num(f.z), r: num(f.r), tx: num(f.i), tz: num(f.j), paid: [], born: had?.born ?? now,
    ...(Array.isArray(f.A) && isId(f.A[0]) ? { art: art(f.A) } : {}),
    ...(typeof f.w === 'string' ? { own: f.w } : {}), ...(typeof f.B === 'string' ? { by: word(f.B, 48) } : {}), ...(Array.isArray(f.L) && typeof f.L[0] === 'string' ? { lock: { by: word(f.L[0], 48), with: stack(f.L[1]) ?? { id: 'lock', n: 1 } } } : {}), ...(c ? { crop: c } : {}), ...(typeof f.t === 'string' ? { text: word(f.t, 400) } : {}), ...(f.b ? { box: had?.box ?? (Array(Math.min(64, num(f.b))).fill(null) as Bag) } : {}),
  }
}
export const isNodeKind = (k: unknown) => typeof k === 'string' && Object.hasOwn(NODES, k)

/** Things in flight and on the ground, without what they do to whom. */
export const shot = (s: Shot) => [s.id, s.k, s.by, round(s.x), round(s.z), round(s.y), round(s.dx, 1000), round(s.dz, 1000), s.v, round(s.left), s.r, s.back ? 1 : 0, s.el ?? 0, s.of ?? 0]
export const newShot = (v: unknown[]): Shot => ({
  id: num(v[0]), k: v[1] as Shot['k'], by: ref(v[2]) ?? 0, x: num(v[3]), z: num(v[4]), y: num(v[5]), dx: num(v[6]), dz: num(v[7]), v: num(v[8], 10), left: num(v[9]), r: num(v[10]), back: !!v[11],
  ...(v[12] ? { el: v[12] as Shot['el'] } : {}), ...(known(v[13]) ? { of: v[13] } : {}), dmg: 0, blow: {}, pierce: true, boom: 0, seen: [],
})
export const zone = (z: Zone) => ({ id: z.id, k: z.k, by: z.by, x: z.x, z: z.z, dir: z.dir, r: z.r, w: z.w, v: z.v, t: z.t, life: z.life, el: z.el })
export const newZone = (z: Partial<Zone>): Zone => ({ id: 0, k: 'wave', by: 0, x: 0, z: 0, dir: 0, r: 1, w: 1, v: 0, t: 0, life: 1, ...z, tick: 9, due: 9, dmg: 0, blow: {}, last: {} })
export type { Mark }
