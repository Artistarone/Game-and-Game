// Sowing and reaping, and patience by the water.

import { CROPS, item, type ItemId } from './data.ts'
import { clamp, range } from './rng.ts'
import { stow, worth } from './trade.ts'
import { taken } from './law.ts'
import { helped, pried } from './locks.ts'
import { painted } from './pictures.ts'
import { josa, type Act, type Player, type Struct, type World } from './world.ts'

/** How far along a crop is, 0 to 1. */
export const grown = (w: World, s: Struct): number => (s.crop ? clamp((w.days - s.crop.from) / Math.max(0.01, s.crop.ripe - s.crop.from)) : 0)

/** Someone has walked up to a field. */
export function tend(w: World, p: Player, s: Struct) {
  if (!s.crop) {
    if (p.sow && w.count(p, p.sow) > 0) p.act = { k: 'toil', what: 'sow', t: 0, len: 0.75, id: s.id }
    else if (!p.mind) w.emit({ t: 'open', by: p.id, id: s.id })
    return
  }
  if (grown(w, s) >= 1) p.act = { k: 'toil', what: 'reap', t: 0, len: 0.7, id: s.id }
  else if (!p.mind) {
    const left = (s.crop.ripe - w.days) * 24
    const n = item(s.crop.id).name
    w.say(p, `${n}${josa(n, '이', '가')} 자라고 있습니다. ${left > 20 ? '하루쯤' : left > 10 ? '반나절 넘게' : left > 4 ? '몇 시간' : '조금만'} 더 기다리면 됩니다`)
  }
}
/** The hands are done with a field. */
export function finishToil(w: World, p: Player, a: Extract<Act, { k: 'toil' }>) {
  if (a.art && a.on) {
    const no = painted(w, p, a.on, a.id ?? 0, a.art)
    // On to the next piece of the same wall.
    if (!no && a.rest?.length) p.goal = { t: 'struct', id: a.rest[0], art: a.art, rest: a.rest.slice(1) }
    return
  }
  const s = a.id === undefined ? undefined : w.structs.get(a.id)
  if (s && a.what === 'pick') return pried(w, p, s)
  if (!s || s.piece !== 'plot') return
  if (a.what === 'sow' && !s.crop && p.sow && CROPS[p.sow] && w.take(p, p.sow, 1)) {
    s.crop = { id: p.sow, from: w.days, ripe: w.days + CROPS[p.sow]!.days * range(w.rng, 0.92, 1.1) * (1 - p.skills.farm / 350) }
    w.gain(p, 'farm', 1)
    w.emit({ t: 'field', id: s.id, by: p.id, k: 'sown' })
  } else if (a.what === 'reap' && s.crop && grown(w, s) >= 1) {
    const { id } = s.crop
    const n = Math.round(range(w.rng, ...CROPS[id]!.n) * (1 + p.skills.farm / 130))
    s.crop = undefined
    if (p.mind) stow(p, { id, n })
    else w.give(p, { id, n })
    w.gain(p, 'farm', 1.6)
    w.emit({ t: 'field', id: s.id, by: p.id, k: 'reaped' })
    if (s.own && !p.mind) taken(w, p, s, worth({ id }) * n)
    else helped(w, p, s, { id, n })
  } else return
  // On to the next one, so that a field is one press and not twelve.
  let best: Struct | null = null
  let bd = 5
  for (const q of w.propsNear(p.x, p.z, 5)) {
    if (q.piece !== 'plot' || q.own !== s.own || q.by !== s.by || (a.what === 'sow' ? !!q.crop : grown(w, q) < 1 || q.crop?.id !== undefined && !q.crop)) continue
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    if (d < bd) [best, bd] = [q, d]
  }
  if (best && (a.what === 'reap' || (p.sow && w.count(p, p.sow) > 0))) p.goal = { t: 'struct', id: best.id }
  else p.sow = null
}

/** Deer, rabbits and boars help themselves to a field that has no fence. */
export function nibble(w: World) {
  for (const s of w.plots()) {
    if (!s.crop || grown(w, s) < 0.35) continue
    for (const a of w.animals) {
      if (a.owner || (a.sp !== 'deer' && a.sp !== 'rabbit' && a.sp !== 'boar') || a.st === 'flee' || a.foe !== null) continue
      const d = Math.hypot(a.x - s.x, a.z - s.z)
      if (d < 1.5) {
        a.hunger = Math.max(0, a.hunger - 0.5)
        s.crop = undefined
        w.emit({ t: 'field', id: s.id, by: '', k: 'eaten' })
        break
      }
      if (d < 22 && a.hunger > 0.3 && a.st !== 'walk' && !w.players.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 8) && w.sees('beast', a.x, a.z, s.x, s.z)) Object.assign(a, { st: 'walk', tx: s.x, tz: s.z, t: 18 })
    }
  }
}

// ----------------------------------------------------------------------- the line

/** Seconds one has to pull once the float dips. */
export const WINDOW = 1.15
/** From another screen word of it takes a moment, there and back. */
const time = (p: Player) => WINDOW + (p.led ? 0.35 : 0)
export const CAST = 10.5
export const watery = (w: World, x: number, z: number) => w.terrain.h(x, z) < w.tide() - 0.35 && !w.floorAt(x, z)

/** Throws the line out. */
export function castLine(w: World, p: Player, x: number, z: number): string | null {
  if (p.dead || p.gear.hand?.id !== 'rod') return null
  const d = Math.hypot(x - p.x, z - p.z)
  if (p.swim) return '헤엄치면서는 낚을 수 없습니다'
  if (p.aboard === null && w.wet(p.x, p.z) > 0.5) return '물이 너무 깊습니다. 얕은 곳에서 던지세요'
  if (d > CAST) return '너무 멉니다. 물가로 더 다가가세요'
  if (d < 1.6 || !watery(w, x, z)) return '더 깊은 물에 던지세요'
  w.dismount(p, false)
  p.goal = null
  p.path = null
  p.course = null
  p.dir = Math.atan2(x - p.x, z - p.z)
  p.act = { k: 'fish', x, z, t: -0.9, bite: wait(w, p), told: false }
  w.emit({ t: 'line', by: p.id, x, z })
  return null
}
const wait = (w: World, p: Player) => (p.mind ? range(w.rng, 12, 38) : range(w.rng, 2.6, 8.5) / (1 + p.skills.fish / 120))

/** Under the coast, in fresh water, far out, and through a hole in the ice. */
type Water = 'sea' | 'lake' | 'deep' | 'ice'
const HAUL: [ItemId, Water | 'any', (w: World, skill: number) => number][] = [
  ['carp', 'lake', (w) => (w.night ? 3 : 6)],
  ['sweetfish', 'lake', (w) => (Math.abs(w.hour - 6) < 1.6 || Math.abs(w.hour - 18.6) < 1.6 ? 9 : 2)],
  ['bream', 'sea', (w) => (w.tide() > 0.05 ? 8 : 4)],
  ['squid', 'sea', (w) => (w.night ? 9 : 0.5)],
  ['moonfish', 'any', (w, k) => (w.night ? 0.45 + k / 90 : 0)],
  ['pearl', 'sea', (_w, k) => 0.2 + k / 160],
  ['fiber', 'any', (_w, k) => 1.4 - k / 90],
  ['branch', 'any', (_w, k) => 0.9 - k / 120],
  ['crab', 'sea', (w) => (w.tide() < 0.05 ? 2 : 0.8)],
  ['tuna', 'deep', () => 6],
  ['swordfish', 'deep', (w, k) => (w.night ? 0.6 : 1.4) + k / 45],
  ['bream', 'deep', () => 2],
  ['squid', 'deep', (w) => (w.night ? 7 : 1)],
  ['pearl', 'deep', (_w, k) => 0.25 + k / 160],
  ['sweetfish', 'ice', () => 7],
  ['squid', 'ice', (w) => (w.night ? 2 : 0.5)],
  ['moonfish', 'ice', (w, k) => (w.night ? 1.6 : 0.4) + k / 70],
]
/** A pull on the line. In time, something comes up. */
export function pull(w: World, p: Player): boolean {
  const a = p.act
  if (a.k !== 'fish' || a.t < a.bite || a.t > a.bite + time(p)) return false
  const out = w.terrain.coastal(a.x, a.z)
  const place: Water = out < -26 ? 'deep' : out < 3 ? 'sea' : w.terrain.over(a.x, a.z)?.id === 'snow' ? 'ice' : 'lake'
  const pool = HAUL.map(([id, at, f]) => [id, at === 'any' || at === place ? Math.max(0, f(w, p.skills.fish)) : 0] as const)
  let r = w.rng() * pool.reduce((n, [, v]) => n + v, 0)
  const id = (pool.find(([, v]) => (r -= v) < 0) ?? pool[0])[0]
  const n = id === 'fiber' ? 2 : 1
  if (p.mind) stow(p, { id, n })
  else w.give(p, { id, n })
  w.gain(p, 'fish', item(id).tags?.includes('fish') ? 2 : 1)
  w.emit({ t: 'caught', by: p.id, id, x: a.x, z: a.z })
  if (id === 'moonfish' || id === 'swordfish') w.tell(`${p.name}${josa(p.name, '이', '가')} ${item(id).name}${josa(item(id).name, '을', '를')} 낚았다.`)
  Object.assign(a, { t: -1.3, bite: wait(w, p), told: false })
  return true
}
export function tickFish(w: World, p: Player, a: Extract<Act, { k: 'fish' }>, dt: number) {
  a.t += dt
  p.dir = Math.atan2(a.x - p.x, a.z - p.z)
  if (!a.told && a.t >= a.bite) {
    a.told = true
    w.emit({ t: 'bite', by: p.id, x: a.x, z: a.z })
  }
  if (p.mind && a.t > a.bite + 0.4 && w.rng() < dt * 3) pull(w, p)
  if (a.t > a.bite + time(p)) {
    w.emit({ t: 'slip', by: p.id, x: a.x, z: a.z })
    Object.assign(a, { t: 0, bite: wait(w, p), told: false })
  }
}
