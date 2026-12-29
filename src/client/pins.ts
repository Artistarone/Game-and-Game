// Labels that stay with things in the world.

import * as THREE from 'three'
import { h } from './ui.ts'

interface Floating {
  el: HTMLElement
  x: number
  y: number
  z: number
  t: number
  life: number
  rise: number
  side: number
}

interface Held {
  el: HTMLElement
  used: boolean
  text: string
  /** How many of its lines there was room for. */
  lines: number
  /** How far it is held above its place, because another one is there already. */
  up: number
}

export class Pins {
  private readonly root: HTMLElement
  private readonly held = new Map<string, Held>()
  /** The room that names take up in this picture: left, top, right, bottom. */
  private taken: [number, number, number, number][] = []
  private floating: Floating[] = []
  private readonly v = new THREE.Vector3()
  private cam!: THREE.PerspectiveCamera
  private w = 1
  private h = 1

  constructor(root: HTMLElement) {
    this.root = root
  }
  begin(cam: THREE.PerspectiveCamera, w: number, hh: number) {
    this.cam = cam
    this.w = w
    this.h = hh
    this.taken.length = 0
    for (const p of this.held.values()) p.used = false
  }
  private at(x: number, y: number, z: number): [number, number, boolean] {
    const v = this.v.set(x, y, z).project(this.cam)
    return [(v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h, v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15]
  }
  /** Keeps a label in place for as long as it is asked for every frame. */
  hold(key: string, cls: string, x: number, y: number, z: number, text: string, bar?: number) {
    let [sx, sy, ok] = this.at(x, y, z)
    let p = this.held.get(key)
    if (!ok) return
    if (!p) {
      const el = h('div', { class: `pin ${cls}` }, bar === undefined ? null : h('span'))
      this.root.append(el)
      p = { el, used: true, text: '\u0000', lines: 2, up: 0 }
      this.held.set(key, p)
    }
    p.used = true
    if (cls.startsWith('tag')) {
      const room = cls.includes('mate') ? this.above(p, text, sx, sy) : this.fit(p, text, sx, sy, key === 'me' || cls !== 'tag')
      p.el.classList.toggle('dim', !room)
      text = room || p.text
      sy -= p.up
    }
    if (bar !== undefined) (p.el.firstChild as HTMLElement).style.width = `${Math.max(0, Math.min(1, bar)) * 100}%`
    else if (p.text !== text) {
      p.text = text
      const [a, b] = text.split('\n')
      p.el.replaceChildren(a, ...(b ? [h('i', null, b)] : []))
    }
    p.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`
  }
  /** Whoever plays is always named: if need be above the others. */
  private above(p: Held, text: string, x: number, y: number): string {
    const lines = text.split('\n')
    const w = Math.max(...lines.map((l) => l.length * 6.6))
    let up = 0
    for (let i = 0; i < 6; i++) {
      const hit = this.taken.find(([l, t, r, b]) => x - w < r && x + w > l && y - up - lines.length * 17 < b && y - up > t)
      if (!hit) break
      up = y - hit[1] + 2
    }
    p.up += (up - p.up) * 0.22
    this.taken.push([x - w, y - up - lines.length * 17, x + w, y - up])
    return text
  }
  /** In a crowd names give way to each other: first the second line goes, then the name. */
  private fit(p: Held, text: string, x: number, y: number, sure: boolean): string {
    const lines = text.split('\n')
    for (let n = lines.length; n > 0; n--) {
      const w = Math.max(lines[0].length * 6.3, n > 1 ? lines[1].length * 5.8 : 0)
      // It takes a little more room to come back than to stay, or they would flicker.
      const gap = n > p.lines ? 5 : -1
      if (!sure && this.taken.some(([l, t, r, b]) => x - w - gap < r && x + w + gap > l && y - n * 17 - gap < b && y + gap > t)) continue
      this.taken.push([x - w, y - n * 17, x + w, y])
      p.lines = n
      return lines.slice(0, n).join('\n')
    }
    p.lines = 0
    return ''
  }
  /** A word that floats up and fades. */
  float(cls: string, text: string, x: number, y: number, z: number, life = 1.1, rise = 1.1) {
    if (this.floating.length > 24) this.floating.shift()!.el.remove()
    const el = h('div', { class: `pin ${cls}` }, text)
    this.root.append(el)
    this.floating.push({ el, x, y, z, t: 0, life, rise, side: (Math.random() - 0.5) * 1.1 })
  }
  end(dt: number) {
    for (const [k, p] of this.held) if (!p.used) {
      p.el.remove()
      this.held.delete(k)
    }
    this.floating = this.floating.filter((f) => {
      f.t += dt
      const q = f.t / f.life
      if (q >= 1) {
        f.el.remove()
        return false
      }
      const [sx, sy, ok] = this.at(f.x + f.side * q, f.y + f.rise * (1 - (1 - q) ** 2), f.z)
      f.el.style.opacity = ok ? String(Math.min(1, (1 - q) * 2.6)) : '0'
      const s = 1 + Math.max(0, 0.16 - f.t) * 3
      f.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(2)})`
      return true
    })
  }
}
