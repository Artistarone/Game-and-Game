// One island: heights, coast, paths, and where one can stand. Everything in here counts from the
// island's own middle. x runs east, z runs south, y is up. Sea level is y = 0.

import { clamp, noise2 } from './rng.ts'

/** Metres along the side of the square an island lies in. */
export const SIZE = 256
export const HALF = SIZE / 2
export const N = SIZE + 1
/** Metres from end to end of the known world, and how far its corner lies beyond the first island's. */
export const WORLD = 2048
const PAD = (WORLD - SIZE) / 2
/** Number of a square metre, or -1 beyond the end of the world. Cells count from the corner of the first island. */
export function cellAt(i: number, j: number): number {
  i += PAD
  j += PAD
  return i < 0 || j < 0 || i >= WORLD || j >= WORLD ? -1 : j * WORLD + i
}
/** The bottom of the open sea. */
export const DEEP = -6
/** What a square metre is like underfoot. */
export const WATER = 0
export const GROUND = 1
export const STEEP = 2

export type LandId = 'home' | 'red' | 'snow' | 'port' | 'mist'
export type Biome =
  | 'sea' | 'beach' | 'meadow' | 'birch' | 'oak' | 'pine' | 'rock' | 'ruins' | 'water'
  | 'dune' | 'steppe' | 'mesa' | 'canyon' | 'oasis' | 'snow' | 'taiga' | 'ice' | 'spring' | 'quay' | 'heath'
  | 'glow' | 'dusk' | 'stumps' | 'hollow' | 'dawn'

export type Line = readonly (readonly [number, number])[]
/** Rounds the corners of a hand-placed line. */
export function smooth(pts: Line, closed = false): [number, number][] {
  const out: [number, number][] = []
  const n = pts.length
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)])
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < 6; k++) {
      const t = k / 6
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  if (!closed) out.push([pts[n - 1][0], pts[n - 1][1]])
  return out
}

export abstract class Land {
  readonly id: LandId
  /** Where its middle lies in the world. Whole metres. */
  readonly ox: number
  readonly oz: number
  readonly seed: number
  heights!: Float32Array
  /** Metres inside the coastline (negative in the sea). */
  coast!: Float32Array
  /** Metres to the nearest path. */
  trail!: Float32Array
  /** 0 deep water, 1 ground, 2 too steep, per 1 m cell. */
  walk!: Uint8Array
  /** Whether it has risen from the sea yet. */
  ready = false
  /** Round things that stand in the way and never move: x, z, radius. */
  readonly things: readonly [number, number, number][] = []

  constructor(id: LandId, ox: number, oz: number, seed: number) {
    this.id = id
    this.ox = ox
    this.oz = oz
    this.seed = seed
  }

  protected abstract coastAt(x: number, z: number): number
  protected abstract pathAt(x: number, z: number): number
  protected abstract shape(x: number, z: number, coast: number, trail: number): number
  abstract beachWidth(x: number, z: number): number
  abstract biome(x: number, z: number): Biome

  /** Shapes the island row by row, so that it can be done bit by bit. */
  *grow(): Generator<void> {
    if (this.ready) return
    this.heights = new Float32Array(N * N)
    this.coast = new Float32Array(N * N)
    this.trail = new Float32Array(N * N)
    this.walk = new Uint8Array(SIZE * SIZE)
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = i - HALF
        const z = j - HALF
        const k = j * N + i
        this.coast[k] = this.coastAt(x, z)
        this.trail[k] = this.pathAt(x, z)
        this.heights[k] = this.shape(x, z, this.coast[k], this.trail[k])
      }
      yield
    }
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const a = this.heights[j * N + i]
      const b = this.heights[j * N + i + 1]
      const c = this.heights[(j + 1) * N + i]
      const d = this.heights[(j + 1) * N + i + 1]
      const steep = Math.max(a, b, c, d) - Math.min(a, b, c, d)
      const mid = (a + b + c + d) / 4
      this.walk[j * SIZE + i] = mid <= -0.72 ? WATER : steep < 1.05 ? GROUND : STEEP
    }
    this.ready = true
  }

  protected sample(a: Float32Array, x: number, z: number): number {
    const u = clamp(x + HALF, 0, SIZE - 1e-4)
    const v = clamp(z + HALF, 0, SIZE - 1e-4)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fx = u - i
    const fz = v - j
    const k = j * N + i
    return (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fz) + (a[k + N] * (1 - fx) + a[k + N + 1] * fx) * fz
  }
  /** Ground height, matching the triangles that are drawn. */
  h(x: number, z: number): number {
    const u = clamp(x + HALF, 0, SIZE - 1e-4)
    const v = clamp(z + HALF, 0, SIZE - 1e-4)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fx = u - i
    const fz = v - j
    const k = j * N + i
    const a = this.heights[k]
    const b = this.heights[k + 1]
    const c = this.heights[k + N]
    const d = this.heights[k + N + 1]
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz)
  }
  coastal(x: number, z: number) {
    return this.sample(this.coast, x, z)
  }
  /** Metres to the nearest bare earth. */
  trailAt(x: number, z: number) {
    return this.sample(this.trail, x, z)
  }
  /** Rise over run. */
  slope(x: number, z: number): number {
    const e = 0.7
    return Math.hypot(this.h(x + e, z) - this.h(x - e, z), this.h(x, z + e) - this.h(x, z - e)) / (2 * e)
  }
  canStand(x: number, z: number): boolean {
    const i = Math.floor(x + HALF)
    const j = Math.floor(z + HALF)
    return i >= 0 && j >= 0 && i < SIZE && j < SIZE && this.walk[j * SIZE + i] === GROUND
  }

  /** A round coast that wanders: mean radius, then how far its large, middle and small bays reach. */
  protected rim(x: number, z: number, r: number, big: number, mid: number, small: number): number {
    const d = Math.hypot(x, z)
    const ca = d ? x / d : 1
    const sa = d ? z / d : 0
    const s = this.seed
    return r + big * noise2(ca * 1.9 + 3, sa * 1.9, s + 1) + mid * noise2(ca * 4.3, sa * 4.3 + 9, s + 2) + small * noise2(x * 0.07, z * 0.07, s + 3) - d
  }

  /** Rocks that stand in the shallows, where ships come to grief: x, z, size. */
  private reef: [number, number, number][] | null = null
  skerries(): readonly [number, number, number][] {
    return (this.reef ??= this.ready ? this.scatterRocks() : null) ?? []
  }
  private scatterRocks(): [number, number, number][] {
    const out: [number, number, number][] = []
    let a = (this.seed * 7919 + 61) >>> 0
    // A cheap run of numbers is enough here.
    const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < 700; i++) {
      const g = rnd() * 6.283
      const r = 30 + rnd() * 96
      const size = 0.7 + rnd() * 1.6
      const [x, z] = [Math.cos(g) * r, Math.sin(g) * r]
      if (this.coastal(x, z) > 0.5) continue
      const h = this.h(x, z)
      // Never in the way of those who put in where a path meets the sea.
      if (h > -0.12 || h < -2 || this.trailAt(x, z) < 12 || noise2(x * 0.06, z * 0.06, this.seed + 54) < 0.12) continue
      if (out.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.2)) continue
      out.push([x, z, size])
    }
    return out
  }
}
