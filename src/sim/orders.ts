// Everything one who plays can ask of the world, by name.
// Orders also come from other people's screens, so whatever comes along with one is looked at before it is used.

import { endSwap, layOut, plead, reply, seal, type Plea } from './company.ts'
import { ITEMS, PIECES, RECIPES, item, type GearSlot, type ItemId, type PieceId } from './data.ts'
import { SLOTS, type Slot } from './fight.ts'
import { castLine, pull } from './field.ts'
import { loot, pinch } from './law.ts'
import { fasten, loosen, mine, shut, whose } from './locks.ts'
import { across, hang, isId, lend, paint, PART, sketch, takeDown, TITLE, type On } from './pictures.ts'
import { call, spoil } from './riding.ts'
import { boatOf, haulOut, leaveBoat, mend } from './sea.ts'
import { show } from './tastes.ts'
import { choices, choose, greet, halted, hear, mime, post, type Answer, type Mime, type Topic } from './talk.ts'
import { buy, deal, type Lot } from './trade.ts'
import type { Bag, Player, Struct, Target, World } from './world.ts'

type Check<T> = (v: unknown) => v is T
/** Holds for places and directions. What is not a number fails, too. */
const num: Check<number> = (v): v is number => typeof v === 'number' && Math.abs(v) < 5000
const int: Check<number> = (v): v is number => Number.isSafeInteger(v)
/** Which place in a bag, or how many of something. */
const small: Check<number> = (v): v is number => int(v) && v >= 0 && v < 5000
const word = (max: number): Check<string> => (v): v is string => typeof v === 'string' && v.length <= max
const one = <T>(list: readonly T[]): Check<T> => (v): v is T => list.includes(v as T)
const many = <T>(c: Check<T>, max: number): Check<T[]> => (v): v is T[] => Array.isArray(v) && v.length <= max && v.every(c)
/** Left out, or a number. */
const maybe: Check<number | null> = (v): v is number | null => v === null || num(v)
const yes: Check<boolean> = (v): v is boolean => typeof v === 'boolean'
/** Those who play from elsewhere have long names nobody ever sees. */
const id = word(64)
const thing = one(Object.keys(ITEMS) as ItemId[])
const gear = one<GearSlot>(['hand', 'body', 'head', 'back', 'pack'])
const lots: Check<Lot[]> = many((v): v is Lot => Array.isArray(v) && v.length === 2 && small(v[0]) && small(v[1]) && v[1] > 0, 40)
const target: Check<Target> = (v): v is Target => {
  if (typeof v !== 'object' || v === null) return false
  const { t, id: who } = v as Target
  return t === 'person' ? id(who) : one(['node', 'struct', 'pile', 'keeper', 'boat', 'animal'] as const)(t) && int(who)
}
/** What may be asked for from outside, and nothing that happens to come along with it. */
const only = (t: Target): Target => ({ t: t.t, id: t.id, ...('hit' in t && t.hit ? { hit: true } : {}), ...('sly' in t && t.sly ? { sly: true } : {}) } as Target)
/** Something with things inside: what stands somewhere, or a boat. */
export type Place = ['s' | 'b', number]
const place: Check<Place> = (v): v is Place => Array.isArray(v) && v.length === 2 && (v[0] === 's' || v[0] === 'b') && int(v[1])
const way = one(['in', 'out'] as const)

export interface Order<A extends unknown[], R> {
  checks: { [K in keyof A]: Check<A[K]> }
  run: (w: World, p: Player, ...a: A) => R
  /** Is done on a visitor's own screen at once, before word comes back. */
  soon?: boolean
}
const order = <A extends unknown[], R>(checks: [...{ [K in keyof A]: Check<A[K]> }], run: (w: World, p: Player, ...a: A) => R, soon = false): Order<A, R> => ({ checks, run, soon })

/** The box somebody has open, as long as they stand by it. */
export function boxAt(w: World, p: Player, [k, n]: Place): { box: Bag; s?: Struct } | null {
  if (k === 'b') {
    const b = boatOf(w, p)
    return b?.id === n ? { box: b.hold } : null
  }
  const s = w.structs.get(n)
  return s?.box && !shut(w, p, s) && Math.hypot(s.x - p.x, s.z - p.z) < 5 ? { box: s.box, s } : null
}
/** Somebody of the island within reach of a voice. */
function near(w: World, p: Player, who: string, reach = 5): Player | null {
  const q = w.players.find((o) => o.id === who)
  return q?.mind && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < (q.band === 'pirate' ? 44 : reach) ? q : null
}

export const ORDERS = {
  // Feet.
  steer: order([num, num], (w, p, x, z) => w.steer(p, x, z), true),
  goTo: order([num, num], (w, p, x, z) => {
    const afloat = p.aboard !== null
    w.goTo(p, x, z)
    // Whoever walks on another screen is on their way already.
    if (p.led && !afloat) p.led.to = null
  }, true),
  use: order([target], (w, p, t) => w.use(p, only(t)), true),
  halt: order([], (w, p) => w.halt(p), true),
  // In the saddle it is a leap, and it begins where one was on one's own screen.
  roll: order([num, num, maybe, maybe], (w, p, x, z, ax, az) => w.roll(p, x, z, ax === null || az === null ? undefined : [ax, az]), true),
  call: order([], (w, p) => call(w, p)),
  spoil: order([], (w, p) => spoil(w, p)),
  christen: order([int, word(12)], (w, p, n, name) => {
    const a = p.ride?.id === n ? p.ride : w.animals.find((q) => q.id === n)
    if (a?.owner === p.id) a.name = name.trim() || undefined
  }),
  rise: order([], (w, p) => {
    if (p.act.k === 'sleep' && p.act.t > p.act.len) w.rise(p)
  }),
  // Hands.
  cast: order([one<Slot>(SLOTS), num, num], (w, p, s, x, z) => w.cast(p, s, x, z)),
  castLine: order([num, num], (w, p, x, z) => castLine(w, p, x, z)),
  pull: order([], (w, p) => pull(w, p)),
  craft: order([word(24), many(thing, 6)], (w, p, r, picks) => (RECIPES.find((q) => q.id === r)?.slots.length === picks.length ? w.craft(p, r, picks) : null)),
  place: order([one(Object.keys(PIECES) as PieceId[]), num, num, small, thing], (w, p, piece, x, z, r, mat) => (w.matsFor(piece).includes(mat) ? w.place(p, piece, x, z, r % 4, mat) : null)),
  dismantle: order([int], (w, p, n) => w.dismantle(p, n)),
  sow: order([int, thing], (w, p, n, what) => {
    p.sow = what
    w.use(p, { t: 'struct', id: n })
  }),
  write: order([int, word(40)], (w, p, n, text) => {
    const s = w.structs.get(n)
    if (!s || s.piece !== 'sign' || s.own || !mine(p, s) || Math.hypot(s.x - p.x, s.z - p.z) > 5) return
    s.text = text.trim() || undefined
    w.changes?.structs.add(s.id)
  }),
  // What one draws. It comes along in pieces, and is painted when all of it is there.
  lend: order([isId, word(TITLE), small, small, word(PART)], (w, p, pic, name, i, n, text) => lend(w, p, pic, name, i, n, text)),
  sketch: order([isId, small], (w, _p, pic, i) => sketch(w, pic, i)),
  paint: order([one<On>(['s', 'b', 'w']), int, (v): v is string | null => v === null || isId(v)], (w, p, on, n, pic) => paint(w, p, on, n, pic)),
  across: order([many(int, 6), isId], (w, p, ids, pic) => across(w, p, ids, pic)),
  hang: order([int, small], (w, p, n, i) => hang(w, p, n, i)),
  takeDown: order([int], (w, p, n) => takeDown(w, p, n)),
  show: order([id, isId], (w, p, who, pic) => {
    const q = near(w, p, who)
    return q && q.act.k !== 'sleep' ? show(w, p, q, pic) : null
  }),
  // The bag.
  useSlot: order([small], (w, p, i) => w.useSlot(p, i)),
  dye: order([small, gear], (w, p, i, g) => w.dye(p, i, g)),
  takeOff: order([gear], (w, p, g) => w.takeOff(p, g), true),
  putDown: order([small], (w, p, i) => w.putDown(p, i)),
  move: order([small, small], (w, p, i, k) => {
    if (i < p.bag.length && k < p.bag.length) w.move(p, i, k)
  }, true),
  /** A whole stack to the other side, or to a certain place there. */
  carry: order([place, way, small, (v): v is number | null => v === null || small(v)], (w, p, at, to, i, k) => {
    const b = boxAt(w, p, at)
    if (!b || (b.s && whose(b.s, p) && to === 'out')) return
    if (k === null) w.shift(p, i, b.box, to)
    else if (i < (to === 'in' ? p.bag : b.box).length && k < (to === 'in' ? b.box : p.bag).length) w.move(p, i, k, b.box, to)
  }),
  tidy: order([place, small, small], (w, p, at, i, k) => {
    const b = boxAt(w, p, at)
    if (!b || (b.s && whose(b.s, p)) || i >= b.box.length || k >= b.box.length) return
    ;[b.box[i], b.box[k]] = [b.box[k], b.box[i]]
  }),
  buy: order([int, small], (w, p, n, i) => {
    const b = boxAt(w, p, ['s', n])
    return b?.s && whose(b.s, p) ? buy(w, p, b.box, i) : null
  }),
  loot: order([int, small], (w, p, n, i) => {
    const b = boxAt(w, p, ['s', n])
    if (b?.s) loot(w, p, b.s, i)
  }),
  // What is one's own, and stays that way.
  fasten: order([int], (w, p, n) => {
    const s = w.structs.get(n)
    return s && Math.hypot(s.x - p.x, s.z - p.z) < 5 ? fasten(w, p, s) : null
  }),
  loosen: order([int], (w, p, n) => {
    const s = w.structs.get(n)
    return s && Math.hypot(s.x - p.x, s.z - p.z) < 5 ? loosen(w, p, s) : null
  }),
  /** Pins a slip of paper to the notice board. */
  post: order([word(60)], (w, p, text) => ([...w.propsNear(p.x, p.z, 6)].some((s) => s.piece === 'sign' && s.own === 'village') ? post(w, p, text) : null)),
  // Words and gestures.
  speak: order([word(80)], (w, p, text) => {
    const t = text.trim()
    if (!t) return
    w.emit({ t: 'speak', who: p.id, text: t })
    hear(w, p, t)
  }),
  mime: order([one<Mime | 'sit'>(['dance', 'bow', 'wave', 'cheer', 'clap', 'cower', 'yield', 'lie', 'laugh', 'sit'])], (w, p, what) => mime(w, p, what)),
  greet: order([id, yes], (w, p, who, arrest) => {
    const q = near(w, p, who)
    return !q ? '…' : arrest ? halted(w, p, q) : greet(w, p, q)
  }),
  choose: order([id, word(12)], (w, p, who, what): Answer => {
    const q = near(w, p, who)
    // Only what was really on offer.
    const open = q && (what === 'promise' ? q.mind!.ask && !q.mind!.ask.by && !p.mind : [...choices(w, p, q), ...choices(w, p, q, true)].some((c) => c.id === what && !c.off))
    return open ? choose(w, p, q, what as Topic) : { open: 'close' }
  }),
  deal: order([id, lots, lots], (w, p, who, give, take) => {
    const q = near(w, p, who)
    return !q || give.some(([i, n]) => (p.bag[i]?.n ?? 0) < n) || take.some(([i, n]) => (q.bag[i]?.n ?? 0) < n) ? '그걸로는 모자랍니다' : deal(w, p, q, give, take)
  }),
  pinch: order([id, small], (w, p, who, i) => {
    const q = near(w, p, who)
    return q ? pinch(w, p, q, i) : null
  }),
  /** Turns away from whoever one was talking to. */
  turnAway: order([], (_w, p) => {
    p.talking = null
  }, true),
  // Others who play.
  plead: order([id, one<Plea>(['swap', 'duel'])], (w, p, who, what) => plead(w, p, who, what)),
  reply: order([yes], (w, p, y) => reply(w, p, y)),
  layOut: order([lots], (w, p, l) => layOut(w, p, l)),
  seal: order([yes], (w, p, y) => seal(w, p, y)),
  leaveSwap: order([], (w, p) => endSwap(w, p)),
  // Boats.
  mend: order([], (w, p) => {
    const b = boatOf(w, p)
    return b ? mend(w, p, b) : null
  }),
  haulOut: order([], (w, p) => {
    const b = boatOf(w, p)
    return b ? haulOut(w, p, b) : null
  }),
  alight: order([], (w, p) => {
    const b = boatOf(w, p)
    if (!b) return null
    if (b.v > 2.5) return b.kind === 'whale' ? '너무 빠릅니다. 멈추면 내릴 수 있습니다' : '배가 너무 빠릅니다'
    leaveBoat(w, p)
    return null
  }),
}
export type Orders = typeof ORDERS
export type OrderId = keyof Orders
export type Args<K extends OrderId> = Orders[K] extends Order<infer A, infer _R> ? A : never
export type Back<K extends OrderId> = Orders[K] extends Order<infer _A, infer R> ? R : never
/** Asks something of the world. What comes of it may take a moment. */
export type Act = <K extends OrderId>(what: K, args: Args<K>, then?: (r: Back<K>) => void) => void

/** Carries out an order that is known to be sound. */
export function carryOut<K extends OrderId>(w: World, p: Player, what: K, args: Args<K>): Back<K> {
  return (ORDERS[what].run as (w: World, p: Player, ...a: unknown[]) => Back<K>)(w, p, ...args)
}
/** Carries out what came in from elsewhere, if there is such an order and everything about it is in place. */
export function obey(w: World, p: Player, what: unknown, args: unknown[]): unknown {
  if (typeof what !== 'string' || !Object.hasOwn(ORDERS, what)) return undefined
  const o = ORDERS[what as OrderId] as Order<unknown[], unknown>
  if (args.length !== o.checks.length || !o.checks.every((c, i) => c(args[i]))) return undefined
  return o.run(w, p, ...args)
}
void item
