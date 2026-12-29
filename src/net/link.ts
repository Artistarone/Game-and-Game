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
}
export interface Link {
  /** Changes what is on one's own card. `null` takes something off it. */
  show(patch: Card): void
  peers(): Peer[]
  connected(): boolean
  /** Whether this place has been closed for good. Then one has to go in again. */
  over(): boolean
  leave(): void
}
/** The place where everyone meets who has the game open. From there one goes on to smaller ones. */
export interface Lobby extends Link {
  join(name: string): Promise<Link>
}
/** What fits on a card, with a little to spare. */
export const ROOM = 4000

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
  onPeers?(f: () => void, bad: () => void): void
  leave?(): Promise<void>
  join?(name: string): Promise<Room>
}
function overRoom(r: Room): Link {
  let seen: readonly Sent[] | null = null
  let list: Peer[] = []
  let over = false
  r.onPeers?.(() => {}, () => (over = true))
  return {
    show: (patch) => void r.presence(patch).catch(() => {}),
    peers() {
      const now = r.peers()
      if (now !== seen) {
        seen = now
        list = now.filter((p) => p.kind === 'viewer').map((p) => ({ id: p.peer, mine: p.sameTab, by: p.by, card: p.presence }))
      }
      return list
    },
    connected: () => r.connected(),
    over: () => over,
    leave: () => void r.leave?.().catch(() => {}),
  }
}

// ------------------------------------------------- between windows of one browser

/** Seconds after which somebody who says nothing any more is gone. */
const SILENT = 9
export function overChannel(name: string, me = Math.random().toString(36).slice(2, 12)): Lobby {
  const ch = new BroadcastChannel(`gameandgame.${name}`)
  const all = new Map<string, Peer & { at: number }>([[me, { id: me, mine: true, by: null, card: {}, at: 0 }]])
  const mine = all.get(me)!
  let due = false
  const tell = () => {
    due = false
    ch.postMessage({ id: me, card: mine.card })
  }
  const soon = () => {
    if (due) return
    due = true
    setTimeout(tell, 0)
  }
  ch.onmessage = ({ data }: MessageEvent<{ id: string; card?: Card; bye?: boolean }>) => {
    if (typeof data?.id !== 'string' || data.id === me) return
    if (data.bye) return void all.delete(data.id)
    if (!all.has(data.id)) soon()
    all.set(data.id, { id: data.id, mine: false, by: null, card: data.card ?? {}, at: Date.now() })
  }
  const beat = setInterval(() => {
    tell()
    for (const p of all.values()) if (!p.mine && Date.now() - p.at > SILENT * 1000) all.delete(p.id)
  }, 2000)
  const bye = () => ch.postMessage({ id: me, bye: true })
  addEventListener('pagehide', bye)
  soon()
  return {
    show(patch) {
      mine.card = merged(mine.card, patch)
      soon()
    },
    peers: () => [...all.values()],
    connected: () => true,
    over: () => false,
    leave() {
      bye()
      clearInterval(beat)
      removeEventListener('pagehide', bye)
      ch.close()
    },
    join: (to) => Promise.resolve(overChannel(to, me)),
  }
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
    return {
      show: (patch) => {
        self.card = merged(self.card, patch)
        send()
      },
      peers: () => [{ id: me, mine: true, by: null, card: self.card }, ...[...self.seen].filter(([id]) => r.has(id)).map(([id, card]) => ({ id, mine: false, by: null, card }))],
      connected: () => true,
      over: () => false,
      leave: () => void r.delete(me),
      join: (to) => Promise.resolve(this.enter(to, me)),
    }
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
    if (r) return { ...overRoom(r), join: async (name) => overRoom(await r.join!(name)) }
  }
  try {
    return typeof BroadcastChannel === 'undefined' ? null : overChannel('lobby')
  } catch {
    return null
  }
}
