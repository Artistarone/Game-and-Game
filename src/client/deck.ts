// What is at hand while one is aboard: the hull, the wind, and what can be done with the boat.

import { turn } from '../sim/rng.ts'
import { boatOf, haulOut, hullName, HULLS, leaveBoat, mend, type Boat } from '../sim/sea.ts'
import { h, type Host } from './ui.ts'

export const draw = (tag: string, props: Record<string, string | number>, ...kids: Element[]) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v))
  e.append(...kids)
  return e
}
const SHAPES: Record<Boat['kind'], string> = {
  sail: 'M0 -25C8 -14 9.500 -2 8.500 13L6.500 21H-6.500L-8.500 13C-9.500 -2 -8 -14 0 -25Z',
  raft: 'M-10 -14H10V15H-10Z',
}
const LINES: Record<Boat['kind'], string> = {
  sail: 'M-13 -5C-5 -12 5 -12 13 -5M0 -7V14',
  raft: 'M-5 -14V15M0 -14V15M5 -14V15M-10 -8H10M-10 9H10',
}

export class Deck {
  readonly el: HTMLElement
  private readonly host: Host
  private readonly name = h('b')
  private readonly word = h('i')
  private readonly life = h('span')
  private readonly rest = h('em', { class: 'num' })
  private readonly body = draw('path', { class: 'hull' })
  private readonly lines = draw('path', { class: 'lines' })
  private readonly ship = draw('g', {}, this.body, this.lines)
  private readonly wind = draw('g', {}, draw('path', { class: 'wind', d: 'M0 25L9 39L3 37V46H-3V37L-9 39Z' }))
  private readonly mend: HTMLElement
  private readonly haul: HTMLElement
  private kind = ''
  private due = 0
  /** Turned as far as it has been so far, so that it never spins the long way round. */
  private at = [0, 0]

  constructor(host: Host, hold: (b: Boat) => void) {
    this.host = host
    const { w, me, sound } = host
    const act = (label: string, f: (b: Boat) => string | null | void) => h('button', { class: 'chip', onclick: () => {
      const b = boatOf(w, me)
      const why = b && f(b)
      if (why) {
        w.say(me, why)
        sound.no()
      } else sound.tick()
    } }, label)
    this.mend = act('고치기', (b) => mend(w, me, b))
    this.haul = act('거두기', (b) => haulOut(w, me, b))
    const ticks = Array.from({ length: 16 }, (_, i) => draw('path', { class: 'tick', d: `M0 -${i % 4 ? 42 : 38}V-45`, transform: `rotate(${i * 22.5})` }))
    this.el = h('section', { id: 'deck', 'aria-label': '배', hidden: true },
      draw('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, draw('circle', { class: 'sea', r: 46 }), ...ticks, this.ship, this.wind),
      h('div', null,
        h('p', null, this.name, this.word),
        h('div', { class: 'meter hull', role: 'img', 'aria-label': '선체' }, this.life, this.rest),
        h('div', { class: 'line' }, act('짐칸', hold), act('내리기', (b) => {
          if (b.v > 2.5) return '배가 너무 빠릅니다'
          leaveBoat(w, me)
        }), this.mend, this.haul)))
  }
  /** Shown while aboard, unless something else needs the room. */
  update(dt: number, room: boolean) {
    const { w, me } = this.host
    const b = boatOf(w, me)
    const on = !!b && room && me.dead <= 0
    if (this.el.hidden === on) {
      this.el.hidden = !on
      document.getElementById('app')!.classList.toggle('aboard', on)
      this.due = 0
    }
    if (!b || !on || (this.due -= dt) > 0) return
    this.due = 0.08
    const put = (e: HTMLElement, text: string) => {
      if (e.textContent !== text) e.textContent = text
    }
    if (this.kind !== b.kind) {
      this.kind = b.kind
      this.body.setAttribute('d', SHAPES[b.kind])
      this.lines.setAttribute('d', LINES[b.kind])
    }
    const h0 = HULLS[b.kind]
    const sky = w.sky(b.x, b.z)
    // Everything is turned the way it lies on the screen.
    const yaw = this.host.yaw()
    for (const [i, d] of [b.dir, sky.dir].entries()) {
      this.at[i] += turn(this.at[i], Math.PI - (d - yaw))
      ;(i ? this.wind : this.ship).setAttribute('transform', `rotate(${((this.at[i] * 180) / Math.PI).toFixed(1)}) scale(${i ? 0.8 + Math.min(1.3, sky.wind) * 0.25 : 1})`)
    }
    const along = Math.cos(turn(sky.dir, b.dir))
    put(this.name, hullName(b))
    put(this.word, `${sky.storm > 0.4 ? '폭풍 속, ' : ''}${along > 0.45 ? '순풍' : along < -0.45 ? '맞바람' : '옆바람'} ${(b.v * 1.94).toFixed(0)}노트`)
    this.word.className = along > 0.45 ? 'good' : along < -0.45 ? 'bad' : ''
    this.life.style.transform = `scaleX(${Math.max(0, b.hp / h0.hp)})`
    put(this.rest, `${Math.ceil(b.hp)} / ${h0.hp}`)
    this.el.classList.toggle('low', b.hp < h0.hp * 0.3)
    this.mend.hidden = b.hp > h0.hp - 1
    this.haul.hidden = b.own !== me.id || b.v > 1 || w.terrain.coastal(b.x, b.z) < -9
  }
}
