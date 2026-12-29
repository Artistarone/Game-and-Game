// What every animal is made with: a frame of bones, a trunk, legs, fur, an eye.

import * as THREE from 'three'
import { lerp, mulberry, smoothstep } from '../sim/rng.ts'
import { C, Geo, brushed, mix, ramp, tufts, type Paint, type V3 } from './geo.ts'

/** Four-legged frame. Everything faces +z. */
export interface Frame {
  /** Height of the spine, half length between hips and shoulders. */
  h: number
  half: number
  /** Leg: distance from the middle, knee height, foot height. */
  wide: number
  knee: number
  foot: number
  neck: V3
  head: V3
  tail: V3
  /** Joints that are not where a four-legged animal has them. */
  at?: Partial<Record<Bone, V3>>
  /** What hangs on what, where that is different. */
  up?: Partial<Record<Bone, Bone>>
  /** Where a rider sits: above the spine, ahead of the middle, and how far the legs go apart. */
  sit?: [number, number, number]
}
export const NAMES = ['body', 'neck', 'head', 'tail', 'fl', 'flk', 'fr', 'frk', 'bl', 'blk', 'br', 'brk'] as const
export type Bone = (typeof NAMES)[number]
const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>
export type LegName = 'fl' | 'fr' | 'bl' | 'br'
export const LEGS: LegName[] = ['fl', 'fr', 'bl', 'br']

export class Skin {
  readonly g = new Geo()
  readonly si: number[] = []
  readonly sw: number[] = []
  part(w: (x: number, y: number, z: number) => [Bone, Bone, number], f: (g: Geo) => void, deg = 34) {
    const from = this.g.pos.length / 3
    f(this.g)
    if (deg > 0) this.g.crease(deg, from)
    for (let i = from; i < this.g.pos.length / 3; i++) {
      const [a, b, k] = w(this.g.pos[i * 3], this.g.pos[i * 3 + 1], this.g.pos[i * 3 + 2])
      this.si.push(I[a], I[b], 0, 0)
      this.sw.push(1 - k, k, 0, 0)
    }
    return this
  }
  build() {
    const g = this.g.build()
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    return g
  }
}
export const on = (b: Bone) => (): [Bone, Bone, number] => [b, b, 0]

// Outline of a trunk seen from the front, from the spine down one side.
const RIB: [number, number][] = [[0, 1], [0.48, 0.88], [0.9, 0.46], [1, -0.06], [0.82, -0.6], [0.36, -0.96]]
/** A ring of ten corners around the body at z. */
export const rib = ([z, y, rx, ry]: number[], tilt = 0): V3[] => {
  const half = RIB.map(([a, b]) => [a * rx, y + b * ry, z - b * ry * tilt] as V3)
  return [...half, ...half.slice().reverse().map(([a, b, c]) => [-a, b, c] as V3).slice(0, -1)]
}
/** Trunk, neck or muzzle from rows of [z, y, half width, half height]. `coat` picks a colour by row and corner. */
export function trunk(g: Geo, rows: number[][], coat: (i: number, k: number) => THREE.Color, o: { tilt?: number; k?: number; cap?: [boolean, boolean] } = {}) {
  const k = o.k ?? 0.22
  const n = RIB.length * 2 - 1
  g.grid(rows.map((r) => rib(r, o.tilt ?? 0)), (i: number, c: number) => {
    const side = c < RIB.length - 1 ? c : c >= RIB.length ? n - 1 - c : RIB.length - 1
    const base = coat(i, side)
    return (_x: number, _y: number, _z: number, _nx: number, ny: number, nz: number) => ramp(base, 0.5 + ny * k + nz * 0.05)
  }, { loop: true, cells: true, cap: o.cap ?? [true, true] })
}

/** A leg in rows of [height, forward, half width, half depth, outward, peak], coloured per row, with a hoof or a paw. A peak draws the row up in front, so that a sock ends in a point. */
export function leg(s: Skin, F: Frame, name: LegName, rows: number[][], tone: (i: number) => THREE.Color, end: { hoof?: THREE.Color; paw?: THREE.Color; size: number }) {
  const k = name[1] === 'l' ? 1 : -1
  const z0 = name[0] === 'f' ? F.half : -F.half
  s.part((_x, y) => [name, `${name}k` as Bone, smoothstep(F.knee + F.h * 0.07, F.knee - F.h * 0.07, y)], (g) => {
    const ring = ([y, z, rx, rz, ox = 0, vee = 0]: number[]): V3[] => ([[0, 1], [0.76, 0.72], [1, -0.05], [0.7, -0.78], [0, -1], [-0.7, -0.78], [-1, -0.05], [-0.76, 0.72]] as [number, number][]).map(([a, c]) => [k * (F.wide + ox) + a * rx, y + vee * (c > 0.9 ? 1 : c < -0.9 ? 0.7 : c > 0.5 ? 0.1 : -0.35), z0 + z + c * rz])
    g.grid(rows.map(ring), (i: number) => brushed(tone(i), { k: 0.24 }), { loop: true, cells: true, cap: [true, true] })
    const x = k * F.wide
    const q = end.size
    const zf = z0 + rows[rows.length - 1][1]
    if (end.hoof) {
      for (const h of [-1, 1]) g.hull([[x + h * 0.06 * q, F.foot * 0.95, zf - 0.5 * q], [x + h * 0.52 * q, F.foot * 0.92, zf - 0.42 * q], [x + h * 0.05 * q, F.foot * 0.95, zf + 0.52 * q], [x + h * 0.46 * q, F.foot * 0.9, zf + 0.46 * q], [x + h * 0.05 * q, 0, zf - 0.6 * q], [x + h * 0.68 * q, 0, zf - 0.5 * q], [x + h * 0.05 * q, 0, zf + 1.05 * q], [x + h * 0.5 * q, 0, zf + 0.86 * q]], brushed(end.hoof, { k: 0.3 }))
    } else if (end.paw) {
      g.hull([[x - 0.75 * q, F.foot * 1.1, zf - 0.4 * q], [x + 0.75 * q, F.foot * 1.1, zf - 0.4 * q], [x - 0.95 * q, 0, zf - 0.7 * q], [x + 0.95 * q, 0, zf - 0.7 * q], [x - 0.85 * q, F.foot * 0.7, zf + 0.8 * q], [x + 0.85 * q, F.foot * 0.7, zf + 0.8 * q], [x - 0.95 * q, 0, zf + 0.9 * q], [x + 0.95 * q, 0, zf + 0.9 * q]], brushed(end.paw, { k: 0.3 }))
      for (const h of [-1, 0, 1]) {
        g.hull([[x + (h - 0.28) * 0.64 * q, 0, zf + 0.7 * q], [x + (h + 0.28) * 0.64 * q, 0, zf + 0.7 * q], [x + (h - 0.26) * 0.64 * q, F.foot * 0.62, zf + 0.7 * q], [x + (h + 0.26) * 0.64 * q, F.foot * 0.62, zf + 0.7 * q], [x + (h - 0.2) * 0.66 * q, 0, zf + (h ? 1.5 : 1.66) * q], [x + (h + 0.2) * 0.66 * q, 0, zf + (h ? 1.5 : 1.66) * q], [x + h * 0.66 * q, F.foot * 0.42, zf + (h ? 1.44 : 1.6) * q]], brushed(end.paw, { k: 0.3 }))
        g.strand([[x + h * 0.66 * q, F.foot * 0.24, zf + (h ? 1.44 : 1.6) * q], [x + h * 0.68 * q, F.foot * 0.2, zf + (h ? 1.7 : 1.86) * q], [x + h * 0.68 * q, 0.004, zf + (h ? 1.95 : 2.1) * q]], 0.13 * q, C(0xd8ccc0), C(0x6d6068), { flat: 0.9, n: 2, root: 1 })
      }
    }
  }, 36)
}
/** Points of fur lying backwards along the spine. */
export const ridge = (g: Geo, list: [number, number, number, number][], c: THREE.Color, tip: THREE.Color, seed: number, up = 0.55) => {
  const rng = mulberry(seed)
  for (const [x, y, z, L] of list) {
    const l = L * (0.85 + rng() * 0.3)
    g.strand([[x, y - 0.03, z + 0.03], [x * 1.15, y + l * up * 0.7, z - l * 0.35], [x * 1.25 + (rng() - 0.5) * 0.02, y + l * up, z - l]], L * 0.27, ramp(c, 0.34 + rng() * 0.2), mix(c, tip, 0.2 + rng() * 0.4), { flat: 0.5, n: 3, up: [x * 4, 1, 0], root: 0.95 })
  }
}
/** Tufts hanging around a ring on the neck or chest: centre, radii, how far down and back they lie. */
export function ruff(g: Geo, cen: V3, rx: number, ry: number, lean: number, n: number, L: number, w: number, c: THREE.Color, tip: THREE.Color, seed: number, arc: [number, number] = [0, 1], down = 0.5) {
  tufts(g, (t) => {
    const a = lerp(arc[0], arc[1], t) * Math.PI * 2
    const [s, u] = [Math.sin(a), Math.cos(a)]
    return { p: [cen[0] + s * rx, cen[1] + u * ry, cen[2] - u * ry * lean], out: [s * 0.9, u * 0.9, 0.12], down: [s * 0.28, u * 0.25 - down, -0.78] }
  }, n, L, w, c, tip, seed, 0.62)
}
export const facePair = (g: Geo, pts: V3[], paint: Paint, from: V3) => {
  for (const k of [1, -1]) g.face(pts.map(([x, y, z]) => [x * k, y, z] as V3), paint, [from[0] * k, from[1], from[2]])
}
/** A slanted eye: dark rim, colour, slit or round pupil, one light. */
export function eye(g: Geo, p: V3, w: number, h: number, slant: number, iris: THREE.Color, glow: number, turn: number) {
  for (const k of [1, -1]) g.move(p[0] * k, p[1], p[2], () => {
    const q = (x: number, y: number, z = 0): V3 => [x * w, y * h + x * slant * w, z]
    g.face([q(-1.25, 0.05), q(-0.3, 1.35), q(0.8, 1.0), q(1.35, 0.2), q(0.4, -1.15), q(-0.6, -1.0)], C(0x1d1420), [0, 0, -1])
    g.finish(0, glow, () => g.face([q(-0.85, 0.02, 0.0016), q(-0.2, 0.72, 0.0016), q(0.7, 0.5, 0.0016), q(0.9, 0.12, 0.0016), q(0.25, -0.75, 0.0016), q(-0.45, -0.62, 0.0016)], iris, [0, 0, -1]))
    g.face([q(-0.02, 0.68, 0.003), q(0.28, 0.55, 0.003), q(0.3, -0.5, 0.003), q(0.04, -0.62, 0.003)], C(0x140d14), [0, 0, -1])
    g.face([q(-0.34, 0.5, 0.0042), q(-0.08, 0.62, 0.0042), q(-0.08, 0.2, 0.0042), q(-0.34, 0.16, 0.0042)], C(0xffffff), [0, 0, -1])
  }, k * turn, 0, 0, [k, 1, 1])
}
