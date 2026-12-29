// The look: soft clean light, wind, cloud shadows, and a hole in whatever hides the player.

import * as THREE from 'three'
import { mulberry, noise2 } from '../sim/rng.ts'

/** Shared by every material. */
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0.4) },
  /** Screen x, y, radius in pixels and view depth of the player. */
  uHole: { value: new THREE.Vector4(-999, -999, 1, 0) },
  /** Height above which leaves and roofs give way in a wider circle, and how wide. */
  uOver: { value: new THREE.Vector2(999, 1) },
  uCloud: { value: null as THREE.Texture | null },
  uCloudy: { value: 0.32 },
  /** Lights of the northern night, 0 to 1. */
  uAurora: { value: 0 },
  /** How thick the fog lies on the misty island, 0 to 1. */
  uMist: { value: 0.3 },
  /** How hard it rains, 0 to 1. */
  uWet: { value: 0 },
  uRim: { value: new THREE.Color(0.35, 0.42, 0.5) },
  uGlowColor: { value: new THREE.Color(1, 0.93, 0.7) },
  /** Which 2 m tiles have a floor on them. */
  uBuilt: { value: floorMask() },
}
function floorMask() {
  const t = new THREE.DataTexture(new Uint8Array(128 * 128), 128, 128, THREE.RedFormat)
  t.needsUpdate = true
  return t
}
/** Clears plants away from under what is built. The mask lies over one island, `at` its middle. */
export function markFloors(tiles: Iterable<string>, at: { ox: number; oz: number } = { ox: 0, oz: 0 }) {
  const t = U.uBuilt.value
  const d = t.image.data as Uint8Array
  d.fill(0)
  for (const k of tiles) {
    const c = k.indexOf(',')
    const x = Number(k.slice(0, c)) - at.ox / 2 + 64
    const z = Number(k.slice(c + 1)) - at.oz / 2 + 64
    if (x >= 0 && z >= 0 && x < 128 && z < 128) d[z * 128 + x] = 255
  }
  t.needsUpdate = true
}

/** Colour grade: warm lights, violet darks, a firm middle and a soft shoulder. */
export const TONE = `vec3 styleTone( vec3 color ) {
    float g = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    color = max( vec3( 0.0 ), mix( vec3( g ), color, 1.07 ) );
    float low = 1.0 - smoothstep( 0.0, 0.16, g );
    color = mix( color, color * vec3( 0.98, 0.86, 1.16 ) + vec3( 0.0030, 0.0012, 0.0064 ), low * 0.75 );
    color *= mix( vec3( 1.0 ), vec3( 1.045, 1.0, 0.94 ), smoothstep( 0.12, 0.7, g ) );
    // Straight in the middle, a soft shoulder at the top.
    float p = max( color.r, max( color.g, color.b ) );
    const float k = 0.7;
    if ( p > k ) {
      float d = 1.0 - k;
      float q = 1.0 - d * d / ( p + d - k );
      color *= q / p;
      color = mix( color, vec3( q ), 1.0 - 1.0 / ( 0.14 * ( p - q ) + 1.0 ) );
    }
    return color;
  }`
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `${TONE}
  vec3 CustomToneMapping( vec3 color ) { return styleTone( color * toneMappingExposure ); }`,
)

/** A tiling cloud of soft noise. */
export function cloudTexture(): THREE.Texture {
  const n = 128
  const data = new Uint8Array(n * n)
  const wrap = (x: number, y: number, f: number, s: number) => {
    // Blend copies so that the edges meet.
    const u = x / n
    const v = y / n
    const a = noise2(x * f, y * f, s)
    const b = noise2((x - n) * f, y * f, s)
    const c = noise2(x * f, (y - n) * f, s)
    const d = noise2((x - n) * f, (y - n) * f, s)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = wrap(i, j, 5 / n, 1) * 0.62 + wrap(i, j, 11 / n, 2) * 0.3 + wrap(i, j, 23 / n, 3) * 0.14
    data[j * n + i] = Math.max(0, Math.min(255, 128 + v * 190))
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export interface StyleOptions {
  /** Moves with the wind where the model says so. */
  sway?: boolean
  /** Has per-instance shake and glow (aFx: time of last knock, glow, fade). */
  fx?: boolean
  /** Is not drawn where a floor has been laid. */
  clear?: boolean
  /** Opens up where it would hide the player. */
  hole?: boolean
  /** Has polished and glowing parts where the model says so. */
  gloss?: boolean
  /** Is thin and seen from both sides: how light its far side is. */
  back?: number
  rim?: number
  /** Extra uniforms and shader edits. */
  uniforms?: Record<string, THREE.IUniform>
  edit?: (s: { vertexShader: string; fragmentShader: string }) => void
  key?: string
}

const SHADOW =
  'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )'

const BAYER = `
float bayer4( vec2 p ) {
  vec2 q = floor( mod( p, 4.0 ) );
  float a = mod( q.x, 2.0 ) * 2.0 + mod( q.y, 2.0 ) * 3.0 - 4.0 * mod( q.x, 2.0 ) * mod( q.y, 2.0 );
  vec2 h = floor( q / 2.0 );
  float b = h.x * 2.0 + h.y * 3.0 - 4.0 * h.x * h.y;
  return ( a * 4.0 + b + 0.5 ) / 16.0;
}`

export function stylize<T extends THREE.Material>(mat: T, o: StyleOptions = {}): T {
  const flags = [o.sway && 'STYLE_SWAY', o.fx && 'STYLE_FX', o.hole && 'STYLE_HOLE', o.clear && 'STYLE_CLEAR', o.gloss && 'STYLE_GLOSS'].filter(Boolean) as string[]
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms ?? {})
    const defs = flags.map((f) => `#define ${f}\n`).join('')
    s.vertexShader = defs + s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        uniform vec2 uWind;
        varying vec3 vWorld;
        varying float vLeaf;
        #ifdef STYLE_SWAY
          attribute float aSway;
        #endif
        #ifdef STYLE_CLEAR
          uniform sampler2D uBuilt;
        #endif
        #ifdef STYLE_FX
          attribute vec3 aFx;
          varying vec3 vFx;
        #endif
        #ifdef STYLE_GLOSS
          attribute vec2 aMat;
          varying vec2 vMat;
        #endif`)
      .replace('#include <project_vertex>', `
        #ifdef STYLE_GLOSS
          vMat = aMat;
        #endif
        vec4 styled = vec4( transformed, 1.0 );
        #ifdef USE_BATCHING
          styled = batchingMatrix * styled;
        #endif
        #ifdef USE_INSTANCING
          styled = instanceMatrix * styled;
        #endif
        styled = modelMatrix * styled;
        #ifdef STYLE_CLEAR
          styled.y -= 60.0 * step( 0.5, textureLod( uBuilt, ( instanceMatrix[ 3 ].xz + 128.0 ) / 256.0, 0.0 ).r );
        #endif
        vLeaf = 0.0;
        #ifdef STYLE_SWAY
          vLeaf = clamp( aSway * 4.0, 0.0, 1.0 );
          float gust = sin( uTime * 1.3 + styled.x * 0.18 + styled.z * 0.13 ) * 0.6 + sin( uTime * 2.7 + styled.x * 0.51 - styled.z * 0.37 ) * 0.25 + 0.35;
          float flutter = sin( uTime * 6.1 + styled.x * 3.1 + styled.z * 2.3 + styled.y * 4.0 ) * 0.22;
          styled.xz += uWind * ( gust + flutter ) * aSway;
          styled.y += flutter * aSway * 0.35;
        #endif
        #ifdef STYLE_FX
          vFx = aFx;
          float since = uTime - aFx.x;
          if ( since < 0.7 ) styled.x += sin( since * 46.0 ) * exp( - since * 7.5 ) * 0.055 * max( 0.0, transformed.y );
        #endif
        vWorld = styled.xyz;
        vec4 mvPosition = viewMatrix * styled;
        gl_Position = projectionMatrix * mvPosition;`)
    s.fragmentShader = defs + s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uHole;
        uniform vec2 uOver;
        uniform sampler2D uCloud;
        uniform float uCloudy;
        uniform float uAurora;
        uniform float uWet;
        uniform float uTime;
        uniform vec3 uRim;
        uniform vec3 uGlowColor;
        varying vec3 vWorld;
        varying float vLeaf;
        #ifdef STYLE_FX
          varying vec3 vFx;
        #endif
        #ifdef STYLE_GLOSS
          varying vec2 vMat;
        #endif
        ${BAYER}`)
      .replace('void main() {', `void main() {
        float styleFade = 1.0;
        #ifdef STYLE_HOLE
          if ( vViewPosition.z < uHole.w - 0.9 ) {
            float hd = distance( gl_FragCoord.xy, uHole.xy ) / uHole.z;
            styleFade = min( styleFade, 0.12 + 0.88 * smoothstep( 0.62, 1.0, hd ) );
            float od = distance( gl_FragCoord.xy, uHole.xy ) / uOver.y;
            styleFade = min( styleFade, 0.1 + 0.9 * max( smoothstep( 0.7, 1.0, od ), 1.0 - smoothstep( uOver.x, uOver.x + 0.5, vWorld.y ) ) );
          }
        #endif
        #ifdef STYLE_FX
          styleFade = min( styleFade, 1.0 - vFx.z );
        #endif
        if ( styleFade < 0.99 && bayer4( gl_FragCoord.xy ) > styleFade ) discard;`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
        .replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
          directLight.color *= 1.0 - uCloudy * smoothstep( 0.42, 0.66, texture2D( uCloud, vWorld.xz * 0.0062 + uTime * vec2( 0.0021, 0.0009 ) ).r );
          if ( uAurora > 0.01 ) {
            // Curtains of light that wander over the land.
            float au = texture2D( uCloud, vWorld.xz * vec2( 0.0052, 0.0019 ) + uTime * vec2( 0.0052, 0.0017 ) ).r + 0.05 * sin( vWorld.x * 0.5 + vWorld.z * 0.2 + uTime * 0.7 );
            directLight.color += uAurora * smoothstep( 0.43, 0.50, au ) * smoothstep( 0.68, 0.55, au ) * mix( vec3( 0.10, 1.35, 0.45 ), vec3( 0.95, 0.20, 1.10 ), smoothstep( 0.50, 0.62, au ) );
          }
          // Light and shade part cleanly, which also hides the grain of the shadow map where light only grazes.
          directLight.color *= mix( smoothstep( 0.03, 0.26, dot( geometryNormal, directLight.direction ) ), 1.0, vLeaf );`)
        .replace(SHADOW, `styleShadow( ${SHADOW} )`))
      .replace('void main() {', `float styleShadow( float v ) { return mix( v, 1.0, vLeaf * 0.62 ); }
      void main() {`)
      .replace('#include <opaque_fragment>', `
        float rimK = pow( 1.0 - ${o.back ? 'abs' : 'saturate'}( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
        ${o.back ? `if ( ! gl_FrontFacing ) outgoingLight *= ${o.back.toFixed(3)};` : ''}
        outgoingLight += uRim * rimK * ${(o.rim ?? 0.5).toFixed(3)} * ( 0.35 + diffuseColor.rgb );
        #ifdef STYLE_GLOSS
          if ( vMat.x > 0.01 ) {
            // Metal the way it is painted: pale sky above, a dark band, warm ground below, one clean highlight.
            vec3 gV = normalize( vViewPosition );
            float gUp = dot( reflect( - gV, normal ), normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
            vec3 gEnv = mix( uRim * 0.18, uRim * 2.3 + 0.16, smoothstep( 0.02, 0.62, gUp ) );
            gEnv = mix( gEnv, directionalLights[ 0 ].color * vec3( 0.20, 0.15, 0.11 ), smoothstep( 0.0, -0.7, gUp ) );
            vec3 gW = vec3( 0.33 );
            float gLit = clamp( dot( reflectedLight.directDiffuse, gW ) / max( 1e-4, dot( directionalLights[ 0 ].color * diffuseColor.rgb * RECIPROCAL_PI, gW ) ), 0.0, 1.0 );
            float gSpot = pow( max( dot( normal, normalize( directionalLights[ 0 ].direction + gV ) ), 0.0 ), mix( 9.0, 46.0, vMat.x ) );
            outgoingLight = outgoingLight * ( 1.0 - 0.45 * vMat.x ) + diffuseColor.rgb * gEnv * vMat.x * 0.95;
            outgoingLight += directionalLights[ 0 ].color * smoothstep( 0.22, 0.62, gSpot ) * smoothstep( 0.0, 0.3, gLit ) * vMat.x * 0.27 * ( 0.3 + 0.7 * diffuseColor.rgb );
          }
          outgoingLight += diffuseColor.rgb * vMat.y;
        #endif
        #ifdef STYLE_FX
          outgoingLight = mix( outgoingLight * ( 1.0 + 0.3 * vFx.y ), uGlowColor, vFx.y * ( 0.07 + 0.36 * rimK ) );
        #endif
        #include <opaque_fragment>`)
    o.edit?.(s)
  }
  mat.customProgramCacheKey = () => flags.join() + (o.rim ?? 0.5) + (o.back ?? '') + (o.key ?? '')
  return mat
}

export const lambert = (p: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...p })

const cache = new Map<string, THREE.Texture>()
export function canvasTexture(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true): THREE.Texture {
  const had = cache.get(key)
  if (had) return had
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

/** Soft round light, for glows. */
export const glowTexture = () =>
  canvasTexture('glow', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.42)')
    g.addColorStop(0.6, 'rgba(255,255,255,0.09)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

/** Brush marks used to paint the ground. */
export const strokeTexture = () =>
  canvasTexture('stroke', 256, 256, (c) => {
    const rng = mulberry(3)
    c.clearRect(0, 0, 256, 256)
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * 128
      const oy = Math.floor(k / 2) * 128
      for (let i = 0; i < 90; i++) {
        const y = 24 + rng() * 80
        const edge = 1 - Math.abs(y - 64) / 44
        const x0 = 10 + rng() * 22 + (1 - edge) * 14
        const x1 = 118 - rng() * 26 - (1 - edge) * 18
        c.strokeStyle = `rgba(255,255,255,${0.1 + rng() * 0.3})`
        c.lineWidth = 1.5 + rng() * 4
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(ox + x0, oy + y)
        c.quadraticCurveTo(ox + 64, oy + y + (rng() - 0.5) * 12, ox + x1, oy + y + (rng() - 0.5) * 5)
        c.stroke()
      }
    }
  }, false)

/** Tiling brushwork in grey, used to roughen the painted ground up close. */
export const grainTexture = () => {
  const t = canvasTexture('grain', 512, 512, (c) => {
    const rng = mulberry(8)
    c.fillStyle = '#808080'
    c.fillRect(0, 0, 512, 512)
    c.lineCap = 'round'
    for (let i = 0; i < 2600; i++) {
      const x = rng() * 512
      const y = rng() * 512
      const a = (rng() - 0.5) * 1.3
      const l = 10 + rng() * 34
      const g = Math.floor(70 + rng() * 116)
      c.strokeStyle = `rgba(${g},${g},${g},${0.25 + rng() * 0.4})`
      c.lineWidth = 3 + rng() * 10
      const dx = Math.cos(a) * l
      const dy = Math.sin(a) * l
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
        if (x + ox < -60 || x + ox > 572 || y + oy < -60 || y + oy > 572) continue
        c.beginPath()
        c.moveTo(x + ox - dx / 2, y + oy - dy / 2)
        c.quadraticCurveTo(x + ox, y + oy + (i % 7) - 3, x + ox + dx / 2, y + oy + dy / 2)
        c.stroke()
      }
    }
  }, false)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** What a small sun is made of: pale in the middle, deep at its rim, never quite still. `live` goes from 1 to 0 when it goes out. */
export function sunSkin() {
  const live = { value: 1 }
  const skin = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uLive: live },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        vP = normalize( position );
        vec4 p = modelViewMatrix * vec4( position, 1.0 );
        vN = normalMatrix * normal;
        vV = - p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uLive;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        float f = clamp( dot( normalize( vN ), normalize( vV ) ), 0.0, 1.0 );
        float w = sin( vP.x * 5.1 + uTime * 0.7 + sin( vP.y * 4.3 - uTime * 0.5 ) * 1.6 ) * sin( vP.z * 4.7 - uTime * 0.6 + sin( vP.x * 3.9 ) * 1.4 );
        vec3 c = mix( vec3( 1.25, 0.34, 0.07 ), vec3( 1.9, 1.5, 0.85 ), smoothstep( 0.08, 0.86, f + w * 0.17 ) );
        gl_FragColor = vec4( mix( vec3( 0.35, 0.1, 0.12 ), c, uLive ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return { skin, live }
}
