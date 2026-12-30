// A picture in few letters: up to 256 dots a side, 31 colours and what one can see through, packed so tightly
// that it fits on a few of the small cards over which people see each other. Whatever comes in from elsewhere
// is read without harm: in the worst case it is an ugly picture.

import { clamp } from './rng.ts'

/** The longest and the shortest side, in dots. */
export const SIDE = 256
export const LEAST = 16
/** Colours besides nothing at all. */
export const COLOURS = 31
/** Letters one picture may take. */
export const LETTERS = 12_000

export interface Shown {
  w: number
  h: number
  /** 0xrrggbb. What `px` calls 1 is the first of these. 0 is where one can see through. */
  pal: number[]
  px: Uint8Array
}

// ---------------------------------------------------------------- likely and unlikely

const EDGE = 2 ** 24
/** How quickly an opinion changes, the more has been seen. */
const HEED = [1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5]
/** How likely a no is in each of many situations. */
class Odds {
  private readonly p: Uint16Array
  private readonly n: Uint8Array
  constructor(size: number) {
    this.p = new Uint16Array(size).fill(32768)
    this.n = new Uint8Array(size)
  }
  no = (i: number) => this.p[i] >>> 4
  learn(i: number, yes: number) {
    const k = HEED[this.n[i]]
    if (this.n[i] < HEED.length - 1) this.n[i]++
    this.p[i] += yes ? -(this.p[i] >> k) : (65535 - this.p[i]) >> k
  }
}
/** Answers a question in a certain situation. The one who writes knows the answer and notes it down, the one who reads finds it. */
interface Pen {
  bit(o: Odds, i: number, yes: number): number
}
class Writer implements Pen {
  private low = 0
  private range = 0xffffffff
  private held = 0
  private wait = 1
  private readonly out: number[] = []
  bit(o: Odds, i: number, yes: number): number {
    const mid = (this.range >>> 12) * o.no(i)
    if (yes) {
      this.low += mid
      this.range -= mid
    } else this.range = mid
    o.learn(i, yes)
    while (this.range < EDGE) {
      this.range *= 256
      this.shift()
    }
    return yes
  }
  private shift() {
    if (this.low < 0xff000000 || this.low >= 2 ** 32) {
      const carry = this.low >= 2 ** 32 ? 1 : 0
      for (; this.wait; this.wait--) {
        this.out.push((this.held + carry) & 255)
        this.held = 255
      }
      this.held = Math.floor(this.low / EDGE) & 255
    }
    this.wait++
    this.low = (this.low % EDGE) * 256
  }
  end(): number[] {
    for (let i = 0; i < 5; i++) this.shift()
    // The first is always nothing, and what is missing at the end is read as nothing.
    const b = this.out.slice(1)
    while (b.length && !b[b.length - 1]) b.pop()
    return b
  }
}
class Reader implements Pen {
  private range = 0xffffffff
  private code = 0
  private readonly b: Uint8Array
  private at: number
  constructor(b: Uint8Array, at: number) {
    this.b = b
    this.at = at
    for (let i = 0; i < 4; i++) this.code = this.code * 256 + (b[this.at++] ?? 0)
    this.code = Math.min(this.code, this.range - 1)
  }
  bit(o: Odds, i: number): number {
    const mid = (this.range >>> 12) * o.no(i)
    const yes = this.code < mid ? 0 : 1
    if (yes) {
      this.code -= mid
      this.range -= mid
    } else this.range = mid
    o.learn(i, yes)
    while (this.range < EDGE) {
      this.range *= 256
      this.code = this.code * 256 + (this.b[this.at++] ?? 0)
    }
    return yes
  }
}
/**
 * Goes over all dots, row by row. Most are like the one beside or above them, so that is asked first.
 * `near`: other colours are guessed at by the one on the left, which helps with pictures of many shades.
 */
function dots(pen: Pen, px: Uint8Array, w: number, h: number, n: number, near: boolean) {
  const like = new Odds(256)
  const other = new Odds(64 * 64)
  const deep = 32 - Math.clz32(n)
  for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++, at++) {
    const v = px[at]
    const W = x ? px[at - 1] : y ? px[at - w] : 0
    const N = y ? px[at - w] : W
    const NW = x && y ? px[at - w - 1] : N
    const NE = y && x < w - 1 ? px[at - w + 1] : N
    const k = (W === N ? 1 : 0) | (W === NW ? 2 : 0) | (N === NW ? 4 : 0) | (N === NE ? 8 : 0) | (W === (x > 1 ? px[at - 2] : W) ? 16 : 0) | (N === (y > 1 ? px[at - 2 * w] : N) ? 32 : 0)
    let to = -1
    if (!pen.bit(like, k, v === W ? 0 : 1)) to = W
    else if (N !== W && !pen.bit(like, 64 | k, v === N ? 0 : 1)) to = N
    else if (NE !== N && NE !== W && !pen.bit(like, 128 | k, v === NE ? 0 : 1)) to = NE
    else if (NW !== N && NW !== W && NW !== NE && !pen.bit(like, 192 | k, v === NW ? 0 : 1)) to = NW
    else {
      let t = 1
      for (let b = deep - 1; b >= 0; b--) t = t * 2 + pen.bit(other, (near ? W * 64 : 0) + t, (v >> b) & 1)
      to = Math.min(n, t - (1 << deep))
    }
    px[at] = to
  }
}

// ------------------------------------------------------------------------- letters

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const AT = new Uint8Array(128)
for (let i = 0; i < 64; i++) AT[ABC.charCodeAt(i)] = i
function letters(b: number[]): string {
  let s = ''
  for (let i = 0; i < b.length; i += 3) {
    const v = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0)
    s += ABC[v >> 18] + ABC[(v >> 12) & 63] + (i + 1 < b.length ? ABC[(v >> 6) & 63] : '') + (i + 2 < b.length ? ABC[v & 63] : '')
  }
  return s
}
function numbers(s: string): Uint8Array {
  const b = new Uint8Array(Math.floor((s.length * 3) / 4))
  for (let i = 0, k = 0; i < s.length; i += 4) {
    const v = (AT[s.charCodeAt(i) & 127] << 18) | (AT[s.charCodeAt(i + 1) & 127] << 12) | (AT[s.charCodeAt(i + 2) & 127] << 6) | AT[s.charCodeAt(i + 3) & 127]
    for (const q of [v >> 16, v >> 8, v]) if (k < b.length) b[k++] = q & 255
  }
  return b
}
const FORM = 1

/** The same picture without the colours nobody sees, from dark to light: so it is always written the same way. */
export function tidy(s: Shown): Shown {
  const n = new Uint32Array(256)
  for (const v of s.px) n[v]++
  const pal = [...new Set(s.pal.filter((_, i) => n[i + 1]))].sort((a, b) => bright(a) - bright(b) || a - b)
  const to = Uint8Array.from({ length: 256 }, (_, i) => (i && i <= s.pal.length ? pal.indexOf(s.pal[i - 1]) + 1 : 0))
  return { w: s.w, h: s.h, pal, px: s.px.map((v) => to[v]) }
}
const bright = (c: number) => (c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
/** Writes a picture down. It is worth having it tidied up before. */
export function write(s: Shown): string {
  let best = ''
  for (const near of [false, true]) {
    const pen = new Writer()
    dots(pen, s.px.slice(), s.w, s.h, s.pal.length, near)
    const t = letters([(FORM << 1) | Number(near), s.w - 1, s.h - 1, s.pal.length, ...s.pal.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]), ...pen.end()])
    if (!best || t.length < best.length) best = t
  }
  return best
}
/** Reads what somebody has written down. `null`: that is no picture. */
export function read(data: string): Shown | null {
  if (typeof data !== 'string' || data.length < 8 || data.length > LETTERS || !/^[\w-]+$/.test(data)) return null
  const b = numbers(data)
  const [w, h, n] = [b[1] + 1, b[2] + 1, b[3]]
  if (b[0] >> 1 !== FORM || w < LEAST || h < LEAST || n < 1 || n > COLOURS || b.length < 4 + n * 3) return null
  const px = new Uint8Array(w * h)
  dots(new Reader(b, 4 + n * 3), px, w, h, n, !!(b[0] & 1))
  return { w, h, pal: Array.from({ length: n }, (_, i) => (b[4 + i * 3] << 16) | (b[5 + i * 3] << 8) | b[6 + i * 3]), px }
}
/** A word that stands for this picture and no other. */
export function idOf(data: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < data.length; i++) {
    const c = data.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `p${((b >>> 0) * 2 ** 21 + ((a >>> 0) & 0x1fffff)).toString(36)}`
}

// ------------------------------------------------------------------ what one sees in it

export type Hue = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'brown' | 'black' | 'white' | 'gray'
export const HUES: Record<Hue, string> = {
  red: '붉은색', orange: '주황색', yellow: '노란색', green: '초록색', blue: '푸른색', purple: '보라색', pink: '분홍색', brown: '갈색', black: '검은색', white: '흰색', gray: '잿빛',
}
/** What a picture is like, as far as that can be measured. All from 0 to 1, warmth from -1 to 1. */
export interface Mood {
  /** How much of it is painted at all. */
  full: number
  light: number
  warm: number
  vivid: number
  /** How much goes on in it. */
  busy: number
  /** Whether both halves are alike. */
  even: number
  /** What it is mostly painted in, the most first. */
  hues: [Hue, number][]
}
/** Lightness, and how far from grey in which direction, as the eye takes it. */
export function lab(c: number): [L: number, a: number, b: number] {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = [lin(c >> 16), lin((c >> 8) & 255), lin(c & 255)]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
/** What one would call a colour. */
export function hueOf(c: number): Hue {
  const [L, a, b] = lab(c)
  const C = Math.hypot(a, b)
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  if (C < 0.04 || (L < 0.28 && C < 0.09)) return L > 0.86 ? 'white' : L < 0.36 ? 'black' : 'gray'
  if (h < 30 || h >= 340) return L > (h < 14 || h >= 340 ? 0.6 : 0.7) ? 'pink' : 'red'
  if (h < 48) return L > 0.76 && C < 0.12 ? 'pink' : L < 0.45 && C < 0.13 ? 'brown' : 'red'
  if (h < 80) return L < 0.62 && C < 0.15 ? 'brown' : L > 0.86 && C < 0.08 ? 'white' : 'orange'
  if (h < 112) return L < 0.55 ? 'brown' : L > 0.93 && C < 0.06 ? 'white' : 'yellow'
  if (h < 182) return 'green'
  if (h < 286) return 'blue'
  return h > 320 && L > 0.68 ? 'pink' : 'purple'
}
export function moodOf(s: Shown): Mood {
  const n = new Uint32Array(s.pal.length + 1)
  let turns = 0
  let pairs = 0
  let same = 0
  let half = 0
  for (let y = 0, at = 0; y < s.h; y++) for (let x = 0; x < s.w; x++, at++) {
    const v = s.px[at]
    n[v]++
    for (const [on, k] of [[x < s.w - 1, 1], [y < s.h - 1, s.w]] as const) {
      if (!on || (!v && !s.px[at + k])) continue
      pairs++
      if (v !== s.px[at + k]) turns++
    }
    const o = s.px[at + s.w - 1 - 2 * x]
    if (x < s.w / 2 && (v || o)) {
      half++
      if (v === o) same++
    }
  }
  const all = Math.max(1, s.px.length - n[0])
  const mood: Mood = { full: all / s.px.length, light: 0, warm: 0, vivid: 0, busy: clamp(turns / Math.max(1, pairs) / 0.3), even: same / Math.max(1, half), hues: [] }
  const hues = new Map<Hue, number>()
  let weight = 1e-6
  s.pal.forEach((c, i) => {
    const part = n[i + 1] / all
    if (!part) return
    const [L, a, b] = lab(c)
    const C = Math.hypot(a, b)
    mood.light += L * part
    mood.vivid += clamp(C / 0.2) * part
    // Between orange and yellow is the warmest, between green and blue the coldest.
    mood.warm += Math.cos(Math.atan2(b, a) - 1) * C * part
    weight += C * part
    hues.set(hueOf(c), (hues.get(hueOf(c)) ?? 0) + part)
  })
  mood.warm = (mood.warm / weight) * clamp(mood.vivid * 3)
  const short = (v: number) => Math.round(v * 1000) / 1000
  for (const k of ['full', 'light', 'warm', 'vivid', 'busy', 'even'] as const) mood[k] = short(mood[k])
  mood.hues = [...hues].sort((a, b) => b[1] - a[1]).map(([h, v]) => [h, short(v)])
  return mood
}
