// What the ground of every island is made of, and the colours it is painted in.

import * as THREE from 'three'
import type { Land, LandId } from '../sim/land.ts'
import { DAWN, FROZEN, HALL, HOLLOW, MOON_POND, OASIS, RED_POOL, SPRING, STUMPS, type Mist, type Port, type Red, type Snow } from '../sim/lands.ts'
import { clamp, fbm, noise2, smoothstep } from '../sim/rng.ts'
import { HILL } from '../sim/terrain.ts'

/** What the ground is made of at a point, 0..1 each. The rest is the first ground of the island. */
export interface Soil {
  sand: number
  /** Under trees at home, by the pool in the desert, lake ice in the snow, laid stone in the harbour. */
  forest: number
  dirt: number
  rock: number
  /** Second ground: golden birch land, dunes, the floor of the taiga, heather. */
  gold: number
  /** Third ground: whatever lies up high. */
  cool: number
  /** By fresh water, away from the beach. */
  bank: number
}

function homeSoil(t: Land, x: number, z: number): Soil {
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
  const dirt = smoothstep(1.9, 0.7, t.trailAt(x, z)) * (1 - sand) * smoothstep(-0.1, 0.2, h)
  return {
    sand,
    forest: clamp((oak * 0.75 + high * 0.55 + gold * 0.28) * smoothstep(-0.35, 0.35, patch) * (1 - hill)),
    dirt: clamp(dirt + hill * 0.25 * smoothstep(0.1, 0.4, patch)),
    rock: clamp(smoothstep(0.75, 1.3, slope) + hill * smoothstep(-0.5, 0.3, patch) * 0.9),
    gold,
    cool: clamp(high * 0.95),
    bank: smoothstep(bw + 0.5, bw + 4.5, c),
  }
}
/** 1 in the middle of an oval, 0 on its edge, less outside. */
const inOval = (x: number, z: number, o: { x: number; z: number; rx: number; rz: number }) => 1 - Math.hypot((x - o.x) / o.rx, (z - o.z) / o.rz)

/** How green it is under the palms. */
export const lush = (l: Land, x: number, z: number, h = l.h(x, z)) =>
  smoothstep(-0.16, 0.24, inOval(x, z, OASIS) + 0.22 * noise2(x * 0.13, z * 0.13, l.seed + 41)) * smoothstep(3, 2.1, h)
function redSoil(l: Red, x: number, z: number): Soil {
  const c = l.coastal(x, z)
  const h = l.h(x, z)
  const bw = l.beachWidth(x, z)
  const patch = fbm(x * 0.08, z * 0.08, l.seed + 40, 3)
  const high = smoothstep(3.3, 4.6, h) * smoothstep(-1, 3, l.mesa(x, z, c))
  const pool = inOval(x, z, RED_POOL)
  const sand = Math.max(1 - smoothstep(bw - 0.6, bw + 1.6, c), h < 0.35 ? smoothstep(0.42, 0.1, h) : 0)
  return {
    sand,
    forest: lush(l, x, z, h),
    dirt: clamp(smoothstep(2.3, 0.7, l.trailAt(x, z)) * (1 - sand) * smoothstep(-0.1, 0.2, h) * 0.9),
    rock: clamp(smoothstep(0.75, 1.3, l.slope(x, z)) + high * smoothstep(0.22, 0.6, patch) * 0.55),
    gold: l.dunes(x, z, c),
    cool: high,
    bank: smoothstep(-1.6, -0.6, pool),
  }
}
function snowSoil(l: Snow, x: number, z: number): Soil {
  const c = l.coastal(x, z)
  const h = l.h(x, z)
  const bw = l.beachWidth(x, z)
  const wob = 10 * noise2(x * 0.04, z * 0.04, l.seed + 20)
  const taiga = smoothstep(-6, -20, x + wob) * smoothstep(4.6, 3.6, h) + smoothstep(0.3, 0.55, noise2(x * 0.035, z * 0.035, l.seed + 21)) * smoothstep(10, 50, z)
  const lake = smoothstep(-0.03, 0.04, inOval(x, z, FROZEN) + 0.06 * noise2(x * 0.1, z * 0.1, l.seed + 11)) * smoothstep(0.9, 0.6, h)
  const sand = Math.max(1 - smoothstep(bw - 0.6, bw + 1.4, c), h < 0.35 ? smoothstep(0.4, 0.1, h) : 0)
  const hall = smoothstep(HALL.r + 1, HALL.r - 3, Math.hypot(x - HALL.x, z - HALL.z))
  const warm = smoothstep(-0.55, -0.12, inOval(x, z, SPRING))
  return {
    sand,
    forest: Math.max(lake, hall * 0.8),
    dirt: clamp(smoothstep(1.9, 0.6, l.trailAt(x, z)) * (1 - sand) * (1 - lake) * 0.8),
    rock: clamp(smoothstep(0.75, 1.3, l.slope(x, z)) + warm * 0.75 * smoothstep(-0.3, 0.3, noise2(x * 0.3, z * 0.3, l.seed + 42))),
    gold: clamp(taiga) * (1 - lake),
    cool: smoothstep(6.6, 8, h),
    bank: smoothstep(bw + 0.5, bw + 4.5, c),
  }
}
function portSoil(l: Port, x: number, z: number): Soil {
  const c = l.coastal(x, z)
  const h = l.h(x, z)
  const bw = l.beachWidth(x, z)
  const paved = l.stone(x, z)
  const heather = smoothstep(0.06, 0.3, fbm(x * 0.07, z * 0.07, l.seed + 40, 3) + (h > 4 ? 0.1 : 0))
  const sand = Math.max(1 - smoothstep(bw - 0.6, bw + 1.4, c), h < 0.35 ? smoothstep(0.42, 0.1, h) : 0) * (1 - paved)
  return {
    sand,
    forest: paved * smoothstep(0.2, 0.9, h),
    dirt: clamp(smoothstep(1.9, 0.6, l.trailAt(x, z)) * (1 - sand) * smoothstep(-0.1, 0.2, h)) * (1 - paved),
    rock: clamp(smoothstep(0.75, 1.3, l.slope(x, z))) * (1 - paved),
    gold: heather * (1 - paved),
    cool: smoothstep(4, 5.2, h),
    bank: 0,
  }
}
function mistSoil(l: Mist, x: number, z: number): Soil {
  const c = l.coastal(x, z)
  const h = l.h(x, z)
  const bw = l.beachWidth(x, z)
  const patch = fbm(x * 0.085, z * 0.085, l.seed + 40, 3)
  const hollow = smoothstep(-0.02, 0.1, inOval(x, z, HOLLOW)) * smoothstep(4.2, 3, h)
  const hill = smoothstep(DAWN.r + 2, DAWN.r - 3, Math.hypot(x - DAWN.x, z - DAWN.z)) * smoothstep(7, 8.6, h)
  const pond = inOval(x, z, MOON_POND)
  const sand = Math.max(1 - smoothstep(bw - 0.6, bw + 1.6, c), h < 0.35 ? smoothstep(0.42, 0.1, h) : 0)
  return {
    sand,
    forest: clamp(smoothstep(0.02, 0.34, patch) * (1 - hill) * (1 - hollow) * 0.95),
    dirt: clamp(smoothstep(2, 0.6, l.trailAt(x, z)) * (1 - sand) * smoothstep(-0.1, 0.2, h) * 0.9),
    rock: clamp(smoothstep(0.75, 1.3, l.slope(x, z)) + hollow * smoothstep(-0.5, 0.35, patch)),
    gold: clamp(l.dusky(x, z) + 0.6 * smoothstep(-0.02, 0.16, inOval(x, z, STUMPS)) * smoothstep(-0.1, 0.4, patch)),
    cool: Math.max(hill, smoothstep(4.2, 5.6, h) * 0.45),
    bank: Math.max(smoothstep(-0.9, -0.3, pond), smoothstep(bw + 0.5, bw + 4.5, c)),
  }
}
export function soilAt(l: Land, x: number, z: number): Soil {
  switch (l.id) {
    case 'red': return redSoil(l as Red, x, z)
    case 'snow': return snowSoil(l as Snow, x, z)
    case 'port': return portSoil(l as Port, x, z)
    case 'mist': return mistSoil(l as Mist, x, z)
    default: return homeSoil(l, x, z)
  }
}

export interface Palette {
  /** Three grounds, each: dark, light, highlight, bare dark, bare light. */
  grounds: number[]
  /** How strongly the highlight and the bare patches show in each. */
  show: [number, number][]
  /** What covers the ground in patches: dark, light, patch, up high. */
  floor: number[]
  /** Dark, light, crack, edge. */
  rock: number[]
  /** Dark, light, highlight, low; then dark and light up high. */
  dirt: number[]
  /** Dark, light, low, highlight, wet, two colours under water, deep down. */
  sand: number[]
  /** Dark, light, wet, deep. */
  bank: number[]
  /** Faces too steep to stand on. */
  steep: number
  /** What the shade under things tends to. */
  shade: number
  /** Added to the ground's own colour at the tips of the grass. */
  tip: [number, number, number]
  /** Light that wanders through the tips of the grass, if any does. */
  shimmer?: [number, number, number]
  /** More strokes for the painter: may change `c`, knows `w a b n1 n2 n3 h`. */
  extra?: string
  /** Painted into the ground up close, where `mk` says so: may change `paint`, knows `gw g1 g2 g3 mk`. */
  detail?: string
  /** Where `detail` goes, from the soils: `a` and `b` as in the painter. */
  mask?: string
}

export const PALETTES: Partial<Record<LandId, Palette>> & { home: Palette } = {
  home: {
    grounds: [0x5f7a35, 0x829f45, 0xa4ba56, 0x85753f, 0xa28f50, 0x7c7238, 0x9f8c46, 0xc3a657, 0x7e5e3f, 0x9a744c, 0x4c6044, 0x6a7b54, 0x86935f, 0x61555a, 0x7a6865],
    show: [[0.7, 0.62], [0.65, 0.62], [0.55, 0.62]],
    floor: [0x4a5a30, 0x646a38, 0x755a40, 0x485242],
    rock: [0x837678, 0xa3938a, 0x6c6474, 0xc0ab98],
    dirt: [0x8c6d50, 0xad8962, 0xc7a57a, 0x735848, 0x7d6d6c, 0x9c8a80],
    sand: [0xe0ab78, 0xf0c492, 0xce966a, 0xfddcae, 0xb27c66, 0xa9809a, 0xc79aa2, 0x6a5a92],
    bank: [0x6e5a48, 0x8f7a5e, 0x5a4a4a, 0x57507a],
    steep: 0x8c858c, shade: 0x5c4770, tip: [0.095, 0.082, 0.01],
  },
  red: {
    grounds: [0xc26c3c, 0xd68448, 0xeaa45c, 0xb4853c, 0xd2a44c, 0xdc8d54, 0xeba665, 0xfac684, 0xcd7748, 0xdc8b57, 0xae5538, 0xc36a43, 0xdc8c56, 0x964a36, 0xa85a40],
    show: [[0.6, 0.55], [0.62, 0.4], [0.55, 0.5]],
    floor: [0x66752f, 0x8d9a3e, 0xc0a04c, 0x8d9a3e],
    rock: [0x8e4638, 0xac5b42, 0x6a3340, 0xcc8058],
    dirt: [0xcf8652, 0xe4a56c, 0xf6c88c, 0xb96e46, 0xba6e4a, 0xce8a5e],
    sand: [0xe2a272, 0xf2be8c, 0xd08d62, 0xffdcac, 0xb8765c, 0xa97a92, 0xc7949a, 0x64568e],
    bank: [0x8d6038, 0xae7f48, 0x6e4c3c, 0x46707e],
    steep: 0x94493b, shade: 0x7c3f50, tip: [0.2, 0.125, 0.012],
    extra: `
      // Wind lays the sand in long soft bands.
      float band = sin( ( w.y * 0.9 + w.x * 0.38 + n1 * 9.0 ) * 1.1 ) * 0.5 + 0.5;
      c = mix( c, c * vec3( 0.93, 0.86, 0.84 ), smoothstep( 0.55, 1.0, band ) * b.r * 0.8 );`,
    mask: 'clamp( b.r * ( 1.0 - a.b ) + a.r * step( 0.3, h ) * 0.4, 0.0, 1.0 )',
    detail: `
      float rp = sin( ( gw.y * 0.93 + gw.x * 0.37 ) * 6.4 + g1 * 4.2 + g3 * 2.4 );
      paint *= 1.0 + rp * vec3( 0.05, 0.07, 0.08 ) * mk;`,
  },
  snow: {
    grounds: [0xb6bce6, 0xcfd5f4, 0xe9edff, 0xa3a9da, 0xbbc1ea, 0xa8a9d2, 0xc3c6e8, 0xe0e4fb, 0x7b6d98, 0x94849f, 0x9ca8e6, 0xbac6f6, 0xe2ecff, 0x808dda, 0x98a7f0],
    show: [[0.72, 0.5], [0.6, 0.5], [0.6, 0.45]],
    floor: [0x7b93d8, 0x9cb6ec, 0x6a80d2, 0x93abe8],
    rock: [0x6b63a2, 0x8b85c2, 0x4d4582, 0xbab8ea],
    dirt: [0x9c9ac8, 0xb6b4dc, 0xd2d2f0, 0x8682b4, 0x9a9ccc, 0xb4b8e2],
    sand: [0x9d98be, 0xbcb7d6, 0x847ea8, 0xdedcf2, 0x69638f, 0x6f6aa4, 0x8a86bc, 0x484486],
    bank: [0x8d6b6c, 0xb48d7e, 0x7c5b5e, 0x3f93a4],
    steep: 0x6d66a8, shade: 0x8a86c8, tip: [0.12, 0.12, 0.16],
    extra: `
      // Hollows hold the blue of the sky.
      c = mix( c, c * vec3( 0.86, 0.89, 1.0 ), smoothstep( 0.5, 0.66, fb( w * 0.07 + 11.0 ) ) * 0.75 * ( 1.0 - a.b ) );
      float ice = cut( a.g, n2, 0.1 );
      float cr = min( abs( vn( w * 0.33 + n2 * 1.6 ) - 0.5 ), abs( vn( w * 0.61 + 17.0 + n2 ) - 0.5 ) );
      c = mix( c, vec3( 0.86, 0.92, 1.0 ), ice * smoothstep( 0.035, 0.008, cr ) * 0.75 );
      c = mix( c, vec3( 0.90, 0.93, 1.0 ), ice * smoothstep( 0.52, 0.7, n1 * 0.6 + n3 * 0.4 ) * 0.7 );`,
    mask: 'cut( a.g, n2, 0.1 ) * 0.5 + 0.5 * step( a.r, 0.5 ) * step( a.a, 0.4 )',
    detail: `
      // Single grains catch the light.
      vec2 gc = floor( gw * 17.0 );
      float gr = fract( sin( dot( gc, vec2( 41.3, 289.1 ) ) ) * 43758.5453 );
      float wink = step( 0.988, gr ) * ( 0.35 + 0.65 * step( 0.6, fract( gr * 917.0 + uTime * 0.13 + vViewPosition.x * 0.11 + vViewPosition.y * 0.07 ) ) );
      vec2 gf = fract( gw * 17.0 ) - 0.5;
      paint += wink * smoothstep( 0.3, 0.1, length( gf ) ) * 0.3 * smoothstep( 0.2, 0.5, mk );`,
  },
  port: {
    grounds: [0x67713c, 0x868d4a, 0xa8aa5c, 0x7d6a4e, 0x9a8560, 0x6c6152, 0x897662, 0xb08a86, 0x6f6a45, 0x8d8250, 0x5d6448, 0x7a7c56, 0x9a9466, 0x6a5c5e, 0x84726c],
    show: [[0.65, 0.55], [0.7, 0.5], [0.5, 0.6]],
    floor: [0xa8745a, 0xc08c6c, 0x94664f, 0xa8745a],
    rock: [0x6d6482, 0x8c829a, 0x564e70, 0xb2a4b2],
    dirt: [0x946f58, 0xb28b6a, 0xcaa782, 0x785847, 0x846e66, 0x9e8878],
    sand: [0xaa9288, 0xc6ac9a, 0x8c7880, 0xe0c8b2, 0x7a6470, 0x7d7096, 0x9a8cae, 0x524884],
    bank: [0x6e5a48, 0x8f7a5e, 0x5a4a4a, 0x57507a],
    steep: 0x77708c, shade: 0x554468, tip: [0.09, 0.075, 0.018],
    mask: 'smoothstep( 0.42, 0.62, a.g + ( n3 - 0.5 ) * 0.25 )',
    detail: `
      vec2 fl = texture2D( uDetail, gw / 6.4 ).rg;
      vec3 slab = mix( vec3( 0.60, 0.44, 0.38 ), vec3( 0.76, 0.58, 0.46 ), fl.r ) * ( 0.84 + g3 * 0.32 );
      slab = mix( slab, vec3( 0.62, 0.55, 0.52 ), smoothstep( 0.55, 0.8, g2 ) * 0.45 );
      slab = mix( vec3( 0.43, 0.35, 0.31 ) * ( 0.75 + g1 * 0.5 ), slab, smoothstep( 0.04, 0.27, fl.g ) );
      slab *= 0.94 + 0.1 * smoothstep( 0.3, 0.8, fl.g );
      paint = mix( paint, slab * ( 0.72 + 0.28 * smoothstep( 0.2, 0.75, dot( paint, vec3( 0.4 ) ) ) ), mk );`,
  },
  mist: {
    grounds: [0x3f25a6, 0x5733cc, 0x7446e6, 0x5a1c9e, 0x8a2cc4, 0x5c2c96, 0x7c3cac, 0xa850b4, 0x7a2a6c, 0xa24a78, 0x5648c0, 0x7060e0, 0x988cf4, 0x4a3ca2, 0x6656c4],
    show: [[0.6, 0.62], [0.6, 0.6], [0.6, 0.45]],
    floor: [0x35187e, 0x4a2298, 0x861fa4, 0x3c2a96],
    rock: [0x3d3a9c, 0x5552bc, 0x2a2476, 0x8a88ea],
    dirt: [0x6a4aa4, 0x8a68c0, 0xac8cdc, 0x523688, 0x6a5ab4, 0x8c7cd2],
    sand: [0x7f78cc, 0x9f94e0, 0x6660b4, 0xe0b8ee, 0x534a98, 0x5a58a8, 0x7a78c8, 0x2e2a74],
    bank: [0x3a2880, 0x543ea0, 0x2a2066, 0x2f62a8],
    steep: 0x57529e, shade: 0x4a2f9c, tip: [0.015, 0.1, 0.2], shimmer: [0.06, 0.62, 0.95],
    extra: `
      // Leaves that fell last night, still bright.
      float lf = smoothstep( 0.6, 0.72, fb( w * 0.9 + 77.0 ) ) * smoothstep( 0.45, 0.6, n1 );
      c = mix( c, mix( vec3( 0.62, 0.12, 0.80 ), vec3( 0.80, 0.22, 0.42 ), b.r ), lf * 0.6 * ( 1.0 - a.a ) );`,
    mask: 'clamp( cut( a.a, n2, 0.12 ) * step( h, 2.95 ) + b.a * smoothstep( 1.4, 0.4, h ) * 0.7, 0.0, 1.0 )',
    detail: `
      // Dust of the stones, each grain with its own moment.
      vec2 gc = floor( gw * 13.0 );
      float gr = fract( sin( dot( gc, vec2( 41.3, 289.1 ) ) ) * 43758.5453 );
      float wink = step( 0.975, gr ) * ( 0.25 + 0.75 * smoothstep( 0.75, 1.0, sin( uTime * 0.9 + gr * 917.0 + gw.x * 0.4 ) ) );
      paint += vec3( 0.75, 0.85, 1.0 ) * wink * smoothstep( 0.34, 0.08, length( fract( gw * 13.0 ) - 0.5 ) ) * 0.5 * smoothstep( 0.15, 0.5, mk );`,
  },
}
export const paletteOf = (l: Land): Palette => PALETTES[l.id] ?? PALETTES.home

let flags: THREE.DataTexture | null = null
/** Tiling flagstones: how light each is, and how far it is to its edge. 6.4 m across. */
export function flagstones(): THREE.Texture {
  if (flags) return flags
  const n = 256
  const cells = 9
  const at: [number, number, number][] = []
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const r = (k: number) => {
      const v = Math.sin((i * 127.1 + j * 311.7 + k * 74.7) * 1.31) * 43758.5453
      return v - Math.floor(v)
    }
    at.push([(i + 0.5 + (j % 2) * 0.5 + (r(1) - 0.5) * 0.62) / cells, (j + 0.5 + (r(2) - 0.5) * 0.5) / cells, r(3)])
  }
  const d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / n, y / n]
    const ci = Math.floor(u * cells)
    const cj = Math.floor(v * cells)
    let best = 9
    let own = at[0]
    let ox = 0
    let oz = 0
    const near: [number, number, number][] = []
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const [i, j] = [(ci + di + cells) % cells, (cj + dj + cells) % cells]
      const p = at[j * cells + i]
      let [px, pz] = [p[0] - u, p[1] - v]
      px -= Math.round(px)
      pz -= Math.round(pz)
      const q = Math.hypot(px, pz)
      near.push([px, pz, p[2]])
      if (q < best) {
        best = q
        own = p
        ;[ox, oz] = [px, pz]
      }
    }
    let edge = 9
    for (const [px, pz] of near) {
      const l = Math.hypot(px - ox, pz - oz)
      if (l > 1e-5) edge = Math.min(edge, ((px + ox) / 2) * ((px - ox) / l) + ((pz + oz) / 2) * ((pz - oz) / l))
    }
    // Metres to the edge, 0.2 m being all the way in.
    d.set([own[2] * 255, clamp((edge * 6.4) / 0.2) * 255, 0, 255], (y * n + x) * 4)
  }
  flags = new THREE.DataTexture(d, n, n, THREE.RGBAFormat)
  flags.wrapS = flags.wrapT = THREE.RepeatWrapping
  flags.magFilter = THREE.LinearFilter
  flags.minFilter = THREE.LinearMipmapLinearFilter
  flags.generateMipmaps = true
  flags.anisotropy = 4
  flags.needsUpdate = true
  return flags
}
