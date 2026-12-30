// What many arts are made of: a stroke that can be seen, a rush that strikes whoever is in the way, things that fall around.

import { range } from './rng.ts'
import { ahead, cone, facing, foesOf, hit, isPerson, power, type Blow, type Body, type Cast, type Element } from './fight.ts'
import type { World } from './world.ts'

type FxOptions = { r?: number; n?: number; el?: Element; tx?: number; tz?: number; dir?: number; x?: number; z?: number; time?: number }
export const fx = (w: World, b: Body, k: string, o: FxOptions = {}) => w.emit({ t: 'fx', k, who: b.id, x: b.x, z: b.z, dir: facing(b), ...o })
/** A stroke that can be seen: a crescent of the given reach and half angle. `n` turns it over. */
export const stroke = (w: World, b: Body, r: number, half: number, mul: number, blow: Blow = {}, n = 0) => {
  fx(w, b, 'slash', { r, time: half, n, ...(blow.el && { el: blow.el }) })
  return cone(w, b, r, half, mul, blow)
}
export const calm = (b: Body, own: string) => {
  for (const k in b.cds) if (k !== own) b.cds[k] *= 0.6
}
/** Spots around whoever stands near, for things that fall from above. */
export const scatterAt = (w: World, b: Body, n: number, r: number, f: (x: number, z: number, i: number) => void) => {
  const list = [...foesOf(w, b, b.x, b.z, 17)].filter(isPerson)
  for (let i = 0; i < n; i++) {
    const q = list[i % Math.max(1, list.length)]
    const a = w.rng() * 6.283
    const d = i < list.length ? 0.3 : range(w.rng, 1.5, r)
    const [x, z] = q ? [q.x + Math.sin(a) * d, q.z + Math.cos(a) * d] : [b.x + Math.sin(a) * range(w.rng, 3, 9), b.z + Math.cos(a) * range(w.rng, 3, 9)]
    f(x, z, i)
  }
}

export const at = ([x, z]: [number, number]) => ({ x, z })

/** Checks again and again while a body rushes along. */
export function sweepSteps(from: number, to: number, n: number, f: (w: World, b: Body, c: Cast) => void): [number, (w: World, b: Body, c: Cast) => void][] {
  return Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / (n - 1), f])
}
/** Strikes whoever is run into, once. */
export function bump(w: World, b: Body, c: Cast, r: number, mul: number, o: Blow) {
  const [x, z] = ahead(b, 0.5)
  for (const q of [...foesOf(w, b, x, z, r)]) {
    if (c.seen.includes(q.id)) continue
    c.seen.push(q.id)
    hit(w, b, q, power(w, b) * mul, o)
  }
}
