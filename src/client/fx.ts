// Dust, sparks, leaves, fire, small lives in the air, and lights.

import * as THREE from 'three'
import { lerp, mulberry, smoothstep } from '../sim/rng.ts'
import type { LandId } from '../sim/land.ts'
import { LIGHT, QUAY, RED_SHORE, SNOW_SHORE } from '../sim/lands.ts'
import type { World } from '../sim/world.ts'
import { Batch } from './batch.ts'
import { C, Geo, brushed, lum, ramp, type V3 } from './geo.ts'
import type { Light } from './houses.ts'
import { afloat, levelAt } from './level.ts'
import { canvasTexture, glowTexture, lambert, stylize, U } from './style.ts'

/** Pictures on the particle sheet. */
export const SHAPE = { puff: 0, chip: 1, leaf: 2, star: 3, ring: 4, petal: 5, flame: 6, drop: 7, dot: 8, foot: 9, streak: 10 } as const
const sheet = () =>
  canvasTexture('particles', 512, 512, (c) => {
    const S = 128
    const at = (i: number, f: () => void) => {
      c.save()
      c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2)
      f()
      c.restore()
    }
    const round = (r: number, stops: [number, number][]) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
      for (const [p, a] of stops) g.addColorStop(p, `rgba(255,255,255,${a})`)
      c.fillStyle = g
      c.fillRect(-60, -60, 120, 120)
    }
    at(0, () => round(56, [[0, 0.95], [0.45, 0.72], [0.8, 0.2], [1, 0]]))
    c.fillStyle = '#fff'
    at(1, () => {
      c.beginPath()
      for (const [x, y] of [[-30, -18], [6, -34], [34, -6], [20, 28], [-22, 24]]) c.lineTo(x, y)
      c.fill()
    })
    at(2, () => {
      c.beginPath()
      c.moveTo(-46, 0)
      c.quadraticCurveTo(0, -34, 46, 0)
      c.quadraticCurveTo(0, 34, -46, 0)
      c.fill()
    })
    at(3, () => {
      c.beginPath()
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 9 : 52
        c.lineTo(Math.cos((i / 8) * 6.283) * r, Math.sin((i / 8) * 6.283) * r)
      }
      c.fill()
      round(26, [[0, 0.8], [1, 0]])
    })
    at(4, () => {
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = 13
      c.beginPath()
      c.arc(0, 0, 48, 0, 7)
      c.stroke()
      c.strokeStyle = '#fff'
      c.lineWidth = 6
      c.beginPath()
      c.arc(0, 0, 48, 0, 7)
      c.stroke()
    })
    c.fillStyle = '#fff'
    at(5, () => {
      c.beginPath()
      c.moveTo(0, 40)
      c.bezierCurveTo(-44, 0, -20, -44, 0, -26)
      c.bezierCurveTo(20, -44, 44, 0, 0, 40)
      c.fill()
    })
    at(6, () => {
      const g = c.createRadialGradient(0, 18, 0, 0, 10, 50)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.5, 'rgba(255,255,255,0.75)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, -56)
      c.bezierCurveTo(16, -22, 40, -4, 34, 24)
      c.bezierCurveTo(28, 56, -28, 56, -34, 24)
      c.bezierCurveTo(-38, 0, -12, -20, 0, -56)
      c.fill()
    })
    c.fillStyle = '#fff'
    at(7, () => {
      c.beginPath()
      c.moveTo(0, -40)
      c.bezierCurveTo(10, -14, 24, 0, 24, 16)
      c.bezierCurveTo(24, 46, -24, 46, -24, 16)
      c.bezierCurveTo(-24, 0, -10, -14, 0, -40)
      c.fill()
    })
    at(8, () => round(40, [[0, 1], [0.5, 1], [0.62, 0.2], [1, 0]]))
    at(9, () => {
      c.fillStyle = 'rgba(255,255,255,0.9)'
      c.beginPath()
      c.ellipse(0, 14, 15, 24, 0, 0, 7)
      c.fill()
      c.beginPath()
      c.ellipse(0, -14, 18, 16, 0, 0, 7)
      c.fill()
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.arc(-15 + i * 7.6, -36 + Math.abs(i - 1) * 2.6, i === 0 ? 6 : 4.4, 0, 7)
        c.fill()
      }
    })
    at(10, () => {
      const g = c.createLinearGradient(-56, 0, 56, 0)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, 'rgba(255,255,255,1)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.beginPath()
      c.ellipse(0, 0, 56, 5, 0, 0, 7)
      c.fill()
    })
  })

export interface Mote {
  x: number
  y: number
  z: number
  vx?: number
  vy?: number
  vz?: number
  life: number
  size: number
  /** Size at the end, as a share of the first. */
  grow?: number
  rot?: number
  spin?: number
  color: THREE.Color
  a?: number
  /** Share of the life spent appearing. */
  rise?: number
  shape: number
  drag?: number
  grav?: number
  /** Lies on the ground instead of facing the camera. */
  flat?: boolean
  add?: boolean
  floor?: number
  /** Not darkened at night. */
  lit?: boolean
  t?: number
}

/** Where gulls keep circling: x, z and how wide, from the middle of an island. */
const GULLS: Partial<Record<LandId, [number, number, number][]>> = {
  home: [[6, 96, 17], [-30, 88, 22], [40, 84, 24], [70, 40, 26], [-88, 30, 20], [-4, 104, 14]],
  port: [[QUAY.x1 + 6, -6, 17], [QUAY.x1 + 2, 16, 21], [QUAY.x1 - 6, 2, 13], [LIGHT.x, LIGHT.z, 15], [QUAY.x1 + 18, 4, 24], [QUAY.x1 + 4, -20, 16]],
  red: [[RED_SHORE.x - 6, RED_SHORE.z, 18], [RED_SHORE.x - 12, RED_SHORE.z + 14, 22]],
  snow: [[SNOW_SHORE.x, SNOW_SHORE.z + 8, 18], [SNOW_SHORE.x + 14, SNOW_SHORE.z + 12, 22]],
}
/** Islands where something flutters over flowers by day and glows by night. */
const MILD = new Set<LandId | undefined>(['home', 'port', 'mist'])
const MAX = 900
class Cloud {
  readonly mesh: THREE.Mesh
  readonly list: Required<Mote>[] = []
  private readonly geo = new THREE.InstancedBufferGeometry()
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  private readonly c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  constructor(add: boolean, light: THREE.IUniform) {
    const g = this.geo
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [n, q] of [['iPos', this.a], ['iTint', this.b], ['iForm', this.c]] as const) {
      q.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute(n, q)
    }
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: sheet() }, uLight: light }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iPos; attribute vec4 iTint; attribute vec4 iForm; varying vec2 vUv; varying vec4 vTint; varying float vLit;
        void main() {
          float s = sin( iForm.x ), c = cos( iForm.x );
          vec2 q = mat2( c, s, -s, c ) * position.xy * iPos.w;
          vec2 cell = vec2( mod( iForm.y, 4.0 ), floor( iForm.y / 4.0 ) );
          vUv = ( cell + vec2( position.x * 0.49 + 0.5, 0.5 - position.y * 0.49 ) ) / 4.0;
          vUv.y = 1.0 - vUv.y;
          vTint = iTint; vLit = iForm.w;
          vec4 p;
          if ( iForm.z > 0.5 ) p = viewMatrix * vec4( iPos.x + q.x, iPos.y, iPos.z - q.y, 1.0 );
          else { p = viewMatrix * vec4( iPos.xyz, 1.0 ); p.xy += q; }
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uLight; varying vec2 vUv; varying vec4 vTint; varying float vLit;
        void main() {
          float a = texture2D( uMap, vUv ).a * vTint.a;
          if ( a < 0.004 ) discard;
          gl_FragColor = vec4( vTint.rgb * mix( uLight, vec3( 1.0 ), vLit ), a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = add ? 6 : 5
  }
  update(dt: number) {
    let n = 0
    for (const p of this.list) {
      p.t += dt
      if (p.t >= p.life) continue
      const k = Math.exp(-p.drag * dt)
      p.vx *= k
      p.vy = p.vy * k - p.grav * dt
      p.vz *= k
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.y < p.floor) {
        p.y = p.floor
        p.vy *= -0.3
        p.vx *= 0.6
        p.vz *= 0.6
        p.spin *= 0.4
      }
      p.rot += p.spin * dt
      this.list[n] = p
      const q = p.t / p.life
      const alpha = p.a * Math.min(1, p.rise > 0 ? q / p.rise : 1) * (1 - smoothstep(0.55, 1, q))
      this.a.setXYZW(n, p.x, p.y, p.z, p.size * lerp(1, p.grow, q) * 0.5)
      this.b.setXYZW(n, p.color.r, p.color.g, p.color.b, alpha)
      this.c.setXYZW(n, p.rot, p.shape, p.flat ? 1 : 0, p.lit ? 1 : 0)
      n++
    }
    this.list.length = n
    this.geo.instanceCount = n
    this.mesh.visible = n > 0
    for (const q of [this.a, this.b, this.c]) {
      q.clearUpdateRanges()
      q.addUpdateRange(0, n * 4)
      q.needsUpdate = true
    }
  }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
/** Each kind of light: how strong, its colour, how wide the glow round it is, and how far it reaches where that is not the usual. */
const SHINE: Record<Light['kind'], [k: number, c: number, size: number, far?: number]> = {
  lamp: [13, 0xffc070, 1.9], fire: [20, 0xff9440, 3], furnace: [9, 0xff9440, 3], rune: [7, 0x6ff5dc, 1.5],
  sun: [108, 0xffb668, 0, 34], moon: [15, 0x9fc4ff, 2.2, 15], glow: [9, 0xb8d8ff, 1.7], ember: [6, 0xff8a3a, 1.2, 9], gate: [24, 0x9c80ff, 0, 17],
}

export class Fx {
  readonly group = new THREE.Group()
  private readonly solid: Cloud
  private readonly glow: Cloud
  private readonly world: World
  readonly light = { value: new THREE.Color(1, 1, 1) }
  private readonly lamps: THREE.PointLight[] = []
  private readonly halos: THREE.Sprite[] = []
  /** Eyes used to the dark: what is close can be made out. */
  private readonly eyes = new THREE.PointLight(0xb9ccff, 0, 12, 1.1)
  private readonly fireflies: THREE.Points
  private readonly flySeeds: number[] = []
  private readonly butterflies: THREE.InstancedMesh
  private readonly gulls: THREE.InstancedMesh
  private readonly piles: Batch
  private readonly graves: Batch
  private readonly beams: THREE.InstancedMesh
  private clock = 0
  private due = 0
  hoverPile = -1

  constructor(world: World) {
    this.world = world
    this.solid = new Cloud(false, this.light)
    this.glow = new Cloud(true, this.light)
    this.group.add(this.solid.mesh, this.glow.mesh)
    // A fixed number of lights, so that shaders are built once.
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffa04a, 0, 13, 1.35)
      l.position.set(0, -50, 0)
      this.lamps.push(l)
      this.group.add(l)
    }
    this.group.add(this.eyes)
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa04a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }))
      s.renderOrder = 4
      this.halos.push(s)
      this.group.add(s)
    }
    const n = 70
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    for (let i = 0; i < n * 4; i++) this.flySeeds.push(Math.random())
    this.fireflies = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), color: 0xd9ff8a, size: 0.34, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.fireflies.frustumCulled = false
    this.group.add(this.fireflies)
    this.butterflies = this.makeButterflies()
    this.gulls = this.makeGulls()
    this.group.add(this.butterflies, this.gulls)
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { fx: true, rim: 0.5, key: 'pile' })
    this.piles = new Batch(sack(0xb98a5a).build(), mat, true, 40)
    this.graves = new Batch(grave().build(), mat, true, 12)
    const beam = new THREE.CylinderGeometry(0.34, 0.46, 7, 16, 1, true).translate(0, 3.5, 0)
    this.beams = new THREE.InstancedMesh(beam, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; varying float vF; void main() { vUv = uv; vec4 p = modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); vF = abs( dot( normalize( ( modelViewMatrix * vec4( position.x, 0.0, position.z, 0.0 ) ).xz ), normalize( p.xz ) ) ); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vUv; varying float vF; uniform float uTime; void main() { float a = pow( 1.0 - vUv.y, 1.8 ) * smoothstep( 0.05, 0.95, vF ) * ( 0.42 + 0.1 * sin( uTime * 2.0 + vUv.y * 9.0 ) ); gl_FragColor = vec4( vec3( 0.42, 0.78, 1.0 ) * a, a ); }',
    }), 12)
    this.beams.frustumCulled = false
    this.group.add(this.piles.mesh, this.graves.mesh, this.beams)
  }

  add(m: Mote) {
    const c = m.add ? this.glow : this.solid
    if (c.list.length >= MAX) return
    c.list.push({ vx: 0, vy: 0, vz: 0, grow: 1, rot: 0, spin: 0, a: 1, rise: 0, drag: 0, grav: 0, flat: false, add: false, floor: -99, lit: false, t: 0, ...m })
  }

  // ------------------------------------------------------------- one-off effects

  dust(x: number, z: number, n: number, color: THREE.Color, size = 0.5, speed = 1.2) {
    if (afloat(this.world, x, z)) return this.spray(x, z, n, size, speed)
    const y = levelAt(this.world, x, z)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const v = rnd(0.3, 1) * speed
      this.add({ x: x + Math.sin(a) * 0.15, y: y + 0.1, z: z + Math.cos(a) * 0.15, vx: Math.sin(a) * v, vy: rnd(0.2, 0.8), vz: Math.cos(a) * v, life: rnd(0.45, 0.85), size: size * rnd(0.6, 1.1), grow: 2, color, a: 0.5, shape: SHAPE.puff, drag: 2.6 })
    }
  }
  /** What dust is on land. */
  private spray(x: number, z: number, n: number, size: number, speed: number) {
    const y = this.world.tide() + 0.08
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const v = rnd(0.3, 1) * speed
      const drop = i % 2 > 0
      this.add({ x: x + Math.sin(a) * 0.2, y, z: z + Math.cos(a) * 0.2, vx: Math.sin(a) * v, vy: drop ? rnd(1.2, 3) * (0.6 + speed * 0.3) : rnd(0.2, 0.7), vz: Math.cos(a) * v, life: rnd(0.4, 0.8), size: drop ? rnd(0.07, 0.17) : size * rnd(0.5, 1), grow: drop ? 0.7 : 1.8, color: C(0xecf6ff), a: drop ? 0.85 : 0.4, shape: drop ? SHAPE.dot : SHAPE.puff, drag: drop ? 0.4 : 2.6, grav: drop ? 9 : 0 })
    }
  }
  /** A column of water thrown up. `r` is how wide. */
  fountain(x: number, z: number, r: number) {
    const y = this.world.tide() + 0.05
    const c = C(0xeef8ff)
    const up = Math.sqrt(r)
    for (const [d, k] of [[0.9, 1], [1.4, 0.6]]) this.add({ x, y, z, life: d, size: r * 0.7, grow: 3.4 * k + 0.6, color: c, a: 0.5 * k, shape: SHAPE.ring, flat: true })
    for (let i = 0; i < 12 + r * 12; i++) {
      const a = Math.random() * 6.283
      const v = rnd(0.2, 1.6) * up
      this.add({ x: x + Math.sin(a) * r * 0.25, y, z: z + Math.cos(a) * r * 0.25, vx: Math.sin(a) * v, vy: rnd(2.2, 6) * up, vz: Math.cos(a) * v, life: rnd(0.5, 1.05), size: rnd(0.08, 0.24) * up, grow: 0.7, color: c, a: 0.9, shape: i % 3 ? SHAPE.dot : SHAPE.drop, grav: 10, drag: 0.3 })
    }
    for (let i = 0; i < 4 + r * 4; i++) this.add({ x: x + rnd(-r, r) * 0.4, y: y + 0.1, z: z + rnd(-r, r) * 0.4, vx: rnd(-1, 1), vy: rnd(0.6, 2.4) * up, vz: rnd(-1, 1), life: rnd(0.5, 0.9), size: rnd(0.5, 1) * up, grow: 1.9, color: c, a: 0.42, shape: SHAPE.puff, drag: 2.2, grav: 2 })
  }
  /** The breath of something enormous: a tall column of mist that the air takes away. */
  blow(x: number, z: number) {
    const y = this.world.tide() + 0.4
    this.fountain(x, z, 2.4)
    for (let i = 0; i < 46; i++) {
      const late = i / 46
      const up = lerp(13, 6, late)
      this.add({ x: x + rnd(-0.4, 0.4), y: y + late * 1.5, z: z + rnd(-0.4, 0.4), vx: rnd(-1.1, 1.1), vy: up * rnd(0.75, 1.1), vz: rnd(-1.1, 1.1), life: rnd(1.4, 2.8), size: rnd(0.7, 1.3), grow: 3.2, color: C(0xf4f8ff), a: 0.5, shape: SHAPE.puff, drag: 1.5, grav: 1.6 })
    }
    for (let i = 0; i < 40; i++) this.add({ x: x + rnd(-0.5, 0.5), y: y + 3 + rnd(0, 4), z: z + rnd(-0.5, 0.5), vx: rnd(-2.4, 2.4), vy: rnd(1, 6), vz: rnd(-2.4, 2.4), life: rnd(0.9, 1.7), size: rnd(0.08, 0.2), grow: 0.8, color: C(0xffffff), a: 0.85, shape: SHAPE.dot, grav: 8 })
  }
  chips(x: number, y: number, z: number, n: number, color: THREE.Color, dir = 0, force = 2.6, shape: number = SHAPE.chip) {
    const floor = levelAt(this.world, x, z) + 0.03
    for (let i = 0; i < n; i++) {
      const a = dir + rnd(-1.1, 1.1)
      const v = rnd(0.4, 1) * force
      this.add({ x, y, z, vx: Math.sin(a) * v, vy: rnd(1, 3), vz: Math.cos(a) * v, life: rnd(0.5, 0.95), size: rnd(0.07, 0.15), rot: rnd(0, 6), spin: rnd(-12, 12), color: lum(color, rnd(0.85, 1.2)), shape, grav: 9, floor })
    }
  }
  leaves(x: number, y: number, z: number, n: number, color: THREE.Color, r = 1) {
    const floor = this.world.groundY(x, z) + 0.03
    for (let i = 0; i < n; i++) this.add({ x: x + rnd(-r, r), y: y + rnd(-r, r) * 0.5, z: z + rnd(-r, r), vx: rnd(-0.7, 0.9), vy: rnd(-0.2, 0.7), vz: rnd(-0.6, 0.7), life: rnd(1.1, 2.4), size: rnd(0.12, 0.22), rot: rnd(0, 6), spin: rnd(-4, 4), color: lum(color, rnd(0.8, 1.2)), shape: SHAPE.leaf, grav: 1.4, drag: 0.9, floor })
  }
  sparkle(x: number, y: number, z: number, n: number, color: THREE.Color, r = 0.4) {
    for (let i = 0; i < n; i++) this.add({ x: x + rnd(-r, r), y: y + rnd(-r, r), z: z + rnd(-r, r), vy: rnd(0.3, 1), life: rnd(0.5, 1), size: rnd(0.14, 0.32), grow: 0.2, rot: rnd(0, 1.6), color, shape: SHAPE.star, add: true, lit: true, rise: 0.2 })
  }
  splash(x: number, y: number, z: number, n: number, force = 1) {
    const c = C(0xe8fbff)
    this.add({ x, y: y + 0.03, z, life: 0.8, size: 0.5 * force + 0.2, grow: 3, color: c, a: 0.6, shape: SHAPE.ring, flat: true })
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      this.add({ x, y: y + 0.05, z, vx: Math.sin(a) * rnd(0.3, 1.3) * force, vy: rnd(1, 2.4) * force, vz: Math.cos(a) * rnd(0.3, 1.3) * force, life: rnd(0.3, 0.55), size: rnd(0.07, 0.15), color: c, a: 0.85, shape: SHAPE.dot, grav: 9 })
    }
  }
  click(x: number, z: number, color: number) {
    const y = Math.max(this.world.groundY(x, z), this.world.tide()) + 0.09
    this.add({ x, y, z, life: 0.45, size: 1.05, grow: 0.35, color: C(color), a: 0.95, shape: SHAPE.ring, flat: true, lit: true })
    this.add({ x, y, z, life: 0.32, size: 0.3, grow: 0.6, color: C(color), a: 0.9, shape: SHAPE.dot, flat: true, lit: true })
  }
  footprint(x: number, z: number, dir: number, left: boolean) {
    const k = left ? 0.09 : -0.09
    this.add({ x: x + Math.cos(dir) * k, y: this.world.terrain.h(x, z) + 0.035, z: z - Math.sin(dir) * k, life: 9, size: 0.36, rot: dir + Math.PI, color: C(0x8d6c45), a: 0.4, shape: SHAPE.foot, flat: true })
  }
  impact(x: number, y: number, z: number, color: number) {
    this.add({ x, y, z, life: 0.22, size: 0.5, grow: 2.2, color: C(color), a: 0.9, shape: SHAPE.star, add: true, lit: true, rot: rnd(0, 1) })
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * 6.283
      this.add({ x, y, z, vx: Math.sin(a) * 3, vy: rnd(-0.6, 2.4), vz: Math.cos(a) * 3, life: 0.3, size: rnd(0.08, 0.14), grow: 0.3, color: C(color), shape: SHAPE.dot, drag: 3, lit: true })
    }
  }
  /** Lights that burn for a moment. They take the lamps of whatever is less bright. */
  readonly flashes: { x: number; y: number; z: number; c: number; k: number; life: number; t: number }[] = []

  // -------------------------------------------------------------- always going on

  update(dt: number, focus: THREE.Vector3, radius: number, dark: number, lights: Light[], torches: THREE.Vector3[]) {
    this.clock += dt
    const t = this.clock
    // Fires burn, smoke rises.
    this.due += dt
    const beat = this.due > 0.05
    if (beat) this.due = 0
    const near = lights.filter((l) => Math.hypot(l.x - focus.x, l.z - focus.z) < radius + 6)
    if (beat) for (const l of near) {
      if (l.kind !== 'fire' && l.kind !== 'furnace') continue
      const big = l.kind === 'fire'
      for (let i = 0; i < (big ? 2 : 1); i++) this.add({ x: l.x + rnd(-0.12, 0.12), y: l.y - (big ? 0.32 : 0.12), z: l.z + rnd(-0.12, 0.12), vy: rnd(0.8, 1.7) * (big ? 1 : 0.6), vx: rnd(-0.1, 0.16), life: rnd(0.35, 0.65), size: rnd(0.3, 0.5) * (big ? 1 : 0.6), grow: 0.35, color: Math.random() < 0.4 ? C(0xffd257) : C(0xff7a2a), a: 0.85, shape: SHAPE.flame, add: true, lit: true, rise: 0.12 })
      if (Math.random() < 0.18) this.add({ x: l.x + rnd(-0.1, 0.1), y: l.y, z: l.z, vy: rnd(1, 2), vx: rnd(-0.3, 0.5), vz: rnd(-0.3, 0.3), life: rnd(0.8, 1.7), size: 0.055, color: C(0xffb648), shape: SHAPE.dot, add: true, lit: true, drag: 0.4 })
      if (Math.random() < 0.13) this.add({ x: l.x, y: l.y + (big ? 0.7 : 1.7), z: l.z - (big ? 0 : 0.5), vy: rnd(0.5, 0.8), vx: 0.25, life: rnd(2, 3.4), size: 0.45, grow: 3.2, color: C(0xc9ccd0), a: 0.17, shape: SHAPE.puff, rise: 0.25 })
    }
    if (beat) for (const torch of torches) {
      this.add({ x: torch.x, y: torch.y, z: torch.z, vy: rnd(0.6, 1.2), life: rnd(0.25, 0.42), size: rnd(0.22, 0.36), grow: 0.3, color: Math.random() < 0.4 ? C(0xffd257) : C(0xff7a2a), a: 0.9, shape: SHAPE.flame, add: true, lit: true, rise: 0.15 })
      if (Math.random() < 0.12) this.add({ x: torch.x, y: torch.y, z: torch.z, vy: rnd(0.8, 1.6), vx: rnd(-0.4, 0.4), life: 0.9, size: 0.05, color: C(0xffb648), shape: SHAPE.dot, add: true, lit: true })
    }
    const all: { x: number; y: number; z: number; k: number; c: number; size: number; far?: number }[] = near.map((l) => ({ x: l.x, y: l.y, z: l.z, k: SHINE[l.kind][0] * (l.k ?? 1), c: SHINE[l.kind][1], size: SHINE[l.kind][2] * (l.k ?? 1) * (l.halo ?? 1), far: SHINE[l.kind][3] }))
    for (const q of torches) all.push({ x: q.x, y: q.y, z: q.z, k: 17, c: 0xffa04a, size: 2.2 })
    all.sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z))
    let lit = 0
    for (const f of [...this.flashes]) {
      f.t += dt
      if (f.t >= f.life || Math.hypot(f.x - focus.x, f.z - focus.z) > radius) {
        this.flashes.splice(this.flashes.indexOf(f), 1)
        continue
      }
      if (lit >= 3) continue
      const l = this.lamps[3 - lit++]
      l.position.set(f.x, f.y, f.z)
      l.color.set(f.c)
      l.distance = 13
      l.intensity = f.k * (1 - f.t / f.life) * lerp(0.55, 1, dark)
    }
    this.lamps.forEach((l, i) => {
      if (i > 3 - lit) return
      const a = all[i]
      if (!a) {
        l.intensity = 0
        return
      }
      const flick = 1 + Math.sin(t * 11 + i * 2) * 0.05 + Math.sin(t * 23 + i) * 0.04
      l.position.set(a.x, a.y + 0.35, a.z)
      l.color.set(a.c)
      l.distance = a.far ?? 13
      l.intensity = a.k * lerp(0.1, 1, dark) * flick
    })
    this.eyes.position.set(focus.x, focus.y + 3.4, focus.z)
    this.eyes.intensity = dark * 9
    this.halos.forEach((s, i) => {
      const a = all[i]
      s.visible = !!a && a.size > 0
      if (!a) return
      s.position.set(a.x, a.y, a.z)
      s.scale.setScalar(a.size * (1 + Math.sin(t * 9 + i) * 0.04))
      s.material.color.set(a.c)
      s.material.opacity = lerp(0.12, 0.5, dark)
    })
    this.drawPiles(focus, radius)
    this.air(t, focus, dark)
    this.solid.update(dt)
    this.glow.update(dt)
  }

  private drawPiles(focus: THREE.Vector3, radius: number) {
    const M = new THREE.Matrix4()
    const Q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    this.piles.n = 0
    this.graves.n = 0
    let beams = 0
    const white = new THREE.Color(1, 1, 1)
    for (const p of this.world.piles.values()) {
      if (Math.hypot(p.x - focus.x, p.z - focus.z) > radius + 8) continue
      // What lies on open water bobs up and down.
      const y = levelAt(this.world, p.x, p.z) + (afloat(this.world, p.x, p.z) ? Math.sin(U.uTime.value * 1.3 + p.id) * 0.07 - 0.08 : 0)
      M.compose(new THREE.Vector3(p.x, y, p.z), Q.setFromAxisAngle(up, (p.id * 1.7) % 6.28), new THREE.Vector3(1, 1, 1))
      // What others drop is a sack with a glint on it. One's own is marked from afar.
      const own = p.kind === 'grave' && !!p.owner
      if (p.kind === 'grave' && !own && Math.random() < 0.03) this.add({ x: p.x + rnd(-0.25, 0.25), y: y + rnd(0.3, 0.6), z: p.z + rnd(-0.25, 0.25), life: 0.6, size: 0.3, rot: rnd(0, 1.5), color: C(0xffe9a0), shape: SHAPE.star, add: true, lit: true })
      ;(own ? this.graves : this.piles).add(M, white, -9, p.id === this.hoverPile ? 1 : 0, 0)
      if (own && beams < 12) {
        this.beams.setMatrixAt(beams++, M)
        if (Math.random() < 0.06) this.add({ x: p.x + rnd(-0.4, 0.4), y: y + 0.2, z: p.z + rnd(-0.4, 0.4), vy: rnd(0.4, 0.9), life: 2.2, size: 0.1, color: C(0x7cc8ff), shape: SHAPE.dot, add: true, lit: true, rise: 0.2 })
      }
    }
    this.piles.end()
    this.graves.end()
    this.beams.count = beams
    this.beams.visible = beams > 0
    this.beams.instanceMatrix.needsUpdate = true
  }

  /** Fireflies after dark, butterflies and gulls by day. */
  private air(t: number, f: THREE.Vector3, dark: number) {
    const w = this.world
    const box = 34
    const wrap = (v: number, c: number) => ((((v - c) % box) + box * 1.5) % box) - box / 2 + c
    const fly = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute
    const sky = w.sky(f.x, f.z)
    const land = w.terrain.at(f.x, f.z)
    const mild = MILD.has(land?.id) && sky.rain < 0.35
    this.fireflies.visible = mild && dark > 0.3
    if (this.fireflies.visible) {
      const s = this.flySeeds
      for (let i = 0; i < fly.count; i++) {
        const [a, b, c, d] = [s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3]]
        const x = wrap(a * box + Math.sin(t * 0.31 + d * 9) * 1.6 + Math.sin(t * 0.9 + a * 30) * 0.4, f.x)
        const z = wrap(b * box + Math.cos(t * 0.27 + c * 9) * 1.6 + Math.cos(t * 0.8 + b * 30) * 0.4, f.z)
        const h = w.terrain.h(x, z)
        const on = Math.sin(t * (0.9 + c) + d * 20) > -0.1 && h > 0.6
        fly.setXYZ(i, x, on ? h + 0.5 + c * 1.5 + Math.sin(t * 0.7 + a * 20) * 0.3 : -99, z)
      }
      fly.needsUpdate = true
      ;(this.fireflies.material as THREE.PointsMaterial).opacity = smoothstep(0.3, 0.8, dark) * 0.95
    }
    const M = new THREE.Matrix4()
    const Q = new THREE.Quaternion()
    const E = new THREE.Euler()
    const n = this.butterflies.count
    this.butterflies.visible = mild && dark < 0.4
    for (let i = 0; i < n; i++) {
      const a = i * 2.399
      const x = wrap(i * 11.3 + Math.sin(t * 0.33 + a) * 3 + Math.sin(t * 1.3 + a * 2) * 0.5, f.x)
      const z = wrap(i * 7.7 + Math.cos(t * 0.29 + a) * 3 + Math.cos(t * 1.1 + a * 3) * 0.5, f.z)
      const h = w.terrain.h(x, z)
      const dir = Math.atan2(Math.cos(t * 0.33 + a) * 0.99, -Math.sin(t * 0.29 + a) * 0.87)
      const ok = h > 0.9
      M.compose(new THREE.Vector3(x, h + 0.75 + Math.sin(t * 1.7 + a) * 0.25 + Math.sin(t * 6 + a) * 0.07, z), Q.setFromEuler(E.set(-0.35, dir, 0)), new THREE.Vector3().setScalar(ok ? 1 : 0.0001))
      this.butterflies.setMatrixAt(i, M)
    }
    this.butterflies.instanceMatrix.needsUpdate = true
    // Over land each flock keeps to its shore. On the open sea there are none, and one notices.
    const flock = (land && GULLS[land.id]) ?? []
    this.gulls.visible = flock.length > 0 && dark < 0.6 && sky.storm < 0.5
    if (this.gulls.visible) for (let i = 0; i < this.gulls.count; i++) {
      const a = t * (0.13 + (i % 3) * 0.02) + i * 1.9
      const [cx, cz, r] = flock[i % flock.length]
      const x = land!.ox + cx + Math.cos(a) * r
      const z = land!.oz + cz + Math.sin(a) * r * 0.7
      // High ones would sail right past the camera, so they keep low, and stay off the player's head.
      const clear = smoothstep(5, 9, Math.hypot(x - f.x, z - f.z - 4))
      M.compose(new THREE.Vector3(x, 5.6 + Math.sin(t * 0.4 + i) * 1.1, z), Q.setFromEuler(E.set(0, -a, 0.32, 'YXZ')), new THREE.Vector3().setScalar(0.0001 + clear * 0.72))
      this.gulls.setMatrixAt(i, M)
    }
    this.gulls.instanceMatrix.needsUpdate = true
  }

  private makeButterflies() {
    const g = new Geo()
    const wing = (s: number) => {
      g.leaf([[0, 0, 0.02], [s * 0.1, 0, 0.09], [s * 0.135, 0, 0.03], [s * 0.09, 0, -0.01]], [0, 1, 0], C(0xffffff))
      g.leaf([[0, 0, 0.0], [s * 0.09, 0, -0.01], [s * 0.085, 0, -0.08], [s * 0.03, 0, -0.07]], [0, 1, 0], C(0xf2f2f2))
    }
    wing(1)
    wing(-1)
    g.loft([{ p: [0, 0, 0.07], r: 0.008 }, { p: [0, 0, -0.06], r: 0.007 }], 4, C(0x3a3030), { along: true })
    const mat = stylize(lambert({ side: THREE.DoubleSide }), {
      rim: 0.2, key: 'butterfly',
      edit: (s) => { s.vertexShader = s.vertexShader.replace('vec4 styled = vec4( transformed, 1.0 );', 'vec4 styled = vec4( transformed, 1.0 );\nfloat flap = 0.35 + 0.95 * abs( sin( uTime * 13.0 + instanceMatrix[3].x * 3.0 ) );\nstyled.y += abs( styled.x ) * flap; styled.x *= cos( flap );') },
    })
    const m = new THREE.InstancedMesh(g.build(), mat, 16)
    const cols = [0xffd84a, 0xffffff, 0x8ec5ff, 0xff9e7a, 0xf7b3d8]
    for (let i = 0; i < m.count; i++) m.setColorAt(i, C(cols[i % cols.length]))
    m.frustumCulled = false
    return m
  }
  private makeGulls() {
    const g = new Geo()
    const w = C(0xf8fafa)
    const e = C(0x9fb0bb)
    g.loft([{ p: [0, 0, 0.34], r: 0.02, c: C(0xf0a53a) }, { p: [0, 0.01, 0.27], r: 0.05 }, { p: [0, 0, 0.08], r: 0.085 }, { p: [0, 0, -0.18], r: 0.055 }, { p: [0, 0, -0.36], r: [0.09, 0.012], c: e }], 7, w, { along: true })
    for (const s of [-1, 1]) {
      g.leaf([[s * 0.05, 0.03, 0.13], [s * 0.42, 0.05, 0.16], [s * 0.42, 0.05, -0.03], [s * 0.05, 0.03, -0.09]], [0, 1, 0], w)
      g.leaf([[s * 0.42, 0.05, 0.16], [s * 0.92, 0.05, -0.04], [s * 0.86, 0.05, -0.12], [s * 0.42, 0.05, -0.03]], [0, 1, 0], (x) => (Math.abs(x) > 0.8 ? C(0x4a5660) : e))
    }
    const mat = stylize(lambert({ side: THREE.DoubleSide }), {
      rim: 0.2, key: 'gull',
      edit: (s) => { s.vertexShader = s.vertexShader.replace('vec4 styled = vec4( transformed, 1.0 );', 'vec4 styled = vec4( transformed, 1.0 );\nfloat beat = sin( uTime * 5.0 + instanceMatrix[3].z ) * smoothstep( -0.3, 0.6, sin( uTime * 0.6 + instanceMatrix[3].z * 0.2 ) );\nstyled.y += pow( abs( styled.x ), 1.35 ) * beat * 0.42;') },
    })
    const m = new THREE.InstancedMesh(g.build(), mat, 9)
    m.frustumCulled = false
    m.castShadow = true
    return m
  }
}

/** A tied cloth bag. */
export function sack(color: number): Geo {
  const g = new Geo()
  const c = C(color)
  const rng = mulberry(8)
  const n = 9
  const ring = (r: number, y: number, wob = 0.08): V3[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * r * (1 + (rng() - 0.5) * wob), y, Math.cos((i / n) * Math.PI * 2) * r * (1 + (rng() - 0.5) * wob)])
  const mouth = ring(0.14, 0.55, 0.3)
  g.grid([ring(0.2, 0), ring(0.29, 0.1), ring(0.27, 0.25), ring(0.15, 0.38), ring(0.064, 0.43), ring(0.064, 0.46), mouth], brushed(c, { from: 0, to: 0.5, k: 0.24 }), { loop: true, cap: [true, false] })
  g.grid([mouth, ring(0.05, 0.48)], ramp(c, 0.18), { loop: true, mid: [0, 3, 0] })
  g.grid([ring(0.07, 0.418, 0), ring(0.092, 0.428, 0), ring(0.092, 0.458, 0), ring(0.07, 0.468, 0)], brushed(C(0xb5322a), { k: 0.24 }), { loop: true })
  return g
}
function grave(): Geo {
  const g = new Geo()
  const rng = mulberry(5)
  const stone = C(0x8f8698)
  const put = (p: V3, r: number, sq: number) => {
    const pts: V3[] = []
    for (let i = 0; i < 14; i++) {
      const a = rng() * 6.283
      const y = rng() * 2 - 1
      const s = Math.sqrt(1 - y * y)
      pts.push([p[0] + Math.cos(a) * s * r, p[1] + y * r * sq, p[2] + Math.sin(a) * s * r])
    }
    g.hull(pts, (_x, _y, _z, nx, ny) => ramp(stone, 0.46 + ny * 0.3 + nx * 0.1))
  }
  put([0, 0.1, 0], 0.4, 0.4)
  put([0.03, 0.33, 0], 0.29, 0.42)
  put([-0.02, 0.52, 0.01], 0.2, 0.45)
  put([0.01, 0.67, 0], 0.12, 0.6)
  g.move(0.42, 0, 0.22, () => {
    const s = sack(0x9a6e4c)
    for (let i = 0; i < s.pos.length; i += 9) {
      const tri: V3[] = [0, 3, 6].map((k) => [s.pos[i + k], s.pos[i + k + 1], s.pos[i + k + 2]] as V3)
      g.leaf(tri, [s.nor[i], s.nor[i + 1], s.nor[i + 2]], new THREE.Color(s.col[i], s.col[i + 1], s.col[i + 2]))
    }
  }, 0.6, 0, 0, 0.8)
  return g
}
