// What a fight looks like: signs on the ground, strokes in the air, things in flight, stone and ice breaking out of the earth.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep } from '../sim/rng.ts'
import { ARTS } from '../sim/arts.ts'
import { girth, isPerson, type Body, type Cast, type Element, type Mark, type Ref, type Shot, type Zone } from '../sim/fight.ts'
import { SPECIES } from '../sim/data.ts'
import type { LandId } from '../sim/land.ts'
import type { Ev, World } from '../sim/world.ts'
import { boulder, stonePaint, stonePoints } from './flora.ts'
import { SHAPE, type Fx } from './fx.ts'
import { C, Geo, curve, mix, ramp, type V3 } from './geo.ts'
import { afloat, levelAt } from './level.ts'
import { glowTexture, lambert, stylize, U } from './style.ts'
import { arrowGeo, toolGeo } from './tools.ts'
import { firepot } from './wares.ts'

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
/** Two colours for each force: the body of it and its light. */
export const FORCE: Record<Element | 'none' | 'foe' | 'blood' | 'life' | 'wind' | 'gold', [number, number]> = {
  none: [0xffe9c0, 0xffffff], foe: [0xff3a24, 0xffb08a], fire: [0xff6a1c, 0xffe07a], frost: [0x3fb4ff, 0xe4fbff], storm: [0x8a6cff, 0xf0e8ff], soul: [0x4fdc9a, 0xe4ffe6], star: [0xffa92e, 0xfff4c8], moon: [0x8f8cff, 0xe2f6ff], sun: [0xffb02e, 0xfff6cc],
  blood: [0xd62a3a, 0xffc0b0], life: [0x8fd64a, 0xf2ffc8], wind: [0xbfe8e0, 0xffffff], gold: [0xffc24a, 0xfff6d0],
}
const tone = (el?: Element) => FORCE[el ?? 'none']

// ------------------------------------------------------------------ sheets that lie on the ground

type Shape = 'disc' | 'cone' | 'line'
/** A thin sheet that follows every rise of the ground. Carries where it is within the shape and how far from the edge. */
function sheetGeo(w: World, k: Shape, x: number, z: number, dir: number, r: number, wide: number, lift = 0.08): THREE.BufferGeometry {
  const pos: number[] = []
  const at: number[] = []
  const idx: number[] = []
  const put = (px: number, pz: number, u: number, edge: number, a: number, d: number) => {
    pos.push(px, Math.max(w.groundY(px, pz), w.tide()) + lift, pz)
    at.push(u, edge, a, d)
  }
  let [rows, cols] = [0, 0]
  if (k === 'line') {
    rows = Math.max(8, Math.ceil(r / 0.6))
    cols = Math.max(2, Math.ceil(wide / 0.6))
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const d = (i / rows) * r
      const o = (j / cols - 0.5) * wide
      put(x + Math.sin(dir) * d + Math.cos(dir) * o, z + Math.cos(dir) * d - Math.sin(dir) * o, i / rows, Math.min(d, r - d, wide / 2 - Math.abs(o)), o, d)
    }
  } else {
    const half = k === 'disc' ? Math.PI : wide
    rows = Math.max(5, Math.ceil(r / 0.65))
    cols = Math.max(10, Math.ceil((half * 2 * r) / 0.8), k === 'disc' ? 28 : 8)
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const a = (j / cols - 0.5) * 2 * half
      const d = (i / rows) * r
      put(x + Math.sin(dir + a) * d, z + Math.cos(dir + a) * d, i / rows, k === 'disc' ? r - d : Math.min(r - d, d * Math.sin(Math.min(1.57, half - Math.abs(a)))), a, d)
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const p = i * (cols + 1) + j
    idx.push(p, p + 1, p + cols + 1, p + 1, p + cols + 2, p + cols + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4))
  g.setIndex(idx)
  return g
}
const NOISE = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }`
/** How squarely the wall of something round faces the camera: its sides fade by this. */
const FACING = 'float facing( vec4 p ) { return abs( dot( normalize( ( modelViewMatrix * vec4( position.x, 0.0, position.z, 0.0 ) ).xyz ), normalize( p.xyz ) ) ); }'
/** How a sheet is painted. All get t (0 to 1 over its time), and the colours of its force. */
const PAINT = {
  // Fills up until the blow lands.
  sign: `float line = smoothstep( 0.0, 0.03, e ) * smoothstep( 0.17, 0.1, e );
    float glow = smoothstep( 0.0, 0.05, e ) * smoothstep( 0.9, 0.0, e );
    float past = step( u, uT ); float front = past * smoothstep( 0.22, 0.0, uT - u );
    float grain = 0.75 + 0.25 * step( 0.5, fract( ( vAt.w - uTime * 1.6 ) * 1.1 ) );
    a = 0.13 * grain + past * 0.17 + front * 0.3 + glow * 0.22 + line * 0.72; c = mix( uA * 0.8, uB, max( line * 0.8, front * 0.6 ) );`,
  // One ring running outwards.
  ring: `float q = ( vAt.w - uT * uR ); float band = smoothstep( -1.5, -0.05, q ) * smoothstep( 0.22, 0.0, q ); float core = smoothstep( -0.32, -0.06, q ) * smoothstep( 0.12, 0.0, q );
    a = band * 0.6 + core * 0.5; a *= smoothstep( 0.0, 0.3, e ) ; c = mix( uA, uB, core );`,
  // Broken ground: cracks that glow and cool.
  crack: `vec2 p = vAt.x * vec2( cos( vAt.z ), sin( vAt.z ) );
    float an = vAt.z * 1.75 + 0.5 * vnoise( p * 5.0 + uSeed ); float ray = abs( fract( an ) - 0.5 ) * 2.0; float w2 = mix( 0.2, 0.02, u ) + 0.06 * vnoise( p * 9.0 );
    float k = smoothstep( w2, w2 * 0.35, 1.0 - ray ) * step( u, 0.72 + 0.28 * vnoise( vec2( floor( an ), uSeed ) ) );
    float cell = smoothstep( 0.08, 0.0, abs( vnoise( p * 3.6 + uSeed ) - 0.5 ) ) * smoothstep( 1.0, 0.35, u );
    k = max( k, cell * 0.8 ); a = k * 0.85 + smoothstep( 0.6, 0.0, u ) * 0.2; c = mix( vec3( 0.12, 0.07, 0.1 ), uB, smoothstep( 0.4, 0.0, uT ) * k );`,
  strip: `float side = abs( vAt.z ) / uR; float j = vnoise( vec2( vAt.w * 1.7, uSeed ) ) - 0.5; float k = smoothstep( 0.32, 0.1, abs( vAt.z / uR + j * 0.5 ) );
    float n = vnoise( vec2( vAt.w * 2.4, vAt.z * 3.0 + uSeed ) ); k = max( k, smoothstep( 0.09, 0.0, abs( n - 0.5 ) ) * smoothstep( 1.0, 0.4, side ) * 0.8 );
    k *= step( vAt.w, uT * 40.0 ) * smoothstep( 0.0, 0.3, e ); a = k * 0.85; c = mix( vec3( 0.12, 0.07, 0.1 ), uB, smoothstep( 0.35, 0.0, uT ) * k );`,
  // Ground under frost.
  frost: `vec2 p = vAt.w * vec2( cos( vAt.z ), sin( vAt.z ) ); float n = vnoise( p * 1.6 + uSeed ); float v = smoothstep( 0.07, 0.0, abs( n - 0.5 ) ); float grow = smoothstep( uT * 9.0, uT * 9.0 - 0.3, u );
    float rag = smoothstep( 0.0, 0.5, e - 0.5 * vnoise( p * 3.0 ) ); a = ( 0.46 + 0.4 * v ) * rag * grow; c = mix( uA * 1.05, uB, 0.45 + 0.55 * v );`,
  // Fire on the ground.
  fire: `vec2 p = vAt.w * vec2( cos( vAt.z ), sin( vAt.z ) ); float n = vnoise( p * 2.0 + vec2( uTime * 0.7, -uTime * 1.3 ) ) * 0.65 + vnoise( p * 5.0 - uTime * 2.0 ) * 0.35;
    float rag = smoothstep( 0.0, 0.6, e - 0.5 * n ); float hot = smoothstep( 0.42, 0.72, n ); a = rag * ( 0.42 + 0.46 * hot ); c = mix( uA * vec3( 0.95, 0.72, 0.6 ), uB, hot );`,
  // Arms that turn: storms, souls, the foot of a whirlwind.
  swirl: `float arm = 0.5 + 0.5 * sin( vAt.z * 3.0 + vAt.w * 2.2 - uTime * 7.0 ); float n = vnoise( vec2( vAt.z * 3.0 - uTime * 2.0, vAt.w * 1.6 ) );
    float line = smoothstep( 0.0, 0.05, e ) * smoothstep( 0.2, 0.08, e ); a = smoothstep( 0.0, 0.7, e ) * ( 0.12 + 0.42 * arm * n ) + line * 0.55; c = mix( uA, uB, arm * n + line * 0.6 );`,
} as const
type Paint = keyof typeof PAINT
class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  t = 0
  readonly life: number
  readonly fade: number
  constructor(geo: THREE.BufferGeometry, paint: Paint, a: number, b: number, life: number, o: { r?: number; add?: boolean; fade?: number; order?: number } = {}) {
    this.life = life
    this.fade = o.fade ?? 0.25
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uFade: { value: 0 }, uA: { value: C(a) }, uB: { value: C(b) }, uR: { value: o.r ?? 1 }, uSeed: { value: Math.random() * 40 }, uTime: U.uTime },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
      vertexShader: 'attribute vec4 aAt; varying vec4 vAt; void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec4 vAt; uniform float uT; uniform float uFade; uniform float uR; uniform float uSeed; uniform float uTime; uniform vec3 uA; uniform vec3 uB; ${NOISE}
        void main() { float u = vAt.x; float e = vAt.y; float a = 0.0; vec3 c = uA; ${PAINT[paint]}
          a = clamp( a, 0.0, 1.0 ) * uFade; if ( a < 0.004 ) discard; gl_FragColor = vec4( c, a );
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = o.order ?? 3
  }
  /** False when it is over. */
  update(dt: number, t = this.t + dt): boolean {
    this.t = t
    const u = this.mesh.material.uniforms
    u.uT.value = clamp(t / this.life)
    u.uFade.value = Math.min(1, t * 12) * (1 - smoothstep(this.life - this.fade * 0.2, this.life + this.fade, t))
    return t < this.life + this.fade
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

// -------------------------------------------------------------------------- strokes in the air

const ARC = (() => {
  const n = 26
  const g = new THREE.BufferGeometry()
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= 3; j++) uv.push(i / n, j / 3)
    if (i < n) for (let j = 0; j < 3; j++) {
      const p = i * 4 + j
      idx.push(p, p + 4, p + 1, p + 1, p + 4, p + 5)
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((uv.length / 2) * 3), 3))
  g.setIndex(idx)
  return g
})()
interface ArcOptions { r: number; half: number; from?: number; side?: number; tilt?: number; roll?: number; life?: number; a: number; b: number; width?: number; follow?: Ref; y?: number; keep?: number }
/** The bright edge a blade leaves behind. */
class Arc {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  t = 0
  readonly life: number
  readonly follow?: Ref
  constructor(o: ArcOptions) {
    this.life = o.life ?? 0.24
    this.follow = o.follow
    this.mesh = new THREE.Mesh(ARC, new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uHalf: { value: o.half }, uR: { value: o.r }, uW: { value: o.width ?? 0.5 }, uSide: { value: o.side ?? 1 }, uA: { value: C(o.a) }, uB: { value: C(o.b) }, uKeep: { value: o.keep ?? 0.9 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uHalf; uniform float uR; uniform float uW; uniform float uSide; uniform float uT; varying vec2 vUv;
        void main() { vUv = uv; float a = ( uv.x * 2.0 - 1.0 ) * uHalf * uSide; float body = pow( sin( clamp( uv.x, 0.02, 0.98 ) * 3.14159 ), 0.55 ) * smoothstep( -0.02, 0.34, uT * 2.6 - uv.x );
          float r = uR * mix( 1.0 - uW * body, 1.0, uv.y ) * ( 0.94 + 0.1 * uT ); vec3 p = vec3( sin( a ) * r, ( 1.0 - uv.y ) * 0.1 * uR * 0.3, cos( a ) * r );
          gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `uniform float uT; uniform vec3 uA; uniform vec3 uB; uniform float uKeep; varying vec2 vUv;
        void main() { float head = uT * 2.6; float back = head - vUv.x; float on = smoothstep( 0.0, 0.05, back ) * smoothstep( uKeep, 0.0, back - max( 0.0, 0.25 - uT ) );
          float edge = smoothstep( 0.0, 0.9, vUv.y ); float core = smoothstep( 0.62, 0.97, vUv.y ); float tail = 1.0 - smoothstep( 0.45, 1.0, uT );
          float a = on * ( edge * 0.62 + core * 0.6 ) * tail; if ( a < 0.01 ) discard;
          gl_FragColor = vec4( mix( uA, uB, core * 0.9 + smoothstep( 0.3, 0.0, back ) * 0.3 ), min( 1.0, a ) );
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
    this.mesh.rotation.set(o.tilt ?? 0, 0, o.roll ?? 0, 'YXZ')
  }
  update(dt: number): boolean {
    this.t += dt
    this.mesh.material.uniforms.uT.value = this.t / this.life
    return this.t < this.life
  }
  dispose() {
    this.mesh.material.dispose()
  }
}

// ------------------------------------------------------------------ stone and ice out of the ground

/** What flies up from the ground, and what the stones in it look like, by land. */
const SOIL: Partial<Record<LandId, [number, THREE.Color]>> = { red: [0xf0a274, new THREE.Color(1.42, 0.8, 0.66)], snow: [0xf4f0ff, new THREE.Color(1.55, 1.52, 1.95)], port: [0xd8b098, new THREE.Color(1.15, 0.96, 0.9)], mist: [0x9c86dc, new THREE.Color(0.98, 0.84, 1.62)] }
/** Light in the ground where a root breaks through, and round a door of mist. */
const ROOTY: [number, number] = [0x7a4fd8, 0xd8b4ff]
const PLAIN = new THREE.Color(1, 1, 1)
interface Shard { c?: THREE.Color; x: number; y: number; z: number; q: THREE.Quaternion; s: THREE.Vector3; t: number; up: number; hold: number; vx?: number; vy?: number; vz?: number; spin?: THREE.Vector3; e?: THREE.Euler; floor?: number }
class Shards {
  readonly mesh: THREE.InstancedMesh
  private readonly list: Shard[] = []
  private readonly m = new THREE.Matrix4()
  private readonly p = new THREE.Vector3()
  private readonly v = new THREE.Vector3()
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    // Made at once, so that the shader does not change later on.
    this.mesh.setColorAt(0, PLAIN)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
  }
  add(s: Shard) {
    if (this.list.length >= this.mesh.instanceMatrix.count) this.list.shift()
    this.list.push(s)
  }
  update(dt: number) {
    let n = 0
    for (const s of this.list) {
      s.t += dt
      const end = s.up + s.hold
      if (s.t > end + 0.45) continue
      this.list[n] = s
      let k = 1
      if (s.vy === undefined) {
        // Shoots up, stands, sinks back.
        const u = clamp(s.t / s.up)
        k = s.t < 0 ? 0 : u < 1 ? 1 - (1 - u) ** 3 * 1.0 + Math.sin(u * Math.PI) * 0.18 : 1
        this.p.set(s.x, s.y - (1 - k) * s.s.y * 1.1 - smoothstep(end, end + 0.45, s.t) * s.s.y * 1.15, s.z)
        this.v.copy(s.s)
      } else {
        s.vy -= 13 * dt
        s.x += s.vx! * dt
        s.y += s.vy * dt
        s.z += s.vz! * dt
        if (s.y < s.floor!) {
          s.y = s.floor!
          s.vy *= -0.35
          s.vx! *= 0.55
          s.vz! *= 0.55
          s.spin!.multiplyScalar(0.4)
        }
        s.e!.x += s.spin!.x * dt
        s.e!.y += s.spin!.y * dt
        s.e!.z += s.spin!.z * dt
        s.q.setFromEuler(s.e!)
        this.p.set(s.x, s.y, s.z)
        this.v.copy(s.s).multiplyScalar(1 - smoothstep(end, end + 0.4, s.t))
      }
      this.mesh.setColorAt(n, s.c ?? PLAIN)
      this.mesh.setMatrixAt(n++, this.m.compose(this.p, s.q, this.v))
    }
    this.list.length = n
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true
  }
}

const slabShape = () => {
  const g = new Geo()
  // A broken plate of ground: thick at the foot, sharp above, unit height.
  const rng = mulberry(5)
  const pts: V3[] = []
  for (const [x, y, z] of [[-0.42, -0.2, -0.3], [0.42, -0.2, -0.3], [-0.4, -0.2, 0.3], [0.4, -0.2, 0.3], [-0.44, 0.35, -0.2], [0.44, 0.3, -0.18], [-0.36, 0.45, 0.2], [0.38, 0.4, 0.22], [-0.2, 0.86, -0.02], [0.14, 1, 0.05], [0.3, 0.74, -0.04], [-0.05, 0.9, 0.14]] as V3[]) pts.push([x + (rng() - 0.5) * 0.08, y, z + (rng() - 0.5) * 0.08])
  g.hull(pts, stonePaint(0x8a7a78, 0, 2))
  return g.build()
}
const spikeShape = () => {
  const g = new Geo()
  g.hull([[-0.2, -0.15, -0.16], [0.2, -0.15, -0.16], [0.24, -0.15, 0.06], [0, -0.15, 0.24], [-0.24, -0.15, 0.06], [-0.22, 0.32, -0.1], [0.2, 0.4, -0.12], [0.06, 0.3, 0.22], [0.02, 1, 0]], (_x, y, _z, nx, ny, nz) => ramp(mix(C(0x2f8fe0), C(0xc8f6ff), clamp(y * 1.1)), 0.5 + ny * 0.25 + nx * 0.18 + nz * 0.1))
  return g.build()
}
/** A root that comes out of the ground and bends over to the front. Unit height. */
const rootShape = () => {
  const g = new Geo()
  const arm = (pts: V3[], r0: number) => {
    const l = curve(pts, 9)
    g.loft(l.map((p, i) => ({ p, r: r0 * (1 - (i / 9) ** 1.4 * 0.92) })), 6, (_x, y, _z, nx, ny, nz) => ramp(mix(C(0x33203c), C(0x9a6078), clamp(y * 1.05)), 0.46 + ny * 0.26 + nx * 0.12 + nz * 0.08), { along: true, flat: true })
  }
  arm([[0, -0.3, -0.16], [0.02, 0.36, -0.2], [0.05, 0.82, 0.04], [0, 0.98, 0.5]], 0.17)
  arm([[0.03, 0.3, -0.18], [0.24, 0.5, -0.08], [0.32, 0.72, 0.18]], 0.075)
  arm([[-0.02, 0.5, -0.14], [-0.2, 0.7, -0.04], [-0.22, 0.86, 0.2]], 0.06)
  return g.build()
}
const chunkShape = () => {
  const g = new Geo()
  g.hull(stonePoints(mulberry(9), [0.5, 0.42, 0.46], 12), stonePaint(0x8d7c74, 0, 4))
  return g.build()
}

// ------------------------------------------------------------------------- everything together

interface View { obj: THREE.Object3D; seen: boolean; data?: unknown; free?: () => void }
type FxEv = Extract<Ev, { t: 'fx' }>

export class Bang {
  readonly group = new THREE.Group()
  private readonly w: World
  private readonly fx: Fx
  private sheets: Sheet[] = []
  private arcs: Arc[] = []
  private readonly marks = new Map<number, Sheet>()
  private readonly zones = new Map<number, View>()
  private readonly shots = new Map<number, View>()
  private readonly auras = new Map<string, View>()
  private readonly slabs: Shards
  private readonly spikes: Shards
  private readonly chunks: Shards
  private readonly thorns: Shards
  private readonly rain: { x: number; y: number; z: number; t: number; floor: number }[] = []
  private readonly arrows: THREE.InstancedMesh
  private clock = 0
  private beat = 0
  /** How hard the ground shakes at the focus. */
  shake = 0
  private focus = new THREE.Vector3()

  constructor(world: World, fx: Fx) {
    this.w = world
    this.fx = fx
    const stone = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.45, key: 'bang' })
    const ice = stylize(lambert({ side: THREE.DoubleSide, emissive: 0x1f74c8, emissiveIntensity: 0.45 }), { rim: 1.1, key: 'ice' })
    this.slabs = new Shards(slabShape(), stone, 110)
    this.chunks = new Shards(chunkShape(), stone, 120)
    this.spikes = new Shards(spikeShape(), ice, 110)
    this.thorns = new Shards(rootShape(), stone, 90)
    this.arrows = new THREE.InstancedMesh(arrowGeo(), stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.4, key: 'bang' }), 90)
    this.arrows.count = 0
    this.arrows.frustumCulled = false
    this.group.add(this.slabs.mesh, this.chunks.mesh, this.spikes.mesh, this.thorns.mesh, this.arrows)
  }

  // --------------------------------------------------------------------- small helpers

  /** Height of whatever carries one here. */
  private foot(x: number, z: number) {
    return levelAt(this.w, x, z)
  }
  private soil(x: number, z: number): [number, THREE.Color] {
    return SOIL[this.w.terrain.over(x, z)?.id ?? 'home'] ?? [0xcdb596, PLAIN]
  }
  /** Something that goes on for a while. `f` is called again and again, from 0 to 1. */
  private readonly spells: { t: number; time: number; f: (q: number) => void; end?: () => void }[] = []
  private during(time: number, f: (q: number) => void, end?: () => void) {
    this.spells.push({ t: 0, time, f, end })
  }
  private sheet(k: Shape, paint: Paint, x: number, z: number, dir: number, r: number, wide: number, c: [number, number], life: number, o: ConstructorParameters<typeof Sheet>[5] = {}) {
    // Water does not crack.
    if (paint === 'crack' && afloat(this.w, x, z)) [paint, c, life, o] = ['ring', [0xbfe6ff, 0xffffff], 0.8, { r, fade: 0.4 }]
    const s = new Sheet(sheetGeo(this.w, k, x, z, dir, r, wide), paint, c[0], c[1], life, o)
    this.sheets.push(s)
    this.group.add(s.mesh)
    return s
  }
  private arc(x: number, y: number, z: number, dir: number, o: ArcOptions) {
    const a = new Arc(o)
    a.mesh.position.set(x, y, z)
    a.mesh.rotation.y = dir
    this.arcs.push(a)
    this.group.add(a.mesh)
    return a
  }
  private motes(n: number, f: (i: number) => Parameters<Fx['add']>[0]) {
    for (let i = 0; i < n; i++) this.fx.add(f(i))
  }
  /** Shakes what is close to the one looking on, less the farther it is. */
  private quake(x: number, z: number, k: number) {
    this.shake = Math.max(this.shake, k * clamp(1.25 - Math.hypot(x - this.focus.x, z - this.focus.z) / 18))
  }
  private debris(x: number, z: number, n: number, force: number, size = 0.24) {
    if (afloat(this.w, x, z)) return this.fx.fountain(x, z, force * 0.34)
    const y = this.foot(x, z)
    const c = this.soil(x, z)[1]
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const v = rnd(0.35, 1) * force
      const s = size * rnd(0.5, 1.3)
      this.chunks.add({ c, x: x + Math.sin(a) * 0.4, y: y + 0.2, z: z + Math.cos(a) * 0.4, q: new THREE.Quaternion(), s: new THREE.Vector3(s, s, s), t: 0, up: 0.1, hold: rnd(0.6, 1.1), vx: Math.sin(a) * v, vy: rnd(3, 6.5), vz: Math.cos(a) * v, spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), e: new THREE.Euler(), floor: y + s * 0.3 })
    }
  }
  private slab(x: number, z: number, dir: number, h: number, wide: number, lean: number, wait = 0, hold = 0.7) {
    if (afloat(this.w, x, z)) return
    this.slabs.add({ c: this.soil(x, z)[1], x, y: this.foot(x, z), z, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, dir, rnd(-0.25, 0.25), 'YXZ')), s: new THREE.Vector3(wide, h, wide * rnd(0.7, 1)), t: -wait, up: 0.13, hold: hold * rnd(0.8, 1.2) })
  }
  private root(x: number, z: number, dir: number, h: number, lean: number, wait = 0, hold = 0.8) {
    if (afloat(this.w, x, z)) return
    const wide = h * rnd(0.85, 1.15)
    this.thorns.add({ x, y: this.foot(x, z), z, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, dir, rnd(-0.22, 0.22), 'YXZ')), s: new THREE.Vector3(wide, h, wide), t: -wait, up: 0.17, hold })
  }
  private flash(x: number, y: number, z: number, color: number, k = 30, life = 0.2) {
    this.fx.flashes.push({ x, y, z, c: color, k, life, t: 0 })
    this.fx.add({ x, y, z, life: life * 0.8, size: 0.6, grow: 5, color: C(color), a: 0.7, shape: SHAPE.puff, add: true, lit: true })
  }

  // ----------------------------------------------------------------------- things that happen

  /** A blow that landed: sparks of its own kind. */
  hurt(x: number, y: number, z: number, kind: string, big: boolean, from?: { x: number; z: number }) {
    const [a, b] = kind === 'bleed' ? FORCE.blood : kind in FORCE ? FORCE[kind as Element] : FORCE.none
    const dir = from ? Math.atan2(x - from.x, z - from.z) : Math.random() * 6.283
    if (kind === 'bleed') {
      this.motes(4, () => ({ x, y, z, vx: rnd(-1, 1), vy: rnd(0.5, 2), vz: rnd(-1, 1), life: 0.5, size: rnd(0.07, 0.13), color: C(0xc01f30), shape: SHAPE.drop, grav: 9 }))
      return
    }
    this.fx.add({ x, y, z, life: big ? 0.2 : 0.15, size: big ? 1.5 : 0.8, grow: 1.7, rot: rnd(0, 1.6), color: C(b), a: 1, shape: SHAPE.star, add: true, lit: true })
    this.fx.add({ x, y, z, life: 0.14, size: big ? 1 : 0.6, grow: 2.2, color: C(a), a: 0.75, shape: SHAPE.puff, add: true, lit: true })
    this.motes(big ? 12 : 6, () => {
      const q = dir + rnd(-0.9, 0.9)
      const v = rnd(2.5, big ? 8 : 5)
      return { x, y, z, vx: Math.sin(q) * v, vy: rnd(-1, 3), vz: Math.cos(q) * v, life: rnd(0.16, 0.34), size: rnd(0.1, big ? 0.24 : 0.17), grow: 0.2, color: C(Math.random() < 0.5 ? a : b), shape: SHAPE.dot, drag: 4, lit: true, add: true }
    })
    if (kind === 'hit' || kind === 'big') this.motes(big ? 5 : 2, () => ({ x, y, z, vx: Math.sin(dir) * rnd(1, 3) + rnd(-1, 1), vy: rnd(0.5, 2.5), vz: Math.cos(dir) * rnd(1, 3) + rnd(-1, 1), life: 0.55, size: rnd(0.06, 0.12), color: C(0xb32334), shape: SHAPE.drop, grav: 10 }))
  }
  block(x: number, y: number, z: number, dir: number) {
    const [px, pz] = [x + Math.sin(dir) * 0.6, z + Math.cos(dir) * 0.6]
    this.fx.add({ x: px, y, z: pz, life: 0.24, size: 1.7, grow: 1.5, color: C(0xffe9a8), shape: SHAPE.star, add: true, lit: true })
    this.fx.add({ x: px, y, z: pz, life: 0.3, size: 0.8, grow: 3, color: C(0xffd070), a: 0.8, shape: SHAPE.ring, lit: true })
    this.motes(9, () => ({ x: px, y, z: pz, vx: Math.sin(dir) * 3 + rnd(-3, 3), vy: rnd(0, 4), vz: Math.cos(dir) * 3 + rnd(-3, 3), life: 0.35, size: 0.12, grow: 0.3, color: C(0xffe08a), shape: SHAPE.dot, add: true, lit: true, grav: 8 }))
  }

  /** One-off sights, by name. */
  play(e: FxEv) {
    const { x, z } = e
    const who = e.who === undefined ? undefined : this.w.body(e.who)
    const g = this.foot(x, z)
    const dir = e.dir ?? who?.dir ?? 0
    const r = e.r ?? 1
    const n = e.n ?? 0
    const c = tone(e.el)
    const mid = g + (who ? (isPerson(who) ? 1.05 : SPECIES[who.sp].tall * 0.55) : 1)
    const dust = C(this.soil(x, z)[0])
    switch (e.k) {
      case 'slash': {
        const beast = n >= 7
        const heavy = n === 2
        const fist = n === 4 || n === 5
        const side = n % 2 ? -1 : 1
        const col = e.el ? c : n === 6 ? FORCE.fire : beast ? FORCE.blood : fist ? FORCE.wind : FORCE.none
        this.arc(x, mid + (beast ? 0.1 : 0.12), z, dir, { r, half: e.time ?? 1, side, roll: side * (heavy ? 0.1 : fist ? 0.5 : 0.24), tilt: heavy ? 0.12 : 0.06, life: heavy ? 0.3 : 0.23, a: col[0], b: col[1], width: beast ? 0.34 : heavy ? 0.62 : fist ? 0.3 : 0.44, y: mid })
        if (beast) for (const k of [0.82, 0.66]) this.arc(x, mid - 0.16 * k, z, dir, { r: r * k, half: (e.time ?? 1) * 0.9, side, roll: side * 0.24, life: 0.22, a: col[0], b: col[1], width: 0.16 })
        if (heavy) this.fx.dust(x + Math.sin(dir) * 1.6, z + Math.cos(dir) * 1.6, 5, dust, 0.5, 2.4)
        if (n === 6) this.motes(14, () => { const a = dir + rnd(-1, 1); return { x: x + Math.sin(a) * rnd(1, r), y: mid + rnd(-0.3, 0.3), z: z + Math.cos(a) * rnd(1, r), vy: rnd(0.5, 1.8), life: rnd(0.25, 0.5), size: rnd(0.3, 0.6), grow: 0.3, color: C(Math.random() < 0.4 ? 0xffd257 : 0xff7a2a), shape: SHAPE.flame, add: true, lit: true } })
        return
      }
      case 'whirl': {
        const last = n === 9
        const axe = n >= 10
        const col = axe ? FORCE.none : FORCE.blood
        for (const k of last ? [0, 1] : [0]) this.arc(x, mid + (n % 3) * 0.16 - 0.12 + k * 0.2, z, n * 2.4 + k * 3.14, { r: r * (last ? 1 : 0.96), half: axe || last ? 3.0 : 2.2, side: n % 2 && !axe ? -1 : 1, roll: rnd(-0.16, 0.16), tilt: rnd(-0.1, 0.1), life: last ? 0.36 : axe ? 0.34 : 0.26, a: col[0], b: col[1], width: last ? 0.6 : 0.36, keep: 1.4, follow: e.who })
        if (last) {
          this.motes(26, (i) => { const a = (i / 26) * 6.283; return { x, y: mid, z, vx: Math.sin(a) * 7, vy: rnd(-0.5, 2), vz: Math.cos(a) * 7, life: rnd(0.4, 0.8), size: rnd(0.16, 0.28), rot: rnd(0, 6), spin: rnd(-8, 8), color: C(Math.random() < 0.5 ? 0xe2485a : 0xffb0a8), shape: SHAPE.petal, drag: 3.2 } })
          this.quake(x, z, 0.4)
        } else if (axe || n % 2) this.fx.dust(x + rnd(-1, 1), z + rnd(-1, 1), 3, dust, 0.45, 2.2)
        return
      }
      case 'thrust': {
        const y = mid - 0.16
        const [ex, ez] = [x + Math.sin(dir) * r, z + Math.cos(dir) * r]
        this.lance(x + Math.sin(dir) * 0.8, y, z + Math.cos(dir) * 0.8, ex, y, ez, 0.42, c[0], c[1], 0.2)
        this.motes(8, (i) => ({ x: lerp(x, ex, (i + 2) / 10), y, z: lerp(z, ez, (i + 2) / 10), vx: Math.sin(dir) * 5, vz: Math.cos(dir) * 5, life: 0.2, size: 0.34, grow: 0.3, color: C(0xffffff), a: 0.6, shape: SHAPE.dot, add: true, lit: true }))
        return
      }
      case 'cutline': {
        const y = mid + 0.1
        const [ex, ez] = [x + Math.sin(dir) * r, z + Math.cos(dir) * r]
        this.lance(x, y, z, ex, y, ez, 0.34, FORCE.blood[0], 0xffffff, 0.34)
        for (let i = 0; i < 3; i++) this.arc(lerp(x, ex, (i + 1) / 4), y, lerp(z, ez, (i + 1) / 4), dir + rnd(-1, 1), { r: 1.3, half: 1.5, side: i % 2 ? 1 : -1, roll: rnd(-0.9, 0.9), life: 0.3, a: FORCE.blood[0], b: 0xffffff, width: 0.3 })
        return
      }
      case 'dash': {
        const time = e.time ?? 0.3
        const m = Math.round(time * 30)
        for (let i = 0; i < m; i++) this.motes(1, () => ({ x: x + rnd(-0.4, 0.4), y: g + rnd(0.15, n === 2 ? 1.2 : 1.6), z: z + rnd(-0.4, 0.4), vx: Math.sin(dir) * rnd(4, 11), vz: Math.cos(dir) * rnd(4, 11), life: rnd(0.16, 0.36), size: rnd(0.4, 0.9), rot: 0, color: C(0xffffff), a: 0.3, shape: SHAPE.puff, drag: 3, lit: true, add: true }))
        this.fx.dust(x, z, n === 2 ? 12 : 6, dust, 0.6, 2.2)
        this.trail(e.who, time, n === 1 ? FORCE.wind : n === 2 ? FORCE.foe : FORCE.none)
        return
      }
      case 'blink': {
        this.fx.add({ x, y: mid, z, life: 0.25, size: 1.6, grow: 0.3, color: C(0x6d5aa8), a: 0.8, shape: SHAPE.puff })
        this.motes(10, () => ({ x: x + rnd(-0.3, 0.3), y: mid + rnd(-0.7, 0.6), z: z + rnd(-0.3, 0.3), vx: Math.sin(dir) * rnd(2, 7), vz: Math.cos(dir) * rnd(2, 7), life: 0.4, size: rnd(0.3, 0.5), color: C(0x7a68b8), a: 0.5, shape: SHAPE.puff, drag: 3 }))
        this.trail(e.who, e.time ?? 0.2, [0x7a68d8, 0xe8e0ff])
        return
      }
      case 'leap': {
        this.fx.dust(x, z, 9, dust, 0.55, 2)
        this.trail(e.who, e.time ?? 0.4, n === 1 ? FORCE.wind : n === 2 ? FORCE.foe : FORCE.none)
        if (n === 1) this.motes(16, () => ({ x: x + rnd(-0.7, 0.7), y: g + rnd(0, 0.8), z: z + rnd(-0.7, 0.7), vy: rnd(1.5, 4), life: 0.5, size: rnd(0.3, 0.6), color: C(0xe6fbff), a: 0.4, shape: SHAPE.puff, drag: 2, lit: true }))
        return
      }
      case 'slam': {
        const big = r > 2.8
        this.sheet('disc', 'crack', x, z, 0, r * 0.95, 0, FORCE[n === 3 ? 'none' : 'star'], big ? 1.7 : 1.2, { fade: 0.6 })
        this.sheet('disc', 'ring', x, z, 0, r * 1.35, 0, FORCE.none, 0.3, { r: r * 1.35, fade: 0.12, order: 4 })
        const m = big ? 10 : 7
        for (let i = 0; i < m; i++) {
          const a = (i / m) * 6.283 + rnd(-0.2, 0.2)
          const d = r * rnd(0.45, 0.72)
          this.slab(x + Math.sin(a) * d, z + Math.cos(a) * d, a, rnd(0.45, 0.8) * (big ? 1.3 : 1), rnd(0.5, 0.9), 0.62, 0, 0.45)
        }
        this.debris(x, z, big ? 12 : 7, r * 1.6)
        this.fx.dust(x, z, big ? 22 : 12, dust, big ? 1.1 : 0.8, r * 1.5)
        this.quake(x, z, big ? 0.95 : 0.7)
        if (n > 0) this.arc(x, g + 1.4, z, dir, { r: r * 1.05, half: 1.1, side: 1, tilt: 0, roll: 1.45, life: 0.28, a: FORCE.none[0], b: 0xffffff, width: 0.5 })
        return
      }
      case 'crash': {
        const big = r > 3
        this.flash(x, g + 1, z, c[0], big ? 60 : 24, big ? 0.4 : 0.22)
        this.sheet('disc', 'crack', x, z, 0, r, 0, c, big ? 2.4 : 1.2, { fade: 0.7 })
        this.sheet('disc', 'ring', x, z, 0, r * 1.5, 0, c, 0.36, { r: r * 1.5, fade: 0.15, add: !!e.el, order: 4 })
        for (let i = 0; i < (big ? 14 : 6); i++) {
          const a = (i / (big ? 14 : 6)) * 6.283 + rnd(-0.2, 0.2)
          this.slab(x + Math.sin(a) * r * 0.6, z + Math.cos(a) * r * 0.6, a, rnd(0.6, 1.1) * (big ? 1.5 : 0.9), rnd(0.6, 1), 0.7, 0, 0.6)
        }
        this.debris(x, z, big ? 20 : 8, r * 1.8, big ? 0.34 : 0.24)
        this.fx.dust(x, z, big ? 26 : 12, dust, big ? 1.4 : 0.9, r * 1.5)
        if (e.el) {
          this.pillar(x, z, r * 0.42, big ? 9 : 5, c, 0.5)
          this.motes(big ? 40 : 14, () => { const a = Math.random() * 6.283; const v = rnd(2, 9); return { x, y: g + 0.4, z, vx: Math.sin(a) * v, vy: rnd(2, 9), vz: Math.cos(a) * v, life: rnd(0.5, 1.1), size: rnd(0.12, 0.34), grow: 0.2, color: C(Math.random() < 0.5 ? c[0] : c[1]), shape: SHAPE.star, add: true, lit: true, grav: 9, drag: 1 } })
        }
        this.quake(x, z, big ? 1.25 : 0.6)
        return
      }
      case 'nova': {
        this.flash(x, mid, z, c[0], 34, 0.26)
        this.sheet('disc', 'ring', x, z, 0, r * 1.1, 0, c, 0.34, { r: r * 1.1, fade: 0.2, order: 4 })
        this.sheet('disc', 'ring', x, z, 0, r * 0.8, 0, [c[1], 0xffffff], 0.28, { r: r * 0.8, fade: 0.15, add: true, order: 4 })
        this.dome(x, mid - 0.4, z, r, c)
        const m = 30
        this.motes(m, (i) => { const a = (i / m) * 6.283; return { x: x + Math.sin(a) * 0.5, y: g + rnd(0.2, 1.4), z: z + Math.cos(a) * 0.5, vx: Math.sin(a) * r * 3.2, vz: Math.cos(a) * r * 3.2, vy: rnd(0, 1.4), life: rnd(0.3, 0.55), size: e.el === 'fire' ? rnd(0.5, 0.9) : rnd(0.16, 0.34), grow: 0.4, color: C(i % 2 ? c[0] : c[1]), a: 0.9, shape: e.el === 'fire' ? SHAPE.flame : e.el === 'frost' ? SHAPE.star : SHAPE.dot, add: true, lit: true, drag: 3.4 } })
        this.quake(x, z, 0.5)
        return
      }
      case 'spikes': {
        for (let i = 0; i < 34; i++) {
          const a = i * 2.39996
          const d = Math.sqrt((i + 0.5) / 34) * r * 0.95
          const [px, pz] = [x + Math.sin(a) * d, z + Math.cos(a) * d]
          const h = lerp(1.9, 0.7, d / r) * rnd(0.75, 1.2)
          this.spikes.add({ x: px, y: this.foot(px, pz), z: pz, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42 * (d / r), a, 0, 'YXZ')), s: new THREE.Vector3(h * 0.75, h, h * 0.75), t: -d * 0.045, up: 0.12, hold: rnd(0.9, 1.4) })
        }
        this.flash(x, g + 1, z, 0x6a7cff, 26, 0.3)
        this.sheet('disc', 'ring', x, z, 0, r * 1.2, 0, FORCE.frost, 0.3, { r: r * 1.2, fade: 0.2, order: 4 })
        this.motes(26, () => { const a = Math.random() * 6.283; const d = Math.random() * r; return { x: x + Math.sin(a) * d, y: g + rnd(0.1, 1), z: z + Math.cos(a) * d, vy: rnd(0.5, 3), vx: rnd(-1, 1), vz: rnd(-1, 1), life: rnd(0.5, 1), size: rnd(0.14, 0.3), rot: rnd(0, 2), color: C(0xdff8ff), shape: SHAPE.star, add: true, lit: true, grav: 3 } })
        this.quake(x, z, 0.6)
        return
      }
      case 'roar': {
        for (const [k, life] of [[1, 0.5], [0.7, 0.42], [0.42, 0.34]]) this.sheet('disc', 'ring', x, z, 0, r * k, 0, [0xffd9b0, 0xffffff], life, { r: r * k, fade: 0.2, order: 4 })
        this.motes(3, (i) => ({ x: x + Math.sin(dir) * 0.8, y: mid + 0.7, z: z + Math.cos(dir) * 0.8, life: 0.4 + i * 0.1, size: 0.7, grow: 7 + i * 3, color: C(0xffe6c8), a: 0.4, shape: SHAPE.ring, lit: true }))
        this.fx.dust(x, z, 14, dust, 0.8, r)
        this.quake(x, z, 0.75)
        return
      }
      case 'shout': {
        this.sheet('disc', 'ring', x, z, 0, r, 0, FORCE.blood, 0.35, { r, fade: 0.2, order: 4 })
        this.motes(18, (i) => { const a = (i / 18) * 6.283; return { x: x + Math.sin(a) * 0.7, y: g + 0.1, z: z + Math.cos(a) * 0.7, vy: rnd(2, 4.5), life: rnd(0.3, 0.6), size: rnd(0.3, 0.55), grow: 0.2, color: C(i % 2 ? 0xff4a3a : 0xffb04a), a: 0.85, shape: SHAPE.flame, add: true, lit: true, drag: 1.6 } })
        return
      }
      case 'mend': {
        this.sheet('disc', 'ring', x, z, 0, 1.8, 0, FORCE.life, 0.5, { r: 1.8, fade: 0.2, order: 4 })
        this.motes(14, () => ({ x: x + rnd(-0.7, 0.7), y: g + rnd(0, 0.6), z: z + rnd(-0.7, 0.7), vy: rnd(0.8, 2), life: rnd(0.7, 1.3), size: rnd(0.14, 0.26), rot: rnd(0, 6), spin: rnd(-2, 2), color: C(Math.random() < 0.5 ? 0xa8e05a : 0xf4ffc0), shape: Math.random() < 0.5 ? SHAPE.leaf : SHAPE.star, lit: true, rise: 0.2 }))
        return
      }
      case 'brace': {
        this.dome(x, mid - 0.2, z, 1.3, FORCE.gold)
        this.sheet('disc', 'ring', x, z, 0, 2, 0, FORCE.gold, 0.3, { r: 2, fade: 0.2, order: 4 })
        this.motes(12, (i) => { const a = (i / 12) * 6.283; return { x: x + Math.sin(a) * 1.5, y: mid + rnd(-0.6, 0.6), z: z + Math.cos(a) * 1.5, vx: -Math.sin(a) * 4, vz: -Math.cos(a) * 4, life: 0.3, size: 0.2, color: C(0xffe08a), shape: SHAPE.dot, add: true, lit: true } })
        return
      }
      case 'vanish': {
        this.motes(20, () => ({ x: x + rnd(-0.5, 0.5), y: g + rnd(0, 1.7), z: z + rnd(-0.5, 0.5), vx: rnd(-1, 1), vy: rnd(0.1, 1.2), vz: rnd(-1, 1), life: rnd(0.6, 1.2), size: rnd(0.16, 0.3), rot: rnd(0, 6), spin: rnd(-4, 4), color: C(Math.random() < 0.5 ? 0x9ab84a : 0x5f8240), shape: SHAPE.leaf, drag: 1.4 }))
        this.motes(6, () => ({ x: x + rnd(-0.4, 0.4), y: g + rnd(0.2, 1.4), z: z + rnd(-0.4, 0.4), life: 0.7, size: 0.8, grow: 1.8, color: C(0xc8d8b0), a: 0.4, shape: SHAPE.puff }))
        return
      }
      case 'gust': {
        this.sheet('disc', 'ring', x, z, 0, 2.2, 0, FORCE.wind, 0.3, { r: 2.2, fade: 0.2, order: 4 })
        this.arc(x, g + 0.5, z, 0, { r: 1, half: 3, life: 0.4, a: FORCE.wind[0], b: 0xffffff, width: 0.2, keep: 1.3, follow: e.who })
        this.arc(x, g + 1.1, z, 2, { r: 0.8, half: 3, side: -1, life: 0.45, a: FORCE.wind[0], b: 0xffffff, width: 0.2, keep: 1.3, follow: e.who })
        return
      }
      case 'loose': {
        const y = g + 1.3
        const [px, pz] = [x + Math.sin(dir) * 0.7, z + Math.cos(dir) * 0.7]
        this.fx.add({ x: px, y, z: pz, life: 0.16, size: e.el ? 0.9 : 0.5, grow: 1.8, color: C(c[1]), a: 0.8, shape: SHAPE.star, add: true, lit: true })
        return
      }
      case 'loft': {
        const [tx, tz] = [e.tx!, e.tz!]
        this.motes(6, () => ({ x: x + rnd(-0.2, 0.2), y: g + 1.8, z: z + rnd(-0.2, 0.2), vx: (tx - x) * 0.6 + rnd(-0.5, 0.5), vy: rnd(18, 23), vz: (tz - z) * 0.6 + rnd(-0.5, 0.5), life: 0.5, size: 0.5, color: C(0xfff0c8), a: 0.7, shape: SHAPE.star, add: true, lit: true, grav: 12 }))
        return
      }
      case 'hop':
      case 'land': return this.fx.dust(x, z, 9, dust, 0.55, 2)
      case 'kick': return void this.arc(x, g + 0.75, z, dir, { r: 1.9, half: 0.7, roll: 0.5, life: 0.2, a: FORCE.wind[0], b: 0xffffff, width: 0.36 })
      case 'bolt': return this.bolt(x, z, r)
      case 'arc': {
        const y = g + 1
        this.zap(x, y, z, e.tx!, this.foot(e.tx!, e.tz!) + 1, e.tz!, 0.4, 1)
        return
      }
      case 'burst': {
        const y = e.y ?? g + 1
        this.flash(x, y, z, c[0], 26, 0.2)
        this.sheet('disc', 'ring', x, z, 0, r * 1.15, 0, c, 0.24, { r: r * 1.15, fade: 0.15, order: 4 })
        this.fx.add({ x, y, z, life: 0.26, size: 1.1, grow: 2.6, color: C(c[1]), a: 0.95, shape: SHAPE.star, add: true, lit: true, rot: rnd(0, 1) })
        this.motes(18, () => { const a = Math.random() * 6.283; const v = rnd(1.5, 5.5); return { x, y, z, vx: Math.sin(a) * v, vy: rnd(-1, 4), vz: Math.cos(a) * v, life: rnd(0.3, 0.6), size: e.el === 'fire' ? rnd(0.35, 0.75) : rnd(0.14, 0.3), grow: 0.3, color: C(Math.random() < 0.5 ? c[0] : c[1]), shape: e.el === 'fire' ? SHAPE.flame : e.el === 'frost' || e.el === 'star' ? SHAPE.star : SHAPE.dot, add: true, lit: true, drag: 2.6, grav: e.el === 'fire' ? -1.5 : 4 } })
        if (e.el === 'frost') for (let i = 0; i < 6; i++) { const a = i * 1.047; this.spikes.add({ x: x + Math.sin(a) * 0.7, y: g, z: z + Math.cos(a) * 0.7, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, a, 0, 'YXZ')), s: new THREE.Vector3(0.45, 0.7, 0.45), t: 0, up: 0.08, hold: 0.35 }) }
        return
      }
      case 'stick': {
        if (n) return
        // An arrow that found nobody stays where it fell.
        this.fx.dust(x, z, 3, dust, 0.3, 0.8)
        this.rain.push({ x, y: Math.max(g + 0.12, (e.y ?? g) - 0.6), z, t: 1, floor: dir })
        return
      }
      case 'snare': {
        // They come up in a ring and close over whoever stands in it.
        this.sheet('disc', 'crack', x, z, 0, r, 0, ROOTY, 1.9, { fade: 0.7 })
        for (let i = 0; i < 17; i++) {
          const a = (i / 17) * 6.283 + rnd(-0.16, 0.16)
          const d = r * (i % 2 ? rnd(0.86, 0.98) : rnd(0.5, 0.64))
          this.root(x + Math.sin(a) * d, z + Math.cos(a) * d, a + Math.PI + rnd(-0.4, 0.4), i % 2 ? rnd(1.2, 1.8) : rnd(0.8, 1.2), rnd(0, 0.24), i % 2 ? 0 : 0.08, (e.time ?? 1.7) - 0.25)
        }
        this.debris(x, z, 9, 3)
        this.fx.dust(x, z, 16, dust, 0.9, r)
        this.quake(x, z, 0.55)
        return
      }
      case 'roots': {
        this.fx.dust(x, z, 10, dust, 0.8, 1.6)
        this.debris(x, z, 5, 2.6)
        return
      }
      case 'wakes': {
        this.sheet('disc', 'crack', x, z, 0, r * 1.2, 0, [0xff7a3a, 0xffc890], 1.5, { fade: 0.6 })
        this.debris(x, z, 11, 3.6)
        this.fx.dust(x, z, 18, dust, 1.05, 2.6)
        this.fx.leaves(x, g + 1.6, z, 16, C(0xe2502c), 0.7)
        this.flash(x, g + 0.8, z, 0xff8a3a, 20, 0.3)
        this.quake(x, z, 0.6)
        return
      }
      case 'settle': {
        this.fx.dust(x, z, 9, dust, 0.7, 1.4)
        this.fx.leaves(x, g + 1.5, z, 5, C(0xe2502c), 0.6)
        return
      }
      case 'bless': {
        // Light leaves the antlers and goes over to whoever has waited.
        const [sx, sz] = [e.tx ?? x, e.tz ?? z]
        const sy = this.foot(sx, sz) + 3.2
        this.pillar(x, z, 1.15, 10, FORCE.sun, 3.4)
        this.sheet('disc', 'ring', x, z, 0, 3.4, 0, FORCE.sun, 1.1, { r: 3.4, fade: 0.5, add: true, order: 4 })
        this.during(3.2, (q) => {
          this.motes(q < 0.75 ? 3 : 0, () => {
            const u = Math.random()
            const life = rnd(0.7, 1.2)
            return { x: lerp(sx, x, u) + rnd(-0.3, 0.3), y: lerp(sy, g + 1.2, u) + Math.sin(u * 3.14) * 1.1 + rnd(-0.3, 0.3), z: lerp(sz, z, u) + rnd(-0.3, 0.3), vx: (x - sx) * 0.25, vy: rnd(-0.4, 0.2), vz: (z - sz) * 0.25, life, size: rnd(0.12, 0.3), rot: rnd(0, 3), spin: rnd(-2, 2), color: C(Math.random() < 0.5 ? 0xffc24a : 0xfff4c8), shape: Math.random() < 0.4 ? SHAPE.star : SHAPE.dot, add: true, lit: true, drag: 0.6 }
          })
          this.motes(2, () => { const a = Math.random() * 6.283; return { x: x + Math.sin(a) * rnd(0.5, 1.2), y: g + rnd(0, 0.5), z: z + Math.cos(a) * rnd(0.5, 1.2), vx: Math.cos(a) * 0.7, vy: rnd(1, 2.4), vz: -Math.sin(a) * 0.7, life: rnd(0.8, 1.5), size: rnd(0.1, 0.24), color: C(Math.random() < 0.5 ? 0xffd070 : 0xffffff), shape: SHAPE.dot, add: true, lit: true, rise: 0.2 } })
          if (Math.random() < 0.5) this.fx.flashes.push({ x, y: g + 1.8, z, c: 0xffc060, k: 26 * (1 - q * 0.6), life: 0.16, t: 0 })
        })
        return
      }
      case 'gate':
      case 'gateOff': {
        const on = e.k === 'gate'
        this.sheet('disc', 'swirl', x, z, 0, r * (on ? 1.25 : 0.9), 0, ROOTY, on ? 3 : 1.4, { fade: 0.8 })
        if (on) {
          this.debris(x, z, 10, 3)
          this.fx.dust(x, z, 16, dust, 0.9, 2.4)
          this.flash(x, g + 1.6, z, 0xa07cff, 34, 0.7)
          this.quake(x, z, 0.4)
        }
        this.during(on ? 2.8 : 1.2, (q) => this.motes(3, () => {
          const a = Math.random() * 6.283
          const d = on ? rnd(0.6, r * 0.9) : r * (1 - q) + 0.3
          return { x: x + Math.sin(a) * d, y: g + rnd(0.1, 2.6), z: z + Math.cos(a) * d, vx: Math.cos(a) * 1.8 - Math.sin(a) * (on ? 0.3 : 2), vy: rnd(0.4, 1.8), vz: -Math.sin(a) * 1.8 - Math.cos(a) * (on ? 0.3 : 2), life: rnd(0.6, 1.2), size: rnd(0.1, 0.26), grow: 0.4, color: C(Math.random() < 0.6 ? 0xb48cff : 0x7fd4ff), shape: Math.random() < 0.3 ? SHAPE.star : SHAPE.dot, add: true, lit: true, drag: 0.6 }
        }))
        return
      }
      case 'rise': {
        this.debris(x, z, 6, 2.4)
        this.fx.dust(x, z, 10, dust, 0.7, 1.6)
        for (let i = 0; i < 5; i++) this.slab(x + Math.sin(i * 1.26) * 0.6, z + Math.cos(i * 1.26) * 0.6, i * 1.26, 0.5, 0.5, 0.6, 0, 0.3)
        return
      }
      case 'splash': return this.fx.fountain(x, z, r)
      case 'jet': {
        // A column of water that bends over and comes down where it was sent.
        const time = e.time ?? 1
        const [tx, tz] = [e.tx!, e.tz!]
        const from = e.y ?? g + 1
        const high = 4 + Math.hypot(tx - x, tz - z) * 0.2
        this.fx.fountain(x, z, 1.4)
        this.during(time, (q) => this.motes(9, () => {
          const u = clamp(q * 1.12 - Math.random() * 0.3)
          return { x: lerp(x, tx, u) + rnd(-0.3, 0.3), y: from * (1 - u) + 4 * high * u * (1 - u) + 0.3 + rnd(-0.3, 0.3), z: lerp(z, tz, u) + rnd(-0.3, 0.3), vx: (tx - x) * 0.3, vy: (0.5 - u) * high, vz: (tz - z) * 0.3, life: rnd(0.25, 0.6), size: Math.random() < 0.5 ? rnd(0.7, 1.5) : rnd(0.12, 0.26), grow: 1.5, color: C(Math.random() < 0.6 ? 0xf2f9ff : 0xa9d6f6), a: 0.62, shape: Math.random() < 0.6 ? SHAPE.puff : SHAPE.dot, grav: 8 }
        }), () => {
          this.fx.fountain(tx, tz, 3.4)
          this.fx.fountain(tx + rnd(-1, 1), tz + rnd(-1, 1), 2)
          this.quake(tx, tz, 0.35)
        })
        return
      }
      case 'burrow': {
        this.sheet('disc', 'crack', x, z, 0, r, 0, FORCE.none, 1.6, { fade: 0.8 })
        this.spout(x, z, 24, 5, dust)
        this.debris(x, z, 9, 4.5)
        this.fx.dust(x, z, 22, dust, 1.2, r * 1.3)
        this.during(0.7, (q) => { this.spout(x, z, 4, 4 * (1 - q), dust); this.quake(x, z, 0.4 * (1 - q)) })
        return
      }
      case 'rumble': return this.during(e.time ?? 1, (q) => {
        // The ground trembles more and more, and sand jumps up in a circle that closes.
        const d = r * (1 - q * 0.75)
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * 6.283
          const [px, pz] = [x + Math.sin(a) * d, z + Math.cos(a) * d]
          this.fx.add({ x: px, y: this.foot(px, pz) + 0.05, z: pz, vy: rnd(1, 2.4 + q * 2), vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), life: rnd(0.3, 0.6), size: rnd(0.3, 0.8), grow: 1.7, color: dust, a: 0.75, shape: SHAPE.puff, grav: 6 })
        }
        if (Math.random() < 0.4) this.debris(x + rnd(-d, d) * 0.6, z + rnd(-d, d) * 0.6, 1, 1.4, 0.18)
        this.quake(x, z, 0.2 + 0.45 * q)
      })
      case 'erupt': {
        this.sheet('disc', 'crack', x, z, 0, r * 1.1, 0, FORCE.none, 2.4, { fade: 0.9 })
        this.sheet('disc', 'ring', x, z, 0, r * 1.7, 0, [this.soil(x, z)[0], 0xffffff], 0.45, { r: r * 1.7, fade: 0.15, order: 4 })
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283 + rnd(-0.2, 0.2)
          this.slab(x + Math.sin(a) * r * rnd(0.6, 0.85), z + Math.cos(a) * r * rnd(0.6, 0.85), a, rnd(0.8, 1.5), rnd(0.7, 1.1), 0.75, 0, 0.7)
        }
        this.spout(x, z, 60, 12, dust)
        this.debris(x, z, 24, r * 2, 0.36)
        this.fx.dust(x, z, 30, dust, 1.6, r * 1.7)
        this.quake(x, z, 1.25)
        return
      }
      case 'lob': {
        const time = e.time ?? 1
        const [tx, tz] = [e.tx!, e.tz!]
        const from = e.y ?? g + (who && !isPerson(who) ? SPECIES[who.sp].tall * 0.8 : 1.6)
        const to = this.foot(tx, tz) + 0.2
        const high = 2.2 + Math.hypot(tx - x, tz - z) * 0.17
        const m = n === 1 ? new THREE.Mesh(this.chunks.mesh.geometry, CLOD) : new THREE.Mesh(potGeo(), POT)
        if (n === 1) m.scale.setScalar(1.7)
        m.castShadow = true
        this.once(m, time, (q) => {
          m.position.set(lerp(x, tx, q), lerp(from, to, q) + 4 * high * q * (1 - q), lerp(z, tz, q))
          m.rotation.set(q * 9, q * 4, 0)
          const p = m.position
          if (n === 1) this.fx.add({ x: p.x, y: p.y, z: p.z, life: 0.5, size: 0.7, grow: 1.6, color: dust, a: 0.4, shape: SHAPE.puff })
          else {
            this.fx.add({ x: p.x, y: p.y + 0.2, z: p.z, vy: 0.4, life: 0.32, size: rnd(0.4, 0.62), grow: 0.3, color: C(Math.random() < 0.4 ? 0xffd257 : 0xff7a2a), a: 0.9, shape: SHAPE.flame, add: true, lit: true })
            if (Math.random() < 0.4) this.fx.flashes.push({ x: p.x, y: p.y, z: p.z, c: 0xff8a3a, k: 9, life: 0.12, t: 0 })
          }
        }, true)
        return
      }
      case 'snowball': {
        const time = e.time ?? 1
        const m = new THREE.Mesh(this.chunks.mesh.geometry, SNOWM)
        m.castShadow = true
        const at = (q: number): [number, number] => [x + Math.sin(dir) * (1 + q * r), z + Math.cos(dir) * (1 + q * r)]
        this.once(m, time, (q) => {
          // It gathers snow as it rolls.
          const s = 0.75 + q * 0.75
          const [px, pz] = at(q)
          m.scale.setScalar(s * 2.3)
          m.position.set(px, this.foot(px, pz) + s * 0.92, pz)
          m.rotation.set((q * r) / s, dir, 0, 'YXZ')
          this.motes(2, () => ({ x: px + rnd(-s, s), y: this.foot(px, pz) + 0.2, z: pz + rnd(-s, s), vx: rnd(-1, 1), vy: rnd(0.6, 2.4), vz: rnd(-1, 1), life: rnd(0.35, 0.7), size: rnd(0.5, 1.1), grow: 1.7, color: C(0xf6f2ff), a: 0.6, shape: SHAPE.puff, drag: 2 }))
          this.quake(px, pz, 0.4)
        }, true, () => {
          const [px, pz] = at(1)
          const y = this.foot(px, pz)
          for (let i = 0; i < 16; i++) {
            const [a, v, s] = [Math.random() * 6.283, rnd(1.5, 6), rnd(0.25, 0.7)]
            this.chunks.add({ c: WHITE, x: px, y: y + 0.8, z: pz, q: new THREE.Quaternion(), s: new THREE.Vector3(s, s, s), t: 0, up: 0.1, hold: rnd(0.5, 1), vx: Math.sin(a) * v + Math.sin(dir) * 3, vy: rnd(2.5, 6), vz: Math.cos(a) * v + Math.cos(dir) * 3, spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), e: new THREE.Euler(), floor: y + s * 0.3 })
          }
          this.fx.dust(px, pz, 26, C(0xf6f2ff), 1.4, 4.5)
          this.quake(px, pz, 0.8)
        })
        return
      }
      case 'breath': {
        if (n === 0) this.sheet('cone', 'frost', x, z, dir, r, 0.55, FORCE.frost, 2, { fade: 1.1 })
        const h = who && !isPerson(who) ? SPECIES[who.sp].tall * 0.78 : 1.5
        const [mx, mz] = [x + Math.sin(dir) * 1.1, z + Math.cos(dir) * 1.1]
        this.motes(22, () => {
          const a = dir + rnd(-0.5, 0.5)
          const v = rnd(8, 14)
          const life = (r / v) * rnd(0.7, 1.05)
          return { x: mx, y: g + h, z: mz, vx: Math.sin(a) * v, vy: (-h / life) * rnd(0.6, 1), vz: Math.cos(a) * v, life, size: rnd(0.5, 1), grow: 3, color: C(Math.random() < 0.6 ? 0xeaf6ff : 0x9fd8ff), a: 0.5, shape: SHAPE.puff, lit: true }
        })
        this.motes(9, () => {
          const a = dir + rnd(-0.5, 0.5)
          const v = rnd(10, 17)
          return { x: mx, y: g + h, z: mz, vx: Math.sin(a) * v, vy: rnd(-5, 0), vz: Math.cos(a) * v, life: rnd(0.35, 0.7), size: rnd(0.12, 0.3), rot: rnd(0, 3), color: C(0xdff8ff), shape: SHAPE.star, add: true, lit: true }
        })
        return
      }
    }
  }

  // ----------------------------------------------------------------- shapes that live for a moment

  /** Earth, sand or snow shooting up. */
  private spout(x: number, z: number, n: number, v: number, c: THREE.Color) {
    const y = this.foot(x, z)
    this.motes(n, (i) => {
      const a = Math.random() * 6.283
      const s = rnd(0.2, 1) * v * 0.28
      return { x: x + Math.sin(a) * 0.5, y: y + 0.1, z: z + Math.cos(a) * 0.5, vx: Math.sin(a) * s, vy: rnd(0.35, 1) * v, vz: Math.cos(a) * s, life: rnd(0.5, 1.2), size: i % 3 ? rnd(0.5, 1.3) : rnd(0.1, 0.22), grow: i % 3 ? 1.8 : 1, color: c, a: i % 3 ? 0.6 : 1, shape: i % 3 ? SHAPE.puff : SHAPE.chip, grav: 11, drag: 0.5 }
    })
  }
  private readonly brief: { obj: THREE.Mesh; t: number; life: number; step: (q: number) => void; keep?: boolean; end?: () => void }[] = []
  /** `keep` is for shapes and paints that others use too. */
  private once(obj: THREE.Mesh, life: number, step: (q: number) => void, keep = false, end?: () => void) {
    obj.frustumCulled = false
    this.group.add(obj)
    step(0)
    this.brief.push({ obj, t: 0, life, step, keep, end })
  }
  /** A blade of light between two points, always turned to whoever looks. */
  private lance(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, wide: number, a: number, b: number, life: number) {
    const m = new THREE.Mesh(LANCE, lanceMat(a, b))
    const u = m.material.uniforms
    u.uFrom.value.set(x0, y0, z0)
    u.uTo.value.set(x1, y1, z1)
    m.renderOrder = 7
    this.once(m, life, (q) => {
      u.uW.value = wide * (1 - q)
      u.uT.value = q
    })
  }
  private dome(x: number, y: number, z: number, r: number, c: [number, number]) {
    const m = new THREE.Mesh(BALL, shellMat(c[0], c[1]))
    m.position.set(x, y, z)
    m.renderOrder = 6
    this.once(m, 0.32, (q) => {
      m.scale.setScalar(r * (0.25 + 0.75 * (1 - (1 - q) ** 2.4)))
      m.material.uniforms.uA1.value = (1 - q) ** 1.4 * 0.75
    })
  }
  private pillar(x: number, z: number, r: number, h: number, c: [number, number], life: number) {
    const m = new THREE.Mesh(TUBE, pillarMat(c[0], c[1]))
    const y = this.foot(x, z) - 0.1
    m.position.set(x, y, z)
    m.renderOrder = 6
    this.once(m, life, (q) => {
      m.scale.set(r * (1.25 - q * 0.9), h * (0.4 + 0.6 * Math.min(1, q * 5)), r * (1.25 - q * 0.9))
      m.material.uniforms.uA1.value = 1 - q ** 1.6
    })
  }
  private zap(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, arms = 0) {
    const n = 10
    const pts: THREE.Vector3[] = []
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const j = i === 0 || i === n ? 0 : d * 0.065
      pts.push(new THREE.Vector3(lerp(x0, x1, t) + rnd(-j, j), lerp(y0, y1, t) + rnd(-j, j) * 0.5, lerp(z0, z1, t) + rnd(-j, j)))
    }
    const lines = [{ pts, w }]
    for (let k = 0; k < arms; k++) {
      const p = pts[2 + Math.floor(Math.random() * (n - 4))].clone()
      const v = new THREE.Vector3(rnd(-1, 1), rnd(-1, -0.2), rnd(-1, 1)).normalize()
      lines.push({ pts: Array.from({ length: 5 }, (_, i) => p.clone().addScaledVector(v, i * d * 0.065).add(new THREE.Vector3(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2)).multiplyScalar(i ? 1 : 0))), w: w * 0.5 })
    }
    const mat = zapMat(0x7a58ff, 0xffffff)
    const m = new THREE.Mesh(ribbons(lines), mat)
    m.renderOrder = 7
    this.once(m, 0.22, (q) => { mat.uniforms.uA1.value = q < 0.35 ? 1 : q < 0.5 ? 0.3 : 1.2 - q })
  }
  private bolt(x: number, z: number, r: number) {
    const g = this.foot(x, z)
    this.zap(x + rnd(-2.4, 2.4), g + 12, z + rnd(-2.4, 2.4), x, g, z, 0.62, 3)
    this.flash(x, g + 1.2, z, 0xb49cff, 55, 0.22)
    this.sheet('disc', 'ring', x, z, 0, r * 1.2, 0, FORCE.storm, 0.22, { r: r * 1.2, fade: 0.12, add: true, order: 4 })
    this.sheet('disc', 'crack', x, z, 0, r * 0.8, 0, FORCE.storm, 0.9, { fade: 0.4 })
    this.motes(12, () => { const a = Math.random() * 6.283; const v = rnd(2, 6); return { x, y: g + 0.2, z, vx: Math.sin(a) * v, vy: rnd(1, 6), vz: Math.cos(a) * v, life: 0.35, size: rnd(0.12, 0.24), grow: 0.2, color: C(0xe4dcff), shape: SHAPE.dot, add: true, lit: true, grav: 12 } })
    this.quake(x, z, 0.45)
  }

  /** Streaks that stay behind whoever moves too fast. */
  private readonly ghosts: { who: Ref; t: number; now: number; was: { t: number; x: number; y: number; z: number }[]; rows: { h: number; o: number; w: number; lag: number; len: number }[]; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }[] = []
  private trail(who: Ref | undefined, time: number, c: [number, number]) {
    if (who === undefined) return
    const [rows, n] = [9, STREAK]
    const g = new THREE.BufferGeometry()
    const uv: number[] = []
    const idx: number[] = []
    for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
      uv.push(i / (n - 1), -1, i / (n - 1), 1)
      const p = (k * n + i) * 2
      if (i < n - 1) idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
    }
    for (const a of ['position', 'aNext']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(rows * n * 2 * 3), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(rows * n * 2 * 2), 2))
    g.setIndex(idx)
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uA: { value: C(c[0]) }, uB: { value: C(c[1]) }, uA1: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aNext; attribute vec2 aW; varying vec2 vUv; varying float vK;
        void main() { vUv = uv; vK = aW.y; vec4 a = modelViewMatrix * vec4( position, 1.0 ); vec4 b = modelViewMatrix * vec4( aNext, 1.0 ); vec2 d = b.xy - a.xy; float l = length( d ); d = l > 1e-4 ? d / l : vec2( 1.0, 0.0 );
          a.xy += vec2( -d.y, d.x ) * uv.y * aW.x * sin( clamp( 0.12 + uv.x * 0.88, 0.0, 1.0 ) * 3.14159 ); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `varying vec2 vUv; varying float vK; uniform vec3 uA; uniform vec3 uB; uniform float uA1;
        void main() { float s = 1.0 - abs( vUv.y ); float a = smoothstep( 0.0, 0.7, s ) * smoothstep( 1.0, 0.25, vUv.x ) * vK * 0.85 * uA1; if ( a < 0.01 ) discard; gl_FragColor = vec4( mix( uA, uB, s ), a );
        #include <colorspace_fragment>
        }`,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 6
    this.group.add(mesh)
    this.ghosts.push({ who, t: time, now: 0, was: [], mesh, rows: Array.from({ length: rows }, (_, k) => ({ h: (k + 0.6) / rows, o: rnd(-0.3, 0.3), w: k % 3 === 1 ? rnd(0.1, 0.17) : rnd(0.025, 0.06), lag: rnd(0, 0.05), len: rnd(0.13, 0.27) })) })
  }
  private tickTrails(dt: number) {
    for (const g of [...this.ghosts]) {
      g.t -= dt
      g.now += dt
      const b = this.w.body(g.who)
      if (b && g.t > 0) g.was.push({ t: g.now, x: b.x, y: this.lifts.get(b.id) ?? this.foot(b.x, b.z), z: b.z })
      if (g.t < -0.34 || !b || !g.was.length) {
        this.group.remove(g.mesh)
        g.mesh.geometry.dispose()
        g.mesh.material.dispose()
        this.ghosts.splice(this.ghosts.indexOf(g), 1)
        continue
      }
      const h = isPerson(b) ? 1.75 : SPECIES[b.sp].tall
      const geo = g.mesh.geometry
      const [p, q, w] = [geo.getAttribute('position'), geo.getAttribute('aNext'), geo.getAttribute('aW')] as THREE.BufferAttribute[]
      /** Where the body was a while ago. */
      const at = (t: number): [number, number, number] => {
        const l = g.was
        let i = l.length - 1
        while (i > 0 && l[i - 1].t > t) i--
        if (!i || t >= l[l.length - 1].t) return t >= l[l.length - 1].t ? [l[l.length - 1].x, l[l.length - 1].y, l[l.length - 1].z] : [l[0].x, l[0].y, l[0].z]
        const k = clamp((t - l[i - 1].t) / Math.max(1e-5, l[i].t - l[i - 1].t))
        return [lerp(l[i - 1].x, l[i].x, k), lerp(l[i - 1].y, l[i].y, k), lerp(l[i - 1].z, l[i].z, k)]
      }
      const a = g.was[0]
      const z = g.was[g.was.length - 1]
      const len = Math.hypot(z.x - a.x, z.z - a.z) || 1
      const [ox, oz] = [(z.z - a.z) / len, -(z.x - a.x) / len]
      g.rows.forEach((r, k) => {
        for (let i = 0; i < STREAK; i++) {
          const t = g.now - r.lag - (i / (STREAK - 1)) * r.len
          const [x, y, zz] = at(t)
          // Nothing shows where the body has not been.
          const seen = clamp((z.t - t) / 0.05) * clamp((t - a.t) / 0.02 + 0.2)
          const o = (k * STREAK + i) * 2
          for (const m of [o, o + 1]) {
            p.setXYZ(m, x + ox * r.o, y + 0.1 + h * r.h * 0.95, zz + oz * r.o)
            w.setXY(m, r.w, seen)
            if (i) q.setXYZ(m - 2, p.getX(m), p.getY(m), p.getZ(m))
            if (i === STREAK - 1) q.setXYZ(m, p.getX(m) * 2 - p.getX(m - 2), p.getY(m) * 2 - p.getY(m - 2), p.getZ(m) * 2 - p.getZ(m - 2))
          }
        }
      })
      for (const t of [p, q, w]) t.needsUpdate = true
      g.mesh.material.uniforms.uA1.value = clamp(1 + g.t / 0.34)
    }
  }
  /** Who is calling something up right now, and which art it was when it was last looked at. */
  private readonly calling = new Map<Ref, Cast>()
  private tickCalls(beat: boolean, near: (x: number, z: number) => boolean, mine: (by: Ref) => boolean, tip: (b: Body) => THREE.Vector3 | null) {
    for (const b of [...this.w.players, ...this.w.animals]) {
      const c = isPerson(b) ? (b.act.k === 'cast' ? b.act : null) : b.cast
      const bar = c ? ARTS[c.art].bar : undefined
      if (!c || bar === undefined || c.t < 0 || c.t > bar || !near(b.x, b.z)) {
        if (this.calling.has(b.id)) this.calling.delete(b.id)
        continue
      }
      const col = c.el ? tone(c.el) : mine(b.id) ? FORCE.gold : FORCE.foe
      const r = isPerson(b) ? 1.25 : girth(b) + 1.1
      if (this.calling.get(b.id) !== c) {
        this.calling.set(b.id, c)
        this.sheet('disc', 'swirl', b.x, b.z, 0, r, 0, col, bar - c.t, { fade: 0.2 })
      }
      if (!beat) continue
      const q = c.t / bar
      const at = isPerson(b) && b.gear.hand?.id === 'staff' ? tip(b) : null
      const g = this.foot(b.x, b.z)
      if (at) {
        const el = c.el
        this.fx.add({ x: at.x, y: at.y, z: at.z, life: 0.13, size: 0.7 + q * 1.3, grow: 0.8, color: C(col[0]), a: 0.55 + q * 0.4, shape: SHAPE.puff, add: true, lit: true })
        this.fx.add({ x: at.x, y: at.y, z: at.z, life: 0.1, size: 0.5 + q * 0.9, grow: 0.8, rot: rnd(0, 1.6), color: C(col[1]), a: 0.9, shape: SHAPE.star, add: true, lit: true })
        this.motes(3, () => {
          const [a, h] = [Math.random() * 6.283, rnd(-0.8, 0.8)]
          const d = rnd(0.7, 1.3)
          return { x: at.x + Math.sin(a) * d, y: at.y + h, z: at.z + Math.cos(a) * d, vx: -Math.sin(a) * d * 3.6, vy: -h * 3.6, vz: -Math.cos(a) * d * 3.6, life: 0.26, size: rnd(0.12, 0.26), grow: 0.3, color: C(Math.random() < 0.5 ? col[0] : col[1]), shape: el === 'fire' ? SHAPE.flame : el === 'frost' || el === 'star' ? SHAPE.star : SHAPE.dot, add: true, lit: true }
        })
        if (Math.random() < 0.5) this.fx.flashes.push({ x: at.x, y: at.y - 0.4, z: at.z, c: col[0], k: 5 + q * 9, life: 0.12, t: 0 })
      } else this.motes(2, () => {
        const a = Math.random() * 6.283
        return { x: b.x + Math.sin(a) * r, y: g + 0.1, z: b.z + Math.cos(a) * r, vx: -Math.sin(a) * 1.4, vy: rnd(1.5, 3.6), vz: -Math.cos(a) * 1.4, life: rnd(0.35, 0.6), size: rnd(0.16, 0.34), grow: 0.3, color: C(Math.random() < 0.5 ? col[0] : col[1]), shape: SHAPE.dot, add: true, lit: true }
      })
    }
  }
  /** Height of those who are off the ground, told by whoever draws them. */
  readonly lifts = new Map<Ref, number>()

  // -------------------------------------------------------------------------- always going on

  /** `mine` tells friend from foe, `tip` where the stone of somebody's staff is. */
  update(dt: number, focus: THREE.Vector3, radius: number, mine: (by: Ref) => boolean, hidden: (b: Body) => boolean, tip: (b: Body) => THREE.Vector3 | null) {
    this.clock += dt
    this.focus.copy(focus)
    this.beat += dt
    const beat = this.beat > 0.04
    if (beat) this.beat = 0
    const near = (x: number, z: number) => Math.hypot(x - focus.x, z - focus.z) < radius + 10

    // Signs.
    const live = new Set<number>()
    for (const m of this.w.marks) {
      if (!near(m.x, m.z)) continue
      live.add(m.id)
      let s = this.marks.get(m.id)
      if (!s) {
        const own = mine(m.by)
        s = new Sheet(sheetGeo(this.w, m.k, m.x, m.z, m.dir, m.r, m.w), 'sign', own ? 0xffc86a : FORCE.foe[0], own ? 0xfff4d0 : FORCE.foe[1], m.time, { fade: 0.16 })
        this.marks.set(m.id, s)
        this.group.add(s.mesh)
      }
      s.update(0, m.time - m.t)
    }
    for (const [id, s] of this.marks) if (!live.has(id) && !s.update(dt, Math.max(s.t, s.life * 0.98) + dt)) {
      this.group.remove(s.mesh)
      s.dispose()
      this.marks.delete(id)
    }
    this.sheets = this.sheets.filter((s) => {
      if (s.update(dt)) return true
      this.group.remove(s.mesh)
      s.dispose()
      return false
    })
    this.arcs = this.arcs.filter((a) => {
      if (a.follow !== undefined) {
        const b = this.w.body(a.follow)
        if (b) {
          a.mesh.position.x = b.x
          a.mesh.position.z = b.z
        }
      }
      if (a.update(dt)) return true
      this.group.remove(a.mesh)
      a.dispose()
      return false
    })
    for (const b of [...this.brief]) {
      b.t += dt
      if (b.t < b.life) {
        b.step(b.t / b.life)
        continue
      }
      this.group.remove(b.obj)
      if (!b.keep) {
        if (b.obj.geometry !== LANCE && b.obj.geometry !== BALL && b.obj.geometry !== TUBE) b.obj.geometry.dispose()
        ;(b.obj.material as THREE.Material).dispose()
      }
      this.brief.splice(this.brief.indexOf(b), 1)
      b.end?.()
    }
    for (const s of [...this.spells]) {
      s.t += dt
      if (beat) s.f(clamp(s.t / s.time))
      if (s.t < s.time) continue
      this.spells.splice(this.spells.indexOf(s), 1)
      s.end?.()
    }
    this.tickTrails(dt)
    this.tickCalls(beat, near, mine, tip)
    this.tickZones(beat, near)
    this.tickShots(beat, near)
    this.tickAuras(beat, focus, radius, hidden)
    this.slabs.update(dt)
    this.spikes.update(dt)
    this.thorns.update(dt)
    this.chunks.update(dt)
    this.tickRain(dt)
  }

  private tickRain(dt: number) {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    let n = 0
    for (const a of this.rain) {
      a.t += dt
      if (a.t > 2.2) continue
      this.rain[n] = a
      const falling = a.t < 0.22
      if (falling || a.t >= 1) q.setFromEuler(new THREE.Euler(a.t >= 1 ? 0.5 : 1.35, a.t >= 1 ? a.floor : a.x * 7, 0, 'YXZ'))
      else q.setFromEuler(new THREE.Euler(1.35, a.x * 7, 0, 'YXZ'))
      const y = a.y + (falling ? (0.22 - a.t) * 42 : 0) - smoothstep(1.7, 2.2, a.t) * 0.5
      if (n < 90) this.arrows.setMatrixAt(n, m.compose(new THREE.Vector3(a.x, y, a.z), q, new THREE.Vector3(1, 1, 1)))
      n++
    }
    this.rain.length = n
    this.arrows.count = Math.min(n, 90)
    this.arrows.visible = n > 0
    this.arrows.instanceMatrix.needsUpdate = true
  }

  // ------------------------------------------------------------------- places where something goes on

  private tickZones(beat: boolean, near: (x: number, z: number) => boolean) {
    const live = new Set<number>()
    for (const z of this.w.zones) {
      if (!near(z.x, z.z)) continue
      live.add(z.id)
      let v = this.zones.get(z.id)
      if (!v) {
        v = this.openZone(z)
        this.zones.set(z.id, v)
        this.group.add(v.obj)
      }
      this.runZone(z, v, beat)
    }
    for (const [id, v] of this.zones) if (!live.has(id)) {
      this.group.remove(v.obj)
      v.free?.()
      this.zones.delete(id)
    }
  }
  private openZone(z: Zone): View {
    const g = new THREE.Group()
    const c = tone(z.el)
    const by = z.k === 'fall' || z.k === 'quake' ? this.w.body(z.by) : undefined
    const own: { front: number; sheet?: Sheet; ribbon?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; rays?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]; stone?: THREE.Mesh; wood?: boolean } = { front: 0, wood: !!by && !isPerson(by) && by.sp === 'lurker' }
    const parts: { dispose(): void }[] = []
    const lay = (paint: Paint, col: [number, number], life: number, o = {}) => {
      own.sheet = this.sheet('disc', paint, z.x, z.z, 0, z.r, 0, col, life, o)
    }
    if (z.k === 'rain') lay('swirl', FORCE.wind, z.life + 0.35)
    if (z.k === 'fire') lay('fire', tone(z.el ?? 'fire'), z.life + 0.2, { fade: 0.5 })
    if (z.k === 'haze') {
      lay('swirl', FORCE.moon, z.life + 0.2, { fade: 0.9 })
      this.sheet('disc', 'frost', z.x, z.z, 0, z.r * 0.92, 0, [0x4a49b8, 0xcfd6ff], z.life, { fade: 0.9 })
    }
    if (z.k === 'sun') {
      // A small sun hangs over the place.
      lay('fire', FORCE.sun, z.life + 0.2, { fade: 0.6 })
      const core = new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      own.stone = new THREE.Mesh(BALL, core)
      const halo = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa52e, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
      const s = new THREE.Sprite(halo)
      s.scale.setScalar(11)
      own.stone.add(s)
      g.add(own.stone)
      parts.push(core, halo)
    }
    if (z.k === 'frost') lay('frost', FORCE.frost, z.life, { fade: 0.6 })
    if (z.k === 'storm') lay('swirl', FORCE.storm, z.life + 0.1)
    if (z.k === 'quake') this.sheet('line', 'strip', z.x, z.z, z.dir, z.r, z.w * 1.15, own.wood ? ROOTY : FORCE.star, 1.9, { r: z.w * 0.55, fade: 0.7 })
    if (z.k === 'tornado') {
      const mat = twisterMat(c[0], c[1])
      own.ribbon = new THREE.Mesh(TWIST, mat)
      own.ribbon.frustumCulled = false
      own.ribbon.renderOrder = 5
      g.add(own.ribbon)
      parts.push(mat)
    }
    if (z.k === 'beams') {
      own.rays = Array.from({ length: z.w }, () => {
        const m = new THREE.Mesh(LANCE, z.el ? lanceMat(c[0], c[1]) : lanceMat(0x3fc8ff, 0xffffff))
        m.renderOrder = 7
        m.frustumCulled = false
        g.add(m)
        parts.push(m.material)
        return m
      })
    }
    // What was thrown is on its way already.
    const thrown = z.el === 'fire' || (!!by && (isPerson(by) ? by.helm === 'whale' : by.sp === 'worm'))
    if (z.k === 'fall' && z.el === 'frost' && !thrown) {
      own.stone = new THREE.Mesh(this.spikes.mesh.geometry, this.spikes.mesh.material)
      own.stone.scale.set(1.1, -2.6, 1.1)
      own.stone.castShadow = true
      g.add(own.stone)
    } else if (z.k === 'fall' && !thrown) {
      const mat = z.el ? stylize(lambert({ side: THREE.DoubleSide, emissive: 0xffa83a, emissiveIntensity: 1.05 }), { rim: 1.2, key: 'ice' }) : (this.slabs.mesh.material as THREE.Material)
      own.stone = new THREE.Mesh(this.chunks.mesh.geometry, mat)
      own.stone.scale.setScalar(z.el ? 1.9 : 2)
      own.stone.castShadow = !z.el
      g.add(own.stone)
      if (z.el) {
        const halo = new THREE.SpriteMaterial({ map: glowTexture(), color: c[0], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
        const s = new THREE.Sprite(halo)
        s.scale.setScalar(3.4)
        own.stone.add(s)
        parts.push(mat, halo)
      }
    }
    return { obj: g, seen: true, data: own, free: () => parts.forEach((p) => p.dispose()) }
  }
  private runZone(z: Zone, v: View, beat: boolean) {
    const own = v.data as { front: number; ribbon?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; rays?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]; stone?: THREE.Mesh; wood?: boolean }
    const t = z.t
    const g = this.foot(z.x, z.z)
    const dust = C(this.soil(z.x, z.z)[0])
    if (z.k === 'quake') {
      if (z.el === 'frost') return
      const to = Math.min(z.r, z.v * t)
      while (own.front < to) {
        const d = own.front
        own.front += 0.52
        for (const s of [-1, 0, 1]) {
          const o = s * z.w * 0.3 + rnd(-0.2, 0.2)
          const [px, pz] = [z.x + Math.sin(z.dir) * d + Math.cos(z.dir) * o, z.z + Math.cos(z.dir) * d - Math.sin(z.dir) * o]
          if (own.wood) this.root(px, pz, z.dir + s * 1.5 + rnd(-0.5, 0.5), (s ? rnd(0.7, 1.1) : rnd(1.1, 1.7)) * (0.8 + 0.4 * (d / z.r)), rnd(-0.1, 0.3), 0, 0.7)
          else this.slab(px, pz, z.dir + s * 0.7 + rnd(-0.3, 0.3), (s ? rnd(0.7, 1.15) : rnd(1.2, 1.9)) * (0.75 + 0.45 * (d / z.r)), rnd(0.7, 1.1), s ? -0.42 : 0.3, 0, 0.8)
        }
        const [px, pz] = [z.x + Math.sin(z.dir) * d, z.z + Math.cos(z.dir) * d]
        this.fx.dust(px, pz, 4, dust, 1, 2.4)
        this.debris(px, pz, 2, 3)
        this.quake(px, pz, 0.7)
      }
      return
    }
    if (z.k === 'wave') {
      if (!own.front) {
        own.front = 1
        this.sheet('disc', 'ring', z.x, z.z, 0, z.r, 0, z.el ? tone(z.el) : [0xf2c98a, 0xffffff], z.life, { r: z.r, fade: 0.1, order: 4 })
      }
      if (beat) {
        const d = z.v * t
        const n = Math.ceil(d * 1.1)
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283
          const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]
          this.fx.add({ x: px, y: this.foot(px, pz) + 0.15, z: pz, vx: Math.sin(a) * 2, vy: rnd(1, 2.4), vz: Math.cos(a) * 2, life: rnd(0.3, 0.55), size: rnd(0.5, 0.9), grow: 1.8, color: dust, a: 0.55, shape: SHAPE.puff, drag: 2.4 })
          if (i % 3 === 0) this.slab(px, pz, a, rnd(0.35, 0.6), rnd(0.4, 0.7), 0.5, 0, 0.12)
        }
      }
      return
    }
    if (z.k === 'fall') {
      const q = clamp(t / z.life)
      const s = own.stone
      if (!s) return
      const ice = z.el === 'frost'
      const h = (1 - q * q) * (z.el && !ice ? 22 : 14)
      if (ice) {
        s.position.set(z.x, g + 2.5 + h, z.z)
        s.rotation.y = t
        if (beat && h > 0.4) this.fx.add({ x: z.x + rnd(-0.2, 0.2), y: s.position.y, z: z.z + rnd(-0.2, 0.2), life: 0.4, size: 0.3, color: C(0xdff6ff), a: 0.8, shape: SHAPE.star, add: true, lit: true })
        return
      }
      const [ox, oz] = z.el ? [-h * 0.42, -h * 0.3] : [h * 0.08, 0]
      s.position.set(z.x + ox, g + 0.6 + h, z.z + oz)
      s.rotation.set(t * 5, t * 3, 0)
      if (beat && h > 0.4) {
        const c = z.el ? FORCE.star : FORCE.none
        if (z.el) this.motes(5, () => ({ x: s.position.x + rnd(-0.5, 0.5), y: s.position.y + rnd(-0.3, 0.7), z: s.position.z + rnd(-0.5, 0.5), vx: -2.4, vy: 4, vz: -2, life: rnd(0.3, 0.7), size: rnd(0.7, 1.5), grow: 0.2, color: C(Math.random() < 0.5 ? c[0] : c[1]), a: 0.9, shape: SHAPE.flame, add: true, lit: true }))
        else this.fx.add({ x: s.position.x, y: s.position.y + 0.5, z: s.position.z, life: 0.4, size: 0.7, grow: 1.6, color: dust, a: 0.35, shape: SHAPE.puff })
      }
      return
    }
    if (z.k === 'tornado') {
      v.obj.position.set(z.x, g - 0.05, z.z)
      const k = smoothstep(0, 0.35, t) * (1 - smoothstep(z.life - 0.4, z.life, t))
      v.obj.scale.set(z.r * 0.52 * k + 0.01, (0.35 + 0.65 * k) * 1.1, z.r * 0.52 * k + 0.01)
      v.obj.rotation.y = -this.clock * 8
      if (beat) this.motes(4, () => { const a = Math.random() * 6.283; const d = rnd(0.4, z.r); return { x: z.x + Math.sin(a) * d, y: g + rnd(0.1, 0.6), z: z.z + Math.cos(a) * d, vx: Math.cos(a) * 4, vy: rnd(2, 6), vz: -Math.sin(a) * 4, life: rnd(0.4, 0.8), size: rnd(0.5, 1), grow: 0.3, color: C(Math.random() < 0.4 ? 0xffe07a : 0xff6a1c), a: 0.85, shape: SHAPE.flame, add: true, lit: true, drag: 1 } })
      if (beat && Math.random() < 0.3) this.fx.flashes.push({ x: z.x, y: g + 1.6, z: z.z, c: 0xff8a3a, k: 26, life: 0.2, t: 0 })
      if (beat && Math.random() < 0.4) this.sheet('disc', 'fire', z.x, z.z, 0, 1.3, 0, FORCE.fire, 0.9, { fade: 0.6 })
      return
    }
    if (z.k === 'haze') {
      if (!beat) return
      const spot = (k: number) => { const a = Math.random() * 6.283; const d = Math.sqrt(Math.random()) * z.r * k; return [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d] }
      const k = smoothstep(0, 0.4, t) * (1 - smoothstep(z.life - 0.7, z.life, t))
      if (Math.random() < 0.62) this.motes(1, () => { const [px, pz] = spot(0.85); return { x: px, y: this.foot(px, pz) + rnd(0.3, 1.3), z: pz, vx: rnd(-0.35, 0.35), vy: rnd(0, 0.12), vz: rnd(-0.35, 0.35), life: rnd(1.3, 2.2), size: rnd(1.6, 2.7), grow: 1.3, color: C(Math.random() < 0.5 ? 0xb9b6ff : 0x8f8cf0), a: 0.3 * k, rise: 0.4, shape: SHAPE.puff } })
      this.motes(1, () => { const [px, pz] = spot(0.95); return { x: px, y: this.foot(px, pz) + 0.1, z: pz, vy: rnd(0.4, 1.1), life: rnd(0.9, 1.6), size: rnd(0.09, 0.2), rot: rnd(0, 2), color: C(Math.random() < 0.6 ? 0xe2f6ff : 0xb99aff), a: k, shape: Math.random() < 0.5 ? SHAPE.star : SHAPE.dot, add: true, lit: true, rise: 0.3 } })
      if (Math.random() < 0.3) this.fx.flashes.push({ x: z.x, y: g + 1.2, z: z.z, c: 0x9a9cff, k: 13 * k, life: 0.3, t: 0 })
      return
    }
    if (z.k === 'sun') {
      const k = smoothstep(0, 0.45, t) * (1 - smoothstep(z.life - 0.4, z.life, t))
      const y = g + lerp(0.4, 3.1, smoothstep(0, 0.7, t))
      own.stone!.position.set(z.x, y, z.z)
      own.stone!.scale.setScalar(0.42 * k * (1 + Math.sin(this.clock * 9) * 0.05) + 0.001)
      if (!beat) return
      this.motes(3, () => { const a = Math.random() * 6.283; const d = rnd(0.4, z.r * 0.95); const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]; const life = rnd(0.28, 0.5); return { x: z.x, y, z: z.z, vx: (px - z.x) / life, vy: (this.foot(px, pz) - y) / life, vz: (pz - z.z) / life, life, size: rnd(0.16, 0.38), grow: 0.5, color: C(Math.random() < 0.5 ? 0xffb02e : 0xfff0b8), a: 0.9 * k, shape: Math.random() < 0.4 ? SHAPE.star : SHAPE.dot, add: true, lit: true } })
      this.motes(1, () => { const a = Math.random() * 6.283; const d = Math.sqrt(Math.random()) * z.r * 0.85; const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]; return { x: px, y: this.foot(px, pz) + 0.1, z: pz, vy: rnd(0.8, 2), life: rnd(0.4, 0.8), size: rnd(0.4, 0.8), grow: 0.3, color: C(0xffc24a), a: 0.7 * k, shape: SHAPE.flame, add: true, lit: true, rise: 0.15 } })
      if (Math.random() < 0.5) this.fx.flashes.push({ x: z.x, y: y - 0.3, z: z.z, c: 0xffb84a, k: 34 * k, life: 0.16, t: 0 })
      return
    }
    if (z.k === 'fire' && beat) {
      const sun = z.el === 'sun'
      this.motes(sun ? 2 : 4, () => { const a = Math.random() * 6.283; const d = Math.sqrt(Math.random()) * z.r * 0.85; const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]; return { x: px, y: this.foot(px, pz) + 0.15, z: pz, vy: rnd(0.8, 2.2), life: rnd(0.4, 0.8), size: rnd(0.5, 1.15) * (sun ? 0.7 : 1), grow: 0.3, color: C(sun ? (Math.random() < 0.5 ? 0xfff0b8 : 0xffb02e) : Math.random() < 0.4 ? 0xffd257 : 0xff7a2a), a: 0.85, shape: SHAPE.flame, add: true, lit: true, rise: 0.15 } })
      return
    }
    if (z.k === 'rain' && beat && t > 0) {
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * 6.283
        const d = Math.sqrt(Math.random()) * z.r * 0.95
        const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]
        this.rain.push({ x: px, y: this.foot(px, pz) + 0.32, z: pz, t: 0, floor: 0 })
      }
      return
    }
    if (z.k === 'storm' && beat) return this.motes(2, () => ({ x: z.x + rnd(-z.r, z.r) * 0.7, y: g + rnd(4, 6), z: z.z + rnd(-z.r, z.r) * 0.7, vx: rnd(-1, 1), life: 0.7, size: rnd(1.4, 2.6), grow: 1.4, color: C(0x4a4470), a: 0.4, shape: SHAPE.puff, rise: 0.3 }))
    if (z.k === 'drain' && beat) {
      this.motes(3, () => { const a = Math.random() * 6.283; return { x: z.x + Math.sin(a) * z.r, y: g + rnd(0.3, 1.5), z: z.z + Math.cos(a) * z.r, vx: -Math.sin(a) * 5 + Math.cos(a) * 3.5, vz: -Math.cos(a) * 5 - Math.sin(a) * 3.5, life: rnd(0.5, 0.8), size: rnd(0.2, 0.4), grow: 0.3, color: C(Math.random() < 0.5 ? 0x4fdc9a : 0xe4ffe6), a: 0.9, shape: SHAPE.flame, add: true, lit: true } })
      if (!own.front || this.clock - own.front > 0.5) {
        own.front = this.clock
        this.sheet('disc', 'swirl', z.x, z.z, 0, z.r, 0, FORCE.soul, 0.5, { fade: 0.35 })
      }
      return
    }
    if (z.k === 'beams') {
      const by = this.w.body(z.by)
      const y = g + (by && !isPerson(by) ? (by.sp === 'hart' ? 2.7 : 1.15) : 1)
      const [warm, pale] = z.el ? [tone(z.el)[0], tone(z.el)[1]] : [0x5fd0ff, 0x9fe8ff]
      const k = smoothstep(0, 0.25, t) * (1 - smoothstep(z.life - 0.25, z.life, t))
      own.rays!.forEach((m, i) => {
        const a = z.dir + (i / z.w) * 6.283
        const u = m.material.uniforms
        u.uFrom.value.set(z.x + Math.sin(a) * 1, y + 0.9, z.z + Math.cos(a) * 1)
        const [ex, ez] = [z.x + Math.sin(a) * z.r, z.z + Math.cos(a) * z.r]
        u.uTo.value.set(ex, this.foot(ex, ez) + 0.5, ez)
        u.uW.value = 0.72 * k * (1 + Math.sin(this.clock * 40 + i) * 0.1)
        u.uT.value = 0.15
        if (beat) {
          const d = rnd(1.5, z.r)
          const [px, pz] = [z.x + Math.sin(a) * d, z.z + Math.cos(a) * d]
          this.fx.add({ x: px, y: this.foot(px, pz) + 0.1, z: pz, vy: rnd(1, 3), life: 0.4, size: rnd(0.2, 0.45), grow: 0.3, color: C(pale), shape: SHAPE.star, add: true, lit: true })
          if (i === 0) this.fx.flashes.push({ x: px, y: this.foot(px, pz) + 1, z: pz, c: warm, k: 22, life: 0.15, t: 0 })
        }
      })
    }
  }

  // ------------------------------------------------------------------------------ things in flight

  private tickShots(beat: boolean, near: (x: number, z: number) => boolean) {
    const live = new Set<number>()
    for (const s of this.w.shots) {
      if (!near(s.x, s.z)) continue
      live.add(s.id)
      let v = this.shots.get(s.id)
      if (!v) {
        v = this.openShot(s)
        this.shots.set(s.id, v)
        this.group.add(v.obj)
      }
      const { x, z } = s
      const o = v.obj
      o.position.set(x, s.y, z)
      const dir = Math.atan2(s.dx, s.dz)
      if (s.k === 'axe') o.rotation.set(0, this.clock * 22, 0)
      else o.rotation.set(0, dir, 0)
      if (s.k === 'spear') {
        const by = this.w.body(s.by)
        const u = ((v.data as THREE.Mesh).material as THREE.ShaderMaterial).uniforms
        if (by) {
          u.uFrom.value.set(by.x, this.foot(by.x, by.z) + 1.1, by.z)
          u.uTo.value.set(x, s.y, z)
          u.uW.value = 0.07
          u.uT.value = 0
        }
      }
      if (beat) {
        const c = tone(s.el)
        if (s.k === 'arrow') this.fx.add({ x, y: s.y, z, life: 0.2, size: 0.26, grow: 0.2, color: C(0xfff4d8), a: 0.5, shape: SHAPE.dot, add: true, lit: true })
        else if (s.k === 'orb' || s.k === 'ember') this.motes(s.k === 'orb' ? 3 : 1, () => ({ x: x + rnd(-0.15, 0.15), y: s.y + rnd(-0.15, 0.15), z: z + rnd(-0.15, 0.15), vx: s.dx * 2, vz: s.dz * 2, vy: rnd(-0.3, 0.8), life: rnd(0.25, 0.45), size: s.k === 'orb' ? rnd(0.3, 0.6) : 0.28, grow: 0.2, color: C(Math.random() < 0.5 ? c[0] : c[1]), a: 0.85, shape: s.el === 'fire' ? SHAPE.flame : s.el === 'frost' || s.el === 'star' ? SHAPE.star : SHAPE.dot, add: true, lit: true, drag: 1 }))
        else if (s.k === 'axe') this.arc(x, s.y, z, this.clock * 22, { r: 0.85, half: 2.4, life: 0.2, a: FORCE.none[0], b: 0xffffff, width: 0.3 })
        else if (s.k === 'crescent') this.fx.dust(x, z, 1, C(0xe6dcc8), 0.6, 1)
      }
    }
    for (const [id, v] of this.shots) if (!live.has(id)) {
      this.group.remove(v.obj)
      if (v.data) this.group.remove(v.data as THREE.Mesh)
      v.free?.()
      this.shots.delete(id)
    }
  }
  private openShot(s: Shot): View {
    const c = tone(s.el)
    if (s.k === 'arrow') return { obj: new THREE.Mesh(this.arrows.geometry, this.arrows.material), seen: true }
    if (s.k === 'axe' || s.k === 'spear') {
      const by = this.w.body(s.by)
      const hand = by && isPerson(by) ? by.gear.hand : null
      const g = new THREE.Group()
      const geo = hand ? toolGeo(hand) : null
      if (geo) {
        const m = new THREE.Mesh(geo, TOOL)
        if (s.k === 'spear') m.position.z = -1
        else m.position.z = -0.4
        m.castShadow = true
        g.add(m)
      }
      if (s.k === 'axe') return { obj: g, seen: true, free: () => geo?.dispose() }
      const rope = new THREE.Mesh(LANCE, lanceMat(0xc9a86a, 0xe8d2a0, false))
      rope.frustumCulled = false
      this.group.add(rope)
      return { obj: g, seen: true, data: rope, free: () => { geo?.dispose(); rope.material.dispose() } }
    }
    if (s.k === 'crescent') {
      const a = new Arc({ r: 1.5, half: 1.25, life: 1e9, a: FORCE.none[0], b: 0xffffff, width: 0.55, keep: 99 })
      a.mesh.material.uniforms.uT.value = 0.4
      const g = new THREE.Group()
      a.mesh.position.z = -0.9
      g.add(a.mesh)
      return { obj: g, seen: true, free: () => a.dispose() }
    }
    if (s.k === 'rock') return { obj: new THREE.Mesh(this.chunks.mesh.geometry, this.chunks.mesh.material), seen: true }
    const g = new THREE.Group()
    const k = s.k === 'orb' ? 1 : 0.55
    const core = new THREE.MeshBasicMaterial({ color: c[1] })
    const ball = new THREE.Mesh(BALL, core)
    ball.scale.setScalar(0.2 * k)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c[0], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
    halo.scale.setScalar(1.9 * k)
    g.add(ball, halo)
    return { obj: g, seen: true, free: () => { core.dispose(); halo.material.dispose() } }
  }

  // ------------------------------------------------------------------------------ states on a body

  private tickAuras(beat: boolean, focus: THREE.Vector3, radius: number, hidden: (b: Body) => boolean) {
    const live = new Set<string>()
    for (const b of [...this.w.players, ...this.w.animals]) {
      if (!b.auras.length || b.hp <= 0 || Math.hypot(b.x - focus.x, b.z - focus.z) > radius || hidden(b)) continue
      const tall = isPerson(b) ? 1.8 : SPECIES[b.sp].tall * (0.5 + 0.5 * b.age)
      const r = girth(b)
      const y = this.lifts.get(b.id) ?? this.foot(b.x, b.z)
      for (const a of b.auras) {
        const key = `${b.id}:${a.k}`
        const make = (): View | null => {
          if (a.k === 'stun') {
            const g = new THREE.Group()
            for (let i = 0; i < 3; i++) {
              const s = new THREE.Mesh(STAR, STARM)
              s.position.set(Math.sin(i * 2.094) * (0.36 + r * 0.4), 0, Math.cos(i * 2.094) * (0.36 + r * 0.4))
              g.add(s)
            }
            return { obj: g, seen: true }
          }
          if (a.k === 'ice') return { obj: new THREE.Mesh(iceGeo(), ICEM), seen: true }
          if (a.k === 'root') return { obj: new THREE.Mesh(vineGeo(), VINEM), seen: true }
          if (a.k === 'shield' || a.k === 'guard') {
            const m = new THREE.Mesh(a.k === 'guard' ? HALF : BALL, shellMat(0xffb83a, 0xfff2c0))
            m.renderOrder = 6
            return { obj: m, seen: true, free: () => m.material.dispose() }
          }
          return null
        }
        let v = this.auras.get(key)
        if (!v) {
          const q = make()
          if (q) {
            v = q
            this.auras.set(key, v)
            this.group.add(v.obj)
          }
        }
        if (v) {
          live.add(key)
          const o = v.obj
          if (a.k === 'stun') {
            o.position.set(b.x, y + tall + 0.28, b.z)
            o.rotation.y = this.clock * 5
            for (const s of o.children) s.rotation.y = this.clock * 3
          } else if (a.k === 'ice') {
            const k = Math.min(1, (a.len - a.t) * 12)
            o.position.set(b.x, y - 0.05, b.z)
            o.scale.set((r + 0.34) * k, tall * 0.86 * k, (r + 0.34) * k)
            o.rotation.y = b.dir
          } else if (a.k === 'root') {
            const k = Math.min(1, (a.len - a.t) * 8) * Math.min(1, a.t * 6)
            o.position.set(b.x, y - (1 - k) * 0.6, b.z)
            o.scale.set(r + 0.24, tall * 0.62, r + 0.24)
            o.rotation.y = b.dir
          } else if (a.k === 'shield') {
            o.position.set(b.x, y + tall * 0.5, b.z)
            o.scale.set(r + 0.5, tall * 0.62, r + 0.5)
            ;((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uA1.value = 0.4 + Math.sin(this.clock * 4) * 0.06
          } else {
            o.position.set(b.x, y + tall * 0.52, b.z)
            o.rotation.y = b.dir
            o.scale.set(0.95, 1.05, 0.95)
            ;((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uA1.value = a.v > 0 ? 0.75 : 0.3
          }
        }
        if (!beat) continue
        const at = (w = 0.7) => ({ x: b.x + rnd(-r, r) * w, z: b.z + rnd(-r, r) * w })
        if (a.k === 'burn' && Math.random() < 0.55) this.fx.add({ ...at(1), y: y + rnd(0.1, tall * 0.85), vy: rnd(0.8, 1.8), life: rnd(0.3, 0.55), size: rnd(0.24, 0.5), grow: 0.3, color: C(Math.random() < 0.4 ? 0xffd257 : 0xff6a1c), a: 0.85, shape: SHAPE.flame, add: true, lit: true })
        if (a.k === 'bleed' && Math.random() < 0.16 * a.n) this.fx.add({ ...at(), y: y + rnd(0.4, tall * 0.7), vy: 0.4, life: 0.6, size: rnd(0.08, 0.14), color: C(0xc01f30), shape: SHAPE.drop, grav: 9, floor: y + 0.03 })
        if (a.k === 'mend' && Math.random() < 0.4) this.fx.add({ ...at(1.3), y: y + rnd(0.1, 1), vy: rnd(0.7, 1.5), life: 0.8, size: rnd(0.12, 0.22), color: C(Math.random() < 0.5 ? 0xb8ec6a : 0xf6ffcc), shape: SHAPE.star, add: true, lit: true, rise: 0.2 })
        if (a.k === 'glow' && Math.random() < 0.16) this.fx.add({ ...at(1.4), y: y + rnd(0.3, tall), vy: rnd(0.2, 0.6), life: rnd(1, 1.8), size: rnd(0.07, 0.15), color: C(Math.random() < 0.5 ? 0xffe2a0 : 0xbfe8ff), shape: SHAPE.dot, add: true, lit: true, rise: 0.3 })
        if (a.k === 'chill' && Math.random() < 0.2 * a.n) this.fx.add({ ...at(1.2), y: y + rnd(0.2, tall), vy: -0.5, life: 0.7, size: rnd(0.12, 0.22), rot: rnd(0, 3), color: C(0xcff4ff), shape: SHAPE.star, add: true, lit: true })
        if (a.k === 'haste' && b.speed > 1 && Math.random() < 0.7) this.fx.add({ ...at(), y: y + rnd(0.1, 1.2), life: 0.3, size: rnd(0.3, 0.5), grow: 0.3, color: C(0xe0fff6), a: 0.35, shape: SHAPE.puff, lit: true })
        if (a.k === 'might' && Math.random() < 0.3) this.fx.add({ ...at(1.2), y: y + 0.1, vy: rnd(1, 2.2), life: 0.5, size: rnd(0.2, 0.36), grow: 0.2, color: C(0xff5a3a), a: 0.7, shape: SHAPE.flame, add: true, lit: true })
        if ((a.k === 'slow' || a.k === 'weak') && Math.random() < 0.12) this.fx.add({ ...at(1.1), y: y + tall * 0.6, vy: -0.8, life: 0.6, size: 0.18, color: C(0x7a6a9a), a: 0.6, shape: SHAPE.drop })
      }
    }
    for (const [k, v] of this.auras) if (!live.has(k)) {
      if (k.endsWith(':ice')) this.motes(16, () => ({ x: v.obj.position.x + rnd(-0.4, 0.4), y: v.obj.position.y + rnd(0.1, 1.5), z: v.obj.position.z + rnd(-0.4, 0.4), vx: rnd(-3, 3), vy: rnd(0, 3.5), vz: rnd(-3, 3), life: rnd(0.4, 0.8), size: rnd(0.1, 0.22), rot: rnd(0, 6), spin: rnd(-9, 9), color: C(0xcdf4ff), shape: SHAPE.chip, grav: 10, lit: true }))
      this.group.remove(v.obj)
      v.free?.()
      this.auras.delete(k)
    }
  }
}

// ---------------------------------------------------------------------------------- shapes and paints

const BALL = new THREE.IcosahedronGeometry(1, 6)
/** Points along a streak. */
const STREAK = 12
const HALF = new THREE.SphereGeometry(1, 14, 10, Math.PI * 0.02, Math.PI * 0.96, 0.5, 2.1)
const TUBE = new THREE.CylinderGeometry(1, 0.8, 1, 18, 6, true).translate(0, 0.5, 0)
const TOOL = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.5, gloss: true, key: 'tool' })
const STARM = new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide })
const STAR = (() => {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.055 : 0.13
    const a = (i / 10) * 6.283
    if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else s.moveTo(Math.sin(a) * r, Math.cos(a) * r)
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false })
})()
const ICEM = stylize(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.62, emissive: 0x2a8ae0, emissiveIntensity: 0.4, depthWrite: false }), { rim: 1.6, key: 'iceblock' })
let ICE: THREE.BufferGeometry | null = null
function iceGeo() {
  if (ICE) return ICE
  const g = new Geo()
  const rng = mulberry(3)
  g.hull(boulder(rng, 0.95, 1.05, 0.95, 7), (_x, y, _z, nx, ny, nz) => ramp(mix(C(0x5fbcf2), C(0xe2fbff), clamp(y)), 0.52 + ny * 0.2 + nx * 0.14 + nz * 0.08))
  return (ICE = g.build())
}
/** A clod of sand, a ball of snow, a pot with a burning rag. They share the shape of a stone. */
const CLOD = stylize(lambert({ side: THREE.DoubleSide, color: new THREE.Color(1.9, 1.25, 0.95) }), { rim: 0.4, key: 'bang' })
const WHITE = new THREE.Color(1.75, 1.78, 2.05)
const SNOWM = stylize(lambert({ side: THREE.DoubleSide, color: WHITE }), { rim: 0.5, key: 'bang' })
const POT = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.4, gloss: true, key: 'tool' })
let POTG: THREE.BufferGeometry | null = null
function potGeo() {
  return (POTG ??= firepot().build())
}
const VINEM = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.4, key: 'bang' })
let VINE: THREE.BufferGeometry | null = null
function vineGeo() {
  if (VINE) return VINE
  const g = new Geo()
  // Rope thrown about the legs, wound three times and knotted.
  const p = (a: number, y: number, r: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r]
  for (const [y, lean, turn] of [[0.2, 0.09, 0.3], [0.42, -0.1, 1.9], [0.62, 0.08, 4]]) {
    const pts = Array.from({ length: 15 }, (_, i): V3 => p(turn + (i / 14) * 6.283, y + Math.sin((i / 14) * 6.283) * lean, 1 + Math.sin(i * 2.3) * 0.03))
    g.loft(pts.map((q) => ({ p: q, r: 0.075 })), 6, ramp(C(0xd9b67a), 0.55), { along: true, flat: true })
  }
  for (const k of [-0.35, 0.3]) g.loft([{ p: p(k, 0.45, 1.02), r: 0.07 }, { p: p(k * 1.6, 0.2, 1.35), r: 0.06 }, { p: p(k * 2, -0.02, 1.8), r: 0.05 }], 6, ramp(C(0xc9a368), 0.5), { along: true, flat: true })
  return (VINE = g.build())
}
/** A round shell that shows most at its rim. */
const shellMat = (a: number, b: number) => new THREE.ShaderMaterial({
  uniforms: { uA: { value: C(a) }, uB: { value: C(b) }, uA1: { value: 1 }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform vec3 uA; uniform vec3 uB; uniform float uA1; uniform float uTime;
    void main() { float f = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.6 ); float hex = step( 0.5, fract( ( vP.y + vP.x * 0.5 ) * 4.0 + uTime * 0.5 ) ) * 0.05;
      float a = ( 0.06 + f * 0.95 + hex ) * uA1; gl_FragColor = vec4( mix( uA, uB, f ), min( 0.95, a ) );
      #include <colorspace_fragment>
    }`,
})
const pillarMat = (a: number, b: number) => new THREE.ShaderMaterial({
  uniforms: { uA: { value: C(a) }, uB: { value: C(b) }, uA1: { value: 1 }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vUv; varying float vF; ${FACING} void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vF = facing( p ); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vUv; varying float vF; uniform vec3 uA; uniform vec3 uB; uniform float uA1; uniform float uTime; ${NOISE}
    void main() { float n = vnoise( vec2( vUv.x * 14.0, vUv.y * 3.0 - uTime * 9.0 ) ); float a = pow( 1.0 - vUv.y, 1.3 ) * smoothstep( 0.0, 0.8, vF ) * ( 0.35 + 0.75 * n ) * uA1; gl_FragColor = vec4( mix( uA, uB, n ) * a, a );
      #include <colorspace_fragment>
    }`,
})
/** A strip between two points that always faces the camera. */
const LANCE = (() => {
  const g = new THREE.BufferGeometry()
  const uv: number[] = []
  const idx: number[] = []
  const n = 12
  for (let i = 0; i <= n; i++) {
    uv.push(i / n, 0, i / n, 1)
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 6), 3))
  g.setIndex(idx)
  return g
})()
const lanceMat = (a: number, b: number, glow = true) => new THREE.ShaderMaterial({
  uniforms: { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uW: { value: 0.3 }, uT: { value: 0 }, uA: { value: C(a) }, uB: { value: C(b) }, uTime: U.uTime, uGlow: { value: glow ? 1 : 0 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `uniform vec3 uFrom; uniform vec3 uTo; uniform float uW; uniform float uGlow; varying vec2 vUv;
    void main() { vUv = uv; vec4 a = viewMatrix * vec4( uFrom, 1.0 ); vec4 b = viewMatrix * vec4( uTo, 1.0 ); vec4 p = mix( a, b, uv.x ); vec2 d = normalize( b.xy - a.xy + 1e-4 );
      float w = uW * mix( 1.0, 0.35 + 0.65 * sqrt( clamp( uv.x * 6.0, 0.0, 1.0 ) ), uGlow ); p.xy += vec2( -d.y, d.x ) * ( uv.y - 0.5 ) * 2.0 * w; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vUv; uniform float uT; uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uGlow; ${NOISE}
    void main() { float s = 1.0 - abs( vUv.y - 0.5 ) * 2.0; float n = vnoise( vec2( vUv.x * 9.0 - uTime * 14.0, vUv.y * 3.0 ) );
      float core = smoothstep( 0.55, 0.9, s ); float a = mix( 1.0, ( smoothstep( 0.0, 0.7, s ) * ( 0.45 + 0.4 * n ) + core ) * ( 1.0 - uT ) * smoothstep( 1.0, 0.86, vUv.x ), uGlow );
      if ( a < 0.01 ) discard; gl_FragColor = vec4( mix( uA, uB, mix( s, core, uGlow ) ), min( 1.0, a ) );
      #include <colorspace_fragment>
    }`,
})
const TWIST = (() => {
  const g = new THREE.BufferGeometry()
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const [ribs, n] = [6, 26]
  for (let k = 0; k < ribs; k++) {
    const o = pos.length / 3
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const a = (k / ribs) * 6.283 + t * 6.4
      const r = 0.34 + 1.5 * t ** 1.25
      const h = 0.55 + t * 0.75
      const y = t * 5.6
      for (const s of [0, 1]) {
        pos.push(Math.sin(a) * r * (1 - s * 0.08), y + (s - 0.5) * h, Math.cos(a) * r * (1 - s * 0.08))
        uv.push(t + k * 3, s)
      }
      if (i < n) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2)
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
})()
const twisterMat = (a: number, b: number) => new THREE.ShaderMaterial({
  uniforms: { uA: { value: C(a) }, uB: { value: C(b) }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying float vF; ${FACING} void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vF = facing( p ); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vUv; varying float vF; uniform vec3 uA; uniform vec3 uB; uniform float uTime; ${NOISE}
    void main() { float t = fract( vUv.x ); float n = vnoise( vec2( vUv.x * 9.0 - uTime * 5.0, vUv.y * 2.4 ) ) * 0.7 + vnoise( vec2( vUv.x * 22.0 - uTime * 9.0, vUv.y * 5.0 ) ) * 0.3;
      float s = sin( vUv.y * 3.14159 ); float a = smoothstep( 0.18, 0.42, n * s + 0.12 ) * smoothstep( 1.0, 0.55, t ) * smoothstep( 0.0, 0.05, t ) * smoothstep( 0.02, 0.4, vF ); if ( a < 0.02 ) discard;
      gl_FragColor = vec4( mix( uA * 0.85, uB, smoothstep( 0.4, 0.8, n ) * ( 1.1 - t * 0.5 ) ), a * 0.92 );
      #include <colorspace_fragment>
    }`,
})
/** Strips along points that always face whoever looks, soft at both sides. */
function ribbons(lines: { pts: THREE.Vector3[]; w: number }[]) {
  const pos: number[] = []
  const tan: number[] = []
  const uv: number[] = []
  const wide: number[] = []
  const idx: number[] = []
  for (const { pts, w } of lines) {
    const o = pos.length / 3
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      for (const s of [-1, 1]) {
        pos.push(p.x, p.y, p.z)
        tan.push(b.x - a.x, b.y - a.y, b.z - a.z)
        uv.push(i / (pts.length - 1), s)
        wide.push(w)
      }
      if (i < pts.length - 1) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2)
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aW', new THREE.Float32BufferAttribute(wide, 1))
  g.setIndex(idx)
  return g
}
const zapMat = (a: number, b: number) => new THREE.ShaderMaterial({
  uniforms: { uA: { value: C(a) }, uB: { value: C(b) }, uA1: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `attribute vec3 aTan; attribute float aW; varying vec2 vUv;
    void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vec2 d = normalize( ( modelViewMatrix * vec4( aTan, 0.0 ) ).xy + 1e-5 ); p.xy += vec2( -d.y, d.x ) * uv.y * aW; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vUv; uniform vec3 uA; uniform vec3 uB; uniform float uA1;
    void main() { float s = 1.0 - abs( vUv.y ); float core = smoothstep( 0.8, 0.92, s ); float a = ( pow( s, 2.6 ) * 0.7 + core ) * uA1; if ( a < 0.01 ) discard; gl_FragColor = vec4( mix( uA, uB, core ), min( 1.0, a ) );
      #include <colorspace_fragment>
    }`,
})
export type { Mark }
