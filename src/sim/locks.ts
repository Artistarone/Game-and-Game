// Whose things are whose among those who play. What stands open is there for everybody. Whoever minds puts a lock
// on it, and whoever cannot leave a lock alone needs a bent piece of metal, a quiet hand and nobody looking.

import { PIECES, item, statsOf, type Stack } from './data.ts'
import { crime, noticed, watchers } from './law.ts'
import { clamp } from './rng.ts'
import { worth } from './trade.ts'
import { josa, type Player, type Struct, type World } from './world.ts'

/** Seconds one try takes. */
export const TRY = 2.5
/** Seconds for which a lock that has been picked stays open. */
const AJAR = 40
export const LOCKABLE = ['chest'] as const

/** Everybody who plays here, also those who are away just now. */
export const known = (w: World, id: string): Player | undefined => w.players.find((p) => p.id === id) ?? w.away.find((p) => p.id === id)
export const nameFor = (w: World, id: string): string => known(w, id)?.name ?? w.names[id] ?? '누군가'
/** Whether this person put it up. What older islands do not know belongs to whom the island belongs to. */
export const mine = (p: Player, s: Struct) => (s.by ?? 'me') === p.id
/** Whose it is, if what is in there is not simply to be taken: somebody else's lock, or somebody else's stall. */
export const whose = (s: Struct, p: Player): string | undefined => {
  if (s.own) return s.own
  if (s.lock && s.lock.by !== p.id) return s.lock.by
  return s.piece === 'stall' && !mine(p, s) ? (s.by ?? 'me') : undefined
}
/** Whether this one is shut for them. */
export const shut = (w: World, p: Player, s: Struct) => !!s.lock && s.lock.by !== p.id && !(p.pried?.id === s.id && w.now < p.pried.until)

/** Houses people have put up: every patch of floor with a roof over some of it, and who has laid most of it. */
export function homes(w: World): { by: string; x: number; z: number }[] {
  const todo = new Map<string, Struct>()
  for (const s of w.structs.values()) if (s.piece === 'floor' && !s.own && s.by) todo.set(`${s.tx},${s.tz}`, s)
  const out: { by: string; x: number; z: number }[] = []
  for (const [key, first] of todo) {
    todo.delete(key)
    const patch = [first]
    for (const s of patch) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${s.tx + a},${s.tz + b}`
      const q = todo.get(k)
      if (q && todo.delete(k)) patch.push(q)
    }
    if (!patch.some((s) => w.roofs.has(`${s.tx},${s.tz}`))) continue
    const n = new Map<string, number>()
    for (const s of patch) n.set(s.by!, (n.get(s.by!) ?? 0) + 1)
    const mid = (f: (s: Struct) => number) => patch.reduce((v, s) => v + f(s), 0) / patch.length
    out.push({ by: [...n].sort((a, b) => b[1] - a[1])[0][0], x: mid((s) => s.x), z: mid((s) => s.z) })
  }
  return out
}

/** How long a lock holds out, about 1 to 4. */
export const holds = (s: Pick<Stack, 'id' | 'make'>) => statsOf(s).hold ?? 1
/** How likely one try is to work. */
export const odds = (w: World, p: Player, s: Struct) => clamp(0.62 + p.skills.sneak / 115 - holds(s.lock!.with) * 0.2 - (w.night || p.act.k === 'sit' ? 0 : 0.04), 0.03, 0.96)

/** Puts the first lock out of the bag on a chest. */
export function fasten(w: World, p: Player, s: Struct): string | null {
  if (!(LOCKABLE as readonly string[]).includes(s.piece) || s.own) return '여기에는 채울 수 없습니다'
  if (s.lock) return '이미 잠겨 있습니다'
  if (!mine(p, s)) return `${nameFor(w, s.by ?? 'me')}의 상자입니다`
  const i = p.bag.findIndex((q) => q?.id === 'lock')
  if (i < 0) return '자물쇠가 없습니다. 쇠붙이로 만들 수 있습니다'
  s.lock = { by: p.id, with: { ...p.bag[i]!, n: 1 } }
  p.bag[i] = null
  w.changes?.structs.add(s.id)
  w.emit({ t: 'lock', by: p.id, id: s.id, x: s.x, z: s.z, k: 'on' })
  return null
}
/** Takes one's own lock off again. */
export function loosen(w: World, p: Player, s: Struct): string | null {
  if (!s.lock || s.lock.by !== p.id) return null
  const { with: q } = s.lock
  s.lock = undefined
  w.give(p, q, true)
  w.changes?.structs.add(s.id)
  w.emit({ t: 'lock', by: p.id, id: s.id, x: s.x, z: s.z, k: 'off' })
  return null
}

/** Has walked up to a lock that is not one's own. */
export function tackle(w: World, p: Player, s: Struct) {
  if (!shut(w, p, s)) return w.emit({ t: 'open', by: p.id, id: s.id })
  if (!w.count(p, 'wire')) {
    w.emit({ t: 'lock', by: p.id, id: s.id, x: s.x, z: s.z, k: 'shut' })
    return w.say(p, `${nameFor(w, s.lock!.by)}의 자물쇠가 채워져 있습니다. 곁쇠가 있으면 따 볼 수 있습니다`)
  }
  p.dir = Math.atan2(s.x - p.x, s.z - p.z)
  p.act = { k: 'toil', what: 'pick', t: 0, len: TRY, id: s.id }
}
/** The hands have been at a lock for a while. */
export function pried(w: World, p: Player, s: Struct) {
  if (!s.lock || s.lock.by === p.id || !w.count(p, 'wire') || Math.hypot(s.x - p.x, s.z - p.z) > 4) return
  const at = { by: p.id, id: s.id, x: s.x, z: s.z }
  const eyes = watchers(w, p).filter((q) => q.band === 'settler')
  if (w.rng() < odds(w, p, s)) {
    w.gain(p, 'sneak', 2)
    p.pried = { id: s.id, until: w.now + AJAR }
    w.emit({ t: 'lock', ...at, k: 'open' })
    w.emit({ t: 'open', by: p.id, id: s.id })
    ledger(w, p, s, whose(s, p), null, eyes.length > 0)
    return
  }
  w.gain(p, 'sneak', 1)
  const snapped = w.rng() < 0.4
  if (snapped) w.take(p, 'wire', 1)
  w.emit({ t: 'lock', ...at, k: snapped ? 'snap' : 'slip' })
  // It clicks, and somebody may turn round.
  if (eyes.length && w.rng() < 0.6 - p.skills.sneak / 220) crime(w, p, 'theft', null, 2)
  else if (!snapped || w.count(p, 'wire')) p.act = { k: 'toil', what: 'pick', t: 0, len: TRY, id: s.id }
}

/** Has taken something out that belongs to somebody else who plays. */
export function robbed(w: World, p: Player, s: Struct, q: Stack) {
  w.gain(p, 'sneak', 0.8)
  const bounty = p.deeds.bounty
  noticed(w, p, worth(q) * q.n)
  ledger(w, p, s, whose(s, p), q, p.deeds.bounty > bounty)
}
/** Has reaped what somebody else sowed. Among friends that is help, so it is only told. */
export function helped(w: World, p: Player, s: Struct, q: Stack) {
  if (p.mind || s.own || mine(p, s)) return
  ledger(w, p, s, s.by ?? 'me', q, watchers(w, p).some((o) => o.band === 'settler'))
}
/** Whoever comes back to an open chest can see that somebody was at it. By whom only if they were seen. */
function ledger(w: World, p: Player, s: Struct, to: string | undefined, q: Stack | null, seen: boolean) {
  if (!to || to === p.id) return
  const at = known(w, to)
  // One's own eyes count, too.
  const sees = seen || (!!at && w.players.includes(at) && !at.dead && at.act.k !== 'sleep' && Math.hypot(at.x - p.x, at.z - p.z) < 16)
  const key = `rob${s.id}`
  const same = w.tales.find((t) => t.key === key && Math.floor(t.day) === w.day)
  const gone = [...(same?.gone ?? [])]
  if (q) {
    const had = gone.find(([n]) => n === item(q.id).name)
    if (had) had[1] += q.n
    else gone.push([item(q.id).name, q.n])
  }
  const who = sees || same?.who ? (same?.who ?? p.name) : null
  const what = gone.slice(0, 3).map(([n, k]) => (k > 1 ? `${n} ${k}개` : n)).join(', ') + (gone.length > 3 ? ' 따위' : '')
  const thing = PIECES[s.piece].name
  const by = who ? `${who}${josa(who, '이', '가')}` : '누군가'
  const text = gone.length ? `${by} 당신의 ${thing}에서 ${what}${josa(what, '을', '를')} 가져갔습니다.` : `${by} 당신의 ${thing} 자물쇠를 땄습니다.`
  w.tell(text, { of: to, key, gone, who: who ?? undefined })
}
