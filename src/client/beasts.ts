// Creatures: rabbit, deer, boar, wolf, and the Keeper that walks round the island.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep, turn } from '../sim/rng.ts'
import type { Species } from '../sim/data.ts'
import type { Animal, Keeper, World } from '../sim/world.ts'
import { BUILD, FRAMES, NAMES, buildKeeper, type Bone } from './creatures.ts'
import { C, type V3 } from './geo.ts'
import { glowTexture, lambert, stylize } from './style.ts'

type Angles = Record<Bone, V3>
class Body {
  readonly group = new THREE.Group()
  readonly bones: THREE.Bone[] = []
  readonly by = {} as Record<Bone, THREE.Bone>
  readonly mesh: THREE.SkinnedMesh
  readonly mat: THREE.MeshLambertMaterial
  readonly now: Angles
  readonly base: V3
  y = 0
  constructor(kind: Species | 'keeper', geo: THREE.BufferGeometry, mat: THREE.MeshLambertMaterial) {
    const F = FRAMES[kind]
    this.mat = mat
    const at: Record<Bone, V3> = {
      body: [0, F.h, 0], neck: F.neck, head: F.head, tail: F.tail,
      fl: [F.wide, F.h, F.half], flk: [F.wide, F.knee, F.half], fr: [-F.wide, F.h, F.half], frk: [-F.wide, F.knee, F.half],
      bl: [F.wide, F.h, -F.half], blk: [F.wide, F.knee, -F.half], br: [-F.wide, F.h, -F.half], brk: [-F.wide, F.knee, -F.half],
    }
    const up: Partial<Record<Bone, Bone>> = { neck: 'body', head: 'neck', tail: 'body', fl: 'body', flk: 'fl', fr: 'body', frk: 'fr', bl: 'body', blk: 'bl', br: 'body', brk: 'br' }
    for (const n of NAMES) {
      const b = new THREE.Bone()
      this.by[n] = b
      this.bones.push(b)
    }
    for (const n of NAMES) {
      const p = up[n]
      if (p) {
        this.by[p].add(this.by[n])
        this.by[n].position.set(at[n][0] - at[p][0], at[n][1] - at[p][1], at[n][2] - at[p][2])
      } else {
        this.group.add(this.by[n])
        this.by[n].position.set(...at[n])
      }
    }
    this.base = at.body
    this.mesh = new THREE.SkinnedMesh(geo, mat)
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.group.add(this.mesh)
    this.group.updateMatrixWorld(true)
    this.mesh.bind(new THREE.Skeleton(this.bones))
    this.now = Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles
  }
  set(a: Angles, y: number, k: number) {
    for (const n of NAMES) {
      const q = this.now[n]
      for (let i = 0; i < 3; i++) q[i] = lerp(q[i], a[n][i], k)
      this.by[n].rotation.set(q[0], q[1], q[2], 'YXZ')
    }
    this.y = lerp(this.y, y, k)
    this.by.body.position.y = this.base[1] + this.y
  }
}
const zero = (): Angles => Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles

export interface Seat {
  x: number
  y: number
  z: number
  /** Ahead of the middle of the animal. */
  off: number
  dir: number
  pitch: number
  roll: number
}

class Beast {
  readonly body: Body
  readonly sp: Species
  private phase = Math.random() * 6
  private clock = Math.random() * 20
  private dir: number
  x: number
  z: number
  private y: number
  private scale = 1
  /** Falling over after the last blow. */
  gone = 0
  steps = 0
  readonly tame: boolean
  constructor(a: Animal, y: number, geo: THREE.BufferGeometry) {
    this.sp = a.sp
    this.tame = !!a.owner
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.6, key: 'person' })
    const k = 0.92 + a.tint * 0.16
    mat.color.setRGB(k * (1 + (a.tint - 0.5) * 0.1), k, k * (1 - (a.tint - 0.5) * 0.12))
    this.body = new Body(a.sp, geo, mat)
    this.dir = a.dir
    this.x = a.x
    this.z = a.z
    this.y = y
  }
  get group() {
    return this.body.group
  }
  /** Where the saddle is right now, and how it is tilted. */
  seat(): Seat {
    const { now, y } = this.body
    const F = FRAMES[this.sp]
    const pitch = now.body[0]
    const up = 0.56
    return { x: this.x, z: this.z, y: this.y + this.scale * (F.h + y + up * Math.cos(pitch)), off: this.scale * (up * Math.sin(pitch) - 0.04), dir: this.dir, pitch, roll: now.body[2] }
  }
  dispose() {
    this.body.mat.dispose()
    this.body.mesh.skeleton.dispose()
  }
  /** `exact` is for one that is ridden: it has to be where its rider is. */
  update(dt: number, a: Animal | null, y: number, hover: boolean, exact = false) {
    this.clock += dt
    const g = this.group
    if (!a) {
      // It lies down on its side and fades into the ground.
      this.gone += dt
      const f = smoothstep(0, 0.45, this.gone)
      g.rotation.set(0, this.dir, f * 1.45, 'YXZ')
      g.position.y = this.y + FRAMES[this.sp].wide * f * 0.8 - smoothstep(1.4, 2.4, this.gone) * 0.9
      this.body.mat.emissiveIntensity = Math.max(0, 0.6 - this.gone * 2)
      return this.gone < 2.4
    }
    const far = Math.hypot(a.x - this.x, a.z - this.z) > 4
    const f = far || exact ? 1 : 1 - Math.exp(-dt * 18)
    this.x = lerp(this.x, a.x, f)
    this.z = lerp(this.z, a.z, f)
    this.y = lerp(this.y, y, far || exact ? 1 : 1 - Math.exp(-dt * 14))
    const spin = turn(this.dir, a.dir)
    this.dir += spin * (1 - Math.exp(-dt * 10))
    this.scale = lerp(0.48, 1, a.age) * (0.95 + a.tint * 0.1)
    const p = zero()
    const F = FRAMES[a.sp]
    let up = 0
    const breath = Math.sin(this.clock * 2.1)
    p.neck[0] += breath * 0.02
    p.tail[1] = Math.sin(this.clock * 3.1) * 0.18
    p.head[1] = Math.sin(this.clock * 0.7) * 0.3 * (Math.sin(this.clock * 0.31) > 0.3 ? 1 : 0)
    const size = F.h * 2 * this.scale
    if (a.sp === 'rabbit') {
      if (a.speed > 0.3) {
        const was = this.phase
        this.phase += (dt * a.speed) / (0.55 + a.speed * 0.1)
        if (Math.floor(was) !== Math.floor(this.phase)) this.steps++
        const h = this.phase % 1
        const air = Math.sin(h * Math.PI)
        up = air * (0.1 + a.speed * 0.028)
        const s = Math.sin(h * Math.PI * 2)
        p.body[0] = -s * 0.32
        for (const n of ['fl', 'fr'] as const) p[n] = [-0.9 * air + 0.4 * (1 - air), 0, 0]
        for (const n of ['bl', 'br'] as const) p[n] = [1.1 * air - 0.2 * (1 - air), 0, 0]
        p.head[0] = s * 0.2
      } else if (a.st === 'graze') {
        p.neck[0] = 0.55
        p.head[0] = 0.3 + Math.sin(this.clock * 14) * 0.04
      } else if (Math.sin(this.clock * 0.43 + a.tint * 9) > 0.45) {
        // Sits up and looks round.
        p.body[0] = -0.6
        up = 0.03
        p.head[0] = 0.45
        p.fl = [0.5, 0, 0]
        p.fr = [0.5, 0, 0]
      } else p.head[0] = Math.sin(this.clock * 11) * 0.02
    } else {
      const top = a.sp === 'deer' ? 7 : a.sp === 'wolf' ? 6.6 : a.sp === 'moose' ? 8 : 5.6
      const run = smoothstep(2.4, top * 0.8, a.speed)
      if (a.speed > 0.15) {
        const was = this.phase
        this.phase += (dt * a.speed * Math.PI * 2) / (size * lerp(0.95, 2.1, run))
        if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
        const step = (n: 'fl' | 'fr' | 'bl' | 'br', walkOff: number, runOff: number) => {
          const ph = this.phase + lerp(walkOff, runOff, run)
          const amp = lerp(0.42, 0.85, run)
          const s = Math.sin(ph)
          p[n] = [-s * amp, 0, 0]
          const lift = Math.max(0, Math.cos(ph))
          p[`${n}k`] = [(n[0] === 'f' ? 1 : -0.55) * lift * lerp(0.7, 1.25, run) + (n[0] === 'b' ? lift * 0.3 : 0), 0, 0]
        }
        step('fl', 0, 0)
        step('fr', Math.PI, 0.55)
        step('bl', Math.PI * 1.5, Math.PI * 0.9)
        step('br', Math.PI * 0.5, Math.PI * 1.08)
        const s = Math.sin(this.phase + 0.4)
        up = lerp(Math.abs(Math.sin(this.phase * 2)) * 0.015, Math.max(0, s) * 0.16, run) * F.h
        p.body[0] = -s * 0.13 * run
        p.neck[0] += lerp(Math.sin(this.phase * 2) * 0.05, 0.22 + s * 0.12, run)
        p.head[0] += -0.18 * run
        p.tail[0] = a.sp === 'deer' ? -1.3 * run : 0.55 * run
      }
      if (a.st === 'graze' || a.st === 'eat') {
        const chew = Math.sin(this.clock * 7) * 0.05
        p.neck[0] = a.sp === 'deer' ? 1.55 : a.sp === 'boar' ? 0.5 : a.sp === 'moose' ? 0.86 : 0.95
        p.head[0] = (a.sp === 'deer' ? 0.1 : a.sp === 'boar' ? 0.35 : 0.2) + chew
        p.head[1] = Math.sin(this.clock * 1.3) * 0.2
        if (a.sp === 'deer') {
          p.fl = [-0.28, 0, 0.1]
          p.fr = [-0.1, 0, -0.1]
        }
      }
      if (a.st === 'windup') {
        const q = Math.sin(this.clock * 30) * 0.02
        up = -0.17 * F.h
        for (const n of ['fl', 'fr'] as const) {
          p[n] = [-0.55, 0, 0]
          p[`${n}k`] = [0.85, 0, 0]
        }
        for (const n of ['bl', 'br'] as const) {
          p[n] = [0.32, 0, 0]
          p[`${n}k`] = [-0.5, 0, 0]
        }
        p.body[0] = 0.12 + q
        p.neck[0] = a.sp === 'boar' || a.sp === 'moose' ? 0.35 : 0.1
        p.head[0] = a.sp === 'boar' || a.sp === 'moose' ? 0.25 : -0.12
        p.tail[0] = 0.4
        if (a.sp === 'boar' || a.sp === 'moose') p.fr = [-0.3 - Math.abs(Math.sin(this.clock * 9)) * 0.6, 0, 0]
      }
      if (a.st === 'lunge' && a.sp === 'wolf') {
        up = 0.34 * F.h
        p.body[0] = -0.2
        for (const n of ['fl', 'fr'] as const) p[n] = [-1.25, 0, 0]
        for (const n of ['bl', 'br'] as const) p[n] = [0.95, 0, 0]
        p.neck[0] = -0.1
        p.head[0] = -0.2
      }
      if (a.st === 'recover') {
        p.neck[0] = 0.45
        p.head[0] = 0.15 + Math.sin(this.clock * 8) * 0.06
        up = Math.sin(this.clock * 8) * 0.012
      }
      if (a.st === 'rest') {
        up = -(F.h - F.wide * 1.15) * 0.82
        for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
          p[n] = [n[0] === 'f' ? -1.25 : -1.1, 0, 0]
          p[`${n}k`] = [n[0] === 'f' ? 2.3 : 1.9, 0, 0]
        }
        p.neck[0] = 0.35
        p.head[0] = 0.12
      }
    }
    if (a.hurt > 0) {
      p.body[2] = a.hurt * 0.12
      p.neck[0] -= a.hurt * 0.4
    }
    p.body[2] += clamp(-spin * 0.25, -0.2, 0.2)
    const quick = a.st === 'lunge' || a.st === 'windup' ? 26 : 18
    this.body.set(p, up / this.scale, 1 - Math.exp(-dt * quick))
    g.position.set(this.x, this.y, this.z)
    g.rotation.set(0, this.dir, 0)
    g.scale.setScalar(this.scale)
    const m = this.body.mat
    if (a.hurt > 0.02) {
      m.emissive.setRGB(1, 0.35, 0.28)
      m.emissiveIntensity = a.hurt * 0.75
    } else {
      m.emissive.setRGB(1, 0.86, 0.6)
      m.emissiveIntensity = hover ? 0.16 : 0
    }
    return true
  }
}

/** The gentle giant. */
class KeeperView {
  readonly body: Body
  private readonly lights: THREE.Points
  private clock = 0
  constructor() {
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.55, hole: true, key: 'keeper' })
    this.body = new Body('keeper', buildKeeper(), mat)
    // Mushrooms and flowers on its back glow at night.
    const rng = mulberry(4)
    const pos: number[] = []
    const col: number[] = []
    for (let i = 0; i < 46; i++) {
      const t = rng() * 6.283
      const el = 0.35 + rng() * 1.0
      pos.push(Math.sin(t) * Math.cos(el) * 1.45, 1.42 + Math.sin(el) * 1.12 - FRAMES.keeper.h, -0.12 + Math.cos(t) * Math.cos(el) * 1.75)
      const c = [C(0x8ff5e0), C(0xfff0a0), C(0xa8d8ff)][Math.floor(rng() * 3)]
      col.push(c.r, c.g, c.b)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    this.lights = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), size: 0.85, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }))
    this.body.by.body.add(this.lights)
  }
  get group() {
    return this.body.group
  }
  update(dt: number, k: Keeper, y: number, dark: number, hover: boolean) {
    this.clock += dt
    const p = zero()
    const ph = k.stride * Math.PI
    const go = clamp(k.speed / 0.8)
    const leg = (n: 'fl' | 'fr' | 'bl' | 'br', off: number) => {
      const f = ph + off
      p[n] = [-Math.sin(f) * 0.3 * go, 0, 0]
      p[`${n}k`] = [Math.max(0, Math.cos(f)) * (n[0] === 'f' ? 0.55 : 0.4) * go, 0, 0]
    }
    leg('fl', 0)
    leg('br', Math.PI * 0.45)
    leg('fr', Math.PI)
    leg('bl', Math.PI * 1.45)
    let up = Math.abs(Math.sin(ph)) * 0.05 * go
    const slow = Math.sin(this.clock * 0.9)
    p.body[2] = Math.sin(ph) * 0.028 * go
    p.neck = [slow * 0.04 + Math.sin(ph * 2) * 0.03 * go, k.look * 0.55, 0]
    p.head = [slow * 0.03, k.look * 0.5, 0]
    p.tail[1] = Math.sin(this.clock * 0.8) * 0.25
    if (k.st === 'rest' && !k.look) p.neck[0] = 0.32
    if (k.st === 'sleep') {
      up = -0.72 + slow * 0.02
      for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
        p[n] = [n[0] === 'f' ? -1.1 : 1.0, 0, n[1] === 'l' ? 0.35 : -0.35]
        p[`${n}k`] = [n[0] === 'f' ? 1.4 : -1.3, 0, 0]
      }
      p.neck[0] = 0.38
      p.head[0] = -0.1
    }
    this.body.set(p, up, 1 - Math.exp(-dt * 5))
    this.group.position.set(k.x, y, k.z)
    this.group.rotation.y = k.dir
    ;(this.lights.material as THREE.PointsMaterial).opacity = dark * (0.75 + slow * 0.2)
    this.body.mat.emissive.setRGB(1, 0.9, 0.6)
    this.body.mat.emissiveIntensity = hover ? 0.12 : 0
  }
}

export class BeastView {
  readonly group = new THREE.Group()
  private readonly geos = new Map<Species | 'mount', THREE.BufferGeometry>()
  private readonly live = new Map<number, Beast>()
  private falling: Beast[] = []
  readonly keeper = new KeeperView()
  private readonly world: World
  hover = -1
  hoverKeeper = false

  constructor(world: World) {
    this.world = world
    this.group.add(this.keeper.group)
  }
  *build(): Generator<number> {
    const list = Object.keys(BUILD) as Species[]
    for (const [i, sp] of list.entries()) {
      this.geos.set(sp, BUILD[sp]())
      yield (i + 1) / (list.length + 1)
    }
    // The same animal, saddled.
    this.geos.set('mount', BUILD.moose(true))
    yield 1
  }
  private shape(a: Animal) {
    return this.geos.get(a.owner && a.sp === 'moose' ? 'mount' : a.sp)!
  }
  at(id: number): Beast | undefined {
    return this.live.get(id)
  }
  /** Lets a creature fall where it stood. */
  drop(id: number) {
    const b = this.live.get(id)
    if (!b) return
    this.live.delete(id)
    this.falling.push(b)
  }
  private get(a: Animal, y: number) {
    let b = this.live.get(a.id)
    if (b && b.tame !== !!a.owner) {
      // Won over: from now on it wears a saddle.
      this.group.remove(b.group)
      b.dispose()
      b = undefined
    }
    if (!b) {
      b = new Beast(a, y, this.shape(a))
      this.live.set(a.id, b)
      this.group.add(b.group)
    }
    return b
  }
  /** Moves an animal together with whoever sits on it. */
  carry(dt: number, a: Animal, y: number): Seat {
    const b = this.get(a, y)
    b.update(dt, a, y, false, true)
    this.ridden.add(a.id)
    return b.seat()
  }
  private readonly ridden = new Set<number>()
  update(dt: number, focus: THREE.Vector3, radius: number, dark: number) {
    const w = this.world
    const seen = new Set<number>(this.ridden)
    this.ridden.clear()
    for (const a of w.animals) {
      if (Math.hypot(a.x - focus.x, a.z - focus.z) > radius) continue
      seen.add(a.id)
      const y = w.groundY(a.x, a.z)
      this.get(a, y).update(dt, a, y, a.id === this.hover)
    }
    for (const [id, b] of this.live) if (!seen.has(id)) {
      this.live.delete(id)
      this.group.remove(b.group)
      b.dispose()
    }
    this.falling = this.falling.filter((b) => {
      if (b.update(dt, null, 0, false)) return true
      this.group.remove(b.group)
      b.dispose()
      return false
    })
    const k = w.keeper
    const near = Math.hypot(k.x - focus.x, k.z - focus.z) < radius + 4
    this.keeper.group.visible = near
    if (near) this.keeper.update(dt, k, w.groundY(k.x, k.z), dark, this.hoverKeeper)
  }
}
