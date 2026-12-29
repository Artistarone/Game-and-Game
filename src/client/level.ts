// What is underfoot: ground, a floor, a deck, or the water.

import { deckOf, HULLS } from '../sim/sea.ts'
import type { World } from '../sim/world.ts'

const { sin, cos, abs } = Math

/** The height of whatever carries somebody at a spot. */
export function levelAt(w: World, x: number, z: number): number {
  const ground = w.groundY(x, z)
  const level = w.tide()
  if (ground > level - 0.9) return ground
  for (const b of w.boats.values()) {
    const [dx, dz] = [x - b.x, z - b.z]
    const h = HULLS[b.kind]
    if (abs(dx * cos(b.dir) - dz * sin(b.dir)) < h.wide && abs(dx * sin(b.dir) + dz * cos(b.dir)) < h.len) return level + deckOf(w, b)
  }
  return level
}
/** Open water, with nothing to stand on. */
export const afloat = (w: World, x: number, z: number) => w.terrain.deep(x, z) && levelAt(w, x, z) <= w.tide()
