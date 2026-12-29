// What grows and lies about in the mist: pale trees, trees the colour of evening, stumps as wide as a table.

import type { NodeKind } from '../sim/data.ts'
import { mulberry, type Rng } from '../sim/rng.ts'
import { boulder, bush, clump, driftwood, fiber, limb, offset, pebble, roots, rubble, shard, stonePaint, stump, type Green } from './flora.ts'
import { C, Geo, brushed, curve, lum, mix, norm, ramp, type Paint, type V3 } from './geo.ts'

const { cos, sin, PI } = Math
const span = (r: Rng, a: number, b: number) => a + (b - a) * r()

/** Made here, because `flora.ts` is still being read when this is. */
const green = (lit: number, top: number, mid: number, low: number): Green => ({ lit: C(lit), top: C(top), mid: C(mid), low: C(low) })
export const PALE = C(0xc9c0ee)
export const DUSK = C(0x5e3242)
const CROWNS = [green(0xaaf0ff, 0x6c90f8, 0x5344cc, 0x2a1c74), green(0x9dffe4, 0x46bcd6, 0x3666c2, 0x221c6c), green(0xf8bcff, 0xb56af2, 0x6f36c8, 0x341870)]
const MAPLE = [green(0xffa552, 0xe85a2e, 0xb03030, 0x5a1a38), green(0xff8052, 0xd6432e, 0x942536, 0x4c163a), green(0xffc464, 0xf07e30, 0xbc442c, 0x602238)]
const GOLD = [green(0xfffcc0, 0xffe760, 0xe8b048, 0x9a6a5a), green(0xfff8a8, 0xffdc50, 0xdc9e42, 0x8e6058), green(0xffffd4, 0xfff080, 0xf0c058, 0xa0745c)]

/** Strings of small leaves that hang down, each ending in a light. */
export function strings(g: Geo, p: V3, R: number, n: number, L: [number, number], pal: Green, rng: Rng, glow = 0.85, tip = C(0x7fe9ff), size = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.9
    const d = R * span(rng, 0.45, 1)
    const q: V3 = [p[0] + cos(a) * d, p[1] - 0.04, p[2] + sin(a) * d]
    const l = span(rng, ...L)
    const drift = (t: number): V3 => [q[0] + sin(t * 2.4 + a) * 0.05 * l, q[1] - l * t, q[2] + cos(t * 2.1 + a) * 0.05 * l]
    const k = Math.max(3, Math.round(l / (0.15 * size)))
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k
      const o = drift(t)
      const s = 0.1 * size * (1.15 - t * 0.55)
      const b = a + j * 2.4
      const [u, w] = [cos(b), sin(b)]
      const c = mix(pal.top, j % 2 ? pal.lit : pal.mid, 0.35 + t * 0.3)
      g.leaf([[o[0], o[1] + s * 0.5, o[2]], [o[0] + u * s * 0.9, o[1], o[2] + w * s * 0.9], [o[0] + u * s * 0.7, o[1] - s * 1.1, o[2] + w * s * 0.7], [o[0], o[1] - s * 0.3, o[2]]], [u * 0.5, 0.75, w * 0.5], ramp(c, j % 2 ? 0.56 : 0.4))
      g.leaf([[o[0], o[1] + s * 0.5, o[2]], [o[0] - u * s * 0.9, o[1], o[2] - w * s * 0.9], [o[0] - u * s * 0.7, o[1] - s * 1.1, o[2] - w * s * 0.7], [o[0], o[1] - s * 0.3, o[2]]], [-u * 0.5, 0.75, -w * 0.5], ramp(c, j % 2 ? 0.42 : 0.58))
    }
    const e = drift(1.02)
    g.finish(0, glow, () => g.blob(e, [0.035 * size, 0.055 * size, 0.035 * size], tip, { detail: 0 }))
  }
}

/** Forks like a hand held up. */
function moonTree(v: number): Geo {
  const rng = mulberry(3000 + v)
  const g = new Geo()
  const c = mix(PALE, C(0x8d7fd0), v * 0.14)
  const pal = CROWNS[v % 3]
  const [lx, lz] = [span(rng, -0.35, 0.35), span(rng, -0.35, 0.35)]
  limb(g, [[0, -0.1, 0], [lx * 0.2, 0.6, lz * 0.3], [lx * 0.8, 1.25, lz * 0.6], [lx, 1.75, lz]], 0.25, 0.16, c, 6, 5)
  roots(g, 0.2, 5, c, rng)
  const tops: V3[] = []
  const n = 4
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.5 + v
    const d = i === 3 ? 0.25 : span(rng, 0.95, 1.3)
    const y = i === 3 ? 4.15 : span(rng, 3.05, 3.7)
    const p: V3 = [lx + cos(a) * d, y, lz + sin(a) * d]
    // Out first, then up, like fingers.
    limb(g, [[lx * 0.9, 1.45 + (i % 2) * 0.16, lz * 0.9], [lx + cos(a) * d * 0.72, 1.95 + (i % 2) * 0.25, lz + sin(a) * d * 0.72], [lx + cos(a) * d * 0.98, 2.6 + (y - 3) * 0.4, lz + sin(a) * d * 0.98], p], 0.12, 0.045, c, 5, 5)
    const b = a + 0.9
    limb(g, [[lx + cos(a) * d * 0.9, 2.35, lz + sin(a) * d * 0.9], [lx + cos(b) * d * 1.05, 2.85, lz + sin(b) * d * 1.05]], 0.05, 0.02, c, 4, 2)
    tops.push(p)
  }
  g.bend = (_x, y) => Math.max(0, y - 1) * 0.034
  for (const [i, p] of tops.entries()) {
    const s = i === 3 ? 0.98 : span(rng, 0.8, 0.98)
    clump(g, p, [s, s * 0.52, s], pal, 58, 0.34, rng, { wide: 0.42, core: 0.7 })
    g.bend = (_x, y) => Math.max(0, y - 1) * 0.03 + Math.max(0, p[1] - y) * 0.07
    strings(g, [p[0], p[1] - s * 0.2, p[2]], s * 0.96, 8, [0.35, 1.15], pal, rng)
    g.bend = (_x, y) => Math.max(0, y - 1) * 0.034
  }
  g.bend = () => 0
  return g
}

/** Round and dense, red as the end of a day. */
function duskTree(v: number): Geo {
  const rng = mulberry(3100 + v)
  const g = new Geo()
  const c = DUSK
  const pal = MAPLE[v % 3]
  const [lx, lz] = [span(rng, -0.3, 0.3), span(rng, -0.3, 0.3)]
  limb(g, [[0, -0.1, 0], [lx * 0.1, 0.6, lz * 0.3], [lx * 0.9, 1.2, lz * 0.5], [lx, 1.95, lz]], 0.4, 0.24, c, 7, 5)
  roots(g, 0.34, 6, c, rng)
  const crown: [V3, V3, number][] = [[[lx * 1.2, 4.05, lz * 1.2], [0.95, 0.6, 0.95], 38], [[lx, 3.1, lz], [1.05, 0.7, 1.05], 26]]
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.4 + v
    const d = span(rng, 1.05, 1.32)
    const y = span(rng, 2.7, 3.45)
    const s = span(rng, 0.7, 0.88)
    const p: V3 = [lx + cos(a) * d, y, lz + sin(a) * d]
    crown.push([p, [s, s * 0.66, s], 30])
    limb(g, [[lx * 0.7, 1.3 + (i % 3) * 0.2, lz * 0.6], [lx + cos(a) * d * 0.55, 2 + (i % 2) * 0.2, lz + sin(a) * d * 0.55], [p[0] * 0.98, y - 0.15, p[2] * 0.98]], 0.15, 0.06, c, 5, 3)
  }
  g.bend = (_x, y) => Math.max(0, y - 1.2) * 0.03 + 0.012
  for (const [p, r, k] of crown) clump(g, p, r, pal, k, 0.5, rng, { lobed: true, core: 0.74 })
  g.bend = () => 0
  return g
}

/** Three or four flames of gold on pale arms. */
function ginkgo(v: number): Geo {
  const rng = mulberry(3200 + v)
  const g = new Geo()
  const c = C(0xb09cc4)
  const pal = GOLD[v % 3]
  limb(g, [[0, -0.1, 0], [0.03, 0.5, 0.02], [0, 1.05, 0]], 0.19, 0.14, c, 6, 3)
  roots(g, 0.16, 5, c, rng)
  g.bend = (_x, y) => Math.max(0, y - 0.9) * 0.034
  const n = 3 + (v % 2)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + v * 1.1 + rng() * 0.4
    const d = i === 0 ? 0.12 : span(rng, 0.5, 0.72)
    const h = i === 0 ? 1.7 : span(rng, 1.1, 1.45)
    const foot: V3 = [cos(a) * d, i === 0 ? 1.95 : span(rng, 1.5, 1.8), sin(a) * d]
    limb(g, [[0, 0.95, 0], [foot[0] * 0.75, foot[1] - 0.45, foot[2] * 0.75], [foot[0], foot[1] + h * 0.5, foot[2]]], 0.085, 0.03, c, 4, 4)
    // Broad at the foot, drawn out to a point.
    for (let k = 0; k < 5; k++) {
      const t = k / 4
      const r = [0.34, 0.42, 0.34, 0.23, 0.12][k]
      clump(g, [foot[0] * (1 + t * 0.2) + sin(k * 1.9 + i) * 0.06, foot[1] + h * t, foot[2] * (1 + t * 0.2) + cos(k * 1.7 + i) * 0.06], [r, r * 0.8, r], pal, [30, 36, 30, 22, 12][k], 0.17, rng, { wide: 0.56, core: 0.78 })
    }
  }
  g.bend = () => 0
  return g
}

/** How wide a great stump is at its top, and how high. */
export const STUMP = { r: 0.7, h: 0.92, legs: 6 }
const BARK: Paint = (x, y, z, nx, ny, nz) => {
  const c = mix(C(0x3a2140), C(0x7a4a5e), Math.min(1, 0.18 + y * 0.6))
  // Furrows run up it.
  const f = Math.abs(((Math.atan2(z, x) * 9) / PI) % 1)
  return ramp(c, 0.36 + (f < 0.4 ? -0.08 : 0.07) + ny * 0.26 + nz * 0.09 + nx * 0.05)
}
/** The body, without its roots. */
export function stumpBody(g: Geo, seed: number) {
  const rng = mulberry(3300 + seed)
  const S = 11
  const wob = Array.from({ length: S }, () => span(rng, 0.9, 1.1))
  const ring = (y: number, r: number, tilt = 0): V3[] => Array.from({ length: S }, (_, k) => {
    const a = (k / S) * 6.283
    return [cos(a) * r * wob[k], y + cos(a - 0.8) * tilt, sin(a) * r * wob[k]] as V3
  })
  const { r, h } = STUMP
  g.grid([ring(-0.06, r * 1.34), ring(0.16, r * 1.2), ring(0.42, r * 1.02), ring(0.7, r * 0.97), ring(h, r * 1.05, 0.05)], BARK, { loop: true })
  // The cut: red wood in rings, paler to the middle, with a crack across.
  const tones: [number, number, number][] = [[1.05, 0.93, 0xffa08c], [0.93, 0.66, 0xf0544c], [0.66, 0.5, 0xff8468], [0.5, 0.26, 0xe8483e], [0.26, 0.001, 0xff9a5c]]
  for (const [r0, r1, c] of tones) {
    const lift = (q: number) => h + 0.012 + (1.05 - q) * 0.035
    g.grid([ring(lift(r0), r * r0, 0.05 * r0), ring(lift(r1), r * r1, 0.05 * r1)], (x: number, _y: number, z: number) => ramp(C(c), 0.52 + sin(Math.atan2(z, x) * 5 + r0 * 9) * 0.06), { loop: true, mid: [0, 0, 0] })
  }
  for (let i = 0; i < 4; i++) {
    const a = [0.5, 2.3, 3.7, 5.3][i] + rng() * 0.4
    const q = (d: number, w: number): V3 => [cos(a + w) * r * d, h + 0.066 - d * 0.03 + cos(a - 0.8) * 0.05 * d, sin(a + w) * r * d]
    g.leaf([q(0.05, 0), q(0.4, 0.075), q(span(rng, 0.7, 0.95), 0.02), q(0.4, -0.075)], [0, 1, 0], C(0x6e1c2c))
  }
  // Small caps that shine at its side.
  for (let i = 0; i < 5; i++) {
    const a = span(rng, 0.2, 2.6) + (i > 2 ? 3 : 0)
    const y = span(rng, 0.3, 0.72)
    capShelf(g, [cos(a) * r * 1.02, y, sin(a) * r * 1.02], a, span(rng, 0.1, 0.17))
  }
}
/** Half a cap growing out of bark, lit from below. */
export function capShelf(g: Geo, p: V3, a: number, s: number, c = C(0x3557c8), glow = C(0x5fe0ff)) {
  const at = (r: number, w: number, y: number): V3 => [p[0] + cos(a + w) * r * s, p[1] + y * s, p[2] + sin(a + w) * r * s]
  const rim = Array.from({ length: 6 }, (_, k) => -1.25 + (k / 5) * 2.5)
  for (let k = 0; k < 5; k++) {
    const [w0, w1] = [rim[k], rim[k + 1]]
    g.face([at(0.1, 0, 0.62), at(1.25, w0, 0.2), at(1.25, w1, 0.2)], brushed(k % 2 ? c : lum(c, 1.12), { k: 0.3, at: 0.5 }), [p[0], p[1] - s, p[2]])
    g.finish(0, 0.75, () => g.face([at(0, 0, -0.1), at(1.2, w0, 0.16), at(1.2, w1, 0.16)], ramp(glow, k % 2 ? 0.5 : 0.4), [p[0], p[1] + s, p[2]]))
  }
}
/** One root, from where it leaves the stump. It points along +x and lies on the ground. */
export function stumpRoot(g: Geo, seed: number) {
  const rng = mulberry(3350 + seed)
  const L = span(rng, 0.78, 1.02)
  const w = span(rng, 0.17, 0.23)
  const pts = curve([[-0.12, 0.34, 0], [0.22, 0.24, 0.02], [L * 0.62, 0.05, (rng() - 0.5) * 0.24], [L, -0.07, (rng() - 0.5) * 0.4]], 6)
  g.loft(pts.map((p, i) => ({ p, r: [w * (1 - i * 0.13), w * (1.15 - i * 0.15)] as [number, number] })), 6, (_x, y, _z, _nx, ny, nz) => ramp(mix(C(0x3a2140), C(0x764660), Math.min(1, 0.3 + y * 1.4)), 0.38 + ny * 0.3 + nz * 0.08), { along: true, flat: true })
}
/** Where the k-th root leaves the stump: its angle, measured like the points of a ring. */
export const rootAt = (k: number, seed: number) => (k / STUMP.legs) * 6.283 + ((seed * 7 + k * 13) % 10) * 0.03
export function greatStump(seed: number): Geo {
  const g = new Geo()
  stumpBody(g, seed)
  for (let k = 0; k < STUMP.legs; k++) {
    const a = rootAt(k, seed)
    g.move(cos(a) * STUMP.r * 1.02, 0, sin(a) * STUMP.r * 1.02, () => stumpRoot(g, seed * 10 + k), -a)
  }
  return g
}

/** A bell on a thin stalk, lit from inside. `s` is its height. */
export function cap(g: Geo, x: number, z: number, s: number, rng: Rng, o: { lean?: number; tone?: number; light?: number; glow?: number; wide?: number; sides?: number } = {}) {
  const c = C(o.tone ?? 0x2f3f9c)
  const light = C(o.light ?? 0x58dcff)
  const S = o.sides ?? 9
  const w = (o.wide ?? 0.42) * s
  const lean = o.lean ?? 0.12
  const a = rng() * 6.283
  const top: V3 = [x + cos(a) * lean * s, s * 0.8, z + sin(a) * lean * s]
  const stalk = curve([[x, -0.04, z], [x + cos(a) * lean * s * 0.2, s * 0.4, z + sin(a) * lean * s * 0.2], top], 5)
  g.loft(stalk.map((p, i) => ({ p, r: s * (0.075 - i * 0.007) * (i === 0 ? 1.5 : 1), c: mix(C(0x5a4ab0), C(0xb8b4f4), i / 5) })), 6, C(0x8a80d8), { along: true, flat: true })
  g.move(top[0], top[1], top[2], () => {
    const ring = (y: number, r: number, t = 0): V3[] => Array.from({ length: S }, (_, k) => [cos((k / S) * 6.283 + t) * r, y, sin((k / S) * 6.283 + t) * r] as V3)
    const skin: Paint = (_x, y, _z, nx, ny, nz) => ramp(mix(c, C(0x5f6cf0), Math.max(0, ny - 0.4) * 0.5), 0.4 + ny * 0.16 + nz * 0.09 + nx * 0.05 + y * 0.06)
    g.grid([ring(-0.05 * s, w), ring(0.05 * s, w * 0.96), ring(0.16 * s, w * 0.7), ring(0.23 * s, w * 0.34), ring(0.25 * s, 0.001)], skin, { loop: true, mid: [0, -0.1 * s, 0] })
    // Gills, bright towards the stalk, and a thread of light along the brim.
    g.finish(0, o.glow ?? 0.9, () => {
      g.grid([ring(-0.052 * s, w * 1.005), ring(-0.02 * s, w * 1.012)], ramp(light, 0.6), { loop: true, mid: [0, -0.03 * s, 0] })
      g.grid([ring(-0.05 * s, w), ring(0.0, w * 0.62), ring(0.06 * s, s * 0.05)], (i: number, k: number) => ramp(light, (k % 2 ? 0.34 : 0.56) + i * 0.08), { loop: true, cells: true, mid: [0, s, 0] })
      for (let i = 0; i < 7; i++) {
        const b = i * 2.4 + rng()
        const d = span(rng, 0.25, 0.85)
        const y = 0.24 * s * (1 - d * d * 0.95) + 0.012 * s
        g.blob([cos(b) * w * d, y, sin(b) * w * d], [0.045 * s, 0.018 * s, 0.045 * s], light, { detail: 0 })
      }
    })
  }, 0, sin(a) * lean * 1.6, -cos(a) * lean * 1.6)
}
function glowcap(v: number): Geo {
  const rng = mulberry(3400 + v)
  const g = new Geo()
  const spots: V3[] = [[0, 0, 0.56], [0.24, 0.1, 0.38], [-0.2, 0.17, 0.32], [0.04, -0.23, 0.27], [-0.27, -0.13, 0.2]]
  for (const [x, z, s] of spots.slice(0, 4 + (v % 2))) cap(g, x * 1.05, z * 1.05, s * span(rng, 0.9, 1.1), rng, { wide: 0.44, sides: 8 })
  return g
}

/** Mist that has set: tall pale blades, leaning, with a light deep inside. */
export function moonShards(v: number, o: { h?: number; n?: number } = {}): Geo {
  const rng = mulberry(3500 + v)
  const g = new Geo()
  const H = o.h ?? 2.5
  const [c, lit] = [C([0xa08ff0, 0x8c9cf6, 0xb890ee][v % 3]), C(0xffffff)]
  g.finish(0.35, 0.34, () => {
    g.move(0, 0, 0, () => shard(g, H, 0.14 * H, c, lit, rng), 0, span(rng, -0.12, 0.12), span(rng, 0.06, 0.18) * (v % 2 ? 1 : -1))
    const n = o.n ?? 5
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + rng() * 0.8
      g.move(cos(a) * 0.15 * H, 0, sin(a) * 0.15 * H, () => shard(g, H * span(rng, 0.3, 0.68), H * span(rng, 0.06, 0.1), c, lit, rng), 0, sin(a) * 0.36, -cos(a) * 0.36)
    }
  })
  // Light pools where they come out of the ground.
  g.finish(0, 0.55, () => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rng()
      g.move(cos(a) * 0.23 * H, 0, sin(a) * 0.23 * H, () => shard(g, H * span(rng, 0.08, 0.17), H * span(rng, 0.025, 0.04), C(0x7f8cff), C(0xd8f0ff), rng), 0, sin(a) * 0.5, -cos(a) * 0.5)
    }
  })
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rng()
    g.hull(offset(boulder(rng, span(rng, 0.26, 0.4), span(rng, 0.16, 0.28), 0.3, 5), cos(a) * 0.27 * H, 0, sin(a) * 0.27 * H), stonePaint(0x5a54b4))
  }
  return g
}

/** One large leaf, folded along its rib, from a stalk at `p`. */
export function broadLeaf(g: Geo, p: V3, a: number, L: number, W: number, lift: number, droop: number, c: ReturnType<typeof C>, lit: ReturnType<typeof C>) {
  const [u, w] = [cos(a), sin(a)]
  const at = (t: number, s: number): V3 => {
    const b = W * sin(Math.min(1, t * 0.9 + 0.08) * PI) ** 0.8 * s
    return [p[0] + u * L * t - w * b, p[1] + lift * sin(t * PI * 0.6) - droop * t * t + Math.abs(s) * W * 0.34 * (1 - t * 0.6), p[2] + w * L * t + u * b]
  }
  for (const s of [1, -1]) {
    const n = norm([-w * s * -0.45, 0.9, u * s * -0.45])
    const tone = s > 0 ? ramp(mix(c, lit, 0.35), 0.56) : ramp(c, 0.36)
    g.leaf([at(0, 0), at(0.25, s), at(0.3, 0)], n, tone)
    g.leaf([at(0.3, 0), at(0.25, s), at(0.62, s * 0.92), at(0.66, 0)], n, s > 0 ? ramp(mix(c, lit, 0.5), 0.56) : ramp(c, 0.42))
    g.leaf([at(0.66, 0), at(0.62, s * 0.92), at(1, 0)], n, s > 0 ? ramp(mix(c, lit, 0.7), 0.56) : ramp(mix(c, lit, 0.2), 0.4))
  }
}

/** Shut by day. At night each bell opens on a light. */
function moonflower(v: number, open: boolean): Geo {
  const rng = mulberry(3600 + v)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.09
  for (let i = 0; i < 6; i++) broadLeaf(g, [0, 0.03, 0], i * 1.05 + rng() * 0.4, span(rng, 0.3, 0.42), 0.09, 0.14, 0.1, C(0x1f5a78), C(0x52b4b8))
  for (let i = 0; i < 4 + (v % 2); i++) {
    const a = i * 1.45 + rng() * 0.6
    const d = i ? span(rng, 0.14, 0.27) : 0.03
    const h = span(rng, 0.42, 0.66)
    const p: V3 = [cos(a) * d, h, sin(a) * d]
    g.strand([[p[0] * 0.2, 0, p[2] * 0.2], [p[0] * 0.55, h * 0.6, p[2] * 0.55], p], 0.016, C(0x2a5a80), C(0x62a8c0), { flat: 0.9, n: 3, root: 1 })
    const R = 0.155
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * 6.283 + i
      const q = (r: number, t: number, y: number): V3 => [p[0] + cos(b + t) * r, p[1] + y, p[2] + sin(b + t) * r]
      if (open) {
        g.finish(0, 0.42, () => {
          g.leaf([q(0.014, 0, -0.02), q(R * 0.5, 0.6, 0.07), q(R * 0.92, 0.3, 0.12), q(R * 1.08, 0, 0.11)], norm([cos(b + 1) * 0.4, 1, sin(b + 1) * 0.4]), C(0xeef4ff))
          g.leaf([q(0.014, 0, -0.02), q(R * 1.08, 0, 0.11), q(R * 0.92, -0.3, 0.12), q(R * 0.5, -0.6, 0.07)], norm([cos(b - 1) * 0.4, 1, sin(b - 1) * 0.4]), C(0xa9b6ff))
        })
      } else {
        g.leaf([q(0.012, 0, -0.02), q(0.05, 0.62, 0.06), q(0.012, 0, 0.17)], norm([cos(b), 0.5, sin(b)]), C(0xb8bcf0))
        g.leaf([q(0.012, 0, -0.02), q(0.012, 0, 0.17), q(0.05, -0.62, 0.06)], norm([cos(b), 0.3, sin(b)]), C(0x7f86d4))
      }
    }
    if (open) g.finish(0, 1.3, () => g.blob([p[0], p[1] + 0.045, p[2]], [0.034, 0.04, 0.034], C(0xffe9a8), { detail: 0 }))
  }
  g.bend = () => 0
  return g
}

/** What somebody carried here, tied up in a cloth. */
function bundle(v: number): Geo {
  const rng = mulberry(3700 + v)
  const g = new Geo()
  const c = C([0xc2434a, 0x3a62c0, 0xd99a34][v % 3])
  const pale = mix(c, C(0xfff0d8), 0.72)
  const fold: Paint = (x, y, z, _nx, ny, nz) => {
    const k = sin(Math.atan2(z, x) * 7 + y * 3)
    // A pale border runs round the cloth.
    const on = Math.abs(y - 0.2) < 0.035
    return ramp(on ? pale : c, 0.44 + k * 0.1 + ny * 0.22 + nz * 0.08)
  }
  g.blob([0, 0.2, 0], [0.34, 0.27, 0.32], fold, { detail: 2, shape: (x, y, z) => (y < -0.5 ? 0.86 : 1) * (1 + 0.07 * sin(Math.atan2(z, x) * 6 + v) - Math.max(0, y - 0.6) * 0.5) })
  // The knot, with its two ears.
  g.blob([0, 0.43, 0], [0.085, 0.065, 0.085], ramp(c, 0.5), { detail: 1 })
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const a = v + s * 1.5 + k * 0.7
    const L = span(rng, 0.17, 0.25)
    const e: V3 = [cos(a) * L, 0.44 + span(rng, 0.03, 0.14), sin(a) * L]
    const w: V3 = [-sin(a) * 0.075, 0, cos(a) * 0.075]
    g.leaf([[0, 0.42, 0], [e[0] * 0.6 + w[0], e[1] + 0.04, e[2] * 0.6 + w[2]], e, [e[0] * 0.6 - w[0], e[1] - 0.02, e[2] * 0.6 - w[2]]], [cos(a) * 0.3, 0.9, sin(a) * 0.3], ramp(k ? pale : c, 0.5))
  }
  // The stick it hung from, and a lamp that has gone out.
  limb(g, [[-0.62, 0.04, 0.34], [0, 0.07, 0.4], [0.72, 0.05, 0.28]], 0.035, 0.028, C(0x8a6a5c), 5, 3)
  g.move(0.46, 0, -0.14, () => {
    g.box(0.15, 0.03, 0.15, C(0x4c4258), 0.01)
    g.move(0, 0.17, 0, () => g.box(0.17, 0.03, 0.17, C(0x5a4e68), 0.01))
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.move(x * 0.062, 0.02, z * 0.062, () => g.box(0.018, 0.16, 0.018, C(0x6a5c78), 0.004))
    g.move(0, 0.03, 0, () => g.box(0.09, 0.13, 0.09, C(0xb8aed8), 0.01))
  }, 0.5, 0, 0.12)
  return g
}

/** A stone the water had for a long time: round, blue, pale on top. */
export function roundStone(g: Geo, p: V3, r: V3, c: number, seed: number, detail = 2) {
  const base = C(c)
  g.blob([p[0], p[1], p[2]], r, (_x, y, _z, nx, ny, nz) => {
    const k = 0.34 + ny * 0.3 + nz * 0.08 + nx * 0.06
    return ramp(mix(base, C(0x9fe0ff), Math.max(0, ny - 0.35) * 0.5), k + (y < p[1] - r[1] * 0.3 ? -0.08 : 0))
  }, { detail, shape: (x, y, z) => 1 + 0.09 * sin(x * 3.1 + seed) + 0.08 * sin(z * 3.7 + seed * 2.3) + 0.05 * sin(y * 5 + seed) })
}
function blueRock(v: number): Geo {
  const g = new Geo()
  const c = [0x3f68c8, 0x3a7cc4, 0x4a5cc0][v % 3]
  roundStone(g, [0, 0.4, 0], [0.94, 0.74, 0.82], c, v)
  roundStone(g, [0.8, 0.14, 0.42], [0.44, 0.4, 0.4], c + 0x060804, v + 4)
  roundStone(g, [-0.74, 0.08, 0.52], [0.32, 0.27, 0.34], c, v + 8)
  return g
}

/** What is in here. */
export const MISTY: NodeKind[] = ['moonTree', 'duskTree', 'ginkgo', 'greatStump', 'glowcap', 'moonRock', 'moonflower', 'bundle']
/** The model of a thing, whole or worked out. Null when nothing is left. */
export function mistOf(kind: NodeKind, v: number, gone: boolean): Geo | null {
  switch (kind) {
    case 'moonTree': return gone ? stump(kind, v) : moonTree(v)
    case 'duskTree': return gone ? stump(kind, v) : duskTree(v)
    case 'ginkgo': return gone ? stump(kind, v) : ginkgo(v)
    case 'greatStump': return gone ? rubble(v, 0x6a3a4c) : greatStump(v)
    case 'glowcap': return gone ? null : glowcap(v)
    case 'moonRock': return gone ? rubble(v, 0x7a72c0) : moonShards(v)
    // Shut by day, and as long as nothing new has grown.
    case 'moonflower': return moonflower(v, !gone)
    case 'bundle': return gone ? null : bundle(v)
    // Things of other islands, the way they look here.
    case 'rock': return gone ? rubble(v, 0x4a66b8) : blueRock(v)
    case 'pebble': return gone ? null : pebble(v, [0x4a5cae, 0x7a86dc])
    case 'driftwood': return gone ? null : driftwood(v, 0x8a7cc0)
    case 'fiber': return fiber(v + 9, !gone, [0x3a35a8, 0x4fb4f0, 0xa6fff4])
    case 'bush': return bush(v, !gone, green(0x7fe6d8, 0x2f8f9c, 0x235a80, 0x1c2350), [0xe0408c, 0xffb4dc])
    default: return null
  }
}
