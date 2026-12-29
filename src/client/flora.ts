// Models of everything that grows, lies about or drifts ashore.
// Big leaves in separate clumps, bark in flat planes, stone in large bevelled faces.

import * as THREE from 'three'
import { mulberry, noise2, type Rng } from '../sim/rng.ts'
import type { NodeKind } from '../sim/data.ts'
import type { LandId } from '../sim/land.ts'
import { MISTY, mistOf } from './glades.ts'
import { snowed, wildOf } from './wilds.ts'
import { C, Geo, brushed, curve, lum, mix, ramp, type V3 } from './geo.ts'

export interface Green {
  lit: THREE.Color
  top: THREE.Color
  mid: THREE.Color
  low: THREE.Color
}
export const green = (lit: number, top: number, mid: number, low: number): Green => ({ lit: C(lit), top: C(top), mid: C(mid), low: C(low) })
const OAK = [green(0xb3bf55, 0x7b913c, 0x4c6833, 0x2a3a30), green(0xa3b551, 0x6b873c, 0x435f35, 0x263631), green(0xc4bf55, 0x90963d, 0x5b6a33, 0x303d2f)]
const BIRCH = [green(0xffd064, 0xe6a53a, 0xb7702c, 0x6a402c), green(0xffdc78, 0xedb846, 0xbf842f, 0x744b2c), green(0xf8ae54, 0xd97f35, 0x9f5230, 0x5b352f)]
const PINE = [green(0x9cb06c, 0x5f8154, 0x3b594a, 0x213139), green(0x90a868, 0x557a52, 0x355249, 0x1f2d39), green(0xaab270, 0x6d885c, 0x455f4e, 0x26363b)]
const FROSTED = [green(0x9fc0bc, 0x4f7a7e, 0x35566a, 0x232c4a), green(0x93b6b8, 0x476f7a, 0x304e66, 0x212946), green(0xa9c6bc, 0x598280, 0x3b5c6a, 0x26304c)]
const BARK = { oak: C(0x6b4a3c), birch: C(0xe6d8c8), pine: C(0x6e4438), palm: C(0xc0886e) }

const span = (r: Rng, a: number, b: number) => a + (b - a) * r()
const nrm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/**
 * One clump of big folded leaves round a dark core. They lie like shingles, tips hanging over
 * the ones below, and catch the light on one half.
 */
export function clump(g: Geo, p: V3, r: V3, pal: Green, count: number, size: number, rng: Rng, o: { core?: number; from?: number; wide?: number; lobed?: boolean } = {}) {
  const core = o.core ?? 0.78
  if (core > 0) g.blob([p[0], p[1] - r[1] * 0.06, p[2]], [r[0] * core, r[1] * core * 0.92, r[2] * core], (_x, y) => mix(pal.low, pal.mid, (y - p[1]) / r[1] * 0.6 + 0.25), { detail: o.lobed ? 0 : 1, round: true })
  const wide = o.wide ?? (o.lobed ? 0.5 : 0.36)
  const end = o.from ?? 1.62
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count
    const y = 1 - t * end
    const s = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996 + rng() * 0.55
    const n: V3 = [Math.cos(a) * s, y, Math.sin(a) * s]
    const k = span(rng, 0.8, 1)
    const q: V3 = [p[0] + n[0] * r[0] * k, p[1] + n[1] * r[1] * k, p[2] + n[2] * r[2] * k]
    // Which way it hangs: outward and down, flatter on top.
    const b = a + (rng() - 0.5) * 1.1
    const down = nrm([Math.cos(b) * (0.42 + y * 0.55), -0.5 + y * 0.34 + (rng() - 0.5) * 0.3, Math.sin(b) * (0.42 + y * 0.55)])
    const L = size * span(rng, 0.78, 1.25)
    const side = nrm([n[1] * down[2] - n[2] * down[1] || 0.01, n[2] * down[0] - n[0] * down[2], n[0] * down[1] - n[1] * down[0]])
    const W = L * wide * span(rng, 0.85, 1.15)
    const at = (u: number, w: number, h: number): V3 => [q[0] + down[0] * u * L + side[0] * w * W + n[0] * h, q[1] + down[1] * u * L + side[1] * w * W + n[1] * h + h * 0.4, q[2] + down[2] * u * L + side[2] * w * W + n[2] * h]
    const h = n[1] * 0.72 + rng() * 0.45
    const c = h > 0.66 ? mix(pal.top, pal.lit, (h - 0.66) * 2.3) : h > 0 ? mix(pal.mid, pal.top, h / 0.66) : mix(pal.mid, pal.low, -h * 1.1)
    const root = at(-0.42, 0, 0)
    const tip = at(0.62, 0, 0)
    const lift = (w: number): V3 => nrm([n[0] * 0.75 + side[0] * w, n[1] * 0.75 + side[1] * w + 0.42, n[2] * 0.75 + side[2] * w])
    // Folded along the middle: one half catches the light, the other keeps its shade.
    const rib = at(0.02, 0, L * 0.13)
    if (o.lobed) {
      // Three points, like a hand held open.
      for (const w of [1, -1]) {
        const tone = ramp(c, w > 0 ? 0.55 : 0.37)
        const notch = at(0.16, 0.36 * w, L * 0.05)
        g.leaf([root, at(-0.24, 0.62 * w, 0), at(0.1, w, -L * 0.03), notch], lift(0.42 * w), tone)
        g.leaf([root, notch, tip, rib], lift(0.36 * w), ramp(tone, 0.54))
      }
      continue
    }
    g.leaf([root, at(-0.02, 1, 0), tip, rib], lift(0.4), ramp(c, 0.55))
    g.leaf([root, rib, tip, at(-0.02, -1, 0)], lift(-0.4), ramp(c, 0.36))
  }
}

/** A limb in flat planes, thinner towards its end. */
export function limb(g: Geo, pts: V3[], r0: number, r1: number, c: THREE.Color, seg = 6, n = Math.max(3, pts.length)) {
  const p = curve(pts, n)
  const rows = p.map((q, i): V3[] => {
    const t = i / n
    const a = p[Math.max(0, i - 1)]
    const b = p[Math.min(n, i + 1)]
    const d = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    let u: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : nrm([d[2], 0, -d[0]])
    const v = nrm([d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]])
    u = nrm([v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]])
    const r = r0 + (r1 - r0) * t
    return Array.from({ length: seg }, (_, k) => {
      const w = (k / seg) * 6.283 + i * 0.12
      const e = r * (k % 2 ? 1.08 : 0.9)
      return [q[0] + (u[0] * Math.cos(w) + v[0] * Math.sin(w)) * e, q[1] + (u[1] * Math.cos(w) + v[1] * Math.sin(w)) * e, q[2] + (u[2] * Math.cos(w) + v[2] * Math.sin(w)) * e] as V3
    })
  })
  g.grid(rows, (i: number, k: number) => brushed(c, { k: 0.2, at: 0.42 + Math.min(0.12, i * 0.03) + (k % 2) * 0.05 }), { loop: true, cells: true, cap: [false, true] })
}
/** Toes of a trunk, gripping the ground. */
export function roots(g: Geo, r: number, n: number, c: THREE.Color, rng: Rng) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.6
    const L = r * span(rng, 2, 2.8)
    const [x, z] = [Math.cos(a), Math.sin(a)]
    const w = r * span(rng, 0.42, 0.56)
    const top: V3 = [x * r * 0.62, r * 2.1, z * r * 0.62]
    const mid: V3 = [x * r * 1.25, r * 0.62, z * r * 1.25]
    const tip: V3 = [x * L, -0.08, z * L]
    const [sx, sz] = [-z * w, x * w]
    g.hull([top, [mid[0], mid[1], mid[2]], tip, [x * r * 0.5 + sx, -0.1, z * r * 0.5 + sz], [x * r * 0.5 - sx, -0.1, z * r * 0.5 - sz], [mid[0] + sx, -0.05, mid[2] + sz], [mid[0] - sx, -0.05, mid[2] - sz], [x * r * 0.45 + sx * 0.7, r * 1.3, z * r * 0.45 + sz * 0.7], [x * r * 0.45 - sx * 0.7, r * 1.3, z * r * 0.45 - sz * 0.7]], brushed(c, { k: 0.24, at: 0.4 }))
  }
}

function oak(v: number): Geo {
  const rng = mulberry(100 + v)
  const g = new Geo()
  const c = BARK.oak
  const lx = (rng() - 0.5) * 0.5
  const lz = (rng() - 0.5) * 0.5
  limb(g, [[0, -0.1, 0], [lx * 0.2, 0.7, lz * 0.3], [lx * 0.8, 1.35, lz * 0.5], [lx, 2.05, lz]], 0.42, 0.27, c, 7, 4)
  roots(g, 0.34, 6, c, rng)
  const pal = OAK[v % 3]
  const crown: [V3, V3, number][] = [[[lx * 1.3, 3.85, lz * 1.3], [0.98, 0.62, 0.98], 36]]
  const n = 5
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.55 + v
    const d = span(rng, 1.22, 1.62)
    const y = span(rng, 2.45, 3.2)
    const s = span(rng, 0.82, 1.06)
    const p: V3 = [lx + Math.cos(a) * d, y, lz + Math.sin(a) * d]
    crown.push([p, [s, s * 0.6, s], 32])
    limb(g, [[lx * 0.7, 1.25 + (i % 3) * 0.2, lz * 0.6], [lx + Math.cos(a) * d * 0.5, 1.95 + (i % 2) * 0.2, lz + Math.sin(a) * d * 0.5], [p[0] * 0.98, y - 0.1, p[2] * 0.98]], 0.17, 0.07, c, 5, 3)
  }
  limb(g, [[lx, 1.9, lz], [lx * 1.1, 2.7, lz * 1.2], [lx * 1.3, 3.6, lz * 1.3]], 0.2, 0.07, c, 5, 3)
  g.bend = (_x, y) => Math.max(0, y - 1.2) * 0.03 + 0.012
  for (const [p, r, k] of crown) clump(g, p, r, pal, k, 0.68, rng, { lobed: true, core: 0.7 })
  g.bend = () => 0
  return g
}

function birch(v: number): Geo {
  const rng = mulberry(200 + v)
  const g = new Geo()
  const white = BARK.birch
  const lean = (rng() - 0.5) * 0.9
  const lz = (rng() - 0.5) * 0.6
  const spine: V3[] = [[0, -0.1, 0], [lean * 0.1, 1.1, lz * 0.1], [lean * 0.65, 2.5, lz * 0.5], [lean, 3.9, lz]]
  const pts = curve(spine, 8)
  limb(g, spine, 0.21, 0.07, white, 6, 6)
  roots(g, 0.17, 4, mix(white, C(0x7d6a62), 0.45), rng)
  // Dark scars across the pale bark.
  for (let i = 0; i < 12; i++) {
    const k = 1 + Math.floor(rng() * 5)
    const f = rng()
    const p = pts[k].map((q, j) => q + (pts[k + 1][j] - q) * f) as V3
    const a = rng() * 6.28
    const r = 0.21 - ((k + f) / 8) * 0.14 + 0.014
    const w = span(rng, 0.3, 0.62)
    const hh = span(rng, 0.024, 0.055)
    const q = (da: number, dy: number): V3 => [p[0] + Math.cos(a + da) * r, p[1] + dy, p[2] + Math.sin(a + da) * r]
    g.leaf([q(-w, 0), q(0, hh), q(w, 0), q(0, -hh)], [Math.cos(a), 0, Math.sin(a)], C(0x3c2e34))
  }
  const crown: [V3, V3, number][] = [
    [[lean * 1.02, 4.25, lz], [0.66, 0.6, 0.66], 40],
    [[lean * 0.7 + 0.68, 3.45, lz * 0.6 + 0.22], [0.7, 0.46, 0.68], 36],
    [[lean * 0.6 - 0.66, 3.15, lz * 0.6 - 0.2], [0.72, 0.46, 0.68], 36],
    [[lean * 0.5 + 0.12, 2.75, lz * 0.5 + 0.72], [0.62, 0.4, 0.6], 30],
    [[lean * 0.6 - 0.12, 3.75, lz * 0.5 - 0.68], [0.62, 0.42, 0.6], 30],
  ]
  for (const [p] of crown.slice(1)) limb(g, [pts[4], [(pts[5][0] + p[0]) / 2, p[1] - 0.12, (pts[5][2] + p[2]) / 2], p], 0.07, 0.03, white, 4, 2)
  g.bend = (_x, y) => Math.max(0, y - 0.8) * 0.042
  for (const [p, r, k] of crown) clump(g, p, r, BIRCH[v % 3], k, 0.42, rng, { wide: 0.4 })
  g.bend = () => 0
  return g
}

/** `snow` lies on its branches, if there is any. */
export function pine(v: number, snow: THREE.Color | null = null): Geo {
  const rng = mulberry(300 + v)
  const g = new Geo()
  const c = snow ? C(0x5a4458) : BARK.pine
  const pal = snow ? FROSTED[v % 3] : PINE[v % 3]
  const H = 5.4 + v * 0.4
  limb(g, [[0, -0.1, 0], [0, 1.4, 0], [0, 3, 0], [0, H - 0.6, 0]], 0.33, 0.06, c, 6, 4)
  roots(g, 0.25, 5, c, rng)
  g.bend = (_x, y) => Math.max(0, y - 1) * 0.022
  const tiers = 5
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1)
    const y = 1.35 + f * (H - 2.25)
    const R = (1 - f) * 1.5 + 0.42
    const drop = 0.62 - f * 0.14
    const n = 8 - Math.floor(f * 2.4)
    const off = rng() * 6
    // Dark skirt inside, so that no light shows through.
    g.loft([{ p: [0, y - drop * 0.3, 0], r: R * 0.72, c: pal.low }, { p: [0, y + 0.7, 0], r: 0.08, c: lum(pal.low, 0.9) }], 8, pal.low, { close: false })
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.2
      const r = R * span(rng, 0.88, 1.16)
      const w = (R * 3.7) / n
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const at = (d: number, s: number, h: number): V3 => [ca * d - sa * s, h, sa * d + ca * s]
      const root = at(0.04, 0, y + 0.78)
      const ridge = at(r * 0.56, 0, y + 0.24)
      const tip = at(r, 0, y - drop * span(rng, 0.8, 1.1))
      // Two points on each side: a jagged edge.
      const lit = 0.25 + f * 0.45 + rng() * 0.3
      const base = mix(pal.mid, pal.top, lit)
      const nl = (s: number, u: number): V3 => nrm([ca * 0.5 - sa * 0.75 * s, u, sa * 0.5 + ca * 0.75 * s])
      for (const s of [1, -1]) {
        const e0 = at(r * 0.46, w * 0.5 * s, y + 0.02)
        const e1 = at(r * 0.7, w * 0.62 * s, y - drop * 0.56)
        const e2 = at(r * 0.76, w * 0.32 * s, y - drop * 0.34)
        const tone = s > 0 ? base : ramp(base, 0.36)
        g.leaf([root, e0, ridge], nl(s, 0.75), snow ? mix(tone, snow, 0.82) : mix(pal.mid, tone, 0.55))
        g.leaf([ridge, e0, e1, e2], nl(s, 0.65), tone)
        g.leaf([ridge, e2, tip], nl(s, 0.7), ramp(tone, 0.56))
        // Snow rests on the shoulders and hangs over them.
        if (snow && (i + t) % 4 !== 3) {
          const k = 0.7 + rng() * 0.35
          const lift = (p: V3): V3 => [p[0], p[1] + 0.07, p[2]]
          g.leaf([lift(at(r * 0.3, 0, y + 0.5)), lift(at(r * 0.44, w * 0.4 * s * k, y + 0.1)), lift(at(r * 0.68, w * 0.36 * s * k, y - drop * 0.36)), lift(at(r * (0.72 + k * 0.16), 0, y - drop * 0.42)), lift(ridge)], nl(s * 0.6, 0.95), s > 0 ? snow : mix(snow, C(0x8f94dc), 0.42))
        }
      }
      if (snow) continue
      // Light along the ridge.
      g.leaf([at(r * 0.4, 0.03, y + 0.42), at(r * 0.62, w * 0.14, y + 0.17), at(r * 1.01, 0, y - drop * 0.84), at(r * 0.62, -w * 0.14, y + 0.17), at(r * 0.4, -0.03, y + 0.42)], nrm([ca * 0.5, 0.9, sa * 0.5]), mix(pal.top, pal.lit, 0.12 + rng() * 0.36))
    }
  }
  g.loft([{ p: [0, H - 0.8, 0], r: 0.24, c: snow ? mix(pal.top, snow, 0.7) : pal.top }, { p: [0, H + 0.2, 0], r: 0.012, c: snow ?? pal.lit }], 5, pal.top, { flat: true })
  g.bend = () => 0
  return g
}

/** A broad frond with a torn edge, folded along its rib. */
export function frond(g: Geo, root: V3, a: number, L: number, lift: number, drop: number, W: number, c0: THREE.Color, c1: THREE.Color, rng: Rng, S = 9) {
  const [ca, sa] = [Math.cos(a), Math.sin(a)]
  const rib = (t: number): V3 => [root[0] + ca * L * t, root[1] + lift * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) - t * t * t * drop, root[2] + sa * L * t]
  for (let k = 0; k < S; k++) {
    const t0 = k / S
    const t1 = (k + 1) / S
    const [p0, p1] = [rib(t0), rib(t1)]
    const w0 = W * Math.sin(Math.PI * Math.min(1, t0 * 0.8 + 0.12)) * (k ? 1 : 0.35)
    const tone = mix(c0, c1, t0 * 0.75 + rng() * 0.2)
    for (const s of [1, -1]) {
      const reach = span(rng, 0.92, 1.12)
      const inner: V3 = [p0[0] + ca * L * 0.03 - sa * w0 * 0.42 * s, p0[1] - w0 * 0.2, p0[2] + sa * L * 0.03 + ca * w0 * 0.42 * s]
      const tooth: V3 = [p1[0] + ca * L * 0.07 - sa * w0 * reach * s, p1[1] - w0 * 0.55 * reach, p1[2] + sa * L * 0.07 + ca * w0 * reach * s]
      const back: V3 = [p1[0] - sa * w0 * 0.4 * s, p1[1] - w0 * 0.2, p1[2] + ca * w0 * 0.4 * s]
      const nn = nrm([ca * 0.2 - sa * 0.5 * s, 0.85, sa * 0.2 + ca * 0.5 * s])
      const q = s > 0 ? ramp(tone, 0.56) : ramp(tone, 0.34)
      g.leaf([p0, inner, back, p1], nn, q)
      g.leaf([inner, tooth, back], nn, k > 2 ? mix(q, c1, 0.4) : q)
    }
  }
}

function palm(v: number): Geo {
  const rng = mulberry(400 + v)
  const g = new Geo()
  const c = BARK.palm
  const lean = span(rng, 0.8, 1.4) * (v % 2 ? 1 : -1)
  const lz = span(rng, -0.5, 0.5)
  const n = 11
  const pts = curve([[0, -0.1, 0], [lean * 0.12, 1.2, lz * 0.2], [lean * 0.55, 2.6, lz * 0.7], [lean, 3.8, lz]], n)
  // Rings stacked like cups, each a little wider at its top.
  for (let i = 0; i < n; i++) {
    const r = 0.27 * (1 - i * 0.052) * (i === 0 ? 1.35 : 1)
    const [a, b] = [pts[i], pts[i + 1]]
    const ring = (p: V3, q: number): V3[] => Array.from({ length: 6 }, (_, k) => [p[0] + Math.cos((k / 6) * 6.283 + i * 0.5) * q, p[1], p[2] + Math.sin((k / 6) * 6.283 + i * 0.5) * q] as V3)
    g.grid([ring(a, r * 0.86), ring([b[0], b[1] + 0.03, b[2]], r * 1.08)], brushed(i % 3 === 1 ? ramp(c, 0.42) : c, { k: 0.2, at: 0.5 }), { loop: true, cap: [false, true] })
  }
  const [tx, ty, tz] = pts[n]
  for (let i = 0; i < 3; i++) g.blob([tx + Math.cos(i * 2.1 + v) * 0.2, ty - 0.14, tz + Math.sin(i * 2.1 + v) * 0.2], 0.15, (_x, y) => ramp(C(0x7a4632), 0.5 + (y - ty + 0.14) * 2), { detail: 1 })
  g.bend = (x, _y, z) => 0.05 + Math.hypot(x - tx, z - tz) * 0.075
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.4
    frond(g, [tx, ty + 0.05, tz], a, span(rng, 1.85, 2.3), span(rng, 0.4, 0.85), 1.4, 0.72, C(0x5f7f3c), C(0xb9ac4c), rng)
  }
  for (let i = 0; i < 4; i++) frond(g, [tx, ty + 0.12, tz], i * 1.6 + 0.4, span(rng, 1, 1.3), span(rng, 0.7, 0.95), 0.5, 0.5, C(0x7a9444), C(0xd2c05c), rng, 6)
  g.bend = () => 0
  return g
}

export function stump(kind: NodeKind, v: number): Geo {
  const g = new Geo()
  const rng = mulberry(500 + v)
  const [c, r, cut] = kind === 'moonTree' ? [C(0xc9c0ee), 0.23, C(0xb4d0ff)] : kind === 'duskTree' ? [C(0x5e3242), 0.36, C(0xff7a5a)] : kind === 'ginkgo' ? [C(0xb09cc4), 0.19, C(0xffe08a)] : kind === 'cactus' ? [C(0x5c7f4e), 0.24, C(0xcfe09a)] : kind === 'snowpine' ? [C(0x5a4458), 0.29, C(0xd0a08c)] : kind === 'datepalm' ? [C(0xa8644a), 0.36, C(0xe6b07c)] : kind === 'oak' ? [BARK.oak, 0.38, C(0xdca46c)] : kind === 'birch' ? [BARK.birch, 0.2, C(0xf2d0a0)] : kind === 'pine' ? [BARK.pine, 0.27, C(0xdd9464)] : [BARK.palm, 0.25, C(0xe6bc8c)]
  limb(g, [[0, -0.1, 0], [0, 0.18, 0], [0.01, 0.4, 0]], r * 1.15, r * 0.95, c, 7, 2)
  if (kind !== 'palm' && kind !== 'cactus' && kind !== 'datepalm') roots(g, r, 5, c, rng)
  for (const [k, q] of [[0.9, 0.55], [0.62, 0.42], [0.36, 0.6]] as const) g.loft([{ p: [0, 0.39 + (1 - k) * 0.012, 0], r: r * k }, { p: [0, 0.408 + (1 - k) * 0.022, 0], r: r * k }], 7, ramp(cut, q), { flat: true })
  // A splinter left by the fall.
  g.hull([[r * 0.35, 0.38, -0.06], [r * 0.8, 0.36, -0.05], [r * 0.7, 0.36, 0.1], [r * 0.4, 0.38, 0.08], [r * 0.66, 0.66, 0.02], [r * 0.5, 0.56, 0.05]], brushed(cut, { k: 0.3, at: 0.45 }))
  return g
}

/** Points of a rough stone. */
export function stonePoints(rng: Rng, r: V3, n = 16, cut = 0.72): V3[] {
  const out: V3[] = []
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2
    const s = Math.sqrt(1 - y * y)
    const a = i * 2.39996 + rng() * 0.8
    const k = span(rng, 0.82, 1.08)
    const q = [Math.cos(a) * s, y, Math.sin(a) * s].map((c) => Math.sign(c) * Math.min(Math.abs(c) * k, cut + rng() * 0.16)) as V3
    out.push([q[0] * r[0], q[1] * r[1], q[2] * r[2]])
  }
  return out
}
/** Stone paint: a warm light top, a mauve side, a deep violet foot, olive moss if asked. */
export function stonePaint(base: number, moss = 0, seed = 1) {
  const c = C(base)
  const lit = mix(c, C(0xffdcb4), 0.36)
  const low = mix(c, C(0x46344e), 0.62)
  const olive = C(0x6c8240)
  return (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const side = nx * 0.12 + nz * 0.1
    const q = ny > 0.2 ? mix(c, lit, (ny - 0.2) * 1.3) : mix(c, low, (0.2 - ny) * 0.72 + 0.12 - side)
    if (moss && ny > 0.6 && noise2(x * 1.6 + 5, z * 1.6 + y, seed) > 0.25 - moss) return mix(q, olive, 0.78)
    return q
  }
}
export const offset = (p: V3[], x: number, y: number, z: number) => p.map((q) => [q[0] + x, q[1] + y, q[2] + z] as V3)

/** A block with a few big faces, standing on y = 0: corners in plan, cut back at the top. */
export function boulder(rng: Rng, w: number, h: number, d: number, sides = 6): V3[] {
  const out: V3[] = []
  const turn = rng() * 6
  const slope = (rng() - 0.5) * 0.3
  for (let i = 0; i < sides; i++) {
    const a = turn + ((i + (rng() - 0.5) * 0.5) / sides) * 6.283
    const [x, z] = [Math.cos(a), Math.sin(a)]
    const k = span(rng, 0.88, 1.12)
    const top = h * (span(rng, 0.8, 0.95) + x * slope)
    out.push([x * w * k * 0.92, -0.12, z * d * k * 0.92], [x * w * k, h * span(rng, 0.28, 0.45), z * d * k], [x * w * k * 0.86, top * 0.82, z * d * k * 0.86], [x * w * k * 0.55, top * 1.06, z * d * k * 0.55])
  }
  return out
}

export function rock(v: number, tone = 0x989092, moss = 0.3): Geo {
  const rng = mulberry(600 + v)
  const g = new Geo()
  const paint = stonePaint(tone, moss, v + 3)
  g.hull(boulder(rng, 0.98, 1.2, 0.84), paint)
  g.hull(offset(boulder(rng, 0.44, 0.56, 0.42, 5), 0.86, 0, 0.42), paint)
  g.hull(offset(boulder(rng, 0.3, 0.3, 0.34, 5), -0.8, 0, 0.6), paint)
  return g
}
/** A rock with veins of something better in it. */
export function veined(v: number, tone: number, ores: number[], shine: number): Geo {
  const g = rock(v + 3, tone, 0)
  const rng = mulberry(650 + v)
  g.finish(shine, 0, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.28 + rng() * 0.5
      const y = span(rng, 0.3, 1.02)
      const r = y > 0.85 ? 0.62 : 0.88
      const c = C(ores[Math.floor(rng() * ores.length)])
      g.hull(offset(stonePoints(rng, [span(rng, 0.14, 0.25), span(rng, 0.13, 0.22), span(rng, 0.14, 0.23)], 9), Math.cos(a) * r, y, Math.sin(a) * r * 0.86), brushed(c, { k: 0.3 }))
    }
  })
  return g
}
export function shard(g: Geo, h: number, r: number, c: THREE.Color, lit: THREE.Color, rng: Rng) {
  const n = 5
  const p: V3[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.5
    p.push([Math.cos(a) * r * 0.8, -0.15, Math.sin(a) * r * 0.8], [Math.cos(a) * r, h * 0.42, Math.sin(a) * r], [Math.cos(a) * r * 0.74, h * span(rng, 0.66, 0.84), Math.sin(a) * r * 0.74])
  }
  p.push([(rng() - 0.5) * r * 0.6, h, (rng() - 0.5) * r * 0.6])
  g.hull(p, (_x, y, _z, nx, ny, nz) => mix(ramp(c, 0.42), lit, Math.max(0, ny * 0.6 + nx * 0.34 + nz * 0.16) + (y / h) * 0.12))
}
/** Spikes in a ring round the tallest one. */
export function spikes(v: number, c: number, lit: number, foot: number, shine: number, glow: number): Geo {
  const rng = mulberry(700 + v)
  const g = new Geo()
  g.finish(shine, glow, () => {
    g.move(0, 0, 0, () => shard(g, 1.8, 0.36, C(c), C(lit), rng), 0, 0.08, 0.06)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + rng()
      g.move(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42, () => shard(g, span(rng, 0.6, 1.25), span(rng, 0.16, 0.26), C(c), C(lit), rng), 0, Math.sin(a) * 0.46, -Math.cos(a) * 0.46)
    }
  })
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rng()
    g.hull(offset(boulder(rng, span(rng, 0.3, 0.46), span(rng, 0.2, 0.34), 0.34, 5), Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), stonePaint(foot))
  }
  return g
}

export function bush(v: number, full: boolean, pal = green(0xa9b752, 0x6b8a3c, 0x436035, 0x263730), fruit: [number, number] = [0xa3182e, 0xff6a5c]): Geo {
  const rng = mulberry(800 + v)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.035
  const lumps: [V3, V3, number][] = [[[0, 0.44, 0], [0.6, 0.46, 0.58], 34], [[0.44, 0.3, 0.24], [0.4, 0.32, 0.4], 22], [[-0.44, 0.32, 0.14], [0.42, 0.34, 0.4], 22], [[0.06, 0.26, -0.44], [0.4, 0.3, 0.36], 18]]
  for (const [p, r, n] of lumps) clump(g, p, r, pal, n, 0.34, rng, { wide: 0.42, from: 1.5 })
  if (full) for (let i = 0; i < 15; i++) {
    const [p, r] = lumps[i % 3]
    const a = rng() * 6.28
    const y = span(rng, -0.1, 0.9)
    const s = Math.sqrt(1 - y * y)
    const q: V3 = [p[0] + Math.cos(a) * s * r[0] * 1.14, p[1] + y * r[1] * 1.22, p[2] + Math.sin(a) * s * r[2] * 1.14]
    g.blob(q, 0.076, (_x, yy) => mix(C(fruit[0]), C(fruit[1]), (yy - q[1]) * 7 + 0.4), { detail: 0 })
    g.leaf([[q[0] - 0.05, q[1] + 0.07, q[2]], [q[0] + 0.05, q[1] + 0.07, q[2]], [q[0], q[1] + 0.1, q[2] + 0.07]], [0, 1, 0], pal.lit)
  }
  g.bend = () => 0
  return g
}

/** One bent blade with a pale tip, folded down the middle. */
function blade(g: Geo, x: number, z: number, h: number, w: number, a: number, lean: number, lo: THREE.Color, hi: THREE.Color) {
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const at = (t: number, s: number): V3 => [x + ca * lean * t * t - sa * w * s, h * t * (1 - 0.12 * t * lean), z + sa * lean * t * t + ca * w * s]
  const m = mix(lo, hi, 0.45)
  for (const s of [1, -1]) {
    const n: V3 = nrm([ca * 0.3 - sa * 0.45 * s, 0.9, sa * 0.3 + ca * 0.45 * s])
    const d = s > 0 ? 0.56 : 0.38
    g.leaf([at(0, 0), at(0, s * 0.6), at(0.5, s), at(0.5, 0)], n, ramp(mix(lo, m, 0.3), d))
    g.leaf([at(0.5, 0), at(0.5, s), at(1, 0)], n, ramp(mix(m, hi, 0.8), d))
  }
}
export function fiber(v: number, full: boolean, tone: [number, number, number] = [0x74752e, 0xd6bf5a, 0xffe9a6]): Geo {
  const rng = mulberry(900 + v)
  const g = new Geo()
  g.bend = (_x, y) => y * y * 0.16
  const n = full ? 18 : 10
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.4
    const d = rng() * 0.16
    const h = full ? span(rng, 0.62, 1.15) : span(rng, 0.14, 0.26)
    blade(g, Math.cos(a) * d, Math.sin(a) * d, h, 0.05, a, full ? span(rng, 0.25, 0.7) : 0.08, C(tone[0]), mix(C(tone[1]), C(tone[2]), rng()))
  }
  if (full) for (let i = 0; i < 5; i++) {
    const a = rng() * 6.28
    const l = span(rng, 0.14, 0.46)
    const h = span(rng, 1.05, 1.35)
    const top: V3 = [Math.cos(a) * l, h, Math.sin(a) * l]
    g.strand([[0, 0, 0], [top[0] * 0.5, h * 0.6, top[2] * 0.5], top], 0.016, C(0x9c8a42), C(0xd9b86a), { flat: 0.9, n: 2, root: 1 })
    g.strand([top, [top[0] * 1.1, h + 0.14, top[2] * 1.1], [top[0] * 1.3, h + 0.3, top[2] * 1.3]], 0.05, C(0xd69a4e), C(0xffdf9c), { flat: 0.8, n: 3 })
  }
  g.bend = () => 0
  return g
}

function mushroom(v: number): Geo {
  const rng = mulberry(1000 + v)
  const g = new Geo()
  for (const [x, z, s] of [[0, 0, 1.1], [0.23, 0.08, 0.72], [-0.17, 0.16, 0.56]] as V3[]) {
    const c = mix(C(0xc2432e), C(0xe07a3c), rng())
    g.move(x, 0, z, () => {
      g.loft([{ p: [0, -0.02, 0], r: 0.068, c: C(0xcdb39c) }, { p: [0, 0.12, 0], r: 0.05, c: C(0xf4e2cc) }, { p: [0, 0.2, 0], r: 0.056, c: C(0xf4e2cc) }], 6, C(0xf4e2cc), { flat: true })
      const ring = (y: number, r: number, t: number): V3[] => Array.from({ length: 7 }, (_, k) => [Math.cos((k / 7) * 6.283 + t) * r, y, Math.sin((k / 7) * 6.283 + t) * r] as V3)
      g.grid([ring(0.19, 0.08, 0), ring(0.165, 0.185, 0), ring(0.24, 0.165, 0), ring(0.31, 0.09, 0)], (i: number) => (i === 0 ? C(0xe6c8b0) : brushed(c, { k: 0.3 })), { loop: true, cells: true, cap: [false, true] })
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + rng()
        g.blob([Math.cos(a) * 0.122, 0.276, Math.sin(a) * 0.122], [0.026, 0.017, 0.026], C(0xfff0dc), { detail: 0 })
      }
    }, rng() * 6, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.3, s)
  }
  return g
}

function flower(v: number, hue: 'red' | 'blue' | 'yellow'): Geo {
  const rng = mulberry(1100 + v)
  const g = new Geo()
  const [a0, a1, core] = hue === 'red' ? [C(0xc22a26), C(0xff7a4c), C(0x4a2230)] : hue === 'blue' ? [C(0x4a4ad0), C(0xa79cff), C(0xffe39a)] : [C(0xeb9a1c), C(0xffdf72), C(0x8f4a24)]
  g.bend = (_x, y) => y * 0.1
  for (let i = 0; i < 9; i++) blade(g, 0, 0, span(rng, 0.16, 0.3), 0.05, i * 0.7 + rng(), span(rng, 0.16, 0.3), C(0x5c6c2e), C(0xb4b34c))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rng() * 0.7
    const d = span(rng, 0.06, 0.32)
    const h = span(rng, 0.32, 0.58)
    const p: V3 = [Math.cos(a) * d, h, Math.sin(a) * d]
    g.strand([[p[0] * 0.25, 0, p[2] * 0.25], [p[0] * 0.7, h * 0.55, p[2] * 0.7], p], 0.014, C(0x5c6c2e), C(0x8c9640), { flat: 0.9, n: 2, root: 1 })
    const n = hue === 'yellow' ? 8 : 5
    const R = hue === 'yellow' ? 0.13 : 0.145
    for (let k = 0; k < n; k++) {
      const b = (k / n) * 6.28 + i
      const w = hue === 'yellow' ? 0.32 : 0.56
      const up = hue === 'yellow' ? 0.025 : 0.065
      const q = (r: number, t: number, y: number): V3 => [p[0] + Math.cos(b + t) * r, p[1] + y, p[2] + Math.sin(b + t) * r]
      const tone = mix(a0, a1, 0.3 + rng() * 0.7)
      g.leaf([q(0.012, 0, 0), q(R * 0.7, w, up * 0.8), q(R, 0, up)], nrm([Math.cos(b + 1.2) * 0.35, 1, Math.sin(b + 1.2) * 0.35]), ramp(tone, 0.58))
      g.leaf([q(0.012, 0, 0), q(R, 0, up), q(R * 0.7, -w, up * 0.8)], nrm([Math.cos(b - 1.2) * 0.35, 1, Math.sin(b - 1.2) * 0.35]), ramp(tone, 0.4))
    }
    g.blob([p[0], p[1] + 0.022, p[2]], [0.036, 0.028, 0.036], core, { detail: 0 })
  }
  g.bend = () => 0
  return g
}

export function pebble(v: number, tones = [0x7f7384, 0xb7a298]): Geo {
  const rng = mulberry(1200 + v)
  const g = new Geo()
  for (const [x, z, s] of [[0, 0, 1], [0.3, 0.1, 0.66], [-0.17, 0.26, 0.54]] as V3[]) {
    g.hull(offset(boulder(rng, 0.23 * s, 0.24 * s, 0.2 * s, 5), x, 0, z), stonePaint(tones[s < 0.6 ? 0 : 1]))
  }
  return g
}

export function driftwood(v: number, tone = 0xb0988a): Geo {
  const rng = mulberry(1300 + v)
  const g = new Geo()
  const c = C(tone)
  const shade = () => ramp(c, 0.4 + rng() * 0.2)
  limb(g, [[-0.76, 0.1, 0.05], [-0.2, 0.18, -0.06], [0.35, 0.12, 0.06], [0.86, 0.22, -0.06]], 0.135, 0.05, shade(), 5, 5)
  limb(g, [[0.05, 0.14, 0], [0.24, 0.28, 0.24], [0.33, 0.4, 0.44]], 0.065, 0.02, shade(), 4, 3)
  limb(g, [[-0.42, 0.07, 0.4], [0.05, 0.09, 0.33], [0.5, 0.06, 0.42]], 0.07, 0.035, shade(), 5, 3)
  for (const [x, y, z] of [[-0.76, 0.1, 0.05], [-0.42, 0.07, 0.4]]) g.blob([x, y, z], [0.03, 0.1, 0.1], C(0xe2c6a4), { detail: 0 })
  return g
}

export function crate(): Geo {
  const g = new Geo()
  const c = C(0xa87850)
  g.move(0, -0.06, 0, () => {
    g.box(0.72, 0.56, 0.58, lum(c, 0.62), 0.02)
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.move(0, 0.03 + i * 0.135, s * 0.29, () => g.box(0.76, 0.118, 0.05, lum(c, 0.86 + ((i * 7) % 3) * 0.09), 0.015))
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.move(s * 0.36, 0.03 + i * 0.135, 0, () => g.box(0.05, 0.118, 0.6, lum(c, 0.8 + ((i * 5) % 3) * 0.09), 0.015))
    for (let i = 0; i < 4; i++) g.move(-0.27 + i * 0.18, 0.55, 0, () => g.box(0.165, 0.05, 0.62, lum(c, 0.95 + (i % 2) * 0.12), 0.015))
    for (const s of [-1, 1]) for (const t of [-1, 1]) g.move(s * 0.36, 0, t * 0.29, () => g.box(0.09, 0.6, 0.09, lum(c, 0.72), 0.02))
    g.move(-0.16, -0.01, 0, () => g.box(0.055, 0.63, 0.7, C(0xdcc0a0), 0.015))
    g.move(0.16, -0.01, 0, () => g.box(0.055, 0.63, 0.7, C(0xdcc0a0), 0.015))
  }, 0.2, 0.1, 0.14)
  return g
}

function bottle(): Geo {
  const g = new Geo()
  const c = C(0x5fbf9f)
  g.move(0, 0.12, 0, () => {
    g.loft([
      { p: [0, -0.24, 0], r: 0.085, c: lum(c, 0.7) }, { p: [0, -0.21, 0], r: 0.115, c }, { p: [0, 0.05, 0], r: 0.115, c: mix(c, C(0xffffff), 0.12) },
      { p: [0, 0.14, 0], r: 0.055, c: mix(c, C(0xffffff), 0.25) }, { p: [0, 0.25, 0], r: 0.045, c: mix(c, C(0xffffff), 0.35) }, { p: [0, 0.27, 0], r: 0.058, c: mix(c, C(0xffffff), 0.3) },
    ], 10, c)
    g.loft([{ p: [0, 0.25, 0], r: 0.036, c: C(0xb98a5a) }, { p: [0, 0.33, 0], r: 0.042, c: C(0xd9ac78) }], 7, C(0xb98a5a))
    g.loft([{ p: [0, -0.02, 0], r: 0.121, c: C(0xfaf0d2) }, { p: [0, -0.15, 0], r: 0.121, c: C(0xeedfb4) }], 10, C(0xfaf0d2), { close: false })
  }, 0.6, 0.2, 1.18, 1.15)
  return g
}

export function rubble(v: number, tone = 0x989092): Geo {
  const rng = mulberry(1400 + v)
  const g = new Geo()
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rng()
    const s = span(rng, 0.14, 0.28)
    g.hull(offset(boulder(rng, s, s * 0.8, s, 5), Math.cos(a) * 0.52, 0, Math.sin(a) * 0.46), stonePaint(tone))
  }
  return g
}

/** Broad lobed leaves that creep over the ground in patches. */
export function ivy(seed: number, lit = 0xb9c45e, top = 0x7f9a45, low = 0x4c6638): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.12
  const [a, b, c] = [C(lit), C(top), C(low)]
  const n = 13
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const w = i * 2.39996 + rng() * 0.6
    const d = Math.sqrt(t) * 0.66
    const [x, z] = [Math.cos(w) * d, Math.sin(w) * d]
    const y = 0.26 * (1 - t * 0.7) * span(rng, 0.7, 1.2) + 0.03
    const face = w + (rng() - 0.5) * 1.4
    const s = span(rng, 0.17, 0.26)
    const q = (r: number, u: number): V3 => {
      const e = face + u
      return [x + Math.cos(e) * r * s, y - Math.cos(u) * r * s * 0.32 + Math.abs(Math.sin(u)) * r * s * 0.18, z + Math.sin(e) * r * s]
    }
    const tone = mix(c, b, 0.35 + (1 - t) * 0.5 + rng() * 0.3)
    const hi = mix(tone, a, 0.55 * rng() + 0.15 + (1 - t) * 0.2)
    for (const k of [1, -1]) {
      const nn = nrm([Math.cos(face + k * 1.2) * 0.4, 0.95, Math.sin(face + k * 1.2) * 0.4])
      const col = k > 0 ? hi : ramp(tone, 0.42)
      const notch = q(0.55, 0.72 * k)
      g.leaf([q(0.3, 3.14), q(0.66, 2.2 * k), q(1, 1.25 * k), notch], nn, col)
      g.leaf([q(0.3, 3.14), notch, q(1.25, 0)], nn, ramp(col, 0.56))
    }
  }
  g.bend = () => 0
  return g
}

/** A short plant with a fan of torn fronds. */
export function fan(seed: number, size = 1): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.1
  for (let i = 0; i < 9; i++) frond(g, [0, 0.02, 0], (i / 9) * 6.283 + rng() * 0.4, span(rng, 0.7, 1.05) * size, span(rng, 0.42, 0.66) * size, 0.42 * size, 0.3 * size, C(0x5f7c36), C(0xc4b652), rng, 5)
  g.bend = () => 0
  return g
}

export const VARIANTS = 3
/** What comes in one shape only. */
export const SINGLE: NodeKind[] = ['crate', 'bottle', 'frozenCrate', 'cross', 'sunken']
/** Things of home that take on the colours of the island they lie on. */
export const LOCAL: Partial<Record<NodeKind, LandId[]>> = { rock: ['snow', 'mist'], crystalRock: ['snow'], copperRock: ['red'], pebble: ['red', 'snow', 'mist'], driftwood: ['snow', 'mist'], fiber: ['mist'], bush: ['mist'] }
/** The model of a thing, whole or worked out. Null when nothing is left. */
export function modelOf(kind: NodeKind, v: number, gone: boolean, land: LandId = 'home'): Geo | null {
  if (land === 'red') switch (kind) {
    case 'copperRock': return gone ? rubble(v, 0xa85c46) : veined(v, 0xa0584a, [0xe8843e, 0xf0a050, 0x4fae98], 0.5)
    case 'pebble': return gone ? null : pebble(v, [0x8e4a40, 0xc4785a])
  }
  if (land === 'snow') switch (kind) {
    case 'rock': return gone ? rubble(v, 0x7a749c) : snowed(rock(v, 0x746d98, 0))
    case 'crystalRock': return gone ? rubble(v, 0x7a749c) : snowed(spikes(v + 7, 0x1786c8, 0x9cf4ff, 0x746d98, 0.4, 0.75), 0.93)
    case 'pebble': return gone ? null : snowed(pebble(v, [0x6b6490, 0x8f89ae]), 0.8)
    case 'driftwood': return gone ? null : snowed(driftwood(v), 0.75)
  }
  if (land === 'mist' || MISTY.includes(kind)) {
    const g = mistOf(kind, v, gone)
    if (g || MISTY.includes(kind)) return g
  }
  switch (kind) {
    case 'oak': return gone ? stump(kind, v) : oak(v)
    case 'birch': return gone ? stump(kind, v) : birch(v)
    case 'pine': return gone ? stump(kind, v) : pine(v)
    case 'palm': return gone ? stump(kind, v) : palm(v)
    case 'rock': return gone ? rubble(v) : rock(v)
    case 'copperRock': return gone ? rubble(v) : veined(v, 0x8f7c78, [0xe8843e, 0xd46a30, 0x4fae98], 0.5)
    case 'ironRock': return gone ? rubble(v) : veined(v + 5, 0x6f6278, [0xb9b2d0, 0x8a80a8, 0x4d4468], 0.85)
    case 'obsidianRock': return gone ? rubble(v) : spikes(v, 0x35264e, 0xa48ad8, 0x6f5f74, 0.8, 0)
    case 'crystalRock': return gone ? rubble(v) : spikes(v + 7, 0x1786c8, 0x9cf4ff, 0x6f6278, 0.4, 0.75)
    case 'bush': return bush(v, !gone)
    case 'fiber': return fiber(v, !gone)
    case 'mushroom': return gone ? null : mushroom(v)
    case 'flowerRed': return gone ? null : flower(v, 'red')
    case 'flowerBlue': return gone ? null : flower(v, 'blue')
    case 'flowerYellow': return gone ? null : flower(v, 'yellow')
    case 'pebble': return gone ? null : pebble(v)
    case 'driftwood': return gone ? null : driftwood(v)
    case 'crate': return gone ? null : crate()
    case 'bottle': return gone ? null : bottle()
    default: return wildOf(kind, v, gone)
  }
}
