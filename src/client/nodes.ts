// Draws the trees, rocks and plants around the camera, a few models at a time.

import * as THREE from 'three'
import type { World, Node } from '../sim/world.ts'
import type { NodeKind } from '../sim/data.ts'
import { NODES } from '../sim/data.ts'
import { modelOf, VARIANTS } from './flora.ts'
import { lambert, stylize, U } from './style.ts'

const CAP = 260
class Batch {
  readonly mesh: THREE.InstancedMesh
  readonly fx: THREE.InstancedBufferAttribute
  n = 0
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) {
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3)
    this.fx.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aFx', this.fx)
    this.mesh = new THREE.InstancedMesh(geo, mat, CAP)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1))
  }
  add(m: THREE.Matrix4, tint: THREE.Color, hit: number, glow: number, fade: number) {
    if (this.n >= CAP) return
    this.mesh.setMatrixAt(this.n, m)
    this.mesh.setColorAt(this.n, tint)
    this.fx.setXYZ(this.n, hit, glow, fade)
    this.n++
  }
  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (!this.n) return
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.fx]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
}

interface Falling {
  node: Node
  dir: number
  t: number
}

export class NodeView {
  readonly group = new THREE.Group()
  private readonly batches = new Map<string, Batch>()
  private readonly hits = new Map<number, number>()
  private falling: Falling[] = []
  private rising = new Map<number, number>()
  private at = new THREE.Vector3(1e9, 0, 0)
  private since = 0
  private readonly world: World
  dirty = true
  hover = -1
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly q2 = new THREE.Quaternion()
  private readonly up = new THREE.Vector3(0, 1, 0)
  private readonly p = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly tint = new THREE.Color()

  constructor(world: World) {
    this.world = world
  }

  /** Builds the models. Slow, so it reports how far along it is. */
  *build(): Generator<number> {
    const tall = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, fx: true, hole: true, rim: 0.55 })
    const small = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, fx: true, rim: 0.4 })
    const kinds = Object.keys(NODES) as NodeKind[]
    let done = 0
    for (const kind of kinds) {
      for (let v = 0; v < VARIANTS; v++) for (const gone of [false, true]) {
        if ((kind === 'crate' || kind === 'bottle') && v > 0) continue
        const g = modelOf(kind, v, gone)
        if (!g) continue
        const b = new Batch(g.build(), NODES[kind].solid > 0 && !gone ? tall : small, true)
        this.batches.set(kind + v + (gone ? 'x' : ''), b)
        this.group.add(b.mesh)
      }
      yield ++done / kinds.length
    }
  }

  knock(id: number) {
    this.hits.set(id, U.uTime.value)
    this.dirty = true
  }
  fell(id: number, dir: number) {
    const node = this.world.nodes.get(id)
    if (node && NODES[node.kind].skill === 'wood') this.falling.push({ node: { ...node }, dir, t: 0 })
    this.dirty = true
  }
  sprout(id: number) {
    this.rising.set(id, 0)
    this.dirty = true
  }

  update(dt: number, focus: THREE.Vector3, radius: number) {
    this.since += dt
    const moving = this.falling.length > 0 || this.rising.size > 0
    if (!moving && !this.dirty && this.since < 0.4 && focus.distanceTo(this.at) < 1.5) return
    this.at.copy(focus)
    this.since = 0
    this.dirty = false
    for (const [id, t] of this.rising) {
      if (t > 1) this.rising.delete(id)
      else this.rising.set(id, t + dt * 1.4)
    }
    const w = this.world
    for (const b of this.batches.values()) b.n = 0
    for (const n of w.nodesNear(focus.x, focus.z, radius)) {
      const one = n.kind === 'crate' || n.kind === 'bottle'
      const b = this.batches.get(n.kind + (one ? 0 : n.v) + (n.gone ? 'x' : ''))
      if (!b) continue
      const y = w.groundY(n.x, n.z) - (n.kind === 'driftwood' ? 0.02 : 0)
      const g = this.rising.get(n.id)
      const s = n.s * (g === undefined ? 1 : Math.min(1, g) ** 0.5 * (1 + Math.sin(Math.min(1, g) * Math.PI) * 0.18))
      this.q.setFromAxisAngle(this.up, n.r)
      b.add(this.m.compose(this.p.set(n.x, y, n.z), this.q, this.s.setScalar(s)), this.shade(n), this.hits.get(n.id) ?? -9, n.id === this.hover ? 1 : 0, 0)
    }
    // Trees on their way down.
    for (const f of this.falling) {
      f.t += dt
      const n = f.node
      const b = this.batches.get(n.kind + n.v)
      if (!b) continue
      const k = Math.min(1, f.t / 1.05)
      const tip = k * k * k * 1.5 + Math.max(0, Math.sin((f.t - 1.05) * 14) * Math.exp(-(f.t - 1.05) * 6) * 0.05 * (f.t > 1.05 ? 1 : 0))
      const axis = this.p.set(Math.cos(f.dir), 0, -Math.sin(f.dir)).clone()
      this.q2.setFromAxisAngle(axis, tip)
      this.q.setFromAxisAngle(this.up, n.r).premultiply(this.q2)
      const fade = Math.max(0, (f.t - 1.5) / 0.7)
      b.add(this.m.compose(this.p.set(n.x, w.terrain.h(n.x, n.z) + 0.3 - fade * 0.3, n.z), this.q, this.s.setScalar(n.s)), this.shade(n), -9, 0, fade)
    }
    this.falling = this.falling.filter((f) => f.t < 2.2)
    for (const b of this.batches.values()) b.end()
  }

  /** No two of a kind are quite the same colour. */
  private shade(n: Node) {
    const a = ((n.id * 7919) % 97) / 97
    const b = ((n.id * 104729) % 89) / 89
    return this.tint.setRGB(0.93 + a * 0.14, 0.94 + b * 0.1, 0.92 + (1 - a) * 0.12)
  }
}
