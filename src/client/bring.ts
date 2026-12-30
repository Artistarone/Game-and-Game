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
/** Whether there is a plain ground that could be taken away. */
export const grounded = (d: Dots) => groundOf(d) >= 0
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
/** Four dots that are alike and form a square belong to a surface, the rest only lie between two of them. */
function surfaces({ w, h, data }: Dots): Uint8Array {
  const out = new Uint8Array(w * h)
  const like = (i: number, j: number) => data[j * 4 + 3] > 127 && apart(data, i * 4, j * 4) < 0.02
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x
    if (data[i * 4 + 3] > 127 && like(i, i + 1) && like(i, i + w) && like(i, i + w + 1)) out[i] = out[i + 1] = out[i + w] = out[i + w + 1] = 1
  }
  return out
}
/** Where something stands on a ground that is gone, its soft edge was half ground. It becomes half as dense instead. */
function peel(from: Dots, to: Dots, base: number) {
  const { w, h, data } = from
  const ground = [(base >> 16) & 255, (base >> 8) & 255, base & 255]
  const off = (i: number) => (data[i * 4] - ground[0]) ** 2 + (data[i * 4 + 1] - ground[1]) ** 2 + (data[i * 4 + 2] - ground[2]) ** 2
  const firm = surfaces(to)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (to.data[i * 4 + 3] < 128) continue
    let edge = false
    let top = i
    for (let b = Math.max(0, y - 3); b <= Math.min(h - 1, y + 3); b++) for (let a = Math.max(0, x - 3); a <= Math.min(w - 1, x + 3); a++) {
      const o = b * w + a
      if (to.data[o * 4 + 3] === 0) edge = true
      // The colour of a surface, if there is one. A fine line is as strong as it is anywhere.
      else if (firm[o] > firm[top] || (firm[o] === firm[top] && off(o) > off(top))) top = o
    }
    if (firm[i] || !edge || top === i) continue
    const [way, own] = [top, i].map((o) => ground.map((v, k) => data[o * 4 + k] - v))
    const t = (own[0] * way[0] + own[1] * way[1] + own[2] * way[2]) / (off(top) || 1)
    if (Math.hypot(...own.map((v, k) => v - way[k] * t)) > 20) continue
    for (let k = 0; k < 3; k++) to.data[i * 4 + k] = data[top * 4 + k]
    to.data[i * 4 + 3] = Math.max(1, Math.min(1, t) * 255)
  }
}
/** Cuts out a part and makes it larger or smaller, every dot in proportion. */
function scale(s: Dots, x0: number, y0: number, w: number, h: number, W: number, H: number): Dots {
  const out = new Uint8ClampedArray(W * H * 4)
  const [kx, ky] = [w / W, h / H]
  const cut = (i: number, k: number, from: number, end: number): [number, number][] => {
    // Larger than it is, it stays as it is: colours between two others would only look like more colours.
    if (k < 1) return [[from + Math.min(end - 1, Math.floor((i + 0.5) * k)), 1]]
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
  /** Whether there is a surface of this colour anywhere. */
  firm?: boolean
}
const gap = (p: { L: number; a: number; b: number }, q: { L: number; a: number; b: number }) => (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2
/** Whether a colour is only the soft edge between two others. */
const between = (c: number, some: number[]) => some.some((p, i) => some.some((q, j) => {
  if (j <= i) return false
  const [way, own] = [q, c].map((v) => [16, 8, 0].map((s) => ((v >> s) & 255) - ((p >> s) & 255)))
  const t = (own[0] * way[0] + own[1] * way[1] + own[2] * way[2]) / (way[0] ** 2 + way[1] ** 2 + way[2] ** 2 || 1)
  return t > 0 && t < 1 && Math.hypot(...own.map((v, k) => v - way[k] * t)) < 14
}))
/** The few colours that say most about a heap of them. */
function choose(heaps: Heap[], most: number, crisp: boolean): Heap[] {
  const all = heaps.reduce((s, q) => s + q.n, 0)
  const far = heaps.map(() => Infinity)
  let mixed = heaps.map(() => false)
  const picked: Heap[] = []
  let next = heaps.reduce((a, b) => (b.n > a.n ? b : a))
  // In a clean picture the surfaces come first, and then only what is no mixture of them.
  let edges = !crisp
  while (picked.length < most) {
    const p = { ...next }
    picked.push(p)
    let best = 0
    let gain = 0
    heaps.forEach((q, i) => {
      far[i] = Math.min(far[i], gap(p, q))
      const g = far[i] * (q.n / all) ** (crisp ? 0.3 : 0.55)
      // Of what is almost the same as something else there has to be enough. Otherwise it is only an edge.
      if (g > gain && (q.firm || (edges && (!crisp || !mixed[i]))) && (!crisp || q.n > all / (far[i] < 0.05 ** 2 ? 400 : 9000))) {
        gain = g
        best = i
      }
    })
    if (!gain || far[best] < (crisp ? 0.02 : 0.016) ** 2) {
      if (edges) break
      edges = true
      const has = picked.map((q) => q.c)
      mixed = heaps.map((q) => !q.firm && between(q.c, has))
      next = picked.pop()!
      continue
    }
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

/** Everything that a square of this size fits into, and `more` dots around it. */
function fits(is: Uint8Array, w: number, h: number, size: number, more = 0): Uint8Array {
  const out = is.slice()
  /** Along every row, or down every column: keeps the ends of long enough stretches, or draws them out again. */
  const pass = (n: number, step: number, lines: number, next: number, keep: boolean) => {
    for (let l = 0; l < lines; l++) {
      let run = 0
      if (keep) for (let k = 0, o = l * next; k < n; k++, o += step) {
        run = out[o] ? run + 1 : 0
        out[o] = run >= size ? 1 : 0
      } else {
        // From the end back to the beginning of the square, and as far beyond the end.
        for (let k = n - 1, o = l * next + k * step; k >= 0; k--, o -= step) {
          if (out[o]) run = size + more
          out[o] = run-- > 0 ? 1 : 0
        }
        run = 0
        for (let k = 0, o = l * next; more && k < n; k++, o += step) {
          if (out[o]) run = more + 1
          out[o] = run-- > 0 ? 1 : 0
        }
      }
    }
  }
  for (const keep of [true, false]) {
    pass(w, 1, h, w, keep)
    pass(h, w, w, 1, keep)
  }
  return out
}
/** Lines thinner than a dot would fall to pieces. They, and thin gaps between two things, become as wide as one. */
function widen(seen: Uint8Array, firm: Uint8Array, w: number, h: number, ground: number, pal: number[], base: number): Uint8Array {
  const out = seen.slice()
  /** How each colour differs from the ground, and by how much. */
  const step = pal.map((c) => [16, 8, 0].map((s) => (base < 0 ? 1 : ((c >> s) & 255) - ((base >> s) & 255))))
  const far = step.map(([r, g, b], c) => (c === ground ? 0 : Math.hypot(r, g, b)))
  /** Everything around a dot, up to `r` away. */
  const around = (i: number, r: number, f: (o: number) => void) => {
    const [x, y] = [i % w, Math.floor(i / w)]
    for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(w - 1, x + r); a++) f(b * w + a)
  }
  /** Narrow gaps between two things, such as the holes in small letters. */
  let tight = new Uint8Array(seen.length)
  for (const gaps of [true, false]) {
    const is = seen.map((c) => ((c === ground) === gaps ? 1 : 0))
    // Where something only half covers a dot, the dot looks like a colour between the two. That makes nothing broad.
    const sure = gaps ? is : is.map((v, i) => {
      if (v && !firm[i]) around(i, 1, (o) => far[seen[o]] > far[seen[i]] * 1.1 && (v = 0))
      return v
    })
    // What lies next to something broad is only its edge.
    const broad = fits(sure, w, h, FINE + 1, 2)
    const enough = fits(sure, w, h, FINE, 1)
    if (gaps) {
      // Beyond the border there is only ground.
      broad.forEach((_, i) => Math.min(i % w, w - 1 - (i % w), Math.floor(i / w), h - 1 - Math.floor(i / w)) < FINE && (broad[i] = 1))
      tight = is.map((v, i) => (v && !broad[i] ? 1 : 0))
    }
    const [half, whole] = [FINE - 1, FINE].map((size) => fits(is, w, h, size))
    const done = new Uint8Array(seen.length)
    for (let i = 0; i < is.length; i++) {
      if (!is[i] || broad[i] || done[i]) continue
      const line = [i]
      done[i] = 1
      for (let k = 0; k < line.length; k++) around(line[k], 1, (o) => is[o] && !broad[o] && !done[o] && (done[o] = line.push(o)))
      // Specks and notches stay what they are.
      if (line.length < (gaps ? 24 : 9)) continue
      // Where it covers less than a dot it looks paler. All that lies between its strongest colour and the ground is that colour.
      const often = far.map(() => 0)
      for (const j of line) often[seen[j]]++
      const most = Math.max(...far.map((v, c) => (often[c] ? v : 0)))
      const top = far.reduce((a, v, c) => (v > most * 0.85 && often[c] > often[a] ? c : a), seen[line.find((j) => far[seen[j]] === most)!])
      const own = step.map((s, c) => {
        const t = base >= 0 && !gaps ? (s[0] * step[top][0] + s[1] * step[top][1] + s[2] * step[top][2]) / far[top] ** 2 : 0
        return t > 0.1 && Math.hypot(...s.map((v, k) => v - step[top][k] * t)) < 24 ? top : c
      })
      for (const j of line) {
        if (!sure[j] && enough[j]) continue
        const [x, y, r, t] = [j % w, Math.floor(j / w), half[j] ? 0 : 1, whole[j] ? 0 : 1]
        const c = own[seen[j]]
        for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + t); b++) for (let a = Math.max(0, x - r); a <= Math.min(w - 1, x + t); a++) {
          const o = b * w + a
          if (tight[o] && !gaps && !is[o]) continue
          // Whatever has been widened counts in full.
          if (out[o] < 128 || (out[o] & 127) === ground || far[out[o] & 127] < far[c]) out[o] = c | 128
        }
      }
    }
  }
  return out
}

/** How often each dot is looked at, across and down. */
const FINE = 3
/** `base`: the colour of the ground that has been taken away, or -1. */
function draw(src: Dots, side: number, most: number, soft: number, base: number): Shown {
  const k = Math.min(1, side / Math.max(src.w, src.h))
  const [w, h] = [src.w, src.h].map((v) => Math.min(SIDE, Math.max(LEAST, Math.round(v * k))))
  // Small ones are taken dot for dot: every single one was meant.
  const f = w === src.w && h === src.h ? 1 : FINE
  const { data } = scale(src, 0, 0, src.w, src.h, w * f, h * f)
  const W = w * f
  const n = W * h * f
  // In a picture that is looked at closer than it is fine, the dots of the picture itself decide.
  const close = src.w < W
  let firm = surfaces(close ? src : { w: W, h: h * f, data })
  if (close) {
    const own = firm
    firm = Uint8Array.from({ length: n }, (_, i) => own[Math.floor(((Math.floor(i / W) + 0.5) * src.h) / (h * f)) * src.w + Math.floor((((i % W) + 0.5) * src.w) / W)])
  }
  let [sure, bare] = [0, 0]
  for (let i = 0; i < n; i++) data[i * 4 + 3] < 128 ? bare++ : (sure += firm[i])
  // Nothing at all is as calm as any surface: thin lines on it are drawn, not photographed.
  const crisp = sure + bare > n * 0.72
  // Very fine lines have no surface. Their middle is what stands out more than anything around it.
  if (crisp) {
    const at = base < 0 ? groundOf({ w: W, h: h * f, data }) : -1
    if (at >= 0) base = (data[at * 4] << 16) | (data[at * 4 + 1] << 8) | data[at * 4 + 2]
    const plain = [(base >> 16) & 255, (base >> 8) & 255, base & 255]
    /** How far a dot is from the ground. */
    const off = (i: number) => {
      const [r, g, b] = [data[i * 4] - plain[0], data[i * 4 + 1] - plain[1], data[i * 4 + 2] - plain[2]]
      return base < 0 ? 1 : Math.sqrt(r * r * 0.3 + g * g * 0.59 + b * b * 0.11) / 255
    }
    /** Whether there is ground close by on two opposite sides. */
    const alone = (i: number) => [1, W, W + 1, W - 1].some((way) => [way, -way].every((d) => [1, 2, 3].some((k) => {
      const o = i + d * k
      return o < 0 || o >= n || data[o * 4 + 3] < 128 || (base >= 0 && off(o) < NEAR * 1.5)
    })))
    const middle: number[] = []
    for (let i = 0; i < n; i++) {
      if (firm[i] || data[i * 4 + 3] < 128 || !alone(i)) continue
      const own = off(i)
      if (own < 0.12) continue
      let most = true
      const [x, y] = [i % W, Math.floor(i / W)]
      for (let b = Math.max(0, y - 1); most && b <= Math.min(h * f - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(W - 1, x + 1); a++) {
        const o = b * W + a
        if (data[o * 4 + 3] > 127 && (firm[o] ? off(o) > NEAR : off(o) > own + 0.03)) most = false
      }
      if (most) middle.push(i)
    }
    for (const i of middle) firm[i] = 1
  }
  const bins = new Map<number, [n: number, r: number, g: number, b: number, firm: number]>()
  const key = (o: number) => ((data[o] >> 3) << 10) | ((data[o + 1] >> 3) << 5) | (data[o + 2] >> 3)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    if (data[o + 3] < 128) continue
    const u = firm[i] ? 1 : crisp ? 0.02 : 0.7
    const q = bins.get(key(o))
    if (q) {
      q[0] += u
      q[4] += firm[i]
      q[1] += data[o] * u
      q[2] += data[o + 1] * u
      q[3] += data[o + 2] * u
    } else bins.set(key(o), [u, data[o] * u, data[o + 1] * u, data[o + 2] * u, firm[i]])
  }
  const heaps = [...bins].map(([b, [m, r, g, bl, sound]]): Heap & { bin: number } => {
    const c = (Math.round(r / m) << 16) | (Math.round(g / m) << 8) | Math.round(bl / m)
    const [L, a, bb] = lab(c)
    return { L, a, b: bb, n: m, c, bin: b, firm: sound > 0 }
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
  const pal = picked.map((q) => (q.c >= 0 ? q.c : rgbOf(q)))
  let seen: Uint8Array = new Uint8Array(n)
  for (let i = 0; i < n; i++) seen[i] = data[i * 4 + 3] < 128 ? 0 : label[key(i * 4)]
  if (crisp) {
    // A soft edge between two surfaces belongs to one of the two, even if it looks more like something else.
    const as = seen.slice()
    const plain = base < 0 ? 0 : 1 + pal.findIndex((c) => [16, 8, 0].every((s) => Math.abs(((c >> s) & 255) - ((base >> s) & 255)) < 12))
    for (let i = 0; i < n; i++) {
      if (firm[i] || !as[i]) continue
      const [x, y] = [i % W, Math.floor(i / W)]
      const beside = plain ? [plain] : []
      for (let b = Math.max(0, y - 2); b <= Math.min(h * f - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(W - 1, x + 2); a++) {
        const o = b * W + a
        if (firm[o] && !beside.includes(as[o])) beside.push(as[o])
      }
      const own = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2]
      const apartFrom = (c: number) => ((c >> 16) - (own >> 16)) ** 2 + (((c >> 8) & 255) - ((own >> 8) & 255)) ** 2 + ((c & 255) - (own & 255)) ** 2
      if (beside.length > 1 && between(own, beside.map((c) => pal[c - 1]))) seen[i] = beside.reduce((a, c) => (apartFrom(pal[c - 1]) < apartFrom(pal[a - 1]) ? c : a))
    }
  }
  if (f > 1 && ground >= 0 && !soft) seen = widen(seen, firm, W, h * f, ground, [0, ...pal], ground ? pal[ground - 1] : base)
  let px: Uint8Array = new Uint8Array(w * h)
  const votes = new Float32Array(COLOURS + 1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    votes.fill(0)
    let best = 0
    let [line, other] = [0, 0]
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) {
      const i = (y * f + b) * W + x * f + a
      const c = seen[i] & 127
      votes[c] += seen[i] > 127 ? 1 : c === ground ? 0.62 : c && !firm[i] ? 0.3 : 1
      if (votes[c] > votes[best]) best = c
      if (c !== ground && seen[i] > 127) line++
      else if (c !== ground && firm[i]) other++
    }
    // A line that has been made as wide as a dot fills more than half of one dot out of two, whatever its colours.
    if (line && !other) {
      best = ground
      if (line * 2 > f * f) votes.forEach((v, c) => c !== ground && v > (best === ground ? 0 : votes[best]) && (best = c))
    }
    px[y * w + x] = best
  }
  if (f > 1 || soft) for (let i = 0; i < (crisp ? 1 : soft + 1); i++) px = calm(px, w, h, crisp && !soft)
  return tidy({ w, h, pal, px })
}

/** Turns a picture into a drawing that can be taken along. */
export function bring(src: Dots, wish: Wish): Brought | null {
  const at = groundOf(src)
  const s: Dots = { w: src.w, h: src.h, data: src.data.slice() }
  let base = -1
  if (at >= 0 && wish.ground !== 'keep') {
    const off = clear(src, at, wish.ground === 'all')
    for (let i = 0; i < off.length; i++) if (off[i]) s.data[i * 4 + 3] = 0
    base = (src.data[at * 4] << 16) | (src.data[at * 4 + 1] << 8) | src.data[at * 4 + 2]
    peel(src, s, base)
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
    const shown = draw(cut, side, Math.min(colours, wish.colours), soft, base)
    const data = write(shown)
    if (data.length <= LETTERS) return { shown, data, plain: at >= 0 }
  }
  return null
}
