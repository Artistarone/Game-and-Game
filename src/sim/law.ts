// What one does to others, who sees it, and what comes of it.
// Nothing is forbidden. There are only people with eyes, and they remember.

import { NODES, nameOf, type ItemId, type Species } from './data.ts'
import { clamp, segDist, turn } from './rng.ts'
import { aura, bound, isPerson, maxHp, off, put, type Body } from './fight.ts'
import { LINES, type Mood } from './people.ts'
import { dearest, stow, worth } from './trade.ts'
import { robbed } from './locks.ts'
import { josa, type Pile, type Player, type Struct, type World } from './world.ts'

/** What clings to a name. */
export interface Deeds {
  /** Shells on one's head in the village. */
  bounty: number
  /** Villagers killed. */
  blood: number
  /** From -100, dreaded, to 100, loved. */
  karma: number
  fame: number
  /** What the raiders make of one, -100 to 100. */
  raid: number
  /** Day until which the raiders let one be. */
  truce: number
  /** Nights behind bars. */
  caught: number
  /** Day until which the red sail lets one pass. */
  sea: number
  /** Whether one has ever put a roof over one's head. */
  house: number
  /** Day until which the one with the sun need not see one again. */
  sun: number
}
export const DEEDS = (): Deeds => ({ bounty: 0, blood: 0, karma: 0, fame: 0, raid: 0, truce: 0, caught: 0, sea: 0, house: 0, sun: 0 })

/** What an islander thinks of a player, -100 to 100. */
export const feel = (q: Player, p: Player): number => q.mind?.feel[p.id] ?? 0
export function warm(w: World, q: Player, p: Player, by: number) {
  if (!q.mind || p.mind) return
  q.mind.feel[p.id] = clamp(feel(q, p) + by, -100, 100)
  if (Math.abs(by) >= 1.5) w.emit({ t: 'feel', who: q.id, by: p.id, n: by })
}
export function stir(p: Player, o: Partial<Deeds>) {
  const d = p.deeds
  d.karma = clamp(d.karma + (o.karma ?? 0), -100, 100)
  d.fame = clamp(d.fame + (o.fame ?? 0), 0, 100)
  d.raid = clamp(d.raid + (o.raid ?? 0), -100, 100)
}
export const moodOf = (n: number): string => (n <= -50 ? '원수' : n <= -15 ? '꺼리는 사이' : n < 8 ? '모르는 사이' : n < 20 ? '낯익은 사이' : n < 50 ? '친한 사이' : n < 80 ? '벗' : '한식구')
/** What a player is known as, apart from what they are good at. */
export function repute(p: Player): string {
  const { karma: k, fame: f, bounty: b, raid: r } = p.deeds
  if (b >= 100) return '쫓기는 자'
  if (k <= -60) return f >= 30 ? '악명 높은 자' : '피 묻은 손'
  if (r >= 40) return '약탈자 한패'
  if (k <= -25) return '손버릇 나쁜 자'
  if (k >= 60) return f >= 40 ? '섬의 등불' : '어진 사람'
  if (k >= 25) return f >= 20 ? '이름난 이웃' : '좋은 이웃'
  if (f >= 40) return '소문난 사람'
  return k <= -8 ? '수상한 사람' : k >= 8 ? '낯익은 사람' : '낯선 사람'
}
/** Whether the raiders leave someone alone. */
export function accord(w: World, p: Player): boolean {
  const o = p.mind ? (p.mind.with ? w.players.find((q) => q.id === p.mind!.with) : null) : p
  return !!o && !o.mind && (o.deeds.raid >= 20 || o.deeds.truce > w.days)
}
/** The player who answers for what a body does: themselves, their animals, those who walk with them. */
export function master(w: World, b: Body | null): Player | null {
  if (!b) return null
  if (!isPerson(b)) return b.owner ? (w.players.find((p) => p.id === b.owner && !p.mind) ?? null) : null
  if (!b.mind) return b
  return b.mind.with ? (w.players.find((p) => p.id === b.mind!.with) ?? null) : null
}

/** Says something, one voice at a time. */
export function speak(w: World, p: Player, mood: Mood, chance = 1) {
  const list = LINES[p.band][mood]
  const m = p.mind
  if (!m || !list || (m.hush > 0 && chance < 2) || w.rng() > chance) return
  m.hush = mood === 'idle' || mood === 'dusk' || mood === 'dawn' ? 14 : 5
  for (const q of w.players) if (q.mind && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 16) q.mind.hush = Math.max(q.mind.hush, 2.4)
  w.emit({ t: 'speak', who: p.id, text: list[Math.floor(w.rng() * list.length)] })
}

/** Says something nobody else would say. */
export function utter(w: World, p: Player, text: string, chance = 1): boolean {
  const m = p.mind
  if (!m || (m.hush > 0 && chance < 2) || w.rng() > chance) return false
  m.hush = 6
  for (const q of w.players) if (q.mind && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 16) q.mind.hush = Math.max(q.mind.hush, 2.4)
  w.emit({ t: 'speak', who: p.id, text })
  return true
}

// ---------------------------------------------------------------------- eyes

const lit = (w: World, p: Player) => {
  if (p.gear.hand?.id === 'torch') return true
  for (const s of w.propsNear(p.x, p.z, 6)) if (s.piece === 'campfire' || s.piece === 'lamp' || s.piece === 'moonlamp') return true
  return false
}
/** Whether a wall, a trunk or a rock stands between. */
export function screened(w: World, ax: number, az: number, bx: number, bz: number): boolean {
  if (w.walled(ax, az, bx, bz)) return true
  const r = Math.hypot(bx - ax, bz - az) / 2
  for (const n of w.nodesNear((ax + bx) / 2, (az + bz) / 2, r + 1)) {
    const s = NODES[n.kind].solid
    if (!s || n.gone || n.kind === 'crate') continue
    const [d, along] = segDist(n.x, n.z, ax, az, bx, bz)
    if (d < s * n.s && along > 0.05 && along < 0.95) return true
  }
  return false
}
/** Who can see this person right now. What is loud is noticed from behind too. */
export function watchers(w: World, p: Player, loud = false, r = 13): Player[] {
  if (aura(p, 'hidden') && !loud) return []
  const far = loud ? r * 1.4 : w.night && !lit(w, p) ? r * 0.55 : r
  return w.players.filter((q) => {
    if (q === p || !q.mind || q.dead || q.act.k === 'sleep' || bound(q) || (q.band === 'raider' && !accord(w, p))) return false
    const d = Math.hypot(p.x - q.x, p.z - q.z)
    if (d > far) return false
    if (!loud && d > 2.2 && Math.abs(turn(q.dir, Math.atan2(p.x - q.x, p.z - q.z))) > 1.45) return false
    return !screened(w, q.x, q.z, p.x, p.z)
  })
}

// ------------------------------------------------------------------ wrongs

export type Crime = 'theft' | 'assault' | 'murder' | 'felling' | 'daub'
const PRICE: Record<Crime, number> = { theft: 8, assault: 22, murder: 160, felling: 12, daub: 6 }
const GRUDGE: Record<Crime, number> = { theft: 9, assault: 12, murder: 40, felling: 7, daub: 3 }
/** Something has been done to the village. It only counts if somebody saw it. */
export function crime(w: World, p: Player, kind: Crime, victim: Player | null, value = 0, felt = false): boolean {
  const rough = kind === 'assault' || kind === 'murder'
  const seen = watchers(w, p, rough).filter((q) => q.band === 'settler' && q !== victim)
  if (victim?.mind && (felt || kind === 'assault')) seen.unshift(victim)
  stir(p, { karma: -{ theft: 3, assault: 5, murder: 22, felling: 2, daub: 1 }[kind], raid: { theft: 3, assault: 4, murder: 16, felling: 1, daub: 1 }[kind], fame: kind === 'murder' ? 3 : 0 })
  if (!seen.length) return false
  const n = Math.round(PRICE[kind] + value)
  p.deeds.bounty += n
  for (const q of w.players) if (q.band === 'settler' && q.mind) {
    warm(w, q, p, -GRUDGE[kind] * (q === victim ? 1.8 : seen.includes(q) ? 1 : 0.45))
    if (q.mind.with === p.id) q.mind.with = null
  }
  const first = seen.find((q) => q !== victim) ?? seen[0]
  first.mind!.hush = 0
  if (kind === 'daub') utter(w, first, '누구 마음대로 남의 벽에!', 2)
  else speak(w, first, kind === 'theft' ? 'thief' : 'help')
  w.emit({ t: 'crime', by: p.id, kind, n, all: Math.round(p.deeds.bounty), who: first.id })
  call(w, p, first.x, first.z, rough || p.deeds.bounty >= 100)
  if (kind === 'murder' && victim) w.tell(`${victim.name}${josa(victim.name, '이', '가')} ${p.name}의 손에 쓰러졌다. ${first.name}${josa(first.name, '이', '가')} 보았다.`)
  else if (kind === 'theft') w.tell(`${first.name}${josa(first.name, '이', '가')} ${p.name}${josa(p.name, '이', '가')} 남의 것에 손대는 것을 보았다.`)
  return true
}
/** The guards hear of it: with cause to strike they strike, otherwise they come to have a word. */
export function call(w: World, foe: Body, x: number, z: number, strike: boolean) {
  for (const g of w.players) {
    const m = g.mind
    if (!m || m.job !== 'guard' || g.dead || Math.hypot(g.x - x, g.z - z) > 46) continue
    if (g.act.k === 'sleep') {
      if (!strike) continue
      g.act = { k: 'idle' }
    }
    if (strike) {
      if (m.foe === null) m.foe = foe.id
      m.angry = 26
      m.hunt = null
    } else if (isPerson(foe)) m.hunt = foe.id
  }
}
/** A blow has fallen on someone from the village. */
export function struck(w: World, q: Player, by: Body) {
  const p = master(w, by)
  if (!p || p === q || p.duel === q.id || q.mind!.wrong > w.now) return
  q.mind!.wrong = w.now + 12
  // Whoever is wanted and fights back digs themselves in deeper.
  crime(w, p, 'assault', q)
}
/** Where there is no law, whoever has been wronged sees to it themselves. */
export function wronged(w: World, q: Player, by: Body) {
  const p = master(w, by)
  if (!p || p.duel === q.id || q.mind!.wrong > w.now) return
  q.mind!.wrong = w.now + 12
  warm(w, q, p, -18)
  // The caravan is one family.
  if (q.band === 'nomad') for (const o of w.players) if (o !== q && o.band === 'nomad') warm(w, o, p, -9)
  stir(p, { karma: q.band === 'nomad' ? -4 : -1 })
}
/** Somebody has fallen. */
export function slain(w: World, q: Player, by: Body | null) {
  const p = master(w, by)
  if (p && w.raid) w.raid.by[p.id] = (w.raid.by[p.id] ?? 0) + (q.band === 'raider' ? 1 : -1)
  if (q.band === 'settler') {
    if (p) {
      p.deeds.blood++
      if (!crime(w, p, 'murder', q)) w.tell(`${q.name}${josa(q.name, '이', '가')} 쓰러진 채 발견됐다. 본 사람은 없다.`)
    } else w.tell(`${q.name}${josa(q.name, '이', '가')} ${!by ? '쓰러졌다' : isPerson(by) ? `${by.name}에게 당했다` : '짐승에게 당했다'}.`)
  } else if (q.band === 'port' || q.band === 'nomad') {
    if (!p) return
    stir(p, { karma: q.band === 'nomad' ? -14 : -5, fame: q.mind!.job === 'boss' || q.mind!.job === 'fighter' ? 8 : 2 })
    for (const o of w.players) if (o.band === q.band && o.mind) warm(w, o, p, q.band === 'nomad' ? -30 : -6)
    w.tell(q.band === 'port' ? `까마귀 부두에서 ${q.name}${josa(q.name, '이', '가')} ${p.name}에게 쓰러졌다. 아무도 말리지 않았다.` : `${p.name}${josa(p.name, '이', '가')} 대상의 ${q.name}${josa(q.name, '을', '를')} 해쳤다. 노래가 끊겼다.`)
  } else if (q.band === 'pirate') {
    if (!p) return
    felled(w, p, 'raider')
    stir(p, { karma: 2, fame: q.mind!.job === 'captain' ? 10 : 2 })
    if (q.mind!.job === 'captain') w.tell(`${p.name}${josa(p.name, '이', '가')} 붉은 돛의 비연을 바다에 빠뜨렸다.`)
  } else if (p) {
    felled(w, p, 'raider')
    stir(p, { karma: 3, fame: q.mind!.job === 'chief' ? 12 : 2, raid: -14 })
    for (const s of w.players) if (s.band === 'settler' && s.mind) warm(w, s, p, q.mind!.job === 'chief' ? 8 : 1.6)
    w.tell(`${p.name}${josa(p.name, '이', '가')} 약탈자 ${q.name}${josa(q.name, '을', '를')} 쓰러뜨렸다.`)
  } else if (by && isPerson(by)) w.tell(`${by.name}${josa(by.name, '이', '가')} 약탈자 ${q.name}${josa(q.name, '을', '를')} 막아 냈다.`)
}
/** Counts towards what one has promised. */
export function felled(w: World, p: Player, what: Species | 'raider') {
  for (const q of w.players) {
    const a = q.mind?.ask
    if (a?.by === p.id && a.t === 'hunt' && a.sp === what && a.got < a.n) {
      a.got++
      w.emit({ t: 'task', by: p.id, who: q.id, got: a.got, n: a.n })
    }
  }
}

// ----------------------------------------------------------------- light fingers

const behind = (q: Player, p: Player) => Math.abs(turn(q.dir, Math.atan2(p.x - q.x, p.z - q.z))) > 1.7
/** How likely it is that nobody feels a thing, 0 to 1. */
export function deft(p: Player, q: Player, i: number): number {
  const s = q.bag[i]
  if (!s) return 0
  return clamp(0.34 + p.skills.sneak / 125 + (q.act.k === 'sleep' ? 0.42 : behind(q, p) ? 0.26 : 0) - (worth(s) * grab(p, s.id, s.n)) / 190, 0.05, 0.97)
}
/** As much as fits in a quick hand. */
const grab = (p: Player, id: ItemId, n: number) => Math.min(n, id === 'coin' ? 12 + Math.floor(p.skills.sneak / 2) : Math.max(1, Math.floor((2 + p.skills.sneak / 12) / Math.max(1, worth({ id }) / 6))))
/** Into somebody else's pocket. */
export function pinch(w: World, p: Player, q: Player, i: number): 'got' | 'felt' | null {
  const s = q.bag[i]
  if (!s || q.dead || (p.act.k !== 'idle' && p.act.k !== 'sit') || Math.hypot(q.x - p.x, q.z - p.z) > 3) return null
  // Even a quick hand takes a moment.
  p.act = { k: 'toil', what: 'pick', t: 0, len: 0.5 }
  p.dir = Math.atan2(q.x - p.x, q.z - p.z)
  const n = grab(p, s.id, s.n)
  const v = worth(s) * n
  const ok = w.rng() < deft(p, q, i)
  w.gain(p, 'sneak', ok ? 1.8 : 0.9)
  if (!ok) {
    if (q.act.k === 'sleep') q.act = { k: 'idle' }
    // They stand there and stare for a while before they go back to bed.
    q.mind!.wait = Math.max(q.mind!.wait, 5)
    q.dir = Math.atan2(p.x - q.x, p.z - q.z)
    if (q.band === 'raider') {
      betray(w, p, 30)
      speak(w, q, 'thief', 2)
    } else if (q.band !== 'settler') {
      wronged(w, q, p)
      speak(w, q, 'thief', 2)
      if (q.mind!.job !== 'sailor') Object.assign(q.mind!, { foe: p.id, angry: 16 })
    } else crime(w, p, 'theft', q, v * 0.5, true)
    return 'felt'
  }
  s.n -= n
  if (s.n <= 0) q.bag[i] = null
  w.give(p, { ...s, n })
  noticed(w, p, v)
  return 'got'
}
/** Out of a chest or a field that is not one's own. */
export function loot(w: World, p: Player, s: Struct, i: number) {
  const box = s.box!
  const st = box[i]
  if (!st) return
  const v = worth(st) * st.n
  if (s.own) {
    w.shift(p, i, box, 'out')
    return taken(w, p, s, v)
  }
  const had = { ...st }
  w.shift(p, i, box, 'out')
  const n = had.n - (box[i] === st ? st.n : 0)
  if (n > 0) robbed(w, p, s, { ...had, n })
}
export function taken(w: World, p: Player, s: { own?: string }, v: number) {
  if (s.own === 'raider') {
    if (watchers(w, p).some((q) => q.band === 'raider')) betray(w, p, 35)
    else w.gain(p, 'sneak', 0.6)
  } else if (s.own !== 'village') {
    w.gain(p, 'sneak', 0.8)
    const eye = watchers(w, p).find((q) => q.band === (s.own === 'port' ? 'port' : 'nomad') && w.rng() < 0.85 - p.skills.sneak / 170)
    if (!eye) return
    wronged(w, eye, p)
    speak(w, eye, 'thief', 2)
    Object.assign(eye.mind!, { foe: p.id, angry: 16 })
  } else {
    w.gain(p, 'sneak', 0.8)
    noticed(w, p, v)
  }
}
/** Whether anyone looked up at the wrong moment. */
export function noticed(w: World, p: Player, v: number) {
  const eyes = watchers(w, p).filter((q) => q.band === 'settler')
  if (eyes.some(() => w.rng() < 0.85 - p.skills.sneak / 170)) crime(w, p, 'theft', null, v * 0.6)
  else stir(p, { karma: -1, raid: 1 })
}

// --------------------------------------------------------------- making it good

/** Everyone who is after this player lets go of them. */
export function letGo(w: World, p: Player, band: 'settler' | 'raider') {
  for (const q of w.players) if (q.mind && q.band === band) {
    if (q.mind.foe === p.id) {
      q.mind.foe = null
      w.halt(q)
    }
    if (q.mind.hunt === p.id) q.mind.hunt = null
    q.mind.held = null
  }
  if (p.goal && 'hit' in p.goal && p.goal.hit) w.halt(p)
}
export function pay(w: World, p: Player): string | null {
  const n = Math.round(p.deeds.bounty)
  if (!w.take(p, 'coin', n)) return '조개돈이 모자랍니다'
  p.deeds.bounty = 0
  letGo(w, p, 'settler')
  for (const q of w.players) if (q.band === 'settler') warm(w, q, p, 4)
  return null
}
/** A night in the guards' house. */
export function jail(w: World, p: Player) {
  p.deeds.bounty = 0
  p.deeds.caught++
  letGo(w, p, 'settler')
  w.dismount(p)
  const at = w.cage()
  if (at) Object.assign(p, { x: at[0], z: at[1], y: w.groundY(...at), dir: 0 })
  p.goal = null
  p.path = null
  p.act = { k: 'sleep', t: 0, len: 2.4 }
  for (const q of w.players) if (q.band === 'settler') warm(w, q, p, 6)
  w.tell(`${p.name}${josa(p.name, '이', '가')} 초소에서 하룻밤을 보냈다.`)
}

// --------------------------------------------------------------------- raiders

/** The raiders turn on someone they had let be. */
export function betray(w: World, p: Player, n: number) {
  const was = accord(w, p)
  p.deeds.truce = 0
  stir(p, { raid: was ? Math.min(-n, -p.deeds.raid + 10) : -n })
  for (const q of w.players) if (q.band === 'raider' && q.mind && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < 16) {
    if (q.mind.with === p.id) q.mind.with = null
    q.mind.foe = p.id
    q.mind.angry = 16
  }
}
/** Something thrown down in front of those who want it can buy one's way out. */
export function toss(w: World, p: Player, pile: Pile) {
  const v = pile.items.reduce((n, s) => n + worth(s) * s.n, 0)
  if (v < 12) return
  const near = w.players.filter((q) => q.band === 'raider' && q.mind && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < 16)
  if (!near.some((q) => q.mind!.foe === p.id)) return
  near.sort((a, b) => Math.hypot(a.x - pile.x, a.z - pile.z) - Math.hypot(b.x - pile.x, b.z - pile.z))
  settle(w, p, clamp(v / 50, 0.25, 1), near[0], 'truce')
  w.use(near[0], { t: 'pile', id: pile.id })
}
function settle(w: World, p: Player, days: number, who: Player, mood: Mood) {
  p.deeds.truce = Math.max(p.deeds.truce, w.days + days)
  letGo(w, p, 'raider')
  who.mind!.hush = 0
  speak(w, who, mood)
  w.emit({ t: 'truce', by: p.id, who: who.id })
}
/** Hands up. */
export function surrender(w: World, p: Player): boolean {
  const after = w.players.filter((q) => q.mind && !q.dead && q.mind.foe === p.id && Math.hypot(q.x - p.x, q.z - p.z) < 18)
  const g = after.find((q) => q.mind!.job === 'guard')
  if (g) {
    letGo(w, p, 'settler')
    g.mind!.hunt = p.id
    return true
  }
  const r = after.filter((q) => q.band === 'raider').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
  if (!r) return false
  const best = dearest(p.bag, 2)
  for (const i of [...new Set([...best, ...p.bag.flatMap((s, k) => (s?.id === 'coin' ? [k] : []))])]) {
    const s = p.bag[i]!
    stow(r, s)
    p.bag[i] = null
    w.say(p, `${nameOf(s)}${josa(nameOf(s), '을', '를')} 빼앗겼습니다`)
  }
  settle(w, p, best.length ? 0.35 : 0.12, r, 'yield')
  return true
}

// -------------------------------------------------------------------- a fair fight

/** Two agree to find out who is better. Nobody dies of it. */
export function duel(w: World, p: Player, q: Player) {
  p.duel = q.id
  q.duel = p.id
  if (q.mind) Object.assign(q.mind, { foe: p.id, angry: 60, wait: 1.2, turn: 0 })
  q.hp = maxHp(q)
  p.hp = maxHp(p)
  p.heat = q.heat = 6
  w.emit({ t: 'duel', a: p.id, b: q.id, on: true })
}
export function endDuel(w: World, won: Player, lost: Player) {
  for (const p of [won, lost]) {
    p.duel = null
    off(p, 'stun', 'ice', 'air', 'root', 'slow', 'chill', 'burn', 'bleed', 'weak')
    p.heat = 0
    p.goal = null
    p.path = null
    if (!['roll', 'leap', 'cling'].includes(p.act.k)) p.act = { k: 'idle' }
    if (p.mind) {
      p.mind.foe = null
      p.mind.step = null
      p.mind.wait = 3
      put(w, p, 'mend', 8, 8)
    }
  }
  w.zones = w.zones.filter((z) => z.by !== won.id && z.by !== lost.id)
  lost.act = { k: 'sit' }
  if (!won.mind && !lost.mind) {
    stir(won, { fame: 3 })
    for (const p of [won, lost]) w.gain(p, 'fight', 2)
    w.tell(`${won.name}${josa(won.name, '이', '가')} 겨루기에서 ${lost.name}${josa(lost.name, '을', '를')} 이겼다.`)
  }
  const p = won.mind ? lost : won
  const q = won.mind ? won : lost
  if (!p.mind && q.mind) {
    warm(w, q, p, p === won ? 7 : 4)
    stir(p, { fame: p === won ? 3 : 0.5 })
    w.gain(p, 'fight', 3)
    if (p === won) w.tell(`${p.name}${josa(p.name, '이', '가')} 겨루기에서 ${q.name}${josa(q.name, '을', '를')} 이겼다.`)
    if (w.stake?.by === p.id && w.stake.who === q.id) {
      const k = `${p.id}/pit`
      q.mind.tricks = { day: w.day, n: 1 }
      if (p === won) {
        q.mind.told[k] = (q.mind.told[k] ?? 0) + 1
        w.give(p, { id: 'coin', n: w.stake.n * 2 })
        stir(p, { fame: 4 })
      } else q.mind.told[k] = 0
      for (const o of w.players) if (o.band === 'port' && o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 18) speak(w, o, 'cheer', 0.8)
      w.stake = null
    }
  }
  w.emit({ t: 'duel', a: won.id, b: lost.id, on: false })
}

// --------------------------------------------------------------------- mornings

/** Time takes the edge off everything. */
export function forgive(w: World) {
  for (const p of w.players) {
    if (p.mind) {
      for (const k in p.mind.feel) {
        const v = p.mind.feel[k]
        p.mind.feel[k] = v < 0 ? Math.min(0, v * 0.85 + 1) : v > 60 ? v - 0.5 : v
      }
      continue
    }
    const d = p.deeds
    d.bounty = Math.max(0, d.bounty * 0.75 - 6)
    if (d.karma < 0) d.karma = Math.min(0, d.karma + 1.5)
    if (d.raid > 0) d.raid = Math.max(0, d.raid - 1)
    else d.raid = Math.min(0, d.raid + 2)
  }
}
