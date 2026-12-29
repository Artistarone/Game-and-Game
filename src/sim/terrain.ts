// The island itself: heights, ground types and where one can walk.
// x runs east, z runs south, y is up. Sea level is y = 0.

import { clamp, fbm, hash2, lerp, noise2, polyDist, smoothstep } from './rng.ts'

export const SIZE = 256
export const HALF = SIZE / 2
const N = SIZE + 1

export type Biome = 'sea' | 'beach' | 'meadow' | 'birch' | 'oak' | 'pine' | 'rock' | 'ruins' | 'water'

export const SPAWN = { x: 5, z: 80 }
export const RUINS = { x: -50, z: -58, r: 12 }
export const HUT = { x: 34, z: 42 }
export const HILL = { x: 50, z: -60, r: 25 }
export const LAKE = { x: -12, z: -5, rx: 15, rz: 12.5 }
const CLIFF1 = 3.5
const CLIFF2 = 3.3

type Line = readonly (readonly [number, number])[]
/** Rounds the corners of a hand-placed line. */
function smooth(pts: Line, closed = false): [number, number][] {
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

/** Dirt paths worn by those who came before. */
export const PATHS: readonly Line[] = [
  [[5, 76], [9, 66], [17, 52], [15, 34], [23, 14], [27, -4], [28, -20], [24, -36], [27, -48], [36, -56], [47, -60]],
  [[17, 52], [-4, 42], [-20, 32], [-36, 29], [-56, 25], [-65, 6], [-63, -14], [-57, -34], [-51, -50]],
  [[23, 14], [42, 14], [66, 21]],
].map((p) => smooth(p as unknown as Line))
export const RIVER: Line = smooth([
  [-19, 2], [-33, 18], [-38, 36], [-31, 54], [-36, 74], [-46, 112],
])
/** Stream on the highland that falls into the lake. */
export const STREAM: Line = smooth([
  [-31, -62], [-23, -49], [-15, -36], [-12, -26], [-12, -17.2],
])
/** The Keeper walks this loop. Nothing large grows on it. */
export const KEEPER_ROUTE: Line = smooth([
  [2, 60], [-13, 47], [-17, 24], [-2, 14], [14, 22], [30, 26], [46, 34], [50, 52], [36, 60], [18, 64],
], true)
/** Where the people of the village have worn the grass away, in metres from its middle: lines, and how far beside them grass begins. */
const TRODDEN: [Line, number][] = [
  [[[-3.5, 0.5], [-3.5, 0.6]], 1.5],
  [[[15, -0.4], [9, 0.3], [3.6, 1.6], [-1.5, 1.2]], -0.35], [[[-6, 1], [-8.2, 0.6]], -0.5], [[[5, -3.6], [5, -1.4], [3, 0.4]], -0.45], [[[2.9, -1.3], [7.2, -1.2], [10, -1.9], [12, -0.6]], -0.5],
  [[[-5, -3.6], [-4.4, -1.6]], -0.45], [[[0.4, 1.4], [1.4, 4.4], [1.6, 9], [-1, 11]], -0.5], [[[1.5, 5.6], [4.4, 6.9], [7, 7.7]], -0.55], [[[-9.4, 4.6], [-7, 2.6], [-5.4, 1.8]], -0.6],
  [[[4.6, 9], [9.4, 9], [9.4, 13], [4.6, 13], [4.6, 9]], 0.3],
]
/** The same around the raiders' fire: to their tents and chests, and out by the gap in the stakes. */
const TRAMPLED: [Line, number][] = [
  [[[0, 0], [0.1, 0]], 1.9],
  [[[0, 0], [-4.4, 0.4], [-8.4, 1.6], [-9, 9]], -0.3], [[[0, 0], [-2.6, -2.2], [-4.4, -3.6]], -0.45], [[[0, 0], [3, -3.2], [5.4, -4.6]], -0.4], [[[0, 0], [3.4, 1], [6, 2.4]], -0.45], [[[0, 0], [-1.8, 3], [-3, 5]], -0.5], [[[5.4, -4.6], [7.4, -3.6]], -0.55],
]
/** Standing stones around the ruins. Some have fallen. */
export const RUIN_STONES: { x: number; z: number; r: number; w: number; h: number; fallen: boolean }[] = Array.from({ length: 11 }, (_, i) => {
  // The gap to the south lets the path in, the one to the north holds the arch.
  const a = 0.5 + (i < 5 ? i * 0.38 + 1.55 : (i - 5) * 0.38 + 4.75) + (hash2(i, 3) - 0.5) * 0.14
  const d = 8.7 + (hash2(i, 5) - 0.5) * 0.8
  const fallen = i === 3 || i === 8
  return { x: RUINS.x + Math.cos(a) * d, z: RUINS.z + Math.sin(a) * d, r: Math.PI / 2 - a + Math.PI + (hash2(i, 7) - 0.5) * 0.3, w: 1.15 + hash2(i, 9) * 0.5, h: 1.6 + hash2(i, 11) * 1.7, fallen }
})
/** The broken boat on the beach, with its bow turned inland. */
export const WRECK = { x: 14.2, z: 83.4, r: 2.62 }
/** Round things that stand in the way: x, z, radius. */
export const OLD_THINGS: [number, number, number][] = [
  ...RUIN_STONES.map((s): [number, number, number] => [s.x, s.z, s.fallen ? 0.8 : 0.62]),
  [RUINS.x - 1.65, RUINS.z - 8.6, 0.6],
  [RUINS.x + 1.65, RUINS.z - 8.6, 0.6],
  ...[[0.5, 0.95], [1.7, 1], [2.9, 0.85], [3.9, 0.5]].map(([d, r]): [number, number, number] => [WRECK.x + Math.cos(WRECK.r) * d, WRECK.z - Math.sin(WRECK.r) * d, r]),
]
const RAMPS = [
  { x: 28, z: -19, r: 13 },
  { x: -63, z: -17, r: 13 },
  { x: 68, z: -17, r: 11 },
]
const HILL_RAMP = { x: 30, z: -52, r: 11 }

export class Terrain {
  readonly seed: number
  readonly heights = new Float32Array(N * N)
  /** Metres inside the coastline (negative in the sea). */
  readonly coast = new Float32Array(N * N)
  /** Metres to the nearest path. */
  readonly trail = new Float32Array(N * N)
  /** 1 where the ground can be stood on, per 1 m cell. */
  readonly walk = new Uint8Array(SIZE * SIZE)

  /** The middle of the village and of the raiders' camp, once there are any. */
  yard: readonly [number, number] | null = null
  pit: readonly [number, number] | null = null

  constructor(seed: number) {
    this.seed = seed
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = i - HALF
        const z = j - HALF
        const k = j * N + i
        this.coast[k] = this.coastAt(x, z)
        this.trail[k] = Math.min(...PATHS.map((p) => polyDist(x, z, p)))
        this.heights[k] = this.shape(x, z, this.coast[k], this.trail[k])
      }
    }
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const a = this.heights[j * N + i]
        const b = this.heights[j * N + i + 1]
        const c = this.heights[(j + 1) * N + i]
        const d = this.heights[(j + 1) * N + i + 1]
        const steep = Math.max(a, b, c, d) - Math.min(a, b, c, d)
        const mid = (a + b + c + d) / 4
        this.walk[j * SIZE + i] = steep < 1.05 && mid > -0.72 ? 1 : 0
      }
    }
  }

  private coastAt(x: number, z: number): number {
    const s = this.seed
    const r = Math.hypot(x, z)
    const ca = r ? x / r : 1
    const sa = r ? z / r : 0
    const a = Math.atan2(z, x)
    const south = Math.exp(-(((a - Math.PI / 2) / 0.3) ** 2))
    const rim =
      99 +
      13 * noise2(ca * 1.9 + 3, sa * 1.9, s + 1) +
      9 * noise2(ca * 4.3, sa * 4.3 + 9, s + 2) +
      3 * noise2(x * 0.07, z * 0.07, s + 3) -
      13 * south
    return rim - r
  }

  beachWidth(x: number, z: number): number {
    const a = Math.atan2(z, x)
    const south = Math.exp(-(((a - Math.PI / 2) / 0.62) ** 2))
    const north = smoothstep(-20, -60, z)
    return lerp(6.5, 3, north) + 9 * south + 1.6 * noise2(x * 0.05, z * 0.05, this.seed + 4)
  }

  /** Signed distance into the highland. */
  highland(x: number, z: number, c: number): number {
    const pinned = Math.min(Math.abs(x - LAKE.x) - 4, ...RAMPS.map((r) => Math.abs(x - r.x)))
    const wander = 17 * noise2(x * 0.052 + 4.7, 3.3, this.seed + 5) * smoothstep(7, 19, pinned)
    const edge = -z - 17.5 + wander + 2.4 * noise2(x * 0.13, z * 0.13, this.seed + 6)
    return Math.min(edge, c - 9 + 2.5 * noise2(x * 0.06, z * 0.06, this.seed + 7))
  }

  private shape(x: number, z: number, c: number, trail: number): number {
    const s = this.seed
    if (c < 0) return Math.max(-6, c * 0.17)
    const bw = this.beachWidth(x, z)
    const flat = smoothstep(5, 1.5, trail)
    const roll = 0.42 * fbm(x * 0.035, z * 0.035, s + 8, 3) + 0.1 * noise2(x * 0.2, z * 0.2, s + 9)
    const land = 1.35 + roll * (1 - 0.6 * flat)
    let h = lerp((c / bw) * 0.8, land, smoothstep(bw - 0.7, bw + 1.7, c))

    let ramp = 0
    for (const r of RAMPS) ramp = Math.max(ramp, smoothstep(r.r, r.r * 0.3, Math.hypot(x - r.x, z - r.z)))
    const w1 = lerp(0.65, 8.5, ramp)
    h += CLIFF1 * smoothstep(-w1, w1, this.highland(x, z, c))

    const d2 = HILL.r - Math.hypot(x - HILL.x, (z - HILL.z) * 1.1) + 5 * fbm(x * 0.055, z * 0.055, s + 10, 2)
    const rampB = smoothstep(HILL_RAMP.r, HILL_RAMP.r * 0.3, Math.hypot(x - HILL_RAMP.x, z - HILL_RAMP.z))
    const w2 = lerp(0.65, 7.5, rampB)
    h += CLIFF2 * smoothstep(-w2, w2, Math.min(d2, c - 13))

    // Ruins stand on level ground.
    const rd = Math.hypot(x - RUINS.x, z - RUINS.z)
    h = lerp(1.35 + CLIFF1, h, smoothstep(RUINS.r - 1, RUINS.r + 6, rd))
    const hd = Math.hypot(x - HUT.x, z - HUT.z)
    h = lerp(1.4, h, smoothstep(6, 11, hd))

    // Upper stream.
    const sd = polyDist(x, z, STREAM)
    if (z < LAKE.z - LAKE.rz + 0.6) h -= 0.6 * smoothstep(2.6, 0.9, sd)

    // Lake and river share the sea's level.
    const lk = 1 - Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + 0.1 * noise2(x * 0.16, z * 0.16, s + 11)
    const lakeMask = smoothstep(-0.06, 0.3, lk)
    if (z > LAKE.z - LAKE.rz + 0.2) h = lerp(h, -1.7, lakeMask)
    const rv = polyDist(x, z, RIVER) + 0.7 * noise2(x * 0.15, z * 0.15, s + 12)
    h = Math.min(h, lerp(-0.42, h, smoothstep(1.7, 4.4, rv)))
    return h
  }

  private sample(a: Float32Array, x: number, z: number): number {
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
    let d = this.sample(this.trail, x, z)
    for (const [at, lines] of [[this.yard, TRODDEN], [this.pit, TRAMPLED]] as const) if (at && Math.abs(x - at[0]) < 20 && Math.abs(z - at[1]) < 20) for (const [line, wide] of lines) d = Math.min(d, polyDist(x - at[0], z - at[1], line) - wide)
    return d
  }
  /** Rise over run. */
  slope(x: number, z: number): number {
    const e = 0.7
    return Math.hypot(this.h(x + e, z) - this.h(x - e, z), this.h(x, z + e) - this.h(x, z - e)) / (2 * e)
  }
  canStand(x: number, z: number): boolean {
    const i = Math.floor(x + HALF)
    const j = Math.floor(z + HALF)
    return i >= 0 && j >= 0 && i < SIZE && j < SIZE && this.walk[j * SIZE + i] === 1
  }

  biome(x: number, z: number): Biome {
    const c = this.coastal(x, z)
    if (c < 0) return 'sea'
    const h = this.h(x, z)
    if (h < 0.02) return 'water'
    if (c < this.beachWidth(x, z) + 0.3) return 'beach'
    if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 3) return 'ruins'
    if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.r + 6 && h > 3) return 'rock'
    const wob = 9 * noise2(x * 0.045, z * 0.045, this.seed + 20)
    if (h > 3.1) return 'pine'
    if (x + wob < -43) return 'birch'
    if (x + wob > 53) return 'oak'
    return 'meadow'
  }
}
