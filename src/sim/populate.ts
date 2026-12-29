// Scatters trees, rocks and plants over the islands. Deterministic for a seed.

import { mulberry, noise2, polyDist, range } from './rng.ts'
import { MIST_NOTES, NODES, NOTES, type NodeKind } from './data.ts'
import { HALF, HILL, HUT, KEEPER_ROUTE, RUINS, SPAWN, type Biome } from './terrain.ts'
import type { Land, LandId } from './land.ts'
import { DAWN, HALL, LIGHT, MIST_GATES, MIST_SHORE, MOON_POND, OASIS, QUAY, RED_POOL, RIBS, RING, SPRING } from './lands.ts'

export interface Node {
  id: number
  kind: NodeKind
  x: number
  z: number
  /** Size. */
  s: number
  /** Facing. */
  r: number
  /** Which of the drawn variants. */
  v: number
  hp: number
  gone: boolean
  /** Day on which it is back. */
  back: number
  /** Times it was picked by bare hands. */
  bare: number
  note?: string
  /** Came with the tide and leaves with it. */
  tide?: boolean
}

export function makeNode(id: number, kind: NodeKind, x: number, z: number, rng: () => number, s = 1): Node {
  return { id, kind, x, z, s, r: rng() * Math.PI * 2, v: Math.floor(rng() * 3), hp: NODES[kind].hp, gone: false, back: 0, bare: 0 }
}

/** The first island. */
export function populate(t: Land): Node[] {
  const rng = mulberry(t.seed * 9973 + 5)
  const out: Node[] = []
  const grid = new Map<number, Node[]>()
  const CELL = 6
  const key = (x: number, z: number) => Math.floor((x + HALF) / CELL) * 1000 + Math.floor((z + HALF) / CELL)
  const free = (x: number, z: number, gap: number) => {
    const kx = Math.floor((x + HALF) / CELL)
    const kz = Math.floor((z + HALF) / CELL)
    for (let i = kx - 1; i <= kx + 1; i++)
      for (let j = kz - 1; j <= kz + 1; j++)
        for (const n of grid.get(i * 1000 + j) ?? []) {
          const small = NODES[n.kind].solid === 0
          if (Math.hypot(n.x - x, n.z - z) < (small ? Math.min(gap, 1.1) : gap)) return false
        }
    return true
  }
  const add = (kind: NodeKind, x: number, z: number, s = 1) => {
    const n = makeNode(out.length + 1, kind, x, z, rng, s)
    out.push(n)
    const k = key(x, z)
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k)!.push(n)
    return n
  }

  // By hand, close to where people wake up.
  for (const [kind, x, z] of [
    ['driftwood', 0.5, 75.5], ['driftwood', 12.5, 73], ['driftwood', -7, 79],
    ['pebble', 3, 73.6], ['pebble', 10.5, 79], ['pebble', -3.6, 74.6], ['pebble', 14, 76.8],
    ['fiber', 5.5, 67.6], ['fiber', 2.8, 66.6], ['fiber', 12.4, 65.6], ['fiber', 14, 67.4],
    ['bush', -2.6, 64.4],
  ] as [NodeKind, number, number][]) add(kind, x, z)
  for (const n of NOTES) {
    const b = add('bottle', n.x, n.z)
    b.note = n.id
  }

  const scatter = (
    kind: NodeKind,
    want: number,
    gap: number,
    where: (b: Biome, x: number, z: number, h: number) => number,
    size: [number, number] = [0.85, 1.2],
  ) => {
    const big = NODES[kind].solid > 0
    let placed = 0
    for (let tries = 0; placed < want && tries < want * 60; tries++) {
      const x = range(rng, -108, 108)
      const z = range(rng, -108, 108)
      const b = t.biome(x, z)
      if (b === 'sea' || b === 'water') continue
      const h = t.h(x, z)
      if (rng() > where(b, x, z, h)) continue
      if (t.slope(x, z) > (big ? 0.55 : 0.7) || !t.canStand(x, z)) continue
      if (t.trailAt(x, z) < (big ? 2.1 : 1.4)) continue
      if (Math.hypot(x - HUT.x, z - HUT.z) < (big ? 8 : 5)) continue
      if (Math.hypot(x - RUINS.x, z - RUINS.z) < (big ? RUINS.r : 3)) continue
      if (big && Math.hypot(x - SPAWN.x, z - SPAWN.z) < 9) continue
      if (big && polyDist(x, z, KEEPER_ROUTE) < 4.4) continue
      if (!free(x, z, gap)) continue
      add(kind, x, z, range(rng, size[0], size[1]))
      placed++
    }
  }
  // Clearings and thickets.
  const thick = (x: number, z: number, f = 0.06) => (noise2(x * f, z * f, t.seed + 31) > -0.15 ? 1 : 0.06)

  scatter('birch', 118, 2.7, (b, x, z) => (b === 'birch' ? thick(x, z) : b === 'meadow' ? 0.012 : 0), [0.85, 1.25])
  scatter('oak', 104, 3.3, (b, x, z) => (b === 'oak' ? thick(x, z) : b === 'meadow' ? 0.03 : 0), [0.85, 1.3])
  scatter('pine', 215, 2.7, (b, x, z) => (b === 'pine' ? thick(x, z, 0.05) : b === 'ruins' ? 0.3 : b === 'rock' ? 0.05 : 0), [0.8, 1.35])
  scatter('palm', 26, 3.6, (b, _x, z, h) => (b === 'beach' && h > 0.4 && z > -30 ? 1 : 0), [0.85, 1.15])
  scatter('rock', 52, 4.5, (b) => (b === 'rock' ? 0.6 : b === 'pine' ? 0.45 : b === 'beach' ? 0.18 : 0.06), [0.75, 1.3])
  scatter('copperRock', 11, 5, (b, x, z) => (b === 'rock' && Math.hypot(x - HILL.x, z - HILL.z) < HILL.r + 3 ? 1 : 0), [0.9, 1.15])
  scatter('obsidianRock', 7, 5, (b, _x, _z, h) => (b === 'rock' && h > 6.5 ? 1 : 0), [0.85, 1.15])
  scatter('bush', 44, 2.4, (b) => (b === 'meadow' ? 0.7 : b === 'oak' || b === 'birch' ? 0.5 : 0))
  scatter('fiber', 96, 1.8, (b, _x, _z, h) => (b === 'meadow' ? 0.7 : b === 'beach' && h > 0.6 ? 0.8 : b === 'birch' ? 0.4 : b === 'pine' ? 0.15 : 0))
  scatter('mushroom', 44, 2, (b) => (b === 'oak' ? 1 : b === 'pine' ? 0.5 : 0))
  scatter('flowerRed', 30, 1.6, (b, x) => (b === 'meadow' && x > 4 ? 1 : 0))
  scatter('flowerYellow', 30, 1.6, (b, x) => (b === 'birch' ? 1 : b === 'meadow' && x < 0 ? 0.6 : 0))
  scatter('flowerBlue', 28, 1.6, (b, _x, z) => (b === 'pine' ? 0.7 : b === 'meadow' && z < 14 ? 1 : 0))
  scatter('pebble', 74, 2, (b) => (b === 'beach' ? 0.7 : b === 'pine' || b === 'rock' ? 0.5 : 0.12))
  scatter('driftwood', 16, 5, (b, _x, _z, h) => (b === 'beach' && h < 0.5 ? 1 : 0))
  return out
}

// ------------------------------------------------------------------ the islands across the sea

interface Sort {
  kind: NodeKind
  want: number
  gap: number
  /** Metres to the next one of its own kind. */
  apart?: number
  where: (b: Biome, x: number, z: number, h: number, thick: number) => number
  size?: [number, number]
}
const from = (x: number, z: number, o: { x: number; z: number }) => Math.hypot(x - o.x, z - o.z)
const pondy = (x: number, z: number) => Math.hypot((x - MOON_POND.x) / MOON_POND.rx, (z - MOON_POND.z) / MOON_POND.rz)
const palmy = (x: number, z: number) => Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz)
/** What grows where. Places count from the middle of the island. */
const SORTS: Partial<Record<LandId, Sort[]>> = {
  red: [
    { kind: 'datepalm', want: 30, gap: 3.1, where: (b, x, z, h) => (b === 'oasis' && h > 0.25 ? 1 : b === 'beach' && h > 0.5 ? 0.12 : palmy(x, z) < 1.5 ? 0.3 : 0), size: [0.85, 1.25] },
    { kind: 'cactus', want: 78, gap: 3.4, where: (b, _x, _z, _h, t) => (b === 'steppe' ? 0.8 * t : b === 'dune' ? 0.16 : b === 'mesa' ? 0.5 * t : 0), size: [0.75, 1.45] },
    { kind: 'sandRock', want: 64, gap: 4.4, where: (b) => (b === 'mesa' ? 0.7 : b === 'canyon' ? 0.5 : b === 'steppe' ? 0.25 : b === 'dune' ? 0.08 : 0.05), size: [0.75, 1.45] },
    { kind: 'goldRock', want: 9, gap: 9, where: (b, _x, _z, h) => (b === 'mesa' && h > 7 ? 1 : 0), size: [0.9, 1.15] },
    { kind: 'copperRock', want: 8, gap: 8, where: (b) => (b === 'canyon' || b === 'mesa' ? 0.6 : 0), size: [0.9, 1.15] },
    { kind: 'sulfurRock', want: 12, gap: 5, where: (b, x, z) => (b === 'steppe' && z > 0 ? 0.5 : b === 'dune' && x < -10 ? 0.7 : b === 'canyon' ? 0.2 : 0), size: [0.85, 1.2] },
    { kind: 'dryGrass', want: 92, gap: 1.9, where: (b, _x, _z, h) => (b === 'steppe' ? 0.8 : b === 'canyon' ? 0.5 : b === 'mesa' ? 0.4 : b === 'beach' && h > 0.6 ? 0.6 : b === 'dune' ? 0.08 : 0) },
    { kind: 'bush', want: 12, gap: 2.4, where: (b, _x, _z, h) => (b === 'oasis' && h > 0.5 ? 1 : 0) },
    { kind: 'flowerRed', want: 14, gap: 1.6, where: (b, _x, _z, h) => (b === 'oasis' && h > 0.4 ? 1 : 0) },
    { kind: 'bones', want: 20, gap: 5, where: (b, x, z) => (b === 'dune' ? (from(x, z, RIBS) < 26 ? 1 : 0.2) : b === 'steppe' ? 0.12 : 0), size: [0.8, 1.3] },
    { kind: 'pebble', want: 40, gap: 2, where: (b) => (b === 'canyon' ? 1 : b === 'beach' ? 0.5 : b === 'mesa' ? 0.3 : 0.05) },
    { kind: 'driftwood', want: 10, gap: 6, where: (b, _x, _z, h) => (b === 'beach' && h < 0.5 ? 1 : 0) },
  ],
  snow: [
    { kind: 'snowpine', want: 190, gap: 2.8, where: (b, _x, _z, _h, t) => (b === 'taiga' ? t : b === 'snow' ? 0.05 * t : 0), size: [0.8, 1.4] },
    { kind: 'rock', want: 34, gap: 5, where: (b) => (b === 'snow' ? 0.3 : b === 'taiga' ? 0.25 : b === 'beach' ? 0.15 : 0.1), size: [0.75, 1.3] },
    { kind: 'iceRock', want: 40, gap: 4.4, where: (b, _x, _z, h) => (b === 'ice' && h > 2 ? 0.7 : b === 'beach' ? 0.25 : b === 'snow' ? 0.1 : b === 'ice' ? 0.12 : 0), size: [0.75, 1.5] },
    { kind: 'frostRock', want: 10, gap: 8, where: (b, _x, _z, h) => (b === 'ice' && h > 7 ? 1 : 0), size: [0.9, 1.15] },
    { kind: 'crystalRock', want: 5, gap: 9, where: (b, _x, _z, h) => (b === 'ice' && h > 8 ? 1 : 0), size: [0.9, 1.15] },
    { kind: 'snowbush', want: 40, gap: 2.4, where: (b, _x, _z, h) => (b === 'taiga' ? 0.5 : b === 'snow' ? 0.4 : b === 'spring' && h > 0.3 ? 1 : 0) },
    { kind: 'frozenCrate', want: 9, gap: 22, where: (b) => (b === 'ice' ? 0.6 : b === 'beach' ? 1 : b === 'snow' ? 0.3 : 0), size: [0.95, 1.1] },
    { kind: 'dryGrass', want: 40, gap: 2, where: (b, _x, _z, h) => (b === 'snow' ? 0.5 : b === 'spring' && h > 0.3 ? 1 : b === 'taiga' ? 0.2 : 0) },
    { kind: 'flowerBlue', want: 16, gap: 1.5, where: (b, _x, _z, h) => (b === 'spring' && h > 0.2 ? 1 : 0) },
    { kind: 'pebble', want: 34, gap: 2, where: (b) => (b === 'beach' ? 0.8 : 0.1) },
    { kind: 'driftwood', want: 12, gap: 6, where: (b, _x, _z, h) => (b === 'beach' && h < 0.5 ? 1 : 0) },
  ],
  port: [
    { kind: 'palm', want: 30, gap: 3.4, where: (b, _x, _z, h) => (b === 'beach' && h > 0.45 ? 1 : b === 'heath' ? 0.12 : 0), size: [0.85, 1.25] },
    { kind: 'rock', want: 26, gap: 4.4, where: (b) => (b === 'rock' ? 0.7 : b === 'heath' ? 0.2 : b === 'beach' ? 0.12 : 0), size: [0.75, 1.3] },
    { kind: 'ironRock', want: 4, gap: 8, where: (b) => (b === 'rock' ? 1 : 0), size: [0.9, 1.1] },
    { kind: 'bush', want: 10, gap: 2.6, where: (b) => (b === 'heath' ? 1 : 0) },
    { kind: 'fiber', want: 42, gap: 1.8, where: (b, _x, _z, h) => (b === 'heath' ? 1 : b === 'beach' && h > 0.6 ? 0.5 : b === 'rock' ? 0.3 : 0) },
    { kind: 'flowerYellow', want: 14, gap: 1.6, where: (b) => (b === 'heath' ? 1 : b === 'rock' ? 0.4 : 0) },
    { kind: 'barrel', want: 12, gap: 5, where: (b, x) => (b === 'quay' && x > 6 ? 0.4 : b === 'beach' ? 0.5 : 0), size: [0.95, 1.1] },
    { kind: 'pebble', want: 26, gap: 2, where: (b) => (b === 'beach' ? 0.8 : 0.1) },
    { kind: 'driftwood', want: 16, gap: 5, where: (b, _x, _z, h) => (b === 'beach' && h < 0.5 ? 1 : 0) },
  ],
  mist: [
    { kind: 'greatStump', want: 34, gap: 5.6, where: (b) => (b === 'stumps' ? 1 : b === 'dusk' ? 0.02 : 0), size: [0.85, 1.3] },
    { kind: 'moonRock', want: 24, gap: 4.6, where: (b) => (b === 'hollow' ? 1 : 0), size: [0.75, 1.5] },
    { kind: 'moonRock', want: 8, gap: 12, where: (b, _x, _z, h) => (b === 'glow' && h > 4 ? 1 : 0), size: [0.7, 1.1] },
    { kind: 'moonTree', want: 185, gap: 3.1, where: (b, x, z, _h, t) => (b === 'glow' ? (pondy(x, z) < 1.7 ? 0.1 : 1) * t : b === 'dusk' ? 0.03 * t : 0), size: [0.8, 1.35] },
    { kind: 'duskTree', want: 104, gap: 3.6, where: (b, _x, _z, _h, t) => (b === 'dusk' ? t : b === 'glow' ? 0.012 : 0), size: [0.85, 1.3] },
    { kind: 'ginkgo', want: 26, gap: 4.4, where: (b) => (b === 'dusk' ? 0.35 : b === 'glow' ? 0.07 : 0), size: [0.85, 1.25] },
    { kind: 'rock', want: 40, gap: 4.6, where: (b) => (b === 'glow' ? 0.3 : b === 'beach' ? 0.24 : b === 'hollow' ? 0.3 : b === 'dusk' ? 0.12 : 0), size: [0.7, 1.35] },
    { kind: 'glowcap', want: 74, gap: 1.8, where: (b, _x, _z, _h, t) => (b === 'glow' ? 0.5 * t : b === 'stumps' ? 0.8 : b === 'hollow' ? 0.5 : b === 'dusk' ? 0.15 : 0), size: [0.85, 1.4] },
    { kind: 'moonflower', want: 34, gap: 1.6, where: (b, x, z, h) => (h > 0.25 && pondy(x, z) < 1.75 ? 1 : b === 'dawn' ? 0.5 : b === 'glow' ? 0.03 : 0) },
    { kind: 'bush', want: 24, gap: 2.4, where: (b) => (b === 'glow' ? 0.4 : b === 'dusk' ? 0.6 : 0) },
    { kind: 'fiber', want: 70, gap: 1.9, where: (b, _x, _z, h) => (b === 'glow' ? 0.4 : b === 'dusk' || b === 'stumps' ? 0.5 : b === 'beach' && h > 0.6 ? 0.6 : 0) },
    { kind: 'mushroom', want: 18, gap: 2, where: (b) => (b === 'dusk' ? 1 : 0) },
    { kind: 'bundle', want: 11, gap: 1.8, apart: 26, where: (b, _x, _z, h) => (b === 'glow' ? 0.6 : b === 'hollow' || b === 'dusk' ? 0.4 : b === 'stumps' && h > 1 ? 0.4 : 0), size: [0.95, 1.1] },
    { kind: 'pebble', want: 36, gap: 2, where: (b) => (b === 'beach' ? 0.7 : b === 'hollow' ? 0.6 : 0.1) },
    { kind: 'driftwood', want: 14, gap: 6, where: (b, _x, _z, h) => (b === 'beach' && h < 0.5 ? 1 : 0) },
  ],
}
/** Open places on which nothing large stands. */
const CLEAR: Partial<Record<LandId, [{ x: number; z: number }, number][]>> = {
  red: [[RIBS, 11], [RED_POOL, 4]],
  snow: [[HALL, 16.5], [SPRING, 4]],
  port: [[LIGHT, 6], [RING, 10.5], [{ x: (QUAY.x0 + QUAY.x1) / 2, z: 0 }, 9]],
  mist: [[DAWN, 13.5], [MIST_SHORE, 6], ...MIST_GATES.map((g): [{ x: number; z: number }, number] => [g, 5])],
}
/** Numbers of the things on the k-th island begin here. */
export const FIRST = (k: number) => k * 10_000_000
/** Which island something with this number was strewn on. */
export const landOf = (id: number) => Math.floor(id / 10_000_000)
/** What grows on an island across the sea. Places in the answer count from the middle of the world. */
export function strew(l: Land, k: number): Node[] {
  const rng = mulberry(l.seed * 9973 + 5)
  const out: Node[] = []
  const grid = new Map<number, Node[]>()
  const key = (x: number, z: number) => Math.floor((x + HALF) / 6) * 1000 + Math.floor((z + HALF) / 6)
  const free = (x: number, z: number, gap: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get(key(x, z) + i * 1000 + j) ?? []) {
      if (Math.hypot(n.x - l.ox - x, n.z - l.oz - z) < (NODES[n.kind].solid ? gap : Math.min(gap, 1.1))) return false
    }
    return true
  }
  const add = (kind: NodeKind, x: number, z: number, s = 1) => {
    const n = makeNode(FIRST(k) + out.length + 1, kind, l.ox + x, l.oz + z, rng, s)
    out.push(n)
    const c = key(x, z)
    if (!grid.has(c)) grid.set(c, [])
    grid.get(c)!.push(n)
  }
  for (const { kind, want, gap, apart = 0, where, size: [lo, hi] = [0.85, 1.2] } of SORTS[l.id] ?? []) {
    const big = NODES[kind].solid > 0
    for (let placed = 0, tries = 0; placed < want && tries < want * 50; tries++) {
      const [x, z] = [range(rng, -118, 118), range(rng, -118, 118)]
      const b = l.biome(x, z)
      if (b === 'sea' || b === 'water') continue
      const h = l.h(x, z)
      const t = noise2(x * 0.055, z * 0.055, l.seed + 31) > -0.15 ? 1 : 0.06
      if (rng() > where(b, x, z, h, t) || l.slope(x, z) > (big ? 0.55 : 0.7) || !l.canStand(x, z) || l.trailAt(x, z) < (big ? 2.3 : 1.4)) continue
      if (big && (CLEAR[l.id] ?? []).some(([o, r]) => from(x, z, o) < r)) continue
      if (big && l.things.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 1.6)) continue
      if (!free(x, z, gap) || (apart && out.some((n) => n.kind === kind && Math.hypot(n.x - l.ox - x, n.z - l.oz - z) < apart))) continue
      add(kind, x, z, range(rng, lo, hi))
      placed++
    }
  }
  // Red branches under the shallow water.
  const reef = { red: 16, port: 22, snow: 0, home: 0, mist: 0 }[l.id]
  for (let i = 0, tries = 0; i < reef && tries < 4000; tries++) {
    const [x, z] = [range(rng, -122, 122), range(rng, -122, 122)]
    const h = l.h(x, z)
    if (l.coastal(x, z) > 0 || h > -0.8 || h < -1.9 || !free(x, z, 4)) continue
    add('coral', x, z, range(rng, 0.85, 1.35))
    i++
  }
  if (l.id === 'mist') for (const n of MIST_NOTES) {
    add('bottle', n.x, n.z)
    out.at(-1)!.note = n.id
  }
  return out
}
