// Every animal as one sees it move, and the Keeper that walks round the island.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep, turn } from '../sim/rng.ts'
import { SPECIES, type Species } from '../sim/data.ts'
import { RIDES } from '../sim/rides.ts'
import type { Act, Animal, Keeper, World } from '../sim/world.ts'
import { BUILD, FRAMES, buildKeeper } from './creatures.ts'
import { birdPose, giantArt, giantRest, scorpionPose, sealPose, sharkPose, via, wormPose, zero, type Angles } from './gaits.ts'
import { CRADLE, Orb, foxSit, hartPose, stumpPose } from './shades.ts'
import { artPose, brakePose, buckPose, downPose, gait, leapPose, likeWild, paceFor, roundOf, type Going } from './mounts.ts'
import { NAMES, type Bone } from './skin.ts'
import { C, type V3 } from './geo.ts'
import type { Light } from './houses.ts'
import { glowTexture, lambert, stylize } from './style.ts'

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
    const up: Partial<Record<Bone, Bone>> = { neck: 'body', head: 'neck', tail: 'body', fl: 'body', flk: 'fl', fr: 'body', frk: 'fr', bl: 'body', blk: 'bl', br: 'body', brk: 'br', ...F.up }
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
    case 'tusks': {
      const side = via(t, [0, 0], [0.5, -0.75], [0.62, -0.8], [0.78, 0.8], [1.1, 0])
      p.neck = [via(t, [0, 0], [0.5, 0.5], [0.64, 0.5], [0.78, -0.18], [1.1, 0]), side * 0.72, side * 0.3]
      p.head = [-0.5, -side * 0.5, 0]
      p.body[1] = side * 0.24
      return -0.04 * F.h
    }
    case 'trample': {
      const q = via(t, [0, 0], [0.55, 1], [0.86, 1.05], [1, 0])
      const up = rear(q * 0.5)
      for (const n of FORE) {
        p[n] = [via(t, [0, 0], [0.55, -0.7], [0.86, -0.85], [1, 0.1]), 0, 0]
        p[`${n}k`] = [1.1 * q, 0, 0]
      }
      p.neck[0] = -0.3 * q
      p.head[0] = -1.25 * q
      return up - (t > 0.98 ? 0.06 * F.h * via(t, [0.98, 1], [1.3, 0]) : 0)
    }
    case 'stampede': {
      p.head[0] = -1.0
      if (t < 1) {
        const up = crouch(0.35)
        p.neck[0] = 0.3
        p.fr = [-0.25 - Math.abs(Math.sin(clock * 8)) * 0.5, 0, 0]
        return up
      }
      p.neck[0] = 0.32
      return 0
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
  if (a.sp === 'giant') {
    if (a.st === 'rest') return giantRest(p, clock)
    const own = giantArt(p, a, clock)
    if (own !== null) return own
  }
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
    case 'crush':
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
    case 'iceRain':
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
  /** How much further apart the legs go than on the great deer. */
  spread: number
  /** Where in the round its feet are, and how much of its going is a trot and a gallop. */
  phase: number
  trot: number
  run: number
  /** How hard it is being pulled up. */
  brake: number
}
/** Those that stand on two legs like a person, and those that are made of loose parts. */
const upright = (sp: Species) => sp === 'golem' || sp === 'sprite' || sp === 'giant'
const spot = new THREE.Vector3()
/** How deep the sand king goes down. */
const BURIED = 5.6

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
  /** How far below the ground it is. */
  private sunk = 0
  /** How far its face has come out of the bark. */
  private awake = 0
  /** The sun, for the one that carries it. */
  readonly orb: Orb | null = null
  /** How fast it was a moment ago, how hard it is being held back, and which gait it goes in. */
  private fast = 0
  private brake = 0
  private gait: [number, number] = [0, 0]
  /** Falling over after the last blow. */
  gone = 0
  steps = 0
  readonly tame: boolean
  constructor(a: Animal, y: number, geo: THREE.BufferGeometry) {
    this.sp = a.sp
    this.tame = !!a.owner
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.6, gloss: upright(a.sp) || a.sp === 'worm' || a.sp === 'scorpion' || a.sp === 'frostwolf' || SPECIES[a.sp].land === 'mist', key: 'person' })
    const k = 0.92 + a.tint * 0.16
    mat.color.setRGB(k * (1 + (a.tint - 0.5) * 0.1), k, k * (1 - (a.tint - 0.5) * 0.12))
    this.body = new Body(a.sp, geo, mat)
    this.dir = a.dir
    this.x = a.x
    this.z = a.z
    this.y = y
    if (a.under) this.sunk = BURIED
    if (a.sp === 'hart') this.orb = new Orb()
    this.awake = a.guise ? 0 : 1
  }
  get group() {
    return this.body.group
  }
  /** Where the saddle is right now, and how it is tilted. */
  seat(): Seat {
    const { now, y } = this.body
    const F = FRAMES[this.sp]
    const [pitch, yaw, roll] = now.body
    const [up, ahead, spread] = F.sit ?? [0.56, -0.04, 0]
    const side = -this.scale * up * Math.sin(roll)
    return { x: this.x + Math.cos(this.dir) * side, z: this.z - Math.sin(this.dir) * side, y: this.y + this.lift + this.scale * (F.h + y + up * Math.cos(pitch) * Math.cos(roll)), off: this.scale * (up * Math.sin(pitch) + ahead), dir: this.dir + yaw, pitch, roll, spread, phase: this.phase, trot: this.gait[0], run: this.gait[1], brake: this.brake }
  }
  /** The space between its antlers. */
  cradle(): THREE.Vector3 {
    const h = this.body.by.head
    h.updateWorldMatrix(true, false)
    return spot.set(...CRADLE).applyMatrix4(h.matrixWorld)
  }
  /** The tip of its tail. */
  brush(): THREE.Vector3 {
    const h = this.body.by.tail
    h.updateWorldMatrix(true, false)
    return spot.set(0, 0.1, -0.62).applyMatrix4(h.matrixWorld)
  }
  get size() {
    return this.scale
  }
  dispose() {
    this.body.mat.dispose()
    this.body.mesh.skeleton.dispose()
    this.orb?.dispose()
  }
  /** `on` is for one that is ridden: it has to be where its rider is, and does what the two of them are doing. */
  update(dt: number, a: Animal | null, y: number, hover: boolean, on?: Going) {
    const exact = !!on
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
      if (this.sp === 'worm') {
        // It rears up once more and falls its whole length.
        const p = zero()
        const q = smoothstep(0.5, 1.15, this.gone)
        p.tail[0] = lerp(-0.5 * smoothstep(0, 0.4, this.gone), 1.25, q)
        p.neck[0] = lerp(-0.4, 0.35, q)
        p.head[0] = lerp(-0.4, -0.2, q)
        this.body.set(p, -0.5 * q, 1 - Math.exp(-dt * 12))
        g.position.y = this.y - smoothstep(2.6, 4.4, this.gone) * BURIED
        this.body.mat.emissiveIntensity = Math.max(0, 0.6 - this.gone)
        return this.gone < 4.4
      }
      if (this.sp === 'giant') {
        // Down on its knees, then on its face.
        const p = zero()
        const q = smoothstep(0, 0.7, this.gone)
        const r = smoothstep(0.9, 1.7, this.gone)
        p.bl = p.br = [-0.3 * q + 0.3 * r, 0, 0]
        p.blk = p.brk = [1.7 * q - 0.9 * r, 0, 0]
        p.body[0] = 0.3 * q + 1.05 * r
        p.fl = [0.2 * q - 1.6 * r, 0, 0.3]
        p.fr = [0.2 * q - 1.5 * r, 0, -0.3]
        p.head[0] = 0.5 * q - 0.6 * r
        this.body.set(p, -0.72 * q - 0.55 * r, 1 - Math.exp(-dt * 14))
        g.position.y = this.y - smoothstep(2.6, 3.9, this.gone) * 2.2
        this.body.mat.emissiveIntensity = Math.max(0, 0.6 - this.gone)
        return this.gone < 3.9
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
    this.dir += spin * (1 - Math.exp(-dt * (on ? 16 : 10)))
    this.scale = lerp(0.48, 1, a.age) * (0.95 + a.tint * 0.1) * (a.big ?? 1)
    const p = zero()
    const F = FRAMES[a.sp]
    let up = 0
    const breath = Math.sin(this.clock * 2.1)
    p.neck[0] += breath * 0.02
    p.tail[1] = Math.sin(this.clock * 3.1) * 0.18
    p.head[1] = Math.sin(this.clock * 0.7) * 0.3 * (Math.sin(this.clock * 0.31) > 0.3 ? 1 : 0)
    const size = F.h * 2 * this.scale
    /** Goes on with its steps: so many metres for a whole turn of the legs. */
    const pace = (metres: number) => {
      const was = this.phase
      this.phase += (dt * a.speed * Math.PI * 2) / metres
      if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
    }
    const act = on?.act
    // What a wild one does by itself it also does for whoever sits on it.
    const like = act && likeWild(act)
    const as: Animal = like ? { ...a, cast: { ...(act as Extract<Act, { k: 'cast' }>), ...like } } : a
    const R = RIDES[a.sp]
    this.gait = paceFor(a.speed, on && R ? R.trot : SPECIES[a.sp].speed * 0.62)
    if (a.sp === 'runner') {
      if (a.speed > 0.1) pace(this.scale * lerp(1.7, 4.2, smoothstep(1.5, 7, a.speed)) * lerp(1, 1.25, this.gait[1]))
      up = birdPose(p, as, this.phase, this.clock, act)
    } else if (a.sp === 'scorpion') {
      if (a.speed > 0.1) pace(this.scale * lerp(1.15, 1.9, this.gait[0]))
      up = scorpionPose(p, as, this.phase, this.clock, act)
    } else if (a.sp === 'worm') up = wormPose(p, a, this.clock)
    else if (a.sp === 'seal') {
      if (a.speed > 0.1) pace(this.scale * 1.9)
      up = sealPose(p, a, this.phase, this.clock)
    } else if (a.sp === 'shark') {
      this.phase += dt * (2.2 + a.speed * 0.95)
      up = sharkPose(p, a, this.phase)
    } else if (a.sp === 'lurker') {
      if (a.speed > 0.1) pace(this.scale * 2.4)
      up = stumpPose(p, a, this.phase, this.clock)
    } else if (a.sp === 'rabbit' || a.sp === 'hare') {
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
    } else if (upright(a.sp)) {
      if (a.speed > 0.1) pace(a.sp === 'giant' ? 4.1 : a.sp === 'golem' ? 3.5 : 1)
      up = stonePose(p, a, a.sp !== 'sprite', this.phase, this.clock)
    } else {
      if (a.speed > 0.15) {
        pace(roundOf(this.gait, size))
        up = gait(p, this.phase, this.gait, a.sp) * F.h
      }
      if (a.st === 'graze' || a.st === 'eat') {
        const chew = Math.sin(this.clock * 7) * 0.05
        p.neck[0] = a.sp === 'deer' ? 1.55 : a.sp === 'horse' ? 1.3 : a.sp === 'hart' ? 1.42 : a.sp === 'boar' ? 0.5 : a.sp === 'moose' ? 0.86 : a.sp === 'bear' ? 0.7 : a.sp === 'mammoth' ? 0.24 : 0.95
        p.head[0] = (a.sp === 'deer' ? 0.1 : a.sp === 'boar' ? 0.35 : a.sp === 'mammoth' ? -0.35 + Math.sin(this.clock * 0.9) * 0.4 : 0.2) + chew
        p.head[1] = Math.sin(this.clock * 1.3) * 0.2
        if (a.sp === 'deer' || a.sp === 'hart' || a.sp === 'horse') {
          p.fl = [-0.28, 0, 0.1]
          p.fr = [-0.1, 0, -0.1]
        }
      }
      if (as.cast) up += fightPose(p, a.sp, as.cast.art, as.cast.t, F, this.clock)
      else if (act?.k === 'cast') up += artPose(p, act, this.clock) * F.h
      else if (act?.k === 'leap') up += leapPose(p, a.sp, act, a.dir) * F.h
      else if (act?.k === 'cling') up += buckPose(p, act, this.clock) * F.h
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
        p.neck[0] = a.sp === 'mammoth' ? 0.12 : 0.35
        p.head[0] = a.sp === 'mammoth' ? 0.3 : 0.12
        if (a.sp === 'fox') up = foxSit(p, this.clock)
      }
      if (a.sp === 'hart') up = hartPose(p, a, this.clock) ?? up
      if (a.down) up = downPose(p, F.h, F.wide, this.clock)
    }
    if (on) {
      // Held back hard it sits down on its haunches. Into a bend it leans.
      this.brake = lerp(this.brake, act?.k === 'leap' || dt <= 0 ? 0 : smoothstep(5, 15, (this.fast - a.speed) / dt) * smoothstep(0.8, 3, a.speed), 1 - Math.exp(-dt * 9))
      if (this.brake > 0.02 && a.sp !== 'runner' && a.sp !== 'scorpion' && act?.k !== 'cast') up += brakePose(p, this.brake) * F.h
      const bend = clamp(spin * 5, -1, 1) * smoothstep(1.5, 9, a.speed)
      p.body[2] -= bend * (a.sp === 'mammoth' || a.sp === 'scorpion' ? 0.1 : 0.27)
      p.neck[1] += bend * 0.4
      p.head[1] = bend * 0.25
    }
    this.fast = a.speed
    const big = a.sp === 'golem' || a.sp === 'giant' || a.sp === 'worm' || a.sp === 'mammoth' || a.sp === 'hart'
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
    if (a.sp === 'lurker') {
      this.awake = lerp(this.awake, a.guise ? 0 : 1, 1 - Math.exp(-dt * 7))
      this.body.by.head.scale.setScalar(Math.max(0.001, this.awake))
    } else p.body[2] += clamp(-spin * 0.25, -0.2, 0.2)
    if (!ice) this.body.set(p, up / this.scale, 1 - Math.exp(-dt * (as.cast || act?.k === 'cast' || act?.k === 'cling' ? (big ? 22 : 28) : act?.k === 'leap' ? 20 : big && !on ? 9 : 18)))
    if (a.sp === 'worm') {
      // Down into the sand slowly, up out of it like a bolt.
      this.sunk = a.under ? Math.min(BURIED, this.sunk + dt * 8.5) : lerp(this.sunk, 0, 1 - Math.exp(-dt * 15))
      g.visible = this.sunk < BURIED - 0.1
    }
    g.position.set(this.x, this.y + this.lift - this.sunk, this.z)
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

/** Which of the looks of its kind this one has. */
export const lookOfBeast = (a: Animal) => (a.sp === 'lurker' ? a.id % 3 : a.sp === 'horse' ? Math.min(4, Math.floor(a.tint * 5)) : 0)
/** Kinds of which there are several looks. */
const LOOKS: Partial<Record<Species, number[]>> = { lurker: [0, 1, 2], horse: [0, 1, 2, 3, 4] }
export class BeastView {
  readonly group = new THREE.Group()
  private readonly geos = new Map<string, THREE.BufferGeometry>()
  private readonly live = new Map<number, Beast>()
  private falling: Beast[] = []
  readonly keeper = new KeeperView()
  private readonly world: World
  hover = -1
  hoverKeeper = false
  /** Height of the water, for what swims in it. */
  readonly level = { value: 0 }
  /** What shines: the sun of the one that carries it, and tails that burn. */
  readonly lights: Light[] = []
  private clock = 0
  /** How high the deck is under one that is on a boat. */
  deck: (a: Animal) => number | null = () => null

  constructor(world: World) {
    this.world = world
    this.group.add(this.keeper.group)
  }
  /** The bodies of those who live here. */
  *build(): Generator<number> {
    const list = (Object.keys(BUILD) as Species[]).filter((sp) => !SPECIES[sp].land)
    for (const [i, sp] of list.entries()) {
      this.make(sp, false)
      yield (i + 1) / (list.length + 1)
    }
    this.make('moose', true)
    yield 1
  }
  /** The rest, one after the other, while the game is already running. */
  *more(): Generator<void> {
    for (const sp of Object.keys(BUILD) as Species[]) for (const tack of RIDES[sp] ? [false, true] : [false]) for (const v of LOOKS[sp] ?? [0]) if (!this.geos.has(sp + (tack ? '+' : '') + (v || ''))) {
      this.make(sp, tack, v)
      yield
    }
  }
  /** `tack`: the same animal, saddled. */
  private make(sp: Species, tack: boolean, v = 0) {
    const g = BUILD[sp](tack, v)
    this.geos.set(sp + (tack ? '+' : '') + (v || ''), g)
    return g
  }
  private shape(a: Animal) {
    const tack = !!a.owner && !!RIDES[a.sp]
    const v = lookOfBeast(a)
    return this.geos.get(a.sp + (tack ? '+' : '') + (v || '')) ?? this.make(a.sp, tack, v)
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
      this.lose(b)
      b = undefined
    }
    if (!b) {
      b = new Beast(a, y, this.shape(a))
      this.live.set(a.id, b)
      this.group.add(b.group)
      if (b.orb) this.group.add(b.orb.group)
    }
    return b
  }
  private lose(b: Beast) {
    this.group.remove(b.group)
    if (b.orb) this.group.remove(b.orb.group)
    b.dispose()
  }
  /** Moves an animal together with whoever sits on it. */
  carry(dt: number, a: Animal, y: number, on: Going): Seat {
    const b = this.get(a, y)
    b.update(dt, a, y, false, on)
    this.ridden.add(a.id)
    return b.seat()
  }
  private readonly ridden = new Set<number>()
  update(dt: number, focus: THREE.Vector3, radius: number, dark: number) {
    const w = this.world
    const seen = new Set<number>(this.ridden)
    this.ridden.clear()
    this.lights.length = 0
    this.clock += dt
    for (const a of w.animals) {
      if (Math.hypot(a.x - focus.x, a.z - focus.z) > radius) continue
      seen.add(a.id)
      const y = a.sp === 'shark' ? this.level.value - 0.42 : (this.deck(a) ?? w.groundY(a.x, a.z))
      const b = this.get(a, y)
      b.update(dt, a, y, a.id === this.hover)
      if (b.orb) {
        const at = b.orb.update(dt, this.clock, a, w.hour, b.cradle(), b.size)
        if (at) this.lights.push({ x: at.x, y: at.y, z: at.z, kind: 'sun', id: -a.id, k: b.orb.power * b.size ** 2 })
      } else if (a.sp === 'fox' && dark > 0.15) {
        const at = b.brush()
        this.lights.push({ x: at.x, y: at.y, z: at.z, kind: 'ember', id: -a.id })
      }
    }
    for (const [id, b] of this.live) if (!seen.has(id)) {
      this.live.delete(id)
      this.lose(b)
    }
    this.falling = this.falling.filter((b) => {
      const sun = b.orb?.fall(dt, w.groundY(b.x, b.z))
      if (sun) this.lights.push({ x: b.orb!.group.position.x, y: b.orb!.group.position.y, z: b.orb!.group.position.z, kind: 'sun', id: -1, k: b.orb!.power * 0.8 })
      if (b.update(dt, null, 0, false) || sun) return true
      this.lose(b)
      return false
    })
    const k = w.keeper
    const near = Math.hypot(k.x - focus.x, k.z - focus.z) < radius + 4
    this.keeper.group.visible = near
    if (near) this.keeper.update(dt, k, w.groundY(k.x, k.z), dark, this.hoverKeeper)
  }
}
