// Keeps the ground and the scenery of the island one is near, and makes the next one before one gets there.

import * as THREE from 'three'
import type { Land } from '../sim/land.ts'
import type { World } from '../sim/world.ts'
import { decorOf } from './decor-abroad.ts'
import type { Decor } from './decor.ts'
import { Ground, Water } from './ground.ts'
import { markFloors } from './style.ts'

/** Metres from the middle of an island at which it is made ready, and at which it must be there. */
const MAKE = 285
const NEED = 165
/** The island one has left is put away this far from its middle. */
const DROP = 200

interface Scene {
  land: Land
  ground: Ground
  decor: Decor
}

export class Scenery {
  readonly group = new THREE.Group()
  water!: Water
  now!: Scene
  private next: { land: Land; work: Generator<number, Scene> } | null = null
  private readonly w: World
  private readonly gl: THREE.WebGLRenderer
  private readonly camera: THREE.Camera
  /** Side of the painting in pixels, and how much small stuff there may be. */
  private readonly size: number
  private readonly amount: number

  constructor(w: World, gl: THREE.WebGLRenderer, camera: THREE.Camera, size: number, amount: number) {
    this.w = w
    this.gl = gl
    this.camera = camera
    this.size = size
    this.amount = amount
  }

  /** The island closest to a spot, and how far its middle is. */
  private closest(x: number, z: number): [Land, number] {
    let best: Land = this.w.terrain.home
    let bd = Infinity
    for (const l of this.w.terrain.lands) {
      const d = Math.hypot(l.ox - x, l.oz - z)
      if (d < bd) [best, bd] = [l, d]
    }
    return [best, bd]
  }

  private *make(land: Land): Generator<number, Scene> {
    const ground = new Ground(land)
    let n = 0
    // Rough shares of the whole, only for the bar one watches at the start.
    for (const _ of ground.build(this.gl, this.w.nodes.values(), this.size)) yield Math.min(0.45, (++n / 90) * 0.45)
    const decor = decorOf(land, ground, this.amount)
    n = 0
    for (const _ of decor.build()) yield Math.min(0.99, 0.45 + (++n / 170) * 0.55)
    return { land, ground, decor }
  }

  /** The first island, before anything is seen. Says how far along it is. */
  *begin(x: number, z: number): Generator<number> {
    const l = this.w.terrain.at(x, z) ?? this.w.terrain.home
    const work = this.make(l)
    for (;;) {
      const q = work.next()
      if (q.done) {
        this.water = new Water(q.value.ground)
        this.put(q.value)
        return
      }
      yield q.value
    }
  }
  private put(s: Scene) {
    if (this.now) this.drop(this.now)
    this.now = s
    this.group.add(s.ground.mesh, s.decor.group)
    this.water.show(s.ground)
    this.floors()
  }
  private drop(s: Scene) {
    this.group.remove(s.ground.mesh, s.decor.group)
    s.ground.dispose()
    s.decor.dispose()
  }
  /** Clears plants away from under what is built on the island in view. */
  floors() {
    markFloors(this.w.bare(), this.now.land)
  }

  /** Works on the island ahead for a few milliseconds of every frame. `behind` is what lies behind a door one is close to. */
  update(x: number, z: number, sudden = false, behind: Land | null = null) {
    const [land, d] = this.closest(x, z)
    if (land === this.now.land) {
      const ahead = behind?.ready && behind !== land ? behind : null
      if (ahead) {
        if (this.ready?.land !== ahead && this.work(ahead, 5)) this.warm()
      } else if (d < NEED) {
        // Turned back before it was done, or the door is out of reach.
        this.next = null
        this.forget()
      }
      return
    }
    if (this.ready && this.ready.land !== land) this.forget()
    if (!land.ready || (d > MAKE && !this.next && !this.ready)) return
    const old = Math.hypot(this.now.land.ox - x, this.now.land.oz - z)
    const must = sudden || d < NEED
    if (!this.ready) this.work(land, must ? Infinity : d < 220 ? 9 : 5)
    if (this.ready && (must || old > DROP)) {
      const s = this.ready
      this.warm()
      this.ready = null
      this.put(s)
    }
  }
  /** Goes on with an island for some milliseconds. True once it is there. */
  private work(land: Land, ms: number): boolean {
    if (this.next?.land !== land) this.next = { land, work: this.make(land) }
    const until = performance.now() + ms
    while (performance.now() < until) {
      const q = this.next.work.next()
      if (!q.done) continue
      this.forget()
      this.ready = q.value
      this.next = null
      return true
    }
    return false
  }
  private warm() {
    this.gl.compile(this.ready!.decor.group, this.camera, this.group.parent as THREE.Scene)
  }
  private forget() {
    if (this.ready) this.drop(this.ready)
    this.ready = null
  }
  /** What is done but not shown yet. */
  private ready: Scene | null = null
}
