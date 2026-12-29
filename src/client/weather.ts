// What falls, blows and flashes: rain, snow, sand, lightning, breath in the cold, and the lights of the northern night.

import * as THREE from 'three'
import { HALF, N, type LandId } from '../sim/land.ts'
import { SPRING } from '../sim/lands.ts'
import { clamp, lerp, mulberry, turn } from '../sim/rng.ts'
import type { Sky } from '../sim/sky.ts'
import type { World } from '../sim/world.ts'
import { SHAPE, type Fx } from './fx.ts'
import { C } from './geo.ts'
import type { Scenery } from './scenery.ts'
import type { Stage } from './stage.ts'
import { U } from './style.ts'

const { sin, cos, random, max, hypot } = Math
const rnd = (a: number, b: number) => a + random() * (b - a)
/** A fair day, for the title. */
export const CALM: Sky = { dir: 0.9, wind: 0.6, rain: 0, snow: 0, sand: 0, storm: 0, aurora: 0, mist: 0.3 }

interface Form {
  n: number
  box: [number, number, number]
  /** Length and half width of a streak. Without a length it is a flake. */
  len: number
  wide: number
  /** How far it staggers. */
  wob: number
  color: number
  alpha: number
}
/** Things that fall, in a box that goes along with whoever watches and never runs empty. */
class Fall {
  readonly mesh: THREE.Mesh
  private readonly geo = new THREE.InstancedBufferGeometry()
  private readonly n: number
  private readonly box: THREE.Vector3
  private readonly u: Record<string, THREE.IUniform>
  constructor(f: Form, light: THREE.IUniform) {
    this.n = f.n
    this.box = new THREE.Vector3(...f.box)
    const r = mulberry(f.n)
    const seed = new Float32Array(f.n * 4)
    for (let i = 0; i < seed.length; i++) seed[i] = r()
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    this.geo.setIndex([0, 1, 2, 0, 2, 3])
    this.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    this.u = {
      uLight: light, uTime: U.uTime, uBox: { value: this.box }, uMid: { value: new THREE.Vector3() }, uShift: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3(0, -1, 0) },
      uForm: { value: new THREE.Vector3(f.len, f.wide, f.wob) }, uColor: { value: C(f.color) }, uAlpha: { value: f.alpha },
    }
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aSeed; uniform vec3 uBox; uniform vec3 uMid; uniform vec3 uShift; uniform vec3 uWay; uniform vec3 uForm; uniform float uTime;
        varying vec2 vQ; varying float vA;
        void main() {
          vQ = position.xy;
          vec3 p = mod( aSeed.xyz * uBox + uShift - uMid, uBox ) - uBox * 0.5 + uMid;
          p.xz += uForm.z * vec2( sin( uTime * 1.5 + aSeed.w * 40.0 ), cos( uTime * 1.2 + aSeed.w * 63.0 ) );
          vec3 right = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), up = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] ), back = vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] );
          float big = 0.55 + aSeed.w * 0.9;
          vec3 along = uForm.x > 0.0 ? normalize( uWay ) * uForm.x * big : up * uForm.y * big;
          vec3 side = uForm.x > 0.0 ? normalize( cross( along, back ) ) * uForm.y : right * uForm.y * big;
          vec3 e = abs( p - uMid ) / ( uBox * 0.5 );
          vA = smoothstep( 1.0, 0.75, max( e.x, e.z ) ) * ( 0.55 + 0.45 * aSeed.w );
          gl_Position = projectionMatrix * viewMatrix * vec4( p + along * position.y + side * position.x, 1.0 );
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform vec3 uLight; uniform vec3 uForm; uniform float uAlpha; varying vec2 vQ; varying float vA;
        void main() {
          float a = uForm.x > 0.0 ? ( 1.0 - vQ.x * vQ.x ) * smoothstep( - 1.0, 0.7, vQ.y ) * smoothstep( 1.0, 0.9, vQ.y ) : smoothstep( 1.0, 0.45, length( vQ ) );
          gl_FragColor = vec4( uColor * uLight, a * vA * uAlpha );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
    this.mesh.visible = false
  }
  /** `much` is the share of it that is in the air. */
  update(dt: number, mid: THREE.Vector3, much: number, vx: number, vy: number, vz: number) {
    const s = this.u.uShift.value as THREE.Vector3
    const b = this.box
    // Kept small, so that it stays exact.
    s.set((s.x + vx * dt) % b.x, (s.y + vy * dt) % b.y, (s.z + vz * dt) % b.z)
    ;(this.u.uMid.value as THREE.Vector3).set(mid.x, mid.y + b.y * 0.5 - 2.5, mid.z)
    ;(this.u.uWay.value as THREE.Vector3).set(vx, vy, vz)
    this.geo.instanceCount = Math.ceil(this.n * clamp(much))
    this.mesh.visible = much > 0.01
  }
}

/** Where drops come down: rings on water, small bursts on the ground. */
function drops(light: THREE.IUniform) {
  const n = 520
  const geo = new THREE.InstancedBufferGeometry()
  const r = mulberry(3)
  const seed = new Float32Array(n * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = r()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3))
  geo.setIndex([0, 2, 1, 0, 3, 2])
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  const uniforms: Record<string, THREE.IUniform> = { uTime: U.uTime, uLight: light, uHeight: { value: null }, uAt: { value: new THREE.Vector2() }, uLevel: { value: 0 }, uMid: { value: new THREE.Vector2() } }
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 aSeed; uniform sampler2D uHeight; uniform vec2 uAt; uniform vec2 uMid; uniform float uLevel; uniform float uTime; varying vec2 vQ; varying vec2 vL;
      void main() {
        vQ = position.xz;
        float q = uTime * ( 1.8 + aSeed.w ) + aSeed.z * 17.0;
        float n = mod( floor( q ), 512.0 );
        vec2 h = fract( sin( vec2( dot( aSeed.xy + n * 0.137, vec2( 127.1, 311.7 ) ), dot( aSeed.yx + n * 0.173, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 );
        vec2 p = mod( h * 46.0 - uMid, 46.0 ) - 23.0 + uMid;
        float g = texture2D( uHeight, clamp( ( p - uAt + ${HALF.toFixed(1)} + 0.5 ) / ${N.toFixed(1)}, 0.003, 0.997 ) ).r;
        float wet = step( g, uLevel );
        vL = vec2( fract( q ), wet );
        gl_Position = projectionMatrix * viewMatrix * vec4( vec3( p.x, max( g, uLevel ) + 0.045, p.y ) + position * mix( 0.03, mix( 0.12, 0.2 + 0.2 * aSeed.w, wet ), sqrt( vL.x ) ), 1.0 );
      }`,
    fragmentShader: `
      uniform vec3 uLight; varying vec2 vQ; varying vec2 vL;
      void main() {
        float d = length( vQ );
        float a = smoothstep( 1.0, 0.9, d ) * smoothstep( 0.66, 0.86, d ) * ( 1.0 - vL.x ) * ( 1.0 - vL.x ) * mix( 0.36, 0.42, vL.y );
        if ( a < 0.01 ) discard;
        gl_FragColor = vec4( vec3( 0.86, 0.88, 1.0 ) * uLight, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.visible = false
  return { mesh, uniforms, geo, n }
}

/** One stroke of lightning, drawn anew every time. */
class Bolt {
  readonly mesh: THREE.Mesh
  private readonly geo = new THREE.BufferGeometry()
  t = 9
  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 6 * 160), 3).setUsage(THREE.DynamicDrawUsage))
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.3, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  strike(x: number, y: number, z: number, camera: THREE.Camera) {
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    let n = 0
    const put = (a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number) => {
      if (n + 6 > pos.count) return
      for (const [p, w] of [[a, -wa], [a, wa], [b, wb], [a, -wa], [b, wb], [b, -wb]] as [THREE.Vector3, number][]) pos.setXYZ(n++, p.x + right.x * w, p.y + right.y * w, p.z + right.z * w)
    }
    const run = (from: THREE.Vector3, to: THREE.Vector3, steps: number, wide: number, fork: number) => {
      let a = from.clone()
      for (let i = 1; i <= steps; i++) {
        const k = i / steps
        const b = from.clone().lerp(to, k)
        if (i < steps) b.add(new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).multiplyScalar((from.distanceTo(to) / steps) * 0.55))
        put(a, b, wide * (1 - (k - 1 / steps) * 0.45), wide * (1 - k * 0.45))
        if (random() < fork) run(b, b.clone().add(new THREE.Vector3(rnd(-6, 6), rnd(-8, -3), rnd(-6, 6))), 5, wide * 0.42, 0)
        a = b
      }
    }
    run(new THREE.Vector3(x + rnd(-6, 6), y + 36, z + rnd(-6, 6)), new THREE.Vector3(x, y, z), 17, 0.13, 0.3)
    this.geo.setDrawRange(0, n)
    pos.needsUpdate = true
    this.t = 0
  }
  update(dt: number) {
    this.t += dt
    const { t } = this
    this.mesh.visible = t < 0.34
    ;(this.mesh.material as THREE.MeshBasicMaterial).opacity = t < 0.07 ? 1 : t < 0.12 ? 0.25 : clamp(1 - (t - 0.12) / 0.22)
  }
}

export class Weather {
  readonly group = new THREE.Group()
  /** What it is like right now. It follows the rules, but nothing changes at a stroke. */
  readonly now: Sky = { ...CALM }
  /** A stroke of lightning: how far away it sounds, 0 to 1. */
  onThunder: (far: number) => void = () => {}
  private readonly light = { value: new THREE.Color(1, 1, 1) }
  private readonly rain = new Fall({ n: 3400, box: [54, 16, 54], len: 0.42, wide: 0.017, wob: 0, color: 0xc6cdf4, alpha: 0.5 }, this.light)
  private readonly snow = new Fall({ n: 5200, box: [54, 14, 54], len: 0, wide: 0.06, wob: 0.35, color: 0xffffff, alpha: 0.92 }, this.light)
  private readonly sand = new Fall({ n: 2600, box: [54, 8, 54], len: 0.8, wide: 0.019, wob: 0.2, color: 0xffd6a8, alpha: 0.55 }, this.light)
  private readonly petals = new Fall({ n: 680, box: [54, 13, 54], len: 0, wide: 0.055, wob: 1.1, color: 0xffb2ec, alpha: 0.9 }, this.light)
  private leafy = 0
  private readonly rings = drops(this.light)
  private readonly bolt = new Bolt()
  private next = 6
  private flash = 0
  private pulses: number[] = []
  private due = 0
  private breath = new Map<string, number>()

  constructor() {
    this.group.add(this.rain.mesh, this.snow.mesh, this.sand.mesh, this.petals.mesh, this.rings.mesh, this.bolt.mesh)
  }

  /** `at once` when one has just come from somewhere else. */
  update(dt: number, sky: Sky, land: LandId | null, w: World, st: Stage, scenery: Scenery, fx: Fx, indoors: boolean, sudden: boolean) {
    const q = this.now
    const k = sudden ? 1 : 1 - Math.exp(-dt * 0.55)
    q.dir += turn(q.dir, sky.dir) * k
    for (const n of ['wind', 'rain', 'snow', 'sand', 'storm', 'aurora', 'mist'] as const) q[n] += (sky[n] - q[n]) * k
    this.leafy += ((land === 'mist' ? 1 : 0) - this.leafy) * k
    const f = st.focus
    const [wx, wz] = [sin(q.dir), cos(q.dir)]
    const level = w.tide()
    // Plants, waves and sails all feel the same wind.
    U.uWind.value.set(wx, wz).multiplyScalar(0.3 + q.wind * 0.75)
    const water = scenery.water.uniforms
    ;(water.uBreeze.value as THREE.Vector3).set(wx, wz, clamp((q.wind - 0.35) * 0.75))
    this.light.value.copy(st.waterLight).multiplyScalar(1.05)
    const roof = indoors ? 0.4 : 1
    const gust = q.wind * (1 + 0.25 * sin(U.uTime.value * 0.9) + 0.12 * sin(U.uTime.value * 2.3))
    this.rain.update(dt, f, q.rain * roof, wx * gust * 4.6, -21, wz * gust * 4.6)
    this.snow.update(dt, f, q.snow * lerp(0.42, 1, q.storm) * roof, wx * gust * lerp(1.1, 8.5, q.storm), lerp(-1.5, -4.2, q.storm), wz * gust * lerp(1.1, 8.5, q.storm))
    this.sand.update(dt, f, q.sand * roof, wx * gust * 13, -0.7, wz * gust * 13)
    // Something always comes down in the violet woods, out of crowns that nobody has seen.
    this.petals.update(dt, f, this.leafy * lerp(1, 0.35, q.mist) * roof, wx * gust * 0.9, -0.62, wz * gust * 0.9)
    const r = this.rings
    r.mesh.visible = q.rain > 0.02
    r.geo.instanceCount = Math.ceil(r.n * clamp(q.rain))
    r.uniforms.uHeight.value = scenery.now.ground.heightTex
    ;(r.uniforms.uAt.value as THREE.Vector2).set(scenery.now.land.ox, scenery.now.land.oz)
    ;(r.uniforms.uMid.value as THREE.Vector2).set(f.x, f.z)
    r.uniforms.uLevel.value = level
    U.uAurora.value = q.aurora
    U.uMist.value = q.mist
    U.uWet.value = q.rain
    this.lightning(dt, st, fx, level, land)
    this.puffs(dt, w, land, f, st.radius, fx, wx, wz, st.dark)
    st.setAir(sudden ? 1 : 1 - Math.exp(-dt * 0.7), land, clamp(max(q.rain * 0.85, q.storm, q.sand * 0.5, this.leafy * max(0, q.mist - 0.4) * 0.6)), q.sand, clamp(max(q.storm * (land === 'snow' ? 1 : 0.35), q.sand, q.rain * 0.18, this.leafy * max(0, q.mist - 0.25) * 0.95)), this.flash)
  }

  private lightning(dt: number, st: Stage, fx: Fx, level: number, land: LandId | null) {
    const { now: q, bolt } = this
    const angry = q.storm > 0.4 && q.rain > 0.4
    if (angry || q.rain > 0.8) this.next -= dt
    if (this.next < 0) {
      this.next = angry ? rnd(4, 13) : rnd(16, 34)
      const close = angry && random() < 0.55
      if (close) {
        const a = random() * 6.283
        const d = rnd(9, 24)
        const [x, z] = [st.focus.x + sin(a) * d, st.focus.z + cos(a) * d]
        if (!land || st.focus.y < 0.5) {
          bolt.strike(x, level, z, st.camera)
          fx.fountain(x, z, 1.4)
          fx.flashes.push({ x, y: level + 2, z, c: 0xd4d6ff, k: 160, life: 0.3, t: 0 })
        }
      }
      this.pulses = close ? [0, 0.09, 0.16] : [0, 0.13]
      this.onThunder(close ? rnd(0, 0.25) : rnd(0.45, 1))
    }
    let flash = 0
    this.pulses = this.pulses.map((t) => t - dt).filter((t) => t > -0.4)
    for (const t of this.pulses) if (t <= 0) flash = max(flash, Math.exp(t * 11))
    this.flash = flash * (bolt.t < 0.5 ? 1 : 0.5)
    bolt.update(dt)
  }

  /** Clouds of sand and snow over the ground, breath in the cold, steam from the spring. */
  private puffs(dt: number, w: World, land: LandId | null, f: THREE.Vector3, R: number, fx: Fx, wx: number, wz: number, dark: number) {
    const q = this.now
    this.due += dt
    const beat = this.due > 0.05
    if (beat) this.due = 0
    const drift = max(q.sand, land === 'snow' ? q.storm : 0)
    if (beat && drift > 0.1) for (let i = 0; i < 3; i++) {
      if (random() > drift) continue
      const [x, z] = [f.x + rnd(-1, 1) * R * 0.8 - wx * 7, f.z + rnd(-1, 1) * R * 0.8 - wz * 7]
      const v = rnd(7, 11) * q.wind
      fx.add({ x, y: max(level(w, x, z), 0) + rnd(0.6, 2.4), z, vx: wx * v, vy: rnd(-0.1, 0.4), vz: wz * v, life: rnd(1.4, 2.4), size: rnd(3.4, 6.5), grow: 1.5, color: land === 'snow' ? C(0xf4f0ff) : C(0xf0b184), a: rnd(0.16, 0.3), rise: 0.3, shape: SHAPE.puff })
    }
    // Fog goes between the trees at the height of a person.
    if (beat && land === 'mist' && random() < q.mist * 0.75) {
      const [x, z] = [f.x + rnd(-1, 1) * R * 0.85, f.z + rnd(-1, 1) * R * 0.85]
      const y = level(w, x, z)
      if (w.terrain.over(x, z)) fx.add({ x, y: max(y, 0) + rnd(0.3, 1.5), z, vx: wx * rnd(0.3, 0.9), vy: rnd(-0.02, 0.06), vz: wz * rnd(0.3, 0.9), life: rnd(3.6, 6), size: rnd(3.5, 7), grow: 1.35, color: dark > 0.5 ? C(0x5d57c8) : C(0xb59bff), a: rnd(0.07, 0.15) * (0.4 + q.mist), rise: 0.5, shape: SHAPE.puff })
    }
    if (land !== 'snow') return
    for (const p of w.players) {
      if (p.dead || p.swim || hypot(p.x - f.x, p.z - f.z) > 18) continue
      const t = (this.breath.get(p.id) ?? rnd(0, 2)) - dt * (p.speed > 3 ? 2 : 1)
      this.breath.set(p.id, t > 0 ? t : rnd(2, 2.8))
      if (t > 0) continue
      const [s, c] = [sin(p.dir), cos(p.dir)]
      const y = p.y + (p.ride ? 2.4 : p.act.k === 'sit' ? 1 : 1.62)
      for (let i = 0; i < 4; i++) fx.add({ x: p.x + s * 0.24, y, z: p.z + c * 0.24, vx: s * rnd(0.5, 0.9) + wx * 0.2, vy: rnd(0.08, 0.3), vz: c * rnd(0.5, 0.9) + wz * 0.2, life: rnd(0.8, 1.4), size: rnd(0.1, 0.17), grow: 3.4, color: C(0xffffff), a: 0.34, rise: 0.15, drag: 1.2, shape: SHAPE.puff })
    }
    const l = w.terrain.land('snow')
    const [sx, sz] = [l.ox + SPRING.x, l.oz + SPRING.z]
    if (beat && random() < 0.6 && hypot(sx - f.x, sz - f.z) < R + 12) {
      const a = random() * 6.283
      const d = Math.sqrt(random()) * 8
      fx.add({ x: sx + sin(a) * d, y: 0.4, z: sz + cos(a) * d, vx: wx * rnd(0.2, 0.6), vy: rnd(0.35, 0.8), vz: wz * rnd(0.2, 0.6), life: rnd(2.6, 4.4), size: rnd(0.9, 1.7), grow: 2.4, color: C(0xffffff), a: rnd(0.12, 0.24), rise: 0.35, shape: SHAPE.puff })
    }
  }
}
const level = (w: World, x: number, z: number) => max(w.terrain.h(x, z), w.tide())
