// Tools and small things, coloured by what they were made of.

import * as THREE from 'three'
import { mulberry } from '../sim/rng.ts'
import { ITEMS, item, type ItemId, type Stack } from '../sim/data.ts'
import { crest } from './gear.ts'
import { C, Geo, curve, lum, mix, ramp, type V3 } from './geo.ts'

const WOODS: Partial<Record<ItemId, number>> = { branch: 0x8f6a48, birch: 0xeadcbc, oak: 0x9c6335, pine: 0xc4824e, palm: 0xbfa170 }
export const woodColor = (id: ItemId) => C(WOODS[id] ?? ITEMS[id].color)
const CORD = C(0xcfc27c)

/** How a blade of each material takes the light. */
const FINISH: Partial<Record<ItemId, { body: number; edge: number; shine: number; glow: number }>> = {
  stone: { body: 0x7d7a8c, edge: 0xc4bdc4, shine: 0, glow: 0 },
  flint: { body: 0x4d4b60, edge: 0xa9a3b8, shine: 0.25, glow: 0 },
  obsidian: { body: 0x2b2140, edge: 0x8a72c4, shine: 0.95, glow: 0 },
  bone: { body: 0xcdb994, edge: 0xf6ecd8, shine: 0, glow: 0 },
  copper: { body: 0xb8683c, edge: 0xffc991, shine: 0.85, glow: 0 },
  iron: { body: 0x5c5a86, edge: 0xd8cfe4, shine: 0.9, glow: 0 },
  crystal: { body: 0x1f9fe0, edge: 0xb8f6ff, shine: 0.2, glow: 1.35 },
}
const finishOf = (id: ItemId) => {
  const f = FINISH[id]
  const base = C(item(id).color)
  return f ? { body: C(f.body), edge: C(f.edge), shine: f.shine, glow: f.glow } : { body: base, edge: mix(base, C(0xffffff), 0.4), shine: 0, glow: 0 }
}
const GOLD = C(0xd9a24c)
const HIDE = C(0x6b3a30)

/** A handle along +z, held near the origin. Six-sided, a little thicker towards the head. */
function handle(g: Geo, id: ItemId, from: number, to: number, r = 0.021) {
  const c = id === 'birch' ? C(0xe9dcc4) : mix(woodColor(id), C(0x5a3040), 0.22)
  const rng = mulberry(id.length * 7 + 3)
  const wob = id === 'branch' ? 0.013 : 0.004
  const n = 6
  g.loft(Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return { p: [(rng() - 0.5) * wob * 2, (rng() - 0.5) * wob * 2, from + (to - from) * t] as V3, r: r * (0.96 + 0.16 * t), c: ramp(c, 0.42 + (i % 2) * 0.14) }
  }), 6, c, { along: true, flat: true })
  g.move(0, 0, from - 0.004, () => g.blob([0, 0, 0], [r * 1.35, r * 1.35, r * 1.1], ramp(c, 0.36), { detail: 0, flat: true }))
}
/** Leather or cord wound round, as one thick faceted sleeve with grooves. */
function wrap(g: Geo, z0: number, z1: number, r: number, c: THREE.Color, n = 5) {
  const rows: V3[][] = []
  for (let i = 0; i < n; i++) for (const [t, q] of [[0.04, 0.9], [0.18, 1.04], [0.82, 1.04], [0.96, 0.9]]) {
    const z = z0 + ((i + t) / n) * (z1 - z0)
    rows.push(Array.from({ length: 7 }, (_, k) => [Math.cos((k / 7) * Math.PI * 2) * r * q, Math.sin((k / 7) * Math.PI * 2) * r * q, z + Math.cos((k / 7) * Math.PI * 2) * 0.006]))
  }
  g.grid(rows, (x: number, y: number, _z: number, _nx: number, ny: number) => ramp(c, 0.5 + ny * 0.26 + (x + y) * 0.5), { loop: true, cap: [true, true] })
}
/** A band of metal around the handle. */
function ferrule(g: Geo, z0: number, z1: number, r: number, c: THREE.Color, sides = 6) {
  const ring = (z: number, q: number): V3[] => Array.from({ length: sides }, (_, k) => [Math.cos((k / sides) * Math.PI * 2) * r * q, Math.sin((k / sides) * Math.PI * 2) * r * q, z])
  g.finish(0.8, 0, () => g.grid([ring(z0, 0.86), ring(z0 + 0.004, 1), ring(z1 - 0.004, 1), ring(z1, 0.86)], (_x, _y, _z, _nx, ny) => ramp(c, 0.52 + ny * 0.28), { loop: true, cap: [true, true] }))
}

/** A flat chipped or forged head: corners in the y-z plane, thickness along x. The rim is drawn thin and light. */
function slab(g: Geo, id: ItemId, pts: [number, number][], thick: number, bevel: number, o: { hub?: [number, number] } = {}) {
  const f = finishOf(id)
  const metal = id === 'copper' || id === 'iron'
  const cy = o.hub?.[0] ?? pts.reduce((a, p) => a + p[0], 0) / pts.length
  const cz = o.hub?.[1] ?? pts.reduce((a, p) => a + p[1], 0) / pts.length
  const rng = mulberry(pts.length * 13 + id.length)
  const inner = pts.map(([y, z]) => {
    const l = Math.hypot(y - cy, z - cz) || 1
    const k = Math.max(0.25, 1 - bevel / l) * (metal ? 1 : 0.92 + rng() * 0.12)
    return [cy + (y - cy) * k, cz + (z - cz) * k] as [number, number]
  })
  g.finish(f.shine, f.glow, () => {
    const n = pts.length
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const q = (p: [number, number], x: number): V3 => [x * s, p[0], p[1]]
      const tone = metal ? 0 : (rng() - 0.5) * 0.26
      g.face([q(pts[i], 0), q(pts[k], 0), q(inner[k], thick / 2), q(inner[i], thick / 2)], (_x, _y, _z, _nx, ny, nz) => ramp(f.edge, 0.5 + ny * 0.24 + nz * 0.08 + tone), [0, cy, cz])
      g.face([[0, cy, cz].map((v, a) => (a === 0 ? (thick / 2) * 1.12 * s : v)) as V3, q(inner[i], thick / 2), q(inner[k], thick / 2)], (_x, _y, _z, _nx, ny) => ramp(f.body, 0.5 + ny * 0.3 + tone), [0, cy, cz])
    }
  })
}

/** A blade along +z: two bevelled edges and a dark middle. Crystal grows teeth and shines. */
function sword(g: Geo, id: ItemId, handleId: ItemId, len: number, wide: number) {
  const f = finishOf(id)
  const wild = id === 'crystal' || id === 'obsidian'
  const metal = id === 'iron' || id === 'copper'
  const guard = metal ? f.edge : id === 'crystal' ? C(0x2b6fc4) : C(0x8d6a4a)
  wrap(g, -0.1, 0.085, 0.0215, handleId === 'birch' ? C(0xcbb591) : HIDE, 5)
  g.finish(0.85, 0, () => {
    g.move(0, 0, -0.128, () => g.hull([[0, 0.034, 0], [0, -0.034, 0], [0.026, 0, 0], [-0.026, 0, 0], [0, 0, -0.036], [0, 0.014, 0.03], [0, -0.014, 0.03], [0.014, 0, 0.03], [-0.014, 0, 0.03]], (_x, _y, _z, nx, ny) => ramp(GOLD, 0.5 + ny * 0.3 + nx * 0.1)))
    // Guard with raised ends.
    for (const k of [1, -1]) g.hull([[0.024, 0, 0.082], [-0.024, 0, 0.082], [0.024, 0, 0.126], [-0.024, 0, 0.126], [0.017, k * 0.1, 0.1], [-0.017, k * 0.1, 0.1], [0.017, k * 0.1, 0.142], [-0.017, k * 0.1, 0.142], [0, k * 0.138, 0.15], [0, k * 0.128, 0.182]], (_x, _y, _z, nx, ny) => ramp(guard, 0.5 + ny * 0.3 + nx * 0.12))
    g.move(0, 0, 0.106, () => { for (const k of [1, -1]) g.hull([[k * 0.024, 0.024, 0], [k * 0.024, -0.024, 0], [k * 0.024, 0, 0.024], [k * 0.024, 0, -0.024], [k * 0.038, 0, 0]], id === 'crystal' ? C(0xbdf7ff) : C(0xb5322a)) })
  })
  const shape: [number, number][] = wild
    ? [[0, 0.7], [0.05, 1.28], [0.14, 0.82], [0.3, 0.9], [0.36, 1.3], [0.46, 0.86], [0.64, 0.94], [0.7, 1.26], [0.8, 0.84], [0.9, 0.56], [1, 0]]
    : metal ? [[0, 0.82], [0.03, 1.04], [0.4, 0.94], [0.8, 0.9], [0.9, 0.74], [1, 0]] : [[0, 0.7], [0.12, 1.1], [0.3, 0.86], [0.5, 1.02], [0.7, 0.82], [0.88, 0.64], [1, 0]]
  const T = wild ? 0.02 : 0.0145
  const rows = shape.map(([t, w]) => {
    const z = 0.118 + t * len
    const W = Math.max(0.0015, w * wide)
    const x = w === 0 ? 0.001 : T
    return [[0, W], [x, W * 0.42], [x, -W * 0.42], [0, -W], [-x, -W * 0.42], [-x, W * 0.42]].map(([a, b]) => [a, b, z] as V3)
  })
  const rng = mulberry(17)
  const tones = Array.from({ length: 80 }, () => (rng() - 0.5) * (metal ? 0.04 : 0.24))
  g.finish(f.shine, f.glow, () => g.grid(rows, (i: number, k: number) => (_x: number, _y: number, _z: number, _nx: number, ny: number) => {
    const mid = k === 1 || k === 4
    return ramp(mid ? f.body : f.edge, (mid ? 0.5 : 0.54) + ny * 0.2 + tones[i * 6 + k])
  }, { loop: true, cells: true, cap: [true, false] }))
  if (metal) g.finish(0, 0, () => { for (const k of [1, -1]) g.face([[k * (T + 0.0008), 0.008, 0.14], [k * (T + 0.0008), -0.008, 0.14], [k * (T + 0.0004), -0.004, 0.118 + len * 0.62], [k * (T + 0.0004), 0.004, 0.118 + len * 0.62]], ramp(f.body, 0.1), [0, 0, 0.3]) })
}

/** A block to end arguments with. */
function hammer(g: Geo, id: ItemId, handleId: ItemId) {
  const f = finishOf(id)
  const metal = id === 'iron' || id === 'copper'
  handle(g, handleId, -0.5, 0.94, 0.026)
  wrap(g, -0.34, -0.12, 0.0315, HIDE, 5)
  wrap(g, -0.075, 0.12, 0.0315, HIDE, 5)
  ferrule(g, 0.58, 0.64, 0.042, metal ? GOLD : C(0x4a4458))
  const band = metal ? GOLD : id === 'crystal' ? C(0x3a3460) : C(0x4c4660)
  // Two faces, along y, with a waist between them.
  const ring = (y: number, hx: number, hz: number, c: number): V3[] => ([[1, c], [c, 1], [-c, 1], [-1, c], [-1, -c], [-c, -1], [c, -1], [1, -c]] as [number, number][]).map(([x, z]) => [x * hx, y, 0.8 + z * hz])
  const rng = mulberry(5)
  const jag = () => (metal ? 1 : 0.93 + rng() * 0.12)
  g.finish(f.shine, f.glow * 0.75, () => {
    for (const k of [1, -1]) {
      g.grid([ring(k * 0.055, 0.088, 0.1, 0.6), ring(k * 0.09, 0.118, 0.13, 0.62), ring(k * 0.19, 0.126 * jag(), 0.14 * jag(), 0.66), ring(k * 0.225, 0.104 * jag(), 0.116 * jag(), 0.6)], (_x, _y, _z, _nx, ny, nz) => ramp(f.body, 0.5 + ny * 0.28 + nz * 0.08), { loop: true, cap: [false, true] })
      g.grid([ring(k * 0.205, 0.121, 0.134, 0.64), ring(k * 0.21, 0.112, 0.124, 0.62), ring(k * 0.236, 0.092, 0.102, 0.56)], (_x, _y, _z, _nx, ny, nz) => ramp(f.edge, 0.48 + ny * 0.26 + nz * 0.1), { loop: true, cap: [false, true] })
    }
  })
  g.finish(0.8, 0, () => g.grid([ring(-0.066, 0.092, 0.104, 0.6), ring(-0.06, 0.104, 0.116, 0.6), ring(0.06, 0.104, 0.116, 0.6), ring(0.066, 0.092, 0.104, 0.6)], (_x, _y, _z, _nx, ny, nz) => ramp(band, 0.5 + ny * 0.26 + nz * 0.12), { loop: true, cap: [true, true] }))
  for (const k of [1, -1]) crest(g, (x, y) => [k * 0.1055, y * 0.046, 0.8 + x * 0.05], metal ? C(0x4a2f2a) : C(0xe8dcc4), [0, 0, 0.8])
  g.finish(0.8, 0, () => g.move(0, 0, 0.92, () => g.hull([[-0.03, -0.03, 0], [0.03, -0.03, 0], [0.03, 0.03, 0], [-0.03, 0.03, 0], [0, 0, 0.07]], (_x, _y, _z, nx, ny) => ramp(band, 0.55 + ny * 0.3 + nx * 0.1))))
}

/** Handles point forward (+z) from a hand that hangs down. */
export function toolGeo(s: Stack): THREE.BufferGeometry | null {
  const g = new Geo()
  const parts = s.make?.parts ?? (['stone', 'branch', 'fiber'] as ItemId[])
  const [a, b] = parts
  if (s.id === 'axe') {
    handle(g, b, -0.2, 0.62)
    wrap(g, -0.075, 0.09, 0.0265, HIDE, 4)
    slab(g, a, [[0.075, 0.44], [0.085, 0.56], [-0.06, 0.575], [-0.15, 0.64], [-0.225, 0.68], [-0.262, 0.52], [-0.232, 0.36], [-0.14, 0.4], [-0.06, 0.425]], 0.062, 0.052, { hub: [-0.06, 0.505] })
    wrap(g, 0.4, 0.448, 0.036, CORD, 2)
    wrap(g, 0.565, 0.6, 0.033, CORD, 2)
  } else if (s.id === 'pick') {
    handle(g, b, -0.2, 0.62, 0.0225)
    wrap(g, -0.075, 0.09, 0.028, HIDE, 4)
    slab(g, a, [[0, 0.62], [0.13, 0.6], [0.26, 0.53], [0.37, 0.4], [0.22, 0.465], [0.1, 0.49], [0, 0.49], [-0.1, 0.49], [-0.22, 0.465], [-0.37, 0.4], [-0.26, 0.53], [-0.13, 0.6]], 0.074, 0.034, { hub: [0, 0.555] })
    wrap(g, 0.47, 0.62, 0.043, CORD, 4)
  } else if (s.id === 'spear') {
    handle(g, b, -0.92, 0.84, 0.0195)
    wrap(g, -0.09, 0.1, 0.0255, HIDE, 5)
    slab(g, a, [[0, 1.26], [0.056, 1.04], [0.072, 0.92], [0.03, 0.86], [0.018, 0.8], [-0.018, 0.8], [-0.03, 0.86], [-0.072, 0.92], [-0.056, 1.04]], 0.044, 0.026, { hub: [0, 0.98] })
    wrap(g, 0.74, 0.83, 0.03, CORD, 4)
    for (const [k, L] of [[1, 0.2], [-1, 0.15]]) g.strand([[k * 0.018, -0.012, 0.77], [k * 0.05, -0.07, 0.72], [k * 0.036, -L, 0.7]], 0.02, C(0xb5322a), C(0xd9553c), { flat: 0.3, n: 3, up: [0, 0, 1], root: 0.8 })
  } else if (s.id === 'sword') sword(g, a, b, 0.86, 0.054)
  else if (s.id === 'twin') sword(g, a, b, 0.68, 0.062)
  else if (s.id === 'hammer') hammer(g, a, b)
  else if (s.id === 'torch') {
    handle(g, a, -0.2, 0.42, 0.0235)
    wrap(g, 0.3, 0.5, 0.05, C(0x4a3428), 4)
    ferrule(g, 0.285, 0.31, 0.056, C(0x4c4660))
    ferrule(g, 0.485, 0.505, 0.058, C(0x4c4660))
    g.finish(0, 1.6, () => g.blob([0, 0, 0.52], [0.036, 0.036, 0.04], C(0xff8a2a), { detail: 0, flat: true }))
  } else return null
  return g.build()
}
/** What goes in the other hand. */
export const otherHand = (s: Stack): THREE.BufferGeometry | null => (s.id === 'twin' ? toolGeo(s) : null)

// ------------------------------------------------------ models for the item icons

const lump = (g: Geo, p: V3, r: number, c: THREE.Color, seed: number, sq = 0.78) => {
  const rng = mulberry(seed)
  const pts: V3[] = []
  for (let i = 0; i < 15; i++) {
    const a = rng() * 6.283
    const y = rng() * 2 - 1
    const s = Math.sqrt(1 - y * y)
    const k = r * (0.86 + rng() * 0.2)
    pts.push([p[0] + Math.cos(a) * s * k, p[1] + y * k * sq, p[2] + Math.sin(a) * s * k])
  }
  g.hull(pts, (_x, _y, _z, _nx, ny, nz) => lum(c, 0.86 + ny * 0.26 + nz * 0.1))
}
function log(g: Geo, id: ItemId, p: V3, len: number, r: number, ry: number) {
  const c = woodColor(id)
  const bark = id === 'birch' ? C(0xf3eee1) : id === 'oak' ? C(0x7d5a3e) : id === 'pine' ? C(0xa8643f) : C(0xa88860)
  g.move(p[0], p[1], p[2], () => {
    g.loft([{ p: [0, 0, -len / 2], r }, { p: [0, 0, len / 2], r }], 10, bark, { along: true, close: false })
    for (const k of [-1, 1]) {
      g.loft([{ p: [0, 0, (k * len) / 2], r: r * 0.99, c: lum(c, 0.92) }, { p: [0, 0, (k * len) / 2 + k * 0.006], r: r * 0.86, c: mix(c, C(0xfff0d0), 0.35) }, { p: [0, 0, (k * len) / 2 + k * 0.007], r: r * 0.5, c }, { p: [0, 0, (k * len) / 2 + k * 0.008], r: r * 0.3, c: mix(c, C(0xfff0d0), 0.35) }], 10, c, { along: true })
    }
    if (id === 'birch') for (let i = 0; i < 6; i++) g.move(Math.sin(i * 2.1) * r * 0.99, Math.cos(i * 2.1) * r * 0.99, -len * 0.36 + i * len * 0.14, () => g.box(0.09, 0.012, 0.025, C(0x453c36), 0.003, true), 0, 0, -i * 2.1)
  }, ry)
}
function hide(g: Geo, c: THREE.Color, fur: boolean) {
  const pts: [number, number][] = [[0, 0.52], [0.13, 0.42], [0.42, 0.5], [0.36, 0.26], [0.27, 0.02], [0.44, -0.3], [0.2, -0.32], [0.05, -0.5], [-0.05, -0.5], [-0.2, -0.32], [-0.44, -0.3], [-0.27, 0.02], [-0.36, 0.26], [-0.42, 0.5], [-0.13, 0.42]]
  const mid: V3 = [0, 0.1, 0]
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
    const n: V3 = [(p[0] + q[0]) * 0.4, 0.9, (p[1] + q[1]) * 0.4]
    g.leaf([mid, [q[0] * 0.8, 0.07, q[1] * 0.8], [p[0] * 0.8, 0.07, p[1] * 0.8]], n, lum(c, 1.08))
    g.leaf([[p[0] * 0.8, 0.07, p[1] * 0.8], [q[0] * 0.8, 0.07, q[1] * 0.8], [q[0], 0.015, q[1]], [p[0], 0.015, p[1]]], n, fur ? mix(c, C(0xffffff), 0.3) : lum(c, 0.8))
  }
  if (fur) {
    const rng = mulberry(9)
    for (let i = 0; i < 60; i++) {
      const a = rng() * 6.283
      const d = rng() * 0.3
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d]
      g.leaf([[x - 0.02, 0.09, z], [x + 0.02, 0.09, z], [x + (rng() - 0.5) * 0.05, 0.13, z + 0.07]], [0, 1, 0.3], mix(c, C(0xffffff), rng() * 0.5))
    }
  }
}
function flower(g: Geo, c: THREE.Color) {
  const st = C(0x5f9a45)
  for (const [x, z, h, s] of [[0, 0, 0.62, 1], [0.17, 0.08, 0.46, 0.8], [-0.16, 0.1, 0.42, 0.75]]) {
    g.loft(curve([[x * 0.2, 0, z * 0.2], [x * 0.7, h * 0.5, z * 0.7], [x, h, z]], 4).map((p) => ({ p, r: 0.014 })), 5, st, { along: true })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283
      const [s1, c1] = [Math.sin(a), Math.cos(a)]
      const L = 0.16 * s
      g.leaf([[x, h, z], [x + (s1 * 0.6 - c1 * 0.38) * L, h + 0.03, z + (c1 * 0.6 + s1 * 0.38) * L], [x + s1 * L, h + 0.045, z + c1 * L], [x + (s1 * 0.6 + c1 * 0.38) * L, h + 0.03, z + (c1 * 0.6 - s1 * 0.38) * L]], [s1 * 0.3, 0.95, c1 * 0.3], i % 2 ? c : lum(c, 1.14))
    }
    g.blob([x, h + 0.02, z], [0.045 * s, 0.035 * s, 0.045 * s], C(0xffd75e), { detail: 1 })
  }
  for (const k of [-1, 1]) g.leaf([[0, 0.04, 0], [k * 0.12, 0.16, 0.05], [k * 0.24, 0.12, 0.08], [k * 0.12, 0.06, 0.1]], [0, 1, 0.2], C(0x74b354))
}
function bottleOf(g: Geo, c: THREE.Color) {
  const glass = C(0xbfe0dc)
  g.loft([{ p: [0, 0, 0], r: 0.13, c: lum(c, 0.8) }, { p: [0, 0.03, 0], r: 0.17, c }, { p: [0, 0.2, 0], r: 0.18, c: lum(c, 1.15) }, { p: [0, 0.25, 0], r: 0.17, c: glass }, { p: [0, 0.34, 0], r: 0.09, c: glass }, { p: [0, 0.42, 0], r: 0.065, c: glass }, { p: [0, 0.44, 0], r: 0.08, c: glass }], 12, c)
  g.loft([{ p: [0, 0.43, 0], r: 0.055, c: C(0xb98a58) }, { p: [0, 0.52, 0], r: 0.06, c: C(0xd1a26d) }], 9, C(0xb98a58))
}

const FOOD: Partial<Record<ItemId, (g: Geo, p: V3, s: number) => void>> = {
  berry: (g, p, s) => {
    for (const [x, y, z] of [[0, 0, 0], [0.08, 0.03, 0.04], [-0.06, 0.05, 0.05], [0.02, 0.09, 0]]) g.blob([p[0] + x * s, p[1] + y * s, p[2] + z * s], 0.065 * s, (_x, yy) => mix(C(0xa31e3a), C(0xf0566a), (yy - p[1]) * 5 + 0.3), { detail: 1 })
  },
  mushroom: (g, p, s) => {
    g.loft([{ p: [p[0], p[1] - 0.07 * s, p[2]], r: 0.05 * s }, { p: [p[0], p[1] + 0.05 * s, p[2]], r: 0.04 * s }], 8, C(0xf3e6cf))
    g.blob([p[0], p[1] + 0.06 * s, p[2]], [0.13 * s, 0.085 * s, 0.13 * s], C(0xc9754b), { detail: 2, shape: (_x, y) => (y < 0 ? 0.75 : 1) })
  },
  coconut: (g, p, s) => {
    g.blob(p, 0.12 * s, C(0x7f5636), { detail: 2 })
    g.blob([p[0], p[1] + 0.05 * s, p[2] + 0.05 * s], 0.085 * s, C(0xf7f3e8), { detail: 2 })
  },
  meat: (g, p, s) => {
    g.blob(p, [0.13 * s, 0.1 * s, 0.12 * s], (_x, y) => mix(C(0x7e3f24), C(0xc97a48), (y - p[1]) * 5 + 0.5), { detail: 2, shape: (x, y, z) => 1 + 0.1 * Math.sin(x * 5 + y * 4 + z * 3) })
  },
}

/** A small model for the bag, drawn once into a picture. */
export function iconGeo(s: Pick<Stack, 'id' | 'make'>): Geo | THREE.BufferGeometry {
  const g = new Geo()
  const id = s.id
  const c = C(item(id).color)
  const parts = s.make?.parts
  switch (id) {
    case 'branch':
      for (const [x, y, r] of [[-0.09, 0.05, 0.3], [0.08, 0.05, -0.25], [0, 0.13, 0.05]]) {
        g.loft(curve([[x - Math.sin(r) * 0.5, y, -0.5], [x + 0.03, y + 0.02, 0], [x + Math.sin(r) * 0.5, y, 0.5]], 5).map((p, i) => ({ p, r: 0.05 - i * 0.003 })), 7, lum(C(0x8f6a48), 0.9 + y), { along: true })
        g.loft([{ p: [x, y + 0.02, 0.12], r: 0.022 }, { p: [x + 0.14, y + 0.12, 0.24], r: 0.012 }], 5, C(0x9b7450), { along: true })
      }
      break
    case 'birch': case 'oak': case 'pine': case 'palm':
      log(g, id, [-0.16, 0.14, 0], 0.85, 0.14, 0.04)
      log(g, id, [0.15, 0.14, 0.03], 0.85, 0.14, -0.05)
      log(g, id, [0, 0.385, -0.02], 0.85, 0.14, 0.02)
      break
    case 'stone': case 'flint': case 'obsidian': case 'ore':
      lump(g, [-0.13, 0.17, 0.02], 0.25, c, 3 + id.length)
      lump(g, [0.2, 0.13, 0.1], 0.18, lum(c, 1.08), 9 + id.length)
      lump(g, [0.06, 0.1, -0.22], 0.15, lum(c, 0.94), 13)
      if (id === 'ore') for (const [x, y, z] of [[-0.12, 0.33, 0.12], [-0.24, 0.2, 0.18], [0.2, 0.22, 0.2], [0.02, 0.15, 0.22], [0.26, 0.12, 0.24]]) lump(g, [x, y, z], 0.065, C(0xf2955c), Math.round(x * 90 + 40))
      break
    case 'bone':
      for (const r of [0.6, -0.6]) g.move(0, 0.08 + (r > 0 ? 0.08 : 0), 0, () => {
        g.loft([{ p: [0, 0, -0.36], r: 0.05 }, { p: [0, 0, 0], r: 0.04 }, { p: [0, 0, 0.36], r: 0.05 }], 8, c, { along: true })
        for (const k of [-1, 1]) for (const q of [-1, 1]) g.blob([q * 0.045, 0, k * 0.39], 0.068, c, { detail: 1 })
      }, r)
      break
    case 'copper':
      for (const [x, y, z, r] of [[-0.14, 0, 0, 0.1], [0.16, 0, 0.02, -0.08], [0, 0.17, 0, 0.5]]) g.move(x, y, z, () => g.hull([[-0.12, 0, -0.24], [0.12, 0, -0.24], [0.12, 0, 0.24], [-0.12, 0, 0.24], [-0.085, 0.15, -0.2], [0.085, 0.15, -0.2], [0.085, 0.15, 0.2], [-0.085, 0.15, 0.2]], (_x, _y, _z, _nx, ny) => lum(c, 0.86 + ny * 0.3)), r)
      break
    case 'fiber':
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 6.283
        const r = 0.04 + (i % 3) * 0.035
        const t = lum(C(0xb9c46c), 0.85 + (i % 4) * 0.1)
        g.loft(curve([[Math.cos(a) * r * 2.6, Math.sin(a) * r * 1.6 + 0.2, -0.46], [Math.cos(a) * r, Math.sin(a) * r + 0.17, 0], [Math.cos(a) * r * 2.4, Math.sin(a) * r * 1.6 + 0.2, 0.46]], 4).map((p, k) => ({ p, r: k === 0 || k === 4 ? 0.008 : 0.017 })), 4, t, { along: true })
      }
      g.loft([{ p: [0, 0.17, -0.05], r: 0.13 }, { p: [0, 0.17, 0.05], r: 0.13 }], 10, C(0xd9604a), { along: true })
      break
    case 'hideRabbit': case 'hideDeer': case 'hideBoar': case 'hideWolf':
      hide(g, c, id !== 'hideDeer')
      if (id === 'hideDeer') for (const [x, z] of [[0.1, 0.1], [-0.12, 0.16], [-0.06, -0.12], [0.14, -0.16], [0.02, 0.26]]) g.blob([x, 0.1, z], [0.025, 0.006, 0.025], C(0xf3e2c4), { detail: 1 })
      break
    case 'berry': FOOD.berry!(g, [0, 0.12, 0], 2.3); g.leaf([[0, 0.4, 0], [0.12, 0.45, 0.05], [0.25, 0.4, 0.1], [0.12, 0.38, 0.12]], [0, 1, 0.2], C(0x6fae4c)); g.leaf([[0, 0.4, 0], [-0.12, 0.45, 0.02], [-0.24, 0.42, 0.06], [-0.12, 0.38, 0.1]], [0, 1, 0.2], C(0x82bf58)); break
    case 'mushroom': FOOD.mushroom!(g, [0.04, 0.2, 0], 2.3); FOOD.mushroom!(g, [-0.24, 0.12, 0.12], 1.4); break
    case 'coconut':
      g.blob([-0.07, 0.24, -0.04], 0.25, (_x, y) => mix(C(0x6b4528), C(0x9a6c45), y * 2), { detail: 2 })
      g.move(0.2, 0.14, 0.17, () => {
        g.blob([0, 0, 0], 0.17, C(0x7f5636), { detail: 2, shape: (_x, y) => (y > 0.1 ? 0.35 : 1) })
        g.loft([{ p: [0, 0.015, 0], r: 0.165, c: C(0x7f5636) }, { p: [0, 0.03, 0], r: 0.15, c: C(0xfdfaf0) }, { p: [0, -0.01, 0], r: 0.1, c: C(0xe6f2ee) }], 14, C(0xfdfaf0))
      }, 0, 0.5)
      break
    case 'meat':
      g.blob([0, 0.17, 0], [0.33, 0.17, 0.26], (x, y) => mix(C(0xb8404c), C(0xe98a86), y * 2 + Math.sin(x * 16) * 0.18), { detail: 2, shape: (x, _y, z) => 1 + 0.12 * Math.sin(x * 4 + z * 3) })
      g.loft([{ p: [0.2, 0.18, 0.04], r: 0.045 }, { p: [0.45, 0.22, 0.12], r: 0.035 }], 7, C(0xf5eeda), { along: true })
      for (const k of [-1, 1]) g.blob([0.47, 0.225 + k * 0.03, 0.12], 0.05, C(0xf5eeda), { detail: 1 })
      break
    case 'skewer': {
      const list = parts ?? ['meat', 'mushroom']
      g.move(0, 0.12, 0, () => {
        g.loft([{ p: [0, 0, -0.55], r: 0.014 }, { p: [0, 0, 0.55], r: 0.018 }], 6, C(0xc79a62), { along: true })
        ;[list[0], list[1], list[0], list[1]].forEach((q, i) => FOOD[q]?.(g, [0, 0.01, -0.36 + i * 0.22], 1))
      }, 0.7)
      break
    }
    case 'flowerRed': case 'flowerBlue': case 'flowerYellow': flower(g, c); break
    case 'dyeRed': case 'dyeBlue': case 'dyeYellow': case 'dyeWhite': case 'dyeInk': case 'dyeJade': bottleOf(g, C(item(id).dye!)); break
    case 'bandage':
      g.loft([{ p: [-0.16, 0.2, 0], r: 0.2 }, { p: [0.16, 0.2, 0], r: 0.2 }], 16, C(0xe9ecc9), { along: true })
      for (const k of [-1, 1]) g.loft([{ p: [k * 0.162, 0.2, 0], r: 0.15, c: C(0xc9d09a) }, { p: [k * 0.166, 0.2, 0], r: 0.09, c: C(0xe9ecc9) }, { p: [k * 0.168, 0.2, 0], r: 0.04, c: C(0xb5bd84) }], 14, C(0xc9d09a), { along: true })
      g.leaf([[-0.16, 0.02, 0.1], [0.16, 0.02, 0.1], [0.16, 0.01, 0.46], [-0.16, 0.01, 0.46]], [0, 1, 0.2], C(0xf3f5da))
      break
    case 'grass': case 'leather': case 'hood': case 'cape': case 'hat': case 'pack': {
      const main = s.make?.dye !== undefined ? C(s.make.dye) : parts ? C(item(parts[0]).color) : c
      const trim = lum(main, 0.7)
      if (id === 'hat') {
        g.loft([[0.46, 0], [0.42, 0.025], [0.3, 0.05], [0.235, 0.07], [0.2, 0.14], [0.17, 0.22], [0.09, 0.27], [0.01, 0.28]].map(([r, y], i) => ({ p: [0, y, 0] as V3, r, c: lum(C(0xe6cc7e), 0.88 + (i % 2) * 0.14) })), 22, main)
        g.loft([{ p: [0, 0.075, 0], r: 0.245, c: C(0xc75a43) }, { p: [0, 0.125, 0], r: 0.218, c: C(0xc75a43) }], 20, C(0xc75a43), { close: false })
      } else if (id === 'cape') {
        for (let i = 0; i < 9; i++) {
          const x = (i - 4) * 0.075
          const w = 0.045
          const dz = Math.cos(i * 1.6) * 0.03
          g.leaf([[x * 0.6 - w * 0.6, 0.62, dz * 0.3], [x * 0.6 + w * 0.6, 0.62, dz * 0.3], [x * 1.3 + w * 1.35, 0.03, dz + 0.12], [x * 1.3 - w * 1.35, 0.03, dz + 0.12]], [i % 2 ? 0.45 : -0.45, 0.25, 0.85], i % 2 ? main : lum(main, 0.9))
        }
        g.loft([{ p: [-0.2, 0.62, 0], r: 0.045 }, { p: [0, 0.65, 0.03], r: 0.055 }, { p: [0.2, 0.62, 0], r: 0.045 }], 8, mix(trim, C(0xffffff), 0.15), { along: true })
        g.blob([0, 0.63, 0.08], 0.04, C(0xe2b25a), { detail: 1 })
      } else if (id === 'hood') {
        g.blob([0, 0.27, 0], [0.24, 0.27, 0.25], (_x, y) => lum(main, 0.72 + y * 0.7), { detail: 2 })
        g.blob([0, 0.24, 0.12], [0.165, 0.2, 0.15], lum(main, 0.32), { detail: 2 })
        g.loft([{ p: [0, 0.1, 0], r: [0.2, 0.18] }, { p: [0, 0.0, 0], r: [0.34, 0.27] }], 16, lum(main, 0.92))
      } else if (id === 'pack') {
        g.move(0, 0, 0, () => {
          g.box(0.46, 0.46, 0.24, lum(main, 0.94), 0.07)
          g.move(0, 0.34, 0.01, () => g.box(0.49, 0.19, 0.28, main, 0.07))
          g.move(0, 0.06, 0.12, () => g.box(0.3, 0.2, 0.08, lum(main, 0.84), 0.03))
          for (const k of [-1, 1]) g.move(k * 0.12, 0.24, 0.145, () => g.box(0.04, 0.18, 0.03, lum(main, 0.55), 0.01))
          g.loft([{ p: [-0.26, 0.57, 0], r: 0.075 }, { p: [0.26, 0.57, 0], r: 0.075 }], 10, C(0xb4694c), { along: true })
        })
      } else if (id === 'grass') {
        for (let r = 0; r < 3; r++) for (let i = 0; i < 20; i++) {
          const a = (i / 20) * 6.283
          const R = 0.12 + r * 0.045
          const y = 0.62 - r * 0.17
          const col = lum(C(0xb7c069), 0.8 + ((i * 7 + r) % 5) * 0.09)
          g.leaf([[Math.sin(a - 0.13) * R, y, Math.cos(a - 0.13) * R * 0.75], [Math.sin(a + 0.13) * R, y, Math.cos(a + 0.13) * R * 0.75], [Math.sin(a) * (R + 0.1), y - 0.27, Math.cos(a) * (R + 0.1) * 0.75]], [Math.sin(a), 0.4, Math.cos(a)], col)
        }
      } else {
        g.loft([{ p: [0, 0.0, 0], r: [0.25, 0.15], c: trim }, { p: [0, 0.05, 0], r: [0.25, 0.15], c: main }, { p: [0, 0.3, 0], r: [0.2, 0.125], c: main }, { p: [0, 0.52, 0], r: [0.25, 0.14], c: lum(main, 1.06) }, { p: [0, 0.6, 0], r: [0.19, 0.11], c: main }, { p: [0, 0.62, 0], r: [0.1, 0.08], c: trim }], 16, main)
        for (const k of [-1, 1]) g.loft([{ p: [k * 0.2, 0.55, 0], r: 0.085 }, { p: [k * 0.33, 0.4, 0.02], r: 0.082 }, { p: [k * 0.38, 0.28, 0.04], r: 0.078, c: trim }, { p: [k * 0.385, 0.265, 0.042], r: 0.06, c: lum(trim, 0.6) }], 10, lum(main, 0.94), { along: true })
        g.loft([{ p: [0, 0.27, 0], r: [0.215, 0.138], c: trim }, { p: [0, 0.33, 0], r: [0.212, 0.136], c: trim }], 16, trim, { close: false })
        g.move(0, 0.3, 0.14, () => g.box(0.07, 0.07, 0.02, C(0xe2b25a), 0.01, true))
        for (let i = 0; i < 3; i++) g.move(0, 0.42 + i * 0.06, 0.14, () => g.box(0.09, 0.016, 0.016, C(0xf0e6cc), 0.004, true), 0, 0, i % 2 ? 0.4 : -0.4)
      }
      break
    }
    case 'axe': case 'pick': case 'spear': case 'torch': case 'sword': case 'twin': case 'hammer': return toolGeo({ id, n: 1, make: s.make })!
  }
  return g
}
/** How an icon is turned towards the viewer. */
export const iconTurn = (id: ItemId): [number, number, number] =>
  id === 'spear' ? [Math.PI / 2, 0, -0.78] : ['axe', 'pick', 'torch', 'sword', 'twin', 'hammer'].includes(id) ? [Math.PI / 2, 0, -0.62] : item(id).kind === 'mat' && item(id).tags?.includes('hide') ? [0.95, 0.3, 0] : [0.42, 0.62, 0]
