// How an animal moves when somebody sits on it: at a trot, at a gallop, in the air, beside itself, or with a kick for whoever comes too close.

import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { ArtId } from '../sim/arts.ts'
import type { Species } from '../sim/data.ts'
import { bolts } from '../sim/riding.ts'
import type { Rein } from '../sim/rides.ts'
import type { Act } from '../sim/world.ts'
import { via, type Angles } from './gaits.ts'

const { sin, cos, max, min, abs, PI } = Math
const FORE = ['fl', 'fr'] as const
const HIND = ['bl', 'br'] as const

/** What the two of them are up to. */
export interface Going {
  act: Act
  rein: Rein
}
/** Where each foot is in the round, for walking, trotting and galloping. */
const FEET = { fl: [0, 0, 0], fr: [PI, PI, 0.62], bl: [PI * 1.5, PI, PI * 0.88], br: [PI * 0.5, 0, PI * 1.08] } as const
export type Pace = [walk: number, gallop: number]
/** Which of the three it is doing, for a pace at which it begins to gallop. */
export const paceFor = (v: number, trot: number): Pace => [smoothstep(trot * 0.3, trot * 0.66, v), smoothstep(trot * 1.05, trot * 1.3, v)]
/** Metres that a whole round of the feet carries it, by its size. */
export const roundOf = ([t, g]: Pace, size: number) => size * lerp(lerp(0.95, 1.55, t), 2.35, g)
/** Four legs in time. Gives how far the body is raised, in parts of its height. */
export function gait(p: Angles, phase: number, [t, g]: Pace, sp: Species): number {
  const paws = sp === 'wolf' || sp === 'frostwolf' || sp === 'bear' || sp === 'fox'
  for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
    const [w0, t0, g0] = FEET[n]
    const f = phase + lerp(lerp(w0, t0, t), g0, g)
    const s = sin(f)
    const lift = max(0, cos(f))
    const amp = lerp(lerp(0.42, 0.6, t), 0.98, g)
    // At a gallop the legs reach out further than they push back in front, and the other way round behind.
    const lean = g * (n[0] === 'f' ? -0.16 : 0.12)
    p[n] = [-s * amp + lean - (n[0] === 'f' ? lift * 0.35 * lerp(t, 1, g) : 0), 0, 0]
    p[`${n}k`] = [n[0] === 'f' ? lift * lerp(lerp(0.7, 1.5, t), 1.55, g) : -lift * lerp(lerp(0.25, 0.42, t), 0.2, g) + max(0, s) * 0.45 * g, 0, 0]
  }
  const s = sin(phase + 0.4)
  p.body[0] += -s * 0.17 * g * (paws ? 1.25 : 1)
  p.neck[0] += lerp(sin(phase * 2) * 0.05 - 0.06 * t, 0.24 + s * 0.17, g)
  p.head[0] += -0.05 * t - (0.16 + s * 0.05) * g
  p.tail[0] = lerp(0.12 * t, sp === 'deer' ? -1.3 : 0.62 + s * 0.12, g)
  return lerp(lerp(abs(sin(phase * 2)) * 0.015, abs(sin(phase)) * 0.055, t), max(0, s) * 0.19, g)
}

/** Off the ground: it gathers itself, stretches, and reaches for the place where it comes down. */
export function leapPose(p: Angles, sp: Species, a: Extract<Act, { k: 'leap' }>, dir: number): number {
  const q = clamp(a.t / a.len)
  if (!a.high) {
    // A dash along the ground: head down, and through.
    p.neck[0] = sp === 'mammoth' ? 0.2 : 0.5
    p.head[0] = sp === 'mammoth' ? -1.1 : 0.32
    p.body[0] += 0.1
    return 0
  }
  const big = min(1.3, 0.55 + a.high * 0.28)
  p.body[0] = via(q, [0, -0.34 * big], [0.3, -0.3 * big], [0.62, 0.06], [0.88, 0.32 * big], [1, 0.16])
  for (const [i, n] of FORE.entries()) {
    p[n] = [via(q, [0, -0.7], [0.22, -1.35], [0.62, -1.2 + i * 0.14], [0.9, -0.62], [1, -0.4]), 0, 0]
    p[`${n}k`] = [via(q, [0, 1.1], [0.25, 1.75], [0.6, 1.0], [0.84, 0.05], [1, 0]), 0, 0]
  }
  for (const [i, n] of HIND.entries()) {
    p[n] = [via(q, [0, 0.95], [0.3, 1.1], [0.62, 0.75 - i * 0.12], [0.9, -0.45], [1, -0.6]), 0, 0]
    p[`${n}k`] = [via(q, [0, 0.05], [0.4, 0.4], [0.7, 0.9], [1, 0.35]), 0, 0]
  }
  p.neck[0] = via(q, [0, -0.1], [0.3, 0.3], [0.65, 0.2], [0.9, -0.28], [1, -0.05])
  p.head[0] = via(q, [0, -0.1], [0.5, -0.25], [0.9, 0.1], [1, 0])
  p.tail[0] = 0.7
  // Out to the side it throws its whole body over.
  const way = Math.atan2(a.x - a.sx, a.z - a.sz) - dir
  p.body[2] += -sin(way) * 0.42 * sin(q * PI)
  return 0
}

/** It wants nobody on its back: runs in arcs, stops, throws up its hind legs, stands on them. */
export function buckPose(p: Angles, c: Extract<Act, { k: 'cling' }>, clock: number): number {
  const wild = bolts(c.t) ? 0.35 : 1
  const s = sin(clock * 9.5)
  const [kick, rear] = [max(0, s) * wild, max(0, -s) * wild]
  p.body[0] += 0.42 * kick - 0.4 * rear
  p.body[2] += -c.side * 0.2 - c.tip * 0.16
  p.body[1] += c.side * 0.16 * sin(clock * 5)
  p.neck = [0.65 * kick - 0.15 * rear + 0.12, c.side * 0.4, 0]
  p.head = [0.35 * kick - 0.3 + sin(clock * 21) * 0.1, c.side * 0.25, sin(clock * 17) * 0.14]
  if (wild === 1) {
    for (const [i, n] of HIND.entries()) {
      p[n] = [1.45 * kick * (i ? 0.85 : 1) + 0.35 * rear, 0, 0]
      p[`${n}k`] = [-0.1 * kick + 0.5 * rear, 0, 0]
    }
    for (const [i, n] of FORE.entries()) {
      p[n] = [-0.42 * kick - 1.15 * rear * (i ? 0.8 : 1), 0, 0]
      p[`${n}k`] = [1.3 * rear, 0, 0]
    }
  }
  p.tail = [0.9, s * 0.5, 0]
  return (0.17 * kick + 0.2 * rear) * wild
}

/** Pulled up hard, it sits back on its haunches and slides. `q`: how hard. */
export function brakePose(p: Angles, q: number): number {
  p.body[0] = lerp(p.body[0], -0.2, q)
  for (const n of FORE) {
    p[n] = [lerp(p[n][0], -0.72, q), 0, 0]
    p[`${n}k`] = [lerp(p[`${n}k`][0], 0.05, q), 0, 0]
  }
  for (const [i, n] of HIND.entries()) {
    p[n] = [lerp(p[n][0], -0.78 + i * 0.18, q), 0, 0]
    p[`${n}k`] = [lerp(p[`${n}k`][0], 0.35, q), 0, 0]
  }
  p.neck[0] = lerp(p.neck[0], -0.32, q)
  p.head[0] = lerp(p.head[0], 0.42, q)
  return -0.09 * q
}

/** Arts for which its kind has a pose already, and which moment there belongs to which one here. */
const LIKE: Partial<Record<ArtId, [ArtId, [number, number][]]>> = {
  runnerKick: ['talons', [[0, 0.1], [0.17, 0.4], [0.48, 0.7]]],
  pinch: ['pincer', [[0, 0.1], [0.2, 0.5], [0.52, 0.85]]],
  venom: ['sting', [[0, 0.1], [0.26, 0.7], [0.62, 1.1]]],
  tuskSweep: ['tusks', [[0, 0.2], [0.36, 0.72], [0.86, 1.1]]],
  paw: ['claws', [[0, 0.2], [0.2, 0.55], [0.52, 0.9], [0.82, 1.12]]],
  bearStand: ['bearRoar', [[0, 0], [0.42, 0.95], [0.96, 1.39], [1.02, 1.5], [1.4, 1.9]]],
  heave: ['antlers', [[0, 0.2], [0.25, 0.55], [0.62, 0.84]]],
  tuskFlick: ['toss', [[0, 0.15], [0.17, 0.46], [0.46, 0.74]]],
  packCall: ['howl', [[0, 0], [0.22, 0.3], [0.78, 1.35], [0.95, 1.5]]],
}
/** The pose of a wild one that comes closest to what it is doing now, and its moment. */
export function likeWild(act: Act): { art: ArtId; t: number } | null {
  if (act.k !== 'cast') return null
  const [art, keys] = LIKE[act.art] ?? []
  if (!art || !keys) return null
  let i = 1
  while (i < keys.length - 1 && act.t > keys[i][0]) i++
  const [[a, x], [b, y]] = [keys[i - 1], keys[i]]
  return { art, t: lerp(x, y, clamp((act.t - a) / (b - a))) }
}
/** The rest of what it does for whoever sits on it. Laid over its gait. */
export function artPose(p: Angles, act: Extract<Act, { k: 'cast' }>, clock: number): number {
  const t = act.t
  switch (act.art) {
    case 'hindKick': {
      const up = via(t, [0, 0], [0.14, 1], [0.34, 1], [0.6, 0])
      const out = via(t, [0, 0], [0.13, -0.5], [0.23, 1], [0.34, 1], [0.55, 0])
      p.body[0] = 0.46 * up
      p.neck[0] = 0.5 * up
      p.head[0] = -0.2 * up
      for (const n of FORE) {
        p[n] = [-0.46 * up, 0, 0]
        p[`${n}k`] = [0.05, 0, 0]
      }
      for (const [i, n] of HIND.entries()) {
        p[n] = [(out > 0 ? 1.35 : 0.9) * out - i * 0.1 * up, 0, 0]
        p[`${n}k`] = [out > 0 ? -0.12 * out : -2.2 * out, 0, 0]
      }
      p.tail[0] = 1.1 * up
      return 0.2 * up
    }
    case 'crownCharge': {
      const q = via(t, [0, 0], [0.12, 1], [1.2, 1], [1.34, 0])
      p.neck[0] = lerp(p.neck[0], 0.62, q)
      p.head[0] = lerp(p.head[0], 0.5 + sin(clock * 24) * 0.03, q)
      p.body[0] += 0.09 * q
      return -0.03 * q
    }
    case 'prick': {
      const q = via(t, [0, 0], [0.08, 0.7], [0.17, 1], [0.44, 0])
      p.neck[0] = 0.72 * q
      p.head[0] = via(t, [0, 0], [0.1, 0.75], [0.17, 0.6], [0.26, -0.3], [0.44, 0])
      p.body[0] = 0.12 * q
      for (const n of FORE) p[n] = [-0.8 * q, 0, 0]
      for (const n of HIND) p[n] = [0.8 * q, 0, 0]
      return 0.06 * q
    }
    case 'berserk': {
      p.neck[0] = 0.48 + sin(clock * 15) * 0.16
      p.neck[1] = sin(clock * 11) * 0.42
      p.head[0] = 0.25
      p.body[2] += sin(clock * 11) * 0.08
      return 0
    }
    case 'maul':
    case 'frostBite': {
      const q = via(t, [0, 0], [0.05, 0.4], [0.15, 1], [0.42, 0.8], [0.5, 0])
      const shake = t > 0.15 && t < 0.46 ? sin((t - 0.15) * 40) : 0
      p.neck = [0.35 * q, shake * 0.5, 0]
      p.head = [-0.3 * q, shake * 0.35, shake * 0.4]
      p.body[1] += shake * 0.08
      if (t < 0.2) {
        p.body[0] = -0.12 * q
        for (const n of FORE) p[n] = [-1.05 * q, 0, 0]
        for (const n of HIND) p[n] = [0.9 * q, 0, 0]
        return 0.12 * q
      }
      return -0.03 * q
    }
    case 'trampleOn': {
      // Every step comes down like a hammer.
      const q = ((t - 0.3) / 0.43) % 1
      const up = t < 0.3 ? smoothstep(0, 0.25, t) : q < 0.75 ? smoothstep(0.1, 0.7, q) : 1 - (q - 0.75) / 0.25
      p.body[0] = -0.15 * up + 0.05
      p.neck[0] += -0.16 * up
      p.head[0] = -0.7 - 0.3 * up
      for (const [i, n] of FORE.entries()) {
        p[n] = [-0.75 * up * (i ? 0.75 : 1), 0, 0]
        p[`${n}k`] = [1.2 * up, 0, 0]
      }
      return 0.07 * up
    }
  }
  return 0
}

/** It has had enough and lies on its side, breathing. */
export function downPose(p: Angles, h: number, wide: number, clock: number): number {
  for (const n of FORE) {
    p[n] = [-0.95, 0, 0]
    p[`${n}k`] = [1.5, 0, 0]
  }
  for (const n of HIND) {
    p[n] = [-0.6, 0, 0]
    p[`${n}k`] = [1.25, 0, 0]
  }
  p.body = [0, 0, 0.32 + sin(clock * 1.5) * 0.02]
  p.neck = [0.85 + sin(clock * 1.5) * 0.04, 0.3, 0]
  p.head = [0.35 + sin(clock * 1.5 + 0.7) * 0.05, 0, 0.2]
  return -(h - wide * 1.2) * 0.86
}
