// A visit to a world that goes on elsewhere. One has its likeness here: the own feet move at once,
// everything else is done over there and told.

import { ORDERS, carryOut, type Act as Ask, type OrderId } from '../sim/orders.ts'
import { tickFight } from '../sim/fight.ts'
import { clamp, lerp, turn } from '../sim/rng.ts'
import { HULLS, place } from '../sim/sea.ts'
import { SKILL_IDS } from '../sim/data.ts'
import { shelve } from '../sim/pictures.ts'
import { pinUp } from '../sim/talk.ts'
import { World, type Bag, type Boat, type Ev, type Look, type Player } from '../sim/world.ts'
import type { Card, Link } from './link.ts'
import { Reader } from './lines.ts'
import { round, size, unfold } from './pack.ts'
import {
  act, asked, auras, beast, flatLook, GEAR, isNodeKind, LOST, newPicture, newShot, newStruct, newZone, num, ref, ride, stack, STEP, swap, tellAnimal, tellBoat, tellPerson, unmotion, word, wrong,
  type Fields, type GuestCard, type HostCard, type Line, type Nod,
} from './wire.ts'

/** Where somebody was last said to be, and how fast they were on their way. */
interface Way {
  x: number
  z: number
  dir: number
  v: number
  vx: number
  vz: number
  /** The moment over there, and the seconds since it was heard of here. */
  at: number
  age: number
  /** Seconds one has to get there, if word comes that seldom. */
  slow: number
}
/** What of one's own an order changes here at once. The word from over there counts again as soon as it is done. */
type Kind = 'bag' | 'do'
const KIND: Partial<Record<OrderId, Kind>> = { move: 'bag', takeOff: 'bag', steer: 'do', goTo: 'do', use: 'do', halt: 'do', roll: 'do', turnAway: 'do' }
const kindOf = (k: string): Kind | null => (k === 'a' || k === 'G' || k === 'T' || k === 'r' || k === 'z' ? 'do' : k === 'g' || k === 'B' || /^b\d/.test(k) ? 'bag' : null)
/** What walking puts an end to. */
const CUT = ['work', 'craft', 'eat', 'toil', 'fish', 'mime', 'sit']

/** Seconds after which a window that is not even there any more is taken to be closed. */
const AWAY = 4

export type State = 'knock' | 'fetch' | 'wait' | 'in' | 'gone'

export class Visit {
  state: State = 'knock'
  /** Why one is not there: not wanted, or no room. */
  why: 'barred' | 'full' | null = null
  w!: World
  me!: Player
  /** Has never been there before. */
  fresh = false
  /** Of the island, how much has come. */
  part = 0
  /** Things have changed that are not drawn again by themselves. */
  readonly stale = { nodes: false, structs: false, floors: false }
  /** The view has to go elsewhere at once. */
  jumped = false
  private readonly link: Link
  private readonly host: string
  private reader: Reader | null = null
  private readonly lines: Line[] = []
  private card: Card | null = null
  private sheets: string[] = []
  private clock = 0
  private heard = 0
  /** The latest moment over there that has been heard of. */
  private newest = -1
  private slow = 0
  private due = 0
  private beat = 0
  private ready = false
  private readonly ways = new Map<string, Way>()
  private readonly tags = new Map<number, string>()

  // One's own.
  private n = 0
  private done = 0
  private readonly queue: [number, OrderId, ...unknown[]][] = []
  private readonly waits = new Map<number, (r: never) => void>()
  private readonly last: Record<Kind, number> = { bag: 0, do: 0 }
  private readonly truth: Fields = {}
  private steered = false
  private rolled = -9
  private walks = 0
  /** How often one has been moved, where to, and how far one still seems to be away from there. */
  private hop = 0
  private readonly off = { x: 0, z: 0 }
  private sent = ''
  private opened: GuestCard['o'] = 0

  constructor(link: Link, host: string, build: string, who: { soul: string; name: string; look: Look }) {
    this.link = link
    this.host = host
    link.show({ g: 'guest', v: build, s: who.soul, n: who.name, lk: flatLook(who.look), w: 0, a: 0, h: 0 })
  }
  private get self() {
    return this.link.peers().find((p) => p.mine)?.id
  }

  // ------------------------------------------------------------------- coming there

  /** Listens and nods, also while there is nothing to be seen yet. */
  breathe(dt: number) {
    this.clock += dt
    const c = this.link.peers().find((p) => p.id === this.host)?.card as HostCard | undefined
    if (c?.g === 'bye') this.state = 'gone'
    else if (c && c.g === 'host' && c !== this.card) {
      this.card = c as Card
      this.heard = this.clock
      this.listen(c)
    } else if (this.clock - this.heard > (!c && this.link.connected() ? AWAY : LOST)) this.state = 'gone'
    this.due -= dt
    this.beat += dt
    if (this.due <= 0) this.show()
  }
  private listen(c: HostCard) {
    const me = this.self
    // An older card, seen after a newer one.
    if (Array.isArray(c.t)) {
      if (num(c.t[0]) < this.newest) return
      this.newest = num(c.t[0])
    }
    this.slow = clamp(num(c.z), 0, 3)
    const nod = Array.isArray(c.k) ? c.k.find((k) => Array.isArray(k) && k[0] === me) : undefined
    if (nod && num(nod[1]) > 2) {
      this.why = nod[1] === 4 ? 'full' : 'barred'
      this.state = 'gone'
      return
    }
    if (nod) {
      if (this.state === 'knock') this.state = 'fetch'
      this.reader ??= new Reader(num(nod[6], 1))
      if (nod[1] === 2 && this.ready && this.state === 'wait') this.state = 'in'
    } else if (this.state !== 'knock') {
      // Shown the door, or gone on in another window.
      this.state = 'gone'
      return
    }
    if (this.reader) this.lines.push(...this.reader.read(c.l))
    if (Array.isArray(c.c) && c.c[0] === me && this.state === 'fetch') {
      const [, i, n, ...rows] = c.c
      this.sheets[num(i)] = rows.join('')
      let got = 0
      while (this.sheets[got] !== undefined) got++
      this.part = got / Math.max(1, num(n, 1))
      this.link.show({ w: got })
    }
    if (this.state !== 'in' && this.state !== 'wait') return
    this.time(c)
    if (typeof c.m === 'string') this.moved(c.m, num(c.t?.[0]))
    if (nod) this.nodded(nod)
  }
  /** Once all of it has come: the island, and oneself on it. */
  async unpack(): Promise<boolean> {
    if (this.part < 1 || this.w) return !!this.w
    const o = JSON.parse(await unfold(this.sheets.join(''))) as { d: Parameters<typeof World.likeness>[0]; id: string; now: number; fresh: boolean }
    this.sheets = []
    ;({ w: this.w, me: this.me } = World.likeness(o.d, o.id))
    this.w.now = o.now
    this.fresh = o.fresh
    this.state = 'wait'
    return true
  }
  /** Everything here is drawn: one can be let in. */
  enter() {
    this.ready = true
    this.link.show({ r: 1 })
  }
  leave() {
    this.state = 'gone'
    this.link.leave()
  }

  // ------------------------------------------------------------------- one's own hands

  /** Asks something of the world over there. */
  readonly ask: Ask = (what, args, then) => {
    const { w, me } = this
    const send = () => {
      this.queue.push([++this.n, what, ...args])
      this.due = 0
    }
    if (what === 'steer') {
      const [x, z] = args as unknown as [number, number]
      const on = !!(x || z)
      // Which way is on the card anyway. Only that one sets out or stops has to be heard for sure.
      if (on !== this.steered || (on && (me.goal || me.path || me.talking || CUT.includes(me.act.k)))) {
        this.steered = on
        send()
        this.last.do = this.n
      }
      return void w.steer(me, x, z)
    }
    send()
    if (then) this.waits.set(this.n, then as (r: never) => void)
    const kind = KIND[what]
    if (!kind || !ORDERS[what].soon) return
    this.last[kind] = this.n
    // A boat goes where it goes over there.
    if (me.aboard !== null && (what === 'goTo' || what === 'use' || what === 'roll')) return
    if (what === 'roll') {
      const was = me.act
      carryOut(w, me, what, args)
      if (me.act !== was) this.rolled = this.clock
      return
    }
    carryOut(w, me, what, args)
  }
  /** Says what one is looking into, so that one is told what is in it. */
  look(o: GuestCard['o']) {
    if (JSON.stringify(o) !== JSON.stringify(this.opened)) this.opened = o
  }

  // ------------------------------------------------------------------- a moment

  tick(dt: number) {
    const { w, me } = this
    this.breathe(dt)
    for (const l of this.lines.splice(0)) {
      try {
        this.read(l)
      } catch (e) {
        // One line that cannot be read is no reason to miss the rest.
        console.debug('line', l[0], e)
      }
    }
    if (this.state !== 'in') return
    w.pass(me, dt)
    this.own(dt)
    for (const p of w.players) this.live(p, dt)
    for (const a of w.animals) {
      a.hurt = Math.max(0, a.hurt - dt * 4)
      if (a.under) a.under = Math.max(0.05, a.under - dt)
      if (a.cast && (a.cast.t += dt) > a.cast.len + 1) a.cast = null
      fade(a, dt)
      const way = this.ways.get(`a${a.id}`)
      if (way && (a.aboard ?? null) === null) glide(a, way, dt)
    }
    const k = this.ways.get('k')
    if (k) {
      glide(w.keeper, k, dt)
      w.keeper.stride += w.keeper.speed * dt
    }
    for (const b of w.boats.values()) {
      const way = this.ways.get(`b${b.id}`)
      const was = b.dir
      if (way) {
        sail(b, way, dt)
        b.v = lerp(b.v, way.v, clamp(dt * 6))
      }
      place(w, b, turn(was, b.dir))
    }
    w.whale.up = lerp(w.whale.up, this.up, clamp(dt * 2))
    tickFight(w, dt)
    for (const q of this.ways.values()) q.age += dt
  }
  private up = 0
  /** Time goes by for a person: what they do goes on, what they feel wears off. */
  private live(p: Player, dt: number) {
    const { w, me } = this
    const a = p.act
    if (p !== me || a.k !== 'roll') if ('t' in a) a.t += dt
    if (p !== me && 'len' in a && a.t > a.len + 1.5 && a.k !== 'sleep') p.act = { k: 'idle' }
    fade(p, dt)
    if (p.dead > 0) p.dead = Math.max(0.05, p.dead - dt)
    if (p === me) {
      p.rollWait = Math.max(0, p.rollWait - dt)
      p.safe = Math.max(0, p.safe - dt)
      for (const k in p.cds) if ((p.cds[k] -= dt) <= 0) delete p.cds[k]
      return
    }
    const way = this.ways.get(`p${p.id}`)
    if (way && p.aboard === null) {
      glide(p, way, dt)
      p.y = lerp(p.y, w.feetY(p), clamp(dt * (p.swim ? 7 : 18)))
    }
    if (p.ride) Object.assign(p.ride, { x: p.x, z: p.z, dir: p.dir, speed: p.speed, st: p.speed > 0.3 ? 'walk' : 'idle' })
  }
  private own(dt: number) {
    const { w, me, off } = this
    if (me.aboard === null) {
      const [ox, oz] = [off.x, off.z]
      me.x -= ox
      me.z -= oz
      w.tread(me, dt)
      const k = Math.exp(-dt * 11)
      off.x = ox * k
      off.z = oz * k
      if (Math.hypot(off.x, off.z) < 0.01) off.x = off.z = 0
      me.x += off.x
      me.z += off.z
      if (me.ride) Object.assign(me.ride, { x: me.x, z: me.z })
    } else {
      off.x = off.z = 0
      me.swim = false
    }
    // The hands are busy with something: one faces it.
    const a = me.act
    const to = a.k === 'work' ? w.nodes.get(a.id) : a.k === 'swing' ? w.body(a.id) : a.k === 'fish' ? a : null
    if (to) me.dir = Math.atan2(to.x - me.x, to.z - me.z)
  }
  private show() {
    const { me } = this
    const c: GuestCard & Card = { a: this.reader?.upTo ?? 0 }
    if (this.state === 'in') {
      const busy = this.steered || !!me.path || me.act.k === 'roll' ? 1 : 0
      c.p = [round(me.x - this.off.x), round(me.z - this.off.z), round(me.dir), this.hop, round(me.input.x), round(me.input.z), busy]
      c.o = this.opened
      const q: GuestCard['q'] = []
      let n = 700
      for (const o of this.queue) {
        if ((n += size(o)) > this.link.space) break
        q.push(o)
      }
      c.q = q
    }
    const now = JSON.stringify(c)
    if (now === this.sent && this.beat < 0.8) return
    // While orders are on their way they are held up again, in case nobody has seen them.
    this.due = this.queue.length ? 0.07 : 0.083
    this.beat = 0
    this.sent = now
    c.h = Math.round(this.clock * 10)
    this.link.show(c)
  }

  // ------------------------------------------------------------------- what is told

  private time(c: HostCard) {
    if (!Array.isArray(c.t)) return
    const { w } = this
    const [now, days] = [num(c.t[0], w.now), num(c.t[1], w.days)]
    const d = now - w.now
    // It took a moment to get here, but nothing may happen before it has.
    w.now = Math.abs(d) > 0.6 ? now : w.now + d * 0.1
    w.days = Math.abs(days - w.days) > 0.003 ? days : w.days + (days - w.days) * 0.1
  }
  private moved(m: string, at: number) {
    for (let i = 0; i + STEP <= m.length; i += STEP) {
      const q = unmotion(m, i)
      const key = this.tags.get(q.tag)
      if (!key) continue
      const way = this.ways.get(key)
      if (!way) this.ways.set(key, { x: q.x, z: q.z, dir: q.dir, v: q.v, vx: 0, vz: 0, at, age: 0, slow: 0 })
      else if (at > way.at) {
        const t = at - way.at
        const far = Math.hypot(q.x - way.x, q.z - way.z)
        // After a long silence, or a leap, nothing can be said about how fast that was.
        const known = t < 0.5 && far < 4
        Object.assign(way, { vx: known ? (q.x - way.x) / t : 0, vz: known ? (q.z - way.z) / t : 0, x: q.x, z: q.z, dir: q.dir, v: q.v, at, age: 0, slow: this.slow })
      }
    }
  }
  private nodded(k: Nod) {
    const { me } = this
    const [, , done, hop, x, z] = k
    this.finish(num(done))
    if (hop === this.hop) return
    this.hop = num(hop)
    if (me.aboard !== null) return
    // The world has moved one: that counts at once, only the picture takes a moment to follow.
    const [dx, dz] = [me.x - num(x), me.z - num(z)]
    const far = Math.hypot(dx, dz)
    if (far > 6) {
      this.off.x = this.off.z = 0
      me.x = num(x)
      me.z = num(z)
      this.w.arriveAt(me.x, me.z)
      me.y = this.w.feetY(me)
      this.jumped = true
    } else Object.assign(this.off, { x: dx, z: dz })
  }
  private finish(done: number) {
    this.done = Math.max(this.done, done)
    while (this.queue.length && this.queue[0][0] <= this.done) this.queue.shift()
  }
  private read(l: Line) {
    const { w, me } = this
    const [t, id, v] = l as [string, unknown, unknown]
    const f = (v ?? {}) as Fields
    switch (t) {
      case 'n': {
        if (v && !Array.isArray(v) && !isNodeKind(f.kind)) return
        w.turnOut(num(id), v as never)
        this.stale.nodes = true
        return
      }
      case 's': {
        const had = w.structs.get(num(id))
        const s = v ? newStruct(num(id), v, had, w.now) : null
        const flat = [had, s].some((q) => q && (q.piece === 'floor' || q.piece === 'dock' || q.piece === 'plot'))
        if (had && s && had.piece === s.piece && had.x === s.x && had.z === s.z && had.r === s.r && had.mat === s.mat) Object.assign(had, { crop: undefined, text: undefined, own: undefined, lock: undefined, art: undefined }, s)
        else {
          const n = w.events.length
          // What hung on it is told of by itself.
          if (had) w.remove(had, null, true)
          // It is told of by itself if it is close enough to be noticed.
          w.events.length = n
          if (s) w.addStruct(s)
          this.stale.floors ||= flat
        }
        this.stale.structs = true
        return
      }
      case 'P': {
        const q = newPicture(id, v)
        if (q) shelve(w, { ...q, data: w.pictures.get(q.id)?.data ?? '' })
        else w.pictures.delete(id as string)
        return
      }
      case 'i':
        if (!v) w.piles.delete(num(id))
        else if (Array.isArray(v)) w.piles.set(num(id), { id: num(id), kind: v[0] === 'grave' ? 'grave' : 'pile', x: num(v[1]), z: num(v[2]), owner: word(v[3]), until: num(v[4]), items: (Array.isArray(v[5]) ? v[5] : []).map(stack).filter((s) => !!s) })
        return
      case 'b': return this.boat(num(id), f)
      case 'p': return this.person(word(id, 60), f)
      case 'a': return this.animal(num(id), f)
      case 'k':
        this.tag('k', f)
        if (f.s) w.keeper.st = f.s as typeof w.keeper.st
        return
      case 'x': return this.lose(`${id as string}${v as string}`)
      case 'o': return void w.shots.push(newShot(id as unknown[]))
      case 'O':
        w.shots = w.shots.filter((s) => s.id !== id)
        return
      case 'w': return this.world(id as Fields)
      case 'e': return this.event(id as Ev, v)
      case 'r': {
        if (id !== me.id) return
        const back = this.waits.get(num(v))
        this.waits.delete(num(v))
        back?.(l[3] as never)
        return
      }
      case 'm':
        if (id === me.id) this.mine(num(v), (l[3] ?? {}) as Fields)
        return
      case 'd':
        if (id === me.id) this.inside(l[2] as string, l[3] as string | number, (l[4] ?? {}) as Fields)
    }
  }
  private tag(key: string, f: Fields) {
    if (f['#'] === undefined) return
    this.tags.set(num(f['#']), key)
    this.ways.delete(key)
  }
  private person(id: string, f: Fields) {
    const { w } = this
    if (id === this.me.id) return
    let p = w.players.find((q) => q.id === id)
    if (!p) {
      const at = w.yonder.findIndex((q) => q.id === id)
      p = at < 0 ? w.newPerson(id, '', { skin: 0, hair: 0, hairColor: 0, build: 0 }) : w.yonder.splice(at, 1)[0]
      w.players.push(p)
    }
    this.tag(`p${id}`, f)
    const at = f['@']
    if (Array.isArray(at)) {
      Object.assign(p, { x: num(at[0]), z: num(at[1]), dir: num(at[2]), speed: 0 })
      p.y = w.feetY(p)
    }
    tellPerson(w, p, f)
  }
  private animal(id: number, f: Fields) {
    const { w } = this
    let a = w.animals.find((q) => q.id === id)
    if (!a) {
      const n = beast(id, f.s)
      if (!n) return
      w.animals.push((a = n))
    }
    this.tag(`a${id}`, f)
    const at = f['@']
    if (Array.isArray(at)) Object.assign(a, { x: num(at[0]), z: num(at[1]), dir: num(at[2]) })
    tellAnimal(w, a, f)
  }
  private boat(id: number, f: Fields) {
    const { w } = this
    let b = w.boats.get(id)
    if (!b) {
      if (typeof f.k !== 'string' || !Object.hasOwn(HULLS, f.k)) return
      const kind = f.k as Boat['kind']
      b = { id, kind, mat: 'oak', x: 0, z: 0, dir: 0, v: 0, hp: 1, own: '', crew: HULLS[kind].seats.map(() => null), hold: Array(kind === 'sail' ? 24 : 8).fill(null), paid: [], rush: 0, knock: 0, set: 0, born: w.now }
      w.boats.set(id, b)
    }
    this.tag(`b${id}`, f)
    const at = f['@']
    if (Array.isArray(at)) Object.assign(b, { x: num(at[0]), z: num(at[1]), dir: num(at[2]) })
    tellBoat(b, f)
  }
  /** Out of sight, or no more. */
  private lose(key: string) {
    const { w } = this
    this.ways.delete(key)
    const id = key.slice(1)
    if (key[0] === 'b') w.boats.delete(Number(id))
    else if (key[0] === 'a') w.animals = w.animals.filter((a) => a.id !== Number(id))
    else {
      const p = w.players.find((q) => q.id === id)
      if (!p || p === this.me) return
      w.players = w.players.filter((q) => q !== p)
      if (p.mind) w.yonder.push(p)
    }
  }
  private world(f: Fields) {
    const { w } = this
    if ('r' in f) w.raid = f.r ? { st: f.r as 'march', t: 0, who: [], done: [], loot: 0, by: {} } : null
    if ('p' in f) w.plot = num(f.p)
    if ('f' in f) w.foul = num(f.f, -1) < 0 ? null : num(f.f)
    if ('y' in f) w.parley = f.y ? f.y as typeof w.parley : null
    if ('D' in f) w.gloom = num(f.D)
    if ('G' in f) w.hang(Array.isArray(f.G) ? [num(f.G[0]), num(f.G[1]), num(f.G[2])] : null)
    if (f.w && typeof f.w === 'object') {
      const k = f.w as Fields
      Object.assign(w.whale, { sore: num(k.sore), calm: num(k.calm), friends: { ...(k.f as Record<string, number>) } })
      this.up = num(k.up)
    }
  }
  private event(e: Ev, more: unknown) {
    const { w, me } = this
    if ('by' in e && e.t !== 'hurt' && e.by === me.id && e.t === 'roll') return
    if (e.t === 'zone') w.zones.push(newZone(e.z))
    else if (e.t === 'mark') w.marks.push({ ...e.m })
    else if (e.t === 'unmark') w.marks = w.marks.filter((m) => m.by !== e.by)
    else if (e.t === 'news') w.tell(word(e.text, 200), { ...(e.to ? { of: word(e.to, 48) } : {}), ...(e.key ? { key: word(e.key) } : {}) })
    else if (e.t === 'pin') pinUp(w, { by: word(e.pin?.by, 48), name: word(e.pin?.name, 12), day: num(e.pin?.day), text: word(e.pin?.text, 60) })
    else if (e.t === 'came') w.names[word(e.who, 48)] = word(e.name, 12)
    else if (e.t === 'animalGone') this.lose(`a${e.id}`)
    else if (e.t === 'personGone') this.lose(`p${e.id}`)
    else if (e.t === 'hurt' && typeof e.who === 'number') {
      const a = w.animals.find((q) => q.id === e.who)
      if (a) a.hurt = 1
    } else if (e.t === 'hitNode') {
      const n = w.nodes.get(e.id)
      if (n) n.hp = num(more, n.hp)
    }
    w.events.push(e)
  }
  /** What is in the box, the hold or the pockets one looks into. */
  private inside(k: string, id: string | number, f: Fields) {
    const { w } = this
    const n = num(f.n, -1)
    const fill = (bag: Bag) => {
      if (n >= 0) bag.length = Math.min(64, n)
      for (let i = 0; i < bag.length; i++) bag[i] = i in f ? stack(f[i]) : (bag[i] ?? null)
    }
    if (k === 'p') {
      const q = w.players.find((p) => p.id === id)
      if (q?.mind) fill(q.bag)
    } else if (k === 'b') {
      const b = w.boats.get(num(id))
      if (b) fill(b.hold)
    } else {
      const s = w.structs.get(num(id))
      if (s) fill((s.box ??= []))
    }
  }
  /** Something about oneself. Where one has gone ahead in the meantime it waits until that has been heard of over there. */
  private mine(done: number, f: Fields) {
    Object.assign(this.truth, f)
    this.finish(done)
    for (const [n, then] of [...this.waits]) if (n <= done) {
      this.waits.delete(n)
      then(null as never)
    }
    const now: Fields = {}
    for (const k in f) if (!kindOf(k)) now[k] = f[k]
    for (const kind of ['bag', 'do'] as const) {
      if (done < this.last[kind]) continue
      // What was asked for has been done or refused. Either way it is now as they say.
      const all = this.last[kind] > 0
      this.last[kind] = 0
      for (const k in all ? this.truth : f) if (kindOf(k) === kind) now[k] = this.truth[k]
    }
    this.apply(now)
  }
  private apply(f: Fields) {
    const { w, me } = this
    const at = w.now
    // The size of the bag comes first.
    if ('B' in f) {
      const n = clamp(num(f.B, 24), 1, 64)
      while (me.bag.length < n) me.bag.push(null)
      me.bag.length = n
    }
    for (const k in f) {
      const v = f[k]
      const rest = k.slice(1)
      if (k[0] === 'b' && rest) {
        if (Number(rest) < me.bag.length) me.bag[Number(rest)] = stack(v)
      } else if (k[0] === 's' && rest) {
        if (SKILL_IDS.includes(rest as never)) me.skills[rest as keyof Player['skills']] = num(v)
      } else if (k[0] === 'e' && rest) {
        if (rest in me.deeds) me.deeds[rest as keyof Player['deeds']] = num(v)
      } else if (k[0] === 'c' && rest) {
        const left = num(v) - at
        if (left > 0) me.cds[rest] = left
        else delete me.cds[rest]
      } else if (k === 'g' && Array.isArray(v)) GEAR.forEach((s, i) => (me.gear[s] = stack(v[i])))
      else if (k === 'h') me.hp = num(v)
      else if (k === 'M') me.max = num(v, 100)
      else if (k === 'd') me.dead = v ? Math.max(0.05, num(v) - at) : 0
      else if (k === 'F') me.food = num(v)
      else if (k === 'W') me.warm = num(v)
      else if (k === 'A') me.breath = num(v)
      else if (k === 'u') me.auras = auras(v, at)
      else if (k === 'H') me.heat = v ? 1 : 0
      else if (k === 'o') {
        const b = v === null ? null : num(v)
        // Back on one's own feet, wherever that is.
        if (b === null && me.aboard !== null) this.hop = -1
        me.aboard = b
        if (b === null) me.helm = null
      } else if (k === 'r') me.ride = ride(v)
      else if (k === 'b') me.band = v as Player['band']
      else if (k === 'q') me.duel = typeof v === 'string' ? v : null
      else if (k === 'z') me.talking = typeof v === 'string' ? v : null
      else if (k === 'G') {
        const g = goal(v)
        // On the way there already, or simply on the way.
        if (JSON.stringify(g) === JSON.stringify(me.goal)) continue
        me.goal = g
        me.path = null
        me.repath = 0
      } else if (k === 'T') {
        const [x, z, n] = Array.isArray(v) ? v.map((q) => num(q)) : [0, 0, 0]
        if (n <= this.walks) continue
        this.walks = n
        w.goTo(me, x, z)
      } else if (k === 'y') me.home = Array.isArray(v) ? { x: num(v[0]), z: num(v[1]) } : null
      else if (k === 'N' && Array.isArray(v)) me.notes = v.map((q) => word(q))
      else if (k === 'C' && Array.isArray(v)) me.crosses = v.map((q: unknown[]) => [num(q[0]), num(q[1])])
      else if (k === 'V' && Array.isArray(v)) me.been = v as Player['been']
      else if (k === 'P') me.place = v as Player['place']
      else if (k === 'w') me.sow = v as Player['sow']
      else if (k === 'X') me.asked = asked(v)
      else if (k === 'x') me.swap = swap(v)
      else if (k === 'R') me.wronged = wrong(v)
      else if (k === 'L') me.pried = Array.isArray(v) ? { id: num(v[0]), until: num(v[1]) } : null
      else if (k === 'S') me.safe = v ? Math.max(0, num(v) - at) : 0
      else if (k === 'D') {
        if (me.aboard !== null || !this.steered) me.dir = num(v)
      } else if (k === 'a') {
        const a = act(v, at)
        // One's own roll has been seen already.
        if (a.k === 'roll' && this.clock - this.rolled < 1.2) continue
        if (me.act.k === 'roll' && a.k === 'idle') continue
        me.act = a
      }
    }
  }
}

function goal(v: unknown): Player['goal'] {
  if (!v || typeof v !== 'object') return null
  const g = v as { t: string; id: unknown; hit?: boolean; sly?: boolean }
  const id = ref(g.id)
  if (id === null || !['node', 'struct', 'pile', 'keeper', 'boat', 'animal', 'person'].includes(g.t)) return null
  return { t: g.t, id, ...(g.hit ? { hit: true } : {}), ...(g.sly ? { sly: true } : {}) } as Player['goal']
}
/** What wears off. */
function fade(b: { auras: Player['auras'] }, dt: number) {
  for (const a of b.auras) a.t -= dt
  if (b.auras.some((a) => a.t <= 0)) b.auras = b.auras.filter((a) => a.t > 0)
}
/** Moves a body towards where it is said to be by now. */
function sail(b: { x: number; z: number; dir: number }, q: Way, dt: number) {
  if (q.slow && Math.hypot(q.x - b.x, q.z - b.z) < 6 + q.slow * 10) {
    // Word comes so seldom that one is always on the way to the last place that was named.
    const k = dt / Math.max(dt, q.slow * 1.05 - q.age)
    b.x += (q.x - b.x) * k
    b.z += (q.z - b.z) * k
    b.dir += turn(b.dir, q.dir) * (1 - Math.exp(-dt * 6))
    return
  }
  const t = Math.min(q.age, 0.25)
  const [x, z] = [q.x + q.vx * t, q.z + q.vz * t]
  if (Math.hypot(x - b.x, z - b.z) > 6) Object.assign(b, { x, z, dir: q.dir })
  const go = q.age < 0.3 ? dt : 0
  b.x += q.vx * go
  b.z += q.vz * go
  const k = 1 - Math.exp(-dt * 11)
  b.x += (x + q.vx * go - b.x) * k
  b.z += (z + q.vz * go - b.z) * k
  b.dir += turn(b.dir, q.dir) * (1 - Math.exp(-dt * 13))
}
function glide(b: { x: number; z: number; dir: number; speed: number }, q: Way, dt: number) {
  const [x, z] = [b.x, b.z]
  sail(b, q, dt)
  const v = q.slow ? Math.hypot(b.x - x, b.z - z) / Math.max(dt, 0.001) : q.v
  b.speed = lerp(b.speed, Math.abs(v) < 0.13 ? 0 : v, clamp(dt * 12))
}
