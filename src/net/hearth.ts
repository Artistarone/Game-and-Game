// The world itself, and everybody who has come to visit it. What happens here is told to their screens,
// and what they ask for there is done here.

import { obey } from '../sim/orders.ts'
import { shoreOf } from '../sim/abroad.ts'
import { step } from '../sim/sea.ts'
import { landOf } from '../sim/populate.ts'
import type { Ev, Player, World } from '../sim/world.ts'
import { newLed, nothingNew } from '../sim/world.ts'
import type { Card, Link } from './link.ts'
import { Lines } from './lines.ts'
import { round, size, slim, squeeze } from './pack.ts'
import { shut } from '../sim/locks.ts'
import { washedUp } from '../sim/company.ts'
import {
  BEAT, Ends, FAR, flat, flatAct, flatAsked, flatAuras, flatRide, flatSwap, flatWrong, GEAR, LOST, look, motion, NEAR, num, RATE, animal, boat, person, picture, shot, struct, word, zone,
  type Fields, type GuestCard, type HostCard, type Line, type Nod, type Piece,
} from './wire.ts'

/** How many can visit at once. */
export const MOST = 7
/** Letters of an island on one card, in lines that are not too long. */
const SHEET = 2400
const ROW = 960

/** What has been told about somebody or something. */
class Told {
  readonly sent = new Map<string, string>()
  readonly ends = new Ends()
  tag = 0
  /** The last motion, and on how many more cards it is worth telling. */
  at = ''
  fresh = 0
  act: unknown = null
  bite = 0
  /** Only what differs from what has been told. */
  news(f: Fields): Fields | null {
    let out: Fields | null = null
    for (const k in f) {
      const s = JSON.stringify(f[k]) ?? 'null'
      if (this.sent.get(k) === s) continue
      this.sent.set(k, s)
      ;(out ??= {})[k] = f[k]
    }
    return out
  }
  forget() {
    this.sent.clear()
    this.act = null
    this.fresh = 6
  }
}

interface Guest {
  peer: string
  id: string
  p: Player
  /** 1: the island is on its way. 2: is here. */
  st: 1 | 2
  /** The island for them, once it is packed, and when each sheet of it was last held up. */
  sheets: string[] | null
  held: number[]
  got: number
  /** The first line they need, and the last they have read. */
  from: number
  read: number
  /** Orders done, and up to which one has been told of. */
  done: number
  told: number
  results: [number, unknown][]
  card: Card | null
  /** Moment at which they were last heard of, and how late it was for them. */
  heard: number
  late: number
  own: Told
  /** What they have open, and what they have been told of it. */
  open: GuestCard['o']
  inside: Told
  fresh: boolean
}

/** Happenings that matter only to whoever they happen to. */
const PRIVATE = new Set<Ev['t']>(['gain', 'skill', 'title', 'say', 'made', 'died', 'woke', 'place', 'read', 'open', 'ate', 'dyed', 'talk', 'pocket', 'feel', 'crime', 'fled', 'truce', 'deal', 'task', 'done', 'join', 'cross', 'dice', 'meet'])
/** Happenings everybody hears of. */
const PUBLIC = new Set<Ev['t']>(['dawn', 'tide', 'march', 'bell', 'news', 'pin', 'came', 'boss', 'personGone', 'animalGone', 'unmark', 'gloom'])
/** Metres at which something is still seen or heard. */
const EAR = 75

export class Hearth {
  readonly guests = new Map<string, Guest>()
  private readonly w: World
  private readonly me: Player
  private readonly link: Link
  private readonly build: string
  private readonly lines = new Lines()
  private readonly told = new Map<string, Told>()
  private tags = 0
  private clock = 0
  private due = 0
  private idle = 0
  private turn = 0
  private readonly things = new Told()
  private readonly flying = new Map<number, number>()
  private events: Ev[] = []
  /** Whom this person does not want back today. */
  private readonly barred = new Set<string>()
  /** Windows that have knocked and are not let in: 3 is not wanted, for 4 there is no room. */
  private readonly turned = new Map<string, 3 | 4>()

  constructor(w: World, me: Player, link: Link, build: string) {
    this.w = w
    this.me = me
    this.link = link
    this.build = build
    link.show({ g: 'host', v: build })
  }
  /** Everybody who plays here just now, the one whose world it is included. */
  get people(): Player[] {
    return [this.me, ...[...this.guests.values()].filter((g) => g.st === 2).map((g) => g.p)]
  }

  // --------------------------------------------------------------------- hearing

  /** Before the world moves on: what the visitors have done since. */
  hear(dt: number) {
    this.clock += dt
    const { w } = this
    const here = new Set<string>()
    for (const o of this.link.peers()) {
      const c = o.card as GuestCard
      if (o.mine || c.g !== 'guest') continue
      here.add(o.id)
      const g = this.guests.get(o.id) ?? this.admit(o.id, o.by, c)
      if (!g || g.card === o.card) continue
      g.card = o.card
      g.heard = this.clock
      this.listen(g, c)
    }
    for (const g of [...this.guests.values()]) if (!here.has(g.peer) || this.clock - g.heard > (g.st === 1 ? LOST * 6 : LOST)) this.depart(g)
    for (const peer of this.turned.keys()) if (!here.has(peer)) this.turned.delete(peer)
    if (this.guests.size) this.lines.read(Math.min(...[...this.guests.values()].map((g) => g.read)))
    else {
      this.lines.clear()
      if (w.changes) {
        w.changes = null
        this.told.clear()
        this.flying.clear()
        this.events = []
      }
    }
  }
  private admit(peer: string, by: string | null, c: GuestCard): Guest | null {
    // The place vouches for some. All others are believed what they say.
    const soul = (by ?? word(c.s, 40)).replace(/[^\w-]/g, '').slice(0, 40)
    if (!soul || c.v !== this.build) return null
    const id = `v-${soul}`
    // The one who looks after this island cannot be their own guest.
    if (id === this.me.id) return null
    // The same person in a newer window.
    for (const g of [...this.guests.values()]) if (g.id === id) this.depart(g)
    const no = this.barred.has(id) ? 3 : this.guests.size >= MOST ? 4 : 0
    if (no) {
      if (this.turned.get(peer) !== no) {
        this.turned.set(peer, no)
        this.link.show({ k: this.nods() })
      }
      return null
    }
    this.turned.delete(peer)
    const { w } = this
    let p = w.away.find((q) => q.id === id)
    const fresh = !p
    if (!p) {
      p = w.newPerson(id, word(c.n, 12).trim() || '나그네', look(c.lk))
      w.names[id] = p.name
      const [x, z] = shoreOf(w, this.me.x, this.me.z)
      Object.assign(p, { x: x + (w.rng() - 0.5) * 3, z: z + (w.rng() - 0.5) * 2 })
      p.y = w.groundY(p.x, p.z)
      w.away.push(p)
    } else {
      // The same person, by whatever name and with whatever hair they come this time.
      p.name = w.names[id] = word(c.n, 12).trim() || p.name
      if (Array.isArray(c.lk)) p.look = look(c.lk)
    }
    w.changes ??= nothingNew()
    const g: Guest = { peer, id, p, st: 1, sheets: null, held: [], got: 0, from: 0, read: 0, done: 0, told: 0, results: [], card: null, heard: this.clock, late: 0, own: new Told(), open: 0, inside: new Told(), fresh }
    this.guests.set(peer, g)
    // Everything up to now is in what they are given, everything from now on in the lines after it.
    this.gather()
    for (const t of this.told.values()) t.forget()
    this.things.forget()
    this.flying.clear()
    g.from = this.lines.next
    g.read = g.from - 1
    squeeze(JSON.stringify({ d: likenessOf(w, p), id, from: g.from, now: w.now, fresh }))
      .then((s) => {
        g.sheets = []
        for (let i = 0; i < s.length; i += SHEET) g.sheets.push(s.slice(i, i + SHEET))
      })
      .catch(() => this.depart(g))
    return g
  }
  private listen(g: Guest, c: GuestCard) {
    const { w } = this
    const { p } = g
    // Something they have said before what is known already.
    if (num(c.h) < g.late) return
    g.late = num(c.h)
    g.got = Math.max(g.got, num(c.w))
    g.read = Math.max(g.read, Math.min(num(c.a), this.lines.next - 1))
    g.open = Array.isArray(c.o) ? c.o : 0
    if (g.st === 1) {
      if (c.r && g.sheets) this.enter(g)
      return
    }
    const led = p.led!
    if (Array.isArray(c.p) && c.p.length >= 7 && c.p.every((v) => Number.isFinite(v))) {
      const [x, z, dir, hop, ix, iz, busy] = c.p
      Object.assign(led, { dir, seen: hop, busy: !!busy })
      if (hop === led.hop) Object.assign(led, { x, z })
      const l = Math.max(1, Math.hypot(ix, iz))
      p.input = p.aboard === null ? { x: 0, z: 0 } : { x: ix / l, z: iz / l }
    }
    let most = 24
    for (const o of Array.isArray(c.q) ? c.q : []) {
      if (!Array.isArray(o) || o[0] !== g.done + 1 || most-- <= 0) continue
      g.done++
      const back = obey(w, p, o[1], o.slice(2))
      if (back !== undefined && back !== null) g.results.push([g.done, back])
      if (p.aboard === null) p.input = { x: 0, z: 0 }
    }
  }
  /** They have the island before them: now they are in it. */
  private enter(g: Guest) {
    const { w } = this
    const { p } = g
    g.st = 2
    w.away = w.away.filter((q) => q !== p)
    // Where they went to sleep something may have been built since.
    if (w.blocked(p.x, p.z) || !w.stands(p.x, p.z)) [p.x, p.z] = shoreOf(w, p.x, p.z)
    w.arriveAt(p.x, p.z)
    p.y = w.groundY(p.x, p.z)
    p.led = newLed(p)
    p.safe = 5
    p.left = undefined
    p.act = { k: 'wake', t: 0, len: g.fresh ? 3.6 : 1.4 }
    w.players.push(p)
    w.emit({ t: 'came', who: p.id, name: p.name, on: true })
    if (g.fresh) washedUp(w, p)
  }
  /** Somebody has gone home. They are kept as they were. */
  depart(g: Guest) {
    if (!this.guests.delete(g.peer) || g.st !== 2) return
    const { w } = this
    const { p } = g
    if (p.dead > 0) w.wake(p)
    if (p.aboard !== null) step(w, p)
    w.dismount(p, false)
    if (w.terrain.deep(p.x, p.z) && !w.floorAt(p.x, p.z)) [p.x, p.z] = shoreOf(w, p.x, p.z)
    w.halt(p)
    Object.assign(p, { act: { k: 'idle' }, led: undefined, swim: false, talking: null, input: { x: 0, z: 0 }, left: w.days })
    w.players = w.players.filter((q) => q !== p)
    w.away.push(p)
    w.emit({ t: 'came', who: p.id, name: p.name, on: false })
    // Maybe nobody is left who would be told anything else.
    this.link.show({ k: this.nods() })
  }
  /** Shows somebody the door. */
  bar(id: string) {
    this.barred.add(id)
    for (const g of [...this.guests.values()]) if (g.id === id) {
      this.turned.set(g.peer, 3)
      this.depart(g)
    }
  }
  /** Everybody is told to go. Whoever only sees the last card knows at once, too. */
  close() {
    for (const g of [...this.guests.values()]) this.depart(g)
    this.link.show({ g: 'bye', v: null, t: null, m: null, k: null, l: null, c: null, z: null })
  }

  // --------------------------------------------------------------------- telling

  /** After the world has moved on: what has happened, a few times a second. */
  tell(dt: number, events: Ev[]) {
    if (!this.guests.size) return
    for (const e of events) this.events.push(e)
    this.due -= dt
    this.idle += dt
    if (this.due > 0) return
    this.gather()
    const m = this.moving()
    if (!m && !this.lines.news && ![...this.guests.values()].some((g) => g.st === 1 || g.p.led!.hop !== g.p.led!.seen) && this.idle < 1 / BEAT) return
    const seldom = !this.link.quick()
    this.due = seldom ? 1 : 1 / RATE
    this.idle = 0
    const { w } = this
    const card: HostCard & Card = { t: [round(w.now), round(w.days, 100000)], m, k: this.nods(), c: null as unknown as Piece, z: seldom ? 1 : null }
    const c = this.sheet()
    if (c) card.c = c
    const l = this.lines.hold(this.link.space - size(card) - 40, this.clock)
    this.link.show({ ...card, l })
  }
  private nods(): Nod[] {
    return [...[...this.guests.values()].map((g): Nod => [g.peer, g.st, g.done, g.p.led?.hop ?? 0, round(g.p.x), round(g.p.z), g.from]), ...[...this.turned].slice(0, 8).map(([peer, no]): Nod => [peer, no, 0, 0, 0, 0, 0])]
  }
  /** The next sheet of an island for somebody who still waits for it. */
  private sheet(): Piece | null {
    const all = [...this.guests.values()].filter((g) => g.st === 1 && g.sheets)
    for (let k = 0; k < all.length; k++) {
      const g = all[(this.turn + k) % all.length]
      const i = g.sheets!.findIndex((_, n) => n >= g.got && this.clock - (g.held[n] ?? -9) > 0.6)
      if (i < 0) continue
      this.turn++
      g.held[i] = this.clock
      const s = g.sheets![i]
      const rows: string[] = []
      for (let q = 0; q < s.length; q += ROW) rows.push(s.slice(q, q + ROW))
      return [g.peer, i, g.sheets!.length, ...rows]
    }
    return null
  }
  /** Where everybody is. Whoever has just moved is on several cards, and all others are named again from time to time. */
  private moving(): string {
    let s = ''
    const still: Told[] = []
    for (const [key, t] of this.told) {
      const at = this.where(key)
      if (!at) continue
      const now = motion(t.tag, ...at)
      if (now !== t.at) {
        t.at = now
        t.fresh = 5
      }
      if (t.fresh > 0) {
        t.fresh--
        s += now
      } else still.push(t)
    }
    if (still.length && (s || this.idle > 0.3)) for (let i = 0; i < 2; i++) s += still[this.turn++ % still.length].at
    return s
  }
  private where(key: string): [x: number, z: number, dir: number, v: number] | null {
    const { w } = this
    if (key === 'k') return [w.keeper.x, w.keeper.z, w.keeper.dir, w.keeper.speed]
    if (key[0] === 'b') {
      const b = w.boats.get(Number(key.slice(1)))
      return b ? [b.x, b.z, b.dir, b.v] : null
    }
    const b = this.bodies.get(key)
    return !b || (b.aboard ?? null) !== null ? null : [b.x, b.z, b.dir, b.speed]
  }
  private readonly bodies = new Map<string, Player | World['animals'][number]>()

  /** Puts into lines whatever has become different since the last time. */
  private gather() {
    const { w } = this
    const out = (l: Line) => this.lines.write(l)
    const guests = [...this.guests.values()]
    const views = guests.map((g) => g.p)
    const real = this.people.map((p) => p.id)
    const now = w.now

    // The ground and what stands on it.
    for (const e of this.events) if (e.t === 'field') w.changes!.structs.add(e.id)
    for (const id of w.changes!.nodes) {
      const n = w.nodes.get(id)
      if (!n) out(['n', id, 0])
      else if (id > w.baseCount && landOf(id) === 0) out(['n', id, { ...n, x: round(n.x), z: round(n.z), s: round(n.s), r: round(n.r) }])
      else out(['n', id, [n.gone ? round(n.back, 1000) : 0, n.bare]])
    }
    w.changes!.nodes.clear()
    for (const id of w.changes!.structs) {
      const s = w.structs.get(id)
      out(['s', id, s ? struct(s) : 0])
    }
    w.changes!.structs.clear()
    for (const id of w.changes!.pictures) {
      const q = w.pictures.get(id)
      out(['P', id, q ? picture(q) : 0])
    }
    w.changes!.pictures.clear()
    const piles: Fields = {}
    for (const p of w.piles.values()) piles[`i${p.id}`] = [p.kind, round(p.x), round(p.z), p.owner, round(p.until), p.items.slice(0, 4).map((s) => flat({ id: s.id, n: s.n }))]
    for (const k of [...this.things.sent.keys()]) if (k[0] === 'i' && !(k in piles)) {
      this.things.sent.delete(k)
      out(['i', Number(k.slice(1)), 0])
    }
    const lie = this.things.news(piles)
    for (const k in lie) out(['i', Number(k.slice(1)), lie[k]])

    // Boats, people and beasts.
    const seen = new Set<string>()
    const tell = (key: string, kind: string, id: number | string, f: Fields, a?: { act: unknown; bite: number; f: () => Fields }) => {
      seen.add(key)
      let t = this.told.get(key)
      if (!t) {
        t = new Told()
        // Letters of somebody who has only just left are not given to another.
        t.tag = this.tags = (this.tags + 1) % 4096
        this.told.set(key, t)
        t.fresh = 5
      }
      const whole = !t.sent.size
      const n = t.news(f) ?? {}
      if (whole) {
        const at = this.where(key)
        n['#'] = t.tag
        if (at) n['@'] = at.map((v) => round(v))
      }
      if (a && (whole || t.act !== a.act || t.bite !== a.bite)) {
        t.act = a.act
        t.bite = a.bite
        Object.assign(n, a.f())
      }
      for (const _ in n) return out([kind, id, n])
    }
    for (const b of w.boats.values()) tell(`b${b.id}`, 'b', b.id, boat(b))
    const close = (key: string, x: number, z: number) => {
      const r = this.told.has(key) ? FAR : NEAR
      return views.some((v) => Math.hypot(v.x - x, v.z - z) < r)
    }
    this.bodies.clear()
    const ends = (key: string) => (this.told.get(key) ?? NOBODY).ends
    for (const p of w.players) {
      const key = `p${p.id}`
      if (p.mind && !close(key, p.x, p.z)) continue
      this.bodies.set(key, p)
      tell(key, 'p', p.id, person(w, p, ends(key), real), { act: p.act, bite: p.act.k === 'fish' ? p.act.bite + (p.act.t < 0 ? 0 : 1000) : 0, f: () => ({ a: flatAct(p.act, now), D: round(p.dir) }) })
    }
    for (const a of w.animals) {
      const key = `a${a.id}`
      if (!close(key, a.x, a.z)) continue
      this.bodies.set(key, a)
      tell(key, 'a', a.id, animal(w, a, ends(key)))
    }
    const k = w.keeper
    if (close('k', k.x, k.z)) tell('k', 'k', 0, { s: k.st })
    for (const s of w.shots) {
      if (!this.flying.has(s.id) && views.some((v) => Math.hypot(v.x - s.x, v.z - s.z) < EAR)) out(['o', shot(s)])
      this.flying.set(s.id, s.left)
    }
    for (const [id, left] of this.flying) if (!w.shots.some((s) => s.id === id)) {
      this.flying.delete(id)
      if (left > 0.5) out(['O', id])
    }
    const { whale } = w
    const all = this.things.news({
      r: w.raid?.st ?? 0, p: w.plot, f: w.foul ?? -1, y: w.parley ? { ...w.parley, from: round(w.parley.from), until: round(w.parley.until) } : 0, G: w.door ?? 0, D: round(w.gloom, 1000),
      w: { up: round(whale.up, 20), sore: round(whale.sore), calm: round(whale.calm), f: Object.fromEntries(real.filter((id) => whale.friends[id]).map((id) => [id, whale.friends[id]])) },
    })
    if (all) out(['w', all])

    // What has come of their orders, each visitor's own things, and what they are looking into.
    for (const g of guests) {
      for (const [n, r] of g.results.splice(0)) out(['r', g.id, n, r])
      const n = g.st === 2 ? this.ownOf(g) : null
      if (n || g.done !== g.told) {
        g.told = g.done
        for (const part of parts(n ?? {})) out(['m', g.id, g.done, part])
      }
      this.look(g, out)
    }
    for (const e of this.events) {
      if (!this.worth(e, views)) continue
      if (e.t === 'zone') out(['e', { t: 'zone', z: slim(zone(e.z)) }])
      else if (e.t === 'hitNode') out(['e', slim(e), Math.round(w.nodes.get(e.id)?.hp ?? 0)])
      else out(['e', slim(e)])
    }
    this.events = []
    for (const key of [...this.told.keys()]) if (!seen.has(key)) {
      this.told.delete(key)
      const id = key.slice(1)
      if (key !== 'k') out(['x', key[0], key[0] === 'p' ? id : Number(id)])
    }
  }
  /** Whether any of the visitors would notice this. */
  private worth(e: Ev, views: Player[]): boolean {
    const { w } = this
    if (e.t === 'land') return false
    // Who has gone through a door is somewhere else by now.
    if (e.t === 'gate') return views.some((v) => v.id === e.by || Math.min(Math.hypot(v.x - e.x, v.z - e.z), Math.hypot(v.x - e.tx, v.z - e.tz)) < EAR)
    if (PRIVATE.has(e.t)) return 'by' in e && views.some((v) => v.id === e.by)
    if (e.t === 'news' && e.to) return views.some((v) => v.id === e.to)
    if (PUBLIC.has(e.t)) return true
    if (e.t === 'duel' || e.t === 'pact') return views.some((v) => v.id === e.a || v.id === e.b)
    let at: { x: number; z: number } | undefined
    if ('x' in e) at = e
    else if (e.t === 'zone') at = e.z
    else if (e.t === 'mark') at = e.m
    else if (e.t === 'speak') {
      const p = w.players.find((q) => q.id === e.who)
      // Those who play hear each other all over the island, or they would never find each other.
      if (p && !p.mind) return true
      at = p
    }
    else if (e.t === 'nodeBack' || e.t === 'bloom') at = w.nodes.get(e.id)
    else if (e.t === 'field' || e.t === 'sold') at = w.structs.get(e.id)
    else if ('by' in e && e.by !== undefined) at = w.body(e.by)
    const r = e.t === 'speak' ? 45 : e.t === 'spout' ? 130 : EAR
    return !!at && views.some((v) => Math.hypot(v.x - at.x, v.z - at.z) < r)
  }
  private ownOf(g: Guest): Fields | null {
    const { w } = this
    const { p, own: t } = g
    const at = w.now
    const end = (key: string, v: number) => (v > 0 ? t.ends.of(key, at + v) : 0)
    const f: Fields = {
      g: GEAR.map((k) => flat(p.gear[k])), B: p.bag.length, h: Math.ceil(p.hp), M: p.max, d: end('dead', p.dead), F: Math.round(p.food * 2) / 2, W: Math.round(p.warm), A: Math.ceil(p.breath),
      u: flatAuras(p.auras, at, t.ends), H: p.heat > 0 ? 1 : 0, o: p.aboard, r: flatRide(p.ride), b: p.band, q: p.duel, z: p.talking,
      G: p.goal, T: p.led!.to ? [round(p.led!.to.x), round(p.led!.to.z), p.led!.to.n] : 0, y: p.home ? [round(p.home.x), round(p.home.z)] : 0, N: p.notes, C: p.crosses, V: p.been, P: p.place, w: p.sow, S: end('safe', p.safe),
      X: flatAsked(p.asked), x: flatSwap(p.swap), R: flatWrong(p.wronged, at, t.ends), L: p.pried && p.pried.until > at ? [p.pried.id, round(p.pried.until)] : 0,
    }
    p.bag.forEach((s, i) => (f[`b${i}`] = flat(s)))
    for (const k in p.skills) f[`s${k}`] = p.skills[k as keyof Player['skills']]
    for (const k in p.deeds) f[`e${k}`] = round(p.deeds[k as keyof Player['deeds']])
    for (const k in p.cds) f[`c${k}`] = end(`c${k}`, p.cds[k])
    // What can be used again is said once, too.
    for (const k of t.sent.keys()) if (k[0] === 'c' && !(k in f)) f[k] = 0
    const n = t.news(f)
    const bite = p.act.k === 'fish' ? p.act.bite + (p.act.t < 0 ? 0 : 1000) : 0
    if (t.act === p.act && t.bite === bite) return n
    t.act = p.act
    t.bite = bite
    return { ...n, a: flatAct(p.act, at), D: round(p.dir) }
  }
  /** What is in the box, the hold or the pockets before them. */
  private look(g: Guest, out: (l: Line) => void) {
    const { w } = this
    const { open: o, p, inside: t } = g
    const key = JSON.stringify(o)
    if (this.looked.get(g) !== key) {
      this.looked.set(g, key)
      t.forget()
    }
    if (!o) return
    const [k, id] = o
    let bag: Player['bag'] | undefined
    if (k === 'p') {
      const q = w.players.find((r) => r.id === id)
      if (q?.mind && Math.hypot(q.x - p.x, q.z - p.z) < 46) bag = q.bag
    } else if (k === 'b') bag = p.aboard === id ? w.boats.get(id as number)?.hold : undefined
    else {
      const s = w.structs.get(id as number)
      if (s && !shut(w, p, s) && Math.hypot(s.x - p.x, s.z - p.z) < 7) bag = s.box
    }
    if (!bag) return
    const f: Fields = { n: bag.length }
    bag.forEach((s, i) => (f[i] = flat(s)))
    const n = t.news(f)
    if (n) for (const part of parts(n)) out(['d', g.id, k, id, part])
  }
  private readonly looked = new WeakMap<Guest, string>()
}
const NOBODY = new Told()

/** Splits many fields over lines that are not too long. */
function parts(f: Fields): Fields[] {
  const out: Fields[] = [{}]
  let n = 0
  for (const k in f) {
    const s = size(f[k]) + k.length + 4
    if (n && n + s > 900) {
      out.push({})
      n = 0
    }
    out[out.length - 1][k] = f[k]
    n += s
  }
  return out
}
/** What somebody who comes to visit is given of a world. The rest they are told once they are close to it. */
export function likenessOf(w: World, p: Player): ReturnType<World['save']> {
  const d = w.save()
  return {
    ...d, animals: [], beastBack: {}, tales: w.heard(p, Math.min(p.left ?? w.days, w.days - 3)).slice(-24), players: d.players.filter((q) => q.id === p.id),
    folk: d.folk.map((q) => ({ ...q, bag: [], notes: [], been: [], crosses: [], skills: {}, deeds: undefined, gear: { hand: null, body: null, head: null, back: null, pack: null } })) as unknown as typeof d.folk,
    structs: d.structs.map((s) => ({ ...s, paid: [], ...(s.box ? { box: Array(s.box.length).fill(null) } : {}) })),
    boats: d.boats.map((b) => ({ ...b, hold: Array(b.hold.length).fill(null), paid: [] })),
    piles: d.piles.map((q) => ({ ...q, items: q.items.slice(0, 4).map((s) => ({ id: s.id, n: s.n })) })),
    // Drawings are sent for one by one.
    pictures: d.pictures.map((q) => ({ ...q, data: '' })),
  }
}
