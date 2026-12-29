// The shapes of the animals: real bones underneath, big planes on top, fur in thick points.

import * as THREE from 'three'
import { lerp, mulberry, smoothstep } from '../sim/rng.ts'
import type { Species } from '../sim/data.ts'
import { clump, green } from './flora.ts'
import { crest, horn } from './gear.ts'
import { buildGolem, buildSprite } from './stones.ts'
import { C, Geo, brushed, curve, mix, ramp, tufts, type Paint, type V3 } from './geo.ts'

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
}
export const FRAMES: Record<Species | 'keeper', Frame> = {
  rabbit: { h: 0.19, half: 0.11, wide: 0.066, knee: 0.09, foot: 0.022, neck: [0, 0.25, 0.14], head: [0, 0.33, 0.19], tail: [0, 0.23, -0.2] },
  deer: { h: 1.04, half: 0.42, wide: 0.125, knee: 0.53, foot: 0.09, neck: [0, 1.2, 0.48], head: [0, 1.64, 0.7], tail: [0, 1.19, -0.56] },
  boar: { h: 0.62, half: 0.4, wide: 0.185, knee: 0.3, foot: 0.07, neck: [0, 0.76, 0.48], head: [0, 0.7, 0.66], tail: [0, 0.78, -0.62] },
  wolf: { h: 0.74, half: 0.43, wide: 0.14, knee: 0.38, foot: 0.075, neck: [0, 0.88, 0.5], head: [0, 1.05, 0.76], tail: [0, 0.82, -0.58] },
  moose: { h: 1.72, half: 0.74, wide: 0.225, knee: 0.92, foot: 0.13, neck: [0, 1.98, 0.86], head: [0, 2.12, 1.36], tail: [0, 1.86, -1.0] },
  bear: { h: 1.12, half: 0.62, wide: 0.29, knee: 0.56, foot: 0.1, neck: [0, 1.3, 0.74], head: [0, 1.34, 1.06], tail: [0, 1.24, -0.96] },
  golem: {
    h: 1.5, half: 0, wide: 0.5, knee: 0.86, foot: 0.2, neck: [0, 2.78, 0.3], head: [0, 2.9, 0.5], tail: [0, 2.2, 0],
    at: { fl: [1.16, 2.72, 0], flk: [1.46, 1.8, 0.08], fr: [-1.16, 2.72, 0], frk: [-1.46, 1.8, 0.08], bl: [0.46, 1.34, 0], blk: [0.52, 0.86, 0], br: [-0.46, 1.34, 0], brk: [-0.52, 0.86, 0] },
  },
  sprite: {
    h: 0.42, half: 0, wide: 0.15, knee: 0.18, foot: 0.05, neck: [0, 0.62, 0.02], head: [0, 0.64, 0.04], tail: [0, 0.5, -0.2],
    at: { fl: [0.33, 0.6, 0.02], flk: [0.41, 0.42, 0.05], fr: [-0.33, 0.6, 0.02], frk: [-0.41, 0.42, 0.05], bl: [0.14, 0.32, 0], blk: [0.16, 0.18, 0.02], br: [-0.14, 0.32, 0], brk: [-0.16, 0.18, 0.02] },
  },
  keeper: { h: 1.35, half: 1.15, wide: 0.92, knee: 0.7, foot: 0.12, neck: [0, 1.35, 1.55], head: [0, 1.6, 2.35], tail: [0, 1.1, -1.75] },
}
export const NAMES = ['body', 'neck', 'head', 'tail', 'fl', 'flk', 'fr', 'frk', 'bl', 'blk', 'br', 'brk'] as const
export type Bone = (typeof NAMES)[number]
const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>
type LegName = 'fl' | 'fr' | 'bl' | 'br'
const LEGS: LegName[] = ['fl', 'fr', 'bl', 'br']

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
const on = (b: Bone) => (): [Bone, Bone, number] => [b, b, 0]

// Outline of a trunk seen from the front, from the spine down one side.
const RIB: [number, number][] = [[0, 1], [0.48, 0.88], [0.9, 0.46], [1, -0.06], [0.82, -0.6], [0.36, -0.96]]
/** A ring of ten corners around the body at z. */
const rib = ([z, y, rx, ry]: number[], tilt = 0): V3[] => {
  const half = RIB.map(([a, b]) => [a * rx, y + b * ry, z - b * ry * tilt] as V3)
  return [...half, ...half.slice().reverse().map(([a, b, c]) => [-a, b, c] as V3).slice(0, -1)]
}
/** Trunk, neck or muzzle from rows of [z, y, half width, half height]. `coat` picks a colour by row and corner. */
function trunk(g: Geo, rows: number[][], coat: (i: number, k: number) => THREE.Color, o: { tilt?: number; k?: number; cap?: [boolean, boolean] } = {}) {
  const k = o.k ?? 0.22
  const n = RIB.length * 2 - 1
  g.grid(rows.map((r) => rib(r, o.tilt ?? 0)), (i: number, c: number) => {
    const side = c < RIB.length - 1 ? c : c >= RIB.length ? n - 1 - c : RIB.length - 1
    const base = coat(i, side)
    return (_x: number, _y: number, _z: number, _nx: number, ny: number, nz: number) => ramp(base, 0.5 + ny * k + nz * 0.05)
  }, { loop: true, cells: true, cap: o.cap ?? [true, true] })
}

/** A leg in rows of [height, forward, half width, half depth, outward, peak], coloured per row, with a hoof or a paw. A peak draws the row up in front, so that a sock ends in a point. */
function leg(s: Skin, F: Frame, name: LegName, rows: number[][], tone: (i: number) => THREE.Color, end: { hoof?: THREE.Color; paw?: THREE.Color; size: number }) {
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
const ridge = (g: Geo, list: [number, number, number, number][], c: THREE.Color, tip: THREE.Color, seed: number, up = 0.55) => {
  const rng = mulberry(seed)
  for (const [x, y, z, L] of list) {
    const l = L * (0.85 + rng() * 0.3)
    g.strand([[x, y - 0.03, z + 0.03], [x * 1.15, y + l * up * 0.7, z - l * 0.35], [x * 1.25 + (rng() - 0.5) * 0.02, y + l * up, z - l]], L * 0.27, ramp(c, 0.34 + rng() * 0.2), mix(c, tip, 0.2 + rng() * 0.4), { flat: 0.5, n: 3, up: [x * 4, 1, 0], root: 0.95 })
  }
}
/** Tufts hanging around a ring on the neck or chest: centre, radii, how far down and back they lie. */
function ruff(g: Geo, cen: V3, rx: number, ry: number, lean: number, n: number, L: number, w: number, c: THREE.Color, tip: THREE.Color, seed: number, arc: [number, number] = [0, 1], down = 0.5) {
  tufts(g, (t) => {
    const a = lerp(arc[0], arc[1], t) * Math.PI * 2
    const [s, u] = [Math.sin(a), Math.cos(a)]
    return { p: [cen[0] + s * rx, cen[1] + u * ry, cen[2] - u * ry * lean], out: [s * 0.9, u * 0.9, 0.12], down: [s * 0.28, u * 0.25 - down, -0.78] }
  }, n, L, w, c, tip, seed, 0.62)
}
const facePair = (g: Geo, pts: V3[], paint: Paint, from: V3) => {
  for (const k of [1, -1]) g.face(pts.map(([x, y, z]) => [x * k, y, z] as V3), paint, [from[0] * k, from[1], from[2]])
}
/** A slanted eye: dark rim, colour, slit or round pupil, one light. */
function eye(g: Geo, p: V3, w: number, h: number, slant: number, iris: THREE.Color, glow: number, turn: number) {
  for (const k of [1, -1]) g.move(p[0] * k, p[1], p[2], () => {
    const q = (x: number, y: number, z = 0): V3 => [x * w, y * h + x * slant * w, z]
    g.face([q(-1.25, 0.05), q(-0.3, 1.35), q(0.8, 1.0), q(1.35, 0.2), q(0.4, -1.15), q(-0.6, -1.0)], C(0x1d1420), [0, 0, -1])
    g.finish(0, glow, () => g.face([q(-0.85, 0.02, 0.0016), q(-0.2, 0.72, 0.0016), q(0.7, 0.5, 0.0016), q(0.9, 0.12, 0.0016), q(0.25, -0.75, 0.0016), q(-0.45, -0.62, 0.0016)], iris, [0, 0, -1]))
    g.face([q(-0.02, 0.68, 0.003), q(0.28, 0.55, 0.003), q(0.3, -0.5, 0.003), q(0.04, -0.62, 0.003)], C(0x140d14), [0, 0, -1])
    g.face([q(-0.34, 0.5, 0.0042), q(-0.08, 0.62, 0.0042), q(-0.08, 0.2, 0.0042), q(-0.34, 0.16, 0.0042)], C(0xffffff), [0, 0, -1])
  }, k * turn, 0, 0, [k, 1, 1])
}

const RABBIT = { a: C(0x9c6a48), b: C(0x6f4534), w: C(0xf0e0cc) }
const DEER = { a: C(0xb0683a), b: C(0x7c412c), w: C(0xf2e2cc) }
const BOAR = { a: C(0x5b3f3c), b: C(0x35252c), w: C(0x9a6a4e) }
const WOLF = { a: C(0x5d566c), b: C(0x322c40), w: C(0xb8aab0) }
const BEAR = { a: C(0x70452f), b: C(0x3d2627), w: C(0xc29263) }
const MOOSE = { a: C(0x3b323f), b: C(0x241d2a), w: C(0xe6d9d2) }

export const BUILD: Record<Species, (tack?: boolean) => THREE.BufferGeometry> = {
  rabbit() {
    const s = new Skin()
    const F = FRAMES.rabbit
    const { a, b, w } = RABBIT
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.1, 0.19, z) * 0.7], (g) => {
      trunk(g, [[-0.215, 0.17, 0.045, 0.06], [-0.18, 0.18, 0.095, 0.115], [-0.09, 0.195, 0.125, 0.145], [0.02, 0.195, 0.105, 0.125], [0.11, 0.21, 0.088, 0.112], [0.17, 0.25, 0.062, 0.078]], (i, k) => (k >= 4 ? w : k <= 1 || i === 0 ? b : a))
      ruff(g, [0, 0.215, 0.165], 0.06, 0.07, 0.3, 7, 0.07, 0.024, w, C(0xffffff), 2, [0.3, 0.7], 0.9)
    })
    s.part(on('head'), (g) => {
      trunk(g, [[0.115, 0.335, 0.045, 0.05], [0.15, 0.345, 0.074, 0.076], [0.205, 0.335, 0.07, 0.07], [0.255, 0.315, 0.046, 0.048], [0.285, 0.306, 0.026, 0.028]], (i, k) => (i >= 3 || k >= 3 ? w : k <= 1 ? b : a))
      g.hull([[-0.013, 0.322, 0.283], [0.013, 0.322, 0.283], [0, 0.306, 0.293], [0, 0.32, 0.297]], C(0xc26a6a))
      eye(g, [0.066, 0.35, 0.215], 0.017, 0.015, 0, C(0x3a2018), 0, 1.1)
      for (const k of [-1, 1]) {
        const tip: V3 = [k * 0.074, 0.6, 0.085]
        g.hull([[k * 0.016, 0.4, 0.16], [k * 0.056, 0.395, 0.15], [k * 0.034, 0.4, 0.135], [k * 0.026, 0.5, 0.138], [k * 0.082, 0.49, 0.118], [k * 0.056, 0.5, 0.1], tip], (_x, y, _z, _nx, _ny, nz) => ramp(mix(a, b, smoothstep(0.42, 0.6, y)), 0.5 + nz * 0.2))
        g.face([[k * 0.026, 0.41, 0.1585], [k * 0.05, 0.408, 0.1525], [k * 0.071, 0.49, 0.1255], [k * 0.071, 0.568, 0.0985], [k * 0.036, 0.5, 0.1395]], C(0xd99a86), [k * 0.05, 0.48, 0])
      }
    })
    s.part(on('tail'), (g) => {
      for (const [x, y, z] of [[0, 0.05, -0.045], [0.034, 0.03, -0.035], [-0.034, 0.03, -0.035], [0, 0.0, -0.06], [0.02, 0.055, -0.02], [-0.02, 0.055, -0.02]]) g.strand([[x * 0.3, 0.215, -0.205], [x * 0.8, 0.215 + y * 0.7, -0.21 + z * 0.6], [x * 1.3, 0.215 + y * 1.2, -0.215 + z]], 0.026, ramp(w, 0.45), C(0xffffff), { flat: 0.7, n: 2, root: 0.9 })
    })
    for (const n of LEGS) {
      const k = n[1] === 'l' ? 1 : -1
      s.part(on(n), (g) => {
        if (n[0] === 'f') {
          g.hull([[k * 0.03, 0.17, 0.1], [k * 0.076, 0.165, 0.1], [k * 0.05, 0.16, 0.14], [k * 0.05, 0.16, 0.07], [k * 0.034, 0.03, 0.12], [k * 0.068, 0.03, 0.12], [k * 0.05, 0.03, 0.145]], brushed(a, { k: 0.26 }))
          g.hull([[k * 0.03, 0, 0.115], [k * 0.074, 0, 0.115], [k * 0.032, 0.036, 0.12], [k * 0.07, 0.036, 0.12], [k * 0.034, 0, 0.185], [k * 0.07, 0, 0.185], [k * 0.05, 0.022, 0.185]], brushed(w, { k: 0.26 }))
        } else {
          g.hull([[k * 0.05, 0.22, -0.07], [k * 0.112, 0.2, -0.09], [k * 0.13, 0.12, -0.07], [k * 0.112, 0.14, 0.0], [k * 0.06, 0.05, -0.02], [k * 0.12, 0.045, -0.05], [k * 0.112, 0.07, -0.16], [k * 0.05, 0.08, -0.17], [k * 0.06, 0.2, -0.15]], brushed(b, { k: 0.26 }))
          g.hull([[k * 0.06, 0, -0.13], [k * 0.112, 0, -0.13], [k * 0.064, 0.044, -0.12], [k * 0.108, 0.044, -0.12], [k * 0.06, 0, 0.055], [k * 0.118, 0, 0.05], [k * 0.068, 0.03, 0.045], [k * 0.108, 0.03, 0.045]], brushed(w, { k: 0.26 }))
        }
      })
    }
    void F
    return s.build()
  },

  deer() {
    const s = new Skin()
    const F = FRAMES.deer
    const { a, b, w } = DEER
    const hoof = C(0x33262e)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.38, 0.58, z) * 0.55], (g) => {
      trunk(g, [[-0.66, 1.1, 0.06, 0.08], [-0.6, 1.08, 0.14, 0.18], [-0.44, 1.07, 0.185, 0.225], [-0.18, 1.06, 0.175, 0.205], [0.1, 1.06, 0.195, 0.245], [0.36, 1.09, 0.185, 0.275], [0.52, 1.15, 0.13, 0.215], [0.6, 1.21, 0.07, 0.13]], (i, k) => (i === 0 ? w : k >= 4 && i < 5 ? w : k <= 0 ? b : k === 1 && i < 5 ? ramp(b, 0.64) : a))
      // Spots in two rows, cut as diamonds.
      for (const k of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
        const z = -0.46 + i * 0.13 + r * 0.06
        const x = [0.105, 0.158][r]
        const y = [1.232, 1.162][r] + (z > 0.05 ? 0.02 : 0)
        g.hull([[k * (x + 0.012), y, z - 0.024], [k * (x + 0.012), y, z + 0.024], [k * (x - 0.004), y + 0.022, z], [k * (x + 0.026), y - 0.02, z], [k * (x + 0.02), y + 0.01, z], [k * x * 0.9, y - 0.02, z]], w)
      }
      ruff(g, [0, 1.12, 0.56], 0.11, 0.16, 0.5, 9, 0.16, 0.04, a, w, 4, [0.28, 0.72], 0.9)
    })
    s.part((_x, y) => ['neck', 'head', smoothstep(1.5, 1.64, y) * 0.6], (g) => {
      const ring = (y: number, z: number, rx: number, rz: number): V3[] => ([[0, 1], [0.66, 0.74], [1, 0], [0.62, -0.8], [0, -1], [-0.62, -0.8], [-1, 0], [-0.66, 0.74]] as [number, number][]).map(([x, c]) => [x * rx, y - c * rz * 0.4, z + c * rz])
      g.grid([ring(1.16, 0.44, 0.14, 0.2), ring(1.32, 0.53, 0.105, 0.145), ring(1.48, 0.61, 0.08, 0.11), ring(1.64, 0.68, 0.072, 0.092)], (_i: number, k: number) => brushed(k === 0 || k === 7 ? w : k === 3 || k === 4 ? b : a, { k: 0.2 }), { loop: true, cells: true })
    })
    s.part(on('head'), (g) => {
      trunk(g, [[0.59, 1.66, 0.05, 0.055], [0.64, 1.68, 0.082, 0.09], [0.74, 1.665, 0.078, 0.084], [0.84, 1.62, 0.054, 0.058], [0.95, 1.578, 0.041, 0.044], [0.995, 1.57, 0.03, 0.033]], (i, k) => (i >= 4 ? C(0x33262e) : k >= 4 || i === 3 ? (k <= 1 ? a : w) : k <= 1 ? b : a))
      g.hull([[-0.028, 1.592, 0.985], [0.028, 1.592, 0.985], [-0.02, 1.556, 1.0], [0.02, 1.556, 1.0], [0, 1.594, 1.008]], brushed(C(0x2a1d26), { k: 0.3 }))
      eye(g, [0.0765, 1.692, 0.765], 0.022, 0.0165, -0.12, C(0x5a2f1c), 0, 1.02)
      for (const k of [-1, 1]) {
        g.hull([[k * 0.05, 1.74, 0.645], [k * 0.062, 1.715, 0.66], [k * 0.062, 1.735, 0.625], [k * 0.14, 1.8, 0.62], [k * 0.15, 1.76, 0.635], [k * 0.15, 1.78, 0.595], [k * 0.25, 1.81, 0.585]], brushed(b, { k: 0.28 }))
        g.face([[k * 0.075, 1.74, 0.6605], [k * 0.142, 1.79, 0.6365], [k * 0.222, 1.804, 0.602], [k * 0.15, 1.764, 0.6405]], C(0xe0a890), [k * 0.12, 1.75, 0.3])
        // Antlers in straight, tapering lengths.
        const bone = C(0xd9bd93)
        const tip = C(0xf6ead2)
        const beam: V3[] = [[k * 0.036, 1.755, 0.66], [k * 0.105, 1.9, 0.575], [k * 0.225, 2.03, 0.56], [k * 0.262, 2.2, 0.655]]
        g.strand(beam, 0.027, bone, tip, { flat: 0.85, n: 3, up: [0, 0, 1], root: 1 })
        g.strand([beam[1], [k * 0.108, 1.955, 0.685], [k * 0.098, 2.045, 0.745]], 0.018, bone, tip, { flat: 0.85, n: 2, up: [1, 0, 0], root: 1 })
        g.strand([[k * 0.045, 1.782, 0.64], [k * 0.065, 1.83, 0.735], [k * 0.06, 1.905, 0.782]], 0.0155, bone, tip, { flat: 0.85, n: 2, up: [1, 0, 0], root: 1 })
        g.strand([beam[2], [k * 0.315, 2.1, 0.515], [k * 0.355, 2.215, 0.52]], 0.018, bone, tip, { flat: 0.85, n: 2, up: [0, 0, 1], root: 1 })
      }
    })
    s.part(on('tail'), (g) => {
      for (const x of [-0.03, 0, 0.03]) g.strand([[x * 0.5, 1.2, -0.62], [x, 1.16, -0.7], [x * 1.4, 1.0 + Math.abs(x), -0.72]], 0.036, x ? ramp(w, 0.44) : b, C(0xffffff), { flat: 0.5, n: 3, up: [0, 0.3, 1], root: 0.8 })
    })
    for (const n of LEGS) {
      const hind = n[0] === 'b'
      leg(s, F, n, hind
        ? [[1.2, -0.02, 0.045, 0.09, -0.02], [1.06, -0.02, 0.088, 0.165], [0.86, 0.02, 0.07, 0.115], [0.7, -0.02, 0.046, 0.066], [0.55, -0.1, 0.037, 0.053, 0, 0.07], [0.44, -0.09, 0.031, 0.038], [0.3, -0.05, 0.026, 0.03], [0.13, -0.02, 0.029, 0.034], [0.085, -0.005, 0.026, 0.03]]
        : [[1.2, 0.0, 0.04, 0.1, -0.03], [1.04, 0.01, 0.07, 0.115], [0.84, 0.0, 0.052, 0.07], [0.64, 0.0, 0.037, 0.046], [0.52, 0.01, 0.037, 0.042, 0, 0.07], [0.42, 0.0, 0.028, 0.031], [0.28, 0.0, 0.025, 0.028], [0.13, 0.0, 0.029, 0.033], [0.085, 0.01, 0.026, 0.03]],
      (i) => (i >= 4 ? w : i === 3 ? ramp(a, 0.4) : a), { hoof, size: 0.055 })
    }
    return s.build()
  },

  boar() {
    const s = new Skin()
    const F = FRAMES.boar
    const { a, b, w } = BOAR
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.36, 0.56, z) * 0.6], (g) => {
      trunk(g, [[-0.68, 0.7, 0.08, 0.1], [-0.62, 0.7, 0.19, 0.215], [-0.42, 0.69, 0.245, 0.265], [-0.12, 0.7, 0.255, 0.275], [0.14, 0.76, 0.285, 0.345], [0.36, 0.79, 0.285, 0.365], [0.52, 0.78, 0.235, 0.3], [0.62, 0.76, 0.17, 0.22]], (_i, k) => (k <= 0 ? b : k === 1 ? ramp(b, 0.62) : k >= 4 ? w : a))
      // The crest: points from the brow to the rump.
      const list: [number, number, number, number][] = []
      const top = (z: number) => (z > 0.36 ? 1.14 - (z - 0.36) * 0.35 : z > 0.1 ? 1.08 + (z - 0.1) * 0.22 : 0.97 + (z + 0.6) * 0.15)
      for (let i = 0; i < 15; i++) {
        const z = 0.62 - i * 0.082
        const L = z > 0 ? 0.24 : 0.17 + z * 0.08
        list.push([0, top(z), z, L], [0.05, top(z - 0.03) - 0.02, z - 0.035, L * 0.86], [-0.05, top(z - 0.03) - 0.02, z - 0.035, L * 0.86])
      }
      ridge(g, list, b, C(0xa0522e), 4, 0.8)
      // Shaggy sides.
      for (const k of [1, -1]) tufts(g, (t) => {
        const z = lerp(0.5, -0.5, t)
        const r = z > 0 ? 0.285 : 0.25
        const y = 0.7 + Math.sin(t * 40) * 0.09
        return { p: [k * r * 0.93, y, z], out: [k, 0.2, 0], down: [k * 0.1, -0.7, -0.6] }
      }, 15, 0.17, 0.042, a, w, 7 + k, 0.45)
    })
    s.part(on('head'), (g) => {
      trunk(g, [[0.52, 0.8, 0.17, 0.2], [0.66, 0.77, 0.185, 0.2], [0.8, 0.715, 0.145, 0.155], [0.94, 0.65, 0.1, 0.105], [1.07, 0.605, 0.082, 0.084], [1.12, 0.6, 0.09, 0.088]], (i, k) => (i >= 4 ? C(0xa86858) : k <= 1 ? b : k >= 4 ? w : a))
      trunk(g, [[1.118, 0.6, 0.092, 0.09], [1.142, 0.602, 0.076, 0.074]], () => C(0xc48470))
      facePair(g, [[0.018, 0.63, 1.1435], [0.05, 0.622, 1.1435], [0.046, 0.582, 1.1435], [0.022, 0.578, 1.1435]], C(0x3a1f28), [0, 0.6, 0])
      eye(g, [0.139, 0.795, 0.81], 0.024, 0.0155, -0.35, C(0xd8802c), 0.25, 0.86)
      for (const k of [-1, 1]) {
        horn(g, [[k * 0.075, 0.555, 0.985], [k * 0.15, 0.545, 1.03], [k * 0.185, 0.64, 1.045], [k * 0.165, 0.745, 1.0]], 0.032, C(0xd6bd98), C(0xfff6e4), 5, 5)
        g.strand([[k * 0.07, 0.575, 1.05], [k * 0.11, 0.585, 1.085], [k * 0.118, 0.64, 1.085]], 0.014, C(0xe0cba8), C(0xfff6e4), { flat: 0.9, n: 2, root: 1 })
        g.hull([[k * 0.1, 0.94, 0.62], [k * 0.165, 0.9, 0.62], [k * 0.13, 0.92, 0.57], [k * 0.13, 0.92, 0.665], [k * 0.2, 1.0, 0.6], [k * 0.225, 1.09, 0.56]], brushed(b, { k: 0.3 }))
        g.face([[k * 0.118, 0.945, 0.6705], [k * 0.158, 0.925, 0.6575], [k * 0.215, 1.05, 0.598]], C(0xa05a50), [k * 0.15, 0.95, 0])
      }
      ridge(g, [[0, 0.96, 0.74, 0.2], [0.05, 0.955, 0.7, 0.2], [-0.05, 0.955, 0.7, 0.2], [0, 0.985, 0.64, 0.22]], b, C(0xa0522e), 12, 0.75)
      for (const k of [1, -1]) tufts(g, (t) => ({ p: [k * 0.17, 0.76 - t * 0.14, 0.62 - t * 0.02], out: [k, 0, 0.2], down: [k * 0.3, -0.6, -0.6] }), 4, 0.15, 0.04, a, w, 30 + k, 0.6)
    })
    s.part(on('tail'), (g) => {
      g.strand([[0, 0.82, -0.66], [0, 0.76, -0.74], [0.01, 0.62, -0.75]], 0.02, a, b, { flat: 0.9, n: 3, root: 1 })
      for (const x of [-0.02, 0.02]) g.strand([[0.01, 0.66, -0.75], [0.01 + x, 0.58, -0.765], [0.01 + x * 1.5, 0.48, -0.75]], 0.024, b, C(0x1d141a), { flat: 0.6, n: 2, up: [0, 0, 1], root: 0.6 })
    })
    for (const n of LEGS) {
      const hind = n[0] === 'b'
      leg(s, F, n, hind
        ? [[0.84, -0.02, 0.06, 0.14, -0.02], [0.68, -0.01, 0.115, 0.185], [0.5, 0.02, 0.095, 0.13], [0.36, -0.05, 0.062, 0.075], [0.28, -0.07, 0.05, 0.056], [0.16, -0.03, 0.044, 0.048], [0.065, 0, 0.042, 0.046]]
        : [[0.88, 0, 0.06, 0.15, -0.03], [0.66, 0.02, 0.105, 0.15], [0.46, 0.01, 0.082, 0.1], [0.32, 0, 0.058, 0.064], [0.18, 0, 0.044, 0.047], [0.065, 0.01, 0.044, 0.048]],
      (i) => (i >= (hind ? 3 : 2) ? b : a), { hoof: C(0x231a22), size: 0.075 })
    }
    return s.build()
  },

  wolf() {
    const s = new Skin()
    const F = FRAMES.wolf
    const { a, b, w } = WOLF
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.36, 0.56, z) * 0.55], (g) => {
      trunk(g, [[-0.66, 0.8, 0.055, 0.075], [-0.6, 0.79, 0.135, 0.16], [-0.44, 0.78, 0.17, 0.2], [-0.18, 0.78, 0.15, 0.175], [0.1, 0.77, 0.19, 0.24], [0.36, 0.8, 0.21, 0.285], [0.54, 0.86, 0.175, 0.245], [0.64, 0.92, 0.12, 0.17]], (_i, k) => (k <= 1 ? b : k >= 4 ? w : a))
      const list: [number, number, number, number][] = []
      const top = (z: number) => (z > 0.36 ? 1.08 + (z - 0.36) * 0.1 : z > -0.18 ? 0.955 + (z + 0.18) * 0.23 : 0.955 + (-0.18 - z) * 0.06)
      for (let i = 0; i < 11; i++) {
        const z = 0.56 - i * 0.108
        const L = z > 0.1 ? 0.27 : z > -0.3 ? 0.19 : 0.16
        list.push([0, top(z), z, L], [0.06, top(z - 0.05) - 0.025, z - 0.05, L * 0.9], [-0.06, top(z - 0.05) - 0.025, z - 0.05, L * 0.9])
      }
      ridge(g, list, b, a, 3, 0.52)
      for (const k of [1, -1]) {
        // Shoulder, elbow, flank and thigh.
        tufts(g, (t) => ({ p: [k * 0.195, 0.93 - t * 0.12, 0.42 - t * 0.5], out: [k, 0.3, 0], down: [k * 0.05, -0.42, -0.86] }), 8, 0.2, 0.048, a, b, 11 + k, 0.45)
        tufts(g, (t) => ({ p: [k * 0.17, 0.62 + t * 0.03, 0.28 - t * 0.66], out: [k * 0.8, -0.3, 0], down: [k * 0.05, -0.55, -0.72] }), 8, 0.15, 0.042, a, w, 21 + k, 0.4)
      }
      ruff(g, [0, 0.82, 0.6], 0.12, 0.2, 0.4, 9, 0.24, 0.05, w, a, 9, [0.3, 0.7], 1.0)
    })
    s.part((_x, y, z) => ['neck', 'head', smoothstep(0.66, 0.78, z) * smoothstep(0.92, 1.02, y) * 0.55], (g) => {
      trunk(g, [[0.46, 0.9, 0.17, 0.215], [0.6, 0.98, 0.15, 0.185], [0.74, 1.05, 0.12, 0.14]], (_i, k) => (k <= 1 ? b : k >= 4 ? w : a), { tilt: 0.35 })
      // The mane, in three rings.
      ruff(g, [0, 0.92, 0.5], 0.175, 0.215, 0.3, 17, 0.27, 0.056, a, b, 5, [0, 1], 0.24)
      ruff(g, [0, 0.99, 0.62], 0.15, 0.18, 0.3, 15, 0.24, 0.052, b, a, 6, [0, 1], 0.2)
      ruff(g, [0, 1.03, 0.73], 0.122, 0.142, 0.2, 13, 0.2, 0.046, a, w, 7, [0, 1], 0.24)
    })
    s.part(on('head'), (g) => {
      trunk(g, [[0.7, 1.07, 0.09, 0.09], [0.76, 1.095, 0.13, 0.125], [0.87, 1.075, 0.118, 0.112], [0.95, 1.035, 0.07, 0.076], [1.08, 1.005, 0.054, 0.053], [1.17, 0.998, 0.042, 0.042]], (i, k) => (i >= 3 ? (k <= 1 ? a : w) : k <= 1 ? b : k >= 3 ? w : a))
      // Lower jaw, a little open.
      trunk(g, [[0.8, 0.985, 0.068, 0.038], [0.96, 0.95, 0.046, 0.026], [1.1, 0.925, 0.034, 0.02], [1.135, 0.924, 0.02, 0.014]], (_i, k) => (k <= 1 ? C(0x8a3338) : w))
      g.hull([[-0.026, 1.03, 1.16], [0.026, 1.03, 1.16], [-0.018, 0.996, 1.185], [0.018, 0.996, 1.185], [0, 1.034, 1.194]], brushed(C(0x1f1822), { k: 0.35 }))
      for (const k of [-1, 1]) {
        g.strand([[k * 0.034, 0.975, 1.135], [k * 0.035, 0.945, 1.142], [k * 0.032, 0.905, 1.134]], 0.0115, C(0xfff6e4), C(0xffffff), { flat: 0.9, n: 2, up: [0, 0, 1], root: 1 })
        g.strand([[k * 0.027, 0.938, 1.11], [k * 0.028, 0.96, 1.116], [k * 0.026, 0.985, 1.112]], 0.0085, C(0xfff6e4), C(0xffffff), { flat: 0.9, n: 2, up: [0, 0, 1], root: 1 })
        for (let i = 0; i < 3; i++) g.strand([[k * (0.043 + i * 0.004), 0.972, 1.08 - i * 0.04], [k * (0.044 + i * 0.004), 0.96, 1.08 - i * 0.04], [k * (0.043 + i * 0.004), 0.944, 1.08 - i * 0.04]], 0.008, C(0xfff6e4), C(0xffffff), { flat: 0.9, n: 2, up: [0, 0, 1], root: 1 })
        // Ears.
        g.hull([[k * 0.03, 1.2, 0.77], [k * 0.112, 1.16, 0.76], [k * 0.065, 1.17, 0.715], [k * 0.07, 1.175, 0.81], [k * 0.125, 1.375, 0.735]], brushed(b, { k: 0.3 }))
        g.face([[k * 0.05, 1.2, 0.812], [k * 0.098, 1.178, 0.8], [k * 0.12, 1.33, 0.752]], C(0x9a6a6c), [k * 0.08, 1.2, 0.3])
        // Heavy brow over the eye.
        g.hull([[k * 0.018, 1.155, 0.93], [k * 0.095, 1.17, 0.865], [k * 0.03, 1.118, 0.962], [k * 0.102, 1.136, 0.896], [k * 0.05, 1.18, 0.85]], brushed(b, { k: 0.3 }))
      }
      eye(g, [0.0785, 1.108, 0.932], 0.026, 0.0125, 0.42, C(0xffc02e), 0.9, 0.86)
      for (const k of [1, -1]) tufts(g, (t) => ({ p: [k * (0.118 - t * 0.02), 1.06 - t * 0.09, 0.86 - t * 0.03], out: [k, 0.05, 0.1], down: [k * 0.35, -0.42, -0.8] }), 5, 0.15, 0.04, w, a, 41 + k, 0.7)
    })
    s.part(on('tail'), (g) => {
      const spine = curve([[0, 0.86, -0.6], [0, 0.86, -0.76], [0, 0.72, -0.95], [0, 0.56, -1.08]], 8)
      const rng = mulberry(8)
      spine.slice(0, 7).forEach((p, i) => {
        const L = 0.2 - i * 0.006
        for (const [x, y] of [[0, 1], [0.8, 0.3], [-0.8, 0.3], [0.5, -0.8], [-0.5, -0.8]]) {
          const q = 0.052 + Math.sin((i / 6) * Math.PI) * 0.03
          g.strand([[p[0] + x * 0.01, p[1] + y * 0.01, p[2] + 0.03], [p[0] + x * q, p[1] + y * q - 0.045, p[2] - 0.08], [p[0] + x * q * 0.7, p[1] + y * q * 0.6 - 0.12, p[2] - L]], 0.042, ramp(i > 4 ? b : a, 0.34 + rng() * 0.24), i > 3 ? b : mix(a, b, 0.6), { flat: 0.5, n: 3, up: [x, y, 0.2], root: 0.8 })
        }
      })
    })
    for (const n of LEGS) {
      const hind = n[0] === 'b'
      leg(s, F, n, hind
        ? [[0.92, -0.02, 0.05, 0.12, -0.02], [0.78, -0.02, 0.098, 0.175], [0.6, 0.03, 0.08, 0.13], [0.47, -0.04, 0.054, 0.078], [0.36, -0.115, 0.044, 0.058, 0, 0.06], [0.24, -0.07, 0.039, 0.044], [0.08, 0, 0.046, 0.05]]
        : [[0.92, 0, 0.05, 0.12, -0.02], [0.72, 0.02, 0.085, 0.13], [0.52, 0, 0.066, 0.084], [0.37, 0.005, 0.05, 0.057, 0, 0.07], [0.24, 0, 0.042, 0.047], [0.08, 0.01, 0.048, 0.053]],
      (i) => (i >= (hind ? 4 : 3) ? w : a), { paw: w, size: 0.066 })
      const k = n[1] === 'l' ? 1 : -1
      s.part(on(n), (g) => tufts(g, (t) => ({ p: [k * (F.wide + (t - 0.5) * 0.08), hind ? 0.56 - t * 0.06 : 0.6 - t * 0.05, (hind ? -F.half - 0.06 : F.half - 0.08)], out: [k * (t - 0.4), 0, -1], down: [0, -0.8, -0.55] }), 4, 0.15, 0.038, a, b, 50 + LEGS.indexOf(n), 0.6))
    }
    return s.build()
  },

  golem: () => buildGolem(new Skin()),
  sprite: () => buildSprite(new Skin()),

  bear() {
    const s = new Skin()
    const F = FRAMES.bear
    const { a, b, w } = BEAR
    const tip = C(0xa5683c)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.52, 0.84, z) * 0.55], (g) => {
      trunk(g, [[-1.04, 1.08, 0.12, 0.15], [-0.95, 1.05, 0.34, 0.39], [-0.66, 1.03, 0.45, 0.48], [-0.24, 1.0, 0.45, 0.47], [0.16, 1.07, 0.48, 0.55], [0.5, 1.17, 0.5, 0.63], [0.78, 1.2, 0.42, 0.54], [0.96, 1.24, 0.29, 0.4]], (_i, k) => (k <= 1 ? b : k >= 4 ? ramp(a, 0.4) : a), { k: 0.26 })
      const top = (z: number) => (z > 0.5 ? 1.78 - (z - 0.5) * 0.3 : z > -0.1 ? 1.5 + (z + 0.1) * 0.46 : 1.5)
      const list: [number, number, number, number][] = []
      for (let i = 0; i < 13; i++) {
        const z = 0.88 - i * 0.145
        const L = z > 0.1 ? 0.3 : 0.22
        list.push([0, top(z), z, L], [0.13, top(z - 0.05) - 0.05, z - 0.06, L * 0.92], [-0.13, top(z - 0.05) - 0.05, z - 0.06, L * 0.92])
      }
      ridge(g, list, b, tip, 5, 0.46)
      for (const k of [1, -1]) {
        tufts(g, (t) => ({ p: [k * 0.46, 1.32 - t * 0.1, 0.62 - t * 1.3], out: [k, 0.35, 0], down: [k * 0.08, -0.55, -0.8] }), 13, 0.27, 0.075, a, tip, 11 + k, 0.4)
        tufts(g, (t) => ({ p: [k * 0.43, 0.9, 0.5 - t * 1.25], out: [k, -0.1, 0], down: [k * 0.08, -0.8, -0.55] }), 12, 0.26, 0.075, a, b, 21 + k, 0.35)
      }
      ruff(g, [0, 1.14, 0.88], 0.3, 0.42, 0.35, 11, 0.32, 0.09, a, tip, 9, [0.26, 0.74], 0.9)
    })
    s.part((_x, _y, z) => ['neck', 'head', smoothstep(0.94, 1.12, z) * 0.55], (g) => {
      trunk(g, [[0.68, 1.24, 0.38, 0.45], [0.9, 1.3, 0.32, 0.37], [1.08, 1.34, 0.27, 0.29]], (_i, k) => (k <= 1 ? b : a), { tilt: 0.25, k: 0.26 })
      ruff(g, [0, 1.3, 0.84], 0.35, 0.4, 0.3, 17, 0.32, 0.095, a, tip, 6, [0, 1], 0.24)
      ruff(g, [0, 1.34, 1.02], 0.28, 0.31, 0.25, 15, 0.27, 0.085, b, tip, 7, [0, 1], 0.24)
    })
    s.part(on('head'), (g) => {
      trunk(g, [[0.98, 1.36, 0.18, 0.18], [1.06, 1.39, 0.265, 0.25], [1.22, 1.36, 0.25, 0.23], [1.35, 1.28, 0.165, 0.16], [1.5, 1.22, 0.122, 0.118], [1.62, 1.205, 0.098, 0.09]], (i, k) => (i >= 3 ? w : k <= 1 ? b : k >= 4 ? w : a), { k: 0.26 })
      trunk(g, [[1.16, 1.15, 0.13, 0.05], [1.4, 1.1, 0.1, 0.045], [1.56, 1.09, 0.06, 0.03]], (_i, k) => (k <= 1 ? C(0x8a3338) : w))
      g.hull([[-0.06, 1.275, 1.61], [0.06, 1.275, 1.61], [-0.045, 1.21, 1.655], [0.045, 1.21, 1.655], [0, 1.27, 1.675], [0, 1.195, 1.63]], brushed(C(0x1f1822), { k: 0.35 }))
      for (const k of [-1, 1]) {
        for (const [x, y, z, h] of [[0.062, 1.15, 1.58, 0.075], [0.074, 1.15, 1.48, 0.04], [0.082, 1.15, 1.41, 0.04]]) g.strand([[k * x, y + 0.02, z], [k * x, y - h * 0.5, z + 0.008], [k * x * 0.95, y - h, z]], 0.017, C(0xfff6e4), C(0xffffff), { flat: 0.9, n: 2, up: [0, 0, 1], root: 1 })
        g.strand([[k * 0.05, 1.11, 1.54], [k * 0.052, 1.15, 1.55], [k * 0.048, 1.185, 1.54]], 0.015, C(0xfff6e4), C(0xffffff), { flat: 0.9, n: 2, up: [0, 0, 1], root: 1 })
        // Round ears.
        g.hull([[k * 0.13, 1.58, 1.08], [k * 0.26, 1.53, 1.05], [k * 0.12, 1.69, 1.05], [k * 0.2, 1.73, 1.03], [k * 0.29, 1.66, 1.02], [k * 0.2, 1.62, 0.96], [k * 0.21, 1.6, 1.12]], brushed(b, { k: 0.3 }))
        g.face([[k * 0.16, 1.6, 1.121], [k * 0.24, 1.57, 1.102], [k * 0.265, 1.645, 1.066], [k * 0.2, 1.69, 1.074], [k * 0.145, 1.66, 1.088]], C(0xa0674a), [k * 0.2, 1.62, 0.6])
        g.hull([[k * 0.03, 1.5, 1.32], [k * 0.19, 1.49, 1.22], [k * 0.05, 1.42, 1.38], [k * 0.2, 1.43, 1.27], [k * 0.1, 1.56, 1.18]], brushed(b, { k: 0.3 }))
      }
      eye(g, [0.142, 1.405, 1.345], 0.034, 0.02, 0.3, C(0xffa62e), 0.8, 0.8)
      for (const k of [1, -1]) tufts(g, (t) => ({ p: [k * (0.24 - t * 0.03), 1.32 - t * 0.12, 1.2 - t * 0.04], out: [k, 0, 0.1], down: [k * 0.4, -0.45, -0.75] }), 6, 0.22, 0.07, a, tip, 41 + k, 0.6)
    })
    s.part(on('tail'), (g) => { for (const x of [-0.05, 0, 0.05]) g.strand([[x * 0.5, 1.26, -0.98], [x, 1.22, -1.08], [x * 1.3, 1.1, -1.12]], 0.06, b, a, { flat: 0.6, n: 3, up: [0, 0.3, 1], root: 0.8 }) })
    for (const n of LEGS) {
      const hind = n[0] === 'b'
      const k = n[1] === 'l' ? 1 : -1
      leg(s, F, n, hind
        ? [[1.34, -0.03, 0.12, 0.25, -0.05], [1.02, -0.03, 0.215, 0.33], [0.72, 0.04, 0.18, 0.24], [0.5, -0.05, 0.135, 0.165], [0.3, -0.05, 0.125, 0.145], [0.1, 0, 0.135, 0.155]]
        : [[1.44, 0, 0.12, 0.26, -0.07], [1.1, 0.03, 0.205, 0.28], [0.78, 0, 0.17, 0.205], [0.52, 0, 0.14, 0.16], [0.3, 0, 0.13, 0.148], [0.1, 0.02, 0.14, 0.16]],
      (i) => (i >= 3 ? b : a), { paw: b, size: 0.165 })
      s.part(on(n), (g) => tufts(g, (t) => ({ p: [k * (F.wide + (t - 0.5) * 0.2), 0.78 - t * 0.08, (hind ? -F.half - 0.12 : F.half - 0.14)], out: [k * (t - 0.4), 0, -1], down: [0, -0.8, -0.5] }), 6, 0.24, 0.07, a, b, 50 + LEGS.indexOf(n), 0.6))
    }
    return s.build()
  },

  moose(tack = false) {
    const s = new Skin()
    const F = FRAMES.moose
    const { a, b, w } = MOOSE
    const tip = C(0x6d5a62)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.62, 0.98, z) * 0.6], (g) => {
      trunk(g, [[-1.16, 1.78, 0.12, 0.14], [-1.06, 1.74, 0.29, 0.34], [-0.78, 1.72, 0.37, 0.41], [-0.32, 1.71, 0.36, 0.4], [0.14, 1.74, 0.4, 0.47], [0.56, 1.83, 0.42, 0.56], [0.86, 1.91, 0.35, 0.51], [1.04, 1.97, 0.24, 0.37]], (_i, k) => (k <= 1 ? b : a), { k: 0.26 })
      const list: [number, number, number, number][] = []
      const top = (z: number) => (z > 0.56 ? 2.4 : z > -0.1 ? 2.14 + (z + 0.1) * 0.39 : 2.12)
      for (let i = 0; i < 8; i++) {
        const z = 1.0 - i * 0.09
        list.push([0, top(z), z, 0.28], [0.1, top(z - 0.04) - 0.04, z - 0.05, 0.25], [-0.1, top(z - 0.04) - 0.04, z - 0.05, 0.25])
      }
      ridge(g, tack ? list.filter((q) => q[2] > 0.52) : list, b, tip, 2, 0.34)
      if (tack) saddle(g)
    })
    s.part((_x, _y, z) => ['neck', 'head', smoothstep(1.16, 1.42, z) * 0.6], (g) => {
      trunk(g, [[0.8, 1.98, 0.31, 0.45], [1.04, 2.07, 0.25, 0.36], [1.28, 2.13, 0.2, 0.27], [1.44, 2.16, 0.165, 0.21]], (_i, k) => (k <= 1 ? b : a), { tilt: 0.3, k: 0.26 })
      ruff(g, [0, 1.96, 1.06], 0.26, 0.37, 0.4, 9, 0.34, 0.1, b, tip, 5, [0.27, 0.73], 0.9)
      if (tack) for (const [z, y, rx, ry] of [[0.94, 2.03, 0.295, 0.42], [1.2, 2.11, 0.225, 0.305]]) strapRing(g, z, y, rx, ry, 0.3)
    })
    s.part(on('head'), (g) => {
      const lip = C(0x5c4a58)
      trunk(g, [[1.3, 2.18, 0.13, 0.14], [1.38, 2.2, 0.185, 0.19], [1.54, 2.16, 0.175, 0.18], [1.74, 2.05, 0.13, 0.145], [1.92, 1.94, 0.128, 0.135], [2.06, 1.86, 0.145, 0.138], [2.15, 1.8, 0.12, 0.112], [2.185, 1.775, 0.06, 0.056]], (i, k) => (i >= 4 ? (k <= 1 ? ramp(lip, 0.42) : lip) : k <= 1 ? b : a), { k: 0.28 })
      trunk(g, [[1.58, 1.99, 0.1, 0.055], [1.88, 1.8, 0.09, 0.045], [2.05, 1.735, 0.07, 0.034]], () => lip)
      // One wedge of beard under the chin.
      g.hull([[0.07, 1.96, 1.52], [-0.07, 1.96, 1.52], [0.05, 1.8, 1.86], [-0.05, 1.8, 1.86], [0.035, 1.62, 1.64], [-0.035, 1.62, 1.64], [0, 1.3, 1.72], [0.055, 1.72, 1.8], [-0.055, 1.72, 1.8]], brushed(b, { k: 0.34 }))
      facePair(g, [[0.075, 1.885, 2.165], [0.115, 1.88, 2.118], [0.122, 1.825, 2.126], [0.088, 1.815, 2.168]], C(0x150e17), [0, 1.85, 1.9])
      eye(g, [0.169, 2.21, 1.575], 0.036, 0.026, -0.1, C(0x9a5226), 0.15, 1.08)
      for (const k of [-1, 1]) {
        g.hull([[k * 0.17, 2.28, 1.56], [k * 0.19, 2.23, 1.6], [k * 0.12, 2.3, 1.68], [k * 0.16, 2.2, 1.7], [k * 0.13, 2.33, 1.52]], brushed(b, { k: 0.32 }))
        g.hull([[k * 0.13, 2.28, 1.33], [k * 0.16, 2.2, 1.36], [k * 0.14, 2.24, 1.28], [k * 0.27, 2.26, 1.25], [k * 0.29, 2.17, 1.29], [k * 0.28, 2.21, 1.2], [k * 0.46, 2.17, 1.16]], brushed(b, { k: 0.3 }))
        g.face([[k * 0.17, 2.255, 1.366], [k * 0.27, 2.245, 1.296], [k * 0.42, 2.172, 1.2], [k * 0.285, 2.18, 1.304]], C(0x8a6a68), [k * 0.2, 2.24, 0.8])
        antler(g, k)
      }
      ridge(g, [[0, 2.37, 1.54, 0.2], [0.06, 2.36, 1.48, 0.2], [-0.06, 2.36, 1.48, 0.2]], b, tip, 17, 0.45)
      if (tack) bridle(g)
    })
    s.part(on('tail'), (g) => { for (const x of [-0.045, 0.045]) g.strand([[x * 0.5, 1.96, -1.1], [x, 1.9, -1.2], [x * 1.2, 1.66, -1.21]], 0.065, b, a, { flat: 0.5, n: 3, up: [0, 0.3, 1], root: 0.8 }) })
    for (const n of LEGS) {
      const hind = n[0] === 'b'
      leg(s, F, n, hind
        ? [[2.0, -0.04, 0.09, 0.22, -0.04], [1.74, -0.04, 0.2, 0.34], [1.4, 0.02, 0.16, 0.235], [1.13, -0.06, 0.108, 0.145], [0.93, -0.16, 0.088, 0.122, 0, 0.12], [0.76, -0.14, 0.076, 0.09], [0.48, -0.08, 0.066, 0.076], [0.2, -0.02, 0.088, 0.1], [0.115, 0, 0.096, 0.11]]
        : [[2.06, 0, 0.09, 0.24, -0.05], [1.72, 0.02, 0.18, 0.26], [1.36, 0, 0.138, 0.165], [1.08, 0, 0.096, 0.112], [0.9, 0.015, 0.09, 0.104, 0, 0.13], [0.74, 0, 0.075, 0.084], [0.46, 0, 0.066, 0.075], [0.2, 0, 0.088, 0.1], [0.115, 0.015, 0.096, 0.11]],
      (i) => (i >= 4 ? w : a), { hoof: tack ? C(0x3a2f66) : C(0x231a26), size: 0.15 })
    }
    return s.build()
  },
}

/** A hollow palm of horn, thick points along its edge, and a small fork over the brow. */
function antler(g: Geo, k: number) {
  const base = C(0xa88f74)
  const pale = C(0xe9d9bd)
  g.strand([[k * 0.09, 2.32, 1.46], [k * 0.26, 2.335, 1.47], [k * 0.42, 2.34, 1.44], [k * 0.56, 2.38, 1.39]], 0.075, base, base, { flat: 0.9, n: 4, up: [0, 0, 1], root: 1, })
  const D = new THREE.Vector3(k * 0.2, 0.93, -0.32).normalize()
  const low = (t: number): V3 => [k * (0.4 + 0.78 * t), 2.3 + 0.08 * t + 0.34 * t * t, 1.46 - 0.08 * t - 0.3 * t * t]
  const wide = (t: number) => [0.12, 0.4, 0.62, 0.75, 0.76, 0.56][Math.round(t * 5)]
  const at = (t: number, v: number, off: number): V3 => {
    const p = low(t)
    const h = wide(t) * v
    const bowl = 0.17 * (1 - (2 * v - 1) ** 2) * Math.min(1, t * 2.5) + 0.1 * (1 - v)
    return [p[0] + D.x * h - k * off * 0.25, p[1] + D.y * h - off * 0.2, p[2] + D.z * h - bowl + off]
  }
  const V = [0, 0.25, 0.5, 0.75, 1]
  const rows: V3[][] = []
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    rows.push([...V.map((v) => at(t, v, 0.03)), ...V.slice().reverse().map((v) => at(t, v, -0.03))])
  }
  g.grid(rows, (i: number, c: number) => (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number) => ramp(mix(base, pale, clamp01((i / 5) * 0.6 + (c < 4 ? c / 9 : 0.1))), 0.44 + ny * 0.14 + nz * 0.12 + nx * k * 0.04), { loop: true, cells: true, cap: [true, true] })
  const tine = (p: V3, d: V3, L: number, r: number) => {
    const e: V3 = [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L]
    g.strand([[p[0] - d[0] * 0.08, p[1] - d[1] * 0.08, p[2] - d[2] * 0.08], [lerp(p[0], e[0], 0.45), lerp(p[1], e[1], 0.45) - 0.015, lerp(p[2], e[2], 0.45) + 0.02], e], r * 1.12, ramp(base, 0.46), pale, { flat: 0.8, n: 4, up: [0, 0, 1], root: 1.25 })
  }
  const edge = (t: number): V3 => {
    const i = Math.min(4, Math.floor(t * 5))
    const f = t * 5 - i
    const [p, q] = [at(i / 5, 1, 0), at((i + 1) / 5, 1, 0)]
    return [lerp(p[0], q[0], f), lerp(p[1], q[1], f), lerp(p[2], q[2], f)]
  }
  tine(edge(0.24), [k * -0.16, 0.95, 0.12], 0.2, 0.05)
  tine(edge(0.44), [k * -0.02, 0.99, 0.05], 0.25, 0.056)
  tine(edge(0.64), [k * 0.12, 0.98, -0.02], 0.27, 0.058)
  tine(edge(0.83), [k * 0.32, 0.94, -0.06], 0.27, 0.058)
  tine(edge(1), [k * 0.56, 0.82, -0.08], 0.26, 0.056)
  tine(at(1, 0.6, 0), [k * 0.86, 0.5, 0.0], 0.24, 0.054)
  tine(at(1, 0.2, 0), [k * 0.95, 0.26, 0.14], 0.2, 0.05)
  // Over the brow.
  tine([k * 0.3, 2.35, 1.5], [k * 0.1, 0.5, 0.86], 0.34, 0.05)
  tine([k * 0.44, 2.33, 1.49], [k * 0.34, 0.36, 0.87], 0.32, 0.048)
  tine([k * 0.58, 2.34, 1.45], [k * 0.55, 0.3, 0.78], 0.27, 0.045)
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

const TACK = { strap: C(0x6d2f2a), cloth: C(0xa63428), edge: C(0xe8cf9c), metal: C(0xd9a24c) }
function strapRing(g: Geo, z: number, y: number, rx: number, ry: number, tilt: number, w = 0.045) {
  const ring = (dz: number, grow: number) => rib([z + dz, y, rx + grow, ry + grow], tilt)
  g.grid([ring(-w, 0.004), ring(-w * 0.9, 0.02), ring(w * 0.9, 0.02), ring(w, 0.004)], brushed(TACK.strap, { k: 0.28 }), { loop: true })
  g.finish(0.8, 0, () => {
    const p = ring(0, 0.026)
    for (const i of [1, 2, 3, 8, 9, 10]) g.move(p[i][0], p[i][1], p[i][2], () => g.hull([[-0.018, 0, 0], [0.018, 0, 0], [0, 0.018, 0], [0, -0.018, 0], [0, 0, 0.018], [0, 0, -0.018]], brushed(TACK.metal, { k: 0.3 })))
  })
}
function bridle(g: Geo) {
  strapRing(g, 1.76, 2.045, 0.13, 0.146, -0.45, 0.036)
  strapRing(g, 1.44, 2.19, 0.186, 0.193, 0.1, 0.036)
  // A plate for the brow.
  g.finish(0.7, 0, () => g.hull([[0, 2.385, 1.52], [0.085, 2.34, 1.57], [-0.085, 2.34, 1.57], [0.06, 2.2, 1.76], [-0.06, 2.2, 1.76], [0, 2.12, 1.88], [0, 2.335, 1.64]], brushed(C(0x4a3f86), { k: 0.32 })))
  for (const k of [1, -1]) g.strand([[k * 0.14, 2.02, 1.78], [k * 0.3, 2.06, 1.36], [k * 0.33, 2.24, 0.84], [k * 0.1, 2.42, 0.4]], 0.018, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
}
function saddle(g: Geo) {
  // Cloth over the back, with the island's mark, then the seat.
  for (const k of [1, -1]) {
    const at = (u: number, v: number, out = 0): V3 => {
      const z = lerp(0.42, -0.56, u)
      const a = v * 2.0
      const r = 0.41 + 0.025 * Math.sin(u * 3)
      return [k * (Math.sin(a) * (r + 0.02 + out) + (a > 1.4 ? (a - 1.4) * 0.05 : 0)), 1.76 + Math.cos(a) * (0.45 + out) - (a > 1.4 ? (a - 1.4) * 0.3 : 0), z]
    }
    g.plate((u, v) => at(u, v), [0, 1.7, 0], { nu: 5, nv: 6, main: brushed(TACK.cloth, { from: 1.2, to: 2.2, k: 0.24 }), rim: brushed(TACK.edge, { k: 0.24 }), ru: 0.08, rv: 0.07, sides: [true, true, false, true], lift: 0.004, thick: 0.012 })
    crest(g, (x, y) => at(0.5 - x * k * 0.2, 0.7 - y * 0.16, 0.012), TACK.edge, [0, 1.7, 0])
  }
  const row = (z: number, y: number, rx: number, h: number): V3[] => [[-rx, y - h * 1.3, z], [-rx * 0.72, y, z], [0, y + h * 0.3, z], [rx * 0.72, y, z], [rx, y - h * 1.3, z]]
  g.grid([row(0.34, 2.24, 0.1, 0.02), row(0.3, 2.4, 0.12, 0.09), row(0.2, 2.27, 0.19, 0.09), row(-0.06, 2.235, 0.23, 0.1), row(-0.3, 2.29, 0.21, 0.1), row(-0.38, 2.42, 0.17, 0.12), row(-0.43, 2.24, 0.14, 0.02)], brushed(TACK.strap, { k: 0.28 }), { mid: [0, 1.8, 0] })
  for (const k of [1, -1]) {
    g.plate((u, v) => [k * (0.33 + 0.13 * Math.sin(v * 2.2)), lerp(2.2, 1.62, v), lerp(0.1, -0.2, u) + v * 0.06], [0, 1.9, 0], { nu: 2, nv: 4, main: brushed(ramp(TACK.strap, 0.36), { k: 0.24 }), rim: brushed(TACK.strap, { k: 0.24 }), ru: 0.14, rv: 0.08, thick: 0.02 })
    g.finish(0.8, 0, () => g.move(k * 0.52, 1.44, 0.04, () => g.grid([[[-0.035, 0.16, 0.02], [0.035, 0.16, 0.02]], [[-0.05, -0.04, 0.11], [0.05, -0.04, 0.11]], [[-0.05, -0.07, 0.0], [0.05, -0.07, 0.0]], [[-0.05, -0.04, -0.11], [0.05, -0.04, -0.11]], [[-0.035, 0.16, -0.02], [0.035, 0.16, -0.02]]] as V3[][], brushed(TACK.metal, { k: 0.3 }), { mid: [0, 0, 0] })))
  }
  // Roll behind the seat.
  const roll = (x: number, r: number): V3[] => Array.from({ length: 8 }, (_, i) => [x, 2.3 + Math.cos((i / 8) * 6.283) * r, -0.56 + Math.sin((i / 8) * 6.283) * r])
  g.grid([roll(-0.34, 0.05), roll(-0.33, 0.1), roll(0.33, 0.1), roll(0.34, 0.05)], brushed(C(0x7a6a4a), { k: 0.28 }), { loop: true, cap: [true, true] })
}

// ------------------------------------------------------------------------ the Keeper

const KEEP = { skin: C(0x7c7a5c), dark: C(0x4b4440), pale: C(0xc9b88e), rock: C(0x7a5d58), rockL: C(0xc79a78), moss: C(0x6f7a34), mossL: C(0xa9a03e), bark: C(0x6b4636) }

/** A slab of the shell: a many-sided plate, flat on top, that leans with the dome. */
function slab(g: Geo, o: V3, n: V3, size: number, h: number, seed: number, moss: number) {
  const rng = mulberry(seed)
  const N = new THREE.Vector3(...n).normalize()
  const T = new THREE.Vector3(0, 1, 0).cross(N)
  if (T.lengthSq() < 0.01) T.set(1, 0, 0)
  T.normalize()
  const B = new THREE.Vector3().crossVectors(N, T)
  const at = (a: number, r: number, k: number): V3 => {
    const v = new THREE.Vector3(...o).addScaledVector(T, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r * 0.9).addScaledVector(N, k)
    return [v.x, v.y, v.z]
  }
  const pts: V3[] = []
  const c = 6
  const turn = rng() * 6
  for (let i = 0; i < c; i++) {
    const a = turn + ((i + (rng() - 0.5) * 0.45) / c) * 6.283
    const r = size * (0.86 + rng() * 0.28)
    pts.push(at(a, r, -h * 0.9), at(a, r * 0.98, h * 0.35), at(a + 0.1, r * 0.74, h * (0.8 + rng() * 0.4)))
  }
  g.hull(pts, (x, y, z, nx, ny, nz) => {
    const up = nx * N.x + ny * N.y + nz * N.z
    const base = mix(KEEP.rock, KEEP.rockL, smoothstep(0.1, 0.95, ny) * 0.7)
    const m = moss * smoothstep(0.55, 0.92, ny) * smoothstep(0.4, 0.8, up)
    const t = mix(base, mix(KEEP.moss, KEEP.mossL, 0.5 + 0.5 * Math.sin(x * 5 + z * 4)), m)
    return ramp(t, 0.5 + ny * 0.2 + (up > 0.8 ? 0.06 : -0.08) + y * 0)
  })
}

export function buildKeeper(): THREE.BufferGeometry {
  const s = new Skin()
  const F = FRAMES.keeper
  const { skin, dark, pale, moss, mossL, bark } = KEEP
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(1.15, 1.6, z) * 0.6], (g) => {
    trunk(g, [[-1.82, 1.1, 0.2, 0.18], [-1.55, 1.1, 0.66, 0.44], [-0.9, 1.08, 0.98, 0.56], [0, 1.08, 1.06, 0.6], [0.9, 1.12, 0.96, 0.58], [1.42, 1.22, 0.62, 0.46], [1.68, 1.3, 0.36, 0.34]], (_i, k) => (k >= 4 ? pale : skin))
    // Under the plates.
    g.blob([0, 1.38, -0.12], [1.28, 0.9, 1.58], (_x, y, _z, _nx, ny) => ramp(KEEP.dark, 0.45 + ny * 0.2 + y * 0), { detail: 2, shape: (_x, y) => (y < -0.05 ? 0.94 + y * 0.3 : 1) })
    for (let r = 0; r < 4; r++) {
      const n = [15, 11, 7, 1][r]
      const el = [0.02, 0.5, 0.95, 1.5][r]
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 6.283 + r * 0.24
        const R = Math.cos(el)
        slab(g, [Math.sin(t) * R * 1.32, 1.38 + Math.sin(el) * 0.98, -0.12 + Math.cos(t) * R * 1.62], [Math.sin(t) * R, Math.sin(el) * 1.15 + 0.12, Math.cos(t) * R * 0.8], [0.32, 0.4, 0.46, 0.5][r], [0.13, 0.17, 0.2, 0.2][r], r * 31 + i, r === 0 ? 0.25 : 1)
      }
    }
    // Crags that stand up between the plates.
    for (const [x, y, z, h, w, lean] of [[-0.62, 2.05, -0.62, 0.75, 0.24, -0.2], [-0.36, 2.2, -0.9, 0.5, 0.18, 0.1], [0.72, 1.98, 0.38, 0.5, 0.2, 0.25], [-0.2, 2.25, 0.72, 0.34, 0.17, 0]]) {
      const rng = mulberry(Math.round(h * 100))
      const pts: V3[] = []
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283
        const q = w * (0.8 + rng() * 0.4)
        pts.push([x + Math.cos(a) * q, y - 0.15, z + Math.sin(a) * q], [x + Math.cos(a) * q * 0.7 + lean * h * 0.6, y + h * (0.55 + rng() * 0.25), z + Math.sin(a) * q * 0.7], [x + Math.cos(a) * q * 0.25 + lean * h, y + h * (0.86 + rng() * 0.2), z + Math.sin(a) * q * 0.25])
      }
      g.hull(pts, (_x, _y, _z, _nx, ny) => ramp(mix(KEEP.rock, KEEP.rockL, smoothstep(0, 0.9, ny)), 0.5 + ny * 0.22))
    }
    // Grass with pale tips, in clumps.
    const rng = mulberry(12)
    for (let i = 0; i < 46; i++) {
      const t = rng() * 6.283
      const el = 0.55 + rng() * 0.85
      const R = Math.cos(el)
      const p: V3 = [Math.sin(t) * R * 1.38, 1.44 + Math.sin(el) * 1.08, -0.12 + Math.cos(t) * R * 1.68]
      for (let k = 0; k < 7; k++) {
        const a = rng() * 6.283
        const h = 0.16 + rng() * 0.2
        const w = 0.026
        const e: V3 = [p[0] + Math.cos(a) * h * 0.55, p[1] + h, p[2] + Math.sin(a) * h * 0.55]
        g.leaf([[p[0] - Math.sin(a) * w, p[1], p[2] + Math.cos(a) * w], [p[0] + Math.sin(a) * w, p[1], p[2] - Math.cos(a) * w], e], [0, 1, 0], mix(moss, mossL, 0.4 + rng() * 0.6))
      }
      if (i % 4 === 0) {
        const c = [C(0xf0b83a), C(0xf6ead2), C(0xd8583e), C(0x8a7ad8)][Math.floor(rng() * 4)]
        const h = 0.26
        for (let k = 0; k < 5; k++) {
          const u = (k / 5) * 6.283
          g.leaf([[p[0], p[1] + h, p[2]], [p[0] + Math.cos(u - 0.55) * 0.07, p[1] + h + 0.03, p[2] + Math.sin(u - 0.55) * 0.07], [p[0] + Math.cos(u + 0.55) * 0.07, p[1] + h + 0.03, p[2] + Math.sin(u + 0.55) * 0.07]], [0, 1, 0], c)
        }
      }
    }
    // Moss hanging from the rim.
    tufts(g, (t) => {
      const a = t * 6.283
      return { p: [Math.sin(a) * 1.33, 1.36, -0.12 + Math.cos(a) * 1.63], out: [Math.sin(a), 0.1, Math.cos(a)], down: [Math.sin(a) * 0.12, -1, Math.cos(a) * 0.12] }
    }, 46, 0.42, 0.1, moss, mossL, 77, 0.35)
    // The tree that has taken root.
    g.strand([[0.12, 2.1, -0.35], [0.02, 2.6, -0.45], [0.2, 3.0, -0.4], [0.1, 3.5, -0.5]], 0.17, ramp(bark, 0.42), ramp(bark, 0.6), { flat: 0.95, n: 6, up: [0, 0, 1], root: 1.1 })
    g.strand([[0.12, 2.8, -0.42], [0.42, 3.02, -0.25], [0.72, 3.28, -0.12]], 0.08, bark, ramp(bark, 0.6), { flat: 0.95, n: 4, up: [0, 1, 0], root: 1 })
    g.strand([[0.08, 2.68, -0.44], [-0.28, 2.95, -0.55], [-0.56, 3.26, -0.66]], 0.075, bark, ramp(bark, 0.6), { flat: 0.95, n: 4, up: [0, 1, 0], root: 1 })
    for (const [x, z, y] of [[0.42, -0.15, 2.18], [-0.3, -0.2, 2.24], [0.2, -0.85, 2.16], [0.2, 0.1, 2.26]]) g.strand([[0.1, 2.45, -0.38], [lerp(0.1, x, 0.6), y + 0.1, lerp(-0.38, z, 0.6)], [x, y - 0.1, z]], 0.075, bark, bark, { flat: 0.9, n: 3, up: [0, 1, 0], root: 1 })
    for (const [x, y, z, r, q] of [[0.1, 3.72, -0.5, 0.52, 1], [0.78, 3.38, -0.08, 0.38, 2], [-0.62, 3.36, -0.7, 0.4, 3], [0.06, 3.4, -1.0, 0.34, 4], [0.08, 3.36, 0.05, 0.36, 5]]) clump(g, [x, y, z], [r, r * 0.7, r], green(0xb3bf55, 0x7b913c, 0x4c6833, 0x2a3a30), 36, 0.36, mulberry(q))
  }, 30)
  s.part((_x, _y, z) => ['neck', 'head', smoothstep(2.0, 2.4, z) * 0.7], (g) => {
    trunk(g, [[1.38, 1.26, 0.42, 0.42], [1.76, 1.37, 0.33, 0.34], [2.1, 1.51, 0.29, 0.3], [2.36, 1.6, 0.3, 0.3]], (i, k) => (k >= 4 ? pale : i % 2 ? skin : ramp(skin, 0.4)), { tilt: 0.2 })
    ruff(g, [0, 1.36, 1.72], 0.36, 0.36, 0.3, 13, 0.34, 0.09, moss, mossL, 6, [0.1, 0.9], 0.6)
    ruff(g, [0, 1.5, 2.08], 0.31, 0.31, 0.3, 11, 0.3, 0.08, moss, mossL, 7, [0.08, 0.92], 0.6)
  }, 32)
  s.part(on('head'), (g) => {
    trunk(g, [[2.12, 1.64, 0.18, 0.17], [2.24, 1.68, 0.34, 0.31], [2.48, 1.68, 0.41, 0.35], [2.74, 1.6, 0.36, 0.3], [2.98, 1.51, 0.28, 0.235], [3.16, 1.45, 0.205, 0.17], [3.22, 1.44, 0.12, 0.1]], (i, k) => (k <= 1 ? (i < 3 ? KEEP.rock : skin) : i >= 4 ? mix(skin, pale, 0.6) : k >= 4 ? pale : skin))
    trunk(g, [[2.34, 1.34, 0.28, 0.08], [2.78, 1.31, 0.26, 0.08], [3.06, 1.33, 0.18, 0.065], [3.16, 1.36, 0.08, 0.035]], () => pale)
    for (const k of [-1, 1]) {
      // Brow, eye, nostril, horn.
      g.hull([[k * 0.16, 1.98, 2.74], [k * 0.4, 1.94, 2.52], [k * 0.43, 1.84, 2.62], [k * 0.36, 1.82, 2.82], [k * 0.22, 1.85, 2.9], [k * 0.2, 2.02, 2.5]], brushed(KEEP.rock, { k: 0.3 }))
      horn(g, [[k * 0.24, 1.94, 2.4], [k * 0.5, 2.12, 2.26], [k * 0.62, 2.42, 2.34], [k * 0.52, 2.68, 2.56]], 0.115, C(0xb99b72), C(0xf4e6cc), 6, 6)
      horn(g, [[k * 0.34, 1.76, 2.4], [k * 0.56, 1.74, 2.38], [k * 0.7, 1.84, 2.5]], 0.065, C(0xb99b72), C(0xf4e6cc), 5, 4)
      facePair(g, [[0.06, 1.55, 3.225], [0.1, 1.54, 3.2], [0.1, 1.49, 3.205], [0.066, 1.49, 3.23]], dark, [0.05, 1.5, 3])
    }
    eye(g, [0.375, 1.755, 2.72], 0.085, 0.056, -0.14, C(0xf0a63a), 0.35, 1.02)
    tufts(g, (t) => ({ p: [Math.sin(t * 40) * 0.26, 2.01, 2.62 - t * 0.44], out: [Math.sin(t * 40) * 0.4, 1, 0], down: [Math.sin(t * 23) * 0.3, 0.55, -0.7] }), 18, 0.24, 0.055, moss, mossL, 88, 0.5)
    // Beard of moss.
    tufts(g, (t) => ({ p: [Math.sin(t * 6.283) * 0.2, 1.27, 2.78 + Math.cos(t * 6.283) * 0.22], out: [Math.sin(t * 6.283) * 0.3, -0.4, 0.1], down: [0, -1, -0.16] }), 14, 0.4, 0.085, moss, mossL, 89, 0.3)
  }, 32)
  s.part(on('tail'), (g) => trunk(g, [[-1.6, 1.12, 0.26, 0.24], [-1.95, 0.97, 0.18, 0.17], [-2.26, 0.79, 0.1, 0.1], [-2.46, 0.69, 0.03, 0.03]], (_i, k) => (k >= 4 ? pale : skin)))
  for (const n of LEGS) {
    const k = n[1] === 'l' ? 1 : -1
    const z = n[0] === 'f' ? F.half : -F.half
    const x = F.wide * k
    s.part((_x, y) => [n, `${n}k` as Bone, smoothstep(F.knee + 0.18, F.knee - 0.18, y)], (g) => {
      const ring = (y: number, ox: number, rx: number, rz: number): V3[] => Array.from({ length: 8 }, (_, i) => {
        const a = ((i + 0.5) / 8) * 6.283
        return [x * ox + Math.cos(a) * rx, y, z + 0.02 + Math.sin(a) * rz] as V3
      })
      g.grid([ring(1.34, 0.5, 0.24, 0.34), ring(1.1, 0.96, 0.38, 0.46), ring(0.78, 1.05, 0.31, 0.35), ring(0.42, 1.05, 0.29, 0.32), ring(0.2, 1.05, 0.34, 0.37), ring(0, 1.05, 0.38, 0.42)], (i: number) => brushed(i < 2 ? skin : i < 4 ? mix(skin, dark, 0.35) : dark, { k: 0.26 }), { loop: true, cells: true, cap: [true, true] })
      for (const u of [-0.62, 0, 0.62]) {
        const [cx, cz] = [x * 1.05 + Math.sin(u) * 0.36, z + 0.04 + Math.cos(u) * 0.42]
        g.hull([[cx - 0.09, 0, cz - 0.06], [cx + 0.09, 0, cz - 0.06], [cx - 0.08, 0.16, cz - 0.08], [cx + 0.08, 0.16, cz - 0.08], [cx + Math.sin(u) * 0.09, 0, cz + 0.13], [cx + Math.sin(u) * 0.05, 0.1, cz + 0.08]], brushed(pale, { k: 0.3 }))
      }
      // A stone plate on the shoulder, and moss under it.
      slab(g, [x + k * 0.3, 1.16, z + 0.02], [k, 0.5, 0], 0.4, 0.1, 300 + LEGS.indexOf(n), 0.4)
      tufts(g, (t) => ({ p: [x * 1.02 + Math.cos(t * 6.283) * 0.33, 0.84, z + Math.sin(t * 6.283) * 0.37], out: [Math.cos(t * 6.283), 0, Math.sin(t * 6.283)], down: [0, -1, 0] }), 11, 0.24, 0.075, moss, mossL, 90 + LEGS.indexOf(n), 0.3)
    }, 32)
  }
  return s.build()
}
