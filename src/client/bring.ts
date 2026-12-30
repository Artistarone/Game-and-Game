// Turns any picture into a drawing of few colours: a logo keeps its clean edges and its exact colours, a photograph
// becomes something that could have been painted.

import { COLOURS, lab, LEAST, LETTERS, SIDE, tidy, write, type Shown } from '../sim/ink.ts'

/** Plain dots, four numbers each, as they come out of a canvas. */
export interface Dots {
  w: number
  h: number
  data: Uint8ClampedArray
}
export interface Wish {
  /** What becomes of a plain ground: it stays, it goes as far as it can be reached from the edge, or it goes everywhere. */
  ground: 'keep' | 'edge' | 'all'
  /** Most colours. */
  colours: number
}
export interface Brought {
  shown: Shown
  data: string
  /** Whether there was a plain ground at all. */
  plain: boolean
}

// --------------------------------------------------------------------- from a file

const asUrl = (b: Blob) => new Promise<string>((yes, no) => {
  const r = new FileReader()
  r.onload = () => yes(String(r.result))
  r.onerror = no
  r.readAsDataURL(b)
})
const load = (url: string) => new Promise<HTMLImageElement>((yes, no) => {
  const i = new Image()
  i.onload = () => yes(i)
  i.onerror = no
  i.src = url
})
const BIG = 1024
/** Reads a picture file. `null`: it is none, or none that can be read here. */
export async function open(file: Blob): Promise<Dots | null> {
  try {
    let pic: ImageBitmap | HTMLImageElement
    if (file.type.includes('svg')) {
      // Shapes have no size of their own. Without one, some would come out as nothing.
      const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml')
      const e = doc.documentElement
      if (e.nodeName !== 'svg') return null
      const box = (e.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
      const size = (k: 'width' | 'height', i: number) => (/^[\d.]+(px)?$/.test(e.getAttribute(k) ?? '') ? parseFloat(e.getAttribute(k)!) : box[i] || 0)
      const [w, h] = [size('width', 2) || 512, size('height', 3) || 512]
      if (box.length !== 4) e.setAttribute('viewBox', `0 0 ${w} ${h}`)
      const k = BIG / Math.max(w, h)
      e.setAttribute('width', String(Math.max(1, Math.round(w * k))))
      e.setAttribute('height', String(Math.max(1, Math.round(h * k))))
      pic = await load(await asUrl(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' })))
    } else pic = await createImageBitmap(file).catch(async () => load(await asUrl(file)))
    const [w, h] = pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height]
    if (!w || !h) return null
    const k = Math.min(1, BIG / Math.max(w, h))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * k))
    c.height = Math.max(1, Math.round(h * k))
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(pic, 0, 0, c.width, c.height)
    return { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- its ground and its edges

/** How far apart two colours look, roughly, from 0 to 1. */
const apart = (d: Uint8ClampedArray, i: number, j: number) => {
  const [r, g, b] = [d[i] - d[j], d[i + 1] - d[j + 1], d[i + 2] - d[j + 2]]
  return Math.sqrt(r * r * 0.3 + g * g * 0.59 + b * b * 0.11) / 255
}
const NEAR = 0.045
/** Where a dot lies that has the colour of the plain ground, or -1 if there is none. */
function groundOf({ w, h, data }: Dots): number {
  const rim: number[] = []
  const every = Math.max(1, Math.floor((w + h) / 400))
  for (let x = 0; x < w; x += every) rim.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y += every) rim.push(y * w, y * w + w - 1)
  if (rim.some((i) => data[i * 4 + 3] < 128)) return -1
  // Whichever dot of the rim has the most others like it.
  let best = -1
  let most = 0
  for (let k = 0; k < rim.length; k += Math.max(1, Math.floor(rim.length / 24))) {
    const n = rim.filter((i) => apart(data, i * 4, rim[k] * 4) < NEAR).length
    if (n > most) {
      most = n
      best = rim[k]
    }
  }
  return most > rim.length * 0.82 ? best : -1
}
/** Which dots belong to the ground. */
function clear({ w, h, data }: Dots, at: number, all: boolean): Uint8Array {
  const out = new Uint8Array(w * h)
  const like = (i: number) => apart(data, i * 4, at * 4) < NEAR
  if (all) {
    for (let i = 0; i < out.length; i++) if (like(i)) out[i] = 1
    return out
  }
  const line: number[] = []
  const go = (i: number) => {
    if (out[i] || !like(i)) return
    out[i] = 1
    line.push(i)
  }
  for (let x = 0; x < w; x++) go(x), go((h - 1) * w + x)
  for (let y = 0; y < h; y++) go(y * w), go(y * w + w - 1)
  while (line.length) {
    const i = line.pop()!
    const x = i % w
    if (x > 0) go(i - 1)
    if (x < w - 1) go(i + 1)
    if (i >= w) go(i - w)
    if (i < w * (h - 1)) go(i + w)
  }
  return out
}
/** Cuts out a part and makes it larger or smaller, every dot in proportion. */
function scale(s: Dots, x0: number, y0: number, w: number, h: number, W: number, H: number): Dots {
  const out = new Uint8ClampedArray(W * H * 4)
  const [kx, ky] = [w / W, h / H]
  const cut = (i: number, k: number, from: number, end: number): [number, number][] => {
    if (k < 1) {
      // Between two dots.
      const p = Math.max(0, (i + 0.5) * k - 0.5)
      const a = Math.min(end - 1, Math.floor(p))
      return [[from + a, 1 - (p - a)], [from + Math.min(end - 1, a + 1), p - a]]
    }
    const [a, b] = [i * k, (i + 1) * k]
    const list: [number, number][] = []
    for (let q = Math.floor(a); q < Math.min(end, Math.ceil(b - 1e-6)); q++) list.push([from + q, Math.min(b, q + 1) - Math.max(a, q)])
    return list
  }
  const cols = Array.from({ length: W }, (_, i) => cut(i, kx, x0, w))
  for (let j = 0; j < H; j++) {
    const rows = cut(j, ky, y0, h)
    for (let i = 0; i < W; i++) {
      let [r, g, b, a, n] = [0, 0, 0, 0, 0]
      for (const [y, v] of rows) for (const [x, u] of cols[i]) {
        const o = (y * s.w + x) * 4
        const k = u * v
        const q = k * s.data[o + 3]
        r += s.data[o] * q
        g += s.data[o + 1] * q
        b += s.data[o + 2] * q
        a += q
        n += k
      }
      const o = (j * W + i) * 4
      if (a > 0) {
        out[o] = r / a
        out[o + 1] = g / a
        out[o + 2] = b / a
        out[o + 3] = a / n
      }
    }
  }
  return { w: W, h: H, data: out }
}

// ----------------------------------------------------------------------- its colours

interface Heap {
  L: number
  a: number
  b: number
  n: number
  c: number
}
const gap = (p: { L: number; a: number; b: number }, q: { L: number; a: number; b: number }) => (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2
/** The few colours that say most about a heap of them. */
function choose(heaps: Heap[], most: number, crisp: boolean): Heap[] {
  const all = heaps.reduce((s, q) => s + q.n, 0)
  const far = heaps.map(() => Infinity)
  const picked: Heap[] = []
  let next = heaps.reduce((a, b) => (b.n > a.n ? b : a))
  while (picked.length < most) {
    const p = { ...next }
    picked.push(p)
    let best = 0
    let gain = 0
    heaps.forEach((q, i) => {
      far[i] = Math.min(far[i], gap(p, q))
      const g = far[i] * (q.n / all) ** (crisp ? 0.3 : 0.55)
      // Of what is almost the same as something else there has to be enough. Otherwise it is only an edge.
      if (g > gain && (!crisp || q.n > all / (far[i] < 0.05 ** 2 ? 400 : 9000))) {
        gain = g
        best = i
      }
    })
    if (!gain || far[best] < (crisp ? 0.02 : 0.016) ** 2) break
    next = heaps[best]
  }
  // Each colour moves into the middle of those it stands for.
  for (let round = 0; round < 9; round++) {
    const sums = picked.map(() => ({ L: 0, a: 0, b: 0, n: 0, top: null as Heap | null }))
    for (const q of heaps) {
      let k = 0
      for (let i = 1; i < picked.length; i++) if (gap(q, picked[i]) < gap(q, picked[k])) k = i
      const s = sums[k]
      s.L += q.L * q.n
      s.a += q.a * q.n
      s.b += q.b * q.n
      s.n += q.n
      if (!s.top || q.n > s.top.n) s.top = q
    }
    sums.forEach((s, i) => {
      if (!s.n) return
      // Where one colour is clearly meant, it is taken as it is.
      const own = s.top!.n > s.n * 0.4 ? s.top! : { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n, c: -1 }
      picked[i] = { ...own, n: s.n }
    })
  }
  return picked.filter((q) => q.n > 0)
}
const lin = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))
/** Back from how it looks to 0xrrggbb. */
function rgbOf({ L, a, b }: { L: number; a: number; b: number }): number {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return (lin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) << 16) | (lin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) << 8) | lin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
}

/** Each dot takes the colour that most of those around it have. */
function calm(px: Uint8Array, w: number, h: number, alone: boolean): Uint8Array {
  const out = px.slice()
  const n = new Uint8Array(COLOURS + 1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    const list: number[] = []
    for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
      const c = px[b * w + a]
      if (!n[c]++) list.push(c)
    }
    n[px[i]]++
    let best = px[i]
    if (!alone || n[px[i]] === 2) for (const c of list) if (n[c] > n[best]) best = c
    out[i] = best
    for (const c of list) n[c] = 0
  }
  return out
}

/** How often each dot is looked at, across and down. */
const FINE = 3
function draw(src: Dots, side: number, most: number, soft: number): Shown {
  const k = Math.min(1, side / Math.max(src.w, src.h))
  const [w, h] = [src.w, src.h].map((v) => Math.min(SIDE, Math.max(LEAST, Math.round(v * k))))
  // Small ones are taken dot for dot, or they would lose their corners.
  const f = Math.max(src.w, src.h) <= 96 ? 1 : FINE
  const { data } = scale(src, 0, 0, src.w, src.h, w * f, h * f)
  const W = w * f
  const n = W * h * f
  // Dots with others like them on two sides belong to a surface, the rest only lie between two of them.
  const firm = new Uint8Array(n)
  let [sure, bare] = [0, 0]
  const like = (i: number, j: number) => data[j * 4 + 3] > 127 && apart(data, i * 4, j * 4) < 0.02
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < 128) {
      bare++
      continue
    }
    const x = i % W
    if (((x > 0 && like(i, i - 1)) || (x < W - 1 && like(i, i + 1))) && ((i >= W && like(i, i - W)) || (i < n - W && like(i, i + W)))) {
      firm[i] = 1
      sure++
    }
  }
  // Nothing at all is as calm as any surface: thin lines on it are drawn, not photographed.
  const crisp = sure + bare > n * 0.72
  const bins = new Map<number, [n: number, r: number, g: number, b: number]>()
  const key = (o: number) => ((data[o] >> 3) << 10) | ((data[o + 1] >> 3) << 5) | (data[o + 2] >> 3)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    if (data[o + 3] < 128) continue
    const u = firm[i] ? 1 : crisp ? 0.02 : 0.7
    const q = bins.get(key(o))
    if (q) {
      q[0] += u
      q[1] += data[o] * u
      q[2] += data[o + 1] * u
      q[3] += data[o + 2] * u
    } else bins.set(key(o), [u, data[o] * u, data[o + 1] * u, data[o + 2] * u])
  }
  const heaps = [...bins].map(([b, [m, r, g, bl]]): Heap & { bin: number } => {
    const c = (Math.round(r / m) << 16) | (Math.round(g / m) << 8) | Math.round(bl / m)
    const [L, a, bb] = lab(c)
    return { L, a, b: bb, n: m, c, bin: b }
  })
  if (!heaps.length) return { w, h, pal: [0], px: new Uint8Array(w * h) }
  const picked = choose(heaps, Math.min(most, COLOURS), crisp)
  const label = new Uint8Array(32768)
  for (const q of heaps) {
    let k = 0
    for (let i = 1; i < picked.length; i++) if (gap(q, picked[i]) < gap(q, picked[k])) k = i
    label[q.bin] = k + 1
  }
  // Whatever is drawn on a ground counts for more than the ground, so that thin lines are not lost.
  const rim = [...Array(w * f).keys()].map((x) => (data[x * 4 + 3] < 128 ? 0 : label[key(x * 4)]))
  const ground = crisp ? ([...new Set(rim)].find((c) => rim.filter((q) => q === c).length > rim.length * 0.8) ?? -1) : -1
  let px: Uint8Array = new Uint8Array(w * h)
  const votes = new Float32Array(COLOURS + 1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    votes.fill(0)
    let best = 0
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) {
      const i = (y * f + b) * W + x * f + a
      const c = data[i * 4 + 3] < 128 ? 0 : label[key(i * 4)]
      votes[c] += c === ground ? 0.62 : c && !firm[i] ? 0.3 : 1
      if (votes[c] > votes[best]) best = c
    }
    px[y * w + x] = best
  }
  if (f > 1) for (let i = 0; i < (crisp ? 1 : soft + 1); i++) px = calm(px, w, h, crisp && !soft)
  return tidy({ w, h, pal: picked.map((q) => (q.c >= 0 ? q.c : rgbOf(q))), px })
}

/** Turns a picture into a drawing that can be taken along. */
export function bring(src: Dots, wish: Wish): Brought | null {
  const at = groundOf(src)
  const s: Dots = { w: src.w, h: src.h, data: src.data.slice() }
  if (at >= 0 && wish.ground !== 'keep') {
    const off = clear(src, at, wish.ground === 'all')
    for (let i = 0; i < off.length; i++) if (off[i]) s.data[i * 4 + 3] = 0
  }
  // Empty margins are cut off.
  let [x0, y0, x1, y1] = [s.w, s.h, -1, -1]
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.data[(y * s.w + x) * 4 + 3] > 127) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  if (x1 < x0) return null
  const cut = x1 - x0 + 1 === s.w && y1 - y0 + 1 === s.h ? s : scale(s, x0, y0, x1 - x0 + 1, y1 - y0 + 1, x1 - x0 + 1, y1 - y0 + 1)
  // Whatever does not fit into so few letters loses its smallest things first, then colours, then size.
  for (const [side, colours, soft] of [[256, 31, 0], [256, 31, 1], [256, 24, 2], [224, 20, 2], [192, 16, 2], [160, 12, 3], [128, 8, 3], [96, 6, 3], [64, 4, 3]]) {
    const shown = draw(cut, side, Math.min(colours, wish.colours), soft)
    const data = write(shown)
    if (data.length <= LETTERS) return { shown, data, plain: at >= 0 }
  }
  return null
}
