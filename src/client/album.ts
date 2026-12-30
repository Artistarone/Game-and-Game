// The sketchbook: every drawing one has made or brought along. It lies in this browser beside the island, and comes along
// to every other one.

import { idOf, read } from '../sim/ink.ts'
import { PART, TITLE } from '../sim/pictures.ts'
import { onPaper } from './pictures.ts'
import { STARTERS } from './starters.ts'
import type { Host } from './ui.ts'

export interface Sketch {
  /** Stays the same when the drawing is changed. */
  key: string
  name: string
  /** By what the world knows the drawing, and the drawing itself. */
  id: string
  data: string
}
const KEY = 'gameandgame.sketches.1'
/** How many pages it has. */
export const PAGES = 60
/** Milliseconds in every frame for getting small pictures of the drawings ready. */
const PACE = 5

const sketch = (name: string, data: string, key = Math.random().toString(36).slice(2, 10)): Sketch => ({ key, name: name.slice(0, TITLE), id: idOf(data), data })

class Album {
  /** The latest first. */
  list: Sketch[] = []
  /** Counts up with every change. */
  rev = 0
  private opened = false
  private readonly small = new Map<string, HTMLCanvasElement>()
  private readonly todo: Sketch[] = []

  /** Opens it. The first time there are a few drawings in it already. */
  open() {
    if (this.opened) return
    this.opened = true
    addEventListener('storage', (e) => e.key === KEY && this.look())
    if (this.look()) return
    this.list = STARTERS.map(([name, data]) => sketch(name, data))
    this.save()
  }
  /** Reads what was put down the last time. */
  private look(): boolean {
    try {
      const d: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (!Array.isArray(d)) return false
      this.list = d.filter((q): q is [string, string, string] => Array.isArray(q) && q.length > 2 && q.every((v) => typeof v === 'string')).map(([k, n, s]) => sketch(n, s, k))
      this.rev++
      return true
    } catch {
      return false
    }
  }
  /** `false`: there is no room for it in this browser. */
  private save(): boolean {
    this.rev++
    try {
      localStorage.setItem(KEY, JSON.stringify(this.list.map((s) => [s.key, s.name, s.data])))
      return true
    } catch {
      return false
    }
  }

  get full() {
    return this.list.length >= PAGES
  }
  find(key: string) {
    return this.list.find((s) => s.key === key)
  }
  /** The letters of a drawing, if it is in here. */
  data(id: string): string | undefined {
    return this.list.find((s) => s.id === id)?.data
  }
  /** A name nothing in here has yet. */
  name(of = '그림'): string {
    const had = new Set(this.list.map((s) => s.name))
    if (of !== '그림' && !had.has(of)) return of
    for (let i = of === '그림' ? 1 : 2; ; i++) {
      const n = `${of.slice(0, TITLE - 3)} ${i}`
      if (!had.has(n)) return n
    }
  }
  /** Puts a drawing on the first page, or in the place of an older one. */
  put(name: string, data: string, key?: string): { s: Sketch; kept: boolean } {
    const s = sketch(name, data, key)
    const i = this.list.findIndex((q) => q.key === key)
    if (i >= 0) this.list[i] = s
    else this.list.unshift(s)
    return { s, kept: this.save() }
  }
  rename(key: string, name: string) {
    const s = this.find(key)
    if (!s || !name.trim() || s.name === name.trim()) return
    s.name = name.trim().slice(0, TITLE)
    this.save()
  }
  drop(key: string) {
    this.list = this.list.filter((s) => s.key !== key)
    this.save()
  }

  /** A small picture of it. It fills in as soon as there is time. */
  thumb(s: Sketch): HTMLCanvasElement {
    let c = this.small.get(s.id)
    if (!c) {
      c = document.createElement('canvas')
      c.width = c.height = 1
      this.small.set(s.id, c)
      this.todo.push(s)
    }
    return c
  }
  tick() {
    if (!this.todo.length) return
    const t = performance.now()
    while (this.todo.length && performance.now() - t < PACE) {
      const s = this.todo.shift()!
      const shown = read(s.data)
      const c = this.small.get(s.id)
      if (!shown || !c) continue
      const p = onPaper(shown, Math.max(shown.w, shown.h) <= 96 ? 2 : 1)
      c.width = p.width
      c.height = p.height
      c.getContext('2d')!.drawImage(p, 0, 0)
    }
  }
}
export const album = new Album()

/** Hands a drawing over to the world one is in, a piece at a time, unless it has it already. */
export function share({ w, me, act }: Host, s: Sketch, then: (why: string | null) => void) {
  const had = w.pictures.get(s.id)
  if (had && (had.by !== me.id || had.name === s.name)) return then(null)
  const n = Math.ceil(s.data.length / PART)
  const next = (i: number) => act('lend', [s.id, s.name, i, n, s.data.slice(i * PART, (i + 1) * PART)], (why) => {
    if (why) then(why)
    // Of one that is there only the name was new.
    else if (had || i + 1 >= n) then(null)
    else next(i + 1)
  })
  next(0)
}
