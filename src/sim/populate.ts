// Scatters trees, rocks and plants over the island. Deterministic for a seed.

import { mulberry, noise2, polyDist, range } from './rng.ts'
import { NODES, NOTES, type NodeKind } from './data.ts'
import { HALF, HILL, HUT, KEEPER_ROUTE, RUINS, SPAWN, Terrain, type Biome } from './terrain.ts'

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

export function populate(t: Terrain): Node[] {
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
