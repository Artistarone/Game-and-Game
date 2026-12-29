// The other people. They are drawn just like the player, but only while they are near.

import * as THREE from 'three'
import type { Player, World } from '../sim/world.ts'
import type { Seat } from './beasts.ts'
import type { BoatView } from './boats.ts'
import { strokeOf } from './daily.ts'
import { PersonView } from './person.ts'

interface One {
  v: PersonView
  /** Moment of the last blow taken. */
  hurt: number
  steps: number
  on: boolean
  chair: boolean
  stroke: number
}

/** Whether somebody has a chair under them. Those who live here keep to it between one thing and the next. */
export function onChair(w: World, p: Player) {
  const a = p.act
  if (p.speed > 0.3 || !(a.k === 'sit' || a.k === 'eat' || (a.k === 'idle' && p.mind) || (a.k === 'mime' && ['clap', 'laugh', 'wave', 'cheer'].includes(a.what)))) return false
  for (const s of w.propsNear(p.x, p.z, 1)) if (s.piece === 'chair' && Math.hypot(s.x - p.x, s.z - p.z) < 0.35) return true
  return false
}

export class Crowd {
  readonly group = new THREE.Group()
  private readonly w: World
  private readonly all = new Map<string, One>()
  private wait = 0
  private clock = 0
  hover = ''
  /** Somebody's foot came down. */
  onStep: (p: Player) => void = () => {}
  /** One stroke of the work somebody is at. */
  onStroke: (p: Player) => void = () => {}
  /** Where somebody sits who rides, once their animal has moved. */
  seat: (p: Player, dt: number) => Seat | null = () => null
  /** Whether a place is out of sight under a roof. */
  covered: (x: number, z: number) => boolean = () => false
  private readonly boats: BoatView

  constructor(w: World, boats: BoatView) {
    this.w = w
    this.boats = boats
  }
  /** Makes everybody's body before anything is shown, or on a small machine only of those who are close. */
  *build(x: number, z: number, all: boolean): Generator<number> {
    const near = this.w.players.filter((p) => p.mind && (all || Math.hypot(p.x - x, p.z - z) < 45))
    for (let i = 0; i < near.length; i++) {
      this.make(near[i])
      yield (i + 1) / near.length
    }
  }
  private make(p: Player): One {
    const v = new PersonView({ ...p.look })
    const o: One = { v, hurt: -9, steps: 0, on: true, chair: false, stroke: -1 }
    v.settle({ x: p.x, y: p.y, z: p.z, dir: p.dir, speed: 0, act: { k: 'idle' }, gear: p.gear, dead: 0, wet: 0, hurt: 0 })
    this.group.add(v.group)
    this.all.set(p.id, o)
    return o
  }
  view(id: string): PersonView | undefined {
    const o = this.all.get(id)
    return o?.on ? o.v : undefined
  }
  hurt(id: string) {
    const o = this.all.get(id)
    if (o) o.hurt = this.clock
  }
  drop(id: string) {
    const o = this.all.get(id)
    if (!o) return
    this.group.remove(o.v.group)
    o.v.dispose()
    this.all.delete(id)
  }
  update(dt: number, focus: THREE.Vector3, radius: number, me: Player | null, ready: (p: Player) => boolean) {
    this.clock += dt
    this.wait -= dt
    const { w } = this
    const here = new Set<string>()
    for (const p of w.players) {
      here.add(p.id)
      if (p === me) continue
      const d = Math.hypot(p.x - focus.x, p.z - focus.z)
      let o = this.all.get(p.id)
      if (!o) {
        // One at a time, so that nothing stutters when a village comes into view.
        if (d > radius + 14 || this.wait > 0) continue
        this.wait = 0.12
        o = this.make(p)
      }
      const on = d < radius + 5 && !(p.auras.some((a) => a.k === 'hidden') && p.hp > 0) && !this.covered(p.x, p.z)
      if (on !== o.on) {
        o.on = on
        o.v.group.visible = on
      }
      if (!on) continue
      o.v.glow = this.hover === p.id ? 0.22 : 0
      o.chair = onChair(w, p)
      const s = strokeOf(p.act)
      if (s > o.stroke && s >= 0) this.onStroke(p)
      o.stroke = s
      o.v.update(dt, {
        seat: p.ride ? this.seat(p, dt) : null,
        x: p.x, y: p.y + this.boats.lift(p), z: p.z, dir: p.dir, speed: p.speed, act: p.act, gear: p.gear, dead: p.dead, wet: p.aboard === null ? w.wet(p.x, p.z) : 0, auras: p.auras, swim: p.swim, helm: this.boats.helm(p),
        hurt: Math.max(0, 1 - (this.clock - o.hurt) * 4), ready: ready(p), chair: o.chair, thrown: w.shots.some((s) => s.by === p.id && (s.k === 'axe' || s.k === 'spear')),
      })
      if (o.v.steps !== o.steps) {
        o.steps = o.v.steps
        this.onStep(p)
      }
    }
    // Whoever is out of sight on a visit, or has left.
    for (const [id, o] of this.all) if (o.on && !here.has(id)) o.on = o.v.group.visible = false
  }
}
