// The known world: the island where people wake up, and the sea with every other island in it.
// x runs east, z runs south, y is up. Sea level is y = 0.

import { DEEP, GROUND, HALF, Land, SIZE, STEEP, WATER, WORLD, cellAt, smooth, type Biome, type LandId, type Line } from './land.ts'
import { ABROAD } from './lands.ts'
import { fbm, hash2, lerp, noise2, polyDist, smoothstep } from './rng.ts'

export { HALF, SIZE, WORLD, cellAt, type Biome, type LandId } from './land.ts'

export const SPAWN = { x: 5, z: 80 }
export const RUINS = { x: -50, z: -58, r: 12 }
export const HUT = { x: 34, z: 42 }
export const HILL = { x: 50, z: -60, r: 25 }
export const LAKE = { x: -12, z: -5, rx: 15, rz: 12.5 }
const CLIFF1 = 3.5
const CLIFF2 = 3.3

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

/** The island where people wake up. */
export class Home extends Land {
  /** The middle of the village and of the raiders' camp, once there are any. */
  yard: readonly [number, number] | null = null
  pit: readonly [number, number] | null = null
  override readonly things = OLD_THINGS

  constructor(seed: number) {
    super('home', 0, 0, seed)
  }

  protected coastAt(x: number, z: number): number {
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
  protected pathAt(x: number, z: number) {
    return Math.min(...PATHS.map((p) => polyDist(x, z, p)))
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

  protected shape(x: number, z: number, c: number, trail: number): number {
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

  /** Metres to the nearest bare earth. */
  override trailAt(x: number, z: number) {
    let d = super.trailAt(x, z)
    for (const [at, lines] of [[this.yard, TRODDEN], [this.pit, TRAMPLED]] as const) if (at && Math.abs(x - at[0]) < 20 && Math.abs(z - at[1]) < 20) for (const [line, wide] of lines) d = Math.min(d, polyDist(x - at[0], z - at[1], line) - wide)
    return d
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

/** Every island and the sea between them. Places are counted from the middle of the first island. */
export class Terrain {
  readonly seed: number
  readonly home: Home
  readonly lands: readonly Land[]
  /** What each square metre of the world is like underfoot. */
  readonly walk = new Uint8Array(WORLD * WORLD)
  private last: Land

  constructor(seed: number) {
    this.seed = seed
    this.home = new Home(seed)
    this.last = this.home
    this.lands = [this.home, ...ABROAD.map((make) => make(seed))]
    this.raise(this.home)
  }
  land(id: LandId): Land {
    return this.lands.find((l) => l.id === id)!
  }
  /** Lets an island rise from the sea at once. */
  raise(l: Land) {
    for (const _ of this.rising(l));
  }
  /** The same, bit by bit. */
  *rising(l: Land): Generator<void> {
    if (l.ready) return
    yield* l.grow()
    for (let j = 0; j < SIZE; j++) this.walk.set(l.walk.subarray(j * SIZE, (j + 1) * SIZE), cellAt(l.ox, j + l.oz))
  }

  /** The island in whose square of the world this spot lies, risen or not. */
  over(x: number, z: number): Land | null {
    const l = this.last
    if (Math.abs(x - l.ox) <= HALF && Math.abs(z - l.oz) <= HALF) return l
    for (const q of this.lands) if (Math.abs(x - q.ox) <= HALF && Math.abs(z - q.oz) <= HALF) return (this.last = q)
    return null
  }
  /** The same, if there is anything there yet. */
  at(x: number, z: number): Land | null {
    const l = this.over(x, z)
    return l?.ready ? l : null
  }
  h(x: number, z: number): number {
    const l = this.at(x, z)
    return l ? l.h(x - l.ox, z - l.oz) : DEEP
  }
  /** Metres inside the coastline, less than nothing at sea. */
  coastal(x: number, z: number): number {
    const l = this.at(x, z)
    return l ? l.coastal(x - l.ox, z - l.oz) : -99
  }
  trailAt(x: number, z: number): number {
    const l = this.at(x, z)
    return l ? l.trailAt(x - l.ox, z - l.oz) : 99
  }
  slope(x: number, z: number): number {
    const l = this.at(x, z)
    return l ? l.slope(x - l.ox, z - l.oz) : 0
  }
  biome(x: number, z: number): Biome {
    const l = this.at(x, z)
    return l ? l.biome(x - l.ox, z - l.oz) : 'sea'
  }
  private foot(x: number, z: number): number {
    const k = cellAt(Math.floor(x + HALF), Math.floor(z + HALF))
    return k < 0 ? STEEP : this.walk[k]
  }
  canStand(x: number, z: number): boolean {
    return this.foot(x, z) === GROUND
  }
  /** Whether the water is over one's head here, or nearly. */
  deep(x: number, z: number): boolean {
    return this.foot(x, z) === WATER
  }
}
