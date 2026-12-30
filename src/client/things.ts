// Small models of everything one can carry, drawn once into pictures for the bag.
// Clothes and arms are the very shapes people wear and hold.

import * as THREE from 'three'
import { lerp, mulberry } from '../sim/rng.ts'
import { item, type ItemId, type Stack } from '../sim/data.ts'
import { moonlit, wearOf, type Wear } from './body.ts'
import { Figure, Shape, weightsOf } from './figure.ts'
import { crest, gearBody, gearHead, gearPack } from './gear.ts'
import { C, Geo, brushed, curve, lump, mix, planes, ramp, tufts, type V3 } from './geo.ts'
import { barley, bowl, coins, fish, isFish, loaf, pearl, pumpkin, rodPicture } from './goods.ts'
import { arrowGeo, BOW, toolGeo } from './tools.ts'
import { bill, cactusPiece, datePiece, fin, nutPiece, snowberryPiece, ware } from './wares.ts'
import { cap } from './glades.ts'

const TAU = Math.PI * 2
const RED = C(0xb5322a)
const CREAM = C(0xf3e4c6)

const BARK: Partial<Record<ItemId, number>> = { birch: 0xddd2c4, oak: 0x7a4f40, pine: 0x9c573c, palm: 0xb07c56, spruce: 0x8a88ac, moonwood: 0xc4baf0, duskwood: 0x6a3648 }
/** What runs through each kind of ore, and what it runs through: rock, vein, shine, glow. */
const ORES: Partial<Record<ItemId, [number, number, number, number]>> = { ore: [0x8f7a72, 0xe8854a, 0.85, 0], ironOre: [0x5d5570, 0xb9c0e4, 0.85, 0], goldOre: [0x9a5a48, 0xffcf45, 0.9, 0.12], frostOre: [0x5c5a8c, 0xbfeaff, 0.8, 0.3] }
/** Bars: the metal, its lit edge, glow. */
const BARS: Partial<Record<ItemId, [number, number, number]>> = { copper: [0xe08a4e, 0xffc991, 0], iron: [0x7a7698, 0xd8cfe4, 0], gold: [0xe9a326, 0xfff2a8, 0.05], frostIron: [0x7f9fd8, 0xecfaff, 0.14] }
const HEART: Partial<Record<ItemId, number>> = { birch: 0xf2deb6, oak: 0xcf9a62, pine: 0xe5a868, palm: 0xe6c088, spruce: 0xeadfe8, moonwood: 0xb8d6ff, duskwood: 0xff7a56 }
function log(g: Geo, id: ItemId, p: V3, len: number, r: number, ry: number, seed: number) {
  const bark = C(BARK[id]!)
  const heart = C(HEART[id]!)
  const rng = mulberry(seed)
  const n = 8
  const jit = Array.from({ length: n }, () => 0.94 + rng() * 0.12)
  const ring = (z: number, q: number): V3[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU) * r * q * jit[i], Math.cos((i / n) * TAU) * r * q * jit[i], z])
  const tone = Array.from({ length: 80 }, () => (rng() - 0.5) * 0.2)
  g.move(p[0], p[1], p[2], () => {
    const rows = id === 'palm'
      ? [-0.5, -0.27, -0.265, 0, 0.005, 0.27, 0.275, 0.5].map((t, i) => ring(t * len, i % 2 ? 0.88 : 1.05))
      : [-0.5, -0.17, 0.2, 0.5].map((t) => ring(t * len, 0.97 + rng() * 0.06))
    g.grid(rows, (i: number, k: number) => (_x: number, _y: number, _z: number, _nx: number, ny: number) => ramp(bark, 0.46 + ny * 0.26 + tone[i * n + k]), { loop: true, cells: true })
    for (const k of [-1, 1]) {
      const z = (k * len) / 2
      g.grid([ring(z, 1.0), ring(z + k * 0.004, 0.84), ring(z + k * 0.005, 0.56), ring(z + k * 0.005, 0.48), ring(z + k * 0.005, 0.2)], (i: number) => ramp(i === 0 ? mix(bark, heart, 0.35) : heart, [0.4, 0.62, 0.36, 0.56, 0.4][i]), { loop: true, cells: true, cap: [false, true], mid: [0, 0, 0] })
    }
    if (id === 'birch' || id === 'moonwood') for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      g.move(Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95, (((i * 0.37) % 1) - 0.5) * len * 0.8, () => g.box(0.07 + (i % 3) * 0.02, 0.014, 0.026, C(id === 'birch' ? 0x4a3a3e : 0x6a5cb0), 0.004, true), 0, 0, -a)
    }
  }, ry)
}

/** A skin laid flat: legs out, the spine darker, the edges pale. */
function hide(g: Geo, id: ItemId) {
  const c = C(item(id).color)
  const fur = id !== 'hideDeer' && id !== 'hideSeal' && id !== 'hideShark'
  const half: [number, number][] = [[0, 0.56], [0.085, 0.53], [0.13, 0.42], [0.25, 0.38], [0.39, 0.47], [0.48, 0.39], [0.42, 0.22], [0.37, 0.02], [0.4, -0.18], [0.49, -0.36], [0.4, -0.45], [0.24, -0.38], [0.1, -0.42], [0.045, -0.58]]
  const ring = [...half, ...half.slice(1).reverse().map(([x, z]) => [-x, z] as [number, number])]
  const rng = mulberry(id.length + 4)
  const edge: V3[] = []
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    const m = fur ? 4 : 2
    for (let k = 0; k < m; k++) {
      const t = k / m
      const out = fur ? (k % 2 ? 1.07 + rng() * 0.05 : 0.95) : 1
      edge.push([lerp(p[0], q[0], t) * out, 0.01, lerp(p[1], q[1], t) * out])
    }
  })
  const at = (q: number, y: number) => edge.map(([x, , z]) => [x * q, y + 0.03 * Math.sin(x * 9 + z * 7) * q, z * q] as V3)
  const tone = [0.2, 0.34, 0.5, 0.72]
  const pale = fur ? mix(c, C(0xe9dccb), 0.45) : mix(c, C(0xfbe6bd), 0.5)
  g.grid([at(0.1, 0.115), at(0.4, 0.1), at(0.7, 0.075), at(0.9, 0.045), at(1, 0.012)], (i: number, k: number) => ramp(i === 3 ? pale : c, tone[i] + ((k * 7 + i * 3) % 5) * 0.035), { loop: true, cells: true, mid: [0, -2, 0], cap: [true, false] })
  if (id === 'hideFox') brush(g)
  if (id === 'hideShark') fin(g)
  else if (!fur) for (const [x, z] of [[0.12, 0.12], [-0.13, 0.2], [-0.08, -0.12], [0.17, -0.16], [0.02, 0.3], [-0.2, -0.24], [0.2, 0.26]]) g.move(x, 0.105, z, () => g.box(0.045, 0.01, 0.045, C(id === 'hideSeal' ? 0x4f5a70 : 0xf6e4c2), 0.004, true), 0.7)
}

/** The brush of a fox, with an ember at its end. */
function brush(g: Geo) {
  const c = C(item('hideFox').color)
  const at = (t: number): V3 => [0.02 + (1 - Math.cos(t * 1.9)) * 0.27, 0.06, -0.42 - Math.sin(t * 1.9) * 0.4]
  const along = (t: number): V3 => {
    const [a, b] = [at(t - 0.02), at(t + 0.02)]
    return [(b[0] - a[0]) / 0.04, 0, (b[2] - a[2]) / 0.04]
  }
  g.loft(Array.from({ length: 9 }, (_, i) => ({ p: at(i / 8), r: [0.07, 0.1, 0.125, 0.14, 0.145, 0.135, 0.11, 0.07, 0.01][i] })), 7, (_x, _y, _z, nx, ny) => ramp(c, 0.4 + ny * 0.26 + nx * 0.12), { along: true, flat: true })
  // Hair that stands away from it, and embers where it ends.
  for (let i = 0; i < 26; i++) {
    const t = 0.12 + (i / 26) * 0.86
    const [p, d] = [at(t), along(t)]
    const k = i % 2 ? 1 : -1
    const l = Math.hypot(d[0], d[2])
    const [ux, uz] = [d[0] / l, d[2] / l]
    const w = [0.1, 0.13, 0.14, 0.12, 0.06][Math.min(4, Math.floor(t * 5))]
    const hot = t > 0.68
    const tip: V3 = [p[0] - uz * k * w * 1.25 + ux * 0.16, p[1] + 0.02, p[2] + ux * k * w * 1.25 + uz * 0.16]
    g.finish(0, hot ? 0.55 : 0, () => g.strand([[p[0] - uz * k * w * 0.5, p[1] + 0.05, p[2] + ux * k * w * 0.5], [p[0] - uz * k * w * 1.05 + ux * 0.06, p[1] + 0.05, p[2] + ux * k * w * 1.05 + uz * 0.06], tip], 0.05, ramp(hot ? C(0xffb03c) : c, 0.36 + (i % 3) * 0.14), hot ? C(0xfff0b0) : mix(c, C(0xffd9a0), 0.4), { flat: 0.4, n: 3, up: [0, 1, 0], root: 0.7 }))
  }
}

function flower(g: Geo, c: THREE.Color) {
  const st = C(0x6f7f30)
  for (const [x, z, h, s] of [[0, 0, 0.62, 1.12], [0.19, 0.08, 0.45, 0.9], [-0.18, 0.1, 0.4, 0.84]]) {
    g.loft(curve([[x * 0.2, 0, z * 0.2], [x * 0.7, h * 0.5, z * 0.7], [x, h, z]], 3).map((p) => ({ p, r: 0.017 })), 4, st, { along: true, flat: true })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + x
      const [s1, c1] = [Math.sin(a), Math.cos(a)]
      const L = 0.17 * s
      const P = (r: number, w: number, y: number): V3 => [x + (s1 * r - c1 * w) * L, h + y, z + (c1 * r + s1 * w) * L]
      // Each petal is folded along its middle.
      g.face([P(0, 0, 0), P(0.62, 0.42, 0.045), P(1.05, 0, 0.03)], ramp(c, 0.66), [x, h - 1, z])
      g.face([P(0, 0, 0), P(0.62, -0.42, 0.045), P(1.05, 0, 0.03)], ramp(c, 0.4), [x, h - 1, z])
    }
    g.blob([x, h + 0.025, z], [0.05 * s, 0.035 * s, 0.05 * s], planes(C(0xf0b640)), { detail: 0, flat: true })
  }
  for (const k of [-1, 1]) {
    g.face([[0, 0.03, 0], [k * 0.13, 0.17, 0], [k * 0.29, 0.13, 0.08]], ramp(C(0x8a9238), 0.62), [0, -1, 0])
    g.face([[0, 0.03, 0], [k * 0.15, 0.06, 0.12], [k * 0.29, 0.13, 0.08]], ramp(C(0x8a9238), 0.4), [0, -1, 0])
  }
}

function bottle(g: Geo, c: THREE.Color, glow = 0) {
  const n = 8
  const ring = (r: number, y: number): V3[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU + 0.2) * r, y, Math.cos((i / n) * TAU + 0.2) * r])
  const glass = C(0xb9b3d6)
  g.finish(0.5, 0.05 + glow, () => g.grid([ring(0.13, 0), ring(0.185, 0.045), ring(0.2, 0.2), ring(0.178, 0.262)], planes(c, 0.1), { loop: true, cap: [true, false] }))
  g.finish(0.55, 0, () => g.grid([ring(0.178, 0.262), ring(0.1, 0.35), ring(0.07, 0.4), ring(0.07, 0.43), ring(0.092, 0.436), ring(0.092, 0.46)], planes(glass, 0.1), { loop: true, cap: [false, true] }))
  g.grid([ring(0.058, 0.455), ring(0.066, 0.55)], planes(C(0xc08a52), 0.1), { loop: true, cap: [false, true] })
  g.grid([ring(0.084, 0.375), ring(0.098, 0.38), ring(0.098, 0.4), ring(0.084, 0.405)], planes(RED, 0.1), { loop: true })
}

/** One mouthful, as it sits on a skewer or lies in a heap. */
const FOOD: Partial<Record<ItemId, (g: Geo, p: V3, s: number) => void>> = {
  berry: (g, p, s) => {
    for (const [x, y, z, r] of [[0, 0, 0, 1], [0.1, 0.02, 0.05, 0.86], [-0.08, 0.05, 0.06, 0.9], [0.02, 0.11, 0, 0.82]]) g.blob([p[0] + x * s, p[1] + y * s, p[2] + z * s], 0.072 * s * r, planes(C(0xc22a40), 0.24), { detail: 1, flat: true })
  },
  mushroom: (g, p, s) => {
    const n = 9
    const ring = (r: number, y: number): V3[] => Array.from({ length: n }, (_, i) => [p[0] + Math.sin((i / n) * TAU) * r * s, p[1] + y * s, p[2] + Math.cos((i / n) * TAU) * r * s])
    g.grid([ring(0.052, -0.085), ring(0.042, 0), ring(0.048, 0.05)], planes(C(0xf0dfc2), 0.12), { loop: true, cap: [true, false] })
    g.grid([ring(0.03, 0.035), ring(0.128, 0.03)], planes(C(0xd8b48c), 0.1), { loop: true, mid: [p[0], p[1] + s, p[2]] })
    g.grid([ring(0.128, 0.03), ring(0.14, 0.055), ring(0.108, 0.115), ring(0.05, 0.148)], planes(C(0xc26a42), 0.2), { loop: true, cap: [false, true] })
    for (const [a, q] of [[0.4, 0.105], [2.2, 0.1], [4.1, 0.11], [5.4, 0.06]]) g.move(p[0] + Math.sin(a) * q * s, p[1] + (0.14 - q * 0.45) * s, p[2] + Math.cos(a) * q * s, () => g.box(0.03 * s, 0.012 * s, 0.03 * s, CREAM, 0.003, true), a, 0.5)
  },
  coconut: (g, p, s) => {
    g.blob(p, 0.125 * s, planes(C(0x7a4c34), 0.24), { detail: 1, flat: true })
    g.blob([p[0], p[1] + 0.055 * s, p[2] + 0.05 * s], 0.088 * s, planes(C(0xf7efdf), 0.08), { detail: 1, flat: true })
  },
  nut: nutPiece,
  glowcap: (g, p, s) => g.move(p[0], p[1] - 0.12 * s, p[2], () => cap(g, 0, 0, 0.32 * s, mulberry(3), { wide: 0.56, lean: 0.04, sides: 7 })),
  meat: (g, p, s) => lumpAt(g, p, 0.13 * s, C(0xa85a38)),
  pumpkin: (g, p, s) => lumpAt(g, p, 0.125 * s, C(0xe8832c)),
  cactus: (g, p, s) => cactusPiece(g, [p[0], p[1] - 0.1 * s, p[2]], 0.34 * s, false),
  date: (g, p, s) => { for (const [x, y, z] of [[0, 0, 0], [0.09, 0.02, 0.04], [-0.05, 0.05, 0.07]]) datePiece(g, [p[0] + x * s, p[1] + y * s, p[2] + z * s], 0.86 * s) },
  snowberry: snowberryPiece,
  crab: (g, p, s) => g.move(p[0], p[1] - 0.05 * s, p[2], () => ware(g, 'crab'), 0, 0, 0, 0.3 * s),
  ...Object.fromEntries((['carp', 'sweetfish', 'bream', 'squid', 'moonfish', 'tuna', 'swordfish'] as ItemId[]).map((id) => [id, (g: Geo, p: V3, s: number) => g.move(p[0], p[1], p[2], () => fish(g, id), Math.PI / 2, 0, 0, 0.34 * s)])),
}
const lumpAt = (g: Geo, p: V3, r: number, c: THREE.Color) => lump(g, p, r, c, 21, 0.8, 15)

/** A cloak as it hangs from a nail: folds, a pale hem, the island's mark. */
function cloak(g: Geo, o: Wear) {
  const at = (u: number, v: number): V3 => {
    const x = (u - 0.5) * 2
    const wide = lerp(0.2, 0.47, v ** 0.75)
    return [x * wide, 0.66 - v * 1.02 - (1 - v) * x * x * 0.05 + (v > 0.99 ? Math.cos(u * Math.PI * 10) * 0.018 : 0), Math.cos(u * Math.PI * 6) * 0.03 * (0.25 + v) + (1 - x * x) * 0.07]
  }
  const pale = o.dyed ? mix(o.trim, CREAM, 0.7) : mix(o.main, CREAM, 0.62)
  g.plate(at, [0, 0.2, -2], { nu: 12, nv: 4, main: brushed(o.main, { from: -0.35, to: 0.66, k: 0.3 }), rim: brushed(pale, { k: 0.2 }), ru: 0.055, rv: 0.07, sides: [true, true, false, true], lift: 0.004, thick: 0.014 })
  if (o.fur) for (let r = 0; r < 2; r++) tufts(g, (t) => {
    const a = (t - 0.5) * Math.PI * 1.1
    return { p: [Math.sin(a) * (0.2 + r * 0.04), 0.7 - r * 0.045 - Math.abs(a) * 0.02, Math.cos(a) * 0.1 + 0.03], out: [Math.sin(a) * 0.8, 0.5, Math.cos(a) * 0.9], down: [Math.sin(a) * 0.6, -0.85, 0.35] }
  }, 13, 0.17, 0.05, o.dyed ? o.trim : o.main, mix(o.trim, C(0xf6ecd8), 0.75), 40 + r, 0.8)
  else {
    const ring = (q: number, y: number): V3[] => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * TAU) * 0.19 * q, y, Math.cos((i / 12) * TAU) * 0.1 * q + 0.02])
    g.grid([ring(1, 0.62), ring(1.22, 0.63), ring(1.24, 0.67), ring(0.98, 0.72), ring(0.8, 0.71)], brushed(o.main, { from: 0.6, to: 0.72, k: 0.26 }), { loop: true })
    crest(g, (x, y) => [x * 0.15, 0.14 + y * 0.17, 0.155], pale, [0, 0.1, -1])
  }
  g.finish(0.85, 0, () => { for (const k of [-1, 1]) g.move(k * 0.075, 0.635, 0.15, () => g.hull([[-0.035, 0, 0], [0.035, 0, 0], [0, 0.038, 0], [0, -0.038, 0], [0, 0, 0.026]], planes(C(0xd9a24c), 0.1))) })
}

/** What is worn, without the wearer. */
function worn(o: Wear): THREE.BufferGeometry {
  const f = new Figure()
  const sh = new Shape(0.7)
  moonlit(f, o, () => {
    if (o.id === 'pack') gearPack(f, sh, o)
    else if (item(o.id).slot === 'head') gearHead(f, 0.7, o)
    else gearBody(f, sh, weightsOf(0.7), o, false)
  })
  const g = f.build()
  if (item(o.id).slot !== 'body') return g
  // Without the boots, so that the rest is large enough to tell apart.
  const low = sh.J.shinL[1] + (o.id === 'fur' ? -0.05 : 0.12)
  const at = g.getAttribute('position')
  const keep: number[] = []
  for (let i = 0; i < at.count; i += 3) if (Math.min(at.getY(i), at.getY(i + 1), at.getY(i + 2)) > low) keep.push(i, i + 1, i + 2)
  const out = new THREE.BufferGeometry()
  for (const n of ['position', 'normal', 'color', 'aMat']) {
    const a = g.getAttribute(n)
    if (!a) continue
    const v = new Float32Array(keep.length * a.itemSize)
    keep.forEach((k, i) => { for (let q = 0; q < a.itemSize; q++) v[i * a.itemSize + q] = a.getComponent(k, q) })
    out.setAttribute(n, new THREE.BufferAttribute(v, a.itemSize))
  }
  g.dispose()
  return out
}

/** Several shapes in one. With a matrix the first is moved. */
function join(one: THREE.BufferGeometry, two: THREE.BufferGeometry | null, three?: THREE.BufferGeometry | THREE.Matrix4): THREE.BufferGeometry {
  if (three instanceof THREE.Matrix4) return one.applyMatrix4(three)
  const all = [one, two, three].filter((q): q is THREE.BufferGeometry => !!q)
  const out = new THREE.BufferGeometry()
  for (const n of ['position', 'normal', 'color', 'aMat']) {
    const list = all.map((q) => q.getAttribute(n))
    const v = new Float32Array(list.reduce((s, a) => s + a.array.length, 0))
    let i = 0
    for (const a of list) {
      v.set(a.array as Float32Array, i)
      i += a.array.length
    }
    out.setAttribute(n, new THREE.BufferAttribute(v, list[0].itemSize))
  }
  return out
}

/** A small model for the bag. */
export function iconGeo(s: Pick<Stack, 'id' | 'make'>): Geo | THREE.BufferGeometry {
  const g = new Geo()
  const id = s.id
  const c = C(item(id).color)
  const parts = s.make?.parts
  if (ware(g, id, parts)) return g
  switch (id) {
    case 'branch':
      for (const [x, y, r, k] of [[-0.09, 0.05, 0.3, 0.5], [0.08, 0.05, -0.25, 0.36], [0, 0.14, 0.05, 0.62]]) {
        g.loft(curve([[x - Math.sin(r) * 0.5, y, -0.5], [x + 0.04, y + 0.03, 0], [x + Math.sin(r) * 0.5, y, 0.5]], 4).map((p, i) => ({ p, r: 0.056 - i * 0.005 })), 6, planes(ramp(C(0x8a5d44), k), 0.16), { along: true, flat: true })
        g.loft([{ p: [x, y + 0.02, 0.1], r: 0.026 }, { p: [x + 0.15, y + 0.13, 0.25], r: 0.012 }], 5, planes(ramp(C(0x9a6c4c), k)), { along: true, flat: true })
      }
      break
    case 'birch': case 'oak': case 'pine': case 'palm': case 'spruce': case 'moonwood': case 'duskwood':
      log(g, id, [-0.165, 0.15, 0], 0.86, 0.155, 0.04, 3)
      log(g, id, [0.16, 0.15, 0.03], 0.86, 0.155, -0.05, 5)
      log(g, id, [0, 0.42, -0.02], 0.86, 0.155, 0.02, 8)
      break
    case 'stone': case 'flint': case 'obsidian': case 'ore': case 'ironOre': case 'goldOre': case 'frostOre': {
      const ore = ORES[id]
      const rock = ore ? C(ore[0]) : c
      g.finish(id === 'obsidian' ? 0.95 : id === 'flint' ? 0.25 : 0, 0, () => {
        lump(g, [-0.13, 0.2, 0], 0.27, rock, 3 + id.length)
        lump(g, [0.21, 0.13, 0.11], 0.18, ramp(rock, 0.6), 9 + id.length)
        lump(g, [0.02, 0.09, 0.27], 0.12, ramp(rock, 0.42), 14)
      })
      const vein = C(ore?.[1] ?? 0)
      if (ore) g.finish(ore[2], ore[3], () => { for (const [x, y, z, r] of [[-0.12, 0.39, 0.1, 0.075], [-0.27, 0.25, 0.17, 0.08], [0.01, 0.2, 0.2, 0.07], [0.24, 0.24, 0.2, 0.065], [0.3, 0.12, 0.25, 0.05], [0.0, 0.13, 0.36, 0.05]]) lump(g, [x, y, z], r, vein, Math.round(x * 90 + 40), 1, 9) })
      break
    }
    case 'crystal':
      for (const [x, z, rx, rz, L, r] of [[0, 0, 0.06, -0.04, 0.82, 0.13], [0.19, 0.06, 0.2, -0.42, 0.56, 0.095], [-0.18, 0.08, 0.2, 0.44, 0.6, 0.1], [0.05, 0.2, 0.55, -0.1, 0.4, 0.08], [-0.08, -0.16, -0.4, 0.2, 0.5, 0.085]]) g.finish(0.35, 0.55, () => g.move(x, 0.03, z, () => {
        const ring = (q: number, y: number): V3[] => Array.from({ length: 6 }, (_, i) => [Math.sin((i / 6) * TAU) * r * q, y, Math.cos((i / 6) * TAU) * r * q])
        g.grid([ring(0.72, 0), ring(1, L * 0.2), ring(0.94, L * 0.74), ring(0.06, L)], (_x: number, y: number, _z: number, nx: number, ny: number) => ramp(mix(C(0x2566c8), C(0x6fe6ff), y / L), 0.46 + ny * 0.24 + nx * 0.22), { loop: true, cap: [true, true] })
      }, 0, rx, rz))
      lump(g, [0, 0.02, 0.05], 0.24, C(0x5d5570), 5, 0.42, 14)
      break
    case 'star':
      // Something that fell from the sky: broken gold around a light that has not gone out.
      g.finish(0.4, 1.1, () => { for (const [x, y, z, r, s] of [[0, 0.32, 0, 0.27, 3], [0.2, 0.16, 0.16, 0.14, 8]]) lump(g, [x, y, z], r, C(0xffc04a), s, 1, 11) })
      g.finish(0.3, 0.9, () => { for (let i = 0; i < 7; i++) g.move(0, 0.32, 0, () => g.hull([[0.05, 0.16, 0.05], [-0.05, 0.16, 0.05], [0, 0.16, -0.06], [0, 0.44 + (i % 3) * 0.06, 0]], (_x, _y, _z, nx, ny) => ramp(C(0xffe9a0), 0.55 + ny * 0.2 + nx * 0.14)), i * 2.4, 0.5 + (i % 4) * 0.5, i) })
      for (const [x, y, z, r] of [[-0.2, 0.12, 0.12, 0.15], [0.05, 0.08, 0.26, 0.11], [-0.03, 0.1, -0.22, 0.14]]) lump(g, [x, y, z], r, C(0x5d5570), 12, 0.7, 12)
      break
    case 'bone':
      for (const r of [0.6, -0.6]) g.move(0, 0.08 + (r > 0 ? 0.08 : 0), 0, () => {
        g.loft([{ p: [0, 0, -0.36], r: 0.056 }, { p: [0, 0, 0], r: 0.042 }, { p: [0, 0, 0.36], r: 0.056 }], 6, planes(c), { along: true, flat: true })
        for (const k of [-1, 1]) for (const q of [-1, 1]) g.blob([q * 0.05, 0, k * 0.4], 0.076, planes(c), { detail: 0, flat: true })
      }, r)
      break
    case 'copper': case 'iron': case 'gold': case 'frostIron': {
      const [main, lit] = BARS[id]!.map((q) => C(q))
      for (const [x, y, z, r] of [[-0.155, 0, 0, 0.1], [0.165, 0, 0.02, -0.08], [0, 0.165, 0, 0.5]]) g.finish(0.8, BARS[id]![2], () => g.move(x, y, z, () => {
        const row = (hy: number, hx: number, hz: number): V3[] => [[hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, hy, hz]]
        g.grid([row(0, 0.13, 0.26), row(0.13, 0.098, 0.216)], planes(main, 0.08), { loop: true, cap: [true, false] })
        g.grid([row(0.13, 0.098, 0.216), row(0.155, 0.08, 0.194)], ramp(lit, 0.56), { loop: true })
        g.face(row(0.155, 0.08, 0.194), ramp(main, 0.66), [0, 0, 0])
      }, r))
      break
    }
    case 'fiber': {
      // A sheaf, tied in the middle.
      const rng = mulberry(6)
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996
        const q = Math.sqrt((i + 0.5) / 30)
        const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
        const t = rng()
        const main = mix(C(0xc9b45c), C(0x8d9440), t)
        g.strand([[x * 0.15, 0, z * 0.15], [x * 0.07, 0.34, z * 0.07], [x * 0.16, 0.62, z * 0.16], [x * 0.38, 0.86 + rng() * 0.12, z * 0.38]], 0.032, ramp(main, 0.36), ramp(main, 0.66), { flat: 0.3, n: 4, up: [x, 0.1, z + 0.01], root: 0.9 })
      }
      const ring = (r: number, y: number): V3[] => Array.from({ length: 9 }, (_, i) => [Math.sin((i / 9) * TAU) * r, y + Math.sin((i / 9) * TAU) * 0.01, Math.cos((i / 9) * TAU) * r])
      for (const y of [0.29, 0.36]) g.grid([ring(0.08, y - 0.034), ring(0.104, y - 0.024), ring(0.104, y + 0.018), ring(0.08, y + 0.028)], planes(RED, 0.14), { loop: true })
      break
    }
    case 'hideRabbit': case 'hideDeer': case 'hideBoar': case 'hideWolf': case 'hideMoose': case 'hideBear': case 'hideFrost': case 'hideSeal': case 'hideMammoth': case 'hideShark': case 'hideFox': hide(g, id); break
    case 'berry':
      FOOD.berry!(g, [0, 0.14, 0], 2.4)
      for (const k of [-1, 1]) {
        g.face([[0.03, 0.42, 0], [k * 0.14 + 0.03, 0.52, 0.02], [k * 0.3 + 0.03, 0.44, 0.08]], ramp(C(0x8a9238), 0.66), [0, -1, 0])
        g.face([[0.03, 0.42, 0], [k * 0.16 + 0.03, 0.42, 0.14], [k * 0.3 + 0.03, 0.44, 0.08]], ramp(C(0x8a9238), 0.42), [0, -1, 0])
      }
      break
    case 'mushroom': FOOD.mushroom!(g, [0.05, 0.22, 0], 2.4); FOOD.mushroom!(g, [-0.27, 0.13, 0.14], 1.45); break
    case 'coconut':
      g.blob([-0.08, 0.26, -0.05], 0.27, planes(C(0x7a4c34), 0.24), { detail: 1, flat: true })
      g.move(0.22, 0.15, 0.2, () => {
        const ring = (r: number, y: number): V3[] => Array.from({ length: 10 }, (_, i) => [Math.sin((i / 10) * TAU) * r, y, Math.cos((i / 10) * TAU) * r])
        g.grid([ring(0.09, -0.15), ring(0.165, -0.06), ring(0.185, 0.02)], planes(C(0x7a4c34), 0.2), { loop: true, cap: [true, false] })
        g.grid([ring(0.185, 0.02), ring(0.168, 0.028), ring(0.13, 0.026), ring(0.1, -0.02), ring(0.02, -0.03)], (i: number) => ramp(i === 0 ? C(0x8a5a3c) : C(0xf9f1e0), [0.5, 0.72, 0.5, 0.42][i]), { loop: true, cells: true, mid: [0, -1, 0] })
      }, 0, 0.55)
      break
    case 'meat': {
      // A joint with the bone still in it.
      const ring = (z: number, r: number, q = 0.86): V3[] => Array.from({ length: 8 }, (_, i) => [Math.sin((i / 8) * TAU) * r, 0.24 + Math.cos((i / 8) * TAU) * r * q, z])
      g.grid([ring(-0.3, 0.2), ring(-0.2, 0.27), ring(0.0, 0.255), ring(0.16, 0.17), ring(0.24, 0.09)], planes(C(0xb8433f), 0.2), { loop: true })
      g.grid([ring(-0.3, 0.2), ring(-0.31, 0.165), ring(-0.305, 0.06)], (i: number) => ramp(i === 0 ? C(0xf5dcc4) : C(0xcf5a52), 0.6), { loop: true, cells: true, cap: [false, true], mid: [0, 0.24, 0] })
      g.loft([{ p: [0, 0.24, 0.16], r: 0.05 }, { p: [0, 0.25, 0.46], r: 0.04 }], 6, planes(C(0xf3e8d2)), { along: true, flat: true })
      for (const k of [-1, 1]) g.blob([k * 0.045, 0.25, 0.49], 0.066, planes(C(0xf3e8d2)), { detail: 0, flat: true })
      break
    }
    case 'skewer': {
      const list = parts ?? ['meat', 'mushroom']
      g.move(0, 0.12, 0, () => {
        g.loft([{ p: [0, 0, -0.6], r: 0.02 }, { p: [0, 0, 0.6], r: 0.024 }], 5, planes(C(0xc08a52)), { along: true, flat: true })
        ;[list[0], list[1], list[0], list[1]].forEach((q, i) => FOOD[q]?.(g, [0, 0.01, -0.38 + i * 0.25], 1.15))
      }, 0.7)
      break
    }
    case 'stew': bowl(g, parts ?? ['meat', 'mushroom', 'pumpkin'], FOOD); break
    case 'carp': case 'sweetfish': case 'bream': case 'squid': case 'moonfish': case 'tuna': fish(g, id); break
    case 'swordfish':
      fish(g, id)
      bill(g)
      break
    case 'painting':
      // Bare cloth on its stretcher.
      g.move(0, 0.34, 0, () => g.box(0.86, 0.66, 0.06, ramp(C(0xf0e2c6), 0.52), 0.012, true), 0, -0.1)
      g.move(0, 0.34, -0.045, () => g.box(0.8, 0.6, 0.04, C(0x8f7354), 0.01, true), 0, -0.1)
      break
    case 'barley': barley(g); break
    case 'pumpkin': pumpkin(g, [0, 0, 0], 0.4); break
    case 'bread': loaf(g); break
    case 'pearl': pearl(g); break
    case 'coin': coins(g); break
    case 'rod': rodPicture(g, parts?.[0] ?? 'birch'); break
    case 'flowerRed': case 'flowerBlue': case 'flowerYellow': flower(g, c); break
    case 'dyeRed': case 'dyeBlue': case 'dyeYellow': case 'dyeWhite': case 'dyeInk': case 'dyeJade': bottle(g, C(item(id).dye!)); break
    case 'dyeMoon': bottle(g, C(item(id).dye!), 0.45); break
    case 'bandage': {
      const ring = (x: number, r: number): V3[] => Array.from({ length: 10 }, (_, i) => [x, 0.21 + Math.cos((i / 10) * TAU) * r, Math.sin((i / 10) * TAU) * r])
      const linen = C(0xe2d6a4)
      g.grid([ring(-0.17, 0.21), ring(0.17, 0.21)], planes(linen, 0.12), { loop: true })
      for (const k of [-1, 1]) g.grid([ring(k * 0.17, 0.21), ring(k * 0.171, 0.165), ring(k * 0.171, 0.15), ring(k * 0.171, 0.1), ring(k * 0.171, 0.085), ring(k * 0.171, 0.03)], (i: number) => ramp(linen, [0.56, 0.24, 0.6, 0.24, 0.5, 0.2][i]), { loop: true, cells: true, cap: [false, true], mid: [0, 0.21, 0] })
      g.plate((u, v) => [lerp(-0.165, 0.165, u), 0.02 + 0.02 * Math.sin(v * 5), 0.06 + v * 0.46], [0, -1, 0.3], { nu: 2, nv: 3, main: brushed(linen, { k: 0.2, at: 0.62 }), thick: 0.012 })
      for (const x of [-0.05, 0.06]) g.face([[x - 0.02, 0.045, 0.2], [x + 0.02, 0.045, 0.2], [x, 0.04, 0.42]], ramp(C(0x8a9238), 0.4), [0, -1, 0])
      break
    }
    case 'cape': cloak(g, wearOf(s as Stack)!); break
    case 'grass': case 'leather': case 'fur': case 'plate': case 'hat': case 'hood': case 'skull': case 'helm': case 'crown': case 'pack': return worn(wearOf(s as Stack)!)
    case 'bow': {
      const one = toolGeo({ id, n: 1, make: s.make })!
      const [, ty, tz] = BOW.tip
      g.loft([{ p: [0, ty, -tz], r: 0.006 }, { p: [0, ty, tz], r: 0.006 }], 4, C(0xf4ead0), { along: true, flat: true })
      return join(one, g.build(), join(arrowGeo(s.make?.parts[1]), null, new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.05).setPosition(0.02, -0.1, 0.02)))
    }
    case 'axe': case 'pick': case 'spear': case 'torch': case 'sword': case 'twin': case 'hammer': case 'staff': {
      const one = toolGeo({ id, n: 1, make: s.make })!
      if (id !== 'twin') return one
      // Both blades, crossed.
      return join(one, one.clone().applyMatrix4(new THREE.Matrix4().makeRotationX(1.35).setPosition(-0.05, 0.36, 0.02)))
    }
  }
  return g
}

/** How a picture is turned towards the viewer: around the upright, then towards one, then on the page. */
export function iconTurn(id: ItemId): [number, number, number] {
  const d = item(id)
  if (isFish(id)) return id === 'squid' ? [0.1, 0.35, -0.7] : [0.16, 0.42, 0.3]
  if (id === 'rod') return [0.1, 0.2, 0]
  if (id === 'barley') return [0.14, 0.4, -0.4]
  if (id === 'coin') return [0.5, 0.3, 0]
  // Tools lie along the page, broad side up, head at the upper right.
  if (id === 'bow') return [0.12, -Math.PI / 2 + 0.34, -Math.PI * 0.72]
  if (d.slot === 'hand') return id === 'twin' ? [0.1, -Math.PI / 2 + 0.3, -Math.PI / 2 - 0.1] : [0.12, -Math.PI / 2 + 0.34, -Math.PI * 0.75]
  if (d.slot === 'pack') return [0.24, Math.PI - 0.6, 0]
  if (d.slot === 'head') return id === 'crown' ? [0.16, 0.34, 0] : id === 'skull' ? [0.16, 0.5, 0] : [0.2, 0.62, 0]
  if (d.slot === 'back') return [0.05, 0.3, 0]
  if (d.slot) return [0.1, 0.36, 0]
  if (d.tags?.includes('hide')) return [1.08, 0.24, 0]
  if (id === 'fiber') return [0.16, 0.4, -0.42]
  if (id === 'chart') return [1.02, 0.2, 0]
  if (id === 'feather') return [1.05, 0.7 + Math.PI, 0]
  if (id === 'hideScorp') return [1.05, 0.55, 0]
  if (id === 'sting' || id === 'wormTooth') return [0.16, -0.3, 0.12]
  if (id === 'sharkTooth' || id === 'coral') return [0.12, 0.25, 0]
  if (id === 'crab') return [0.75, 0.3, 0]
  if (id === 'firepot' || id === 'cactus' || id === 'date' || id === 'frostHeart') return [0.2, 0.35, 0]
  if (id === 'crystal' || id === 'moonstone' || id === 'heartwood') return [0.2, 0.3, 0]
  if (id === 'sunhorn') return [0.06, 0.22, 0]
  if (id === 'glowcap') return [-0.08, 0.3, 0]
  if (id === 'nut') return [0.12, 0.1, 0]
  if (id === 'lock') return [0.12, 0.46, 0.08]
  if (id === 'wire') return [0.1, 0.2, -0.5]
  return [0.42, 0.62, 0]
}
