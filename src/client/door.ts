// The door between this island and those of others: who has theirs open just now, having guests, and going there.
// It also leads to the island that belongs to nobody and is there for all.

import { Hearth } from '../net/hearth.ts'
import { ALL, wake, type Mine, type Woken } from '../net/keep.ts'
import { findShelf, ShelfError, type Kept, type Shelf } from '../net/shelf.ts'
import { findLobby, type Lobby } from '../net/link.ts'
import { Visit } from '../net/visit.ts'
import { num, roomOf, word, type LobbyCard } from '../net/wire.ts'
import { josa, type Look, type Player, type World } from '../sim/world.ts'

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
/** The same letters somebody is known by to whoever has an island in hand. */
const clean = (s: string) => `v-${s.replace(/[^\w-]/g, '').slice(0, 40)}`
/** What is known of the island for all without being there. */
export interface Commons {
  /** What lay there when it was last looked at. */
  kept: Kept | null
  /** Whether one may look after it oneself. `null`: that will turn out. */
  may: boolean | null
  /** By what one is known there. */
  me: string
}
/** How one gets to the island for all: by waking it, or by joining whoever is there. */
export type Way = { k: 'keep'; woken: Woken } | { k: 'visit'; visit: Visit } | { k: 'no'; why: string }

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
  /** What is known of the island for all. `null`: there is none here, or nothing is known yet. */
  commons: Commons | null = null
  private readonly shelf: Promise<Shelf | null>
  private readonly soul: string
  /** The same person wants to go on in another window. */
  onHeir: (() => void) | null = null

  constructor(soul: string) {
    this.soul = soul
    this.found = findLobby().then((l) => {
      this.lobby = l
      this.known = true
      return l
    })
    this.shelf = findShelf()
    void this.look()
  }
  /** Whether somebody was on the island for all when that was last looked at. */
  private busy = false
  /** Looks what lies on the shelf, and once more when everybody has left. */
  watch() {
    const now = !!this.all() || this.waker() !== null
    if (this.busy && !now) void pause(1500).then(() => this.look())
    this.busy = now
  }
  /** Looks what lies on the shelf. */
  async look() {
    const shelf = await this.shelf
    if (!shelf) return
    try {
      const [kept, may, me] = await Promise.all([shelf.look(), shelf.papers.may(), this.self()])
      this.commons = { kept, may, me }
    } catch (e) {
      console.debug('shelf', e)
    }
  }
  private oneself: Promise<string> | null = null
  /** What one is known by to everybody else, on every device. */
  private self(): Promise<string> {
    return (this.oneself ??= this.ask())
  }
  private async ask(): Promise<string> {
    const { claude } = window as { claude?: { use?(name: string): Promise<unknown> } }
    if (claude?.use) {
      const user = await claude.use('user').catch(() => null) as { id?(): Promise<string | null> } | null
      const id = await user?.id?.().catch(() => null)
      if (id) return clean(id)
      const lobby = await this.found
      await this.until(() => !!lobby?.peers().some((p) => p.mine), 3, () => !lobby)
      const by = lobby?.peers().find((p) => p.mine)?.by
      if (by) return clean(by)
    }
    return clean(this.soul)
  }
  /** Whether there is a place where others can be met. */
  get public() {
    return !!this.lobby
  }
  /** All islands of others that are open just now, the liveliest first. */
  isles(): Isle[] {
    return this.opened().filter((i) => i.id !== ALL)
  }
  /** The island for all, if somebody is there. */
  all(): Isle | null {
    return this.opened().find((i) => i.id === ALL) ?? null
  }
  /** Who is about to wake the island for all, if somebody is. */
  waker(): string | null {
    const p = this.lobby?.peers().find((q) => !q.mine && q.card.g === 'way' && q.card.v === build && num(q.card.c) > 0)
    return p ? word(p.card.n, 12) || '누군가' : null
  }
  /** Whether somebody is there with another version of the game, so that one cannot join them. */
  private strange() {
    return !!this.lobby?.peers().some((p) => !p.mine && p.card.g === 'open' && p.card.i === ALL && p.card.v !== build)
  }
  private who(peer: string): string {
    const p = this.lobby?.peers().find((q) => q.id === peer)
    return p ? clean(p.by ?? word((p.card as LobbyCard).s, 40)) : ''
  }
  private opened(): Isle[] {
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
    this.opening = false
    if (!lobby || !this.wanted || this.hearth) return
    this.hearth = new Hearth(this.w!, this.me!, lobby.join(roomOf(this.id)), build)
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
    if (this.wanted && !this.hearth) void this.unlock()
    this.tell()
    if (this.onHeir && this.id === ALL && this.lobby?.peers().some((p) => !p.mine && p.card.g === 'heir' && this.who(p.id) === this.me!.id)) this.onHeir()
  }
  /** What everybody can read who has the game open: whose island this is, and how many are there. */
  private tell() {
    const h = this.hearth
    const card = h ? { g: 'open', v: build, i: this.id, n: this.me!.name, c: h.people.length, d: this.w!.day + 1, s: this.id === ALL ? this.me!.id.slice(2) : null } : { g: null, v: null, i: null, n: null, c: null, d: null, s: null }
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
  async visit(id: string, who: { name: string; look: Look }, show: (part: number) => void, enough: () => boolean, sec = 40): Promise<Visit | null> {
    const lobby = await Promise.race([this.found, this.until(() => false, sec, enough).then(() => null)])
    // Whose window it is one learns where everybody meets. Whoever else claims it in there is not believed.
    let isle: Isle | undefined
    if (!lobby || !(await this.until(() => !!(isle = this.opened().find((q) => q.id === id)), sec, enough))) return null
    const soul = (await this.self()).slice(2)
    const v = new Visit(lobby.join(roomOf(id)), isle!.peer, build, { ...who, soul })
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

  /** Goes to the island for all: joins whoever is there, and wakes it if nobody is. */
  async toAll(who: { name: string; look: Look }, mine: Mine | null, holder: string, show: (text: string, part: number) => void, enough: () => boolean): Promise<Way> {
    show('모두의 섬을 찾고 있습니다', 0)
    const shelf = await Promise.race([this.shelf, this.until(() => false, 25, enough).then(() => null)])
    let may = shelf ? await shelf.papers.may().catch(() => null) : false
    const id = await this.self()
    const from = performance.now()
    const waited = () => (performance.now() - from) / 1000
    /** When somebody was last there, or on the way there to wake it. */
    let near = from
    let odd = 0
    let heir = false
    const card = (g: 'way' | 'heir') => this.lobby?.show({ g, v: build, i: ALL, n: who.name, c: may === false ? 0 : 1, s: id.slice(2) })
    const off = () => this.lobby?.show({ g: null, v: null, i: null, n: null, c: null, s: null })
    const no = (why: string): Way => {
      off()
      return { k: 'no', why }
    }
    card('way')
    while (!enough() && waited() < 80) {
      const isle = this.all()
      const waker = this.waker()
      if (isle || waker !== null) near = performance.now()
      if (isle && this.who(isle.peer) === id) {
        // One is there oneself, in another window. That one gives way.
        if (!heir) card('heir')
        heir = true
        show('다른 창에서 이어받고 있습니다', 0)
      } else if (isle) {
        this.why = null
        const v = await this.visit(ALL, who, (part) => show('모두의 섬으로 건너가고 있습니다', part), enough, 15)
        if (v) {
          off()
          return { k: 'visit', visit: v }
        }
        if (this.why) return no('모두의 섬이 사람으로 가득합니다. 누가 떠나면 다시 들어갈 수 있습니다.')
      }
      if (shelf && may !== false) {
        try {
          const woken = await wake(shelf, holder, { ...who, id }, mine)
          if (woken) return { k: 'keep', woken }
          if (!isle && waited() > 2) show(this.strange() ? '그곳 사람들이 새 판으로 바꾸기를 기다립니다' : waker !== null ? `${waker}${josa(waker, '이', '가')} 섬을 깨우고 있습니다` : '섬이 손에서 손으로 넘어가고 있습니다', 0)
        } catch (e) {
          const why = e instanceof ShelfError ? e.why : 'reach'
          console.debug('commons', e)
          if (why === 'may') {
            may = false
            card(heir ? 'heir' : 'way')
          } else if (why === 'odd') return no('모두의 섬을 펼칠 수 없습니다. 이 창을 새로 고친 뒤 다시 들어가 보세요.')
          else if (why === 'room') return no('모두의 섬을 저장할 자리가 남아 있지 않습니다.')
          else if (++odd > 4) return no('모두의 섬이 있는 곳에 닿지 못했습니다. 잠시 뒤에 다시 들어가 보세요.')
        }
      } else if (waker !== null) show(`${waker}${josa(waker, '이', '가')} 섬을 깨우고 있습니다`, 0)
      else if (!isle && performance.now() - near > 7000) return no(this.strange() ? '모두의 섬에 있는 사람들이 이전 판을 켜 두었습니다. 그 창이 새로 고쳐지면 들어갈 수 있습니다.' : '지금은 모두의 섬에 아무도 없습니다. 섬을 깨울 수 있는 사람이 들어오면 건너갈 수 있습니다.')
      await pause(700)
    }
    return no(enough() ? '' : '모두의 섬에 닿지 못했습니다. 잠시 뒤에 다시 들어가 보세요.')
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
