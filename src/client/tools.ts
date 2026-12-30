// Tools and small things, coloured by what they were made of.

import * as THREE from 'three'
import { mulberry } from '../sim/rng.ts'
import { ITEMS, item, type ItemId, type Stack } from '../sim/data.ts'
import { crest } from './gear.ts'
import { C, Geo, mix, ramp, type V3 } from './geo.ts'

const WOODS: Partial<Record<ItemId, number>> = { branch: 0x8f6a48, birch: 0xeadcbc, oak: 0x9c6335, pine: 0xc4824e, palm: 0xbfa170, spruce: 0xc9c2dc, moonwood: 0xd4ccff, duskwood: 0xb04a3c, heartwood: 0xd8583c }
/** Woods that still have some light in them. */
const ALIVE: Partial<Record<ItemId, number>> = { moonwood: 0.1, heartwood: 0.42 }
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
  star: { body: 0xf0962c, edge: 0xfff0b8, shine: 0.3, glow: 1.5 },
  sandstone: { body: 0xb8623f, edge: 0xf0b080, shine: 0, glow: 0 },
  ice: { body: 0x5f98ec, edge: 0xe4f7ff, shine: 0.65, glow: 0.22 },
  gold: { body: 0xd88d1c, edge: 0xfff0a0, shine: 0.95, glow: 0.05 },
  frostIron: { body: 0x5f84cc, edge: 0xeaf9ff, shine: 0.9, glow: 0.16 },
  sting: { body: 0x5c1d38, edge: 0xc8506c, shine: 0.7, glow: 0.06 },
  wormTooth: { body: 0xcf9c66, edge: 0xfff0d2, shine: 0.45, glow: 0 },
  ivory: { body: 0xdcc39a, edge: 0xfffaec, shine: 0.5, glow: 0 },
  sharkTooth: { body: 0xb9b5c6, edge: 0xfbf7f0, shine: 0.55, glow: 0 },
  frostHeart: { body: 0x3fb0f0, edge: 0xd4fbff, shine: 0.3, glow: 1.5 },
  coral: { body: 0xd2435c, edge: 0xffb09c, shine: 0.2, glow: 0.2 },
  moonstone: { body: 0x8d84f2, edge: 0xf4f0ff, shine: 0.35, glow: 0.8 },
  sunhorn: { body: 0xf0a034, edge: 0xfff6d2, shine: 0.5, glow: 1 },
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
  const wob = id === 'branch' ? 0.013 : id === 'heartwood' ? 0.012 : 0.004
  const n = 6
  g.finish(0, ALIVE[id] ?? 0, () => g.loft(Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return { p: [(rng() - 0.5) * wob * 2, (rng() - 0.5) * wob * 2, from + (to - from) * t] as V3, r: r * (0.96 + 0.16 * t), c: ramp(c, 0.42 + (i % 2) * 0.14) }
  }), 6, c, { along: true, flat: true }))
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
  const wild = id === 'crystal' || id === 'obsidian' || id === 'star'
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

/** Two limbs that bend back towards the archer. Held in the left hand; the string is drawn apart, since it moves. */
export const BOW = { tip: [0, 0.2, 0.74] as V3 }
function bow(g: Geo, id: ItemId, head: ItemId) {
  const c = id === 'birch' ? C(0xe9dcc4) : mix(woodColor(id), C(0x5a2a30), 0.24)
  const f = finishOf(head)
  wrap(g, -0.085, 0.085, 0.029, HIDE, 5)
  for (const k of [1, -1]) {
    // A stiff handle, a deep belly, and ears that turn away again.
    const at: [number, number, number][] = [[0.07, 0, 0.026], [0.18, -0.045, 0.034], [0.34, -0.035, 0.033], [0.5, 0.05, 0.028], [0.64, 0.155, 0.022], [0.74, 0.2, 0.018], [0.83, 0.18, 0.012]]
    g.loft(at.map(([z, y, r], i) => ({ p: [0, y, z * k] as V3, r: [r * 0.62, r] as [number, number], c: ramp(c, 0.42 + (i % 2) * 0.18) })), 6, c, { along: true, flat: true })
    g.finish(0.8, 0, () => g.hull([[0.016, 0.135, k * 0.62], [-0.016, 0.135, k * 0.62], [0, 0.215, k * 0.7], [0, 0.1, k * 0.7], [0.012, 0.2, k * 0.8], [-0.012, 0.2, k * 0.8], [0, 0.13, k * 0.93]], (_x, _y, _z, nx, ny) => ramp(f.edge, 0.5 + ny * 0.26 + nx * 0.1)))
    wrap(g, k > 0 ? 0.2 : -0.26, k > 0 ? 0.26 : -0.2, 0.042, CORD, 2)
    g.move(0, -0.042, k * 0.3, () => g.finish(f.shine, f.glow * 0.5, () => g.hull([[0.024, 0, 0], [-0.024, 0, 0], [0, 0.02, 0.05], [0, 0.02, -0.05], [0, -0.03, 0]], (_x, _y, _z, nx, ny) => ramp(GOLD, 0.5 + ny * 0.3 + nx * 0.12))))
  }
}
/** The end of a fishing rod. */
export const ROD_TIP: V3 = [0, 0.16, 1.72]
/** Where the stone of a staff sits, and the light it gives. */
export const STAFF_TIP = 0.98
export const STAFF_LIGHT: Partial<Record<ItemId, number>> = { crystal: 0x6fd8ff, obsidian: 0xff7a2a, copper: 0xb58cff, bone: 0x7dffb0, star: 0xffc46a, coral: 0x8dffb4, frostHeart: 0x9fecff, moonstone: 0xb8acff, sunhorn: 0xffcf7a }
/** Stones whose own colour shows through the light they give. */
const CLEAR = new Set<ItemId>(['crystal', 'star', 'frostHeart', 'coral', 'moonstone', 'sunhorn'])
/** A long shaft that ends in two horns, with the stone hanging between them. */
function staff(g: Geo, id: ItemId, handleId: ItemId) {
  const f = finishOf(id)
  const light = C(STAFF_LIGHT[id] ?? 0x6fd8ff)
  const c = handleId === 'birch' ? C(0xe9dcc4) : mix(woodColor(handleId), C(0x5a3040), 0.22)
  handle(g, handleId, -0.84, 0.74, 0.0215)
  wrap(g, -0.1, 0.1, 0.0275, HIDE, 5)
  wrap(g, -0.5, -0.38, 0.0275, HIDE, 3)
  ferrule(g, -0.86, -0.8, 0.032, GOLD)
  ferrule(g, 0.66, 0.735, 0.036, GOLD)
  for (const [a, L] of [[0, 1], [Math.PI, 1], [Math.PI / 2, 0.62], [-Math.PI / 2, 0.62]]) {
    const p = (r: number, z: number): V3 => [Math.sin(a) * r, Math.cos(a) * r, 0.72 + z * L]
    g.loft([{ p: p(0.012, 0), r: 0.024 }, { p: p(0.085, 0.07), r: 0.024 }, { p: p(0.135, 0.18), r: 0.02 }, { p: p(0.12, 0.31), r: 0.014 }, { p: p(0.06, 0.41), r: 0.003 }], 5, ramp(c, 0.6), { along: true, flat: true })
  }
  // The stone.
  g.finish(0.35, id === 'obsidian' || id === 'bone' || id === 'copper' ? 0.5 : Math.max(0.8, f.glow), () => g.move(0, 0, STAFF_TIP, () => {
    const ring = (z: number, r: number): V3[] => Array.from({ length: 6 }, (_, i) => [Math.sin((i / 6) * 6.283) * r, Math.cos((i / 6) * 6.283) * r, z])
    g.grid([ring(-0.13, 0.008), ring(-0.05, 0.06), ring(0.035, 0.07), ring(0.17, 0.004)], (i: number, k: number) => ramp(mix(CLEAR.has(id) ? f.body : light, CLEAR.has(id) ? f.edge : C(0xfff0d8), (k % 3) * 0.24), 0.46 + (i % 2) * 0.16 + (k % 2) * 0.12), { loop: true, cells: true })
  }))
  g.finish(0.7, 0, () => { for (const k of [1, -1]) g.move(0, k * 0.135, 0.9, () => g.hull([[0.018, 0, 0], [-0.018, 0, 0], [0, k * 0.03, 0], [0, 0, 0.03], [0, 0, -0.03]], (_x, _y, _z, nx, ny) => ramp(GOLD, 0.5 + ny * 0.3 + nx * 0.1))) })
}

/** An arrow along +z, the middle of it at the origin. */
export function arrowGeo(head: ItemId = 'flint') {
  const g = new Geo()
  const f = finishOf(head)
  g.loft([{ p: [0, 0, -0.42], r: 0.011 }, { p: [0, 0, 0.36], r: 0.011 }], 5, C(0xc79a62), { along: true, flat: true })
  g.finish(f.shine, f.glow, () => g.hull([[0.04, 0, 0.35], [-0.04, 0, 0.35], [0, 0.013, 0.37], [0, -0.013, 0.37], [0, 0, 0.52]], (_x, _y, _z, nx, ny) => ramp(f.edge, 0.55 + ny * 0.25 + nx * 0.1)))
  for (const a of [0, 2.094, 4.189]) g.leaf([[0, 0, -0.43], [Math.sin(a) * 0.055, Math.cos(a) * 0.055, -0.46], [Math.sin(a) * 0.055, Math.cos(a) * 0.055, -0.3], [0, 0, -0.22]], [Math.cos(a), -Math.sin(a), 0], C(0xf0e4cc))
  return g.build()
}

/** Which hand holds it. */
export const inLeft = (s: Stack | null) => s?.id === 'bow'
/** Things one takes in both hands when it matters, and how far up the shaft the other hand goes. */
export const secondHold = (s: Stack | null): number | null => (s?.id === 'hammer' ? -0.28 : s?.id === 'rod' ? -0.2 : s?.id === 'spear' ? 0.42 : s?.id === 'staff' ? -0.42 : s?.id === 'pick' ? -0.16 : null)

/** Handles point forward (+z) from a hand that hangs down. */
export function toolGeo(s: Stack): THREE.BufferGeometry | null {
  const g = new Geo()
  const parts = s.make?.parts ?? ((s.id === 'bow' ? ['oak', 'flint', 'fiber'] : ['stone', 'branch', 'fiber']) as ItemId[])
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
  } else if (s.id === 'rod') {
    // Springy, with a red grip and rings for the line.
    const c = a === 'birch' ? C(0xe9dcc4) : mix(woodColor(a), C(0x5a3040), 0.18)
    const at = (t: number): V3 => [0, 0.16 * t ** 2.2, -0.34 + t * (ROD_TIP[2] + 0.34)]
    g.loft(Array.from({ length: 9 }, (_, i) => ({ p: at(i / 8), r: 0.023 * (1 - (i / 8) * 0.74), c: ramp(c, 0.42 + (i % 2) * 0.18) })), 6, c, { along: true, flat: true })
    wrap(g, -0.22, 0.12, 0.0285, C(0xa3322c), 6)
    ferrule(g, 0.13, 0.155, 0.031, GOLD)
    ferrule(g, -0.36, -0.325, 0.032, GOLD)
    g.finish(0.8, 0, () => { for (const t of [0.45, 0.68, 0.86, 1]) g.move(...at(t), () => g.box(0.012, 0.05 - t * 0.02, 0.012, GOLD, 0.003, true)) })
  } else if (s.id === 'sword') sword(g, a, b, 0.86, 0.054)
  else if (s.id === 'twin') sword(g, a, b, 0.68, 0.062)
  else if (s.id === 'hammer') hammer(g, a, b)
  else if (s.id === 'bow') bow(g, a, b)
  else if (s.id === 'staff') staff(g, a, b)
  else if (s.id === 'torch') {
    handle(g, a, -0.2, 0.42, 0.0235)
    wrap(g, 0.3, 0.5, 0.05, C(0x4a3428), 4)
    ferrule(g, 0.285, 0.31, 0.056, C(0x4c4660))
    ferrule(g, 0.485, 0.505, 0.058, C(0x4c4660))
    g.finish(0, 1.6, () => g.blob([0, 0, 0.52], [0.036, 0.036, 0.04], C(0xff8a2a), { detail: 0, flat: true }))
  } else return null
  return g.build()
}
/** Small things that only come out for the work at hand. */
export type Prop = 'hoe' | 'ladle' | 'mallet' | 'needle' | 'brush' | 'none'
/** How far up the shaft the left hand goes, for those that take two. */
export const PROP_HOLD: Partial<Record<Prop, number>> = { hoe: 0.4 }
export function heldGeo(p: Prop): THREE.BufferGeometry {
  const g = new Geo()
  if (p === 'hoe') {
    handle(g, 'birch', -0.42, 0.92, 0.0205)
    ferrule(g, 0.84, 0.93, 0.03, C(0x5c5a72))
    g.finish(0.7, 0, () => g.hull([[-0.085, -0.02, 0.9], [0.085, -0.02, 0.9], [-0.085, 0.0, 0.93], [0.085, 0.0, 0.93], [-0.11, -0.26, 0.85], [0.11, -0.26, 0.85], [-0.11, -0.265, 0.865], [0.11, -0.265, 0.865]], C(0x8f8bae)))
  } else if (p === 'ladle') {
    handle(g, 'oak', -0.1, 0.52, 0.015)
    g.move(0, -0.03, 0.56, () => g.grid([0.075, 0.062, 0.02].map((r, i) => Array.from({ length: 7 }, (_, k): V3 => [Math.cos((k / 7) * Math.PI * 2) * r, 0.035 - i * 0.034, Math.sin((k / 7) * Math.PI * 2) * r])), ramp(woodColor('oak'), 0.55), { loop: true, cap: [false, true] }))
  } else if (p === 'mallet') {
    handle(g, 'oak', -0.12, 0.34, 0.017)
    wrap(g, -0.05, 0.07, 0.021, HIDE, 3)
    g.finish(0.9, 0, () => {
      g.move(0, -0.012, 0.34, () => g.box(0.062, 0.17, 0.068, C(0x77738f), 0.012, true))
      g.move(0, -0.1, 0.34, () => g.box(0.074, 0.024, 0.08, C(0xa9a5c4), 0.008, true))
    })
  } else if (p === 'brush') {
    handle(g, 'birch', -0.13, 0.17, 0.0095)
    ferrule(g, 0.16, 0.2, 0.0135, C(0xb98a4a))
    // Thick hair, still wet at the tip.
    g.loft([{ p: [0, 0, 0.198], r: [0.016, 0.011] }, { p: [0, 0, 0.23], r: [0.023, 0.014] }, { p: [0, 0, 0.262], r: [0.017, 0.01], c: C(0xc23c30) }, { p: [0, 0, 0.292], r: [0.002, 0.002], c: C(0xc23c30) }], 7, C(0x5a3a30), { flat: true })
  } else if (p === 'needle') g.finish(1, 0.1, () => g.move(0, 0, 0.09, () => g.box(0.006, 0.006, 0.12, C(0xe6e4f2), 0.001, true)))
  return g.build()
}
/** What goes in the other hand. */
export const otherHand = (s: Stack): THREE.BufferGeometry | null => (s.id === 'twin' ? toolGeo(s) : null)
