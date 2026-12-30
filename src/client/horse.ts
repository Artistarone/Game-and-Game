// 갈기말: a stocky wild horse with a neck like a wave, a mane in thick points, a leaf on its brow and hair down to its hooves.

import type * as THREE from 'three'
import { mulberry, smoothstep } from '../sim/rng.ts'
import { C, brushed, mix, ramp, tufts, type V3 } from './geo.ts'
import { LEGS, Skin, eye, facePair, leg, on, trunk, type Bone, type Frame } from './skin.ts'
import { TACK, rig, strapRing } from './tack.ts'

export const HORSE_FRAME: Frame = { h: 1.4, half: 0.58, wide: 0.19, knee: 0.74, foot: 0.11, neck: [0, 1.6, 0.56], head: [0, 2.26, 1.0], tail: [0, 1.64, -0.84], sit: [0.445, -0.03, -0.1] }

interface Coat {
  /** Flanks, back, belly, nose. */
  a: THREE.Color
  b: THREE.Color
  w: THREE.Color
  nose: THREE.Color
  mane: THREE.Color
  tip: THREE.Color
  /** Shins and the long hair over the hooves. */
  shin: THREE.Color
  hair: THREE.Color
  hoof: THREE.Color
  leaf: THREE.Color
  /** Places on the trunk that are white, by row and corner. */
  patch?: Record<number, number[]>
  dapple?: THREE.Color
}
export const COATS: Coat[] = [
  { a: C(0x9a4f2e), b: C(0x642b22), w: C(0xc98a5c), nose: C(0x3a2228), mane: C(0x2c1a22), tip: C(0x7a4048), shin: C(0x35222a), hair: C(0x2c1c24), hoof: C(0x241a22), leaf: C(0xf6e6cc) },
  { a: C(0xb9622f), b: C(0x7e3a24), w: C(0xf2e4d2), nose: C(0xc98a78), mane: C(0xf4e8d6), tip: C(0xffffff), shin: C(0xf2e4d2), hair: C(0xfaf0e2), hoof: C(0x8a6a58), leaf: C(0xfff6e6), patch: { 1: [2, 3], 2: [2, 3, 4], 3: [3, 4], 5: [0, 1, 2], 6: [0, 1, 2, 3], 7: [1, 2] } },
  { a: C(0x3d3650), b: C(0x221c30), w: C(0x5f5676), nose: C(0x1c1626), mane: C(0x1c1728), tip: C(0x7468a8), shin: C(0x2a2438), hair: C(0xd9d2e4), hoof: C(0x1c1722), leaf: C(0xe8e2f4) },
  { a: C(0xa9a8bc), b: C(0x6d6c86), w: C(0xe8e6ee), nose: C(0x54506a), mane: C(0x4a4866), tip: C(0xdedcf0), shin: C(0x5c5a76), hair: C(0xc4c2d6), hoof: C(0x2c2836), leaf: C(0xffffff), dapple: C(0xdcdbe8) },
  { a: C(0xe0a24a), b: C(0xa8642c), w: C(0xf8dfae), nose: C(0x8a5a48), mane: C(0xfff0d0), tip: C(0xffffff), shin: C(0xf4e2c2), hair: C(0xfff4de), hoof: C(0x6a4a3c), leaf: C(0xfffaf0) },
]

export function buildHorse(tack = false, v = 0): THREE.BufferGeometry {
  const s = new Skin()
  const F = HORSE_FRAME
  const c = COATS[v] ?? COATS[0]
  const { a, b, w } = c
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.42, 0.74, z) * 0.55], (g) => {
    trunk(g, [[-0.92, 1.52, 0.08, 0.1], [-0.84, 1.49, 0.23, 0.26], [-0.6, 1.45, 0.32, 0.345], [-0.26, 1.41, 0.3, 0.335], [0.1, 1.41, 0.32, 0.36], [0.4, 1.46, 0.335, 0.41], [0.62, 1.5, 0.29, 0.37], [0.8, 1.49, 0.2, 0.27], [0.89, 1.47, 0.09, 0.14]], (i, k) => (c.patch?.[i]?.includes(k) ? w : k <= 0 ? b : k >= 4 ? w : k === 1 ? mix(a, b, 0.45) : a), { k: 0.25 })
    // Light spots on a grey one, larger towards the croup.
    if (c.dapple) for (const k of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 7 - r; i++) {
      const z = -0.72 + i * 0.16 + r * 0.075
      const u = [0.62, 1.02, 1.4][r]
      const [cy, rx, ry] = [1.42 + (z > 0.2 ? 0.05 : z < -0.5 ? 0.03 : 0), 0.315, 0.35]
      const q = 0.05 - i * 0.004
      const p = (da: number, dz: number, out = 0.002): V3 => [k * Math.sin(u + da) * (rx + out), cy + Math.cos(u + da) * (ry + out), z + dz]
      g.hull([p(-q * 2.2, q * 0.5), p(-q * 2, -q * 0.6), p(q * 2.1, q * 0.3), p(q * 1.9, -q * 0.7), p(0, -q * 1.1), p(q * 0.4, q), p(0, 0, -0.05)], c.dapple)
    }
    if (tack) {
      rig(g, { y: 1.41, top: 1.775, rx: 0.335, ry: 0.365, len: 0.9, seat: 0.86 })
      strapRing(g, 0.14, 1.415, 0.325, 0.365, 0, 0.034)
    }
  })
  // The neck: broad where it starts, arched towards the ears.
  s.part((_x, y) => ['neck', 'head', smoothstep(1.98, 2.28, y) * 0.6], (g) => {
    const ring = (y: number, z: number, rx: number, rz: number): V3[] => ([[0, 1], [0.7, 0.72], [1, 0], [0.66, -0.78], [0, -1], [-0.66, -0.78], [-1, 0], [-0.7, 0.72]] as [number, number][]).map(([x, q]) => [x * rx, y - q * rz * 0.42, z + q * rz])
    g.grid([ring(1.5, 0.47, 0.25, 0.33), ring(1.65, 0.69, 0.222, 0.285), ring(1.85, 0.87, 0.168, 0.23), ring(2.07, 0.965, 0.138, 0.185), ring(2.25, 1.02, 0.125, 0.16)], (i: number, k: number) => brushed(c.patch && i < 2 && k > 0 && k < 7 ? w : k === 0 || k === 7 ? mix(a, w, 0.35) : k === 3 || k === 4 ? b : a, { k: 0.22 }), { loop: true, cells: true })
    // The mane falls to both sides, more of it to the right.
    const rng = mulberry(9)
    const crest: V3[] = [[0, 2.44, 0.98], [0, 2.36, 0.88], [0, 2.24, 0.79], [0, 2.11, 0.72], [0, 1.98, 0.63], [0, 1.86, 0.52], [0, 1.8, 0.4]]
    crest.forEach(([, y, z], i) => {
      const L = 0.4 + Math.sin((i / 6) * Math.PI) * 0.12 - (i === 6 ? 0.12 : 0)
      for (const [k, much] of [[-1, 1], [1, 0.72], [-1, 0.8], [1, 0.56]] as const) {
        const l = L * much * (0.9 + rng() * 0.2)
        const dz = (rng() - 0.5) * 0.05
        const out = 0.1 + (0.09 + i * 0.014) * much
        g.strand([[0, y + 0.01, z + 0.02 + dz], [k * 0.07, y + 0.055, z - 0.02 + dz], [k * (out + 0.04), y - l * 0.42, z - 0.1 + dz], [k * (out + 0.055), y - l, z - 0.2 + dz]], 0.074, ramp(c.mane, 0.36 + rng() * 0.2), mix(c.mane, c.tip, 0.3 + rng() * 0.4), { flat: 0.5, n: 4, up: [k, 0.7, -0.2], root: 0.8 })
      }
      // One row stands up.
      g.strand([[0, y - 0.05, z + 0.02], [0, y + 0.08, z - 0.05], [0, y + 0.1, z - 0.19]], 0.062, ramp(c.mane, 0.5), mix(c.mane, c.tip, 0.5), { flat: 0.7, n: 3, up: [1, 0, 0], root: 1 })
    })
    if (tack) {
      strapRing(g, 0.6, 1.53, 0.3, 0.4, -0.16, 0.034)
      for (const k of [1, -1]) g.strand([[k * 0.1, 1.94, 1.36], [k * 0.21, 1.9, 1.06], [k * 0.25, 1.9, 0.66], [k * 0.08, 1.93, 0.33]], 0.016, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
    }
  })
  s.part(on('head'), (g) => {
    const T = -0.7
    trunk(g, [[0.9, 2.37, 0.075, 0.085], [0.97, 2.345, 0.13, 0.14], [1.1, 2.235, 0.14, 0.165], [1.22, 2.1, 0.108, 0.128], [1.34, 1.97, 0.084, 0.098], [1.45, 1.86, 0.094, 0.1], [1.525, 1.79, 0.072, 0.07]], (i, k) => (i >= 4 ? (k <= 1 ? mix(a, c.nose, 0.6) : c.nose) : k <= 1 ? mix(a, b, 0.5) : k >= 4 ? mix(a, w, 0.4) : a), { tilt: T, k: 0.26 })
    // Chin.
    g.hull([[0.045, 1.79, 1.37], [-0.045, 1.79, 1.37], [0.05, 1.73, 1.45], [-0.05, 1.73, 1.45], [0.03, 1.7, 1.4], [-0.03, 1.7, 1.4], [0, 1.74, 1.5]], brushed(mix(c.nose, b, 0.2), { k: 0.3 }))
    facePair(g, [[0.042, 1.845, 1.594], [0.076, 1.835, 1.552], [0.082, 1.79, 1.53], [0.056, 1.785, 1.562]], C(0x1c1018), [0, 1.85, 1.4])
    eye(g, [0.1335, 2.292, 1.145], 0.034, 0.029, -0.1, C(0x6a3520), 0.1, 1.2)
    // The leaf on its brow.
    g.face([[0, 2.41, 1.222], [0.04, 2.335, 1.262], [0.046, 2.28, 1.292], [0.022, 2.17, 1.352], [0, 2.09, 1.394], [-0.022, 2.17, 1.352], [-0.046, 2.28, 1.292], [-0.04, 2.335, 1.262]], c.leaf, [0, 2, 0.8])
    for (const k of [-1, 1]) {
      g.hull([[k * 0.03, 2.44, 1.05], [k * 0.112, 2.4, 1.03], [k * 0.075, 2.43, 0.96], [k * 0.05, 2.56, 1.06], [k * 0.155, 2.53, 1.045], [k * 0.105, 2.55, 0.955], [k * 0.125, 2.7, 1.055], [k * 0.112, 2.62, 0.975]], brushed(b, { k: 0.3 }))
      g.face([[k * 0.05, 2.47, 1.062], [k * 0.105, 2.445, 1.048], [k * 0.14, 2.535, 1.054], [k * 0.121, 2.66, 1.0625], [k * 0.068, 2.565, 1.066]], C(0xc08878), [k * 0.08, 2.55, 0.6])
      // A ridge of bone over the eye.
      g.hull([[k * 0.07, 2.4, 1.16], [k * 0.138, 2.35, 1.09], [k * 0.08, 2.35, 1.22], [k * 0.146, 2.325, 1.15], [k * 0.1, 2.4, 1.1]], brushed(mix(a, b, 0.4), { k: 0.28 }))
    }
    // The forelock hangs between its ears.
    for (const [x, L, dx] of [[0, 0.34, 0.035], [0.03, 0.29, 0.085], [-0.035, 0.31, -0.07], [0.015, 0.22, 0.12], [-0.02, 0.2, -0.13]]) g.strand([[x, 2.49, 1.02], [x + dx * 0.35, 2.52, 1.12], [x + dx * 0.8, 2.5 - L * 0.55, 1.24 + L * 0.1], [x + dx, 2.5 - L, 1.27 + L * 0.28]], 0.052, ramp(c.mane, 0.5), mix(c.mane, c.tip, 0.5), { flat: 0.45, n: 4, up: [0, 0.6, 1], root: 0.8 })
    if (tack) {
      strapRing(g, 1.395, 1.915, 0.09, 0.104, T, 0.024)
      strapRing(g, 1.02, 2.315, 0.142, 0.16, T * 0.4, 0.024)
      for (const k of [1, -1]) g.strand([[k * 0.142, 2.33, 1.06], [k * 0.13, 2.12, 1.2], [k * 0.098, 1.93, 1.38]], 0.017, TACK.strap, TACK.strap, { flat: 0.5, n: 3, up: [k, 0, 0], root: 1 })
      g.finish(0.8, 0, () => { for (const k of [1, -1]) g.hull([[k * 0.1, 1.95, 1.39], [k * 0.1, 1.89, 1.41], [k * 0.105, 1.92, 1.37], [k * 0.105, 1.92, 1.43], [k * 0.125, 1.92, 1.4]], brushed(TACK.metal, { k: 0.3 })) })
    }
  })
  s.part(on('tail'), (g) => {
    const rng = mulberry(21)
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) / 5
      const L = 0.86 - Math.abs(u) * 0.16 + rng() * 0.08
      const back = 0.24 - Math.abs(u) * 0.07 + (i % 2) * 0.05
      g.strand([[u * 0.03, 1.7, -0.85], [u * 0.07, 1.71, -0.95 - back * 0.3], [u * 0.13, 1.66 - L * 0.42, -1.0 - back], [u * 0.15, 1.68 - L, -0.96 - back * 0.75]], 0.082, ramp(c.mane, 0.34 + rng() * 0.24), mix(c.mane, c.tip, 0.25 + rng() * 0.45), { flat: 0.5, n: 4, up: [u, 0.3, -1], root: 0.6 })
    }
  })
  for (const n of LEGS) {
    const hind = n[0] === 'b'
    const k = n[1] === 'l' ? 1 : -1
    const z = hind ? -F.half : F.half
    leg(s, F, n, hind
      ? [[1.72, -0.04, 0.08, 0.2, -0.05], [1.46, -0.05, 0.172, 0.285], [1.17, 0.01, 0.142, 0.2], [0.94, -0.06, 0.096, 0.13], [0.78, -0.145, 0.08, 0.108, 0, 0.09], [0.62, -0.125, 0.066, 0.08], [0.4, -0.065, 0.06, 0.07], [0.2, -0.01, 0.078, 0.092], [0.105, 0.01, 0.084, 0.1]]
      : [[1.76, 0, 0.08, 0.2, -0.05], [1.45, 0.01, 0.156, 0.225], [1.14, 0, 0.12, 0.15], [0.9, 0, 0.087, 0.102], [0.75, 0.018, 0.084, 0.098, 0, 0.09], [0.61, 0, 0.066, 0.076], [0.38, 0, 0.06, 0.068], [0.2, 0.01, 0.078, 0.09], [0.105, 0.025, 0.084, 0.098]],
    (i) => (i >= 4 ? c.shin : i === 3 ? mix(a, c.shin, 0.45) : i < 2 && c.patch && hind ? w : a), { hoof: c.hoof, size: 0.122 })
    // The long hair over its hooves.
    s.part(on(`${n}k` as Bone), (g) => tufts(g, (t) => {
      const q = t * 6.283
      return { p: [k * F.wide + Math.sin(q) * 0.052, 0.4 + (q > 1.6 && q < 4.7 ? 0.05 : 0), z + Math.cos(q) * 0.062 + (hind ? -0.045 : 0)], out: [Math.sin(q), 0, Math.cos(q)], down: [0, -0.96, Math.cos(q) < -0.3 ? -0.2 : 0.02] }
    }, 10, 0.33, 0.052, c.hair, mix(c.hair, C(0xffffff), 0.3), 60 + LEGS.indexOf(n), 0.4))
  }
  return s.build()
}
