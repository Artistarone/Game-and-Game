// Who lives in the mist: stumps that walk while nobody looks, a fox with a tail like an ember that knows where things are,
// and the one that carries the sun. All places in here are counted from the middle of the island.

import { SPECIES } from './data.ts'
import { away, fight, head, set, strikeOut, wander, type Animal } from './animals.ts'
import { aura, heal, isPerson, maxHp, put, type Body } from './fight.ts'
import { doors, leads } from './gates.ts'
import { DAWN } from './lands.ts'
import { stir } from './law.ts'
import { clamp, range, smoothstep, turn } from './rng.ts'
import { josa, type Player, type World } from './world.ts'

type Spot = [x: number, z: number]
const { hypot, atan2 } = Math

// ----------------------------------------------------------------------- light

/** Whether somebody carries light about with them: in the hand, on the head, or in the belly. */
export const bright = (p: Player) => p.gear.hand?.id === 'torch' || p.gear.head?.id === 'crown' || !!aura(p, 'glow')
/** Whether a spot is lit so well that no stump sets a root there. */
export function lit(w: World, x: number, z: number, r = 7): boolean {
  for (const s of w.propsNear(x, z, r)) {
    const reach = s.piece === 'campfire' || s.piece === 'moonlamp' ? r : s.piece === 'lamp' ? r * 0.6 : 0
    if (reach && hypot(s.x - x, s.z - z) < reach) return true
  }
  for (const p of w.players) if (!p.dead && bright(p) && hypot(p.x - x, p.z - z) < r * 0.9) return true
  return w.animals.some((a) => a.sp === 'fox' && a.owner && hypot(a.x - x, a.z - z) < r * 0.7)
}

/** Goes somewhere further away, round whatever is in the way. True once there. */
const roads = new WeakMap<Animal, { x: number; z: number; way: Spot[] }>()
function trek(w: World, a: Animal, x: number, z: number, v: number, dt: number, near = 1): boolean {
  if (hypot(x - a.x, z - a.z) < near) {
    a.speed = 0
    return true
  }
  let q = roads.get(a)
  if (!q || hypot(q.x - x, q.z - z) > 2.5 || a.stuck > 0.7) {
    roads.set(a, (q = { x, z, way: w.route('beast', a.x, a.z, x, z, near * 0.7, 14000) }))
    a.stuck = 0
  }
  while (q.way.length > 1 && hypot(q.way[0][0] - a.x, q.way[0][1] - a.z) < 0.9) q.way.shift()
  const [tx, tz] = q.way[0] ?? [x, z]
  if (head(w, a, tx, tz, v, dt, 0.3)) q.way.shift()
  return false
}
function closest(w: World, a: Animal, r: number, f: (p: Player) => boolean = () => true): [Player | null, number] {
  let best: Player | null = null
  for (const p of w.players) {
    const d = hypot(p.x - a.x, p.z - a.z) * (aura(p, 'hidden') ? 4 : 1)
    if (!p.dead && p.aboard === null && d < r && f(p)) [best, r] = [p, d]
  }
  return [best, r]
}
/** Whether whoever it fights has got away. */
const gone = (a: Animal, foe: Body | undefined, r: number) => !foe || foe.hp <= 0 || (isPerson(foe) && (foe.dead > 0 || !!aura(foe, 'hidden'))) || (foe.aboard ?? null) !== null || hypot(foe.x - a.x, foe.z - a.z) > r

// ---------------------------------------------------------------------- the stump

/** Whether somebody has it before their eyes. */
const watched = (w: World, a: Animal) => w.players.some((p) => !p.dead && p.act.k !== 'sleep' && hypot(p.x - a.x, p.z - a.z) < 19 && Math.abs(turn(p.dir, atan2(a.x - p.x, a.z - p.z))) < 1.12)
/**
 * A stump among stumps. By day it is nothing else. In the dark it comes closer whenever one turns one's back,
 * and stands still as soon as one looks. Light keeps it off.
 */
export function tickLurker(w: World, a: Animal, dt: number) {
  const foe = a.foe === null ? undefined : w.body(a.foe)
  if (!a.guise) {
    if (a.foe !== null && !gone(a, foe, 21)) return fight(w, a, foe!, dt)
    if (a.foe !== null) {
      a.foe = null
      set(a, 'idle', 2.4)
    }
    a.speed = 0
    if (a.t > 0) return
    // It sinks its feet into the ground again, and nobody can say which one it was.
    a.guise = true
    set(a, 'rest', 0)
    w.emit({ t: 'fx', k: 'settle', x: a.x, z: a.z, r: 1.6, who: a.id })
    return
  }
  heal(w, a, dt * 5, true)
  const still = () => {
    a.speed = 0
    if (a.st !== 'rest') set(a, 'rest', range(w.rng, 0.3, 1.1))
  }
  if (!w.night && w.hour < 18.6 && w.hour > 5.2) return still()
  const [p, d] = closest(w, a, 27)
  if (!p) {
    // While nobody is anywhere near they change places.
    if (a.st === 'walk') {
      if (head(w, a, a.tx, a.tz, 1.6, dt) || a.t <= 0 || a.stuck > 0.8) set(a, 'rest', range(w.rng, 12, 40))
    } else if (a.t <= 0) {
      if (w.rng() < 0.5) wander(w, a, 12)
      else set(a, 'rest', 10)
    } else a.speed = 0
    a.stuck = Math.min(a.stuck, 1)
    return
  }
  if (watched(w, a)) {
    still()
    a.t = Math.max(a.t, 0.35 + a.tint * 0.5)
    return
  }
  if (a.st === 'rest' && a.t > 0) return still()
  if (d < 2.3) {
    a.guise = false
    a.foe = p.id
    a.angry = 14
    w.emit({ t: 'fx', k: 'wakes', x: a.x, z: a.z, r: 1.8, who: a.id })
    w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'attack' })
    return strikeOut(w, a, 'rootSnare', p)
  }
  const g = atan2(p.x - a.x, p.z - a.z)
  if (lit(w, a.x + Math.sin(g) * 1.2, a.z + Math.cos(g) * 1.2)) return still()
  if (a.st !== 'walk') {
    set(a, 'walk', 0)
    w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'call' })
  }
  if (a.stuck > 0.6) trek(w, a, p.x, p.z, 3.4, dt, 1.4)
  else head(w, a, p.x, p.z, 3.4, dt, 1.4)
}

// ------------------------------------------------------------------------ the fox

/** What it leads somebody to, and until when it keeps trying. */
export interface Lead {
  who: string
  x: number
  z: number
  until: number
}
const bored = new WeakMap<Animal, number>()
/** What this person could do with right now: the way home late at night, the hill at dawn, and else what others have lost. */
function lure(w: World, p: Player, a: Animal): Spot | null {
  const h = w.hour
  if (h > 2.6 && h < 4.9) for (const d of doors(w, p.x, p.z)) if (leads(w, d.n) === 0) return [d.x + Math.sin(d.r) * 2.4, d.z + Math.cos(d.r) * 2.4]
  const l = w.terrain.land('mist')
  if (h > 4.4 && h < 6.4 && p.deeds.sun < w.days && w.animals.some((q) => q.sp === 'hart')) return [l.ox + DAWN.x + 1.5, l.oz + DAWN.z + 9]
  let best: Spot | null = null
  let bd = 95
  for (const n of w.nodes.values()) {
    if (n.kind !== 'bundle' || n.gone) continue
    const d = hypot(n.x - a.x, n.z - a.z)
    if (d > 5 && d < bd) [best, bd] = [[n.x, n.z], d]
  }
  return best
}
export function tickFox(w: World, a: Animal, dt: number) {
  const run = SPECIES.fox.speed
  if (a.st === 'flee') {
    if (head(w, a, a.tx, a.tz, run, dt, 1) || a.stuck > 0.6 || a.t <= 0) {
      a.stuck = 0
      set(a, 'idle', range(w.rng, 1, 3))
    }
    return
  }
  const [p, d] = closest(w, a, 40)
  const fed = p?.goal?.t === 'animal' && p.goal.id === a.id && !p.goal.hit
  // It likes to be followed, not to be chased.
  if (p && (a.angry > 0 ? d < 16 : !a.lead && d < 2.6 && p.speed > 3 && !fed)) {
    a.lead = null
    away(a, p.x, p.z, w)
    set(a, 'flee', range(w.rng, 1.6, 2.6))
    w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'alarm' })
    return
  }
  if (fed && d < 7) {
    a.speed = 0
    if (a.st !== 'eat') set(a, 'rest', 1)
    a.dir += clamp(turn(a.dir, atan2(p!.x - a.x, p!.z - a.z)), -5 * dt, 5 * dt)
    return
  }
  if (a.lead) {
    const q = w.players.find((o) => o.id === a.lead!.who)
    if (!q || q.dead || q.aboard !== null || a.lead.until < w.now || hypot(q.x - a.x, q.z - a.z) > 38) {
      a.lead = null
      bored.set(a, w.now + 25)
      return set(a, 'idle', 2)
    }
    const qd = hypot(q.x - a.x, q.z - a.z)
    const there = hypot(a.lead.x - a.x, a.lead.z - a.z) < 1.9
    if (there || qd > (a.st === 'rest' ? 7 : 10.5)) {
      // It sits down and looks back until one has caught up.
      a.speed = 0
      if (a.st !== 'rest') set(a, 'rest', 1.4)
      const to = there && qd < 5 ? a.lead : q
      a.dir += clamp(turn(a.dir, atan2(to.x - a.x, to.z - a.z)), -5 * dt, 5 * dt)
      if (a.t <= 0) {
        a.t = 3.2
        w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'call' })
        if (there && qd < 5.5) {
          a.lead = null
          bored.set(a, w.now + 70)
          a.trust = Math.min(0.9, (a.trust ?? 0) + 0.12)
        }
      }
      return
    }
    a.st = 'walk'
    trek(w, a, a.lead.x, a.lead.z, clamp(q.speed * 1.12, 3.4, 6.4), dt, 1.6)
    return
  }
  if (p && (bored.get(a) ?? 0) < w.now) {
    if (d < 11) {
      const at = lure(w, p, a)
      if (at) {
        a.lead = { who: p.id, x: at[0], z: at[1], until: w.now + 110 }
        a.t = 0
        w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'call' })
        return
      }
      bored.set(a, w.now + 30)
    } else {
      // Curious about whoever has come out of the mist.
      a.st = 'walk'
      a.t = 2
      trek(w, a, p.x, p.z, 4.6, dt, 8)
      return
    }
  }
  if (a.st === 'walk') {
    if (head(w, a, a.tx, a.tz, 1.7, dt) || a.t <= 0 || a.stuck > 0.8) {
      a.stuck = 0
      set(a, w.rng() < 0.4 ? 'graze' : 'idle', range(w.rng, 2, 6))
    }
    return
  }
  a.speed = 0
  if (a.t > 0) return
  if (w.rng() < 0.35) set(a, 'rest', range(w.rng, 4, 9))
  else wander(w, a, 13)
}

// ------------------------------------------------------------- the one with the sun

/** Its way round the island between sunrise and dusk. */
const ROUND: Spot[] = [[-11, -25], [-4, -12], [1, 2], [9, 14], [19, 13], [38, 23], [53, 24], [54, 6], [46, -20], [42, -38], [46, -20], [54, 6], [38, 23], [9, 14], [-10, 25], [-30, 34], [-10, 25], [9, 14], [1, 2], [-4, -12]]
const UP = 7.2
const DOWN = 18.2
/** Where the sun is: between its antlers by night, at 0. In the morning it rises off them, and in the evening it comes back. 1 is out of sight. */
export const sunAt = (hour: number) => (hour < 12 ? smoothstep(5.1, 6.7, hour) : 1 - smoothstep(18.1, 19.5, hour))
const patience = new WeakMap<Player, number>()

export function tickHart(w: World, a: Animal, dt: number) {
  const l = w.terrain.land('mist')
  const at = ([x, z]: Spot): Spot => [l.ox + x, l.oz + z]
  const foe = a.foe === null ? undefined : w.body(a.foe)
  if (a.foe !== null) {
    if (!gone(a, foe, 34)) return fight(w, a, foe!, dt)
    a.foe = null
    const [q] = closest(w, a, 18)
    if (q && a.angry > 0) {
      a.foe = q.id
      return
    }
    w.emit({ t: 'boss', sp: a.sp, on: false, x: a.x, z: a.z })
    set(a, 'idle', 3)
  }
  if (a.angry <= 0) heal(w, a, dt * 14, true)
  const h = w.hour
  const hill = at([DAWN.x, DAWN.z])
  const out = h > UP && h < DOWN && !w.gloom
  const goal = out ? at(ROUND[Math.min(ROUND.length - 1, Math.floor(((h - UP) / (DOWN - UP)) * ROUND.length))]) : hill
  const [, d] = closest(w, a, 60)
  // What nobody sees takes no time.
  if (hypot(goal[0] - a.x, goal[1] - a.z) > 14 && d >= 60 && !w.players.some((p) => !p.dead && hypot(p.x - goal[0], p.z - goal[1]) < 48)) Object.assign(a, { x: goal[0], z: goal[1], st: 'idle', t: 1 })
  if (a.st === 'bow') {
    a.speed = 0
    if (a.t <= 0) set(a, 'idle', 2)
    return
  }
  if (!trek(w, a, goal[0], goal[1], out ? 1.7 : 2.6, dt, out ? 2.4 : 0.8)) {
    a.st = 'walk'
    return
  }
  a.speed = 0
  if (out) {
    if (a.st !== 'graze' || a.t <= 0) set(a, a.st === 'graze' ? 'idle' : 'graze', range(w.rng, 4, 9))
    return
  }
  // At night it lies on the hill with the sun between its antlers. Before dawn it gets up and faces the east.
  const early = h > 4.4 && h < 12
  a.dir += clamp(turn(a.dir, early ? Math.PI / 2 : 0.4), -1.1 * dt, 1.1 * dt)
  if (!early) {
    if (a.st !== 'rest') set(a, 'rest', 0)
    return
  }
  if (a.st === 'rest' || a.st === 'walk') {
    set(a, 'idle', 9)
    if (h < 5.3) w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'call' })
  }
  for (const p of w.players) if (!p.mind) meet(w, a, p, dt)
}
/** Whoever comes to the hill before sunrise with empty hands, and waits, is not sent away. */
function meet(w: World, a: Animal, p: Player, dt: number) {
  const calm = !p.dead && !p.gear.hand && !p.ride && p.speed < 0.2 && p.heat <= 0 && (p.act.k === 'idle' || p.act.k === 'sit' || p.act.k === 'mime') && hypot(p.x - a.x, p.z - a.z) < 8 && a.age > 0.7
  const t = calm && p.deeds.sun < w.days ? (patience.get(p) ?? 0) + dt : 0
  patience.set(p, t)
  if (t < 4.5) return
  patience.set(p, 0)
  p.deeds.sun = w.days + 5
  p.warm = 0
  p.food = Math.max(p.food, 70)
  put(w, p, 'glow', 420)
  put(w, p, 'mend', 12, 6)
  put(w, p, 'haste', 90, 0.12)
  a.dir = atan2(p.x - a.x, p.z - a.z)
  set(a, 'bow', 5)
  w.emit({ t: 'fx', k: 'bless', x: p.x, z: p.z, r: 3, who: p.id, tx: a.x, tz: a.z })
  w.give(p, { id: 'sunhorn', n: 1 })
  w.say(p, '고개를 숙인 자리에 뿔 한 가지가 남았습니다')
  stir(p, { fame: 6, karma: 4 })
  w.tell(`해뿔이 ${p.name}에게 고개를 숙였다.`)
}

/** Whoever brings it down takes the sun out of the sky. It does not come up before the third morning. */
export function darken(w: World, p: Player | null) {
  w.gloom = w.beastBack.hart = w.day + (w.hour < 5.2 ? 2 : 3) + 5.2 / 24
  w.emit({ t: 'gloom', on: true, by: p?.id ?? '' })
  if (p) stir(p, { karma: -30, fame: 20 })
  w.tell(`${p ? `${p.name}${josa(p.name, '이', '가')} ` : ''}해뿔을 쓰러뜨렸다. 해가 뜨지 않는다.`)
}
/** The sky clears. A small one stands on the hill, with a small sun. */
export function brighten(w: World) {
  if (!w.gloom || w.days < w.gloom - 0.01) return
  w.gloom = 0
  w.emit({ t: 'gloom', on: false, by: '' })
  w.tell('사흘 만에 해가 떴다. 보라안개 섬에서 어린 해뿔을 보았다는 사람이 있다.')
}
/** How much life there is in it, for whoever has to draw its light. */
export const glowOf = (a: Animal) => clamp(0.35 + 0.65 * (a.hp / maxHp(a)))
