// Doors of mist: an arch of roots that comes up out of the ground of the first island every evening,
// and what hangs in it and in the four on the other side. Its middle has the colour of the place behind it.

import * as THREE from 'three'
import { ajar, doors, leads, type Door } from '../sim/gates.ts'
import { GATE_HALF } from '../sim/lands.ts'
import { clamp, smoothstep } from '../sim/rng.ts'
import type { World } from '../sim/world.ts'
import { gateTree } from './decor-mist.ts'
import { SHAPE, type Fx } from './fx.ts'
import { C } from './geo.ts'
import type { Light } from './houses.ts'
import { glowTexture, lambert, stylize, U } from './style.ts'

const { cos, sin, hypot, random } = Math
/** The air of the place behind: home, red leaves, fresh cut wood, dust of stone, cold dew. */
const FAR = [0xd6e87c, 0xff7d58, 0xffb867, 0x6fdcff, 0xcdd2ff]
const VIOLET = [C(0xb48cff), C(0x8f7dff), C(0xf0c4ff), C(0x7fd4ff)]

interface Veil {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
}

export class GateView {
  readonly group = new THREE.Group()
  readonly lights: Light[] = []
  /** How close one is to one of them: 0 far away, 1 in it. */
  near = 0
  /** Metres to the nearest one, and how far open it is. */
  far = Infinity
  private readonly w: World
  private readonly fx: Fx
  private readonly veils = new Map<number, Veil>()
  private arch: THREE.Mesh | null = null
  private key = ''
  private due = 0
  private readonly bark = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, hole: true, gloss: true, rim: 0.3 })
  private readonly sheet = new THREE.PlaneGeometry(4.3, 4.7).translate(0, 2.3, 0)
  private readonly disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)

  constructor(w: World, fx: Fx) {
    this.w = w
    this.fx = fx
  }

  private veil(n: number): Veil {
    let v = this.veils.get(n)
    if (v) return v
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, uCloud: U.uCloud, uFar: { value: new THREE.Color() }, uK: { value: 0 }, uDark: { value: 0 }, uNear: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uCloud; uniform vec3 uFar; uniform float uK; uniform float uDark; uniform float uNear; varying vec2 vP;
        void main() {
          float up = max( 0.0, vP.y - 1.5 ) / 2.95;
          float wide = 1.86 * sqrt( max( 0.0, 1.0 - up * up ) );
          float edge = wide - abs( vP.x );
          float inside = smoothstep( 0.0, 0.55, edge ) * smoothstep( - 0.05, 0.5, vP.y );
          if ( inside * uK < 0.004 ) discard;
          vec2 q = ( vP - vec2( 0.0, 1.95 ) ) * vec2( 1.0, 0.82 );
          float r = length( q );
          float a = atan( q.y, q.x ) / 6.28318;
          // Everything in it goes round and in.
          float n1 = texture2D( uCloud, vec2( a + r * 0.42 + uTime * 0.045, r * 0.24 + uTime * 0.07 ) ).r;
          float n2 = texture2D( uCloud, q * 0.17 + vec2( uTime * 0.021, - uTime * 0.043 ) ).r;
          float n3 = texture2D( uCloud, vec2( a * 2.0 - r * 0.7 + uTime * 0.09, r * 0.5 + uTime * 0.12 ) ).r;
          float n = smoothstep( 0.36, 0.68, n1 * 0.5 + n2 * 0.28 + n3 * 0.22 );
          float open = smoothstep( 1.75, 0.1, r + ( n - 0.5 ) * 0.8 );
          vec3 c = mix( vec3( 0.20, 0.11, 0.55 ), vec3( 0.62, 0.42, 1.0 ), n );
          c = mix( c, mix( uFar, vec3( 1.0 ), 0.25 + 0.3 * n ), open * ( 0.55 + 0.4 * n ) );
          c += vec3( 0.75, 0.6, 1.0 ) * smoothstep( 0.62, 0.16, edge ) * ( 0.35 + 0.5 * n3 );
          float alpha = inside * uK * clamp( 0.5 + 0.42 * n + 0.3 * open, 0.0, 0.96 );
          gl_FragColor = vec4( c * mix( 0.98, 1.2, uDark ) * ( 1.0 + uNear * 0.3 ), alpha );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.Mesh(this.sheet, mat)
    mesh.renderOrder = 5
    const pool = new THREE.Mesh(this.disc, new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    pool.renderOrder = 4
    this.group.add(mesh, pool)
    v = { mesh, pool }
    this.veils.set(n, v)
    return v
  }

  /** The arch on the first island stands wherever tonight's door is. */
  private grow(d: Door | null, k: number) {
    const key = d ? `${d.x} ${d.z}` : ''
    if (key !== this.key) {
      this.key = key
      if (this.arch) {
        this.group.remove(this.arch)
        this.arch.geometry.dispose()
        this.arch = null
      }
      if (d) {
        const t = this.w.terrain
        const [c, s] = [cos(d.r), sin(d.r)]
        const y = t.h(d.x, d.z)
        this.arch = new THREE.Mesh(gateTree(Math.abs(Math.round(d.x * 7 + d.z)) % 97, (x, z) => t.h(d.x + x * c + z * s, d.z - x * s + z * c) - y).build(), this.bark)
        this.arch.castShadow = this.arch.receiveShadow = true
        this.arch.position.set(d.x, y, d.z)
        this.arch.rotation.y = d.r
        this.group.add(this.arch)
      }
    }
    if (!this.arch) return
    // Up out of the ground, wringing itself.
    const q = smoothstep(0, 0.85, k)
    this.arch.scale.set(0.55 + 0.45 * q, Math.max(0.01, q), 0.55 + 0.45 * q)
    this.arch.rotation.y = d!.r + (1 - q) * 0.7
  }

  update(dt: number, me: { x: number; z: number }, focus: THREE.Vector3, radius: number, dark: number) {
    const { w, fx } = this
    this.lights.length = 0
    this.near = 0
    this.far = Infinity
    const hour = w.hour
    const seen = new Set<number>()
    let home: Door | null = null
    this.due += dt
    const beat = this.due > 0.07
    if (beat) this.due = 0
    for (const d of doors(w, me.x, me.z)) {
      const own = d.land === 'home'
      const k = own ? ajar(hour) : 1
      const e = hypot(d.x - me.x, d.z - me.z)
      if (own) {
        home = d
        this.grow(d, k)
      }
      if (e * (2 - k) < this.far) this.far = e
      this.near = Math.max(this.near, k * (1 - smoothstep(1, 7.5, e)))
      const look = hypot(d.x - focus.x, d.z - focus.z)
      // It calls from far off: whatever light there is in the air drifts that way.
      if (beat && k > 0.5 && e < 62 && e > 5) for (let i = 0; i < (e < 30 ? 2 : 1); i++) {
        const a = random() * 6.283
        const r = 3 + random() * 13
        const [x, z] = [me.x + sin(a) * r, me.z + cos(a) * r]
        const [dx, dz] = [d.x - x, d.z - z]
        const l = hypot(dx, dz) || 1
        if (l < 2) continue
        const v = 1.5 + random() * 1.4
        fx.add({ x, y: w.groundY(x, z) + 0.4 + random() * 1.9, z, vx: (dx / l) * v - (dz / l) * (random() - 0.5) * 1.2, vy: 0.1 + random() * 0.2, vz: (dz / l) * v + (dx / l) * (random() - 0.5) * 1.2, life: 2.2 + random() * 1.6, size: 0.08 + random() * 0.09, grow: 0.6, color: VIOLET[Math.floor(random() * 4)], a: (0.35 + 0.5 * dark) * smoothstep(64, 40, e), shape: SHAPE.dot, add: true, lit: true, rise: 0.35 })
      }
      if (look > radius + 6 || k < 0.01) continue
      seen.add(d.n)
      const { mesh, pool } = this.veil(d.n)
      const y = w.terrain.h(d.x, d.z)
      const to = C(FAR[leads(w, d.n)])
      const u = mesh.material.uniforms
      if (!mesh.visible) u.uFar.value.copy(to)
      mesh.visible = pool.visible = true
      mesh.position.set(d.x, y - 0.12, d.z)
      mesh.rotation.y = d.r
      u.uFar.value.lerp(to, 1 - Math.exp(-dt * 0.8))
      u.uK.value = smoothstep(0.55, 1, k)
      u.uDark.value = dark
      u.uNear.value = clamp(1 - e / 6)
      const breath = 1 + sin(U.uTime.value * 1.1 + d.n) * 0.07
      pool.position.set(d.x, y + 0.12, d.z)
      pool.scale.setScalar(4.6 * breath)
      pool.material.color.copy(u.uFar.value).lerp(C(0x8a6cff), 0.55)
      pool.material.opacity = u.uK.value * (0.2 + 0.5 * dark)
      this.lights.push({ x: d.x + sin(d.r) * 0.6, y: y + 1.7, z: d.z + cos(d.r) * 0.6, kind: 'gate', id: -2000 - d.n, k: u.uK.value * breath })
      if (beat && k > 0.6) {
        // Drops of light run in from its rim.
        const a = random() * 3.6 - 0.23
        const [x, h] = [cos(a) * GATE_HALF * 0.85, 1.7 + sin(a) * 2.2]
        const c = cos(d.r)
        const s = sin(d.r)
        const v = 0.9 + random() * 0.6
        fx.add({ x: d.x + x * c + s * 0.12, y: y + Math.max(0.1, h), z: d.z - x * s + c * 0.12, vx: -x * c * v * 0.6, vy: (1.95 - h) * v * 0.6, vz: x * s * v * 0.6, life: 1.2, size: 0.09 + random() * 0.1, grow: 0.3, color: random() < 0.4 ? to : VIOLET[Math.floor(random() * 4)], a: 0.9, shape: random() < 0.3 ? SHAPE.star : SHAPE.dot, add: true, lit: true, rise: 0.25 })
      }
    }
    if (!home) this.grow(null, 0)
    for (const [n, v] of this.veils) if (!seen.has(n)) v.mesh.visible = v.pool.visible = false
  }

  /** Light that bursts out of one of them when somebody goes through. */
  burst(x: number, z: number, own: boolean) {
    const { fx, w } = this
    const y = w.groundY(x, z)
    fx.flashes.push({ x, y: y + 1.6, z, c: 0xa88cff, k: own ? 46 : 30, life: 0.9, t: 0 })
    fx.add({ x, y: y + 0.1, z, life: 0.9, size: 1.2, grow: 4, color: C(0xb99aff), a: 0.8, shape: SHAPE.ring, flat: true, add: true, lit: true })
    for (let i = 0; i < 44; i++) {
      const a = random() * 6.283
      const v = 1 + random() * 3.6
      fx.add({ x: x + sin(a) * 0.4, y: y + 0.3 + random() * 2.2, z: z + cos(a) * 0.4, vx: sin(a) * v, vy: (random() - 0.2) * 2, vz: cos(a) * v, life: 0.7 + random() * 1.1, size: 0.1 + random() * 0.2, grow: 0.3, color: VIOLET[i % 4], a: 0.95, shape: i % 3 ? SHAPE.dot : SHAPE.star, add: true, lit: true, drag: 1.8 })
    }
    for (let i = 0; i < 10; i++) fx.add({ x: x + (random() - 0.5) * 1.6, y: y + random() * 2, z: z + (random() - 0.5) * 1.6, vx: (random() - 0.5) * 1.4, vy: 0.3 + random() * 0.6, vz: (random() - 0.5) * 1.4, life: 1 + random() * 0.9, size: 0.9 + random() * 0.8, grow: 1.9, color: C(0x8f7af0), a: 0.4, shape: SHAPE.puff, drag: 1.4 })
  }
}
