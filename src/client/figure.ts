// The frame of a person: joints, the outline of the body, and helpers to dress it.

import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import { Geo, type Paint, type V3 } from './geo.ts'

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const
export type BoneName = (typeof BONES)[number]
export type Side = 'L' | 'R'
export const I = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>

/** Joint positions for a build between slim (0) and broad (1). Both stand over seven heads tall. */
export function joints(b: number): Record<BoneName, V3> {
  const m = (x: number, y: number) => lerp(x, y, b)
  const sx = m(0.188, 0.242)
  const sy = m(1.412, 1.476)
  const lx = m(0.092, 0.107)
  const J: Partial<Record<BoneName, V3>> = {
    hips: [0, m(0.96, 0.98), 0], spine: [0, m(1.07, 1.1), 0], chest: [0, m(1.21, 1.26), 0], neck: [0, m(1.47, 1.545), -0.008], head: [0, m(1.523, 1.602), 0.004],
  }
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    J[`arm${s}`] = [sx * k, sy, 0]
    J[`fore${s}`] = [sx * k, m(1.13, 1.172), -0.004]
    J[`hand${s}`] = [sx * k, m(0.885, 0.912), 0]
    J[`leg${s}`] = [lx * k, m(0.93, 0.95), 0]
    J[`shin${s}`] = [lx * k, m(0.505, 0.515), 0]
    J[`foot${s}`] = [lx * k, 0.095, -0.008]
  }
  return J as Record<BoneName, V3>
}
/** Middle of the head, and its size. */
export const headAt = (b: number) => ({ y: lerp(1.65, 1.756, b), s: lerp(0.965, 1.03, b) })
/** Where something held passes through the fist, from the wrist. */
export const grip = (b: number): V3 => [lerp(0.017, 0.022, b), -lerp(0.078, 0.092, b), 0.004]

export type Weigh = (x: number, y: number, z: number) => [number, number, number]
/** Weights along a limb: which two bones share a height, and how. */
export function chain(list: BoneName[], at: number[], soft = 0.055): Weigh {
  return (_x, y) => {
    for (let i = 0; i < at.length; i++) {
      if (y > at[i] + soft) return [I[list[i]], I[list[i]], 0]
      if (y > at[i] - soft) return [I[list[i]], I[list[i + 1]], smoothstep(at[i] + soft, at[i] - soft, y)]
    }
    const k = I[list[list.length - 1]]
    return [k, k, 0]
  }
}
export const only = (b: BoneName): Weigh => () => [I[b], I[b], 0]
export const share = (a: BoneName, b: BoneName, k: number): Weigh => () => [I[a], I[b], k]

export interface Weights {
  torso: Weigh
  arm: (s: Side) => Weigh
  leg: (s: Side) => Weigh
}
export function weightsOf(b: number): Weights {
  const J = joints(b)
  const pit = armpit(b)
  return {
    torso: chain(['neck', 'chest', 'spine', 'hips'], [J.neck[1] + 0.005, J.chest[1] - 0.015, J.spine[1] - 0.03], 0.055),
    arm: (s) => {
      const low = chain([`arm${s}`, `fore${s}`, `hand${s}`], [J.foreL[1], J.handL[1] + 0.008], 0.045)
      const from = I[`arm${s}`]
      return (x, y, z) => {
        if (y < pit.y - 0.03) return low(x, y, z)
        // Over the shoulder the skin belongs to the trunk more and more.
        const turn = Math.atan2(y - pit.y, Math.max(1e-4, Math.abs(x) - pit.x))
        return [from, I.chest, smoothstep(0.1, 1.45, turn)]
      }
    },
    leg: (s) => chain(['hips', `leg${s}`, `shin${s}`, `foot${s}`], [J.legL[1] - 0.02, J.shinL[1], 0.105], 0.05),
  }
}

export class Figure {
  readonly g = new Geo()
  readonly si: number[] = []
  readonly sw: number[] = []
  /** Adds a part that follows the bones given by `w`. Edges flatter than `deg` are shaded smoothly. */
  part(w: Weigh, f: (g: Geo) => void, deg = 40) {
    const from = this.g.pos.length / 3
    f(this.g)
    if (deg > 0) this.g.crease(deg, from)
    for (let i = from; i < this.g.pos.length / 3; i++) {
      const [a, b, k] = w(this.g.pos[i * 3], this.g.pos[i * 3 + 1], this.g.pos[i * 3 + 2])
      this.si.push(a, b, 0, 0)
      this.sw.push(1 - k, k, 0, 0)
    }
  }
  build() {
    const g = this.g.build()
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    return g
  }
}

// Outline of the body, from the top down: height, half width, front, back, how deep the middle lies in front and behind.
type TRow = [number, number, number, number, number, number]
const SLIM: TRow[] = [
  [1.595, 0.051, 0.048, 0.058, 1, 1], [1.52, 0.053, 0.05, 0.061, 1, 1], [1.487, 0.066, 0.056, 0.072, 1, 1], [1.462, 0.092, 0.066, 0.084, 1, 0.98], [1.438, 0.124, 0.08, 0.094, 1, 0.95], [1.4, 0.156, 0.1, 0.104, 1, 0.92],
  [1.345, 0.169, 0.13, 0.108, 0.98, 0.9], [1.285, 0.163, 0.133, 0.102, 0.98, 0.9], [1.255, 0.157, 0.12, 0.1, 0.98, 0.9], [1.2, 0.145, 0.106, 0.094, 0.97, 0.9], [1.13, 0.129, 0.094, 0.088, 0.96, 0.9],
  [1.06, 0.133, 0.092, 0.092, 0.97, 0.92], [0.99, 0.166, 0.106, 0.12, 0.99, 0.94], [0.93, 0.158, 0.1, 0.124, 1, 0.92], [0.872, 0.094, 0.072, 0.082, 1, 1],
]
const BROAD: TRow[] = [
  [1.68, 0.07, 0.061, 0.074, 1, 1], [1.6, 0.073, 0.066, 0.08, 1, 1], [1.572, 0.095, 0.074, 0.094, 1, 1], [1.548, 0.138, 0.086, 0.114, 1, 0.97], [1.522, 0.18, 0.106, 0.128, 1, 0.94], [1.472, 0.222, 0.14, 0.14, 0.97, 0.9],
  [1.41, 0.234, 0.168, 0.146, 0.93, 0.88], [1.342, 0.224, 0.166, 0.136, 0.93, 0.88], [1.314, 0.216, 0.142, 0.131, 0.95, 0.88], [1.25, 0.198, 0.133, 0.118, 0.94, 0.88], [1.17, 0.175, 0.12, 0.109, 0.94, 0.88],
  [1.085, 0.167, 0.112, 0.108, 0.95, 0.9], [1.01, 0.178, 0.118, 0.13, 0.98, 0.93], [0.945, 0.17, 0.112, 0.136, 1, 0.9], [0.885, 0.105, 0.08, 0.092, 1, 1],
]
/**
 * Height, half width, half depth, and how far the middle is pushed out and forward.
 * The first four rows of an arm go round the shoulder: they turn about the armpit until the last one stands upright in the trunk.
 */
type LRow = [number, number, number, number, number]
const ARM_S: LRow[] = [
  [1.42, 0.049, 0.05, 0, -0.004], [1.39, 0.0515, 0.058, 0, -0.002], [1.36, 0.0535, 0.061, 0, 0], [1.33, 0.051, 0.058, 0.004, 0], [1.285, 0.0425, 0.052, 0, 0.002], [1.225, 0.04, 0.05, 0, 0.004],
  [1.165, 0.035, 0.042, 0, 0], [1.125, 0.035, 0.04, 0, -0.004], [1.075, 0.04, 0.043, 0.003, 0], [1.02, 0.038, 0.041, 0.002, 0], [0.945, 0.029, 0.032, 0, 0], [0.882, 0.024, 0.029, 0, 0],
]
const ARM_B: LRow[] = [
  [1.53, 0.0655, 0.078, 0, -0.006], [1.487, 0.071, 0.092, 0, -0.003], [1.443, 0.081, 0.099, 0, 0], [1.4, 0.083, 0.095, 0.009, 0], [1.335, 0.067, 0.085, 0, 0.002], [1.265, 0.063, 0.085, 0, 0.005],
  [1.205, 0.053, 0.066, 0, 0], [1.165, 0.053, 0.06, 0, -0.005], [1.108, 0.066, 0.069, 0.006, 0], [1.048, 0.063, 0.066, 0.004, 0], [0.97, 0.046, 0.049, 0, 0], [0.908, 0.037, 0.043, 0, 0],
]
const LEG_S: LRow[] = [
  [0.97, 0.072, 0.086, -0.01, 0], [0.905, 0.089, 0.104, -0.002, 0], [0.82, 0.087, 0.102, 0, 0], [0.71, 0.077, 0.092, 0, 0.002], [0.605, 0.062, 0.075, 0, 0.004], [0.53, 0.052, 0.061, 0, 0.005],
  [0.488, 0.051, 0.059, 0, 0.007], [0.43, 0.048, 0.055, 0, 0], [0.35, 0.053, 0.063, 0.002, -0.01], [0.26, 0.046, 0.055, 0.001, -0.01], [0.165, 0.034, 0.041, 0, -0.006], [0.085, 0.034, 0.041, 0, -0.004],
]
const LEG_B: LRow[] = [
  [0.99, 0.08, 0.096, -0.014, 0], [0.925, 0.103, 0.12, -0.002, 0], [0.835, 0.104, 0.12, 0.002, 0], [0.725, 0.095, 0.11, 0.002, 0.003], [0.62, 0.079, 0.092, 0, 0.005], [0.545, 0.067, 0.076, 0, 0.005],
  [0.498, 0.067, 0.074, 0, 0.009], [0.44, 0.061, 0.067, 0, 0], [0.36, 0.07, 0.081, 0.003, -0.012], [0.265, 0.061, 0.07, 0.002, -0.012], [0.17, 0.045, 0.052, 0, -0.007], [0.085, 0.044, 0.051, 0, -0.004],
]
export const blend = <T extends number[]>(a: T[], c: T[], b: number): T[] => a.map((r, i) => r.map((v, k) => lerp(v, c[i][k], b)) as T)
const PIT = 3
/** Where the arm meets the side of the chest. */
export function armpit(b: number) {
  const m = (i: number) => lerp(ARM_S[PIT][i], ARM_B[PIT][i], b)
  return { x: joints(b).armL[0] + m(3) - m(1), y: m(0), top: lerp(ARM_S[0][0], ARM_B[0][0], b) }
}
function rowAt<T extends number[]>(t: T[], y: number): T {
  let i = 0
  while (i < t.length - 2 && t[i + 1][0] > y) i++
  const k = clamp((y - t[i][0]) / (t[i + 1][0] - t[i][0]))
  return t[i].map((v, q) => (q === 0 ? y : lerp(v, t[i + 1][q], k))) as T
}
/** Heights of a table between two heights, ends included. */
const between = (t: number[][], y0: number, y1: number) => {
  const hi = Math.max(y0, y1)
  const lo = Math.min(y0, y1)
  return [hi, ...t.map((r) => r[0]).filter((y) => y > lo + 0.01 && y < hi - 0.01), lo]
}

/** The outline of one person, ready to be measured. */
export class Shape {
  readonly b: number
  readonly torso: TRow[]
  readonly armT: LRow[]
  readonly legT: LRow[]
  readonly J: Record<BoneName, V3>
  private readonly pit: { x: number; y: number; top: number }
  constructor(b: number) {
    this.b = b
    this.torso = blend(SLIM, BROAD, b)
    this.armT = blend(ARM_S, ARM_B, b)
    this.legT = blend(LEG_S, LEG_B, b)
    this.J = joints(b)
    this.pit = armpit(b)
  }
  /** Twelve corners around the trunk, starting in front and going to the left hand. */
  around(y: number, grow = 0, soft = 0): V3[] {
    const [, w, f, r, fc, bc] = rowAt(this.torso, y)
    const W = w + grow
    const F = f + grow
    const R = r + grow
    const c = lerp(fc, 1, soft)
    const d = lerp(bc, 1, soft)
    return [[0, y, F * c], [W * 0.41, y, F], [W * 0.81, y, F * 0.62], [W, y, 0], [W * 0.85, y, -R * 0.62], [W * 0.43, y, -R], [0, y, -R * d], [-W * 0.43, y, -R], [-W * 0.85, y, -R * 0.62], [-W, y, 0], [-W * 0.81, y, F * 0.62], [-W * 0.41, y, F]]
  }
  /** A point on the trunk: u = 0 in front, 1 behind, growing towards the left hand. */
  on(u: number, y: number, out = 0, soft = 0): V3 {
    const p = this.around(y, out, soft)
    const t = ((((u * 6) % 12) + 12) % 12)
    const i = Math.floor(t)
    const [a, c] = [p[i % 12], p[(i + 1) % 12]]
    return [lerp(a[0], c[0], t - i), y, lerp(a[2], c[2], t - i)]
  }
  /** The front of the trunk (or the back) at a given distance from its middle line. */
  face(x: number, y: number, out = 0, back = false): V3 {
    const p = this.around(y, out, 0.6)
    const ax = Math.abs(x)
    for (let i = 0; i < 3; i++) {
      const [a, c] = back ? [p[6 - i], p[5 - i]] : [p[i], p[i + 1]]
      if (ax <= c[0] || i === 2) return [x, y, lerp(a[2], c[2], clamp((ax - a[0]) / Math.max(1e-6, c[0] - a[0])))]
    }
    return [x, y, 0]
  }
  /** Eight corners around a limb, starting in front and going outwards. */
  limb(t: LRow[], s: Side, x: number, y: number, grow = 0): V3[] {
    const [, rx, rz, ox, oz] = rowAt(t, y)
    const k = s === 'L' ? 1 : -1
    const X = rx + grow
    const Z = rz + grow
    const q = 0.755
    return ([[0, Z], [X * q, Z * q], [X, 0], [X * q, -Z * q], [0, -Z], [-X * q, -Z * q], [-X, 0], [-X * q, Z * q]] as [number, number][]).map(([a, c]) => [(x + ox + a) * k, y, oz + c])
  }
  arm(s: Side, y: number, grow = 0) {
    return y > this.pit.y ? this.limb(this.armT, s, 0, y, grow).map((p) => this.over(s, y, p)) : this.limb(this.armT, s, this.J.armL[0], y, grow)
  }
  /** Above the armpit the arm bends over into the trunk: `p` is measured across a ring, and turned to where that ring stands. */
  private over(s: Side, y: number, p: V3): V3 {
    const k = s === 'L' ? 1 : -1
    const [, rx, , ox] = rowAt(this.armT, y)
    const { x, y: low, top } = this.pit
    const turn = clamp((y - low) / (top - low)) * Math.PI * 0.5
    const u = p[0] * k - ox + rx
    return [(x + u * Math.cos(turn)) * k, low + u * Math.sin(turn), p[2]]
  }
  leg(s: Side, y: number, grow = 0) {
    return this.limb(this.legT, s, this.J.legL[0], y, grow)
  }
  armRows(s: Side, y0: number, y1: number, grow: number | ((y: number) => number) = 0) {
    return between(this.armT, y0, y1).map((y) => this.arm(s, y, typeof grow === 'number' ? grow : grow(y)))
  }
  legRows(s: Side, y0: number, y1: number, grow: number | ((y: number) => number) = 0) {
    return between(this.legT, y0, y1).map((y) => this.leg(s, y, typeof grow === 'number' ? grow : grow(y)))
  }
  torsoRows(y0: number, y1: number, grow: number | ((y: number) => number) = 0, soft = 0) {
    return between(this.torso, y0, y1).map((y) => this.around(y, typeof grow === 'number' ? grow : grow(y), soft))
  }
  /** A point on a limb: a = 0 in front, a quarter turn outwards. */
  private limbAt(t: LRow[], s: Side, x: number, a: number, y: number, out: number): V3 {
    const [, rx, rz, ox, oz] = rowAt(t, y)
    const k = s === 'L' ? 1 : -1
    return [(x + ox + Math.sin(a) * (rx + out)) * k, y, oz + Math.cos(a) * (rz + out)]
  }
  armAt(s: Side, a: number, y: number, out = 0): V3 {
    return y > this.pit.y ? this.over(s, y, this.limbAt(this.armT, s, 0, a, y, out)) : this.limbAt(this.armT, s, this.J.armL[0], a, y, out)
  }
  legAt(s: Side, a: number, y: number, out = 0): V3 {
    return this.limbAt(this.legT, s, this.J.legL[0], a, y, out)
  }
  /** A band around a limb or the trunk: a raised strip with real thickness. */
  band(g: Geo, rows: V3[][], paint: Paint) {
    g.grid(rows, paint, { loop: true })
  }
}

// ------------------------------------------------------------------- the skull

// Rows from the crown to the chin. Points go from the nose round to the back: x to the side, z forward.
type HRow = [number, ...[number, number][]]
const SKULL: HRow[] = [
  [0.114, [0, 0.05], [0.012, 0.05], [0.024, 0.048], [0.038, 0.042], [0.05, 0.026], [0.058, -0.007], [0.056, -0.045], [0.036, -0.072], [0, -0.082]],
  [0.086, [0, 0.081], [0.014, 0.081], [0.028, 0.079], [0.046, 0.07], [0.062, 0.049], [0.074, 0.008], [0.073, -0.045], [0.049, -0.086], [0, -0.102]],
  [0.052, [0, 0.093], [0.014, 0.093], [0.029, 0.091], [0.05, 0.081], [0.067, 0.055], [0.079, 0.01], [0.079, -0.045], [0.054, -0.092], [0, -0.11]],
  [0.03, [0, 0.097], [0.013, 0.1], [0.03, 0.1], [0.052, 0.089], [0.069, 0.06], [0.08, 0.012], [0.08, -0.045], [0.054, -0.092], [0, -0.11]],
  [0.019, [0, 0.0935], [0.0105, 0.095], [0.022, 0.087], [0.045, 0.083], [0.068, 0.059], [0.08, 0.012], [0.08, -0.045], [0.054, -0.091], [0, -0.109]],
  [0.003, [0, 0.0985], [0.0095, 0.096], [0.021, 0.0845], [0.045, 0.082], [0.067, 0.06], [0.079, 0.012], [0.079, -0.045], [0.053, -0.089], [0, -0.107]],
  [-0.015, [0, 0.109], [0.0105, 0.105], [0.023, 0.0875], [0.046, 0.0865], [0.0675, 0.062], [0.078, 0.012], [0.078, -0.043], [0.051, -0.085], [0, -0.102]],
  [-0.034, [0, 0.12], [0.0145, 0.112], [0.0245, 0.0885], [0.045, 0.081], [0.065, 0.056], [0.076, 0.01], [0.075, -0.04], [0.048, -0.079], [0, -0.095]],
  [-0.046, [0, 0.106], [0.013, 0.102], [0.024, 0.0885], [0.043, 0.0775], [0.062, 0.051], [0.0745, 0.008], [0.073, -0.038], [0.046, -0.074], [0, -0.089]],
  [-0.058, [0, 0.099], [0.012, 0.0975], [0.024, 0.0905], [0.04, 0.074], [0.058, 0.046], [0.0725, 0.004], [0.07, -0.036], [0.044, -0.068], [0, -0.082]],
  [-0.07, [0, 0.098], [0.012, 0.096], [0.024, 0.088], [0.038, 0.07], [0.055, 0.041], [0.07, 0], [0.067, -0.035], [0.042, -0.062], [0, -0.075]],
  [-0.085, [0, 0.0925], [0.012, 0.0915], [0.023, 0.0855], [0.036, 0.066], [0.051, 0.035], [0.065, -0.006], [0.062, -0.036], [0.038, -0.056], [0, -0.068]],
  [-0.104, [0, 0.098], [0.013, 0.096], [0.025, 0.086], [0.036, 0.059], [0.047, 0.025], [0.056, -0.014], [0.054, -0.036], [0.034, -0.05], [0, -0.06]],
  [-0.122, [0, 0.086], [0.012, 0.084], [0.022, 0.075], [0.03, 0.049], [0.036, 0.017], [0.04, -0.014], [0.038, -0.032], [0.026, -0.044], [0, -0.052]],
]
/** Rows of the head for a build, around its own middle. Broad jaws and brows, or slender ones. */
export function skullRows(b: number): V3[][] {
  const { s } = headAt(b)
  return SKULL.map(([y, ...pts]) => {
    const jaw = smoothstep(-0.03, -0.1, y)
    const half = (pts as [number, number][]).map(([x, z], i) => {
      const wide = 1 + jaw * lerp(-0.12, 0.12, b)
      const deep = i < 5 ? 1 + (y > 0.02 && y < 0.04 ? lerp(-0.012, 0.03, b) : 0) : 1
      return [x * wide * s, y * s, z * deep * s] as V3
    })
    return [...half, ...half.slice(1, -1).reverse().map(([x, yy, z]) => [-x, yy, z] as V3)]
  })
}
/** A point over the head: a = 0 is the front and grows to the left hand; y from its middle. */
export function onHead(rows: V3[][], a: number, y: number, out: number): V3 {
  const mid = -0.012
  const cut = (row: V3[]): [number, number] => {
    const dx = Math.sin(a)
    const dz = Math.cos(a)
    for (let i = 0; i < row.length; i++) {
      const p = row[i]
      const q = row[(i + 1) % row.length]
      // Where the ray leaves this edge.
      const ex = q[0] - p[0]
      const ez = q[2] - p[2]
      const den = dx * ez - dz * ex
      if (Math.abs(den) < 1e-9) continue
      const px = p[0]
      const pz = p[2] - mid
      const t = (px * ez - pz * ex) / den
      const u = (px * dz - pz * dx) / den
      if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) return [dx * t, dz * t + mid]
    }
    return [0, mid]
  }
  const top = rows[0][0][1]
  if (y >= top) {
    // Over the crown.
    const t = clamp((y - top) / 0.016)
    const [x, z] = cut(rows[0])
    const k = Math.sqrt(Math.max(0, 1 - t * t * 0.98))
    return [x * k + Math.sin(a) * out * k, top + (0.014 + out) * t, (z - mid) * k + mid + Math.cos(a) * out * k]
  }
  let i = 0
  while (i < rows.length - 2 && rows[i + 1][0][1] > y) i++
  const y0 = rows[i][0][1]
  const y1 = rows[i + 1][0][1]
  const k = clamp((y - y0) / (y1 - y0))
  const p = cut(rows[i])
  const q = cut(rows[i + 1])
  const up = smoothstep(0.03, top, y) * 0.7
  return [lerp(p[0], q[0], k) + Math.sin(a) * out * (1 - up * 0.4), y + out * up, lerp(p[1], q[1], k) + Math.cos(a) * out * (1 - up * 0.4)]
}
