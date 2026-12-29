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
      ...F.at,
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
/** From one value to another between two moments. */
const via = (t: number, ...keys: [number, number][]) => {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smoothstep(keys[i - 1][0], keys[i][0], t))
  return keys[keys.length - 1][1]
}
const FORE = ['fl', 'fr'] as const
const HIND = ['bl', 'br'] as const

/** Four-legged fighters. Changes the pose for what they are doing and gives how far the body is raised. */
function fightPose(p: Angles, sp: Species, art: string, t: number, F: { h: number }, clock: number): number {
  const crouch = (q: number) => {
    for (const n of FORE) {
      p[n] = [-0.55 * q, 0, 0]
      p[`${n}k`] = [0.85 * q, 0, 0]
    }
    for (const n of HIND) {
      p[n] = [0.32 * q, 0, 0]
      p[`${n}k`] = [-0.5 * q, 0, 0]
    }
    p.body[0] = 0.12 * q
    return -0.17 * F.h * q
  }
  const leap = () => {
    p.body[0] = -0.2
    for (const n of FORE) p[n] = [-1.3, 0, 0]
    for (const n of HIND) p[n] = [0.95, 0, 0]
    return 0.34 * F.h
  }
  /** Up on the hind legs. */
  const rear = (q: number) => {
    p.body[0] = -0.92 * q
    for (const n of HIND) {
      p[n] = [0.8 * q, 0, 0]
      p[`${n}k`] = [0.1 * q, 0, 0]
    }
    p.neck[0] = 0.5 * q
    return 0.42 * F.h * q
  }
  const shake = Math.sin(clock * 30) * 0.02
  switch (art) {
    case 'bite': {
      const up = t < 0.58 ? crouch(via(t, [0, 0], [0.2, 1])) : t < 0.9 ? leap() : crouch(0.5)
      p.neck[0] = t < 0.58 ? 0.12 : -0.1
      p.head[0] = (t < 0.58 ? -0.12 : -0.35) + shake
      p.tail[0] = 0.4
      return up
    }
    case 'howl': {
      const q = via(t, [0, 0], [0.3, 1], [1.35, 1], [1.5, 0])
      p.body[0] = -0.34 * q
      for (const n of HIND) {
        p[n] = [-0.5 * q, 0, 0]
        p[`${n}k`] = [0.8 * q, 0, 0]
      }
      for (const n of FORE) p[n] = [0.32 * q, 0, 0]
      p.neck[0] = -0.75 * q
      p.head[0] = (-0.55 + shake * 2) * q
      return -0.12 * F.h * q
    }
    case 'gore': {
      if (t < 0.78) {
        const up = crouch(0.6)
        p.neck[0] = 0.42
        p.head[0] = 0.32 + shake
        p.fr = [-0.3 - Math.abs(Math.sin(clock * 9)) * 0.6, 0, 0]
        return up
      }
      p.neck[0] = 0.5
      p.head[0] = 0.3
      return 0
    }
    case 'toss':
    case 'antlers': {
      const hit = art === 'toss' ? 0.45 : 0.55
      const side = via(t, [0, 0], [hit - 0.12, -0.6], [hit + 0.06, 0.75], [hit + 0.28, 0])
      p.neck = [via(t, [0, 0], [hit - 0.1, 0.6], [hit + 0.05, -0.35], [hit + 0.3, 0]), side * 0.6, 0]
      p.head = [via(t, [0, 0], [hit - 0.1, 0.35], [hit + 0.05, -0.4], [hit + 0.3, 0]), side * 0.7, side * 0.4]
      p.body[1] = side * 0.3
      return -0.06 * F.h
    }
    case 'stamp': {
      const q = via(t, [0, 0], [0.5, 1], [0.74, 1], [0.86, 0])
      const up = rear(q)
      for (const n of FORE) p[n] = [via(t, [0, 0], [0.5, -1.3], [0.74, -1.5], [0.86, 0.1]), 0, 0]
      for (const n of FORE) p[`${n}k`] = [1.3 * q, 0, 0]
      return up - (t > 0.84 ? 0.08 * F.h * via(t, [0.84, 1], [1.1, 0]) : 0)
    }
    case 'claws': {
      const up = rear(0.55 * via(t, [0, 0], [0.3, 1], [0.9, 1], [1.12, 0]))
      for (const [n, at, k] of [['fr', 0.52, -1], ['fl', 0.86, 1]] as const) {
        const q = via(t, [at - 0.4, 0], [at - 0.1, 1], [at + 0.07, -0.5], [at + 0.3, 0])
        p[n] = [-0.7 - 1.3 * Math.max(0, q) + 0.5 * Math.min(0, q), 0, k * (0.9 * Math.max(0, q) + 0.6 * Math.min(0, q))]
        p[`${n}k`] = [0.5 * (1 - Math.abs(q)), 0, 0]
      }
      p.body[1] = via(t, [0.3, 0.3], [0.58, -0.4], [0.78, -0.3], [0.94, 0.4], [1.12, 0])
      p.head[0] = -0.2
      return up
    }
    case 'pounce': {
      if (t < 0.66) return crouch(via(t, [0, 0], [0.3, 1.25], [0.6, 1.4]))
      if (t < 1.1) return leap() + Math.sin(((t - 0.66) / 0.44) * Math.PI) * 1.5
      return crouch(via(t, [1.1, 1.2], [1.35, 0.3]))
    }
    case 'bearRoar': {
      const q = via(t, [0, 0], [0.45, 1], [1.4, 1], [1.5, 0.6])
      const up = rear(q)
      for (const [n, k] of [['fl', 1], ['fr', -1]] as const) {
        p[n] = [-0.9 * q, 0, k * 0.75 * q]
        p[`${n}k`] = [0.6 * q, 0, 0]
      }
      p.neck[0] = via(t, [0, 0], [0.5, 0.2], [0.95, -0.2], [1.1, 0.7], [1.5, 0.4])
      p.head[0] = -0.4 * q + shake * 3 * (t > 0.95 ? 1 : 0)
      return up
    }
  }
  void sp
  return 0
}

/** Those that walk on two legs of stone. */
function stonePose(p: Angles, a: Animal, big: boolean, phase: number, clock: number): number {
  const slow = Math.sin(clock * 1.4)
  const c = a.cast
  const go = clamp(a.speed / (big ? 1.4 : 3))
  const s = Math.sin(phase)
  // Walking: heavy, from side to side, the arms swinging along.
  for (const [arm, fore, leg, shin, k] of [['fl', 'flk', 'bl', 'blk', 1], ['fr', 'frk', 'br', 'brk', -1]] as [Bone, Bone, Bone, Bone, number][]) {
    p[leg] = [-s * k * 0.55 * go, 0, 0]
    p[shin] = [Math.max(0, s * k) * 0.5 * go + 0.06, 0, 0]
    p[arm] = [s * k * 0.45 * go + slow * 0.03, 0, k * (0.06 + slow * 0.015)]
    p[fore] = [-0.22 - 0.1 * go, 0, 0]
  }
  let up = -Math.abs(Math.cos(phase)) * (big ? 0.07 : 0.02) * go
  p.body = [0.05 + 0.08 * go, s * 0.09 * go, s * 0.07 * go]
  p.head = [slow * 0.04, Math.sin(clock * 0.6) * 0.18, 0]
  if (a.st === 'rest') {
    // A heap of stones, nothing more.
    up = big ? -0.92 : -0.24
    p.body = [big ? 0.62 : 0.3, 0, 0]
    for (const [arm, fore, leg, shin, k] of [['fl', 'flk', 'bl', 'blk', 1], ['fr', 'frk', 'br', 'brk', -1]] as [Bone, Bone, Bone, Bone, number][]) {
      p[arm] = [-1.1, 0, k * -0.16]
      p[fore] = [0.5, 0, 0]
      p[leg] = [-1.7, 0, k * 0.3]
      p[shin] = [1.6, 0, 0]
    }
    p.head = [0.42, 0, 0]
    return up
  }
  if (a.st === 'recover' && !c) p.body[0] += 0.16
  if (!c) return up
  const t = c.t
  const both = (x: number, z = 0, fore = -0.2) => {
    p.fl = [x, 0, z]
    p.fr = [x, 0, -z]
    p.flk = [fore, 0, 0]
    p.frk = [fore, 0, 0]
  }
  switch (c.art) {
    case 'pound': {
      const q = via(t, [0, 0], [0.55, 1], [0.72, 1.04], [0.78, -0.25], [1.1, -0.22], [1.35, 0])
      both(q > 0 ? -2.9 * q : 3.4 * q, q > 0 ? -0.3 * q : 0, q > 0 ? -0.5 : -0.1)
      p.body[0] = via(t, [0, 0], [0.6, -0.35], [0.72, -0.4], [0.79, 0.72], [1.1, 0.66], [1.35, 0.05])
      p.bl[0] = p.br[0] = t > 0.74 && t < 1.2 ? -0.5 : 0
      return t > 0.74 && t < 1.2 ? -0.24 : 0
    }
    case 'slab': {
      const q = via(t, [0, 0], [0.75, 1], [0.94, 1.05], [1.02, -0.3], [1.5, -0.26], [1.75, 0])
      p.fr = [q > 0 ? -2.8 * q : 3 * q, 0, q > 0 ? -0.35 * q : 0.1]
      p.frk = [q > 0 ? -0.7 : -0.05, 0, 0]
      p.fl = [0.5 * Math.max(0, q), 0, 0.4]
      p.body = [via(t, [0, 0], [0.8, -0.25], [0.96, -0.3], [1.04, 0.8], [1.5, 0.74], [1.75, 0.05]), via(t, [0, 0], [0.8, -0.6], [0.96, -0.65], [1.04, 0.35], [1.75, 0]), 0]
      return t > 1 && t < 1.55 ? -0.3 : 0
    }
    case 'rings': {
      const beat = t < 1.2 ? t - 0.5 : t < 2.1 ? t - 1.4 : t - 2.3
      const q = via(beat, [0, 0], [0.48, 1], [0.66, 1], [0.72, 0], [0.9, 0])
      both(-2.6 * q - 0.2, -0.5 * q, -0.4)
      p.br[0] = -1.1 * q
      p.brk[0] = 1.2 * q
      p.body = [-0.1 * q + (beat > 0.7 ? 0.25 : 0), 0, 0.12 * q]
      return beat > 0.7 && beat < 0.88 ? -0.14 : 0
    }
    case 'hail': {
      const q = via(t, [0, 0], [0.6, 1], [1.5, 1], [1.7, 0])
      both(-2.75 * q, 0.35 * q, -0.25 + Math.sin(clock * 26) * 0.06 * q)
      p.body[0] = -0.24 * q
      p.head[0] = -0.4 * q
      return 0
    }
    case 'gaze': {
      const q = via(t, [0, 0], [0.9, 1], [6.9, 1], [7.3, 0])
      both(0.35 * q, 0.85 * q, -0.9 * q)
      p.body[0] = via(t, [0, 0], [0.8, -0.3], [1.1, 0.16], [6.9, 0.16], [7.3, 0]) + Math.sin(clock * 34) * 0.008
      p.head = [0.1, 0, 0]
      return -0.08 * q
    }
    case 'summon': {
      const q = via(t, [0, 0], [0.7, 1], [1.45, 1], [1.8, 0])
      both(-0.95 * q, -0.1 * q, -0.3)
      p.body[0] = 0.75 * q
      p.bl = [-1.3 * q, 0, 0.15]
      p.blk = [1.5 * q, 0, 0]
      p.br = [0.3 * q, 0, -0.1]
      p.brk = [0.9 * q, 0, 0]
      p.head[0] = -0.5 * q
      return -0.62 * q + Math.sin(clock * 30) * 0.015 * q
    }
    case 'bump': {
      const q = via(t, [0, 0], [0.25, 1], [0.5, 1])
      if (t < 0.5) {
        p.body[0] = -0.35 * q
        both(0.8 * q, 0.4)
        p.bl[0] = p.br[0] = -0.5 * q
        p.blk[0] = p.brk[0] = 0.7 * q
        return -0.06 * q
      }
      p.body[0] = 0.85
      both(1.2, 0.5)
      p.bl[0] = p.br[0] = 0.6
      return Math.sin(clamp((t - 0.5) / 0.3) * Math.PI) * 0.3
    }
  }
  return up
}

const zero = (): Angles => Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles

const stoneHeap = (f: number): Angles => {
  const p = zero()
  p.body = [0.5 * f, 0, 0.35 * f]
  p.head = [0.9 * f, 0.4 * f, 0]
  p.fl = [-0.3 * f, 0, 1.3 * f]
  p.fr = [-0.6 * f, 0, -1.1 * f]
  p.bl = [-1.5 * f, 0, 0.5 * f]
  p.br = [-1.2 * f, 0, -0.7 * f]
  p.blk = p.brk = [1.7 * f, 0, 0]
  return p
}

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
  private lift = 0
  private flash = 0
  private was = 0
  /** Falling over after the last blow. */
  gone = 0
  steps = 0
  readonly tame: boolean
  constructor(a: Animal, y: number, geo: THREE.BufferGeometry) {
    this.sp = a.sp
    this.tame = !!a.owner
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.6, gloss: a.sp === 'golem' || a.sp === 'sprite', key: 'person' })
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
      if (this.sp === 'golem' || this.sp === 'sprite') {
        // The stones let go of each other and sink into a heap.
        const p = stoneHeap(f)
        this.body.set(p, -FRAMES[this.sp].h * 0.62 * f, 1 - Math.exp(-dt * 14))
        g.position.y = this.y - smoothstep(1.4, 2.4, this.gone) * FRAMES[this.sp].h
        this.body.mat.emissiveIntensity = Math.max(0, 0.6 - this.gone)
        return this.gone < 2.4
      }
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
    this.scale = lerp(0.48, 1, a.age) * (0.95 + a.tint * 0.1) * (a.big ?? 1)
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
    } else if (a.sp === 'golem' || a.sp === 'sprite') {
      if (a.speed > 0.1) {
        const was = this.phase
        this.phase += (dt * a.speed * Math.PI) / (a.sp === 'golem' ? 1.75 : 0.5)
        if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
      }
      up = stonePose(p, a, a.sp === 'golem', this.phase, this.clock)
    } else {
      const top = a.sp === 'deer' ? 7 : a.sp === 'wolf' ? 6.6 : a.sp === 'moose' ? 8 : a.sp === 'bear' ? 6.2 : 5.6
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
        p.neck[0] = a.sp === 'deer' ? 1.55 : a.sp === 'boar' ? 0.5 : a.sp === 'moose' ? 0.86 : a.sp === 'bear' ? 0.7 : 0.95
        p.head[0] = (a.sp === 'deer' ? 0.1 : a.sp === 'boar' ? 0.35 : 0.2) + chew
        p.head[1] = Math.sin(this.clock * 1.3) * 0.2
        if (a.sp === 'deer') {
          p.fl = [-0.28, 0, 0.1]
          p.fr = [-0.1, 0, -0.1]
        }
      }
      if (a.cast) up += fightPose(p, a.sp, a.cast.art, a.cast.t, F, this.clock)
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
    const big = a.sp === 'golem'
    if (a.hurt > 0 && !a.cast) {
      p.body[2] += a.hurt * (big ? 0.03 : 0.12)
      p.neck[0] -= a.hurt * (big ? 0.05 : 0.4)
    }
    // What holds it can be seen on it.
    const stun = a.auras.find((q) => q.k === 'stun')
    const air = a.auras.find((q) => q.k === 'air')
    const ice = a.auras.some((q) => q.k === 'ice')
    if (stun) {
      p.neck[0] += 0.35
      p.head = [0.35 + Math.sin(this.clock * 5) * 0.08, Math.sin(this.clock * 3.3) * 0.35, Math.sin(this.clock * 4) * 0.25]
      p.body[2] += Math.sin(this.clock * 3) * 0.05
    }
    this.lift = lerp(this.lift, air ? Math.sin(clamp(1 - air.t / air.len) * Math.PI) * 1.5 + 0.15 : 0, 1 - Math.exp(-dt * (air ? 30 : 14)))
    if (air) p.body[0] -= 0.5
    p.body[2] += clamp(-spin * 0.25, -0.2, 0.2)
    if (!ice) this.body.set(p, up / this.scale, 1 - Math.exp(-dt * (a.cast ? (big ? 22 : 28) : big ? 9 : 18)))
    g.position.set(this.x, this.y + this.lift, this.z)
    g.rotation.set(0, this.dir, 0)
    g.scale.setScalar(this.scale)
    const m = this.body.mat
    if (a.hurt > this.was + 0.3) this.flash = 1
    this.was = a.hurt
    this.flash = Math.max(0, this.flash - dt * 9)
    if (this.flash > 0) {
      m.emissive.setRGB(1, 0.94, 0.86)
      m.emissiveIntensity = this.flash * (big ? 0.45 : 0.85)
    } else if (ice) {
      m.emissive.setRGB(0.25, 0.7, 1)
      m.emissiveIntensity = 0.42
    } else if (a.auras.some((q) => q.k === 'burn')) {
      m.emissive.setRGB(1, 0.36, 0.08)
      m.emissiveIntensity = 0.2 + Math.sin(this.clock * 17) * 0.08
    } else if (a.hurt > 0.02) {
      m.emissive.setRGB(1, 0.35, 0.28)
      m.emissiveIntensity = a.hurt * (big ? 0.15 : 0.45)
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
