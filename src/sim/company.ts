// What two people who play can have to do with each other: goods that change hands and a test of strength,
// for which it always takes both. And what is made of it when one of them simply strikes the other.

import type { Stack } from './data.ts'
import type { Body } from './fight.ts'
import { crime, duel, master, stir } from './law.ts'
import { lift, room, type Lot } from './trade.ts'
import { josa, type Player, type World } from './world.ts'

export type Plea = 'swap' | 'duel'
/** What another one has asked of somebody, and how long they wait for an answer. */
export interface Asked {
  by: string
  what: Plea
  until: number
}
/** Goods laid out between two people, as one of them sees it. */
export interface Swap {
  with: string
  /** Out of which places in the bag one has laid out how many, and what that is. */
  lay: Lot[]
  mine: Stack[]
  /** Content with what lies there. */
  ok: boolean
  theirs: Stack[]
  agreed: boolean
}
/** Who struck first, and until when that is remembered. */
export interface Wrong {
  by: string
  until: number
}

/** Metres at which one can still hand something over, and at which it is given up. */
const REACH = 6
const APART = 8
/** Metres after which nobody can say any more who is the better one. */
const FLED = 45
const far = (a: Player, b: Player) => Math.hypot(a.x - b.x, a.z - b.z)
/** Somebody else who plays. */
/** Somebody has come here for the first time. */
export function washedUp(w: World, p: Player) {
  w.tell(`${p.name}${josa(p.name, '이', '가')} 낯선 해변에 떠밀려 왔다.`)
}
export const mate = (w: World, id: string | null | undefined): Player | undefined => (id ? w.players.find((q) => q.id === id && !q.mind) : undefined)

/** Asks another one for something. Where both ask for the same it is agreed. Says why it cannot be. */
export function plead(w: World, p: Player, who: string, what: Plea): string | null {
  const q = mate(w, who)
  if (!q || q === p || p.dead || q.dead || far(p, q) > REACH) return '너무 멀리 있습니다'
  if (p.asked?.by === q.id && p.asked.what === what) return reply(w, p, true)
  if (p.duel || q.duel || q.swap || q.act.k === 'sleep') return `${q.name}${josa(q.name, '은', '는')} 지금 바쁩니다`
  if (p.heat > 0 && what === 'swap') return '싸우는 중에는 할 수 없습니다'
  q.asked = { by: p.id, what, until: w.now + 25 }
  w.emit({ t: 'pact', a: p.id, b: q.id, what, st: 'asked' })
  return null
}
/** Answers what one has been asked. */
export function reply(w: World, p: Player, yes: boolean): string | null {
  const a = p.asked
  const q = mate(w, a?.by)
  p.asked = null
  if (!a || !q) return null
  if (!yes) {
    w.emit({ t: 'pact', a: q.id, b: p.id, what: a.what, st: 'refused' })
    return null
  }
  if (p.dead || q.dead || far(p, q) > REACH * 1.6) return '너무 멀리 있습니다'
  for (const o of [p, q]) {
    if (o.swap) endSwap(w, o)
    if (o.asked?.by === p.id || o.asked?.by === q.id) o.asked = null
    w.halt(o)
  }
  if (a.what === 'duel') duel(w, q, p)
  else {
    const open = (o: Player): Swap => ({ with: o.id, lay: [], mine: [], ok: false, theirs: [], agreed: false })
    p.swap = open(q)
    q.swap = open(p)
    w.emit({ t: 'pact', a: q.id, b: p.id, what: 'swap', st: 'open' })
  }
  return null
}

/** Both see the same table from their own side. */
function level(p: Player, q: Player) {
  Object.assign(p.swap!, { theirs: q.swap!.mine, agreed: q.swap!.ok })
  Object.assign(q.swap!, { theirs: p.swap!.mine, agreed: p.swap!.ok })
}
const across = (w: World, p: Player) => {
  const q = mate(w, p.swap?.with)
  return q?.swap?.with === p.id ? q : undefined
}
/** Lays things on the table. Whoever has already agreed is asked again. */
export function layOut(w: World, p: Player, lots: Lot[]) {
  const q = across(w, p)
  if (!q) return
  const lay = lots.filter(([i, n], k) => (p.bag[i]?.n ?? 0) >= n && lots.findIndex((l) => l[0] === i) === k)
  Object.assign(p.swap!, { lay, mine: lay.map(([i, n]) => ({ ...p.bag[i]!, n })), ok: false })
  q.swap!.ok = false
  level(p, q)
}
const same = (a: Stack, b: Stack | null) => !!b && b.n >= a.n && b.id === a.id && JSON.stringify(b.make) === JSON.stringify(a.make)
/** Agrees to what lies there, or takes that back. Once both do it changes hands. Says why it cannot. */
export function seal(w: World, p: Player, yes: boolean): string | null {
  const q = across(w, p)
  if (!q) return null
  p.swap!.ok = yes
  level(p, q)
  if (!yes || !q.swap!.ok) return null
  const no = (why: string) => {
    p.swap!.ok = q.swap!.ok = false
    level(p, q)
    return why
  }
  for (const o of [p, q]) if (!o.swap!.lay.every(([i], k) => same(o.swap!.mine[k], o.bag[i]))) {
    layOut(w, o, [])
    return no(`${o.name}${josa(o.name, '이', '가')} 내놓은 것이 달라졌습니다`)
  }
  for (const [o, r] of [[p, q], [q, p]]) {
    const gone = o.swap!.lay.filter(([i, n]) => o.bag[i]!.n <= n).length
    if (!room(o.bag, gone, r.swap!.mine)) return no(`${o.name}의 가방에 자리가 없습니다`)
  }
  const [mine, theirs] = [p, q].map((o) => o.swap!.lay.map((l) => lift(o.bag, l)).filter((s): s is Stack => !!s))
  p.swap = q.swap = null
  for (const s of theirs) w.give(p, s)
  for (const s of mine) w.give(q, s)
  for (const o of [p, q]) w.gain(o, 'trade', 0.6)
  w.emit({ t: 'pact', a: p.id, b: q.id, what: 'swap', st: 'done' })
  return null
}
/** Takes everything back. */
export function endSwap(w: World, p: Player) {
  const q = across(w, p)
  if (!p.swap) return
  const who = p.swap.with
  p.swap = null
  if (q) q.swap = null
  w.emit({ t: 'pact', a: p.id, b: who, what: 'swap', st: 'off' })
}

export function tickCompany(w: World) {
  for (const p of w.players) {
    if (p.mind) continue
    if (p.asked && (w.now > p.asked.until || !mate(w, p.asked.by))) p.asked = null
    if (p.wronged && w.now > p.wronged.until) p.wronged = null
    if (p.swap) {
      const q = across(w, p)
      if (!q || p.dead || q.dead || p.heat > 0 || q.heat > 0 || far(p, q) > APART) endSwap(w, p)
    }
    if (p.duel) {
      const q = w.players.find((o) => o.id === p.duel)
      if (!q) p.duel = null
      else if (!q.mind && far(p, q) > FLED) {
        p.duel = q.duel = null
        w.emit({ t: 'pact', a: p.id, b: q.id, what: 'duel', st: 'off' })
      }
    }
  }
}

// ------------------------------------------------------------------------ blows

/** Whether one of the two has struck the other not long ago. */
export const atOdds = (a: Player, b: Player) => a.wronged?.by === b.id || b.wronged?.by === a.id
/** One who plays has been struck by another. Who began it is remembered, and in the village those who saw it care. */
export function assailed(w: World, p: Player, by: Body) {
  const q = master(w, by)
  if (!q || q === p || q.mind || q.duel === p.id) return
  // Whoever only strikes back is in the right.
  if (q.wronged?.by === p.id) return void (q.wronged.until = w.now + 60)
  const first = p.wronged?.by !== q.id
  p.wronged = { by: q.id, until: w.now + 60 }
  // Nobody minds what happens to somebody who is wanted.
  if (first && p.deeds.bounty < 40) crime(w, q, 'assault', p)
}
/** One who plays has been struck down by another. */
export function slew(w: World, p: Player, by: Body | null) {
  const q = master(w, by)
  if (!q || q === p || q.mind) return
  const [him, his] = [`${p.name}${josa(p.name, '을', '를')}`, `${p.name}${josa(p.name, '이', '가')}`]
  const he = `${q.name}${josa(q.name, '이', '가')}`
  if (p.deeds.bounty >= 40) {
    // What the village has put on a head goes to whoever brings it down.
    const n = Math.round(Math.min(60, p.deeds.bounty * 0.4))
    p.deeds.bounty = Math.floor(p.deeds.bounty * 0.4)
    w.give(q, { id: 'coin', n })
    stir(q, { karma: 3, fame: 4 })
    w.tell(`${he} 쫓기던 ${him} 쓰러뜨리고 조개돈 ${n}닢을 받았다.`)
  } else if (q.wronged?.by === p.id) w.tell(`${he} 먼저 덤빈 ${him} 쓰러뜨렸다.`)
  else {
    q.deeds.blood++
    if (!crime(w, q, 'murder', p)) w.tell(`${his} 쓰러진 채 발견됐다. 본 사람은 없다.`)
  }
}
