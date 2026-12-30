// Draws a drawing again with clean lines, as fine as one likes. Wherever two colours meet there is a stair of dots. It is
// followed from end to end and becomes straight where it was meant straight, round where it was meant round, and keeps its
// corners. Every line is drawn once for the colours on both of its sides, so nothing ever gapes between them.

import type { Shown } from '../sim/ink.ts'

/** Dots along a line may lie this far beside it: in small shapes, and in large ones. */
const SLACK = 0.65
const LOOSE = 1.05
/** Another straight piece has to make things better by this much. */
const PIECE = 7
/** A piece this much shorter than the one beside it says nothing about the curve they share. */
const EVEN = 0.25
/** A corner turns by this much at least, stands out this far, has dots this close to its point, and fits better by this much. */
const TURN = 0.5
const CORNER = 0.5
const GAP = 0.75
const DOUBT = 1
/** North, east, south, west. */
const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]
/** Lines come to an end here, whichever way one comes from. */
const STOP = 0b11100100

/** Along the corners of the dots from one place where three colours meet to another, or once around. */
interface Stair {
  x: number[]
  y: number[]
  /** Which colour lies on the left and on the right of each step. */
  left: number[]
  right: number[]
  closed: boolean
  /** Where it begins and ends, if it does. */
  from: number
  to: number
  /** Where other lines end on this one: after how many steps, and the corner. */
  met: [at: number, id: number][]
}
/** The same as a curve, in short straight pieces. `at` tells how many steps of the stair that is. */
interface Curve {
  x: number[]
  y: number[]
  at: number[]
}
/** A straight line through a point, and the way it goes. */
interface Line {
  x: number
  y: number
  u: number
  v: number
}
interface Bend {
  x: number
  y: number
  at: number
  sharp: boolean
}

/** All stairs of a drawing. */
function stairs(s: Shown): { all: Stair[]; W: number } {
  const { w, h, px } = s
  const P = w + 2
  // With nothing around it.
  const g = new Uint8Array(P * (h + 2))
  for (let y = 0; y < h; y++) g.set(px.subarray(y * w, y * w + w), (y + 1) * P + 1)
  const W = w + 1
  const step = [-W, 1, W, -1]
  const rare = new Uint32Array(256)
  for (const c of px) rare[c]++
  /** For each side one may come from, on which side it goes on. */
  const way = new Uint8Array(W * (h + 1))
  const open = new Uint8Array(W * (h + 1))
  const pair = (p: number, a: number, b: number) => {
    way[p] = (way[p] & ~(3 << (2 * a)) & ~(3 << (2 * b))) | (b << (2 * a)) | (a << (2 * b))
  }
  const nodes: number[] = []
  const sides = (p: number): number[] => {
    const i = Math.floor(p / W) * P + (p % W)
    const [a, b, c, d] = [g[i], g[i + 1], g[i + P], g[i + P + 1]]
    return [a !== b ? 0 : -1, b !== d ? 1 : -1, c !== d ? 2 : -1, a !== c ? 3 : -1].filter((q) => q >= 0)
  }
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
    const i = y * P + x
    const [a, b, c, d] = [g[i], g[i + 1], g[i + P], g[i + P + 1]]
    if (a === b && c === d && a === c) continue
    const p = y * W + x
    way[p] = STOP
    const n = +(a !== b) + +(b !== d) + +(c !== d) + +(a !== c)
    if (n === 2) {
      const [q, r] = sides(p)
      pair(p, q, r)
    } else if (n === 4 && (a === d || b === c)) {
      // Dots that only touch at their corners belong together. If that is true of both colours, then of the rarer one.
      if (a === d && (b !== c || rare[a] <= rare[b])) {
        pair(p, 0, 1)
        pair(p, 2, 3)
      } else {
        pair(p, 0, 3)
        pair(p, 1, 2)
      }
    } else {
      open[p] = 1
      nodes.push(p)
    }
  }
  // Where three colours meet, two of the lines are one that goes on, and the third ends there.
  const toward = (p: number, d: number): [number, number] => {
    let q = p
    for (let k = 0; k < 7; k++) {
      q += step[d]
      if (open[q]) break
      d = (way[q] >> (2 * ((d + 2) & 3))) & 3
    }
    const x = (q % W) - (p % W)
    const y = Math.floor(q / W) - Math.floor(p / W)
    const l = Math.hypot(x, y) || 1
    return [x / l, y / l]
  }
  for (const p of nodes) {
    const all = sides(p)
    const to = all.map((d) => toward(p, d))
    let best = -0.55
    let one: [number, number] | null = null
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const straight = to[i][0] * to[j][0] + to[i][1] * to[j][1]
      if (straight < best) [best, one] = [straight, [all[i], all[j]]]
    }
    if (one) pair(p, one[0], one[1])
  }
  /** Which steps have been taken: bit 1 to the east of a corner, bit 2 to the south of it. */
  const done = new Uint8Array(W * (h + 1))
  const all: Stair[] = []
  const follow = (start: number, first: number) => {
    const q: Stair = { x: [start % W], y: [Math.floor(start / W)], left: [], right: [], closed: false, from: start, to: start, met: [] }
    let p = start
    let d = first
    let x = q.x[0]
    let y = q.y[0]
    for (;;) {
      const i = y * P + x
      if (d === 0) done[p - W] |= 2
      else if (d === 1) done[p] |= 1
      else if (d === 2) done[p] |= 2
      else done[p - 1] |= 1
      q.left.push(d === 0 ? g[i] : d === 1 ? g[i + 1] : d === 2 ? g[i + P + 1] : g[i + P])
      q.right.push(d === 0 ? g[i + 1] : d === 1 ? g[i + P + 1] : d === 2 ? g[i + P] : g[i])
      p += step[d]
      x += DX[d]
      y += DY[d]
      q.x.push(x)
      q.y.push(y)
      const side = (d + 2) & 3
      const next = (way[p] >> (2 * side)) & 3
      if (next === side) {
        q.to = p
        break
      }
      if (open[p]) q.met.push([q.left.length, p])
      d = next
      if (p === start && d === first) {
        q.closed = true
        break
      }
    }
    all.push(q)
  }
  const taken = (p: number, d: number) => (d === 0 ? done[p - W] & 2 : d === 1 ? done[p] & 1 : d === 2 ? done[p] & 2 : done[p - 1] & 1)
  for (const p of nodes) for (const d of sides(p)) if (((way[p] >> (2 * d)) & 3) === d && !taken(p, d)) follow(p, d)
  for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
    const p = y * W + x
    if (g[y * P + x + 1] !== g[(y + 1) * P + x + 1] && !(done[p] & 1)) follow(p, 1)
  }
  return { all, W }
}

/** Where two lines cross, or as close to both as it gets, near a point. */
function meet(lines: Line[], x: number, y: number, pull: number): [number, number] {
  let [a, b, c, e, f] = [pull, 0, pull, 0, 0]
  for (const l of lines) {
    const d = (x - l.x) * -l.v + (y - l.y) * l.u
    a += l.v * l.v
    b -= l.u * l.v
    c += l.u * l.u
    e += d * l.v
    f -= d * l.u
  }
  const det = a * c - b * b
  return det < 1e-9 ? [x, y] : [x + (e * c - f * b) / det, y + (f * a - e * b) / det]
}
const onto = (l: Line, x: number, y: number): [number, number] => {
  const t = (x - l.x) * l.u + (y - l.y) * l.v
  return [l.x + l.u * t, l.y + l.v * t]
}

/** Room for sums along a stair, shared by all of them. */
let sums = new Float64Array(6 * 1024)

/** Turns a stair into a curve. */
function smooth(q: Stair): { curve: Curve; lines: Line[] } {
  const n = q.left.length
  let { x: X, y: Y } = q
  const slack = SLACK + (LOOSE - SLACK) * Math.max(0, Math.min(1, (n - 40) / 160))
  /** Where the stair turns, and which way. */
  const turns = (): [at: number, way: number][] => {
    const out: [number, number][] = []
    for (let i = q.closed ? 0 : 1; i < n; i++) {
      const j = i || n
      const c = (X[j] - X[j - 1]) * (Y[i + 1] - Y[i]) - (Y[j] - Y[j - 1]) * (X[i + 1] - X[i])
      if (c) out.push([i, c])
    }
    return out
  }
  let shift = 0
  let hard = new Uint8Array(n + 1)
  let bends = turns()
  /** Corners that are meant to be corners: two long steps against each other, or the square end of a thin line. */
  const mark = () => {
    const m = bends.length
    hard = new Uint8Array(n + 1)
    const gap = (i: number) => (i < 0 || i >= m - 1 ? (q.closed ? bends[0][0] + n - bends[m - 1][0] : i < 0 ? bends[0][0] : n - bends[m - 1][0]) : bends[i + 1][0] - bends[i][0])
    for (let i = 0; i < m; i++) {
      const [a, b] = [gap(i - 1), gap(i)]
      if (Math.min(a, b) >= 2 && Math.max(a, b) >= 3) hard[bends[i][0]] = 1
      const next = bends[(i + 1) % m]
      if (b === 1 && (q.closed || i + 1 < m) && next[1] === bends[i][1] && a >= 3 && gap((i + 1) % m) >= 3) hard[bends[i][0]] = hard[next[0]] = 1
    }
  }
  if (bends.length) mark()
  /** Lets a closed one begin elsewhere. */
  const begin = (at: number) => {
    const turned = (a: number[]) => [...a.slice(at, n), ...a.slice(0, at + 1)]
    X = turned(X)
    Y = turned(Y)
    bends = turns()
    mark()
  }
  if (q.closed) {
    // It has to begin somewhere: at a corner, or else in the middle of its longest step.
    shift = hard.indexOf(1)
    if (shift < 0) {
      let long = -1
      bends.forEach(([at], i) => {
        const l = (i + 1 < bends.length ? bends[i + 1][0] : bends[0][0] + n) - at
        if (l > long) [long, shift] = [l, (at + (l >> 1)) % n]
      })
    }
    if (shift) begin(shift)
  }
  /** The corners of the clean shape. */
  let corners: Bend[] = []
  let lines: Line[] = []
  const side = (k: number) => {
    const m = corners.length
    const [a, b] = [corners[(k + m) % m], corners[(k + 1) % m]]
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9
    return { long, u: (b.x - a.x) / long, v: (b.y - a.y) / long }
  }
  /** How much it turns at each corner, and how round that makes it. */
  let angle: number[] = []
  let bow: number[] = []
  const measure = () => {
    angle = corners.map((c, k) => {
      if (!q.closed && (k === 0 || k === corners.length - 1)) return 0
      const [a, b] = [side(k - 1), side(k)]
      const [cross, dot] = [a.u * b.v - a.v * b.u, a.u * b.u + a.v * b.v]
      if (dot < -0.35) c.sharp = true
      return Math.atan2(cross, dot)
    })
    bow = angle.map((t, k) => (corners[k].sharp ? 0 : Math.tan(Math.abs(t) / 2) + 1e-6))
  }
  /** How far to both sides of a round corner the curve begins and ends. */
  const reach = (k: number): [number, number] => {
    const m = corners.length
    const [a, b] = [k - 1, k].map((e) => {
      const other = bow[(e === k ? k + 1 : k - 1 + m) % m]
      return side(e).long * (other ? bow[k] / (bow[k] + other) : 0.5)
    })
    return [Math.min(a, b * 1.5), Math.min(b, a * 1.5)]
  }
  if (q.closed && n <= 8) corners = bends.map(([at]) => ({ x: X[at], y: Y[at], at, sharp: false }))
  else {
    // Sums along the way, so that the best line for any part of it is found at once.
    if (sums.length < 6 * (n + 1)) sums = new Float64Array(6 * (n + 1) * 2)
    const S = sums
    let [ox, oy] = [0, 0]
    const add = () => {
      S.fill(0, 0, 6)
      ;[ox, oy] = [X[0], Y[0]]
      for (let i = 0; i < n; i++) {
        const x = (X[i] + X[i + 1]) / 2 - ox
        const y = (Y[i] + Y[i + 1]) / 2 - oy
        const o = i * 6
        S[o + 6] = S[o] + x
        S[o + 7] = S[o + 1] + y
        S[o + 8] = S[o + 2] + x * x
        S[o + 9] = S[o + 3] + y * y
        S[o + 10] = S[o + 4] + x * y
      }
    }
    const spreadOf = (i: number, j: number): [number, number, number] => {
      const [a, b, k] = [i * 6, j * 6, j - i]
      const x = S[b] - S[a]
      const y = S[b + 1] - S[a + 1]
      return [S[b + 2] - S[a + 2] - (x * x) / k, S[b + 3] - S[a + 3] - (y * y) / k, S[b + 4] - S[a + 4] - (x * y) / k]
    }
    /** How far the dots lie beside the best line. */
    const off = (i: number, j: number) => {
      const [xx, yy, xy] = spreadOf(i, j)
      const t = xx + yy
      return Math.max(0, (t - Math.sqrt(Math.max(0, t * t - 4 * (xx * yy - xy * xy)))) / 2)
    }
    /** As few straight pieces as possible, and of those the ones that fit best. */
    const divide = (): number[] => {
      add()
      const cost = new Float64Array(n + 1).fill(Infinity)
      const from = new Int32Array(n + 1)
      cost[0] = 0
      for (let i = 0; i < n; i++) {
        const mx = X[i] + X[i + 1]
        const my = Y[i] + Y[i + 1]
        let [ax, ay, bx, by, cone] = [0, 0, 0, 0, false]
        for (let j = i + 1; j <= n; j++) {
          // Up to here it is one piece.
          const c = cost[i] + PIECE + (j - i > 2 ? Math.sqrt(off(i, j) * (j - i)) : 0)
          if (c < cost[j]) [cost[j], from[j]] = [c, i]
          if (j === n || hard[j]) break
          const x = (X[j] + X[j + 1] - mx) / 2
          const y = (Y[j] + Y[j + 1] - my) / 2
          if (cone && (bx * y - by * x < -1e-9 || x * ay - y * ax < -1e-9)) break
          const far = Math.hypot(x, y)
          if (far <= slack) continue
          const sin = slack / far
          const cos = Math.sqrt(1 - sin * sin)
          const [lx, ly, rx, ry] = [x * cos - y * sin, x * sin + y * cos, x * cos + y * sin, y * cos - x * sin]
          if (!cone || lx * ay - ly * ax > 0) [ax, ay] = [lx, ly]
          if (!cone || bx * ry - by * rx > 0) [bx, by] = [rx, ry]
          cone = true
          if (bx * ay - by * ax < 0) break
        }
      }
      const cuts = [n]
      while (cuts[0] > 0) cuts.unshift(from[cuts[0]])
      return cuts
    }
    let cuts = divide()
    if (q.closed && !hard[0]) {
      // Once more, from a place where it bends by itself.
      const at = cuts[cuts.length >> 1]
      begin(at)
      shift = (shift + at) % n
      cuts = divide()
    }
    const m = cuts.length - 1
    const long = (k: number) => cuts[k + 1] - cuts[k]
    const best = cuts.slice(0, m).map((i, k) => {
      const j = cuts[k + 1]
      const [xx, yy, xy] = spreadOf(i, j)
      const a = Math.atan2(2 * xy, xx - yy) / 2
      let [u, v] = j - i < 2 ? [X[j] - X[i], Y[j] - Y[i]] : [Math.cos(a), Math.sin(a)]
      if (u * (X[j] - X[i]) + v * (Y[j] - Y[i]) < 0) [u, v] = [-u, -v]
      return { x: (S[j * 6] - S[i * 6]) / (j - i) + ox, y: (S[j * 6 + 1] - S[i * 6 + 1]) / (j - i) + oy, u, v }
    })
    /** Where one line goes over into the next. */
    const joint = (a: Line, b: Line, at: number, near: number, far: number): Bend[] => {
      const [x, y] = [X[at], Y[at]]
      const [cross, dot] = [a.u * b.v - a.v * b.u, a.u * b.u + a.v * b.v]
      if (dot < -0.35) {
        // A sharp point, or a thin line that comes back.
        if (Math.abs(cross) > 0.12) {
          const [p, r] = meet([a, b], x, y, 0)
          // The longer both of its sides, the further out it may be.
          if (Math.hypot(p - x, r - y) < Math.min(2.2, 0.3 + 0.07 * Math.min(near, far))) return [{ x: p, y: r, at, sharp: true }]
        }
        return [a, b].map((l) => {
          const [p, r] = onto(l, x, y)
          return { x: p, y: r, at, sharp: true }
        })
      }
      const [[p, r], [s, t]] = [onto(a, x, y), onto(b, x, y)]
      const mid: [number, number] = [(p + s) / 2, (r + t) / 2]
      const c = meet([a, b], ...mid, 0.004)
      const [cx, cy] = Math.hypot(c[0] - x, c[1] - y) > 1.7 ? mid : c
      return [{ x: cx, y: cy, at, sharp: !!hard[at] }]
    }
    const shape = () => {
      corners = []
      if (q.closed) corners.push(...joint(lines[m - 1], lines[0], 0, long(m - 1), long(0)))
      else {
        const [x, y] = onto(lines[0], X[0], Y[0])
        corners.push({ x, y, at: 0, sharp: true })
      }
      for (let k = 1; k < m; k++) corners.push(...joint(lines[k - 1], lines[k], cuts[k], long(k - 1), long(k)))
      if (!q.closed) {
        const [x, y] = onto(lines[m - 1], X[n], Y[n])
        corners.push({ x, y, at: n, sharp: true })
      }
    }
    /** Lines along a curve cut it short. They are moved out until the curve lies where the dots are. */
    const bulge = () => {
      const turn = best.map((a, k) => {
        const b = best[(k + 1) % m]
        return (k === m - 1 && !q.closed) || hard[cuts[k + 1] % n] ? 0 : Math.atan2(a.u * b.v - a.v * b.u, a.u * b.u + a.v * b.v)
      })
      lines = best.map((l, k) => {
        const [a, b] = [turn[(k + m - 1) % m], turn[k]]
        const [i, j] = [cuts[k], cuts[k + 1]]
        if (a * b < 0 || a === b || j - i < 5) return { ...l }
        // How much the dots themselves are bowed.
        let [t2, t3, t4, r1, r2] = [0, 0, 0, 0, 0]
        for (let e = i; e < j; e++) {
          const x = (X[e] + X[e + 1]) / 2 - l.x
          const y = (Y[e] + Y[e + 1]) / 2 - l.y
          const [t, r] = [x * l.u + y * l.v, y * l.u - x * l.v]
          t2 += t * t
          t3 += t * t * t
          t4 += t * t * t * t
          r1 += r * t
          r2 += r * t * t
        }
        const skew = t3 / t2
        const flat = t2 / (j - i)
        const bowed = (r2 - skew * r1) / (t4 - skew * t3 - flat * t2)
        // Next to others of its length it is one of many pieces of the same curve, and the angles tell more than the dots.
        const reach = (e: number) => Math.hypot(X[cuts[e + 1]] - X[cuts[e]], Y[cuts[e + 1]] - Y[cuts[e]])
        const own = reach(k)
        const least = Math.min(a ? reach((k + m - 1) % m) : Infinity, b ? reach((k + 1) % m) : Infinity) / own
        const same = Math.max(0, Math.min(1, (least - EVEN) / 0.4))
        const way = Math.sign(a + b)
        const even = (own * Math.abs(a + b)) / (a && b ? 48 : 24)
        const d = Math.min(0.5, even * same + Math.max(0, Math.min(even * 1.5, bowed * flat * way)) * (1 - same)) * way
        return { ...l, x: l.x + l.v * d, y: l.y - l.u * d }
      })
      shape()
      measure()
    }
    /** Corners that stand out are sharp if the dots lie closer to the two lines than to the curve that would round them off. */
    const judge = () => {
      let found = false
      corners.forEach((c, k) => {
        if (c.sharp || Math.abs(angle[k]) < TURN) return
        const [a, b] = [side(k - 1), side(k)]
        const [s, t] = reach(k)
        const [x0, y0, x1, y1] = [c.x - a.u * s, c.y - a.v * s, c.x + b.u * t, c.y + b.v * t]
        if (Math.hypot(x0 - 2 * c.x + x1, y0 - 2 * c.y + y1) / 4 < CORNER) return
        const e = c.at ? cuts.indexOf(c.at) : m
        const [p, r] = [best[e - 1], best[e % m]]
        let [two, one, mean, count, gap] = [0, 0, 0, 0, Infinity]
        const [cx, cy] = meet([p, r], c.x, c.y, 0.004)
        for (let i = -Math.ceil(long(e - 1) / 2); i < long(e % m) / 2; i++) {
          const o = (c.at + i + n) % n
          const [x, y] = [(X[o] + X[o + 1]) / 2, (Y[o] + Y[o + 1]) / 2]
          const l = i < 0 ? p : r
          two += ((y - l.y) * l.u - (x - l.x) * l.v) ** 2
          const flat = Y[o] === Y[o + 1]
          gap = Math.min(gap, Math.hypot(Math.max(0, Math.abs(cx - x) - (flat ? 0.5 : 0)), Math.max(0, Math.abs(cy - y) - (flat ? 0 : 0.5))))
          let [near, off] = [Infinity, 0]
          let [fx, fy] = [x0, y0]
          for (let g = 1; g <= 8; g++) {
            const w = g / 8
            const [u, v, z] = [(1 - w) * (1 - w), 2 * w * (1 - w), w * w]
            const [tx, ty] = [x0 * u + c.x * v + x1 * z, y0 * u + c.y * v + y1 * z]
            const [dx, dy] = [tx - fx, ty - fy]
            let h = ((x - fx) * dx + (y - fy) * dy) / (dx * dx + dy * dy || 1)
            // Beyond its ends the lines go on straight.
            h = Math.max(g === 1 ? -99 : 0, Math.min(g === 8 ? 99 : 1, h))
            const d = (fx + dx * h - x) ** 2 + (fy + dy * h - y) ** 2
            if (d < near) [near, off] = [d, Math.sign((y - fy) * dx - (x - fx) * dy) * Math.sqrt(d)]
            ;[fx, fy] = [tx, ty]
          }
          one += near
          mean += off
          count++
        }
        // The curve as a whole may lie a little further in or out.
        one -= (mean * mean) / count
        if (two + DOUBT < one && gap < GAP + Math.max(0, Math.abs(angle[k]) - 1) * 0.5) {
          hard[c.at] = 1
          found = true
        }
      })
      return found
    }
    if (q.closed && m < 3) {
      lines = best
      corners = bends.map(([at]) => ({ x: X[at], y: Y[at], at, sharp: !!hard[at] }))
    } else {
      lines = best
      shape()
      measure()
      for (const c of corners) if (c.sharp) hard[c.at % n] = 1
      bulge()
      for (let i = 0; i < 3 && judge(); i++) bulge()
    }
  }
  const m = corners.length
  measure()
  const span = corners.map((c, k): [number, number] => (c.sharp ? [0, 0] : reach(k)))
  /** The way in which a curve arrives at a sharp corner: it goes on bending until it is there. */
  const arrive = (k: number, from: -1 | 1): Line | null => {
    const e = from < 0 ? k - 1 : k
    const o = (k + from + m) % m
    if (!bow[o] || (!q.closed && (k + from < 0 || k + from >= m))) return null
    const l = side(e)
    if (span[o][from < 0 ? 1 : 0] < l.long * 0.499) return null
    const turn = Math.sign(angle[o])
    const d = (l.long / 4) * bow[o] * turn
    const c = corners[k]
    const t = bow[o] * -from
    // Away from the straight line towards the side to which it bends.
    return { x: c.x - l.v * d, y: c.y + l.u * d, u: l.u * Math.cos(t * turn) - l.v * Math.sin(t * turn), v: l.u * Math.sin(t * turn) + l.v * Math.cos(t * turn) }
  }
  const spots = corners.map((c, k) => {
    if (!c.sharp) return null
    const [a, b] = [arrive(k, -1), arrive(k, 1)]
    if (!q.closed && (k === 0 || k === m - 1)) {
      const l = k ? a : b
      if (l) lines[k ? lines.length - 1 : 0] = l
      return l ? onto(l, c.x, c.y) : null
    }
    if (!a && !b) return null
    const [e, f] = [side(k - 1), side(k)]
    const [x, y] = meet([a ?? { x: c.x, y: c.y, u: e.u, v: e.v }, b ?? { x: c.x, y: c.y, u: f.u, v: f.v }], c.x, c.y, 0.004)
    return Math.hypot(x - c.x, y - c.y) < 1.5 ? ([x, y] as const) : null
  })
  const curve: Curve = { x: [], y: [], at: [] }
  const lay = (x: number, y: number, at: number) => {
    curve.x.push(x)
    curve.y.push(y)
    curve.at.push(at + shift)
  }
  /** In short pieces from one point to another, bent towards a third. */
  const arc = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, at0: number, at1: number) => {
    const n = Math.min(14, Math.max(2, Math.ceil(Math.sqrt(Math.hypot(x0 - 2 * cx + x1, y0 - 2 * cy + y1) * 7))))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t]
      lay(x0 * a + cx * b + x1 * c, y0 * a + cy * b + y1 * c, at0 + (at1 - at0) * t)
    }
  }
  const ends = q.closed ? m : m - 1
  /** How many steps of the stair lie between a corner and the next one. */
  const steps = (k: number) => {
    const [a, b] = [corners[(k + m) % m].at, corners[(k + 1) % m].at]
    return k === m - 1 || k === -1 ? b + n - a : b - a
  }
  corners.forEach((c, k) => {
    if (c.sharp) lay(...(spots[k] ?? [c.x, c.y] as const), c.at)
    else {
      const [a, b] = [side(k - 1), side(k)]
      const [s, t] = span[k]
      arc(c.x - a.u * s, c.y - a.v * s, c.x, c.y, c.x + b.u * t, c.y + b.v * t, c.at - (steps(k - 1) * s) / a.long, c.at + (steps(k) * t) / b.long)
    }
    if (k >= ends) return
    // Between a sharp corner and a round one it keeps on bending.
    const o = (k + 1) % m
    const l = side(k)
    const at = c.at + steps(k) / 2
    const [mx, my] = [c.x + (l.u * l.long) / 2, c.y + (l.v * l.long) / 2]
    const [p, r] = [spots[k], spots[o]]
    if (c.sharp && p && bow[o] && arrive(k, 1)) {
      const d = Math.hypot(mx - p[0], my - p[1]) / 2
      arc(p[0], p[1], mx - l.u * d, my - l.v * d, mx, my, c.at, at)
    } else if (bow[k] && r && arrive(o, -1)) {
      const d = Math.hypot(r[0] - mx, r[1] - my) / 2
      arc(mx, my, mx + l.u * d, my + l.v * d, r[0], r[1], at, c.at + steps(k))
    }
  })
  if (q.closed) lay(curve.x[0], curve.y[0], curve.at[0] + n - shift)
  return { curve, lines }
}

/** Paint that runs to the right from wherever it is poured, until it is taken away again. */
class Paint {
  readonly w: number
  readonly h: number
  private readonly a: Float32Array
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.a = new Float32Array((w + 2) * h * 4)
  }
  /** Along a piece of a line the paint changes by this much of red, green, blue and cover. */
  pour(x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, c: number) {
    if (y0 === y1) return
    const { a, w, h } = this
    if (y0 > y1) {
      ;[x0, y0, x1, y1] = [x1, y1, x0, y0]
      r = -r
      g = -g
      b = -b
      c = -c
    }
    const lean = (x1 - x0) / (y1 - y0)
    const add = (o: number, k: number) => {
      a[o] += r * k
      a[o + 1] += g * k
      a[o + 2] += b * k
      a[o + 3] += c * k
    }
    let x = x0
    for (let y = Math.floor(y0); y < Math.min(h, Math.ceil(y1)); y++) {
      const dy = Math.min(y + 1, y1) - Math.max(y, y0)
      const next = x + lean * dy
      const [l, m] = x < next ? [x, next] : [next, x]
      const i = Math.floor(l)
      const j = Math.ceil(m)
      const o = (y * (w + 2) + i) * 4
      if (j <= i + 1) {
        const part = (l + m) / 2 - i
        add(o, dy * (1 - part))
        add(o + 4, dy * part)
      } else {
        // It leans so far that it passes several of them.
        const s = 1 / (m - l)
        const f = l - i
        const first = 0.5 * s * (1 - f) * (1 - f)
        const e = m - j + 1
        const last = 0.5 * s * e * e
        add(o, dy * first)
        if (j === i + 2) add(o + 4, dy * (1 - first - last))
        else {
          const second = s * (1.5 - f)
          add(o + 4, dy * (second - first))
          for (let k = i + 2; k < j - 1; k++) add(o + (k - i) * 4, dy * s)
          add(o + (j - 1 - i) * 4, dy * (1 - (second + (j - i - 3) * s) - last))
        }
        add(o + (j - i) * 4, dy * last)
      }
      x = next
    }
  }
  /** Red, green, blue and how much covers what is behind. `under` is the colour where there is nothing. */
  dry(under: (x: number, y: number) => number): Uint8ClampedArray<ArrayBuffer> {
    const { a, w, h } = this
    const out = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) {
      let [r, g, b, c] = [0, 0, 0, 0]
      let i = y * (w + 2) * 4
      let o = y * w * 4
      for (let x = 0; x < w; x++, i += 4, o += 4) {
        r += a[i]
        g += a[i + 1]
        b += a[i + 2]
        c += a[i + 3]
        if (c > 0.004) {
          out[o] = r / c
          out[o + 1] = g / c
          out[o + 2] = b / c
          out[o + 3] = c * 255
        } else {
          const q = under(x, y)
          out[o] = q >> 16
          out[o + 1] = (q >> 8) & 255
          out[o + 2] = q & 255
        }
      }
    }
    return out
  }
}

/** The drawing with clean lines, so many times as large. `near` is the colour of each dot, or of the closest one that has any. */
export function redraw(s: Shown, k: number, near: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const { w, h, pal } = s
  const { all, W } = stairs(s)
  const curves = all.map(smooth)
  // Where lines end on others: first which way they come.
  const ends = new Map<number, Line[]>()
  const come = (id: number, l: Line) => ends.set(id, [...(ends.get(id) ?? []), l])
  all.forEach((q, i) => {
    if (q.closed) return
    const { lines } = curves[i]
    come(q.from, lines[0])
    come(q.to, lines[lines.length - 1])
  })
  const place = new Map<number, [number, number]>()
  /** Where on each curve others end: before which of its points, and the corner. */
  const knots = all.map((q, i) => {
    const { curve: c } = curves[i]
    const n = q.left.length
    const out: { seg: number; t: number; at: number; id: number }[] = []
    if (!q.met.length) return out
    const met = q.met.map(([at, id]) => {
      while (q.closed && at < c.at[0]) at += n
      while (q.closed && at > c.at[c.at.length - 1]) at -= n
      return [at, id] as const
    }).sort((a, b) => a[0] - b[0])
    let k0 = 0
    for (const [at, id] of met) {
      const [x, y] = [id % W, Math.floor(id / W)]
      const who = ends.get(id) ?? []
      while (k0 < c.at.length - 2 && c.at[k0 + 1] < at - 3) k0++
      let [best, seg, t] = [Infinity, k0, 0]
      for (let j = k0; j < c.x.length - 1 && c.at[j] <= at + 3; j++) {
        const [ax, ay] = [c.x[j], c.y[j]]
        const [dx, dy] = [c.x[j + 1] - ax, c.y[j + 1] - ay]
        const long = dx * dx + dy * dy
        const near = long > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0
        let d = Math.hypot(ax + dx * near - x, ay + dy * near - y) + 0.6
        let f = near
        // Best is where the one that ends here really crosses it.
        for (const l of who) {
          const p = (ax - l.x) * -l.v + (ay - l.y) * l.u
          const r = dx * -l.v + dy * l.u
          const g = r ? -p / r : -1
          if (g < 0 || g > 1) continue
          const e = Math.hypot(ax + dx * g - x, ay + dy * g - y)
          if (e < d) [d, f] = [e, g]
        }
        if (d < best) [best, seg, t] = [d, j, f]
      }
      const last = out[out.length - 1]
      if (last && seg + t < last.seg + last.t) [seg, t] = [last.seg, last.t]
      out.push({ seg, t, at, id })
      place.set(id, [c.x[seg] + (c.x[seg + 1] - c.x[seg]) * t, c.y[seg] + (c.y[seg + 1] - c.y[seg]) * t])
    }
    return out
  })
  for (const [id, lines] of ends) if (!place.has(id)) {
    const [x, y] = [id % W, Math.floor(id / W)]
    const c = meet(lines, x, y, 0.05)
    place.set(id, Math.hypot(c[0] - x, c[1] - y) > 1.2 ? [x, y] : c)
  }

  const paint = new Paint(w * k, h * k)
  const tint = (c: number, e: number) => (c ? (e < 3 ? (pal[c - 1] >> (16 - e * 8)) & 255 : 1) : 0)
  all.forEach((q, i) => {
    const { curve: c } = curves[i]
    const n = q.left.length
    if (!q.closed) {
      const last = c.x.length - 1
      ;[c.x[0], c.y[0]] = place.get(q.from)!
      ;[c.x[last], c.y[last]] = place.get(q.to)!
    }
    let [x, y] = [c.x[0], c.y[0]]
    const cut = (v: number, m: number) => Math.max(0, Math.min(m, v)) * k
    const seam = knots[i]
    let next = 0
    // Between two such places the colours on both sides stay the same.
    let e = seam.length && q.closed ? (seam[0].at - 1 + n * 2) % n : 0
    let change = [0, 1, 2, 3].map((d) => tint(q.left[e], d) - tint(q.right[e], d))
    const go = (a: number, b: number) => {
      paint.pour(cut(x, w), cut(y, h), cut(a, w), cut(b, h), change[0], change[1], change[2], change[3])
      x = a
      y = b
    }
    for (let j = 0; j < c.x.length - 1; j++) {
      for (; next < seam.length && seam[next].seg === j; next++) {
        go(...place.get(seam[next].id)!)
        e = (seam[next].at + n) % n
        change = [0, 1, 2, 3].map((d) => tint(q.left[e], d) - tint(q.right[e], d))
      }
      go(c.x[j + 1], c.y[j + 1])
    }
  })
  return paint.dry((x, y) => pal[near[Math.floor(y / k) * w + Math.floor(x / k)] - 1] ?? 0)
}
