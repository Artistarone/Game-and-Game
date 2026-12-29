// Lines in the water: rod, line and float of everyone who fishes, and what comes up on them.

import * as THREE from 'three'
import type { ItemId } from '../sim/data.ts'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { Act } from '../sim/world.ts'
import { Geo } from './geo.ts'
import { float } from './goods.ts'
import { lambert, stylize } from './style.ts'
import { iconGeo } from './things.ts'

type Fishing = Extract<Act, { k: 'fish' }>
/** One who fishes, and where the end of the rod is. */
export interface Angler {
  act: Fishing
  tip: THREE.Vector3
}
interface Leap {
  mesh: THREE.Mesh
  t: number
  from: THREE.Vector3
  to: () => THREE.Vector3
  done: () => void
}
const POINTS = 15
const MOST = 6

export class Lines {
  readonly group = new THREE.Group()
  private readonly floats: THREE.Mesh[]
  private readonly line = new THREE.BufferGeometry()
  private readonly ribbon: THREE.Mesh
  private readonly at = new Float32Array(MOST * POINTS * 6)
  private readonly mat = stylize(lambert({}), { rim: 0.5, gloss: true })
  private leaps: Leap[] = []

  constructor() {
    const g = new Geo()
    float(g, [0, 0, 0], 2)
    const geo = g.build()
    this.floats = Array.from({ length: MOST }, () => {
      const m = new THREE.Mesh(geo, this.mat)
      m.castShadow = true
      m.visible = false
      return m
    })
    const index: number[] = []
    for (let l = 0; l < MOST; l++) for (let i = 0; i < POINTS - 1; i++) {
      const a = (l * POINTS + i) * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    this.line.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage))
    this.line.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.at.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    this.line.setIndex(index)
    this.ribbon = new THREE.Mesh(this.line, new THREE.MeshLambertMaterial({ color: 0xfff6e2, side: THREE.DoubleSide }))
    this.ribbon.frustumCulled = false
    this.group.add(...this.floats, this.ribbon)
  }

  /** Where the float is right now: in the air behind, on its way out, or on the water. */
  private end(a: Fishing, tip: THREE.Vector3, level: number, clock: number): THREE.Vector3 {
    const rest = new THREE.Vector3(a.x, level, a.z)
    const hang = tip.clone()
    hang.y -= 0.42
    if (a.t < -0.9) {
      const k = smoothstep(-1.3, -0.9, a.t)
      rest.lerp(hang, k)
      rest.y += Math.sin(k * Math.PI) * 1.1
      return rest
    }
    if (a.t < -0.44) return hang
    if (a.t < 0) {
      const k = clamp((a.t + 0.44) / 0.44)
      hang.lerp(rest, k)
      hang.y += Math.sin(k * Math.PI) * 1.3
      return hang
    }
    const tug = a.t < a.bite ? 0 : smoothstep(a.bite, a.bite + 0.07, a.t)
    rest.x += Math.sin(clock * 0.7 + a.z) * 0.06 + tug * Math.sin(clock * 23) * 0.05
    rest.z += Math.cos(clock * 0.6 + a.x) * 0.06
    rest.y += 0.03 + Math.sin(clock * 2.3 + a.x) * 0.018 - tug * (0.14 + 0.09 * Math.sin(clock * 19))
    return rest
  }

  update(dt: number, all: Angler[], level: number, eye: THREE.Vector3, clock: number) {
    const side = new THREE.Vector3()
    const along = new THREE.Vector3()
    const p = new THREE.Vector3()
    let n = 0
    for (const { act, tip } of all.slice(0, MOST)) {
      const e = this.end(act, tip, level, clock)
      const f = this.floats[n]
      f.visible = true
      f.position.copy(e)
      f.rotation.set(act.t < 0 ? act.t * 7 : Math.sin(clock * 1.9) * 0.16, 0, act.t >= act.bite ? 0.5 : Math.cos(clock * 1.6) * 0.14)
      // Slack while one waits, tight when something pulls.
      const far = tip.distanceTo(e)
      const sag = act.t < 0 ? 0.12 : lerp(0.2 + far * 0.045, 0.02, smoothstep(act.bite, act.bite + 0.08, act.t))
      along.subVectors(e, tip)
      side.crossVectors(along, p.subVectors(eye, tip)).normalize()
      for (let i = 0; i < POINTS; i++) {
        const u = i / (POINTS - 1)
        p.lerpVectors(tip, e, u)
        p.y -= sag * 4 * u * (1 - u)
        if (act.t >= 0) p.y = Math.max(p.y, level + 0.02)
        const w = 0.0085
        const o = (n * POINTS + i) * 6
        this.at[o] = p.x + side.x * w
        this.at[o + 1] = p.y + side.y * w
        this.at[o + 2] = p.z + side.z * w
        this.at[o + 3] = p.x - side.x * w
        this.at[o + 4] = p.y - side.y * w
        this.at[o + 5] = p.z - side.z * w
      }
      n++
    }
    for (let i = n; i < MOST; i++) this.floats[i].visible = false
    this.ribbon.visible = n > 0
    this.line.setDrawRange(0, n * (POINTS - 1) * 6)
    this.line.attributes.position.needsUpdate = n > 0

    this.leaps = this.leaps.filter((l) => {
      l.t += dt / 0.66
      const k = clamp(l.t)
      l.mesh.position.lerpVectors(l.from, l.to(), k)
      l.mesh.position.y += Math.sin(k * Math.PI) * 1.5
      l.mesh.rotation.set(k * 5, k * 3, Math.sin(k * 26) * 0.5)
      l.mesh.scale.setScalar(lerp(1, 0.55, smoothstep(0.7, 1, k)) * (l.mesh.userData.size as number))
      if (k < 1) return true
      this.group.remove(l.mesh)
      l.mesh.geometry.dispose()
      l.done()
      return false
    })
  }

  /** Something comes out of the water and into the hand. */
  leap(id: ItemId, x: number, y: number, z: number, to: () => THREE.Vector3, done: () => void) {
    const g = iconGeo({ id })
    const geo = g instanceof Geo ? g.build() : g.clone()
    geo.center()
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo, this.mat)
    mesh.castShadow = true
    mesh.userData.size = 0.36 / Math.max(0.01, geo.boundingSphere!.radius)
    this.leaps.push({ mesh, t: 0, from: new THREE.Vector3(x, y, z), to, done })
    this.group.add(mesh)
  }
}
