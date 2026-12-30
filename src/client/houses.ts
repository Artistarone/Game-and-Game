// Buildings and furniture, coloured by what they were built from.
// Heavy timber, uneven shingles and big stones, with a pale worn line along every edge.

import * as THREE from 'three'
import { clamp, hash2, mulberry, type Rng } from '../sim/rng.ts'
import { ITEMS, PIECES, item, type ItemId, type PieceId, type Stack } from '../sim/data.ts'
import { grown } from '../sim/field.ts'
import { HULLS, type Boat } from '../sim/sea.ts'
import { edgeKey, edgeOf, type Struct, type World } from '../sim/world.ts'
import { Batch } from './batch.ts'
import { C, Geo, curve, mix, norm, ramp, type Paint, type V3 } from './geo.ts'
import { boulder, shard, stonePaint } from './flora.ts'
import { crop, soil, stageOf } from './goods.ts'
import { padlock } from './wares.ts'
import { iconGeo } from './things.ts'
import { crest } from './gear.ts'
import { boatGeo } from './hulls.ts'
import { lambert, stylize, U } from './style.ts'
import { carpetGeo, easelGeo, fit, FLAG, frameGeo, patchOf, plasterGeo, ROOM, smallGeo, smallPatch, step as inSteps } from './frames.ts'
import { gallery, Prints, type Shine } from './pictures.ts'

const WALL = 2.5
/** How much a roof climbs over one tile. */
const RISE = 1.3
const EAVE = 0.42
const WHITE = C(0xffffff)

const isStone = (m: ItemId) => m === 'stone'
const LUMBER: Partial<Record<ItemId, number>> = { oak: 0x86624c, pine: 0xa27656, birch: 0xcdb79e, palm: 0xb0906e, branch: 0x86624c, moonwood: 0xa9a1da, duskwood: 0x9c4638 }
export const timber = (m: ItemId) => C(LUMBER[m] ?? ITEMS[m].color)
const dark = (m: ItemId) => (isStone(m) ? C(0x6f6574) : m === 'birch' ? C(0x86685a) : ramp(timber(m), 0.24))
const STONES = [C(0x9b9096), C(0xada094), C(0x867c8c), C(0x9d8d84)]
const IRON = C(0x565468)

/** Flat planes with pale worn edges. */
export function worn(c: THREE.Color): Paint {
  const edge = mix(ramp(c, 0.84), C(0xffe4c0), 0.2)
  const low = ramp(c, 0.24)
  return (_x, _y, _z, nx, ny, nz) => (Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) > 0.965 ? ramp(c, 0.45 + ny * 0.2) : ny < -0.25 ? low : edge)
}
/** Shapes cut by hand: worn edges, and corners that are a little off. */
export class Hewn extends Geo {
  private count = 0
  /** How far off the corners are, as a part of the thinnest side. */
  rough = 0.07
  override box(w: number, h: number, d: number, paint: Paint, b = 0.03, mid = false) {
    const c = typeof paint === 'function' ? paint : worn(paint)
    const [x, y, z] = [w / 2, h / 2, d / 2]
    b = Math.min(b, x * 0.8, y * 0.8, z * 0.8)
    const o = mid ? 0 : y
    const m: V3 = [0, o, 0]
    const r = mulberry(Math.round(w * 971 + h * 577 + d * 313) + this.count++ * 7)
    const q = Math.min(w, h, d) * this.rough
    const off = Array.from({ length: 24 }, () => (r() - 0.5) * 2 * q)
    const at = (sx: number, sy: number, sz: number, px: number, py: number, pz: number): V3 => {
      const i = ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3
      return [sx * px + off[i], o + sy * py + off[i + 1], sz * pz + off[i + 2]]
    }
    const px = (sx: number, sy: number, sz: number) => at(sx, sy, sz, x, y - b, z - b)
    const py = (sx: number, sy: number, sz: number) => at(sx, sy, sz, x - b, y, z - b)
    const pz = (sx: number, sy: number, sz: number) => at(sx, sy, sz, x - b, y - b, z)
    for (const s of [-1, 1]) {
      this.face([px(s, -1, -1), px(s, 1, -1), px(s, 1, 1), px(s, -1, 1)], c, m)
      this.face([py(-1, s, -1), py(1, s, -1), py(1, s, 1), py(-1, s, 1)], c, m)
      this.face([pz(-1, -1, s), pz(1, -1, s), pz(1, 1, s), pz(-1, 1, s)], c, m)
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      this.face([px(s, t, -1), px(s, t, 1), py(s, t, 1), py(s, t, -1)], c, m)
      this.face([px(s, -1, t), px(s, 1, t), pz(s, 1, t), pz(s, -1, t)], c, m)
      this.face([py(-1, s, t), py(1, s, t), pz(1, s, t), pz(-1, s, t)], c, m)
      for (const u of [-1, 1]) this.face([px(s, t, u), py(s, t, u), pz(s, t, u)], c, m)
    }
    return this
  }
}

/** A board, every one of a different tone. */
export function board(g: Geo, w: number, h: number, d: number, c: THREE.Color, r: Rng, b = 0.022) {
  g.box(w, h, d, worn(mix(ramp(c, 0.32 + r() * 0.36), C(0x8d8590), r() * 0.14)), b, true)
}
/** Courses of big uneven blocks filling a rectangle in the xy plane. */
export function stones(g: Geo, x0: number, x1: number, y0: number, y1: number, depth: number, seed: number, row = 0.42, tones = STONES) {
  const r = mulberry(seed)
  const rows = Math.max(1, Math.round((y1 - y0) / row))
  const h = (y1 - y0) / rows
  for (let j = 0; j < rows; j++) {
    let x = x0
    while (x < x1 - 0.02) {
      let b = Math.min(x1, x + 0.36 + r() * 0.42)
      if (x1 - b < 0.24) b = x1
      const c = ramp(tones[Math.floor(r() * tones.length)], 0.38 + r() * 0.24)
      const dz = depth * (0.9 + r() * 0.24)
      const w = b - x
      g.move((x + b) / 2, y0 + (j + 0.5) * h, 0, () => g.box(w - 0.014, h - 0.014, dz, c, 0.05, true), 0, 0, (r() - 0.5) * 0.03)
      x = b
    }
  }
}

function floorGeo(m: ItemId) {
  const g = new Hewn()
  const r = mulberry(ITEMS[m].name.length * 31 + m.length)
  if (isStone(m)) {
    let z = -1
    for (const d of [0.62, 0.72, 0.66]) {
      let x = -1
      while (x < 0.98) {
        let b = Math.min(1, x + 0.44 + r() * 0.36)
        if (1 - b < 0.3) b = 1
        const c = ramp(STONES[Math.floor(r() * STONES.length)], 0.44 + r() * 0.22)
        const w = b - x
        g.move((x + b) / 2, -0.09 + (r() - 0.5) * 0.016, z + d / 2, () => g.box(w - 0.02, 0.18, d - 0.02, c, 0.03, true))
        x = b
      }
      z += d
    }
  } else {
    const c = timber(m)
    for (let i = 0; i < 5; i++) {
      const cut = 0.6 + r() * 0.8
      for (const [z0, z1] of [[-1, -1 + cut], [-1 + cut, 1]]) g.move(-1 + (i + 0.5) * 0.4, -0.055 + (r() - 0.5) * 0.012, (z0 + z1) / 2, () => board(g, 0.39, 0.11, z1 - z0 - 0.01, c, r, 0.016))
    }
    for (const z of [-0.92, 0.92]) g.move(0, -0.16, z, () => g.box(1.99, 0.14, 0.16, dark(m), 0.025, true))
  }
  return g
}

/** Shared by the walls on both sides, so it has to come out the same for each. */
function post(g: Hewn, m: ItemId, x: number, h: number, w = 0.25) {
  const was = g.rough
  g.rough = 0
  if (isStone(m)) for (let i = 0; i < 5; i++) g.move(x, (i + 0.5) * (h / 5), 0, () => g.box(0.37, h / 5 - 0.014, 0.37, ramp(STONES[(i * 3) % 4], 0.46), 0.055, true))
  else {
    g.move(x, h / 2, 0, () => g.box(w, h, w, dark(m), 0.035, true))
    g.move(x, 0.1, 0, () => g.box(0.36, 0.3, 0.36, STONES[2], 0.05, true))
  }
  g.rough = was
}

function wallGeo(m: ItemId, kind: 'wall' | 'window' | 'door') {
  const g = new Hewn()
  const r = mulberry(m.length * 13 + kind.length)
  // The top stays under the slope of the roof.
  const top = WALL - 0.12
  post(g, m, -1, top)
  post(g, m, 1, top)
  if (isStone(m)) {
    stones(g, -0.9, 0.9, 0, top - 0.2, 0.28, 3)
    stones(g, -0.94, 0.94, top - 0.2, top, 0.37, 9, 0.2)
    return g
  }
  const c = timber(m)
  const d = dark(m)
  g.move(0, top - 0.09, 0, () => g.box(2, 0.21, 0.27, d, 0.035, true))
  if (kind !== 'door') g.move(0, 0.1, 0, () => g.box(1.9, 0.2, 0.25, d, 0.035, true))
  const planks = (x0: number, x1: number, y0: number, y1: number, n: number) => {
    const w = (x1 - x0) / n
    for (let i = 0; i < n; i++) g.move(x0 + (i + 0.5) * w, (y0 + y1) / 2, (r() - 0.5) * 0.034, () => board(g, w - 0.012, y1 - y0, 0.11, c, r), 0, 0, (r() - 0.5) * 0.014)
  }
  if (kind === 'wall') {
    planks(-0.9, 0.9, 0.18, top - 0.16, 5)
    for (const s of [-1, 1]) {
      g.move(0, WALL / 2 - 0.04, s * 0.085, () => g.box(0.16, 2.22, 0.08, d, 0.025, true), 0, 0, s * 0.66)
      // Iron nails where the brace is held.
      for (const q of [-0.86, 0, 0.86]) g.move(-Math.sin(s * 0.66) * q, WALL / 2 - 0.04 + Math.cos(0.66) * q, s * 0.13, () => g.blob([0, 0, 0], [0.03, 0.03, 0.016], C(0xa7a0b0), { detail: 0 }))
    }
  } else if (kind === 'window') {
    planks(-0.9, 0.9, 0.18, 0.92, 5)
    planks(-0.9, 0.9, 1.88, top - 0.16, 5)
    planks(-0.9, -0.62, 0.92, 1.88, 1)
    planks(0.62, 0.9, 0.92, 1.88, 1)
    g.move(0, 0.91, 0, () => g.box(1.5, 0.13, 0.36, d, 0.03, true))
    g.move(0, 1.9, 0, () => g.box(1.46, 0.14, 0.26, d, 0.03, true))
    for (const x of [-0.65, 0.65]) g.move(x, 1.4, 0, () => g.box(0.13, 0.95, 0.24, d, 0.025, true))
    g.move(0, 1.4, 0, () => g.box(0.07, 0.9, 0.08, d, 0.015, true))
    g.move(0, 1.4, 0, () => g.box(1.2, 0.07, 0.08, d, 0.015, true))
    // A box of herbs on the sill.
    g.move(0, 1.02, 0.22, () => g.box(0.96, 0.15, 0.17, ramp(c, 0.36), 0.025, true))
    const q = mulberry(4)
    for (let i = 0; i < 20; i++) {
      const x = (q() - 0.5) * 0.86
      const h = 0.13 + q() * 0.12
      const [a, b] = [(q() - 0.5) * 0.14, (q() - 0.3) * 0.18]
      g.leaf([[x - 0.05, 1.08, 0.22], [x + a * 0.5 - 0.05, 1.08 + h * 0.6, 0.22 + b * 0.6], [x + a, 1.08 + h, 0.22 + b], [x + a * 0.5 + 0.05, 1.08 + h * 0.6, 0.22 + b * 0.6]], [0, 1, 0.4], mix(C(0x5c7a38), C(0xb4bf58), q()))
      if (i % 4 === 0) g.blob([x, 1.1 + h, 0.25], 0.04, [C(0xe8a83a), C(0xf2dfd2), C(0xd2543f)][i % 3], { detail: 0 })
    }
  } else {
    planks(-0.9, 0.9, 2.16, top - 0.16, 5)
    for (const x of [-0.89, 0.89]) g.move(x, 1.07, 0, () => g.box(0.15, 2.14, 0.22, d, 0.03, true))
    g.move(0, 2.14, 0, () => g.box(1.92, 0.17, 0.29, d, 0.035, true))
  }
  return g
}
/** Half of a double door, hinged at x = 0 and reaching to +x. */
function leafGeo(m: ItemId) {
  const g = new Hewn()
  const r = mulberry(m.length + 5)
  const c = timber(m)
  for (let i = 0; i < 3; i++) g.move(0.14 + i * 0.27, 1.05, 0, () => board(g, 0.262, 2.0, 0.085, c, r))
  for (const y of [0.4, 1.7]) {
    g.move(0.41, y, 0, () => g.box(0.76, 0.12, 0.125, IRON, 0.015, true))
    for (const x of [0.14, 0.41, 0.68]) for (const s of [-1, 1]) g.blob([x, y, s * 0.066], [0.026, 0.026, 0.016], C(0xc4bccc), { detail: 0 })
  }
  g.move(0.72, 1.05, 0, () => g.box(0.06, 0.2, 0.19, C(0xc78a4a), 0.015, true))
  return g
}
function fenceGeo(m: ItemId) {
  const g = new Hewn()
  const r = mulberry(m.length + 8)
  const c = timber(m)
  for (const x of [-1, 1]) {
    const was = g.rough
    g.rough = 0
    g.move(x, 0.36, 0, () => g.box(0.24, 1.44, 0.24, ramp(c, 0.42), 0.045, true))
    g.move(x, 1.1, 0, () => g.box(0.31, 0.13, 0.31, ramp(c, 0.56), 0.04, true))
    g.rough = was
  }
  for (const [y, z] of [[0.36, 0.02], [0.8, -0.01]]) g.move(0, y, z, () => board(g, 1.94, 0.19, 0.11, c, r, 0.03), 0, 0, (r() - 0.5) * 0.045)
  return g
}
/** Stones under the edge of a floor, `n` courses deep. */
function skirtGeo(n: number) {
  const g = new Hewn()
  stones(g, -1.04, 1.04, -0.1 - n * 0.3, -0.1, 0.36, 11 + n, 0.34)
  return g
}
function stiltGeo(n: number) {
  const g = new Hewn()
  g.move(0, -0.1 - n * 0.25, 0, () => g.box(0.24, n * 0.5, 0.24, C(0x6c5248), 0.04, true))
  return g
}
/** Planks on beams, with gaps to look down through. */
function dockGeo(m: ItemId) {
  const g = new Hewn()
  const r = mulberry(ITEMS[m].name.length * 17 + m.length)
  const c = mix(timber(m), C(0x8d8296), 0.24)
  for (let i = 0; i < 6; i++) g.move((r() - 0.5) * 0.05, -0.05 + (r() - 0.5) * 0.016, -1 + (i + 0.5) / 3, () => board(g, 1.98 + r() * 0.08, 0.09, 0.292, c, r, 0.02), (r() - 0.5) * 0.02)
  for (const x of [-0.72, 0.72]) g.move(x, -0.19, 0, () => g.box(0.17, 0.19, 2, ramp(dark(m), 0.4), 0.03, true))
  g.finish(0.5, 0, () => { for (let i = 0; i < 6; i++) for (const x of [-0.72, 0.72]) g.move(x, 0.002, -1 + (i + 0.5) / 3, () => g.box(0.045, 0.012, 0.045, IRON, 0.004, true)) })
  return g
}
/** A post that goes down into the water and stands up a little above the planks. */
function pileGeo(n: number) {
  const g = new Hewn()
  const c = C(0x6c5248)
  g.loft([{ p: [0, -0.3 - n * 0.5, 0], r: 0.12 }, { p: [0, -0.4, 0], r: 0.13 }, { p: [0, 0.34, 0], r: 0.135 }, { p: [0.01, 0.42, 0], r: 0.1, c: C(0xb59478) }], 7, (_x, y) => (y < -0.72 ? C(0x3f5240) : ramp(c, 0.5)), { flat: true, along: true })
  for (const y of [0.14, 0.2, 0.26]) g.loft(Array.from({ length: 9 }, (_, i) => ({ p: [Math.cos((i / 8) * 6.283) * 0.15, y, Math.sin((i / 8) * 6.283) * 0.15] as V3, r: 0.03 })), 5, C(0xc4a272), { along: true, flat: true })
  return g
}
/** Steps down from a door, going towards +z. */
function stepsGeo(n: number) {
  const g = new Hewn()
  for (let i = 0; i < n; i++) {
    const y = -0.24 * (i + 1)
    const w = 1.6 + i * 0.06
    const a = w * (0.4 + (i % 2) * 0.2)
    g.move(-w / 2 + a / 2, y - 0.35, 0.3 + i * 0.32, () => g.box(a - 0.02, 0.7, 0.38, STONES[i % 4], 0.05, true))
    g.move(w / 2 - (w - a) / 2, y - 0.35, 0.3 + i * 0.32, () => g.box(w - a - 0.02, 0.7, 0.36, STONES[(i + 1) % 4], 0.05, true))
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

/** Which way a slope faces, as a number that both halves of it share. */
const facing = (dx: number, dz: number) => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 2) : dz > 0 ? 3 : 4)

function roofGeo(m: ItemId, s: RoofShape) {
  const g = new Hewn()
  const thatch = m === 'fiber'
  const base = thatch ? C(0xb8904e) : timber(m)
  const under = thatch ? C(0x4e3828) : ramp(dark(m), 0.12)
  const at = (i: number, j: number) => (s.h[j * 3 + i] / 2) * RISE
  const pt = (i: number, j: number): P2 => [i - 1, j - 1]
  const cen = pt(1, 1)
  const ringIdx: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]]
  const sideOf = [0, 0, 1, 1, 2, 2, 3, 3]
  const out: P2[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const row = thatch ? RISE / 4 : RISE / 5
  // Has to go into a tile a whole number of times, so that rows run on over the next one.
  const cols = thatch ? 11 : 6
  const col = 2 / cols
  const thick = thatch ? 0.11 : 0.085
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
    const own = poly
    // Down the slope the lowest row lies over the tile next to it.
    if (!s.open[side] && gx * out[side][0] + gz * out[side][1] < -1e-4) {
      const on = (q: P2): P2 => [q[0] + out[side][0] * 0.22, q[1] + out[side][1] * 0.22]
      poly = [cen, A, on(A), on(B), B]
    }
    const gl = Math.hypot(gx, gz)
    const flat = gl < 1e-4
    const [dx, dz] = flat ? [0, 1] : [gx / gl, gz / gl]
    const n = norm([-gx, 1, -gz])
    const hs = own.map(H)
    const lo = flat ? 0 : Math.floor(Math.min(...hs) / row + 0.001)
    const hi = flat ? 1 : Math.ceil(Math.max(...hs) / row)
    const across = (p: P2) => p[0] * -dz + p[1] * dx
    const way = flat ? 0 : facing(dx, dz)
    // Dark boards below, seen through the gaps.
    g.leaf(own.map((p) => [p[0], H(p) + 0.004, p[1]] as V3), n, under)
    for (let r = lo; r < hi; r++) {
      const off = (((r % 2) + 2) % 2) * col * 0.5
      const cs = poly.map(across)
      const c0 = Math.floor((Math.min(...cs) - off) / col)
      const c1 = Math.ceil((Math.max(...cs) - off) / col)
      for (let c = c0; c < c1; c++) {
        // Told by place alone, so that a shingle cut by a seam matches its other half.
        const id = (((c % cols) + cols) % cols) + r * 32 + way * 700
        const u = (q: number) => hash2(id, q * 31 + m.length)
        const long = flat ? 0 : row * (thatch ? 0.12 + u(1) * 0.42 : u(1) * u(1) * 0.4)
        const bottom = r * row - long
        const gap = thatch ? 0.006 : 0.008 + u(2) * 0.012
        let q = poly
        if (!flat) {
          q = cut(q, (p) => H(p) - bottom)
          q = cut(q, (p) => (r + 1) * row - H(p))
        }
        const [e0, e1] = [c * col + off + gap, (c + 1) * col + off - gap]
        q = cut(q, (p) => across(p) - e0)
        q = cut(q, (p) => e1 - across(p))
        if (q.length < 3) continue
        const t = thick * (0.62 + u(3) * 0.86)
        const tip = (u(4) - 0.5) * (thatch ? 0.02 : 0.045)
        const tone = mix(ramp(base, 0.24 + u(5) * 0.44), thatch ? C(0xe2c074) : u(6) > 0.8 ? C(0x8f8290) : C(0xb58a5c), thatch ? u(6) * 0.45 : u(7) * 0.3)
        const lift = (p: P2) => {
          const w = (across(p) - e0) / (e1 - e0) - 0.5
          return H(p) + (flat ? 0.05 : t * (1 - (H(p) - bottom) / (row + long)) + 0.014 + w * tip)
        }
        const span = row + long
        g.leaf(q.map((p) => [p[0], lift(p), p[1]] as V3), norm([n[0] + -dz * tip * 3, n[1], n[2] + dx * tip * 3]), (_x, y, _z) => ramp(tone, 0.6 - clamp((y - bottom - t) / span) * 0.34))
        for (let i = 0; i < q.length; i++) {
          const [p, w] = [q[i], q[(i + 1) % q.length]]
          const front = !flat && Math.abs(H(p) - bottom) < 1e-3 && Math.abs(H(w) - bottom) < 1e-3
          const eave = !flat && r === lo && s.open[side] && !front
          const edge = [e0, e1].findIndex((e) => Math.abs(across(p) - e) < 1e-3 && Math.abs(across(w) - e) < 1e-3)
          if (!front && edge < 0 && !eave) continue
          const drop = r === lo && front && s.open[side] ? 0.12 : 0
          const nn: V3 = front || edge < 0 ? [-dx * 0.9, 0.35, -dz * 0.9] : edge ? [-dz, 0.3, dx] : [dz, 0.3, -dx]
          g.leaf([[p[0], lift(p), p[1]], [w[0], lift(w), w[1]], [w[0], H(w) - drop, w[1]], [p[0], H(p) - drop, p[1]]], nn, front ? ramp(tone, thatch ? 0.4 : 0.66) : ramp(tone, 0.3))
          if (front && thatch) for (let j = 0; j < 3; j++) {
            const e = (t: number, far: number): V3 => {
              const [x, z] = [p[0] + (w[0] - p[0]) * t - dx * far, p[1] + (w[1] - p[1]) * t - dz * far]
              return [x, lift(p) - far * gl * 0.9 - 0.004, z]
            }
            g.leaf([e(j / 3, 0), e((j + 1) / 3, 0), e((j + 0.2 + u(8 + j) * 0.6) / 3, 0.07 + u(12 + j) * 0.13)], n, ramp(tone, 0.4 + u(16 + j) * 0.3))
          }
        }
      }
    }
  }
  // Ridges and hips.
  const spine = (a: V3, b: V3) => {
    if (thatch) {
      const pts = curve([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.02, (a[2] + b[2]) / 2], b], 5)
      g.loft(pts.map((p, i) => ({ p: [p[0], p[1] + 0.1, p[2]] as V3, r: (i % 2 ? [0.17, 0.12] : [0.14, 0.1]) as [number, number], c: i % 2 ? ramp(base, 0.62) : ramp(base, 0.34) })), 6, base, { along: true, flat: true })
      return
    }
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const z = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(L)
    const x = new THREE.Vector3(0, 1, 0).cross(z).normalize()
    const y = z.clone().cross(x)
    g.with(new THREE.Matrix4().makeBasis(x, y, z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.1, (a[2] + b[2]) / 2), () => g.box(0.21, 0.13, L + 0.04, dark(m), 0.035, true))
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
        e[0] += (i - 1) * (EAVE + 0.08)
        e[2] += (j - 1) * (EAVE + 0.08)
        e[1] -= (EAVE + 0.08) * (RISE / 2)
      }
    }
    spine([0, at(1, 1), 0], e)
  }
  if (s.h[4] === 1 && s.h.every((v, i) => i === 4 || v === 0)) {
    if (thatch) g.blob([0, at(1, 1) + 0.14, 0], [0.22, 0.17, 0.22], ramp(base, 0.5), { detail: 1, flat: true })
    else g.move(0, at(1, 1) + 0.06, 0, () => g.box(0.26, 0.24, 0.26, dark(m), 0.05))
  }
  return g
}

// ----------------------------------------------------------------- furniture

/** The bell of a stone oven or a ring of stones: blocks set round a circle. */
function ringOfStones(g: Geo, R: number, y: number, h: number, d: number, n: number, r: Rng, o: { skip?: (a: number) => boolean; shift?: number; lean?: number } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ((i + (o.shift ?? 0)) / n) * 6.283
    if (o.skip?.(a)) continue
    g.move(Math.sin(a) * R, y, Math.cos(a) * R, () => g.box((6.283 * R) / n - 0.012, h, d, ramp(STONES[Math.floor(r() * 4)], 0.36 + r() * 0.26), 0.05, true), a, o.lean ?? 0)
  }
}

/** `size` is that of the drawing on it, if there is one. */
function propGeo(piece: PieceId, m: ItemId, size?: [number, number]): Geo {
  const g = new Hewn()
  const tags = (ITEMS[m] as { tags?: string[] } | undefined)?.tags
  const c = tags?.includes('handle') ? timber(m) : C(ITEMS[m].color)
  const d = tags?.includes('handle') ? dark(m) : ramp(c, 0.25)
  const r = mulberry(piece.length * 17 + m.length)
  switch (piece) {
    case 'campfire':
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283
        g.move(Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44, () => g.hull(boulder(r, 0.16 + r() * 0.05, 0.2 + r() * 0.08, 0.13, 5), stonePaint(0x958b92)), a)
      }
      g.loft([{ p: [0, 0.03, 0], r: 0.36, c: C(0x2c2228) }, { p: [0, 0.045, 0], r: 0.22, c: C(0x4a3634) }], 9, C(0x2c2228), { flat: true })
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283 + 0.3
        g.loft([{ p: [Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36], r: 0.062, c: C(0x7d5442) }, { p: [Math.cos(a) * 0.05, 0.36, Math.sin(a) * 0.05], r: 0.045, c: C(0x2a1e24) }], 5, C(0x5a4038), { along: true, flat: true })
      }
      break
    case 'bench':
      g.move(0, 0.78, 0, () => {
        for (let i = 0; i < 3; i++) g.move(0, 0, -0.25 + i * 0.25, () => board(g, 1.44, 0.14, 0.245, c, r, 0.03))
      })
      for (const x of [-0.54, 0.54]) for (const z of [-0.25, 0.25]) g.move(x, 0.36, z, () => g.box(0.17, 0.72, 0.17, d, 0.035, true))
      g.move(0, 0.22, 0, () => g.box(1.2, 0.08, 0.5, ramp(c, 0.36), 0.025, true))
      // An anvil stone, a mallet and a roll of hide.
      g.move(-0.42, 0.85, 0.02, () => g.box(0.32, 0.17, 0.28, IRON, 0.05))
      g.move(0.12, 0.92, 0.12, () => {
        g.loft([{ p: [-0.22, 0, 0], r: 0.024 }, { p: [0.16, 0, 0], r: 0.024 }], 5, C(0xc79c74), { along: true, flat: true })
        g.move(0.18, 0, 0, () => g.box(0.13, 0.14, 0.24, d, 0.03, true))
      }, 0.5)
      g.loft([{ p: [0.3, 0.94, -0.18], r: 0.085 }, { p: [0.64, 0.94, -0.12], r: 0.085 }], 7, C(0xa8654a), { along: true, flat: true })
      for (let i = 0; i < 3; i++) g.move(-0.32 + i * 0.3, 0.34, 0.02, () => g.box(0.24, 0.17, 0.26, [C(0xc7ab88), C(0x7d5442), STONES[2]][i], 0.035))
      break
    case 'furnace':
      for (let j = 0; j < 5; j++) ringOfStones(g, [0.66, 0.65, 0.58, 0.45, 0.3][j], 0.14 + j * 0.27, 0.265, 0.34, [9, 9, 8, 7, 5][j], r, { shift: (j % 2) * 0.5, lean: j > 1 ? (j - 1) * 0.17 : 0, skip: (a) => j < 3 && Math.cos(a) > (j === 2 ? 0.9 : 0.8) })
      g.move(0, 0.8, 0.62, () => g.box(0.78, 0.2, 0.36, STONES[1], 0.06, true))
      for (const s of [-1, 1]) g.move(s * 0.42, 0.34, 0.6, () => g.box(0.2, 0.72, 0.3, STONES[s > 0 ? 0 : 3], 0.05, true))
      g.move(0, 1.62, 0, () => g.box(0.46, 0.5, 0.46, STONES[2], 0.06, true))
      g.move(0, 1.9, 0, () => g.box(0.6, 0.15, 0.6, STONES[1], 0.05, true))
      g.move(0, 1.978, 0, () => g.box(0.32, 0.012, 0.32, C(0x241c22), 0.002, true))
      g.loft([{ p: [0, 0.05, 0.1], r: [0.5, 0.45], c: C(0x241c22) }, { p: [0, 0.75, 0.1], r: [0.4, 0.4], c: C(0x241c22) }], 10, C(0x241c22))
      break
    case 'chest':
      g.box(0.86, 0.42, 0.56, d, 0.02)
      for (let i = 0; i < 3; i++) g.move(0, 0.085 + i * 0.13, 0, () => board(g, 0.9, 0.125, 0.6, c, r, 0.02))
      g.finish(0.55, 0, () => {
        for (const x of [-0.32, 0.32]) g.move(x, 0.21, 0, () => g.box(0.1, 0.45, 0.65, IRON, 0.02, true))
      })
      break
    case 'bed': {
      const straw = C(0xb8965a)
      for (const x of [-0.47, 0.47]) g.move(x, 0.2, 0, () => g.box(0.12, 0.18, 1.95, d, 0.025, true))
      for (const z of [-0.96, 0.96]) g.move(0, z < 0 ? 0.4 : 0.27, z, () => g.box(1.06, z < 0 ? 0.66 : 0.4, 0.12, c, 0.04, true))
      for (const x of [-0.5, 0.5]) for (const z of [-0.95, 0.95]) g.move(x, z < 0 ? 0.43 : 0.28, z, () => g.box(0.19, z < 0 ? 0.9 : 0.58, 0.19, d, 0.045, true))
      g.move(0, 0.29, 0, () => g.box(0.88, 0.18, 1.84, straw, 0.06, true))
      for (let i = 0; i < 40; i++) {
        const x = (r() - 0.5) * 0.86
        const z = (r() - 0.5) * 1.8
        const a = r() * 6.283
        g.leaf([[x, 0.385, z], [x + Math.cos(a) * 0.15, 0.4, z + Math.sin(a) * 0.15], [x + Math.cos(a + 0.22) * 0.15, 0.4, z + Math.sin(a + 0.22) * 0.15]], [0, 1, 0], ramp(straw, 0.3 + r() * 0.5))
      }
      g.move(0, 0.43, -0.68, () => g.box(0.7, 0.18, 0.4, C(0xdccab8), 0.07, true), 0, 0.12)
      // A blanket with a pale border.
      const bl = C(0x8a2e38)
      const trim = C(0xe2c69c)
      for (let i = 0; i < 6; i++) g.move(0, 0.4, -0.28 + i * 0.205, () => g.box(1, 0.1 + (i % 2) * 0.012, 0.212, i === 0 || i === 4 ? trim : ramp(bl, 0.44 + (i % 2) * 0.12), 0.03, true))
      for (const s of [-1, 1]) g.move(s * 0.5, 0.29, 0.235, () => g.box(0.05, 0.24, 1.23, ramp(bl, 0.36), 0.02, true))
      break
    }
    case 'lamp':
      g.box(0.44, 0.13, 0.44, STONES[2], 0.045)
      g.move(0, 0.8, 0, () => g.box(0.12, 1.5, 0.12, c, 0.03, true))
      g.move(0.14, 1.56, 0, () => g.box(0.46, 0.11, 0.1, d, 0.025, true))
      g.move(0.1, 1.36, 0, () => g.box(0.07, 0.34, 0.07, d, 0.018, true), 0, 0, -0.75)
      g.finish(0.45, 0, () => g.move(0.26, 1.24, 0, () => {
        g.move(0, 0.25, 0, () => g.box(0.27, 0.05, 0.27, IRON, 0.015, true))
        g.loft([{ p: [0, 0.27, 0], r: 0.16 }, { p: [0, 0.36, 0], r: 0.03 }], 4, IRON, { flat: true, twist: Math.PI / 4 })
        g.move(0, -0.02, 0, () => g.box(0.25, 0.05, 0.25, IRON, 0.015, true))
        for (const x of [-0.105, 0.105]) for (const z of [-0.105, 0.105]) g.move(x, 0.11, z, () => g.box(0.03, 0.25, 0.03, IRON, 0.006, true))
      }))
      break
    case 'moonlamp': {
      // A post that bends into a crescent, and the stone hangs in it without touching.
      g.box(0.46, 0.13, 0.46, STONES[2], 0.045)
      for (const [x, z] of [[-0.2, 0.16], [0.21, -0.12], [0.1, 0.23]]) g.hull(boulder(r, 0.1, 0.12, 0.3, 5).map(([a, b, e]) => [a + x, b, e + z] as V3), stonePaint(0x6f68b4))
      const at = (a: number, q: number): V3 => [Math.sin(a) * q, 1.47 - Math.cos(a) * q, 0]
      g.loft(curve([[0, 0.05, 0], [0.02, 0.45, 0.02], [-0.015, 0.8, 0], [0, 1.12, 0]], 5).map((p, i) => ({ p, r: 0.085 - i * 0.005 })), 6, c, { along: true, flat: true })
      const n = 14
      g.loft(Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n
        return { p: at((t - 0.42) * 4.7, 0.36), r: 0.02 + 0.075 * Math.sin(Math.min(1, t / 0.84) * Math.PI) ** 0.8 * (t < 0.84 ? 1 : 0) + 0.012, c: ramp(c, 0.42 + (i % 2) * 0.12) }
      }), 6, c, { along: true, flat: true })
      for (const y of [0.98, 1.05]) g.move(0, y, 0, () => g.box(0.2, 0.045, 0.2, d, 0.015, true), y)
      const white = C(0xffffff)
      g.finish(0.3, 1.25, () => {
        g.move(0, 1.4, 0, () => shard(g, 0.3, 0.085, C(0xa79bff), white, r))
        g.move(0, 1.42, 0, () => shard(g, 0.17, 0.08, C(0x8f86f4), white, r), 0.5, Math.PI)
      })
      g.finish(0, 1, () => { for (const [x, y, z] of [[0.15, 1.33, 0.06], [-0.14, 1.56, -0.05], [0.1, 1.68, -0.07], [-0.12, 1.29, 0.08]]) g.move(x, y, z, () => shard(g, 0.06, 0.02, C(0xb9b0ff), white, r), 0, x * 5, y) })
      break
    }
    case 'table':
      for (let i = 0; i < 4; i++) g.move(-0.36 + i * 0.24, 0.72, 0, () => board(g, 0.236, 0.1, 1.04, c, r, 0.025))
      for (const x of [-0.36, 0.36]) for (const z of [-0.38, 0.38]) g.move(x, 0.34, z, () => g.box(0.14, 0.68, 0.14, d, 0.035, true))
      for (const z of [-0.38, 0.38]) g.move(0, 0.6, z, () => g.box(0.7, 0.11, 0.07, d, 0.02, true))
      // A bowl of fruit and a cup.
      g.loft([{ p: [0.1, 0.77, 0.05], r: 0.09 }, { p: [0.1, 0.87, 0.05], r: 0.2 }, { p: [0.1, 0.86, 0.05], r: 0.16, c: C(0x5e3c34) }], 9, C(0xb0805a), { flat: true })
      for (const [x, z] of [[0.05, 0.02], [0.17, 0.09], [0.11, -0.03]]) g.blob([x, 0.9, z], 0.07, C(0xd0404a), { detail: 1, flat: true })
      g.loft([{ p: [-0.24, 0.77, 0.24], r: 0.05 }, { p: [-0.24, 0.9, 0.24], r: 0.065 }, { p: [-0.24, 0.89, 0.24], r: 0.045, c: C(0x3a2830) }], 7, C(0xd8c2a8), { flat: true })
      break
    case 'chair':
      g.move(0, 0.43, 0, () => g.box(0.5, 0.09, 0.48, c, 0.025, true))
      for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) g.move(x, z < 0 ? 0.5 : 0.2, z, () => g.box(0.1, z < 0 ? 1 : 0.4, 0.1, d, 0.025, true))
      for (const y of [0.66, 0.86]) g.move(0, y, -0.18, () => board(g, 0.38, 0.14, 0.06, c, r))
      g.move(0, 0.49, 0.02, () => g.box(0.4, 0.07, 0.38, C(0x9c3a3c), 0.025, true))
      break
    case 'frame': return frameGeo(m, ...(size ?? [1, 0.75]))
    case 'easel': return easelGeo(m, ...(size ?? [0.88, 0.7]))
    case 'mural': return plasterGeo()
    case 'rug':
      if (size && m === 'fiber') return carpetGeo(...size)
      if (m === 'fiber') {
        for (let i = 0; i < 6; i++) {
          const R = 0.8 - i * 0.13
          g.loft([{ p: [0, 0.012, 0], r: R }, { p: [0, 0.028 + i * 0.002, 0], r: R - 0.02 }], 12, i % 2 ? C(0x9a7c46) : i === 2 ? C(0x9c3a3c) : C(0xc4a464), { flat: true })
        }
      } else {
        const pts: P2[] = [[0, 0.98], [0.2, 0.8], [0.62, 0.86], [0.58, 0.5], [0.48, 0.02], [0.64, -0.5], [0.34, -0.58], [0.1, -0.88], [-0.1, -0.88], [-0.34, -0.58], [-0.64, -0.5], [-0.48, 0.02], [-0.58, 0.5], [-0.62, 0.86], [-0.2, 0.8]]
        // Painted on is the side without hair.
        const fur = size ? mix(C(0xd9b083), c, 0.16) : m === 'hideMoose' ? C(0x4a3a40) : mix(c, C(0x7a5a50), 0.25)
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % pts.length]
          g.leaf([[0, 0.05, 0.05], [q[0] * 0.86, 0.04, q[1] * 0.86], [p[0] * 0.86, 0.04, p[1] * 0.86]], norm([p[0] * 0.3, 1, p[1] * 0.3]), ramp(fur, 0.44 + (i % 3) * 0.08))
          // Tufts all the way round.
          for (let k = 0; k < 3; k++) {
            const [t0, t1] = [k / 3, (k + 1) / 3]
            const e = (t: number, s: number): V3 => [(p[0] + (q[0] - p[0]) * t) * s, s > 0.9 ? 0.012 : 0.04, (p[1] + (q[1] - p[1]) * t) * s]
            g.leaf([e(t0, 0.85), e(t1, 0.85), e((t0 + t1) / 2, 1.08)], [p[0] * 0.4, 0.9, p[1] * 0.4], ramp(mix(fur, C(0xd8c2a8), m === 'hideDeer' ? 0.4 : 0.14), 0.4 + (k % 2) * 0.2))
          }
        })
      }
      break
    case 'pot': {
      const clay = C(0xb0624a)
      g.loft([{ p: [0, 0, 0], r: 0.14 }, { p: [0, 0.16, 0], r: 0.22 }, { p: [0, 0.28, 0], r: 0.2 }, { p: [0, 0.29, 0], r: 0.24, c: C(0xd08a66) }, { p: [0, 0.35, 0], r: 0.24, c: C(0xd08a66) }, { p: [0, 0.33, 0], r: 0.18, c: C(0x3f2c2c) }], 8, clay, { flat: true })
      const fc = C(ITEMS[m].color)
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4
        const nn = (s: number): V3 => norm([Math.cos(a + s) * 0.5, 0.9, Math.sin(a + s) * 0.5])
        for (const s of [-1, 1]) g.leaf([[0, 0.32, 0], [Math.cos(a) * 0.17, 0.46, Math.sin(a) * 0.17], [Math.cos(a) * 0.32, 0.38, Math.sin(a) * 0.32], [Math.cos(a + s * 0.42) * 0.2, 0.41, Math.sin(a + s * 0.42) * 0.2]], nn(s), ramp(mix(C(0x5f7f3c), C(0xa8b552), r()), s > 0 ? 0.55 : 0.36))
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4
        const R = 0.03 + (i / 7) * 0.2
        const h = 0.66 + r() * 0.16 - R * 0.5
        const p: V3 = [Math.cos(a) * R * 1.3, h, Math.sin(a) * R * 1.3]
        g.strand([[Math.cos(a) * R * 0.5, 0.3, Math.sin(a) * R * 0.5], [p[0] * 0.8, h * 0.7, p[2] * 0.8], p], 0.016, C(0x5c6c2e), C(0x8c9640), { flat: 0.9, n: 2, root: 1 })
        for (let k = 0; k < 5; k++) {
          const u = (k / 5) * 6.283 + i
          const q = (R2: number, w: number, y: number): V3 => [p[0] + Math.cos(u + w) * R2, h + y, p[2] + Math.sin(u + w) * R2]
          g.leaf([q(0.01, 0, 0), q(0.09, 0.5, 0.03), q(0.13, 0, 0.045)], norm([Math.cos(u + 1.2) * 0.35, 1, Math.sin(u + 1.2) * 0.35]), ramp(fc, 0.62))
          g.leaf([q(0.01, 0, 0), q(0.13, 0, 0.045), q(0.09, -0.5, 0.03)], norm([Math.cos(u - 1.2) * 0.35, 1, Math.sin(u - 1.2) * 0.35]), ramp(fc, 0.38))
        }
        g.blob([p[0], h + 0.022, p[2]], [0.034, 0.026, 0.034], C(0xf0c050), { detail: 0 })
      }
      break
    }
    case 'banner': {
      g.box(0.52, 0.16, 0.52, STONES[2], 0.05)
      g.move(0, 1.56, 0, () => g.box(0.13, 2.9, 0.13, C(0x7d5a48), 0.032, true))
      g.move(0, 2.74, 0.07, () => g.box(1.14, 0.12, 0.12, C(0x5e4038), 0.03, true))
      g.finish(0.6, 0, () => {
        g.loft([{ p: [0, 3, 0], r: 0.1 }, { p: [0, 3.1, 0], r: 0.13 }, { p: [0, 3.36, 0], r: 0.012 }], 5, C(0xc78f4c), { flat: true })
        for (const x of [-0.6, 0.6]) g.blob([x, 2.74, 0.07], [0.075, 0.085, 0.085], C(0xc78f4c), { detail: 0 })
      })
      // Cloth with a pale border and the island's crest, cut into two tails.
      const dye = mix(C((ITEMS[m] as { dye?: number }).dye ?? ITEMS[m].color), C(0x4a2434), 0.34)
      const trim = C(0xe6d2b2)
      const { W, L, nx, fold, end } = FLAG
      const cloth = (x: number, y: number, up = 0): V3 => [x * W, FLAG.top - y, fold(x, y / L) + up]
      g.bend = (_x, y) => FLAG.sway(y)
      for (let i = 0; i < nx; i++) {
        const [a, b] = [(i / nx) * 2 - 1, ((i + 1) / nx) * 2 - 1]
        for (let j = 0; j < 5; j++) {
          const y = (x: number, k: number) => (end(x) * k) / 5
          const slope = Math.cos(((a + b) / 2) * 7 + (j / 5) * 2.4)
          const col = ramp(dye, 0.46 + slope * 0.12 - j * 0.02)
          for (const s of [1, -1]) g.leaf([cloth(a, y(a, j), s * 0.004), cloth(b, y(b, j), s * 0.004), cloth(b, y(b, j + 1), s * 0.004), cloth(a, y(a, j + 1), s * 0.004)], norm([-slope * 0.3 * s, 0.25, s]), s > 0 ? col : ramp(col, 0.4))
          // Border along both sides.
          if (i === 0 || i === nx - 1) for (const s of [1, -1]) {
            const [o, e] = i === 0 ? [a, a + 0.15] : [b, b - 0.15]
            g.leaf([cloth(o, y(o, j), s * 0.011), cloth(e, y(e, j), s * 0.011), cloth(e, y(e, j + 1), s * 0.011), cloth(o, y(o, j + 1), s * 0.011)], [0, 0.25, s], ramp(trim, s > 0 ? 0.52 : 0.4))
          }
        }
        for (const s of [1, -1]) g.leaf([cloth(a, end(a) - 0.13, s * 0.012), cloth(b, end(b) - 0.13, s * 0.012), cloth(b, end(b), s * 0.012), cloth(a, end(a), s * 0.012)], [0, 0.3, s], ramp(trim, s > 0 ? 0.56 : 0.4))
      }
      if (!size) crest(g, (x, y) => cloth(x * 0.62, 0.72 - y * 0.29, 0.016), () => ramp(trim, 0.56), [0, 2, -1])
      g.bend = () => 0
      break
    }
    case 'tent': {
      // Hides over crossed poles, open to the front (+z), with a pale hem and tufts where the fur is thick.
      const hide = m === 'hideDeer' ? C(0xb88556) : m === 'hideRabbit' ? C(0xb59a80) : m === 'hideBear' ? C(0x6a4636) : m === 'hideMoose' ? C(0x5c4644) : m === 'hideWolf' ? C(0x827a88) : C(0x8a5c48)
      const pale = mix(hide, C(0xf2dfbc), 0.62)
      const pole = C(0x7a5442)
      const [W, L, H] = [0.98, 1.12, 1.62]
      for (const z of [-L - 0.06, L + 0.06]) for (const k of [-1, 1]) g.loft([{ p: [k * (W + 0.1), 0, z], r: 0.045 }, { p: [-k * 0.16, H + 0.28, z], r: 0.03 }], 5, ramp(pole, k > 0 ? 0.56 : 0.42), { along: true, flat: true })
      g.loft([{ p: [0, H + 0.02, -L - 0.3], r: 0.04 }, { p: [0, H + 0.02, L + 0.34], r: 0.04 }], 5, ramp(pole, 0.6), { along: true, flat: true })
      // Each side is three hides sewn together, hanging a little between ridge and pegs.
      const at = (k: number, u: number, v: number): V3 => {
        const sag = Math.sin(v * Math.PI) * 0.07 + Math.sin(u * Math.PI * 3) * 0.02
        return [k * (0.03 + v * W - sag * 0.8), H * (1 - v) + 0.04 - sag * 0.4, (u - 0.5) * 2 * L]
      }
      for (const k of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at(k, a / 6, b / 3))
        const c = j === 2 ? mix(hide, pale, 0.28) : hide
        g.leaf(q, norm([k * H, W, 0]), ramp(c, 0.42 + ((i * 5 + j * 3) % 4) * 0.055 + (i % 2) * 0.05))
        g.leaf(q.map(([x, y, z]) => [x - k * 0.02, y - 0.015, z] as V3), norm([-k * H, -W, 0]), ramp(c, 0.16))
      }
      // Hem, seams and stitches.
      for (const k of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const [a, b] = [at(k, i / 6, 1), at(k, (i + 1) / 6, 1)]
          g.leaf([[a[0] + k * 0.02, a[1] + 0.13, a[2]], [b[0] + k * 0.02, b[1] + 0.13, b[2]], [b[0] + k * 0.05, 0.01, b[2]], [a[0] + k * 0.05, 0.01, a[2]]], norm([k, 0.6, 0]), ramp(pale, 0.5 + (i % 2) * 0.1))
        }
        for (const u of [0, 1 / 3, 2 / 3, 1]) for (let j = 0; j < 5; j++) {
          const [a, b] = [at(k, u, j / 5), at(k, u, (j + 0.86) / 5)]
          const wide = u === 0 || u === 1 ? 0.075 : 0.022
          g.leaf([[a[0] + k * 0.014, a[1] + 0.012, a[2] - wide], [a[0] + k * 0.014, a[1] + 0.012, a[2] + wide], [b[0] + k * 0.014, b[1] + 0.012, b[2] + wide], [b[0] + k * 0.014, b[1] + 0.012, b[2] - wide]], norm([k * H, W, 0]), ramp(pale, 0.58))
        }
        for (const u of [0.02, 0.5, 0.98]) {
          const p = at(k, u, 1)
          g.loft([{ p: [p[0] + k * 0.14, 0, p[2]], r: 0.03 }, { p: [p[0] + k * 0.2, 0.2, p[2]], r: 0.02 }], 5, ramp(pole, 0.5), { along: true, flat: true })
        }
      }
      // The back is closed, the front hangs open on both sides.
      g.leaf([[0, H, -L], [-W, 0.04, -L], [W, 0.04, -L]], [0, 0.1, -1], ramp(hide, 0.36))
      g.leaf([[0, H, -L + 0.03], [W, 0.04, -L + 0.03], [-W, 0.04, -L + 0.03]], [0, 0, 1], ramp(hide, 0.14))
      for (const k of [-1, 1]) {
        g.leaf([[k * 0.02, H, L], [k * 0.34, H * 0.62, L + 0.05], [k * 0.62, 0.05, L + 0.13], [k * W, 0.04, L]], [k * 0.4, 0.2, 1], ramp(hide, k > 0 ? 0.6 : 0.5))
        g.leaf([[k * 0.02, H, L + 0.012], [k * 0.34, H * 0.62, L + 0.062], [k * 0.4, H * 0.6, L + 0.062], [k * 0.07, H * 0.97, L + 0.012]], [k * 0.4, 0.2, 1], ramp(pale, 0.6))
        g.leaf([[k * 0.34, H * 0.62, L + 0.062], [k * 0.62, 0.05, L + 0.142], [k * 0.7, 0.05, L + 0.13], [k * 0.4, H * 0.6, L + 0.058]], [k * 0.4, 0.2, 1], ramp(pale, 0.52))
      }
      // Furs to sleep on.
      g.move(0, 0.05, -0.1, () => g.box(1.1, 0.1, 1.7, ramp(hide, 0.34), 0.05, true))
      g.move(0.02, 0.12, -0.7, () => g.box(0.62, 0.12, 0.32, pale, 0.05, true), 0.1)
      g.move(-0.04, 0.1, 0.15, () => g.box(1, 0.08, 1.05, C(0x8a2e38), 0.04, true), 0.05)
      if (m !== 'hideDeer') for (const k of [-1, 1]) for (let i = 0; i < 9; i++) {
        const p = at(k, (i + 0.5) / 9, 0.05)
        g.leaf([[p[0], p[1] + 0.03, p[2] - 0.13], [p[0], p[1] + 0.03, p[2] + 0.13], [p[0] + k * 0.13, p[1] - 0.22, p[2] + (i % 2 ? 0.04 : -0.04)]], norm([k * H, W + 0.4, 0]), ramp(pale, 0.44 + (i % 2) * 0.16))
      }
      break
    }
    case 'plot': soil(g); break
    case 'stall': {
      // A counter that leans towards whoever comes by, under a striped awning.
      const wood = C(0x8a6248)
      const dye = mix(C(ITEMS[m].color), C(0x5a2434), 0.22)
      const cream = C(0xf0dcb8)
      for (const x of [-0.92, 0.92]) {
        for (const [z, h] of [[-0.42, 2.34], [0.46, 1.96]]) g.move(x, h / 2, z, () => g.box(0.12, h, 0.12, ramp(wood, x < 0 ? 0.42 : 0.54), 0.03, true))
        g.move(x, 2.13, 0.02, () => g.box(0.1, 0.1, 1.04, ramp(wood, 0.36), 0.025, true), 0, 0.408)
      }
      for (let i = 0; i < 3; i++) g.move(0, 0.86 - i * 0.028, -0.2 + i * 0.26, () => board(g, 1.98, 0.09, 0.27, wood, r, 0.025), 0, 0.12)
      g.move(0, 0.8, 0.46, () => g.box(2.02, 0.17, 0.07, ramp(wood, 0.6), 0.02, true))
      for (const y of [0.18, 0.46]) g.move(0, y, 0.4, () => board(g, 1.72, 0.2, 0.05, ramp(wood, 0.4), r))
      // Cloth hung over the front, with the island's crest.
      const front: Paint = (x) => ramp(dye, 0.5 + (Math.floor(x * 9 + 40) % 2) * 0.1)
      g.plate((u, v) => [(u - 0.5) * 0.74, 0.74 - v * 0.5 - (1 - Math.abs(u - 0.5) * 2) * v * 0.16, 0.505 + Math.sin(u * 9) * 0.012 * v], [0, 0.5, -1], { nu: 6, nv: 3, main: front, rim: ramp(cream, 0.56), ru: 0.09, rv: 0.12, sides: [true, true, false, true], lift: 0.004, thick: 0.014 })
      crest(g, (x, y) => [x * 0.17, 0.46 + y * 0.17, 0.53], ramp(cream, 0.6), [0, 0.46, -1])
      // Seven strips of cloth from the ridge to the eave, each hanging a little.
      const n = 7
      const at = (u: number, v: number, dy = 0): V3 => [(u - 0.5) * 2.3, 2.44 - v * 0.56 - Math.sin(v * Math.PI) * 0.05 + Math.sin(u * n * Math.PI) ** 2 * 0.025 + dy, -0.6 + v * 1.36]
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? cream : dye
        for (let j = 0; j < 4; j++) {
          const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at(a / n, b / 4))
          g.leaf(q, norm([((i % 2) - 0.5) * 0.12, 1, 0.42]), ramp(c, 0.44 + j * 0.05 + (i % 2) * 0.02))
          g.leaf(q.map(([x, y, z]) => [x, y - 0.018, z] as V3), [0, -1, -0.3], ramp(c, 0.18))
        }
        // The edge is cut in rounds.
        const [a, b, mid] = [at(i / n, 1), at((i + 1) / n, 1), at((i + 0.5) / n, 1)]
        g.leaf([a, b, [b[0] - 0.02, b[1] - 0.17, b[2] + 0.03], [mid[0], mid[1] - 0.25, mid[2] + 0.035], [a[0] + 0.02, a[1] - 0.17, a[2] + 0.03]], [0, 0.3, 1], ramp(c, 0.58))
        g.leaf([a, b, [b[0] - 0.02, b[1] - 0.17, b[2] + 0.015], [mid[0], mid[1] - 0.25, mid[2] + 0.02], [a[0] + 0.02, a[1] - 0.17, a[2] + 0.015]], [0, 0.1, -1], ramp(c, 0.26))
      }
      g.finish(0.6, 0, () => { for (const x of [-0.92, 0.92]) g.loft([{ p: [x, 2.34, -0.42], r: 0.09 }, { p: [x, 2.44, -0.42], r: 0.1 }, { p: [x, 2.6, -0.42], r: 0.01 }], 5, C(0xc78f4c), { flat: true }) })
      break
    }
    case 'sign':
      g.move(0, 0.75, 0, () => g.box(0.13, 1.5, 0.13, d, 0.03, true), 0.1)
      g.move(0, 1.2, 0.08, () => {
        for (const [y, w] of [[0.15, 0.98], [-0.13, 0.9]]) g.move(0, y, 0, () => board(g, w, 0.27, 0.07, c, r, 0.03), 0, 0, (r() - 0.5) * 0.03)
        g.finish(0.6, 0, () => { for (const y of [0.15, -0.13]) for (const x of [-0.06, 0.06]) g.move(x, y, 0.045, () => g.box(0.04, 0.04, 0.03, IRON, 0.01, true)) })
        // Somebody has written on it.
        if (!size) for (const [y, list] of [[0.15, [[-0.32, 0.16], [-0.13, 0.12], [0.2, 0.2], [0.38, 0.08]]], [-0.13, [[-0.28, 0.2], [0.02, 0.24], [0.27, 0.1]]]] as [number, [number, number][]][]) for (const [x, w] of list) g.move(x, y + (r() - 0.5) * 0.05, 0.039, () => g.box(w, 0.032, 0.008, ramp(d, 0.2), 0.002, true), 0, 0, (r() - 0.5) * 0.12)
      }, 0, -0.08, -0.03)
      break
    default:
  }
  return g
}
/** A thing as it lies on a counter: no wider than a hand's span or two. */
function goodGeo(s: Stack): THREE.BufferGeometry {
  const made = iconGeo(s)
  const g = made instanceof Geo ? made.build() : made
  const slot = item(s.id).slot
  if (slot === 'hand') g.rotateY(Math.PI / 2 - 0.3)
  else if (slot === 'body' || slot === 'back') g.rotateX(-1.2)
  g.computeBoundingBox()
  const b = g.boundingBox!
  const k = (slot === 'hand' ? 0.62 : 0.4) / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  g.scale(k, k, k)
  return g
}
/** Where a whole village leaves word: a roofed board with papers pinned to it. */
function noticeGeo(m: ItemId): Geo {
  const g = new Hewn()
  const [c, d] = [timber(m), dark(m)]
  const r = mulberry(77)
  for (const x of [-0.92, 0.92]) {
    g.move(x, 1.06, 0, () => g.box(0.17, 2.12, 0.17, d, 0.04, true))
    g.move(x, 0.08, 0, () => g.box(0.36, 0.2, 0.36, STONES[x > 0 ? 0 : 2], 0.06, true), 0.2)
    g.move(x * 0.84, 1.9, 0, () => g.box(0.09, 0.42, 0.09, d, 0.02, true), 0, 0, x > 0 ? 0.75 : -0.75)
  }
  for (let i = 0; i < 4; i++) g.move(0, 0.78 + i * 0.25, 0, () => board(g, 1.76, 0.245, 0.08, c, r, 0.025))
  for (const y of [0.62, 1.7]) g.move(0, y, 0.02, () => g.box(1.9, 0.09, 0.13, ramp(d, 0.6), 0.025, true))
  // Shingles in two rows on either side of the ridge.
  for (const k of [-1, 1]) for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) g.move(-0.98 + i * 0.392 + (j ? 0.04 : -0.03), 2.2 - j * 0.15, k * (0.12 + j * 0.2), () => board(g, 0.38, 0.055, 0.3, mix(C(0x9c4a3c), C(0x7a3c40), r()), r, 0.02), 0, k * 0.62)
  g.move(0, 2.32, 0, () => g.box(2.4, 0.11, 0.13, d, 0.035, true))
  // What people have pinned up.
  for (const [x, y, w, h, a] of [[-0.6, 1.36, 0.3, 0.38, 0.05], [-0.2, 1.22, 0.34, 0.44, -0.06], [0.24, 1.4, 0.28, 0.34, 0.08], [0.62, 1.2, 0.32, 0.4, -0.03], [-0.56, 0.9, 0.28, 0.24, -0.09], [0.2, 0.92, 0.36, 0.24, 0.04]]) g.move(x, y, 0.052, () => {
    g.box(w, h, 0.012, ramp(C(0xf3e2ba), 0.46 + r() * 0.2), 0.004, true)
    for (let i = 0; i < Math.round(h * 13) - 1; i++) g.move((r() - 0.5) * 0.04, h / 2 - 0.075 - i * 0.07, 0.008, () => g.box(w * (0.45 + r() * 0.3), 0.018, 0.004, C(0x7a5a4c), 0.001, true))
    g.finish(0.5, 0, () => g.move(0, h / 2 - 0.03, 0.014, () => g.box(0.045, 0.045, 0.03, C(0xc23c30), 0.012, true)))
  }, 0, 0, a)
  return g
}
function lidGeo(m: ItemId) {
  const g = new Hewn()
  const c = timber(m)
  // Hinged at the back.
  for (let i = 0; i < 3; i++) g.move(0, [0.05, 0.11, 0.05][i], 0.1 + i * 0.185, () => g.box(0.9, 0.12, 0.21, ramp(c, 0.42 + (i % 2) * 0.12), 0.025, true), 0, [-0.42, 0, 0.42][i])
  g.finish(0.55, 0, () => {
    for (const x of [-0.32, 0.32]) for (let i = 0; i < 3; i++) g.move(x, [0.056, 0.118, 0.056][i], 0.1 + i * 0.185, () => g.box(0.1, 0.13, 0.215, IRON, 0.018, true), 0, [-0.42, 0, 0.42][i])
    g.move(0, 0.0, 0.6, () => g.box(0.15, 0.18, 0.06, C(0xc78f4c), 0.02, true))
  })
  return g
}

/** The model of a piece on its own, for pictures and previews. */
export function pieceGeo(piece: PieceId, m: ItemId, shape?: RoofShape): Geo {
  if (piece === 'floor') return floorGeo(m)
  if (piece === 'dock') return dockGeo(m)
  if (piece === 'raft' || piece === 'sail') return boatGeo(piece, m)
  if (piece === 'fence') return fenceGeo(m)
  if (piece === 'roof') return roofGeo(m, shape ?? { h: [0, 0, 0, 0, 1, 0, 0, 0, 0], open: [true, true, true, true] })
  if (piece === 'wall' || piece === 'window' || piece === 'door') {
    const g: Geo = wallGeo(m, piece)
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
export function copy(to: Geo, from: Geo) {
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const nm = new THREE.Matrix3().getNormalMatrix(to.at)
  for (let i = 0; i < from.pos.length; i += 3) {
    v.set(from.pos[i], from.pos[i + 1], from.pos[i + 2]).applyMatrix4(to.at)
    n.set(from.nor[i], from.nor[i + 1], from.nor[i + 2]).applyMatrix3(nm).normalize()
    to.pos.push(v.x, v.y, v.z)
    to.nor.push(n.x, n.y, n.z)
    to.col.push(from.col[i], from.col[i + 1], from.col[i + 2])
    const k = i / 3
    to.sway.push(from.sway[k])
    to.mat.push(from.mat[k * 2], from.mat[k * 2 + 1])
  }
}

export interface Light {
  x: number
  y: number
  z: number
  kind: 'fire' | 'lamp' | 'furnace' | 'rune' | 'sun' | 'moon' | 'glow' | 'ember' | 'gate'
  id: number
  /** How much of its full strength it has, 1 if nothing else is said. */
  k?: number
  /** How large the shine around it is, compared with what is usual for its kind. */
  halo?: number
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
  private readonly wood = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, sway: true, gloss: true, rim: 0.25, key: 'house' })
  private readonly walls = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, hole: true, rim: 0.25, ...CUT })
  private readonly roofs = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, hole: true, rim: 0.25, key: 'roof' })
  private readonly glass = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.86, side: THREE.DoubleSide })
  private readonly panes: THREE.InstancedMesh
  private readonly prints = new Prints()
  /** What there was to be seen of the drawings the last time, and whether somebody was painting. */
  private rev = -1
  private busy = false
  dirty = true
  hover = -1
  lights: Light[] = []
  /** 0 outside, 1 inside: how far roofs over the player have opened. */
  private open = new Map<string, number>()
  private wallCut = new Map<number, number>()
  private doors = new Map<number, number>()
  private lids = new Map<number, number>()
  private glance = 0
  private glanced = ''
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
    this.group.add(this.panes, this.prints.group)
  }

  private batch(key: string, make: () => Geo | THREE.BufferGeometry, mat: THREE.Material): Batch {
    let b = this.batches.get(key)
    if (!b) {
      const g = make()
      b = new Batch(g instanceof Geo ? g.build() : g, mat, true, 320)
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

  /** Whether a wall, or the one something hangs on, has given way to the view. */
  readonly cut = (s: Struct): boolean => {
    const wall = PIECES[s.piece].layer === 'hang' ? this.world.edges.get(edgeKey(...edgeOf(s.tx, s.tz, s.r))) : s
    return !!wall && (this.wallCut.get(wall.id) ?? 0) > 0.5
  }

  /** Whether a place lies under a roof that is closed, at least `edge` metres in from its rim. */
  covered(x: number, z: number, edge = 0): boolean {
    for (const [a, b] of edge ? [[-edge, -edge], [edge, -edge], [-edge, edge], [edge, edge]] : [[0, 0]]) {
      const k = `${Math.floor((x + a) / 2)},${Math.floor((z + b) / 2)}`
      if (!this.world.roofs.has(k) || (this.open.get(k) ?? 0) > 0.05) return false
    }
    return true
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
    // Drawings that are being painted right now, and how far they are.
    const work = new Map<number, [id: string, done: number]>()
    for (const q of w.players) if (q.act.k === 'toil' && q.act.on === 's' && q.act.art && q.act.id !== undefined) work.set(q.act.id, [q.act.art, clamp(q.act.t / q.act.len)])
    if (this.busy || work.size || this.rev !== gallery.rev) this.dirty = true
    this.busy = work.size > 0
    this.rev = gallery.rev
    // Now and then, a look at what has grown and what has been sold.
    if ((this.glance -= dt) < 0) {
      this.glance = 0.5
      let sum = ''
      for (const s of w.structs.values()) {
        if (Math.hypot(s.x - focus.x, s.z - focus.z) > radius + 3) continue
        if (s.crop) sum += s.id + s.crop.id + stageOf(grown(w, s))
        else if (s.piece === 'stall') for (const q of s.box!) sum += q ? q.id[0] + q.id.length + (q.make?.art ?? '') : '-'
      }
      if (sum !== this.glanced) this.dirty = true
      this.glanced = sum
    }
    if (!this.dirty && this.born.size === 0 && !this.fading) return
    this.at.copy(focus)
    this.dirty = false

    for (const b of this.batches.values()) b.n = 0
    this.prints.begin()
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
      } else if (s.piece === 'moonlamp') lit.push({ x: s.x, y: s.y + 1.47, z: s.z, kind: 'moon', id: s.id })
      else if (s.piece === 'furnace') {
        const a = s.r * (Math.PI / 2)
        lit.push({ x: s.x + Math.sin(a) * 0.6, y: s.y + 0.35, z: s.z + Math.cos(a) * 0.6, kind: 'furnace', id: s.id })
      }
    }
    this.lights = lit
    const camX = Math.sin(yaw)
    const camZ = Math.cos(yaw)
    /** Shows what is painted on something, and tells how large it has become. */
    const paint = (s: Struct, m: THREE.Matrix4, o: Shine): [number, number] | undefined => {
      const now = work.get(s.id)
      const id = now?.[0] ?? s.art?.id
      if (!gallery.open(id)) return undefined
      const far = Math.hypot(s.x - focus.x, s.z - focus.z)
      const sheet = gallery.sheet(id, far)
      if (!sheet) return undefined
      const patch = patchOf(w, s, id, sheet.w, sheet.h, (w.pictures.get(id)?.mood.full ?? 0) > 0.96)
      if (patch) this.prints.add(id, patch, m, far, { ...o, done: now?.[1] ?? 1 })
      const room = s.piece === 'rug' ? ROOM.carpet : s.piece in ROOM ? ROOM[s.piece as keyof typeof ROOM] : null
      return room ? (fit(sheet.w, sheet.h, room[0], room[1]).map(inSteps) as [number, number]) : [1, 1]
    }
    const hung: [Struct, number, number, number][] = []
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
        const dock = s.piece === 'dock'
        // Planks of a pier lie across the way one walks.
        const on = (a: number, b: number) => Number(w.floors.has(`${s.tx + a},${s.tz + b}`))
        const across = dock ? on(1, 0) + on(-1, 0) > on(0, 1) + on(0, -1) : (s.tx + s.tz) % 2 !== 0
        this.batch(s.piece + s.mat, () => (dock ? dockGeo(s.mat) : floorGeo(s.mat)), this.wood).add(M.compose(P.set(s.x, s.y - lift, s.z), Q.setFromAxisAngle(up, across ? Math.PI / 2 : 0), S.set(grow, 1, grow)), tint, -9, glow, 0)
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
          tint.setRGB(0.6, 0.68, 0.82).lerp(warm ? C(0xffb84d) : C(0x24344f), darkness * (warm ? 1 : 0.85))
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
      } else if (layer === 'hang') hung.push([s, grow, lift, glow])
      else {
        const a = s.r * (Math.PI / 2)
        Q.setFromAxisAngle(up, a)
        const all = s.piece === 'sign' && s.own === 'village'
        M.compose(P.set(s.x, s.y + lift, s.z), Q, S.setScalar(grow))
        const size = s.art || work.has(s.id) ? paint(s, M, { glow }) : undefined
        // Only frames and rugs grow with what is on them.
        const kind = size ? (s.piece === 'easel' || (s.piece === 'rug' && s.mat === 'fiber') ? size.join('x') : '+') : ''
        this.batch((all ? 'notice' : s.piece) + s.mat + kind, () => (all ? noticeGeo(s.mat) : propGeo(s.piece, s.mat, size)), this.wood).add(M, tint, -9, glow, 0)
        if (s.crop) {
          const { id } = s.crop
          const k = stageOf(grown(w, s))
          this.batch(`crop${id}${k}`, () => crop(id, k), this.wood).add(M, tint, -9, glow, 0)
        }
        if (s.piece === 'stall') s.box!.filter((q) => q && q.id !== 'coin').slice(0, 8).forEach((q, i) => {
          const [x, z] = [-0.72 + (i % 4) * 0.48, i < 4 ? 0.2 : -0.14]
          P.set(s.x + x * Math.cos(a) + z * Math.sin(a), s.y + 0.9 - (z + 0.2) * 0.12 + lift, s.z - x * Math.sin(a) + z * Math.cos(a))
          const art = q!.id === 'painting' ? q!.make?.art : undefined
          const sheet = gallery.open(art) ? gallery.sheet(art, 6) : null
          if (sheet) {
            const size = fit(sheet.w, sheet.h, 0.42, 0.36)
            M.compose(P, Q, S.setScalar(grow))
            this.prints.add(art!, smallPatch(...size), M, 6, { glow })
            const [w2, h2] = size.map(inSteps)
            return this.batch(`small${w2}x${h2}`, () => smallGeo(w2, h2), this.wood).add(M, WHITE, -9, glow, 0)
          }
          this.batch(`good${q!.id}${q!.make?.parts.join() ?? ''}${q!.make?.dye ?? ''}`, () => goodGeo(q!), this.wood).add(M.compose(P, Q, S.setScalar(grow)), WHITE, -9, glow, 0)
        })
        if (s.piece === 'chest') {
          const o = step(this.lids, s.id, s.id === this.openChest ? 1 : 0, 5)
          Q2.setFromAxisAngle(side, -o * 1.25)
          P.set(s.x - Math.sin(a) * 0.28, s.y + 0.42 + lift, s.z - Math.cos(a) * 0.28)
          this.batch(`lid${s.mat}`, () => lidGeo(s.mat), this.wood).add(M.compose(P, Q.multiply(Q2), S.setScalar(grow)), tint, -9, glow, 0)
          if (s.lock && o < 0.25) {
            const metal = s.lock.with.make?.parts[0] ?? 'iron'
            Q.setFromAxisAngle(up, a)
            P.set(s.x + Math.sin(a) * 0.325, s.y + 0.4 + lift, s.z + Math.cos(a) * 0.325)
            this.batch(`lock${metal}`, () => {
              const g = new Geo()
              padlock(g, metal)
              return g
            }, this.wood).add(M.compose(P, Q, S.setScalar(grow * 0.44)), WHITE, -9, glow, 0)
          }
        }
      }
    }
    // What hangs on a wall gives way together with it, so it comes after all walls.
    for (const [s, grow, lift, glow] of hung) {
      const wall = w.edges.get(edgeKey(...edgeOf(s.tx, s.tz, s.r)))
      const fade = wall ? (this.wallCut.get(wall.id) ?? 0) : 0
      M.compose(P.set(s.x, s.y + lift, s.z), Q.setFromAxisAngle(up, s.r * (Math.PI / 2)), S.setScalar(grow))
      const size = s.art || work.has(s.id) ? paint(s, M, { glow, fade, wall: true }) : undefined
      const v = 0.96 + hash2(s.id, 3) * 0.07
      this.batch(s.piece + s.mat + (size && s.piece === 'frame' ? size.join('x') : ''), () => propGeo(s.piece, s.mat, size), this.walls).add(M, tint.setRGB(v, v, v), -9, glow, fade)
    }
    this.prints.end()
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
          const pier = s.piece === 'dock'
          this.batch((pier ? 'pile' : 'stilt') + n, () => (pier ? pileGeo(n) : stiltGeo(n)), this.wood).add(M.compose(P.set(x * 0.94 + s.x * 0.06, s.y, z * 0.94 + s.z * 0.06), Q.identity(), S), WHITE, -9, 0, 0)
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
    this.group.rotation.y = layer === 'edge' ? (at.r === 1 ? Math.PI / 2 : 0) : layer === 'prop' || layer === 'boat' || layer === 'hang' ? at.r * (Math.PI / 2) : 0
    const [wide, long] = layer === 'edge' || layer === 'hang' ? [1, 0.1] : layer === 'prop' ? [0.5, 0.5] : layer === 'boat' ? [HULLS[piece as Boat['kind']].wide, HULLS[piece as Boat['kind']].len] : [1, 1]
    this.frame.scale.set(wide, 1, long)
    this.mat.color.set(at.ok ? 0xffffff : 0xff6a52)
    this.mat.emissive.set(at.ok ? 0x3fd0a0 : 0xe03a20)
    this.mat.emissiveIntensity = (at.ok ? 0.16 : 0.42) + Math.sin(t * 5) * 0.05
    ;(this.frame.material as THREE.LineBasicMaterial).color.set(at.ok ? 0xeafff6 : 0xff7a60)
  }
  hide() {
    this.group.visible = false
  }
}
