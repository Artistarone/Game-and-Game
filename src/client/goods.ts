// What the land and the water give, and what is made of it: fish, grain, bread, shell money, and rows of crops.

import * as THREE from 'three'
import { lerp, mulberry } from '../sim/rng.ts'
import { item, type ItemId } from '../sim/data.ts'
import { clump, green } from './flora.ts'
import { cap } from './glades.ts'
import { C, Geo, curve, lump, mix, planes, ramp, type V3 } from './geo.ts'
import { woodColor } from './tools.ts'

const TAU = Math.PI * 2
const CREAM = C(0xf6e8cc)
export const ringY = (n: number, r: number, y: number, twist = 0): V3[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU + twist) * r, y, Math.cos((i / n) * TAU + twist) * r])

// ------------------------------------------------------------------------ fish

/** Half height along the body from nose to tail, how thick it is, and its colours. */
const FISH: Partial<Record<ItemId, { h: number[]; thick: number; back: number; side: number; belly: number; fin: number; glow?: number }>> = {
  carp: { h: [0.03, 0.11, 0.175, 0.2, 0.18, 0.12, 0.065], thick: 0.55, back: 0x5c4a34, side: 0xb58a45, belly: 0xf0dba6, fin: 0xa05a34 },
  sweetfish: { h: [0.025, 0.08, 0.115, 0.125, 0.11, 0.075, 0.045], thick: 0.6, back: 0x4e6b52, side: 0xa9c7ae, belly: 0xf6f2dc, fin: 0xe2b04a },
  bream: { h: [0.05, 0.19, 0.27, 0.265, 0.2, 0.12, 0.06], thick: 0.36, back: 0xa6323a, side: 0xe4746a, belly: 0xffe3d2, fin: 0xc24a44 },
  moonfish: { h: [0.08, 0.26, 0.35, 0.36, 0.28, 0.15, 0.06], thick: 0.3, back: 0x5a6fc0, side: 0xa8d4ff, belly: 0xf2fbff, fin: 0xf2a65a, glow: 0.55 },
  tuna: { h: [0.05, 0.16, 0.23, 0.24, 0.19, 0.1, 0.035], thick: 0.72, back: 0x2c4274, side: 0x6f92c4, belly: 0xf0f2f4, fin: 0xf0c040 },
  swordfish: { h: [0.055, 0.13, 0.165, 0.155, 0.12, 0.07, 0.035], thick: 0.62, back: 0x27488c, side: 0x4f8fd8, belly: 0xeef4fa, fin: 0x2c4f98 },
}
export const isFish = (id: ItemId) => id in FISH || id === 'squid'
/** One metre from nose (-x) to tail, on its side in the page. */
export function fish(g: Geo, id: ItemId) {
  if (id === 'squid') return squid(g)
  const f = FISH[id] ?? FISH.carp!
  const [back, side, belly, fin] = [f.back, f.side, f.belly, f.fin].map(C)
  // Eight planes round: ridge, two for the back, two for the flank, two for the belly.
  const angles = [0, 0.9, 1.75, 2.5, Math.PI, -2.5, -1.75, -0.9]
  const rows = f.h.map((h, i) => {
    const x = -0.46 + (i / (f.h.length - 1)) * 0.72
    return angles.map((a) => [x, Math.cos(a) * h + (i < 2 ? -0.01 : 0), Math.sin(a) * h * f.thick] as V3)
  })
  g.finish(0.35, f.glow ?? 0, () => {
    g.grid(rows, (i: number, k: number) => {
      const c = k === 0 || k === 7 ? back : k === 1 || k === 6 ? mix(back, side, 0.7) : k === 2 || k === 5 ? side : belly
      return ramp(i === 0 ? mix(c, back, 0.35) : c, 0.5 + ((i * 3 + k) % 3) * 0.07 - (k > 3 ? 0.06 : 0))
    }, { loop: true, cells: true, cap: [true, true] })
    if (id === 'moonfish') for (const [x, y] of [[-0.12, 0.14], [0.04, 0.2], [0.02, 0.02], [-0.2, -0.04], [0.14, 0.06], [-0.06, -0.14]]) for (const k of [-1, 1]) g.move(x, y, k * 0.1, () => g.hull([[0.03, 0, 0], [-0.03, 0, 0], [0, 0.03, 0], [0, -0.03, 0], [0, 0, k * 0.02]], C(0xffffff)))
  })
  const H = Math.max(...f.h)
  const web = (pts: V3[], c: THREE.Color, k: number) => {
    // Folded along rays, so that it reads as a fin.
    for (let i = 1; i < pts.length - 1; i++) for (const z of [0.004, -0.004]) g.face([pts[0], pts[i], pts[i + 1]].map(([x, y, q]) => [x, y, q + z] as V3), ramp(c, k + (i % 2) * 0.22), [pts[0][0], pts[0][1], -z * 9])
  }
  web([[0.22, 0, 0], [0.5, 0.24, 0], [0.4, 0.1, 0.01], [0.38, 0, 0], [0.4, -0.1, 0.01], [0.5, -0.24, 0]], fin, 0.42)
  const top = id === 'bream' || id === 'moonfish' ? 0.13 : 0.08
  web([[0.06, H * 0.86, 0], [-0.2, H * 0.86, 0], [-0.14, H + top, 0], [-0.02, H + top * 0.85, 0], [0.1, H + top * 0.6, 0], [0.17, H * 0.55, 0]], fin, 0.44)
  web([[0.02, -H * 0.8, 0], [0.04, -H - 0.07, 0], [0.12, -H - 0.03, 0], [0.15, -H * 0.5, 0]], fin, 0.36)
  for (const k of [-1, 1]) {
    const z = k * H * f.thick * 0.86
    g.face([[-0.17, -0.02, z], [-0.02, -0.1, z + k * 0.07], [-0.05, 0.03, z + k * 0.05]], ramp(fin, 0.62), [-0.1, 0, 0])
    const e = -0.355
    const w = lerp(f.h[0], f.h[1], 0.86) * f.thick
    g.move(e, 0.028, k * w * 0.86, () => {
      g.hull([[0.034, 0, 0], [-0.034, 0, 0], [0, 0.034, 0], [0, -0.034, 0], [0.024, 0.024, 0], [-0.024, -0.024, 0], [0.024, -0.024, 0], [-0.024, 0.024, 0], [0, 0, k * 0.018]], CREAM)
      g.move(0, 0, k * 0.014, () => g.hull([[0.02, 0, 0], [-0.02, 0, 0], [0, 0.02, 0], [0, -0.02, 0], [0, 0, k * 0.012]], C(0x1c1624)))
    })
    // The gill.
    g.face([[-0.25, 0.1, k * f.h[2] * f.thick * 0.86], [-0.22, 0, k * f.h[2] * f.thick * 1.02], [-0.25, -0.1, k * f.h[2] * f.thick * 0.86], [-0.262, 0, k * f.h[2] * f.thick * 0.95]], ramp(back, 0.4), [-0.25, 0, 0])
  }
}
function squid(g: Geo) {
  const c = C(0xe9b9bd)
  const deep = C(0xb8606e)
  g.finish(0.4, 0, () => {
    const ring = (x: number, r: number): V3[] => Array.from({ length: 8 }, (_, i) => [x, Math.cos((i / 8) * TAU) * r, Math.sin((i / 8) * TAU) * r])
    g.grid([ring(-0.5, 0.01), ring(-0.4, 0.075), ring(-0.2, 0.135), ring(0.04, 0.145), ring(0.13, 0.12)], (i: number, k: number) => ramp(mix(c, deep, k === 0 || k === 7 ? 0.42 : 0.08), 0.5 + ((i + k) % 2) * 0.12), { loop: true, cells: true, cap: [false, true] })
    for (const k of [-1, 1]) for (const z of [0.006, -0.006]) {
      g.face([[-0.5, 0, z], [-0.36, k * 0.26, z], [-0.26, k * 0.13, z]], ramp(mix(c, deep, 0.25), k > 0 ? 0.66 : 0.42), [-0.4, 0, -z * 9])
      g.face([[-0.5, 0, z], [-0.26, k * 0.13, z], [-0.24, 0, z]], ramp(c, k > 0 ? 0.5 : 0.36), [-0.4, 0, -z * 9])
    }
    g.grid([ring(0.12, 0.07), ring(0.2, 0.085), ring(0.27, 0.05)], planes(c, 0.14), { loop: true, cap: [true, true] })
  })
  for (const k of [-1, 1]) g.move(0.19, 0.01, k * 0.075, () => {
    g.blob([0, 0, 0], 0.036, CREAM, { detail: 0, flat: true })
    g.blob([0, 0, k * 0.016], 0.024, C(0x1c1624), { detail: 0, flat: true })
  })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    const L = i % 4 === 1 ? 0.52 : 0.32
    const [y, z] = [Math.cos(a), Math.sin(a)]
    g.strand([[0.24, y * 0.03, z * 0.03], [0.24 + L * 0.4, y * 0.1, z * 0.1], [0.24 + L * 0.8, y * 0.07 + 0.04, z * 0.08], [0.24 + L, y * 0.13 + 0.05, z * 0.12]], 0.027, c, deep, { flat: 0.7, n: 5, up: [0, 0, 1], root: 0.9 })
  }
}

// ------------------------------------------------------------------ grain and fruit

/** Kernels in two rows with a beard on top. */
function ear(g: Geo, p: V3, a: number, lean: number, s: number, c: THREE.Color) {
  g.move(p[0], p[1], p[2], () => {
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
      const [x, y] = [k * 0.024 * s, (i * 0.052 + (k > 0 ? 0.024 : 0)) * s]
      g.hull([[x - 0.02 * s, y, 0], [x + 0.02 * s, y, 0], [x, y, 0.018 * s], [x, y, -0.018 * s], [x + k * 0.012 * s, y + 0.066 * s, 0], [x, y - 0.018 * s, 0]], ramp(c, 0.42 + ((i + (k > 0 ? 1 : 0)) % 2) * 0.24))
    }
    for (let i = 0; i < 5; i++) {
      const b = (i / 4 - 0.5) * 0.9
      g.leaf([[-0.006 * s, 0.17 * s, 0], [0.006 * s, 0.17 * s, 0], [Math.sin(b) * 0.2 * s, (0.17 + Math.cos(b) * 0.2) * s, 0]], [0, 0.4, 1], ramp(c, 0.72))
    }
  }, a, lean)
}
/** A sheaf of ripe ears, tied. */
export function barley(g: Geo) {
  const rng = mulberry(5)
  const gold = C(0xe9b440)
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996
    const q = Math.sqrt((i + 0.5) / 17)
    const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
    const h = 0.7 + rng() * 0.1 - q * 0.1
    const main = mix(C(0xdcae46), C(0xb98a34), rng())
    g.strand([[x * 0.17, 0, z * 0.17], [x * 0.06, 0.32, z * 0.06], [x * 0.17, 0.55, z * 0.17], [x * 0.3, h, z * 0.3]], 0.02, ramp(main, 0.34), ramp(main, 0.62), { flat: 0.4, n: 3, up: [x, 0.1, z + 0.01], root: 0.9 })
    ear(g, [x * 0.3, h - 0.02, z * 0.3], Math.atan2(x, z), 0.35 + q * 0.4, 1.25, gold)
  }
  const ring = (r: number, y: number): V3[] => ringY(9, r, y).map(([x, v, z]) => [x, v + x * 0.08, z])
  g.grid([ring(0.075, 0.24), ring(0.108, 0.255), ring(0.108, 0.35), ring(0.075, 0.365)], planes(C(0xb5322a), 0.14), { loop: true })
}
/** Ribbed and squat, with its stalk. `r` is half its width. */
export function pumpkin(g: Geo, p: V3, r: number, unripe = 0) {
  const n = 18
  const c = mix(C(0xec8128), C(0x7f8f35), unripe)
  const rows = [[0.3, 0.02], [0.78, 0.1], [1, 0.38], [0.94, 0.66], [0.62, 0.86], [0.2, 0.8]].map(([q, y]) => Array.from({ length: n }, (_, i) => {
    const k = i % 2 ? 1 : 0.86
    return [p[0] + Math.sin((i / n) * TAU) * r * q * k, p[1] + y * r * (i % 2 ? 1.02 : 0.97), p[2] + Math.cos((i / n) * TAU) * r * q * k] as V3
  }))
  g.grid(rows, (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const a = Math.atan2(nx, nz) - Math.atan2(x - p[0], z - p[2])
    return ramp(c, 0.42 + ny * 0.26 + Math.sin(a) * 0.3 + (y - p[1]) / r * 0.06)
  }, { loop: true, cap: [true, true] })
  const st = C(0x7d8a3a)
  g.loft(curve([[p[0], p[1] + r * 0.74, p[2]], [p[0] + r * 0.03, p[1] + r * 1.0, p[2]], [p[0] + r * 0.2, p[1] + r * 1.2, p[2] + r * 0.06]], 3).map((q, i) => ({ p: q, r: r * (0.13 - i * 0.022) })), 5, planes(st, 0.2), { along: true, flat: true })
}
/** Round, with three cuts across. */
export function loaf(g: Geo) {
  const crust = C(0xc77f3a)
  g.blob([0, 0.2, 0], [0.4, 0.25, 0.3], (_x, y, _z, nx, ny) => ramp(crust, 0.34 + ny * 0.28 + y * 0.3 + nx * 0.06), { detail: 1, flat: true, shape: (_x, y) => (y < -0.3 ? 0.86 : 1) })
  for (const x of [-0.17, 0, 0.17]) g.move(x, 0.43 - Math.abs(x) * 0.22, 0, () => {
    const at = (t: number, w: number, y: number): V3 => [t * 0.05 + w, y - t * t * 0.085, t * 0.19]
    const rows = [-1, -0.5, 0, 0.5, 1].map((t) => {
      const w = 0.045 * (1 - t * t) + 0.004
      return [at(t, -w, 0.012), at(t, 0, 0.03), at(t, w, 0.012)]
    })
    g.grid(rows, (_i: number, k: number) => ramp(C(0xf7dfae), k ? 0.46 : 0.64), { cells: true, mid: [0, -1, 0] })
  }, 0.35, 0, -x * 1.1)
}
/** Something hot in a wooden bowl. */
export function bowl(g: Geo, parts: readonly ItemId[], food: Partial<Record<ItemId, (g: Geo, p: V3, s: number) => void>>) {
  const wood = C(0x9a6238)
  g.grid([ringY(12, 0.17, 0), ringY(12, 0.2, 0.03), ringY(12, 0.37, 0.15), ringY(12, 0.43, 0.3)], planes(wood, 0.16), { loop: true, cap: [true, false] })
  g.grid([ringY(12, 0.43, 0.3), ringY(12, 0.4, 0.325), ringY(12, 0.375, 0.3), ringY(12, 0.36, 0.24)], (i: number) => ramp(C(0xc08650), [0.6, 0.72, 0.3][i]), { loop: true, cells: true, mid: [0, 0.2, 0] })
  g.finish(0.5, 0, () => g.grid([ringY(12, 0.375, 0.262), ringY(12, 0.2, 0.272), ringY(12, 0.05, 0.272)], (i: number, k: number) => ramp(C(0xb4622c), 0.46 + ((i + k) % 3) * 0.08), { loop: true, cells: true, cap: [false, true], mid: [0, -1, 0] }))
  parts.forEach((id, i) => {
    const a = (i / parts.length) * TAU + 0.6
    food[id]?.(g, [Math.sin(a) * 0.17, 0.31, Math.cos(a) * 0.17], 1.35)
  })
  for (const [x, z] of [[0.02, 0.05], [-0.24, 0.12], [0.2, -0.16], [0.05, 0.27]]) g.face([[x - 0.03, 0.285, z], [x + 0.03, 0.285, z + 0.01], [x, 0.29, z + 0.05]], C(0x9fb04a), [0, 0, 0])
  // The spoon.
  g.loft(curve([[0.2, 0.26, -0.12], [0.4, 0.44, -0.24], [0.56, 0.62, -0.34]], 4).map((p, i) => ({ p, r: 0.026 - i * 0.002 })), 5, planes(C(0xd8a868), 0.14), { along: true, flat: true })
}
/** What an oyster has been keeping. */
export function pearl(g: Geo) {
  const shell = (up: boolean) => {
    const rim = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10 - 0.5) * Math.PI * 1.16
      return [Math.sin(a) * 0.46, up ? 0.05 : 0.02, 0.1 + Math.cos(a) * 0.4] as V3
    })
    const hinge: V3 = [0, 0, -0.24]
    for (let i = 0; i < 10; i++) {
      const [a, b] = [rim[i], rim[i + 1]]
      const m: V3 = [(a[0] + b[0]) / 2 * 0.62, -0.12, ((a[2] + b[2]) / 2 + 0.24) * 0.6 - 0.24]
      const t = 0.42 + (i % 2) * 0.22
      g.face([hinge, a, m], ramp(C(0xa98a9c), t), [0, 1, 0.1])
      g.face([hinge, m, b], ramp(C(0xa98a9c), t - 0.08), [0, 1, 0.1])
      g.face([m, a, b], ramp(C(0xc7a9b4), t), [0, 1, 0.1])
      g.finish(0.55, 0.06, () => g.face([[0, 0.01, -0.2], [a[0] * 0.94, a[1] + 0.008, a[2] * 0.95], [b[0] * 0.94, b[1] + 0.008, b[2] * 0.95]], ramp(C(0xf6e4ee), 0.44 + (i % 3) * 0.12), [0, -1, 0]))
    }
  }
  g.move(0, 0.12, 0, () => shell(false))
  g.move(0, 0.13, -0.24, () => g.move(0, 0, 0.24, () => shell(true)), 0, -1.15, Math.PI)
  g.finish(0.9, 0.35, () => g.blob([0.01, 0.23, 0.06], 0.125, (_x, _y, _z, nx, ny) => ramp(C(0xfff6f2), 0.5 + ny * 0.3 + nx * 0.1), { detail: 2 }))
}
/** One round of polished shell with a hole in it. */
function shellDisc(g: Geo, r: number, tone: number) {
  const n = 16
  const at = (q: number, y: number): V3[] => Array.from({ length: n }, (_, i) => {
    const k = q > 0.7 ? 1 + (i % 2 ? 0.045 : -0.03) : 1
    return [Math.sin((i / n) * TAU) * r * q * k, y, Math.cos((i / n) * TAU) * r * q * k]
  })
  const c = C(0xf0c98c)
  g.finish(0.55, 0, () => {
    g.grid([at(0.3, 0.05), at(0.82, 0.052), at(1, 0.024), at(1, -0.024), at(0.82, -0.05), at(0.3, -0.05), at(0.3, 0.05)], (i: number, k: number) => ramp(i === 0 ? c : i === 1 ? C(0xfff0cc) : C(0xb8794a), (i === 0 ? 0.46 : 0.52) + (k % 2) * 0.16 + tone), { loop: true, cells: true })
  })
  g.finish(0.2, 0, () => g.grid([at(0.4, 0.056), at(0.5, 0.0585), at(0.56, 0.056)], (_i: number, k: number) => ramp(C(0xd4704e), 0.5 + (k % 2) * 0.12), { loop: true, cells: true, mid: [0, -1, 0] }))
}
/** The island's money. */
export function coins(g: Geo) {
  g.move(-0.22, 0.05, -0.06, () => shellDisc(g, 0.3, -0.05), 0.4)
  g.move(0.26, 0.05, -0.1, () => shellDisc(g, 0.3, -0.03), 1.1)
  g.move(-0.18, 0.15, -0.04, () => shellDisc(g, 0.3, 0.02), 0.9, 0.05)
  g.move(0.06, 0.26, 0.22, () => shellDisc(g, 0.33, 0.06), 0.2, 0.85, -0.1)
}
/** A rod for the bag: shorter and thicker than the one in the hand, with float and hook. */
export function rodPicture(g: Geo, id: ItemId) {
  const c = mix(woodColor(id), C(0x6a3c34), 0.16)
  const pts = curve([[-0.62, -0.5, 0], [-0.1, 0.06, 0], [0.4, 0.5, 0], [0.62, 0.56, 0]], 7)
  g.loft(pts.map((p, i) => ({ p, r: 0.046 - i * 0.0048, c: ramp(c, 0.44 + (i % 2) * 0.2) })), 6, c, { along: true, flat: true })
  g.loft([{ p: pts[0], r: 0.064 }, { p: pts[1], r: 0.062 }, { p: pts[2], r: 0.054 }], 6, planes(C(0xb5322a), 0.2), { along: true, flat: true })
  g.loft([{ p: [0.62, 0.56, 0], r: 0.009 }, { p: [0.6, 0.02, 0], r: 0.009 }, { p: [0.6, -0.34, 0], r: 0.009 }], 4, CREAM, { along: true, flat: true })
  float(g, [0.6, -0.02, 0], 1.5)
  g.finish(0.8, 0, () => g.loft(curve([[0.6, -0.32, 0], [0.6, -0.46, 0], [0.5, -0.52, 0], [0.45, -0.42, 0]], 6).map((p) => ({ p, r: 0.017 })), 5, C(0xd8cfe4), { along: true, flat: true }))
}
/** Red above, pale below. */
export function float(g: Geo, p: V3, s = 1) {
  g.move(p[0], p[1], p[2], () => {
    g.grid([ringY(7, 0.012 * s, 0.1 * s), ringY(7, 0.05 * s, 0.045 * s), ringY(7, 0.055 * s, 0)], planes(C(0xd8402e), 0.16), { loop: true, cap: [true, false] })
    g.grid([ringY(7, 0.055 * s, 0), ringY(7, 0.045 * s, -0.045 * s), ringY(7, 0.01 * s, -0.1 * s)], planes(CREAM, 0.16), { loop: true, cap: [false, true] })
  })
}

// ------------------------------------------------------------------------ fields

const SOIL = C(0x7b5443)
/** Where the ridges of a field run. */
const RIDGES = [-0.69, -0.23, 0.23, 0.69]
/** Turned earth, two metres square, in four ridges. */
export function soil(g: Geo) {
  const rng = mulberry(11)
  g.move(0, -0.3, 0, () => g.box(1.98, 0.335, 1.98, ramp(SOIL, 0.24), 0.05))
  for (const z of RIDGES) {
    const n = 9
    const rows = Array.from({ length: n }, (_, i) => {
      const x = -0.95 + (i / (n - 1)) * 1.9
      const h = (0.1 + rng() * 0.045) * (i === 0 || i === n - 1 ? 0.5 : 1)
      const w = 0.17 + rng() * 0.025
      return [[x, 0.02, z - w], [x, h * 0.72, z - w * 0.5], [x, h, z + (rng() - 0.5) * 0.03], [x, h * 0.7, z + w * 0.5], [x, 0.02, z + w]] as V3[]
    })
    g.grid(rows, (i: number, k: number) => ramp(SOIL, [0.34, 0.62, 0.5, 0.24][k] + ((i * 5 + k * 3) % 4) * 0.045), { cells: true, mid: [0, -2, z] })
  }
  for (let i = 0; i < 9; i++) lump(g, [(rng() - 0.5) * 1.8, 0.05, RIDGES[i % 4] + 0.22 * (rng() < 0.5 ? 1 : -1)], 0.03 + rng() * 0.03, mix(SOIL, C(0xa98a74), rng() * 0.7), 30 + i, 0.8, 8)
}
const BUSH = green(0xb3bf55, 0x7b913c, 0x4c6833, 0x2a3a30)
const blade = (g: Geo, x: number, y: number, z: number, h: number, w: number, a: number, lean: number, lo: THREE.Color, hi: THREE.Color) => {
  const [s, c] = [Math.sin(a), Math.cos(a)]
  const at = (t: number, k: number): V3 => [x + s * lean * t * t * h + c * w * k, y + h * t * (1 - lean * 0.18 * t), z + c * lean * t * t * h - s * w * k]
  const n: V3 = [s * 0.35, 0.85, c * 0.35]
  g.leaf([at(0, -1), at(0, 1), at(0.55, 0.8), at(0.55, -0.8)], n, lo)
  g.leaf([at(0.55, -0.8), at(0.55, 0.8), at(1, 0)], n, hi)
}
/** What stands in a field: 0 just sown, 4 ripe. */
export const STAGES = 5
export const stageOf = (t: number) => (t >= 1 ? 4 : t > 0.7 ? 3 : t > 0.36 ? 2 : t > 0.1 ? 1 : 0)
export function crop(id: ItemId, stage: number): Geo {
  const g = new Geo()
  const rng = mulberry(id.length * 7 + stage)
  const at = (i: number, n: number, k: number): V3 => [-0.84 + ((i + 0.5) / n) * 1.68 + (rng() - 0.5) * 0.06, 0.1, RIDGES[k] + (rng() - 0.5) * 0.05]
  g.bend = (_x, y) => Math.max(0, y - 0.08) * 0.1
  if (stage === 0) {
    // Little heaps where the seeds went in.
    for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) {
      const [x, y, z] = at(i, 6, k)
      g.hull([[x - 0.05, y, z], [x + 0.05, y, z], [x, y, z + 0.05], [x, y, z - 0.05], [x, y + 0.045, z]], ramp(C(0x9a6f56), 0.5 + rng() * 0.3))
    }
    return g
  }
  const lo = C(0x5b7a38)
  const hi = C(0xa9bb52)
  if (stage === 1) {
    for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) {
      const [x, y, z] = at(i, 7, k)
      for (let j = 0; j < 3; j++) blade(g, x, y - 0.03, z, 0.13 + rng() * 0.06, 0.022, j * 2.1 + rng(), 0.7, lo, hi)
    }
    return g
  }
  const t = stage / 4
  switch (id) {
    case 'barley': {
      const ripe = stage === 4 ? 1 : stage === 3 ? 0.4 : 0
      const [a, b] = [mix(lo, C(0xc4902f), ripe), mix(hi, C(0xf0c558), ripe)]
      for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) {
        const [x, y, z] = at(i, 9, k)
        const h = (stage === 2 ? 0.4 : 0.66) + rng() * 0.12
        for (let j = 0; j < 4; j++) blade(g, x, y - 0.03, z, h * (0.7 + rng() * 0.35), 0.017, j * 1.6 + rng(), 0.35, ramp(a, 0.4), b)
        if (stage > 2) for (let j = 0; j < 2; j++) {
          const q = rng() * TAU
          const [dx, dz] = [Math.sin(q) * 0.05, Math.cos(q) * 0.05]
          g.leaf([[x - 0.006, y, z], [x + 0.006, y, z], [x + dx, y + h, z + dz]], [0, 0.8, 0.4], a)
          const L = 0.15
          const c = ramp(mix(hi, C(0xf3c453), ripe), 0.5 + rng() * 0.2)
          g.hull([[x + dx, y + h - 0.02, z + dz], [x + dx * 1.5 + 0.026, y + h + L * 0.4, z + dz * 1.5], [x + dx * 1.5 - 0.026, y + h + L * 0.4, z + dz * 1.5], [x + dx * 1.5, y + h + L * 0.4, z + dz * 1.5 + 0.024], [x + dx * 2.4, y + h + L, z + dz * 2.4]], c)
          for (const e of [-0.05, 0.05]) g.leaf([[x + dx * 2, y + h + L * 0.7, z + dz * 2], [x + dx * 2 + 0.008, y + h + L * 0.7, z + dz * 2], [x + dx * 3 + e, y + h + L * 1.9, z + dz * 3]], [0, 0.7, 0.6], ramp(c, 0.7))
        }
      }
      break
    }
    case 'pumpkin': {
      for (let i = 0; i < 6; i++) {
        const [x, z] = [-0.6 + (i % 3) * 0.6 + (rng() - 0.5) * 0.2, i < 3 ? -0.42 : 0.44]
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * TAU + rng() * 0.8
          const d = 0.16 + rng() * 0.18
          const s = (0.12 + rng() * 0.05) * (0.6 + t * 0.6)
          const [px, py, pz] = [x + Math.sin(a) * d, 0.17 + rng() * 0.12 * t, z + Math.cos(a) * d]
          const c = ramp(mix(C(0x6d8a3a), C(0x94a544), rng()), 0.5)
          // A broad leaf in five folds.
          for (let q = 0; q < 5; q++) {
            const [b0, b1] = [a + (q - 2.5) * 0.95, a + (q - 1.5) * 0.95]
            const e = (b: number, r: number): V3 => [px + Math.sin(b) * s * r, py - 0.03 * r, pz + Math.cos(b) * s * r]
            g.leaf([[px, py + 0.02, pz], e(b0, 0.94), e((b0 + b1) / 2, 1.2), e(b1, 0.94)], [Math.sin(b0) * 0.4, 1, Math.cos(b0) * 0.4], ramp(c, 0.4 + (q % 2) * 0.24))
          }
        }
        if (stage > 2 && i % 2 === (stage === 3 ? 0 : i % 2)) pumpkin(g, [x + 0.05, 0.08, z + 0.02], stage === 4 ? 0.2 + rng() * 0.04 : 0.12, stage === 4 ? 0 : 0.7)
      }
      break
    }
    case 'berry':
      for (let i = 0; i < 6; i++) {
        const [x, z] = [-0.62 + (i % 3) * 0.62, i < 3 ? -0.46 : 0.46]
        const s = 0.16 + t * 0.14
        clump(g, [x, 0.08 + s * 0.8, z], [s * 1.15, s, s * 1.1], BUSH, 14, s * 0.62, rng, { core: 0.7 })
        if (stage === 4) for (let j = 0; j < 7; j++) {
          const a = j * 2.4
          g.blob([x + Math.sin(a) * s * 1.05, 0.12 + s * (0.7 + (j % 3) * 0.4), z + Math.cos(a) * s * 1.0], 0.042, planes(C(0xd22a40), 0.2), { detail: 0, flat: true })
        }
      }
      break
    case 'mushroom':
      for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
        const [x, y, z] = at(i, 4, k)
        const s = (0.5 + rng() * 0.7) * t
        g.move(x, y - 0.02, z, () => {
          g.grid([ringY(6, 0.034, 0), ringY(6, 0.026, 0.12)], planes(C(0xf0dfc2), 0.12), { loop: true })
          g.grid([ringY(7, 0.03, 0.105), ringY(7, 0.105, 0.1), ringY(7, 0.095, 0.145), ringY(7, 0.04, 0.19)], planes(C(0xc26a42), 0.22), { loop: true, cap: [false, true] })
        }, rng() * 6, 0, 0, s)
      }
      break
    case 'glowcap':
      for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
        const [x, y, z] = at(i, 4, k)
        const h = (0.17 + rng() * 0.14) * (0.5 + t * 0.7)
        g.move(x, y - 0.02, z, () => cap(g, 0, 0, h, rng, { wide: 0.5, sides: 7, glow: 0.5 + t * 0.4 }))
      }
      break
    case 'flowerRed': case 'flowerBlue': case 'flowerYellow': case 'flowerMoon': {
      const c = C(item(id).color)
      const glow = id === 'flowerMoon' ? 0.5 : 0
      for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) {
        const [x, y, z] = at(i, 5, k)
        const h = (0.2 + rng() * 0.1) * (0.6 + t * 0.9)
        for (let j = 0; j < 3; j++) blade(g, x, y - 0.02, z, h * 0.6, 0.03, j * 2.1 + rng(), 0.8, lo, hi)
        g.leaf([[x - 0.009, y, z], [x + 0.009, y, z], [x + 0.006, y + h, z], [x - 0.006, y + h, z]], [0, 0.7, 0.7], C(0x6f7f30))
        if (stage === 3) g.hull([[x - 0.025, y + h, z], [x + 0.025, y + h, z], [x, y + h, z + 0.025], [x, y + h, z - 0.025], [x, y + h + 0.07, z], [x, y + h - 0.03, z]], mix(c, C(0x7b913c), 0.4))
        if (stage === 4) g.finish(0, glow, () => {
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * TAU
            const e = (b: number, r: number, q: number): V3 => [x + Math.sin(b) * r, y + h + q, z + Math.cos(b) * r]
            g.leaf([[x, y + h, z], e(a - 0.45, 0.062, 0.03), e(a, 0.1, 0.02), e(a + 0.45, 0.062, 0.03)], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], ramp(c, 0.42 + (j % 2) * 0.24))
          }
          g.hull([[x - 0.024, y + h + 0.01, z], [x + 0.024, y + h + 0.01, z], [x, y + h + 0.01, z + 0.024], [x, y + h + 0.01, z - 0.024], [x, y + h + 0.05, z]], C(0xf0b640))
        })
      }
      break
    }
    default: {
      // Grass for twine.
      const [a, b] = [C(0x7d8a3c), C(0xd5c566)]
      for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) {
        const [x, y, z] = at(i, 6, k)
        for (let j = 0; j < 6; j++) blade(g, x, y - 0.03, z, (0.42 + rng() * 0.3) * (0.5 + t * 0.6), 0.02, j * 1.05 + rng(), 0.5, a, mix(hi, b, t))
      }
    }
  }
  return g
}
