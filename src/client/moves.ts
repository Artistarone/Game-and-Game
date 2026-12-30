// How a body moves in a fight. Every stroke and art is a handful of poses with the moment each is reached.
// Angles: x lifts a limb forward when negative, y turns it about the upright, z spreads it from the side.
// A thing in the hand points up when the forearm points forward, and along the arm when the wrist gives by about 1.4.

import type { ArtId } from '../sim/arts.ts'
import type { BoneName } from './body.ts'
import type { V3 } from './geo.ts'

export interface Spec extends Partial<Record<BoneName, V3>> {
  y?: number
  z?: number
  pitch?: number
  yaw?: number
  /** Metres off the ground. */
  lift?: number
  /** 1: the other hand holds on to the shaft too. */
  grip?: number
  /** How far a bow is drawn. */
  draw?: number
}
/** `i` gathers speed into the pose, as a blow does; `o` slows into it; `l` keeps an even pace. */
export type Key = [t: number, s: Spec, ease?: 'i' | 'o' | 'l']
export interface Move {
  keys: Key[]
  /** When the body is wound up: held there by those who give warning. */
  wind: number
  /** Legs run on by themselves. */
  run?: boolean
}

const mirror = (s: Spec): Spec => {
  const out: Spec = {}
  for (const [k, v] of Object.entries(s)) {
    if (Array.isArray(v)) {
      const m = k.endsWith('L') ? `${k.slice(0, -1)}R` : k.endsWith('R') ? `${k.slice(0, -1)}L` : k
      ;(out as Record<string, unknown>)[m] = [v[0], -v[1], -v[2]]
    } else (out as Record<string, unknown>)[k] = k === 'yaw' ? -(v as number) : v
  }
  return out
}

// ----------------------------------------------------------------------- legs

/** Left foot in front, weight in the middle. */
export const STAND: Spec = { legL: [-0.42, 0, 0.12], shinL: [0.52, 0, 0], footL: [-0.1, 0, 0], legR: [0.26, -0.2, -0.16], shinR: [0.42, 0, 0], footR: [0.12, 0, 0], y: -0.07 }
const LUNGE: Spec = { legL: [-1.02, 0, 0.1], shinL: [1.02, 0, 0], footL: [0, 0, 0], legR: [0.74, -0.1, -0.12], shinR: [0.26, 0, 0], footR: [0.5, 0, 0], y: -0.23, z: 0.2 }
const LUNGE_R = mirror(LUNGE)
const COIL: Spec = { legL: [-0.5, 0, 0.12], shinL: [0.75, 0, 0], footL: [-0.25, 0, 0], legR: [0.05, -0.25, -0.2], shinR: [0.85, 0, 0], footR: [-0.1, 0, 0], y: -0.14, z: -0.08 }
const SQUAT: Spec = { legL: [-1.25, 0.25, 0.22], shinL: [1.75, 0, 0], footL: [-0.5, 0, 0], legR: [-0.75, -0.3, -0.25], shinR: [1.75, 0, 0], footR: [-0.35, 0, 0], y: -0.4 }
const TUCK: Spec = { legL: [-1.45, 0, 0.1], shinL: [1.75, 0, 0], footL: [0.4, 0, 0], legR: [-0.35, 0, -0.1], shinR: [1.55, 0, 0], footR: [0.6, 0, 0], y: 0 }

// -------------------------------------------------------- one blade in the right hand

const COCKED: Spec = { ...COIL, hips: [0, -0.32, 0], spine: [-0.02, -0.3, 0], chest: [-0.04, -0.42, 0], head: [0, 0.85, 0], armR: [-1.35, -1.05, -0.2], foreR: [-1.45, 0, 0], handR: [0.35, 0, 0], armL: [-1.05, -0.2, 0.2], foreL: [-0.75, 0, 0] }
const ACROSS: Spec = { ...LUNGE, hips: [0, 0.1, 0], spine: [0.12, 0.12, 0], chest: [0.08, 0.2, 0], head: [0, -0.3, 0], armR: [-1.42, -0.1, -0.05], foreR: [-0.14, 0, 0], handR: [1.32, 0, 0], armL: [-0.1, 0, 0.7], foreL: [-1.1, 0, 0] }
const PAST: Spec = { ...LUNGE, hips: [0, 0.34, 0], spine: [0.16, 0.36, 0.05], chest: [0.12, 0.46, 0], head: [0, -0.85, 0], armR: [-1.2, 0.85, 0.05], foreR: [-0.5, 0, 0], handR: [1.25, 0, 0], armL: [0.55, 0, 0.55], foreL: [-0.9, 0, 0] }
/** Drawn back over the left shoulder, for the way back. */
const CROSSED: Spec = { ...COIL, hips: [0, 0.3, 0], spine: [0.02, 0.34, 0], chest: [0, 0.4, 0], head: [0, -0.85, 0], armR: [-1.42, 0.85, 0], foreR: [-1.75, 0, 0], handR: [0.5, 0, 0], armL: [0.3, 0, 0.5], foreL: [-1.2, 0, 0] }
const BACKHAND: Spec = { ...LUNGE, hips: [0, -0.05, 0], spine: [0.1, -0.05, 0], chest: [0.06, -0.12, 0], head: [0, 0.2, 0], armR: [-1.42, 0.05, -0.05], foreR: [-0.1, 0, 0], handR: [1.34, 0, 0], armL: [-0.5, 0, 0.7], foreL: [-1.2, 0, 0] }
const OPENED: Spec = { ...LUNGE, hips: [0, -0.3, 0], spine: [0.08, -0.32, -0.04], chest: [0.02, -0.4, 0], head: [0, 0.8, 0], armR: [-1.32, -1.0, -0.15], foreR: [-0.15, 0, 0], handR: [1.25, 0, 0], armL: [-0.7, 0.3, 0.6], foreL: [-1.2, 0, 0] }
const OVERHEAD: Spec = { ...COIL, hips: [0, -0.12, 0], spine: [-0.16, -0.12, 0], chest: [-0.2, -0.16, 0], head: [0.1, 0.25, 0], armR: [-2.75, -0.15, -0.1], foreR: [-1.05, 0, 0], handR: [0.1, 0, 0], armL: [-1.7, -0.1, 0.25], foreL: [-0.8, 0, 0] }
const CLEFT: Spec = { ...LUNGE, hips: [0.05, 0.1, 0], spine: [0.34, 0.12, 0], chest: [0.24, 0.16, 0], head: [-0.25, -0.2, 0], armR: [-0.85, 0.12, 0.05], foreR: [-0.22, 0, 0], handR: [1.0, 0, 0], armL: [0.45, 0, 0.5], foreL: [-0.8, 0, 0] }
/** Blade up in front, ready. */
const GUARD: Spec = { ...STAND, hips: [0, -0.22, 0], spine: [0.1, -0.1, 0], chest: [0.05, -0.12, 0], head: [0, 0.4, 0], armR: [-0.62, 0.12, -0.18], foreR: [-1.12, 0, 0], handR: [0.42, 0.1, 0], armL: [-0.55, 0.1, 0.42], foreL: [-1.35, 0, 0] }

// --------------------------------------------------------------- long things in both hands

const TWO_SIDE: Spec = { ...COIL, hips: [0, -0.4, 0], spine: [0, -0.42, 0], chest: [-0.04, -0.55, 0], head: [0, 1.15, 0], armR: [-0.95, -0.9, -0.25], foreR: [-0.85, 0, 0], handR: [0.5, 0, 0], grip: 1 }
const TWO_HIT: Spec = { ...LUNGE, hips: [0, 0.12, 0], spine: [0.18, 0.18, 0], chest: [0.12, 0.28, 0], head: [0, -0.45, 0], armR: [-1.18, -0.05, 0], foreR: [-0.3, 0, 0], handR: [1.16, 0, 0], grip: 1 }
const TWO_PAST: Spec = { ...LUNGE, hips: [0, 0.45, 0], spine: [0.18, 0.45, 0.06], chest: [0.12, 0.62, 0], head: [0, -1.1, 0], armR: [-1.05, 0.7, 0], foreR: [-0.75, 0, 0], handR: [1.1, 0, 0], grip: 0.85 }
const TWO_UP: Spec = { ...COIL, hips: [0, -0.1, 0], spine: [-0.2, -0.1, 0], chest: [-0.26, -0.1, 0], head: [0.2, 0.15, 0], armR: [-2.6, -0.05, 0.1], foreR: [-1.0, 0, 0], handR: [0.1, 0, 0], grip: 1 }
const TWO_DOWN: Spec = { ...LUNGE, legL: [-1.25, 0, 0.14], shinL: [1.3, 0, 0], y: -0.34, z: 0.24, hips: [0.1, 0.05, 0], spine: [0.5, 0.05, 0], chest: [0.36, 0.06, 0], head: [-0.4, 0, 0], armR: [-0.72, 0.1, 0.1], foreR: [-0.2, 0, 0], handR: [0.92, 0, 0], grip: 1 }
const HEFT: Spec = { ...STAND, hips: [0, -0.3, 0], spine: [0.08, -0.12, 0], chest: [0.05, -0.18, 0], head: [0, 0.55, 0], armR: [-0.5, -0.1, -0.2], foreR: [-1.1, 0, 0], handR: [0.1, 0.35, 0], grip: 1 }

const SPEAR: Spec = { ...STAND, hips: [0, -0.4, 0], spine: [0.12, -0.14, 0], chest: [0.05, -0.2, 0], head: [0, 0.7, 0], armR: [0.42, 0.1, -0.22], foreR: [-1.72, 0, 0], handR: [1.16, 0.18, 0], grip: 1 }
const SPEAR_BACK: Spec = { ...COIL, hips: [0, -0.5, 0], spine: [0.08, -0.28, 0], chest: [0.02, -0.36, 0], head: [0, 1.05, 0], armR: [0.75, 0.1, -0.25], foreR: [-1.95, 0, 0], handR: [1.1, 0.25, 0], grip: 1 }
const SPEAR_OUT: Spec = { ...LUNGE, hips: [0, 0.1, 0], spine: [0.26, 0.2, 0], chest: [0.14, 0.3, 0], head: [-0.05, -0.5, 0], armR: [-1.12, -0.05, 0], foreR: [-0.35, 0, 0], handR: [1.4, 0, 0], grip: 0.7 }

// ----------------------------------------------------------------------- the bow

const NOCK: Spec = { ...STAND, hips: [0, -0.4, 0], spine: [0.05, -0.25, 0], chest: [0.02, -0.25, 0], head: [0.05, 0.75, 0], armL: [-1.02, 0.5, 0.1], foreL: [-0.35, 0, 0], armR: [-0.95, 0.35, 0], foreR: [-1.05, 0, 0], draw: 0 }
const DRAWN: Spec = { legL: [-0.4, 0.2, 0.2], shinL: [0.3, 0, 0], legR: [0.24, -0.65, -0.24], shinR: [0.3, 0, 0], footR: [0.06, 0, 0], y: -0.06, hips: [0, -0.55, 0], spine: [0, -0.3, 0], chest: [-0.05, -0.32, 0], head: [0, 1.12, 0], armL: [-1.52, 1.1, 0.02], foreL: [-0.04, 0, 0], armR: [-1.5, -0.35, -0.05], foreR: [-2.35, 0, 0], draw: 1 }
const LOOSED: Spec = { ...DRAWN, chest: [-0.05, -0.45, 0], armR: [-1.45, -1.1, -0.1], foreR: [-1.35, 0, 0], armL: [-1.46, 1.2, 0.05], draw: 0 }
const LOFT: Spec = { ...DRAWN, spine: [-0.18, -0.3, 0], chest: [-0.28, -0.32, 0], head: [-0.3, 1.05, 0], armL: [-2.1, 1.05, 0.02], armR: [-1.95, -0.4, -0.05] }

// ---------------------------------------------------------------------- the staff

const CALM: Spec = { ...STAND, hips: [0, -0.25, 0], spine: [0.05, -0.1, 0], chest: [0.02, -0.1, 0], head: [0, 0.42, 0], armR: [-0.75, -0.25, -0.25], foreR: [-0.85, 0, 0], handR: [0.12, 0, 0], armL: [-0.6, 0.1, 0.35], foreL: [-1.3, 0, 0], handL: [-0.3, 0, 0], grip: 0 }
const GATHER: Spec = { ...COIL, hips: [0, -0.35, 0], spine: [-0.04, -0.28, 0], chest: [-0.06, -0.38, 0], head: [0, 0.95, 0], armR: [-1.2, -0.95, -0.15], foreR: [-1.35, 0, 0], handR: [0.55, 0, 0], armL: [-1.35, 0.1, 0.1], foreL: [-0.4, 0, 0], handL: [-0.7, 0, 0], grip: 0 }
const HURL: Spec = { ...LUNGE, hips: [0, 0.1, 0], spine: [0.16, 0.16, 0], chest: [0.08, 0.24, 0], head: [0, -0.35, 0], armR: [-1.45, 0.02, 0], foreR: [-0.12, 0, 0], handR: [0.85, 0, 0], armL: [0.3, 0, 0.6], foreL: [-0.9, 0, 0], grip: 0 }
const RAISED: Spec = { ...STAND, hips: [0, -0.1, 0], spine: [-0.14, -0.06, 0], chest: [-0.2, -0.08, 0], head: [-0.25, 0.1, 0], armR: [-2.75, -0.35, -0.1], foreR: [-0.3, 0, 0], handR: [0.95, 0, 0], armL: [-2.5, 0.35, 0.1], foreL: [-0.4, 0, 0], handL: [-0.6, 0, 0], y: 0.02, grip: 0 }
const COMMAND: Spec = { ...LUNGE, y: -0.16, z: 0.12, hips: [0, 0.05, 0], spine: [0.22, 0.08, 0], chest: [0.16, 0.12, 0], head: [-0.15, -0.1, 0], armR: [-1.35, 0.05, 0], foreR: [-0.2, 0, 0], handR: [0.7, 0, 0], armL: [-1.4, -0.05, 0.12], foreL: [-0.15, 0, 0], handL: [-0.9, 0, 0], grip: 0 }

// ------------------------------------------------------------------- bare hands, the voice

const BOX: Spec = { ...STAND, hips: [0, -0.3, 0], spine: [0.14, -0.1, 0], chest: [0.08, -0.1, 0], head: [0, 0.45, 0], armR: [-0.72, 0.1, -0.12], foreR: [-2.0, 0, 0], armL: [-0.95, -0.05, 0.1], foreL: [-1.75, 0, 0] }
const JAB_R: Spec = { ...LUNGE, y: -0.16, z: 0.16, hips: [0, 0.28, 0], spine: [0.18, 0.24, 0], chest: [0.1, 0.42, 0], head: [0, -0.8, 0], armR: [-1.52, -0.3, 0], foreR: [-0.06, 0, 0], armL: [-0.55, 0, 0.12], foreL: [-2.1, 0, 0] }
const JAB_L: Spec = { ...LUNGE, y: -0.14, z: 0.14, hips: [0, -0.42, 0], spine: [0.16, -0.3, 0], chest: [0.08, -0.42, 0], head: [0, 1.0, 0], armL: [-1.52, 0.5, 0], foreL: [-0.06, 0, 0], armR: [-0.5, 0, -0.12], foreR: [-2.1, 0, 0] }
const KNEE: Spec = { legL: [0.08, 0, 0.1], shinL: [0.2, 0, 0], legR: [-1.5, 0, -0.05], shinR: [1.8, 0, 0], footR: [0, 0, 0], spine: [-0.05, -0.1, 0], chest: [0.1, -0.1, 0], armR: [-0.5, 0, -0.4], foreR: [-1.7, 0, 0], armL: [-0.8, 0, 0.35], foreL: [-1.6, 0, 0], y: 0 }
const KICK: Spec = { legL: [0.32, 0, 0.1], shinL: [0.18, 0, 0], footL: [-0.1, 0, 0], legR: [-1.62, 0, 0], shinR: [0.05, 0, 0], footR: [-0.5, 0, 0], hips: [-0.25, 0.1, 0], spine: [-0.25, 0.1, 0], chest: [-0.1, 0.1, 0], head: [0.35, 0, 0], armR: [0.4, 0, -0.8], foreR: [-0.9, 0, 0], armL: [-0.3, 0, 0.8], foreL: [-1.2, 0, 0], y: -0.03, z: 0.1 }
const ROAR_IN: Spec = { ...SQUAT, spine: [0.45, 0, 0], chest: [0.4, 0, 0], head: [0.35, 0, 0], armR: [-0.9, 0.5, 0], foreR: [-1.9, 0, 0], armL: [-0.9, -0.5, 0], foreL: [-1.9, 0, 0], grip: 0 }
const ROAR_OUT: Spec = { ...STAND, y: -0.1, spine: [-0.18, 0, 0], chest: [-0.34, 0, 0], head: [-0.35, 0, 0], armR: [0.25, -0.2, -0.95], foreR: [-0.95, 0, 0], armL: [0.25, 0.2, 0.95], foreL: [-0.95, 0, 0], handR: [0.4, 0, 0], grip: 0 }

/** A stroke in time with the blow: 0 begins, 1 lands, 2 is over. */
const stroke = (back: Spec, on: Spec, past: Spec, home: Spec, w = 0.6): Move => ({ wind: w, keys: [[0, home], [w, back, 'o'], [1, on, 'i'], [1.3, past, 'o'], [2, home]] })
const both = (a: Spec, b: Spec): Spec => {
  // The right side does as in `a`, the left as in `b`.
  const out: Spec = { ...a }
  for (const k of ['armL', 'foreL', 'handL'] as const) if (b[k]) out[k] = b[k]
  return out
}
const TWIN_L_BACK = mirror(COCKED)
const TWIN_L_PAST = mirror(PAST)
const TWIN_L_ON = mirror(ACROSS)
const WINGS: Spec = { armR: [-1.45, -1.45, 0], foreR: [-0.12, 0, 0], handR: [1.3, 0, 0], armL: [-1.45, 1.45, 0], foreL: [-0.12, 0, 0], handL: [1.3, 0, 0] }
const TWIN_GUARD: Spec = { ...both(GUARD, mirror(GUARD)), hips: [0, -0.15, 0], armL: [-0.7, 0.05, 0.2], foreL: [-1.05, 0, 0], handL: [0.5, 0, 0] }

const SWORD = [stroke(COCKED, ACROSS, PAST, GUARD), stroke(CROSSED, BACKHAND, OPENED, GUARD), stroke(OVERHEAD, CLEFT, CLEFT, GUARD)]
const HAMMER = [stroke(TWO_SIDE, TWO_HIT, TWO_PAST, HEFT, 0.66), stroke(TWO_UP, TWO_DOWN, TWO_DOWN, HEFT, 0.66)]
/** Plain blows, by what is in the hand. They follow each other in turn. */
export const STROKES: Record<string, Move[]> = {
  sword: SWORD,
  torch: SWORD.slice(0, 2),
  axe: [stroke(OVERHEAD, CLEFT, { ...PAST, y: -0.26 }, GUARD), stroke(CROSSED, BACKHAND, OPENED, GUARD)],
  twin: [stroke(both(COCKED, WINGS), both(ACROSS, CROSSED), PAST, TWIN_GUARD), stroke(TWIN_L_BACK, TWIN_L_ON, TWIN_L_PAST, TWIN_GUARD), stroke({ ...COIL, ...WINGS, spine: [-0.1, 0, 0], chest: [-0.2, 0, 0] }, both(ACROSS, TWIN_L_ON), both(PAST, TWIN_L_PAST), TWIN_GUARD)],
  hammer: HAMMER,
  pick: HAMMER,
  spear: [stroke(SPEAR_BACK, SPEAR_OUT, SPEAR_OUT, SPEAR), stroke({ ...SPEAR_BACK, y: -0.2 }, { ...SPEAR_OUT, armR: [-0.85, 0, 0], y: -0.3 }, SPEAR_OUT, SPEAR), stroke(TWO_SIDE, TWO_HIT, TWO_PAST, SPEAR)],
  bow: [{ wind: 0.8, keys: [[0, NOCK], [0.85, DRAWN, 'o'], [1, DRAWN], [1.08, LOOSED, 'o'], [1.5, LOOSED], [2, NOCK]] }],
  staff: [stroke(GATHER, HURL, HURL, CALM), stroke({ ...RAISED, armL: [-1.2, 0.1, 0.2], foreL: [-0.6, 0, 0] }, COMMAND, COMMAND, CALM)],
  hand: [stroke({ ...BOX, hips: [0, -0.45, 0], chest: [0.05, -0.3, 0], armR: [-0.35, 0, -0.25] }, JAB_R, JAB_R, BOX, 0.55), stroke({ ...BOX, hips: [0, 0, 0], chest: [0.05, 0.2, 0], armL: [-0.45, 0, 0.25] }, JAB_L, JAB_L, BOX, 0.55), stroke({ ...COCKED, handR: [0, 0, 0] }, { ...ACROSS, foreR: [-0.9, 0, 0] }, { ...PAST, foreR: [-1.2, 0, 0] }, BOX, 0.55)],
}
/** How one stands while a fight is on. */
export const READY: Record<string, Spec> = { sword: GUARD, torch: GUARD, axe: GUARD, twin: TWIN_GUARD, hammer: HEFT, pick: HEFT, spear: SPEAR, bow: NOCK, staff: CALM, hand: BOX }

// ------------------------------------------------------------------- in the saddle

/** Raised beside the head, swung down past the stirrup, and out behind. The other hand keeps the reins. */
const REINS: Spec = { armL: [-0.72, 0, 0.16], foreL: [-0.8, 0, -0.34], handL: [0, 0, 0] }
const SIDE_READY: Spec = { ...REINS, spine: [0.12, -0.08, 0], chest: [0.06, -0.1, 0], head: [-0.1, 0.12, 0], armR: [-0.4, 0, -0.42], foreR: [-1.05, 0, 0], handR: [0.4, 0, 0] }
const SIDE_UP: Spec = { ...REINS, spine: [-0.04, -0.34, 0.06], chest: [-0.12, -0.4, 0], head: [0.08, 0.6, 0], armR: [-2.55, -0.35, -0.55], foreR: [-0.95, 0, 0], handR: [0.2, 0, 0] }
const SIDE_CUT: Spec = { ...REINS, spine: [0.4, 0.02, -0.16], chest: [0.28, 0.1, -0.08], head: [-0.35, -0.08, 0.1], armR: [-1.05, -0.12, -0.42], foreR: [-0.08, 0, 0], handR: [1.28, 0, 0] }
const SIDE_PAST: Spec = { ...REINS, spine: [0.32, 0.38, -0.08], chest: [0.2, 0.44, 0], head: [-0.25, -0.6, 0], armR: [-0.85, 0.85, 0], foreR: [-0.55, 0, 0], handR: [1.2, 0, 0] }
const LANCE: Spec = { ...REINS, armL: [-0.95, 0, 0.12], foreL: [-0.6, 0, -0.3], spine: [0.42, -0.1, -0.05], chest: [0.18, -0.12, 0], head: [-0.44, 0.24, 0], armR: [-0.3, 0.05, -0.24], foreR: [-0.95, 0, 0], handR: [0.6, 0.1, 0], grip: 0 }

const LOW: Spec = { ...LUNGE, y: -0.34, spine: [0.5, 0, 0], chest: [0.3, 0, 0], head: [-0.6, 0, 0] }
const AIR: Spec = { ...TUCK, spine: [-0.25, 0, 0], chest: [-0.3, 0, 0], head: [0.25, 0, 0] }
const LANDED: Spec = { ...SQUAT, y: -0.46, spine: [0.55, 0.1, 0], chest: [0.36, 0.14, 0], head: [-0.5, 0, 0], armR: [-0.95, 0.15, 0], foreR: [-0.15, 0, 0], handR: [0.9, 0, 0], armL: [0.7, 0, 0.7], foreL: [-0.5, 0, 0] }
const CALLED: Move = { wind: 0.2, keys: [[0, CALM], [0.18, { ...GATHER, y: -0.16 }, 'o'], [0.38, RAISED, 'o'], [0.44, RAISED], [0.54, COMMAND, 'i'], [0.72, COMMAND], [0.85, CALM]] }

export const MOVES: Partial<Record<ArtId, Move>> = {
  cutIn: { wind: 0.05, keys: [[0, { ...COCKED, ...LOW, y: -0.2, armR: COCKED.armR }], [0.06, { ...COCKED, ...LOW, y: -0.26 }, 'o'], [0.15, ACROSS, 'i'], [0.24, PAST, 'o'], [0.42, GUARD]] },
  parry: { wind: 0, keys: [[0, GUARD], [0.05, { ...COIL, hips: [0, -0.35, 0], spine: [0.16, 0, 0], chest: [0.05, 0.1, 0], head: [0.1, 0.25, 0], armR: [-1.05, 0.55, 0], foreR: [-0.72, 0, 0], handR: [0.15, 0.75, 0], armL: [-1.35, -0.25, 0], foreL: [-0.95, 0, 0] }, 'o'], [0.8, { ...COIL, hips: [0, -0.35, 0], spine: [0.18, 0, 0], chest: [0.06, 0.1, 0], head: [0.1, 0.25, 0], armR: [-1.0, 0.55, 0], foreR: [-0.78, 0, 0], handR: [0.15, 0.75, 0], armL: [-1.3, -0.25, 0], foreL: [-1.0, 0, 0] }], [0.95, GUARD]] },
  moonfall: { wind: 0.08, keys: [[0, { ...SQUAT, spine: [0.4, -0.2, 0], chest: [0.2, -0.3, 0], armR: [0.3, -0.4, -0.5], foreR: [-0.8, 0, 0], handR: [0.6, 0, 0] }], [0.1, { ...SQUAT, spine: [0.3, 0, 0], armR: [-1.2, -0.4, -0.3], foreR: [-1.2, 0, 0], handR: [0.4, 0, 0] }], [0.26, { ...OVERHEAD, ...AIR, lift: 1.7 }, 'o'], [0.4, { ...OVERHEAD, ...AIR, armR: [-2.95, -0.1, 0], lift: 1.9 }], [0.54, { ...LANDED, lift: 0 }, 'i'], [0.74, LANDED], [0.9, GUARD]] },

  twice: { wind: 0.05, keys: [[0, both(COCKED, WINGS)], [0.04, both(COCKED, WINGS)], [0.1, both(ACROSS, TWIN_L_BACK), 'i'], [0.17, { ...PAST, ...{ armL: TWIN_L_BACK.armL, foreL: TWIN_L_BACK.foreL, handL: TWIN_L_BACK.handL } }, 'o'], [0.25, TWIN_L_ON, 'i'], [0.32, TWIN_L_PAST, 'o'], [0.42, TWIN_GUARD]] },
  shadow: { wind: 0, keys: [[0, { ...LOW, armR: [0.9, 0, -0.5], foreR: [-0.3, 0, 0], handR: [0.4, 0, 0], armL: [0.9, 0, 0.5], foreL: [-0.3, 0, 0], handL: [0.4, 0, 0] }], [0.17, { ...LOW, y: -0.4, armR: [1.0, 0, -0.5], foreR: [-0.3, 0, 0], armL: [1.0, 0, 0.5], foreL: [-0.3, 0, 0] }], [0.24, { ...LUNGE_R, ...WINGS, spine: [0.2, 0.4, 0] }, 'i'], [0.34, TWIN_GUARD]] },
  petals: { wind: 0.05, keys: [[0, { ...WINGS, yaw: 0, spine: [0.1, 0, 0], y: -0.06 }], [0.4, { ...WINGS, yaw: -6.283, armR: [-1.15, -1.45, 0], armL: [-1.75, 1.45, 0], spine: [0.1, 0, 0.12], y: -0.1 }, 'l'], [0.8, { ...WINGS, yaw: -12.566, armR: [-1.75, -1.45, 0], armL: [-1.15, 1.45, 0], spine: [0.1, 0, -0.12], y: -0.02 }, 'l'], [1.2, { ...WINGS, yaw: -18.85, armR: [-1.2, -1.45, 0], armL: [-1.7, 1.45, 0], spine: [0.1, 0, 0.12], y: -0.1 }, 'l'], [1.52, { ...WINGS, yaw: -23.6, armR: [-1.5, 0.7, 0], armL: [-1.5, -0.7, 0], foreR: [-0.8, 0, 0], foreL: [-0.8, 0, 0], spine: [0.3, 0, 0], y: -0.24 }, 'l'], [1.62, { ...WINGS, yaw: -25.133, spine: [-0.1, 0, 0], chest: [-0.25, 0, 0], y: -0.1 }, 'i'], [1.72, { ...WINGS, yaw: -25.133 }]] },

  shove: { wind: 0.18, keys: [[0, HEFT], [0.17, TWO_SIDE, 'o'], [0.27, TWO_HIT, 'i'], [0.38, TWO_PAST, 'o'], [0.64, HEFT]] },
  tremor: { wind: 0.2, keys: [[0, HEFT], [0.22, { ...TWO_UP, y: 0.02 }, 'o'], [0.36, TWO_DOWN, 'i'], [0.52, TWO_DOWN], [0.74, HEFT]] },
  rift: { wind: 0.32, keys: [[0, HEFT], [0.16, { ...TWO_SIDE, y: -0.3 }, 'o'], [0.36, { ...TWO_UP, legL: [-0.7, 0, 0.1], shinL: [0.9, 0, 0], y: 0.05, lift: 0.35 }, 'o'], [0.42, { ...TWO_UP, lift: 0.4 }], [0.52, { ...TWO_DOWN, y: -0.44, lift: 0 }, 'i'], [0.8, { ...TWO_DOWN, y: -0.42 }], [1.05, HEFT]] },

  pierce: { wind: 0.06, keys: [[0, SPEAR], [0.06, SPEAR_BACK, 'o'], [0.15, { ...SPEAR_OUT, z: 0.35, y: -0.3 }, 'i'], [0.25, { ...SPEAR_OUT, z: 0.35, y: -0.3 }], [0.4, SPEAR]] },
  harpoon: { wind: 0.07, keys: [[0, { ...SPEAR, grip: 0 }], [0.08, { ...COCKED, armR: [-2.15, -0.75, -0.1], foreR: [-1.15, 0, 0], handR: [0.15, 3.0, 0], grip: 0 }, 'o'], [0.17, { ...CLEFT, armR: [-1.45, 0.05, 0], foreR: [-0.1, 0, 0], handR: [0.4, 3.0, 0], grip: 0 }, 'i'], [0.36, { ...CLEFT, armR: [-1.2, 0.2, 0], grip: 0 }], [0.5, { ...SPEAR, grip: 0 }]] },
  gallop: { wind: 0.05, run: true, keys: [[0, { ...SPEAR, spine: [0.3, -0.1, 0] }], [0.1, { spine: [0.42, -0.12, 0], chest: [0.16, -0.16, 0], head: [-0.4, 0.55, 0], armR: [0.3, 0.1, -0.2], foreR: [-1.6, 0, 0], handR: [0.58, 0.15, 0], grip: 1, y: -0.12 }], [0.66, { spine: [0.42, -0.12, 0], chest: [0.16, -0.16, 0], head: [-0.4, 0.55, 0], armR: [0.3, 0.1, -0.2], foreR: [-1.6, 0, 0], handR: [0.58, 0.15, 0], grip: 1, y: -0.12 }], [0.7, TWO_SIDE], [0.78, TWO_HIT, 'i'], [0.88, TWO_PAST, 'o'], [0.98, SPEAR]] },

  chop: { wind: 0.12, keys: [[0, GUARD], [0.12, { ...OVERHEAD, armR: [-2.6, -0.5, -0.15] }, 'o'], [0.22, CLEFT, 'i'], [0.36, { ...CLEFT, y: -0.3 }], [0.52, GUARD]] },
  boomerang: { wind: 0.09, keys: [[0, GUARD], [0.09, COCKED, 'o'], [0.17, ACROSS, 'i'], [0.27, PAST, 'o'], [0.42, { ...GUARD, armR: [-1.0, 0, -0.2], foreR: [-0.6, 0, 0] }]] },
  whirl: { wind: 0.1, keys: [[0, { ...COCKED, yaw: 0 }], [0.1, { spine: [0.14, -0.1, 0.1], chest: [0.05, -0.2, 0], armR: [-1.42, -1.1, 0], foreR: [-0.12, 0, 0], handR: [1.3, 0, 0], armL: [-1.2, 1.1, 0.2], foreL: [-0.5, 0, 0], y: -0.12, yaw: -0.6 }], [2.4, { spine: [0.14, -0.1, 0.1], chest: [0.05, -0.2, 0], armR: [-1.42, -1.1, 0], foreR: [-0.12, 0, 0], handR: [1.3, 0, 0], armL: [-1.2, 1.1, 0.2], foreL: [-0.5, 0, 0], y: -0.12, yaw: -43.98 }, 'l'], [2.55, { ...GUARD, yaw: -43.98 }]] },

  fan: { wind: 0.2, keys: [[0, NOCK], [0.18, { ...DRAWN, armL: [-1.45, 1.1, 0.02], y: -0.14 }, 'o'], [0.26, { ...DRAWN, y: -0.14 }], [0.3, LOOSED, 'o'], [0.4, LOOSED], [0.5, NOCK]] },
  hopShot: { wind: 0.05, keys: [[0, { ...NOCK, ...SQUAT }], [0.12, { ...DRAWN, ...TUCK, spine: [0.1, -0.3, 0], lift: 0.55 }, 'o'], [0.16, { ...DRAWN, ...TUCK, spine: [0.1, -0.3, 0], lift: 0.6 }], [0.22, { ...LOOSED, ...TUCK, spine: [0.1, -0.3, 0], lift: 0.5 }, 'o'], [0.36, { ...LOOSED, ...SQUAT, lift: 0 }, 'i'], [0.52, NOCK]] },
  arrowRain: { wind: 0.3, keys: [[0, NOCK], [0.28, LOFT, 'o'], [0.45, LOFT], [0.5, { ...LOFT, armR: [-1.6, -1.1, -0.1], foreR: [-1.3, 0, 0], draw: 0 }, 'o'], [0.62, { ...LOFT, armR: [-1.6, -1.1, -0.1], foreR: [-1.3, 0, 0], draw: 0 }], [0.75, NOCK]] },

  orb: { wind: 0.09, keys: [[0, CALM], [0.09, GATHER, 'o'], [0.17, HURL, 'i'], [0.29, HURL], [0.42, CALM]] },
  ripple: { wind: 0.06, keys: [[0, CALM], [0.07, { ...RAISED, foreR: [-0.9, 0, 0], handR: [0.55, 0, 0] }, 'o'], [0.15, { ...SQUAT, y: -0.26, spine: [0.2, 0, 0], chest: [0.05, 0, 0], armR: [-0.95, 0, -0.1], foreR: [-0.7, 0, 0], handR: [0.1, 0, 0], armL: [-0.9, 0.6, 0.9], foreL: [-0.3, 0, 0], handL: [-0.8, 0, 0] }, 'i'], [0.34, { ...SQUAT, y: -0.24, spine: [0.16, 0, 0], armR: [-0.95, 0, -0.1], foreR: [-0.7, 0, 0], handR: [0.1, 0, 0], armL: [-0.9, 0.7, 1.0], foreL: [-0.2, 0, 0], handL: [-0.8, 0, 0] }], [0.5, CALM]] },
  firePillar: CALLED, iceField: CALLED, lightning: CALLED, haze: CALLED, sunrise: CALLED,
  meteor: { wind: 0.3, keys: [[0, CALM], [0.25, { ...GATHER, y: -0.24 }, 'o'], [0.45, { ...RAISED, lift: 0.25 }, 'o'], [0.55, { ...RAISED, lift: 0.28 }], [0.66, { ...COMMAND, lift: 0 }, 'i'], [0.82, COMMAND], [0.95, CALM]] },
  soulWalk: { wind: 0.12, keys: [[0, CALM], [0.14, { ...SQUAT, y: -0.2, armR: [-0.9, 0.5, 0], foreR: [-1.4, 0, 0], armL: [-0.9, -0.5, 0], foreL: [-1.6, 0, 0], spine: [0.3, 0, 0], head: [0.3, 0, 0] }, 'o'], [0.3, { ...STAND, spine: [-0.12, 0, 0], chest: [-0.22, 0, 0], head: [-0.3, 0, 0], armR: [-1.6, -1.0, -0.2], foreR: [-0.3, 0, 0], handR: [0.2, 0, 0], armL: [-1.6, 1.0, 0.2], foreL: [-0.3, 0, 0], handL: [-0.6, 0, 0] }, 'i'], [0.45, { ...STAND, armR: [-1.6, -1.0, -0.2], foreR: [-0.3, 0, 0], armL: [-1.6, 1.0, 0.2], foreL: [-0.3, 0, 0], spine: [-0.1, 0, 0] }], [0.55, CALM]] },

  jabs: { wind: 0.04, keys: [[0, BOX], [0.04, { ...BOX, armR: [-0.3, 0, -0.25] }], [0.1, JAB_R, 'i'], [0.17, { ...BOX, hips: [0, 0, 0], armL: [-0.45, 0, 0.25] }], [0.25, JAB_L, 'i'], [0.34, { ...COCKED, handR: [0, 0, 0], y: -0.24 }, 'o'], [0.44, { ...ACROSS, foreR: [-0.75, 0, 0], y: -0.2, z: 0.3 }, 'i'], [0.52, { ...PAST, foreR: [-1.1, 0, 0] }], [0.6, BOX]] },
  kick: { wind: 0.09, keys: [[0, BOX], [0.1, KNEE, 'o'], [0.18, KICK, 'i'], [0.28, KICK], [0.46, BOX]] },
  grit: { wind: 0, keys: [[0, ROAR_IN], [0.1, ROAR_IN], [0.2, ROAR_OUT, 'o'], [0.36, ROAR_OUT], [0.45, BOX]] },
  torchSwing: { wind: 0.08, keys: [[0, GUARD], [0.09, COCKED, 'o'], [0.18, ACROSS, 'i'], [0.3, PAST, 'o'], [0.46, GUARD]] },
  scatter: { wind: 0.09, keys: [[0, GUARD], [0.09, { ...CROSSED, y: -0.2 }, 'o'], [0.18, BACKHAND, 'i'], [0.3, OPENED, 'o'], [0.45, GUARD]] },
  flare: { wind: 0.1, keys: [[0, { ...GUARD, yaw: 0 }], [0.1, { ...COCKED, yaw: 0.8 }, 'o'], [0.32, { ...LUNGE, spine: [0.1, 0, 0], armR: [-1.6, -1.2, 0], foreR: [-0.1, 0, 0], handR: [1.1, 0, 0], armL: [-1.2, 1.2, 0], foreL: [-0.4, 0, 0], yaw: -5.6 }, 'l'], [0.4, { ...STAND, armR: [-2.6, -0.3, 0], foreR: [-0.2, 0, 0], handR: [1.0, 0, 0], yaw: -6.283 }, 'o'], [0.6, { ...GUARD, yaw: -6.283 }]] },

  sideCut: { wind: 0.08, keys: [[0, SIDE_READY], [0.09, SIDE_UP, 'o'], [0.2, SIDE_CUT, 'i'], [0.33, SIDE_PAST, 'o'], [0.5, SIDE_READY]] },
  rideSlam: { wind: 0.18, keys: [[0, { ...HEFT, spine: [0.1, -0.1, 0] }], [0.2, { ...TWO_UP, spine: [-0.18, -0.2, 0.1] }, 'o'], [0.31, { ...TWO_DOWN, spine: [0.56, 0.05, -0.24], chest: [0.4, 0.06, -0.1] }, 'i'], [0.48, { ...TWO_DOWN, spine: [0.5, 0.12, -0.2], chest: [0.36, 0.1, -0.1] }], [0.66, { ...HEFT, spine: [0.1, -0.1, 0] }]] },
  couch: { wind: 0.1, keys: [[0, { ...LANCE, foreR: [-1.2, 0, 0], handR: [0.1, 0.1, 0], armR: [-0.1, 0, -0.34], spine: [0.2, -0.1, 0] }], [0.17, LANCE, 'o'], [1.72, LANCE], [1.9, { ...LANCE, foreR: [-1.2, 0, 0], handR: [0.1, 0.1, 0], armR: [-0.1, 0, -0.34], spine: [0.2, -0.1, 0] }]] },
  turnShot: { wind: 0.12, keys: [[0, NOCK], [0.14, DRAWN, 'o'], [0.2, DRAWN], [0.25, LOOSED, 'o'], [0.34, NOCK], [0.45, DRAWN, 'o'], [0.5, DRAWN], [0.55, LOOSED, 'o'], [0.64, NOCK], [0.75, DRAWN, 'o'], [0.8, DRAWN], [0.86, LOOSED, 'o'], [1.02, NOCK]] },

  breathe: { wind: 0, keys: [[0, STAND], [0.35, { ...SQUAT, legR: [-0.2, 0, -0.14], shinR: [1.8, 0, 0], footR: [0.6, 0, 0], y: -0.47, spine: [0.3, 0, 0], chest: [0.18, 0, 0], head: [0.4, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-1.2, 0, 0.3], armL: [-0.85, 0, 0.1], foreL: [-1.0, 0, -0.3], grip: 0 }, 'o'], [1.3, { ...SQUAT, legR: [-0.2, 0, -0.14], shinR: [1.8, 0, 0], footR: [0.6, 0, 0], y: -0.45, spine: [0.16, 0, 0], chest: [-0.02, 0, 0], head: [0.1, 0, 0], armR: [-0.7, 0, -0.16], foreR: [-1.2, 0, 0.3], armL: [-0.85, 0, 0.16], foreL: [-1.0, 0, -0.3], grip: 0 }], [2.35, { ...SQUAT, legR: [-0.2, 0, -0.14], shinR: [1.8, 0, 0], footR: [0.6, 0, 0], y: -0.47, spine: [0.3, 0, 0], chest: [0.18, 0, 0], head: [0.4, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-1.2, 0, 0.3], armL: [-0.85, 0, 0.1], foreL: [-1.0, 0, -0.3], grip: 0 }], [2.6, STAND]] },
  hide: { wind: 0, keys: [[0, STAND], [0.22, { ...SQUAT, y: -0.5, spine: [0.6, 0, 0], chest: [0.4, 0, 0], head: [-0.5, 0, 0], armR: [-0.6, 0.4, 0], foreR: [-1.6, 0, 0], armL: [-0.6, -0.4, 0], foreL: [-1.6, 0, 0], grip: 0 }, 'o'], [0.5, { ...SQUAT, y: -0.42, spine: [0.5, 0, 0], head: [-0.4, 0, 0] }]] },
  beastBlood: { wind: 0, keys: [[0, ROAR_IN], [0.12, ROAR_IN], [0.24, ROAR_OUT, 'o'], [0.4, ROAR_OUT], [0.5, STAND]] },
  howlMask: { wind: 0, keys: [[0, ROAR_IN], [0.12, ROAR_IN], [0.24, { ...ROAR_OUT, ...LUNGE, spine: [0.2, 0, 0], chest: [0.1, 0, 0], head: [-0.35, 0, 0] }, 'o'], [0.5, { ...ROAR_OUT, ...LUNGE, spine: [0.2, 0, 0], chest: [0.1, 0, 0], head: [-0.35, 0, 0] }], [0.65, STAND]] },
  firstLight: { wind: 0, keys: [[0, STAND], [0.14, { ...SQUAT, y: -0.16, spine: [0.28, 0, 0], chest: [0.16, 0, 0], head: [0.4, 0, 0], armR: [-0.5, 0.5, 0], foreR: [-1.3, 0, 0], armL: [-0.5, -0.5, 0], foreL: [-1.3, 0, 0], grip: 0 }, 'o'], [0.24, { ...STAND, spine: [-0.14, 0, 0], chest: [-0.16, 0, 0], head: [-0.42, 0, 0], armR: [-0.7, 0, -1.2], foreR: [-0.3, 0, 0], armL: [-0.7, 0, 1.2], foreL: [-0.3, 0, 0], grip: 0 }, 'o'], [0.44, { ...STAND, spine: [-0.12, 0, 0], chest: [-0.14, 0, 0], head: [-0.38, 0, 0], armR: [-0.6, 0, -1.1], foreR: [-0.3, 0, 0], armL: [-0.6, 0, 1.1], foreL: [-0.3, 0, 0], grip: 0 }], [0.6, STAND]] },
  brace: { wind: 0, keys: [[0, STAND], [0.08, { ...SQUAT, y: -0.2, spine: [0.16, 0, 0], armR: [-1.0, 0.7, 0], foreR: [-1.3, 0, 0], armL: [-1.0, -0.7, 0], foreL: [-1.3, 0, 0], grip: 0 }, 'o'], [0.24, { ...SQUAT, y: -0.18, spine: [0.1, 0, 0], armR: [-1.0, 0.7, 0], foreR: [-1.3, 0, 0], armL: [-1.0, -0.7, 0], foreL: [-1.3, 0, 0], grip: 0 }], [0.35, STAND]] },
  drink: { wind: 0, keys: [[0, STAND], [0.25, { ...STAND, armL: [-1.1, -0.3, 0], foreL: [-1.7, 0, 0], grip: 0 }], [0.5, { ...STAND, spine: [-0.1, 0, 0], chest: [-0.12, 0, 0], head: [-0.5, 0, 0], armL: [-1.5, -0.35, 0.1], foreL: [-1.95, 0, 0], grip: 0 }], [0.85, { ...STAND, spine: [-0.1, 0, 0], head: [-0.5, 0, 0], armL: [-1.5, -0.35, 0.1], foreL: [-1.95, 0, 0], grip: 0 }], [1.1, STAND]] },
  glide: { wind: 0, keys: [[0, { ...SQUAT, armR: [0.6, 0, -0.5], foreR: [-0.3, 0, 0], armL: [0.6, 0, 0.5], foreL: [-0.3, 0, 0], grip: 0 }], [0.12, { ...TUCK, legL: [-0.7, 0, 0.1], legR: [0.4, 0, -0.1], shinL: [0.9, 0, 0], shinR: [0.7, 0, 0], spine: [0.2, 0, 0], head: [-0.4, 0, 0], armR: [-0.3, 0, -1.45], foreR: [-0.15, 0, 0], armL: [-0.3, 0, 1.45], foreL: [-0.15, 0, 0], pitch: 0.42, lift: 1.4, grip: 0 }, 'o'], [0.38, { ...TUCK, legL: [0.2, 0, 0.1], legR: [0.5, 0, -0.1], shinL: [0.4, 0, 0], shinR: [0.6, 0, 0], spine: [0.1, 0, 0], head: [-0.6, 0, 0], armR: [-0.3, 0, -1.45], foreR: [-0.15, 0, 0], armL: [-0.3, 0, 1.45], foreL: [-0.15, 0, 0], pitch: 0.62, lift: 1.6, grip: 0 }], [0.5, { ...LANDED, armR: [0.5, 0, -0.6], armL: [0.5, 0, 0.6], lift: 0, pitch: 0, grip: 0 }, 'i'], [0.55, STAND]] },
}

// ------------------------------------------------------------------- reading them out

const EASE = { i: (t: number) => t * t * t, o: (t: number) => 1 - (1 - t) ** 2.4, l: (t: number) => t, s: (t: number) => t * t * (3 - 2 * t) }
const done = new WeakSet<Move>()
/** Every pose of a move says something about the same limbs, so that none jumps. */
function fill(m: Move) {
  done.add(m)
  const all = new Set<string>()
  for (const [, s] of m.keys) for (const k of Object.keys(s)) all.add(k)
  const zero = (k: string): unknown => ['y', 'z', 'pitch', 'yaw', 'lift', 'grip', 'draw'].includes(k) ? 0 : undefined
  const flat = m.keys.map(([t, s, e]) => [t, { ...s }, e] as Key)
  for (const k of all) {
    let last: unknown = zero(k) ?? (flat.find(([, s]) => (s as Record<string, unknown>)[k])![1] as Record<string, unknown>)[k]
    for (const [, s] of flat) {
      const q = s as Record<string, unknown>
      if (q[k] === undefined) q[k] = zero(k) ?? last
      else last = q[k]
    }
  }
  m.keys = flat
}
/** The pose at a moment. */
export function read(m: Move, t: number): Spec {
  if (!done.has(m)) fill(m)
  const ks = m.keys
  let i = 0
  while (i < ks.length - 2 && t >= ks[i + 1][0]) i++
  const [a, b] = [ks[i], ks[Math.min(i + 1, ks.length - 1)]]
  const q = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 1
  const u = EASE[b[2] ?? 's'](q)
  const out: Record<string, unknown> = {}
  const [p, n] = [a[1] as Record<string, unknown>, b[1] as Record<string, unknown>]
  for (const k in n) {
    const [x, y] = [p[k], n[k]]
    out[k] = typeof y === 'number' ? (x as number) + (y - (x as number)) * u : (y as V3).map((v, j) => (x as V3)[j] + (v - (x as V3)[j]) * u)
  }
  return out as Spec
}
