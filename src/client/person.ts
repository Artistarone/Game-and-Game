// How a person moves. Every motion is worked out from what they are doing.

import * as THREE from 'three'
import { clamp, lerp, smoothstep, turn } from '../sim/rng.ts'
import type { GearSlot, Stack } from '../sim/data.ts'
import type { Act, Aura, Look } from '../sim/world.ts'
import type { Seat } from './beasts.ts'
import { BONES, buildBody, faceGeometry, joints, paintFace, wearOf, type BoneName, type Mood } from './body.ts'
import type { Helm } from './boats.ts'
import { angling, HELD, miming, seated, toiling } from './daily.ts'
import { via } from './gaits.ts'
import { grip } from './figure.ts'
import { CREST } from './gear.ts'
import { Geo, mix, ramp, C, type V3 } from './geo.ts'
import { MOVES, READY, STROKES, read, type Move, type Spec } from './moves.ts'
import { lambert, stylize } from './style.ts'
import { gallery } from './pictures.ts'
import { arrowGeo, BOW, heldGeo, inLeft, otherHand, PROP_HOLD, ROD_TIP, secondHold, STAFF_TIP, toolGeo, type Prop } from './tools.ts'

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
  /** From where one looks on. Whoever slips on a wild back slips to the same side as the needle shows. */
  view?: number
  /** A fight is going on. */
  ready?: boolean
  auras?: Aura[]
  /** The weapon is on its way through the air. */
  thrown?: boolean
  /** There is a chair under them. */
  chair?: boolean
  /** In water over one's head. */
  swim?: boolean
  /** What the hands have to do at the helm of a boat. */
  helm?: Helm | null
  /** From -100, freezing, to 100, burning up. */
  warm?: number
}

type Angles = Record<BoneName, V3>
interface Pose {
  a: Angles
  /** Offset of the whole body. */
  y: number
  z: number
  /** Turn of the whole body around its middle. */
  pitch: number
  /** Turn about the upright, and metres off the ground. */
  yaw: number
  lift: number
  grip: number
  draw: number
  /** How fast the body settles into it. */
  k: number
}
const rest = (): Pose => ({ a: Object.fromEntries(BONES.map((b) => [b, [0, 0, 0]])) as unknown as Angles, y: 0, z: 0, pitch: 0, yaw: 0, lift: 0, grip: 0, draw: 0, k: 14 })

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
  /** Metres off the ground right now. */
  high = 0
  private string: Bowstring | null = null
  private second: number | null = null
  private readonly was = new THREE.Vector3()
  private pace = 0
  private wound = false
  /** On its way up into a saddle, or down from it. */
  private hop: { t: number; x: number; y: number; z: number; dir: number; up: boolean } | null = null
  private rides = false
  private seen = false
  private hitWhite = 0
  private hurtWas = 0
  private frozen = 0
  /** What the work at hand asks for in place of the weapon. */
  private readonly props = new Map<Prop, THREE.Mesh>()
  /** The pointer is on this one. */
  glow = 0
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
    this.turner.rotation.order = 'YXZ'
    this.cape = new Cape()
    this.cape.mesh.visible = false
    this.byName.chest.add(this.cape.mesh)
    this.cape.mesh.position.set(0, -J.chest[1], 0)
  }

  dispose() {
    this.mesh?.geometry.dispose()
    this.mesh?.skeleton.dispose()
    for (const m of this.props.values()) m.geometry.dispose()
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

  /** Cuts the cape, with whatever has been embroidered on it. */
  private sew(gear: Record<GearSlot, Stack | null>) {
    const cape = wearOf(gear.back)
    this.cape.mesh.visible = !!cape
    const art = gear.back?.make?.art
    this.sewn = art ? gallery.rev : -1
    if (cape) this.cape.paint(cape.main, cape.dyed ? mix(cape.trim, C(0xf6e8cc), 0.7) : mix(cape.main, C(0xf6e8cc), 0.62), cape.fur, this.look.build, gear.pack ? 'pack' : gear.body?.id === 'plate' ? 'plate' : 'none', gallery.open(art) ? gallery.paper(art) : null)
  }
  /** What there was to be seen of the drawings when the cape was cut, -1 if there is none on it. */
  private sewn = -1

  /** Rebuilds the body when what is worn changes. */
  dress(gear: Record<GearSlot, Stack | null>) {
    const k = (s: Stack | null) => (s ? s.id + (s.make ? `${s.make.parts[0]}${s.make.parts[1] ?? ''}${s.make.dye ?? ''}${s.make.art ?? ''}` : '') : '-')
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
      this.sew(gear)
    }
    if (old[4] !== now[4]) {
      this.string?.dispose()
      this.string = null
      for (const h of [this.handR, this.handL]) for (const c of [...h.children]) if (c !== this.tip && !c.userData.prop) {
        h.remove(c)
        ;(c as THREE.Mesh).geometry.dispose()
      }
      const left = inLeft(gear.hand)
      for (const [h, make] of [[left ? this.handL : this.handR, toolGeo], [this.handL, otherHand]] as const) {
        const g = gear.hand && make(gear.hand)
        if (!g) continue
        const m = new THREE.Mesh(g, this.mat)
        m.castShadow = true
        h.add(m)
      }
      if (left) this.string = new Bowstring(this.handL, this.handR, new THREE.Mesh(arrowGeo(gear.hand!.make?.parts[1]), this.mat))
      this.second = secondHold(gear.hand)
      if (gear.hand?.id === 'rod') this.tip.position.set(...ROD_TIP)
      else this.tip.position.set(0, 0, gear.hand?.id === 'staff' ? STAFF_TIP : gear.hand?.id === 'torch' ? 0.5 : 0.8)
      this.torch = gear.hand?.id === 'torch'
    }
  }

  flash(c: THREE.Color, k: number) {
    this.mat.emissive.copy(c)
    this.mat.emissiveIntensity = k
  }

  update(dt: number, d: Doing) {
    this.dress(d.gear)
    if (this.sewn >= 0 && this.sewn !== gallery.rev) this.sew(d.gear)
    // Caught in ice, nothing moves at all.
    if (d.auras?.some((a) => a.k === 'ice') && d.dead <= 0) {
      this.group.position.set(d.x, d.y + this.high, d.z)
      this.frozen = 1
      this.shine(dt, d)
      this.group.updateMatrixWorld()
      return
    }
    this.frozen = 0
    this.clock += dt
    const gone = Math.hypot(d.x - this.was.x, d.z - this.was.z)
    this.was.set(d.x, d.y, d.z)
    if (dt > 0) this.pace = lerp(this.pace, gone > 3 ? 0 : Math.min(16, gone / dt), 1 - Math.exp(-dt * 18))
    const spin = turn(this.wasDir, d.dir)
    const seat = d.seat ?? null
    const at = this.group.position
    if (!!seat !== this.rides) {
      this.rides = !!seat
      const near = this.seen && Math.hypot(at.x - d.x, at.z - d.z) < 4.5 && Math.abs(at.y - d.y) < 5
      this.hop = near ? { t: 0, x: at.x, y: at.y, z: at.z, dir: this.wasDir, up: !!seat } : null
    }
    this.seen = true
    if (seat) {
      this.wasDir = seat.dir
      at.set(seat.x + Math.sin(seat.dir) * seat.off, seat.y - this.hip + 0.03, seat.z + Math.cos(seat.dir) * seat.off)
    } else {
      this.wasDir += spin * (1 - Math.exp(-dt * (d.act.k === 'roll' || d.act.k === 'cast' || d.act.k === 'swing' ? 30 : 13)))
      at.set(d.x, d.y + this.now.lift, d.z)
    }
    const hop = this.hop
    if (hop && (hop.t += dt / (hop.up ? 0.36 : 0.3)) < 1) {
      // Up and over in one leap, whether it stands or runs.
      const q = hop.up ? 1 - (1 - hop.t) ** 1.7 : hop.t
      at.set(lerp(hop.x, at.x, q), lerp(hop.y, at.y, hop.up ? q : hop.t ** 1.8) + Math.sin(hop.t * Math.PI) * (hop.up ? 0.5 : 0.12), lerp(hop.z, at.z, q))
      this.wasDir = hop.dir + turn(hop.dir, this.wasDir) * q
    } else this.hop = null
    this.high = this.now.lift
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
    this.now.lift = lerp(this.now.lift, p.lift, 1 - Math.exp(-dt * Math.max(p.k, 22)))
    this.now.grip = lerp(this.now.grip, p.grip, k)
    this.now.draw = p.draw < this.now.draw ? p.draw : lerp(this.now.draw, p.draw, k)
    // Whole turns are all the same, so a spin may end anywhere.
    this.now.yaw = p.yaw !== 0 ? p.yaw : lerp(turn(0, this.now.yaw), 0, k)
    // The body turns around its middle, which stays above the ground.
    const mid = this.hip + this.now.y
    this.turner.position.set(0, mid - this.hip * Math.cos(this.now.pitch), this.now.z - this.hip * Math.sin(this.now.pitch))
    this.turner.rotation.x = this.now.pitch
    this.turner.rotation.y = this.now.yaw
    const blink = this.clock % 3.7 < 0.13 || this.clock % 9.1 < 0.12
    this.setMood(d.dead > 0 || d.act.k === 'sleep' || (d.act.k === 'wake' && d.act.t < d.act.len * 0.35) ? 'asleep' : d.hurt > 0.2 || d.auras?.some((a) => a.k === 'stun' || a.k === 'air') ? 'hurt' : d.act.k === 'eat' || (d.act.k === 'mime' && ['dance', 'laugh', 'cheer', 'clap', 'wave'].includes(d.act.what)) ? 'glad' : blink ? 'blink' : 'calm')
    this.shine(dt, d)
    if (this.cape.mesh.visible) this.cape.update(dt, Math.max(d.speed, d.act.k === 'cast' ? this.pace : 0, Math.abs(p.yaw) > 0.1 ? 6 : 0, this.now.lift * 5), this.clock, spin, p.pitch)
    const prop = this.holds(d)
    const show = !d.thrown && !prop
    for (const h of [this.handR, this.handL]) for (const c of h.children) if (c !== this.tip) c.visible = c.userData.prop ? c.userData.prop === prop : show
    this.group.updateMatrixWorld()
    const second = prop ? (PROP_HOLD[prop] ?? null) : this.second
    if (second !== null && this.now.grip > 0.02 && !d.thrown) this.reach(second, this.now.grip)
    if (this.string) this.string.update(this.now.draw, d.ready || d.act.k === 'swing' || d.act.k === 'cast')
    this.byName.chest.getWorldPosition(this.chest)
  }

  /** What is in the hand instead of the weapon. Nobody dances, eats or sleeps with an axe in their fist. */
  private holds(d: Doing): Prop | null {
    const a = d.act
    const p: Prop | null = d.dead > 0 ? null : a.k === 'toil' ? (HELD[a.what] ?? 'none') : a.k === 'sit' || a.k === 'eat' || a.k === 'sleep' || (a.k === 'mime' && a.what !== 'laugh') || (d.chair && a.k === 'idle') || d.swim || (d.helm && a.k === 'idle' && !d.ready) || (Math.abs(d.warm ?? 0) > 50 && a.k === 'idle' && d.speed < 0.25 && !d.seat && !d.ready && d.gear.hand?.id !== 'torch') ? 'none' : null
    if (p && p !== 'none' && !this.props.has(p)) {
      const m = new THREE.Mesh(heldGeo(p), this.mat)
      m.castShadow = true
      m.userData.prop = p
      this.handR.add(m)
      this.props.set(p, m)
    }
    return p
  }

  /** White where a blow lands, then red; blue in ice; glowing when on fire. */
  private shine(dt: number, d: Doing) {
    if (d.hurt > this.hurtWas + 0.2) this.hitWhite = 1
    this.hurtWas = d.hurt
    this.hitWhite = Math.max(0, this.hitWhite - dt * 9)
    const m = this.mat
    const has = (k: Aura['k']) => d.dead <= 0 && d.auras?.some((a) => a.k === k)
    if (this.hitWhite > 0) {
      m.emissive.setRGB(1, 0.94, 0.84)
      m.emissiveIntensity = this.hitWhite * 0.8
    } else if (this.frozen) {
      m.emissive.setRGB(0.25, 0.62, 1)
      m.emissiveIntensity = 0.45
    } else if (has('burn')) {
      m.emissive.setRGB(1, 0.36, 0.08)
      m.emissiveIntensity = 0.22 + Math.sin(this.clock * 19) * 0.07
    } else if (d.hurt > 0 || !this.glow) {
      m.emissive.setRGB(1, 0.32, 0.24)
      m.emissiveIntensity = d.hurt * 0.35
    } else {
      m.emissive.setRGB(1, 0.86, 0.6)
      m.emissiveIntensity = this.glow
    }
    const ghost = has('hidden') ? 0.42 : 1
    if (m.opacity !== ghost) {
      const flip = (m.opacity < 1) !== (ghost < 1)
      m.opacity = ghost
      m.transparent = ghost < 1
      if (flip) m.needsUpdate = true
    }
    if (this.mesh) this.mesh.castShadow = ghost === 1
  }

  private readonly v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  private readonly q = [new THREE.Quaternion(), new THREE.Quaternion()]
  /** Brings the left hand to a place on the shaft that the right one holds. */
  private reach(at: number, much: number) {
    const { armL, foreL, handL, chest } = this.byName
    const [goal, arm, bent] = this.v
    this.handR.localToWorld(goal.set(0, 0, at))
    chest.worldToLocal(goal).sub(armL.position)
    const far = goal.length()
    const upper = foreL.position
    arm.copy(handL.position).add(this.handL.position)
    // How much the elbow has to bend for the hand to be that far from the shoulder.
    let [lo, hi] = [0, 2.75]
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2
      if (bent.copy(arm).applyAxisAngle(X, -m).add(upper).length() > far) lo = m
      else hi = m
    }
    const bend = (lo + hi) / 2
    bent.copy(arm).applyAxisAngle(X, -bend).add(upper).normalize()
    const [turnTo, was] = this.q
    turnTo.setFromUnitVectors(bent, goal.normalize())
    was.copy(armL.quaternion)
    armL.quaternion.copy(was.slerp(turnTo, much))
    foreL.rotation.set(lerp(foreL.rotation.x, -bend, much), foreL.rotation.y * (1 - much), foreL.rotation.z * (1 - much), 'YXZ')
    handL.rotation.set(0, 0, 0)
    armL.updateMatrixWorld(true)
  }

  /** Lays a pose over the one there is. */
  private take(p: Pose, s: Spec, much = 1) {
    for (const b of BONES) {
      const v = s[b]
      if (v) for (let i = 0; i < 3; i++) p.a[b][i] = lerp(p.a[b][i], v[i], much)
    }
    for (const k of ['y', 'z', 'pitch', 'grip', 'draw', 'lift'] as const) if (s[k] !== undefined) p[k] = lerp(p[k], s[k]!, much)
    if (s.yaw !== undefined) p.yaw = s.yaw
    p.a.armR[2] -= this.bulk * 0.5 * much
    p.a.armL[2] += this.bulk * 0.5 * much
  }
  private set(p: Pose, s: Spec, k: number) {
    this.take(p, s)
    p.k = k
  }
  private act(p: Pose, m: Move, t: number, seat: Seat | null = null, dir = 0) {
    if (t < 0) this.wound = true
    const running = m.run && this.pace > 1
    const s = read(m, this.wound ? Math.max(t, m.wind) : t)
    if (running || seat) for (const k of ['legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'] as const) delete s[k]
    if (seat) {
      // The legs stay where they are, and all of the turning is done above the saddle.
      const over = s.hips?.[1] ?? 0
      const to = clamp(turn(seat.dir, dir), -2.2, 2.2)
      for (const k of ['hips', 'y', 'z', 'pitch', 'yaw', 'lift'] as const) delete s[k]
      const [x, y, z] = s.spine ?? p.a.spine
      s.spine = [x - seat.pitch * 0.7, y + over * 0.8 + to * 0.42, z - seat.roll * 0.6]
      const c = s.chest ?? p.a.chest
      s.chest = [c[0], c[1] + to * 0.46, c[2] - seat.roll * 0.2]
    }
    this.take(p, s)
    p.k = t < 0 ? 12 : 34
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

    // Ready for a fight.
    const kind = tool ?? 'hand'
    if (d.ready && !d.seat && d.act.k === 'idle' && d.speed <= 0.25 && !d.busy) {
      const s = READY[kind]
      if (s) this.take(p, s)
      a.spine[0] += breath * 0.02
      a.chest[0] += breath * 0.02
      p.y += Math.sin(t * 3.8) * 0.008
      p.k = 13
    }

    // Moving.
    const rushing = d.act.k === 'cast' && MOVES[d.act.art]?.run
    const speed = rushing ? this.pace : d.speed
    const v = clamp(speed / 5.4)
    const seat = d.seat ?? null
    if (seat) this.sit(p, d, seat)
    else if (speed > 0.25 && d.act.k !== 'roll') {
      const wade = clamp(d.wet / 0.5)
      const stride = lerp(1.35, 2.75, v) * (1 - wade * 0.3)
      const was = this.phase
      this.phase += (dt * Math.min(speed, 8) * Math.PI * 2) / stride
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
    if (act.k !== 'cast') this.wound = false
    if (act.k === 'work') this.work(p, act.t / act.len, act.tool)
    else if (act.k === 'swing') {
      const list = STROKES[kind] ?? STROKES.sword
      // The blow lands a little before the middle.
      const u = act.t / act.len
      const at = LANDS
      this.act(p, list[act.n % list.length], u < at ? u / at : 1 + (u - at) / (1 - at), seat, d.dir)
      if (tool === 'staff' && act.n % 2 === 0) p.grip = 0
    } else if (act.k === 'cast') {
      const m = MOVES[act.art]
      if (m) this.act(p, m, act.t, seat, act.dir)
      if (m && seat && act.art === 'kick') {
        // Out of the stirrup and into whoever comes too close.
        const q = bump(act.t, 0.06, 0.42)
        p.a.legR = [lerp(p.a.legR[0], -1.05, q), lerp(p.a.legR[1], -0.5, q), lerp(p.a.legR[2], -1.15, q)]
        p.a.shinR = [lerp(p.a.shinR[0], 0.1, q), 0, lerp(p.a.shinR[2], 0, q)]
      }
    } else if (act.k === 'sit') {
      if (!d.chair) this.rest(p)
    } else if (act.k === 'toil') this.set(p, toiling(act.what, act.t, act.len, act.low), act.what === 'forge' || act.what === 'hoe' ? 26 : 15)
    else if (act.k === 'fish') this.set(p, angling(act.t, act.bite, t), act.t < 0 ? 20 : 12)
    else if (act.k === 'mime') {
      if (act.what === 'lie') this.sprawl(p)
      else this.set(p, miming(act.what, act.t, act.len), act.what === 'yield' ? 9 : 16)
    }
    if (d.chair) this.sitUp(p, act.k === 'mime')
    if (d.helm && act.k === 'idle' && !(d.ready && d.helm.go < 0.1)) this.steer(p, d.helm)
    if (d.swim) this.swim(dt, p, d.speed)
    else if (act.k === 'idle' && d.speed < 0.25 && !d.seat && !d.helm && !d.ready && Math.abs(d.warm ?? 0) > 50) this.suffer(p, d.warm!)
    if (act.k === 'craft' || d.busy) {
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
    const bad = d.dead > 0 ? undefined : d.auras?.find((q) => q.k === 'air' || q.k === 'stun')
    if (bad?.k === 'air') {
      // Up and over backwards, everything trailing.
      const q = clamp(1 - bad.t / bad.len)
      const up = Math.sin(Math.min(1, q * 1.02) * Math.PI)
      this.take(p, { hips: [0, 0, 0], spine: [-0.35, 0, 0], chest: [-0.3, 0, 0], head: [0.3, 0, 0], armL: [-1.9, 0, 0.7], foreL: [-0.4, 0, 0], armR: [-1.9, 0, -0.7], foreR: [-0.4, 0, 0], legL: [-1.0, 0, 0.16], shinL: [0.7, 0, 0], legR: [-0.6, 0, -0.16], shinR: [0.9, 0, 0] })
      p.lift = up * 1.35 + 0.05
      p.pitch = -1.15 * Math.min(1, q * 3) * (1 - smoothstep(0.86, 1, q) * 0.4)
      p.k = 20
    } else if (bad) {
      const w = t * 4.2
      this.take(p, { hips: [0, 0, Math.sin(w) * 0.05], spine: [0.3, 0, Math.sin(w) * 0.1], chest: [0.22, 0, Math.sin(w + 0.6) * 0.08], head: [0.35 + Math.sin(w * 0.9) * 0.12, Math.sin(w) * 0.3, Math.sin(w + 1) * 0.18], armL: [0.05, 0, 0.2], foreL: [-0.25, 0, 0], armR: [0.05, 0, -0.2], foreR: [-0.25, 0, 0], handR: [0.9, 0, 0], legL: [-0.45, 0, 0.14], shinL: [0.75, 0, 0], legR: [-0.05, 0, -0.16], shinR: [0.6, 0, 0], y: -0.1, grip: 0 })
      p.k = 10
    }
    if (this.hop && d.dead <= 0) {
      // One foot in the stirrup, the other leg swings over; and down again with both feet first.
      const q = Math.sin(clamp(this.hop.t) * Math.PI) ** 0.7
      this.take(p, this.hop.up
        ? { spine: [0.42, 0, 0], chest: [0.2, 0, 0], head: [-0.3, 0, 0], armL: [-1.35, 0, 0.12], foreL: [-0.5, 0, 0], armR: [-1.1, 0, -0.3], foreR: [-0.6, 0, 0], legL: [-0.15, 0, 0.12], shinL: [0.35, 0, 0], legR: [0.25, 0, -1.25], shinR: [0.75, 0, 0] }
        : { spine: [0.2, 0, 0], chest: [0.1, 0, 0], head: [-0.1, 0, 0], armL: [-0.5, 0, 0.75], foreL: [-0.5, 0, 0], armR: [-0.5, 0, -0.75], foreR: [-0.5, 0, 0], legL: [-0.5, 0, 0.14], shinL: [0.6, 0, 0], legR: [-0.2, 0, -0.2], shinR: [0.75, 0, 0] }, q)
      p.k = 30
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

  /** In the saddle: knees out, back loose, one hand on the reins. Up and down with it at a trot, low over its neck at a gallop. */
  private sit(p: Pose, d: Doing, seat: Seat) {
    const a = p.a
    const t = this.clock
    const tool = d.gear.hand?.id
    const { act } = d
    const { run, pitch, roll, spread } = seat
    const air = act.k === 'leap' ? clamp(act.t / act.len) : null
    /** How far one is bent over its neck, and how far one stands up in the stirrups. */
    let low = Math.max(run * 0.85, act.k === 'cast' && this.pace > 9 ? 0.8 : 0)
    let up = Math.max(0, Math.sin(seat.phase)) * seat.trot * (1 - run) * 0.085 + run * (0.075 + Math.sin(seat.phase + 0.9) * 0.02)
    if (act.k === 'leap' && air !== null) {
      low = act.high ? via(air, [0, 0.95], [0.32, 1.1], [0.62, 0.5], [0.9, -0.35], [1, 0]) : 1.05
      up = act.high ? via(air, [0, 0.06], [0.3, 0.16], [0.7, 0.13], [0.92, 0.01], [1, -0.03]) : 0.1
    }
    low -= seat.brake * 1.1
    up -= seat.brake * 0.04
    // The legs go with its flanks, the back stays above its feet.
    a.hips = [pitch * 0.85 + low * 0.08, 0, roll]
    a.spine = [0.06 + low * 0.4 - pitch * 0.72, 0, -roll * 0.62]
    a.chest = [0.04 + low * 0.25 - pitch * 0.12, 0, -roll * 0.24]
    a.neck = [0, 0, 0]
    a.head = [-0.06 - low * 0.55, Math.sin(t * 0.37) * 0.22 * (1 - clamp(low)) * Math.max(0, Math.sin(t * 0.21)), -roll * 0.1]
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1
      a[`leg${s}`] = [-0.98 - spread * 0.5 + up * 2.2, 0.3 * k, (0.74 + spread - up * 0.9) * k]
      a[`shin${s}`] = [1.12 + spread * 0.4 + low * 0.14 - up * 2.6, 0, -0.56 * k]
      a[`foot${s}`] = [-0.24 - up * 0.6, 0, 0.1 * k]
    }
    p.y = up
    // The hands go along with its neck.
    const give = Math.sin(seat.phase + 0.4) * run * 0.14 + (air !== null && air < 0.75 ? 0.3 : 0) - seat.brake * 0.35
    a.armL = [-0.62 - low * 0.3 - give, 0, 0.16 + this.bulk * 0.6]
    a.foreL = [-0.86 + low * 0.3 + give * 0.8, 0, -0.34]
    a.handL = [0, 0, 0]
    if (tool) {
      a.armR = [-0.08 + low * 0.3, 0, -0.34 - this.bulk * 0.6 - low * 0.14]
      a.foreR = [-0.75 + low * 0.15, 0, 0]
      a.handR = [tool === 'spear' ? 0.1 - low * 0.3 : 0.5, 0, tool === 'spear' ? 0.12 : 0]
      if (tool === 'torch') {
        a.armR = [-0.6, 0, -0.42]
        a.foreR = [-1.1, 0, 0]
        a.handR = [0.2, 0, 0]
      }
    } else {
      a.armR = [-0.62 - low * 0.3 - give, 0, -0.16 - this.bulk * 0.6]
      a.foreR = [-0.86 + low * 0.3 + give * 0.8, 0, 0.34]
    }
    if (act.k === 'cling') this.hang(p, act.tip, pitch, (d.view ?? seat.dir + Math.PI) - seat.dir)
    p.k = 30
  }
  /** On the back of one that wants to be rid of one: one hand in its mane, the other in the air, until it takes both. */
  private hang(p: Pose, tip: number, pitch: number, from: number) {
    const a = p.a
    const t = this.clock
    const hold = smoothstep(0.42, 0.72, Math.abs(tip))
    // To the right on the screen, whichever way the animal is turned just now.
    const [side, front] = [Math.cos(from) * tip, -Math.sin(from) * tip]
    a.hips = [pitch * 0.7 + front * 0.16, 0, a.hips[2] - side * 0.3]
    a.spine = [0.2 - pitch * 0.95 + front * 0.4 + hold * 0.2, 0, a.spine[2] - side * 0.6]
    a.chest = [0.14 - pitch * 0.4 + front * 0.2, Math.sin(t * 7) * 0.1, a.chest[2] - side * 0.35]
    a.head = [0.1 + pitch * 0.5 - front * 0.2, 0, side * 0.45]
    a.armL = [-0.95 - front * 0.3, 0, 0.1]
    a.foreL = [-0.6, 0, -0.3]
    const wave = Math.sin(t * 8.3) * 0.22
    a.armR = [lerp(-2.35 + wave, -0.95, hold), 0, lerp(-0.75 - side * 0.35 + wave, -0.1, hold)]
    a.foreR = [lerp(-0.55 - wave, -0.6, hold), 0, lerp(0, 0.3, hold)]
    a.handR = [0, 0, 0]
    p.y = Math.max(0, pitch) * 0.14 + 0.02
  }

  /** Both hands at the wheel, or at the oar of a raft. */
  private steer(p: Pose, h: Helm) {
    const a = p.a
    const t = this.clock
    if (h.kind === 'sail') {
      const q = Math.sin(h.turn)
      a.spine = [0.05, q * 0.1, -q * 0.05]
      a.chest = [0.06, q * 0.16, 0]
      a.head = [-0.04, Math.sin(t * 0.31) * 0.25 * (1 - Math.abs(q)) - q * 0.3, 0]
      a.armL = [-0.74 + q * 0.3, 0, 0.2]
      a.foreL = [-0.72 - q * 0.2, 0, -0.1]
      a.armR = [-0.74 - q * 0.3, 0, -0.2]
      a.foreR = [-0.72 + q * 0.2, 0, 0.1]
      a.handR = [0.2, 0, 0]
      a.legL = [-0.16, 0.2, 0.16]
      a.legR = [0.12, -0.26, -0.16]
      p.k = 14
      return
    }
    // Leaning into every stroke, back and forth.
    const q = Math.sin(h.beat) * h.go
    a.spine = [0.14 + q * 0.2, -0.3 - q * 0.1, 0]
    a.chest = [0.1 + q * 0.12, -0.16 - q * 0.12, 0]
    a.head = [-0.14 - q * 0.2, 0.36, 0]
    a.armR = [-0.78 - q * 0.42, 0, 0]
    a.foreR = [-0.82 + q * 0.4, 0, 0.1]
    a.armL = [-0.92 - q * 0.42, 0, -0.42]
    a.foreL = [-0.66 + q * 0.4, 0, -0.3]
    a.handR = [0.3, 0, 0]
    a.legL = [-0.34 - q * 0.08, 0.1, 0.12]
    a.shinL = [0.34 + q * 0.18, 0, 0]
    a.legR = [0.26 - q * 0.06, -0.3, -0.14]
    a.shinR = [0.2 - q * 0.1, 0, 0]
    p.y = -0.05 - Math.max(0, q) * 0.04
    p.k = 18
  }
  /** Arm over arm through the water, or treading it. */
  private swim(dt: number, p: Pose, speed: number) {
    const a = p.a
    const go = clamp((speed - 0.3) / 1.2)
    const was = this.phase
    this.phase += dt * lerp(2.6, 4.6, go)
    if (go > 0.3 && Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
    const f = this.phase
    const t = this.clock
    for (const [s, k, q] of [['L', 1, f], ['R', -1, f + Math.PI]] as ['L' | 'R', number, number][]) {
      const over = Math.max(0, Math.sin(q))
      const crawl: V3 = [-1.5 + 1.4 * Math.cos(q), 0, k * (0.12 + over * 0.7)]
      const tread: V3 = [-0.45 + Math.sin(t * 2.6 + k) * 0.28, 0, k * (0.95 + Math.cos(t * 2.6 + k) * 0.22)]
      a[`arm${s}`] = [0, 1, 2].map((i) => lerp(tread[i], crawl[i], go)) as V3
      a[`fore${s}`] = [lerp(-0.7, -0.25 - over * 1.1, go), 0, 0]
      const kick = Math.sin(f * 2.4 + (k > 0 ? 0 : Math.PI))
      a[`leg${s}`] = [lerp(-0.35 + Math.sin(t * 3.4 + k * 1.6) * 0.3, kick * 0.26, go), 0, k * lerp(0.2, 0.05, go)]
      a[`shin${s}`] = [lerp(0.8 + Math.cos(t * 3.4 + k * 1.6) * 0.35, 0.2 + Math.max(0, -kick) * 0.35, go), 0, 0]
      a[`foot${s}`] = [lerp(0.3, 0.75, go), 0, 0]
    }
    a.handR = [0, 0, 0]
    a.hips = [0, 0, Math.sin(f) * 0.12 * go]
    a.spine = [0, Math.sin(f) * 0.1 * go, 0]
    a.chest = [-0.12 * go, Math.sin(f) * 0.3 * go, 0]
    a.neck = [-0.3 * go, 0, 0]
    a.head = [-0.72 * go - 0.1, Math.sin(f) * 0.35 * go, 0]
    p.pitch = 1.3 * go
    p.y = lerp(0.02 + Math.sin(t * 1.7) * 0.045, 0.13 + Math.sin(f * 2) * 0.025, go)
    p.grip = 0
    p.k = 12
  }
  /** Arms round oneself in the cold, or bent over in the heat. */
  private suffer(p: Pose, warm: number) {
    const a = p.a
    const t = this.clock
    if (warm < 0) {
      const q = Math.sin(t * 34) * 0.018 * (Math.sin(t * 1.3) > -0.3 ? 1 : 0.2)
      a.spine = [0.26 + q, 0, 0]
      a.chest = [0.22, q, 0]
      a.head = [0.12, Math.sin(t * 0.7) * 0.2, q]
      a.armL = [-0.72, 0, -0.42 + q]
      a.foreL = [-1.75, 0, -0.5]
      a.armR = [-0.62, 0, 0.42 + q]
      a.foreR = [-1.8, 0, 0.5]
      a.legL = [-0.2, 0, 0.02]
      a.shinL = [0.3, 0, 0]
      a.legR = [-0.12, 0, -0.02]
      a.shinR = [0.24, 0, 0]
      p.y -= 0.03
    } else {
      const q = Math.sin(t * 2.7) * 0.05
      a.spine = [0.42 + q, 0, 0]
      a.chest = [0.24 + q, 0, 0]
      a.head = [0.2 - q, 0, 0]
      a.armL = [-0.75, 0, 0.18]
      a.foreL = [-0.36, 0, -0.2]
      a.armR = [-0.75, 0, -0.18]
      a.foreR = [-0.36, 0, 0.2]
      a.legL = [-0.36, 0.1, 0.16]
      a.shinL = [0.5, 0, 0]
      a.legR = [-0.3, -0.1, -0.16]
      a.shinR = [0.46, 0, 0]
      p.y -= 0.07
    }
    p.k = 8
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

  /** On a chair. Whoever is saying something with the hands keeps them free for it. */
  private sitUp(p: Pose, busy: boolean) {
    const s = seated(this.clock)
    if (!busy) return this.set(p, s, 8)
    this.take(p, { legL: s.legL, shinL: s.shinL, footL: s.footL, legR: s.legR, shinR: s.shinR, footR: s.footR, hips: s.hips, y: s.y, z: s.z, lift: 0, yaw: 0 })
  }
  /** On one's back in the grass, hands behind the head, looking at the sky. */
  private sprawl(p: Pose) {
    this.lie(p, 0)
    const a = p.a
    a.head = [0.28, 0, 0]
    a.armL = [-2.75, 0, 0.75]
    a.foreL = [-2.2, 0, 0]
    a.armR = [-2.75, 0, -0.75]
    a.foreR = [-2.2, 0, 0]
    a.legL = [-0.75, 0, 0.1]
    a.shinL = [1.5, 0, 0]
    a.footL = [0, 0, 0]
    a.legR = [-0.9, 0.2, 0.25]
    a.shinR = [0.9, 0, 0]
    p.y += 0.02
    p.k = 6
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

  /** On the ground by the fire, legs crossed, arms on the knees. */
  private rest(p: Pose) {
    const a = p.a
    p.y = 0.17 - this.hip
    p.k = 7
    a.hips = [-0.1, 0, 0]
    a.spine = [0.3, 0, 0]
    a.chest = [0.16 + Math.sin(this.clock * 1.5) * 0.02, 0, 0]
    a.head = [-0.05, Math.sin(this.clock * 0.31) * 0.3 * Math.max(0, Math.sin(this.clock * 0.17)), 0]
    a.legL = [-1.42, 0.62, 0.1]
    a.shinL = [2.0, 0, -0.55]
    a.legR = [-1.42, -0.62, -0.1]
    a.shinR = [2.0, 0, 0.55]
    a.footL = [0.5, 0, 0]
    a.footR = [0.5, 0, 0]
    a.armL = [-0.62, 0, 0.24]
    a.foreL = [-0.75, 0, -0.35]
    a.armR = [-0.62, 0, -0.24]
    a.foreR = [-0.75, 0, 0.35]
    a.handR = [0.7, 0, 0]
  }

  /** Lets the figure be posed in a still picture. */
  settle(d: Doing) {
    for (let i = 0; i < 40; i++) this.update(0.05, { ...d, speed: 0 })
  }
}

const X = new THREE.Vector3(1, 0, 0)
/** Share of a stroke after which the blow lands. The rules use the same. */
const LANDS = 0.42

/** Two halves of a string that run to the drawing hand, and the arrow on it. */
class Bowstring {
  private readonly halves: THREE.Mesh[]
  private readonly bow: THREE.Group
  private readonly hand: THREE.Group
  private readonly arrow: THREE.Mesh
  private readonly a = new THREE.Vector3()
  private readonly b = new THREE.Vector3()
  constructor(bow: THREE.Group, hand: THREE.Group, arrow: THREE.Mesh) {
    this.bow = bow
    this.hand = hand
    this.arrow = arrow
    const g = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 4).rotateX(Math.PI / 2)
    const m = new THREE.MeshBasicMaterial({ color: 0xf4ead0 })
    this.halves = [1, -1].map(() => new THREE.Mesh(g, m))
    bow.add(...this.halves, arrow)
  }
  update(draw: number, armed: boolean) {
    const { a, b } = this
    const [, ty, tz] = BOW.tip
    a.set(0, ty * 0.96, 0)
    if (draw > 0.05) {
      this.hand.getWorldPosition(b)
      this.bow.worldToLocal(b)
      a.lerp(b, Math.min(1, draw * 1.1))
    }
    this.halves.forEach((h, i) => {
      const z = i ? -tz : tz
      h.position.set(a.x / 2, (a.y + ty) / 2, (a.z + z) / 2)
      h.scale.z = Math.hypot(a.x, a.y - ty, a.z - z)
      b.set(0, ty, z)
      this.bow.localToWorld(b)
      h.lookAt(b)
    })
    this.arrow.visible = armed && draw > 0.12
    if (!this.arrow.visible) return
    // From the string over the grip.
    const l = Math.hypot(a.x, a.y, a.z) || 1
    b.set(-a.x / l, -a.y / l, -a.z / l)
    this.arrow.position.copy(a).addScaledVector(b, 0.43)
    this.arrow.quaternion.setFromUnitVectors(Z, b)
    this.halves[0].updateMatrixWorld()
    this.halves[1].updateMatrixWorld()
    this.arrow.updateMatrixWorld()
  }
  dispose() {
    this.halves[0].geometry.dispose()
    ;(this.halves[0].material as THREE.Material).dispose()
  }
}
const Z = new THREE.Vector3(0, 0, 1)

const COLS = 11
const DOWN = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.81, 0.91, 1]
const ROWS = DOWN.length
/** Cloth of a cape: folds, a pale edge of even width, the mark of the island or a drawing, and a hem that has seen weather. */
function capeCloth(c: CanvasRenderingContext2D, main: THREE.Color, edge: THREE.Color, fur: boolean, art: HTMLCanvasElement | null) {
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
  if (art) {
    // A cape is wider than its cloth here and not as long, so the drawing is drawn narrower to come out right.
    const [mx, my] = [0.0015, 0.0023]
    const k = Math.min(0.43 / art.width, 0.52 / art.height)
    const [w, h] = [(art.width * k) / mx, (art.height * k) / my]
    c.imageSmoothingQuality = 'high'
    c.drawImage(art, (W - w) / 2, H * 0.47 - h / 2, w, h)
  } else if (!fur) {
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
  paint(main: THREE.Color, edge: THREE.Color, fur: boolean, build: number, back: 'none' | 'plate' | 'pack', art: HTMLCanvasElement | null) {
    const J = joints(build)
    this.width = lerp(0.2, 0.25, build) + (back === 'plate' ? 0.05 : 0)
    this.out = lerp(0.142, 0.18, build) + (back === 'pack' ? 0.24 : back === 'plate' ? 0.055 : 0)
    this.top = J.neck[1] - (back === 'plate' ? 0.02 : 0)
    this.long = this.top - lerp(0.33, 0.3, build)
    capeCloth(this.cloth.getContext('2d')!, main, edge, fur, art)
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
