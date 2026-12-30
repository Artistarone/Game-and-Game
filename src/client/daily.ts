// How a body moves through an ordinary day: at work, by the water, and when it says something without words.
// Angles as in moves.ts: x lifts a limb forward when negative, y turns it about the upright, z spreads it from the side.

import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { Mime } from '../sim/talk.ts'
import type { Toil } from '../sim/world.ts'
import type { Act } from '../sim/world.ts'
import { STAND, type Spec } from './moves.ts'
import type { Prop } from './tools.ts'

/** Seconds that one stroke of each kind of work takes. */
export const BEAT: Record<Toil, number> = { forge: 0.72, hoe: 1.05, stir: 1.5, stoke: 1.3, knead: 0.8, sew: 1.15, sow: 0.38, reap: 0.7, pick: 0.62, paint: 0.62 }
/** The moment in a stroke at which it makes itself heard. */
export const LANDS_AT: Record<Toil, number> = { forge: 0.6, hoe: 0.58, stir: 0.3, stoke: 0.4, knead: 0.45, sew: 0.5, sow: 0.3, reap: 0.5, pick: 0.4, paint: 0.12 }
const CLAPS = (Math.PI * 2) / 14
/** Counts the strokes of whatever the hands are at, so that each of them can be heard. */
export const strokeOf = (a: Act): number => (a.k === 'toil' ? Math.floor(a.t / BEAT[a.what] - LANDS_AT[a.what]) : a.k === 'mime' && a.what === 'clap' ? Math.floor(a.t / CLAPS - 0.25) : -1)
/** What the right hand holds meanwhile. */
export const HELD: Partial<Record<Toil, Prop>> = { forge: 'mallet', hoe: 'hoe', stir: 'ladle', sew: 'needle', paint: 'brush' }

const both = (x: [number, number, number], fore: [number, number, number], hand?: [number, number, number]): Spec => ({
  armR: x, armL: [x[0], -x[1], -x[2]], foreR: fore, foreL: [fore[0], -fore[1], -fore[2]], ...(hand ? { handR: hand, handL: [hand[0], -hand[1], -hand[2]] } : {}),
})
const wave = (t: number, rate: number, at = 0) => Math.sin(t * rate + at)
/** Up, down hard, and a moment's rest. */
const strike = (u: number): [number, number] => [smoothstep(0, 0.46, u) * (1 - smoothstep(0.5, 0.6, u)), smoothstep(0.5, 0.6, u) * (1 - smoothstep(0.78, 1, u))]
const CROUCH: Spec = { legL: [-1.3, 0.2, 0.18], shinL: [1.6, 0, 0], footL: [-0.3, 0, 0], legR: [-0.5, -0.2, -0.16], shinR: [1.75, 0, 0], footR: [0.3, 0, 0], y: -0.4 }
const KNEEL: Spec = { legL: [-1.5, 0, 0.16], shinL: [1.57, 0, 0], footL: [0, 0, 0], legR: [-0.22, 0, -0.14], shinR: [1.72, 0, 0], footR: [0.6, 0, 0], y: -0.44 }

/** `low` is work on the ground. */
export function toiling(what: Toil, t: number, len: number, low = false): Spec {
  const u = (t % BEAT[what]) / BEAT[what]
  const w = t * ((Math.PI * 2) / BEAT[what])
  if (what === 'forge') {
    // The left holds the work, the right beats it.
    const [up, hit] = strike(u)
    return {
      ...STAND, y: -0.07 - hit * 0.03, hips: [0, -0.12, 0], spine: [0.2 - up * 0.1 + hit * 0.12, -0.1 * up, 0], chest: [0.16 + hit * 0.08, 0.05 - 0.14 * up, 0], head: [0.24, 0.14 * up, 0],
      armR: [-0.42 - 1.0 * up - 0.1 * hit, 0.1, -0.2 - 0.12 * up], foreR: [-0.95 - 0.75 * up + 0.1 * hit, 0, 0.1], handR: [0.62 - 0.5 * up + 0.12 * hit, 0, 0], armL: [-0.55, -0.1, 0.12], foreL: [-0.8, 0, -0.3], handL: [0.3, 0, 0],
    }
  }
  if (what === 'hoe') {
    const [up, hit] = strike(u)
    return {
      ...STAND, y: -0.1 - hit * 0.06, hips: [0.05, -0.2, 0], spine: [0.24 - up * 0.2 + hit * 0.26, 0, 0], chest: [0.16 - up * 0.14 + hit * 0.14, 0, 0], head: [0.12 + hit * 0.02, 0.2, 0],
      armR: [-0.62 - up * 1.25 - hit * 0.1, 0, -0.05], foreR: [-0.7 - up * 0.55 + hit * 0.34, 0, 0], handR: [0.36 - up * 0.1 + hit * 0.42, 0, 0], grip: 1,
    }
  }
  if (what === 'stir') {
    const [a, b] = [Math.cos(w), Math.sin(w)]
    return {
      ...CROUCH, spine: [0.34, -0.12 + a * 0.04, 0], chest: [0.2, a * 0.08, 0], head: [0.18 + b * 0.03, 0.08, 0],
      armR: [-0.86 + b * 0.12, -0.05 + a * 0.12, 0.02], foreR: [-0.62 - b * 0.16, 0, 0.1], handR: [0.95, 0, a * 0.2], armL: [-0.95, 0.05, 0.12], foreL: [-1.1, 0, -0.25],
    }
  }
  if (what === 'stoke') {
    // Leans on the bellows and lets them rise again.
    const q = 0.5 - 0.5 * Math.cos(w)
    return { ...KNEEL, y: -0.4 - q * 0.06, spine: [0.28 + q * 0.2, 0, 0], chest: [0.16 + q * 0.14, 0, 0], head: [-0.05 - q * 0.1, 0, 0], ...both([-1.05 + q * 0.32, 0.12, -0.06], [-0.85 + q * 0.5, 0, 0], [0.4, 0, 0]) }
  }
  if (what === 'knead') {
    const q = 0.5 - 0.5 * Math.cos(w)
    const s = Math.floor(t / BEAT.knead) % 2 ? 1 : -1
    return { ...STAND, y: -0.08, z: 0.02 + q * 0.03, spine: [0.32 + q * 0.12, s * 0.06 * q, 0], chest: [0.2 + q * 0.1, s * 0.1 * q, 0], head: [0.26, 0, 0], ...both([-0.72 - q * 0.14, 0.16, 0.05], [-0.72 + q * 0.42, 0, 0.12], [0.5, 0, 0]) }
  }
  if (what === 'sew') {
    // In at the cloth, and a long pull outwards.
    const q = smoothstep(0.12, 0.62, u) * (1 - smoothstep(0.72, 1, u))
    return { ...STAND, hips: [0, 0, 0], spine: [0.16, 0, 0], chest: [0.14, -0.08 * q, 0], head: [0.42 - q * 0.08, -0.1 * q, 0], armL: [-0.52, -0.3, 0.1], foreL: [-1.45, 0, 0], handL: [0.2, 0, 0], armR: [-0.5 - q * 0.42, 0.34 - q * 0.75, -0.08 - q * 0.42], foreR: [-1.5 + q * 0.1, 0, 0], handR: [0.5, 0, 0] }
  }
  if (what === 'paint') {
    // One stroke this way, the next one back, from the top down. Every few strokes a step back to look.
    const way = Math.floor(t / BEAT.paint) % 2 ? 1 : -1
    const go = way * (smoothstep(0.08, 0.86, u) * 2 - 1)
    const down = clamp(t / len)
    const off = 1 - smoothstep(0, 0.1, u) * (1 - smoothstep(0.9, 1, u))
    if (low) return { ...CROUCH, y: -0.44, spine: [0.5 + go * 0.03, go * 0.1, 0], chest: [0.3, go * 0.12, 0], head: [0.12, go * 0.1, 0], armR: [-0.85 - down * 0.2, 0.08 + go * 0.42, 0], foreR: [-0.35 - off * 0.2, 0, 0], handR: [0.5, 0, go * 0.3], armL: [-0.7, 0.1, 0.16], foreL: [-0.7, 0, -0.1] }
    const look = clamp((down - 0.93) / 0.07)
    return {
      ...STAND, y: -0.03 - down * 0.05, z: -0.05 * look, spine: [0.02 + down * 0.16 - look * 0.12, go * 0.07, 0], chest: [0.02 + down * 0.08 - look * 0.08, -0.12 + go * 0.15, 0], head: [lerp(-0.16, 0.2, down) - look * 0.14, 0.05 + go * 0.08, look * 0.12],
      armR: [lerp(-1.62, -0.72, down) + off * 0.1, 0.02 + go * 0.36, -0.1], foreR: [-0.62 - off * 0.22, 0, 0], handR: [0.62, 0, go * 0.3], armL: [-0.5, -0.28, 0.12], foreL: [-1.32, 0, 0], handL: [0.1, 0, 0],
    }
  }
  if (what === 'sow') {
    // Out of the crook of the arm, and a wide throw.
    const q = 0.5 - 0.5 * Math.cos(w)
    return { ...STAND, y: -0.12, spine: [0.3, 0.12 - q * 0.3, 0], chest: [0.16, 0.16 - q * 0.36, 0], head: [0.24, 0, 0], armL: [-0.45, -0.35, 0.1], foreL: [-1.55, 0, 0], armR: [-0.55 - q * 0.25, 0.75 - q * 1.5, -0.05 - q * 0.3], foreR: [-1.3 + q * 0.95, 0, 0], handR: [0.2, 0, 0] }
  }
  if (what === 'reap') {
    const down = smoothstep(0, 0.42, u) * (1 - smoothstep(0.7, 1, u))
    const pull = smoothstep(0.45, 0.7, u)
    return { ...CROUCH, y: -0.24 - down * 0.2, spine: [0.42 + down * 0.2, 0, 0], chest: [0.24, 0, 0], head: [0.04, 0, 0], armR: [-0.85 - down * 0.3 + pull * 0.3, 0.1, 0.02], foreR: [-0.35 - pull * 0.95, 0, 0], handR: [0.5, 0, 0], armL: [-0.75 - down * 0.25, -0.05, 0], foreL: [-0.5 - pull * 0.4, 0, 0] }
  }
  // A hand goes out, closes, and comes back.
  const q = Math.sin(Math.min(1, len < 1 ? t / len : u) * Math.PI)
  return { ...STAND, y: -0.05, spine: [0.1 + q * 0.14, 0.1 * q, 0], chest: [0.06 + q * 0.1, 0.26 * q, 0], head: [0.1, -0.24 * q, 0], armR: [-0.3 - q * 0.85, 0.05, -0.12], foreR: [-1.35 + q * 0.95, 0, 0], handR: [0.3, 0, 0], armL: [0.05, 0, 0.24], foreL: [-0.55, 0, 0] }
}

/** Throws the line, waits, and pulls. `t` counts from the throw, the bite comes at `bite`. */
export function angling(t: number, bite: number, clock: number): Spec {
  const hold: Spec = { ...STAND, hips: [0, -0.2, 0], spine: [0.04 + wave(clock, 1.3) * 0.012, 0, 0], chest: [0.02, 0.06, 0], head: [0.16, 0.16, 0], armR: [-0.42, 0.22, -0.16], foreR: [-1.12, 0, 0.1], handR: [0.72 + wave(clock, 0.9) * 0.02, 0, 0], armL: [-0.55, -0.3, 0.08], foreL: [-1.2, 0, 0], grip: 0.9 }
  if (t < -0.92) return { ...hold, y: -0.1, spine: [-0.22, 0, 0], chest: [-0.2, 0, 0], head: [0, 0.1, 0], armR: [-1.1, 0.12, -0.2], foreR: [-1.75, 0, 0], handR: [0.5, 0, 0], grip: 0.9 }
  if (t < -0.56) return { ...hold, spine: [-0.12, -0.22, 0], chest: [-0.12, -0.3, 0], head: [0.05, 0.5, 0], armR: [-1.95, -0.35, -0.25], foreR: [-1.35, 0, 0], handR: [0.15, 0, 0], armL: [-0.9, 0.1, 0.3], foreL: [-0.8, 0, 0], grip: 0 }
  if (t < -0.12) return { ...hold, legL: [-0.7, 0, 0.12], shinL: [0.75, 0, 0], legR: [0.45, -0.1, -0.14], y: -0.12, z: 0.06, spine: [0.22, 0.1, 0], chest: [0.12, 0.16, 0], head: [0, -0.1, 0], armR: [-1.12, 0.05, -0.06], foreR: [-0.3, 0, 0], handR: [0.95, 0, 0], armL: [0.1, 0, 0.4], foreL: [-0.8, 0, 0], grip: 0 }
  if (t < bite) return hold
  // Something tugs at the other end.
  const k = wave(clock, 31) * 0.05
  return { ...hold, y: -0.1, spine: [-0.02 + k, 0, 0], chest: [0.02, 0.06, 0], armR: [-0.6 + k, 0.2, -0.16], foreR: [-0.95, 0, 0.1], handR: [0.82 + k * 2, 0, 0] }
}

/** `yaw` turns the whole body, so a dancer may turn round. */
export function miming(what: Mime, t: number, len: number): Spec {
  const q = Math.sin(clamp(t / len) * Math.PI)
  const quick = clamp(t / 0.3) * clamp((len - t) / 0.3)
  if (what === 'wave') return { ...STAND, spine: [0, 0, 0.05 * quick], chest: [0, 0, 0.04], head: [-0.06, 0, -0.06], armR: [lerp(0, -2.75, quick), 0, -0.3], foreR: [-0.35, 0, wave(t, 11) * 0.5 * quick], handR: [0, 0, 0], armL: [0.05, 0, 0.24], foreL: [-0.4, 0, 0] }
  if (what === 'bow') {
    const d = smoothstep(0, 0.4, t) * (1 - smoothstep(len - 0.6, len, t))
    return { legL: [-0.1 - d * 0.2, 0.1, 0.06], shinL: [0.1, 0, 0], legR: [-0.02 - d * 0.2, -0.1, -0.06], shinR: [0.1, 0, 0], hips: [d * 0.35, 0, 0], y: 0, z: -d * 0.1, spine: [d * 0.42, 0, 0], chest: [d * 0.3, 0, 0], head: [d * 0.35, 0, 0], armR: [lerp(0, -0.35, d), 0, -0.1], foreR: [-0.25, 0, 0.1], armL: [lerp(0, -0.35, d), 0, 0.1], foreL: [-0.25, 0, -0.1] }
  }
  if (what === 'dance') {
    // Two beats to a step: hips lead, arms answer, and now and then a turn.
    const b = t * Math.PI * 2 * 1.05
    const [s, c] = [Math.sin(b), Math.cos(b)]
    const bar = Math.floor(t / 3.8)
    const spin = bar % 2 ? smoothstep(0.1, 0.62, (t % 3.8) / 3.8) * Math.PI * 2 * (bar % 4 === 1 ? 1 : -1) : 0
    const high = bar % 3 === 2 ? 0.8 : 0
    return {
      legL: [-0.2 - Math.max(0, s) * 0.62, 0.12, 0.14], shinL: [0.25 + Math.max(0, s) * 0.95, 0, 0], footL: [Math.max(0, s) * 0.4, 0, 0], legR: [-0.2 - Math.max(0, -s) * 0.62, -0.12, -0.14], shinR: [0.25 + Math.max(0, -s) * 0.95, 0, 0], footR: [Math.max(0, -s) * 0.4, 0, 0],
      hips: [0, s * 0.22, s * 0.13], spine: [0.04, -s * 0.16, -s * 0.12], chest: [0.02, -s * 0.18, s * 0.08], head: [-0.05 + Math.abs(c) * 0.06, s * 0.2, s * 0.1], y: -0.07 + Math.abs(c) * 0.055,
      armL: [-1.15 - high - s * 0.55, -0.2, 0.42 + c * 0.14], foreL: [-1.05 - s * 0.35, 0, 0], armR: [-1.15 - high + s * 0.55, 0.2, -0.42 + c * 0.14], foreR: [-1.05 + s * 0.35, 0, 0], handR: [0, 0, 0], yaw: spin || 0.0001,
    }
  }
  if (what === 'cheer') {
    const j = Math.abs(wave(t, 8.5))
    return { ...STAND, y: -0.1 * (1 - j), lift: Math.max(0, j - 0.3) * 0.2 * quick, spine: [-0.1, 0, 0], chest: [-0.16, 0, 0], head: [-0.24, 0, 0], ...both([lerp(0, -2.6 - j * 0.25, quick), 0, -0.36], [-0.35 - (1 - j) * 0.7, 0, 0], [0, 0, 0]) }
  }
  if (what === 'clap') {
    const c = 0.5 + 0.5 * wave(t, 14)
    return { ...STAND, spine: [0.02, 0, 0], chest: [0, 0, 0], head: [-0.06, 0, wave(t, 3.5) * 0.05], ...both([-0.82, 0.12 + c * 0.24, 0.02], [-1.1, 0, 0.12 + c * 0.22], [0, 0, 0]) }
  }
  if (what === 'laugh') {
    const s = Math.abs(wave(t, 12)) * quick
    return { ...STAND, spine: [-0.08 + s * 0.05, 0, 0], chest: [-0.16 * quick + s * 0.09, 0, 0], head: [-0.3 * quick + s * 0.06, 0, 0.05], armL: [-0.5, -0.42, 0.12], foreL: [-1.7, 0, 0], armR: [0.1, 0, -0.42], foreR: [-1.2, 0, 0.35], handR: [0, 0, 0], y: -0.05 - s * 0.012 }
  }
  if (what === 'cower') return { ...CROUCH, y: -0.42 + wave(t, 26) * 0.004, spine: [0.55, 0, 0], chest: [0.42, 0, 0], head: [0.5, 0, 0], ...both([-2.35, 0.5, -0.05], [-2.0, 0, 0], [0, 0, 0]) }
  if (what === 'yield') return { ...KNEEL, spine: [0.04, 0, 0], chest: [0, 0, 0], head: [0.3 * q, 0, 0], ...both([-2.5, 0, -0.42], [-0.75, 0, 0], [0, 0, 0]) }
  return {}
}
/** On a chair, hands on the thighs. */
export const seated = (clock: number): Spec => ({
  y: -0.37, z: -0.04, hips: [0, 0, 0], spine: [0.05, 0, 0], chest: [0.05 + wave(clock, 1.5) * 0.02, 0, 0], head: [0, wave(clock, 0.31) * 0.3 * Math.max(0, wave(clock, 0.17)), 0],
  legL: [-1.5, 0.12, 0.08], shinL: [1.5, 0, 0], footL: [0, 0, 0], legR: [-1.42, -0.16, -0.08], shinR: [1.3, 0, 0], footR: [0.1, 0, 0], armL: [-0.42, 0, 0.18], foreL: [-0.95, 0, -0.18], armR: [-0.42, 0, -0.18], foreR: [-0.95, 0, 0.18], handR: [0.5, 0, 0], grip: 0,
})
