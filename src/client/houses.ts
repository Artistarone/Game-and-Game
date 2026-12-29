// Buildings and furniture, coloured by what they were built from.

import * as THREE from 'three'
import { clamp, hash2, mulberry } from '../sim/rng.ts'
import { ITEMS, PIECES, type ItemId, type PieceId } from '../sim/data.ts'
import type { Struct, World } from '../sim/world.ts'
import { Batch } from './batch.ts'
import { C, Geo, curve, lum, mix, type V3 } from './geo.ts'
import { lambert, stylize, U } from './style.ts'
import { woodColor } from './tools.ts'

const WALL = 2.5
/** How much a roof climbs over one tile. */
const RISE = 1.3
const EAVE = 0.42
const WHITE = C(0xffffff)

const isStone = (m: ItemId) => m === 'stone'
const dark = (m: ItemId) => (isStone(m) ? C(0x7d8482) : m === 'birch' ? C(0xb79a6b) : lum(woodColor(m), 0.68))

/** Boards of uneven colour. */
function board(g: Geo, w: number, h: number, d: number, c: THREE.Color, r: () => number, b = 0.018) {
  g.box(w, h, d, lum(mix(c, C(0xd9b98a), r() * 0.16), 0.86 + r() * 0.24), b, true)
}
/** Courses of rough blocks filling a rectangle in the xy plane. */
function stones(g: Geo, x0: number, x1: number, y0: number, y1: number, depth: number, seed: number, c = C(0xa3aaa7), row = 0.32) {
  const r = mulberry(seed)
  const rows = Math.max(1, Math.round((y1 - y0) / row))
  const h = (y1 - y0) / rows
  for (let j = 0; j < rows; j++) {
    let x = x0 - (j % 2 ? 0.16 : 0)
    while (x < x1 - 0.02) {
      const w = 0.32 + r() * 0.26
      const a = Math.max(x0, x)
      let b = Math.min(x1, x + w)
      if (x1 - b < 0.14) b = x1
      const tone = 0.82 + r() * 0.3
      const col = mix(lum(c, tone), C(0x9a9078), r() * 0.25)
      const dz = depth * (0.94 + r() * 0.12)
      const y = y0 + (j + 0.5) * h
      g.move((a + b) / 2, y, 0, () => g.box(b - a - 0.012, h - 0.012, dz, (_x, yy, _z, _nx, ny) => lum(col, 0.92 + ny * 0.14 + (yy > 0 ? 0.03 : 0)), 0.045, true), 0, 0, (r() - 0.5) * 0.02)
      x = b
      if (b === x1) break
    }
  }
}

function floorGeo(m: ItemId) {
  const g = new Geo()
  const r = mulberry(ITEMS[m].name.length * 31 + m.length)
  if (isStone(m)) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const c = lum(mix(C(0xb1b7b2), C(0x9a9078), r() * 0.35), 0.86 + r() * 0.24)
      g.move(-0.75 + i * 0.5, -0.09, -0.75 + j * 0.5, () => g.box(0.49, 0.18, 0.49, c, 0.03, true))
    }
  } else {
    const c = woodColor(m)
    for (let i = 0; i < 6; i++) {
      const cut = 0.55 + r() * 0.9
      const x = -1 + (i + 0.5) / 3
      for (const [z0, z1] of [[-1, -1 + cut], [-1 + cut, 1]]) g.move(x, -0.055, (z0 + z1) / 2, () => board(g, 0.326, 0.11, z1 - z0 - 0.008, c, r, 0.012))
    }
    for (const z of [-0.93, 0.93]) g.move(0, -0.15, z, () => g.box(1.99, 0.12, 0.14, dark(m), 0.02, true))
  }
  return g
}

function post(g: Geo, m: ItemId, x: number, h: number, w = 0.17) {
  if (isStone(m)) {
    for (let i = 0; i < 6; i++) g.move(x, (i + 0.5) * (h / 6), 0, () => g.box(0.3, h / 6 - 0.012, 0.3, lum(C(0xaab0ab), 0.88 + ((i * 7) % 5) * 0.05), 0.04, true))
  } else g.move(x, h / 2, 0, () => g.box(w, h, w, dark(m), 0.025, true))
}

function wallGeo(m: ItemId, kind: 'wall' | 'window' | 'door') {
  const g = new Geo()
  const r = mulberry(m.length * 13 + kind.length)
  post(g, m, -1, WALL)
  post(g, m, 1, WALL)
  if (isStone(m)) {
    stones(g, -0.92, 0.92, 0, WALL - 0.02, 0.24, 3)
    return g
  }
  const c = woodColor(m)
  const d = dark(m)
  g.move(0, WALL - 0.08, 0, () => g.box(2, 0.16, 0.2, d, 0.02, true))
  g.move(0, 0.07, 0, () => g.box(kind === 'door' ? 0.001 : 2, 0.14, 0.18, d, 0.02, true))
  const planks = (x0: number, x1: number, y0: number, y1: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const w = (x1 - x0) / n
      g.move(x0 + (i + 0.5) * w, (y0 + y1) / 2, (r() - 0.5) * 0.02, () => board(g, w - 0.01, y1 - y0, 0.1, c, r))
    }
  }
  if (kind === 'wall') {
    planks(-0.92, 0.92, 0.12, WALL - 0.14, 7)
    // Braces.
    for (const s of [-1, 1]) g.move(0, WALL / 2, s * 0.066, () => g.box(0.1, 2.5, 0.05, d, 0.012, true), 0, 0, s * 0.62)
  } else if (kind === 'window') {
    planks(-0.92, 0.92, 0.12, 0.92, 7)
    planks(-0.92, 0.92, 1.86, WALL - 0.14, 7)
    planks(-0.92, -0.62, 0.92, 1.86, 1)
    planks(0.62, 0.92, 0.92, 1.86, 1)
    g.move(0, 0.92, 0, () => g.box(1.42, 0.09, 0.3, d, 0.02, true))
    g.move(0, 1.87, 0, () => g.box(1.36, 0.09, 0.2, d, 0.02, true))
    for (const x of [-0.63, 0.63]) g.move(x, 1.4, 0, () => g.box(0.09, 0.95, 0.19, d, 0.02, true))
    g.move(0, 1.4, 0, () => g.box(0.05, 0.9, 0.07, d, 0.01, true))
    g.move(0, 1.4, 0, () => g.box(1.2, 0.05, 0.07, d, 0.01, true))
    // A box of herbs on the sill.
    g.move(0, 0.99, 0.19, () => g.box(0.9, 0.13, 0.15, lum(c, 0.8), 0.02, true))
    const q = mulberry(4)
    for (let i = 0; i < 26; i++) {
      const x = (q() - 0.5) * 0.84
      const h = 0.09 + q() * 0.1
      g.leaf([[x - 0.035, 1.04, 0.19], [x + 0.035, 1.04, 0.2], [x + (q() - 0.5) * 0.1, 1.04 + h, 0.19 + (q() - 0.3) * 0.13]], [0, 1, 0.4], mix(C(0x5f9a45), C(0xa9d45e), q()))
      if (i % 4 === 0) g.blob([x, 1.06 + h, 0.22], 0.03, [C(0xf3c12f), C(0xf6f1e6), C(0xe8716a)][i % 3], { detail: 1 })
    }
  } else {
    planks(-0.92, 0.92, 2.14, WALL - 0.14, 7)
    for (const x of [-0.89, 0.89]) g.move(x, 1.07, 0, () => g.box(0.1, 2.14, 0.17, d, 0.02, true))
    g.move(0, 2.12, 0, () => g.box(1.86, 0.1, 0.2, d, 0.02, true))
  }
  return g
}
/** Half of a double door, hinged at x = 0 and reaching to +x. */
function leafGeo(m: ItemId) {
  const g = new Geo()
  const r = mulberry(m.length + 5)
  const c = woodColor(m)
  for (let i = 0; i < 3; i++) g.move(0.14 + i * 0.27, 1.05, 0, () => board(g, 0.262, 2.0, 0.07, c, r))
  for (const y of [0.4, 1.7]) g.move(0.41, y, 0, () => g.box(0.78, 0.13, 0.11, dark(m), 0.015, true))
  g.move(0.72, 1.05, 0, () => g.blob([0, 0, 0], [0.035, 0.035, 0.09], C(0xd9a654), { detail: 1 }))
  return g
}
function fenceGeo(m: ItemId) {
  const g = new Geo()
  const r = mulberry(m.length + 8)
  const c = woodColor(m)
  for (const x of [-1, 0, 1]) {
    g.move(x, 0.38, 0, () => g.box(0.13, 1.36, 0.13, dark(m), 0.03, true))
    g.move(x, 1.08, 0, () => g.box(0.16, 0.06, 0.16, lum(c, 0.95), 0.02, true))
  }
  for (const y of [0.42, 0.82]) for (const s of [-1, 1]) g.move(s * 0.5, y, 0.01, () => board(g, 0.98, 0.14, 0.06, c, r), 0, 0, (r() - 0.5) * 0.05)
  return g
}
/** Stones under the edge of a floor, `n` courses deep. */
function skirtGeo(n: number) {
  const g = new Geo()
  stones(g, -1.02, 1.02, -0.1 - n * 0.3, -0.1, 0.3, 11 + n, C(0x9ea39c), 0.3)
  return g
}
function stiltGeo(n: number) {
  const g = new Geo()
  const c = C(0x86684c)
  g.move(0, -0.1 - n * 0.25, 0, () => g.loft([{ p: [0, n * 0.25, 0], r: 0.1 }, { p: [0, 0, 0], r: 0.115 }, { p: [0, -n * 0.25, 0], r: 0.12, c: lum(c, 0.7) }], 8, c))
  return g
}
/** Steps down from a door, going towards +z. */
function stepsGeo(n: number) {
  const g = new Geo()
  for (let i = 0; i < n; i++) {
    const y = -0.24 * (i + 1)
    g.move(0, y - 0.35, 0.3 + i * 0.32, () => g.box(1.5 + i * 0.05, 0.7, 0.36, lum(C(0xaab0a8), 0.94 - (i % 2) * 0.07), 0.04, true))
  }
  return g
}

// --------------------------------------------------------------------- roofs

type P2 = [number, number]
function cut(poly: P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const [fa, fb] = [f(a), f(b)]
    if (fa >= 0) out.push(a)
    if (fa * fb < 0) {
      const t = fa / (fa - fb)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** Heights at the nine points of a tile, in half steps, and which sides are open. */
interface RoofShape {
  h: number[]
  open: [boolean, boolean, boolean, boolean]
}
export function roofShape(has: (tx: number, tz: number) => boolean, tx: number, tz: number): RoofShape {
  const h: number[] = []
  for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) {
    const x = tx + i / 2
    const z = tz + j / 2
    let d = 2.5
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      if (has(tx + a, tz + b)) continue
      const dx = Math.max(0, tx + a - x, x - (tx + a + 1))
      const dz = Math.max(0, tz + b - z, z - (tz + b + 1))
      d = Math.min(d, Math.max(dx, dz))
    }
    h.push(d * 2)
  }
  // north, east, south, west
  return { h, open: [!has(tx, tz - 1), !has(tx + 1, tz), !has(tx, tz + 1), !has(tx - 1, tz)] }
}
const roofKey = (s: RoofShape) => s.h.join('') + s.open.map(Number).join('')

function roofGeo(m: ItemId, s: RoofShape) {
  const g = new Geo()
  const thatch = m === 'fiber'
  const base = thatch ? C(0xdcbb62) : woodColor(m)
  const deep = thatch ? C(0xa9833c) : lum(woodColor(m), 0.62)
  const rng = mulberry(roofKey(s).length + s.h[4] * 7 + s.h[0] + m.length * 3)
  const at = (i: number, j: number) => (s.h[j * 3 + i] / 2) * RISE
  const pt = (i: number, j: number): P2 => [i - 1, j - 1]
  const cen = pt(1, 1)
  const ringIdx: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]]
  const sideOf = [0, 0, 1, 1, 2, 2, 3, 3]
  const out: P2[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const row = thatch ? RISE / 4 : RISE / 6
  const col = thatch ? 0.125 : 0.25
  const thick = thatch ? 0.12 : 0.065
  for (let k = 0; k < 8; k++) {
    const a = ringIdx[k]
    const b = ringIdx[(k + 1) % 8]
    const [A, B] = [pt(...a), pt(...b)]
    const [ha, hb, hc] = [at(...a), at(...b), at(1, 1)]
    // Plane through the three points.
    const [ux, uz] = [A[0] - cen[0], A[1] - cen[1]]
    const [vx, vz] = [B[0] - cen[0], B[1] - cen[1]]
    const det = ux * vz - uz * vx
    const gx = ((ha - hc) * vz - (hb - hc) * uz) / det
    const gz = ((hb - hc) * ux - (ha - hc) * vx) / det
    const H = (p: P2) => hc + gx * (p[0] - cen[0]) + gz * (p[1] - cen[1])
    let poly: P2[] = [cen, A, B]
    const side = sideOf[k]
    if (s.open[side]) {
      const push = (q: P2): P2 => {
        const p: P2 = [q[0] + out[side][0] * EAVE, q[1] + out[side][1] * EAVE]
        for (const o of [(side + 1) % 4, (side + 3) % 4]) {
          const touches = out[o][0] ? q[0] === out[o][0] : q[1] === out[o][1]
          if (s.open[o] && touches) {
            p[0] += out[o][0] * EAVE
            p[1] += out[o][1] * EAVE
          }
        }
        return p
      }
      poly = [cen, A, push(A), push(B), B]
    }
    const gl = Math.hypot(gx, gz)
    const [dx, dz] = gl > 1e-4 ? [gx / gl, gz / gl] : [0, 1]
    const n: V3 = [-gx, 1, -gz]
    const hs = poly.map(H)
    const lo = gl > 1e-4 ? Math.floor(Math.min(...hs) / row - 0.001) : 0
    const hi = gl > 1e-4 ? Math.ceil(Math.max(...hs) / row) : 1
    const across = (p: P2) => p[0] * -dz + p[1] * dx
    for (let r = lo; r < hi; r++) {
      let band = poly
      if (gl > 1e-4) {
        band = cut(band, (p) => H(p) - r * row)
        band = cut(band, (p) => (r + 1) * row - H(p))
      }
      if (band.length < 3) continue
      const cs = band.map(across)
      const off = (((r % 2) + 2) % 2) * col * 0.5
      const c0 = Math.floor((Math.min(...cs) - off) / col)
      const c1 = Math.ceil((Math.max(...cs) - off) / col)
      for (let c = c0; c < c1; c++) {
        let q = cut(band, (p) => across(p) - (c * col + off))
        q = cut(q, (p) => (c + 1) * col + off - across(p))
        if (q.length < 3) continue
        const t = thick * (0.75 + rng() * 0.5)
        const tone = lum(mix(base, thatch ? C(0xf3da8a) : C(0xe8c08a), rng() * 0.32), 0.84 + rng() * 0.24)
        const lift = (p: P2) => H(p) + (gl > 1e-4 ? t * (1 - (H(p) - r * row) / row) + 0.012 : 0.04)
        const top = q.map((p) => [p[0], lift(p), p[1]] as V3)
        const lenN = Math.hypot(...n)
        const nn: V3 = [n[0] / lenN, n[1] / lenN, n[2] / lenN]
        // Slightly darker towards the upper end, where the next row covers it.
        g.leaf(top, nn, (_x, y, _z) => mix(tone, deep, clamp((y - r * row - t) / row) * 0.32))
        // Front edges.
        for (let i = 0; i < q.length; i++) {
          const [p, w] = [q[i], q[(i + 1) % q.length]]
          if (gl > 1e-4 && H(p) - r * row < 1e-3 && H(w) - r * row < 1e-3) {
            const bottom = r === lo ? 0.1 : 0.02
            g.leaf([[p[0], lift(p), p[1]], [w[0], lift(w), w[1]], [w[0], H(w) - bottom, w[1]], [p[0], H(p) - bottom, p[1]]], [-dx * 0.9, 0.35, -dz * 0.9], lum(tone, thatch ? 0.72 : 0.66))
          }
        }
      }
    }
  }
  // Ridges and hips.
  const beam = (a: V3, b: V3) => {
    if (thatch) {
      const pts = curve([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.02, (a[2] + b[2]) / 2], b], 5)
      g.loft(pts.map((p, i) => ({ p: [p[0], p[1] + 0.09, p[2]] as V3, r: [0.13, 0.085] as [number, number], c: i % 2 ? lum(base, 1.02) : lum(base, 0.86) })), 8, base, { along: true })
    } else g.loft([a, b].map((p) => ({ p: [p[0], p[1] + 0.08, p[2]] as V3, r: [0.085, 0.06] as [number, number] })), 4, dark(m), { along: true, flat: true, twist: Math.PI / 4 })
  }
  for (let k = 0; k < 8; k++) {
    const [i, j] = ringIdx[k]
    const p = ringIdx[(k + 7) % 8]
    const q = ringIdx[(k + 1) % 8]
    // A ridge stands above the surface on both sides of it.
    const corner = i !== 1 && j !== 1
    const ridge = corner ? (at(1, 1) + at(i, j)) / 2 > (at(...p) + at(...q)) / 2 + 0.01 && at(1, 1) !== at(i, j) : at(i, j) === at(1, 1) && at(...p) < at(i, j) && at(...q) < at(i, j)
    if (!ridge) continue
    const e: V3 = [i - 1, at(i, j), j - 1]
    if (corner) {
      const sx = i === 0 ? 3 : 1
      const sz = j === 0 ? 0 : 2
      if (s.open[sx] && s.open[sz]) {
        e[0] += (i - 1) * EAVE
        e[2] += (j - 1) * EAVE
        e[1] -= EAVE * (RISE / 2)
      }
    }
    beam([0, at(1, 1), 0], e)
  }
  if (s.h[4] === 1 && s.h.every((v, i) => i === 4 || v === 0)) g.blob([0, at(1, 1) + 0.12, 0], thatch ? [0.16, 0.13, 0.16] : [0.1, 0.12, 0.1], thatch ? lum(base, 0.95) : dark(m), { detail: 1 })
  return g
}

// ----------------------------------------------------------------- furniture

function propGeo(piece: PieceId, m: ItemId): Geo {
  const g = new Geo()
  const c = ITEMS[m] && (ITEMS[m] as { tags?: string[] }).tags?.includes('handle') ? woodColor(m) : C(ITEMS[m].color)
  const d = lum(c, 0.66)
  const r = mulberry(piece.length * 17 + m.length)
  const iron = C(0x6a6f78)
  switch (piece) {
    case 'campfire':
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283
        const k = 0.42 + r() * 0.04
        const pts: V3[] = []
        for (let q = 0; q < 12; q++) pts.push([Math.cos(a) * k + (r() - 0.5) * 0.24, r() * 0.19, Math.sin(a) * k + (r() - 0.5) * 0.24])
        g.hull(pts, (_x, y, _z, _nx, ny) => lum(C(0x9ba19e), 0.72 + y * 1.4 + ny * 0.14))
      }
      g.loft([{ p: [0, 0.03, 0], r: 0.36, c: C(0x3a302c) }, { p: [0, 0.045, 0], r: 0.25, c: C(0x57463c) }], 12, C(0x3a302c))
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283 + 0.3
        g.loft([{ p: [Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34], r: 0.05, c: C(0x7b5638) }, { p: [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05], r: 0.042, c: C(0x2f2320) }], 7, C(0x5a4030), { along: true })
      }
      break
    case 'bench':
      g.move(0, 0.78, 0, () => {
        for (let i = 0; i < 3; i++) g.move(0, 0, -0.25 + i * 0.25, () => board(g, 1.36, 0.1, 0.245, c, r))
      })
      for (const x of [-0.56, 0.56]) for (const z of [-0.26, 0.26]) g.move(x, 0.37, z, () => g.box(0.11, 0.74, 0.11, d, 0.02, true))
      g.move(0, 0.24, 0, () => g.box(1.2, 0.06, 0.52, lum(c, 0.82), 0.02, true))
      g.move(0, 0.62, -0.26, () => g.box(1.1, 0.09, 0.05, d, 0.012, true))
      // An anvil stone, a mallet, a knife and a roll of hide.
      g.move(-0.42, 0.83, 0.02, () => g.box(0.26, 0.13, 0.24, C(0x9aa19f), 0.05))
      g.move(0.12, 0.88, 0.12, () => {
        g.loft([{ p: [-0.18, 0, 0], r: 0.018 }, { p: [0.14, 0, 0], r: 0.018 }], 6, C(0xd9b98a), { along: true })
        g.move(0.16, 0, 0, () => g.box(0.09, 0.1, 0.18, d, 0.02, true))
      }, 0.5)
      g.loft([{ p: [0.32, 0.9, -0.18], r: 0.065 }, { p: [0.62, 0.9, -0.12], r: 0.065 }], 9, C(0xc08a58), { along: true })
      for (let i = 0; i < 3; i++) g.move(-0.3 + i * 0.28, 0.33, 0.02, () => g.box(0.2, 0.13, 0.22, [C(0xd8c49a), C(0x8f6a48), C(0xa3aaa7)][i], 0.03))
      break
    case 'furnace': {
      const st = C(0xa3a8a2)
      for (let j = 0; j < 6; j++) {
        const R = [0.66, 0.66, 0.62, 0.54, 0.42, 0.29][j]
        const n = [12, 12, 12, 10, 8, 6][j]
        for (let i = 0; i < n; i++) {
          const a = ((i + (j % 2) * 0.5) / n) * 6.283
          // The mouth faces +z.
          if (j < 3 && Math.cos(a) > (j === 2 ? 0.93 : 0.86)) continue
          g.move(Math.sin(a) * R, 0.12 + j * 0.225, Math.cos(a) * R, () => g.box((6.283 * R) / n - 0.01, 0.222, 0.3, lum(mix(st, C(0x9a7a62), r() * 0.3), 0.84 + r() * 0.26), 0.05, true), a, j > 2 ? (j - 2) * 0.16 : 0)
        }
      }
      g.move(0, 0.71, 0.63, () => g.box(0.62, 0.15, 0.3, lum(st, 0.86), 0.04, true))
      g.loft([{ p: [0, 1.36, 0], r: 0.24 }, { p: [0, 1.75, 0], r: 0.19 }, { p: [0, 1.78, 0], r: 0.23 }, { p: [0, 1.88, 0], r: 0.22 }, { p: [0, 1.87, 0], r: 0.14, c: C(0x2b2422) }], 10, lum(st, 0.92))
      g.loft([{ p: [0, 0.05, 0.1], r: [0.5, 0.45], c: C(0x2b2220) }, { p: [0, 0.75, 0.1], r: [0.4, 0.4], c: C(0x2b2220) }], 12, C(0x2b2220))
      break
    }
    case 'chest':
      g.move(0, 0, 0, () => {
        g.box(0.86, 0.42, 0.56, d, 0.02)
        for (let i = 0; i < 3; i++) g.move(0, 0.085 + i * 0.13, 0, () => board(g, 0.88, 0.122, 0.58, c, r, 0.012))
      })
      for (const x of [-0.3, 0.3]) g.move(x, 0.21, 0, () => g.box(0.075, 0.44, 0.61, iron, 0.01, true))
      break
    case 'bed': {
      const straw = C(0xdcc06c)
      for (const x of [-0.47, 0.47]) g.move(x, 0.2, 0, () => g.box(0.1, 0.16, 1.95, d, 0.02, true))
      for (const z of [-0.96, 0.96]) g.move(0, z < 0 ? 0.36 : 0.25, z, () => g.box(1.04, z < 0 ? 0.6 : 0.36, 0.09, c, 0.03, true))
      for (const x of [-0.49, 0.49]) for (const z of [-0.95, 0.95]) g.move(x, z < 0 ? 0.36 : 0.24, z, () => g.box(0.12, z < 0 ? 0.74 : 0.48, 0.12, d, 0.03, true))
      g.move(0, 0.28, 0, () => g.box(0.88, 0.16, 1.84, straw, 0.06, true))
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * 0.86
        const z = (r() - 0.5) * 1.8
        const a = r() * 6.283
        g.leaf([[x, 0.365, z], [x + Math.cos(a) * 0.12, 0.38, z + Math.sin(a) * 0.12], [x + Math.cos(a + 0.15) * 0.12, 0.38, z + Math.sin(a + 0.15) * 0.12]], [0, 1, 0], lum(straw, 0.8 + r() * 0.4))
      }
      g.move(0, 0.4, -0.7, () => g.box(0.6, 0.13, 0.34, C(0xf2ead6), 0.06, true), 0, 0.12)
      // Blanket.
      const bl = C(0x3f8f86)
      for (let i = 0; i < 6; i++) g.move(0, 0.375, -0.28 + i * 0.205, () => g.box(0.96, 0.07 + (i % 2) * 0.008, 0.208, i % 3 === 1 ? C(0xe9dfc4) : lum(bl, 0.94 + (i % 2) * 0.1), 0.02, true))
      for (const s of [-1, 1]) g.move(s * 0.475, 0.28, 0.235, () => g.box(0.04, 0.2, 1.23, lum(bl, 0.82), 0.015, true))
      break
    }
    case 'lamp':
      g.move(0, 0.03, 0, () => g.box(0.36, 0.08, 0.36, d, 0.03, true))
      g.loft([{ p: [0, 0.05, 0], r: 0.05 }, { p: [0, 1.5, 0], r: 0.042 }], 7, c)
      g.loft(curve([[0, 1.45, 0], [0.06, 1.62, 0], [0.26, 1.62, 0]], 5).map((p) => ({ p, r: 0.032 })), 6, d, { along: true })
      g.move(0.26, 1.28, 0, () => {
        g.move(0, 0.24, 0, () => g.box(0.24, 0.04, 0.24, iron, 0.01, true))
        g.loft([{ p: [0, 0.26, 0], r: 0.13 }, { p: [0, 0.33, 0], r: 0.04 }], 8, iron)
        g.move(0, -0.02, 0, () => g.box(0.22, 0.04, 0.22, iron, 0.01, true))
        for (const x of [-0.095, 0.095]) for (const z of [-0.095, 0.095]) g.move(x, 0.11, z, () => g.box(0.022, 0.24, 0.022, iron, 0.004, true))
      })
      break
    case 'table':
      for (let i = 0; i < 4; i++) g.move(-0.36 + i * 0.24, 0.72, 0, () => board(g, 0.236, 0.07, 1.0, c, r))
      for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) g.move(x, 0.35, z, () => g.box(0.09, 0.7, 0.09, d, 0.02, true))
      for (const z of [-0.38, 0.38]) g.move(0, 0.62, z, () => g.box(0.72, 0.09, 0.05, d, 0.01, true))
      // A bowl of fruit and a cup.
      g.loft([{ p: [0.1, 0.76, 0.05], r: 0.08 }, { p: [0.1, 0.84, 0.05], r: 0.17 }, { p: [0.1, 0.83, 0.05], r: 0.14, c: C(0x7f5636) }], 14, C(0xc99a62))
      for (const [x, z] of [[0.06, 0.02], [0.15, 0.09], [0.11, -0.02]]) g.blob([x, 0.87, z], 0.055, C(0xd9364f), { detail: 1 })
      g.loft([{ p: [-0.24, 0.755, 0.24], r: 0.045 }, { p: [-0.24, 0.87, 0.24], r: 0.055 }, { p: [-0.24, 0.86, 0.24], r: 0.04, c: C(0x49352a) }], 10, C(0xe9dfc4))
      break
    case 'chair':
      g.move(0, 0.43, 0, () => g.box(0.46, 0.06, 0.44, c, 0.02, true))
      for (const x of [-0.18, 0.18]) for (const z of [-0.17, 0.17]) g.move(x, z < 0 ? 0.48 : 0.2, z, () => g.box(0.06, z < 0 ? 0.96 : 0.4, 0.06, d, 0.012, true))
      for (const y of [0.66, 0.84]) g.move(0, y, -0.17, () => board(g, 0.36, 0.11, 0.04, c, r))
      g.move(0, 0.475, 0.01, () => g.box(0.38, 0.05, 0.36, C(0xd9604a), 0.02, true))
      break
    case 'rug': {
      const straw = m === 'fiber'
      if (straw) {
        for (let i = 0; i < 6; i++) {
          const R = 0.78 - i * 0.13
          g.loft([{ p: [0, 0.012, 0], r: R }, { p: [0, 0.026 + i * 0.002, 0], r: R - 0.02 }], 24, i % 2 ? lum(c, 0.86) : i === 2 ? C(0xd9604a) : lum(c, 1.12))
        }
      } else {
        const pts: P2[] = [[0, 0.98], [0.2, 0.8], [0.62, 0.86], [0.58, 0.5], [0.48, 0.02], [0.64, -0.5], [0.34, -0.58], [0.1, -0.88], [-0.1, -0.88], [-0.34, -0.58], [-0.64, -0.5], [-0.48, 0.02], [-0.58, 0.5], [-0.62, 0.86], [-0.2, 0.8]]
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % pts.length]
          g.leaf([[0, 0.045, 0.05], [q[0] * 0.86, 0.035, q[1] * 0.86], [p[0] * 0.86, 0.035, p[1] * 0.86]], [0, 1, 0], (x, _y, z) => lum(c, 0.92 + Math.sin(x * 17 + z * 9) * 0.06))
          g.leaf([[p[0] * 0.86, 0.035, p[1] * 0.86], [q[0] * 0.86, 0.035, q[1] * 0.86], [q[0], 0.008, q[1]], [p[0], 0.008, p[1]]], [p[0] * 0.4, 0.9, p[1] * 0.4], mix(c, WHITE, m === 'hideDeer' ? 0.35 : 0.2))
        })
      }
      break
    }
    case 'pot': {
      g.loft([{ p: [0, 0, 0], r: 0.12 }, { p: [0, 0.16, 0], r: 0.19 }, { p: [0, 0.27, 0], r: 0.18 }, { p: [0, 0.31, 0], r: 0.21, c: C(0xd98a62) }, { p: [0, 0.34, 0], r: 0.2, c: C(0xd98a62) }, { p: [0, 0.32, 0], r: 0.16, c: C(0x54402f) }], 14, C(0xc4714c))
      const fc = C(ITEMS[m].color)
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4
        const R = 0.02 + (i / 9) * 0.17
        const h = 0.62 + r() * 0.16 - R * 0.5
        const p: V3 = [Math.cos(a) * R * 1.3, h, Math.sin(a) * R * 1.3]
        g.loft([{ p: [Math.cos(a) * R * 0.5, 0.3, Math.sin(a) * R * 0.5], r: 0.012 }, { p, r: 0.009 }], 5, C(0x5f9a45), { along: true })
        for (let k = 0; k < 6; k++) {
          const u = (k / 6) * 6.283 + i
          g.leaf([p, [p[0] + Math.cos(u - 0.5) * 0.06, h + 0.02, p[2] + Math.sin(u - 0.5) * 0.06], [p[0] + Math.cos(u) * 0.085, h + 0.025, p[2] + Math.sin(u) * 0.085], [p[0] + Math.cos(u + 0.5) * 0.06, h + 0.02, p[2] + Math.sin(u + 0.5) * 0.06]], [Math.cos(u) * 0.3, 0.95, Math.sin(u) * 0.3], k % 2 ? fc : lum(fc, 1.15))
        }
        g.blob([p[0], h + 0.02, p[2]], 0.022, C(0xffd75e), { detail: 1 })
      }
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4
        g.leaf([[0, 0.32, 0], [Math.cos(a - 0.3) * 0.13, 0.42, Math.sin(a - 0.3) * 0.13], [Math.cos(a) * 0.24, 0.38, Math.sin(a) * 0.24], [Math.cos(a + 0.3) * 0.13, 0.4, Math.sin(a + 0.3) * 0.13]], [0, 1, 0], mix(C(0x5f9a45), C(0x9bcb5b), r()))
      }
      break
    }
    default:
  }
  return g
}
function lidGeo(m: ItemId) {
  const g = new Geo()
  const c = woodColor(m)
  // Hinged at the back.
  for (let i = 0; i < 3; i++) g.move(0, [0.05, 0.1, 0.05][i], 0.1 + i * 0.185, () => g.box(0.88, 0.1, 0.2, lum(c, 0.95 + (i % 2) * 0.1), 0.02, true), 0, [-0.42, 0, 0.42][i])
  for (const x of [-0.3, 0.3]) for (let i = 0; i < 3; i++) g.move(x, [0.055, 0.106, 0.055][i], 0.1 + i * 0.185, () => g.box(0.076, 0.105, 0.2, C(0x6a6f78), 0.01, true), 0, [-0.42, 0, 0.42][i])
  g.move(0, 0.0, 0.58, () => g.box(0.11, 0.13, 0.04, C(0xd9a654), 0.012, true))
  return g
}

/** The model of a piece on its own, for pictures and previews. */
export function pieceGeo(piece: PieceId, m: ItemId, shape?: RoofShape): Geo {
  if (piece === 'floor') return floorGeo(m)
  if (piece === 'fence') return fenceGeo(m)
  if (piece === 'roof') return roofGeo(m, shape ?? { h: [0, 0, 0, 0, 1, 0, 0, 0, 0], open: [true, true, true, true] })
  if (piece === 'wall' || piece === 'window' || piece === 'door') {
    const g = wallGeo(m, piece)
    if (piece === 'door') for (const s of [-1, 1]) {
      const l = leafGeo(m)
      g.move(s * 0.84, 0, 0, () => copy(g, l), s < 0 ? 0 : Math.PI)
    }
    return g
  }
  const g = propGeo(piece, m)
  if (piece === 'chest') g.move(0, 0.42, -0.28, () => copy(g, lidGeo(m)))
  return g
}
function copy(to: Geo, from: Geo) {
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const nm = new THREE.Matrix3().getNormalMatrix(to.at)
  for (let i = 0; i < from.pos.length; i += 3) {
    v.set(from.pos[i], from.pos[i + 1], from.pos[i + 2]).applyMatrix4(to.at)
    n.set(from.nor[i], from.nor[i + 1], from.nor[i + 2]).applyMatrix3(nm).normalize()
    to.pos.push(v.x, v.y, v.z)
    to.nor.push(n.x, n.y, n.z)
    to.col.push(from.col[i], from.col[i + 1], from.col[i + 2])
    to.sway.push(0)
  }
}

export interface Light {
  x: number
  y: number
  z: number
  kind: 'fire' | 'lamp' | 'furnace'
  id: number
}

const CUT = {
  key: 'cut',
  edit: (s: { vertexShader: string; fragmentShader: string }) => {
    s.vertexShader = s.vertexShader.replace('varying vec3 vWorld;', 'varying vec3 vWorld;\nvarying float vUp;').replace('vFx = aFx;', 'vFx = aFx;\nvUp = transformed.y;')
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWorld;', 'varying vec3 vWorld;\nvarying float vUp;').replace('styleFade = min( styleFade, 1.0 - vFx.z );', 'styleFade = min( styleFade, 1.0 - vFx.z * step( 0.42, vUp ) );')
  },
}

export class HouseView {
  readonly group = new THREE.Group()
  private readonly batches = new Map<string, Batch>()
  private readonly world: World
  private readonly wood = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, rim: 0.35, key: 'house' })
  private readonly walls = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, hole: true, rim: 0.35, ...CUT })
  private readonly roofs = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, hole: true, rim: 0.4, key: 'roof' })
  private readonly glass = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.86, side: THREE.DoubleSide })
  private readonly panes: THREE.InstancedMesh
  dirty = true
  hover = -1
  lights: Light[] = []
  /** 0 outside, 1 inside: how far roofs over the player have opened. */
  private open = new Map<string, number>()
  private wallCut = new Map<number, number>()
  private doors = new Map<number, number>()
  private lids = new Map<number, number>()
  openChest = -1
  private born = new Map<number, number>()
  private region = new Set<string>()
  private regionKey = ''
  inside = false
  private readonly at = new THREE.Vector3(1e9, 0, 0)

  constructor(world: World) {
    this.world = world
    this.panes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 0.9), this.glass, 200)
    this.panes.frustumCulled = false
    this.panes.setColorAt(0, WHITE)
    this.panes.count = 0
    this.group.add(this.panes)
  }

  private batch(key: string, make: () => Geo, mat: THREE.Material): Batch {
    let b = this.batches.get(key)
    if (!b) {
      b = new Batch(make().build(), mat, true, 320)
      this.batches.set(key, b)
      this.group.add(b.mesh)
    }
    return b
  }

  built(id: number) {
    this.born.set(id, U.uTime.value)
    this.dirty = true
    this.regionKey = ''
  }
  changed() {
    this.dirty = true
    this.regionKey = ''
  }

  /** Every roofed tile connected to the one the player stands under. */
  private findRegion(px: number, pz: number) {
    const w = this.world
    const tx = Math.floor(px / 2)
    const tz = Math.floor(pz / 2)
    const key = `${tx},${tz}`
    if (key === this.regionKey) return
    this.regionKey = key
    this.region.clear()
    this.inside = w.roofs.has(key)
    if (!this.inside) return
    const todo: [number, number][] = [[tx, tz]]
    while (todo.length) {
      const [a, b] = todo.pop()!
      const k = `${a},${b}`
      if (this.region.has(k) || !w.roofs.has(k)) continue
      this.region.add(k)
      todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1])
    }
  }

  update(dt: number, p: { x: number; z: number }, focus: THREE.Vector3, radius: number, yaw: number, darkness: number) {
    const w = this.world
    const now = U.uTime.value
    let moving = false
    const was = this.regionKey
    this.findRegion(p.x, p.z)
    if (was !== this.regionKey) this.dirty = true
    const step = (m: Map<string, number> | Map<number, number>, k: string | number, want: number, rate: number) => {
      const mm = m as Map<string | number, number>
      const v = mm.get(k) ?? 0
      if (Math.abs(v - want) < 0.004) {
        if (want === 0) mm.delete(k)
        else mm.set(k, want)
        return want
      }
      moving = true
      const n = v + clamp(want - v, -dt * rate, dt * rate)
      mm.set(k, n)
      return n
    }
    if (focus.distanceTo(this.at) > 2) this.dirty = true
    for (const s of w.structs.values()) if (s.piece === 'door') {
      const near = w.players.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 1.5)
      if (near || this.doors.has(s.id)) this.dirty = true
    }
    if (this.openChest >= 0 || this.lids.size) this.dirty = true
    if (!this.dirty && this.born.size === 0 && !this.fading) return
    this.at.copy(focus)
    this.dirty = false

    for (const b of this.batches.values()) b.n = 0
    const M = new THREE.Matrix4()
    const Q = new THREE.Quaternion()
    const Q2 = new THREE.Quaternion()
    const P = new THREE.Vector3()
    const S = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3(1, 0, 0)
    const tint = new THREE.Color()
    let panes = 0
    this.lights = []
    const lit: Light[] = []
    for (const s of w.structs.values()) {
      if (s.piece === 'campfire') lit.push({ x: s.x, y: s.y + 0.5, z: s.z, kind: 'fire', id: s.id })
      else if (s.piece === 'lamp') {
        const a = s.r * (Math.PI / 2)
        lit.push({ x: s.x + Math.cos(a) * 0.26, y: s.y + 1.4, z: s.z - Math.sin(a) * 0.26, kind: 'lamp', id: s.id })
      } else if (s.piece === 'furnace') {
        const a = s.r * (Math.PI / 2)
        lit.push({ x: s.x + Math.sin(a) * 0.6, y: s.y + 0.35, z: s.z + Math.cos(a) * 0.6, kind: 'furnace', id: s.id })
      }
    }
    this.lights = lit
    const camX = Math.sin(yaw)
    const camZ = Math.cos(yaw)
    for (const s of w.structs.values()) {
      if (Math.hypot(s.x - focus.x, s.z - focus.z) > radius + 3) continue
      const t0 = this.born.get(s.id)
      let grow = 1
      let lift = 0
      if (t0 !== undefined) {
        const t = (now - t0) / 0.42
        if (t >= 1) this.born.delete(s.id)
        else {
          grow = 0.72 + 0.28 * (1 - (1 - t) ** 3) + Math.sin(t * Math.PI) * 0.07
          lift = (1 - t) ** 2 * 0.35
        }
      }
      const glow = s.id === this.hover ? 1 : 0
      const v = 0.95 + hash2(s.id, 3) * 0.1
      tint.setRGB(v, v, v * (0.97 + hash2(s.id, 5) * 0.05))
      const layer = PIECES[s.piece].layer
      if (layer === 'floor') {
        this.batch(`floor${s.mat}`, () => floorGeo(s.mat), this.wood).add(M.compose(P.set(s.x, s.y - lift, s.z), Q.setFromAxisAngle(up, (s.tx + s.tz) % 2 ? Math.PI / 2 : 0), S.set(grow, 1, grow)), tint, -9, glow, 0)
        this.foot(s, M, Q, P, S)
      } else if (layer === 'edge') {
        const isIn = this.inside && (this.region.has(`${s.tx},${s.tz}`) || this.region.has(s.r === 0 ? `${s.tx},${s.tz - 1}` : `${s.tx - 1},${s.tz}`))
        // A wall is in the way when the room lies behind it as seen from the camera.
        let want = 0
        if (isIn && s.piece !== 'fence') {
          const toCam = s.r === 0 ? camZ : camX
          const toward = s.r === 0 ? s.z - p.z : s.x - p.x
          if (toCam * toward > 0 && Math.abs(toCam) > 0.25) want = 1
        }
        const f = step(this.wallCut, s.id, want, 4)
        const k = s.r === 1 ? 0.992 : 1
        Q.setFromAxisAngle(up, s.r === 1 ? Math.PI / 2 : 0)
        M.compose(P.set(s.x, s.y + lift, s.z), Q, S.set(1, grow, k))
        const mk = s.piece === 'fence' ? () => fenceGeo(s.mat) : () => wallGeo(s.mat, s.piece as 'wall' | 'window' | 'door')
        this.batch(s.piece + s.mat, mk, s.piece === 'fence' ? this.wood : this.walls).add(M, tint, -9, glow, f)
        if (s.piece === 'window' && f < 0.5 && panes < 200) {
          const warm = lit.some((l) => l.kind !== 'furnace' && Math.hypot(l.x - s.x, l.z - s.z) < 7)
          this.panes.setMatrixAt(panes, M.compose(P.set(s.x, s.y + 1.4 + lift, s.z), Q, S.set(1, grow, 1)))
          tint.setRGB(0.62, 0.82, 0.86).lerp(warm ? C(0xffb84d) : C(0x24344f), darkness * (warm ? 1 : 0.85))
          if (warm && darkness > 0.5) tint.multiplyScalar(1.35)
          this.panes.setColorAt(panes++, tint)
        }
        if (s.piece === 'door') {
          const near = w.players.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 1.5)
          const o = step(this.doors, s.id, near ? 1 : 0, 5)
          const e = o * o * (3 - 2 * o)
          for (const d of [-1, 1]) {
            Q.setFromAxisAngle(up, (s.r === 1 ? Math.PI / 2 : 0) + (d < 0 ? 0 : Math.PI) + d * e * 1.7)
            const ox = d * 0.84
            P.set(s.r === 0 ? s.x + ox : s.x, s.y + lift, s.r === 0 ? s.z : s.z - ox)
            this.batch(`leaf${s.mat}`, () => leafGeo(s.mat), this.walls).add(M.compose(P, Q, S.set(1, grow, 1)), WHITE, -9, glow, f)
          }
          this.stairs(s, M, Q, P, S)
        }
      } else if (layer === 'roof') {
        const shape = roofShape((a, b) => w.roofs.has(`${a},${b}`), s.tx, s.tz)
        const key = `${s.tx},${s.tz}`
        const f = step(this.open, key, this.region.has(key) ? 1 : 0, 4)
        this.batch(`roof${s.mat}${roofKey(shape)}`, () => roofGeo(s.mat, shape), this.roofs).add(M.compose(P.set(s.x, s.y + lift, s.z), Q.identity(), S.set(1, grow, 1)), tint, -9, glow, f)
      } else {
        const a = s.r * (Math.PI / 2)
        Q.setFromAxisAngle(up, a)
        this.batch(s.piece + s.mat, () => propGeo(s.piece, s.mat), this.wood).add(M.compose(P.set(s.x, s.y + lift, s.z), Q, S.setScalar(grow)), tint, -9, glow, 0)
        if (s.piece === 'chest') {
          const o = step(this.lids, s.id, s.id === this.openChest ? 1 : 0, 5)
          Q2.setFromAxisAngle(side, -o * 1.25)
          P.set(s.x - Math.sin(a) * 0.28, s.y + 0.42 + lift, s.z - Math.cos(a) * 0.28)
          this.batch(`lid${s.mat}`, () => lidGeo(s.mat), this.wood).add(M.compose(P, Q.multiply(Q2), S.setScalar(grow)), tint, -9, glow, 0)
        }
      }
    }
    for (const b of this.batches.values()) b.end()
    this.panes.count = panes
    this.panes.visible = panes > 0
    this.panes.instanceMatrix.needsUpdate = true
    if (this.panes.instanceColor) this.panes.instanceColor.needsUpdate = true
    this.fading = moving
  }
  private fading = false

  /** What holds a floor up: stones on land, posts over water. */
  private foot(s: Struct, M: THREE.Matrix4, Q: THREE.Quaternion, P: THREE.Vector3, S: THREE.Vector3) {
    const w = this.world
    const up = new THREE.Vector3(0, 1, 0)
    S.set(1, 1, 1)
    const [x0, z0] = [s.tx * 2, s.tz * 2]
    const sides: [number, number, number, number, number][] = [[s.tx, s.tz - 1, 1, 0, 0], [s.tx, s.tz + 1, 1, 2, 0], [s.tx - 1, s.tz, 0, 1, 1], [s.tx + 1, s.tz, 2, 1, 1]]
    for (const [tx, tz, ox, oz, r] of sides) {
      if (w.floors.has(`${tx},${tz}`)) continue
      const [ax, az, bx, bz] = r === 0 ? [x0, z0 + oz, x0 + 2, z0 + oz] : [x0 + ox, z0, x0 + ox, z0 + 2]
      const lo = Math.min(w.terrain.h(ax, az), w.terrain.h(bx, bz), w.terrain.h((ax + bx) / 2, (az + bz) / 2))
      const deep = s.y - 0.1 - lo
      if (deep < 0.02) continue
      if (lo < 0.05) {
        for (const [x, z] of [[ax, az], [bx, bz]]) {
          const n = Math.ceil((s.y - w.terrain.h(x, z)) / 0.5)
          this.batch(`stilt${n}`, () => stiltGeo(n), this.wood).add(M.compose(P.set(x * 0.94 + s.x * 0.06, s.y, z * 0.94 + s.z * 0.06), Q.identity(), S), WHITE, -9, 0, 0)
        }
        continue
      }
      const n = Math.ceil(deep / 0.3)
      this.batch(`skirt${n}`, () => skirtGeo(n), this.wood).add(M.compose(P.set((ax + bx) / 2, s.y, (az + bz) / 2), Q.setFromAxisAngle(up, r === 1 ? Math.PI / 2 : 0), S), WHITE, -9, 0, 0)
    }
  }
  private stairs(s: Struct, M: THREE.Matrix4, Q: THREE.Quaternion, P: THREE.Vector3, S: THREE.Vector3) {
    const w = this.world
    const here = w.floors.has(`${s.tx},${s.tz}`)
    const there = w.floors.has(s.r === 0 ? `${s.tx},${s.tz - 1}` : `${s.tx - 1},${s.tz}`)
    if (here === there) return
    const k = here ? -1 : 1
    const [x, z] = s.r === 0 ? [s.x, s.z + k * 0.9] : [s.x + k * 0.9, s.z]
    const drop = s.y - w.terrain.h(x, z)
    if (drop < 0.22 || w.terrain.h(x, z) < -0.1) return
    const n = Math.min(6, Math.ceil(drop / 0.24))
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.r === 0 ? (k > 0 ? 0 : Math.PI) : k > 0 ? Math.PI / 2 : -Math.PI / 2)
    this.batch(`steps${n}`, () => stepsGeo(n), this.wood).add(M.compose(P.set(s.x, s.y, s.z), Q, S.set(1, 1, 1)), WHITE, -9, 0, 0)
  }
}

/** A see-through piece that follows the pointer while building. */
export class Ghost {
  readonly group = new THREE.Group()
  private readonly mat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72, vertexColors: true, depthWrite: true })
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat)
  private readonly frame: THREE.LineSegments
  private key = ''
  constructor() {
    this.group.add(this.mesh)
    this.group.visible = false
    const e = new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 0.02, 2))
    this.frame = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }))
    this.group.add(this.frame)
  }
  show(w: World, piece: PieceId, mat: ItemId, at: { ok: boolean; x: number; y: number; z: number; tx: number; tz: number; r: number }, t: number) {
    const shape = piece === 'roof' ? roofShape((a, b) => w.roofs.has(`${a},${b}`) || (a === at.tx && b === at.tz), at.tx, at.tz) : undefined
    const key = piece + mat + (shape ? roofKey(shape) : '')
    if (key !== this.key) {
      this.key = key
      this.mesh.geometry.dispose()
      this.mesh.geometry = pieceGeo(piece, mat, shape).build()
    }
    const layer = PIECES[piece].layer
    this.group.visible = true
    this.group.position.set(at.x, at.y + (layer === 'floor' ? 0.01 : 0.004), at.z)
    this.group.rotation.y = layer === 'edge' ? (at.r === 1 ? Math.PI / 2 : 0) : layer === 'prop' ? at.r * (Math.PI / 2) : 0
    this.frame.scale.set(layer === 'edge' ? 1 : layer === 'prop' ? 0.5 : 1, 1, layer === 'edge' ? 0.1 : layer === 'prop' ? 0.5 : 1)
    this.mat.color.set(at.ok ? 0xffffff : 0xff6a52)
    this.mat.emissive.set(at.ok ? 0x3fd0a0 : 0xe03a20)
    this.mat.emissiveIntensity = (at.ok ? 0.16 : 0.42) + Math.sin(t * 5) * 0.05
    ;(this.frame.material as THREE.LineBasicMaterial).color.set(at.ok ? 0xeafff6 : 0xff7a60)
  }
  hide() {
    this.group.visible = false
  }
}
