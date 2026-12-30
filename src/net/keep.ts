// Looking after the island for all. Whoever comes first takes it off the shelf, lets the days pass that have gone by
// since, and keeps it going for everybody who comes after. When they leave they put it back, and the next one goes on.

import { shoreOf } from '../sim/abroad.ts'
import { titleOf } from '../sim/data.ts'
import { lapse } from '../sim/lapse.ts'
import { washedUp } from '../sim/company.ts'
import { DAY_SECONDS, World, type Look, type Player } from '../sim/world.ts'
import { plain, slim, squeeze, unfold } from './pack.ts'
import { flatLook } from './wire.ts'
import { Folder, HELD, ShelfError, type Kept, type Shelf, type Trouble } from './shelf.ts'

type Saved = ReturnType<World['save']>
export const ISLE = '모두의 섬'
/** Everybody's island is the same one, so it needs no other name than this. */
export const ALL = 'all'
/** Milliseconds after which the key is taken anew, and after which the island is put back for safety. */
const RENEW = 6000
const SAVE = 15_000
/** Before its time is quite up nothing is written any more. */
const SAFE = 3000
/** Milliseconds this window may sleep without anything having happened there. */
const NAP = 90_000

/** Where nobody is, time passes slowly: a few hours are some days, a night is a week and a half, a year a month and a bit. */
export function idle(sec: number): number {
  const d = Math.max(0, sec) / DAY_SECONDS
  const slow = d <= 2 ? d : 2 + 4 * Math.log(1 + (d - 2) / 4)
  return Math.min(44, slow) * DAY_SECONDS
}
/** Everyone is woken there in the morning, if a night has gone by at all. */
const MORNING = 7.6 / 24

const pack = (d: Saved) => squeeze(JSON.stringify({ ...slim(d), days: d.days }))
const unpack = async (s: string) => JSON.parse(await unfold(s)) as Saved

export interface Who {
  /** What one is known by on that island. */
  id: string
  name: string
  look: Look
}
/** What a window that kept it a moment ago still knows of it. */
export interface Mine {
  island: Saved
  turn: number
}

export class Keep {
  /** Somebody else has it now, this window has slept for long, or the shelf cannot be reached any more. */
  lost: 'taken' | 'slept' | 'cut' | null = null
  /** Why it could not be put back the last time. */
  trouble: Trouble | null = null
  readonly w: World
  readonly turn: number
  private readonly shelf: Shelf
  private readonly folder: Folder
  private readonly holder: string
  /** The clock on the wall, because no other one goes on while the whole machine sleeps. */
  private readonly clock: () => number
  /** Moment until which the key is certainly one's own. */
  private until: number
  private renewed: number
  private put = 0
  private seen: number
  /** The longest this window has not been awake, and since when the shelf is out of reach. */
  private gap = 0
  private since = 0
  private work: Promise<unknown> = Promise.resolve()
  private busy = 0
  private left = false

  constructor(shelf: Shelf, folder: Folder, w: World, holder: string, turn: number, until: number, clock: () => number) {
    this.shelf = shelf
    this.folder = folder
    this.w = w
    this.holder = holder
    this.turn = turn
    this.until = until
    this.clock = clock
    this.seen = this.renewed = this.put = clock()
  }
  /** To be called often, whatever else goes on. */
  tick() {
    if (this.lost || this.left) return
    const now = this.clock()
    const gap = Math.abs(now - this.seen)
    this.seen = now
    this.gap = Math.max(this.gap, gap)
    if (this.busy) return
    // The key may have been in other hands since.
    if (now > this.until || gap > HELD) this.ask()
    else if (now - this.renewed > RENEW) this.renew()
    else if (now - this.put > SAVE) void this.save()
  }
  /** This window has not been awake, or has not reached the shelf for a while: is it still the one that looks after the island? */
  private ask() {
    if (!this.since) this.since = this.clock()
    this.next(async () => {
      const from = this.clock()
      if (!(await this.shelf.hold(this.holder))) return void (this.lost = 'taken')
      const k = await this.shelf.look()
      if (k && k.turn !== this.turn) return void (this.lost = 'taken')
      this.until = from + HELD - SAFE
      this.renewed = from
      this.since = 0
      if (this.gap > NAP) this.lost = 'slept'
      this.gap = 0
    }).catch(() => {
      if (this.clock() - this.since > HELD) this.lost = 'cut'
    })
  }
  /** One thing after the other: what is asked for later must not be there earlier. */
  private next<T>(f: () => Promise<T>): Promise<T> {
    this.busy++
    const p = this.work.then(f, f)
    this.work = p.then(() => this.busy--, () => this.busy--)
    return p
  }
  private renew() {
    this.renewed = this.clock()
    this.next(async () => {
      const from = this.clock()
      if (await this.shelf.hold(this.holder)) this.until = from + HELD - SAFE
      else this.lost = 'taken'
    }).catch(() => {})
  }
  /** Puts it back on the shelf as it is now, and goes on with it. */
  save(): Promise<boolean> {
    if (this.lost || this.left) return Promise.resolve(false)
    this.put = this.clock()
    // As it is at this moment, not once it is its turn.
    const d = this.w.save()
    const head = this.head()
    return this.next(async () => {
      if (this.lost || this.clock() > this.until) return false
      const pictures = await this.folder.put(d.pictures)
      const s = await pack({ ...d, pictures })
      if (this.lost || this.clock() > this.until) return false
      await this.shelf.put({ ...head, s })
      this.folder.lies(pictures)
      this.trouble = null
      return true
    }).catch((e: unknown) => {
      this.trouble = e instanceof ShelfError ? e.why : 'reach'
      return false
    })
  }
  private head(): Omit<Kept, 's'> {
    const { w } = this
    const here = w.players.filter((p) => !p.mind)
    return {
      turn: this.turn, at: this.clock(), day: w.days, last: here.map((p) => p.name).slice(0, 8),
      folk: [...here, ...[...w.away].sort((a, b) => (b.left ?? 0) - (a.left ?? 0))].slice(0, 120).map((p) => [p.id, p.name, titleOf(p.skills), Math.round((p.left ?? w.days) * 100) / 100, flatLook(p.look)]),
    }
  }
  /** Puts it back for good and leaves the key to whoever comes next. */
  async leave(): Promise<boolean> {
    if (this.left) return true
    for (const p of this.w.players) if (!p.mind) p.left = this.w.days
    const ok = await this.save()
    this.left = true
    if (ok) await this.next(() => this.shelf.drop(this.holder)).catch(() => {})
    return ok
  }
  /** The window is being closed and nothing can be waited for: maybe it still gets there. */
  part() {
    if (this.left || this.lost || this.clock() > this.until) return
    const s = plain(JSON.stringify(this.now()))
    if (s.length < 220_000) this.shelf.put({ ...this.head(), s }).catch(() => {})
    this.shelf.drop(this.holder).catch(() => {})
  }
  /** As it is at this moment, without the drawings that lie on the shelf. */
  private now(): Saved {
    const d = this.w.save()
    return { ...d, pictures: this.folder.short(d.pictures) }
  }
  /** What this window needs to go on with it after having been loaded anew. */
  mine(): Mine {
    return { island: this.now(), turn: this.turn }
  }
}

export type Woken = { w: World; me: Player; keep: Keep; fresh: boolean; days: number }
/**
 * Takes the island off the shelf and wakes it. `null`: somebody else has it just now.
 * Nothing is ever put there before it is certain what lay there.
 */
export async function wake(shelf: Shelf, holder: string, who: Who, mine: Mine | null = null, clock = () => Date.now()): Promise<Woken | null> {
  const from = clock()
  if (!(await shelf.hold(holder))) return null
  const folder = new Folder(shelf.papers)
  const whole = async (d: Saved): Promise<Saved> => ({ ...d, pictures: await folder.open(d.pictures ?? []) })
  try {
    const k = await shelf.look()
    let d: Saved | null = null
    let turn = 1
    let sec = 0
    if (k) {
      turn = k.turn + 1
      sec = Math.max(0, clock() - k.at) / 1000
      // Nobody has had it since: this window knows it best.
      const same = !!mine && mine.turn === k.turn && mine.island.days >= k.day
      d = same ? mine.island : await unpack(k.s).catch(() => null)
      if (d && !same) await shelf.behind(k).catch(() => {})
    }
    let w: World | null = d && open(await whole(d), who.id)
    if (k && !w) {
      // What lies on top cannot be read any more. The one before it is better than none.
      for (const o of await shelf.older()) {
        const q = await unpack(o.s).catch(() => null)
        if (q && (w = open(await whole(q), who.id))) break
      }
      if (!w) throw new ShelfError('odd', 'cannot be read')
    }
    w ??= anew()
    for (const p of [...w.away, ...w.players]) if (!p.mind) p.left ??= w.days
    const was = w.days
    lapse(w, idle(sec))
    if (w.days - was > 1) w.days = Math.floor(w.days + 1 - MORNING) + MORNING
    const { me, fresh } = settle(w, who)
    const keep = new Keep(shelf, folder, w, holder, turn, from + HELD - SAFE, clock)
    if (!(await keep.save()) && keep.trouble) throw new ShelfError(keep.trouble)
    if (keep.lost) return null
    return { w, me, keep, fresh, days: w.days - was }
  } catch (e) {
    await shelf.drop(holder).catch(() => {})
    throw e
  }
}
function open(d: Saved, id: string): World | null {
  try {
    return d.v === 1 && Array.isArray(d.players) ? World.load(d, id) : null
  } catch {
    return null
  }
}
/** The very first who ever comes there. */
function anew(): World {
  const w = new World(7)
  w.days = 7.4 / 24
  return w
}
/** The one who wakes it, where they were when they left. */
function settle(w: World, who: Who): { me: Player; fresh: boolean } {
  let me = w.players.find((p) => p.id === who.id)
  const fresh = !me
  if (me) {
    Object.assign(me, { name: who.name || me.name, look: who.look })
    if (w.blocked(me.x, me.z) || (me.aboard === null && !w.stands(me.x, me.z))) [me.x, me.z] = shoreOf(w, me.x, me.z)
  } else {
    me = w.addPlayer(who.id, who.name, who.look)
    washedUp(w, me)
  }
  w.names[me.id] = me.name
  me.y = w.groundY(me.x, me.z)
  w.arriveAt(me.x, me.z)
  me.safe = 5
  return { me, fresh }
}
