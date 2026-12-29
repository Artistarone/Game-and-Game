// The land and the sea. The ground is painted once, brush stroke by brush
// stroke, onto one large picture that is then laid over the hills.

import * as THREE from 'three'
import { clamp, fbm, mulberry, noise2, smoothstep } from '../sim/rng.ts'
import { HALF, HILL, SIZE, type Terrain } from '../sim/terrain.ts'
import { NODES } from '../sim/data.ts'
import type { Node } from '../sim/populate.ts'
import { grainTexture, lambert, strokeTexture, stylize, U } from './style.ts'

const N = SIZE + 1

/** What the ground is made of at a point, 0..1 each. The rest is grass. */
export interface Soil {
  sand: number
  forest: number
  dirt: number
  rock: number
  /** Grass hue: golden birch land or cool highland. */
  gold: number
  cool: number
}
export function soilAt(t: Terrain, x: number, z: number): Soil {
  const c = t.coastal(x, z)
  const h = t.h(x, z)
  const s = t.seed
  const bw = t.beachWidth(x, z)
  const wob = 9 * noise2(x * 0.045, z * 0.045, s + 20)
  const slope = t.slope(x, z)
  const high = smoothstep(2.4, 3.6, h)
  const patch = fbm(x * 0.09, z * 0.09, s + 40, 3)
  const gold = smoothstep(-36, -50, x + wob) * (1 - high)
  const oak = smoothstep(46, 60, x + wob) * (1 - high)
  const hill = smoothstep(HILL.r + 9, HILL.r + 1, Math.hypot(x - HILL.x, z - HILL.z)) * high
  const sand = Math.max(1 - smoothstep(bw - 0.6, bw + 1.4, c), h < 0.35 ? smoothstep(0.42, 0.1, h) : 0)
  const trail = t.trailAt(x, z)
  const dirt = smoothstep(1.9, 0.7, trail) * (1 - sand) * smoothstep(-0.1, 0.2, h)
  return {
    sand,
    forest: clamp((oak * 0.75 + high * 0.55 + gold * 0.28) * smoothstep(-0.35, 0.35, patch) * (1 - hill)),
    dirt: clamp(dirt + hill * 0.25 * smoothstep(0.1, 0.4, patch)),
    rock: clamp(smoothstep(0.75, 1.3, slope) + hill * smoothstep(-0.5, 0.3, patch) * 0.9),
    gold,
    cool: clamp(high * 0.95),
  }
}

const NOISE = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fb( vec2 p ) { return vn( p ) * 0.55 + vn( p * 2.1 + 7.3 ) * 0.28 + vn( p * 4.3 + 3.1 ) * 0.17; }`

export class Ground {
  readonly mesh: THREE.Mesh
  readonly heightTex: THREE.DataTexture
  /** The finished painting, gamma encoded. */
  readonly painting: THREE.WebGLRenderTarget
  readonly terrain: Terrain

  constructor(gl: THREE.WebGLRenderer, terrain: Terrain, nodes: Iterable<Node>, size: number) {
    this.terrain = terrain
    // Heights for the water, soils for the painter.
    const hh = new Uint16Array(N * N)
    const a = new Uint8Array(N * N * 4)
    const b = new Uint8Array(N * N * 4)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i
      hh[k] = THREE.DataUtils.toHalfFloat(terrain.heights[k])
      const q = soilAt(terrain, i - HALF, j - HALF)
      a.set([q.sand * 255, q.forest * 255, q.dirt * 255, q.rock * 255], k * 4)
      b.set([q.gold * 255, q.cool * 255, clamp((terrain.heights[k] + 1) / 4) * 255, 255], k * 4)
    }
    this.heightTex = new THREE.DataTexture(hh, N, N, THREE.RedFormat, THREE.HalfFloatType)
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter
    this.heightTex.needsUpdate = true
    const tex = (d: Uint8Array) => {
      const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat)
      t.magFilter = t.minFilter = THREE.LinearFilter
      t.needsUpdate = true
      return t
    }
    this.painting = this.paint(gl, tex(a), tex(b), nodes, size)
    this.mesh = this.build()
  }

  private paint(gl: THREE.WebGLRenderer, soilA: THREE.Texture, soilB: THREE.Texture, nodes: Iterable<Node>, size: number) {
    const target = (s: number, mips: boolean) =>
      new THREE.WebGLRenderTarget(s, s, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 })
    const under = target(size / 2, false)
    const out = target(size, true)
    const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, -10, 10)
    const uni = { uA: { value: soilA }, uB: { value: soilB } }
    // Colours of the land, edges broken up by noise so that they look brushed.
    const base = new THREE.ShaderMaterial({
      uniforms: uni, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vW; void main() { vW = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `
        uniform sampler2D uA; uniform sampler2D uB; varying vec2 vW;
        ${NOISE}
        vec3 hex( int c ) { return vec3( float( ( c >> 16 ) & 255 ), float( ( c >> 8 ) & 255 ), float( c & 255 ) ) / 255.0; }
        float cut( float v, float n, float soft ) { return smoothstep( 0.5 - soft, 0.5 + soft, v + ( n - 0.5 ) * 0.7 ); }
        void main() {
          vec2 w = vec2( vW.x, - vW.y );
          vec2 uv = ( w + ${HALF.toFixed(1)} + 0.5 ) / ${N.toFixed(1)};
          vec4 a = texture2D( uA, uv ), b = texture2D( uB, uv );
          float n1 = fb( w * 0.11 ), n2 = fb( w * 0.55 + 20.0 ), n3 = fb( w * 2.2 + 40.0 );
          float h = b.b * 4.0 - 1.0;
          float tone = smoothstep( 0.35, 0.65, n1 * 0.6 + n2 * 0.4 );
          vec3 grass = mix( hex( 0x74a04a ), hex( 0x93b856 ), tone );
          grass = mix( grass, hex( 0xaac464 ), smoothstep( 0.6, 0.78, n2 ) * 0.65 );
          vec3 gold = mix( hex( 0xa0a34e ), hex( 0xbdb65c ), tone );
          gold = mix( gold, hex( 0xd0c273 ), smoothstep( 0.6, 0.78, n2 ) * 0.6 );
          vec3 cool = mix( hex( 0x5f8d60 ), hex( 0x7aa471 ), tone );
          cool = mix( cool, hex( 0x90b582 ), smoothstep( 0.6, 0.78, n2 ) * 0.5 );
          vec3 c = mix( grass, gold, cut( b.r, n2, 0.22 ) );
          c = mix( c, cool, cut( b.g, n2, 0.22 ) );
          vec3 floorC = mix( hex( 0x5c7a3d ), hex( 0x6f7f45 ), n3 );
          floorC = mix( floorC, hex( 0x8a7a4a ), smoothstep( 0.55, 0.75, n2 ) * 0.55 );
          floorC = mix( floorC, hex( 0x4f7355 ), b.g * 0.6 );
          c = mix( c, floorC, cut( a.g, n2, 0.16 ) * 0.85 );
          vec3 rock = mix( hex( 0x9a978c ), hex( 0xb5b1a3 ), n2 );
          rock = mix( rock, hex( 0x86857f ), smoothstep( 0.55, 0.7, n3 ) * 0.5 );
          c = mix( c, rock, cut( a.a, n2, 0.12 ) );
          vec3 dirt = mix( hex( 0xa8926c ), hex( 0xc3ad84 ), n2 );
          dirt = mix( dirt, hex( 0xd6c59c ), smoothstep( 0.6, 0.78, n3 ) * 0.65 );
          dirt = mix( dirt, hex( 0x94805c ), smoothstep( 0.42, 0.3, n3 ) * 0.45 );
          float dm = cut( a.b, n3 * 0.6 + n2 * 0.4, 0.1 );
          c = mix( c, c * vec3( 0.8, 0.82, 0.72 ), cut( a.b + 0.16, n3 * 0.6 + n2 * 0.4, 0.12 ) );
          c = mix( c, dirt, dm );
          vec3 sand = mix( hex( 0xe9d3a0 ), hex( 0xf5e4bb ), tone );
          sand = mix( sand, hex( 0xdcc08c ), smoothstep( 0.6, 0.74, n3 ) * 0.45 );
          // Wet near the water, pale and rippled below it.
          float ripple = sin( ( w.y + w.x * 0.35 + n2 * 3.0 ) * 5.0 ) * 0.5 + 0.5;
          sand = mix( sand, hex( 0xc9a878 ), smoothstep( 0.4, 0.05, h ) * 0.75 );
          sand = mix( sand, mix( hex( 0xcfc094 ), hex( 0xe6dbb0 ), ripple * 0.6 ), smoothstep( 0.0, -0.3, h ) );
          sand = mix( sand, hex( 0x7fa58c ), smoothstep( -0.5, -1.0, h ) * 0.6 );
          c = mix( c, sand, cut( a.r, n3 * 0.5 + n2 * 0.5, 0.09 ) );
          gl_FragColor = vec4( c, 1.0 );
        }`,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), base)
    const s1 = new THREE.Scene()
    s1.add(quad)
    const was = { target: gl.getRenderTarget(), tone: gl.toneMapping, auto: gl.autoClear }
    gl.toneMapping = THREE.NoToneMapping
    gl.setRenderTarget(under)
    gl.render(s1, cam)

    // Strokes pick up the colour under them and drag it along.
    const rng = mulberry(77)
    const count = size >= 4096 ? 90000 : 60000
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = quad.geometry.index
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0]), 3))
    const inst = new Float32Array(count * 4)
    const look = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rng()) * 116
      const g = rng() * Math.PI * 2
      const x = Math.cos(g) * r
      const z = Math.sin(g) * r
      const dir = fbm(x * 0.03, z * 0.03, 9, 2) * 2.4 + (rng() - 0.5) * 0.9
      inst.set([x, z, dir, 0.7 + rng() * 1.5], i * 4)
      look.set([(rng() - 0.5) * 0.17, Math.floor(rng() * 4), 0.3 + rng() * 0.45, (rng() - 0.5) * 0.07], i * 4)
    }
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(inst, 4))
    geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4))
    geo.instanceCount = count
    const strokes = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uUnder: { value: under.texture }, uBrush: { value: strokeTexture() } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `attribute vec4 aAt; attribute vec4 aLook; uniform sampler2D uUnder; varying vec2 vUv; varying vec4 vC;
        void main() {
          vec2 p = position.xy * vec2( aAt.w, aAt.w * 0.42 );
          float c = cos( aAt.z ), s = sin( aAt.z );
          p = vec2( p.x * c - p.y * s, p.x * s + p.y * c ) + vec2( aAt.x, - aAt.y );
          vec3 col = texture2D( uUnder, vec2( aAt.x, - aAt.y ) / ${SIZE.toFixed(1)} + 0.5 ).rgb;
          col = clamp( col * ( 1.0 + aLook.x ) + vec3( aLook.w, 0.0, - aLook.w ) * 0.6, 0.0, 1.0 );
          vC = vec4( col, aLook.z );
          vUv = ( position.xy + 0.5 ) * 0.5 + vec2( mod( aLook.y, 2.0 ), floor( aLook.y / 2.0 ) ) * 0.5;
          gl_Position = projectionMatrix * viewMatrix * vec4( p, 0.0, 1.0 );
        }`,
      fragmentShader: 'uniform sampler2D uBrush; varying vec2 vUv; varying vec4 vC; void main() { gl_FragColor = vec4( vC.rgb, texture2D( uBrush, vUv ).a * vC.a ); }',
    }))
    strokes.frustumCulled = false

    // Shade where things stand.
    const spots: number[] = []
    for (const n of nodes) {
      const s = NODES[n.kind].solid
      const tree = n.kind === 'oak' || n.kind === 'birch' || n.kind === 'pine'
      if (tree) spots.push(n.x, n.z, (n.kind === 'oak' ? 3 : 2.2) * n.s, 0.26, n.x, n.z, 0.95 * n.s, 0.34)
      else if (s) spots.push(n.x, n.z, (s + 0.85) * n.s, 0.4)
      else if (n.kind === 'bush' || n.kind === 'fiber') spots.push(n.x, n.z, 0.8, 0.26)
    }
    // Feet of the cliffs.
    const t = this.terrain
    for (let j = 6; j < SIZE - 6; j += 1) for (let i = 6; i < SIZE - 6; i += 1) {
      const x = i - HALF + 0.5
      const z = j - HALF + 0.5
      const here = t.h(x, z)
      if (here < 0.1 || t.slope(x, z) > 0.8) continue
      let up = 0
      for (const [dx, dz] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) up = Math.max(up, t.h(x + dx, z + dz) - here)
      if (up > 1.5) spots.push(x, z, 2.1, 0.2)
    }
    const sg = new THREE.InstancedBufferGeometry()
    sg.index = quad.geometry.index
    sg.setAttribute('position', geo.getAttribute('position'))
    sg.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4))
    sg.instanceCount = spots.length / 4
    const shade = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
      vertexShader: `attribute vec4 aAt; varying vec2 vP; varying float vK;
        void main() { vP = position.xy * 2.0; vK = aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4( position.xy * 2.0 * aAt.z + vec2( aAt.x, - aAt.y ), 0.0, 1.0 ); }`,
      fragmentShader: 'varying vec2 vP; varying float vK; void main() { float k = vK * pow( smoothstep( 1.0, 0.0, length( vP ) ), 1.3 ); gl_FragColor = vec4( mix( vec3( 1.0 ), vec3( 0.32, 0.36, 0.42 ), k ), 1.0 ); }',
    }))
    shade.frustumCulled = false

    const s2 = new THREE.Scene()
    const back = new THREE.Mesh(quad.geometry, new THREE.MeshBasicMaterial({ map: under.texture, depthTest: false, depthWrite: false }))
    back.renderOrder = 0
    strokes.renderOrder = 1
    shade.renderOrder = 2
    s2.add(back, strokes, shade)
    gl.setRenderTarget(out)
    gl.render(s2, cam)
    gl.setRenderTarget(was.target)
    gl.toneMapping = was.tone
    under.dispose()
    base.dispose()
    return out
  }

  private build() {
    const t = this.terrain
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(N * N * 3)
    const nor = new Float32Array(N * N * 3)
    const at = (i: number, j: number) => t.heights[clamp(j, 0, SIZE) * N + clamp(i, 0, SIZE)]
    const v = new THREE.Vector3()
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 3
      pos.set([i - HALF, at(i, j), j - HALF], k)
      v.set(at(i - 1, j) - at(i + 1, j), 2, at(i, j - 1) - at(i, j + 1)).normalize()
      nor.set([v.x, v.y, v.z], k)
    }
    const idx: number[] = []
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const a = j * N + i
      if (Math.max(t.heights[a], t.heights[a + 1], t.heights[a + N], t.heights[a + N + 1]) < -3.2) continue
      idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setIndex(idx)
    const mat = stylize(lambert({ vertexColors: false }), {
      rim: 0, key: 'ground', uniforms: { uPaint: { value: this.painting.texture }, uGrain: { value: grainTexture() } },
      edit: (s) => {
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D uPaint; uniform sampler2D uGrain;`)
          .replace('#include <map_fragment>', `
            vec2 gw = vWorld.xz;
            float g1 = texture2D( uGrain, gw * vec2( 0.125, 0.16 ) ).r, g2 = texture2D( uGrain, gw.yx * vec2( 0.15, 0.115 ) + 0.31 ).r;
            // Shift the painting a little under every mark, so that edges look brushed at any distance.
            vec2 at = gw + ( vec2( g1, g2 ) - 0.5 ) * 0.85;
            vec3 paint = texture2D( uPaint, vec2( at.x, - at.y ) / ${SIZE.toFixed(1)} + 0.5 ).rgb;
            float g3 = texture2D( uGrain, gw * 0.31 + 0.17 ).r;
            paint *= 1.0 + ( g1 - 0.5 ) * 0.2 + ( g3 - 0.5 ) * 0.14;
            float steep = smoothstep( 0.8, 0.55, normalize( cross( dFdx( vWorld ), dFdy( vWorld ) ) ).y );
            paint = mix( paint, vec3( 0.52, 0.5, 0.46 ) * ( 0.8 + g3 * 0.4 ), steep * 0.85 );
            diffuseColor.rgb = pow( paint, vec3( 2.2 ) );`)
      },
    })
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    return m
  }
}

/** The sea, the lake and the river are one sheet of water. */
export class Water {
  readonly mesh: THREE.Mesh
  readonly uniforms: Record<string, THREE.IUniform>
  constructor(ground: Ground) {
    this.uniforms = {
      uTime: U.uTime, uCloud: U.uCloud, uHeight: { value: ground.heightTex }, uLevel: { value: 0 },
      uLight: { value: new THREE.Color(1, 1, 1) }, uFoam: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform float uTime; uniform sampler2D uHeight; uniform sampler2D uCloud; uniform float uLevel; uniform vec3 uLight; uniform vec3 uFoam; uniform vec3 uSunDir;
        varying vec3 vW;
        ${NOISE}
        float ground( vec2 p ) {
          vec2 uv = ( p + ${HALF.toFixed(1)} + 0.5 ) / ${N.toFixed(1)};
          vec2 e = clamp( uv, 0.004, 0.996 );
          return texture2D( uHeight, e ).r - length( uv - e ) * 40.0;
        }
        void main() {
          vec2 p = vW.xz;
          float t = uTime;
          vec2 warp = vec2( vn( p * 0.7 + t * 0.23 ), vn( p * 0.7 + 31.0 - t * 0.19 ) ) - 0.5;
          float depth = uLevel - ground( p + warp * 0.35 );
          if ( depth < -0.02 ) discard;
          float inland = smoothstep( 80.0, 62.0, length( p ) );
          vec3 shallow = vec3( 0.34, 0.80, 0.74 ), mid = vec3( 0.09, 0.56, 0.62 ), deep = vec3( 0.035, 0.30, 0.45 );
          vec3 c = mix( shallow, mid, smoothstep( 0.1, 0.95, depth ) );
          c = mix( c, deep, smoothstep( 0.9, 3.4, depth ) );
          float a = mix( 0.36, 0.92, smoothstep( 0.0, 1.1, depth ) );
          // Broad patches of lighter water.
          float broad = texture2D( uCloud, p * 0.011 + t * vec2( 0.004, 0.002 ) ).r;
          c *= 0.9 + broad * 0.24;
          // Net of light: soft cells that open and close.
          vec2 q = p * 0.85 + warp * 1.3;
          float n1 = vn( q + t * 0.17 ), n2 = vn( q * 1.13 + 9.0 - t * 0.14 ), n3 = vn( q * 0.45 + 40.0 + t * 0.05 );
          float line = smoothstep( 0.10, 0.0, abs( n1 - n2 ) ) * smoothstep( 0.42, 0.72, n3 );
          line *= smoothstep( 0.1, 0.5, depth ) * mix( 1.0, 0.5, smoothstep( 1.0, 3.0, depth ) );
          c += vec3( 0.40, 0.56, 0.52 ) * line * 0.2;
          a += line * 0.1;
          // Long strokes of darker water.
          c *= 1.0 - 0.13 * smoothstep( 0.52, 0.7, vn( p * vec2( 0.22, 0.6 ) + warp + t * 0.05 ) ) * smoothstep( 0.4, 1.2, depth );
          // Foam: a steady lip and waves that roll in.
          float n = fb( p * 1.5 + vec2( t * 0.1, 0.0 ) );
          float lip = smoothstep( 0.115, 0.05, depth + ( n - 0.5 ) * 0.13 );
          // Lace behind the lip.
          float lace = smoothstep( 0.4, 0.06, depth ) * smoothstep( 0.075, 0.02, abs( vn( p * 2.6 + warp * 2.0 + vec2( t * 0.16, 0.0 ) ) - 0.5 ) );
          float swell = mix( 1.0, 0.0, inland );
          float ph = depth * 5.2 + t * 0.55 + ( fb( p * 0.13 ) - 0.5 ) * 5.0;
          float wave = fract( ph );
          float roll = smoothstep( 0.7, 0.96, wave ) * smoothstep( 1.0, 0.985, wave ) * smoothstep( 1.25, 0.2, depth ) * smoothstep( 0.3, 0.52, n + 0.08 );
          float foam = max( max( lip * mix( 0.98, 0.5, inland ), lace * swell * 0.62 ), roll * swell );
          c = mix( c, vec3( 0.97, 0.995, 0.98 ), foam );
          a = max( a, foam * 0.94 );
          // Glints.
          float g = vn( p * 3.1 + warp * 6.0 + t * 0.6 ) * vn( p * 5.7 - t * 0.45 );
          c += vec3( 1.0, 0.95, 0.8 ) * smoothstep( 0.80, 0.93, g ) * 0.55 * smoothstep( 0.3, 1.0, depth );
          float cloud = 1.0 - 0.22 * smoothstep( 0.42, 0.66, texture2D( uCloud, p * 0.0062 + t * vec2( 0.0021, 0.0009 ) ).r );
          gl_FragColor = vec4( c * uLight * cloud, min( a, 1.0 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), mat)
    this.mesh.renderOrder = 2
  }
}
