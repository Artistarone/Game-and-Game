// How the animals across the sea move: on two legs, on eight, on none.

import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { Act, Animal } from '../sim/world.ts'
import type { V3 } from './geo.ts'
import { NAMES, type Bone } from './skin.ts'

export type Angles = Record<Bone, V3>
/** From one value to another between moments. */
export const via = (t: number, ...keys: [number, number][]) => {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smoothstep(keys[i - 1][0], keys[i][0], t))
  return keys[keys.length - 1][1]
}
export const zero = (): Angles => Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles
const { sin, cos, PI, max, min, abs } = Math

/** The running bird. Gives how far the body is raised. */
export function birdPose(p: Angles, a: Animal, phase: number, clock: number, act?: Act): number {
  const go = clamp(a.speed / 1.6)
  const run = smoothstep(2.2, 6.5, a.speed)
  const flap = sin(clock * 21) * 0.12 * run
  p.fl = [0, -0.25 * run, 0.42 * run + flap + 0.03]
  p.fr = [0, 0.25 * run, -0.42 * run - flap - 0.03]
  p.flk = [0, -0.35 * run, 0.2 * run + flap]
  p.frk = [0, 0.35 * run, -0.2 * run - flap]
  p.tail[0] = 0.08 + 0.16 * run + sin(clock * 2.3) * 0.05
  let up = 0
  for (const [n, k] of [['bl', 0], ['br', PI]] as ['bl' | 'br', number][]) {
    const s = sin(phase + k)
    const lift = max(0, cos(phase + k))
    p[n] = [-s * lerp(0.5, 0.86, run) * go + lift * 0.5 * go, 0, 0]
    p[`${n}k`] = [-lift * lerp(0.95, 1.7, run) * go, 0, 0]
  }
  up += (abs(sin(phase)) * 0.04 + max(0, sin(phase * 2 + 0.6)) * 0.12 * run) * go
  p.body = [0.05 * go + 0.1 * run, 0, sin(phase) * 0.05 * go]
  // The head keeps still while everything below it hurries.
  p.neck[0] = 0.22 * run + sin(phase * 2) * 0.07 * go
  p.head[0] = -0.3 * run - sin(phase * 2) * 0.07 * go
  if (a.st === 'graze' || a.st === 'eat') {
    const peck = max(0, sin(clock * 4.4)) ** 4
    p.neck[0] = 1.75 + peck * 0.16
    p.head[0] = 0.5 + peck * 0.1
    p.body[0] = 0.16
  } else if (go < 0.1) {
    // Short, sudden looks to either side.
    const look = sin(Math.floor(clock * 0.7) * 2.4 + a.tint * 9)
    p.head[1] = look * 0.7
    p.neck[1] = look * 0.25
  }
  if (a.st === 'rest') {
    p.body[0] = 0
    p.bl = p.br = [1.0, 0, 0]
    p.blk = p.brk = [-2.35, 0, 0]
    p.neck[0] = 0.12
    p.head = [0.1, sin(clock * 0.4) * 0.3, 0]
    return -0.72
  }
  if (a.st === 'recover') p.neck[0] = 0.5
  const c = a.cast
  if (c?.art === 'talons') {
    const q = via(c.t, [0, 0], [0.26, 1], [0.36, 1], [0.44, -1], [0.56, -0.8], [0.7, 0])
    p.body[0] = -0.3 * abs(q)
    p.br = [q > 0 ? 0.5 * q : 1.75 * q, 0, 0]
    p.brk = [q > 0 ? -1.9 * q : 0.35, 0, 0]
    p.bl = [0.3 * abs(q), 0, 0]
    p.fl = [0, -0.3, 1.1 * abs(q) + sin(clock * 30) * 0.1]
    p.fr = [0, 0.3, -1.1 * abs(q) - sin(clock * 30) * 0.1]
    p.neck[0] = -0.2 * abs(q)
    return 0.05 * abs(q)
  }
  if (act?.k === 'leap') {
    // On spread wings, legs drawn up, and down again with both feet first.
    const q = clamp(act.t / act.len)
    const open = via(q, [0, 0.5], [0.16, 1], [0.8, 1], [1, 0.4])
    const beat = sin(clock * 17) * 0.16 * open
    p.fl = [0, -0.25, 1.35 * open + beat]
    p.fr = [0, 0.25, -1.35 * open - beat]
    p.flk = [0, -0.2, 0.35 * open + beat]
    p.frk = [0, 0.2, -0.35 * open - beat]
    for (const [i, n] of (['bl', 'br'] as const).entries()) {
      p[n] = [via(q, [0, 0.9], [0.3, 0.55], [0.7, 0.3], [0.92, -0.75], [1, -0.4]) - i * 0.18, 0, 0]
      p[`${n}k`] = [via(q, [0, -0.3], [0.3, -1.5], [0.7, -1.3], [0.92, -0.1], [1, -0.3]), 0, 0]
    }
    p.body[0] = via(q, [0, -0.2], [0.3, 0.1], [0.8, 0.14], [1, 0.3])
    p.neck[0] = 0.42
    p.head[0] = -0.45
    p.tail[0] = 0.45
    return 0
  }
  if (act?.k === 'cling') {
    const s = sin(clock * 10)
    p.fl = [0, -0.2, 0.7 + s * 0.55]
    p.fr = [0, 0.2, -0.7 - s * 0.55]
    p.body[0] += s * 0.22
    p.body[2] += -act.side * 0.22 - act.tip * 0.14
    p.neck = [0.2 + s * 0.45, act.side * 0.6, 0]
    p.head[2] = sin(clock * 19) * 0.3
    return up + max(0, s) * 0.12
  }
  return up
}

/** Eight legs in two sets that take turns, two claws, and a tail with a will of its own. */
export function scorpionPose(p: Angles, a: Animal, phase: number, clock: number, act?: Act): number {
  const go = clamp(a.speed / 1.4)
  const s = sin(phase)
  const l = cos(phase)
  // Legs one and three of a side go with two and four of the other.
  for (const [one, two, k] of [['bl', 'blk', 1], ['br', 'brk', -1]] as [Bone, Bone, number][]) {
    const turn = (q: number) => q * 0.26 * go
    const lift = (q: number) => max(0, q) * 0.2 * go
    p[one] = [0, -turn(s), k * lift(l * k) + 0.015 * sin(clock * 2 + k)]
    p[two] = [0, turn(s) * 2, k * (lift(-l * k) - lift(l * k))]
  }
  const nip = max(0, sin(clock * 1.3 + a.tint * 7)) ** 8
  p.fl = [0.03 * sin(clock * 1.7), -0.12 - nip * 0.15, 0.06]
  p.fr = [0.03 * sin(clock * 1.7 + 1), 0.12 + nip * 0.15, -0.06]
  p.flk = [0, 0.2 + 0.1 * sin(clock * 1.1) - nip * 0.3, 0]
  p.frk = [0, -0.2 - 0.1 * sin(clock * 1.1 + 2) + nip * 0.3, 0]
  p.neck = [sin(clock * 1.6) * 0.05 + (a.foe !== null ? 0.08 : -0.05), sin(clock * 0.9) * 0.1, 0]
  p.head = [sin(clock * 1.6 + 0.8) * 0.07 + (a.foe !== null ? 0.1 : 0), 0, sin(clock * 0.7) * 0.06]
  p.body = [0, 0, sin(phase * 2) * 0.02 * go]
  let up = abs(l) * 0.02 * go
  const c = a.cast
  if (c?.art === 'pincer') {
    const q = via(c.t, [0, 0], [0.3, 1], [0.44, 1.05], [0.52, -0.6], [0.64, -0.55], [0.85, 0])
    p.fl = [0, 0.75 * max(0, q) + 0.42 * min(0, q), 0.1]
    p.fr = [0, -0.75 * max(0, q) - 0.42 * min(0, q), -0.1]
    p.flk = [0, -0.5 * q, 0]
    p.frk = [0, 0.5 * q, 0]
    p.body[0] = -0.1 * q
    p.neck[0] = -0.12 * q
  } else if (c?.art === 'sting') {
    const q = via(c.t, [0, 0], [0.4, 1], [0.62, 1.08], [0.7, -1], [0.86, -0.95], [1.1, 0])
    p.neck = [q > 0 ? -0.45 * q : -0.78 * q, 0, 0]
    p.head = [(q > 0 ? -0.3 * q : -0.62 * q) + (c.t < 0.66 ? sin(clock * 40) * 0.02 : 0), 0, 0]
    p.body[0] = q > 0 ? -0.08 * q : -0.16 * q
    p.fl[1] = 0.45
    p.fr[1] = -0.45
  } else if (a.st === 'rest') {
    p.neck = [-0.35, 0.5, 0]
    p.head = [-0.2, 0.3, 0]
    up = -0.13
  } else if (a.st === 'recover') p.neck[0] = -0.3
  if (act) {
    // With somebody on its back it carries the sting high above them, and brings it down wherever it is wanted.
    const strike = c?.art === 'sting' ? via(c.t, [0, 0], [0.5, 0.2], [0.7, 1], [0.86, 0.95], [1.1, 0]) : 0
    p.neck[0] -= 0.62 * (1 - strike)
    p.head[0] -= 0.2 * (1 - strike)
    if (c?.art === 'sting' && act.k === 'cast') {
      let d = act.dir - a.dir
      while (d > PI) d -= 2 * PI
      while (d < -PI) d += 2 * PI
      p.neck[1] = d * via(c.t, [0, 0], [0.4, 1], [0.9, 1], [1.1, 0])
    }
    if (act.k === 'cling') {
      const s = sin(clock * 12)
      p.body = [s * 0.14, s * 0.12, -act.side * 0.2 - act.tip * 0.12]
      p.neck = [-0.6 + s * 0.22, act.side * 0.6, 0]
      p.fl[1] = 0.4 + s * 0.4
      p.fr[1] = -0.4 - s * 0.4
      up += 0.05 + abs(s) * 0.05
    } else if (act.k === 'leap') p.body[2] -= sin(Math.atan2(act.x - act.sx, act.z - act.sz) - a.dir) * 0.2
  }
  return up
}

/** The one under the sand sways like grass and strikes like a whip. Four jaws open by `wide`. */
export function wormPose(p: Angles, a: Animal, clock: number): number {
  const c = a.cast
  let bend = 0
  let wide = 0.1 + 0.08 * sin(clock * 1.3)
  p.tail = [sin(clock * 0.8) * 0.06, sin(clock * 0.5) * 0.1, sin(clock * 0.62) * 0.09]
  p.neck = [sin(clock * 0.8 - 0.7) * 0.08, 0, sin(clock * 0.62 - 0.8) * 0.11]
  p.head = [sin(clock * 0.8 - 1.4) * 0.1, sin(clock * 0.45) * 0.22, 0]
  let up = sin(clock * 0.9) * 0.05
  const all = (q: number, h = 1) => {
    p.tail[0] += q * 0.42
    p.neck[0] += q * 0.5
    p.head[0] += q * 0.34 * h
  }
  switch (c?.art) {
    case 'gulp':
      bend = via(c.t, [0, 0], [0.45, -0.95], [0.7, -1.05], [0.81, 1.85], [1.1, 1.75], [1.35, 0.2])
      wide = via(c.t, [0, 0.1], [0.5, 1.1], [0.78, 1.15], [0.86, 0], [1.2, 0], [1.35, 0.1])
      break
    case 'spit':
      for (const at of [0.6, 0.95, 1.3]) bend += via(c.t - at, [-0.24, 0], [-0.07, -0.8], [0.03, 0.75], [0.12, 0])
      wide = 0.35 + max(0, bend) * 0.9
      break
    case 'sandBreath':
      bend = via(c.t, [0, 0], [0.95, -1.0], [1.15, -1.1], [1.26, 1.15], [2.0, 1.05], [2.3, 0])
      wide = via(c.t, [0, 0.1], [1.05, 0], [1.24, 1.35], [2.0, 1.3], [2.3, 0.1])
      p.head[1] = c.t > 1.24 ? sin(clock * 5) * 0.35 : 0
      break
    case 'dive':
      bend = via(c.t, [0, 0], [0.2, -0.4], [0.55, 1.6], [2.0, 0], [2.08, -0.25], [2.55, 0])
      wide = via(c.t, [0, 0.1], [0.4, 0], [2.0, 0.9], [2.2, 1.25], [2.55, 0.2])
      if (c.t > 2.05) up += via(c.t - 2.05, [0, 0.9], [0.12, 0.7], [0.45, 0])
      break
  }
  all(bend)
  if (a.st === 'recover') {
    all(0.55)
    wide = 0.3 + sin(clock * 7) * 0.08
  }
  for (const [b, x, y] of [['fl', -0.71, 0.56], ['fr', -0.71, -0.56], ['bl', 0.71, 0.56], ['br', 0.71, -0.56]] as [Bone, number, number][]) p[b] = [x * wide, y * wide, -y * 0.75 * wide]
  return up
}

/** On its belly: it throws itself forward, fat and content. */
export function sealPose(p: Angles, a: Animal, phase: number, clock: number): number {
  const go = clamp(a.speed / 1.2)
  const s = sin(phase * 2)
  p.body[0] = s * 0.17 * go
  p.neck[0] = -s * 0.2 * go - 0.12 * go + sin(clock * 1.4) * 0.03
  p.head[0] = -s * 0.06 * go
  p.tail[0] = -0.12 - s * 0.24 * go
  for (const [n, k] of [['fl', 1], ['fr', -1]] as ['fl' | 'fr', number][]) {
    p[n] = [0, k * s * 0.5 * go, -k * (0.08 + max(0, s) * 0.3 * go)]
    p[`${n}k`] = [0, 0, k * 0.14]
  }
  if (go < 0.1) {
    const mood = sin(clock * 0.23 + a.tint * 11)
    p.head[1] = sin(clock * 0.6) * 0.45
    if (mood > 0.55) {
      // Head and tail up, like a boat.
      p.body[0] = -0.08
      p.neck[0] = -0.42
      p.tail[0] = -0.62
    } else if (mood < -0.5) {
      // On its side, scratching.
      p.body[2] = 0.7
      p.fr = [0, -0.4, 0.5 + sin(clock * 9) * 0.18]
      p.neck[0] = 0.12
      return 0.04
    }
  }
  if (a.st === 'rest') {
    p.neck[0] = 0.34
    p.head = [0.1, 0.2, 0]
  }
  return max(0, s) * 0.08 * go
}

export function sharkPose(p: Angles, a: Animal, phase: number): number {
  p.body[1] = sin(phase) * 0.09
  p.tail[1] = sin(phase - 0.9) * 0.32
  p.bl[1] = sin(phase - 1.5) * 0.5
  p.fl[2] = 0.08 + sin(phase * 0.5) * 0.06
  p.fr[2] = -0.08 - sin(phase * 0.5) * 0.06
  const c = a.cast
  if (c?.art !== 'lunge') return 0
  const q = via(c.t, [0, 0], [0.62, -0.5], [0.72, 1], [1.05, 1], [1.2, 0])
  p.body[0] = via(c.t, [0, 0], [0.6, 0.18], [0.74, -0.5], [0.95, 0.1], [1.12, 0.45], [1.2, 0.1])
  p.head[0] = 0.75 * max(0, q)
  p.neck[0] = 0
  return q < 0 ? q * 0.4 : sin(clamp((c.t - 0.68) / 0.5) * PI) * 1.05
}

/** What the giant does that the old stones cannot. Null when it is something they share. */
export function giantArt(p: Angles, a: Animal, clock: number): number | null {
  const c = a.cast
  if (!c) return null
  const t = c.t
  const both = (x: number, z = 0, fore = -0.2) => {
    p.fl = [x, 0, z]
    p.fr = [x, 0, -z]
    p.flk = p.frk = [fore, 0, 0]
  }
  const knees = (q: number) => {
    p.bl = p.br = [-0.75 * q, 0, 0]
    p.blk = p.brk = [1.2 * q, 0, 0]
    return -0.34 * q
  }
  switch (c.art) {
    case 'snowball': {
      // Scoops up an armful, leans back, and lets it roll.
      const q = via(t, [0, 0], [0.38, 1], [0.6, 1], [0.86, -0.5], [0.97, 0.75], [1.25, 0.7], [1.6, 0])
      p.body = [0.85 * max(0, q) + 0.5 * min(0, q), via(t, [0, 0], [0.4, -0.5], [0.86, -0.4], [0.98, 0.3], [1.6, 0]), 0]
      both(via(t, [0, 0], [0.4, -0.75], [0.62, -0.9], [0.86, -2.2], [0.98, -1.2], [1.25, -1.1], [1.6, 0]), 0.06, -0.5)
      return knees(max(0, q) * 0.7)
    }
    case 'leapCrush': {
      if (t < 0.8) {
        both(0.75 * via(t, [0, 0], [0.5, 1]), 0.3, -0.3)
        p.body[0] = 0.42 * via(t, [0, 0], [0.5, 1])
        return knees(via(t, [0, 0], [0.5, 1.25], [0.8, 1.35]))
      }
      if (t < 1.4) {
        const f = (t - 0.8) / 0.6
        both(-2.7, -0.25, -0.5)
        p.bl = [0.35, 0, 0.12]
        p.br = [-0.5, 0, -0.12]
        p.blk = p.brk = [0.9, 0, 0]
        p.body[0] = lerp(-0.35, 0.3, f)
        return sin(f * PI) * 3
      }
      both(-0.45, 0.35, -0.2)
      p.body[0] = 0.75
      return knees(via(t, [1.4, 1.35], [1.7, 0.6]))
    }
    case 'frostBreath': {
      const q = via(t, [0, 0], [0.7, -1], [1.02, -1.1], [1.14, 1], [2.85, 1], [3.1, 0])
      p.body[0] = 0.34 * q
      p.neck[0] = 0.3 * q
      p.head = [0.1 * q, t > 1.1 ? sin(clock * 2.6) * 0.32 : 0, 0]
      both(q < 0 ? 0.6 * -q : 0.35, q < 0 ? 0.7 * -q : 0.5, -0.75)
      return q > 0 ? knees(0.4 * q) + sin(clock * 38) * 0.008 : 0
    }
    case 'whiteout': {
      const q = via(t, [0, 0], [0.8, -1], [1.3, -1.1], [1.42, 1], [1.8, 0.9], [2, 0])
      both(q < 0 ? -1.2 * -q : -0.4, q < 0 ? -0.5 * -q : 1.35 * q, q < 0 ? -1.6 * -q : -0.3)
      p.body[0] = q < 0 ? 0.5 * -q : -0.4 * q
      p.neck[0] = q < 0 ? 0.35 * -q : -0.5 * q
      return q < 0 ? knees(0.6 * -q) : 0.08 * q + sin(clock * 36) * 0.012
    }
  }
  return null
}
/** Cross-legged on the ice, hands on its knees. */
export function giantRest(p: Angles, clock: number): number {
  const b = sin(clock * 1.1)
  p.bl = [-1.45, 0.5, 0.35]
  p.br = [-1.45, -0.5, -0.35]
  p.blk = [1.75, 0, -0.5]
  p.brk = [1.75, 0, 0.5]
  p.fl = [-0.62 + b * 0.02, 0, 0.12]
  p.fr = [-0.62 + b * 0.02, 0, -0.12]
  p.flk = p.frk = [-0.75, 0, 0]
  p.body = [0.14 + b * 0.015, 0, 0]
  p.head = [0.24 + b * 0.03, sin(clock * 0.3) * 0.25, 0]
  return -1.12
}
