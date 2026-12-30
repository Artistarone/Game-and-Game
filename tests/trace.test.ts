// How drawings are made larger, and how pictures from outside become drawings.

import test from 'node:test'
import assert from 'node:assert/strict'
import { bring } from '../src/client/bring.ts'
import { enlarge } from '../src/client/pictures.ts'
import type { Shown } from '../src/sim/ink.ts'

const RED = 0xd23b2f
const BLUE = 0x2f5fc0
const shape = (w: number, h: number, pal: number[], f: (x: number, y: number) => number): Shown =>
  ({ w, h, pal, px: Uint8Array.from({ length: w * h }, (_, i) => f((i % w) + 0.5, Math.floor(i / w) + 0.5)) })
const K = 4
/** The four numbers of a fine dot. */
const at = (d: ReturnType<typeof enlarge>, x: number, y: number) => [...d.data.subarray((y * d.w + x) * 4, (y * d.w + x) * 4 + 4)]
const colour = (c: number) => [c >> 16, (c >> 8) & 255, c & 255, 255]
/** How far out a round shape reaches in one direction, in dots of the drawing. */
const reach = (d: ReturnType<typeof enlarge>, cx: number, cy: number, a: number) => {
  let sum = 0
  // Along the way every step counts as much as it is covered.
  for (let r = 0; r < 60; r += 0.05) {
    const [x, y] = [Math.floor((cx + Math.cos(a) * r) * K), Math.floor((cy + Math.sin(a) * r) * K)]
    if (x >= 0 && y >= 0 && x < d.w && y < d.h) sum += (at(d, x, y)[3] / 255) * 0.05
  }
  return sum
}

test('a circle of dots becomes a circle', () => {
  for (const r of [12, 25, 48]) {
    const [cx, cy] = [64.3, 63.8]
    const disc = shape(128, 128, [RED], (x, y) => (Math.hypot(x - cx, y - cy) < r ? 1 : 0))
    const fine = enlarge(disc, K)
    assert.deepEqual([fine.w, fine.h], [128 * K, 128 * K])
    const off = Array.from({ length: 360 }, (_, i) => Math.abs(reach(fine, cx, cy, (i * Math.PI) / 180) - r))
    const mean = off.reduce((a, b) => a + b, 0) / off.length
    assert.ok(mean < 0.13, `a circle of ${r} is off by ${mean.toFixed(3)} on average`)
    assert.ok(Math.max(...off) < 0.65, `a circle of ${r} is off by ${Math.max(...off).toFixed(2)} at worst`)
    assert.deepEqual(at(fine, 64 * K, 64 * K), colour(RED))
    assert.equal(at(fine, 2, 2)[3], 0)
  }
})

test('corners stay corners and straight edges stay where they are', () => {
  const box = enlarge(shape(40, 40, [RED, BLUE], (x, y) => (x > 10 && x < 30 && y > 12 && y < 20 ? 2 : 1)), K)
  for (let y = 0; y < 40 * K; y++) for (let x = 0; x < 40 * K; x++) {
    const inside = x >= 10 * K && x < 30 * K && y >= 12 * K && y < 20 * K
    assert.deepEqual(at(box, x, y), colour(inside ? BLUE : RED), `${x}, ${y}`)
  }
  // A triangle on its base: its point is where its two sides meet.
  const tip = shape(100, 100, [BLUE], (x, y) => (y > 10 && y < 90 && Math.abs(x - 50) < (y - 10) * 0.45 ? 1 : 0))
  const fine = enlarge(tip, K)
  assert.ok(at(fine, 50 * K, 13 * K)[3] > 200, 'the point is there')
  assert.equal(at(fine, 50 * K, Math.round(8.5 * K))[3], 0, 'and goes no further')
  for (const y of [30, 50, 70]) for (const side of [-1, 1]) {
    const edge = 50 + side * (y - 10) * 0.45
    assert.ok(at(fine, Math.round((edge - side * 0.6) * K), y * K)[3] > 240 && at(fine, Math.round((edge + side * 0.6) * K), y * K)[3] < 15, `its side at ${y}`)
  }
})

test('nothing gapes between two colours', () => {
  const wave = enlarge(shape(96, 64, [RED, BLUE], (x, y) => (y < 32 + Math.sin(x / 7) * 9 ? 1 : 2)), K)
  const [a, b] = [colour(RED), colour(BLUE)]
  for (let i = 0; i < wave.w * wave.h; i++) {
    const [r, g, bl, cover] = wave.data.subarray(i * 4, i * 4 + 4)
    assert.equal(cover, 255)
    const t = (r - a[0]) / (b[0] - a[0])
    assert.ok(Math.abs(a[1] + (b[1] - a[1]) * t - g) < 4 && Math.abs(a[2] + (b[2] - a[2]) * t - bl) < 4, 'only the two and what lies between them')
  }
})

test('any scribble can be made larger', () => {
  let seed = 5
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  for (let k = 0; k < 40; k++) {
    const [w, h, n] = [8 + Math.floor(rnd() * 40), 8 + Math.floor(rnd() * 40), 1 + Math.floor(rnd() * 5)]
    const pal = Array.from({ length: n }, () => Math.floor(rnd() * 0xffffff))
    const calm = 1 + Math.floor(rnd() * 4)
    const px = Array.from({ length: w * h }, () => Math.floor(rnd() * (n + 1)))
    const s = shape(w, h, pal, (x, y) => px[Math.floor(y / calm) * w + Math.floor(x / calm)])
    const fine = enlarge(s, 2)
    assert.equal(fine.data.length, w * h * 16)
    // A dot in the middle of others like it keeps its colour.
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const c = s.px[y * w + x]
      let same = true
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) same &&= s.px[(y + b) * w + x + a] === c
      if (same) assert.deepEqual(at(fine, x * 2, y * 2).slice(c ? 0 : 3), c ? colour(pal[c - 1]) : [0])
    }
  }
})

/** How many separate things there are in a drawing, apart from its ground. */
const things = (s: Shown, ground: number) => {
  const seen = new Uint8Array(s.px.length)
  let n = 0
  s.px.forEach((c, i) => {
    if (c === ground || seen[i]) return
    n++
    const line = [i]
    seen[i] = 1
    while (line.length) {
      const o = line.pop()!
      for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
        const [x, y] = [(o % s.w) + a, Math.floor(o / s.w) + b]
        const q = y * s.w + x
        if (x < 0 || y < 0 || x >= s.w || y >= s.h || s.px[q] === ground || seen[q]) continue
        seen[q] = 1
        line.push(q)
      }
    }
  })
  return n
}

test('the fine lines of a logo stay in one piece', () => {
  // Three rings of a line that is thinner than a dot will be, black on white, with soft edges.
  const W = 1000
  for (const thick of [2.2, 3, 4]) {
    const data = new Uint8ClampedArray(W * W * 4).fill(255)
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const r = Math.hypot(x - 500.3, y - 499.6)
      const cover = Math.max(...[180, 300, 430].map((q) => Math.min(1, Math.max(0, thick / 2 - Math.abs(r - q) + 0.5))))
      data.fill(255 * (1 - cover), (y * W + x) * 4, (y * W + x) * 4 + 3)
    }
    const kept = bring({ w: W, h: W, data }, { ground: 'keep', colours: 31 })!
    assert.equal(things(kept.shown, kept.shown.px[0]), 3, `lines of ${thick}`)
    const bare = bring({ w: W, h: W, data }, { ground: 'all', colours: 31 })!
    assert.equal(things(bare.shown, 0), 3, `lines of ${thick} without their ground`)
  }
})

test('a logo keeps its own colours and gets no others', () => {
  const [TEAL, NAVY, WHITE] = [0x0b7a75, 0x19323c, 0xffffff]
  // A disc with a triangle left open in it, and a few letters made of bars. Each dot is an average over the fine shape.
  const fine = (x: number, y: number) => {
    if (y > 0.76 && y < 0.92) {
      const k = Math.floor((x - 0.14) / 0.12)
      const u = (x - 0.14) / 0.12 - k
      if (x > 0.14 && k < 6 && (u < 0.24 || (u < 0.72 && Math.abs(y - 0.77 - 0.065 * (k % 3)) < 0.02))) return NAVY
    }
    const d = Math.hypot(x - 0.5, y - 0.4)
    return d < 0.32 && !(y > 0.18 && y < 0.6 && Math.abs(x - 0.5) < (y - 0.18) * 0.42) ? TEAL : WHITE
  }
  for (const size of [180, 256, 420, 900]) {
    const data = new Uint8ClampedArray(size * size * 4)
    const N = 6
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0]
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
        const c = fine((x + (a + 0.5) / N) / size, (y + (b + 0.5) / N) / size)
        ;[16, 8, 0].forEach((s, k) => (sum[k] += (c >> s) & 255))
      }
      data.set([...sum.map((v) => v / N / N), 255], (y * size + x) * 4)
    }
    for (const ground of ['keep', 'edge', 'all'] as const) {
      const { pal } = bring({ w: size, h: size, data }, { ground, colours: 31 })!.shown
      const want = ground === 'all' ? [NAVY, TEAL] : [NAVY, TEAL, WHITE]
      assert.deepEqual([...pal].sort((a, b) => a - b), want.sort((a, b) => a - b), `${size} dots, ground: ${ground}: ${pal.map((c) => c.toString(16))}`)
    }
  }
})
