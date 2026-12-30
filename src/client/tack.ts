// Saddle, cloth and straps for whoever lets itself be ridden. Made to the measure of the great deer.

import type * as THREE from 'three'
import { lerp } from '../sim/rng.ts'
import { crest } from './gear.ts'
import { C, brushed, ramp, type Geo, type V3 } from './geo.ts'
import { rib } from './skin.ts'

export const TACK = { strap: C(0x6d2f2a), cloth: C(0xa63428), edge: C(0xe8cf9c), metal: C(0xd9a24c) }
export function strapRing(g: Geo, z: number, y: number, rx: number, ry: number, tilt: number, w = 0.045) {
  const ring = (dz: number, grow: number) => rib([z + dz, y, rx + grow, ry + grow], tilt)
  g.grid([ring(-w, 0.004), ring(-w * 0.9, 0.02), ring(w * 0.9, 0.02), ring(w, 0.004)], brushed(TACK.strap, { k: 0.28 }), { loop: true })
  g.finish(0.8, 0, () => {
    const p = ring(0, 0.026)
    for (const i of [1, 2, 3, 8, 9, 10]) g.move(p[i][0], p[i][1], p[i][2], () => g.hull([[-0.018, 0, 0], [0.018, 0, 0], [0, 0.018, 0], [0, -0.018, 0], [0, 0, 0.018], [0, 0, -0.018]], brushed(TACK.metal, { k: 0.3 })))
  })
}
/** How a back is made: the height of its middle and of its top, half its width and height there, and how large cloth and seat have to be. */
export interface Back {
  y: number
  top: number
  rx: number
  ry: number
  len: number
  seat: number
  z?: number
  wide?: number
  /** Raised towards the shoulders, and how far down the cloth hangs. */
  pitch?: number
  hang?: number
  tone?: THREE.Color
  /** How much larger than its measure it is by the time it carries somebody. */
  size?: number
}
/** Cloth and seat, made to the measure of another back. */
export function rig(g: Geo, b: Back) {
  g.move(0, b.y, b.z ?? 0, () => {
    g.move(0, -1.76 * (b.ry / 0.45), 0, () => cloth(g, b.tone, b.hang), 0, 0, 0, [b.rx / 0.41, b.ry / 0.45, b.len])
    g.move(0, b.top - b.y - 2.2 * b.seat, 0, () => saddle(g, b.seat * (b.size ?? 1)), 0, 0, 0, [b.seat * (b.wide ?? 1), b.seat, b.seat])
  }, 0, b.pitch ?? 0)
}
/** A band round the muzzle, given as [z, y, half width, half height, how broad], and reins that run back from it on both sides. */
export function halter(g: Geo, [z, y, rx, ry, w]: number[], rein: V3[]) {
  strapRing(g, z, y, rx, ry, 0, w)
  for (const k of [1, -1]) g.strand(rein.map(([a, b, c]) => [a * k, b, c] as V3), w * 0.62, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
}
/** Cloth over the back, with the island's mark. */
export function cloth(g: Geo, tone = TACK.cloth, hang = 2) {
  for (const k of [1, -1]) {
    const at = (u: number, v: number, out = 0): V3 => {
      const z = lerp(0.42, -0.56, u)
      const a = v * hang
      const r = 0.41 + 0.025 * Math.sin(u * 3)
      return [k * (Math.sin(a) * (r + 0.02 + out) + (a > 1.4 ? (a - 1.4) * 0.05 : 0)), 1.76 + Math.cos(a) * (0.45 + out) - (a > 1.4 ? (a - 1.4) * 0.3 : 0), z]
    }
    g.plate((u, v) => at(u, v), [0, 1.7, 0], { nu: 5, nv: 6, main: brushed(tone, { from: 1.2, to: 2.2, k: 0.24 }), rim: brushed(TACK.edge, { k: 0.24 }), ru: 0.08, rv: 0.07, sides: [true, true, false, true], lift: 0.004, thick: 0.012 })
    // The mark sits behind the rider's leg, where one sees it.
    crest(g, (x, y) => at(0.76 - x * k * 0.16, 0.68 - y * 0.13, 0.012), TACK.edge, [0, 1.7, 0])
  }
}
/** The seat itself, with stirrups and a roll behind it. */
/** `s`: how large it is on the animal it is for. The rider's legs are always as long. */
export function saddle(g: Geo, s = 1) {
  const step = 2.35 - 0.62 / s
  const row = (z: number, y: number, rx: number, h: number): V3[] => [[-rx, y - h * 1.3, z], [-rx * 0.72, y, z], [0, y + h * 0.3, z], [rx * 0.72, y, z], [rx, y - h * 1.3, z]]
  g.grid([row(0.34, 2.24, 0.1, 0.02), row(0.3, 2.4, 0.12, 0.09), row(0.2, 2.27, 0.19, 0.09), row(-0.06, 2.235, 0.23, 0.1), row(-0.3, 2.29, 0.21, 0.1), row(-0.38, 2.42, 0.17, 0.12), row(-0.43, 2.24, 0.14, 0.02)], brushed(TACK.strap, { k: 0.28 }), { mid: [0, 1.8, 0] })
  for (const k of [1, -1]) {
    g.plate((u, v) => [k * (0.33 + 0.13 * Math.sin(v * 2.2)), lerp(2.2, step + 0.07, v), lerp(0.1, -0.2, u) + v * 0.06], [0, 1.9, 0], { nu: 2, nv: 4, main: brushed(ramp(TACK.strap, 0.36), { k: 0.24 }), rim: brushed(TACK.strap, { k: 0.24 }), ru: 0.14, rv: 0.08, thick: 0.02 })
    g.finish(0.8, 0, () => g.move(k * 0.52, step, 0.1, () => g.grid([[[-0.035, 0.16, 0.02], [0.035, 0.16, 0.02]], [[-0.05, -0.04, 0.11], [0.05, -0.04, 0.11]], [[-0.05, -0.07, 0.0], [0.05, -0.07, 0.0]], [[-0.05, -0.04, -0.11], [0.05, -0.04, -0.11]], [[-0.035, 0.16, -0.02], [0.035, 0.16, -0.02]]] as V3[][], brushed(TACK.metal, { k: 0.3 }), { mid: [0, 0, 0] })))
  }
  // Roll behind the seat.
  const roll = (x: number, r: number): V3[] => Array.from({ length: 8 }, (_, i) => [x, 2.3 + Math.cos((i / 8) * 6.283) * r, -0.56 + Math.sin((i / 8) * 6.283) * r])
  g.grid([roll(-0.34, 0.05), roll(-0.33, 0.1), roll(0.33, 0.1), roll(0.34, 0.05)], brushed(C(0x7a6a4a), { k: 0.28 }), { loop: true, cap: [true, true] })
}
