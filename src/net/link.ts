// How several open windows of the game see each other. Everybody holds up one small card that all others can read.
// Only the latest state of a card is sure to be seen, whatever was on it before may have been missed.

import { size } from './pack.ts'

export type Card = Record<string, unknown>
export interface Peer {
  /** Names one open window. */
  id: string
  /** This window itself. */
  mine: boolean
  /** Known to the place where the game is shown, and the same on every device of one person. */
  by: string | null
  card: Card
  /** The how manieth card this is, of all that have been held up there. */
  nth?: number
}
export interface Link {
  /** What fits on a card here, in bytes, with a little to spare. */
  readonly space: number
  /** Changes what is on one's own card. `null` takes something off it. */
  show(patch: Card): void
  peers(): Peer[]
  connected(): boolean
  /** Whether what one shows is seen soon, even while nobody looks at this window. */
  quick(): boolean
  leave(): void
}
/** The place where everyone meets who has the game open. */
export interface Lobby extends Link {
  /** A smaller place, for those who are on the same island. */
  join(name: string): Link
}
export const SPACE = 4000
/** Bytes that are left on everybody's card for what all others may read. */
const FRONT = 220

/** Cards of all islands that have been held up by this window. Whoever shows the same number has not said anything since. */
let said = 0
/** A place within a place: what is said there stands on a corner of the same card, and only those look at it who are there, too. */
export function within(hall: Link, name: string): Link {
  let card: Card = {}
  let seen: Peer[] | null = null
  let list: Peer[] = []
  return {
    space: hall.space - FRONT,
    show(patch) {
      card = merged(card, patch)
      hall.show({ in: [name, card, ++said] })
    },
    peers() {
      const now = hall.peers()
      if (now === seen) return list
      seen = now
      const had = new Map(list.map((p) => [p.id, p]))
      list = []
      for (const p of now) {
        const at = p.card.in
        if (!Array.isArray(at) || at[0] !== name || typeof at[1] !== 'object' || at[1] === null) continue
        // Whoever has not said anything new is still the very same, even if their card has been handed out once more.
        const old = had.get(p.id)
        const nth = nthOf(at)
        list.push(old && old.nth === nth && old.by === p.by ? old : { ...p, card: at[1] as Card, nth })
      }
      return list
    },
    connected: () => hall.connected(),
    quick: () => hall.quick(),
    leave: () => hall.show({ in: null }),
  }
}

const nthOf = (at: unknown) => (Array.isArray(at) && typeof at[2] === 'number' ? at[2] : 0)

// ------------------------------------------------- where the game is shown as an artifact

interface Sent {
  peer: string
  by: string | null
  sameTab: boolean
  kind: string
  presence: Card
}
interface Room {
  presence(patch: Card): Promise<void>
  peers(): readonly Sent[]
  connected(): boolean
  emit?(topic: string, data: unknown): Promise<void>
  on?(topic: string, f: (m: { peer: string; sameTab: boolean; data?: unknown }) => void, bad: () => void): void
}
/** What is said aloud, next to the cards. */
const CALL = 'isle'
const unseen = () => typeof document !== 'undefined' && document.hidden
function overRoom(r: Room): Lobby {
  let seen: readonly Sent[] | null = null
  let list: Peer[] = []
  // Cards of a window that nobody looks at only change once a second. What is on the corner for the island is called out then, too.
  let calls = !!r.emit
  const called = new Map<string, unknown>()
  let news = false
  r.on?.(CALL, (m) => {
    if (m.sameTab) return
    if (nthOf(m.data) <= nthOf(called.get(m.peer))) return
    called.set(m.peer, m.data)
    news = true
  }, () => {})
  const self: Lobby = {
    space: SPACE,
    show(patch) {
      void r.presence(patch).catch(() => {})
      // Not everybody may do that. Then the cards have to do.
      if (patch.in && calls && unseen()) r.emit!(CALL, patch.in).catch((e: { code?: string }) => (calls &&= e?.code !== 'not_permitted'))
    },
    peers() {
      const now = r.peers()
      if (now === seen && !news) return list
      seen = now
      news = false
      list = now.filter((p) => p.kind === 'viewer').map((p) => {
        // Whichever of the two is the later one. Whoever is on no island any more is not called back by an old call.
        const c = called.get(p.peer)
        return { id: p.peer, mine: p.sameTab, by: p.by, card: p.presence.in && nthOf(c) > nthOf(p.presence.in) ? { ...p.presence, in: c } : p.presence }
      })
      return list
    },
    connected: () => r.connected(),
    quick: () => calls || !unseen(),
    leave: () => self.show({ in: null }),
    join: (name) => within(self, name),
  }
  return self
}

// ------------------------------------------------- between windows of one browser

/** Seconds after which somebody who says nothing any more is gone. */
const SILENT = 9
export function overChannel(name: string, me = Math.random().toString(36).slice(2, 12)): Lobby {
  const ch = new BroadcastChannel(`gameandgame.${name}`)
  const all = new Map<string, Peer & { at: number }>([[me, { id: me, mine: true, by: null, card: {}, at: 0 }]])
  const mine = all.get(me)!
  /** The same list, until somebody has said something new. */
  let list: Peer[] = [mine]
  let due = false
  const tell = () => {
    due = false
    ch.postMessage({ id: me, card: mine.card })
  }
  const soon = () => {
    // Out of sight everything that waits is put off for a second.
    if (unseen()) return tell()
    if (due) return
    due = true
    setTimeout(tell, 0)
  }
  ch.onmessage = ({ data }: MessageEvent<{ id: string; card?: Card; bye?: boolean }>) => {
    if (typeof data?.id !== 'string' || data.id === me) return
    if (data.bye) {
      all.delete(data.id)
      list = [...all.values()]
      return
    }
    if (!all.has(data.id)) soon()
    all.set(data.id, { id: data.id, mine: false, by: null, card: data.card ?? {}, at: Date.now() })
    list = [...all.values()]
  }
  const beat = setInterval(() => {
    tell()
    for (const p of all.values()) if (!p.mine && Date.now() - p.at > SILENT * 1000) all.delete(p.id)
    list = [...all.values()]
  }, 2000)
  const bye = () => ch.postMessage({ id: me, bye: true })
  addEventListener('pagehide', bye)
  soon()
  const self: Lobby = {
    space: SPACE,
    show(patch) {
      mine.card = merged(mine.card, patch)
      list = [...all.values()]
      soon()
    },
    peers: () => list,
    connected: () => true,
    quick: () => true,
    leave() {
      bye()
      clearInterval(beat)
      removeEventListener('pagehide', bye)
      ch.close()
    },
    join: (to) => within(self, to),
  }
  return self
}

// ------------------------------------------------- inside one program, for the tests

export interface Weather {
  /** Seconds a card takes to be seen, and how much longer it may take. */
  delay: number
  jitter: number
  /** Share of the cards that nobody ever sees. */
  loss: number
}
/** A place that only exists in memory. Time there passes when it is told to. */
export class Hall {
  now = 0
  private readonly rooms = new Map<string, Map<string, { card: Card; n: number; seen: Map<string, Card>; at: Map<string, number> }>>()
  private readonly way: { t: number; f: () => void }[] = []
  private readonly rng: () => number
  readonly air: Weather
  /** Bytes that have gone out, for each of those who are here. */
  readonly spent = new Map<string, number>()
  largest = 0

  constructor(air: Weather, rng: () => number) {
    this.air = air
    this.rng = rng
  }
  pass(dt: number) {
    this.now += dt
    for (let i = 0; i < this.way.length; i++) if (this.way[i].t <= this.now) this.way.splice(i--, 1)[0].f()
  }
  private room(name: string) {
    let r = this.rooms.get(name)
    if (!r) this.rooms.set(name, (r = new Map()))
    return r
  }
  enter(name: string, me: string): Lobby {
    const r = this.room(name)
    const self = { card: {} as Card, n: 0, seen: new Map<string, Card>(), at: new Map<string, number>() }
    r.set(me, self)
    const send = () => {
      const nth = ++self.n
      const card = structuredClone(self.card)
      const n = size(card)
      this.largest = Math.max(this.largest, n)
      if (n > 4096) throw new Error(`a card of ${n} bytes`)
      this.spent.set(me, (this.spent.get(me) ?? 0) + n)
      for (const [id, o] of r) {
        if (id === me || this.rng() < this.air.loss) continue
        this.way.push({ t: this.now + this.air.delay + this.rng() * this.air.jitter, f: () => {
          // A newer card has been seen already.
          if ((o.at.get(me) ?? 0) > nth) return
          o.at.set(me, nth)
          o.seen.set(me, card)
        } })
      }
    }
    const link: Lobby = {
      space: SPACE,
      show: (patch) => {
        self.card = merged(self.card, patch)
        send()
      },
      peers: () => [{ id: me, mine: true, by: null, card: self.card }, ...[...self.seen].filter(([id]) => r.has(id)).map(([id, card]) => ({ id, mine: false, by: null, card }))],
      connected: () => true,
      quick: () => true,
      leave: () => void r.delete(me),
      join: (to) => within(link, to),
    }
    return link
  }
}
function merged(card: Card, patch: Card): Card {
  const out = { ...card, ...patch }
  for (const k in out) if (out[k] === null || out[k] === undefined) delete out[k]
  return out
}

/** Looks for the others, wherever this page is shown. `null`: here everybody is alone. */
export async function findLobby(): Promise<Lobby | null> {
  const claude = (window as { claude?: { use?(name: string): Promise<unknown> } }).claude
  if (claude?.use) {
    const r = await claude.use('room').catch(() => null) as Room | null
    if (r) return overRoom(r)
  }
  try {
    return typeof BroadcastChannel === 'undefined' ? null : overChannel('lobby')
  } catch {
    return null
  }
}
