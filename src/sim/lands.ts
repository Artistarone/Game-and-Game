// The islands across the sea: how each is shaped, and what stands on it for good.
// All places in here are counted from the middle of their own island.

import { clamp, fbm, lerp, noise2, polyDist, smoothstep } from './rng.ts'
import { Land, smooth, type Biome, type Line } from './land.ts'

const { hypot, min, max } = Math
/** Metres inside an oval, roughly, less than nothing outside. */
const oval = (x: number, z: number, o: { x: number; z: number; rx: number; rz: number }) => (1 - hypot((x - o.x) / o.rx, (z - o.z) / o.rz)) * min(o.rx, o.rz)
const near = (x: number, z: number, o: { x: number; z: number }) => hypot(x - o.x, z - o.z)

// ----------------------------------------------------------------- the red island

/** Where a boat from the first island comes in. */
export const RED_SHORE = { x: -93, z: -8 }
/** The stone that stands over the way in. */
export const RED_GATE = { x: -62, z: -4.4, r: 0.12 }
export const OASIS = { x: 9, z: -6, rx: 21, rz: 18 }
export const RED_POOL = { x: 12, z: -7, rx: 9.5, rz: 7 }
/** What is left of something very large, and what made it so. */
export const RIBS = { x: 34, z: 66 }
/** Rock arches: place, facing, height, half the gap. */
export const ARCHES: { x: number; z: number; r: number; h: number; w: number }[] = [
  { x: RED_GATE.x, z: RED_GATE.z, r: 1.5, h: 7.4, w: 4.3 }, { x: 57, z: -44, r: 0.25, h: 6.6, w: 3.8 }, { x: -52, z: 52, r: -0.5, h: 6, w: 3.6 },
]
const CANYONS: [Line, number][] = [
  [smooth([[-104, -9], [-76, -7], [-58, -3], [-40, -11], [-24, -16], [-8, -9], [8, -6]]), 5.4],
  [smooth([[8, -6], [25, -15], [41, -13], [54, -28], [58, -48], [70, -66], [88, -80]]), 5],
  [smooth([[-40, -11], [-46, -31], [-33, -49], [-39, -67]]), 4.6],
  [smooth([[4, 4], [7, 16], [2, 30], [2, 38]]), 3.7],
]
const RED_PATHS: Line[] = [
  smooth([[-93, -8], [-76, -7], [-58, -3], [-40, -11], [-24, -16], [-8, -9], [-3, 2]]),
  smooth([[-3, 2], [6, 13], [3, 28], [8, 46], [26, 58]]),
  smooth([[24, 2], [32, -9], [41, -13], [54, -28], [58, -48], [70, -66], [82, -76]]),
]
const RED_RAMPS = [{ x: -28, z: 24, r: 13 }, { x: 50, z: 22, r: 12 }, { x: -8, z: -92, r: 11 }]
const RED_RAMPS2 = [{ x: -34, z: 6, r: 10 }, { x: 38, z: 4, r: 10 }, { x: 18, z: -46, r: 11 }]

export class Red extends Land {
  override readonly things = [
    ...ARCHES.flatMap((a): [number, number, number][] => [-1, 1].map((s) => [a.x + Math.cos(a.r) * s * (a.w + 1.2), a.z - Math.sin(a.r) * s * (a.w + 1.2), 1.75])),
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i): [number, number, number] => [RIBS.x - 6 + i * 4, RIBS.z + s * (3.3 - Math.abs(i - 1.4) * 0.5), 0.45])),
    [RIBS.x + 11.5, RIBS.z, 1.7],
  ] as [number, number, number][]
  constructor(seed: number) {
    super('red', 480, 130, seed)
  }
  protected coastAt(x: number, z: number) {
    // A bay in the west, where the way in begins, and a small one behind the second gorge.
    return this.rim(x, z, 106, 11, 8, 3) - 9 * smoothstep(34, 8, hypot(x + 112, z + 8)) - 10 * smoothstep(26, 6, hypot(x - 92, z + 88))
  }
  protected pathAt(x: number, z: number) {
    return min(...RED_PATHS.map((p) => polyDist(x, z, p)))
  }
  beachWidth(x: number, z: number) {
    return 4.5 + 8 * smoothstep(46, 14, hypot(x + 96, z + 8)) + 5 * smoothstep(30, 10, hypot(x - 84, z + 78)) + 3 * smoothstep(20, 60, z) + 1.6 * noise2(x * 0.05, z * 0.05, this.seed + 4)
  }
  /** Metres to the wall of the nearest gorge, less than nothing inside it. */
  gorge(x: number, z: number) {
    const wob = 1.7 * noise2(x * 0.09, z * 0.09, this.seed + 5)
    return min(...CANYONS.map(([l, w]) => polyDist(x, z, l) - w - wob), -oval(x, z, OASIS) - wob)
  }
  /** Metres into the tableland. */
  mesa(x: number, z: number, c: number) {
    const s = this.seed
    const south = 22 - z + 9 * noise2(x * 0.045, 7.7, s + 6) + 2 * noise2(x * 0.14, z * 0.14, s + 7)
    return min(south, c - 12 + 3 * noise2(x * 0.07, z * 0.07, s + 8), this.gorge(x, z))
  }
  dunes(x: number, z: number, c: number) {
    return smoothstep(27, 40, z + 6 * noise2(x * 0.05, z * 0.05, this.seed + 9)) * smoothstep(7, 18, c)
  }
  protected shape(x: number, z: number, c: number, trail: number) {
    const s = this.seed
    if (c < 0) return max(-6, c * 0.17)
    const bw = this.beachWidth(x, z)
    const flat = smoothstep(5, 1.5, trail)
    const roll = 0.4 * fbm(x * 0.04, z * 0.04, s + 10, 3) + 0.08 * noise2(x * 0.2, z * 0.2, s + 11)
    let h = lerp((c / bw) * 0.8, 1.3 + roll * (1 - 0.6 * flat), smoothstep(bw - 0.7, bw + 1.7, c))
    // Long waves of sand.
    const wave = 0.5 + 0.5 * Math.sin(z * 0.17 + x * 0.075 + 2.2 * noise2(x * 0.028, z * 0.028, s + 12))
    h += 2.1 * wave ** 1.6 * this.dunes(x, z, c) * (1 - 0.75 * smoothstep(9, 3, trail))
    const m = this.mesa(x, z, c)
    const ramp = (list: typeof RED_RAMPS) => max(...list.map((r) => smoothstep(r.r, r.r * 0.3, near(x, z, r))))
    const w1 = lerp(0.62, 7.5, ramp(RED_RAMPS))
    h += 4.4 * smoothstep(-w1, w1, m)
    // Flat-topped hills on top of it.
    const w2 = lerp(0.62, 7, ramp(RED_RAMPS2))
    h += 3.6 * smoothstep(-w2, w2, min(m - 6.5, 15 * noise2(x * 0.034 + 1.7, z * 0.034, s + 13) + 1.5))
    // Water under the palms.
    const p = oval(x, z, RED_POOL) + 0.9 * noise2(x * 0.16, z * 0.16, s + 14)
    h = lerp(h, min(h, 0.55), smoothstep(-7, -1.5, p))
    h = lerp(h, -1.25, smoothstep(-1.6, 3.4, p))
    return h
  }
  biome(x: number, z: number): Biome {
    const c = this.coastal(x, z)
    if (c < 0) return 'sea'
    const h = this.h(x, z)
    if (h < 0.02) return 'water'
    if (c < this.beachWidth(x, z) + 0.3) return 'beach'
    if (h < 3.4 && oval(x, z, OASIS) > -1) return 'oasis'
    if (h > 3.6) return 'mesa'
    if (h < 3.4 && z < 24 && this.gorge(x, z) < 1.5) return 'canyon'
    return this.dunes(x, z, c) > 0.45 ? 'dune' : 'steppe'
  }
}

// ----------------------------------------------------------------- the white island

export const SNOW_SHORE = { x: 8, z: 92 }
/** Where the one who hunts whales lives. */
export const WHALER = { x: 24, z: 64 }
export const FROZEN = { x: -36, z: 28, rx: 27, rz: 19 }
/** Holes somebody keeps open. */
export const HOLES = [{ x: -27, z: 30 }, { x: -42, z: 21 }, { x: -46, z: 35 }]
export const SPRING = { x: 47, z: 27, rx: 9.5, rz: 7 }
/** Where the white giant sits. */
export const HALL = { x: 2, z: -68, r: 15 }
/** The seat at the back of the hall. */
export const THRONE = { x: HALL.x, z: HALL.z - 10.8 }
/** Jaws of a whale, set up where the path leaves the shore. */
export const JAWS = [{ x: 7.2, z: 84 }, { x: 12.8, z: 84 }]
const SNOW_PATHS: Line[] = [
  smooth([[8, 90], [12, 76], [18, 66], [12, 48], [8, 26], [8, 4], [12, -14], [26, -32], [31, -48], [20, -60], [6, -67]]),
  smooth([[12, 48], [-4, 38], [-18, 32], [-27, 30]]),
  smooth([[8, 26], [24, 24], [38, 27]]),
]
const SNOW_RAMPS = [{ x: 8, z: 2, r: 13 }, { x: -68, z: 0, r: 13 }, { x: 72, z: -2, r: 12 }]
const SNOW_RAMPS2 = [{ x: 31, z: -46, r: 12 }, { x: -44, z: -50, r: 11 }]
/** Pillars of ice around the hall. */
export const ICE_TEETH: { x: number; z: number; r: number; h: number }[] = Array.from({ length: 12 }, (_, i) => {
  const a = 1.95 + (i / 11) * 5.05
  const d = HALL.r - 1.6 + (i % 3) * 0.7
  return { x: HALL.x + Math.cos(a) * d, z: HALL.z + Math.sin(a) * d, r: a, h: 2.6 + ((i * 7) % 5) * 0.75 }
})

export class Snow extends Land {
  override readonly things = [...ICE_TEETH.map((t): [number, number, number] => [t.x, t.z, 0.85]), [THRONE.x, THRONE.z, 1.7], ...JAWS.map((t): [number, number, number] => [t.x, t.z, 0.4])] as [number, number, number][]
  constructor(seed: number) {
    super('snow', -90, -520, seed)
  }
  protected coastAt(x: number, z: number) {
    return this.rim(x, z, 104, 12, 9, 3.4) - 8 * smoothstep(30, 8, hypot(x - 8, z - 112))
  }
  protected pathAt(x: number, z: number) {
    return min(...SNOW_PATHS.map((p) => polyDist(x, z, p)))
  }
  beachWidth(x: number, z: number) {
    return 4 + 6 * smoothstep(44, 14, hypot(x - 8, z - 96)) + 1.4 * noise2(x * 0.05, z * 0.05, this.seed + 4)
  }
  /** Metres into the first and the second field of ice. */
  shelf(x: number, z: number, c: number, k: 1 | 2) {
    const s = this.seed + k * 20
    const edge = (k === 1 ? 1 : -47) - z + 11 * noise2(x * 0.042 + k * 3, 1.3, s + 5) * smoothstep(5, 18, min(...(k === 1 ? SNOW_RAMPS : SNOW_RAMPS2).map((r) => Math.abs(x - r.x)))) + 2.2 * noise2(x * 0.13, z * 0.13, s + 6)
    return min(edge, c - (k === 1 ? 8 : 12) + 2.6 * noise2(x * 0.06, z * 0.06, s + 7))
  }
  protected shape(x: number, z: number, c: number, trail: number) {
    const s = this.seed
    if (c < 0) return max(-6, c * 0.17)
    const bw = this.beachWidth(x, z)
    const flat = smoothstep(5, 1.5, trail)
    // Snow lies in long soft drifts.
    const roll = 0.62 * fbm(x * 0.03, z * 0.03, s + 8, 3) + 0.14 * noise2(x * 0.13 + z * 0.05, z * 0.09, s + 9)
    let h = lerp((c / bw) * 0.75, 1.45 + roll * (1 - 0.6 * flat), smoothstep(bw - 0.7, bw + 1.9, c))
    const ramp = (list: typeof SNOW_RAMPS) => max(...list.map((r) => smoothstep(r.r, r.r * 0.3, near(x, z, r))))
    const w1 = lerp(0.62, 8, ramp(SNOW_RAMPS))
    h += 3.9 * smoothstep(-w1, w1, this.shelf(x, z, c, 1))
    const w2 = lerp(0.62, 7.5, ramp(SNOW_RAMPS2))
    h += 4.5 * smoothstep(-w2, w2, this.shelf(x, z, c, 2))
    h = lerp(1.45 + 8.4, h, smoothstep(HALL.r - 1, HALL.r + 7, near(x, z, HALL)))
    // The lake is frozen hard, but for the holes.
    const l = oval(x, z, FROZEN) + 1.6 * noise2(x * 0.1, z * 0.1, s + 11)
    h = lerp(h, 0.42, smoothstep(-3.6, 0.6, l))
    for (const o of HOLES) h = lerp(-1.7, h, smoothstep(0.7, 1.9, near(x, z, o)))
    // Warm water in a hollow, no deeper than the hips.
    const w = oval(x, z, SPRING) + 0.8 * noise2(x * 0.17, z * 0.17, s + 12)
    h = lerp(h, min(h, 0.75), smoothstep(-6, -1.5, w))
    h = lerp(h, -0.56, smoothstep(-1.5, 2.6, w))
    return h
  }
  biome(x: number, z: number): Biome {
    const c = this.coastal(x, z)
    if (c < 0) return 'sea'
    const h = this.h(x, z)
    if (oval(x, z, SPRING) > -2.4 && h < 2) return 'spring'
    if (h < 0.02) return 'water'
    if (oval(x, z, FROZEN) > -0.5 && h < 0.9) return 'ice'
    if (c < this.beachWidth(x, z) + 0.3) return 'beach'
    if (h > 7.4) return 'ice'
    const wob = 10 * noise2(x * 0.04, z * 0.04, this.seed + 20)
    return x + wob < -12 || noise2(x * 0.035, z * 0.035, this.seed + 21) > lerp(0.75, 0.12, smoothstep(14, 58, z)) ? 'taiga' : 'snow'
  }
}

// ----------------------------------------------------------------- the harbour without a law

/** Where boats lie: the edge of the quay, and the water in front of it. */
export const QUAY = { x0: 2, x1: 31, z0: -25, z1: 25, y: 1.34 }
export const COVE = { x: 62, z: 1, rx: 33, rz: 30 }
export const LIGHT = { x: -34, z: -33 }
/** The ring where people fight for money. */
export const RING = { x: -21, z: 23, r: 8.5 }
/** Small rocks of land around it. */
export const ISLETS = [{ x: -84, z: -66, r: 17 }, { x: -78, z: 74, r: 20 }, { x: 26, z: -98, r: 15 }, { x: 82, z: 88, r: 18 }, { x: 96, z: -70, r: 12 }]
/** Piers: from the quay out into the cove. Tiles of two metres. */
export const PIERS = [{ x: 31, z: -13, n: 8, w: 1 }, { x: 31, z: 11, n: 10, w: 1 }]
const PORT_PATHS: Line[] = [
  smooth([[4, 0], [-10, 2], [-20, -12], [-30, -27]]),
  smooth([[-10, 2], [-14, 10], [-19, 17]]),
  smooth([[10, 24], [8, 36], [4, 50]]),
]
export class Port extends Land {
  override readonly things = [[LIGHT.x, LIGHT.z, 2.5]] as [number, number, number][]
  constructor(seed: number) {
    super('port', -430, 250, seed)
  }
  protected coastAt(x: number, z: number) {
    const main = this.rim(x, z, 57, 7, 5, 2.4) + 6 * smoothstep(0, 30, -x)
    let c = min(main, -oval(x, z, COVE) - 1.2 * noise2(x * 0.08, z * 0.08, this.seed + 15))
    // The quay goes straight down into the water.
    if (x > 0) c = lerp(c, clamp(QUAY.x1 - x + 0.5, -20, 24), smoothstep(5, 0, max(QUAY.z0 - z, z - QUAY.z1, 0)) * smoothstep(50, 36, x))
    for (const o of ISLETS) c = max(c, o.r + 3 * noise2(x * 0.09, z * 0.09, this.seed + 16) + 1.4 * noise2(x * 0.25, z * 0.25, this.seed + 17) - near(x, z, o))
    return c
  }
  protected pathAt(x: number, z: number) {
    return min(...PORT_PATHS.map((p) => polyDist(x, z, p)))
  }
  private paved(x: number, z: number) {
    return min(x - QUAY.x0, QUAY.x1 + 0.6 - x, z - QUAY.z0, QUAY.z1 - z)
  }
  /** How much the ground is stone laid by hand, 0 to 1. */
  stone(x: number, z: number) {
    return smoothstep(-0.6, 0.8, this.paved(x, z) + 1.1 * noise2(x * 0.3, z * 0.3, this.seed + 18))
  }
  beachWidth(x: number, z: number) {
    return this.stone(x, z) > 0.02 ? 0.4 : 4.5 + 4 * smoothstep(24, 6, hypot(x - 4, z - 54)) + 1.2 * noise2(x * 0.06, z * 0.06, this.seed + 4)
  }
  protected shape(x: number, z: number, c: number, trail: number) {
    const s = this.seed
    const paved = smoothstep(-2.6, 0.2, this.paved(x, z))
    if (c < 0) return max(-6, c * (0.19 + 1.4 * smoothstep(3, 0, max(QUAY.z0 - z, z - QUAY.z1, 0)) * smoothstep(QUAY.x1 - 6, QUAY.x1, x) * smoothstep(QUAY.x1 + 16, QUAY.x1 + 3, x)))
    const bw = this.beachWidth(x, z)
    const roll = 0.5 * fbm(x * 0.045, z * 0.045, s + 8, 3) + 0.1 * noise2(x * 0.2, z * 0.2, s + 9)
    let h = lerp((c / bw) * 0.8, 1.4 + roll * (1 - 0.6 * smoothstep(5, 1.5, trail)), smoothstep(bw - 0.7, bw + 1.7, c))
    const ramp = max(smoothstep(12, 4, hypot(x + 20, z + 11)), 0)
    const w1 = lerp(0.62, 7, ramp)
    const rise = min(-x - 14 + 6 * noise2(4.1, z * 0.06, s + 6) - max(0, z - 2) * 0.9, c - 6 + 2 * noise2(x * 0.08, z * 0.08, s + 7))
    h += 4.6 * smoothstep(-w1, w1, rise)
    h = lerp(6.1, h, smoothstep(4, 9, near(x, z, LIGHT)))
    h = lerp(1.2, h, smoothstep(RING.r, RING.r + 3, near(x, z, RING)))
    // The islets carry a hump each.
    for (const o of ISLETS) h += 2.4 * smoothstep(o.r * 0.55, o.r * 0.2, near(x, z, o))
    return lerp(h, QUAY.y, paved)
  }
  biome(x: number, z: number): Biome {
    const c = this.coastal(x, z)
    if (c < 0) return 'sea'
    const h = this.h(x, z)
    if (this.stone(x, z) > 0.5 && h > 0.6) return 'quay'
    if (h < 0.02) return 'water'
    if (c < this.beachWidth(x, z) + 0.3) return 'beach'
    return h > 4.4 ? 'rock' : 'heath'
  }
}

/** Every island but the first, in the order in which they are numbered. Only ever add to the end. */
export const ABROAD: ((seed: number) => Land)[] = [(s) => new Red(s + 100), (s) => new Snow(s + 200), (s) => new Port(s + 300)]
