// A desk to draw at. What one sees here is just what can be painted in the world: a few colours with clean edges.

import { COLOURS, LETTERS, lab, tidy, write, type Shown } from '../sim/ink.ts'
import { TITLE } from '../sim/pictures.ts'
import { clamp } from '../sim/rng.ts'
import { bring, grounded, type Dots, type Wish } from './bring.ts'
import { enlarge } from './pictures.ts'
import type { Sound } from './sound.ts'
import { crossMark, h, svg } from './ui.ts'

type Tool = 'brush' | 'rub' | 'fill' | 'line' | 'box' | 'oval' | 'drop'
const TOOLS: [Tool, string, string, string][] = [
  ['brush', '붓', 'B', 'M4 20c3.400.4 5.800-.7 5.800-3.300 0-1.500-1-2.600-2.500-2.600C5 14.100 5.600 17.700 4 20zM9.300 14.500l9-10.300 1.900 1.700-9.300 10.100'],
  ['rub', '지우개', 'E', 'M8.500 19.500l-5-5L13 5l6.500 6.500-8 8zM8.500 19.500H20.500M8.300 9.700l6.500 6.500'],
  ['fill', '채우기', 'G', 'M10.500 4.500l8 8-7 6.500-7.500-7.500zM4 12h14M10.500 4.500L8 2M20.500 15.500c.9 1.500 1.400 2.300 1.400 3a1.400 1.400 0 0 1-2.800 0c0-.7.5-1.500 1.400-3z'],
  ['line', '곧은 선', 'L', 'M5 19L19 5'],
  ['box', '네모', 'U', 'M5 6.500h14v11H5z'],
  ['oval', '동그라미', 'O', 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z'],
  ['drop', '색 집기', 'I', 'M13.500 6.500l4 4M15.200 4.800a2 2 0 0 1 2.900 0l1.100 1.100a2 2 0 0 1 0 2.900L17.500 10.500l-4-4zM12.700 7.300l4 4L8.200 19.800l-4.200.2.200-4.200z'],
]
const BOTH = 'M12 3v18M9 7.500L3.500 17H9zM15 7.500L20.500 17H15z'
const BACK = 'M9 5.500L4.500 10 9 14.500M5 10h9a4.800 4.800 0 0 1 0 9.600h-3.500'
const ON = 'M15 5.500l4.500 4.500-4.500 4.500M19 10h-9a4.800 4.800 0 0 0 0 9.600h3.500'
/** What is in the paint box. Any other colour can be mixed. */
const PAINTS = [
  0x1d1a24, 0x4a3f4f, 0x8c8294, 0xcfc6c2, 0xfbf4e4, 0xffffff, 0x7c1f24, 0xc93a24, 0xe8694a, 0xf2a58c, 0x8a4a1e, 0xd9822b, 0xf0a63c, 0xf7cf7a, 0xf2d23c, 0xfbeea0,
  0x2f4a2c, 0x4f7a3a, 0x93b04c, 0xcfdc94, 0x1d5a5e, 0x3f9a94, 0xa6dcd0, 0x1f3557, 0x2f6fb0, 0x74b4e0, 0xcfe6f4, 0x3b2a5c, 0x7a55a8, 0xb99ad6, 0x8e2f5e, 0xd9609a, 0xf4b3cc, 0x3d2618, 0x7a4e34, 0xb98a5e,
]
const SHAPES: [string, number, number][] = [['정사각', 256, 256], ['가로로', 256, 192], ['세로로', 192, 256]]
const GROUNDS: [Wish['ground'], string][] = [['keep', '바탕 그대로'], ['edge', '둘레만 지우기'], ['all', '모두 지우기']]
/** How many steps can be taken back. */
const STEPS = 60
/** How much finer than its dots a drawing is shown, so that it stays clean when one goes close. */
const FINE = 4
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`

interface Sheet {
  w: number
  h: number
  pal: number[]
  px: Uint8Array
}
const copy = (s: Sheet): Sheet => ({ w: s.w, h: s.h, pal: [...s.pal], px: s.px.slice() })
const blank = (w: number, h: number): Sheet => ({ w, h, pal: [], px: new Uint8Array(w * h) })
type Spot = { x: number; y: number }

export interface Start {
  name: string
  shown?: Shown
  /** A picture out of a file. How it becomes a drawing can still be chosen here. */
  dots?: Dots
}
export interface Done {
  name: string
  data: string
  /** Whether anything was drawn at all. */
  new: boolean
}

export class Desk {
  readonly el: HTMLElement
  private s: Sheet
  private readonly past: Sheet[] = []
  private readonly ahead: Sheet[] = []
  private tool: Tool = 'brush'
  private size = 12
  private ink = PAINTS[7]
  /** Whatever is drawn on one side is drawn on the other, too. */
  private both = false
  /** Of shapes only the rim. */
  private hollow = false
  private readonly dots: Dots | undefined
  private readonly wish: Wish
  /** What was there before anything has been done here. */
  private readonly first: string
  private readonly sound: Sound
  private readonly then: (d: Done | null) => void
  private readonly view = h('canvas', { 'aria-label': '그림' })
  private readonly fine = document.createElement('canvas')
  private readonly name: HTMLInputElement
  private readonly tools = h('div', { class: 'tools', role: 'group', 'aria-label': '도구' })
  private readonly inks = h('div', { class: 'inks' })
  private readonly strip = h('div', { class: 'strip' })
  private readonly word = h('p', { class: 'word', role: 'status' })
  private readonly steps = h('div', { class: 'steps' })
  private zoom = 1
  private readonly off: Spot = { x: 0, y: 0 }
  private readonly fingers = new Map<number, Spot>()
  private pinch: { d: number; zoom: number; at: Spot; off: Spot } | null = null
  private pan: Spot | null = null
  private hand = false
  /** The stroke or shape being drawn: where it began, where the brush is, and what was there before. */
  private going: { id: number; from: Spot; pen: Spot; r: number; base: Uint8Array } | null = null
  /** The part that was coloured last. */
  private span: [x0: number, y0: number, x1: number, y1: number] | null = null
  private last: Spot | null = null
  private over: Spot | null = null
  private stale = true
  private hushed = 0
  private wash: CanvasPattern | null = null
  private readonly finger = matchMedia('(pointer: coarse)').matches

  constructor(sound: Sound, start: Start, then: (d: Done | null) => void) {
    this.sound = sound
    this.then = then
    this.dots = start.dots
    this.wish = { ground: 'edge', colours: COLOURS }
    this.s = blank(256, 256)
    this.name = h('input', { type: 'text', maxLength: TITLE, value: start.name, 'aria-label': '그림 이름', placeholder: '이름' })
    if (start.dots) {
      const b = bring(start.dots, this.wish)
      if (b) this.s = copy(b.shown)
      // Without a plain ground there is nothing to choose.
      if (!b?.plain) this.wish.ground = 'keep'
    } else if (start.shown) this.s = copy(start.shown)
    this.first = start.dots ? '' : start.shown ? this.letters() : ''
    const save = h('button', { class: 'go', onclick: () => this.finish() }, '화첩에 넣기')
    let sure = 0
    const quit = h('button', { class: 'close', 'aria-label': '그만두기', title: '그만두기', onclick: () => {
      if (!this.past.length || performance.now() - sure < 3500) return this.close(null)
      sure = performance.now()
      this.tell('한 번 더 누르면 지금까지 그린 것을 버리고 닫습니다', 3500)
    } }, crossMark())
    this.el = h('div', { id: 'desk', role: 'dialog', 'aria-label': '그림 그리기' }, h('section', null,
      h('header', null, this.name, this.steps, save, quit), this.strip, this.tools,
      h('div', { class: 'sheet' }, this.view), this.inks, this.word))
    this.drawTools()
    this.drawInks()
    this.drawStrip()
    this.drawSteps()
    this.tell()
    this.listen()
    this.renew()
  }

  // ----------------------------------------------------------------- what is around the sheet

  private drawTools() {
    const pick = (t: Tool) => () => {
      this.tool = t
      this.sound.tick()
      this.drawTools()
    }
    const shape = this.tool === 'box' || this.tool === 'oval'
    this.tools.replaceChildren(
      ...TOOLS.map(([t, name, key, d]) => h('button', { 'aria-pressed': String(this.tool === t), title: `${name} (${key})`, 'aria-label': name, onclick: pick(t) }, svg(d))),
      h('button', { class: 'both', 'aria-pressed': String(this.both), title: '좌우 함께 그리기 (M)', 'aria-label': '좌우 함께 그리기', onclick: () => this.mirror() }, svg(BOTH)),
      h('label', { class: 'size' }, h('span', { class: 'num' }, String(this.size)), h('input', { type: 'range', min: 1, max: 64, step: 1, value: this.size, 'aria-label': '굵기', oninput: (e: Event) => this.thick(Number((e.target as HTMLInputElement).value)) })),
      shape ? h('div', { class: 'tabs' }, ([[false, '채운 것'], [true, '테두리']] as [boolean, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(this.hollow === v), onclick: () => { this.hollow = v; this.sound.tick(); this.drawTools() } }, n))) : '')
    this.view.style.cursor = this.tool === 'brush' || this.tool === 'rub' ? 'none' : 'crosshair'
    this.stale = true
  }
  private mirror() {
    this.both = !this.both
    this.sound.tick()
    this.drawTools()
  }
  private thick(n: number) {
    this.size = clamp(Math.round(n), 1, 64)
    this.tools.querySelector('.size span')!.textContent = String(this.size)
    const e = this.tools.querySelector<HTMLInputElement>('.size input')!
    if (Number(e.value) !== this.size) e.value = String(this.size)
    this.stale = true
  }
  /** Colours that are in the drawing, the most used first. */
  private used(): number[] {
    const n = new Uint32Array(COLOURS + 1)
    for (const c of this.s.px) n[c]++
    return this.s.pal.map((c, i) => [c, n[i + 1]] as const).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c)
  }
  private drawInks() {
    const dab = (c: number) => h('button', { style: `background:${css(c)}`, 'aria-pressed': String(c === this.ink), 'aria-label': css(c), title: css(c), onclick: () => this.dip(c) })
    const own = this.used()
    const mix = h('input', { type: 'color', value: css(this.ink), 'aria-label': '다른 색 고르기', oninput: (e: Event) => this.dip(parseInt((e.target as HTMLInputElement).value.slice(1), 16), true) })
    this.inks.replaceChildren(
      h('label', { class: 'mix', title: '다른 색 고르기' }, mix, h('i', { style: `background:${css(this.ink)}` }), h('span', null, '다른 색')),
      own.length ? h('b', null, `이 그림의 색 ${own.length}`) : '', own.length ? h('div', { class: 'swatches' }, own.map(dab)) : '',
      h('b', null, '물감'), h('div', { class: 'swatches' }, PAINTS.map(dab)))
  }
  /** Dips the brush into a colour. */
  private dip(c: number, mixing = false) {
    this.ink = c
    if (this.tool === 'rub' || this.tool === 'drop') {
      this.tool = 'brush'
      this.drawTools()
    }
    this.stale = true
    // While one is mixing, what one mixes with has to stay.
    if (mixing) {
      this.inks.querySelector('i')!.setAttribute('style', `background:${css(c)}`)
      return
    }
    this.sound.tick()
    this.drawInks()
  }
  /** At the beginning: the shape of the sheet, or what is to become of a file. */
  private drawStrip() {
    const { dots, wish } = this
    this.strip.hidden = this.past.length > 0 || (!dots && !!this.first)
    if (this.strip.hidden) return
    const tabs = (kids: HTMLElement[]) => h('div', { class: 'tabs' }, kids)
    if (!dots) {
      this.strip.replaceChildren(tabs(SHAPES.map(([n, w, k]) => h('button', { 'aria-pressed': String(this.s.w === w && this.s.h === k), onclick: () => {
        this.s = blank(w, k)
        this.sound.tick()
        this.drawStrip()
        this.renew()
      } }, n))))
      return
    }
    const again = () => {
      const b = bring(dots, wish)
      if (!b) return this.tell('이렇게 하면 남는 것이 없습니다', 2500)
      this.s = copy(b.shown)
      this.renew()
      this.drawInks()
    }
    const plain = grounded(dots)
    const n = h('span', { class: 'num' }, String(wish.colours))
    this.strip.replaceChildren(...[
      plain ? tabs(GROUNDS.map(([g, name]) => h('button', { 'aria-pressed': String(wish.ground === g), onclick: (e: Event) => {
        wish.ground = g
        for (const b of (e.currentTarget as HTMLElement).parentElement!.children) b.setAttribute('aria-pressed', String(b === e.currentTarget))
        this.sound.tick()
        again()
      } }, name))) : null,
      h('label', { class: 'size' }, '색 ', n, h('input', { type: 'range', min: 2, max: COLOURS, step: 1, value: wish.colours, 'aria-label': '색의 수', oninput: (e: Event) => {
        wish.colours = Number((e.target as HTMLInputElement).value)
        n.textContent = String(wish.colours)
      }, onchange: again })),
    ].filter((q) => q !== null))
  }
  private drawSteps() {
    this.steps.replaceChildren(
      h('button', { class: 'close', disabled: !this.past.length, title: '되돌리기 (Ctrl+Z)', 'aria-label': '되돌리기', onclick: () => this.back() }, svg(BACK)),
      h('button', { class: 'close', disabled: !this.ahead.length, title: '다시 하기 (Ctrl+Y)', 'aria-label': '다시 하기', onclick: () => this.forth() }, svg(ON)))
  }
  tell(text?: string, ms = 0) {
    this.word.textContent = text ?? (this.finger ? '두 손가락으로 벌리면 커집니다' : '휠 확대, 가운데 단추 옮기기, 오른쪽 단추 색 집기, Shift 곧게, [ ] 굵기')
    this.word.classList.toggle('loud', text !== undefined)
    this.hushed = ms ? performance.now() + ms : 0
  }
  /** Somebody out there strikes at whoever is bent over the sheet. */
  alarm() {
    this.tell('누군가 당신을 때리고 있습니다!', 3000)
    this.el.animate([{ boxShadow: 'inset 0 0 0 12px rgba(214, 50, 26, 0.85)' }, { boxShadow: 'inset 0 0 0 0 rgba(214, 50, 26, 0)' }], 500)
  }

  // ------------------------------------------------------------------------- steps

  /** Keeps what is there, before something changes. */
  private mark() {
    this.past.push(copy(this.s))
    if (this.past.length > STEPS) this.past.shift()
    this.ahead.length = 0
  }
  private settled() {
    this.strip.hidden = true
    this.drawInks()
    this.drawSteps()
  }
  private back() {
    const s = this.past.pop()
    if (!s || this.going) return
    this.ahead.push(this.s)
    this.s = s
    this.sound.tick()
    this.renew()
    this.settled()
    this.drawStrip()
  }
  private forth() {
    const s = this.ahead.pop()
    if (!s || this.going) return
    this.past.push(this.s)
    this.s = s
    this.sound.tick()
    this.renew()
    this.settled()
  }

  // ----------------------------------------------------------------------- drawing

  /** By which number a colour is known on this sheet. */
  private number(c: number): number {
    const { pal, px } = this.s
    const had = pal.indexOf(c)
    if (had >= 0) return had + 1
    if (pal.length < COLOURS) return pal.push(c)
    const used = new Uint8Array(COLOURS + 1)
    for (const q of px) used[q] = 1
    const free = pal.findIndex((_, i) => !used[i + 1])
    if (free >= 0) {
      pal[free] = c
      return free + 1
    }
    this.tell(`색 ${COLOURS}가지를 모두 썼습니다. 가장 가까운 색으로 그립니다`, 4000)
    const a = lab(c)
    const far = (i: number) => lab(pal[i]).reduce((n, v, k) => n + (v - a[k]) ** 2, 0)
    let best = 0
    for (let i = 1; i < pal.length; i++) if (far(i) < far(best)) best = i
    return best + 1
  }
  /** Colours every dot of a part for which `is` says yes. */
  private cover(x0: number, y0: number, x1: number, y1: number, c: number, is: (x: number, y: number) => boolean) {
    const { w, h, px } = this.s
    const [l, t] = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0))]
    const [r, b] = [Math.min(w, Math.ceil(x1)), Math.min(h, Math.ceil(y1))]
    for (let y = t; y < b; y++) for (let x = l; x < r; x++) if (is(x + 0.5, y + 0.5)) {
      px[y * w + x] = c
      if (this.both) px[y * w + w - 1 - x] = c
    }
    this.span = [l, t, r, b]
    this.touch(this.span)
  }
  /** Shows a part anew, and its other side if both are drawn on. */
  private touch([l, t, r, b]: [x0: number, y0: number, x1: number, y1: number]) {
    this.renew(l, t, r, b)
    if (this.both) this.renew(this.s.w - r, t, this.s.w - l, b)
  }
  /** A stroke with round ends. */
  private stroke(p: Spot, q: Spot, a: number, b: number, c: number) {
    // Thinner than this it would have holes.
    const [ra, rb] = [Math.max(0.72, a), Math.max(0.72, b)]
    const m = Math.max(ra, rb)
    const [dx, dy] = [q.x - p.x, q.y - p.y]
    const l = dx * dx + dy * dy
    this.cover(Math.min(p.x, q.x) - m, Math.min(p.y, q.y) - m, Math.max(p.x, q.x) + m, Math.max(p.y, q.y) + m, c, (x, y) => {
      const t = l ? clamp(((x - p.x) * dx + (y - p.y) * dy) / l) : 0
      const r = ra + (rb - ra) * t
      return (x - p.x - dx * t) ** 2 + (y - p.y - dy * t) ** 2 <= r * r
    })
  }
  private shape(p: Spot, to: Spot, even: boolean) {
    const c = this.number(this.ink)
    let q = to
    const [dx, dy] = [to.x - p.x, to.y - p.y]
    if (this.tool === 'line') {
      if (even) {
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
        const d = Math.hypot(dx, dy)
        q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }
      }
      return this.stroke(p, q, this.size / 2, this.size / 2, c)
    }
    if (even) {
      const m = Math.max(Math.abs(dx), Math.abs(dy))
      q = { x: p.x + Math.sign(dx) * m, y: p.y + Math.sign(dy) * m }
    }
    const [x0, x1] = [Math.round(Math.min(p.x, q.x)), Math.round(Math.max(p.x, q.x))]
    const [y0, y1] = [Math.round(Math.min(p.y, q.y)), Math.round(Math.max(p.y, q.y))]
    const [mx, my, a, b] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
    const n = this.size
    const inside = this.tool === 'box'
      ? (x: number, y: number, k: number) => Math.abs(x - mx) <= a - k && Math.abs(y - my) <= b - k
      : (x: number, y: number, k: number) => a > k && b > k && ((x - mx) / (a - k)) ** 2 + ((y - my) / (b - k)) ** 2 <= 1
    this.cover(x0, y0, x1, y1, c, (x, y) => inside(x, y, 0) && !(this.hollow && inside(x, y, n)))
  }
  /** Fills whatever hangs together, or everything of that colour. */
  private fill(at: Spot, all: boolean) {
    const { w, h, px } = this.s
    const [x, y] = [Math.floor(at.x), Math.floor(at.y)]
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const was = px[y * w + x]
    if (was && this.s.pal[was - 1] === this.ink) return
    this.mark()
    const c = this.number(this.ink)
    if (c === was) return void this.past.pop()
    if (all) {
      for (let i = 0; i < px.length; i++) if (px[i] === was) px[i] = c
    } else for (const s of this.both && x !== w - 1 - x ? [x, w - 1 - x] : [x]) {
      const line = [y * w + s]
      if (px[line[0]] !== was) continue
      px[line[0]] = c
      const go = (i: number) => {
        if (px[i] !== was) return
        px[i] = c
        line.push(i)
      }
      while (line.length) {
        const i = line.pop()!
        const q = i % w
        if (q > 0) go(i - 1)
        if (q < w - 1) go(i + 1)
        if (i >= w) go(i - w)
        if (i < w * (h - 1)) go(i + w)
      }
    }
    this.sound.pop()
    this.renew()
    this.settled()
  }
  private lift(at: Spot) {
    const { w, h, px, pal } = this.s
    const [x, y] = [Math.floor(at.x), Math.floor(at.y)]
    const c = x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x]
    if (c) this.dip(pal[c - 1])
  }

  // -------------------------------------------------------------------------- hands

  /** How large a dot is on the screen, and where the sheet begins. */
  private lay() {
    const [W, H] = [this.view.clientWidth || 1, this.view.clientHeight || 1]
    const { w, h } = this.s
    const k = Math.min((W - 20) / w, (H - 20) / h) * this.zoom
    return { W, H, k, x: (W - w * k) / 2 + this.off.x, y: (H - h * k) / 2 + this.off.y }
  }
  private spot(e: { clientX: number; clientY: number }): Spot {
    const r = this.view.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  private dot(p: Spot): Spot {
    const { k, x, y } = this.lay()
    return { x: (p.x - x) / k, y: (p.y - y) / k }
  }
  /** Makes it larger or smaller around a place that stays where it is. */
  private near(at: Spot, zoom: number) {
    const d = this.dot(at)
    this.zoom = clamp(zoom, 1, 14)
    const { k, x, y } = this.lay()
    this.off.x += at.x - (x + d.x * k)
    this.off.y += at.y - (y + d.y * k)
    this.keep()
  }
  /** The sheet cannot be pushed out of sight. */
  private keep() {
    const { W, H, k } = this.lay()
    const [mx, my] = [Math.max(0, (this.s.w * k - W) / 2 + 60), Math.max(0, (this.s.h * k - H) / 2 + 60)]
    this.off.x = this.zoom === 1 ? 0 : clamp(this.off.x, -mx, mx)
    this.off.y = this.zoom === 1 ? 0 : clamp(this.off.y, -my, my)
    this.stale = true
  }
  private listen() {
    const v = this.view
    v.addEventListener('contextmenu', (e) => e.preventDefault())
    v.addEventListener('pointerdown', (e) => this.down(e))
    v.addEventListener('pointermove', (e) => this.move(e))
    for (const n of ['pointerup', 'pointercancel'] as const) v.addEventListener(n, (e) => this.up(e))
    v.addEventListener('pointerleave', () => {
      this.over = null
      this.stale = true
    })
    v.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.near(this.spot(e), this.zoom * Math.exp(clamp(-e.deltaY, -160, 160) * 0.002))
    }, { passive: false })
    addEventListener('keydown', this.keys, true)
    addEventListener('keyup', this.loose, true)
  }
  private down(e: PointerEvent) {
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    const p = this.spot(e)
    this.fingers.set(e.pointerId, p)
    try {
      this.view.setPointerCapture(e.pointerId)
    } catch {
      // The pointer is already gone.
    }
    if (this.fingers.size === 2) {
      // The second finger says that the first was not meant to draw.
      if (this.going) this.undraw()
      const [a, b] = [...this.fingers.values()]
      this.pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this.zoom, at: this.dot({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), off: { ...this.off } }
      return
    }
    if (this.fingers.size > 2 || this.pinch) return
    if (e.button === 1 || this.hand) {
      this.pan = p
      return
    }
    const d = this.dot(p)
    if (e.button === 2 || this.tool === 'drop') return this.lift(d)
    if (this.tool === 'fill') return this.fill(d, e.shiftKey)
    this.mark()
    const r = this.round(e)
    this.going = { id: e.pointerId, from: d, pen: d, r, base: this.s.px.slice() }
    this.span = null
    if (this.tool !== 'brush' && this.tool !== 'rub') return
    // With Shift straight on from where the last stroke has ended.
    if (e.shiftKey && this.last) this.stroke(this.last, d, r, r, this.colour())
    else this.stroke(d, d, r, r, this.colour())
  }
  private colour() {
    return this.tool === 'rub' ? 0 : this.number(this.ink)
  }
  /** A pen that is pressed harder draws wider. */
  private round(e: PointerEvent) {
    return (this.size / 2) * (e.pointerType === 'pen' && e.pressure > 0 ? 0.22 + e.pressure * 0.95 : 1)
  }
  private undraw() {
    const s = this.past.pop()
    this.going = null
    if (!s) return
    this.s = s
    this.renew()
  }
  private move(e: PointerEvent) {
    const p = this.spot(e)
    if (e.pointerType !== 'touch') this.over = p
    this.stale = true
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, p)
    if (this.pinch && this.fingers.size > 1) {
      const [a, b] = [...this.fingers.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      this.zoom = clamp((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d, 1, 14)
      const { k, x, y } = this.lay()
      this.off.x += mid.x - (x + this.pinch.at.x * k)
      this.off.y += mid.y - (y + this.pinch.at.y * k)
      return this.keep()
    }
    if (this.pan) {
      this.off.x += p.x - this.pan.x
      this.off.y += p.y - this.pan.y
      this.pan = p
      return this.keep()
    }
    const g = this.going
    if (g?.id !== e.pointerId) return
    if (this.tool === 'brush' || this.tool === 'rub') {
      const all = e.getCoalescedEvents?.() ?? []
      const c = this.colour()
      for (const q of all.length ? all : [e]) {
        // The brush is drawn along behind the hand, which takes the trembling out of it.
        const to = this.dot(this.spot(q))
        const pen = { x: g.pen.x + (to.x - g.pen.x) * 0.6, y: g.pen.y + (to.y - g.pen.y) * 0.6 }
        const r = this.round(q)
        this.stroke(g.pen, pen, g.r, r, c)
        g.pen = pen
        g.r = r
      }
      return
    }
    this.reshape(g, this.dot(p), e.shiftKey)
  }
  /** The shape as it is now, in place of the one a moment ago. */
  private reshape(g: { from: Spot; base: Uint8Array }, to: Spot, even: boolean) {
    const old = this.span
    this.s.px.set(g.base)
    this.shape(g.from, to, even)
    if (old) this.touch(old)
  }
  private up(e: PointerEvent) {
    this.fingers.delete(e.pointerId)
    this.pan = null
    if (this.pinch) {
      if (!this.fingers.size) this.pinch = null
      return
    }
    const g = this.going
    if (g?.id !== e.pointerId) return
    this.going = null
    if (e.type === 'pointercancel') {
      this.going = g
      return this.undraw()
    }
    const to = this.dot(this.spot(e))
    if (this.tool === 'brush' || this.tool === 'rub') {
      this.stroke(g.pen, to, g.r, g.r, this.colour())
      this.last = to
    } else this.reshape(g, to, e.shiftKey)
    // Beside the sheet nothing has happened.
    if (this.s.px.every((c, i) => c === g.base[i])) this.past.pop()
    this.renew()
    this.settled()
  }
  /** The world does not hear any of the keys pressed here. */
  private readonly keys = (e: KeyboardEvent) => {
    e.stopImmediatePropagation()
    if (e.isComposing) return
    if (e.code === 'Escape') {
      e.preventDefault()
      return this.finish()
    }
    if (e.target === this.name) {
      if (e.key === 'Enter') this.name.blur()
      return
    }
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault()
      return e.code === 'KeyY' || e.shiftKey ? this.forth() : this.back()
    }
    if (ctrl || e.altKey) return
    if (e.code === 'Space') {
      e.preventDefault()
      this.hand = true
      return
    }
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') return this.thick(this.size + (e.code === 'BracketLeft' ? -1 : 1) * Math.max(1, Math.round(this.size * 0.12)))
    if (e.repeat) return
    if (e.code === 'KeyM') return this.mirror()
    const t = TOOLS.find((q) => e.code === `Key${q[2]}`)
    if (!t) return
    this.tool = t[0]
    this.sound.tick()
    this.drawTools()
  }
  private readonly loose = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.hand = false
  }

  // ------------------------------------------------------------------------- seeing

  /** Works out anew how a part of it looks. How an edge runs is seen from further off, so the whole is done when the hand rests. */
  private renew(x0 = 0, y0 = 0, x1 = this.s.w, y1 = this.s.h) {
    const { w, h, pal, px } = this.s
    if (this.fine.width !== w * FINE || this.fine.height !== h * FINE) {
      this.fine.width = w * FINE
      this.fine.height = h * FINE
    }
    const [l, t] = [Math.max(0, x0 - 18), Math.max(0, y0 - 18)]
    const [r, b] = [Math.min(w, x1 + 18), Math.min(h, y1 + 18)]
    if (r <= l || b <= t || x1 <= 0 || y1 <= 0 || x0 >= w || y0 >= h) return
    const part = new Uint8Array((r - l) * (b - t))
    for (let y = t; y < b; y++) part.set(px.subarray(y * w + l, y * w + r), (y - t) * (r - l))
    const f = enlarge({ w: r - l, h: b - t, pal, px: part }, FINE)
    // The outermost dots of a part do not know their neighbours.
    const [cl, ct, cr, cb] = [l > 0, t > 0, r < w, b < h].map((q) => (q ? 8 * FINE : 0))
    this.fine.getContext('2d')!.putImageData(new ImageData(f.data, f.w, f.h), l * FINE, t * FINE, cl, ct, f.w - cl - cr, f.h - ct - cb)
    this.stale = true
  }
  /** Called in every frame. */
  tick() {
    if (this.hushed && performance.now() > this.hushed) this.tell()
    const { view: v } = this
    const dpr = Math.min(2, devicePixelRatio || 1)
    const [pw, ph] = [Math.round(v.clientWidth * dpr), Math.round(v.clientHeight * dpr)]
    if (v.width !== pw || v.height !== ph) {
      v.width = pw
      v.height = ph
      this.keep()
    }
    if (!this.stale || !pw || !ph) return
    this.stale = false
    const g = v.getContext('2d')!
    const { W, H, k, x, y } = this.lay()
    const [w, h] = [this.s.w * k, this.s.h * k]
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    g.save()
    g.shadowColor = 'rgba(38, 18, 26, 0.35)'
    g.shadowBlur = 12
    g.shadowOffsetY = 3
    g.fillStyle = '#fbf3df'
    g.fillRect(x, y, w, h)
    g.restore()
    // What one can see through.
    if (!this.wash) {
      const c = document.createElement('canvas')
      c.width = c.height = 16
      const q = c.getContext('2d')!
      q.fillStyle = 'rgba(94, 58, 34, 0.1)'
      q.fillRect(0, 0, 8, 8)
      q.fillRect(8, 8, 8, 8)
      this.wash = g.createPattern(c, 'repeat')
    }
    g.fillStyle = this.wash!
    g.fillRect(x, y, w, h)
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.fine, x, y, w, h)
    if (this.both) {
      g.setLineDash([7, 6])
      g.strokeStyle = 'rgba(194, 67, 43, 0.75)'
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(x + w / 2, y)
      g.lineTo(x + w / 2, y + h)
      g.stroke()
      g.setLineDash([])
    }
    const o = this.over
    if (!o || (this.tool !== 'brush' && this.tool !== 'rub')) return
    // The brush itself: a ring that can be seen on any colour.
    const r = Math.max(1.5, (this.size / 2) * k)
    for (const [c, l] of [['rgba(255, 255, 255, 0.9)', 3], ['#2a1c26', 1.3]] as const) {
      g.strokeStyle = c
      g.lineWidth = l
      g.beginPath()
      g.arc(o.x, o.y, r, 0, 6.2832)
      g.stroke()
    }
    if (this.tool === 'brush') {
      g.fillStyle = css(this.ink)
      g.beginPath()
      g.arc(o.x, o.y, Math.min(3, r), 0, 6.2832)
      g.fill()
    }
  }

  // ------------------------------------------------------------------------ the end

  private letters(): string {
    const data = write(tidy(this.s))
    if (data.length <= LETTERS) return data
    // Too much for one page: it is simplified the way a photograph is.
    const { w, h, pal, px } = this.s
    const dots = new Uint8ClampedArray(w * h * 4)
    px.forEach((c, i) => c && dots.set([pal[c - 1] >> 16, (pal[c - 1] >> 8) & 255, pal[c - 1] & 255, 255], i * 4))
    return bring({ w, h, data: dots }, { ground: 'keep', colours: COLOURS })?.data ?? ''
  }
  /** Whether nothing was drawn here so far. */
  get fresh(): boolean {
    return !this.past.length && !this.first
  }
  /** Puts the drawing into the sketchbook. */
  finish() {
    const data = this.s.px.some((c) => c > 0) ? this.letters() : ''
    this.close(data ? { name: this.name.value.trim().slice(0, TITLE), data, new: data !== this.first } : null)
  }
  close(d: Done | null) {
    removeEventListener('keydown', this.keys, true)
    removeEventListener('keyup', this.loose, true)
    this.el.remove()
    this.then(d)
  }
}
