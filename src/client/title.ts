// The first screen: a beach, someone lying on it, and who they are going to be.

import type { Look } from '../sim/world.ts'
import { BEARDS, BUILDS, HAIRS, HAIR_STYLES, SKINS } from './body.ts'
import type { Isle } from './door.ts'
import { awayText, isleMark, isleText, type Away } from './others.ts'
import { h } from './ui.ts'

export interface TitleHost {
  saved: { name: string; title: string; day: number } | null
  look: Look
  name?: string
  onLook: (l: Look) => void
  onStart: (name: string) => void
  onContinue: () => void
  /** Something one should know first. */
  note?: string
  /** Islands of others that are open just now. */
  isles: () => Isle[]
  /** Goes over to one of them, as the one who is kept here or as the one just made. */
  onVisit: (to: Isle, name: string | null) => void
  /** The island for all. `null`: there is none, or nothing is known of it yet. */
  all: () => Away | null
  onAll: (name: string | null) => void
}
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`

export function showTitle(host: TitleHost): () => void {
  const root = h('div', { id: 'title' })
  const box = h('div', { class: 'in' })
  root.append(box)
  document.getElementById('app')!.append(root)
  const touch = matchMedia('(pointer: coarse)').matches
  const keys = h('p', { class: 'keys' }, touch ? '땅이나 물건을 누르면 움직입니다. 두 손가락으로 확대하고 돌립니다.' : '땅이나 물건을 누르면 움직입니다. Q W E R D F 기술, Space 구르기, 휠 확대, Z X 회전.')
  let making = !host.saved
  const NAMELESS = '이름 없는 이'

  // Others may open their islands while one is still looking at oneself.
  const open = h('div', { class: 'card isles', hidden: true, role: 'group', 'aria-label': '지금 열려 있는 섬' })
  let sign = ''
  const look = () => {
    const isles = host.isles()
    const now = JSON.stringify(isles)
    if (now === sign) return
    sign = now
    open.hidden = !isles.length
    open.replaceChildren(h('h2', null, '지금 열려 있는 섬'), h('div', { class: 'folk' }, isles.map((i) => h('div', { class: 'with' }, isleMark(), h('b', null, `${i.name}의 섬`), h('span', null, isleText(i)), h('button', { class: 'chip', onclick: () => {
      host.onVisit(i, making ? (box.querySelector('input')?.value.trim() || NAMELESS) : null)
    } }, '함께 살기')))))
  }
  // The island that is there for all, whether anybody is on it or not.
  const shared = h('div', { class: 'card all', hidden: true, role: 'group', 'aria-label': '모두의 섬' })
  let told = ''
  const tell = () => {
    const a = host.all()
    const text = a ? awayText(a) : ''
    const back = !!a?.kept?.folk.some(([id]) => id === a.me)
    const now = `${text}${back}${a?.may}`
    if (now === told) return
    told = now
    shared.hidden = !a
    if (a) shared.replaceChildren(h('div', { class: 'with' }, isleMark(true), h('b', null, '모두의 섬'), h('span', null, text), h('button', { class: 'chip', disabled: !a.open && a.waker === null && a.may === false, onclick: () => host.onAll(making ? (box.querySelector('input')?.value.trim() || NAMELESS) : null) }, back ? '돌아가기' : '들어가기')),
      h('p', null, '주인이 없는 섬입니다. 모두가 떠나도 날이 흐르고, 지은 것은 남습니다.'))
  }
  const beat = setInterval(() => {
    look()
    tell()
  }, 700)
  const note = host.note ? h('p', { class: 'note', role: 'status' }, host.note) : null

  const go = () => {
    clearInterval(beat)
    root.classList.add('off')
    setTimeout(() => root.remove(), 800)
  }
  const draw = () => {
    const head = [h('h1', { class: 'mark' }, 'Game', h('i', null, '&'), 'Game'), note ?? h('p', { class: 'tag' }, making ? '바다가 당신을 데려왔습니다. 가진 것은 없습니다.' : '섬은 그대로 기다리고 있습니다.')]
    if (!making && host.saved) {
      const s = host.saved
      box.replaceChildren(...head,
        h('div', { class: 'card maker' }, h('p', null, h('b', null, s.name), `, ${s.title}. ${s.day}일째`),
          h('button', { class: 'go', onclick: () => { go(); host.onContinue() } }, '이어서 살기'),
          h('button', { class: 'soft', onclick: () => { making = true; host.onLook(host.look); draw() } }, '새 사람으로 처음부터')),
        shared, open, keys)
      box.querySelector<HTMLButtonElement>('.go')!.focus()
      return
    }
    const l = host.look
    const name = h('input', { maxLength: 10, placeholder: '이름', 'aria-label': '이름', value: box.querySelector('input')?.value ?? host.name ?? '', autocomplete: 'off', spellcheck: false })
    const set = (k: keyof Look, v: number) => {
      l[k] = v
      host.onLook(l)
      for (const b of box.querySelectorAll<HTMLElement>(`[data-k="${k}"]`)) b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v))
    }
    const swatch = (k: keyof Look, list: number[], label: string) => h('div', { class: 'swatches', role: 'group', 'aria-label': label }, list.map((c, i) => h('button', { style: `background:${css(c)}`, 'aria-label': `${label} ${i + 1}`, 'aria-pressed': String(l[k] === i), 'data-k': k, 'data-v': i, onclick: () => set(k, i) })))
    const chips = (k: keyof Look, list: string[], label: string) => h('div', { class: 'pick', role: 'group', 'aria-label': label }, list.map((c, i) => h('button', { class: 'chip', 'aria-pressed': String((l[k] ?? 0) === i), 'data-k': k, 'data-v': i, onclick: () => set(k, i) }, c)))
    const start = () => {
      go()
      host.onStart(name.value.trim() || NAMELESS)
    }
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) start()
    })
    box.replaceChildren(...head,
      h('div', { class: 'card maker' },
        h('div', { class: 'row' }, h('span', null, '이름'), name),
        h('div', { class: 'row' }, h('span', null, '몸'), chips('build', BUILDS, '몸')),
        h('div', { class: 'row' }, h('span', null, '피부'), swatch('skin', SKINS, '피부')),
        h('div', { class: 'row' }, h('span', null, '머리'), chips('hair', HAIR_STYLES.map((s) => s.replace(' 머리', '').replace('머리', '')), '머리 모양')),
        h('div', { class: 'row' }, h('span', null, '머리색'), swatch('hairColor', HAIRS, '머리색')),
        h('div', { class: 'row' }, h('span', null, '수염'), chips('beard', BEARDS, '수염')),
        h('button', { class: 'go', onclick: start }, '눈을 뜬다')),
      shared, open, keys)
  }
  draw()
  look()
  tell()
  return () => {
    clearInterval(beat)
    root.remove()
  }
}
