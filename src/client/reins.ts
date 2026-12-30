// The animal that carries one, at a glance: how well the two know each other, its life, its breath.
// And the fight for one's balance on a wild one.

import { SPECIES } from '../sim/data.ts'
import { maxHp } from '../sim/fight.ts'
import { RIDES, HEART_NAMES, carries, fullWind, hearts, windOf } from '../sim/rides.ts'
import { clamp, lerp } from '../sim/rng.ts'
import { josa, type Animal } from '../sim/world.ts'
import { draw } from './deck.ts'
import { h, type Host } from './ui.ts'

export const nameOfBeast = (a: Animal) => a.name ?? SPECIES[a.sp].name
/** How a wild one takes to being sat on. */
const temper = (a: Animal) => {
  const [hard] = RIDES[a.sp]!.wild
  return hard < 0.9 ? '겁이 많음' : hard < 1.08 ? '날뛰는 편' : hard < 1.25 ? '사나움' : '몹시 사나움'
}
const HEART = 'M8 14C2.800 10.200 1 7.600 1 5A3.700 3.700 0 0 1 8 3.300A3.700 3.700 0 0 1 15 5C15 7.600 13.200 10.200 8 14Z'

export class Reins {
  readonly el: HTMLElement
  /** The needle that says to which side one is slipping. */
  readonly gauge: HTMLElement
  /** Which way one leans by pressing one of the two arrows. */
  lean = 0
  private readonly host: Host
  private readonly face = h('img', { alt: '' })
  private readonly name = h('b')
  private readonly word = h('i')
  private readonly love: SVGElement[] = []
  private readonly bond: HTMLElement
  private readonly life = h('span')
  private readonly rest = h('em', { class: 'num' })
  private readonly wind = h('span')
  private readonly breath = h('em')
  private readonly meters: HTMLElement
  private readonly feed: HTMLButtonElement
  private readonly call: HTMLButtonElement
  private readonly callText = document.createTextNode('')
  private readonly dub: HTMLButtonElement
  private readonly needle = draw('g', {}, draw('path', { class: 'pin', d: 'M0 -104L9 -76H-9Z' }), draw('circle', { class: 'pin', r: 6, cy: -72 }))
  private readonly arrows: HTMLElement[]
  private readonly calm = h('span')
  private readonly calmT = h('em')
  private due = 0
  private who = -1
  private sign = ''
  private at = 0
  private naming = false

  private readonly hint: (text: string) => void

  constructor(host: Host, hint: (text: string) => void) {
    this.host = host
    this.hint = hint
    const { w, me, act, sound } = host
    const order = (what: 'call' | 'spoil') => () => act(what, [], (why) => (why ? w.say(me, why) : sound.tick()))
    const kbd = h('kbd', null, 'T')
    this.feed = h('button', { class: 'chip', onclick: order('spoil') }, '먹이 주기')
    this.dub = h('button', { class: 'chip', onclick: () => this.christen() }, '이름 짓기')
    this.call = h('button', { class: 'chip', onclick: () => {
      const a = me.ride ? undefined : this.mine()
      if (a?.down && a.id === this.who) act('use', [{ t: 'animal', id: a.id }], () => sound.tick())
      else order('call')()
    } }, this.callText, kbd)
    this.bond = h('span', { class: 'bond' })
    for (let i = 0; i < 5; i++) {
      const s = draw('svg', { viewBox: '0 0 16 16' }, draw('path', { d: HEART })) as SVGElement
      this.love.push(s)
      this.bond.append(s)
    }
    this.meters = h('div', { class: 'meters' },
      h('div', { class: 'meter hp', role: 'img', 'aria-label': '짐승의 체력' }, this.life, this.rest),
      h('div', { class: 'meter thin breath', role: 'img', 'aria-label': '달릴 숨' }, this.wind, this.breath))
    this.el = h('section', { id: 'steed', 'aria-label': '탈것', hidden: true }, this.face,
      h('div', null, h('p', null, this.name, this.bond, this.word), this.meters, h('div', { class: 'line' }, this.feed, this.dub, this.call)))
    const press = (k: number) => {
      const b = h('button', { class: 'lean', 'aria-label': k < 0 ? '왼쪽으로 버티기' : '오른쪽으로 버티기' }, draw('svg', { viewBox: '0 0 24 24' }, draw('path', { d: k < 0 ? 'M16 3L5 12L16 21Z' : 'M8 3L19 12L8 21Z' })), h('kbd', null, k < 0 ? 'A' : 'D'))
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        this.lean = k
      })
      for (const n of ['pointerup', 'pointercancel'] as const) b.addEventListener(n, () => { this.lean = 0 })
      return b
    }
    this.arrows = [press(-1), press(1)]
    const arc = (a: number, b: number, r: number) => {
      const p = (g: number) => `${(Math.sin(g) * r).toFixed(1)} ${(-Math.cos(g) * r).toFixed(1)}`
      return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`
    }
    this.gauge = h('section', { id: 'cling', 'aria-label': '균형', hidden: true }, this.arrows[0],
      h('div', null,
        draw('svg', { viewBox: '-112 -112 224 66', 'aria-hidden': 'true' },
          draw('path', { class: 'arc', d: arc(-1.02, 1.02, 92) }), draw('path', { class: 'bad', d: arc(-1.02, -0.68, 92) }), draw('path', { class: 'bad', d: arc(0.68, 1.02, 92) }), draw('path', { class: 'good', d: arc(-0.24, 0.24, 92) }), this.needle),
        h('div', { class: 'meter calm', role: 'img', 'aria-label': '마음을 연 만큼' }, this.calm, this.calmT)),
      this.arrows[1])
  }
  /** A name of its own, written where the name stands. */
  private christen() {
    const { me, act, sound } = this.host
    const a = me.ride ?? this.mine()
    if (!a || this.naming) return
    sound.tick()
    this.naming = true
    const box = h('input', { maxLength: 12, value: a.name ?? '', placeholder: SPECIES[a.sp].name, 'aria-label': '짐승의 이름' })
    const done = (keep: boolean) => {
      if (!this.naming) return
      this.naming = false
      const name = box.value.trim().slice(0, 12)
      box.replaceWith(this.name)
      if (keep && name !== (a.name ?? '')) act('christen', [a.id, name], () => {
        if (!name) return
        sound.promise()
        this.hint(`이제 ${name}${josa(name, '이라고', '라고')} 부르면 알아듣습니다`)
      })
      this.due = 0
    }
    box.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing) return
      if (e.key === 'Enter') done(true)
      if (e.key === 'Escape') done(false)
    })
    box.addEventListener('blur', () => done(true))
    this.name.replaceWith(box)
    box.focus()
    box.select()
  }
  /** One's own that would come, or lies somewhere: the one that carried one last comes first. */
  private mine(): Animal | undefined {
    const { w, me } = this.host
    const own = w.animals.filter((a) => a.owner === me.id && RIDES[a.sp] && (a.down || carries(a)) && (a.aboard ?? null) === null)
    return own.find((a) => a.id === me.steed) ?? own.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]
  }
  private wild(): Animal | undefined {
    const { w, me } = this.host
    let best: Animal | undefined
    let bd = 6.5
    for (const a of w.animals) {
      if (a.owner || !carries(a)) continue
      const d = Math.hypot(a.x - me.x, a.z - me.z) - SPECIES[a.sp].radius
      if (d < bd) [best, bd] = [a, d]
    }
    return best
  }

  /** Called every frame. `room`: nothing else needs the place. */
  update(dt: number, room: boolean) {
    const { me, icons } = this.host
    const act = me.act
    const holding = act.k === 'cling' && me.dead <= 0
    if (this.gauge.hidden === holding) {
      this.gauge.hidden = !holding
      this.lean = 0
      this.at = 0
      document.getElementById('app')!.classList.toggle('clinging', holding)
    }
    if (act.k === 'cling') {
      this.at = lerp(this.at, act.tip, 1 - Math.exp(-dt * 20))
      this.needle.setAttribute('transform', `rotate(${(clamp(this.at, -1.1, 1.1) * 56).toFixed(1)})`)
      const risk = Math.abs(act.tip)
      this.gauge.classList.toggle('risk', risk > 0.6)
      // The side that brings one back up.
      this.arrows[0].classList.toggle('on', act.tip > 0.16)
      this.arrows[1].classList.toggle('on', act.tip < -0.16)
      this.calm.style.transform = `scaleX(${clamp(act.calm)})`
      const text = act.calm > 0.72 ? '거의 다 됐습니다' : act.calm > 0.35 ? '지쳐 갑니다' : '버티기'
      if (this.calmT.textContent !== text) this.calmT.textContent = text
    }
    if ((this.due -= dt) > 0 || this.naming) return
    this.due = 0.1
    const free = room && me.dead <= 0 && !holding && me.aboard === null && !me.swim
    const near = me.ride || !free ? undefined : this.wild()
    const reach = near && Math.hypot(near.x - me.x, near.z - me.z) - SPECIES[near.sp].radius < 1.75
    const own = me.ride ?? (free ? this.mine() : undefined)
    const a = free ? (me.ride ?? (reach ? near : own ?? near)) : undefined
    if (this.el.hidden === !!a) {
      this.el.hidden = !a
      document.getElementById('app')!.classList.toggle('steed', !!a)
    }
    if (!a) return
    const up = a === me.ride
    const tame = a.owner === me.id
    if (this.who !== a.id) {
      this.who = a.id
      this.sign = ''
    }
    const put = (e: { textContent: string | null }, text: string) => {
      if (e.textContent !== text) e.textContent = text
    }
    const sign = `${a.sp}${tame}${up}`
    if (sign !== this.sign) {
      this.sign = sign
      this.face.src = icons.beast(a, tame)
      this.el.className = up ? 'up' : ''
      this.bond.hidden = !tame
      this.meters.hidden = !up
      this.feed.hidden = !tame
      this.dub.hidden = !up
    }
    put(this.name, tame ? nameOfBeast(a) : `야생 ${SPECIES[a.sp].name}`)
    const d = Math.hypot(a.x - me.x, a.z - me.z)
    const close = d - SPECIES[a.sp].radius < 1.75
    if (tame) {
      const n = hearts(a)
      this.love.forEach((s, i) => s.classList.toggle('on', i < n))
      this.bond.title = HEART_NAMES[n]
      this.feed.hidden = !up && d > 3.4
    }
    const full = fullWind(a)
    const wind = windOf(a)
    put(this.word, up
      ? (me.rein.run ? '질주' : wind < 0 ? '숨을 고르는 중' : a.hunger > 0.75 ? '배고파함' : me.speed > 0.5 ? '구보' : '')
      : !tame ? temper(a) : a.down ? '쓰러져 있음' : (a.call ?? 0) > 0 ? '달려오는 중' : close ? '곁에 있음' : `${Math.round(d)}m`)
    this.word.className = up ? (me.rein.run ? 'good' : wind < 0 ? 'bad' : '') : !tame && RIDES[a.sp]!.wild[0] > 1.08 ? 'bad' : a.down ? 'bad' : ''
    put(this.callText, up ? '내리기' : !tame ? '올라타기' : a.down ? '일으키러 가기' : close ? '타기' : '부르기')
    this.call.hidden = !tame && !reach
    if (!up) return
    const max = maxHp(a)
    this.life.style.transform = `scaleX(${clamp(a.hp / max)})`
    put(this.rest, `${Math.ceil(a.hp)} / ${Math.round(max)}`)
    this.meters.classList.toggle('low', a.hp < max * 0.3)
    this.wind.style.transform = `scaleX(${clamp(wind / full)})`
    this.meters.classList.toggle('spent', wind < 0)
    put(this.breath, me.rein.run ? `${Math.ceil(Math.max(0, wind))}초` : '')
  }
  /** Shakes the needle when it throws itself to the other side. */
  bucked() {
    if (!this.gauge.hidden) this.gauge.animate([{ translate: '0' }, { translate: '-5px 2px' }, { translate: '5px -2px' }, { translate: '0' }], { duration: 220 })
  }
}
