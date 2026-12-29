// How a person moves. Every motion is worked out from what they are doing.

import * as THREE from 'three'
import { clamp, lerp, smoothstep, turn } from '../sim/rng.ts'
import type { GearSlot, Stack } from '../sim/data.ts'
import type { Act, Look } from '../sim/world.ts'
import type { Seat } from './beasts.ts'
import { BONES, buildBody, faceGeometry, joints, paintFace, wearOf, type BoneName, type Mood } from './body.ts'
import { grip } from './figure.ts'
import { CREST } from './gear.ts'
import { Geo, mix, ramp, C, type V3 } from './geo.ts'
import { lambert, stylize } from './style.ts'
import { otherHand, toolGeo } from './tools.ts'

export interface Doing {
  x: number
  y: number
  z: number
  dir: number
  speed: number
  act: Act
  gear: Record<GearSlot, Stack | null>
  dead: number
  /** Depth of water. */
  wet: number
  hurt: number
  /** Something carried out in a building or crafting window. */
  busy?: boolean
  /** The saddle one sits in. */
  seat?: Seat | null
}

type Angles = Record<BoneName, V3>
interface Pose {
  a: Angles
  /** Offset of the whole body. */
  y: number
  z: number
  /** Turn of the whole body around its middle. */
  pitch: number
  /** How fast the body settles into it. */
  k: number
}
const rest = (): Pose => ({ a: Object.fromEntries(BONES.map((b) => [b, [0, 0, 0]])) as unknown as Angles, y: 0, z: 0, pitch: 0, k: 14 })

const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI))
const ease = (t: number) => t * t * (3 - 2 * t)

export class PersonView {
  readonly group = new THREE.Group()
  private readonly turner = new THREE.Group()
  private mesh: THREE.SkinnedMesh | null = null
  private bones: THREE.Bone[] = []
  private readonly byName = {} as Record<BoneName, THREE.Bone>
  private readonly mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.6, gloss: true, key: 'person' })
  private readonly face: THREE.Mesh
  private readonly moods = {} as Record<Mood, THREE.Texture>
  private readonly handR = new THREE.Group()
  private readonly handL = new THREE.Group()
  private readonly look: Look
  private key = ''
  private now: Pose = rest()
  private phase = 0
  private clock = Math.random() * 20
  private readonly cape: Cape
  private wasDir = 0
  private lean = 0
  private deadFor = 0
  /** Height of the hips when standing. */
  private readonly hip: number
  /** Where the flame of a torch is. */
  readonly tip = new THREE.Object3D()
  torch = false
  /** How far heavy shoulders push the arms out. */
  private bulk = 0
  /** Goes up by one with every footstep. */
  steps = 0
  chest = new THREE.Vector3()

  constructor(look: Look) {
    this.look = look
    this.group.add(this.turner)
    const J = joints(look.build)
    this.hip = J.hips[1]
    for (const b of BONES) {
      const bone = new THREE.Bone()
      bone.name = b
      this.byName[b] = bone
      this.bones.push(bone)
    }
    const parent: Partial<Record<BoneName, BoneName>> = {
      spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
      legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR',
    }
    for (const b of BONES) {
      const p = parent[b]
      const o = J[b]
      if (p) {
        this.byName[p].add(this.byName[b])
        this.byName[b].position.set(o[0] - J[p][0], o[1] - J[p][1], o[2] - J[p][2])
      } else {
        this.turner.add(this.byName[b])
        this.byName[b].position.set(...o)
      }
    }
    this.group.updateMatrixWorld(true)
    this.face = new THREE.Mesh(faceGeometry(look.build), stylize(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), { rim: 0.2, key: 'face' }))
    this.face.position.set(0, -J.head[1], 0)
    this.face.renderOrder = 1
    this.byName.head.add(this.face)
    this.setMood('calm')
    this.byName.handR.add(this.handR)
    this.handR.position.set(...grip(look.build))
    this.byName.handL.add(this.handL)
    this.handL.position.set(-this.handR.position.x, this.handR.position.y, this.handR.position.z)
    this.handR.add(this.tip)
    this.tip.position.set(0, 0.0, 0.5)
    this.cape = new Cape()
    this.cape.mesh.visible = false
    this.byName.chest.add(this.cape.mesh)
    this.cape.mesh.position.set(0, -J.chest[1], 0)
  }

  dispose() {
    this.mesh?.geometry.dispose()
    this.mesh?.skeleton.dispose()
    this.cape.dispose()
  }

  private setMood(m: Mood) {
    if (!this.moods[m]) {
      const c = document.createElement('canvas')
      c.width = c.height = 512
      paintFace(c.getContext('2d')!, this.look, m)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      this.moods[m] = t
    }
    const mat = this.face.material as THREE.MeshLambertMaterial
    if (mat.map !== this.moods[m]) {
      const had = mat.map
      mat.map = this.moods[m]
      if (!had) mat.needsUpdate = true
    }
  }

  /** Rebuilds the body when what is worn changes. */
  dress(gear: Record<GearSlot, Stack | null>) {
    const k = (s: Stack | null) => (s ? s.id + (s.make ? `${s.make.parts[0]}${s.make.parts[1] ?? ''}${s.make.dye ?? ''}` : '') : '-')
    const key = [gear.body, gear.head, gear.back, gear.pack, gear.hand].map(k).join('|')
    if (key === this.key) return
    const old = this.key.split('|')
    const now = key.split('|')
    this.key = key
    if (!this.mesh || old.slice(0, 4).join() !== now.slice(0, 4).join()) {
      const geo = buildBody({ look: this.look, body: wearOf(gear.body), head: wearOf(gear.head), back: wearOf(gear.back), pack: wearOf(gear.pack) })
      if (this.mesh) {
        this.mesh.geometry.dispose()
        this.mesh.geometry = geo
      } else {
        this.mesh = new THREE.SkinnedMesh(geo, this.mat)
        this.mesh.castShadow = true
        this.mesh.receiveShadow = true
        this.mesh.frustumCulled = false
        const saved = this.bones.map((b) => b.quaternion.clone())
        this.bones.forEach((b) => b.quaternion.identity())
        this.turner.add(this.mesh)
        this.group.updateMatrixWorld(true)
        this.mesh.bind(new THREE.Skeleton(this.bones))
        this.bones.forEach((b, i) => b.quaternion.copy(saved[i]))
      }
      this.bulk = gear.body?.id === 'plate' ? 0.2 : gear.body?.id === 'fur' ? 0.14 : 0
      const cape = wearOf(gear.back)
      this.cape.mesh.visible = !!cape
      if (cape) this.cape.paint(cape.main, cape.dyed ? mix(cape.trim, C(0xf6e8cc), 0.7) : mix(cape.main, C(0xf6e8cc), 0.62), cape.fur, this.look.build, gear.pack ? 'pack' : gear.body?.id === 'plate' ? 'plate' : 'none')
    }
    if (old[4] !== now[4]) {
      for (const h of [this.handR, this.handL]) for (const c of [...h.children]) if (c !== this.tip) {
        h.remove(c)
        ;(c as THREE.Mesh).geometry.dispose()
      }
      for (const [h, make] of [[this.handR, toolGeo], [this.handL, otherHand]] as const) {
        const g = gear.hand && make(gear.hand)
        if (!g) continue
        const m = new THREE.Mesh(g, this.mat)
        m.castShadow = true
        h.add(m)
      }
      this.torch = gear.hand?.id === 'torch'
    }
  }

  flash(c: THREE.Color, k: number) {
    this.mat.emissive.copy(c)
    this.mat.emissiveIntensity = k
  }

  update(dt: number, d: Doing) {
    this.clock += dt
    this.dress(d.gear)
    const spin = turn(this.wasDir, d.dir)
    const seat = d.seat
    if (seat) {
      this.wasDir = seat.dir
      this.group.position.set(seat.x + Math.sin(seat.dir) * seat.off, seat.y - this.hip + 0.03, seat.z + Math.cos(seat.dir) * seat.off)
    } else {
      this.wasDir += spin * (1 - Math.exp(-dt * (d.act.k === 'roll' ? 30 : 13)))
      this.group.position.set(d.x, d.y, d.z)
    }
    this.group.rotation.y = this.wasDir
    this.lean = lerp(this.lean, clamp(spin * 0.6, -0.35, 0.35) * clamp(d.speed / 5), 1 - Math.exp(-dt * 8))
    const p = this.pose(dt, d)
    const k = 1 - Math.exp(-dt * p.k)
    for (const b of BONES) {
      const n = this.now.a[b]
      const t = p.a[b]
      for (let i = 0; i < 3; i++) n[i] = lerp(n[i], t[i], k)
      this.byName[b].rotation.set(n[0], n[1], n[2], 'YXZ')
    }
    this.now.y = lerp(this.now.y, p.y, k)
    this.now.z = lerp(this.now.z, p.z, k)
    this.now.pitch = d.act.k === 'roll' ? p.pitch : lerp(this.now.pitch, p.pitch, k)
    // The body turns around its middle, which stays above the ground.
    const mid = this.hip + this.now.y
    this.turner.position.set(0, mid - this.hip * Math.cos(this.now.pitch), this.now.z - this.hip * Math.sin(this.now.pitch))
    this.turner.rotation.x = this.now.pitch
    const blink = this.clock % 3.7 < 0.13 || this.clock % 9.1 < 0.12
    this.setMood(d.dead > 0 || d.act.k === 'sleep' || (d.act.k === 'wake' && d.act.t < d.act.len * 0.35) ? 'asleep' : d.hurt > 0.2 ? 'hurt' : d.act.k === 'eat' ? 'glad' : blink ? 'blink' : 'calm')
    this.mat.emissive.setRGB(1, 0.32, 0.24)
    this.mat.emissiveIntensity = d.hurt * 0.55
    if (this.cape.mesh.visible) this.cape.update(dt, d.speed, this.clock, spin, p.pitch)
    this.group.updateMatrixWorld()
    this.byName.chest.getWorldPosition(this.chest)
  }

  private pose(dt: number, d: Doing): Pose {
    const p = rest()
    const a = p.a
    const t = this.clock
    const tool = d.gear.hand?.id
    // Standing: breath, a little shift of weight.
    const breath = Math.sin(t * 1.9)
    const sway = Math.sin(t * 0.53)
    a.spine = [0.03 + breath * 0.012, sway * 0.03, sway * 0.012]
    a.chest = [0.02 + breath * 0.022, 0, 0]
    a.neck = [0.03, 0, 0]
    a.head = [-0.03 - breath * 0.012, Math.sin(t * 0.37) * 0.22 * Math.max(0, Math.sin(t * 0.21)), 0]
    // Feet apart, arms away from the body: someone who takes up room.
    a.armL = [0.08 + breath * 0.02, -0.12, 0.26 + this.bulk]
    a.armR = [0.02 + breath * 0.02, 0.12, -0.26 - this.bulk]
    a.foreL = [-0.4, 0, -0.1]
    a.foreR = [-0.36, 0, 0.1]
    a.legL = [-0.1, 0.2, 0.11]
    a.legR = [0.07, -0.26, -0.11]
    a.shinL = [0.13, 0, 0]
    a.shinR = [0.08, 0, 0]
    a.footL = [-0.02, 0, -0.1]
    a.footR = [-0.14, 0, 0.1]
    a.hips = [0, 0.05, 0]
    if (tool === 'spear') {
      a.armR = [-0.35, 0, -0.32]
      a.foreR = [-1.15, 0, 0]
      a.handR = [-0.06, 0, 0.22]
    } else if (tool === 'torch') {
      a.armR = [-0.55, 0, -0.3]
      a.foreR = [-1.15, 0, 0]
      a.handR = [0.12, 0, 0]
    } else if (tool) {
      a.armR = [0.02, 0, -0.2]
      a.foreR = [-0.42, 0, 0]
      a.handR = [0.5, 0, 0]
    }

    // Moving.
    const v = clamp(d.speed / 5.4)
    if (d.seat) this.sit(p, d, d.seat)
    else if (d.speed > 0.25 && d.act.k !== 'roll') {
      const wade = clamp(d.wet / 0.5)
      const stride = lerp(1.35, 2.75, v) * (1 - wade * 0.3)
      const was = this.phase
      this.phase += (dt * d.speed * Math.PI * 2) / stride
      if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
      const ph = this.phase
      const run = smoothstep(0.25, 0.8, v)
      const leg = (f: number, side: 'L' | 'R') => {
        const s = side === 'L' ? 1 : -1
        const fwd = lerp(0.46, 0.86, run)
        a[`leg${side}`] = [-(lerp(0.06, 0.24, run) + fwd * Math.cos(f)) - wade * 0.25 * Math.max(0, -Math.sin(f)), 0, 0.03 * s]
        const lift = Math.max(0, -Math.sin(f + 0.45)) ** 1.2
        a[`shin${side}`] = [lerp(0.12, 0.26, run) + lift * lerp(0.85, 1.65, run) + wade * lift * 0.3, 0, 0]
        const push = Math.max(0, Math.sin(f - 1.15)) ** 2
        a[`foot${side}`] = [push * 0.55 - 0.14 * Math.max(0, Math.cos(f)), 0, 0]
      }
      leg(ph, 'L')
      leg(ph + Math.PI, 'R')
      const c = Math.cos(ph)
      const swing = lerp(0.42, 0.88, run)
      a.armL = [c * swing + 0.05, 0.1, 0.2 + run * 0.06]
      a.foreL = [-lerp(0.35, 1.42, run) - Math.max(0, -c) * 0.3, 0, 0]
      a.armR = [-c * swing + 0.05, -0.1, -0.2 - run * 0.06]
      a.foreR = [-lerp(0.35, 1.42, run) - Math.max(0, c) * 0.3, 0, 0]
      a.spine = [lerp(0.05, 0.16, run), -c * 0.1 * run, 0]
      a.chest = [lerp(0.02, 0.07, run), c * 0.24, 0]
      a.neck = [-0.05, -c * 0.1, 0]
      a.head = [-lerp(0.03, 0.14, run), -c * 0.05, 0]
      a.hips = [0.02, -c * 0.14 * run, Math.sin(ph) * 0.035]
      a.handR = [0, 0, 0]
      if (tool === 'spear') {
        a.armR = [-c * 0.22 + 0.24, 0, -0.34]
        a.foreR = [-0.95 - c * 0.08, 0, 0]
        a.handR = [1.12, 0, 0.12]
      } else if (tool === 'torch') {
        a.armR = [-0.75 - c * 0.1, 0, -0.34]
        a.foreR = [-1.0, 0, 0]
        a.handR = [0.2, 0, 0]
      } else if (tool) {
        a.armR = [-c * swing * 0.7 + 0.1, -0.1, -0.24]
        a.foreR = [-lerp(0.5, 1.15, run) - Math.max(0, c) * 0.25, 0, 0]
        a.handR = [0.62, 0, 0]
      }
      if (wade > 0.25) {
        // Arms out of the water.
        a.armL = [-0.25 + c * 0.25, 0, 0.75 * wade + 0.2]
        a.armR = [-0.25 - c * 0.25, 0, -0.75 * wade - 0.2]
      }
      p.y = lerp(-0.02, -0.055, run) + Math.abs(Math.sin(ph + 0.35)) * lerp(0.02, 0.075, run)
      a.spine[2] += -this.lean
      a.hips[2] += -this.lean * 0.4
      p.k = 24
    }

    const act = d.act
    if (act.k === 'work') this.work(p, act.t / act.len, act.tool)
    else if (act.k === 'swing') this.strike(p, act.t / act.len, tool)
    else if (act.k === 'craft' || d.busy) {
      const w = t * 7
      this.kneel(p, 0.92)
      a.spine = [0.32, Math.sin(w * 0.5) * 0.05, 0]
      a.chest = [0.16, 0, 0]
      a.head = [0.28, 0, 0]
      a.armR = [-0.72 + Math.max(0, Math.sin(w)) * -0.38, 0, 0.12]
      a.foreR = [-1.15 - Math.max(0, Math.sin(w)) * 0.5, 0, 0.3]
      a.armL = [-0.68, 0, -0.08]
      a.foreL = [-1.12 + Math.sin(w + 1) * 0.06, 0, -0.42]
      a.handR = [0.4, 0, 0]
      p.k = 20
    } else if (act.k === 'eat') {
      const q = Math.sin(clamp(act.t / act.len) * Math.PI)
      a.armR = [-0.55 - q * 0.45, 0, 0.1]
      a.foreR = [-0.9 - q * 1.35, 0, 0.35]
      a.head = [0.12 * q, 0, 0]
      a.handR = [0.4, 0, 0]
    } else if (act.k === 'roll') {
      const q = clamp(act.t / act.len)
      const tuck = Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 0.6
      p.pitch = ease(q) * Math.PI * 2
      p.y = -0.5 * tuck
      a.spine = [0.55 * tuck, 0, 0]
      a.chest = [0.5 * tuck, 0, 0]
      a.head = [0.6 * tuck, 0, 0]
      for (const s of ['L', 'R'] as const) {
        const k = s === 'L' ? 1 : -1
        a[`leg${s}`] = [-1.9 * tuck, 0, 0.08 * k]
        a[`shin${s}`] = [2.1 * tuck, 0, 0]
        a[`arm${s}`] = [-1.5 * tuck, 0, 0.1 * k]
        a[`fore${s}`] = [-1.6 * tuck, 0, 0]
      }
      a.handR = [0.7, 0, 0]
      p.k = 40
    } else if (act.k === 'sleep') this.lie(p, 0.5)
    else if (act.k === 'wake') {
      const q = clamp(act.t / act.len)
      this.lie(p, 0)
      const up = ease(clamp((q - 0.3) / 0.62))
      const sit = bump(q, 0.28, 0.95)
      p.pitch *= 1 - up
      p.y = lerp(p.y, 0, up) - 0.3 * bump(q, 0.45, 1)
      p.z *= 1 - up
      a.spine = [0.5 * sit, 0, 0]
      a.chest = [0.25 * sit, 0, 0]
      a.head = [0.25 * sit, Math.sin(q * 9) * 0.3 * sit, 0]
      a.legL = [-1.35 * sit, 0, 0.08]
      a.shinL = [1.6 * sit, 0, 0]
      a.legR = [-0.95 * sit, 0, -0.1]
      a.shinR = [1.35 * sit, 0, 0]
      a.armL = [0.45 * sit, 0, 0.25 + 0.2 * sit]
      a.armR = [-1.1 * sit, 0, -0.2]
      a.foreR = [-1.6 * sit, 0, 0]
      p.k = 11
    }
    if (d.dead > 0) {
      this.deadFor += dt
      const q = rest()
      Object.assign(p, q)
      this.lie(p, 0)
      const f = clamp(this.deadFor / 0.55)
      p.a.legL = [-0.35 + 0.3 * f, 0, 0.12]
      p.a.shinL = [0.9 - 0.45 * f, 0, 0]
      p.a.armL = [-1.1 + f * 0.7, 0, 1.0]
      p.a.armR = [-1.1 + f * 0.9, 0, -0.8]
      p.a.head = [0, 0.5, 0]
      p.k = lerp(6, 16, f)
    } else this.deadFor = 0
    if (d.hurt > 0 && d.dead <= 0) {
      const h = d.hurt
      a.chest[0] -= 0.4 * h
      a.head[0] -= 0.25 * h
      a.armL[2] += 0.4 * h
      a.armR[2] -= 0.4 * h
      p.z -= 0.08 * h
    }
    return p
  }

  /** In the saddle: knees out, back loose, one hand on the reins. */
  private sit(p: Pose, d: Doing, seat: Seat) {
    const a = p.a
    const q = clamp(d.speed / 8)
    const tool = d.gear.hand?.id
    a.hips = [0, 0, -seat.roll * 0.4]
    a.spine = [0.06 + q * 0.2 - seat.pitch * 0.5, 0, 0]
    a.chest = [0.04 + q * 0.1, 0, 0]
    a.neck = [0, 0, 0]
    a.head = [-0.06 - q * 0.2, Math.sin(this.clock * 0.37) * 0.22 * (1 - q) * Math.max(0, Math.sin(this.clock * 0.21)), 0]
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1
      a[`leg${s}`] = [-0.98 - q * 0.1, 0.3 * k, 0.74 * k]
      a[`shin${s}`] = [1.12 + q * 0.12, 0, -0.56 * k]
      a[`foot${s}`] = [-0.24, 0, 0.1 * k]
    }
    a.armL = [-0.62 - q * 0.12, 0, 0.16 + this.bulk * 0.6]
    a.foreL = [-0.86, 0, -0.34]
    a.handL = [0, 0, 0]
    if (tool) {
      a.armR = [-0.08, 0, -0.34 - this.bulk * 0.6]
      a.foreR = [-0.75, 0, 0]
      a.handR = [tool === 'spear' ? 0.1 : 0.5, 0, tool === 'spear' ? 0.12 : 0]
      if (tool === 'torch') {
        a.armR = [-0.6, 0, -0.42]
        a.foreR = [-1.1, 0, 0]
        a.handR = [0.2, 0, 0]
      }
    } else {
      a.armR = [-0.62 - q * 0.12, 0, -0.16 - this.bulk * 0.6]
      a.foreR = [-0.86, 0, 0.34]
    }
    p.k = 22
  }

  private lie(p: Pose, raise: number) {
    p.pitch = -Math.PI / 2
    p.y = 0.15 - this.hip + raise * 0
    p.z = 0
    const a = p.a
    a.spine = [0, 0, 0]
    a.chest = [0, 0, 0]
    a.head = [0.12, 0.2, 0]
    a.armL = [0.05, 0, 0.36]
    a.armR = [-0.35, 0, -0.12]
    a.foreL = [-0.2, 0, 0]
    a.foreR = [-1.35, 0.5, 0]
    a.legL = [-0.06, 0, 0.1]
    a.legR = [-0.2, 0, -0.08]
    a.shinL = [0.1, 0, 0]
    a.shinR = [0.35, 0, 0]
    a.footL = [0.4, 0, 0]
    a.footR = [0.4, 0, 0]
    p.k = 9
  }

  private kneel(p: Pose, k: number) {
    const a = p.a
    p.y = -0.47 * k * this.hip
    a.legL = [-1.55 * k, 0, 0.16]
    a.shinL = [1.62 * k, 0, 0]
    a.footL = [0, 0, 0]
    a.legR = [-0.25 * k, 0, -0.14]
    a.shinR = [1.75 * k, 0, 0]
    a.footR = [0.6 * k, 0, 0]
  }

  /** One stroke of work. The blow lands at 0.55. */
  private work(p: Pose, t: number, tool: 'axe' | 'pick' | 'hand') {
    const a = p.a
    p.k = 26
    if (tool === 'hand') {
      const down = smoothstep(0, 0.45, t) * (1 - smoothstep(0.72, 1, t))
      this.kneel(p, 0.45 + 0.4 * down)
      a.spine = [0.38 + 0.22 * down, 0, 0]
      a.chest = [0.2, 0, 0]
      a.head = [0.1, 0, 0]
      const pull = smoothstep(0.52, 0.7, t)
      a.armR = [-0.95 - 0.35 * down + pull * 0.4, 0, 0.05]
      a.foreR = [-0.45 - pull * 0.9, 0, 0]
      a.armL = [-0.75 - 0.3 * down, 0, 0]
      a.foreL = [-0.6 - pull * 0.3, 0, 0]
      a.handR = [0.6, 0, 0]
      return
    }
    // Wind up, strike, stay in the wood for a moment, come back.
    const up = smoothstep(0, 0.36, t) * (1 - smoothstep(0.42, 0.55, t))
    const hit = smoothstep(0.42, 0.55, t) * (1 - smoothstep(0.7, 1, t))
    a.legL = [-0.38 - 0.16 * hit, 0, 0.12]
    a.shinL = [0.42 + 0.3 * hit, 0, 0]
    a.legR = [0.3, 0, -0.14]
    a.shinR = [0.22 + 0.2 * hit, 0, 0]
    a.footR = [0.2, 0, 0]
    p.y = -0.07 - 0.07 * hit
    if (tool === 'axe') {
      a.hips = [0, -0.35 * up + 0.3 * hit, 0]
      a.spine = [0.05 - 0.1 * up + 0.22 * hit, -0.35 * up + 0.35 * hit, 0]
      a.chest = [0.04 + 0.2 * hit, -0.35 * up + 0.4 * hit, 0]
      a.head = [0.05, 0.75 * up - 0.7 * hit, 0]
      a.armR = [-0.9 - 1.25 * up - 0.12 * hit, 0, -0.35 - 0.5 * up + 0.72 * hit]
      a.foreR = [-1.0 - 0.7 * up + 0.72 * hit, 0, 0]
      a.armL = [-1.0 - 0.95 * up - 0.1 * hit, 0, -0.5 - 0.1 * up + 0.25 * hit]
      a.foreL = [-1.05 - 0.5 * up + 0.62 * hit, 0, 0]
      a.handR = [0.2 - 0.6 * up + 0.95 * hit, 0, 0.5 * hit]
    } else {
      a.spine = [0.08 - 0.22 * up + 0.4 * hit, -0.12 * up, 0]
      a.chest = [0.04 - 0.16 * up + 0.3 * hit, 0, 0]
      a.head = [0.05 + 0.1 * up - 0.18 * hit, 0, 0]
      a.armR = [-1.0 - 1.7 * up + 0.15 * hit, 0, 0.06]
      a.foreR = [-0.9 - 0.45 * up + 0.62 * hit, 0, 0]
      a.armL = [-1.0 - 1.6 * up + 0.12 * hit, 0, -0.16]
      a.foreL = [-0.9 - 0.4 * up + 0.58 * hit, 0, 0]
      a.handR = [0.1 - 0.4 * up + 0.95 * hit, 0, 0]
    }
  }

  /** A blow in a fight. It lands at 0.42. */
  private strike(p: Pose, t: number, tool: string | undefined) {
    const a = p.a
    p.k = 30
    const up = smoothstep(0, 0.26, t) * (1 - smoothstep(0.3, 0.42, t))
    const hit = smoothstep(0.3, 0.42, t) * (1 - smoothstep(0.62, 1, t))
    a.legL = [-0.5 - 0.42 * hit, 0, 0.08]
    a.shinL = [0.55 + 0.35 * hit, 0, 0]
    a.legR = [0.32 + 0.38 * hit, 0, -0.1]
    a.shinR = [0.35 - 0.1 * hit, 0, 0]
    a.footR = [0.25 + 0.2 * hit, 0, 0]
    p.y = -0.11 - 0.11 * hit
    p.z = 0.2 * hit - 0.08 * up
    a.head = [0, 0.3 * up - 0.2 * hit, 0]
    if (tool === 'spear') {
      a.hips = [0, -0.35 * up + 0.2 * hit, 0]
      a.spine = [0.1 + 0.18 * hit, -0.35 * up + 0.3 * hit, 0]
      a.chest = [0.05 + 0.1 * hit, -0.35 * up + 0.35 * hit, 0]
      a.armR = [-0.15 + 0.75 * up - 1.12 * hit, 0, -0.2]
      a.foreR = [-1.35 - 0.35 * up + 1.1 * hit, 0, 0]
      a.handR = [1.5 - 0.4 * up - 0.2 * hit, 0, 0]
      a.armL = [-1.1 + 0.45 * hit, 0, -0.35 + 0.2 * hit]
      a.foreL = [-0.75 - 0.4 * hit, 0, 0]
    } else if (tool) {
      a.hips = [0, -0.4 * up + 0.35 * hit, 0]
      a.spine = [0.08 + 0.14 * hit, -0.4 * up + 0.45 * hit, 0]
      a.chest = [0.05 + 0.1 * hit, -0.4 * up + 0.5 * hit, 0]
      a.head = [0, 0.9 * up - 0.95 * hit, 0]
      a.armR = [-1.25 - 0.55 * up - 0.05 * hit, 0, -1.0 * up + 0.55 * hit - 0.2]
      a.foreR = [-0.75 - 0.6 * up + 0.55 * hit, 0, 0]
      a.handR = [0.2 + 0.85 * hit, 0, 0.5 * hit]
      a.armL = [-0.5 + 0.7 * hit, 0, 0.35]
      a.foreL = [-1.2, 0, 0]
    } else {
      a.hips = [0, -0.35 * up + 0.35 * hit, 0]
      a.spine = [0.1 + 0.15 * hit, -0.3 * up + 0.35 * hit, 0]
      a.chest = [0.05 + 0.05 * hit, -0.35 * up + 0.5 * hit, 0]
      a.head = [0, 0.75 * up - 0.8 * hit, 0]
      a.armR = [0.05 + 0.6 * up - 1.55 * hit, 0, -0.25 + 0.3 * hit]
      a.foreR = [-1.8 - 0.2 * up + 1.7 * hit, 0, 0]
      a.armL = [-0.75 + 0.75 * hit, 0, 0.1]
      a.foreL = [-1.9, 0, 0]
    }
  }

  /** Lets the figure be posed in a still picture. */
  settle(d: Doing) {
    for (let i = 0; i < 40; i++) this.update(0.05, { ...d, speed: 0 })
  }
}

const COLS = 11
const DOWN = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.81, 0.91, 1]
const ROWS = DOWN.length
/** Cloth of a cape: folds, a pale edge of even width, the mark of the island, and a hem that has seen weather. */
function capeCloth(c: CanvasRenderingContext2D, main: THREE.Color, edge: THREE.Color, fur: boolean) {
  const [W, H] = [384, 512]
  const css = (k: THREE.Color, a = 1) => `rgba(${k.clone().convertLinearToSRGB().toArray().map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join()},${a})`
  c.clearRect(0, 0, W, H)
  const hem: [number, number][] = [[0, 0], [W, 0], [W, H * 0.93]]
  // The hem runs in points.
  const n = fur ? 9 : 5
  for (let i = 0; i < n; i++) {
    const x = W * (1 - (i + 0.5) / n)
    const k = fur ? (i % 2 ? 0.93 : 1) : i % 2 ? 0.955 : 1
    hem.push([x, H * k - 1], [W * (1 - (i + 1) / n), H * (fur ? 0.9 : 0.94) + (i === n - 1 ? -H * 0.01 : 0)])
  }
  const path = (grow: number) => {
    c.beginPath()
    hem.forEach(([x, y], i) => {
      const px = W / 2 + (x - W / 2) * (1 - (2 * grow) / W)
      const py = y > 0 ? y - grow * (y > H * 0.88 ? 1.5 : 1) : y
      if (i) c.lineTo(px, py)
      else c.moveTo(px, py)
    })
    c.closePath()
  }
  path(0)
  c.fillStyle = css(edge)
  c.fill()
  path(fur ? 16 : 20)
  c.save()
  c.clip()
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, css(ramp(main, 0.62)))
  g.addColorStop(0.45, css(main))
  g.addColorStop(1, css(ramp(main, 0.26)))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  // Folds, straight-edged, widening downwards.
  for (const [x, w, dark] of [[0.12, 0.05, 1], [0.21, 0.035, 0], [0.33, 0.045, 1], [0.44, 0.03, 0], [0.57, 0.045, 1], [0.68, 0.035, 0], [0.8, 0.05, 1], [0.9, 0.03, 0]]) {
    c.fillStyle = css(ramp(main, dark ? 0.2 : 0.8), 0.42)
    c.beginPath()
    c.moveTo(W * (0.5 + (x - 0.5) * 0.7), 0)
    c.lineTo(W * (x - w), H)
    c.lineTo(W * (x + w), H)
    c.closePath()
    c.fill()
  }
  if (!fur) {
    c.fillStyle = css(edge)
    for (const p of CREST) {
      c.beginPath()
      p.forEach(([x, y], i) => (i ? c.lineTo(W / 2 + x * 74, H * 0.46 - y * 74) : c.moveTo(W / 2 + x * 74, H * 0.46 - y * 74)))
      c.closePath()
      c.fill()
    }
  }
  c.restore()
}
/** A cape that lifts with speed and settles again. */
class Cape {
  readonly mesh: THREE.Mesh
  private lift = 0
  private vel = 0
  private side = 0
  private readonly pos: THREE.BufferAttribute
  private readonly nor: THREE.BufferAttribute
  private readonly cloth = document.createElement('canvas')
  private readonly map: THREE.CanvasTexture
  private width = 0.2
  private out = 0.13
  private top = 1.5
  private long = 1.1
  constructor() {
    const g = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(new Float32Array(COLS * ROWS * 3), 3)
    this.nor = new THREE.BufferAttribute(new Float32Array(COLS * ROWS * 3), 3)
    const uv = new Float32Array(COLS * ROWS * 2)
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) uv.set([k / (COLS - 1), 1 - DOWN[r]], (r * COLS + k) * 2)
    g.setAttribute('position', this.pos)
    g.setAttribute('normal', this.nor)
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const idx: number[] = []
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      const i = r * COLS + c
      idx.push(i, i + 1, i + COLS + 1, i, i + COLS + 1, i + COLS)
    }
    g.setIndex(idx)
    this.cloth.width = 384
    this.cloth.height = 512
    this.map = new THREE.CanvasTexture(this.cloth)
    this.map.colorSpace = THREE.SRGBColorSpace
    this.map.anisotropy = 4
    this.mesh = new THREE.Mesh(g, stylize(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: this.map, alphaTest: 0.5 }), { rim: 0.22, back: 0.42, key: 'cape' }))
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
  }
  paint(main: THREE.Color, edge: THREE.Color, fur: boolean, build: number, back: 'none' | 'plate' | 'pack') {
    const J = joints(build)
    this.width = lerp(0.2, 0.25, build) + (back === 'plate' ? 0.05 : 0)
    this.out = lerp(0.142, 0.18, build) + (back === 'pack' ? 0.24 : back === 'plate' ? 0.055 : 0)
    this.top = J.neck[1] - (back === 'plate' ? 0.02 : 0)
    this.long = this.top - lerp(0.33, 0.3, build)
    capeCloth(this.cloth.getContext('2d')!, main, edge, fur)
    this.map.needsUpdate = true
  }
  dispose() {
    this.map.dispose()
    this.mesh.geometry.dispose()
  }
  update(dt: number, speed: number, t: number, spin: number, pitch: number) {
    const want = clamp(speed / 6.5) * 1.12 + (Math.abs(pitch) > 0.3 ? -0.1 : 0)
    this.vel += (want - this.lift) * 46 * dt - this.vel * 7.5 * dt
    this.lift = clamp(this.lift + this.vel * dt, -0.05, 1.5)
    this.side = lerp(this.side, clamp(-spin * 1.2, -0.6, 0.6), 1 - Math.exp(-dt * 7))
    for (let k = 0; k < COLS; k++) {
      const u = (k / (COLS - 1)) * 2 - 1
      // Lies on the shoulders, then falls behind in folds.
      const fold = Math.cos(k * Math.PI)
      let x = u * this.width * 0.92
      let y = this.top - Math.abs(u) ** 2 * 0.07
      let z = -0.06 - (1 - u * u) * 0.04
      for (let r = 0; r < ROWS; r++) {
        const i = r * COLS + k
        const q = DOWN[r]
        this.pos.setXYZ(i, x, y, z - fold * 0.02 * q)
        const wave = Math.sin(t * (2.4 + speed * 1.2) - q * 4.2 + u * 1.6) * (0.03 + 0.12 * clamp(speed / 5.4)) * q
        const bend = this.lift * (0.35 + 0.75 * q) + wave + 0.105
        const step = this.long * ((DOWN[r + 1] ?? 1) - q)
        if (r === 0) {
          z = -this.out + Math.abs(u) ** 2 * 0.045
          y -= step * 0.72
          x *= 1.06
        } else {
          y -= Math.cos(bend) * step
          z -= Math.sin(bend) * step
          x += u * 0.021 + this.side * 0.022 * q
        }
      }
    }
    this.pos.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
    // Normals face backwards, away from the body.
    for (let i = 0; i < this.nor.count; i++) if (this.nor.getZ(i) > 0) this.nor.setXYZ(i, -this.nor.getX(i), -this.nor.getY(i), -this.nor.getZ(i))
    this.nor.needsUpdate = true
  }
}
export { Geo }
