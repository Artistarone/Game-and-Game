// Pictures of what only other islands and the sea have to give.

import type * as THREE from 'three'
import { lerp, mulberry } from '../sim/rng.ts'
import type { ItemId } from '../sim/data.ts'
import { C, Geo, brushed, curve, lump, mix, planes, ramp, type V3 } from './geo.ts'
import { ringY } from './goods.ts'
import { shard } from './flora.ts'
import { smallSun } from './gear.ts'
import { broadLeaf, cap } from './glades.ts'

const TAU = Math.PI * 2
const { sin, cos, PI, max } = Math
const CREAM = C(0xf6e8cc)
const RED = C(0xb5322a)
/** Shaded by which way each plane looks. */
const lit = (c: THREE.Color, k = 0.24) => planes(c, k)

/** Something round that tapers along a bent line. */
const horned = (g: Geo, at: V3[], from: number, to: number, c: (t: number) => THREE.Color, n = 7, steps = 7) => {
  const p = curve(at, steps)
  g.loft(p.map((q, i) => ({ p: q, r: lerp(from, to, (i / (p.length - 1)) ** 1.25), c: c(i / (p.length - 1)) })), n, C(0xffffff), { along: true, flat: true })
}

/** What locks are made of: the metal and its lit edge. */
const METAL: Partial<Record<ItemId, [number, number]>> = { copper: [0xd07c44, 0xffc991], iron: [0x7a7698, 0xe4dcee], gold: [0xe2a026, 0xfff0a0], frostIron: [0x7c9cd6, 0xecfaff] }
/** A lock to hang on something, its face towards +z. */
export function padlock(g: Geo, metal: ItemId = 'iron') {
  const [c, edge] = (METAL[metal] ?? METAL.iron!).map(C)
  g.finish(0.85, 0, () => {
    const bow = curve([[-0.165, -0.02, 0], [-0.175, 0.16, 0], [-0.11, 0.31, 0], [0, 0.35, 0], [0.11, 0.31, 0], [0.175, 0.16, 0], [0.165, -0.02, 0]], 12)
    g.loft(bow.map((p) => ({ p, r: 0.043 })), 6, lit(edge, 0.3), { along: true, flat: true })
    // Wider at the top than at the foot, with a rim round the face.
    const ring = (y: number, w: number, d: number): V3[] => [[-w, y, -d], [w, y, -d], [w * 1.04, y, 0], [w, y, d], [-w, y, d], [-w * 1.04, y, 0]]
    g.grid([ring(-0.46, 0.2, 0.08), ring(-0.4, 0.25, 0.11), ring(-0.08, 0.29, 0.12), ring(0, 0.26, 0.1)], lit(c, 0.26), { loop: true, cap: [true, true] })
    g.move(0, -0.225, 0.118, () => g.box(0.36, 0.25, 0.03, lit(edge, 0.12), 0.014, true))
    for (const [x, y] of [[-0.215, -0.09], [0.215, -0.09], [-0.19, -0.37], [0.19, -0.37]]) g.move(x, y, 0.12, () => g.box(0.045, 0.045, 0.03, edge, 0.012, true))
  })
  const dark = C(0x2a1c26)
  g.move(0, -0.2, 0.137, () => g.hull(Array.from({ length: 8 }, (_, i) => [sin((i / 8) * TAU) * 0.045, cos((i / 8) * TAU) * 0.045, 0] as V3).concat([[0, 0, 0.004]]), dark))
  g.face([[-0.022, -0.21, 0.139], [0.022, -0.21, 0.139], [0.036, -0.31, 0.139], [-0.036, -0.31, 0.139]], dark, [0, -0.25, -1])
}
/** Thin pieces of metal, bent at the tip. */
function wires(g: Geo) {
  g.finish(0.9, 0, () => {
    const one = (dx: number, tilt: number, tip: V3[], c: number) => g.move(dx, 0, dx * 0.4, () => {
      const p = curve([[0, -0.5, 0], [0.012, -0.2, 0], [0, 0.12, 0], ...tip], 16)
      g.loft(p.map((q, i) => ({ p: q, r: lerp(0.03, 0.021, i / 16) })), 5, lit(C(c), 0.34), { along: true, flat: true })
      // The end one holds is rolled up.
      const eye = Array.from({ length: 9 }, (_, i) => [sin((i / 8) * TAU) * 0.062, -0.56 - cos((i / 8) * TAU) * 0.062, 0] as V3)
      g.loft(eye.map((q) => ({ p: q, r: 0.026 })), 5, lit(C(c), 0.34), { along: true, flat: true })
    }, 0, 0, tilt)
    one(-0.15, 0.24, [[0, 0.36, 0], [0.07, 0.47, 0], [0.15, 0.44, 0]], 0xd9d2e2)
    one(0, 0, [[0, 0.4, 0], [-0.03, 0.5, 0], [-0.12, 0.52, 0], [-0.13, 0.43, 0]], 0xb7b0cc)
    one(0.16, -0.26, [[0, 0.34, 0], [0.05, 0.4, 0], [0, 0.46, 0], [0.05, 0.52, 0]], 0xe9e0d4)
  })
}
function slabs(g: Geo) {
  const r = mulberry(4)
  const cols = [0xb8603f, 0xe09762, 0xc97448, 0xefb27c]
  let y = 0
  for (const [w, h, d, a] of [[0.46, 0.13, 0.36, 0.1], [0.4, 0.12, 0.33, -0.16], [0.33, 0.13, 0.27, 0.22]]) {
    g.move((r() - 0.5) * 0.06, y, (r() - 0.5) * 0.05, () => {
      const n = 7
      const at = (q: number, v: number): V3[] => Array.from({ length: n }, (_, i) => {
        const b = (i / n) * TAU
        const k = q * (0.92 + ((i * 7) % 5) * 0.035)
        return [sin(b) * w * k, v, cos(b) * d * k]
      })
      g.grid([at(0.97, 0), at(1, h * 0.36), at(0.98, h * 0.4), at(0.99, h * 0.72), at(0.9, h)], (i: number, k: number) => ramp(C(cols[(i + Math.round(y * 9)) % 4]), 0.4 + ((k * 3 + i) % 4) * 0.09), { loop: true, cells: true, cap: [true, true] })
    }, a)
    y += h * 0.98
  }
  lump(g, [0.4, 0.09, 0.24], 0.12, C(0xd98a5a), 6)
}

function brimstone(g: Geo) {
  lump(g, [0, 0.08, 0], 0.34, C(0x9a6a4a), 5, 0.42, 14)
  g.finish(0.3, 0.12, () => {
    for (const [x, z, h, rx, rz, w] of [[0, 0, 0.62, 0.05, -0.08, 0.13], [0.2, 0.06, 0.42, 0.24, -0.42, 0.11], [-0.2, 0.05, 0.46, 0.18, 0.44, 0.115], [0.06, 0.22, 0.34, 0.6, -0.12, 0.1], [-0.08, -0.16, 0.44, -0.36, 0.12, 0.1], [0.14, -0.14, 0.38, -0.32, -0.34, 0.09]]) g.move(x, 0.1, z, () => {
      const p: V3[] = []
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * TAU + x * 9
        p.push([cos(b) * w, -0.08, sin(b) * w], [cos(b) * w * 1.05, h * 0.55, sin(b) * w * 1.05], [cos(b) * w * 0.45, h, sin(b) * w * 0.45])
      }
      g.hull(p, (_x, y, _z, nx, ny, nz) => mix(mix(C(0xb8882a), C(0xefd233), Math.min(1, 0.35 + y * 1.6)), C(0xfffab8), max(0, ny * 0.6 + nx * 0.25 + nz * 0.15)))
    }, 0, rx, rz)
  })
}

function stinger(g: Geo) {
  const shell = C(0x8c2f44)
  // Two joints of the tail, the bulb, and the hook.
  for (const [x, y, r, q] of [[-0.52, 0.1, 0.13, 0.4], [-0.34, 0.12, 0.17, 0.5]]) g.finish(0.45, 0, () => g.blob([x, y, 0], [r * 1.05, r * 0.86, r * 0.92], ramp(shell, q), { detail: 1, flat: true }))
  g.finish(0.5, 0, () => g.blob([-0.06, 0.18, 0], [0.24, 0.2, 0.19], (_x, _y, _z, nx, ny) => ramp(mix(shell, C(0xd8604a), max(0, ny) * 0.4), 0.42 + ny * 0.26 + nx * 0.1), { detail: 1, flat: true }))
  g.finish(0.75, 0, () => horned(g, [[0.08, 0.24, 0], [0.34, 0.36, 0], [0.5, 0.24, 0], [0.52, 0.0, 0]], 0.115, 0.008, (t) => mix(C(0x7a2438), C(0x241420), t), 7, 8))
  g.finish(0.6, 0.7, () => {
    g.blob([0.52, -0.09, 0], [0.034, 0.05, 0.034], C(0xa8ff6a), { detail: 1, flat: true })
    g.blob([0.5, -0.24, 0.02], [0.024, 0.036, 0.024], C(0xa8ff6a), { detail: 0, flat: true })
  })
}

function tooth(g: Geo) {
  g.finish(0.5, 0, () => horned(g, [[-0.42, -0.02, 0], [-0.1, 0.22, 0], [0.26, 0.24, 0], [0.6, 0.02, 0]], 0.2, 0.01, (t) => (t < 0.16 ? C(0xa9784e) : mix(C(0xf4dcae), C(0xfffaea), t)), 8, 9))
  // The root, with grooves and what still clings to it.
  g.move(-0.42, -0.02, 0, () => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU
      g.strand([[-0.16, cos(a) * 0.15, sin(a) * 0.15], [0, cos(a) * 0.2, sin(a) * 0.2], [0.2, cos(a) * 0.17 + 0.09, sin(a) * 0.17]], 0.055, C(0x8a4a3a), C(0xb8785a), { flat: 0.4, n: 3, up: [0, cos(a), sin(a)], root: 0.8 })
    }
  }, 0, 0, 0.5)
  for (const t of [0.3, 0.44]) g.finish(0.2, 0, () => g.move(-0.42 + t * 0.95, 0.03 + t * 0.44, 0, () => g.blob([0, 0, 0], [0.012, 0.178 - t * 0.1, 0.178 - t * 0.1], ramp(C(0xd9b17c), 0.4), { detail: 1, flat: true }), 0, 0, 0.42 - t * 0.6))
}

function iceBlocks(g: Geo) {
  for (const [x, y, z, s, r, k] of [[-0.18, 0.18, 0, 0.18, 0.2, 0], [0.22, 0.155, 0.05, 0.155, -0.35, 1], [0.0, 0.49, 0.0, 0.14, 0.7, 2]]) g.finish(0.55, 0.3, () => g.move(x, y, z, () => {
    const p: V3[] = []
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
      const q = 0.82 + ((a + b * 2 + c * 3 + 9 + k) % 3) * 0.05
      p.push([a * s, b * s * q, c * s * q], [a * s * q, b * s, c * s * q], [a * s * q, b * s * q, c * s])
    }
    g.hull(p, (_x, py, _z, nx, ny) => mix(mix(C(0x2f6fe0), C(0x86c8ff), 0.5 + py * 1.8), C(0xeefaff), max(0, ny * 0.7 + nx * -0.2)))
  }, r, 0, k === 2 ? 0.14 : 0))
}

function tusks(g: Geo) {
  for (const [y, a] of [[0.09, -0.2], [0.25, -1.15]]) g.move(0, y, 0, () => {
    g.finish(0.45, 0, () => horned(g, [[-0.62, 0.0, 0.12], [-0.2, 0.05, -0.12], [0.24, 0.05, -0.1], [0.6, 0.02, 0.2]], 0.115, 0.022, (t) => mix(C(0xe2c69a), C(0xfffbf0), Math.min(1, t * 1.7)), 8, 9))
    g.finish(0.8, 0, () => g.move(-0.5, 0.02, 0.05, () => g.blob([0, 0, 0], [0.04, 0.128, 0.128], lit(C(0xd9a24c)), { detail: 1, flat: true }), 0.4))
  }, a)
}

function frozenHeart(g: Geo) {
  g.finish(0.45, 1.05, () => {
    const p: V3[] = [[0, -0.36, 0], [0, 0.3, 0.02]]
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU
      p.push([cos(a) * 0.3, 0.12 + (i % 2) * 0.12, sin(a) * 0.24], [cos(a + 0.4) * 0.17, -0.18, sin(a + 0.4) * 0.15], [cos(a) * 0.2, 0.34 + (i % 2) * 0.06, sin(a) * 0.16])
    }
    g.move(0, 0.42, 0, () => g.hull(p, (_x, y, _z, nx, ny) => ramp(mix(C(0x2f8fe8), C(0xb8f8ff), y + 0.45), 0.5 + ny * 0.24 + nx * 0.2)))
  })
  // Ice has grown around it like ribs.
  g.finish(0.6, 0.2, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3
      const [x, z] = [cos(a), sin(a)]
      horned(g, [[x * 0.12, 0.0, z * 0.1], [x * 0.42, 0.2, z * 0.36], [x * 0.4, 0.55, z * 0.34], [x * 0.16, 0.86 - (i % 2) * 0.12, z * 0.14]], 0.075, 0.008, (t) => mix(C(0x6f8fd8), C(0xeefaff), t), 5, 7)
    }
  })
  lump(g, [0, 0.03, 0], 0.24, C(0x8a86b4), 7, 0.4, 13)
}

function sharkTeeth(g: Geo) {
  const one = (s: number, tone: number) => {
    const n = 7
    const side = (k: number): V3[] => Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1)
      // A saw along the edge, and a tip that leans.
      return [k * lerp(0.3, 0.012, t ** 0.85) * s + t * t * 0.09 * s + (i % 2 ? k * 0.02 * s : 0), t * 0.66 * s, 0]
    })
    const [l, r] = [side(-1), side(1)]
    g.finish(0.55, 0, () => {
      for (const z of [1, -1]) for (let i = 0; i < n - 1; i++) {
        const m = (q: number): V3 => [(l[q][0] + r[q][0]) / 2, l[q][1], z * lerp(0.085, 0.01, q / (n - 1)) * s]
        g.face([l[i], m(i), m(i + 1), l[i + 1]], ramp(C(0xf4f0e8), 0.62 + tone), [0, 0.2, -z])
        g.face([r[i], m(i), m(i + 1), r[i + 1]], ramp(C(0xdcd8e0), 0.42 + tone), [0, 0.2, -z])
      }
    })
    const root: V3[] = []
    for (const x of [-0.34, -0.17, 0.17, 0.34]) for (const z of [-0.07, 0.07]) root.push([x * s, (Math.abs(x) > 0.2 ? -0.14 : -0.03) * s, z * s], [x * 0.9 * s, 0.05 * s, z * s])
    g.hull(root, lit(C(0xb08a72)))
  }
  g.move(-0.2, 0.1, -0.04, () => one(1, 0.05), 0.2, 0, 0.3)
  g.move(0.28, 0.12, 0.1, () => one(0.72, 0), -0.3, 0, -0.42)
}

function coralTwig(g: Geo) {
  const r = mulberry(12)
  const [lo, hi] = [C(0xd03a58), C(0xffa08c)]
  const grow = (p: V3, a: number, l: number, w: number, left: number) => {
    const e: V3 = [p[0] + sin(a) * l, p[1] + cos(a) * l * 0.94, p[2] + (r() - 0.5) * l * 0.5]
    g.finish(0.15, 0.18, () => g.loft([{ p, r: w, c: mix(lo, hi, p[1]) }, { p: e, r: w * 0.76, c: mix(lo, hi, e[1] + 0.12) }], 6, lo, { along: true, flat: true }))
    if (left) for (const s of [-1, 1]) grow(e, a + s * lerp(0.3, 0.62, r()), l * 0.8, w * 0.76, left - 1)
    else g.finish(0.15, 0.3, () => g.blob(e, w * 1.05, ramp(hi, 0.66), { detail: 0, flat: true }))
  }
  grow([0, 0, 0], 0.06, 0.3, 0.085, 3)
  grow([-0.05, 0.02, 0.05], -0.9, 0.24, 0.06, 1)
  g.hull([[-0.17, -0.06, 0.1], [0.17, -0.05, 0.12], [0.14, -0.06, -0.12], [-0.13, -0.05, -0.12], [-0.07, 0.09, 0], [0.08, 0.08, 0.02]], lit(C(0x8a7a92)))
}

function whaleGift(g: Geo) {
  const c = C(0xd9c8a2)
  g.finish(0.45, 0.06, () => {
    lump(g, [-0.08, 0.23, 0], 0.32, c, 11, 0.76, 17)
    lump(g, [0.29, 0.13, 0.15], 0.17, mix(c, C(0xa8977c), 0.4), 5, 0.8, 13)
    lump(g, [0.04, 0.1, 0.31], 0.12, mix(c, C(0xffffff), 0.3), 9, 0.8, 12)
  })
  for (const [x, y, z, s] of [[-0.2, 0.4, 0.16, 0.06], [0.03, 0.44, 0.12, 0.05], [-0.28, 0.26, 0.2, 0.05], [0.1, 0.3, 0.25, 0.045]]) lump(g, [x, y, z], s, C(0x6a5548), 3, 0.5, 8)
  // The smell of it, as good as seen.
  g.finish(0, 0.9, () => { for (const [x, y, s] of [[-0.3, 0.62, 0.05], [0.2, 0.58, 0.04], [-0.02, 0.76, 0.055]]) g.move(x, y, 0.05, () => g.hull([[s, 0, 0], [-s, 0, 0], [0, s * 1.6, 0], [0, -s * 1.6, 0], [0, 0, s * 0.5], [0, 0, -s * 0.5]], C(0xffeaa8))) })
}

function scales(g: Geo) {
  // Pieces of the back, one over the other.
  for (let i = 0; i < 5; i++) {
    const w = [0.3, 0.4, 0.45, 0.4, 0.28][i]
    g.finish(0.55, 0, () => g.move(0, 0.05 + i * 0.022, -0.4 + i * 0.19, () => {
      const n = 8
      const row = (z: number, q: number, y: number): V3[] => Array.from({ length: n + 1 }, (_, k) => {
        const t = (k / n - 0.5) * 2
        return [t * w * q, y + (1 - t * t) * 0.13 * q, z + (1 - Math.abs(t)) * 0.06]
      })
      g.grid([row(-0.1, 0.8, 0), row(0, 1, 0.03), row(0.1, 0.98, 0.035), row(0.15, 0.88, 0)], (a: number, k: number) => ramp(mix(C(0x8c352f), C(0xd9694a), a === 2 ? 0.55 : 0), 0.34 + (k % 2) * 0.16 + (k < 4 ? 0.12 : 0)), { cells: true, mid: [0, -2, 0] })
    }))
  }
}

function feathers(g: Geo) {
  for (const [a, s, y] of [[0.52, 0.86, 0], [-0.5, 0.9, 0.03], [0.02, 1.08, 0.07]]) g.move(0, y, 0, () => {
    const n = 7
    const mid = (t: number): V3 => [sin(t * 1.6) * 0.05, 0.02 + sin(t * PI) * 0.05, t * 1.06]
    for (const k of [-1, 1]) for (let i = 0; i < n; i++) {
      const [t0, t1] = [0.16 + (i / n) * 0.84, 0.16 + ((i + 1) / n) * 0.84]
      const w = (t: number) => 0.155 * sin(Math.min(1, t * 1.16) * PI) ** 0.62
      const [p, q] = [mid(t0), mid(t1)]
      const c = t1 > 0.86 ? C(0x3a2436) : t1 > 0.72 ? C(0xf6d9a8) : mix(C(0xb84a2c), C(0xf09a4c), i / n)
      g.face([p, [p[0] + k * w(t0), p[1] - 0.02, p[2] + 0.07], [q[0] + k * w(t1), q[1] - 0.02, q[2] + (i === n - 1 ? 0 : 0.05)], q], ramp(c, k > 0 ? 0.66 : 0.42), [0, -9, 0])
    }
    g.loft([0, 0.35, 0.7, 1].map((t) => ({ p: [mid(t)[0], mid(t)[1] + 0.012, mid(t)[2]] as V3, r: 0.02 * (1.15 - t) })), 5, CREAM, { along: true, flat: true })
  }, a, 0, 0, s)
}

/** The fin on a shark's skin. */
export function fin(g: Geo) {
  g.finish(0.4, 0, () => {
    const pts: V3[] = [[-0.03, 0.1, -0.22], [0, 0.34, -0.2], [0, 0.44, -0.12], [0, 0.3, 0.02], [-0.03, 0.1, 0.2]]
    for (const k of [1, -1]) for (let i = 1; i < pts.length - 1; i++) g.face([pts[0], pts[i], pts[i + 1]].map(([x, y, z]) => [x + k * 0.035 * (1 - (y - 0.1) * 2.4), y, z] as V3), ramp(C(0x4f6c88), (k > 0 ? 0.62 : 0.36) + (i % 2) * 0.1), [-k * 9, 0.2, 0])
  })
}

/** What makes a swordfish of a fish: the lance and the sail. */
export function bill(g: Geo) {
  g.finish(0.6, 0, () => g.loft([{ p: [-0.38, 0.0, 0], r: 0.055 }, { p: [-0.56, 0.02, 0], r: 0.03 }, { p: [-0.92, 0.05, 0], r: 0.006 }], 6, lit(C(0x3f5f9c)), { along: true, flat: true }))
  const sail: V3[] = [[-0.26, 0.12, 0], [-0.24, 0.36, 0], [-0.12, 0.4, 0], [0, 0.34, 0], [0.1, 0.25, 0], [0.16, 0.12, 0], [0.12, 0.06, 0]]
  for (let i = 1; i < sail.length - 1; i++) for (const z of [0.005, -0.005]) g.face([sail[0], sail[i], sail[i + 1]].map(([x, y]) => [x, y, z] as V3), ramp(C(0x4f8fe0), 0.42 + (i % 2) * 0.24), [0, 0.1, -z * 9])
}

function crab(g: Geo) {
  const c = C(0xdc4f30)
  g.finish(0.4, 0, () => {
    g.blob([0, 0.17, 0], [0.34, 0.14, 0.24], (_x, y, _z, nx, ny) => ramp(mix(c, C(0xffb48a), max(0, -ny) * 0.7), 0.4 + ny * 0.28 + nx * 0.08 + y * 0.2), { detail: 1, flat: true, shape: (x, _y, z) => (z > 0.3 ? 1.04 : 1) - Math.abs(x) * 0.06 })
    for (const k of [-1, 1]) {
      // Legs, folded under.
      for (let i = 0; i < 4; i++) {
        const z = 0.1 - i * 0.12
        horned(g, [[k * 0.26, 0.15, z], [k * 0.46, 0.27, z - 0.03], [k * 0.58, 0.14, z - 0.06], [k * 0.62, 0, z - 0.08]], 0.042, 0.01, (t) => mix(c, C(0x7a2420), t), 5, 7)
      }
      // The claw.
      horned(g, [[k * 0.24, 0.17, 0.16], [k * 0.42, 0.2, 0.3], [k * 0.36, 0.2, 0.42]], 0.055, 0.06, () => c, 6, 5)
      const s = k > 0 ? 1.18 : 0.92
      g.move(k * 0.31, 0.2, 0.46, () => {
        g.blob([0, 0, 0], [0.12, 0.085, 0.15], (_x, _y, _z, nx, ny) => ramp(c, 0.44 + ny * 0.26 + nx * 0.1), { detail: 1, flat: true })
        horned(g, [[-0.05, 0.02, 0.08], [-0.09, 0.03, 0.2], [-0.02, 0.02, 0.3]], 0.05, 0.008, (t) => mix(c, C(0x3a1a20), t * 1.1), 5, 6)
        horned(g, [[0.06, 0.0, 0.08], [0.1, 0.0, 0.19], [0.03, 0.0, 0.29]], 0.042, 0.008, (t) => mix(c, C(0x3a1a20), t * 1.1), 5, 6)
      }, -k * 0.5, 0, 0, s)
      g.loft([{ p: [k * 0.08, 0.24, 0.2], r: 0.014 }, { p: [k * 0.1, 0.33, 0.24], r: 0.014 }], 4, c, { along: true, flat: true })
      g.blob([k * 0.1, 0.35, 0.245], 0.036, C(0x1c1624), { detail: 0, flat: true })
    }
  })
}

/** A ribbed piece of it, cut off and set upright. */
export function cactusPiece(g: Geo, p: V3, s: number, bloom = true) {
  const n = 18
  const at = (q: number, y: number): V3[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    const k = (i % 2 ? 1 : 0.78) * q * s
    return [p[0] + sin(a) * k, p[1] + y * s, p[2] + cos(a) * k]
  })
  g.grid([at(0.2, 0), at(0.27, 0.08), at(0.29, 0.3), at(0.26, 0.52), at(0.15, 0.64), at(0.04, 0.66)], (i: number, k: number) => ramp(C(0x5f9a52), (k % 2 ? 0.66 : 0.32) + (i === 4 ? 0.1 : 0)), { loop: true, cells: true, cap: [true, true] })
  for (let i = 1; i < n; i += 2) for (const y of [0.12, 0.24, 0.36, 0.48]) {
    const a = (i / n) * TAU
    const [x, z] = [sin(a), cos(a)]
    const r = (y > 0.4 ? 0.265 : 0.285) * s
    for (const k of [-0.5, 0.5]) g.leaf([[p[0] + x * r - 0.006 * s, p[1] + y * s, p[2] + z * r], [p[0] + x * r + 0.006 * s, p[1] + y * s, p[2] + z * r], [p[0] + (x + k * z) * r * 1.0 + x * 0.07 * s, p[1] + (y + 0.035) * s, p[2] + (z - k * x) * r * 1.0 + z * 0.07 * s]], [x, 0.4, z], CREAM)
  }
  if (bloom) for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU
    const q = (r: number, d: number, y: number): V3 => [p[0] + cos(a + d) * r * s, p[1] + (0.66 + y) * s, p[2] + sin(a + d) * r * s]
    g.face([q(0.02, 0, 0), q(0.1, 0.42, 0.07), q(0.17, 0, 0.1), q(0.1, -0.42, 0.07)], ramp(k % 2 ? C(0xff5f86) : C(0xffa8b4), 0.6), [p[0], p[1] - 3, p[2]])
  }
}

/** One date, plump and creased. */
export const datePiece = (g: Geo, p: V3, s: number, tone = 0) => g.finish(0.4, 0, () => g.blob(p, [0.075 * s, 0.115 * s, 0.075 * s], (_x, _y, _z, nx, ny) => ramp(C(0x9a4f26), 0.48 + ny * 0.24 + nx * 0.12 + tone), { detail: 1, flat: true }))
function dates(g: Geo) {
  const stalk = C(0xe0913a)
  horned(g, [[0.06, 0.98, -0.05], [-0.02, 0.8, 0], [0, 0.62, 0]], 0.04, 0.03, () => stalk, 5, 5)
  const r = mulberry(6)
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996
    const q = Math.sqrt((i + 0.5) / 17)
    const [x, z] = [cos(a) * q * 0.3, sin(a) * q * 0.24]
    const y = 0.5 - q * 0.16 - r() * 0.3
    g.loft([{ p: [0, 0.68, 0], r: 0.011 }, { p: [x * 0.8, y + 0.2, z * 0.8], r: 0.011 }, { p: [x, y + 0.08, z], r: 0.009 }], 4, stalk, { along: true, flat: true })
    datePiece(g, [x, y, z], 1.05, (r() - 0.5) * 0.14)
  }
}

export const snowberryPiece = (g: Geo, p: V3, s: number) => g.finish(0.35, 0.3, () => {
  for (const [x, y, z, r] of [[0, 0, 0, 1], [0.1, 0.02, 0.05, 0.86], [-0.08, 0.05, 0.06, 0.9], [0.02, 0.11, 0, 0.82]]) g.blob([p[0] + x * s, p[1] + y * s, p[2] + z * s], 0.072 * s * r, lit(C(0x7fb6ff), 0.24), { detail: 1, flat: true })
})

// ------------------------------------------------------------------ from the island in the mist

/** What was at the middle of a stump that walked: roots wound round something that has not gone out. */
function heartKnot(g: Geo) {
  const [dark, red] = [C(0x5c2740), C(0xd2563e)]
  g.finish(0.1, 0.75, () => g.blob([0, 0.42, 0], [0.2, 0.3, 0.2], (_x, y, _z, nx, ny) => ramp(mix(C(0xf03a14), C(0xffa838), y * 1.1), 0.44 + ny * 0.24 + nx * 0.14), { detail: 1, flat: true }))
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU
    const at = (t: number, r: number, y: number): V3 => [sin(a + t) * r, y, cos(a + t) * r]
    const p = curve([at(-0.5, 0.38, -0.02), at(0, 0.27, 0.13), at(0.7, 0.265, 0.4), at(1.35, 0.2, 0.68), at(2, 0.05, 0.9)], 10)
    g.loft(p.map((q, i) => ({ p: q, r: 0.092 * (1 - (i / 10) * 0.7) })), 6, (_x, y, _z, nx, ny, nz) => ramp(mix(dark, red, 0.2 + y * 0.7), 0.44 + ny * 0.24 + nx * 0.14 + nz * 0.08), { along: true, flat: true })
  }
  // It is putting out leaves again.
  for (const [a, L] of [[0.9, 0.36], [2.9, 0.3], [4.8, 0.24]]) broadLeaf(g, [0, 0.86, 0], a, L, 0.1, 0.16, 0.06, C(0x3a4ab4), C(0x7fd0ff))
}

/** Mist that has set, in blades. */
function moonGlass(g: Geo) {
  const r = mulberry(12)
  const white = C(0xffffff)
  g.finish(0.4, 0.5, () => {
    for (const [x, z, rx, rz, L, q, c] of [[0, 0, 0.05, -0.1, 1, 0.16, 0xa08ff0], [0.2, 0.06, 0.16, -0.5, 0.62, 0.105, 0x8c9cf6], [-0.2, 0.05, 0.14, 0.46, 0.72, 0.115, 0xb890ee], [0.06, 0.2, 0.55, -0.16, 0.46, 0.095, 0x9a9cf8], [-0.1, -0.16, -0.4, 0.2, 0.56, 0.09, 0xa890f0]]) g.move(x, 0.06, z, () => shard(g, L, q, C(c), white, r), 0, rx, rz)
  })
  g.finish(0, 1.1, () => { for (const [x, z, L] of [[0.13, 0.24, 0.2], [-0.14, 0.25, 0.16], [0.28, 0.17, 0.15], [-0.3, 0.13, 0.17]]) g.move(x, 0.08, z, () => shard(g, L, 0.045, C(0x7f8cff), C(0xe0f2ff), r), 0, 0.5, -x * 1.6) })
  lump(g, [0, 0.02, 0.05], 0.24, C(0x5a54b4), 5, 0.42, 14)
}

/** A horn that held up the sun. */
function sunAntler(g: Geo) {
  const gold = (_x: number, y: number, _z: number, nx: number, ny: number, nz: number) => ramp(mix(C(0xbd7626), C(0xfff2c0), Math.min(1, y * 0.88)), 0.46 + ny * 0.2 + nx * 0.14 + nz * 0.1)
  const tine = (pts: V3[], r: number) => {
    const p = curve(pts, 11)
    g.loft(p.map((q, i) => ({ p: q, r: r * (1 - (i / 11) ** 1.4 * 0.86) })), 7, gold, { along: true, flat: true })
  }
  g.finish(0.5, 0.28, () => {
    tine([[-0.3, 0, 0], [-0.3, 0.28, 0.02], [-0.1, 0.58, 0], [0.26, 0.76, -0.02], [0.44, 1.1, 0]], 0.09)
    tine([[-0.3, 0.2, 0], [-0.48, 0.4, 0.03], [-0.47, 0.68, 0.04]], 0.056)
    tine([[-0.2, 0.44, 0], [-0.3, 0.74, -0.02], [-0.2, 1.06, -0.02]], 0.056)
    tine([[0.04, 0.65, 0], [-0.02, 0.92, 0.02], [0.1, 1.22, 0.02]], 0.052)
  })
  smallSun(g, [0.2, 0.36, 0.05], 0.2)
}

/** Three stones in their yellow skin. */
export const nutPiece = (g: Geo, p: V3, s: number) => g.finish(0.35, 0, () => {
  for (const [x, y, z, r] of [[0, 0.02, 0, 1], [0.13, -0.02, 0.05, 0.86], [-0.11, -0.01, 0.07, 0.9]]) g.blob([p[0] + x * s, p[1] + y * s, p[2] + z * s], [0.084 * s * r, 0.1 * s * r, 0.084 * s * r], (_x, _y, _z, nx, ny) => ramp(C(r === 1 ? 0xf2bc40 : 0xf6cf6a), 0.46 + ny * 0.26 + nx * 0.14), { detail: 1, flat: true })
})
/** The leaf of the yellow trees: a fan with a cut in the middle. */
function fanLeaf(g: Geo, p: V3, a: number, s: number, tip: number, c: THREE.Color) {
  const n = 8
  const at = (i: number): V3 => {
    const b = a + lerp(-0.86, 0.86, i / n)
    const r = s * (i === n / 2 ? 0.62 : 1 - Math.abs(i - n / 2) * 0.02 + (i % 2) * 0.06)
    return [p[0] + sin(b) * r, p[1] + cos(b) * r, p[2] + tip * r + (i % 2) * 0.03]
  }
  for (let i = 0; i < n; i++) g.leaf([p, at(i), at(i + 1)], [i % 2 ? 0.3 : -0.3, 0.4, 0.85], ramp(c, i % 2 ? 0.76 : 0.34))
  g.loft([{ p: [p[0], p[1], p[2]], r: 0.014 }, { p: [p[0] - sin(a) * s * 0.7, p[1] - cos(a) * s * 0.55, p[2]], r: 0.016 }], 4, C(0xc99a2c), { along: true, flat: true })
}
function nuts(g: Geo) {
  fanLeaf(g, [0.06, 0.4, -0.12], 0.56, 0.6, 0.1, C(0xf6cc3e))
  fanLeaf(g, [-0.12, 0.36, -0.2], -0.74, 0.5, 0.05, C(0xb9c04a))
  nutPiece(g, [0, 0.24, 0.06], 2.3)
}

/** The flower that opens at night, with its light in it. */
function moonBloom(g: Geo) {
  for (let i = 0; i < 4; i++) broadLeaf(g, [0, 0.03, 0], 0.5 + i * 1.6, 0.4, 0.1, 0.16, 0.08, C(0x1f5a78), C(0x62c4c8))
  for (const [x, z, y, s] of [[0, 0, 0.66, 1.2], [0.23, 0.08, 0.45, 0.92], [-0.21, 0.1, 0.4, 0.86]]) {
    g.loft(curve([[x * 0.2, 0, z * 0.2], [x * 0.7, y * 0.5, z * 0.7], [x, y, z]], 3).map((p) => ({ p, r: 0.017 })), 4, C(0x3a7c94), { along: true, flat: true })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + x
      const q = (r: number, w: number, up: number): V3 => [x + (sin(a) * r - cos(a) * w) * 0.18 * s, y + up * s, z + (cos(a) * r + sin(a) * w) * 0.18 * s]
      g.finish(0.1, 0.42, () => {
        g.face([q(0, 0, 0), q(0.6, 0.36, 0.06), q(1.1, 0, 0.055)], C(0xf0f4ff), [x, y - 1, z])
        g.face([q(0, 0, 0), q(0.6, -0.36, 0.06), q(1.1, 0, 0.055)], C(0x9fb0ff), [x, y - 1, z])
      })
    }
    g.finish(0, 1.3, () => g.blob([x, y + 0.035 * s, z], [0.05 * s, 0.045 * s, 0.05 * s], C(0xffe9a8), { detail: 0, flat: true }))
  }
}

function treasure(g: Geo) {
  const c = C(0xe9cf98)
  // A sheet that has been rolled for years: both ends still curl.
  const at = (u: number, v: number): V3 => {
    const x = (u - 0.5) * 1.1
    const e = Math.abs(u - 0.5) * 2
    return [x * (1 - max(0, e - 0.82) * 0.5), 0.03 + max(0, e - 0.66) ** 1.6 * 1.05 + sin(v * 5 + u * 4) * 0.008, (v - 0.5) * 0.8 + sin(u * 9) * 0.012]
  }
  g.plate(at, [0, -1, 0], { nu: 14, nv: 6, main: brushed(c, { k: 0.18, at: 0.56 }), rim: brushed(mix(c, C(0x9a6236), 0.5), { k: 0.2 }), ru: 0.028, rv: 0.05, sides: [true, true, true, true], lift: 0.003, thick: 0.012 })
  const ink = C(0x7a4632)
  const line = (pts: [number, number][], w: number, col: THREE.Color) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [[a, b], [d, e]] = [pts[i], pts[i + 1]]
      const l = Math.hypot(d - a, e - b) || 1
      const [nx, nz] = [(-(e - b) / l) * w, ((d - a) / l) * w]
      g.face([[a - nx, 0.052, b - nz], [a + nx, 0.052, b + nz], [d + nx, 0.052, e + nz], [d - nx, 0.052, e - nz]], col, [0, -9, 0])
    }
  }
  const coast = Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = (i / 12) * TAU
    const r = 0.2 + sin(a * 3) * 0.035 + cos(a * 5) * 0.02
    return [-0.05 + cos(a) * r * 1.35, sin(a) * r]
  })
  line(coast, 0.009, ink)
  for (const i of [0, 1, 2, 3]) line([[0.3 - i * 0.075, 0.27 - i * 0.055], [0.26 - i * 0.075, 0.24 - i * 0.055]], 0.009, ink)
  line([[-0.09, -0.09], [0.06, 0.07]], 0.022, RED)
  line([[0.06, -0.09], [-0.09, 0.07]], 0.022, RED)
}

/** The burning pot people throw. */
export function firepot(): Geo {
  const g = new Geo()
  const clay = C(0x9c4f34)
  const ring = (r: number, y: number) => ringY(10, r, y)
  g.grid([ring(0.09, -0.17), ring(0.17, -0.1), ring(0.2, 0.02), ring(0.16, 0.12), ring(0.09, 0.17), ring(0.11, 0.21)], brushed(clay, { from: -0.17, to: 0.21, k: 0.3 }), { loop: true, cap: [true, true] })
  g.grid([ring(0.185, 0.045), ring(0.205, 0.05), ring(0.2, 0.085), ring(0.18, 0.09)], C(0xf0c26a), { loop: true })
  // The rag that burns.
  g.hull([[-0.06, 0.18, -0.05], [0.06, 0.18, -0.05], [0, 0.18, 0.07], [-0.03, 0.31, 0], [0.05, 0.28, 0.02], [0.01, 0.35, -0.02]], C(0xf3dfb4))
  return g
}
function pot(g: Geo) {
  const clay = C(0xa8573a)
  const ring = (r: number, y: number) => ringY(12, r, y)
  g.grid([ring(0.17, 0), ring(0.31, 0.12), ring(0.37, 0.33), ring(0.3, 0.52), ring(0.17, 0.62), ring(0.2, 0.69), ring(0.15, 0.69)], brushed(clay, { from: 0, to: 0.69, k: 0.3 }), { loop: true, cap: [true, true] })
  g.grid([ring(0.352, 0.37), ring(0.382, 0.375), ring(0.374, 0.44), ring(0.342, 0.445)], lit(C(0xf0c26a), 0.14), { loop: true })
  g.loft(curve([[0.02, 0.68, 0], [0.06, 0.78, 0.02], [0.16, 0.84, 0.03]], 4).map((p) => ({ p, r: 0.04 })), 6, lit(CREAM), { along: true, flat: true })
  g.finish(0, 1.15, () => {
    for (const [x, y, z, s, c] of [[0.19, 0.93, 0.03, 0.13, 0xff8a2c], [0.17, 0.93, 0.07, 0.085, 0xffd860]]) g.hull([[x - s, y, z], [x + s, y, z], [x, y - s * 0.8, z], [x, y, z + s * 0.7], [x, y, z - s * 0.7], [x + s * 0.3, y + s * 2.1, z], [x - s * 0.5, y + s, z]], (_x, _y, _z, nx, ny) => ramp(C(c), 0.6 + ny * 0.14 + nx * 0.14))
  })
}

/** Draws one of them, and says whether it knew how. */
export function ware(g: Geo, id: ItemId, parts?: ItemId[]): boolean {
  switch (id) {
    case 'lock': padlock(g, parts?.[0]); break
    case 'wire': wires(g); break
    case 'sandstone': slabs(g); break
    case 'sulfur': brimstone(g); break
    case 'sting': stinger(g); break
    case 'wormTooth': tooth(g); break
    case 'ice': iceBlocks(g); break
    case 'ivory': tusks(g); break
    case 'frostHeart': frozenHeart(g); break
    case 'sharkTooth': sharkTeeth(g); break
    case 'coral': coralTwig(g); break
    case 'ambergris': whaleGift(g); break
    case 'hideScorp': scales(g); break
    case 'feather': feathers(g); break
    case 'crab': crab(g); break
    case 'cactus': cactusPiece(g, [0, 0, 0], 1.1); break
    case 'date': dates(g); break
    case 'snowberry':
      snowberryPiece(g, [0, 0.14, 0], 2.4)
      for (const k of [-1, 1]) {
        g.face([[0.03, 0.42, 0], [k * 0.14 + 0.03, 0.52, 0.02], [k * 0.3 + 0.03, 0.44, 0.08]], ramp(C(0xb8cbe2), 0.72), [0, -1, 0])
        g.face([[0.03, 0.42, 0], [k * 0.16 + 0.03, 0.42, 0.14], [k * 0.3 + 0.03, 0.44, 0.08]], ramp(C(0x7fa3a4), 0.46), [0, -1, 0])
      }
      break
    case 'heartwood': heartKnot(g); break
    case 'moonstone': moonGlass(g); break
    case 'sunhorn': sunAntler(g); break
    case 'nut': nuts(g); break
    case 'flowerMoon': moonBloom(g); break
    case 'glowcap': {
      const r = mulberry(5)
      cap(g, 0.08, 0, 1, r, { wide: 0.52, lean: 0.05 })
      cap(g, -0.36, 0.12, 0.56, r, { wide: 0.5, lean: 0.12 })
      cap(g, 0.36, 0.26, 0.36, r, { wide: 0.5, lean: 0.1 })
      break
    }
    case 'chart': treasure(g); break
    case 'firepot': pot(g); break
    default: return false
  }
  return true
}
