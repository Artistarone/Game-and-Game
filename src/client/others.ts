// The others who play: who is here, which islands are open, and what one of them asks of one.

import { mate, type Asked } from '../sim/company.ts'
import { titleOf } from '../sim/data.ts'
import { PLACES, placeAt, seaAt } from '../sim/places.ts'
import { clamp } from '../sim/rng.ts'
import { josa, type Player, type World } from '../sim/world.ts'
import type { Isle } from './door.ts'
import { h, type Host, type Kid } from './ui.ts'

/** What this window knows of the others, and what it can do about them. */
export interface Circle {
  /** Whose island this is, if one is only a guest here. */
  isle: string | null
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
export const shutOut = (name: string, why: 'barred' | 'full' | null) => why === 'barred' ? `${and(name)} 지금은 맞이하지 않습니다.` : why === 'full' ? `${name}의 섬은 사람으로 가득합니다. 누가 떠나면 다시 건너갈 수 있습니다.` : `${name}의 섬에 닿지 못했습니다. 그 섬이 열려 있을 때 다시 건너갈 수 있습니다.`
export const isleText = (i: Isle) => `${i.people}명이 있습니다. ${i.day}일째`

/** Everything the window shows, in short. */
export function circleSign(host: Host): string {
  const { w, circle: c } = host
  return `${c.open()}${company(w).map((p) => p.id + p.name + rank(p) + where(w, p)).join()}|${c.isles().map((i) => i.id + i.name + i.people + i.day).join()}`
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

/** Where the game is shown one can hand its link on from here. */
let share: HTMLElement | null = null

/** Who is here, who may come, and where one could go. */
export function drawCircle(host: Host, again: () => void): Kid[] {
  const { w, me, circle: c, icons, sound } = host
  const all = company(w).sort((a, b) => Number(b === me) - Number(a === me))
  const isles = c.isles()
  const own = c.isle === null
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
    h('p', { class: 'empty' }, own ? (c.open() ? '같은 링크를 연 사람은 누구나 이 섬으로 건너올 수 있습니다. 이 창을 닫으면 섬도 함께 잠들고, 손님이 가진 것은 다음에 올 때까지 여기 남습니다.' : '지금은 아무도 건너올 수 없습니다.') : `${c.isle}의 섬에 와 있습니다. 여기서 얻은 것과 익힌 것은 다시 올 때까지 이 섬에 남습니다.`),
    own && c.open() ? h('div', { class: 'line host' }, (share ??= document.createElement('claude-share'))) : null,
    h('h3', null, `함께 있는 사람 ${all.length}`),
    h('div', { class: 'folk' }, all.map(row)),
    h('h3', null, '열려 있는 다른 섬'),
    isles.length ? h('div', { class: 'folk' }, isles.map(isle)) : h('p', { class: 'empty' }, '지금은 없습니다. 누가 섬을 열면 바로 여기에 보입니다.'),
    own ? null : h('button', { class: 'soft', onclick: () => c.goHome() }, '내 섬으로 돌아가기'),
  ]
}
/** An island as small as a coin. */
export function isleMark(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const s = document.createElementNS(NS, 'svg')
  s.setAttribute('viewBox', '0 0 42 42')
  s.setAttribute('aria-hidden', 'true')
  s.setAttribute('class', 'isle')
  for (const [d, c] of [['M0 0h42v42H0z', '#8f86c0'], ['M0 25h42v17H0z', '#4c5a98'], ['M5 29c3-6 9-8 16-8s14 3 17 8c-6 4-27 4-33 0z', '#f0c08c'], ['M10 26c2-7 6-13 11-14s9 7 11 14c-6 2-16 2-22 0z', '#a8a34e'], ['M20 13c4 2 8 7 10 13-3 1-6 1-9 1z', '#7f7a3a'], ['M0 34c5-2 9 2 14 0s9 2 14 0 9 2 14 0', '']]) {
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
