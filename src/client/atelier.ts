// What one does with one's drawings: leaf through them, begin a new one, bring one along from a file, and paint them on
// whatever is within reach.

import { item, nameOf } from '../sim/data.ts'
import { read } from '../sim/ink.ts'
import { watchers } from '../sim/law.ts'
import { mine } from '../sim/locks.ts'
import { flowers, HOLDERS, short, spots, stretch, TAKES, TITLE, type Art, type Spot } from '../sim/pictures.ts'
import { clamp } from '../sim/rng.ts'
import type { Struct } from '../sim/world.ts'
import { album, PAGES, share, type Sketch } from './album.ts'
import { open as openFile } from './bring.ts'
import { Desk, type Start } from './desk.ts'
import { gallery, onPaper } from './pictures.ts'
import { crossMark, h, svg, type Host, type Kid } from './ui.ts'

/** What each thing is called while one paints on it, and what one finds there before anything is on it. */
const PLACES: Partial<Record<Spot['key'], [string, string]>> = {
  easel: ['이젤', '아직 아무것도 그리지 않은 이젤입니다. 다 그린 그림은 떼어 가방에 넣을 수 있습니다.'], frame: ['액자', '빈 액자입니다. 가방 속 그림을 걸거나, 여기 바로 그립니다.'],
  mural: ['벽화', '회를 바른 벽입니다. 나란히 바른 벽에 같은 그림을 그리면 하나로 이어집니다.'], banner: ['깃발', '아직 아무 그림도 없는 깃발입니다.'],
  sign: ['팻말', '글 대신 그림을 넣을 수도 있습니다.'], rug: ['깔개', ''], cape: ['망토', ''], sail: ['돛', ''],
}
const HOW = ['거친 솜씨', '찬찬한 솜씨', '뛰어난 솜씨', '걸작']
const told = (a: Art) => `${HOW[a.q] ?? HOW[1]}, ${a.no <= 1 ? '처음 그려진 것' : `${a.no}번째로 그려진 것`}`
const PLUS = 'M12 5v14M5 12h14'
const FILE = 'M12 15.500V4.500M7.500 9L12 4.500 16.500 9M4.500 15v4.500h15V15'

export class Atelier {
  desk: Desk | null = null
  /** What the pointer is on in the list of places, so that it can be told apart out there. */
  over = -1
  /** What one stands before. */
  private at: Struct | null = null
  private sel = ''
  private near: Spot[] = []
  private due = 0
  /** Until when an answer is waited for. */
  private busy = 0
  private sure = ''
  private sig = ''
  /** Puts away the picture that is being looked at closely. */
  private shut: (() => void) | null = null
  private readonly host: Host
  private readonly root: HTMLElement
  private readonly redraw: () => void
  private readonly hide: () => void
  private readonly hint: (text: string, sec?: number) => void

  constructor(host: Host, root: HTMLElement, o: { redraw: () => void; hide: () => void; hint: (text: string, sec?: number) => void }) {
    this.host = host
    this.root = root
    this.redraw = o.redraw
    this.hide = o.hide
    this.hint = o.hint
  }

  open(at: Struct | null) {
    this.at = at
    this.due = 0
    this.sure = ''
    this.near = spots(this.host.w, this.host.me)
    if (!album.find(this.sel)) this.sel = album.list[0]?.key ?? ''
  }
  tick() {
    this.desk?.tick()
  }
  /** Everything the window shows, in short. */
  sign(dt: number): string {
    // Somebody may be writing a name just now.
    if (document.activeElement instanceof HTMLInputElement && document.activeElement.closest('.leaf')) return this.sig
    const { w, me } = this.host
    if ((this.due -= dt) < 0) {
      this.due = 0.25
      this.near = spots(w, me)
    }
    const at = this.at && w.structs.get(this.at.id)
    return (this.sig = `${album.rev},${gallery.rev},${this.sel},${this.sure},${this.busy > performance.now()},${flowers(w, me)},${w.count(me, 'fiber')},${this.near.map((q) => q.on + q.n + (q.art ?? '')).join()},${at?.art?.id}`)
  }

  // -------------------------------------------------------------------------- the window

  draw(): [title: string, ...Kid[]] {
    const { w, me, icons, act, sound } = this.host
    this.over = -1
    const at = this.at ? w.structs.get(this.at.id) : undefined
    const [name, bare] = (at && PLACES[at.piece]) ?? ['화첩', '']
    const s = album.find(this.sel)
    const kids: Kid[] = []
    if (at?.art) kids.push(this.card(at, at.art))
    else if (bare) kids.push(h('p', { class: 'empty' }, bare))
    const own = at && HOLDERS.includes(at.piece) ? me.bag.flatMap((q, i) => (q?.id === 'painting' && q.make?.art ? [[q, i] as const] : [])) : []
    if (own.length) kids.push(h('h3', null, '가방 속 그림 걸기'), h('div', { class: 'mats' }, own.map(([q, i]) => h('button', { class: 'mat', onclick: () => {
      act('hang', [at!.id, i], (why) => why && this.refuse(why))
      sound.pop()
      this.hide()
    } }, h('img', { src: icons.item(q), alt: '' }), q.make?.title ?? nameOf(q)))))
    if (s) kids.push(this.leaf(s, at))
    kids.push(h('div', { class: 'sheets', role: 'group', 'aria-label': '화첩' },
      h('button', { class: 'new', onclick: () => this.begin() }, h('span', null, svg(PLUS)), '새로 그리기'),
      h('button', { class: 'new', onclick: () => this.ask() }, h('span', null, svg(FILE)), '파일 가져오기'),
      album.list.map((q) => h('button', { 'aria-pressed': String(q.key === this.sel), onclick: () => {
        this.sel = q.key
        this.sure = ''
        sound.tick()
        this.redraw()
      } }, h('span', null, album.thumb(q)), q.name))))
    if (!album.list.length) kids.push(h('p', { class: 'empty' }, '로고나 그림 파일을 여기에 끌어다 놓거나 붙여 넣어도 됩니다.'))
    return [name, ...kids]
  }
  /** What is on the thing one stands before. */
  private card(at: Struct, a: Art): HTMLElement {
    const paper = gallery.open(a.id) ? gallery.paper(a.id) : null
    const c = document.createElement('canvas')
    if (paper) {
      c.width = paper.width
      c.height = paper.height
      c.getContext('2d')!.drawImage(paper, 0, 0)
    }
    return h('div', { class: 'hung' }, h('button', { 'aria-label': '크게 보기', title: '크게 보기', onclick: () => this.look(a, at) }, c),
      h('div', null, h('b', null, a.title), h('span', null, `${a.by} 그림`), h('small', null, told(a)),
        h('div', { class: 'line' }, h('button', { class: 'chip', onclick: () => this.clear({ on: 's', n: at.id, s: at }) }, HOLDERS.includes(at.piece) ? '떼어 가방에 넣기' : '지우기'))))
  }
  /** Takes off what is there. A painting goes into the bag, anything else is washed away. */
  private clear(q: Pick<Spot, 'on' | 'n' | 's'>) {
    const { act, sound } = this.host
    const no = (why: string | null) => {
      if (why) this.refuse(why)
    }
    if (q.s && HOLDERS.includes(q.s.piece)) act('takeDown', [q.n], no)
    else act('paint', [q.on, q.n, null], no)
    sound.pop()
  }
  /** The drawing one has chosen, and where it can go. */
  private leaf(s: Sketch, at: Struct | undefined): HTMLElement {
    const { sound } = this.host
    const shown = read(s.data)
    const big = shown ? onPaper(shown) : document.createElement('canvas')
    const name = h('input', { type: 'text', maxLength: TITLE, value: s.name, 'aria-label': '그림 이름', onchange: (e: Event) => album.rename(s.key, (e.target as HTMLInputElement).value), onkeydown: (e: KeyboardEvent) => {
      e.stopPropagation()
      if (!e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) (e.target as HTMLElement).blur()
    } })
    const chip = (label: string, f: () => void, cls = '') => h('button', { class: `chip${cls}`, onclick: () => {
      sound.tick()
      f()
      this.redraw()
    } }, label)
    // Whoever has gone up to something wants to paint that and nothing else.
    const own = at && this.near.filter((q) => q.on === 's' && q.n === at.id)
    const here = own?.length ? own : this.near
    return h('div', { class: 'leaf' },
      h('div', { class: 'top' }, h('div', { class: 'paper' }, big), h('div', null, name, h('small', null, shown ? `${shown.w} × ${shown.h}, 색 ${shown.pal.length}` : ''),
        h('div', { class: 'line' }, chip('고치기', () => this.begin(s)), chip('사본', () => this.copy(s)),
          this.sure === s.key ? chip('정말 지우기', () => this.drop(s), ' sure') : chip('지우기', () => (this.sure = s.key))))),
      here.length ? h('div', { class: 'spots' }, here.slice(0, 6).map((q) => this.row(s, q)), shown && this.wide(s, shown.w / shown.h, here))
        : h('p', { class: 'empty' }, '이젤, 액자, 벽화, 깃발, 깔개, 팻말 곁에서 그릴 수 있습니다. 두른 망토와 내 돛배의 돛에도 그립니다.'))
  }
  /** A wide drawing on several pieces of plaster at once. */
  private wide(s: Sketch, ratio: number, here: Spot[]): HTMLElement | null {
    const { w, me, icons } = this.host
    const first = here.find((q) => q.key === 'mural')?.s
    const all = first ? stretch(w, me, first, ratio) : []
    if (all.length < 2) return null
    const [has, n] = [flowers(w, me), all.length * TAKES.mural!.flowers]
    const wait = this.busy > performance.now()
    return h('div', { onpointerenter: () => (this.over = first!.id), onpointerleave: () => (this.over = -1) }, h('img', { src: icons.piece('mural', first!.mat), alt: '' }), h('b', null, `벽 ${all.length}칸에 크게`),
      h('small', null, h('span', { class: has < n ? 'few' : '' }, `꽃 ${Math.min(has, 99)}/${n}`)),
      h('button', { class: 'chip sure', disabled: has < n || wait, title: has < n ? `물감으로 쓸 꽃이 ${n}송이 있어야 합니다` : '', onclick: () => this.paint(s, all.map((q) => q.id)) }, wait ? '펴는 중' : '그리기'))
  }
  private row(s: Sketch, q: Spot): HTMLElement {
    const { w, me, icons } = this.host
    const t = TAKES[q.key]!
    const no = short(w, me, q.key)
    const wait = this.busy > performance.now()
    const need = (label: string, n: number, has: number) => h('span', { class: has < n ? 'few' : '' }, `${label} ${Math.min(has, 99)}/${n}`)
    const boat = q.on === 'b' ? w.boats.get(q.n) : undefined
    const img = q.s ? icons.piece(q.s.piece, q.s.mat) : boat ? icons.piece('sail', boat.mat) : icons.item(me.gear.back!)
    return h('div', { onpointerenter: () => (this.over = q.on === 's' ? q.n : -1), onpointerleave: () => (this.over = -1) }, h('img', { src: img, alt: '' }), h('b', null, PLACES[q.key]![0]),
      h('small', null, need('꽃', t.flowers, flowers(w, me)), t.fiber ? need(item('fiber').name, t.fiber, w.count(me, 'fiber')) : null),
      q.art && q.n !== this.at?.id ? h('button', { class: 'chip', onclick: () => this.clear(q) }, q.s && HOLDERS.includes(q.s.piece) ? '떼기' : '지우기') : null,
      h('button', { class: 'chip sure', disabled: !!no || wait, title: no ?? '', onclick: () => this.paint(s, q) }, wait ? '펴는 중' : '그리기'))
  }
  private refuse(why: string) {
    this.busy = 0
    this.hint(why, 3.5)
    this.host.sound.no()
  }
  private paint(s: Sketch, q: Spot | number[]) {
    const { act, sound } = this.host
    this.busy = performance.now() + 9000
    sound.tick()
    this.redraw()
    share(this.host, s, (why) => {
      if (why) return this.refuse(why)
      const then = (no: string | null) => {
        if (no) return this.refuse(no)
        this.busy = 0
        // One wants to see it.
        this.hide()
      }
      if (Array.isArray(q)) act('across', [q, s.id], then)
      else act('paint', [q.on, q.n, s.id], then)
    })
  }

  // ------------------------------------------------------------------------- the sketchbook

  private copy(s: Sketch) {
    if (album.full) return this.hint(`화첩은 ${PAGES}장까지입니다. 지난 그림을 지우면 자리가 납니다`, 4)
    this.kept(album.put(album.name(s.name), s.data))
  }
  private drop(s: Sketch) {
    const i = album.list.indexOf(s)
    album.drop(s.key)
    this.sel = (album.list[i] ?? album.list[i - 1])?.key ?? ''
    this.sure = ''
  }
  private kept({ s, kept }: { s: Sketch; kept: boolean }) {
    this.sel = s.key
    if (!kept) this.hint('이 브라우저에는 저장할 자리가 없습니다. 창을 닫으면 이 그림은 사라집니다', 6)
  }
  /** Sits down at the desk, with an empty sheet, a drawing of one's own, or a picture out of a file. */
  begin(s?: Sketch, from?: Partial<Start>) {
    if (this.desk) return
    this.shut?.()
    if (!s && album.full) return this.hint(`화첩은 ${PAGES}장까지입니다. 지난 그림을 지우면 자리가 납니다`, 4)
    const { sound } = this.host
    sound.read()
    const shown = s ? (read(s.data) ?? undefined) : undefined
    const name = s?.name ?? from?.name ?? album.name()
    this.desk = new Desk(sound, { name, shown, ...from }, (d) => {
      this.desk = null
      sound.read()
      if (d && (d.new || !s)) this.kept(album.put(d.name || name, d.data, s?.key))
      else if (d && s) album.rename(s.key, d.name)
      this.redraw()
    })
    this.root.append(this.desk.el)
  }
  /** Asks for a file. */
  private ask() {
    const input = h('input', { type: 'file', accept: 'image/*,.svg' })
    input.addEventListener('change', () => input.files?.[0] && void this.take(input.files[0]))
    input.click()
  }
  /** Turns a file into a drawing. An empty sheet on the desk makes room for it, one that was drawn on does not. */
  async take(file: File) {
    const full = () => {
      const busy = !!this.desk && !this.desk.fresh
      if (busy) this.desk!.tell('지금 그림을 화첩에 넣으면 새 파일을 펼 수 있습니다', 3500)
      return busy
    }
    if (full()) return
    const dots = await openFile(file)
    if (full()) return
    if (!dots) {
      const why = '그림으로 읽을 수 없는 파일입니다'
      return this.desk ? this.desk.tell(why, 3500) : this.refuse(why)
    }
    this.desk?.close(null)
    const name = file.name.replace(/\.[a-z0-9]+$/i, '').normalize('NFC').replace(/[_-]+/g, ' ').trim()
    // Pictures out of the clipboard have no name of their own.
    this.begin(undefined, { name: album.name(/^image$/i.test(name) || !name ? undefined : name.slice(0, TITLE)), dots })
  }

  // ------------------------------------------------------------------------------ looking

  /** Shows a picture as large as it goes, with what there is to say about it. */
  look(a: Art, at?: Struct) {
    const { w, me, act, sound, settings, applySettings } = this.host
    this.shut?.()
    const shut = () => {
      removeEventListener('keydown', keys, true)
      e.remove()
      this.shut = null
    }
    this.shut = shut
    const keys = (k: KeyboardEvent) => {
      if (k.code !== 'Escape' && k.code !== 'Enter' && k.code !== 'Space') return
      k.stopImmediatePropagation()
      k.preventDefault()
      shut()
    }
    const pic = w.pictures.get(a.id)
    const seen = gallery.open(a.id) ? gallery.shown(a.id, 0) : null
    // So close that every edge has to be as fine as the screen.
    const paper = seen && onPaper(seen, clamp(Math.ceil((Math.min(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1)) / Math.max(seen.w, seen.h)), 2, 8))
    paper?.style.setProperty('--r', String(paper.width / paper.height))
    const others = at && !mine(me, at)
    const eyes = others && at.own ? watchers(w, me).filter((q) => q.band === (at.own === 'village' ? 'settler' : at.own)) : []
    const steal = others && HOLDERS.includes(at.piece) ? h('button', { class: 'soft danger', onclick: () => {
      act('takeDown', [at.id], (why) => why && this.refuse(why))
      sound.pilfer()
      shut()
    } }, at.own ? '몰래 떼어 가기' : '떼어 가기') : null
    const hidden = pic && pic.by !== me.id
    const e = h('div', { id: 'gaze', role: 'dialog', 'aria-label': a.title, onclick: (q: Event) => q.target === e && shut() }, h('figure', null,
      paper ? h('div', { class: 'paper' }, paper) : h('p', { class: 'empty' }, gallery.open(a.id) ? '그림이 아직 도착하지 않았습니다.' : '가려 둔 그림입니다.'),
      h('figcaption', null, h('b', null, a.title), h('span', null, `${a.by} 그림. ${told(a)}`),
        steal && at!.own ? h('span', { class: eyes.length ? 'bad' : 'good' }, eyes.length ? `보는 눈: ${eyes.map((q) => q.name).join(', ')}` : '보는 눈이 없습니다') : null,
        h('div', { class: 'line' }, steal, hidden ? h('button', { class: 'soft', onclick: () => {
          const had = settings.veiled.includes(a.id)
          settings.veiled = had ? settings.veiled.filter((q) => q !== a.id) : [...settings.veiled, a.id].slice(-200)
          applySettings()
          sound.tick()
          shut()
        } }, settings.veiled.includes(a.id) ? '다시 보이게 하기' : '이 그림 가리기') : null, h('button', { class: 'soft', onclick: shut }, '닫기')))), h('button', { class: 'close', 'aria-label': '닫기', onclick: shut }, crossMark()))
    this.root.append(e)
    addEventListener('keydown', keys, true)
    sound.read()
  }
}
