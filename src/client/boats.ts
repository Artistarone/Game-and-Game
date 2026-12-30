// Boats as one sees them: how they lie in the waves, what the wind does to the sail, and the foam they leave.

import * as THREE from 'three'
import { clamp, lerp, smoothstep, turn } from '../sim/rng.ts'
import { HULLS, type Boat } from '../sim/sea.ts'
import type { Ref } from '../sim/fight.ts'
import type { World } from '../sim/world.ts'
import type { Light } from './houses.ts'
import { NOISE } from './ground.ts'
import { gallery } from './pictures.ts'
import { clothGeo, mastGeo, oarGeo, pennantGeo, raftGeo, rudderGeo, sailTexture, shipGeo, standGeo, waterline, wheelGeo, yardGeo } from './hulls.ts'
import { lambert, stylize, U } from './style.ts'
import { WHALE } from '../sim/whale.ts'
import { WhaleView } from './whale.ts'

const { sin, cos, PI, max, min, abs } = Math
/** Colour of a sail nobody has dyed. */
const LINEN = 0xf0dcc0
const LEAF = 0xcfa766
const N = 44

/** What the hands of whoever steers have to do. */
export interface Helm {
  kind: 'raft' | 'sail'
  /** How far the wheel is turned, or where in its stroke the oar is. */
  turn: number
  beat: number
  /** 0 when nobody works, 1 at full speed. */
  go: number
}

/** Foam of all kinds: `aW` holds how far to the side, how old, and how strong. */
export const foamMaterial = (light: THREE.IUniform) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uTime: U.uTime, uLight: light },
  vertexShader: 'attribute vec3 aW; varying vec3 vA; varying vec3 vP; void main() { vA = aW; vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `
    uniform float uTime; uniform vec3 uLight; varying vec3 vA; varying vec3 vP;
    ${NOISE}
    void main() {
      vec2 p = vP.xz;
      float side = abs( vA.x );
      // Two arms that run outwards, and churned water between them.
      // Around a hull that lies still there is only what laps at it.
      float ring = step( vA.y, - 0.5 );
      float young = mix( 1.0 - vA.y, 1.0, ring );
      float arm = ( 1.0 - ring ) * smoothstep( 0.6, 0.92, side ) * smoothstep( 1.0, 0.94, side ) * mix( 0.42, 0.72, young ) * smoothstep( 0.0, 0.3, young );
      float mid = smoothstep( 0.8, 0.0, side ) * young * young * mix( 0.62, 0.86, ring );
      float k = max( arm, mid ) * vA.z;
      float n = fb( p * 1.9 + vec2( uTime * 0.1, 0.0 ) );
      // Thin threads of foam where it is about to vanish.
      float lace = smoothstep( 0.13, 0.03, abs( vn( p * 2.6 - uTime * 0.12 ) - 0.5 ) ) * smoothstep( 0.14, 0.4, k );
      float f = max( smoothstep( 0.0, 0.2, k - n * 1.04 ), lace * 0.55 ) * mix( 0.45, 1.0, young );
      if ( f < 0.02 ) discard;
      gl_FragColor = vec4( vec3( 0.90, 0.93, 1.0 ) * uLight, f * 0.84 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})

/** The trail behind a hull. */
class Wake {
  readonly mesh: THREE.Mesh
  private readonly geo = new THREE.BufferGeometry()
  private readonly pos = new Float32Array((N + 1) * 2 * 3)
  private readonly at = new Float32Array((N + 1) * 2 * 3)
  private trail: { x: number; z: number; nx: number; nz: number; t: number; k: number }[] = []
  constructor(mat: THREE.Material) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aW', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage))
    const idx: number[] = []
    for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    this.geo.setIndex(idx)
    this.mesh = new THREE.Mesh(this.geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }
  update(clock: number, x: number, z: number, dir: number, v: number, wide: number, level: number, life: number) {
    const nx = cos(dir)
    const nz = -sin(dir)
    const k = smoothstep(0.7, 3.4, v)
    const first = this.trail[0]
    if (!first || Math.hypot(first.x - x, first.z - z) > 0.6) {
      this.trail.unshift({ x, z, nx, nz, t: clock, k })
      if (this.trail.length > N) this.trail.length = N
    }
    while (this.trail.length && clock - this.trail[this.trail.length - 1].t > life) this.trail.pop()
    const rows = [{ x, z, nx, nz, t: clock, k }, ...this.trail]
    rows.forEach((r, i) => {
      const age = clock - r.t
      const w = wide + age * 0.62
      for (const s of [0, 1]) {
        const o = (i * 2 + s) * 3
        const d = s ? w : -w
        this.pos[o] = r.x + r.nx * d
        this.pos[o + 1] = level + 0.025
        this.pos[o + 2] = r.z + r.nz * d
        this.at[o] = s ? 1 : -1
        this.at[o + 1] = clamp(age / life)
        this.at[o + 2] = r.k
      }
    })
    this.geo.setDrawRange(0, max(0, rows.length - 1) * 6)
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.aW.needsUpdate = true
  }
  dispose() {
    this.geo.dispose()
  }
}

interface One {
  b: Boat
  body: THREE.Group
  /** Yard and sail, which turn about the mast. */
  rig: THREE.Group
  sail: Record<'uSet' | 'uBelly' | 'uFlap', THREE.IUniform>
  mats: THREE.MeshLambertMaterial[]
  skirt: THREE.Mesh
  strong: Float32Array
  wheel: THREE.Mesh | null
  rudder: THREE.Mesh | null
  oar: THREE.Mesh | null
  flag: THREE.Mesh
  wake: Wake
  dir: number
  pitch: number
  roll: number
  heave: number
  steer: number
  trim: number
  beat: number
  v: number
  look: string
  /** Moment of the last crack. */
  hit: number
  /** Seconds since it went down. */
  gone: number
  calm: boolean
}

export class BoatView {
  readonly group = new THREE.Group()
  readonly lights: Light[] = []
  hover = -1
  /** Light on the water, shared with it. */
  readonly light = { value: new THREE.Color(1, 1, 1) }
  /** Called where a bow throws up water. */
  onSpray: (x: number, z: number, n: number) => void = () => {}
  private readonly w: World
  private readonly all = new Map<number, One>()
  private readonly geos = new Map<string, THREE.BufferGeometry>()
  private readonly foam = foamMaterial(this.light)
  readonly whale: WhaleView
  private clock = 0
  private spray = 0

  constructor(w: World) {
    this.w = w
    this.whale = new WhaleView(w, this.foam, this.light)
    this.whale.onSpray = (x, z, n) => this.onSpray(x, z, n)
    this.group.add(this.whale.group)
  }
  private geo(key: string, make: () => THREE.BufferGeometry) {
    let g = this.geos.get(key)
    if (!g) this.geos.set(key, (g = make()))
    return g
  }
  private make(b: Boat): One {
    const kind = b.kind as 'raft' | 'sail'
    const ship = kind === 'sail'
    const pirate = b.dye === 0xb8322a
    const m = b.mat
    const body = new THREE.Group()
    const hard = stylize(lambert(), { gloss: true, rim: 0.3 })
    const open = stylize(lambert(), { gloss: true, hole: true, rim: 0.3 })
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const q = new THREE.Mesh(g, mat)
      q.castShadow = q.receiveShadow = true
      q.position.set(x, y, z)
      to.add(q)
      return q
    }
    const k = `${b.kind}${m}${pirate}`
    add(body, this.geo(k, () => (ship ? shipGeo(m, pirate) : raftGeo(m)).build()), hard)
    add(body, this.geo(`mast${k}`, () => mastGeo(kind, m, pirate).build()), open)
    const wide = ship ? 2.45 : 0.98
    const [mx, top] = ship ? [0.28, 7.05] : [0.6, 2.82]
    const rig = new THREE.Group()
    rig.position.set(0, top, mx)
    body.add(rig)
    add(rig, this.geo(`yard${ship}${m}`, () => yardGeo(m, wide * 1.06).build()), open)
    const sail = { uSet: { value: 0 }, uBelly: { value: 0 }, uFlap: { value: 0 } }
    const size = { value: new THREE.Vector3(wide * 2, ship ? 4.15 : 1.72, 0.2) }
    const cloth = stylize(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }), {
      hole: true, rim: 0.16, back: 0.86, key: 'sail', uniforms: { ...sail, uSize: size },
      edit: (e) => {
        e.vertexShader = e.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSet; uniform float uBelly; uniform float uFlap; uniform vec3 uSize;')
          .replace('#include <begin_vertex>', `
            // The upper edge is tied to the spar, the lower one is held by two ropes, and the wind fills what is between.
            vec3 transformed = position;
            float down = - position.y, over = position.x * 2.0;
            float hang = mix( 0.1, 1.0, uSet );
            float full = sin( down * 3.0 ) * 0.82 + down * 0.3;
            float wave = sin( uTime * 7.0 + down * 5.0 + over * 2.4 ) * uFlap * down * 0.16;
            transformed.x = position.x * uSize.x * ( 1.0 - down * 0.06 * uSet );
            transformed.y = - down * hang * uSize.y - 0.12 * over * over * ( 1.0 - down ) + ( 1.0 - uSet ) * sin( position.x * 40.0 ) * 0.05 * down;
            transformed.z = uSize.z + full * ( 1.0 - over * over * 0.72 ) * uBelly * uSize.x * 0.3 * uSet + wave + ( 1.0 - uSet ) * sin( down * 9.4 ) * 0.14;`)
      },
    })
    const c = add(rig, this.geo('cloth', () => clothGeo()), cloth)
    c.frustumCulled = false
    const flag = add(body, this.geo(`flag${ship}${b.dye ?? 0}`, () => pennantGeo(b.dye ?? 0xc23c36, ship ? 1.7 : 0.8).build()), stylize(lambert({ side: THREE.DoubleSide }), { sway: true, rim: 0.2 }), 0, ship ? 8.42 : 3.12, ship ? 0.2 : 0.56)
    let wheel: THREE.Mesh | null = null
    let rudder: THREE.Mesh | null = null
    let oar: THREE.Mesh | null = null
    if (ship) {
      add(body, this.geo(`stand${m}`, () => standGeo(m).build()), hard, 0, 0.95, -2.94)
      wheel = add(body, this.geo(`wheel${m}`, () => wheelGeo(m).build()), hard, 0, 1.94, -2.98)
      wheel.rotation.x = -0.2
      rudder = add(body, this.geo(`rudder${m}`, () => rudderGeo(m).build()), hard, 0, 0.1, -4.66)
    } else oar = add(body, this.geo(`oar${m}`, () => oarGeo(m).build()), hard, 1.12, 0.74, -0.72)
    // Foam that laps at the hull.
    const line = waterline(kind)
    const ring = [...line, ...line.slice(1, -1).reverse().map(([x, z]) => [-x, z] as [number, number])]
    const pos: number[] = []
    const at: number[] = []
    const idx: number[] = []
    ring.forEach(([x, z], i) => {
      const l = Math.hypot(x, z * 0.3) || 1
      for (const [j, d] of [-0.3, 0.1, 0.55].entries()) {
        pos.push(x + (x / l) * d, 0, z + ((z * 0.3) / l) * d + (abs(x) < 0.05 ? Math.sign(z) * d * 0.4 : 0))
        at.push([0, 0.12, 0.75][j], -1, 1)
      }
      const n = (i + 1) % ring.length
      for (const j of [0, 1]) idx.push(i * 3 + j, n * 3 + j, i * 3 + j + 1, n * 3 + j, n * 3 + j + 1, i * 3 + j + 1)
    })
    const sg = new THREE.BufferGeometry()
    const strong = new Float32Array(at)
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    sg.setAttribute('aW', new THREE.BufferAttribute(strong, 3))
    sg.setIndex(idx)
    const skirt = new THREE.Mesh(sg, this.foam)
    skirt.renderOrder = 3
    const wake = new Wake(this.foam)
    this.group.add(body, skirt, wake.mesh)
    const o: One = { b, body, rig, sail, mats: [hard, open, cloth], skirt, strong, wheel, rudder, oar, flag, wake, dir: b.dir, pitch: 0, roll: 0, heave: 0, steer: 0, trim: 0, beat: 0, v: 0, look: '', hit: -9, gone: -1, calm: false }
    this.all.set(b.id, o)
    return o
  }
  private drop(id: number) {
    const o = this.all.get(id)
    if (!o) return
    this.group.remove(o.body, o.skirt, o.wake.mesh)
    for (const m of o.mats) m.dispose()
    o.skirt.geometry.dispose()
    o.wake.dispose()
    this.all.delete(id)
  }
  /** It has been struck. */
  crack(id: number) {
    const o = this.all.get(id)
    if (o) o.hit = this.clock
  }
  /** It goes down, or is taken apart. */
  sink(id: number, calm: boolean) {
    const o = this.all.get(id)
    if (o && o.gone < 0) Object.assign(o, { gone: 0, calm, b: { ...o.b } })
  }

  update(dt: number, focus: THREE.Vector3, radius: number, dark: number) {
    this.clock += dt
    const { w } = this
    const level = w.tide()
    this.lights.length = 0
    this.whale.hover = this.hover === WHALE
    this.whale.update(dt, focus, radius, dark)
    this.lights.push(...this.whale.lights)
    for (const b of w.boats.values()) if (b.kind !== 'whale' && !this.all.has(b.id) && Math.hypot(b.x - focus.x, b.z - focus.z) < radius + 16) this.make(b)
    this.spray -= dt
    const wet = this.spray < 0
    if (wet) this.spray = 0.09
    for (const [id, o] of this.all) {
      const b = o.b
      const live = w.boats.get(id)
      if (o.gone < 0 && (live !== b || Math.hypot(b.x - focus.x, b.z - focus.z) > radius + 24)) {
        this.drop(id)
        continue
      }
      const h = HULLS[b.kind]
      const ship = b.kind === 'sail'
      const sky = w.sky(b.x, b.z)
      if (o.gone >= 0) {
        o.gone += dt
        if (o.gone > (o.calm ? 0.45 : 5)) {
          this.drop(id)
          continue
        }
      }
      // How it lies in the water.
      const t = this.clock
      const k = b.x * 0.31 + b.z * 0.23
      const rough = 1 + sky.storm * 2.1 + (sky.wind - 0.6) * 0.5
      const s = ship ? 1 : 1.25
      const spun = turn(o.dir, b.dir) / max(1e-3, dt)
      o.dir = b.dir
      o.steer = lerp(o.steer, clamp(spun / h.turn, -1, 1), 1 - Math.exp(-dt * 4))
      const push = (b.v - o.v) / max(1e-3, dt)
      o.v = b.v
      o.pitch = lerp(o.pitch, clamp(-push * 0.014, -0.05, 0.05) - b.v * (ship ? 0.004 : 0.01), 1 - Math.exp(-dt * 2.2))
      const lean = turn(b.dir, sky.dir)
      o.roll = lerp(o.roll, -o.steer * b.v * 0.012 + sin(lean) * b.set * (ship ? 0.07 : 0.02) * sky.wind, 1 - Math.exp(-dt * 1.8))
      const since = t - o.hit
      const jolt = since < 0.8 ? sin(since * 34) * Math.exp(-since * 6) * 0.05 : 0
      const pitch = o.pitch + sin(t * 1.05 + k) * 0.016 * rough * s
      const roll = -o.roll + sin(t * 0.83 + k * 1.7) * 0.021 * rough * s + jolt
      o.heave = (sin(t * 1.2 + k * 0.8) * 0.045 + sin(t * 0.7 + k) * 0.03) * rough
      o.body.position.set(b.x, level + o.heave, b.z)
      o.body.rotation.set(pitch, b.dir, roll, 'YXZ')
      if (o.gone >= 0) {
        if (o.calm) o.body.scale.setScalar(max(0.01, 1 - (o.gone / 0.45) ** 2))
        else {
          const q = smoothstep(0, 4.6, o.gone)
          o.body.position.y -= q * q * (ship ? 11 : 2.6)
          o.body.rotation.x += q * 0.55
          o.body.rotation.z += q * 0.5
        }
      }
      // The sail looks for the wind.
      const rel = turn(b.dir, sky.dir)
      const want = clamp(abs(rel) > 2.7 ? Math.sign(o.trim || 1) * 0.95 : rel * 0.52, -0.95, 0.95)
      o.trim = lerp(o.trim, want, 1 - Math.exp(-dt * 1.5))
      o.rig.rotation.y = o.trim
      const fill = max(0.12, cos(rel - o.trim)) * min(1.2, 0.35 + sky.wind * 0.7)
      o.sail.uSet.value = b.set
      o.sail.uBelly.value = lerp(o.sail.uBelly.value, fill * (0.7 + 0.3 * sin(t * 0.9 + k)), 1 - Math.exp(-dt * 2.4))
      o.sail.uFlap.value = lerp(o.sail.uFlap.value, (abs(rel) > 2.2 ? 0.8 : 0.12) * b.set * sky.wind, 1 - Math.exp(-dt * 2))
      o.flag.rotation.y = sky.dir - PI / 2 - b.dir
      if (o.wheel) o.wheel.rotation.z = lerp(o.wheel.rotation.z, -o.steer * 2.6, 1 - Math.exp(-dt * 5))
      if (o.rudder) o.rudder.rotation.y = -o.steer * 0.6
      if (o.oar) {
        const work = clamp(b.v / 2.4)
        o.beat += dt * (0.7 + b.v * 0.55) * 2.1 * (b.v > 0.25 ? 1 : 0)
        // Back through the water, forward above it.
        o.oar.rotation.set(0, sin(o.beat) * 0.52 * work, max(0, cos(o.beat)) * 0.34 * work + (1 - work) * 0.1, 'YXZ')
      }
      const paper = gallery.open(b.art) ? gallery.paper(b.art) : null
      const look = `${b.dye ?? ''}${paper ? b.art : ''}`
      if (look !== o.look || !o.mats[2].map) {
        o.look = look
        o.mats[2].map = ship ? sailTexture(b.dye ?? LINEN, b.dye === 0xb8322a ? 'claw' : 'crest', paper ? { id: b.art!, paper } : undefined) : sailTexture(b.dye ?? LEAF, 'mat')
        o.mats[2].needsUpdate = true
      }
      const glow = this.hover === id ? 0.16 : 0
      for (const m of o.mats) m.emissive.setRGB(1, 0.93, 0.7).multiplyScalar(max(glow, since < 0.18 ? 0.35 : 0))
      // Foam.
      const go = smoothstep(0.4, 4, b.v)
      o.skirt.visible = o.gone < 0
      o.skirt.position.set(b.x, level + 0.02, b.z)
      o.skirt.rotation.y = b.dir
      const n = o.strong.length / 3
      for (let i = 0; i < n; i++) o.strong[i * 3 + 2] = 0.74 + go * 0.5 + sin(t * 1.7 + i) * 0.07
      o.skirt.geometry.attributes.aW.needsUpdate = true
      const [bx, bz] = [b.x + sin(b.dir) * h.len * 0.45, b.z + cos(b.dir) * h.len * 0.45]
      o.wake.update(t, bx, bz, b.dir, o.gone < 0 ? b.v : 0, h.wide * 0.86, level, ship ? 7.5 : 4.5)
      if (wet && b.v > (ship ? 4.4 : 3.2) && o.gone < 0) for (const q of [-1, 1]) {
        const [f, r] = ship ? [3.7, 0.62] : [1.75, 0.8]
        this.onSpray(b.x + sin(b.dir) * f + cos(b.dir) * q * r, b.z + cos(b.dir) * f - sin(b.dir) * q * r, b.v / h.speed)
      }
      if (ship && dark > 0.15 && o.gone < 0) {
        const q = new THREE.Vector3(0, 2.62, -5.05).applyEuler(o.body.rotation).add(o.body.position)
        this.lights.push({ x: q.x, y: q.y, z: q.z, kind: 'lamp', id: -1000 - id })
      }
    }
  }
  /** How much higher or lower than in still water somebody aboard stands. */
  lift(q: { aboard?: number | null; x: number; z: number }): number {
    if (q.aboard === WHALE) return this.whale.lift(this.w.boats.get(WHALE)!, q.x, q.z)
    const o = q.aboard === null || q.aboard === undefined ? undefined : this.all.get(q.aboard)
    if (!o) return 0
    const { b } = o
    const [dx, dz] = [q.x - b.x, q.z - b.z]
    const right = dx * cos(b.dir) - dz * sin(b.dir)
    const ahead = dx * sin(b.dir) + dz * cos(b.dir)
    const r = o.body.rotation
    return o.heave - sin(r.x) * ahead + sin(r.z) * right
  }
  /** What the hands of whoever has the helm are at. */
  helm(q: { aboard: number | null; id: Ref }): Helm | null {
    const o = q.aboard === null ? undefined : this.all.get(q.aboard)
    if (!o || o.b.crew[0] !== q.id) return null
    return { kind: o.b.kind as 'raft' | 'sail', turn: o.wheel?.rotation.z ?? 0, beat: o.beat, go: clamp(o.b.v / 2.4) }
  }
}
