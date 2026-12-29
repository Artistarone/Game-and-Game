// Camera, sun and moon, sky, and the colour of every hour.

import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { LandId } from '../sim/land.ts'
import { cloudTexture, TONE, U } from './style.ts'

const { max } = Math
interface Hour {
  h: number
  sun: number
  /** Strength of the sun or moon. */
  k: number
  sky: number
  ground: number
  /** Strength of light from everywhere. */
  a: number
  haze: number
  zenith: number
}
// Warm light from the sun, violet light from everywhere else.
const HOURS: Hour[] = [
  { h: 0, sun: 0xa4b4ff, k: 1.5, sky: 0x6a68d0, ground: 0x30305e, a: 1.35, haze: 0x231f4e, zenith: 0x0e0e30 },
  { h: 4.2, sun: 0xa4b4ff, k: 1.4, sky: 0x6c6ad0, ground: 0x343260, a: 1.35, haze: 0x2c2858, zenith: 0x14143c },
  { h: 5.4, sun: 0xffa680, k: 2.4, sky: 0x9088dc, ground: 0x5c4458, a: 1.4, haze: 0xe39f9c, zenith: 0x6a68b4 },
  { h: 6.6, sun: 0xffd2a4, k: 3.75, sky: 0xb8b0f2, ground: 0x8c6854, a: 1.5, haze: 0xf6c6ae, zenith: 0x8a92d2 },
  { h: 9, sun: 0xffe4be, k: 3.85, sky: 0xc2bdf6, ground: 0x8e6c58, a: 1.45, haze: 0xe2c8d6, zenith: 0x86a0dc },
  { h: 13, sun: 0xffe8c8, k: 3.9, sky: 0xc9c8f8, ground: 0x967660, a: 1.5, haze: 0xd9cde6, zenith: 0x7ba2e0 },
  { h: 16.5, sun: 0xffd29a, k: 3.8, sky: 0xc2b6f2, ground: 0x906650, a: 1.42, haze: 0xeccac6, zenith: 0x8c96d4 },
  { h: 18.6, sun: 0xff9a60, k: 3.2, sky: 0xa694e2, ground: 0x76503f, a: 1.35, haze: 0xf4aa92, zenith: 0x7c72bc },
  { h: 19.8, sun: 0xff7c74, k: 1.8, sky: 0x8074cc, ground: 0x4a3a5a, a: 1.35, haze: 0xa8709a, zenith: 0x464088 },
  { h: 21, sun: 0xa4b0ff, k: 1.4, sky: 0x6a68d0, ground: 0x34325e, a: 1.35, haze: 0x2c2757, zenith: 0x13123a },
  { h: 24, sun: 0xa4b4ff, k: 1.5, sky: 0x6a68d0, ground: 0x30305e, a: 1.35, haze: 0x231f4e, zenith: 0x0e0e30 },
]
/** What the air of an island does to the light: sun, sky, light from below, and haze are multiplied by these. */
type Tint = Record<'sun' | 'sky' | 'ground' | 'haze', readonly [number, number, number]>
const CLEAR: Tint = { sun: [1, 1, 1], sky: [1, 1, 1], ground: [1, 1, 1], haze: [1, 1, 1] }
const TINTS: Partial<Record<LandId, Tint>> = {
  red: { sun: [1.02, 0.98, 0.95], sky: [1.05, 0.95, 1.03], ground: [1.12, 0.96, 0.96], haze: [1.08, 0.84, 0.84] },
  snow: { sun: [0.98, 0.97, 1.05], sky: [0.98, 1.01, 1.06], ground: [1.02, 1.2, 1.8], haze: [0.99, 1, 1.06] },
  port: { sun: [1.02, 0.97, 0.94], sky: [0.99, 0.94, 1.05], ground: [1, 0.92, 1.12], haze: [1, 0.92, 1] },
  // Never quite day.
  mist: { sun: [0.74, 0.62, 0.92], sky: [1.02, 0.84, 1.18], ground: [1.05, 0.76, 1.7], haze: [0.78, 0.6, 1] },
}
const ca = new THREE.Color()
const cb = new THREE.Color()

export type Quality = 'low' | 'mid' | 'high'

const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'
/** Light that spills over from bright things, a soft frame, and the colour grade. */
class Finish {
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)))
  private readonly main: THREE.WebGLRenderTarget
  private readonly near: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private readonly wide: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private readonly pick: THREE.ShaderMaterial
  private readonly blur: THREE.ShaderMaterial
  private readonly last: THREE.ShaderMaterial
  constructor(samples: number) {
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples })
    this.near = [rt(), rt()]
    this.wide = [rt(), rt()]
    this.tri.frustumCulled = false
    const base = { vertexShader: FULL, depthTest: false, depthWrite: false, toneMapped: false }
    this.pick = new THREE.ShaderMaterial({
      ...base, uniforms: { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uOver: { value: 0.9 } },
      fragmentShader: `uniform sampler2D tIn; uniform vec2 uPx; uniform float uOver; varying vec2 vUv;
        vec3 bright( vec2 d ) { vec3 c = min( texture2D( tIn, vUv + d * uPx ).rgb, vec3( 6.0 ) ); float m = max( c.r, max( c.g, c.b ) ); return c * ( max( 0.0, m - uOver ) / max( m, 1e-4 ) ); }
        void main() { gl_FragColor = vec4( ( bright( vec2( -1.0, -1.0 ) ) + bright( vec2( 1.0, -1.0 ) ) + bright( vec2( -1.0, 1.0 ) ) + bright( vec2( 1.0, 1.0 ) ) ) * 0.25, 1.0 ); }`,
    })
    this.blur = new THREE.ShaderMaterial({
      ...base, uniforms: { tIn: { value: null }, uStep: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D tIn; uniform vec2 uStep; varying vec2 vUv;
        void main() {
          vec3 c = texture2D( tIn, vUv ).rgb * 0.227;
          c += ( texture2D( tIn, vUv + uStep * 1.385 ).rgb + texture2D( tIn, vUv - uStep * 1.385 ).rgb ) * 0.316;
          c += ( texture2D( tIn, vUv + uStep * 3.231 ).rgb + texture2D( tIn, vUv - uStep * 3.231 ).rgb ) * 0.0703;
          gl_FragColor = vec4( c, 1.0 );
        }`,
    })
    this.last = new THREE.ShaderMaterial({
      ...base, uniforms: { tIn: { value: null }, tNear: { value: null }, tWide: { value: null }, uFrame: { value: new THREE.Vector3(0.3, 0.17, 0.42) } },
      fragmentShader: `uniform sampler2D tIn; uniform sampler2D tNear; uniform sampler2D tWide; uniform vec3 uFrame; varying vec2 vUv;
        ${TONE}
        void main() {
          vec3 c = texture2D( tIn, vUv ).rgb;
          c += texture2D( tNear, vUv ).rgb * 0.34 + texture2D( tWide, vUv ).rgb * 0.42;
          vec2 q = ( vUv - 0.5 ) * vec2( 1.0, 0.94 );
          float v = smoothstep( 0.3, 0.86, length( q ) );
          c = mix( c, c * uFrame * 1.6, v * 0.62 );
          c = styleTone( c );
          gl_FragColor = vec4( c, 1.0 );
          #include <colorspace_fragment>
          gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0;
        }`,
    })
  }
  size(w: number, h: number) {
    this.main.setSize(w, h)
    for (const t of this.near) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
    for (const t of this.wide) t.setSize(Math.max(1, w >> 4), Math.max(1, h >> 4))
  }
  private pass(gl: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null) {
    mat.uniforms.tIn.value = from.texture
    this.tri.material = mat
    gl.setRenderTarget(to)
    gl.render(this.tri, this.cam)
  }
  private smooth(gl: THREE.WebGLRenderer, t: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget], times: number) {
    for (let i = 0; i < times; i++) {
      this.blur.uniforms.uStep.value.set((i + 1) / t[0].width, 0)
      this.pass(gl, this.blur, t[0], t[1])
      this.blur.uniforms.uStep.value.set(0, (i + 1) / t[0].height)
      this.pass(gl, this.blur, t[1], t[0])
    }
  }
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    gl.setRenderTarget(this.main)
    gl.render(scene, camera)
    const info = { ...gl.info.render }
    const shadows = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    this.pick.uniforms.uPx.value.set(1 / this.main.width, 1 / this.main.height)
    this.pick.uniforms.uOver.value = 0.92
    this.pass(gl, this.pick, this.main, this.near[0])
    this.pick.uniforms.uPx.value.set(1 / this.near[0].width, 1 / this.near[0].height)
    this.pick.uniforms.uOver.value = 0
    this.pass(gl, this.pick, this.near[0], this.wide[0])
    this.smooth(gl, this.near, 1)
    this.smooth(gl, this.wide, 2)
    this.last.uniforms.tNear.value = this.near[0].texture
    this.last.uniforms.tWide.value = this.wide[0].texture
    this.pass(gl, this.last, this.main, null)
    gl.shadowMap.autoUpdate = shadows
    Object.assign(gl.info.render, info)
  }
  dispose() {
    for (const t of [this.main, ...this.near, ...this.wide]) t.dispose()
    for (const m of [this.pick, this.blur, this.last]) m.dispose()
  }
}

export class Stage {
  readonly gl: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(28, 1, 1, 600)
  readonly sun = new THREE.DirectionalLight(0xffffff, 3)
  readonly sky = new THREE.HemisphereLight(0xffffff, 0x888888, 2)
  /** Light on the water. */
  readonly waterLight = new THREE.Color()
  readonly sunDir = new THREE.Vector3(0.4, 0.8, 0.4)
  /** 0 by day, 1 in the dark. */
  dark = 0
  yaw = 0
  yawTo = 0
  dist = 25
  distTo = 25
  readonly focus = new THREE.Vector3()
  /** Overrides the usual angle, for the title screen. */
  pitch: number | null = null
  private readonly dome: THREE.Mesh
  private readonly domeUni = { uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uPuff: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunAt: { value: new THREE.Vector3() }, uCloud: U.uCloud, uTime: U.uTime }
  private shadowSize = 2048
  private ratio = 1
  private finish: Finish | null = null
  shake = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.toneMappingExposure = 1
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    this.scene.fog = new THREE.Fog(0xffffff, 60, 260)
    this.sun.castShadow = true
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.045
    this.scene.add(this.sun, this.sun.target, this.sky, this.camera)
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(400, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.domeUni,
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `uniform vec3 uLow; uniform vec3 uHigh; uniform vec3 uPuff; uniform vec3 uGlow; uniform vec3 uSunAt; uniform sampler2D uCloud; uniform float uTime; varying vec3 vDir;
        void main() {
          vec3 d = normalize( vDir );
          float up = max( d.y, 0.0 );
          vec3 c = mix( uLow, uHigh, smoothstep( 0.0, 0.4, up ) );
          vec2 p = d.xz / ( up + 0.2 );
          float n = texture2D( uCloud, p * 0.13 + uTime * vec2( 0.0011, 0.0004 ) ).r * 0.7 + texture2D( uCloud, p * 0.41 + uTime * vec2( 0.0016, 0.0 ) ).r * 0.3;
          c = mix( c, uPuff, smoothstep( 0.5, 0.63, n ) * smoothstep( 0.015, 0.14, up ) * 0.85 );
          c += uGlow * pow( max( dot( d, uSunAt ), 0.0 ), 10.0 );
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    )
    this.dome.renderOrder = -10
    this.dome.frustumCulled = false
    this.scene.add(this.dome)
    U.uCloud.value = cloudTexture()
    this.setQuality(quality)
  }

  setQuality(q: Quality) {
    this.ratio = q === 'high' ? 2 : q === 'mid' ? 1.25 : 0.85
    this.shadowSize = q === 'high' ? 4096 : q === 'mid' ? 2048 : 1024
    this.sun.shadow.mapSize.set(this.shadowSize, this.shadowSize)
    this.sun.shadow.radius = q === 'high' ? 2.4 : 1.6
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map = null
    this.finish?.dispose()
    // Drawing without it is quicker.
    this.finish = q === 'low' ? null : new Finish(4)
    this.resize()
  }
  resize() {
    const w = this.gl.domElement.clientWidth || innerWidth
    const h = this.gl.domElement.clientHeight || innerHeight
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, this.ratio))
    this.gl.setSize(w, h, false)
    const d = this.gl.getDrawingBufferSize(new THREE.Vector2())
    this.finish?.size(d.x, d.y)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  /** Narrow windows need to stand further back. */
  private get back() {
    return this.camera.aspect < 1 ? lerp(1.35, 1, clamp(this.camera.aspect)) : 1
  }

  private readonly tint = { sun: new THREE.Color(1, 1, 1), sky: new THREE.Color(1, 1, 1), ground: new THREE.Color(1, 1, 1), haze: new THREE.Color(1, 1, 1) }
  private cover = 0
  private dust = 0
  /** How far fog has closed in. */
  private thick = 0
  private flash = 0
  /** The air: over which island, how overcast, how much sand is in it, how thick it is, and a stroke of lightning. */
  setAir(k: number, land: LandId | null, cover: number, dust: number, thick: number, flash: number) {
    const to = (land && TINTS[land]) || CLEAR
    for (const n of ['sun', 'sky', 'ground', 'haze'] as const) this.tint[n].lerp(ca.setRGB(...to[n]), k)
    this.cover = cover
    this.dust = dust
    this.thick = thick
    this.flash = flash
  }

  paintHour(hour: number, cloudy = 0.32) {
    let i = 0
    while (i < HOURS.length - 2 && HOURS[i + 1].h <= hour) i++
    const a = HOURS[i]
    const b = HOURS[i + 1]
    const t = clamp((hour - a.h) / (b.h - a.h))
    const blend = (x: number, y: number) => ca.setHex(x).lerp(cb.setHex(y), t)
    const { tint, cover, dust, flash } = this
    const night = 1 - smoothstep(5, 6.6, hour) * (1 - smoothstep(18.6, 20.4, hour))
    // Under clouds there is less sun and more grey, under flying sand everything is orange.
    this.sun.color.copy(blend(a.sun, b.sun)).multiply(tint.sun).lerp(cb.setHex(dust > 0.05 ? 0xffb070 : 0xc6c8ee), max(cover * 0.5, dust * 0.6)).lerp(cb.setHex(0xdfe2ff), flash * 0.9)
    this.sun.intensity = lerp(a.k, b.k, t) * (1 - 0.56 * cover) + flash * 4.5
    this.sky.color.copy(blend(a.sky, b.sky)).multiply(tint.sky).lerp(cb.setHex(night > 0.5 ? 0x565a9c : 0x9094c4), cover * (1 - dust) * 0.5).lerp(cb.setHex(0xe6a684), dust * 0.55)
    this.sky.groundColor.copy(blend(a.ground, b.ground)).multiply(tint.ground)
    this.sky.intensity = lerp(a.a, b.a, t) + flash * 1.5
    const haze = blend(a.haze, b.haze).multiply(tint.haze).lerp(cb.setHex(0x8683ac), cover * (1 - dust) * (1 - night) * (1 - this.thick * 0.7) * 0.7).lerp(cb.setHex(0xe79a68), dust * (1 - night * 0.8) * 0.85)
    ;(this.scene.fog as THREE.Fog).color.copy(haze)
    this.domeUni.uLow.value.copy(haze)
    this.domeUni.uHigh.value.copy(blend(a.zenith, b.zenith))
    this.dark = night
    // The sun goes east to west by the south; the moon stands high.
    const day = clamp((hour - 5.2) / 15)
    const up = hour > 5.2 && hour < 20.2
    const az = up ? lerp(1.15, -1.15, day) : -0.75
    const el = up ? 0.42 + Math.sin(day * Math.PI) * 0.56 : 0.92
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el) * 0.8 + 0.08).normalize()
    this.domeUni.uSunAt.value.copy(this.sunDir)
    this.domeUni.uGlow.value.copy(this.sun.color).multiplyScalar(0.2 * (1 - this.dark))
    this.domeUni.uPuff.value.copy(this.sun.color).lerp(ca.setRGB(1, 1, 1), 0.6).multiplyScalar(lerp(1.05, 0.2, this.dark))
    this.waterLight.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.19).add(ca.copy(this.sky.color).multiplyScalar(this.sky.intensity * 0.235))
    U.uRim.value.copy(this.sky.color).multiplyScalar(0.55).lerp(this.sun.color, 0.35)
    U.uCloudy.value = cloudy * (1 - this.dark * 0.7) * (1 - cover * 0.7)
  }

  /** Below 1 the view comes closer, whatever distance one has chosen. */
  leanTo = 1
  private lean = 1
  update(dt: number, target: THREE.Vector3, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 9)
    this.focus.lerp(target, k)
    this.lean = lerp(this.lean, this.leanTo, snap ? 1 : 1 - Math.exp(-dt * 4))
    this.dist = lerp(this.dist, this.distTo * this.back * this.lean, snap ? 1 : 1 - Math.exp(-dt * 7))
    this.yaw = lerp(this.yaw, this.yawTo, snap ? 1 : 1 - Math.exp(-dt * 8))
    const zoom = clamp((this.dist - 7) / 20)
    const pitch = this.pitch ?? lerp(0.56, 0.87, zoom)
    const c = this.camera
    const cp = Math.cos(pitch) * this.dist
    this.shake = Math.max(0, this.shake - dt * 2.6)
    const s = this.shake * this.shake * 0.35
    const t = performance.now() / 1000
    c.position.set(
      this.focus.x + Math.sin(this.yaw) * cp + Math.sin(t * 61) * s,
      this.focus.y + 0.9 + Math.sin(pitch) * this.dist + Math.sin(t * 53) * s,
      this.focus.z + Math.cos(this.yaw) * cp,
    )
    c.lookAt(this.focus.x, this.focus.y + 0.9, this.focus.z)
    c.updateMatrixWorld()
    this.dome.position.copy(c.position)
    const fog = this.scene.fog as THREE.Fog
    fog.near = lerp(this.dist + 22, this.dist * 0.66, this.thick)
    fog.far = lerp(this.dist + 200, this.dist * 1.9 + 8, this.thick)

    // Shadows cover what is seen, in steps of whole texels so that they hold still.
    const R = clamp(this.dist * 0.92, 11, 46)
    const cam = this.sun.shadow.camera
    if (Math.abs(cam.right - R) > 0.6) {
      cam.left = cam.bottom = -R
      cam.right = cam.top = R
      cam.near = 1
      cam.far = 160
      cam.updateProjectionMatrix()
    }
    const lead = R * 0.2
    const cx = this.focus.x - Math.sin(this.yaw) * lead
    const cz = this.focus.z - Math.cos(this.yaw) * lead
    const step = (2 * cam.right) / this.shadowSize
    const right = new THREE.Vector3(this.sunDir.z, 0, -this.sunDir.x).normalize()
    const upv = new THREE.Vector3().crossVectors(this.sunDir, right)
    const p = new THREE.Vector3(cx, this.focus.y, cz)
    const u = Math.round(p.dot(right) / step) * step
    const v = Math.round(p.dot(upv) / step) * step
    const w = p.dot(this.sunDir)
    p.set(0, 0, 0).addScaledVector(right, u).addScaledVector(upv, v).addScaledVector(this.sunDir, w)
    this.sun.target.position.copy(p)
    this.sun.position.copy(p).addScaledVector(this.sunDir, 75)
    this.sun.target.updateMatrixWorld()
  }
  /** How far around the focus anything can be on screen. */
  get radius() {
    return 11 + this.dist * 1.05 * Math.max(1, this.camera.aspect * 0.62)
  }
  /** Opens a hole in whatever hides this point, and a wider one in what is overhead. */
  hole(p: THREE.Vector3, r: number, over = r) {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse)
    const s = p.clone().project(this.camera)
    const d = this.gl.getDrawingBufferSize(new THREE.Vector2())
    const px = (r / (Math.tan((this.camera.fov * Math.PI) / 360) * -v.z)) * (d.y / 2)
    U.uHole.value.set((s.x * 0.5 + 0.5) * d.x, (s.y * 0.5 + 0.5) * d.y, px, -v.z)
    U.uOver.value.set(p.y + 1.1, (px * over) / r)
  }
  draw() {
    if (this.finish) this.finish.draw(this.gl, this.scene, this.camera)
    else this.gl.render(this.scene, this.camera)
  }
}
