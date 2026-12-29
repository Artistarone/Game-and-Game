// Camera, sun and moon, sky, and the colour of every hour.

import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import { cloudTexture, U } from './style.ts'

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
const HOURS: Hour[] = [
  { h: 0, sun: 0x9dbbff, k: 1.35, sky: 0x5878c8, ground: 0x2c3a62, a: 1.6, haze: 0x182a4a, zenith: 0x0b1530 },
  { h: 4.2, sun: 0x9dbbff, k: 1.3, sky: 0x5c7ac8, ground: 0x303c62, a: 1.6, haze: 0x223458, zenith: 0x101c3c },
  { h: 5.4, sun: 0xffb58c, k: 1.5, sky: 0x9b9fd8, ground: 0x5a4d5c, a: 1.75, haze: 0xe9b7a4, zenith: 0x5f7bb8 },
  { h: 6.6, sun: 0xffcb94, k: 2.6, sky: 0xc3cdf2, ground: 0x8a7560, a: 1.9, haze: 0xffdcb8, zenith: 0x7fb0dc },
  { h: 9, sun: 0xfff0d2, k: 3.15, sky: 0xcfe4ff, ground: 0x9c9470, a: 1.95, haze: 0xdff2f2, zenith: 0x6bbbe6 },
  { h: 13, sun: 0xfff6e4, k: 3.3, sky: 0xd4e8ff, ground: 0xa39c76, a: 2, haze: 0xdaf1f5, zenith: 0x5db4e4 },
  { h: 16.5, sun: 0xffe6b4, k: 3.15, sky: 0xd2def8, ground: 0xa28d66, a: 1.9, haze: 0xf4ead2, zenith: 0x74b2dc },
  { h: 18.6, sun: 0xffa866, k: 2.7, sky: 0xc0b2e0, ground: 0x86634f, a: 1.7, haze: 0xffbf94, zenith: 0x7f86c4 },
  { h: 19.8, sun: 0xff8a78, k: 1.5, sky: 0x8a86cc, ground: 0x4c4460, a: 1.6, haze: 0xb688a8, zenith: 0x46508f },
  { h: 21, sun: 0x9db4ff, k: 1.3, sky: 0x5a75c4, ground: 0x303a60, a: 1.6, haze: 0x223358, zenith: 0x101b3a },
  { h: 24, sun: 0x9dbbff, k: 1.35, sky: 0x5878c8, ground: 0x2c3a62, a: 1.6, haze: 0x182a4a, zenith: 0x0b1530 },
]
const ca = new THREE.Color()
const cb = new THREE.Color()

export type Quality = 'low' | 'mid' | 'high'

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
  shake = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' })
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
    this.resize()
  }
  resize() {
    const w = this.gl.domElement.clientWidth || innerWidth
    const h = this.gl.domElement.clientHeight || innerHeight
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, this.ratio))
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  /** Narrow windows need to stand further back. */
  private get back() {
    return this.camera.aspect < 1 ? lerp(1.35, 1, clamp(this.camera.aspect)) : 1
  }

  paintHour(hour: number, cloudy = 0.32) {
    let i = 0
    while (i < HOURS.length - 2 && HOURS[i + 1].h <= hour) i++
    const a = HOURS[i]
    const b = HOURS[i + 1]
    const t = clamp((hour - a.h) / (b.h - a.h))
    const blend = (x: number, y: number) => ca.setHex(x).lerp(cb.setHex(y), t)
    this.sun.color.copy(blend(a.sun, b.sun))
    this.sun.intensity = lerp(a.k, b.k, t)
    this.sky.color.copy(blend(a.sky, b.sky))
    this.sky.groundColor.copy(blend(a.ground, b.ground))
    this.sky.intensity = lerp(a.a, b.a, t)
    const haze = blend(a.haze, b.haze)
    ;(this.scene.fog as THREE.Fog).color.copy(haze)
    this.domeUni.uLow.value.copy(haze)
    this.domeUni.uHigh.value.copy(blend(a.zenith, b.zenith))
    this.dark = 1 - smoothstep(5, 6.6, hour) * (1 - smoothstep(18.6, 20.4, hour))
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
    U.uCloudy.value = cloudy * (1 - this.dark * 0.7)
  }

  update(dt: number, target: THREE.Vector3, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 9)
    this.focus.lerp(target, k)
    this.dist = lerp(this.dist, this.distTo * this.back, snap ? 1 : 1 - Math.exp(-dt * 7))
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
    fog.near = this.dist + 45
    fog.far = this.dist + 230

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
  /** Opens a hole in whatever hides this point. */
  hole(p: THREE.Vector3, r: number) {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse)
    const s = p.clone().project(this.camera)
    const d = this.gl.getDrawingBufferSize(new THREE.Vector2())
    const px = (r / (Math.tan((this.camera.fov * Math.PI) / 360) * -v.z)) * (d.y / 2)
    U.uHole.value.set((s.x * 0.5 + 0.5) * d.x, (s.y * 0.5 + 0.5) * d.y, px, -v.z)
  }
  draw() {
    this.gl.render(this.scene, this.camera)
  }
}
