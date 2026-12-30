// What one needs to see in a fight: the arts at hand, how one is doing, how the other is doing.

import { ARTS, artAt, type ArtId } from '../sim/arts.ts'
import { AURAS, isPerson, maxHp, nameOfBody, SLOTS, type Aura, type Body, type Slot } from '../sim/fight.ts'
import { SPECIES, type Species } from '../sim/data.ts'
import { RIDES } from '../sim/rides.ts'
import { JOBS } from '../sim/people.ts'
import { rank } from './others.ts'
import type { Player, World } from '../sim/world.ts'
import { DASH, glyph, GLYPHS, LEAP, ROLL } from './glyphs.ts'
import { nameOfBeast } from './reins.ts'
import { h } from './ui.ts'

/** What the great ones are, in a few words. */
const BOSS: Partial<Record<Species, string>> = { golem: '돌로 된 옛 파수꾼', worm: '모래 밑의 주인', giant: '눈과 얼음의 거인', hart: '뿔 사이에 해를 품은 것' }

interface Button { root: HTMLElement; face: HTMLElement; num: HTMLElement; key: HTMLElement; id: ArtId | null | ''; was: number }

export class Bars {
  readonly arts: HTMLElement
  readonly states = h('div', { class: 'states' })
  readonly casting = h('div', { class: 'casting', hidden: true }, h('span'), h('em'))
  readonly target = h('div', { id: 'target', hidden: true })
  private readonly buttons = new Map<Slot, Button>()
  private readonly roll: Button
  private readonly w: World
  private readonly me: Player
  private readonly t = { name: h('b'), sub: h('i'), life: h('span'), late: h('u'), num: h('em', { class: 'num' }), states: h('div', { class: 'states' }), cast: h('div', { class: 'casting', hidden: true }, h('span'), h('em')) }
  private late = 1
  private who: Body | null = null
  private keys: Record<Slot, string>
  /** What the pointer rests on. */
  private over: Slot | null = null
  private readonly tip = h('div', { class: 'arttip', hidden: true })

  constructor(w: World, me: Player, keys: Record<Slot, string>, press: (s: Slot) => void, roll: () => void) {
    this.w = w
    this.me = me
    this.keys = keys
    const make = (f: () => void, big = false): Button => {
      const face = h('div', { class: 'face' })
      const num = h('b', { class: 'num' })
      const key = h('kbd')
      const root = h('button', { class: `art${big ? ' big' : ''}` }, face, h('i'), num, key)
      root.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        f()
      })
      root.addEventListener('contextmenu', (e) => e.preventDefault())
      return { root, face, num, key, id: '', was: 0 }
    }
    for (const s of SLOTS) {
      const b = make(() => press(s), s === 'e')
      b.root.dataset.slot = s
      b.root.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return
        this.over = s
        this.explain()
      })
      b.root.addEventListener('pointerleave', () => {
        this.over = null
        this.explain()
      })
      this.buttons.set(s, b)
    }
    this.roll = make(roll)
    this.roll.root.classList.add('roll', 'wind')
    this.roll.face.append(glyph(ROLL))
    this.roll.root.setAttribute('aria-label', '구르기')
    this.arts = h('div', { id: 'arts' }, ...SLOTS.slice(0, 3).map((s) => this.buttons.get(s)!.root), this.roll.root, ...SLOTS.slice(3).map((s) => this.buttons.get(s)!.root), this.tip)
    const t = this.t
    this.target.append(h('div', { class: 'who' }, t.name, t.sub), h('div', { class: 'life' }, t.late, t.life, t.num), t.cast, t.states)
    this.name(keys)
  }
  /** Says which key works which button. */
  name(keys: Record<Slot, string>) {
    this.keys = keys
    for (const [s, b] of this.buttons) b.key.textContent = keys[s]
    this.roll.key.textContent = 'Space'
  }
  private explain() {
    const id = this.over ? artAt(this.me, this.over) : null
    this.tip.hidden = !id
    if (!id) return
    const a = ARTS[id]
    this.tip.replaceChildren(h('b', null, a.name), h('em', null, `${a.cd}초`), h('p', null, a.text))
  }
  /** Shakes a button that cannot be used yet. */
  deny(s: Slot) {
    this.buttons.get(s)!.root.animate([{ translate: '0' }, { translate: '-3px' }, { translate: '3px' }, { translate: '0' }], { duration: 180 })
  }

  private cool(b: Button, left: number, all: number) {
    const on = left > 0.02
    b.root.classList.toggle('cool', on)
    if (on) {
      b.root.style.setProperty('--left', `${Math.min(1, left / all) * 360}deg`)
      const t = left >= 1 ? String(Math.ceil(left)) : left.toFixed(1)
      if (b.num.textContent !== t) b.num.textContent = t
    } else if (b.was > 0.02) {
      b.num.textContent = ''
      b.root.animate([{ filter: 'brightness(2.1)', scale: '1.12' }, { filter: 'brightness(1)', scale: '1' }], { duration: 320, easing: 'ease-out' })
    }
    b.was = left
  }
  private drawStates(box: HTMLElement, list: Aura[]) {
    const show = list.filter((a) => a.k !== 'guard' && a.k !== 'steady')
    while (box.children.length > show.length) box.lastChild!.remove()
    show.forEach((a, i) => {
      let e = box.children[i] as HTMLElement | undefined
      if (!e) box.append((e = h('span')))
      const d = AURAS[a.k]
      const text = a.n > 1 ? `${d.name} ${a.n}` : d.name
      if (e.textContent !== text) e.textContent = text
      e.className = d.bad ? 'bad' : 'good'
      e.style.setProperty('--t', String(Math.max(0, Math.min(1, a.t / a.len))))
    })
  }
  private drawCast(box: HTMLElement, b: Body) {
    const c = isPerson(b) ? (b.act.k === 'cast' ? b.act : null) : b.cast
    const a = c && ARTS[c.art]
    // Whoever warns of a blow shows it, and so does everything that takes time to call.
    const wind = isPerson(b) && c && c.t < 0
    const bar = a?.bar
    const show = !!c && (wind || (bar !== undefined && c.t < bar + 0.08))
    if (box.hidden === show) box.hidden = !show
    if (!show) return
    const q = wind ? 1 + c!.t / 0.65 : Math.max(0, c!.t) / bar!
    ;(box.firstChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, q))})`
    if (box.lastChild!.textContent !== a!.name) box.lastChild!.textContent = a!.name
  }

  update(dt: number, target: Body | null) {
    const { me, w } = this
    for (const [s, b] of this.buttons) {
      const id = artAt(me, s)
      if (id !== b.id) {
        b.id = id
        const a = id && ARTS[id]
        b.root.className = `art${s === 'e' ? ' big' : ''} ${a ? a.tone : 'none'}`
        b.face.replaceChildren(...(id ? [glyph(GLYPHS[id])] : []))
        b.root.setAttribute('aria-label', a ? `${a.name} (${this.keys[s]})` : '빈 칸')
        if (this.over === s) this.explain()
      }
      if (id) {
        this.cool(b, me.cds[id] ?? 0, ARTS[id].cd)
        b.root.classList.toggle('next', me.next?.slot === s || (me.act.k === 'cast' && me.act.art === id))
      } else this.cool(b, 0, 1)
    }
    const L = me.ride && RIDES[me.ride.sp]?.leap
    const way = L ? L.name : '구르기'
    if (this.roll.root.getAttribute('aria-label') !== way) {
      this.roll.root.setAttribute('aria-label', way)
      this.roll.root.title = way
      this.roll.face.replaceChildren(glyph(!L ? ROLL : L.high ? LEAP : DASH))
    }
    this.cool(this.roll, me.rollWait, L ? 1.05 : 0.85)
    this.drawStates(this.states, me.auras)
    this.drawCast(this.casting, me)

    // The other one.
    const t = this.t
    const b = target && target.hp > 0 ? target : null
    if (this.target.hidden !== !b) this.target.hidden = !b
    if (!b) {
      this.who = null
      return
    }
    const max = maxHp(b)
    const q = Math.max(0, b.hp / max)
    if (b !== this.who) {
      this.who = b
      this.late = q
      const boss = !isPerson(b) && !!SPECIES[b.sp].boss
      this.target.className = boss ? 'boss' : isPerson(b) && b.band === 'raider' ? 'foe' : ''
      t.name.textContent = !isPerson(b) && b.name ? nameOfBeast(b) : nameOfBody(b)
      t.sub.textContent = boss ? (BOSS[b.sp] ?? '') : isPerson(b) ? (b.duel === me.id ? '겨루는 상대' : b.mind?.with === me.id ? '동행' : b.band === 'raider' ? (b.mind?.job === 'chief' ? '약탈자 우두머리' : '약탈자') : b.mind ? JOBS[b.mind.job] : rank(b)) : b.owner ? (b.owner === me.id ? '나의 동물' : '길들인 동물') : SPECIES[b.sp].fierce ? '사나운 짐승' : '야생 동물'
    }
    // What was just lost stays pale for a moment.
    this.late = Math.max(q, this.late - dt * 0.45)
    t.life.style.transform = `scaleX(${q})`
    t.late.style.transform = `scaleX(${this.late})`
    const n = `${Math.ceil(b.hp)} / ${Math.round(max)}`
    if (t.num.textContent !== n) t.num.textContent = n
    this.drawStates(t.states, b.auras)
    this.drawCast(t.cast, b)
    void w
  }
}
