// Windows, bars and messages. Everything the player reads.

import {
  CROPS, DISHES, ITEMS, DRIFT_NOTES, noteOf, PIECES, PIECE_IDS, RECIPES, SKILLS, SKILL_IDS, SLOT_NAMES, STATION_NAMES, STAT_NAMES,
  item, nameOf, statsOf, titleOf, type GearSlot, type ItemId, type PieceId, type Recipe, type Stack, type Stats,
} from '../sim/data.ts'
import { maxHp, SLOTS, type Slot } from '../sim/fight.ts'
import { mate } from '../sim/company.ts'
import { accord, feel, moodOf, repute, watchers } from '../sim/law.ts'
import type { Act, Place } from '../sim/orders.ts'
import { JOBS, personOf } from '../sim/people.ts'
import { board, errand, type Mime } from '../sim/talk.ts'
import { mine, nameFor, shut, whose } from '../sim/locks.ts'
import { asArt, type Art } from '../sim/pictures.ts'
import { tagged, worth } from '../sim/trade.ts'
import { hullName, type Boat } from '../sim/sea.ts'
import { PLACES, seaAt } from '../sim/places.ts'
import { BREATH, type Bag, type Player, type Struct, type World } from '../sim/world.ts'
import { album } from './album.ts'
import { Atelier } from './atelier.ts'
import { Bars } from './bars.ts'
import { Deck, draw } from './deck.ts'
import { Portrait, type Icons } from './icons.ts'
import { maker } from './maker.ts'
import { MapPainter, type View } from './map.ts'
import { Meet } from './meet.ts'
import { Asking, circleSign, company, drawCircle, type Circle } from './others.ts'
import { turns } from './pick.ts'
import { Reins } from './reins.ts'
import { gallery } from './pictures.ts'
import type { Quality } from './stage.ts'
import type { Sound } from './sound.ts'

export type Kid = Node | string | number | null | undefined | false
type Props = Record<string, unknown>
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'class') e.className = String(v)
    else if (k === 'style') e.setAttribute('style', String(v))
    else if (k in e && k !== 'list') (e as unknown as Props)[k] = v
    else e.setAttribute(k, String(v))
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c))
  return e
}
export const svg = (d: string) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 24 24')
  s.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', d)
  s.append(p)
  return s
}
const SVG = {
  bag: 'M7 9V7a5 5 0 0 1 10 0v2M5 9h14l1 11H4zM9 13h6',
  craft: 'M14.5 5.5l4 4M3.5 20.5l9-9M11 8l5 5 4-4-2.500-3.500L14 3z',
  build: 'M3 11.500L12 4l9 7.500M5.500 10v10h13V10M10 20v-6h4v6',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.6-4 3.700-6 7.500-6s6.900 2 7.500 6',
  map: 'M3 6l6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500zM9 3.500V18M15 6v14.500',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  say: 'M4 5h16v11h-9l-4.500 4V16H4zM8 9h8M8 12h5',
  art: 'M12 3.800a8.300 8.300 0 1 0 0 16.600c1.500 0 2-1 1.600-2.200-.5-1.400.2-2.700 1.700-2.700h2.200c1.800 0 2.900-1.300 2.900-3.100C20.400 7.500 16.700 3.800 12 3.800zM7.300 12.300h.02M9.300 8.300h.02M14 7.500h.02M17 10.900h.02',
  folk: 'M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 19.500c.4-3.600 3-5.500 6.500-5.500s6.100 1.900 6.500 5.500M15.500 11.300a3.200 3.200 0 1 0-.6-6.200M17.500 14.300c2.400.4 3.800 2.200 4 5.200',
  x: 'M5 5l14 14M19 5L5 19',
}
export const crossMark = () => svg(SVG.x)

/** Which key works which art. With the mouse for walking, the left hand rests on the arts. */
export type Hands = 'mouse' | 'keys'
export const KEYS: Record<Hands, Record<Slot, string>> = {
  mouse: { q: 'KeyQ', w: 'KeyW', e: 'KeyE', r: 'KeyR', d: 'KeyD', f: 'KeyF' },
  keys: { q: 'KeyQ', w: 'KeyE', e: 'KeyR', r: 'KeyF', d: 'KeyZ', f: 'KeyX' },
}
const caps = (m: Hands) => Object.fromEntries(SLOTS.map((s) => [s, KEYS[m][s].slice(3)])) as Record<Slot, string>

const GROUPS = ['집', '살림', '마당', '바다'] as const
export type Win = 'bag' | 'craft' | 'me' | 'set' | 'plot' | 'sign' | 'folk' | 'board' | 'art'
export interface Settings {
  volume: number
  music: number
  quality: Quality
  auto: boolean
  names: boolean
  hands: Hands
  /** Whether others may come to one's island. */
  guests: boolean
  /** Whether one sees what others have drawn, and which of it one does not want to see. */
  pictures: boolean
  veiled: string[]
}
export interface Host {
  w: World
  me: Player
  /** Asks something of the world, wherever that goes on. */
  act: Act
  circle: Circle
  icons: Icons
  sound: Sound
  settings: Settings
  applySettings: () => void
  restart: () => void
  goto: (x: number, z: number) => void
  /** Brings a mount of one's own to one's side. */
  callMount: () => void
  yaw: () => number
  /** The structure whose box is open. */
  onBuildChange: () => void
}

/** How the crafting window is divided. */
const SHELVES: [string, string[]][] = [['도구', ['도구']], ['무기', ['무기']], ['옷', ['옷']], ['갑옷', ['갑옷']], ['그 밖', ['요리', '염료', '제련']]]
const SLOTS_LEFT: GearSlot[] = ['head', 'body', 'hand']
const SLOTS_RIGHT: GearSlot[] = ['back', 'pack']
const fmt = (v: number) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString())
/** The numbers of a thing, and how they compare with what one wears now. */
export function statLine(st: Stats, than?: Stats): HTMLElement {
  const out = h('div', { class: 'stats' })
  for (const [k, name] of Object.entries(STAT_NAMES) as [keyof Stats, string][]) {
    const v = st[k] as number | undefined
    if (!v) continue
    const show = k === 'speed' ? `${Math.round(v * 100)}%` : k === 'reach' ? `${fmt(v)}m` : fmt(v)
    const old = than?.[k] as number | undefined
    const diff = than ? v - (old ?? 0) : 0
    out.append(h('span', null, `${name} `, h('b', { class: Math.abs(diff) > 0.05 ? (diff > 0 ? 'better' : 'worse') : '' }, show)))
  }
  if (st.glow) out.append(h('span', null, h('b', null, '밝음')))
  return out
}
/** What one can say without a word. */
const MIMES: [Mime | 'sit', string][] = [['sit', '앉기'], ['wave', '손 흔들기'], ['bow', '절하기'], ['dance', '춤추기'], ['clap', '손뼉 치기'], ['cheer', '환호하기'], ['laugh', '웃기'], ['lie', '눕기'], ['yield', '항복하기']]

/** What one finds once in a lifetime. */
const DEAR: ItemId[] = ['star', 'frostHeart', 'sunhorn', 'heartwood']

/** Something with things inside: a chest, a stall, or what a boat carries. */
interface Box {
  id: number
  bag: Bag
  own?: string
  s?: Struct
  boat?: Boat
}
export interface BuildState {
  on: boolean
  piece: PieceId | null
  mat: ItemId
  r: number
  remove: boolean
}

export class UI {
  private readonly host: Host
  private readonly hud: HTMLElement
  private readonly over: HTMLElement
  win: Win | null = null
  private panel: HTMLElement | null = null
  private portrait: Portrait | null = null
  private box: Box | null = null
  /** A field or a sign one is standing at. */
  private spot: Struct | null = null
  /** Whether one pays for what lies on somebody's stall. */
  private honest = true
  /** Who would see it if one put a hand into the box that is open. */
  private eyes: Player[] = []
  private eyesDue = 0
  readonly meet: Meet
  readonly atelier: Atelier
  private picked: { from: 'bag' | 'box' | GearSlot; i: number } | null = null
  private recipe: Recipe = RECIPES[0]
  private readonly picks = new Map<string, ItemId>()
  private tab: 'skills' | 'name' | 'notes' = 'skills'
  readonly build: BuildState = { on: false, piece: 'floor', mat: 'oak', r: 0, remove: false }
  private buildGroup: (typeof GROUPS)[number] = '집'
  private readonly mats = new Map<PieceId, ItemId>()
  private buildEl: HTMLElement | null = null
  private mapEl: HTMLElement | null = null
  private letterEl: HTMLElement | null = null
  private sayEl: HTMLElement | null = null
  private readonly map: MapPainter
  private view: View = 'land'
  private sig = ''
  private readonly el = {} as Record<'base' | 'hp' | 'food' | 'hpT' | 'foodT' | 'belt' | 'menu' | 'mini' | 'log' | 'news' | 'hint' | 'veil' | 'flash' | 'time' | 'place' | 'air' | 'warm' | 'others', HTMLElement>
  private miniC!: HTMLCanvasElement
  private miniDue = 0
  private newsTimer = 0
  private newsQueue: { title: string; text?: string; icon?: string }[] = []
  private hintTimer = 0
  private readonly menuBtns = new Map<string, HTMLElement>()
  private armed = 0
  onRoll: () => void = () => {}
  onArt: (s: Slot) => void = () => {}
  bars!: Bars
  private deck!: Deck
  reins!: Reins
  private asking!: Asking
  /** Who else is about, in short, and when to look again. */
  private others = ''
  private othersDue = 0
  onSay: (t: string) => void = () => {}

  constructor(host: Host) {
    this.host = host
    this.hud = document.getElementById('hud')!
    this.over = document.getElementById('over')!
    this.map = new MapPainter(host.w, host.me)
    this.meet = new Meet(host, this.hud, () => this.arrange())
    this.atelier = new Atelier(host, this.hud, { redraw: () => (this.sig = ''), hide: () => this.win === 'art' && this.hide(), hint: (t, sec) => this.hint(t, sec) })
    this.frame()
    this.receive()
  }
  /** Pictures out of a file or the clipboard, wherever they are let go. */
  private receive() {
    const app = document.getElementById('app')!
    const files = (d: DataTransfer | null) => !!d && [...d.types].includes('Files')
    const take = (d: DataTransfer | null) => {
      const f = [...(d?.files ?? [])].find((q) => q.type.startsWith('image/') || /\.svg$/i.test(q.name))
      if (!f || this.host.me.dead > 0 || app.classList.contains('quiet')) return false
      if (this.win !== 'art') this.openArt(null)
      void this.atelier.take(f)
      return true
    }
    let left = 0
    addEventListener('dragover', (e) => {
      if (!files(e.dataTransfer)) return
      app.classList.add('drop')
      clearTimeout(left)
      left = window.setTimeout(() => app.classList.remove('drop'), 250)
    })
    addEventListener('drop', (e) => {
      app.classList.remove('drop')
      if (files(e.dataTransfer) && !take(e.dataTransfer)) this.hint('그림 파일이 아닙니다')
    })
    addEventListener('paste', (e) => {
      if (!(e.target instanceof HTMLInputElement) && take(e.clipboardData)) e.preventDefault()
    })
  }

  // ------------------------------------------------------------------ the frame

  private frame() {
    const e = this.el
    const btn = (id: string, label: string, key: string, d: string, f: () => void) => {
      const b = h('button', { onclick: () => { this.host.sound.tick(); f() }, 'aria-pressed': 'false', title: `${label} (${key})`, 'aria-label': label }, svg(d), label)
      this.menuBtns.set(id, b)
      return b
    }
    e.hp = h('span')
    e.food = h('span')
    e.hpT = h('em', { class: 'num' })
    e.foodT = h('em', { class: 'num' })
    e.air = h('div', { class: 'meter thin air', role: 'img', 'aria-label': '숨', hidden: true }, h('span'), h('em', null, '숨'))
    e.warm = h('div', { class: 'meter thin', role: 'img', hidden: true }, h('span'), h('em'))
    e.belt = h('div', { class: 'belt' })
    e.base = h('div', { id: 'base' }, h('div', { class: 'vital' }, e.air, e.warm, h('div', { class: 'meter hp', role: 'img', 'aria-label': '체력' }, e.hp, e.hpT), h('div', { class: 'meter food', role: 'img', 'aria-label': '포만감' }, e.food, e.foodT)), e.belt)
    this.bars = new Bars(this.host.w, this.host.me, caps(this.host.settings.hands), (s) => this.onArt(s), () => this.onRoll())
    e.base.prepend(h('div', { class: 'above' }, this.bars.casting, this.bars.states), this.bars.arts)
    e.menu = h('nav', { id: 'menu', 'aria-label': '창' },
      btn('bag', '가방', 'I', SVG.bag, () => this.toggle('bag')),
      btn('craft', '만들기', 'C', SVG.craft, () => this.toggle('craft')),
      btn('build', '짓기', 'B', SVG.build, () => this.setBuild(!this.build.on)),
      btn('art', '그림', 'U', SVG.art, () => this.toggle('art')),
      btn('me', '기록', 'K', SVG.me, () => this.toggle('me')),
      btn('say', '말', 'V', SVG.say, () => this.talk()),
      btn('map', '지도', 'M', SVG.map, () => this.toggleMap()),
      btn('set', '설정', 'Esc', SVG.gear, () => this.toggle('set')))
    this.miniC = h('canvas')
    e.time = h('p')
    e.place = h('b')
    e.others = h('button', { class: 'others', 'aria-pressed': 'false', hidden: true, onclick: () => { this.host.sound.tick(); this.toggle('folk') } }, svg(SVG.folk), h('b', { class: 'num' }))
    this.menuBtns.set('folk', e.others)
    e.mini = h('div', { id: 'mini' }, h('button', { 'aria-label': '지도 열기', onclick: () => this.toggleMap() }, this.miniC), e.others, e.place, e.time)
    e.log = h('div', { id: 'log', 'aria-live': 'polite' })
    e.news = h('div', { id: 'news', role: 'status' })
    e.hint = h('div', { id: 'hint', role: 'status' })
    e.veil = h('div', { id: 'veil' })
    e.flash = h('div', { id: 'flash' })
    this.deck = new Deck(this.host, (b) => this.openHold(b))
    this.reins = new Reins(this.host, (t) => this.hint(t, 3.5))
    this.asking = new Asking(this.host, (why) => this.hint(why))
    this.hud.append(e.flash, e.log, this.deck.el, this.reins.el, this.reins.gauge, e.base, e.menu, e.mini, this.bars.target, e.news, e.hint, this.asking.el, e.veil)
  }
  show(on: boolean) {
    document.getElementById('app')!.classList.toggle('quiet', !on)
  }

  /** Called every frame. */
  update(dt: number, dead: number) {
    const { w, me } = this.host
    const e = this.el
    const hp = Math.max(0, me.hp)
    const max = maxHp(me)
    e.hp.style.transform = `scaleX(${Math.min(1, hp / max)})`
    e.food.style.transform = `scaleX(${me.food / 100})`
    const t1 = `${Math.ceil(hp)} / ${Math.round(max)}`
    const t2 = `포만 ${Math.round(me.food)}`
    if (e.hpT.textContent !== t1) e.hpT.textContent = t1
    if (e.foodT.textContent !== t2) e.foodT.textContent = t2
    e.hp.parentElement!.classList.toggle('low', hp < max * 0.3 && hp > 0)
    e.food.parentElement!.classList.toggle('low', me.food < 12)
    // What only matters now and then is only shown then.
    e.air.hidden = me.breath > BREATH - 1
    if (!e.air.hidden) {
      ;(e.air.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, me.breath / BREATH)})`
      e.air.classList.toggle('low', me.breath < BREATH * 0.3)
    }
    const cold = me.warm < 0
    const hard = Math.abs(me.warm)
    e.warm.hidden = hard < 26
    if (!e.warm.hidden) {
      ;(e.warm.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, hard / 100)})`
      e.warm.classList.toggle('cold', cold)
      e.warm.classList.toggle('low', hard > 76)
      const t = cold ? (hard > 82 ? '얼어붙는 중' : '추위') : hard > 82 ? '타들어 가는 중' : '더위'
      if (e.warm.lastElementChild!.textContent !== t) e.warm.lastElementChild!.textContent = t
    }
    album.tick()
    this.atelier.tick()
    const sig = this.signature(dt)
    if (sig !== this.sig) {
      this.sig = sig
      this.drawBelt()
      this.redraw()
    }
    if (this.portrait) this.portrait.draw(dt, me.gear)
    this.miniDue -= dt
    if (this.miniDue < 0) {
      this.miniDue = 0.1
      this.map.mini(this.miniC, me, this.host.yaw(), w.hour)
      const hr = w.hour
      const part = hr < 4.5 ? '깊은 밤' : hr < 6.5 ? '새벽' : hr < 11 ? '아침' : hr < 14 ? '한낮' : hr < 17.5 ? '오후' : hr < 20 ? '해질녘' : '밤'
      const text = `${w.day + 1}일째 ${w.gloom && hr > 5 && hr < 20 ? '해 없는 낮' : part}`
      if (e.time.textContent !== text) e.time.textContent = text
      const name = seaAt(w, me.x, me.z) ?? (me.place ? PLACES[me.place].name : '')
      if (e.place.textContent !== name) e.place.textContent = name
      if (this.mapEl) this.map.full(this.mapEl.querySelector('canvas')!, me, this.view)
    }
    if (this.newsTimer > 0) {
      this.newsTimer -= dt
      if (this.newsTimer <= 0) e.news.classList.remove('on')
    } else if (this.newsQueue.length) {
      this.newsTimer -= dt
      if (this.newsTimer < -0.45) this.popNews()
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt
      if (this.hintTimer <= 0) e.hint.classList.remove('on')
    }
    const room = !this.build.on && (!this.meet.page || this.meet.page === 'pocket')
    this.deck.update(dt, room)
    this.reins.update(dt, room)
    const at = this.box?.s ?? this.spot
    if (this.box?.boat && me.aboard !== this.box.id) this.close()
    else if (at && !this.atelier.desk) {
      const s = this.host.w.structs.get(at.id)
      if (!s || Math.hypot(s.x - me.x, s.z - me.z) > 3.4 || (this.box && shut(w, me, s))) this.close()
      else if ((at.own || this.box?.own) && (this.eyesDue -= dt) < 0) {
        this.eyesDue = 0.2
        this.eyes = watchers(w, me)
      }
    }
    this.asking.update()
    // What two people lay out for each other is on the table for both at the same time.
    const partner = me.swap && this.meet.page !== 'swap' && !this.meet.left(me.swap.with) ? mate(w, me.swap.with) : null
    if (partner) {
      this.face()
      this.meet.barter(partner)
    }
    this.meet.update(dt)
    if ((this.othersDue -= dt) < 0) {
      this.othersDue = 0.5
      this.count()
    }
    void dead
  }
  /** How many are here, beside the map. */
  private count() {
    const { w, circle: c } = this.host
    const e = this.el.others
    e.hidden = c.open() === null
    if (e.hidden) return
    const n = company(w).length
    const isles = c.isles().length
    const text = n > 1 ? String(n) : ''
    if (e.lastElementChild!.textContent !== text) e.lastElementChild!.textContent = text
    e.classList.toggle('call', n < 2 && isles > 0)
    const label = `사람들 (P)${n > 1 ? `: ${n}명이 함께 있습니다` : isles ? `: 열려 있는 섬 ${isles}곳` : ''}`
    if (e.title !== label) {
      e.title = label
      e.setAttribute('aria-label', label)
    }
    if (this.win === 'folk') this.others = circleSign(this.host)
  }
  private signature(dt: number) {
    const { me, w } = this.host
    let s = titleOf(me.skills) + me.name + me.notes.length
    for (const q of me.bag) s += q ? `${q.id}${q.n}${q.make ? q.make.q + q.make.parts.join('') + (q.make.dye ?? '') + (q.make.art ? q.make.art + gallery.rev : '') : ''},` : ','
    for (const q of Object.values(me.gear)) s += q ? q.id + (q.make?.parts.join('') ?? '') + (q.make?.dye ?? '') + (q.make?.q ?? '') : '-'
    if (this.win === 'craft') s += [...w.stations(me)].join()
    if (this.win === 'me') for (const k of SKILL_IDS) s += me.skills[k]
    if (this.box) for (const q of this.box.bag) s += q ? q.id + q.n + (q.make?.art ? q.make.art + gallery.rev : '') : '-'
    if (this.win === 'art') s += this.atelier.sign(dt)
    if (this.box?.own) s += this.eyes.map((q) => q.id).join() + this.honest
    if (this.box?.s) s += this.box.s.lock?.by ?? '-'
    if (this.win === 'me' && this.tab === 'name') s += JSON.stringify(me.deeds) + w.tales.length + (w.tales.at(-1)?.text ?? '')
    if (this.win === 'board') s += w.pins.length + (w.pins.at(-1)?.text ?? '')
    if (this.win === 'folk') s += this.others
    return s
  }
  private redraw() {
    if (this.win) this.drawWin()
    if (this.build.on) this.drawBuild()
  }
  refresh() {
    this.sig = ''
  }

  // ------------------------------------------------------------------- messages

  /** Adds a line at the lower left. Equal things add up. */
  log(text: string, o: { icon?: string; skill?: boolean; key?: string; n?: number; by?: string } = {}) {
    const box = this.el.log
    if (o.key) {
      const had = [...box.children].find((c) => (c as HTMLElement).dataset.key === o.key && !c.classList.contains('old')) as HTMLElement | undefined
      if (had) {
        const n = Number(had.dataset.n) + (o.n ?? 0)
        had.dataset.n = String(n)
        had.querySelector('span')!.textContent = o.n === undefined ? text : `${text} ${n}`
        box.append(had)
        this.fade(had)
        return
      }
    }
    const line = h('div', { class: o.by ? 'said' : o.skill ? 'skill' : '' }, o.icon ? h('img', { src: o.icon, alt: '' }) : null, h('span', null, o.by ? h('b', null, o.by) : null, o.n ? `${text} ${o.n}` : text))
    if (o.key) {
      line.dataset.key = o.key
      line.dataset.n = String(o.n ?? 1)
    }
    box.append(line)
    while (box.children.length > 7) box.firstChild!.remove()
    // What somebody has said is read again.
    this.fade(line, o.by ? 13000 : 5200)
  }
  private fade(e: HTMLElement, ms = 5200) {
    clearTimeout(Number(e.dataset.a))
    clearTimeout(Number(e.dataset.b))
    e.dataset.a = String(setTimeout(() => e.classList.add('old'), ms))
    e.dataset.b = String(setTimeout(() => e.remove(), ms + 900))
  }
  news(title: string, text?: string, icon?: string) {
    this.newsQueue.push({ title, text, icon })
    if (this.newsTimer <= -0.45 || (this.newsTimer <= 0 && !this.el.news.classList.contains('on'))) this.popNews()
  }
  private popNews() {
    const n = this.newsQueue.shift()
    if (!n) return
    this.el.news.replaceChildren(...[n.icon ? h('img', { src: n.icon, alt: '' }) : null, h('b', null, n.title), n.text ? h('span', null, n.text) : null].filter((q): q is HTMLImageElement | HTMLElement => q !== null))
    this.el.news.classList.add('on')
    this.newsTimer = 3.1
  }
  hint(text: string, sec = 2.4) {
    this.el.hint.textContent = text
    this.el.hint.classList.add('on')
    this.hintTimer = sec
  }
  hurt(k: number) {
    this.atelier.desk?.alarm()
    this.el.flash.animate([{ opacity: Math.min(1, 0.35 + k) }, { opacity: 0 }], { duration: 480, easing: 'ease-out' })
  }
  /** Both throws of the dice, side by side. */
  dice(mine: [number, number], his: [number, number], who: string) {
    document.getElementById('dice')?.remove()
    const spots: [number, number][][] = [[[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]]
    const cube = (n: number, i: number) => {
      const e = draw('svg', { viewBox: '-20 -20 40 40', style: `animation-delay:${i * 0.09}s` }, draw('rect', { x: -17, y: -17, width: 34, height: 34, rx: 7 }), ...spots[n - 1].map(([x, y]) => draw('circle', { cx: x * 9, cy: y * 9, r: n === 1 ? 5.4 : 3.6 })))
      return e
    }
    const side = (name: string, two: [number, number], k: number) => h('div', { class: two[0] + two[1] > (k ? mine : his)[0] + (k ? mine : his)[1] ? 'won' : '' }, h('span', null, cube(two[0], k * 2), cube(two[1], k * 2 + 1)), h('b', null, `${name} ${two[0] + two[1]}`))
    const el = h('div', { id: 'dice', role: 'status' }, side('나', mine, 0), side(who, his, 1))
    // Above the one who throws, so that both faces and numbers can be seen.
    const talk = document.getElementById('talk')
    const face = talk?.querySelector('.face') ?? talk
    if (face) el.style.bottom = `${Math.round(innerHeight - face.getBoundingClientRect().top + 14)}px`
    this.hud.append(el)
    setTimeout(() => el.classList.add('off'), 3400)
    setTimeout(() => el.remove(), 4000)
  }
  veil(on: boolean, title = '', text = '', sleep = false) {
    const v = this.el.veil
    v.classList.toggle('on', on)
    v.classList.toggle('sleep', sleep)
    if (on) v.replaceChildren(h('b', null, title), h('p', null, text))
  }
  letter(title: string, text: string) {
    this.letterEl?.remove()
    const shut = () => {
      this.letterEl?.remove()
      this.letterEl = null
    }
    this.letterEl = h('div', { id: 'letter', role: 'dialog', 'aria-label': title, onclick: (e: Event) => e.target === this.letterEl && shut() }, h('article', null, h('h2', null, title), h('p', null, text), h('button', { class: 'soft', onclick: shut }, '접어 넣기')))
    this.hud.append(this.letterEl)
    this.letterEl.querySelector('button')!.focus()
  }

  // ------------------------------------------------------------------- windows

  /** Closes whatever is on top. Returns false when there was nothing. */
  close(): boolean {
    if (this.atelier.desk) {
      this.atelier.desk.finish()
      return true
    }
    if (this.hush()) return true
    if (this.letterEl) {
      this.letterEl.remove()
      this.letterEl = null
      return true
    }
    if (this.meet.page) {
      this.meet.close()
      return true
    }
    if (this.mapEl) {
      this.toggleMap()
      return true
    }
    if (this.win) {
      this.hide()
      return true
    }
    if (this.build.on) {
      this.setBuild(false)
      return true
    }
    return false
  }
  private hide() {
    this.panel?.remove()
    this.panel = null
    this.portrait?.dispose()
    this.portrait = null
    if (this.win) this.menuBtns.get(this.win)?.setAttribute('aria-pressed', 'false')
    this.win = null
    this.picked = null
    if (this.box) this.host.sound.open()
    this.box = null
    this.spot = null
    this.host.onBuildChange()
  }
  toggle(w: Win) {
    if (this.win === w && !this.box) return this.hide()
    if (w === 'art') return this.openArt(null)
    if (w === 'folk') {
      if (this.host.circle.open() === null) return this.hint('여기서는 다른 사람을 만날 수 없습니다')
      this.others = circleSign(this.host)
    }
    this.openWin(w)
  }
  openWin(w: Win) {
    // Nothing to be done with one's things until one wakes again.
    if (this.host.me.dead > 0 && w !== 'set') return
    this.hush()
    this.hide()
    this.meet.close()
    if (this.mapEl) this.toggleMap()
    if (this.build.on) this.setBuild(false)
    this.win = w
    this.menuBtns.get(w)?.setAttribute('aria-pressed', 'true')
    this.sig = ''
  }
  openBox(s: Struct) {
    this.openWin('bag')
    const own = whose(s, this.host.me)
    this.box = { id: s.id, bag: s.box!, own, s }
    this.honest = true
    this.eyes = own ? watchers(this.host.w, this.host.me) : []
    this.host.sound.open()
  }
  /** What lies below deck. */
  openHold(b: Boat) {
    if (this.box?.id === b.id) return this.hide()
    this.openWin('bag')
    this.box = { id: b.id, bag: b.hold, boat: b }
    this.host.sound.open()
  }
  /** One's own drawings, and what one can paint them on. */
  openArt(at: Struct | null) {
    if (this.host.me.dead > 0) return
    this.openWin('art')
    this.spot = at
    this.atelier.open(at)
  }
  /** Whether a sheet of paper lies over everything else. */
  get drawing() {
    return !!this.atelier.desk
  }
  /** What to sow in a bare field, or what to write on a sign. */
  openSpot(s: Struct) {
    this.openWin(s.piece === 'sign' ? 'sign' : 'plot')
    this.spot = s
  }
  /** The notice board of the village. */
  openBoard(s: Struct) {
    this.openWin('board')
    this.spot = s
    this.host.sound.read()
  }
  /** Turns to somebody. Everything else is put away. */
  private face() {
    this.hush()
    this.hide()
    if (this.mapEl) this.toggleMap()
    if (this.build.on) this.setBuild(false)
  }
  talkTo(q: Player, o: { arrest?: boolean; page?: 'trade' } = {}) {
    this.face()
    this.meet.talk(q, o)
  }
  pocketOf(q: Player) {
    this.face()
    this.meet.pocket(q)
  }
  /** Somebody else who plays. */
  mateWith(q: Player) {
    this.face()
    this.meet.mate(q)
  }
  /** Says yes or no to what one has been asked. */
  answer(yes: boolean): boolean {
    return this.asking.answer(yes)
  }
  /** What stands at the lower edge gives way to a talk and to building. */
  private arrange() {
    const talk = !!this.meet.page && this.meet.page !== 'pocket'
    this.el.base.hidden = this.el.menu.hidden = talk || this.build.on
    document.getElementById('app')!.classList.toggle('meet', talk)
  }
  get openChest() {
    return this.box?.s?.id ?? -1
  }
  /** Shows what can be made at a place. */
  openCraft(group: string) {
    this.recipe = RECIPES.find((r) => r.group === group) ?? this.recipe
    this.openWin('craft')
  }

  private shell(title: string, ...kids: (Kid | Kid[])[]) {
    const old = this.panel?.querySelector('.body')
    const top = old?.scrollTop ?? 0
    const p = h('section', { class: 'panel', 'aria-label': title }, h('header', null, h('h2', null, title), h('button', { class: 'close', 'aria-label': '닫기', onclick: () => this.hide() }, svg(SVG.x))), h('div', { class: 'body' }, ...kids))
    if (this.panel) this.panel.replaceWith(p)
    else this.hud.append(p)
    this.panel = p
    p.querySelector('.body')!.scrollTop = top
  }
  private drawWin() {
    if (this.dragging) return
    if (this.win === 'bag') this.drawBag()
    else if (this.win === 'craft') this.drawCraft()
    else if (this.win === 'art') this.shell(...this.atelier.draw())
    else if (this.win === 'me') this.drawMe()
    else if (this.win === 'plot') this.drawPlot()
    else if (this.win === 'folk') this.shell('사람들', ...drawCircle(this.host, () => { this.others = circleSign(this.host); this.sig = '' }))
    else if (this.win === 'sign' && !this.panel) this.drawSign()
    else if (this.win === 'board') this.drawBoard()
    else if (this.win === 'set' && !this.panel) this.drawSet()
  }

  // ----------------------------------------------------------------------- slots

  private dragging: { from: 'bag' | 'box' | GearSlot; i: number; img: HTMLElement | null; x: number; y: number } | null = null
  private lastTap = { key: '', t: 0 }

  private slot(s: Stack | null, from: 'bag' | 'box' | GearSlot, i: number, key?: string, price?: number): HTMLElement {
    const on = this.picked && this.picked.from === from && this.picked.i === i
    const b = h('button', {
      class: `slot${on ? ' sel' : ''}${s?.make && s.make.q > 1 ? ` q${s.make.q}` : ''}`, 'data-from': from, 'data-i': i, 'aria-label': s ? `${nameOf(s)} ${s.n}개` : '빈 칸',
    }, s ? h('img', { src: this.host.icons.item(s), alt: '', draggable: false }) : null, s && s.n > 1 ? h('span', { class: 'n' }, s.n) : null, key ? h('span', { class: 'k' }, key) : null, price ? h('span', { class: 'v' }, price) : null)
    b.addEventListener('pointerdown', (e) => this.slotDown(e, s, from, i))
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      this.quick(from, i)
    })
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && s && !this.dragging) this.tell(s, from, i)
    })
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.quick(from, i)
    })
    return b
  }
  private slotDown(e: PointerEvent, s: Stack | null, from: 'bag' | 'box' | GearSlot, i: number) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    if (!s) return
    const d = { from, i, img: null as HTMLElement | null, x: e.clientX, y: e.clientY }
    this.dragging = d
    const move = (q: PointerEvent) => {
      if (!d.img && Math.hypot(q.clientX - d.x, q.clientY - d.y) > 7) {
        d.img = h('img', { class: 'drag', src: this.host.icons.item(s), alt: '' })
        document.body.append(d.img)
      }
      if (d.img) {
        d.img.style.left = `${q.clientX}px`
        d.img.style.top = `${q.clientY}px`
        document.querySelectorAll('.slot.over').forEach((o) => o.classList.remove('over'))
        ;(document.elementFromPoint(q.clientX, q.clientY)?.closest('.slot') as HTMLElement | null)?.classList.add('over')
      }
    }
    const stop = (q: PointerEvent) => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', stop)
      removeEventListener('pointercancel', stop)
      this.dragging = null
      document.querySelectorAll('.slot.over').forEach((o) => o.classList.remove('over'))
      if (d.img) {
        d.img.remove()
        if (q.type === 'pointerup') this.drop(d.from, d.i, document.elementFromPoint(q.clientX, q.clientY))
      } else if (q.type === 'pointerup') this.tap(from, i)
      this.sig = ''
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', stop)
    addEventListener('pointercancel', stop)
  }
  private tap(from: 'bag' | 'box' | GearSlot, i: number) {
    const now = performance.now()
    const key = from + i
    const twice = this.lastTap.key === key && now - this.lastTap.t < 380
    this.lastTap = { key: twice ? '' : key, t: now }
    // With a box open, one press sends a thing across.
    if (this.box && (from === 'bag' || from === 'box')) return this.across(from, i)
    if (this.win !== 'bag' || twice) {
      this.quick(from, i)
      return
    }
    this.picked = { from, i }
    this.host.sound.tick()
  }
  /** Into the open box or out of it. What is not one's own is bought or stolen. */
  private across(from: 'bag' | 'box', i: number, to?: number) {
    const { act, sound } = this.host
    const { own } = this.box!
    const at = this.place!
    if (from === 'bag') {
      act('carry', [at, 'in', i, to ?? null])
    } else if (!own) {
      act('carry', [at, 'out', i, to ?? null])
    } else if (this.pays) {
      return act('buy', [this.box!.id, i], (why) => {
        this.sig = ''
        if (!why) return sound.coins()
        this.hint(why)
        sound.no()
      })
    } else {
      act('loot', [this.box!.id, i])
      sound.pilfer()
    }
    sound.pop()
    this.sig = ''
  }
  /** What is open, by name. */
  private get place(): Place | null {
    return this.box && [this.box.boat ? 'b' : 's', this.box.id]
  }
  /** What one is looking into: a box, a hold, or somebody's bag. */
  get inside(): Place | ['p', string] | 0 {
    return this.meet.who?.mind ? ['p', this.meet.who.id] : (this.place ?? 0)
  }
  private get pays() {
    return this.honest && this.box?.s?.piece === 'stall' && !!this.box.own
  }
  /** Uses, wears or takes off. */
  quick(from: 'bag' | 'box' | GearSlot, i: number) {
    const { act, me, sound } = this.host
    if (from === 'box') this.across('box', i)
    else if (from === 'bag') {
      const s = me.bag[i]
      if (!s) return
      if (this.box) this.across('bag', i)
      else {
        const d = item(s.id)
        const art = asArt(s)
        if (art) return this.atelier.look(art)
        if (d.kind === 'mat') return
        act('useSlot', [i])
        if (d.slot) sound.pop()
      }
    } else {
      act('takeOff', [from])
      sound.pop()
    }
    this.sig = ''
  }
  private drop(from: 'bag' | 'box' | GearSlot, i: number, at: Element | null) {
    const { act, sound } = this.host
    const to = at?.closest('.slot') as HTMLElement | null
    if (to) {
      const tf = to.dataset.from as 'bag' | 'box' | GearSlot
      const ti = Number(to.dataset.i)
      if (from === 'bag' && tf === 'bag') act('move', [i, ti])
      else if (from === 'bag' && tf === 'box') return this.across('bag', i, ti)
      else if (from === 'box' && tf === 'bag') return this.across('box', i, ti)
      else if (from === 'box' && tf === 'box') {
        if (this.box!.own) return
        act('tidy', [this.place!, i, ti])
      } else if (from === 'bag') act('useSlot', [i])
      else if (tf === 'bag') act('takeOff', [from as GearSlot])
      sound.pop()
    } else if (!at?.closest('.panel, #base, #menu') && from === 'bag') {
      act('putDown', [i])
      sound.pop()
    }
  }
  private drawBelt() {
    const n = 8
    this.el.belt.replaceChildren(...this.host.me.bag.slice(0, n).map((s, i) => this.slot(s, 'bag', i, String(i + 1))))
  }

  // ------------------------------------------------------------------------- bag

  private describe(s: Stack, from: 'bag' | 'box' | GearSlot, i: number): Kid[] {
    const { me, act: ask, sound } = this.host
    const d = item(s.id)
    const st = statsOf(s)
    const worn = d.slot && from === 'bag' ? me.gear[d.slot] : null
    const acts = h('div', { class: 'line' })
    const act = (label: string, f: () => void) => acts.append(h('button', { class: 'chip', onclick: () => { f(); sound.pop(); this.sig = '' } }, label))
    if (from === 'bag' && !this.box) {
      if (d.slot) act('입기', () => ask('useSlot', [i]))
      else if (d.kind === 'food') act('먹기', () => ask('useSlot', [i]))
      else if (d.heal) act('감기', () => ask('useSlot', [i]))
      else if (s.id === 'painting') act('크게 보기', () => this.atelier.look(asArt(s) as Art))
      else if (d.kind === 'use' && d.dye !== undefined) for (const g of ['body', 'back', 'head', 'pack'] as GearSlot[]) if (me.gear[g]?.make) act(`${item(me.gear[g]!.id).name} 물들이기`, () => ask('dye', [i, g]))
      act('내려놓기', () => ask('putDown', [i]))
    } else if (from !== 'box' && from !== 'bag') act('벗기', () => ask('takeOff', [from]))
    if (d.slot === 'hand') acts.querySelector('button')?.replaceChildren(from === 'bag' ? '들기' : '내리기')
    const by = s.make?.by ? `${s.make.by} ${s.id === 'painting' ? '그림' : '만듦'}` : ''
    const parts = s.make && !DISHES.includes(s.id) ? [...new Set(s.make.parts)].map((p) => item(p).name).join(', ') : ''
    return [
      h('h3', null, nameOf(s)),
      Object.keys(st).length ? statLine(st, worn ? statsOf(worn) : undefined) : null,
      h('p', null, d.desc, parts || s.id === 'painting' ? h('br') : null, parts ? `${parts}${by ? `. ${by}` : ''}` : s.id === 'painting' ? by : null),
      acts.children.length ? acts : null,
    ]
  }
  private tell(s: Stack, from: 'bag' | 'box' | GearSlot, i: number) {
    const e = this.panel?.querySelector('.info')
    if (e && this.win === 'bag') e.replaceChildren(...(this.describe(s, from, i).filter(Boolean) as Node[]))
  }
  private drawBag() {
    const { me } = this.host
    if (this.box) return this.drawBox(this.box)
    const p = this.picked
    const s = p ? (p.from === 'bag' ? me.bag[p.i] : p.from === 'box' ? null : me.gear[p.from]) : null
    let canvas = this.panel?.querySelector('canvas') as HTMLCanvasElement | null
    if (!canvas || !this.portrait) {
      this.portrait?.dispose()
      canvas = h('canvas', { 'aria-label': '내 모습' })
      this.portrait = new Portrait(canvas, me.look)
      let x = 0
      canvas.addEventListener('pointerdown', (e) => {
        x = e.clientX
        canvas!.setPointerCapture(e.pointerId)
      })
      canvas.addEventListener('pointermove', (e) => {
        if (!e.buttons || !this.portrait) return
        this.portrait.turn += (e.clientX - x) * 0.014
        x = e.clientX
      })
    }
    const side = (list: GearSlot[]) => h('div', { class: 'side' }, list.map((g) => h('div', null, this.slot(me.gear[g], g, 0), SLOT_NAMES[g])))
    const armor = this.host.w.armor(me)
    this.shell('가방',
      h('div', { class: 'wear' }, side(SLOTS_LEFT), canvas, h('div', { class: 'side' }, side(SLOTS_RIGHT), h('div', null, h('b', { class: 'num' }, fmt(armor)), '방어'))),
      h('div', { class: 'info' }, ...(s ? this.describe(s, p!.from, p!.i) : [h('p', null, me.bag.some(Boolean) ? '물건을 누르면 자세히 보입니다. 두 번 누르면 쓰거나 입고, 밖으로 끌면 내려놓습니다.' : '아직 아무것도 없습니다. 모래 위에 뭔가 보일지도 모릅니다.')])),
      h('div', { class: 'grid' }, me.bag.map((q, i) => this.slot(q, 'bag', i))))
  }

  private drawBox(b: Box) {
    const { me, w, act, sound } = this.host
    const stall = b.s?.piece === 'stall'
    const { s: at } = b
    const by = at && !b.own && !mine(me, at) ? nameFor(w, at.by ?? 'me') : ''
    const name = b.own === 'village' ? '마을' : b.own === 'raider' ? '약탈자' : b.own ? (personOf(b.own)?.name ?? nameFor(w, b.own)) : by
    const eyes = this.eyes.filter((q) => (b.own === 'raider' ? q.band === 'raider' : q.band === 'settler'))
    const note = b.own
      ? h('p', { class: `eyes ${this.pays ? '' : eyes.length ? 'bad' : 'good'}` }, this.pays ? '값은 이 안에 두고 갑니다.' : `꺼내면 훔치는 것이 됩니다. ${eyes.length ? `보는 눈: ${eyes.map((q) => q.name).join(', ')}` : '보는 눈이 없습니다'}`)
      : h('p', { class: 'empty' }, stall ? '지나는 섬사람이 마음에 드는 것을 사 갑니다. 셈은 조개돈으로 여기 두고 갑니다.' : at?.lock ? `${nameOf(at.lock.with)}가 채워져 있어 당신만 열 수 있습니다.` : by ? '열려 있는 상자입니다. 누르면 반대쪽으로 옮겨집니다.' : '누르면 반대쪽으로 옮겨집니다.')
    // A lock of one's own, on or off.
    const turn = (what: 'fasten' | 'loosen') => () => act(what, [b.id], (why) => {
      if (why) {
        this.hint(why)
        sound.no()
      }
      this.sig = ''
    })
    const lock = at?.lock?.by === me.id ? h('button', { class: 'chip', onclick: turn('loosen') }, '자물쇠 풀기') : at && !at.lock && at.piece === 'chest' && !at.own && mine(me, at) && w.count(me, 'lock') ? h('button', { class: 'chip', onclick: turn('fasten') }, '자물쇠 채우기') : null
    this.shell(b.boat ? `${hullName(b.boat)}의 짐칸` : `${name ? `${name}의 ` : ''}${PIECES[b.s!.piece].name}`,
      stall && b.own ? h('div', { class: 'tabs' }, ([[true, '셈하고 가져가기'], [false, '그냥 가져가기']] as [boolean, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(this.honest === v), onclick: () => { this.honest = v; sound.tick(); this.sig = '' } }, n))) : null,
      h('div', { class: 'grid' }, b.bag.map((s, i) => this.slot(s, 'box', i, undefined, stall && s && s.id !== 'coin' ? (this.pays ? tagged(s, 1) : b.own ? undefined : Math.max(1, Math.round(worth(s)))) : undefined))),
      note, lock ? h('div', { class: 'line' }, lock) : null, h('div', { class: 'grid' }, me.bag.map((s, i) => this.slot(s, 'bag', i))))
  }
  /** What the village has to say, and slips of paper that anybody can pin beside it. */
  private drawBoard() {
    const { me, w, act, sound } = this.host
    const slips = w.pins.length ? [...w.pins].reverse().map((q) => h('li', { class: q.by === me.id ? 'own' : '' }, h('q', null, q.text), h('small', null, `${q.name}, ${Math.floor(q.day) + 1}일째`))) : [h('li', { class: 'none' }, '아직 아무도 쪽지를 꽂지 않았습니다.')]
    const had = this.panel?.querySelector('.pins')
    // Somebody may be writing just now.
    if (had) return had.replaceChildren(...slips)
    const input = h('input', { maxLength: 60, placeholder: '다음에 올 사람에게 남길 말', 'aria-label': '쪽지에 적을 말' })
    const done = () => {
      if (!input.value.trim()) return
      act('post', [input.value])
      sound.read()
      input.value = ''
    }
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing) return
      if (e.key === 'Enter') done()
      else if (e.key === 'Escape') this.hide()
    })
    this.shell('마을 알림판', h('p', { class: 'notice' }, board(w, me)), h('h3', null, '꽂힌 쪽지'), h('ul', { class: 'pins' }, slips), h('div', { class: 'maker sign' }, input), h('button', { class: 'go', onclick: done }, '꽂아 두기'))
  }

  /** What can go into the ground, and how long it takes. */
  private drawPlot() {
    const { me, w, act, icons, sound } = this.host
    const s = this.spot
    if (!s) return
    const ids = (Object.keys(CROPS) as ItemId[]).sort((a, b) => Number(w.count(me, b) > 0) - Number(w.count(me, a) > 0))
    this.shell('무엇을 심을까', h('p', { class: 'empty' }, '하나를 심으면 옆 이랑까지 이어서 심습니다. 울타리가 없으면 사슴과 토끼가 먼저 먹습니다.'),
      h('div', { class: 'recipes' }, ids.map((id) => {
        const n = w.count(me, id)
        return h('button', { class: n ? '' : 'cannot', disabled: !n, onclick: () => {
          sound.tick()
          this.hide()
          act('sow', [s.id, id])
        } }, h('img', { src: icons.kind(id), alt: '' }), item(id).name, h('small', null, n ? `${n}개` : '없음', ` · ${CROPS[id]!.days >= 1.2 ? '하루 반' : CROPS[id]!.days >= 0.95 ? '하루' : '한나절 남짓'}`))
      })))
  }
  private drawSign() {
    const { act, sound } = this.host
    const s = this.spot
    if (!s) return
    const input = h('input', { maxLength: 40, value: s.text ?? '', placeholder: '여기 적을 말', 'aria-label': '팻말에 적을 말' })
    const done = () => {
      act('write', [s.id, input.value])
      sound.read()
      this.hide()
    }
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing) return
      if (e.key === 'Enter') done()
      else if (e.key === 'Escape') this.hide()
    })
    this.shell('팻말', h('div', { class: 'maker sign' }, input), h('button', { class: 'go', onclick: done }, '적어 두기'), h('button', { class: 'soft', onclick: () => {
      sound.tick()
      this.openArt(s)
    } }, s.art ? '그려진 그림 보기' : '글 대신 그림 그리기'))
    input.focus()
  }

  // ---------------------------------------------------------------------- crafting

  private matches(sl: Recipe['slots'][number]): ItemId[] {
    return (Object.keys(ITEMS) as ItemId[]).filter((id) => (sl.id ? id === sl.id : item(id).tags?.includes(sl.tag!)))
  }
  /** What to use for each part: what was chosen before, or the best at hand. */
  private choose(r: Recipe): ItemId[] {
    const { me, w } = this.host
    const used = new Map<ItemId, number>()
    return r.slots.map((sl, k) => {
      const all = this.matches(sl)
      const has = (id: ItemId) => w.count(me, id) - (used.get(id) ?? 0) >= sl.n
      const worth = (id: ItemId) => {
        const d = item(id)
        // What one finds once in a lifetime is only used when asked for.
        return (DEAR.includes(id) ? -99 : 0) + (sl.tag === 'head' ? (r.id === 'pick' ? d.hard! : d.sharp!) : sl.tag === 'hide' ? d.hard! : sl.tag === 'handle' ? (d.hard ?? 0.4) : sl.tag === 'food' ? d.fill! : 1 / item(id).name.length)
      }
      const own = this.picks.get(r.id + k)
      let id = own && all.includes(own) && (has(own) || !all.some(has)) ? own : undefined
      if (!id) id = all.filter(has).sort((a, b) => worth(b) - worth(a))[0] ?? all.filter((q) => w.count(me, q) > 0).sort((a, b) => w.count(me, b) - w.count(me, a))[0] ?? all[0]
      used.set(id, (used.get(id) ?? 0) + sl.n)
      return id
    })
  }
  private enough(r: Recipe, picks: ItemId[]): boolean {
    const need = new Map<ItemId, number>()
    r.slots.forEach((s, i) => need.set(picks[i], (need.get(picks[i]) ?? 0) + s.n))
    return [...need].every(([id, n]) => this.host.w.count(this.host.me, id) >= n)
  }
  private outcome(r: Recipe, picks: ItemId[]): Stack {
    const id = r.id === 'dye' ? (({ flowerRed: 'dyeRed', flowerBlue: 'dyeBlue', flowerYellow: 'dyeYellow', flowerMoon: 'dyeMoon' } as Partial<Record<ItemId, ItemId>>)[picks[0]] ?? 'dyeRed') : r.out
    const made = item(id).kind === 'gear' || DISHES.includes(id)
    return { id, n: 1, make: made ? { parts: picks, q: 1, by: '' } : undefined }
  }
  private drawCraft() {
    const { me, w, act, icons, sound } = this.host
    const here = w.stations(me)
    const r = this.recipe
    const picks = this.choose(r)
    const out = this.outcome(r, picks)
    const near = !r.station || here.has(r.station)
    const ok = near && this.enough(r, picks)
    const slot = item(out.id).slot
    const worn = slot ? me.gear[slot] : null
    const able = (q: Recipe) => (!q.station || here.has(q.station)) && this.enough(q, this.choose(q))
    const shelf = SHELVES.find(([, gs]) => gs.includes(r.group)) ?? SHELVES[0]
    this.shell('만들기',
      h('div', { class: 'tabs' }, SHELVES.map((s) => {
        const all = RECIPES.filter((q) => s[1].includes(q.group))
        return h('button', { 'aria-pressed': String(s === shelf), class: all.some(able) ? 'can' : '', onclick: () => { this.recipe = all.find(able) ?? all[0]; sound.tick(); this.sig = '' } }, s[0])
      })),
      h('div', { class: 'recipes', role: 'group', 'aria-label': '만들 것' }, RECIPES.filter((q) => shelf[1].includes(q.group)).map((q) => {
        const pk = this.choose(q)
        const can = able(q)
        const o = this.outcome(q, pk)
        const name = q.id === 'dye' ? '염료' : q.id === 'leather' ? '가죽옷' : item(q.out).name
        return h('button', { 'aria-pressed': String(q === r), class: can ? '' : 'cannot', onclick: () => { this.recipe = q; sound.tick(); this.sig = '' } }, h('img', { src: icons.item(o), alt: '' }), name)
      })),
      h('div', { class: 'make' },
        h('div', { class: 'top' }, h('img', { src: icons.item(out), alt: '' }), h('div', null, h('h3', null, nameOf(out)), statLine(statsOf(out), worn ? statsOf(worn) : undefined), h('p', { class: 'empty' }, item(out.id).desc))),
        r.slots.map((sl, k) => {
          const have = w.count(me, picks[k])
          const own = this.matches(sl).filter((id) => w.count(me, id) > 0)
          return h('div', { class: 'part' },
            h('p', null, h('span', null, `${sl.label} `, h('b', null, own.length ? item(picks[k]).name : `${this.matches(sl).slice(0, 3).map((id) => item(id).name).join(', ')}${this.matches(sl).length > 3 ? ' 등' : ''}`)), h('span', { class: `num ${have < sl.n ? 'short' : ''}` }, `${Math.min(have, 999)} / ${sl.n}`)),
            own.length > 1 || (own.length === 1 && sl.tag) ? h('div', { class: 'mats' }, own.map((id) => h('button', { class: `mat${w.count(me, id) < sl.n ? ' few' : ''}`, 'aria-pressed': String(id === picks[k]), onclick: () => { this.picks.set(r.id + k, id); sound.tick(); this.sig = '' } }, h('img', { src: icons.kind(id), alt: '' }), `${item(id).name} ${w.count(me, id)}`))) : null)
        }),
        h('button', { class: 'go', disabled: !ok, onclick: () => {
          act('craft', [r.id, picks], (why) => {
            if (!why) return
            this.hint(why)
            sound.no()
          })
        } }, !near ? `${STATION_NAMES[r.station!]} 가까이에서 만들 수 있습니다` : ok ? '만들기' : '재료가 모자랍니다')))
  }

  // ------------------------------------------------------------------- the record

  private drawMe() {
    const { me, sound } = this.host
    const tabs = h('div', { class: 'tabs' }, ([['skills', '숙련'], ['name', '이름'], ['notes', `쪽지 ${me.notes.length}`]] as const).map(([k, n]) => h('button', { 'aria-pressed': String(this.tab === k), onclick: () => { this.tab = k; sound.tick(); this.sig = '' } }, n)))
    if (this.tab === 'name') this.shell('기록', tabs, ...this.drawName())
    else if (this.tab === 'skills') this.shell('기록', tabs, h('p', { class: 'empty' }, `${me.name}, ${titleOf(me.skills)}. 직업은 없습니다. 한 일이 곧 자신이 됩니다.`), h('div', { class: 'skills' }, SKILL_IDS.map((k) => h('div', null, h('b', null, SKILLS[k].name), h('span', { class: 'num' }, me.skills[k].toFixed(1)), h('div', { class: 'track' }, h('span', { style: `width:${me.skills[k]}%` })), h('small', null, SKILLS[k].how)))))
    else this.shell('기록', tabs, h('div', { class: 'notes' }, me.notes.length ? me.notes.map((id) => {
      const n = id.startsWith('d') ? { title: '병에 든 쪽지', text: DRIFT_NOTES[Number(id.slice(1))] } : noteOf(id)!
      return h('button', { onclick: () => { this.letter(n.title, n.text); sound.read() } }, h('b', null, n.title), h('span', null, n.text.replace(/\n+/g, ' ')))
    }) : h('p', { class: 'empty' }, '아직 주운 쪽지가 없습니다. 먼저 온 사람들이 어딘가에 남겨 두었습니다.')))
  }

  /** What the island makes of one, and what one owes it. */
  private drawName(): Kid[] {
    const { me, w, icons } = this.host
    const d = me.deeds
    const left = Math.round(d.bounty)
    const rank = (v: number, list: [number, string][]) => (list.find(([k]) => v >= k) ?? list.at(-1)!)[1]
    const bar = (name: string, words: string, v: number, from: number) => h('div', { class: 'deed' }, h('b', null, name), h('span', null, words), h('div', { class: `track ${from < 0 ? 'both' : ''}` }, h('i', { style: `left:${((v - from) / (100 - from)) * 100}%` })))
    const mine = [...w.players, ...w.yonder].filter((q) => q.mind?.ask?.by === me.id)
    const known = [...w.players, ...w.yonder].filter((q) => q.mind && q.mind.met[me.id] !== undefined)
    const news = w.heard(me).slice(-9).reverse()
    return [
      h('p', { class: 'empty' }, `섬사람들은 ${me.name}${/[가-힣]$/.test(me.name) && (me.name.charCodeAt(me.name.length - 1) - 0xac00) % 28 ? '을' : '를'} `, h('b', null, repute(me)), '으로 부릅니다.'),
      left ? h('p', { class: 'wanted' }, h('b', null, `수배 중, 조개돈 ${left}`), left >= 100 ? '경비가 말없이 무기를 뽑습니다. 멀리 떠나 있으면 날마다 조금씩 잊힙니다.' : '경비에게 내거나, 하룻밤 갇히거나, 잊힐 때까지 피해 다닐 수 있습니다.') : null,
      h('div', { class: 'deeds' },
        bar('마음', rank(d.karma, [[60, '모두가 고마워합니다'], [25, '좋은 사람이라고 합니다'], [-8, '아직 잘 모릅니다'], [-25, '수군거립니다'], [-60, '다들 꺼립니다'], [-101, '이름만 들어도 떱니다']]), d.karma, -100),
        bar('소문', rank(d.fame, [[60, '섬 전체가 압니다'], [30, '꽤 알려졌습니다'], [8, '몇몇이 압니다'], [0, '아무도 모릅니다']]), d.fame, 0),
        bar('약탈자', d.raid >= 40 ? '한패로 여깁니다' : accord(w, me) ? '건드리지 않습니다' : d.raid <= -30 ? '이를 갈고 있습니다' : '보이는 대로 텁니다', d.raid, -100)),
      mine.length ? h('h3', null, '약속') : null,
      mine.length ? h('div', { class: 'folk' }, mine.map((q) => {
        const a = q.mind!.ask!
        const got = a.t === 'hunt' ? a.got : Math.min(a.n, w.count(me, a.id!))
        return h('div', null, h('img', { src: icons.face(q), alt: '' }), h('b', null, q.name), h('span', { class: got >= a.n ? 'good' : '' }, `${errand(a)} (${got} / ${a.n}), 조개돈 ${a.pay}`))
      })) : null,
      h('h3', null, '아는 사람'),
      known.length ? h('div', { class: 'folk' }, known.map((q) => h('div', { class: q.dead ? 'gone' : '' }, h('img', { src: icons.face(q), alt: '' }), h('b', null, q.name), h('span', null, `${JOBS[q.mind!.job]}, ${q.mind!.with === me.id ? '함께 걷는 중' : moodOf(q.band === 'raider' ? d.raid : feel(q, me))}`)))) : h('p', { class: 'empty' }, '아직 누구와도 말을 나누지 않았습니다.'),
      news.length ? h('h3', null, '섬 소식') : null,
      news.length ? h('ul', { class: 'tales' }, news.map((t) => h('li', null, h('b', null, `${Math.floor(t.day) + 1}일째`), t.text))) : null,
    ]
  }

  private drawSet() {
    const { settings: s, applySettings } = this.host
    const range = (name: string, k: 'volume' | 'music') => h('label', { class: 'field' }, h('span', null, name), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[k], oninput: (e: Event) => { s[k] = Number((e.target as HTMLInputElement).value); applySettings() } }))
    const quality = h('div', { class: 'tabs' })
    const drawQ = () => quality.replaceChildren(...([['low', '가볍게'], ['mid', '보통'], ['high', '선명하게']] as [Quality, string][]).map(([q, n]) => h('button', { 'aria-pressed': String(s.quality === q), onclick: () => { s.quality = q; s.auto = false; applySettings(); drawQ() } }, n)))
    drawQ()
    const names = h('div', { class: 'tabs' })
    const drawN = () => names.replaceChildren(...([[true, '보이기'], [false, '숨기기']] as [boolean, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(s.names === v), onclick: () => { s.names = v; applySettings(); drawN() } }, n)))
    drawN()
    const pics = h('div', { class: 'field' })
    const drawP = () => pics.replaceChildren(h('span', null, '남이 그린 그림'), h('div', { class: 'tabs' }, ([[true, '보이기'], [false, '가리기']] as [boolean, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(s.pictures === v), onclick: () => { s.pictures = v; applySettings(); drawP() } }, n))),
      s.veiled.length ? h('button', { class: 'soft', onclick: () => { s.veiled = []; applySettings(); drawP() } }, `따로 가려 둔 그림 ${s.veiled.length}점 다시 보기`) : '')
    drawP()
    const hands = h('div', { class: 'tabs' })
    const how = h('dl', { class: 'how' })
    const drawH = () => {
      const wasd = s.hands === 'keys'
      hands.replaceChildren(...([['mouse', '마우스로 걷기'], ['keys', 'WASD로 걷기']] as [Hands, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(s.hands === v), onclick: () => { s.hands = v; applySettings(); this.bars.name(caps(v)); drawH() } }, n)))
      const list: [string, string][] = [
        ['땅 누르기', '걷기, 누른 채 끌면 따라 달리기'], ['무엇이든 누르기', '채집, 사용, 말 걸기, 싸우기'], ['사람에게 오른쪽 단추', '주머니 뒤지기'], ['낚싯대를 들고 물 누르기', '줄 던지기. 찌가 잠기면 한 번 더'], [wasd ? 'Q E R' : 'Q W E', '손에 든 것의 기술, 마우스가 가리키는 쪽으로'], [wasd ? 'F Z X' : 'R D F', '옷, 투구, 망토의 기술'],
        ['배에서 물 누르기', '그리로 갑니다. 뭍을 누르면 배를 대고 내립니다'], ['Space', '구르기'], ['Shift + 누르기', '누구든 공격'], ['G', '가장 가까운 것에 손대기'], [wasd ? 'WASD' : '방향키', '걷기'], ['1 ~ 8', '첫 줄의 물건 쓰기'],
        [wasd ? '휠, 쉼표, 마침표' : '휠, Z, X', '확대와 회전. 가운데 단추로 끌어도 돕니다'], ['I C B K U M P', '가방, 만들기, 짓기, 기록, 그림, 지도, 사람들'], ['Enter V', '말하기와 몸짓'], ['Esc', '닫기, 설정']]
      how.replaceChildren(...list.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]))
    }
    drawH()
    const again = h('button', { class: 'soft danger', onclick: () => {
      if (performance.now() - this.armed < 4000) this.host.restart()
      else {
        this.armed = performance.now()
        again.textContent = '정말 처음부터 할까요? 한 번 더 누르면 섬이 지워집니다'
        setTimeout(() => { again.textContent = '처음부터 다시' }, 4000)
      }
    } }, '처음부터 다시')
    this.shell('설정',
      range('소리', 'volume'), range('음악', 'music'),
      h('div', { class: 'field' }, h('span', null, '화질'), quality),
      h('button', { class: 'soft', onclick: () => {
        const d = document
        const no = () => this.hint('이 창에서는 전체 화면을 쓸 수 없습니다. 새 탭에서 열어 주세요.', 4)
        if (d.fullscreenElement) void d.exitFullscreen()
        else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(no)
        else no()
      } }, '전체 화면'),
      // Drawn by the page this runs in. Empty anywhere else.
      h('div', { class: 'line host' }, document.createElement('claude-comment'), document.createElement('claude-share')),
      h('div', { class: 'field' }, h('span', null, '이름표'), names), pics,
      h('div', { class: 'field' }, h('span', null, '조작 방식'), hands),
      h('details', null, h('summary', null, '조작'), how),
      // On somebody else's island nothing is one's own to undo.
      ...(this.host.circle.isle !== null ? [h('button', { class: 'soft', onclick: () => this.host.circle.goHome() }, '내 섬으로 돌아가기')] : [h('details', null, h('summary', null, '제작자 도구'), maker(this.host)), again]))
  }

  // --------------------------------------------------------------------- building

  setBuild(on: boolean) {
    if (on) this.hush()
    if (on && this.win) this.hide()
    this.build.on = on
    this.build.remove = false
    this.menuBtns.get('build')?.setAttribute('aria-pressed', String(on))
    if (on) this.meet.close()
    this.arrange()
    if (!on) {
      this.buildEl?.remove()
      this.buildEl = null
    } else {
      if (!this.build.piece) this.build.piece = 'floor'
      this.pickPiece(this.build.piece)
    }
    this.host.onBuildChange()
    this.sig = ''
  }
  private many(piece: PieceId, mat: ItemId) {
    const { w, me } = this.host
    return Math.min(...w.bill(piece, mat, me).map((b) => Math.floor(w.count(me, b.id) / b.n)))
  }
  private pickPiece(p: PieceId) {
    this.build.piece = p
    this.build.remove = false
    const all = this.host.w.matsFor(p)
    const own = this.mats.get(p)
    const best = [...all].sort((a, b) => this.many(p, b) - this.many(p, a))[0]
    this.build.mat = own && this.many(p, own) > 0 ? own : this.many(p, best) > 0 ? best : (own ?? all.find((m) => m === 'oak') ?? all[0])
    this.sig = ''
  }
  /** Keeps building with something else when a material runs out. */
  ranOut() {
    if (this.build.piece && this.many(this.build.piece, this.build.mat) < 1) this.pickPiece(this.build.piece)
  }
  turnPiece() {
    this.build.r = (this.build.r + 1) % 4
    this.host.sound.tick()
  }
  toggleRemove() {
    this.build.remove = !this.build.remove
    this.host.onBuildChange()
    this.host.sound.tick()
    this.sig = ''
  }
  private drawBuild() {
    const { w, me, icons, sound } = this.host
    const b = this.build
    const p = b.piece!
    const def = PIECES[p]
    const bill = w.bill(p, b.mat, me)
    const own = w.matsFor(p).filter((m) => w.count(me, m) > 0)
    const scroll = this.buildEl?.querySelector('.pieces')?.scrollLeft ?? 0
    const cost = bill.map((c) => {
      const have = w.count(me, c.id)
      return h('span', { class: have < c.n ? 'short' : '', style: have < c.n ? 'color:var(--bad)' : '' }, `${item(c.id).name} ${have}/${c.n}`)
    })
    const el = h('section', { id: 'build', 'aria-label': '짓기' },
      h('div', { class: 'head' },
        h('div', { class: 'tabs' }, GROUPS.map((g) => h('button', { 'aria-pressed': String(this.buildGroup === g), onclick: () => { this.buildGroup = g; sound.tick(); this.pickPiece(PIECE_IDS.find((q) => PIECES[q].group === g)!) } }, g))),
        h('div', { class: 'text' }, b.remove ? [h('b', null, '허물기'), ' 누른 것을 허뭅니다. 재료는 모두 돌아옵니다.'] : [h('b', null, def.name), ` ${def.desc} `, ...cost.flatMap((c, i): Kid[] => (i ? [', ', c] : [c]))]),
        turns(p) && !b.remove ? h('button', { class: 'chip', onclick: () => this.turnPiece() }, '돌리기 R') : null,
        h('button', { class: 'chip', 'aria-pressed': String(b.remove), onclick: () => this.toggleRemove() }, '허물기 X'),
        h('button', { class: 'close', 'aria-label': '짓기 마치기', onclick: () => this.setBuild(false) }, svg(SVG.x))),
      h('div', { class: 'pieces' }, PIECE_IDS.filter((q) => PIECES[q].group === this.buildGroup).map((q) => {
        const m = this.mats.get(q) ?? w.matsFor(q).slice().sort((x, y) => this.many(q, y) - this.many(q, x))[0]
        return h('button', { class: this.many(q, m) > 0 ? '' : 'cannot', 'aria-pressed': String(q === p && !b.remove), onclick: () => { this.pickPiece(q); sound.tick() } }, h('img', { src: icons.piece(q, q === p ? b.mat : m), alt: '' }), PIECES[q].name)
      })),
      own.length && !b.remove ? h('div', { class: 'mats' }, own.map((m) => h('button', { class: `mat${this.many(p, m) < 1 ? ' few' : ''}`, 'aria-pressed': String(m === b.mat), onclick: () => { this.mats.set(p, m); b.mat = m; sound.tick(); this.sig = '' } }, h('img', { src: icons.kind(m), alt: '' }), `${item(m).name} ${w.count(me, m)}`))) : null)
    if (this.buildEl) this.buildEl.replaceWith(el)
    else this.hud.append(el)
    this.buildEl = el
    el.querySelector('.pieces')!.scrollLeft = scroll
  }

  // -------------------------------------------------------------------------- map

  toggleMap() {
    if (this.mapEl) {
      this.mapEl.remove()
      this.mapEl = null
      this.menuBtns.get('map')?.setAttribute('aria-pressed', 'false')
      return
    }
    const { me } = this.host
    this.hush()
    if (this.win) this.hide()
    this.menuBtns.get('map')?.setAttribute('aria-pressed', 'true')
    this.view = me.aboard !== null || me.swim ? 'sea' : 'land'
    const tabs = h('div', { class: 'tabs' })
    const signs = h('ul')
    const show = (v: View) => {
      this.view = v
      tabs.replaceChildren(...([['land', this.map.title(me)], ['sea', '바다']] as [View, string][]).map(([k, n]) => h('button', { 'aria-pressed': String(k === v), onclick: () => { this.host.sound.tick(); show(k) } }, n)))
      signs.replaceChildren(...this.map.legend(me, v).map(([n, c]) => h('li', null, h('i', { style: `background:${c}` }), n)))
      this.map.full(this.mapEl!.querySelector('canvas')!, me, v)
    }
    this.mapEl = h('div', { id: 'map', role: 'dialog', 'aria-label': '지도', onclick: (e: Event) => e.target === this.mapEl && this.toggleMap() },
      h('div', { class: 'sheet' }, h('header', null, h('h2', null, '지도'), tabs, h('button', { class: 'close', 'aria-label': '닫기', onclick: () => this.toggleMap() }, svg(SVG.x))), h('canvas'), signs))
    this.hud.append(this.mapEl)
    show(this.view)
  }

  /** Puts the line one speaks into away. Returns false when there was none. */
  hush(): boolean {
    // Removing it blurs the input, which asks for the same thing again.
    const e = this.sayEl
    this.sayEl = null
    e?.remove()
    this.menuBtns.get('say')?.setAttribute('aria-pressed', 'false')
    return !!e
  }
  /** Words, and what the body can say. */
  talk(typing = !document.getElementById('app')!.classList.contains('touch')) {
    if (this.hush()) return
    const { act, sound } = this.host
    const input = h('input', { maxLength: 60, placeholder: '할 말을 쓰고 Enter', 'aria-label': '말하기' })
    const shut = () => this.hush()
    this.sayEl = h('div', { id: 'say' },
      h('div', { class: 'mimes', role: 'group', 'aria-label': '몸짓' }, MIMES.map(([id, name]) => {
        const b = h('button', null, name)
        // Before the input loses its focus and takes all of this with it.
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault()
          sound.tick()
          act('mime', [id])
          shut()
        })
        return b
      })), input)
    this.menuBtns.get('say')?.setAttribute('aria-pressed', 'true')
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing) return
      if (e.key === 'Enter') {
        if (input.value.trim()) this.onSay(input.value.trim())
        shut()
      } else if (e.key === 'Escape') shut()
    })
    input.addEventListener('blur', shut)
    this.hud.append(this.sayEl)
    if (typing) input.focus()
  }

  /** The element that holds labels pinned to the world. */
  get pins() {
    return this.over
  }
}
