// The land and the sea. The ground is painted once, brush stroke by brush
// stroke, onto one large picture that is then laid over the hills.

import * as THREE from 'three'
import type { NodeKind } from '../sim/data.ts'
import { NODES } from '../sim/data.ts'
import { HALF, N, SIZE, type Land } from '../sim/land.ts'
import { SPRING } from '../sim/lands.ts'
import type { Node } from '../sim/populate.ts'
import { clamp, fbm, mulberry, noise2 } from '../sim/rng.ts'
import { flagstones, paletteOf, soilAt } from './soils.ts'
import { grainTexture, lambert, strokeTexture, stylize, U } from './style.ts'

/** Where leaves creep over the ground: place, size and soil (0 open, 1 birch, 2 high). Thickest in the middle of a patch. */
export interface Creeper {
  x: number
  z: number
  s: number
  soil: 0 | 1 | 2
}
const crept = new WeakMap<Land, Creeper[]>()
export function creepers(t: Land): Creeper[] {
  if (t.id !== 'home') return []
  const had = crept.get(t)
  if (had) return had
  const rng = mulberry(909)
  const out: Creeper[] = []
  const step = 0.74
  for (let gx = -106; gx < 106; gx += step) for (let gz = -106; gz < 106; gz += step) {
    const x = gx + (rng() - 0.5) * step
    const z = gz + (rng() - 0.5) * step
    const keep = rng()
    const size = rng()
    const patch = noise2(x * 0.17, z * 0.17, 141) * 0.75 + noise2(x * 0.6, z * 0.6, 142) * 0.32
    if (patch < 0.24 || keep > 0.35 + (patch - 0.24) * 3) continue
    const h = t.h(x, z)
    if (h < 0.6 || t.slope(x, z) > 0.7 || t.trailAt(x, z) < 1.9) continue
    const q = soilAt(t, x, z)
    if (q.sand > 0.15 || q.rock > 0.35 || q.dirt > 0.2) continue
    out.push({ x, z, s: (0.86 + size * 0.5) * (0.76 + Math.min(0.42, (patch - 0.24) * 1.4)), soil: q.gold > 0.5 ? 1 : q.cool > 0.5 ? 2 : 0 })
  }
  crept.set(t, out)
  return out
}

export const NOISE = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fb( vec2 p ) { return vn( p ) * 0.55 + vn( p * 2.1 + 7.3 ) * 0.28 + vn( p * 4.3 + 3.1 ) * 0.17; }`

/** How far the shade of a tree reaches. */
const BROAD: Partial<Record<NodeKind, number>> = { oak: 3, birch: 2.2, pine: 2.2, snowpine: 2.4, datepalm: 1.9, moonTree: 2.3, duskTree: 2.9, ginkgo: 1.7, greatStump: 1.5 }

/** Deeper than this the bed of the sea is not drawn. */
const DROP = 3.2

/** The ground of one island. It lies where the island lies, but counts from the island's own middle. */
export class Ground {
  readonly mesh = new THREE.Mesh()
  heightTex!: THREE.DataTexture
  /** The finished painting, gamma encoded. */
  painting!: THREE.WebGLRenderTarget
  readonly land: Land

  constructor(land: Land) {
    this.land = land
    this.mesh.position.set(land.ox, 0, land.oz)
  }

  /** Makes it bit by bit. */
  *build(gl: THREE.WebGLRenderer, nodes: Iterable<Node>, size: number): Generator<void> {
    const l = this.land
    // Heights for the water, soils for the painter.
    const hh = new Uint16Array(N * N)
    const a = new Uint8Array(N * N * 4)
    const b = new Uint8Array(N * N * 4)
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i
        hh[k] = THREE.DataUtils.toHalfFloat(l.heights[k])
        const q = soilAt(l, i - HALF, j - HALF)
        a.set([q.sand * 255, q.forest * 255, q.dirt * 255, q.rock * 255], k * 4)
        b.set([q.gold * 255, q.cool * 255, clamp((l.heights[k] + 1) / 4) * 255, q.bank * 255], k * 4)
      }
      if (j % 6 === 5) yield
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
    const [ta, tb] = [tex(a), tex(b)]
    yield* this.paint(gl, ta, tb, nodes, size)
    ta.dispose()
    tb.dispose()
    yield* this.shape()
  }
  dispose() {
    this.heightTex?.dispose()
    this.painting?.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }

  private *paint(gl: THREE.WebGLRenderer, soilA: THREE.Texture, soilB: THREE.Texture, nodes: Iterable<Node>, size: number): Generator<void> {
    const pal = paletteOf(this.land)
    const target = (s: number, mips: boolean) =>
      new THREE.WebGLRenderTarget(s, s, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 })
    const under = target(size / 2, false)
    const out = target(size, true)
    const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, -10, 10)
    const cols = (list: number[]) => ({ value: list.map((c) => new THREE.Vector3((c >> 16) & 255, (c >> 8) & 255, c & 255).divideScalar(255)) })
    const uni = {
      uA: { value: soilA }, uB: { value: soilB }, uG: cols(pal.grounds), uF: cols(pal.floor), uR: cols(pal.rock), uD: cols(pal.dirt), uS: cols(pal.sand), uK: cols(pal.bank),
      uShow: { value: pal.show.map((v) => new THREE.Vector2(...v)) },
    }
    // Colours of the land, edges broken up by noise so that they look brushed.
    const base = new THREE.ShaderMaterial({
      uniforms: uni, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vW; void main() { vW = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `
        uniform sampler2D uA; uniform sampler2D uB; varying vec2 vW;
        uniform vec3 uG[ 15 ]; uniform vec2 uShow[ 3 ]; uniform vec3 uF[ 4 ]; uniform vec3 uR[ 4 ]; uniform vec3 uD[ 6 ]; uniform vec3 uS[ 8 ]; uniform vec3 uK[ 4 ];
        ${NOISE}
        float cut( float v, float n, float soft ) { return smoothstep( 0.5 - soft, 0.5 + soft, v + ( n - 0.5 ) * 0.7 ); }
        vec3 soil( vec3 dark, vec3 lit, vec3 top, vec3 bareA, vec3 bareB, vec2 show, float tone, float warm, float n2, float n3 ) {
          vec3 c = mix( dark, lit, tone );
          c = mix( c, top, smoothstep( 0.55, 0.74, n2 * 0.7 + n3 * 0.3 ) * show.x );
          return mix( c, mix( bareA, bareB, n3 ), warm * show.y );
        }
        void main() {
          vec2 w = vec2( vW.x, - vW.y );
          vec2 uv = ( w + ${HALF.toFixed(1)} + 0.5 ) / ${N.toFixed(1)};
          vec4 a = texture2D( uA, uv ), b = texture2D( uB, uv );
          float n1 = fb( w * 0.11 ), n2 = fb( w * 0.55 + 20.0 ), n3 = fb( w * 2.2 + 40.0 );
          float h = b.b * 4.0 - 1.0;
          float tone = smoothstep( 0.35, 0.65, n1 * 0.45 + n2 * 0.55 );
          // Warm bare patches show through the green.
          float warm = smoothstep( 0.52, 0.64, fb( w * 0.24 + 60.0 ) * 0.62 + n2 * 0.26 + n3 * 0.12 );
          vec3 c = soil( uG[ 0 ], uG[ 1 ], uG[ 2 ], uG[ 3 ], uG[ 4 ], uShow[ 0 ], tone, warm, n2, n3 );
          c = mix( c, soil( uG[ 5 ], uG[ 6 ], uG[ 7 ], uG[ 8 ], uG[ 9 ], uShow[ 1 ], tone, warm, n2, n3 ), cut( b.r, n2, 0.22 ) );
          c = mix( c, soil( uG[ 10 ], uG[ 11 ], uG[ 12 ], uG[ 13 ], uG[ 14 ], uShow[ 2 ], tone, warm, n2, n3 ), cut( b.g, n2, 0.22 ) );
          vec3 floorC = mix( uF[ 0 ], uF[ 1 ], n3 );
          floorC = mix( floorC, uF[ 2 ], smoothstep( 0.5, 0.72, n2 ) * 0.7 );
          floorC = mix( floorC, uF[ 3 ], b.g * 0.5 );
          c = mix( c, floorC, cut( a.g, n2, 0.16 ) * 0.88 );
          vec3 rock = mix( uR[ 0 ], uR[ 1 ], n2 );
          rock = mix( rock, uR[ 2 ], smoothstep( 0.52, 0.7, n3 ) * 0.6 );
          rock = mix( rock, uR[ 3 ], smoothstep( 0.62, 0.8, n1 * 0.4 + n3 * 0.6 ) * 0.5 );
          c = mix( c, rock, cut( a.a, n2, 0.12 ) );
          vec3 dirt = mix( uD[ 0 ], uD[ 1 ], n2 );
          dirt = mix( dirt, uD[ 2 ], smoothstep( 0.58, 0.76, n3 ) * 0.65 );
          dirt = mix( dirt, uD[ 3 ], smoothstep( 0.44, 0.3, n3 ) * 0.55 );
          dirt = mix( dirt, mix( uD[ 4 ], uD[ 5 ], n3 ), b.g * 0.62 );
          float dm = cut( a.b, n3 * 0.6 + n2 * 0.4, 0.1 );
          c = mix( c, c * vec3( 0.86, 0.76, 0.72 ), cut( a.b + 0.16, n3 * 0.6 + n2 * 0.4, 0.12 ) );
          c = mix( c, dirt, dm );
          vec3 sand = mix( uS[ 0 ], uS[ 1 ], tone );
          sand = mix( sand, uS[ 2 ], smoothstep( 0.56, 0.74, n3 * 0.6 + n1 * 0.4 ) * 0.6 );
          sand = mix( sand, uS[ 3 ], smoothstep( 0.6, 0.78, n2 ) * 0.55 );
          // Wet near the water, dusky and rippled below it.
          float ripple = sin( ( w.y + w.x * 0.35 + n2 * 3.0 ) * 5.0 ) * 0.5 + 0.5;
          sand = mix( sand, uS[ 4 ], smoothstep( 0.2, 0.02, h + ( n3 - 0.5 ) * 0.08 ) * 0.75 );
          sand = mix( sand, mix( uS[ 5 ], uS[ 6 ], ripple * 0.6 ), smoothstep( 0.0, -0.3, h ) );
          sand = mix( sand, uS[ 7 ], smoothstep( -0.5, -1.0, h ) * 0.7 );
          // Around fresh water the bank is dark earth.
          float inland = b.a;
          vec3 bank = mix( uK[ 0 ], uK[ 1 ], n3 );
          bank = mix( bank, uK[ 2 ], smoothstep( 0.42, 0.05, h ) * 0.7 );
          bank = mix( bank, uK[ 3 ], smoothstep( 0.0, -0.6, h ) * 0.8 );
          sand = mix( sand, bank, inland * 0.92 );
          ${pal.extra ?? ''}
          c = mix( c, sand, cut( a.r - inland * 0.16, n3 * 0.5 + n2 * 0.5, 0.09 ) );
          gl_FragColor = vec4( c, ${pal.mask ?? '1.0'} );
        }`,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), base)
    const s1 = new THREE.Scene()
    s1.add(quad)
    const draw = (scene: THREE.Scene, to: THREE.WebGLRenderTarget) => {
      const was = { target: gl.getRenderTarget(), tone: gl.toneMapping, shadows: gl.shadowMap.autoUpdate }
      gl.toneMapping = THREE.NoToneMapping
      gl.shadowMap.autoUpdate = false
      gl.setRenderTarget(to)
      gl.render(scene, cam)
      gl.setRenderTarget(was.target)
      gl.toneMapping = was.tone
      gl.shadowMap.autoUpdate = was.shadows
    }
    draw(s1, under)
    yield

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
      inst.set([x, z, dir, 0.8 + rng() * 1.9], i * 4)
      look.set([(rng() - 0.5) * 0.26, Math.floor(rng() * 4), 0.35 + rng() * 0.5, (rng() - 0.5) * 0.09], i * 4)
      if (i % 9000 === 8999) yield
    }
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(inst, 4))
    geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4))
    geo.instanceCount = count
    const strokes = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uUnder: { value: under.texture }, uBrush: { value: strokeTexture() } }, transparent: true, depthTest: false, depthWrite: false,
      // What the painting says about the kind of ground stays as it is.
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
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
    const t = this.land
    for (const n of nodes) {
      const [x, z] = [n.x - t.ox, n.z - t.oz]
      if (Math.abs(x) > HALF || Math.abs(z) > HALF || NODES[n.kind].afloat) continue
      const s = NODES[n.kind].solid
      const wide = BROAD[n.kind]
      if (wide) spots.push(x, z, wide * n.s, 0.26, x, z, 0.95 * n.s, 0.34)
      else if (s) spots.push(x, z, (s + 0.85) * n.s, 0.4)
      else if (n.kind === 'bush' || n.kind === 'fiber' || n.kind === 'snowbush') spots.push(x, z, 0.8, 0.26)
    }
    for (const [x, z, r] of t.things) if (t.id !== 'home') spots.push(x, z, r + 1.6, 0.42)
    yield
    for (const c of creepers(t)) spots.push(c.x, c.z, 0.95 * c.s, 0.2)
    yield
    // Feet of the cliffs.
    for (let j = 6; j < SIZE - 6; j += 1) {
      for (let i = 6; i < SIZE - 6; i += 1) {
        const x = i - HALF + 0.5
        const z = j - HALF + 0.5
        const here = t.h(x, z)
        if (here < 0.1 || t.slope(x, z) > 0.8) continue
        let up = 0
        for (const [dx, dz] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) up = Math.max(up, t.h(x + dx, z + dz) - here)
        if (up > 1.5) spots.push(x, z, 2.1, 0.2)
      }
      if (j % 16 === 15) yield
    }
    const sg = new THREE.InstancedBufferGeometry()
    sg.index = quad.geometry.index
    sg.setAttribute('position', geo.getAttribute('position'))
    sg.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4))
    sg.instanceCount = spots.length / 4
    const shade = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      uniforms: { uShade: cols([pal.shade]) }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
      vertexShader: `attribute vec4 aAt; varying vec2 vP; varying float vK;
        void main() { vP = position.xy * 2.0; vK = aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4( position.xy * 2.0 * aAt.z + vec2( aAt.x, - aAt.y ), 0.0, 1.0 ); }`,
      fragmentShader: 'uniform vec3 uShade[ 1 ]; varying vec2 vP; varying float vK; void main() { float k = vK * pow( smoothstep( 1.0, 0.0, length( vP ) ), 1.3 ); gl_FragColor = vec4( mix( vec3( 1.0 ), uShade[ 0 ], k ), 1.0 ); }',
    }))
    shade.frustumCulled = false

    const s2 = new THREE.Scene()
    const back = new THREE.Mesh(quad.geometry, new THREE.ShaderMaterial({
      uniforms: { uUnder: { value: under.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform sampler2D uUnder; varying vec2 vUv; void main() { gl_FragColor = texture2D( uUnder, vUv ); }',
    }))
    back.renderOrder = 0
    strokes.renderOrder = 1
    shade.renderOrder = 2
    s2.add(back, strokes, shade)
    yield
    draw(s2, out)
    this.painting = out
    under.dispose()
    quad.geometry.dispose()
    geo.dispose()
    sg.dispose()
    for (const m of [base, back.material, strokes.material, shade.material]) m.dispose()
    yield
  }

  private *shape(): Generator<void> {
    const t = this.land
    const pal = paletteOf(t)
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(N * N * 3)
    const nor = new Float32Array(N * N * 3)
    const at = (i: number, j: number) => t.heights[clamp(j, 0, SIZE) * N + clamp(i, 0, SIZE)]
    const v = new THREE.Vector3()
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 3
        pos.set([i - HALF, at(i, j), j - HALF], k)
        v.set(at(i - 1, j) - at(i + 1, j), 2, at(i, j - 1) - at(i, j + 1)).normalize()
        nor.set([v.x, v.y, v.z], k)
      }
      if (j % 32 === 31) yield
    }
    const idx: number[] = []
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const a = j * N + i
      const [p, q, r, u] = [t.heights[a], t.heights[a + 1], t.heights[a + N], t.heights[a + N + 1]]
      const top = Math.max(p, q, r, u)
      if (top < -DROP) continue
      // On a cliff the fold follows the edge. Nobody can stand there, so it need not match the rules.
      if (top - Math.min(p, q, r, u) > 1.05 && Math.abs(p - u) < Math.abs(q - r)) idx.push(a, a + N, a + N + 1, a, a + N + 1, a + 1)
      else idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setIndex(idx)
    const mat = stylize(lambert({ vertexColors: false }), {
      rim: 0, key: `ground${pal.detail ? t.id : ''}`,
      uniforms: { uPaint: { value: this.painting.texture }, uGrain: { value: grainTexture() }, uAt: { value: new THREE.Vector2(t.ox, t.oz) }, uSteep: { value: new THREE.Vector3((pal.steep >> 16) & 255, (pal.steep >> 8) & 255, pal.steep & 255).divideScalar(255) }, uDetail: { value: t.id === 'port' ? flagstones() : null } },
      edit: (s) => {
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D uPaint; uniform sampler2D uGrain; uniform vec2 uAt; uniform vec3 uSteep; uniform sampler2D uDetail;`)
          .replace('#include <map_fragment>', `
            // Counted from the middle of the island.
            vec2 gw = vWorld.xz - uAt;
            float g1 = texture2D( uGrain, gw * vec2( 0.125, 0.16 ) ).r, g2 = texture2D( uGrain, gw.yx * vec2( 0.15, 0.115 ) + 0.31 ).r;
            // Shift the painting a little under every mark, so that edges look brushed at any distance.
            vec2 at = gw + ( vec2( g1, g2 ) - 0.5 ) * 0.85;
            vec4 painted = texture2D( uPaint, vec2( at.x, - at.y ) / ${SIZE.toFixed(1)} + 0.5 );
            vec3 paint = painted.rgb;
            float mk = painted.a;
            float g3 = texture2D( uGrain, gw * 0.31 + 0.17 ).r;
            paint *= 1.0 + ( g1 - 0.5 ) * 0.2 + ( g3 - 0.5 ) * 0.14;
            // Banks stay earth. Only what rises well clear of the water is bare stone.
            float steep = smoothstep( 0.8, 0.55, normalize( cross( dFdx( vWorld ), dFdy( vWorld ) ) ).y ) * smoothstep( 0.1, 1.1, vWorld.y );
            ${pal.detail ?? ''}
            paint = mix( paint, uSteep * ( 0.8 + g3 * 0.4 ), steep * 0.9 );
            // Rain darkens it, more in the hollows of the brushwork.
            paint *= 1.0 - uWet * ( 0.13 + g3 * 0.14 );
            diffuseColor.rgb = pow( paint, vec3( 2.2 ) );`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            normal = normalize( mix( normal, normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), steep ) );`)
      },
    })
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
    this.mesh.material = mat
    this.mesh.receiveShadow = true
  }
}

/** The colour of the shallows. */
const SHALLOW: Partial<Record<Land['id'], [number, number, number]>> = { red: [0.46, 0.42, 0.74], snow: [0.42, 0.52, 0.88], port: [0.34, 0.41, 0.72], mist: [0.36, 0.34, 0.8] }

/** The sea, the lake and the river are one sheet of water. */
export class Water {
  readonly mesh: THREE.Mesh
  readonly uniforms: Record<string, THREE.IUniform>
  constructor(ground: Ground) {
    this.uniforms = {
      uTime: U.uTime, uCloud: U.uCloud, uHeight: { value: null }, uLevel: { value: 0 }, uAt: { value: new THREE.Vector2() },
      /** Where still water ends and the swell begins, from the middle of the island. */
      uStill: { value: new THREE.Vector2() }, uSpring: { value: new THREE.Vector3(0, 0, 0) }, uShallow: { value: new THREE.Vector3() },
      /** Which way the wind blows, and how hard, 0 to 1. */
      uBreeze: { value: new THREE.Vector3(1, 0, 0.3) },
      uLight: { value: new THREE.Color(1, 1, 1) }, uFoam: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform float uTime; uniform sampler2D uHeight; uniform sampler2D uCloud; uniform float uLevel; uniform vec3 uLight; uniform vec3 uFoam; uniform vec3 uSunDir;
        uniform vec2 uAt; uniform vec2 uStill; uniform vec3 uSpring; uniform vec3 uShallow; uniform vec3 uBreeze;
        varying vec3 vW;
        ${NOISE}
        float ground( vec2 p ) {
          vec2 uv = ( p + ${HALF.toFixed(1)} + 0.5 ) / ${N.toFixed(1)};
          vec2 e = clamp( uv, 0.004, 0.996 );
          return texture2D( uHeight, e ).r - length( uv - e ) * 40.0;
        }
        void main() {
          vec2 p = vW.xz - uAt;
          float t = uTime;
          vec2 warp = vec2( vn( p * 0.7 + t * 0.23 ), vn( p * 0.7 + 31.0 - t * 0.19 ) ) - 0.5;
          float depth = uLevel - ground( p + warp * 0.35 );
          // The edge itself is thin and uneven, so the shore never shows its triangles.
          float thin = smoothstep( 0.004, 0.05, uLevel - ground( p ) + ( vn( p * 2.3 + t * 0.12 ) - 0.5 ) * 0.045 + ( vn( p * 7.0 ) - 0.5 ) * 0.02 );
          if ( depth < -0.02 || thin < 0.01 ) discard;
          float inland = 1.0 - smoothstep( uStill.y, uStill.x, length( p ) );
          vec3 shallow = uShallow, mid = vec3( 0.085, 0.125, 0.39 ), deep = vec3( 0.030, 0.032, 0.125 );
          vec3 c = mix( shallow, mid, smoothstep( 0.08, 0.9, depth ) );
          c = mix( c, deep, smoothstep( 0.9, 3.4, depth ) );
          float a = max( mix( 0.38, 0.95, smoothstep( 0.0, 1.0, depth ) ), smoothstep( 2.2, 3.2, depth ) );
          // One looks through the water at a slant. Where that leads to where the bed is no longer drawn, nothing shows through.
          vec3 eye = vW - cameraPosition;
          a = max( a, smoothstep( ${(DROP - 1).toFixed(1)}, ${(DROP - 0.1).toFixed(1)}, - ground( p + eye.xz / max( 0.2 * length( eye.xz ), - eye.y ) * ( ${DROP.toFixed(1)} + uLevel ) ) ) );
          a = max( a, smoothstep( 112.0, 122.0, max( abs( p.x ), abs( p.y ) ) ) );
          // Warm water, milky with what it has brought up from below.
          float hot = smoothstep( uSpring.z, uSpring.z * 0.8, length( p - uSpring.xy ) );
          c = mix( c, mix( vec3( 0.38, 0.72, 0.78 ), vec3( 0.16, 0.50, 0.66 ), smoothstep( 0.1, 0.55, depth ) ), hot * 0.9 );
          // Broad patches of lighter water.
          float broad = texture2D( uCloud, p * 0.011 + t * vec2( 0.004, 0.002 ) ).r;
          c = mix( c, vec3( 0.19, 0.17, 0.46 ), smoothstep( 0.5, 0.85, broad ) * 0.45 * smoothstep( 0.6, 1.6, depth ) );
          c *= 0.86 + broad * 0.3;
          // Net of light: soft cells that open and close.
          vec2 q = p * 0.85 + warp * 1.3;
          float n1 = vn( q + t * 0.17 ), n2 = vn( q * 1.13 + 9.0 - t * 0.14 ), n3 = vn( q * 0.45 + 40.0 + t * 0.05 );
          float line = smoothstep( 0.10, 0.0, abs( n1 - n2 ) ) * smoothstep( 0.42, 0.72, n3 );
          line *= smoothstep( 0.1, 0.5, depth ) * mix( 1.0, 0.5, smoothstep( 1.0, 3.0, depth ) );
          c += vec3( 0.50, 0.48, 0.78 ) * line * 0.2;
          a += line * 0.1;
          // Swell on the open sea, with caps of foam where the wind is up.
          float open = smoothstep( 1.8, 4.2, depth );
          float along = dot( p, uBreeze.xy ), across = dot( p, vec2( - uBreeze.y, uBreeze.x ) );
          float swell2 = sin( along * 0.5 - t * 1.25 + ( vn( p * 0.05 + 3.0 ) - 0.5 ) * 4.4 ) * 0.6 + sin( along * 0.83 - t * 1.7 + across * 0.16 + ( vn( p * 0.09 ) - 0.5 ) * 3.0 ) * 0.4;
          c *= 1.0 + swell2 * ( 0.12 + uBreeze.z * 0.16 ) * open;
          // Short crescents that lie across the wind, and come apart as they run.
          float cap = fb( vec2( across * 0.36, along * 0.9 - t * 0.9 ) + 9.0 ) + ( vn( vec2( across * 0.05, along * 0.05 ) + 5.0 ) - 0.5 ) * 0.35;
          float crest = smoothstep( 0.35, 0.8, swell2 ) * smoothstep( 1.0, 0.82, swell2 * 0.9 + 0.1 * vn( p * 1.7 ) ) * smoothstep( 0.76 - uBreeze.z * 0.26, 0.92 - uBreeze.z * 0.22, cap ) * smoothstep( 0.16, 0.6, vn( p * 3.1 + warp * 3.0 ) );
          c = mix( c, vec3( 0.80, 0.80, 0.98 ), crest * open * ( 0.25 + uBreeze.z * 0.6 ) );
          // Long strokes of darker water.
          c *= 1.0 - 0.13 * smoothstep( 0.52, 0.7, vn( p * vec2( 0.22, 0.6 ) + warp + t * 0.05 ) ) * smoothstep( 0.4, 1.2, depth );
          // Foam: a steady lip and waves that roll in.
          float n = fb( p * 1.5 + vec2( t * 0.1, 0.0 ) );
          float lip = smoothstep( 0.115, 0.05, depth + ( n - 0.5 ) * 0.13 );
          // Lace behind the lip.
          float lace = smoothstep( 0.4, 0.06, depth ) * smoothstep( 0.075, 0.02, abs( vn( p * 2.6 + warp * 2.0 + vec2( t * 0.16, 0.0 ) ) - 0.5 ) );
          float swell = mix( 1.0, 0.0, inland );
          float ph = depth * 3.1 + t * 0.4 + ( fb( p * 0.13 ) - 0.5 ) * 4.0;
          float wave = fract( ph );
          float roll = smoothstep( 0.8, 0.97, wave ) * smoothstep( 1.0, 0.985, wave ) * smoothstep( 1.2, 0.2, depth ) * smoothstep( 0.36, 0.56, n + 0.08 );
          float foam = max( max( lip * mix( 0.98, 0.5, inland ), lace * swell * 0.62 ), roll * swell );
          c = mix( c, vec3( 0.93, 0.92, 1.0 ), foam );
          a = max( a, foam * 0.94 );
          // Glints.
          float g = vn( p * 3.1 + warp * 6.0 + t * 0.6 ) * vn( p * 5.7 - t * 0.45 );
          c += vec3( 1.0, 0.84, 0.72 ) * smoothstep( 0.78, 0.93, g ) * 0.5 * smoothstep( 0.3, 1.0, depth );
          float cloud = 1.0 - 0.22 * smoothstep( 0.42, 0.66, texture2D( uCloud, p * 0.0062 + t * vec2( 0.0021, 0.0009 ) ).r );
          gl_FragColor = vec4( c * uLight * cloud, min( a, 1.0 ) * thin );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), mat)
    this.mesh.renderOrder = 2
    this.show(ground)
  }
  /** Which island it laps against. */
  show(g: Ground) {
    const u = this.uniforms
    const l = g.land
    u.uHeight.value = g.heightTex
    u.uAt.value.set(l.ox, l.oz)
    u.uStill.value.set(...(l.id === 'port' ? [2, 1] : [80, 62]) as [number, number])
    u.uSpring.value.set(SPRING.x, SPRING.z, l.id === 'snow' ? 13 : 0.001)
    u.uShallow.value.set(...(SHALLOW[l.id] ?? [0.36, 0.43, 0.76]))
  }
}
