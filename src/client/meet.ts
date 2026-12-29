// Face to face: talking with somebody, trading with them, or a hand in their pocket.

import { item, nameOf, statsOf, type Stack } from '../sim/data.ts'
import { deft, feel, moodOf, pinch, watchers } from '../sim/law.ts'
import { JOBS, LINES } from '../sim/people.ts'
import { choices, choose, greet, halted, type Choice, type Topic } from '../sim/talk.ts'
import { ask, bid, deal, likes, wants, weigh, type Lot } from '../sim/trade.ts'
import type { Player } from '../sim/world.ts'
import { crossMark, h, statLine, type Host } from './ui.ts'

type Page = 'talk' | 'trade' | 'pocket'
type Side = 'give' | 'take'
/** Metres at which words are lost. */
const HEAR = 3.9
/** Letters per second. */
const PACE = 52
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]
const price = (v: number) => (v < 9.95 ? String(Math.round(v * 10) / 10) : String(Math.round(v)))

export class Meet {
  who: Player | null = null
  page: Page | null = null
  private readonly host: Host
  private readonly root: HTMLElement
  /** Called whenever a window opens or closes. */
  private readonly changed: () => void
  private el: HTMLElement | null = null
  private text = ''
  private shown = 0
  /** They have just said what they need, and wait for an answer. */
  private errand = false
  private arrest = false
  private readonly on: Record<Side, number[]> = { give: [], take: [] }
  /** Shells make up the difference by themselves. */
  private even = true
  private about: { s: Stack; side: Side } | { i: number } | null = null
  private hold: { f: () => void; t: number } | null = null
  private sig = ''
  private look = 0
  private tail = 0

  constructor(host: Host, root: HTMLElement, changed: () => void) {
    this.host = host
    this.root = root
    this.changed = changed
    for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => (this.hold = null))
  }

  talk(q: Player, o: { arrest?: boolean; page?: 'trade' } = {}) {
    const { w, me } = this.host
    this.close(true)
    this.who = q
    this.arrest = !!o.arrest
    this.errand = false
    this.say(o.arrest ? halted(w, me, q) : greet(w, me, q))
    this.open('talk')
    if (o.page && !this.options().find((c) => c.id === 'trade')?.off) this.trade()
  }
  pocket(q: Player) {
    this.close(true)
    this.who = q
    this.about = null
    this.open('pocket')
  }
  private trade() {
    this.on.give = []
    this.on.take = []
    this.about = null
    this.say(pick(this.who!.band === 'raider' ? ['뭘 원하는데.', '꺼내 봐. 구경이나 하자.'] : ['천천히 둘러봐.', '뭐가 필요해?', '바꿀 만한 게 있어?']))
    this.open('trade')
  }
  private open(page: Page) {
    this.el?.remove()
    this.el = null
    this.page = page
    this.draw()
    this.changed()
  }
  close(quiet = false) {
    if (!this.page) return
    const { me } = this.host
    if (this.who && me.talking === this.who.id) me.talking = null
    this.el?.remove()
    this.el = null
    this.who = null
    this.page = null
    this.hold = null
    if (!quiet) this.changed()
  }
  private say(text: string) {
    this.text = text
    this.shown = 0
    const l = this.el?.querySelector('.says')
    if (l) this.spell(l)
  }
  /** Shows as much of the line as has been said by now. What is still to come keeps its place. */
  private spell(l: Element) {
    const n = Math.floor(this.shown)
    l.replaceChildren(this.text.slice(0, n), h('span', { 'aria-hidden': 'true', class: 'rest' }, this.text.slice(n)))
    l.setAttribute('aria-label', this.text)
  }

  update(dt: number) {
    const q = this.who
    if (!q || !this.page) return
    const { w, me } = this.host
    const d = Math.hypot(q.x - me.x, q.z - me.z)
    if (q.dead > 0 || me.dead > 0 || !w.players.includes(q) || (this.page === 'pocket' ? d > 5.5 || me.input.x || me.input.z : me.talking !== q.id || d > (q.band === 'pirate' ? 40 : HEAR))) return this.close()
    // Stays right behind whoever walks on.
    if (this.page === 'pocket' && (this.tail -= dt) <= 0 && d > 1.6 && me.act.k === 'idle') {
      this.tail = 0.3
      w.goTo(me, q.x - Math.sin(q.dir) * 1.05, q.z - Math.cos(q.dir) * 1.05)
    }
    if (this.shown < this.text.length) {
      const was = Math.floor(this.shown)
      this.shown = Math.min(this.text.length, this.shown + dt * PACE)
      const now = Math.floor(this.shown)
      if (now !== was) {
        const l = this.el?.querySelector('.says')
        if (l) this.spell(l)
        for (let i = was; i < now; i++) if (/[가-힣]/.test(this.text[i])) this.host.sound.voice(q.id, this.text.charCodeAt(i))
      }
    }
    if (this.hold && (this.hold.t -= dt) <= 0) {
      this.hold.t = 0.07
      this.hold.f()
    }
    if ((this.look -= dt) > 0) return
    this.look = 0.15
    if (this.sign() !== this.sig) this.draw()
  }
  /** Everything the window shows, in short: when it changes, the window is drawn again. */
  private sign(): string {
    const { w, me } = this.host
    const q = this.who!
    const bag = (p: Player) => p.bag.map((s) => (s ? s.id + s.n : '')).join()
    if (this.page === 'talk') return this.options().map((c) => c.label + (c.off ? '-' : '') + (c.note ?? '')).join() + moodOf(this.mood(q))
    if (this.page === 'trade') return bag(q) + bag(me) + moodOf(this.mood(q))
    return bag(q) + this.eyes().map((o) => o.id).join() + q.bag.map((_, i) => Math.round(deft(me, q, i) * 8)).join() + (me.act.k === 'toil' ? '!' : '') + w.day
  }
  private mood(q: Player) {
    const { me } = this.host
    return q.band === 'raider' ? me.deeds.raid : feel(q, me)
  }
  private draw() {
    this.sig = this.sign()
    const old = this.el?.querySelector('.body')?.scrollTop ?? 0
    const el = this.page === 'talk' ? this.drawTalk() : this.page === 'trade' ? this.drawTrade() : this.drawPocket()
    if (this.el) this.el.replaceWith(el)
    else this.root.append(el)
    this.el = el
    const l = el.querySelector('.says')
    if (l) this.spell(l)
    const body = el.querySelector('.body')
    if (body) body.scrollTop = old
  }

  private shut() {
    return h('button', { class: 'close', 'aria-label': '닫기', onclick: () => this.close() }, crossMark())
  }
  private head(q: Player) {
    const f = this.mood(q)
    return h('header', null,
      h('h2', null, q.name), h('span', { class: 'job' }, JOBS[q.mind!.job]),
      h('span', { class: `mood ${f <= -15 ? 'bad' : f >= 8 ? 'good' : ''}`, style: `--f:${(f + 100) / 200}` }, moodOf(f)), this.shut())
  }

  // ------------------------------------------------------------------- talking

  private options(): Choice[] {
    const { w, me } = this.host
    if (this.errand && this.who!.mind!.ask && !this.who!.mind!.ask.by) return [{ id: 'promise', label: '맡겠다고 하기' }, { id: 'tale', label: '다음에 하겠다고 하기' }]
    return choices(w, me, this.who!, this.arrest)
  }
  private drawTalk() {
    const q = this.who!
    const { icons } = this.host
    return h('section', { id: 'talk', class: q.band, role: 'dialog', 'aria-label': q.name },
      h('div', { class: 'face' }, h('img', { src: icons.face(q), alt: '', draggable: false })),
      this.head(q), h('p', { class: 'says' }),
      h('div', { class: 'acts' }, this.options().map((c, i) => h('button', { class: c.bad ? 'bad' : '', disabled: !!c.off, onclick: () => this.pick(i) }, i < 9 ? h('kbd', null, i + 1) : null, c.label, c.note ? h('small', null, c.note) : null))))
  }
  /** Chooses by number. Returns false when there is nothing to choose. */
  pick(i: number): boolean {
    if (this.page !== 'talk') return false
    const c = this.options()[i]
    if (!c) return false
    if (c.off) return true
    this.answer(c.id)
    return true
  }
  private answer(id: Topic) {
    const { w, me, sound } = this.host
    const q = this.who!
    sound.tick()
    if (this.errand && id === 'tale') {
      this.errand = false
      this.say(pick(['그래, 다음에.', '생각 바뀌면 말해.', '그럴 수도 있지.']))
      return this.draw()
    }
    this.errand = id === 'ask'
    const a = choose(w, me, q, id)
    if (id === 'pay') this.arrest = false
    if (a.open === 'trade') return this.trade()
    if (a.open === 'pocket') {
      me.talking = null
      return this.pocket(q)
    }
    if (a.open === 'close') return this.close()
    if (a.say) this.say(a.say)
    if (this.page) this.draw()
  }

  // ------------------------------------------------------------------- trading

  private lots(side: Side): Lot[] {
    return this.on[side].flatMap((n, i) => (n > 0 ? [[i, n] as Lot] : []))
  }
  private bag(side: Side) {
    return side === 'give' ? this.host.me.bag : this.who!.bag
  }
  private cost(side: Side, s: Stack, n: number) {
    const { me } = this.host
    return side === 'take' ? ask(me, this.who!, s, n) : bid(me, this.who!, s, n)
  }
  /** Puts so many more on the table, or takes them off again. */
  private lay(side: Side, i: number, n: number) {
    const s = this.bag(side)[i]
    if (!s) return
    const had = this.on[side][i] ?? 0
    const now = Math.max(0, Math.min(s.n, had + n))
    if (now === had) return
    this.on[side][i] = now
    this.about = { s, side }
    if (s.id === 'coin') this.even = false
    if (side === 'give' && !had && now) {
      const q = this.who!
      if (likes(q, s.id)) this.say(pick(q.band === 'raider' ? ['호오. 그건 탐나는군.', '그거, 어디서 났지?'] : ['어! 그거, 나 주는 거야?', '그건… 정말 좋아하는 건데.', '와, 어디서 났어?']))
      else if (wants(q, s.id)) this.say(pick(['마침 필요하던 거야.', '그건 언제든 받지.', '좋아, 그런 거라면.']))
    }
    this.host.sound.tick()
    this.level()
    this.draw()
  }
  /** Lets shells make up the difference. */
  private level() {
    if (!this.even) return
    const { me } = this.host
    const q = this.who!
    for (const side of ['give', 'take'] as const) this.bag(side).forEach((s, i) => s?.id === 'coin' && (this.on[side][i] = 0))
    const give = this.lots('give')
    const take = this.lots('take')
    const v = weigh(me, q, give, take)
    let left = Math.round(v.take) - Math.round(v.give)
    // Only goods for goods are evened out: whoever just hands something over may mean it as a present.
    const side: Side = left > 0 ? 'give' : 'take'
    left = Math.abs(left)
    this.bag(side).forEach((s, i) => {
      if (s?.id !== 'coin' || left <= 0) return
      this.on[side][i] = Math.min(s.n, left)
      left -= this.on[side][i]
    })
  }
  private thing(side: Side, i: number, s: Stack, n: number, onTable: boolean) {
    const { icons } = this.host
    const b = h('button', { class: `slot${s.make && s.make.q > 1 ? ` q${s.make.q}` : ''}${n ? '' : ' none'}`, 'aria-label': `${nameOf(s)} ${n}개${onTable ? ' 물리기' : ' 올리기'}` },
      h('img', { src: icons.item(s), alt: '', draggable: false }), n > 1 ? h('span', { class: 'n' }, n) : null, !onTable && s.id !== 'coin' && n ? h('span', { class: 'v' }, price(this.cost(side, s, 1))) : null)
    const by = onTable ? -1 : 1
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      const many = e.shiftKey || e.button === 2 ? (s.id === 'coin' ? 10 : 5) : 1
      const f = () => this.lay(side, i, by * many)
      this.hold = { f, t: 0.38 }
      f()
    })
    b.addEventListener('contextmenu', (e) => e.preventDefault())
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') this.lay(side, i, by)
    })
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || this.hold) return
      this.about = { s, side }
      this.tell()
    })
    return b
  }
  private tell() {
    this.el?.querySelector('.info')?.replaceWith(this.info())
  }
  private info() {
    const a = this.about
    const q = this.who!
    if (!a || !('s' in a)) return h('div', { class: 'info' }, h('p', null, '누르면 하나씩 올라가고, 누르고 있으면 계속 올라갑니다. 셈이 맞으면 거래가 됩니다.'))
    const st = statsOf(a.s)
    const love = a.side === 'give' && (likes(q, a.s.id) ? `${q.name}의 눈이 커집니다. ` : wants(q, a.s.id) ? `${q.name}에게 필요한 물건입니다. ` : '')
    return h('div', { class: 'info' }, h('h3', null, nameOf(a.s), a.s.id === 'coin' ? null : h('small', null, `하나에 ${price(this.cost(a.side, a.s, 1))}`)), Object.keys(st).length ? statLine(st) : null, h('p', null, love, item(a.s.id).desc))
  }
  private drawTrade() {
    const { me, icons, sound } = this.host
    const q = this.who!
    const give = this.lots('give')
    const take = this.lots('take')
    const v = weigh(me, q, give, take)
    const need = Math.round(v.take) - Math.round(v.give)
    const any = give.length + take.length > 0
    const gift = need < 0 && !take.length
    const shelf = (side: Side, name: string, none: string) => {
      const all = this.bag(side).flatMap((s, i) => (s ? [this.thing(side, i, s, s.n - (this.on[side][i] ?? 0), false)] : []))
      return h('div', { class: 'shelf' }, h('h3', null, name), all.length ? h('div', { class: 'grid' }, all) : h('p', { class: 'empty' }, none))
    }
    const table = (side: Side, name: string) => h('div', { class: 'basket' }, h('h4', null, name, h('b', { class: 'num' }, Math.round(side === 'give' ? v.give : v.take))), h('div', { class: 'grid' }, this.lots(side).map(([i, n]) => this.thing(side, i, this.bag(side)[i]!, n, true))))
    const tilt = any ? Math.max(-13, Math.min(13, (-need / Math.max(6, v.give, v.take)) * 22)) : 0
    const words = !any ? '무엇이든 올려 보세요' : need > 0 ? `조개돈 ${need}만큼 모자랍니다` : need === 0 ? '서로 꼭 맞습니다' : gift ? '선물로 건넵니다' : `조개돈 ${-need}만큼 얹어 줍니다`
    return h('section', { id: 'trade', class: q.band, role: 'dialog', 'aria-label': `${q.name}와 거래` },
      h('div', { class: 'face' }, h('img', { src: icons.face(q), alt: '', draggable: false })),
      this.head(q), h('p', { class: 'says' }),
      h('div', { class: 'body' },
        shelf('take', `${q.name}의 물건`, '내놓을 것이 없습니다'), shelf('give', '내 물건', '가방이 비었습니다'),
        h('div', { class: 'table' },
          table('take', '받을 것'),
          h('div', { class: `scale ${need > 0 ? 'bad' : any ? 'good' : ''}` }, scales(tilt), h('b', { role: 'status' }, words)),
          table('give', '줄 것'))),
      this.info(),
      h('footer', null,
        h('button', { class: 'soft', onclick: () => { sound.tick(); this.open('talk') } }, '이야기로'),
        h('button', { class: 'chip', 'aria-pressed': String(this.even), onclick: () => {
          this.even = !this.even
          for (const side of ['give', 'take'] as const) this.bag(side).forEach((s, i) => s?.id === 'coin' && (this.on[side][i] = 0))
          this.level()
          sound.tick()
          this.draw()
        } }, '조개돈으로 맞추기'),
        h('button', { class: 'go', disabled: !any || need > 0, onclick: () => this.strike() }, gift ? '선물하기' : '거래하기')))
  }
  /** Shakes hands on it. */
  strike() {
    const { w, me, sound } = this.host
    const q = this.who
    if (!q || this.page !== 'trade') return
    const give = this.lots('give')
    const loved = give.some(([i]) => me.bag[i] && likes(q, me.bag[i]!.id))
    const gift = !this.lots('take').length
    const why = deal(w, me, q, give, this.lots('take'))
    if (why) {
      sound.no()
      return this.say(why === '가방에 자리가 없습니다' ? '들고 갈 자리는 있어?' : pick(['그걸로는 좀….', '셈이 안 맞는데.']))
    }
    this.on.give = []
    this.on.take = []
    this.about = null
    this.even = true
    this.say(gift ? (loved ? pick(['이걸 나한테? …고마워. 정말로.', '세상에. 이거 진짜 좋아하는 건데!']) : pick(LINES[q.band].thanks!)) : pick(LINES[q.band].deal!))
    this.draw()
  }

  // ------------------------------------------------------------- light fingers

  private eyes() {
    const { w, me } = this.host
    return watchers(w, me).filter((o) => o !== this.who)
  }
  private drawPocket() {
    const { w, me, icons, sound } = this.host
    const q = this.who!
    const eyes = this.eyes()
    const at = this.about && 'i' in this.about ? this.about.i : -1
    const info = (i: number) => {
      const s = q.bag[i]
      const c = s ? deft(me, q, i) : 0
      return h('div', { class: 'info' }, s ? [h('h3', null, nameOf(s)), h('p', { class: c >= 0.7 ? 'good' : c >= 0.45 ? '' : 'bad' }, `들키지 않을 가망 ${Math.round(c * 100)}%`)] : h('p', null, '등 뒤에서, 어두울 때, 잠들었을 때 더 쉽습니다. 비싸고 많은 것일수록 어렵습니다.'))
    }
    return h('section', { class: 'panel pocket', 'aria-label': `${q.name}의 주머니` },
      h('header', null, h('h2', null, `${q.name}의 주머니`), this.shut()),
      h('div', { class: 'body' },
        h('p', { class: `eyes ${eyes.length ? 'bad' : 'good'}` }, eyes.length ? `보는 눈: ${eyes.map((o) => o.name).join(', ')}` : '보는 눈이 없습니다'),
        h('div', { class: 'grid' }, q.bag.flatMap((s, i) => {
          if (!s) return []
          const c = deft(me, q, i)
          const b = h('button', { class: `slot ${c >= 0.7 ? 'easy' : c >= 0.45 ? 'fair' : 'hard'}`, disabled: me.act.k === 'toil', 'aria-label': `${nameOf(s)} 훔치기`, onclick: () => {
            this.about = { i }
            const got = pinch(w, me, q, i)
            if (got === 'got') sound.pilfer()
            if (got === 'felt') this.close()
            else this.draw()
          } }, h('img', { src: icons.item(s), alt: '', draggable: false }), s.n > 1 ? h('span', { class: 'n' }, s.n) : null)
          b.addEventListener('pointerenter', () => {
            this.about = { i }
            this.el?.querySelector('.info')?.replaceWith(info(i))
          })
          return [b]
        })),
        info(at)))
  }
}

/** A pair of scales. The right pan holds what one gives. */
function scales(tilt: number): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const el = (tag: string, a: Record<string, string>, ...kids: SVGElement[]) => {
    const e = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, v)
    e.append(...kids)
    return e
  }
  const s = el('svg', { viewBox: '0 0 140 62', 'aria-hidden': 'true' }) as SVGSVGElement
  const pan = (x: number) => {
    const y = 14 + Math.sin((tilt * Math.PI) / 180) * (x - 70)
    const px = 70 + Math.cos((tilt * Math.PI) / 180) * (x - 70)
    return el('g', {}, el('path', { d: `M${px} ${y}l-15 24h30z`, class: 'cord' }), el('path', { d: `M${px - 19} ${y + 24}h38c-2 10-10 13-19 13s-17-3-19-13z`, class: 'pan' }))
  }
  s.append(el('path', { d: 'M67 12h6v40h-6z', class: 'post' }), el('path', { d: 'M52 58l8-7h20l8 7z', class: 'post' }), pan(26), pan(114), el('path', { d: 'M22 11.500l48-3 48 3v5l-48 3-48-3z', class: 'beam', transform: `rotate(${tilt} 70 14)` }), el('circle', { cx: '70', cy: '14', r: '5.500', class: 'hub' }))
  return s
}
