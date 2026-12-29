// Finds a way round cliffs, water, trees and walls.

import { HALF } from './land.ts'

export interface Ground {
  /** Whether a 1 m cell can be crossed. */
  open(i: number, j: number): boolean
  /** Whether one can step between two neighbouring cells. */
  link(i: number, j: number, di: number, dj: number): boolean
  /** How many times harder than walking it is to cross a cell. */
  toll?(i: number, j: number): number
}

/** Nobody looks further than this for a way: a square of so many metres around where they stand. */
const W = 512
const G = new Float32Array(W * W)
const FROM = new Int32Array(W * W)
const SEEN = new Int32Array(W * W)
const DONE = new Int32Array(W * W)
let run = 0

const heapK: number[] = []
const heapF: number[] = []
function push(k: number, f: number) {
  let i = heapK.length
  heapK.push(k)
  heapF.push(f)
  while (i > 0) {
    const p = (i - 1) >> 1
    if (heapF[p] <= f) break
    heapK[i] = heapK[p]
    heapF[i] = heapF[p]
    i = p
  }
  heapK[i] = k
  heapF[i] = f
}
function pop(): number {
  const top = heapK[0]
  const k = heapK.pop()!
  const f = heapF.pop()!
  const n = heapK.length
  if (n > 0) {
    let i = 0
    for (;;) {
      let c = i * 2 + 1
      if (c >= n) break
      if (c + 1 < n && heapF[c + 1] < heapF[c]) c++
      if (heapF[c] >= f) break
      heapK[i] = heapK[c]
      heapF[i] = heapF[c]
      i = c
    }
    heapK[i] = k
    heapF[i] = f
  }
  return top
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/** Whether a straight walk between two points is clear, and no harder anywhere than `most`. */
export function clear(g: Ground, ax: number, az: number, bx: number, bz: number, most = Infinity): boolean {
  const d = Math.hypot(bx - ax, bz - az)
  const n = Math.ceil(d / 0.25)
  let pi = Math.floor(ax + HALF)
  let pj = Math.floor(az + HALF)
  for (let k = 1; k <= n; k++) {
    const x = ax + ((bx - ax) * k) / n
    const z = az + ((bz - az) * k) / n
    const i = Math.floor(x + HALF)
    const j = Math.floor(z + HALF)
    if (i === pi && j === pj) continue
    if (!g.open(i, j) || !g.link(pi, pj, i - pi, j - pj)) return false
    if (most < 99 && g.toll && g.toll(i, j) > most) return false
    pi = i
    pj = j
  }
  return true
}

/** Waypoints from a to within `near` metres of b, or as close as one can get. */
export function findPath(g: Ground, ax: number, az: number, bx: number, bz: number, near = 0.6, left = 45000): [number, number][] {
  if (clear(g, ax, az, bx, bz, 1)) return [[bx, bz]]
  run++
  heapK.length = 0
  heapF.length = 0
  // The corner of the window.
  const oi = Math.floor(ax + HALF) - W / 2
  const oj = Math.floor(az + HALF) - W / 2
  const start = (W / 2) * W + W / 2
  const px = (k: number) => (k % W) + oi + 0.5 - HALF
  const pz = (k: number) => Math.floor(k / W) + oj + 0.5 - HALF
  const cost = (k: number) => Math.hypot(px(k) - bx, pz(k) - bz)
  SEEN[start] = run
  G[start] = 0
  FROM[start] = -1
  push(start, cost(start))
  let best = start
  let bestD = cost(start)
  let done = Math.max(near, 0.75)
  // Nobody can stand inside a tree: beside it will do, without looking all over the island first.
  const [ti, tj] = [Math.floor(bx + HALF), Math.floor(bz + HALF)]
  if (!g.open(ti, tj)) {
    let beside = Infinity
    for (let i = ti - 3; i <= ti + 3; i++) for (let j = tj - 3; j <= tj + 3; j++) if (g.open(i, j)) beside = Math.min(beside, Math.hypot(i + 0.5 - HALF - bx, j + 0.5 - HALF - bz))
    if (beside < 9) done = Math.max(done, beside + 0.05)
  }
  while (heapK.length && left > 0) {
    const k = pop()
    if (DONE[k] === run) continue
    DONE[k] = run
    left--
    const d = cost(k)
    if (d < bestD) {
      bestD = d
      best = k
    }
    if (d <= done) break
    const i = (k % W) + oi
    const j = Math.floor(k / W) + oj
    for (const [di, dj] of DIRS) {
      const ni = i + di
      const nj = j + dj
      if (ni <= oi || nj <= oj || ni >= oi + W - 1 || nj >= oj + W - 1) continue
      if (!g.open(ni, nj) || !g.link(i, j, di, dj)) continue
      if (di && dj && (!g.open(i + di, j) || !g.open(i, j + dj))) continue
      const nk = (nj - oj) * W + ni - oi
      const ng = G[k] + (di && dj ? 1.414 : 1) * (g.toll?.(ni, nj) ?? 1)
      if (DONE[nk] === run || (SEEN[nk] === run && G[nk] <= ng)) continue
      SEEN[nk] = run
      G[nk] = ng
      FROM[nk] = k
      push(nk, ng + cost(nk) * 1.05)
    }
  }
  const cells: [number, number][] = []
  for (let k = best; k !== -1; k = FROM[k]) cells.push([px(k), pz(k)])
  cells.reverse()
  if (bestD <= done && clear(g, cells[cells.length - 1][0], cells[cells.length - 1][1], bx, bz)) cells.push([bx, bz])
  // Pull the string tight, but never across anything harder than what it joins.
  const hard = (x: number, z: number) => g.toll?.(Math.floor(x + HALF), Math.floor(z + HALF)) ?? 1
  const out: [number, number][] = []
  let [cx, cz] = [ax, az]
  let i = 0
  while (i < cells.length) {
    let far = i
    const from = hard(cx, cz)
    for (let k = Math.min(cells.length - 1, i + 24); k > i; k--) {
      if (clear(g, cx, cz, cells[k][0], cells[k][1], Math.max(from, hard(...cells[k])))) {
        far = k
        break
      }
    }
    out.push(cells[far])
    ;[cx, cz] = cells[far]
    i = far + 1
  }
  return out
}
