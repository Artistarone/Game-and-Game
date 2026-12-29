// Models of everything that grows, lies about or drifts ashore.

import * as THREE from 'three'
import { mulberry, noise2, type Rng } from '../sim/rng.ts'
import type { NodeKind } from '../sim/data.ts'
import { C, Geo, curve, lum, mix, type Ring, type V3 } from './geo.ts'

interface Green {
  lit: THREE.Color
  top: THREE.Color
  mid: THREE.Color
  low: THREE.Color
}
const green = (lit: number, top: number, mid: number, low: number): Green => ({ lit: C(lit), top: C(top), mid: C(mid), low: C(low) })
const OAK = [green(0xc3d865, 0x86b548, 0x4f8c3f, 0x2b5c3c), green(0xb4d060, 0x78aa46, 0x47833e, 0x28573b), green(0xcfdc6c, 0x92ba4a, 0x589240, 0x2f603b)]
const BIRCH = [green(0xf6e27a, 0xdcc84e, 0xa7a840, 0x69803c), green(0xefe586, 0xcfcb55, 0x99a744, 0x5f7c3e), green(0xfbd86c, 0xe6bb48, 0xb79a3d, 0x767a3a)]
const PINE = [green(0xa6cf8f, 0x6aa06f, 0x41785a, 0x244f43), green(0x97c78e, 0x5f986d, 0x3a7057, 0x214940), green(0xb3d490, 0x76a76f, 0x4a805a, 0x285443)]

const span = (r: Rng, a: number, b: number) => a + (b - a) * r()
const nrm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** A round mass of leaves: a dark core wrapped in many small bright leaves. */
function foliage(g: Geo, p: V3, r: V3, pal: Green, count: number, rng: Rng, size = 0.42, detail = count > 130 ? 2 : 1) {
  const seed = Math.floor(rng() * 999)
  const shape = (x: number, y: number, z: number) => 0.84 + 0.13 * noise2(x * 2.3 + seed, y * 2.3 + z * 1.7, seed)
  g.blob(p, r, (_x, y) => {
    const h = (y - p[1]) / r[1]
    return h > 0 ? mix(pal.mid, pal.top, h * 0.75) : mix(pal.mid, pal.low, -h * 1.5)
  }, { detail, shape, round: true })
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count
    const y = 1 - t * 1.62
    const s = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996 + rng() * 0.5
    const n: V3 = [Math.cos(a) * s, y, Math.sin(a) * s]
    const k = span(rng, 0.8, 0.98)
    const o: V3 = [p[0] + n[0] * r[0] * k, p[1] + n[1] * r[1] * k, p[2] + n[2] * r[2] * k]
    // Leaves lie like shingles, tips drooping outward.
    const down: V3 = nrm([n[0] * 0.55 + (rng() - 0.5) * 0.9, -0.75 + n[1] * 0.5 + (rng() - 0.5) * 0.4, n[2] * 0.55 + (rng() - 0.5) * 0.9])
    const side = nrm([n[1] * down[2] - n[2] * down[1], n[2] * down[0] - n[0] * down[2], n[0] * down[1] - n[1] * down[0]])
    const L = size * span(rng, 0.75, 1.25)
    const W = L * span(rng, 0.24, 0.32)
    const lift = 0.06 * L
    const at = (u: number, w: number, q: number): V3 => [o[0] + down[0] * u * L + side[0] * w * W + n[0] * q, o[1] + down[1] * u * L + side[1] * w * W + n[1] * q, o[2] + down[2] * u * L + side[2] * w * W + n[2] * q]
    const hgt = n[1] * 0.75 + rng() * 0.42
    const col = hgt > 0.72 ? mix(pal.top, pal.lit, Math.min(1, (hgt - 0.72) * 2.4)) : hgt > 0 ? mix(pal.mid, pal.top, hgt / 0.72) : mix(pal.mid, pal.low, -hgt * 1.2)
    const nn = nrm([n[0], n[1] + 0.35, n[2]])
    // Darker where it grows, brighter at the tip.
    const dark = lum(mix(col, pal.mid, 0.25), 0.9)
    g.leaf([at(-0.5, 0.35, 0), at(-0.05, 1, lift), at(0.12, 0.86, lift * 1.3), at(0.12, -0.86, lift * 1.3), at(-0.05, -1, lift), at(-0.5, -0.35, 0)], nn, dark)
    g.leaf([at(0.12, 0.86, lift * 1.3), at(0.5, 0, lift * 2.6), at(0.12, -0.86, lift * 1.3)], nn, col)
  }
}

function bark(g: Geo, rings: Ring[], c: THREE.Color, seg = 7) {
  rings.forEach((r, i) => (r.c ??= lum(c, 0.62 + 0.42 * Math.min(1, i / (rings.length - 1) + 0.25))))
  g.loft(rings, seg, c, { flat: true })
}
function roots(g: Geo, r: number, n: number, c: THREE.Color, rng: Rng) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.6
    const L = r * span(rng, 1.7, 2.3)
    const x = Math.cos(a)
    const z = Math.sin(a)
    g.loft([
      { p: [x * r * 0.4, r * 1.7, z * r * 0.4], r: r * 0.34, c },
      { p: [x * r * 0.95, r * 0.55, z * r * 0.95], r: r * 0.32, c: lum(c, 0.8) },
      { p: [x * L, -0.06, z * L], r: r * 0.14, c: lum(c, 0.62) },
    ], 5, c, { along: true, flat: true })
  }
}

function oak(v: number): Geo {
  const rng = mulberry(100 + v)
  const g = new Geo()
  const c = C(0x8a6547)
  const lx = (rng() - 0.5) * 0.4
  const lz = (rng() - 0.5) * 0.4
  bark(g, [{ p: [0, -0.1, 0], r: 0.44 }, { p: [0, 0.35, 0], r: 0.33 }, { p: [lx * 0.4, 1.1, lz * 0.4], r: 0.28 }, { p: [lx, 2, lz], r: 0.27 }, { p: [lx, 2.7, lz], r: 0.16 }], c)
  roots(g, 0.34, 5, c, rng)
  const crown: [V3, V3, number][] = [[[lx, 3.35, lz], [1.4, 1.15, 1.4], 175]]
  const n = 5
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.5 + v
    const d = span(rng, 1.1, 1.42)
    const y = span(rng, 2.35, 3)
    const s = span(rng, 0.84, 1.1)
    const p: V3 = [lx + Math.cos(a) * d, y, lz + Math.sin(a) * d]
    crown.push([p, [s, s * 0.82, s], 105])
    g.loft([{ p: [lx * 0.7, 1.55, lz * 0.7], r: 0.13, c }, { p: [lx + Math.cos(a) * d * 0.55, 2.05, lz + Math.sin(a) * d * 0.55], r: 0.1, c: lum(c, 0.8) }, { p: [p[0] * 0.92, y, p[2] * 0.92], r: 0.05, c: lum(c, 0.7) }], 5, c, { along: true, flat: true })
  }
  g.bend = (_x, y) => Math.max(0, y - 1.2) * 0.03 + 0.012
  for (const [p, r, k] of crown) foliage(g, p, r, OAK[v % 3], k, rng, 0.44)
  g.bend = () => 0
  return g
}

function birch(v: number): Geo {
  const rng = mulberry(200 + v)
  const g = new Geo()
  const white = C(0xf0ece0)
  const lean = (rng() - 0.5) * 0.7
  const lz = (rng() - 0.5) * 0.5
  const pts = curve([[0, -0.1, 0], [lean * 0.15, 1.1, lz * 0.1], [lean * 0.6, 2.5, lz * 0.5], [lean, 3.9, lz]], 9)
  g.loft(pts.map((p, i) => ({ p, r: 0.19 - i * 0.0135, c: i === 0 ? C(0xa79c8a) : lum(white, 0.88 + (i % 2) * 0.1) })), 7, white)
  for (let i = 0; i < 13; i++) {
    const k = 1 + Math.floor(rng() * 6)
    const f = rng()
    const p = pts[k].map((q, j) => q + (pts[k + 1][j] - q) * f) as V3
    const a = rng() * 6.28
    const r = 0.19 - (k + f) * 0.0135 + 0.006
    const w = span(rng, 0.35, 0.75)
    const hh = span(rng, 0.018, 0.042)
    const q = (da: number, dy: number): V3 => [p[0] + Math.cos(a + da) * r, p[1] + dy, p[2] + Math.sin(a + da) * r]
    g.leaf([q(-w, 0), q(0, hh), q(w, 0), q(0, -hh)], [Math.cos(a), 0, Math.sin(a)], C(0x3a332d))
  }
  const crown: [V3, V3, number][] = [
    [[lean * 0.98, 4.1, lz], [0.72, 0.9, 0.72], 62],
    [[lean * 0.6 + 0.5, 3.35, lz * 0.6 + 0.2], [0.72, 0.62, 0.7], 50],
    [[lean * 0.6 - 0.5, 3.1, lz * 0.6 - 0.2], [0.74, 0.62, 0.7], 50],
    [[lean * 0.5 + 0.1, 2.75, lz * 0.5 + 0.58], [0.62, 0.52, 0.6], 40],
    [[lean * 0.5 - 0.1, 3.5, lz * 0.5 - 0.55], [0.66, 0.6, 0.6], 40],
  ]
  for (const [p] of crown.slice(1)) g.loft([{ p: pts[6], r: 0.05, c: white }, { p: [p[0], p[1], p[2]], r: 0.02, c: white }], 4, white, { along: true })
  g.bend = (_x, y) => Math.max(0, y - 0.8) * 0.042
  for (const [p, r, k] of crown) foliage(g, [p[0] + (rng() - 0.5) * 0.2, p[1] + (rng() - 0.5) * 0.2, p[2] + (rng() - 0.5) * 0.2], r, BIRCH[v % 3], k, rng, 0.36)
  g.bend = () => 0
  return g
}

function pine(v: number): Geo {
  const rng = mulberry(300 + v)
  const g = new Geo()
  const c = C(0x7d5440)
  const pal = PINE[v % 3]
  const H = 5.2 + v * 0.35
  bark(g, [{ p: [0, -0.1, 0], r: 0.33 }, { p: [0, 0.4, 0], r: 0.24 }, { p: [0, 2, 0], r: 0.19 }, { p: [0, H - 0.6, 0], r: 0.05 }], c)
  roots(g, 0.24, 4, c, rng)
  g.bend = (_x, y) => Math.max(0, y - 1) * 0.022
  const tiers = 6
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1)
    const y = 1.35 + f * (H - 2.05)
    const R = (1 - f) * 1.38 + 0.36
    const drop = 0.5 - f * 0.12
    const n = 11 - Math.floor(f * 3)
    const off = rng() * 6
    // Dark skirt inside, so that no light shows through.
    g.loft([{ p: [0, y - drop * 0.42, 0], r: R * 0.74, c: pal.low }, { p: [0, y + 0.62, 0], r: 0.06, c: lum(pal.low, 0.9) }], 9, pal.low, { close: false })
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.16
      const r = R * span(rng, 0.88, 1.12)
      const w = (R * 3.4) / n
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const at = (d: number, s: number, h: number): V3 => [ca * d - sa * s, h, sa * d + ca * s]
      const root = at(0.03, 0, y + 0.66)
      const ridge = at(r * 0.58, 0, y + 0.17)
      const tip = at(r, 0, y - drop * span(rng, 0.8, 1.1))
      const l = at(r * 0.66, w * 0.56, y - drop * 0.42)
      const q = at(r * 0.66, -w * 0.56, y - drop * 0.42)
      const lit = 0.25 + f * 0.45 + rng() * 0.3
      const up: V3 = nrm([ca * 0.6, 0.85, sa * 0.6])
      const nl: V3 = nrm([ca * 0.55 - sa * 0.6, 0.7, sa * 0.55 + ca * 0.6])
      const nr: V3 = nrm([ca * 0.55 + sa * 0.6, 0.7, sa * 0.55 - ca * 0.6])
      const base = mix(pal.mid, pal.top, lit)
      g.leaf([root, l, ridge], nl, mix(pal.mid, base, 0.6))
      g.leaf([root, ridge, q], nr, mix(pal.mid, base, 0.35))
      g.leaf([ridge, l, tip], nl, base)
      g.leaf([ridge, tip, q], nr, mix(base, pal.mid, 0.4))
      g.leaf([at(r * 0.7, w * 0.1, y + 0.04), at(r * 1.01, 0, y - drop * 0.86), at(r * 0.7, -w * 0.1, y + 0.04)], up, mix(pal.top, pal.lit, 0.35 + rng() * 0.6))
    }
  }
  g.loft([{ p: [0, H - 0.75, 0], r: 0.2, c: pal.top }, { p: [0, H + 0.1, 0], r: 0.01, c: pal.lit }], 6, pal.top, { flat: true })
  g.bend = () => 0
  return g
}

function palm(v: number): Geo {
  const rng = mulberry(400 + v)
  const g = new Geo()
  const c = C(0xc09a6c)
  const lean = span(rng, 0.7, 1.3) * (v % 2 ? 1 : -1)
  const lz = span(rng, -0.5, 0.5)
  const pts = curve([[0, -0.1, 0], [lean * 0.16, 1.2, lz * 0.2], [lean * 0.6, 2.6, lz * 0.7], [lean, 3.8, lz]], 16)
  g.loft(pts.map((p, i) => ({ p, r: (0.23 - i * 0.0068) * (i % 2 ? 1.1 : 0.92), c: lum(c, i % 2 ? 1 : 0.68) })), 7, c, { flat: true })
  const [tx, ty, tz] = pts[16]
  for (let i = 0; i < 3; i++) g.blob([tx + Math.cos(i * 2.1 + v) * 0.17, ty - 0.13, tz + Math.sin(i * 2.1 + v) * 0.17], 0.13, C(0x7a4f30), { detail: 1 })
  g.bend = (x, _y, z) => 0.05 + Math.hypot(x - tx, z - tz) * 0.075
  const n = 9
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.4
    const L = span(rng, 1.75, 2.2)
    const lift = span(rng, 0.35, 0.8)
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const S = 8
    const spine = (t: number): V3 => {
      const d = L * (t * 0.92 + 0.02)
      const y = ty + lift * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) - t * t * t * 1.35
      return [tx + ca * d, y, tz + sa * d]
    }
    for (let k = 0; k < S; k++) {
      const t0 = k / S
      const t1 = (k + 1) / S
      const p0 = spine(t0)
      const p1 = spine(t1)
      const w = 0.42 * Math.sin(Math.PI * Math.min(1, t0 * 0.86 + 0.16)) + 0.05
      const tone = mix(C(0x5f9a3c), C(0xb6d255), t0 * 0.7 + rng() * 0.25)
      for (const s of [1, -1]) {
        // Leaflets sweep towards the tip and fold down from the spine.
        const q: V3 = [p1[0] + ca * 0.16 - sa * w * s, p1[1] - w * 0.62, p1[2] + sa * 0.16 + ca * w * s]
        const q0: V3 = [p0[0] + ca * 0.2 - sa * w * 0.62 * s, p0[1] - w * 0.36, p0[2] + sa * 0.2 + ca * w * 0.62 * s]
        const nn = nrm([ca * 0.25 - sa * 0.35 * s, 0.9, sa * 0.25 + ca * 0.35 * s])
        g.leaf([p0, q0, q, p1], nn, s > 0 ? tone : lum(tone, 0.84))
      }
    }
  }
  g.bend = () => 0
  return g
}

function stump(kind: NodeKind, v: number): Geo {
  const g = new Geo()
  const rng = mulberry(500 + v)
  const [c, r, cut] = kind === 'oak' ? [C(0x8a6547), 0.36, C(0xd9ad74)] : kind === 'birch' ? [C(0xe6e0d0), 0.2, C(0xf2dca8)] : kind === 'pine' ? [C(0x7d5440), 0.25, C(0xe2a873)] : [C(0xc09a6c), 0.22, C(0xe0c592)]
  bark(g, [{ p: [0, -0.1, 0], r: r * 1.25 }, { p: [0, 0.18, 0], r }, { p: [0.01, 0.4, 0], r: r * 0.95 }], c, 8)
  if (kind !== 'palm') roots(g, r, 4, c, rng)
  for (const [k, q] of [[0.86, 1], [0.6, 0.86], [0.36, 1.02]] as const) g.loft([{ p: [0, 0.39 + (1 - k) * 0.012, 0], r: r * k, c: lum(cut, q) }, { p: [0, 0.405 + (1 - k) * 0.02, 0], r: r * k, c: lum(cut, q) }], 9, cut, { flat: true })
  // A splinter left by the fall.
  g.move(r * 0.55, 0.38, 0.05, () => g.box(0.1, 0.16, 0.05, lum(cut, 0.9), 0.02), 0.4, 0, -0.2)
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
/** Stone paint: light on top, dusk below, moss if asked. */
export function stonePaint(base: number, moss = 0, seed = 1) {
  const c = C(base)
  const lit = mix(c, C(0xf5efdc), 0.34)
  const low = mix(c, C(0x4b5166), 0.5)
  const green_ = C(0x86a653)
  return (x: number, y: number, z: number, _nx: number, ny: number, nz: number) => {
    const q = ny > 0.25 ? mix(c, lit, (ny - 0.25) * 1.25 + noise2(x * 3, z * 3, seed) * 0.12) : mix(c, low, (0.25 - ny) * 0.75 + (nz < 0 ? 0.1 : 0))
    if (moss && ny > 0.62 && noise2(x * 1.6 + 5, z * 1.6 + y, seed) > 0.25 - moss) return mix(q, green_, 0.72)
    return q
  }
}
const offset = (p: V3[], x: number, y: number, z: number) => p.map((q) => [q[0] + x, q[1] + y, q[2] + z] as V3)

function rock(v: number, tone = 0xa3a29a, moss = 0.35): Geo {
  const rng = mulberry(600 + v)
  const g = new Geo()
  const paint = stonePaint(tone, moss, v + 3)
  g.hull(offset(stonePoints(rng, [1.02, 0.86, 0.9], 20), 0, 0.42, 0), paint)
  g.hull(offset(stonePoints(rng, [0.48, 0.42, 0.44], 14), 0.86, 0.14, 0.42), paint)
  g.hull(offset(stonePoints(rng, [0.32, 0.26, 0.34], 12), -0.78, 0.08, 0.6), paint)
  return g
}
function copperRock(v: number): Geo {
  const g = rock(v + 3, 0x97908a, 0)
  const rng = mulberry(650 + v)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.28 + rng() * 0.5
    const y = span(rng, 0.25, 1.05)
    const r = Math.sqrt(Math.max(0.05, 1 - ((y - 0.42) / 0.86) ** 2)) * 0.8
    const c = rng() < 0.32 ? C(0x55b39b) : C(0xe08b4d)
    g.hull(offset(stonePoints(rng, [span(rng, 0.13, 0.24), span(rng, 0.12, 0.2), span(rng, 0.13, 0.22)], 9), Math.cos(a) * r, y, Math.sin(a) * r * 0.88), (_x, _y, _z, _nx, ny) => lum(c, 0.72 + 0.42 * Math.max(0, ny)))
  }
  return g
}
function shard(g: Geo, h: number, r: number, c: THREE.Color, rng: Rng) {
  const n = 5
  const p: V3[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.5
    p.push([Math.cos(a) * r, -0.15, Math.sin(a) * r], [Math.cos(a) * r * 0.78, h * span(rng, 0.62, 0.86), Math.sin(a) * r * 0.78])
  }
  p.push([(rng() - 0.5) * r, h, (rng() - 0.5) * r])
  g.hull(p, (_x, y, _z, nx, ny, nz) => mix(lum(c, 0.8), C(0x9a83c9), Math.max(0, ny * 0.5 + nx * 0.28 + nz * 0.12) + (y / h) * 0.1))
}
function obsidian(v: number): Geo {
  const rng = mulberry(700 + v)
  const g = new Geo()
  const c = C(0x37294d)
  g.move(0, 0, 0, () => shard(g, 1.65, 0.36, c, rng), 0, 0.06, 0.05)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rng()
    g.move(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42, () => shard(g, span(rng, 0.55, 1.15), span(rng, 0.15, 0.24), c, rng), 0, Math.sin(a) * 0.42, -Math.cos(a) * 0.42)
  }
  g.hull(offset(stonePoints(rng, [0.85, 0.24, 0.8], 14), 0, 0.02, 0), stonePaint(0x6d6878))
  return g
}

function bush(v: number, full: boolean): Geo {
  const rng = mulberry(800 + v)
  const g = new Geo()
  const pal = green(0xa9cf62, 0x6ba04a, 0x3f7a40, 0x24523a)
  g.bend = (_x, y) => y * 0.035
  const lumps: [V3, V3][] = [[[0, 0.46, 0], [0.62, 0.52, 0.6]], [[0.42, 0.32, 0.22], [0.42, 0.36, 0.42]], [[-0.42, 0.34, 0.14], [0.44, 0.38, 0.42]], [[0.06, 0.28, -0.42], [0.42, 0.34, 0.36]]]
  for (const [p, r] of lumps) foliage(g, p, r, pal, 38, rng, 0.27)
  if (full) for (let i = 0; i < 17; i++) {
    const [p, r] = lumps[i % 3]
    const a = rng() * 6.28
    const y = span(rng, -0.1, 0.85)
    const s = Math.sqrt(1 - y * y)
    const q: V3 = [p[0] + Math.cos(a) * s * r[0] * 1.02, p[1] + y * r[1] * 1.02, p[2] + Math.sin(a) * s * r[2] * 1.02]
    g.blob(q, 0.062, (_x, yy) => mix(C(0xc22a44), C(0xff6f72), (yy - q[1]) * 8 + 0.4), { detail: 1 })
  }
  g.bend = () => 0
  return g
}

function blade(g: Geo, x: number, z: number, h: number, w: number, a: number, lean: number, lo: THREE.Color, hi: THREE.Color) {
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const at = (t: number, s: number): V3 => [x + ca * lean * t * t - sa * w * s * (1 - t * 0.7), h * t * (1 - 0.12 * t * lean), z + sa * lean * t * t + ca * w * s * (1 - t * 0.7)]
  const n: V3 = nrm([ca * 0.35, 1, sa * 0.35])
  const m = mix(lo, hi, 0.5)
  g.leaf([at(0, -1), at(0, 1), at(0.5, 1), at(0.5, -1)], n, lo)
  g.leaf([at(0.5, -1), at(0.5, 1), at(1, 0)], n, mix(m, hi, 0.8))
}
function fiber(v: number, full: boolean): Geo {
  const rng = mulberry(900 + v)
  const g = new Geo()
  g.bend = (_x, y) => y * y * 0.16
  const n = full ? 24 : 12
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.4
    const d = rng() * 0.16
    const h = full ? span(rng, 0.62, 1.12) : span(rng, 0.14, 0.24)
    blade(g, Math.cos(a) * d, Math.sin(a) * d, h, 0.038, a, full ? span(rng, 0.2, 0.62) : 0.08, C(0x8c9a45), mix(C(0xc9cf6d), C(0xf0e79a), rng()))
  }
  if (full) for (let i = 0; i < 6; i++) {
    const a = rng() * 6.28
    const l = span(rng, 0.12, 0.42)
    const h = span(rng, 1.02, 1.3)
    const top: V3 = [Math.cos(a) * l, h, Math.sin(a) * l]
    g.loft([{ p: [0, 0, 0], r: 0.012, c: C(0xa9a558) }, { p: [top[0] * 0.55, h * 0.6, top[2] * 0.55], r: 0.011, c: C(0xc3bb6a) }, { p: top, r: 0.009, c: C(0xd9c87c) }], 3, C(0xc3bb6a), { along: true })
    g.blob([top[0] * 1.05, h + 0.07, top[2] * 1.05], [0.035, 0.12, 0.035], C(0xe9cf8a), { detail: 1 })
  }
  g.bend = () => 0
  return g
}

function mushroom(v: number): Geo {
  const rng = mulberry(1000 + v)
  const g = new Geo()
  for (const [x, z, s] of [[0, 0, 1], [0.19, 0.08, 0.66], [-0.14, 0.14, 0.52]] as V3[]) {
    const c = mix(C(0xd8693f), C(0xe59a57), rng())
    g.move(x, 0, z, () => {
      g.loft([{ p: [0, -0.02, 0], r: 0.055, c: C(0xe2d3b4) }, { p: [0, 0.12, 0], r: 0.042, c: C(0xf4e9d0) }, { p: [0, 0.2, 0], r: 0.05, c: C(0xf4e9d0) }], 8, C(0xf4e9d0))
      const dome: Ring[] = [{ p: [0, 0.185, 0], r: 0.1, c: C(0xf0dcc0) }, { p: [0, 0.18, 0], r: 0.165, c: lum(c, 0.82) }, { p: [0, 0.235, 0], r: 0.15, c }, { p: [0, 0.285, 0], r: 0.095, c: mix(c, C(0xffd9a0), 0.25) }, { p: [0, 0.305, 0], r: 0.03, c: mix(c, C(0xffd9a0), 0.4) }]
      g.loft(dome, 11, c)
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + rng()
        g.blob([Math.cos(a) * 0.105, 0.262, Math.sin(a) * 0.105], [0.02, 0.013, 0.02], C(0xfff1d8), { detail: 1 })
      }
    }, rng() * 6, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.3, s)
  }
  return g
}

function flower(v: number, hue: 'red' | 'blue' | 'yellow'): Geo {
  const rng = mulberry(1100 + v)
  const g = new Geo()
  const [a0, a1, core] = hue === 'red' ? [C(0xd93a34), C(0xff7a5c), C(0x4a2a2e)] : hue === 'blue' ? [C(0x3e6fd8), C(0x8fb4ff), C(0xf6e6a0)] : [C(0xf2b51e), C(0xffe37a), C(0x9a5a24)]
  g.bend = (_x, y) => y * 0.1
  for (let i = 0; i < 9; i++) blade(g, 0, 0, span(rng, 0.14, 0.26), 0.035, i * 0.7 + rng(), span(rng, 0.14, 0.26), C(0x5b8a3c), C(0x9ac254))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rng() * 0.7
    const d = span(rng, 0.05, 0.3)
    const h = span(rng, 0.3, 0.54)
    const p: V3 = [Math.cos(a) * d, h, Math.sin(a) * d]
    g.loft([{ p: [p[0] * 0.25, 0, p[2] * 0.25], r: 0.011, c: C(0x5b8a3c) }, { p, r: 0.009, c: C(0x86b04a) }], 3, C(0x86b04a), { along: true })
    const n = hue === 'yellow' ? 8 : 5
    const R = hue === 'yellow' ? 0.105 : 0.115
    for (let k = 0; k < n; k++) {
      const b = (k / n) * 6.28 + i
      const w = hue === 'yellow' ? 0.3 : 0.56
      const up = hue === 'yellow' ? 0.02 : 0.055
      const q = (r: number, t: number, y: number): V3 => [p[0] + Math.cos(b + t) * r, p[1] + y, p[2] + Math.sin(b + t) * r]
      g.leaf([q(0.012, 0, 0), q(R * 0.72, w, up * 0.8), q(R, 0, up), q(R * 0.72, -w, up * 0.8)], [0, 1, 0], mix(a0, a1, 0.3 + rng() * 0.7))
    }
    g.blob([p[0], p[1] + 0.018, p[2]], [0.03, 0.022, 0.03], core, { detail: 1 })
  }
  g.bend = () => 0
  return g
}

function pebble(v: number): Geo {
  const rng = mulberry(1200 + v)
  const g = new Geo()
  for (const [x, z, s] of [[0, 0, 1], [0.28, 0.1, 0.62], [-0.16, 0.24, 0.5]] as V3[]) {
    g.hull(offset(stonePoints(rng, [0.22 * s, 0.15 * s, 0.19 * s], 13, 0.8), x, 0.06 * s, z), stonePaint(s < 0.55 ? 0x7d8290 : 0xb3b0a6))
  }
  return g
}

function driftwood(v: number): Geo {
  const rng = mulberry(1300 + v)
  const g = new Geo()
  const c = C(0xc3b195)
  const limb = (pts: V3[], r0: number, r1: number) => {
    const p = curve(pts, 6)
    g.loft(p.map((q, i) => ({ p: q, r: r0 + (r1 - r0) * (i / 6), c: lum(c, 0.84 + rng() * 0.24) })), 6, c, { along: true, flat: true })
  }
  limb([[-0.72, 0.1, 0.05], [-0.2, 0.17, -0.06], [0.35, 0.12, 0.06], [0.82, 0.2, -0.06]], 0.115, 0.045)
  limb([[0.05, 0.14, 0], [0.24, 0.26, 0.24], [0.33, 0.36, 0.42]], 0.055, 0.018)
  limb([[-0.42, 0.06, 0.4], [0.05, 0.08, 0.33], [0.5, 0.05, 0.42]], 0.06, 0.03)
  return g
}

function crate(): Geo {
  const g = new Geo()
  const c = C(0xb98d5c)
  g.move(0, -0.06, 0, () => {
    g.box(0.72, 0.56, 0.58, lum(c, 0.62), 0.02)
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.move(0, 0.03 + i * 0.135, s * 0.29, () => g.box(0.76, 0.118, 0.05, lum(c, 0.86 + ((i * 7) % 3) * 0.09), 0.015))
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.move(s * 0.36, 0.03 + i * 0.135, 0, () => g.box(0.05, 0.118, 0.6, lum(c, 0.8 + ((i * 5) % 3) * 0.09), 0.015))
    for (let i = 0; i < 4; i++) g.move(-0.27 + i * 0.18, 0.55, 0, () => g.box(0.165, 0.05, 0.62, lum(c, 0.95 + (i % 2) * 0.12), 0.015))
    for (const s of [-1, 1]) for (const t of [-1, 1]) g.move(s * 0.36, 0, t * 0.29, () => g.box(0.09, 0.6, 0.09, lum(c, 0.72), 0.02))
    g.move(-0.16, -0.01, 0, () => g.box(0.055, 0.63, 0.7, C(0xe5d3a2), 0.015))
    g.move(0.16, -0.01, 0, () => g.box(0.055, 0.63, 0.7, C(0xe5d3a2), 0.015))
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

function rubble(v: number): Geo {
  const rng = mulberry(1400 + v)
  const g = new Geo()
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rng()
    const s = span(rng, 0.13, 0.26)
    g.hull(offset(stonePoints(rng, [s, s * 0.6, s], 10), Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.45), stonePaint(0xa19f97))
  }
  return g
}

export const VARIANTS = 3
/** The model of a thing, whole or worked out. Null when nothing is left. */
export function modelOf(kind: NodeKind, v: number, gone: boolean): Geo | null {
  switch (kind) {
    case 'oak': return gone ? stump(kind, v) : oak(v)
    case 'birch': return gone ? stump(kind, v) : birch(v)
    case 'pine': return gone ? stump(kind, v) : pine(v)
    case 'palm': return gone ? stump(kind, v) : palm(v)
    case 'rock': return gone ? rubble(v) : rock(v)
    case 'copperRock': return gone ? rubble(v) : copperRock(v)
    case 'obsidianRock': return gone ? rubble(v) : obsidian(v)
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
  }
}
