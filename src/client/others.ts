// The others who play: who is here, which islands are open, and what one of them asks of one.

import { mate, type Asked } from '../sim/company.ts'
import { titleOf } from '../sim/data.ts'
import { PLACES, placeAt, seaAt } from '../sim/places.ts'
import { idle } from '../net/keep.ts'
import type { Kept } from '../net/shelf.ts'
import { look as lookOf } from '../net/wire.ts'
import { clamp } from '../sim/rng.ts'
import { DAY_SECONDS, josa, type Player, type World } from '../sim/world.ts'
import type { Isle } from './door.ts'
import { h, type Host, type Kid } from './ui.ts'

/** What this window knows of the others, and what it can do about them. */
export interface Circle {
  /** Whose island this is, if it is not one's own. */
  isle: string | null
  /** Whether it is the one that belongs to nobody. */
  all: boolean
  /** The island for all, seen from elsewhere. `null`: one is there, or there is none. */
  commons(): { open: Isle | null; may: boolean | null } | null
  toAll(): void
  /** Everybody who lives on the island for all, as it was put down when somebody last left. */
  folk(): Kept['folk']
  /** Whether others can come here just now. `null`: there is no way to meet anybody. */
  open(): boolean | null
  /** Lets others in from now on, or nobody any more. */
  welcome(on: boolean): void
  /** Other islands that are open just now. */
  isles(): Isle[]
  travel(to: Isle): void
  /** Shows somebody the door. */
  bar(id: string): void
  goHome(): void
}

/** A price on a head that is high enough for everybody to see it. */
export const WANTED = 40
/** Seconds for which somebody waits for an answer. */
const PATIENT = 25

/** Everybody who plays, wherever they are on this island. */
export const company = (w: World) => w.players.filter((p) => !p.mind)
/** What somebody is called for what they can do. Of those who play on another screen one is told. */
export const rank = (p: Player) => p.title ?? titleOf(p.skills)
export const and = (name: string) => `${name}${josa(name, '이', '가')}`
function where(w: World, p: Player): string {
  const at = placeAt(w, p.x, p.z)
  return seaAt(w, p.x, p.z) ?? (at ? PLACES[at].name : '')
}
/** What one is told who cannot get to an island, or not back to it. */
export const shutOut = (name: string | null, why: 'barred' | 'full' | null) => name === null ? '모두의 섬에 닿지 못했습니다. 잠시 뒤에 다시 들어가 보세요.' : why === 'barred' ? `${and(name)} 지금은 맞이하지 않습니다.` : why === 'full' ? `${name}의 섬은 사람으로 가득합니다. 누가 떠나면 다시 건너갈 수 있습니다.` : `${name}의 섬에 닿지 못했습니다. 그 섬이 열려 있을 때 다시 건너갈 수 있습니다.`
/** What one can be told of the island for all before one is there. */
export interface Away {
  /** What lay on the shelf when it was last looked at. */
  kept: Kept | null
  /** Whether one may wake it oneself. */
  may: boolean | null
  /** By what one is known there. */
  me: string
  /** Set while somebody is there. */
  open: Isle | null
  /** Who is just waking it. */
  waker: string | null
}
const ago = (ms: number) => ms < 90_000 ? '방금' : ms < 3_600_000 ? `${Math.round(ms / 60_000)}분 전에` : ms < 86_400_000 ? `${Math.round(ms / 3_600_000)}시간 전에` : `${Math.round(ms / 86_400_000)}일 전에`
export function awayText(a: Away): string {
  if (a.open) return `지금 ${isleText(a.open)}`
  if (a.waker !== null) return `${and(a.waker)} 섬을 깨우고 있습니다`
  const k = a.kept
  if (a.may === false) return `지금은 아무도 없습니다. 섬을 깨울 수 있는 사람이 들어오면 함께 갈 수 있습니다.`
  if (!k) return '아직 아무도 발을 디디지 않았습니다'
  const gone = Math.max(0, Date.now() - k.at)
  const day = Math.floor(k.day + idle(gone / 1000) / DAY_SECONDS) + 1
  const who = k.last.length > 2 ? `${k.last[0]} 등 ${k.last.length}명` : k.last.join(', ')
  return `${day}일째. ${who ? `${and(who)} ${ago(gone)} 떠났습니다` : '비어 있습니다'}`
}
export const isleText = (i: Isle) => `${i.people}명이 있습니다. ${i.day}일째`

/** Everything the window shows, in short. */
export function circleSign(host: Host): string {
  const { w, circle: c } = host
  const a = c.commons()
  return `${c.open()}${a ? `${a.open?.people}${a.open?.day}${a.may}` : ''}${company(w).map((p) => p.id + p.name + rank(p) + where(w, p)).join()}|${c.isles().map((i) => i.id + i.name + i.people + i.day).join()}`
}

/** Something that cannot be taken back asks once more. The window may be drawn again in between. */
const asked = { key: '', at: 0 }
function twice(key: string, label: string, sure: string, f: () => void, again: () => void) {
  const armed = asked.key === key && performance.now() - asked.at < 4000
  return h('button', { class: armed ? 'chip sure' : 'chip', onclick: () => {
    if (asked.key === key && performance.now() - asked.at < 4000) {
      asked.key = ''
      f()
    } else Object.assign(asked, { key, at: performance.now() })
    again()
  } }, armed ? sure : label)
}

const BARE = { hand: null, body: null, head: null, back: null, pack: null }
const since = (days: number) => days < 1 ? '오늘까지 있었습니다' : `${Math.floor(days)}일 전에 떠났습니다`

/** Where the game is shown one can hand its link on from here. */
let share: HTMLElement | null = null

/** Who is here, who may come, and where one could go. */
export function drawCircle(host: Host, again: () => void): Kid[] {
  const { w, me, circle: c, icons, sound } = host
  const all = company(w).sort((a, b) => Number(b === me) - Number(a === me))
  const isles = c.isles()
  const own = c.isle === null
  const all_ = c.commons()
  const rest = c.all ? c.folk().filter(([id]) => !all.some((p) => p.id === id)) : []
  const row = (p: Player) => h('div', { class: 'with' }, h('img', { src: icons.face(p), alt: '' }), h('b', null, p.name, p === me ? h('i', null, '나') : p.deeds.bounty >= WANTED ? h('i', { class: 'bad' }, '수배') : null), h('span', null, [rank(p), where(w, p)].filter(Boolean).join(', ')),
    own && p !== me ? twice(p.id, '내보내기', '정말 내보내기', () => c.bar(p.id), again) : null)
  const go = (i: Isle) => {
    sound.tick()
    c.travel(i)
  }
  const isle = (i: Isle) => h('div', { class: 'with' }, isleMark(), h('b', null, `${i.name}의 섬`), h('span', null, isleText(i)),
    own && all.length > 1 ? twice(`to${i.id}`, '건너가기', '손님을 두고 가기', () => go(i), again) : h('button', { class: 'chip', onclick: () => go(i) }, '건너가기'))
  return [
    own ? h('div', { class: 'tabs' }, ([[true, '손님 맞이하기'], [false, '닫아 두기']] as [boolean, string][]).map(([v, n]) => h('button', { 'aria-pressed': String(c.open() === v), onclick: () => {
      sound.tick()
      c.welcome(v)
      again()
    } }, n))) : null,
    h('p', { class: 'empty' }, c.all ? '모두의 섬에 있습니다. 주인은 없습니다. 모두가 떠나도 날은 흐르고, 당신의 집과 상자와 솜씨는 이 섬에 남습니다.' : own ? (c.open() ? '이 게임에 초대받은 사람은 누구나 이 섬으로 건너올 수 있습니다. 이 창을 닫으면 섬도 함께 잠들고, 손님이 가진 것은 다음에 올 때까지 여기 남습니다.' : '지금은 아무도 건너올 수 없습니다.') : `${c.isle}의 섬에 와 있습니다. 여기서 얻은 것과 익힌 것은 다시 올 때까지 이 섬에 남습니다.`),
    (own && c.open()) || c.all ? h('div', { class: 'line host' }, (share ??= document.createElement('claude-share'))) : null,
    h('h3', null, `함께 있는 사람 ${all.length}`),
    h('div', { class: 'folk' }, all.map(row)),
    rest.length ? h('h3', null, `이 섬에 사는 다른 사람 ${rest.length}`) : null,
    rest.length ? h('div', { class: 'folk' }, rest.slice(0, 30).map(([id, name, title, left, l]) => h('div', { class: 'with away' }, h('img', { src: icons.face({ id, look: lookOf(l), gear: BARE }), alt: '' }), h('b', null, name), h('span', null, `${title}, ${since(w.days - left)}`)))) : null,
    all_ && (all_.open || all_.may !== false) ? h('div', { class: 'folk' }, h('div', { class: 'with' }, isleMark(true), h('b', null, '모두의 섬'), h('span', null, all_.open ? isleText(all_.open) : '주인 없이도 날이 흐르는 섬'),
      own && all.length > 1 ? twice('all', '건너가기', '손님을 두고 가기', () => { sound.tick(); c.toAll() }, again) : h('button', { class: 'chip', onclick: () => { sound.tick(); c.toAll() } }, '건너가기'))) : null,
    h('h3', null, '열려 있는 다른 섬'),
    isles.length ? h('div', { class: 'folk' }, isles.map(isle)) : h('p', { class: 'empty' }, '지금은 없습니다. 누가 섬을 열면 바로 여기에 보입니다.'),
    own ? null : h('button', { class: 'soft', onclick: () => c.goHome() }, '내 섬으로 돌아가기'),
  ]
}
/** An island as small as a coin. */
export function isleMark(all = false): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const s = document.createElementNS(NS, 'svg')
  s.setAttribute('viewBox', '0 0 42 42')
  s.setAttribute('aria-hidden', 'true')
  s.setAttribute('class', 'isle')
  // The one that belongs to nobody lies in the light of the morning.
  for (const [d, c] of [['M0 0h42v42H0z', all ? '#f2b27c' : '#8f86c0'], ...(all ? [['M21 4a9 9 0 1 1-.01 0z', '#fff0c4']] : []), ['M0 25h42v17H0z', all ? '#4f8f9c' : '#4c5a98'], ['M5 29c3-6 9-8 16-8s14 3 17 8c-6 4-27 4-33 0z', '#f0c08c'], ['M10 26c2-7 6-13 11-14s9 7 11 14c-6 2-16 2-22 0z', '#a8a34e'], ['M20 13c4 2 8 7 10 13-3 1-6 1-9 1z', '#7f7a3a'], ['M0 34c5-2 9 2 14 0s9 2 14 0 9 2 14 0', '']]) {
    const p = document.createElementNS(NS, 'path')
    p.setAttribute('d', d)
    if (c) p.setAttribute('fill', c)
    else for (const [k, v] of [['fill', 'none'], ['stroke', '#cfcdf6'], ['stroke-width', '1.4']]) p.setAttribute(k, v)
    s.append(p)
  }
  return s
}

/** The card on which somebody asks for something. */
export class Asking {
  readonly el = h('section', { id: 'ask', role: 'alertdialog', hidden: true })
  private readonly host: Host
  private readonly refuse: (why: string) => void
  private readonly left = h('span')
  private key = ''
  /** Until when the one was meant that has been answered already. */
  private past = -1

  constructor(host: Host, refuse: (why: string) => void) {
    this.host = host
    this.refuse = refuse
  }
  private get now(): Asked | null {
    const { me } = this.host
    return me.asked && me.asked.until !== this.past && me.dead <= 0 ? me.asked : null
  }
  /** Called every frame. */
  update() {
    const { w } = this.host
    const a = this.now
    const q = mate(w, a?.by)
    const key = a && q ? a.by + a.what : ''
    if (key !== this.key) {
      this.key = key
      this.el.hidden = !key
      if (a && q) this.draw(q, a)
    }
    if (a) this.left.style.transform = `scaleX(${clamp((a.until - w.now) / PATIENT)})`
  }
  private draw(q: Player, a: Asked) {
    const text = a.what === 'swap' ? '가진 것을 맞바꾸자고 합니다' : '겨루자고 합니다. 지는 쪽도 죽지는 않습니다'
    this.el.setAttribute('aria-label', `${and(q.name)} ${text}`)
    this.el.replaceChildren(h('img', { src: this.host.icons.face(q), alt: '' }), h('b', null, and(q.name)), h('p', null, text),
      h('div', { class: 'line' }, h('button', { class: 'go', onclick: () => this.answer(true) }, '좋습니다', h('kbd', null, 'Y')), h('button', { class: 'soft', onclick: () => this.answer(false) }, '거절', h('kbd', null, 'N'))),
      h('div', { class: 'track' }, this.left))
  }
  /** Says yes or no. Returns false when nobody has asked for anything. */
  answer(yes: boolean): boolean {
    const a = this.now
    if (!a || !this.key) return false
    this.past = a.until
    this.host.sound.tick()
    this.host.act('reply', [yes], (why) => why && this.refuse(why))
    return true
  }
}
