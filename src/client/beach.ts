// What the sea left where people wake up: a broken boat, its sail, and small things in the sand.

import * as THREE from 'three'
import { mulberry, range as span } from '../sim/rng.ts'
import type { Land } from '../sim/land.ts'
import { WRECK } from '../sim/terrain.ts'
import { C, Geo, curve, lum, mix, ramp, type Paint, type V3 } from './geo.ts'
import { Hewn } from './houses.ts'
import { lambert, stylize } from './style.ts'

const LONG = 4.4
const half = (u: number) => 1.14 * Math.sqrt(Math.max(0, 1 - Math.max(0, u) ** 2.7))
const keel = (u: number) => 0.02 + 0.62 * Math.max(0, u) ** 4
const rail = (u: number) => 1 + 0.52 * u * u
/** A point on the hull: `u` along it, `v` from keel to rail. */
function skin(u: number, v: number, side: number, out = 0): V3 {
  const a = (Math.min(1, v) * Math.PI) / 2
  const past = Math.max(0, v - 1)
  const w = Math.max(0, half(u) + out) * Math.sin(a) ** 0.72 + past * 0.3
  return [u * LONG, keel(u) + (rail(u) - keel(u)) * (1 - Math.max(0, Math.cos(a)) ** 0.8) + past * 1.6 - out * (1 - Math.min(1, v)) * 0.6, side * w]
}

export function wreck(t: Land): THREE.Group {
  const rng = mulberry(31)
  const g = new Hewn()
  const cloth = new Geo()
  const grey = C(0x756058)
  const warm = C(0xa78468)
  const teal = C(0x3d4f8c)
  const board = () => mix(grey, warm, rng())

  // Planks, some torn away on the side that is open to view.
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
    if (s === 1 && k === 3) continue
    const v0 = 0.08 + (k / 6) * 0.92
    const v1 = 0.08 + ((k + 1) / 6) * 0.92 - 0.022
    const from = s === 1 && k > 2 ? span(rng, 0.2, 0.42) : span(rng, -0.1, 0.14)
    const c = board()
    const n = 8
    for (let i = 0; i < n; i++) {
      const u0 = from + ((0.965 - from) * i) / n
      const u1 = from + ((0.965 - from) * (i + 1)) / n + 0.002
      const torn = i === 0 ? span(rng, -0.02, 0.05) : 0
      const pts: V3[] = []
      for (const o of [0.05, -0.02]) pts.push(skin(u0, v0, s, o), skin(u0 + torn, v1, s, o), skin(u1, v0, s, o), skin(u1, v1, s, o))
      const old = rng()
      const paint = k === 5 ? mix(teal, c, old > 0.72 ? 0.8 : old * 0.35) : k === 4 ? mix(C(0xd9c4a8), c, old > 0.6 ? 0.85 : 0.2 + old * 0.4) : ramp(c, 0.4 + old * 0.24)
      const rimmed: Paint = (_x, y, _z, _nx, ny) => (ny > 0.62 ? mix(ramp(paint, 0.86), C(0xffe4c0), 0.2) : ramp(paint, 0.24 + Math.min(1, y) * 0.26))
      g.hull(pts, rimmed)
    }
  }
  // Ribs, keel and stem.
  const dark = C(0x5a4440)
  for (const u of [0.05, 0.24, 0.43, 0.62, 0.8]) for (const s of [-1, 1]) {
    const top = u < 0.3 && s === 1 ? 1.12 : 1.03
    g.loft(curve(Array.from({ length: 7 }, (_, i) => skin(u, 0.02 + (i / 6) * (top - 0.02), s, -0.07)), 9).map((p, i) => ({ p, r: 0.075 - i * 0.003 })), 5, ramp(dark, 0.44 + rng() * 0.2), { along: true, flat: true })
  }
  g.loft(curve([[-0.75, 0.0, 0], [0, 0, 0], [LONG * 0.5, 0.03, 0], [LONG * 0.8, keel(0.8), 0], [LONG * 0.97, 0.72, 0], [LONG * 1.03, 1.3, 0], [LONG * 1.04, 1.95, 0]], 18).map((p) => ({ p, r: [0.095, 0.12] as [number, number] })), 5, dark, { along: true, flat: true })
  for (const s of [-1, 1]) g.loft(Array.from({ length: 12 }, (_, i) => ({ p: skin((s === 1 ? 0.34 : 0.1) + (i / 11) * (s === 1 ? 0.63 : 0.87), 1, s, 0.02), r: [0.08, 0.06] as [number, number] })), 5, ramp(warm, 0.56), { along: true, flat: true })
  // Seats, one of them loose.
  g.move(LONG * 0.42, 0.62, 0, () => g.box(0.36, 0.09, half(0.42) * 1.86, board(), 0.022))
  g.move(LONG * 0.68, 0.66, 0.12, () => g.box(0.32, 0.09, half(0.68) * 1.7, board(), 0.022), 0.16, 0.24)

  // A line from the stem with what is left of a flag.
  const red = C(0xa5343a)
  const cream = C(0xe2cdb0)
  cloth.bend = (x) => Math.max(0, x - 0.05) * 0.42
  const strip: V3[] = []
  for (let i = 0; i <= 5; i++) for (const j of [0, 1]) strip.push([0.04 + i * 0.2, (j ? 0.34 - i * 0.035 : 0.02 + i * 0.03) + (i === 5 ? (j ? -0.09 : 0.08) : 0), Math.sin(i * 1.3) * 0.07])
  cloth.move(LONG * 1.045, 1.56, 0, () => {
    for (let i = 0; i < 5; i++) cloth.leaf([strip[i * 2], strip[i * 2 + 2], strip[i * 2 + 3], strip[i * 2 + 1]], [0.1, 0.5, 0.85], i % 2 ? red : ramp(red, 0.36))
  }, -0.5)

  const base = new THREE.Group()
  const boat = new THREE.Mesh(g.build(), stylize(lambert(), { hole: true, rim: 0.35 }))
  const flag = new THREE.Mesh(cloth.build(), stylize(lambert({ side: THREE.DoubleSide }), { sway: true, rim: 0.2 }))
  const y = t.h(WRECK.x, WRECK.z)
  boat.position.set(WRECK.x, y - 0.24, WRECK.z)
  boat.rotation.set(-0.36, WRECK.r, 0.05, 'YXZ')
  flag.position.copy(boat.position)
  flag.rotation.copy(boat.rotation)

  // On the sand around it: mast, sail, barrel, planks, rope. Laid on the ground point by point.
  const f = new Hewn()
  const sail = new Geo()
  const on = (x: number, z: number, up = 0): V3 => [x, t.h(x, z) + up, z]
  const X = WRECK.x
  const Z = WRECK.z
  const mastA: V3 = [X - 5.6, 0, Z + 0.9]
  const mastB: V3 = [X - 1.7, 0, Z + 2.2]
  const mast = Array.from({ length: 9 }, (_, i) => {
    const k = i / 8
    const p = on(mastA[0] + (mastB[0] - mastA[0]) * k, mastA[2] + (mastB[2] - mastA[2]) * k, 0.07 + Math.sin(k * 3) * 0.05)
    return { p, r: 0.085 + k * 0.035 }
  })
  f.loft(mast, 6, ramp(warm, 0.52), { along: true, flat: true })
  const end = mast[8].p
  for (let i = 0; i < 5; i++) f.move(end[0], end[1], end[2], () => f.hull([[0, 0.05, 0.05], [0, -0.05, 0.05], [0, 0, -0.06], [0.2 + rng() * 0.28, rng() * 0.1 - 0.05, rng() * 0.12 - 0.06]], C(0xd8ae84)), -0.32 + rng() * 0.2)
  // The sail lies half over the mast, pushed into folds.
  const nx = 13
  const nz = 9
  const pts: V3[] = []
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = 0.12 + (i / nx) * 0.62
    const d = (j / nz) * (2.1 - (i / nx) * 0.9) - 0.35
    const bx = mastA[0] + (mastB[0] - mastA[0]) * k
    const bz = mastA[2] + (mastB[2] - mastA[2]) * k
    const wave = Math.abs(Math.sin(i * 0.95 + j * 0.5)) * 0.1 + Math.abs(Math.sin(i * 0.4 - j * 0.9)) * 0.06
    const over = Math.max(0, 0.2 - Math.abs(d) * 0.45)
    const rag = j === nz ? (i % 2 ? 0.16 : -0.1) + (rng() - 0.5) * 0.1 : 0
    const q = on(bx + d * 0.28 + Math.sin(j * 0.9) * 0.05, bz - (d + rag) * 0.96 + Math.sin(i * 0.8) * 0.06, 0.022 + wave * (j === nz ? 0.25 : 1) + over)
    pts.push(q)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    // A hole or two.
    if ((i === 8 && (j === 5 || j === 6)) || (i === 9 && j === 6)) continue
    const a = j * (nx + 1) + i
    const c = Math.floor(i / 2) % 3 === 1 ? mix(red, cream, 0.12) : cream
    const paint = (_x: number, yy: number, _z: number, _nx: number, ny: number) => ramp(c, 0.12 + Math.max(0, ny) * 0.5 + Math.min(0.08, Math.max(0, yy - 0.2) * 0.12))
    sail.mesh([pts[a], pts[a + 1], pts[a + nx + 2], pts[a + nx + 1]], [[0, 1, 2], [0, 2, 3]], paint)
  }
  // Barrel.
  const [bx, by, bz] = on(X + 2.35, Z - 1.5)
  f.move(bx, by + 0.28, bz, () => {
    // Staves with their own tones, held by iron.
    const n = 10
    const rows = [0.27, 0.35, 0.385, 0.35, 0.27].map((q, i) => Array.from({ length: n }, (_, k) => [(i - 2) * 0.24, Math.cos((k / n) * 6.283) * q, Math.sin((k / n) * 6.283) * q] as V3))
    f.grid(rows, (_i: number, k: number) => ramp(C(0x9a6a4c), 0.34 + ((k * 7) % 5) * 0.08), { loop: true, cells: true })
    for (const i of [-1.6, 0, 1.6]) f.loft([-0.05, 0.05].map((d) => ({ p: [i * 0.24 + d, 0, 0] as V3, r: i ? 0.325 : 0.4 })), n, C(0x56526c), { along: true, close: false, flat: true })
    f.loft([{ p: [0.45, 0, 0], r: 0.24 }, { p: [0.46, 0, 0], r: 0.22 }], n, C(0x7a5040), { along: true, flat: true })
  }, 0.7, 0, 0.12)
  // Loose planks and a coil of rope.
  for (const [dx, dz, r, l] of [[-2.9, -0.9, 0.5, 1.5], [1.2, -2.2, -0.8, 1.2], [-3.9, -1.7, 1.9, 0.9], [3.3, 0.4, 2.4, 1.1], [-1.5, 3.1, 0.2, 0.8]] as [number, number, number, number][]) {
    const [px, py, pz] = on(X + dx, Z + dz)
    f.move(px, py - 0.02, pz, () => f.box(l, 0.08, 0.24, board(), 0.02), r, 0.04, 0.05)
  }
  const [rx, ry, rz] = on(X - 2.2, Z + 0.35)
  for (let i = 0; i < 3; i++) f.move(rx + i * 0.03, ry + 0.035 + i * 0.055, rz, () => f.loft(Array.from({ length: 17 }, (_, k) => ({ p: [Math.cos((k / 16) * 6.283) * (0.26 - i * 0.03), 0, Math.sin((k / 16) * 6.283) * (0.26 - i * 0.03)] as V3, r: 0.045 })), 5, ramp(C(0xb8996a), 0.4 + i * 0.12), { along: true, close: false, flat: true }))
  const junk = new THREE.Mesh(f.build(), stylize(lambert(), { rim: 0.3 }))
  const sheet = new THREE.Mesh(sail.build(), stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.2 }))
  base.add(boat, flag, junk, sheet)
  for (const m of [boat, flag, junk, sheet]) m.castShadow = m.receiveShadow = true
  return base
}

/** Beach bindweed: round leaves close to the sand and pale trumpets. */
export function bindweed(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.1
  for (let s = 0; s < 4; s++) {
    const a = s * 1.6 + rng()
    let [x, z] = [0, 0]
    for (let i = 0; i < 6; i++) {
      const b = a + (rng() - 0.5) * 1.1
      const nx = x + Math.cos(b) * 0.15
      const nz = z + Math.sin(b) * 0.15
      g.leaf([[x - 0.006, 0.012, z], [x + 0.006, 0.012, z], [nx, 0.012, nz]], [0, 1, 0], C(0x9c6b4d))
      ;[x, z] = [nx, nz]
      const r = span(rng, 0.055, 0.095)
      const y = span(rng, 0.03, 0.085)
      const [lx, lz] = [x + (rng() - 0.5) * 0.1, z + (rng() - 0.5) * 0.1]
      const c = mix(C(0x5f7f3c), C(0xaab552), rng())
      const tilt = (rng() - 0.5) * 0.5
      const rim: V3[] = Array.from({ length: 7 }, (_, k) => {
        const q = b + 0.5 + (k / 6) * 5.3
        return [lx + Math.cos(q) * r, y + Math.cos(q) * r * tilt + 0.012, lz + Math.sin(q) * r]
      })
      for (let k = 0; k < 6; k++) g.leaf([[lx, y, lz], rim[k], rim[k + 1]], [0, 1, 0], lum(c, 0.88 + (k % 2) * 0.14))
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rng()
    const d = span(rng, 0.12, 0.42)
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d]
    const y = span(rng, 0.1, 0.15)
    for (let k = 0; k < 7; k++) {
      const q = (n: number, r: number, h: number): V3 => [x + Math.cos((n / 7) * 6.283) * r, y + h, z + Math.sin((n / 7) * 6.283) * r]
      g.leaf([[x, y - 0.02, z], q(k, 0.034, 0), q(k + 1, 0.034, 0)], [0, 1, 0], C(0xfff6ee))
      g.leaf([q(k, 0.034, 0), q(k, 0.075, 0.018), q(k + 1, 0.075, 0.018), q(k + 1, 0.034, 0)], [0, 1, 0], k % 2 ? C(0xf3a3bd) : C(0xf7bccd))
    }
  }
  return g
}

/** Weed dried where the last tide reached. */
export function seaweed(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  for (let i = 0; i < 7; i++) {
    let x = (rng() - 0.5) * 0.7
    let z = (rng() - 0.5) * 0.3
    let a = rng() * 6.28
    const w = span(rng, 0.026, 0.05)
    const bow = (rng() - 0.5) * 1.1
    const c = mix(C(0x66773b), C(0x7a6a3c), rng())
    const n = 8
    let [ox, oz] = [0, 0]
    for (let k = 0; k < n; k++) {
      a += bow * 0.5 + (rng() - 0.5) * 0.5
      const nx = x + Math.cos(a) * 0.06
      const nz = z + Math.sin(a) * 0.06
      // Frilled along both sides, thin at the ends.
      const r = w * Math.sin(((k + 1.2) / (n + 1.4)) * Math.PI) * (k % 2 ? 1.18 : 0.8)
      const [px, pz] = [-Math.sin(a) * r, Math.cos(a) * r]
      const h = 0.022 + (k % 2) * 0.012
      g.leaf([[x - ox, h, z - oz], [x + ox, 0.02, z + oz], [nx + px, 0.02, nz + pz], [nx - px, h, nz - pz]], [0, 1, 0], lum(c, 0.86 + (k % 2) * 0.2))
      ;[x, z, ox, oz] = [nx, nz, px, pz]
    }
  }
  return g
}

/** Bleached twigs. */
export function twigs(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  for (let i = 0; i < 3; i++) {
    const a = rng() * 3.14
    const l = span(rng, 0.16, 0.34)
    const x = (rng() - 0.5) * 0.4
    const z = (rng() - 0.5) * 0.4
    g.loft([{ p: [x - Math.cos(a) * l, 0.02, z - Math.sin(a) * l], r: 0.017 }, { p: [x, 0.035, z + 0.02], r: 0.014 }, { p: [x + Math.cos(a) * l, 0.02, z + Math.sin(a) * l], r: 0.007 }], 5, mix(C(0xa08a80), C(0xd0b498), rng()), { along: true })
  }
  return g
}

/** Leaves on the ground under trees. */
export function litter(seed: number, colors: number[]): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.28
    const x = (rng() - 0.5) * 1.3
    const z = (rng() - 0.5) * 1.3
    const l = span(rng, 0.05, 0.085)
    const [ca, sa] = [Math.cos(a) * l, Math.sin(a) * l]
    const c = C(colors[Math.floor(rng() * colors.length)])
    g.leaf([[x - ca, 0.02, z - sa], [x + sa * 0.5, 0.045, z - ca * 0.5], [x + ca, 0.02, z + sa], [x - sa * 0.5, 0.028, z + ca * 0.5]], [0.1, 1, 0.1], lum(c, 0.85 + rng() * 0.3))
  }
  return g
}
