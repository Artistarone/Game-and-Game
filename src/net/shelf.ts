// Where the island for all is kept while nobody is on it: a few sheets of paper that are still there tomorrow.
// Whoever looks after the island holds the key to the shelf, and only they put it back.

import { LETTERS } from '../sim/ink.ts'
import { isId, type Picture } from '../sim/pictures.ts'
import { num, word } from './wire.ts'

type Body = Record<string, unknown>
export interface Papers {
  /** What is written on a sheet. `null`: nothing, and that is certain. Fails if it cannot be known. */
  read(name: string): Promise<Body | null>
  write(name: string, what: Body): Promise<void>
  /** Takes a sheet for oneself for so many milliseconds, or holds on to it. False: somebody else has it. */
  take(name: string, who: string, ms: number): Promise<boolean>
  /** Whether this person may write here. `null`: it will turn out. */
  may(): Promise<boolean | null>
}
/** Why something with the shelf did not work: not allowed to, no room left, or it cannot be reached. */
export type Trouble = 'may' | 'room' | 'reach' | 'odd'
export class ShelfError extends Error {
  readonly why: Trouble
  constructor(why: Trouble, text = why as string) {
    super(text)
    this.why = why
  }
}

/** The island as it was put away. */
export interface Kept {
  /** How often it has gone from hand to hand. */
  turn: number
  /** When that was, by the clock on the wall. */
  at: number
  /** Which day it was there. */
  day: number
  /** Who was there at last. */
  last: string[]
  /** Everybody who lives there, with the day on which they were last seen and what they look like. */
  folk: [id: string, name: string, title: string, left: number, look: number[]][]
  /** The world itself, packed. */
  s: string
}
const FORM = 1
/** Letters that go on one sheet. It may hold 256 KiB. */
const ROOM = 230_000
/** How many older ones are left lying behind it. */
const OLD = 3
const NOW = 'isle/now'
const KEY = 'isle/key'
/** Milliseconds for which the key is taken at a time. */
export const HELD = 18_000

const line = (v: unknown, most: number, max: number) => (Array.isArray(v) ? v : []).slice(0, most).map((q) => word(q, max))
const kept = (d: Body, s: string): Kept => ({
  turn: Math.max(0, Math.floor(num(d.turn))), at: num(d.at), day: Math.max(0, num(d.day)), last: line(d.last, 8, 12),
  folk: (Array.isArray(d.folk) ? d.folk : []).filter(Array.isArray).slice(0, 120).map((q: unknown[]) => [word(q[0], 64), word(q[1], 12), word(q[2], 24), num(q[3]), (Array.isArray(q[4]) ? q[4] : []).slice(0, 8).map((n) => num(n))]), s,
})

export class Shelf {
  readonly papers: Papers
  private side = 0
  constructor(papers: Papers) {
    this.papers = papers
  }
  /** What lies there. `null`: nobody has ever put anything there. */
  async look(name = NOW): Promise<Kept | null> {
    for (let k = 0; ; k++) {
      const d = await this.papers.read(name)
      if (!d) return null
      if (d.f !== FORM) throw new ShelfError('odd', 'written by a later version')
      const n = Math.min(40, num(d.rows))
      if (!n) return kept(d, word(d.s, 300_000))
      const rows = await Promise.all(Array.from({ length: n }, (_, i) => this.papers.read(`isle/${word(d.side, 4)}${i}`)))
      if (rows.every((r) => r && r.mark === d.mark)) return kept(d, rows.map((r) => word(r!.s, 300_000)).join(''))
      // Somebody was just putting something else there.
      if (k > 3) throw new ShelfError('odd', 'sheets do not belong together')
      await new Promise((r) => setTimeout(r, 400))
    }
  }
  async put(k: Kept, name = NOW) {
    const head = { f: FORM, turn: k.turn, at: k.at, day: k.day, last: k.last, folk: k.folk }
    if (k.s.length <= ROOM) return this.papers.write(name, { ...head, s: k.s })
    // On the sheets that nobody is reading just now, and only then on the one that says which.
    this.side = 1 - this.side
    const side = `${'ab'[this.side]}-`
    const mark = `${k.turn}.${k.at}`
    const n = Math.ceil(k.s.length / ROOM)
    for (let i = 0; i < n; i++) await this.papers.write(`isle/${side}${i}`, { mark, s: k.s.slice(i * ROOM, (i + 1) * ROOM) })
    await this.papers.write(name, { ...head, rows: n, side, mark })
  }
  /** Lays a copy of what was there behind it. */
  async behind(k: Kept) {
    if (k.s.length <= ROOM) await this.put(k, `isle/old-${k.turn % OLD}`)
  }
  /** What lies behind, the latest first. */
  async older(): Promise<Kept[]> {
    const all = await Promise.all(Array.from({ length: OLD }, (_, i) => this.look(`isle/old-${i}`).catch(() => null)))
    return all.filter((k) => !!k).sort((a, b) => b.turn - a.turn)
  }
  hold = (who: string) => this.papers.take(KEY, who, HELD)
  /** Nobody can hand the key back, but it can be held for so short a time that the next one has it at once. */
  drop = (who: string) => this.papers.take(KEY, who, 1000)
}

// ------------------------------------------------- drawings

/** A drawing on its way to the shelf: on which sheet it lies, if not with the island itself. */
export type Filed = Picture & { at?: number }
const LEAVES = 8
const leaf = (i: number) => `isle/art-${i}`
/**
 * The island is put back every few seconds, but a drawing never changes. So they lie on sheets of their own, and those are
 * only written on when another one has come along.
 */
export class Folder {
  private readonly papers: Papers
  private readonly leaves = Array.from({ length: LEAVES }, () => new Map<string, string>())
  /** Those the island on the shelf speaks of. They stay there, even if nobody here has them any more. */
  private told = new Set<string>()
  constructor(papers: Papers) {
    this.papers = papers
  }
  /** Fetches those that lie elsewhere. What cannot be found there is gone for good. */
  async open(list: Filed[]): Promise<Picture[]> {
    const from = new Set(list.map((q) => q.at).filter((i): i is number => i !== undefined && i in this.leaves))
    await Promise.all([...from].map(async (i) => {
      const all = (await this.papers.read(leaf(i)))?.all
      if (typeof all === 'object' && all) for (const [id, s] of Object.entries(all)) if (isId(id)) this.leaves[i].set(id, word(s, LETTERS))
    }))
    this.told = new Set(list.map((q) => q.id))
    return list.flatMap(({ at, ...q }) => {
      const data = q.data || (at === undefined ? '' : this.leaves[at]?.get(q.id)) || ''
      return data ? [{ ...q, data }] : []
    })
  }
  /** The same list without what lies there already. */
  short(list: Picture[]): Filed[] {
    return list.map((q) => {
      const at = this.leaves.findIndex((l) => l.has(q.id))
      return at < 0 ? q : { ...q, data: '', at }
    })
  }
  /** Puts away what has come along since. Where that does not work a drawing stays with the island. */
  async put(list: Picture[]): Promise<Filed[]> {
    const here = new Set(list.map((q) => q.id))
    const touched = new Map<Map<string, string>, string[]>()
    for (const q of list) {
      if (!q.data || this.leaves.some((l) => l.has(q.id))) continue
      const l = this.leaves.find((l) => {
        let n = q.data.length + 40
        for (const [id, s] of l) if (here.has(id) || this.told.has(id)) n += s.length + 40
        return n <= ROOM
      })
      if (!l) continue
      l.set(q.id, q.data)
      touched.set(l, [...(touched.get(l) ?? []), q.id])
    }
    for (const [l, fresh] of touched) {
      for (const id of l.keys()) if (!here.has(id) && !this.told.has(id)) l.delete(id)
      await this.papers.write(leaf(this.leaves.indexOf(l)), { all: Object.fromEntries(l) }).catch(() => fresh.forEach((id) => l.delete(id)))
    }
    return this.short(list)
  }
  /** The island on the shelf now speaks of these. */
  lies(list: Filed[]) {
    this.told = new Set(list.map((q) => q.id))
  }
}

// ------------------------------------------------- where the game is shown as an artifact

interface Snap {
  exists: boolean
  data(): Body | undefined
  metadata: { fromCache: boolean }
}
interface Doc {
  get(): Promise<Snap>
  set(d: Body): Promise<void>
  acquire(o: { holder: string; ttlMs: number }): Promise<{ acquired: boolean }>
}
interface Db {
  doc(path: string): Doc
}
const TROUBLE: Record<string, Trouble> = { invalid_argument: 'may', quota_exceeded: 'room' }
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Does something over there, and once more if that was just a moment of weakness. */
async function over<T>(f: () => Promise<T>): Promise<T> {
  for (let k = 0; ; k++) {
    try {
      return await f()
    } catch (e) {
      const code = (e as { code?: string })?.code ?? ''
      if (k < 2 && (code === 'unavailable' || code === 'resource_exhausted')) await pause(400 + k * 900 + Math.random() * 500)
      else throw new ShelfError(TROUBLE[code] ?? 'reach', code)
    }
  }
}
export function overDb(db: Db, may: () => Promise<boolean | null>): Papers {
  return {
    async read(name) {
      for (let k = 0; k < 8; k++) {
        const s = await over(() => db.doc(name).get())
        // What this browser still knows from last time may be old. So may be that there was nothing.
        if (!s.metadata.fromCache) return s.exists ? s.data()! : null
        await pause(500)
      }
      throw new ShelfError('reach', 'only an old copy')
    },
    write: (name, what) => over(() => db.doc(name).set(what)),
    take: async (name, who, ms) => (await over(() => db.doc(name).acquire({ holder: who, ttlMs: ms }))).acquired,
    may,
  }
}

// ------------------------------------------------- in this browser alone

const HERE = 'gameandgame.all.'
/** Several windows of one browser share these sheets. */
export function overStorage(at: Storage = localStorage): Papers {
  const get = (name: string) => JSON.parse(at.getItem(HERE + name) ?? 'null') as Body | null
  const set = (name: string, d: Body) => {
    try {
      at.setItem(HERE + name, JSON.stringify(d))
    } catch {
      throw new ShelfError('room')
    }
  }
  return {
    read: async (name) => get(name),
    write: async (name, what) => set(name, what),
    async take(name, who, ms) {
      const d = get(name)
      if (d && d.who !== who && num(d.until) > Date.now()) return false
      set(name, { who, until: Date.now() + ms })
      return true
    },
    may: async () => true,
  }
}

// ------------------------------------------------- inside one program, for the tests

export class Desk {
  now = 1_000_000
  readonly sheets = new Map<string, string>()
  readonly keys = new Map<string, { who: string; until: number }>()
  /** What goes wrong just now. */
  trouble: Trouble | null = null
  writes = 0
  /** The same sheets as one person sees them. */
  as(may: boolean | null = true): Papers {
    const well = () => {
      if (this.trouble) throw new ShelfError(this.trouble)
    }
    return {
      read: async (name) => {
        well()
        return JSON.parse(this.sheets.get(name) ?? 'null') as Body | null
      },
      write: async (name, what) => {
        well()
        if (may === false) throw new ShelfError('may')
        const s = JSON.stringify(what)
        if (new TextEncoder().encode(s).length > 256 * 1024) throw new ShelfError('may', 'too large')
        this.sheets.set(name, s)
        this.writes++
      },
      take: async (name, who, ms) => {
        well()
        if (may === false) throw new ShelfError('may')
        const k = this.keys.get(name)
        if (k && k.who !== who && k.until > this.now) return false
        this.keys.set(name, { who, until: this.now + ms })
        return true
      },
      may: async () => may,
    }
  }
}

type Claude = { use?(name: string): Promise<unknown> }
/** Looks for the shelf, wherever this page is shown. `null`: here nothing can be kept for others. */
export async function findShelf(): Promise<Shelf | null> {
  const { claude } = window as { claude?: Claude }
  if (claude?.use) {
    const db = await claude.use('db').catch(() => null) as Db | null
    if (!db) return null
    return new Shelf(overDb(db, async () => {
      const user = await claude.use!('user').catch(() => null) as { can?(what: string): Promise<boolean | null> } | null
      return user?.can ? user.can('data.write').catch(() => null) : null
    }))
  }
  try {
    localStorage.getItem(HERE)
    return new Shelf(overStorage())
  } catch {
    return null
  }
}
