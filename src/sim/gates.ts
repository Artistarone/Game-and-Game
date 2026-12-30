// Doors of mist. Every evening one opens on the first island, somewhere else each time, and leads across the sea
// without a boat. The four on the island in the mist lead to one another, and while it is dark one of them leads home:
// the one that nobody ever comes out of.

import type { Animal } from './animals.ts'
import type { Land, LandId } from './land.ts'
import { GATE_HALF, MIST_GATES } from './lands.ts'
import { LANDS } from './places.ts'
import { mulberry, smoothstep } from './rng.ts'
import { whither } from './talk.ts'
import type { Player, World } from './world.ts'

/** One of them: the middle of it, and the way one comes out. The first island's has the number 0. */
export interface Door {
  n: number
  land: LandId
  x: number
  z: number
  r: number
}

/** Quiet spots on the first island. The first of them is close to the village, for the first evening of all. */
const SPOTS: [x: number, z: number, r: number][] = [
  [-39.5, 16, 1.2], [47.5, 55, -2.3], [-19.5, -41.5, 0.5], [69.5, 45, -1.7], [-64, 15, 1.1], [50.5, -14, -1.9], [-6.5, -83, 0.7], [-54.5, 62.5, 1.9], [-52, -7.5, 1],
]
/** Hours at which the one on the first island opens and closes. */
export const EVE = 18.4
export const MORN = 5.2
/** How far it is open at some hour, 0 to 1. */
export const ajar = (hour: number) => (hour > 12 ? smoothstep(EVE, EVE + 0.35, hour) : 1 - smoothstep(MORN - 0.35, MORN, hour))
/** Nights are counted from noon to noon. At noon the ways between the doors are laid anew. */
export const nightOf = (days: number) => Math.floor(days - 0.5)

let last = { key: '', order: [1, 2, 3, 4] }
/** The four in the order in which they lead to one another. While it is dark the last of them leads home. */
export function order(w: World): number[] {
  const n = nightOf(w.days)
  const key = `${w.terrain.seed} ${n}`
  if (last.key === key) return last.order
  const rng = mulberry(w.terrain.seed * 977 + n * 7919 + 17)
  rng()
  const list = [1, 2, 3, 4]
  for (let i = 3; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1))
    ;[list[i], list[k]] = [list[k], list[i]]
  }
  last = { key, order: list }
  return list
}
export function door(w: World, n: number): Door | null {
  if (n === 0) return w.door && { n, land: 'home', x: w.door[0], z: w.door[1], r: w.door[2] }
  const g = MIST_GATES[n - 1]
  // One comes out on the side that faces the island.
  return { n, land: 'mist', x: LANDS.mist.x + g.x, z: LANDS.mist.z + g.z, r: Math.sin(g.r) * g.x + Math.cos(g.r) * g.z > 0 ? g.r + Math.PI : g.r }
}
/** Where one gets to through a door right now. */
export function leads(w: World, n: number): number {
  const list = order(w)
  if (n === 0) return list[0]
  const i = list.indexOf(n)
  if (!w.door) return list[(i + 1) % 4]
  return i === 3 ? 0 : list[(i + 1) % 3]
}
/** The doors on the island one is on. */
export function* doors(w: World, x: number, z: number): Generator<Door> {
  const l = w.terrain.over(x, z)?.id
  if (l === 'home' && w.door) yield door(w, 0)!
  if (l === 'mist') for (let n = 1; n < 5; n++) yield door(w, n)!
}
export function doorNear(w: World, x: number, z: number, r: number): Door | null {
  let best: Door | null = null
  for (const d of doors(w, x, z)) {
    const e = Math.hypot(d.x - x, d.z - z)
    if (e < r) [best, r] = [d, e]
  }
  return best
}
/** The island behind a door one is close to, if it is another one. It has to be there before one goes through. */
export function beyond(w: World, p: { x: number; z: number }, r = 80): Land | null {
  for (const d of doors(w, p.x, p.z)) {
    if (Math.hypot(d.x - p.x, d.z - p.z) > r) continue
    const to = door(w, leads(w, d.n))
    if (to && to.land !== d.land) return w.terrain.land(to.land)
  }
  return null
}

/** What comes through each of them: the air of the place behind it. */
const SMELLS = ['솔바람 냄새가 샙니다. 아는 냄새입니다', '젖은 단풍 냄새가 샙니다', '갓 벤 나무 냄새가 샙니다', '돌가루 냄새가 샙니다', '찬 이슬 냄새가 샙니다']

/** The door somebody has just come out of. They have to step away from it before it takes them again. */
const fresh = new WeakMap<Player, number>()
/** The door in front of which somebody has last smelled something. */
const smelt = new WeakMap<Player, string>()

/** Looks for a place where nobody has built and nobody stands. */
function hang(w: World) {
  const n = nightOf(w.days)
  for (let i = 0; i < SPOTS.length; i++) {
    const [x, z, r] = SPOTS[(((n + i) % SPOTS.length) + SPOTS.length) % SPOTS.length]
    const clear = [-1, -0.5, 0, 0.5, 1].every((a) => [-1.5, 0, 1.5, 3].every((b) => !w.blocked(x + Math.cos(r) * a * GATE_HALF + Math.sin(r) * b, z - Math.sin(r) * a * GATE_HALF + Math.cos(r) * b)))
    if (!clear || [...w.structs.values()].some((s) => Math.hypot(s.x - x, s.z - z) < 4.5) || w.players.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue
    w.hang([x, z, r])
    w.emit({ t: 'fx', k: 'gate', x, z, r: 3 })
    for (const p of w.players) if (!p.mind && !p.dead && p.act.k !== 'sleep' && w.terrain.over(p.x, p.z)?.id === 'home' && Math.hypot(p.x - x, p.z - z) < 90) w.say(p, `${whither(x - p.x, z - p.z)}에서 젖은 꽃 냄새가 밀려옵니다`)
    return
  }
}

export function tickGates(w: World) {
  const open = w.hour > EVE || w.hour < MORN
  if (open && !w.door) hang(w)
  else if (!open && w.door) {
    const [x, z] = w.door
    w.hang(null)
    w.emit({ t: 'fx', k: 'gateOff', x, z, r: 3 })
  }
  const late = w.hour > 4.2 && w.hour < MORN
  for (const p of w.players) {
    if (p.mind || p.dead > 0 || p.aboard !== null) continue
    let near: Door | null = null
    for (const d of doors(w, p.x, p.z)) {
      const [dx, dz] = [p.x - d.x, p.z - d.z]
      if (Math.hypot(dx, dz) > 6.5) continue
      near = d
      const along = Math.abs(dx * Math.cos(d.r) - dz * Math.sin(d.r))
      const across = Math.abs(dx * Math.sin(d.r) + dz * Math.cos(d.r))
      if (fresh.get(p) === d.n) {
        if (Math.hypot(dx, dz) > 2.3) fresh.delete(p)
      } else if (along < GATE_HALF - 0.6 && across < 0.55 && p.act.k !== 'sleep') {
        cross(w, p, d)
        break
      }
    }
    if (!near) fresh.delete(p)
    // Before each of them one smells where it leads, once.
    const to = near && leads(w, near.n)
    const key = near ? `${near.n} ${to} ${nightOf(w.days)}` : late && w.terrain.over(p.x, p.z)?.id === 'mist' ? `late ${w.day}` : ''
    if (!key || smelt.get(p) === key || p.act.k === 'sleep' || p.act.k === 'wake') continue
    smelt.set(p, key)
    if (near && near.n > 0) w.say(p, SMELLS[to!])
    else if (!near) w.say(p, '안개가 옅어집니다. 솔바람 냄새도 희미해집니다')
  }
}

/** Through the mist, with whoever belongs to one. */
function cross(w: World, p: Player, from: Door) {
  const to = door(w, leads(w, from.n))
  if (!to) return
  const was = { x: p.x, z: p.z }
  const near = (q: { x: number; z: number }) => Math.hypot(q.x - was.x, q.z - was.z) < 14
  const mates = w.players.filter((q) => q.mind?.with === p.id && !q.dead && q.aboard === null && near(q))
  const pets = w.animals.filter((a) => a.owner === p.id && !a.stay && (a.aboard ?? null) === null && near(a))
  w.arriveAt(to.x, to.z)
  // One comes out a step in front of it, the others around one.
  const spots: [number, number][] = []
  for (const [a, b] of [[0, 1.5], [-1.3, 2.4], [1.3, 2.4], [0, 3.4], [-1.6, 4.4], [1.6, 4.4], [0, 5.4], [-2.4, 3.2], [2.4, 3.2]]) {
    const [x, z] = [to.x + Math.cos(to.r) * a + Math.sin(to.r) * b, to.z - Math.sin(to.r) * a + Math.cos(to.r) * b]
    if (w.stands(x, z) && !w.blocked(x, z)) spots.push([x, z])
  }
  if (!spots.length) spots.push([to.x, to.z])
  // Not into the arms of whoever still stands there.
  const taken = ([x, z]: [number, number]) => Number(w.players.some((q) => q !== p && !q.dead && !mates.includes(q) && Math.hypot(q.x - x, q.z - z) < 1))
  spots.sort((a, b) => taken(a) - taken(b))
  const put = (q: Player | Animal, i: number) => {
    const [x, z] = spots[Math.min(i, spots.length - 1)]
    Object.assign(q, { x, z, dir: to.r, speed: 0 })
  }
  w.halt(p)
  put(p, 0)
  p.y = w.groundY(p.x, p.z)
  p.safe = Math.max(p.safe, 1.6)
  p.talking = null
  if (p.act.k === 'roll' || p.act.k === 'leap') p.act = { k: 'idle' }
  if (p.ride) Object.assign(p.ride, { x: p.x, z: p.z })
  fresh.set(p, to.n)
  let i = 1
  for (const q of mates) {
    w.halt(q)
    put(q, i++)
    q.y = w.groundY(q.x, q.z)
  }
  for (const a of pets) {
    put(a, i++)
    Object.assign(a, { foe: null, cast: null, st: 'idle', t: 1, tx: a.x, tz: a.z })
  }
  w.emit({ t: 'gate', by: p.id, x: was.x, z: was.z, tx: p.x, tz: p.z, to: to.land, far: to.land !== from.land })
}
