// What people draw, and what becomes of it in the world: it hangs on walls, flies from poles, drives ships and is
// worn on shoulders. The drawing itself is kept once, however often it is painted.

import { PIECES, type ItemId, type PieceId, type Stack } from './data.ts'
import { idOf, LETTERS, moodOf, read, type Mood } from './ink.ts'
import { taken } from './law.ts'
import { mine, robbed } from './locks.ts'
import { range } from './rng.ts'
import type { Boat } from './sea.ts'
import { daubed } from './tastes.ts'
import { hangKey, type Player, type Struct, type World } from './world.ts'

/** A drawing somebody has brought into this world. */
export interface Picture {
  id: string
  /** Who did, and what they call it. */
  by: string
  name: string
  /** The drawing itself. Empty as long as it has not been sent for. */
  data: string
  mood: Mood
  day: number
  /** How often it has been painted. */
  n: number
  /** The moment it was handed over, as long as it has not been painted yet. */
  fresh?: number
}
/** A drawing as it is painted on something: what it is called, who held the brush, how well, and which one after the first it is. */
export interface Art {
  id: string
  title: string
  by: string
  q: number
  no: number
}

/** What can be painted on, and what that takes: flowers of any colour, and fibre where there is no cloth yet. */
export const TAKES: Partial<Record<PieceId | 'cape', { flowers: number; fiber?: number }>> = {
  easel: { flowers: 2, fiber: 4 }, frame: { flowers: 2, fiber: 4 }, mural: { flowers: 2 }, rug: { flowers: 2 }, banner: { flowers: 1 }, sign: { flowers: 1 }, cape: { flowers: 2 }, sail: { flowers: 3 },
}
/** From where a painting can be taken along. */
export const HOLDERS: PieceId[] = ['easel', 'frame']
/** How many different drawings one person may bring into a world, and how many there may be altogether. */
export const EACH = 40
export const ALL = 100
/** Letters of a drawing in one order or one answer. */
export const PART = 900
export const TITLE = 20
export const isId = (v: unknown): v is string => typeof v === 'string' && /^p[0-9a-z]{1,11}$/.test(v)

/** What each drawing is like. The same drawing is the same in every world. */
const moods = new Map<string, Mood>()
export const moodFor = (id: string | undefined): Mood | undefined => (id === undefined ? undefined : moods.get(id))
/** Puts a drawing where the world can find it. */
export function shelve(w: World, pic: Picture) {
  w.pictures.set(pic.id, pic)
  moods.set(pic.id, pic.mood)
}

// ------------------------------------------------------------------- bringing one along

/** Every drawing that can be seen or is carried around somewhere. */
function* used(w: World): Generator<string | undefined> {
  for (const s of w.structs.values()) {
    yield s.art?.id
    for (const q of s.box ?? []) yield q?.make?.art
  }
  for (const b of w.boats.values()) {
    yield b.art
    for (const q of b.hold) yield q?.make?.art
  }
  for (const q of w.piles.values()) for (const s of q.items) yield s.make?.art
  for (const p of [...w.players, ...w.away, ...w.resting]) {
    for (const s of p.bag) yield s?.make?.art
    for (const s of Object.values(p.gear)) yield s?.make?.art
    if (p.act.k === 'toil') yield p.act.art
    yield p.mind?.hang?.make?.art
  }
}
/** Lets go of drawings that are nowhere any more. */
export function sweep(w: World) {
  const all = new Set(used(w))
  for (const [id, q] of w.pictures) if (!all.has(id) && !(q.fresh !== undefined && w.now - q.fresh < 90)) {
    w.pictures.delete(id)
    w.changes?.pictures.add(id)
  }
}
const title = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, TITLE) || '이름 없는 그림'
/** Hands a drawing over, a piece at a time. With the last piece it is in the world. */
export function lend(w: World, p: Player, id: string, name: string, i: number, n: number, text: string): string | null {
  const had = w.pictures.get(id)
  if (had) {
    if (had.by === p.id && had.name !== title(name)) {
      had.name = title(name)
      w.changes?.pictures.add(id)
    }
    return null
  }
  if (n < 1 || i >= n || n > Math.ceil(LETTERS / PART)) return '그림이 너무 큽니다'
  let l = w.lent.get(p.id)
  if (l?.id !== id || l.parts.length !== n) w.lent.set(p.id, (l = { id, parts: Array(n).fill('') }))
  l.parts[i] = text
  if (l.parts.some((s) => !s)) return null
  w.lent.delete(p.id)
  const data = l.parts.join('')
  // Whatever it calls itself, it is what is in it.
  const shown = idOf(data) === id ? read(data) : null
  if (!shown) return '그림을 읽을 수 없습니다'
  const of = () => [...w.pictures.values()].filter((q) => q.by === p.id).length
  if (w.pictures.size >= ALL || of() >= EACH) sweep(w)
  if (of() >= EACH) return `이 섬에는 한 사람이 그림 ${EACH}가지까지 가져올 수 있습니다. 걸어 둔 것을 지우면 자리가 납니다`
  if (w.pictures.size >= ALL) return '이 섬에는 그림이 가득합니다'
  shelve(w, { id, by: p.id, name: title(name), data, mood: moodOf(shown), day: w.day, n: 0, fresh: w.now })
  w.changes?.pictures.add(id)
  return null
}
/** A piece of a drawing for somebody who has not got it yet: of how many, and the letters. */
export function sketch(w: World, id: string, i: number): [n: number, text: string] | null {
  const data = w.pictures.get(id)?.data
  return data ? [Math.ceil(data.length / PART), data.slice(i * PART, (i + 1) * PART)] : null
}

// ------------------------------------------------------------------------ painting

/** On what: something that stands or hangs somewhere, the sail of the ship one is on, or the cape one wears. */
export type On = 's' | 'b' | 'w'
type Canvas = { key: PieceId | 'cape'; s?: Struct; b?: Boat; cape?: Stack }
/** What somebody has painted on an easel is theirs until they take it along, whoever the easel belongs to. */
const byHand = (w: World, p: Player, s: Struct) => s.piece === 'easel' && s.art?.by === p.name && w.pictures.get(s.art.id)?.by === p.id
/** What is to be painted on, or why it cannot be. */
export function canvas(w: World, p: Player, on: On, n: number): Canvas | string {
  if (on === 'w') return p.gear.back?.id === 'cape' ? { key: 'cape', cape: p.gear.back } : '망토를 두르고 있어야 합니다'
  if (on === 'b') {
    const b = w.boats.get(n)
    return b?.kind === 'sail' && b.own === p.id && p.aboard === n ? { key: 'sail', b } : '당신의 돛배에 타고 있어야 합니다'
  }
  const s = w.structs.get(n)
  if (!s || !TAKES[s.piece]) return '여기에는 그릴 수 없습니다'
  if (Math.hypot(s.x - p.x, s.z - p.z) > 5) return '너무 멉니다'
  // An easel that nobody uses is there for everybody.
  const no = (s.piece === 'easel' && !s.own && !s.art) || byHand(w, p, s) ? null : w.others(p, s)
  return no ?? { key: s.piece, s }
}
export interface Spot {
  on: On
  n: number
  key: PieceId | 'cape'
  s?: Struct
  /** The drawing that is on it now. */
  art?: string
}
/** Everything within reach that one can paint on, what is closest first. */
export function spots(w: World, p: Player): Spot[] {
  const out: (Spot & { far: number })[] = []
  const see = (on: On, n: number, far: number) => {
    const c = canvas(w, p, on, n)
    if (typeof c !== 'string') out.push({ on, n, key: c.key, s: c.s, art: c.s?.art?.id ?? c.b?.art ?? c.cape?.make?.art, far })
  }
  for (const s of [...w.propsNear(p.x, p.z, 5), ...w.hangs.values()]) if (TAKES[s.piece]) see('s', s.id, Math.hypot(s.x - p.x, s.z - p.z))
  if (p.aboard !== null) see('b', p.aboard, 0)
  see('w', 0, 9)
  return out.sort((a, b) => a.far - b.far)
}
const FLOWERS = ['flowerRed', 'flowerBlue', 'flowerYellow', 'flowerMoon'] as const
export const flowers = (w: World, p: Player) => FLOWERS.reduce((n, id) => n + w.count(p, id), 0)
/** What is missing for it. */
export function short(w: World, p: Player, key: PieceId | 'cape'): string | null {
  const t = TAKES[key]!
  if (flowers(w, p) < t.flowers) return `물감으로 쓸 꽃이 ${t.flowers}송이 있어야 합니다`
  if (w.count(p, 'fiber') < (t.fiber ?? 0)) return `천을 짤 풀섬유가 ${t.fiber}개 있어야 합니다`
  return null
}
/** Takes up the brush, or wipes off what is there. */
export function paint(w: World, p: Player, on: On, n: number, id: string | null): string | null {
  if (p.dead || p.swim || (p.act.k !== 'idle' && p.act.k !== 'sit' && p.act.k !== 'toil')) return null
  const c = canvas(w, p, on, n)
  if (typeof c === 'string') return c
  if (id === null) {
    set(w, c, undefined)
    return null
  }
  if (!w.pictures.has(id)) return '그림을 찾을 수 없습니다'
  const no = short(w, p, c.key)
  if (no) return no
  if (on === 'b') return painted(w, p, on, n, id)
  w.halt(p)
  if (c.s) p.dir = PIECES[c.s.piece].layer === 'hang' ? c.s.r * (Math.PI / 2) + Math.PI : Math.atan2(c.s.x - p.x, c.s.z - p.z)
  // A cape is not painted but embroidered.
  p.act = { k: 'toil', what: on === 'w' ? 'sew' : 'paint', t: 0, len: (c.key === 'mural' ? 4.2 : 3.2) / (1 + p.skills.paint / 160), on, art: id, ...(c.s ? { id: n } : {}), ...(c.key === 'rug' ? { low: true } : {}) }
  return null
}
/** A piece of plaster is two metres wide and a little higher than that. */
const PLASTER = 1.06
/** Pieces of bare plaster side by side, as many as it takes for a drawing that is so many times wider than it is high. */
export function stretch(w: World, p: Player, s: Struct, wide: number): Struct[] {
  const need = Math.min(6, Math.ceil(wide * PLASTER - 0.25))
  const [dx, dz] = s.r % 2 ? [0, 1] : [1, 0]
  const out = [s]
  let ways = [-1, 1]
  for (let k = 1; ways.length && out.length < need; k++) ways = ways.filter((way) => {
    const q = w.hangs.get(hangKey(s.tx + dx * way * k, s.tz + dz * way * k, s.r))
    return out.length < need && q?.piece === 'mural' && !q.art && q.y === s.y && !w.others(p, q) && out.push(q)
  })
  // From the end that is closer to the other one.
  out.sort((a, b) => a.x - b.x || a.z - b.z)
  const far = (q: Struct) => Math.hypot(q.x - p.x, q.z - p.z)
  return far(out[0]) > far(out[out.length - 1]) ? out.reverse() : out
}
/** Paints one drawing across several pieces of a wall, one after the other. */
export function across(w: World, p: Player, ids: number[], id: string): string | null {
  if (p.dead || p.swim) return null
  const all = ids.map((n) => w.structs.get(n))
  if (!all.length || all.some((s) => s?.piece !== 'mural' || Math.hypot(s.x - p.x, s.z - p.z) > 14)) return '여기에는 그릴 수 없습니다'
  if (!w.pictures.has(id)) return '그림을 찾을 수 없습니다'
  const need = TAKES.mural!.flowers * ids.length
  if (flowers(w, p) < need) return `물감으로 쓸 꽃이 ${need}송이 있어야 합니다`
  w.halt(p)
  p.goal = { t: 'struct', id: ids[0], art: id, rest: ids.slice(1) }
  return null
}
/** Has come to the next piece of it. */
export function onward(w: World, p: Player, n: number, id: string, rest?: number[]) {
  const no = paint(w, p, 's', n, id)
  if (no) w.say(p, no)
  else if (p.act.k === 'toil' && rest?.length) p.act.rest = rest
}
/** The last stroke. */
export function painted(w: World, p: Player, on: On, n: number, id: string): string | null {
  const c = canvas(w, p, on, n)
  const pic = w.pictures.get(id)
  const no = typeof c === 'string' ? c : !pic ? '그림을 찾을 수 없습니다' : short(w, p, c.key)
  if (no || typeof c === 'string' || !pic) {
    if (no) w.say(p, no)
    return no
  }
  const t = TAKES[c.key]!
  for (let i = 0; i < t.flowers; i++) w.take(p, FLOWERS.reduce<ItemId>((a, b) => (w.count(p, b) > w.count(p, a) ? b : a), FLOWERS[0]), 1)
  if (t.fiber) w.take(p, 'fiber', t.fiber)
  const roll = range(w.rng, 0, 100) + p.skills.paint * 0.8
  pic.n++
  pic.fresh = undefined
  w.changes?.pictures.add(id)
  // What was on it before has been taken off first.
  if (c.s?.art && HOLDERS.includes(c.s.piece)) w.give(p, asItem(c.s.art), true)
  const art: Art = { id, title: pic.name, by: p.name, q: roll > 128 ? 3 : roll > 86 ? 2 : 1, no: pic.n }
  set(w, c, art)
  w.gain(p, 'paint', c.key === 'mural' ? 3 : 2)
  const [x, z] = c.s ? [c.s.x, c.s.z] : [p.x, p.z]
  w.emit({ t: 'painted', by: p.id, on, id: n, x, z, art: id, q: art.q })
  if (c.key === 'mural') daubed(w, p, c.s!)
  return null
}
function set(w: World, c: Canvas, art: Art | undefined) {
  if (c.s) {
    c.s.art = art
    w.changes?.structs.add(c.s.id)
  } else if (c.b) c.b.art = art?.id
  else if (c.cape?.make) c.cape.make = { ...c.cape.make, art: art?.id }
}

// ----------------------------------------------------------------- hanging and taking down

export const asItem = (a: Art): Stack => ({ id: 'painting', n: 1, make: { parts: [], q: a.q, by: a.by, art: a.id, title: a.title, no: a.no } })
export const asArt = (s: Stack): Art | undefined => (s.id === 'painting' && s.make?.art ? { id: s.make.art, title: s.make.title ?? '', by: s.make.by, q: s.make.q, no: s.make.no ?? 1 } : undefined)
/** Hangs up a painting out of the bag. What hung there comes down. */
export function hang(w: World, p: Player, n: number, i: number): string | null {
  const c = canvas(w, p, 's', n)
  if (typeof c === 'string') return c
  const art = p.bag[i] ? asArt(p.bag[i]!) : undefined
  if (!art || !HOLDERS.includes(c.key as PieceId)) return null
  const old = c.s!.art
  p.bag[i] = old ? asItem(old) : null
  set(w, c, art)
  w.emit({ t: 'hung', by: p.id, id: n, x: c.s!.x, z: c.s!.z, on: true })
  return null
}
/** Takes a painting along. If it is somebody else's, that is theft like any other. */
export function takeDown(w: World, p: Player, n: number): string | null {
  const s = w.structs.get(n)
  if (!s?.art || !HOLDERS.includes(s.piece)) return null
  if (Math.hypot(s.x - p.x, s.z - p.z) > 5) return '너무 멉니다'
  if (!p.bag.includes(null)) return '가방에 자리가 없습니다'
  const q = asItem(s.art)
  const free = byHand(w, p, s)
  s.art = undefined
  w.changes?.structs.add(s.id)
  w.give(p, q)
  w.emit({ t: 'hung', by: p.id, id: n, x: s.x, z: s.z, on: false })
  if (free) return null
  if (s.own) taken(w, p, s, PRICE * 2)
  else if (!mine(p, s) && p.id !== 'me') robbed(w, p, s, q)
  return null
}
/** What a painting costs that nobody cares about in particular. The first is worth the most. */
export const PRICE = 14
export const priceOf = (s: Pick<Stack, 'make'>) => PRICE * [0.7, 1, 1.7, 3.4][s.make?.q ?? 1] * Math.max(0.3, 0.8 ** ((s.make?.no ?? 1) - 1))
