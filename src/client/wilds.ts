// What grows, lies about and drifts on the islands across the sea.

import type { NodeKind } from '../sim/data.ts'
import { mulberry } from '../sim/rng.ts'
import { boulder, bush, crate, fiber, frond, green, offset, pine, rubble, spikes, stonePaint, stonePoints, stump, veined } from './flora.ts'
import { C, Geo, brushed, curve, lum, mix, ramp, type Paint, type V3 } from './geo.ts'

const { cos, sin, PI } = Math
const span = (r: () => number, a: number, b: number) => a + (b - a) * r()
const SNOW = C(0xe6eaff)

/** A ribbed column, one ridge light and the next furrow dark. */
function column(g: Geo, spine: V3[], r: number, n: number, rng: () => number) {
  const p = curve(spine, n)
  const ribs = 9
  const rows = p.map((q, i): V3[] => {
    const t = i / n
    const d = p[Math.min(n, i + 1)].map((c, k) => c - p[Math.max(0, i - 1)][k]) as V3
    const l = Math.hypot(...d) || 1
    const dir: V3 = [d[0] / l, d[1] / l, d[2] / l]
    // Across the way it grows.
    const u: V3 = Math.abs(dir[1]) > 0.98 ? [1, 0, 0] : [dir[2] / Math.hypot(dir[0], dir[2]), 0, -dir[0] / Math.hypot(dir[0], dir[2])]
    const v: V3 = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]]
    const k = r * (0.86 + 0.2 * sin(Math.min(1, t * 1.25) * PI * 0.62)) * (t > 0.86 ? Math.sqrt(Math.max(0.05, 1 - ((t - 0.86) / 0.16) ** 2)) : 1)
    return Array.from({ length: ribs * 2 }, (_, j) => {
      const a = (j / (ribs * 2)) * 6.283
      const e = k * (j % 2 ? 0.8 : 1.08)
      return [q[0] + (u[0] * cos(a) + v[0] * sin(a)) * e, q[1] + (u[1] * cos(a) + v[1] * sin(a)) * e, q[2] + (u[2] * cos(a) + v[2] * sin(a)) * e] as V3
    })
  })
  const c = C(0x5c8a55)
  g.grid(rows, (i: number, j: number) => {
    const q = mix(c, C(0xa8bb62), (i / n) * 0.42)
    return (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number) => ramp(q, (j % 2 ? 0.36 : 0.5) + ny * 0.22 + nz * 0.1 + nx * 0.05)
  }, { loop: true, cells: true, cap: [false, true] })
  // Thorns in pale stars along the ridges.
  for (let i = 1; i < n; i++) for (let j = 0; j < ribs; j++) {
    if (rng() < 0.35) continue
    const q = rows[i][j * 2]
    const o = q.map((a, k) => a - p[i][k]) as V3
    const l = Math.hypot(...o) || 1
    const out: V3 = [o[0] / l, o[1] / l, o[2] / l]
    for (const s of [-1, 1]) g.leaf([q, [q[0] - out[2] * 0.012, q[1] + 0.012, q[2] + out[0] * 0.012], [q[0] + out[0] * 0.075 - out[2] * 0.045 * s, q[1] + 0.03 * s + 0.02, q[2] + out[2] * 0.075 + out[0] * 0.045 * s]], [out[0], 0.5, out[2]], C(0xfbeccb))
  }
  return p[n]
}
function cactus(v: number): Geo {
  const rng = mulberry(2000 + v)
  const g = new Geo()
  const H = [2.1, 1.7, 2.35][v]
  const tops: V3[] = [column(g, [[0, -0.15, 0], [0.02, H * 0.4, 0.02], [0.05 - v * 0.04, H * 0.8, 0], [0.02, H, 0]], 0.27, 9, rng)]
  for (const [k, y, l, up] of [[[0.2, 0.75, 0.62, 0.85], [2.9, 1.05, 0.55, 0.6]], [[1.1, 0.6, 0.55, 0.75], [4.1, 0.5, 0.5, 0.5], [2.8, 0.95, 0.42, 0.4]], [[5.6, 0.9, 0.62, 0.95], [2.5, 0.65, 0.6, 1.05]]][v] as [number, number, number, number][]) {
    const [x, z] = [cos(k), sin(k)]
    tops.push(column(g, [[x * 0.12, y, z * 0.12], [x * l * 0.75, y + 0.06, z * l * 0.75], [x * l, y + up * 0.4, z * l], [x * l * 0.98, y + up, z * l * 0.98]], 0.165, 8, rng))
  }
  // Flowers for a few days in the year, which here is always.
  for (const [i, p] of tops.entries()) if (i !== 1) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.283
    const q = (r: number, d: number, y: number): V3 => [p[0] + cos(a + d) * r, p[1] + y, p[2] + sin(a + d) * r]
    g.leaf([q(0.02, 0, 0), q(0.09, 0.42, 0.06), q(0.15, 0, 0.09), q(0.09, -0.42, 0.06)], [cos(a) * 0.3, 1, sin(a) * 0.3], ramp(k % 2 ? C(0xff6a8a) : C(0xffa0a8), 0.56))
  }
  g.hull(offset(boulder(rng, 0.26, 0.16, 0.22, 5), 0.36, 0, 0.2), stonePaint(0xb0664a))
  return g
}

function datepalm(v: number): Geo {
  const rng = mulberry(2100 + v)
  const g = new Geo()
  const c = C(0xb06c4a)
  const lean = span(rng, 0.25, 0.8) * (v % 2 ? 1 : -1)
  const lz = span(rng, -0.4, 0.4)
  const n = 12
  const H = 4 + v * 0.25
  const pts = curve([[0, -0.12, 0], [lean * 0.1, H * 0.33, lz * 0.15], [lean * 0.5, H * 0.7, lz * 0.6], [lean, H, lz]], n)
  // Rings of old leaf stalks, fat at the foot and again under the crown.
  for (let i = 0; i < n; i++) {
    const t = i / n
    const r = 0.4 * (1 - t * 0.42) * (i === 0 ? 1.3 : 1) + (t > 0.8 ? 0.05 : 0)
    const [a, b] = [pts[i], pts[i + 1]]
    const ring = (p: V3, q: number): V3[] => Array.from({ length: 7 }, (_, k) => [p[0] + cos((k / 7) * 6.283 + i * 0.45) * q, p[1], p[2] + sin((k / 7) * 6.283 + i * 0.45) * q] as V3)
    g.grid([ring(a, r * 0.84), ring([b[0], b[1] + 0.04, b[2]], r * 1.1)], brushed(i % 2 ? ramp(c, 0.4) : ramp(c, 0.54), { k: 0.22, at: 0.5 }), { loop: true, cap: [false, true] })
  }
  const [tx, ty, tz] = pts[n]
  // Dates in heavy bunches.
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + v + 0.3
    const [x, z] = [tx + cos(a) * 0.42, tz + sin(a) * 0.42]
    g.strand([[tx, ty + 0.02, tz], [tx + cos(a) * 0.3, ty + 0.1, tz + sin(a) * 0.3], [x, ty - 0.12, z]], 0.035, C(0xd0963c), C(0xe8b24a), { flat: 0.9, n: 3, root: 1 })
    for (let k = 0; k < 11; k++) {
      const [px, py, pz] = [x + (rng() - 0.5) * 0.26, ty - 0.18 - rng() * 0.44, z + (rng() - 0.5) * 0.26]
      g.blob([px, py, pz], [0.05, 0.075, 0.05], ramp(mix(C(0xc25a22), C(0xf2a03a), rng()), 0.5), { detail: 0 })
    }
  }
  g.bend = (x, _y, z) => 0.04 + Math.hypot(x - tx, z - tz) * 0.07
  for (let i = 0; i < 10; i++) frond(g, [tx, ty + 0.06, tz], (i / 10) * 6.283 + rng() * 0.35, span(rng, 2.1, 2.6), span(rng, 0.45, 0.95), 1.55, 0.78, C(0x58782f), C(0xbab24a), rng, 10)
  for (let i = 0; i < 5; i++) frond(g, [tx, ty + 0.14, tz], i * 1.26 + 0.4, span(rng, 1.2, 1.55), span(rng, 0.85, 1.15), 0.45, 0.52, C(0x7f9a3c), C(0xd9ca5c), rng, 7)
  g.bend = () => 0
  return g
}

/** Layered red stone. */
function sandstone(v: number, tone = 0xb5674a): Geo {
  const rng = mulberry(2200 + v)
  const g = new Geo()
  const paint = (k: number): Paint => {
    const p = stonePaint(tone, 0, v + 40 + k)
    return (x, y, z, nx, ny, nz) => ramp(p(x, y, z, nx, ny, nz), 0.5 + (Math.floor(y * 6 + k) % 2 ? 0.05 : -0.05))
  }
  let y = 0
  for (let i = 0; i < 3; i++) {
    const w = 1 - i * 0.2
    const h = span(rng, 0.42, 0.56) * (1 - i * 0.12)
    g.hull(offset(boulder(rng, w * 0.98, h * 1.08, w * 0.84, 7), (rng() - 0.5) * 0.2, y - 0.02, (rng() - 0.5) * 0.18), paint(i))
    y += h * 0.86
  }
  g.hull(offset(boulder(rng, 0.42, 0.42, 0.36, 5), 0.88, 0, 0.45), paint(4))
  g.hull(offset(boulder(rng, 0.28, 0.24, 0.3, 5), -0.86, 0, 0.5), paint(5))
  return g
}

const BONE: Paint = (_x, y, _z, _nx, ny, nz) => ramp(mix(C(0xb0937c), C(0xf2e3c6), Math.min(1, 0.45 + y * 1.2)), 0.5 + ny * 0.2 + nz * 0.06)
function bones(v: number): Geo {
  const rng = mulberry(2300 + v)
  const g = new Geo()
  // Ribs of something that lay down here.
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    if (rng() < 0.15) continue
    const x = -0.36 + i * 0.2
    const k = 1 - Math.abs(i - 1.3) * 0.14
    g.loft(curve([[x, -0.04, s * 0.26], [x - 0.02, 0.24 * k, s * 0.3], [x - 0.06, 0.44 * k, s * 0.12]], 5).map((p, j) => ({ p, r: 0.036 - j * 0.004 })), 5, BONE, { along: true, flat: true })
  }
  for (let i = 0; i < 6; i++) g.hull(offset(stonePoints(rng, [0.07, 0.06, 0.07], 8, 0.8), -0.5 + i * 0.15, 0.03, (rng() - 0.5) * 0.04), BONE)
  // Its head, with horns.
  g.move(0.52, 0.02, 0.12, () => {
    g.hull([[-0.16, 0, -0.13], [-0.16, 0, 0.13], [-0.14, 0.22, -0.12], [-0.14, 0.22, 0.12], [0.02, 0.24, -0.1], [0.02, 0.24, 0.1], [0.34, 0.08, -0.06], [0.34, 0.08, 0.06], [0.32, 0, -0.06], [0.32, 0, 0.06]], BONE)
    for (const s of [-1, 1]) {
      g.hull([[0.0, 0.13, s * 0.112], [0.09, 0.13, s * 0.098], [0.05, 0.2, s * 0.09], [0.04, 0.16, s * 0.125]], C(0x3a2632))
      g.strand([[-0.12, 0.2, s * 0.1], [-0.16, 0.26, s * 0.28], [-0.06, 0.42, s * 0.4], [0.08, 0.5, s * 0.36]], 0.05, C(0xa98a72), C(0xf6e6c6), { flat: 0.85, n: 5, root: 1 })
    }
  }, v * 0.8 - 0.4, 0, 0.1)
  const a = v * 1.3
  g.loft([{ p: [cos(a) * 0.1 - 0.1, 0.05, 0.5], r: 0.05 }, { p: [cos(a) * 0.1 + 0.05, 0.04, 0.52], r: 0.03 }, { p: [cos(a) * 0.1 + 0.32, 0.05, 0.58], r: 0.052 }], 6, BONE, { along: true, flat: true })
  return g
}

/** Snow has settled on whatever looks up. */
export function snowed(g: Geo, from = 0.42): Geo {
  for (let i = 0; i < g.nor.length; i += 3) {
    const k = Math.min(1, Math.max(0, (g.nor[i + 1] - from) / 0.14))
    for (const [j, c] of [SNOW.r, SNOW.g, SNOW.b].entries()) g.col[i + j] += (c - g.col[i + j]) * k
  }
  return g
}
/** A sheet of snow over the top of a stone. */
function snowOn(g: Geo, r: number, y: number, seed: number) {
  g.blob([0, y, 0], [r, r * 0.26, r * 0.86], (_x, _y, _z, _nx, ny, nz) => mix(C(0x9aa0e0), SNOW, 0.5 + ny * 0.5 + nz * 0.1), { detail: 1, shape: (x, yy, z) => (yy < 0 ? 0.5 : 1) * (1 + 0.14 * sin(x * 4 + seed) + 0.1 * sin(z * 5 + seed * 2)) })
}

function frozenCrate(gone: boolean): Geo {
  const rng = mulberry(2400)
  const g = new Geo()
  const ice: Paint = (_x, y, _z, nx, ny, nz) => mix(mix(C(0x4f6cc8), C(0x9cc0fa), Math.min(1, 0.3 + y * 0.6)), C(0xf0faff), Math.max(0, ny * 0.6 + nx * 0.3 + nz * 0.15))
  if (!gone) {
    const c = crate()
    for (let i = 0; i < c.pos.length; i += 3) {
      g.pos.push(c.pos[i] * 1.05, c.pos[i + 1] * 1.05 + 0.34, c.pos[i + 2] * 1.05)
      g.nor.push(c.nor[i], c.nor[i + 1], c.nor[i + 2])
      g.col.push(c.col[i], c.col[i + 1], c.col[i + 2])
      g.sway.push(0)
      g.mat.push(0, 0)
    }
  }
  g.finish(0.6, 0.12, () => {
    if (!gone) g.hull(boulder(rng, 0.66, 0.62, 0.56, 7), ice)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + rng()
      const h = gone ? 0.16 : span(rng, 0.3, 0.72)
      g.hull(offset(boulder(rng, 0.2, h, 0.17, 5), cos(a) * 0.62, 0, sin(a) * 0.54), ice)
    }
  })
  if (!gone) g.move(0.05, 0.93, 0, () => snowOn(g, 0.36, 0, 4))
  return g
}

/** Staves and hoops, standing up. */
function cask(g: Geo, h = 0.92, r = 0.36, tone = 0x9a6a4c) {
  const n = 11
  const rows = [0.82, 0.96, 1, 0.96, 0.82].map((k, i) => Array.from({ length: n }, (_, j) => [cos((j / n) * 6.283) * r * k, (i / 4) * h, sin((j / n) * 6.283) * r * k] as V3))
  g.grid(rows, (_i: number, k: number) => ramp(C(tone), 0.32 + ((k * 7) % 5) * 0.08), { loop: true, cells: true })
  for (const f of [0.1, 0.36, 0.66, 0.9]) {
    const k = 0.82 + 0.19 * sin(f * PI)
    g.finish(0.35, 0, () => g.loft([-0.028, 0.028].map((d) => ({ p: [0, f * h + d, 0] as V3, r: r * k + 0.014 })), n, C(0x5a5674), { close: false, flat: true }))
  }
  g.loft([{ p: [0, h - 0.05, 0], r: r * 0.76 }, { p: [0, h - 0.035, 0], r: r * 0.74 }], n, ramp(C(tone), 0.62), { flat: true })
  g.box(0.02, 0.01, 0.01, C(tone), 0)
}
function barrel(v: number): Geo {
  const rng = mulberry(2500 + v)
  const g = new Geo()
  if (v === 2) g.move(0, 0.33, 0, () => g.move(0, 0, -0.46, () => cask(g), 0, PI / 2), 0.4)
  else cask(g, 0.92, 0.37, [0x9a6a4c, 0x86586a][v])
  if (v === 1) {
    // Somebody hung a rope over it.
    for (let i = 0; i < 2; i++) g.loft(Array.from({ length: 13 }, (_, k) => ({ p: [cos((k / 12) * 6.283) * 0.31, 0.95 + i * 0.05, sin((k / 12) * 6.283) * 0.31] as V3, r: 0.034 })), 4, ramp(C(0xc8a878), 0.44 + i * 0.12), { along: true, close: false, flat: true })
  }
  for (let i = 0; i < 2; i++) g.hull(offset(boulder(rng, 0.1, 0.09, 0.09, 5), 0.42 + i * 0.12, 0, 0.2 - i * 0.3), stonePaint(0x8c829a))
  return g
}

function coral(v: number, full: boolean): Geo {
  const rng = mulberry(2600 + v)
  const g = new Geo()
  const [lo, hi] = [[C(0xd8405e), C(0xff9a86)], [C(0xe07a2e), C(0xffd07a)], [C(0x9a4fd0), C(0xeaa8ff)]][v]
  g.bend = (_x, y) => y * 0.06
  const grow = (p: V3, a: number, l: number, r: number, left: number) => {
    const e: V3 = [p[0] + cos(a) * l * 0.55, p[1] + l * 0.85, p[2] + sin(a) * l * 0.55]
    g.finish(0, 0.16, () => g.loft([{ p, r, c: mix(lo, hi, p[1] * 0.8) }, { p: e, r: r * 0.7, c: mix(lo, hi, e[1] * 0.8 + 0.2) }], 5, lo, { along: true, flat: true }))
    if (left > 0) for (const s of [-1, 1]) grow(e, a + s * span(rng, 0.4, 1.1), l * 0.78, r * 0.7, left - 1)
    else g.blob(e, r * 0.95, hi, { detail: 0 })
  }
  for (let i = 0; i < (full ? 5 : 2); i++) {
    const a = (i / 5) * 6.283 + rng()
    grow([cos(a) * 0.16, -0.05, sin(a) * 0.16], a, full ? span(rng, 0.24, 0.34) : 0.12, 0.07, full ? 2 : 0)
  }
  g.bend = () => 0
  g.hull(boulder(rng, 0.42, 0.18, 0.36, 6), stonePaint(0x8a7a92))
  return g
}

function flotsam(v: number): Geo {
  const rng = mulberry(2700 + v)
  const g = new Geo()
  const wood = C(0x8f7058)
  // Broken planks, a cask or a box lying low in the water.
  for (let i = 0; i < 4; i++) g.move((rng() - 0.5) * 1.2, -0.02 + i * 0.012, (rng() - 0.5) * 1, () => g.box(span(rng, 0.8, 1.5), 0.07, 0.2, ramp(wood, 0.35 + rng() * 0.3), 0.015, true), rng() * 3)
  if (v === 0) g.move(0.1, 0.06, -0.1, () => g.move(0, 0, -0.42, () => cask(g, 0.84, 0.32, 0xa06a48), 0, PI / 2), 0.9, 0, 0.1)
  else if (v === 1) g.move(0, -0.1, 0, () => {
    g.box(0.66, 0.5, 0.52, lum(C(0xa87850), 0.9), 0.03)
    for (const s of [-1, 1]) g.move(s * 0.24, -0.01, 0, () => g.box(0.08, 0.53, 0.56, C(0xd8b88c), 0.015))
  }, 0.5, 0.16, 0.12)
  else {
    g.hull(offset(stonePoints(rng, [0.46, 0.3, 0.38], 18, 0.86), 0, 0.12, 0), (_x, y, _z, nx, ny) => ramp(C(0xc9b08a), 0.4 + ny * 0.2 + nx * 0.06 + y * 0.1))
    for (const a of [0.3, 2.4]) g.loft(Array.from({ length: 11 }, (_, k) => ({ p: [cos((k / 10) * PI) * 0.48 * cos(a), 0.12 + sin((k / 10) * PI) * 0.31, cos((k / 10) * PI) * 0.42 * sin(a)] as V3, r: 0.025 })), 4, C(0x7a5a44), { along: true, flat: true })
  }
  return g
}

/** The top of a mast, all that still looks out of the water. */
function sunken(): Geo {
  const rng = mulberry(2800)
  const g = new Geo()
  g.loft([{ p: [-0.5, -3, 0.1], r: 0.15 }, { p: [0, 0.2, 0], r: 0.12 }, { p: [0.3, 1.9, -0.04], r: 0.09 }], 6, brushed(C(0x7a5a4a), { k: 0.24, at: 0.5 }), { flat: true })
  g.loft([{ p: [-0.66, 1.02, 0.4], r: 0.05 }, { p: [1, 1.36, -0.46], r: 0.045 }], 5, C(0x8a6a54), { along: true, flat: true })
  g.bend = (_x, y) => Math.max(0, 1.3 - y) * 0.16
  for (let i = 0; i < 6; i++) {
    const at = (f: number, d: number): V3 => [-0.6 + f * 1.55, 1.02 + f * 0.33 - d, 0.38 - f * 0.82]
    const l = span(rng, 0.45, 1.05)
    const w = 0.86 / 6
    const f = (i + 0.5) / 6
    g.leaf([at(f - w / 2, 0), at(f + w / 2, 0), at(f + w * 0.4, l), at(f - w * 0.42, l * 0.86)], [0.45, 0.5, 0.7], ramp(i % 2 ? C(0xb8a894) : C(0x9c5a5a), 0.4 + rng() * 0.2))
  }
  g.bend = () => 0
  for (let i = 0; i < 4; i++) g.move(cos(i * 1.7) * 0.8, 0, sin(i * 1.7) * 0.7, () => g.box(span(rng, 0.5, 1), 0.06, 0.17, ramp(C(0x8f7058), 0.36 + rng() * 0.28), 0.015, true), rng() * 3)
  return g
}

/** Two rows of red stones that cross, on earth that has been turned before. */
function cross(): Geo {
  const rng = mulberry(2900)
  const g = new Geo()
  g.blob([0, -0.04, 0], [0.78, 0.13, 0.7], (_x, _y, _z, _nx, ny) => ramp(C(0x9a6a50), 0.32 + ny * 0.3), { detail: 1 })
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const u = -0.62 + (i / 6) * 1.24
    g.hull(offset(boulder(rng, 0.11, 0.12, 0.1, 5), u * 0.8, 0.05 * (1 - Math.abs(u)), u * 0.72 * s), (_x, _y, _z, nx, ny) => ramp(C(0xc23f34), 0.4 + ny * 0.24 + nx * 0.06))
  }
  return g
}

/** What is in here. */
export const WILD: NodeKind[] = ['cactus', 'datepalm', 'sandRock', 'goldRock', 'sulfurRock', 'dryGrass', 'bones', 'snowpine', 'iceRock', 'frostRock', 'snowbush', 'frozenCrate', 'barrel', 'coral', 'flotsam', 'sunken', 'cross']
/** The model of a thing, whole or worked out. Null when nothing is left. */
export function wildOf(kind: NodeKind, v: number, gone: boolean): Geo | null {
  switch (kind) {
    case 'cactus': return gone ? stump(kind, v) : cactus(v)
    case 'datepalm': return gone ? stump(kind, v) : datepalm(v)
    case 'sandRock': return gone ? rubble(v, 0xb5674a) : sandstone(v)
    case 'goldRock': return gone ? rubble(v, 0xa85c46) : veined(v + 11, 0xa0584a, [0xffd257, 0xf0b63a, 0xffeaa6], 0.95)
    case 'sulfurRock': return gone ? rubble(v, 0xc2a04a) : sulfur(v)
    case 'dryGrass': return fiber(v + 5, !gone, [0xa8742e, 0xeab84e, 0xffe9a6])
    case 'bones': return gone ? null : bones(v)
    case 'snowpine': return gone ? stump(kind, v) : pine(v, SNOW)
    case 'iceRock': return gone ? rubble(v, 0xa9bcf0) : spikes(v + 11, 0x5f86e0, 0xeefaff, 0x8a86b4, 0.7, 0.16)
    case 'frostRock': {
      if (gone) return rubble(v, 0x7a749c)
      return snowed(veined(v + 15, 0x635d8c, [0x9fd8ff, 0x6fb0f0, 0xdcf6ff], 0.95), 0.5)
    }
    case 'snowbush': {
      const g = bush(v, !gone, green(0xc9d8e8, 0x6f9494, 0x456474, 0x2a3450), [0xd9c6f4, 0xffffff])
      for (const [x, y, z, r] of [[0.02, 0.86, 0, 0.32], [0.42, 0.56, 0.24, 0.2], [-0.42, 0.6, 0.14, 0.2]]) g.move(x, y, z, () => snowOn(g, r, 0, v + x * 9))
      return g
    }
    case 'frozenCrate': return frozenCrate(gone)
    case 'barrel': return gone ? null : barrel(v)
    case 'coral': return coral(v, !gone)
    case 'flotsam': return gone ? null : flotsam(v)
    case 'sunken': return gone ? null : sunken()
    case 'cross': return gone ? null : cross()
    default: return null
  }
}
/** A mound that the ground has sweated out, bright yellow. */
function sulfur(v: number): Geo {
  const rng = mulberry(2350 + v)
  const g = new Geo()
  g.hull(boulder(rng, 0.62, 0.42, 0.54, 7), stonePaint(0xb07a48))
  g.finish(0.25, 0.1, () => {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + rng() * 0.6
      const d = Math.sqrt(i / 13) * 0.56
      const h = span(rng, 0.26, 0.52) * (1.25 - d)
      g.move(cos(a) * d, 0.24 * (1 - d), sin(a) * d, () => {
        const p: V3[] = []
        for (let k = 0; k < 5; k++) {
          const b = (k / 5) * 6.283 + rng() * 0.4
          p.push([cos(b) * 0.13, -0.1, sin(b) * 0.13], [cos(b) * 0.14, h * 0.55, sin(b) * 0.14], [cos(b) * 0.07, h, sin(b) * 0.07])
        }
        g.hull(p, (_x, y, _z, nx, ny, nz) => mix(mix(C(0xb8882a), C(0xe8cc34), Math.min(1, 0.3 + y)), C(0xfff7a8), Math.max(0, ny * 0.6 + nx * 0.25 + nz * 0.15)))
      }, 0, sin(a) * d * 0.9, -cos(a) * d * 0.9)
    }
  })
  return g
}


