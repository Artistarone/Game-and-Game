// The door between this island and those of others: who has theirs open just now, having guests, and going there.

import { Hearth } from '../net/hearth.ts'
import { findLobby, type Lobby } from '../net/link.ts'
import { Visit } from '../net/visit.ts'
import { num, roomOf, word, type LobbyCard } from '../net/wire.ts'
import type { Look, Player, World } from '../sim/world.ts'

declare const BUILD: string
/** Only windows with the very same game in them understand each other. */
export const build = typeof BUILD === 'undefined' ? 'dev' : BUILD

/** An island that somebody has open just now. */
export interface Isle {
  id: string
  name: string
  people: number
  day: number
  /** The window it goes on in. */
  peer: string
}
export const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class Door {
  private lobby: Lobby | null = null
  private readonly found: Promise<Lobby | null>
  private id = ''
  private w: World | null = null
  private me: Player | null = null
  private wanted = false
  private opening = false
  private said = ''
  private due = 0
  /** Whether it is known by now if anyone can be met here at all. */
  known = false
  /** Why the last way over came to nothing, if that is known. */
  why: Visit['why'] = null
  /** One's own island, as long as others can come to it. */
  hearth: Hearth | null = null

  constructor() {
    this.found = findLobby().then((l) => {
      this.lobby = l
      this.known = true
      return l
    })
  }
  /** Whether there is a place where others can be met. */
  get public() {
    return !!this.lobby
  }
  /** All islands that are open just now, the liveliest first. */
  isles(): Isle[] {
    const out = new Map<string, Isle>()
    for (const p of this.lobby?.peers() ?? []) {
      const c = p.card as LobbyCard
      const id = word(c.i, 40)
      if (p.mine || c.g !== 'open' || c.v !== build || !/^[a-z0-9]+$/.test(id)) continue
      out.set(id, { id, name: word(c.n, 12) || '누군가', people: Math.max(1, Math.round(num(c.c, 1))), day: Math.max(1, Math.round(num(c.d, 1))), peer: p.id })
    }
    return [...out.values()].sort((a, b) => b.people - a.people || a.name.localeCompare(b.name))
  }

  // ------------------------------------------------------------------- having guests

  /** Lets others in from now on. */
  open(w: World, me: Player, id: string) {
    Object.assign(this, { w, me, id, wanted: true })
    void this.unlock()
  }
  private async unlock() {
    if (this.opening || this.hearth) return
    this.opening = true
    const lobby = await this.found
    const link = this.wanted ? await lobby?.join(roomOf(this.id)).catch(() => null) : null
    this.opening = false
    if (!link) return
    if (!this.wanted) return link.leave()
    this.hearth = new Hearth(this.w!, this.me!, link, build)
    this.tell()
  }
  /** Everybody has to go home, and nobody else comes in. */
  shut() {
    this.wanted = false
    this.hearth?.close()
    this.hearth = null
    this.tell()
  }
  /** Looks after the door every now and then. */
  tick(dt: number) {
    if ((this.due -= dt) > 0) return
    this.due = 1.5
    if (this.hearth?.over) {
      this.hearth.close()
      this.hearth = null
    }
    if (this.wanted && !this.hearth) void this.unlock()
    this.tell()
  }
  /** What everybody can read who has the game open: whose island this is, and how many are there. */
  private tell() {
    const h = this.hearth
    const card = h ? { g: 'open', v: build, i: this.id, n: this.me!.name, c: h.people.length, d: this.w!.day + 1 } : { g: null, v: null, i: null, n: null, c: null, d: null }
    const s = JSON.stringify(card)
    if (s === this.said) return
    this.said = s
    this.lobby?.show(card)
  }

  // ----------------------------------------------------------------------- going there

  /** Waits for something, up to so many seconds or until one has had enough. */
  private async until(ok: () => boolean, sec: number, enough: () => boolean) {
    const end = performance.now() + sec * 1000
    while (!ok()) {
      if (enough() || performance.now() > end) return false
      await pause(60)
    }
    return true
  }
  /** Goes over to somebody else's island. `null` if it cannot be reached. */
  async visit(id: string, who: { soul: string; name: string; look: Look }, show: (part: number) => void, enough: () => boolean, sec = 40): Promise<Visit | null> {
    const lobby = await Promise.race([this.found, this.until(() => false, sec, enough).then(() => null)])
    // Whose window it is one learns where everybody meets. Whoever else claims it in there is not believed.
    let isle: Isle | undefined
    if (!lobby || !(await this.until(() => !!(isle = this.isles().find((q) => q.id === id)), sec, enough))) return null
    const link = await lobby.join(roomOf(id)).catch(() => null)
    if (!link) return null
    const v = new Visit(link, isle!.peer, build, who)
    let was = performance.now()
    // Goes on while the island is being drawn, until the game itself takes over.
    const beat = setInterval(() => {
      const now = performance.now()
      if (v.state === 'in' || v.state === 'gone') return clearInterval(beat)
      v.breathe(Math.min(0.25, (now - was) / 1000))
      was = now
      show(v.part)
    }, 50)
    await this.until(() => v.part >= 1 || v.state === 'gone', 60, enough)
    if (v.part >= 1 && (await v.unpack().catch(() => false))) return v
    clearInterval(beat)
    this.why = v.why
    v.leave()
    return null
  }
}

/** Something that ticks also while nobody looks at the page. */
export function pulse(ms: number, f: () => void) {
  let last = 0
  const go = () => {
    // Whichever of the two is awake.
    const now = performance.now()
    if (now - last < ms * 0.6) return
    last = now
    f()
  }
  setInterval(go, ms)
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = go
    w.onerror = (e) => e.preventDefault()
  } catch {
    // Then it only ticks once a second.
  }
}
