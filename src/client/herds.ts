// The animals across the sea: the great running bird, the red scorpion, the shaggy tusker, the seal, the shark.

import type * as THREE from 'three'
import { lerp, mulberry, smoothstep } from '../sim/rng.ts'
import { horn } from './gear.ts'
import { C, brushed, curve, mix, ramp, tufts, type Geo, type Paint, type V3 } from './geo.ts'
import { LEGS, Skin, eye, facePair, leg, on, ridge, ruff, trunk, type Bone, type Frame } from './skin.ts'
import { TACK, cloth, rig, saddle, strapRing } from './tack.ts'

const { cos, sin } = Math

export const ABROAD_FRAMES: Record<'runner' | 'scorpion' | 'mammoth' | 'seal' | 'shark' | 'worm' | 'giant', Frame> = {
  // Two legs under it, two short wings where others have forelegs.
  runner: {
    h: 1.2, half: 0, wide: 0.19, knee: 0.62, foot: 0.07, neck: [0, 1.5, 0.42], head: [0, 2.1, 0.64], tail: [0, 1.5, -0.56], sit: [0.6, -0.02, 0],
    at: { fl: [0.3, 1.58, 0.26], flk: [0.42, 1.42, -0.18], fr: [-0.3, 1.58, 0.26], frk: [-0.42, 1.42, -0.18], bl: [0.19, 1.2, -0.02], blk: [0.2, 0.62, -0.17], br: [-0.19, 1.2, -0.02], brk: [-0.2, 0.62, -0.17] },
  },
  // Neck and head are the two halves of its tail; two pairs of legs a side walk by turns.
  scorpion: {
    h: 0.4, half: 0, wide: 0.3, knee: 0.4, foot: 0.05, neck: [0, 0.52, -0.62], head: [0, 1.12, -1.14], tail: [0, 0.44, 0.5], sit: [0.25, -0.06, 0.24],
    at: { fl: [0.3, 0.42, 0.5], flk: [0.72, 0.5, 0.82], fr: [-0.3, 0.42, 0.5], frk: [-0.72, 0.5, 0.82], bl: [0.3, 0.4, 0], blk: [0.3, 0.4, 0], br: [-0.3, 0.4, 0], brk: [-0.3, 0.4, 0] },
  },
  // Its neck is so short that the bone turns the whole head, and the next one swings the trunk.
  mammoth: { h: 1.75, half: 0.82, wide: 0.5, knee: 0.86, foot: 0.16, neck: [0, 2.3, 0.98], head: [0, 2.0, 1.86], tail: [0, 2.2, -1.32], sit: [1.36, 0.24, 0.42] },
  seal: { h: 0.32, half: 0.1, wide: 0.3, knee: 0.1, foot: 0.03, neck: [0, 0.46, 0.36], head: [0, 0.64, 0.5], tail: [0, 0.17, -0.62], at: { fl: [0.27, 0.26, 0.22], flk: [0.46, 0.09, 0.2], fr: [-0.27, 0.26, 0.22], frk: [-0.46, 0.09, 0.2] } },
  shark: { h: 0, half: 0.2, wide: 0.3, knee: -0.1, foot: 0, neck: [0, 0, 0.6], head: [0, -0.08, 0.86], tail: [0, 0, -0.5], at: { fl: [0.28, -0.12, 0.35], fr: [-0.28, -0.12, 0.35], bl: [0, 0, -1.05], blk: [0, 0, -1.05] }, up: { bl: 'tail' } },
  // A chain of joints that ends in a mouth with four jaws.
  worm: {
    h: 0.2, half: 0, wide: 0, knee: 0, foot: 0, tail: [0, 1.15, -0.06], neck: [0, 2.25, 0.0], head: [0, 3.2, 0.36], sit: [0, 0, 0],
    at: { fl: [0.42, 3.95, 1.22], fr: [-0.42, 3.95, 1.22], bl: [0.42, 3.2, 1.42], br: [-0.42, 3.2, 1.42] },
    up: { neck: 'tail', head: 'neck', fl: 'head', fr: 'head', bl: 'head', br: 'head' },
  },
  giant: {
    h: 1.55, half: 0, wide: 0.5, knee: 0.88, foot: 0.2, neck: [0, 3.05, 0.34], head: [0, 3.15, 0.5], tail: [0, 1.4, -0.3],
    at: { fl: [1.08, 2.98, 0.02], flk: [1.46, 1.98, 0.08], fr: [-1.08, 2.98, 0.02], frk: [-1.46, 1.98, 0.08], bl: [0.46, 1.4, 0], blk: [0.52, 0.88, 0], br: [-0.46, 1.4, 0], brk: [-0.52, 0.88, 0] },
  },
}

// ------------------------------------------------------------------------ 달음새
const RUN = { a: C(0x47589a), b: C(0x272d60), w: C(0xf3dfc4), crest: C(0xe5603a), gold: C(0xf4b548), beak: C(0xf0a23a), leg: C(0xcf8450) }
/** One long feather with a coloured end. */
const quill = (g: Geo, pts: V3[], w: number, c: THREE.Color, tip: THREE.Color, up: V3 = [0, 1, 0]) => g.strand(pts, w, c, tip, { flat: 0.3, n: 4, up, root: 0.5 })
export function buildRunner(s: Skin, tack: boolean): THREE.BufferGeometry {
  const { a, b, w, crest, gold, beak } = RUN
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.34, 0.56, z) * 0.55], (g) => {
    trunk(g, [[-0.64, 1.5, 0.08, 0.09], [-0.52, 1.46, 0.21, 0.2], [-0.26, 1.39, 0.32, 0.33], [0.06, 1.37, 0.345, 0.38], [0.32, 1.43, 0.28, 0.33], [0.5, 1.53, 0.165, 0.22]], (_i, k) => (k >= 4 ? w : k <= 1 ? b : a))
    // Feathers in rows, each over the next.
    for (const k of [1, -1]) for (let r = 0; r < 3; r++) tufts(g, (t) => ({ p: [k * (0.3 - r * 0.03 - t * 0.1), 1.3 - r * 0.12 + t * 0.12, 0.3 - t * 0.84], out: [k * 0.9, -0.1 - r * 0.2, 0], down: [k * 0.03, -0.42, -0.86] }), 9 - r, 0.24, 0.072, r === 2 ? w : a, r === 2 ? C(0xffffff) : r ? w : b, 11 + r * 3 + k, 0.35)
    if (!tack) ridge(g, Array.from({ length: 8 }, (_, i) => [(i % 2 ? 0.07 : -0.07) * (i % 4 ? 1 : 0), 1.73 - Math.abs(i - 2) * 0.012, 0.36 - i * 0.12, 0.2] as [number, number, number, number]), b, a, 4, 0.3)
    ruff(g, [0, 1.46, 0.48], 0.18, 0.24, 0.3, 13, 0.24, 0.062, w, C(0xffffff), 9, [0.2, 0.8], 0.95)
    if (tack) g.move(0, -0.13, 0.02, () => {
      cloth(g)
      saddle(g)
    }, 0, 0, 0, 0.85)
  }, 30)
  s.part((_x, y) => ['neck', 'head', smoothstep(1.86, 2.08, y) * 0.7], (g) => {
    const ring = (y: number, z: number, rx: number, rz: number): V3[] => Array.from({ length: 8 }, (_, i) => [sin((i / 8) * 6.283) * rx, y - cos((i / 8) * 6.283) * rz * 0.45, z + cos((i / 8) * 6.283) * rz] as V3)
    g.grid([ring(1.4, 0.36, 0.17, 0.22), ring(1.58, 0.49, 0.115, 0.135), ring(1.76, 0.57, 0.082, 0.092), ring(1.94, 0.61, 0.07, 0.078), ring(2.08, 0.64, 0.076, 0.084)], (i: number, k: number) => brushed(k === 0 || k === 7 ? w : k === 3 || k === 4 ? b : i > 2 ? mix(a, b, 0.4) : a, { k: 0.2 }), { loop: true, cells: true })
    ruff(g, [0, 1.52, 0.42], 0.15, 0.17, 0.3, 13, 0.2, 0.055, a, b, 5, [0, 1], 0.35)
    if (tack) g.strand([[0.1, 2.0, 0.72], [0.2, 1.86, 0.5], [0.2, 1.84, 0.24], [0.06, 1.86, 0.02]], 0.014, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
    if (tack) g.strand([[-0.1, 2.0, 0.72], [-0.2, 1.86, 0.5], [-0.2, 1.84, 0.24], [-0.06, 1.86, 0.02]], 0.014, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
  })
  s.part(on('head'), (g) => {
    trunk(g, [[0.54, 2.12, 0.05, 0.06], [0.6, 2.16, 0.095, 0.1], [0.72, 2.16, 0.098, 0.1], [0.83, 2.12, 0.066, 0.07], [0.88, 2.1, 0.05, 0.056]], (_i, k) => (k <= 1 ? b : k >= 3 ? w : a))
    // A heavy beak with a hook.
    trunk(g, [[0.85, 2.12, 0.056, 0.056], [0.97, 2.1, 0.046, 0.05], [1.08, 2.05, 0.03, 0.036], [1.13, 1.99, 0.014, 0.022], [1.125, 1.955, 0.004, 0.006]], (i, k) => (i >= 3 ? C(0x5c3428) : k <= 1 ? ramp(beak, 0.62) : beak), { k: 0.28 })
    trunk(g, [[0.84, 2.055, 0.044, 0.022], [0.98, 2.03, 0.034, 0.018], [1.06, 2.01, 0.016, 0.01]], () => ramp(beak, 0.32))
    facePair(g, [[0.028, 2.13, 0.93], [0.034, 2.125, 0.96], [0.03, 2.115, 0.965], [0.03, 2.12, 0.935]], C(0x5c3428), [0, 2.1, 0.9])
    // Bare skin round the eye.
    for (const k of [1, -1]) g.hull([[k * 0.086, 2.19, 0.68], [k * 0.092, 2.2, 0.76], [k * 0.076, 2.15, 0.82], [k * 0.09, 2.11, 0.76], [k * 0.092, 2.13, 0.69], [k * 0.05, 2.15, 0.75]], brushed(crest, { k: 0.24 }))
    eye(g, [0.0955, 2.158, 0.748], 0.021, 0.02, -0.1, C(0xffd257), 0.35, 1.2)
    // The crest it raises when it runs.
    for (const [x, l, h] of [[0, 0.5, 0.34], [0.03, 0.42, 0.24], [-0.03, 0.42, 0.24], [0.05, 0.34, 0.12], [-0.05, 0.34, 0.12]]) quill(g, [[x, 2.22, 0.7], [x * 2, 2.24 + h * 0.6, 0.7 - l * 0.35], [x * 3, 2.2 + h * 0.9, 0.7 - l * 0.8], [x * 3.4, 2.14 + h * 0.7, 0.68 - l]], 0.042, crest, gold)
    if (tack) strapRing(g, 0.86, 2.1, 0.056, 0.062, 0, 0.022)
  })
  s.part(on('tail'), (g) => {
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4
      const l = 0.78 - Math.abs(u) * 0.16
      quill(g, [[u * 0.06, 1.5, -0.56], [u * 0.2, 1.64 - Math.abs(u) * 0.08, -0.56 - l * 0.4], [u * 0.36, 1.6 - Math.abs(u) * 0.14, -0.56 - l * 0.8], [u * 0.42, 1.48 - Math.abs(u) * 0.16, -0.56 - l]], 0.085, i % 2 ? b : a, i % 2 ? crest : gold, [u, 1, 0])
    }
  })
  for (const k of [1, -1]) {
    const [wing, end, thigh, shin] = (k > 0 ? ['fl', 'flk', 'bl', 'blk'] : ['fr', 'frk', 'br', 'brk']) as Bone[]
    s.part(on(wing), (g) => {
      g.hull([[k * 0.24, 1.64, 0.32], [k * 0.33, 1.56, 0.34], [k * 0.35, 1.4, 0.26], [k * 0.4, 1.36, -0.08], [k * 0.4, 1.52, -0.12], [k * 0.3, 1.64, -0.06], [k * 0.4, 1.5, 0.12]], brushed(a, { k: 0.26 }))
      for (let i = 0; i < 4; i++) quill(g, [[k * 0.36, 1.56 - i * 0.055, 0.2], [k * 0.42, 1.52 - i * 0.06, 0.0], [k * 0.41, 1.47 - i * 0.065, -0.22]], 0.06, a, w, [k, 0.4, 0])
    })
    s.part(on(end), (g) => {
      for (let i = 0; i < 5; i++) quill(g, [[k * 0.4, 1.53 - i * 0.05, -0.02], [k * (0.44 - i * 0.005), 1.49 - i * 0.06, -0.26], [k * (0.4 - i * 0.012), 1.44 - i * 0.06, -0.5 + i * 0.035]], 0.066, i % 2 ? a : b, i ? b : crest, [k, 0.3, 0])
    })
    s.part((_x, y) => [thigh, shin, smoothstep(0.7, 0.54, y)], (g) => {
      const ring = ([y, z, rx, rz]: number[]): V3[] => Array.from({ length: 8 }, (_, i) => [k * 0.195 + sin((i / 8) * 6.283) * rx, y, z + cos((i / 8) * 6.283) * rz] as V3)
      const rows = [[1.42, 0.02, 0.1, 0.16], [1.22, 0.04, 0.15, 0.2], [1.02, 0.03, 0.13, 0.17], [0.84, -0.06, 0.085, 0.105], [0.7, -0.14, 0.05, 0.06], [0.62, -0.17, 0.052, 0.058], [0.52, -0.13, 0.034, 0.04], [0.3, -0.06, 0.032, 0.037], [0.1, 0.0, 0.036, 0.042], [0.05, 0.02, 0.05, 0.06]]
      g.grid(rows.map(ring), (i: number) => brushed(i < 3 ? (i ? w : a) : i < 4 ? w : RUN.leg, { k: 0.24 }), { loop: true, cells: true, cap: [true, true] })
      // Three toes forward, a spur behind.
      for (const h of [-1, 0, 1]) {
        const e: V3 = [k * 0.195 + h * 0.13, 0.018, h ? 0.2 : 0.27]
        g.strand([[k * 0.195 + h * 0.02, 0.06, 0.02], [k * 0.195 + h * 0.08, 0.055, 0.12], e], 0.05, RUN.leg, ramp(RUN.leg, 0.4), { flat: 0.75, n: 3, root: 1 })
        g.strand([[e[0], 0.035, e[2] - 0.02], [e[0], 0.035, e[2] + 0.05], [e[0], 0.003, e[2] + 0.09]], 0.024, C(0x3a2a34), C(0x1f1822), { flat: 0.9, n: 2, root: 1 })
      }
      g.strand([[k * 0.195, 0.16, -0.05], [k * 0.195, 0.12, -0.11], [k * 0.195, 0.06, -0.15]], 0.022, C(0x3a2a34), C(0x1f1822), { flat: 0.9, n: 2, root: 1 })
      tufts(g, (t) => ({ p: [k * 0.195 + sin(t * 6.283) * 0.1, 0.9, -0.03 + cos(t * 6.283) * 0.12], out: [sin(t * 6.283), 0, cos(t * 6.283)], down: [0, -0.9, -0.3] }), 9, 0.17, 0.045, w, C(0xffffff), 30 + k, 0.3)
    })
  }
  return s.build()
}

// --------------------------------------------------------------------- 붉은 전갈
const SCO = { a: C(0xb23a2c), lit: C(0xf08a50), b: C(0x6a2230), dark: C(0x3a1a2a), pale: C(0xe8a878), venom: C(0xb8f04a) }
const shell = (tone: THREE.Color): Paint => (_x, _y, _z, nx, ny, nz) => mix(ramp(mix(SCO.b, tone, Math.max(0, 0.55 + ny * 0.5)), 0.48 + ny * 0.1), SCO.lit, Math.max(0, (ny - 0.72) * 1.1 + Math.abs(nx) * 0.04 + nz * 0.08))
/** A bent plate over the back: width, length, height, set at z. */
function tergite(g: Geo, y: number, z: number, w: number, l: number, h: number, tone: THREE.Color) {
  const at = (u: number, v: number, o = 0): V3 => [sin(u * 1.45) * (w + o), y + cos(u * 1.45) * (h + o) - (v > 0 ? 0 : -0.035), z + v * l]
  const rows: V3[][] = [-0.55, -0.4, 0.42, 0.55].map((v, i) => Array.from({ length: 7 }, (_, k) => at((k - 3) / 3, v, i === 0 ? 0.022 : i === 3 ? -0.05 : 0.012)))
  g.grid(rows, (i: number) => (i === 0 ? shell(SCO.lit) : shell(tone)), { mid: [0, y - 0.3, z], cells: true })
  // The hind edge, so that one sees how thick it is.
  g.grid([rows[0], rows[0].map(([x, q, r]) => [x * 0.94, q - 0.05, r + 0.02] as V3)], shell(SCO.b), { mid: [0, y, z + 1] })
}
export function buildScorpion(s: Skin, tack = false): THREE.BufferGeometry {
  s.part(on('body'), (g) => {
    trunk(g, [[-0.72, 0.42, 0.14, 0.09], [-0.5, 0.4, 0.3, 0.14], [0, 0.37, 0.37, 0.16], [0.42, 0.4, 0.33, 0.15], [0.68, 0.42, 0.2, 0.1]], () => SCO.b)
    for (let i = 0; i < 6; i++) tergite(g, 0.36, -0.56 + i * 0.165, 0.42 - (i - 3) ** 2 * 0.018 - (i === 0 ? 0.05 : 0), 0.21, 0.21 + (i > 3 ? -0.01 : 0) + (i === 0 ? -0.05 : 0), i % 2 ? SCO.a : mix(SCO.a, SCO.b, 0.22))
    // The shield over its head.
    g.hull([[-0.34, 0.4, 0.36], [0.34, 0.4, 0.36], [-0.3, 0.52, 0.38], [0.3, 0.52, 0.38], [-0.16, 0.6, 0.42], [0.16, 0.6, 0.42], [-0.22, 0.42, 0.74], [0.22, 0.42, 0.74], [-0.12, 0.54, 0.74], [0.12, 0.54, 0.74], [0, 0.42, 0.82], [0, 0.61, 0.56]], shell(SCO.a))
    for (const k of [1, -1]) {
      g.finish(0.7, 0.9, () => {
        g.hull([[k * 0.05, 0.57, 0.72], [k * 0.105, 0.55, 0.71], [k * 0.08, 0.6, 0.68], [k * 0.08, 0.545, 0.755], [k * 0.07, 0.59, 0.73]], C(0xffd04a))
        for (let i = 0; i < 3; i++) g.blob([k * (0.17 + i * 0.03), 0.51 - i * 0.02, 0.72 - i * 0.045], 0.016, C(0xffd04a), { detail: 0 })
      })
      // Mouth parts, always busy.
      g.hull([[k * 0.03, 0.44, 0.78], [k * 0.13, 0.45, 0.76], [k * 0.04, 0.36, 0.78], [k * 0.12, 0.37, 0.77], [k * 0.05, 0.35, 0.95], [k * 0.09, 0.42, 0.92]], shell(SCO.b))
      horn(g, [[k * 0.08, 0.38, 0.9], [k * 0.09, 0.33, 0.98], [k * 0.04, 0.29, 1.0]], 0.026, SCO.dark, SCO.pale, 4, 5)
    }
    if (tack) {
      rig(g, { y: 0.36, top: 0.6, rx: 0.42, ry: 0.225, len: 0.72, seat: 0.7, wide: 1.25, z: -0.04, hang: 1.25, tone: C(0x5a3a86), size: 1.2 })
      for (const z of [-0.36, 0.3]) strapRing(g, z, 0.37, 0.415, 0.215, 0, 0.026)
      // Something to lean back on, right in front of the tail.
      g.grid([[[-0.2, 0.6, -0.33], [-0.1, 0.61, -0.36], [0.1, 0.61, -0.36], [0.2, 0.6, -0.33]], [[-0.21, 0.74, -0.36], [-0.11, 0.77, -0.39], [0.11, 0.77, -0.39], [0.21, 0.74, -0.36]], [[-0.16, 0.85, -0.38], [-0.08, 0.9, -0.41], [0.08, 0.9, -0.41], [0.16, 0.85, -0.38]]] as V3[][], brushed(TACK.strap, { k: 0.28 }), { mid: [0, 0.75, -2] })
      g.grid([[[-0.2, 0.6, -0.35], [-0.1, 0.61, -0.4], [0.1, 0.61, -0.4], [0.2, 0.6, -0.35]], [[-0.22, 0.74, -0.38], [-0.11, 0.77, -0.43], [0.11, 0.77, -0.43], [0.22, 0.74, -0.38]], [[-0.17, 0.86, -0.4], [-0.08, 0.91, -0.44], [0.08, 0.91, -0.44], [0.17, 0.86, -0.4]]] as V3[][], brushed(ramp(TACK.strap, 0.36), { k: 0.28 }), { mid: [0, 0.8, 0.4] })
    }
    // Spikes down the back.
    for (let i = 0; i < 5; i++) for (const k of [1, -1]) if (!tack || i === 0) horn(g, [[k * 0.16, 0.54, -0.5 + i * 0.165], [k * 0.19, 0.62, -0.54 + i * 0.165], [k * 0.2, 0.68, -0.6 + i * 0.165]], 0.024, SCO.a, SCO.pale, 3, 5)
  }, 22)
  // Two halves of the tail: bulbs that hook into each other, then the sting.
  const spine = curve([[0, 0.5, -0.62], [0, 0.62, -0.95], [0, 1.0, -1.18], [0, 1.45, -1.12], [0, 1.72, -0.78], [0, 1.72, -0.4]], 7)
  const bulb = (g: Geo, p: V3, q: V3, r: number, tone: THREE.Color) => {
    const at = (t: number, k: number) => ({ p: [0, lerp(p[1], q[1], t), lerp(p[2], q[2], t)] as V3, r: [r * k, r * k * 0.92] as [number, number] })
    g.loft([at(-0.06, 0.55), at(0.12, 0.84), at(0.55, 1.05), at(0.92, 0.98), at(1.02, 0.7)], 8, shell(tone), { along: true, flat: true, carry: true })
  }
  s.part(on('neck'), (g) => { for (let i = 0; i < 3; i++) bulb(g, spine[i], spine[i + 1], 0.165 - i * 0.012, i % 2 ? SCO.a : mix(SCO.a, SCO.b, 0.2)) }, 22)
  s.part(on('head'), (g) => {
    for (let i = 3; i < 7; i++) bulb(g, spine[i], spine[i + 1], 0.165 - i * 0.008, i % 2 ? SCO.a : mix(SCO.a, SCO.b, 0.2))
    // The sting, full to the brim.
    g.finish(0.6, 0.35, () => g.blob([0, 1.63, -0.2], [0.13, 0.13, 0.17], (_x, _y, _z, nx, ny) => mix(mix(SCO.b, SCO.venom, 0.75), C(0xf4ffc0), Math.max(0, ny * 0.5 + nx * 0.25)), { detail: 1 }))
    g.hull([[-0.11, 1.74, -0.34], [0.11, 1.74, -0.34], [0, 1.8, -0.28], [-0.09, 1.76, -0.18], [0.09, 1.76, -0.18], [0, 1.74, -0.08], [0, 1.6, -0.36]], shell(SCO.a))
    horn(g, [[0, 1.64, -0.1], [0, 1.58, 0.08], [0, 1.42, 0.17], [0, 1.24, 0.15]], 0.06, SCO.b, C(0x1f1420), 6, 6)
  }, 22)
  for (const k of [1, -1]) {
    const [arm, claw, one, two] = (k > 0 ? ['fl', 'flk', 'bl', 'blk'] : ['fr', 'frk', 'br', 'brk']) as Bone[]
    s.part(on(arm), (g) => {
      g.loft([{ p: [k * 0.24, 0.42, 0.5], r: 0.075 }, { p: [k * 0.46, 0.52, 0.6], r: 0.095 }, { p: [k * 0.68, 0.52, 0.76], r: 0.075 }], 6, shell(SCO.a), { along: true, flat: true })
      g.blob([k * 0.71, 0.51, 0.8], [0.1, 0.1, 0.1], shell(mix(SCO.a, SCO.b, 0.3)), { detail: 0 })
    }, 20)
    s.part(on(claw), (g) => {
      g.loft([{ p: [k * 0.72, 0.5, 0.82], r: 0.07 }, { p: [k * 0.72, 0.5, 0.98], r: 0.115 }, { p: [k * 0.68, 0.48, 1.06], r: 0.08 }], 6, shell(SCO.a), { along: true, flat: true })
      // The hand, and two fingers with teeth.
      g.hull([[k * 0.6, 0.38, 1.04], [k * 0.84, 0.38, 1.04], [k * 0.58, 0.56, 1.04], [k * 0.84, 0.58, 1.04], [k * 0.52, 0.36, 1.28], [k * 0.92, 0.4, 1.26], [k * 0.54, 0.6, 1.26], [k * 0.9, 0.62, 1.22], [k * 0.72, 0.68, 1.16], [k * 0.72, 0.32, 1.2]], shell(SCO.a))
      for (const [x0, bend, w] of [[0.86, -0.12, 0.085], [0.59, 0.1, 0.07]]) {
        horn(g, [[k * x0, 0.48, 1.22], [k * (x0 - bend * 0.8), 0.49, 1.44], [k * (x0 - bend * 0.35), 0.47, 1.62], [k * (x0 + bend * 0.7), 0.45, 1.72]], w, SCO.a, SCO.dark, 6, 6)
      }
      for (let i = 0; i < 3; i++) g.hull([[k * 0.84, 0.46, 1.36 + i * 0.08], [k * 0.84, 0.5, 1.4 + i * 0.08], [k * 0.84, 0.46, 1.43 + i * 0.08], [k * 0.775, 0.48, 1.4 + i * 0.08], [k * 0.88, 0.48, 1.4 + i * 0.08]], SCO.pale)
    }, 20)
    for (let i = 0; i < 4; i++) s.part(on(i % 2 ? two : one), (g) => {
      const z = 0.34 - i * 0.25
      const f = 0.5 - i * 0.42
      const p: V3[] = [[k * 0.28, 0.38, z], [k * 0.52, 0.56, z + f * 0.25], [k * 0.82, 0.46, z + f * 0.62], [k * 1.06, 0.0, z + f * 0.95]]
      g.loft([{ p: p[0], r: 0.05 }, { p: p[1], r: 0.062 }], 5, shell(SCO.a), { along: true, flat: true })
      g.loft([{ p: p[1], r: 0.056 }, { p: p[2], r: 0.042 }], 5, shell(SCO.a), { along: true, flat: true })
      g.loft([{ p: p[2], r: 0.042 }, { p: [lerp(p[2][0], p[3][0], 0.6), 0.2, lerp(p[2][2], p[3][2], 0.6)], r: 0.026 }, { p: p[3], r: 0.007 }], 5, (_x, y) => ramp(mix(SCO.dark, SCO.a, Math.min(1, y * 2.2)), 0.5), { along: true, flat: true })
      g.blob(p[1], 0.066, shell(SCO.b), { detail: 0 })
      g.blob(p[2], 0.05, shell(SCO.b), { detail: 0 })
    }, 20)
  }
  return s.build()
}

// ---------------------------------------------------------------------- 털코끼리
const MAM = { a: C(0x84503a), b: C(0x4c2c30), tip: C(0xd09464), skin: C(0x7d6068), tusk: C(0xcdb08c), ivory: C(0xfff2da) }
export function buildMammoth(s: Skin, tack: boolean): THREE.BufferGeometry {
  const F = ABROAD_FRAMES.mammoth
  const { a, b, tip, skin } = MAM
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.86, 1.16, z) * 0.4], (g) => {
    trunk(g, [[-1.42, 1.95, 0.28, 0.34], [-1.26, 1.9, 0.6, 0.66], [-0.8, 1.88, 0.77, 0.82], [-0.15, 1.95, 0.79, 0.85], [0.45, 2.12, 0.82, 0.97], [0.86, 2.22, 0.7, 0.92], [1.1, 2.28, 0.48, 0.68]], (_i, k) => (k <= 1 ? b : k >= 4 ? ramp(a, 0.36) : a), { k: 0.26 })
    // The coat hangs in three layers, almost to the knees.
    // Where the cloth lies on it only the ends of it are seen.
    for (const k of [1, -1]) for (let r = 0; r < 4; r++) tufts(g, (t) => {
      const z = lerp(tack && r < 2 ? -0.98 : 1.0, -1.32, t)
      const w = 0.8 - Math.max(0, Math.abs(z) - 0.9) * 0.9
      return { p: [k * w * [0.86, 0.99, 0.97, 0.86][r], [2.56, 2.15, 1.72, 1.34][r] + (z > 0.2 ? 0.14 : 0), z], out: [k, 0.2 - r * 0.1, 0], down: [k * 0.05, -0.95, -0.2] }
    }, tack && r < 2 ? 3 : [11, 13, 13, 12][r], [0.5, 0.56, 0.6, 0.62][r], 0.15, r > 2 ? b : a, r > 1 ? tip : mix(a, tip, 0.7), 60 + r * 5 + k, 0.24)
    // Behind, and under the throat.
    tufts(g, (t) => ({ p: [(t - 0.5) * 1.05, 2.05 - Math.abs(t - 0.5) * 0.5, -1.36 + Math.abs(t - 0.5) * 0.2], out: [(t - 0.5) * 0.6, 0.1, -1], down: [0, -0.96, -0.15] }), 9, 0.62, 0.15, a, tip, 71, 0.24)
    const top = (z: number) => (z > 0.3 ? 3.06 - (z - 0.3) * 0.12 : 2.78 + (z + 0.8) * 0.24)
    const list: [number, number, number, number][] = []
    for (let i = 0; i < 12; i++) {
      const z = 1.0 - i * 0.2
      if (tack && z < 0.78 && z > -0.7) continue
      list.push([0, top(z), z, 0.42], [0.2, top(z - 0.05) - 0.06, z - 0.06, 0.38], [-0.2, top(z - 0.05) - 0.06, z - 0.06, 0.38])
    }
    ridge(g, list, b, tip, 5, 0.4)
    if (tack) {
      g.move(0, -1.42, 0.16, () => cloth(g), 0, 0, 0, 2.02)
      g.move(0, 0.84, 0.28, () => saddle(g))
    }
  }, 34)
  s.part((_x, y, z) => ['neck', 'head', smoothstep(1.78, 2.0, z) * smoothstep(2.3, 1.95, y) * 0.8], (g) => {
    trunk(g, [[0.94, 2.36, 0.46, 0.54], [1.14, 2.5, 0.58, 0.72], [1.42, 2.5, 0.56, 0.7], [1.66, 2.34, 0.44, 0.56], [1.82, 2.16, 0.32, 0.38], [1.92, 2.05, 0.24, 0.27]], (i, k) => (i >= 4 ? skin : k <= 1 ? b : a), { k: 0.26, tilt: 0.12 })
    // The knob of hair on its brow, and a beard.
    ridge(g, [[0, 3.16, 1.32, 0.42], [0.17, 3.1, 1.3, 0.4], [-0.17, 3.1, 1.3, 0.4], [0.09, 3.18, 1.2, 0.42], [-0.09, 3.18, 1.2, 0.42], [0, 3.02, 1.52, 0.36], [0.15, 2.98, 1.48, 0.34], [-0.15, 2.98, 1.48, 0.34]], b, tip, 17, 0.62)
    for (const k of [1, -1]) {
      tufts(g, (t) => ({ p: [k * (0.55 - t * 0.12), 2.78 - t * 0.1, 1.06 + t * 0.56], out: [k, 0.25, 0.1], down: [k * 0.05, -0.94, -0.05] }), 6, 0.44, 0.12, a, tip, 41 + k, 0.3)
      tufts(g, (t) => ({ p: [k * (0.5 - t * 0.14), 2.02, 1.12 + t * 0.5], out: [k * 0.7, -0.2, 0.1], down: [0, -1, 0.04] }), 6, 0.56, 0.12, b, tip, 44 + k, 0.2)
      // Small ears against the cold.
      g.hull([[k * 0.52, 2.72, 1.12], [k * 0.56, 2.42, 1.12], [k * 0.56, 2.62, 1.2], [k * 0.72, 2.78, 0.96], [k * 0.8, 2.56, 0.9], [k * 0.72, 2.34, 0.96], [k * 0.7, 2.6, 0.9]], brushed(ramp(skin, 0.42), { k: 0.28 }))
      tufts(g, (t) => ({ p: [k * (0.6 + t * 0.14), 2.74 - t * 0.02, 1.08 - t * 0.12], out: [k * 0.6, 0.5, 0.3], down: [k * 0.2, -0.9, -0.1] }), 4, 0.36, 0.1, b, tip, 47 + k, 0.4)
      // Tusks: down, out, and round to the front again.
      horn(g, [[k * 0.24, 1.98, 1.7], [k * 0.42, 1.58, 2.0], [k * 0.66, 1.18, 2.42], [k * 0.74, 1.08, 2.94], [k * 0.56, 1.32, 3.36], [k * 0.26, 1.7, 3.5]], 0.15, MAM.tusk, MAM.ivory, 13, 7)
      g.loft([{ p: [k * 0.22, 2.03, 1.66], r: 0.2 }, { p: [k * 0.34, 1.78, 1.86], r: 0.175 }], 8, ramp(skin, 0.4), { along: true, flat: true })
      g.finish(0.8, 0, () => g.loft([{ p: [k * 0.5, 1.45, 2.14], r: 0.15 }, { p: [k * 0.545, 1.38, 2.22], r: 0.147 }], 8, C(0xd9a24c), { along: true, flat: true }))
      g.hull([[k * 0.3, 2.58, 1.78], [k * 0.48, 2.52, 1.6], [k * 0.3, 2.46, 1.84], [k * 0.49, 2.42, 1.64], [k * 0.36, 2.64, 1.62]], brushed(b, { k: 0.3 }))
    }
    eye(g, [0.415, 2.4, 1.71], 0.044, 0.032, -0.12, C(0xb8702a), 0.15, 0.95)
    if (tack) {
      g.finish(0.7, 0, () => g.hull([[0, 2.98, 1.6], [0.22, 2.84, 1.68], [-0.22, 2.84, 1.68], [0.16, 2.5, 1.86], [-0.16, 2.5, 1.86], [0, 2.36, 1.94], [0, 2.72, 1.8]], brushed(C(0x4a3f86), { k: 0.32 })))
      for (const k of [1, -1]) g.strand([[k * 0.2, 2.84, 1.66], [k * 0.52, 2.86, 1.34], [k * 0.56, 3.0, 0.98], [k * 0.12, 3.24, 0.6]], 0.022, TACK.strap, TACK.strap, { flat: 0.5, n: 7, up: [0, 1, 0], root: 1 })
    }
  }, 34)
  // The trunk, ring after ring.
  s.part(on('head'), (g) => {
    const p = curve([[0, 2.12, 1.84], [0, 1.75, 2.14], [0, 1.28, 2.24], [0, 0.82, 2.2], [0, 0.5, 2.28], [0, 0.44, 2.5]], 15)
    g.loft(p.map((q, i) => ({ p: q, r: (0.235 - i * 0.0108) * (i % 2 ? 0.93 : 1.04), c: ramp(skin, i % 2 ? 0.36 : 0.52) })), 8, skin, { along: true, flat: true, carry: true })
    g.blob([0, 0.45, 2.5], [0.06, 0.06, 0.03], C(0x3a2830), { detail: 0 })
    tufts(g, (t) => ({ p: [0.2 * (t < 0.5 ? 1 : -1), 1.95 - (t % 0.5) * 1.6, 2.08 + (t % 0.5) * 0.34], out: [t < 0.5 ? 1 : -1, 0, 0.2], down: [0, -1, 0] }), 8, 0.26, 0.07, a, tip, 81, 0.3)
  })
  s.part(on('tail'), (g) => {
    g.strand([[0, 2.24, -1.34], [0, 2.1, -1.52], [0, 1.6, -1.56]], 0.06, b, a, { flat: 0.9, n: 4, root: 1 })
    for (const x of [-0.05, 0, 0.05]) g.strand([[x * 0.4, 1.68, -1.56], [x, 1.45, -1.6], [x * 1.6, 1.15, -1.56]], 0.055, b, tip, { flat: 0.6, n: 3, up: [0, 0, 1], root: 0.6 })
  })
  for (const n of LEGS) {
    const hind = n[0] === 'b'
    const k = n[1] === 'l' ? 1 : -1
    leg(s, F, n, [[1.95, 0, 0.2, 0.36, -0.06], [1.6, 0.0, 0.3, 0.38], [1.2, 0.01, 0.27, 0.31], [0.82, hind ? -0.03 : 0.02, 0.235, 0.255], [0.45, 0, 0.23, 0.25], [0.16, 0.01, 0.255, 0.285], [0, 0.01, 0.275, 0.31]], (i) => (i >= 4 ? skin : i === 3 ? b : a), { size: 0 })
    s.part(on(`${n}k` as Bone), (g) => {
      for (const u of [-0.6, 0, 0.6]) {
        const [x, z] = [k * F.wide + sin(u) * 0.27, (hind ? -F.half : F.half) + 0.02 + cos(u) * 0.31]
        g.hull([[x - 0.075, 0, z - 0.05], [x + 0.075, 0, z - 0.05], [x - 0.065, 0.13, z - 0.06], [x + 0.065, 0.13, z - 0.06], [x + sin(u) * 0.05 - 0.05, 0, z + 0.05], [x + sin(u) * 0.05 + 0.05, 0, z + 0.05]], brushed(C(0xd9c4a8), { k: 0.3 }))
      }
      tufts(g, (t) => ({ p: [k * F.wide + sin(t * 6.283) * 0.24, 0.86, (hind ? -F.half : F.half) + cos(t * 6.283) * 0.27], out: [sin(t * 6.283), 0, cos(t * 6.283)], down: [0, -1, 0] }), 11, 0.42, 0.11, b, tip, 90 + LEGS.indexOf(n), 0.25)
    })
    s.part(on(n), (g) => tufts(g, (t) => ({ p: [k * F.wide + sin(t * 6.283) * 0.3, 1.32, (hind ? -F.half : F.half) + cos(t * 6.283) * 0.34], out: [sin(t * 6.283), 0, cos(t * 6.283)], down: [0, -1, 0] }), 12, 0.48, 0.13, a, tip, 100 + LEGS.indexOf(n), 0.2))
  }
  return s.build()
}

// ---------------------------------------------------------------------- 바다표범
const SEA = { a: C(0x8d8aa8), b: C(0x55506f), w: C(0xe9e0dc), spot: C(0x3e3a58) }
export function buildSeal(s: Skin): THREE.BufferGeometry {
  const rng = mulberry(77)
  const { a, b, w, spot } = SEA
  s.part((_x, _y, z) => ['body', z > 0 ? 'neck' : 'tail', z > 0 ? smoothstep(0.18, 0.5, z) * 0.6 : smoothstep(-0.36, -0.64, z) * 0.7], (g) => {
    trunk(g, [[-0.86, 0.12, 0.05, 0.045], [-0.7, 0.15, 0.13, 0.11], [-0.42, 0.22, 0.24, 0.21], [-0.08, 0.3, 0.33, 0.3], [0.2, 0.36, 0.32, 0.33], [0.4, 0.46, 0.235, 0.28], [0.52, 0.55, 0.18, 0.2]], (i, k) => (k >= 4 ? w : k <= 1 ? (rng() < 0.3 ? spot : b) : rng() < 0.34 ? mix(a, spot, 0.55) : i % 2 ? a : mix(a, w, 0.12)), { k: 0.28 })
  }, 40)
  s.part(on('head'), (g) => {
    trunk(g, [[0.4, 0.62, 0.15, 0.16], [0.5, 0.7, 0.175, 0.18], [0.64, 0.71, 0.17, 0.165], [0.76, 0.67, 0.12, 0.115], [0.84, 0.64, 0.085, 0.08]], (i, k) => (k >= 4 || i > 2 ? w : k <= 1 ? b : a), { k: 0.28 })
    // Two soft cheeks and a black nose.
    for (const k of [1, -1]) {
      g.blob([k * 0.045, 0.625, 0.84], [0.062, 0.05, 0.055], brushed(w, { k: 0.3 }), { detail: 1 })
      for (let i = 0; i < 4; i++) g.strand([[k * 0.075, 0.63 - i * 0.012, 0.86], [k * 0.16, 0.64 - i * 0.026, 0.9], [k * 0.24, 0.62 - i * 0.045, 0.89]], 0.005, C(0xffffff), C(0xffffff), { flat: 0.9, n: 2, root: 1 })
    }
    g.hull([[-0.028, 0.675, 0.87], [0.028, 0.675, 0.87], [0, 0.645, 0.9], [-0.018, 0.68, 0.895], [0.018, 0.68, 0.895], [0, 0.66, 0.86]], C(0x1f1826))
    // Eyes all dark, with the sky in them.
    for (const k of [1, -1]) g.move(k * 0.118, 0.735, 0.735, () => {
      const q = (x: number, y: number, z = 0): V3 => [x * 0.034, y * 0.036, z]
      g.face([q(-1.1, 0), q(-0.6, 0.9), q(0.5, 1), q(1.1, 0.1), q(0.5, -0.9), q(-0.6, -0.9)], C(0x15101c), [0, 0, -1])
      g.face([q(-0.5, 0.55, 0.002), q(0.0, 0.65, 0.002), q(0.0, 0.1, 0.002), q(-0.5, 0.05, 0.002)], C(0xffffff), [0, 0, -1])
      g.face([q(0.25, -0.2, 0.002), q(0.55, -0.15, 0.002), q(0.4, -0.5, 0.002)], C(0x9a8fc0), [0, 0, -1])
    }, k * 0.72, -0.12, 0, [k, 1, 1])
  }, 40)
  for (const k of [1, -1]) {
    const [arm, hand] = (k > 0 ? ['fl', 'flk'] : ['fr', 'frk']) as Bone[]
    s.part((x) => [arm, hand, smoothstep(0.36, 0.5, Math.abs(x))], (g) => {
      g.hull([[k * 0.24, 0.32, 0.3], [k * 0.26, 0.24, 0.3], [k * 0.24, 0.3, 0.12], [k * 0.44, 0.12, 0.3], [k * 0.44, 0.07, 0.28], [k * 0.42, 0.1, 0.12]], brushed(b, { k: 0.28 }))
      g.hull([[k * 0.42, 0.12, 0.3], [k * 0.42, 0.05, 0.3], [k * 0.4, 0.08, 0.1], [k * 0.7, 0.025, 0.24], [k * 0.68, 0.0, 0.24], [k * 0.72, 0.02, 0.1], [k * 0.62, 0.02, 0.02]], brushed(spot, { k: 0.28 }))
    })
    s.part(on('tail'), (g) => g.hull([[k * 0.02, 0.15, -0.8], [k * 0.07, 0.12, -0.78], [k * 0.03, 0.08, -0.82], [k * 0.24, 0.12, -1.06], [k * 0.2, 0.07, -1.1], [k * 0.06, 0.1, -1.16], [k * 0.13, 0.09, -1.2]], brushed(spot, { k: 0.28 })))
  }
  return s.build()
}

// -------------------------------------------------------------------------- 상어
const FIN = { a: C(0x5a6c9c), b: C(0x333f70), w: C(0xe6e4ee), gum: C(0xb04a5a) }
export function buildShark(s: Skin): THREE.BufferGeometry {
  const { a, b, w } = FIN
  const skin = (_i: number, k: number) => (k >= 4 ? w : k <= 1 ? b : a)
  s.part((_x, _y, z) => ['body', 'tail', smoothstep(-0.2, -0.75, z)], (g) => {
    trunk(g, [[-1.12, 0.03, 0.05, 0.07], [-0.86, 0.01, 0.12, 0.15], [-0.4, 0, 0.24, 0.27], [0.1, 0, 0.32, 0.34], [0.55, 0.01, 0.3, 0.31], [0.92, 0.04, 0.215, 0.2], [1.2, 0.07, 0.115, 0.1], [1.34, 0.08, 0.035, 0.03]], skin, { k: 0.26 })
    // The fin one sees first.
    g.hull([[-0.03, 0.28, 0.3], [0.03, 0.28, 0.3], [-0.03, 0.26, -0.24], [0.03, 0.26, -0.24], [-0.014, 0.62, -0.06], [0.014, 0.62, -0.06], [-0.012, 0.78, -0.24], [0.012, 0.78, -0.24], [0, 0.56, -0.28]], brushed(b, { k: 0.3 }))
    for (const k of [1, -1]) {
      for (let i = 0; i < 4; i++) g.hull([[k * 0.292, 0.12, 0.6 - i * 0.075], [k * 0.3, -0.1, 0.575 - i * 0.075], [k * 0.302, 0.02, 0.59 - i * 0.075], [k * 0.26, 0, 0.575 - i * 0.075], [k * 0.3, 0.02, 0.562 - i * 0.075]], C(0x222a50))
      g.hull([[k * 0.17, 0.12, 0.99], [k * 0.2, 0.13, 0.94], [k * 0.21, 0.09, 0.93], [k * 0.185, 0.075, 0.98], [k * 0.15, 0.1, 0.95]], C(0x0f0c18))
    }
    // Small fins near the tail.
    g.hull([[-0.015, 0.12, -0.72], [0.015, 0.12, -0.72], [0, 0.12, -0.92], [0, 0.26, -0.9]], brushed(b, { k: 0.3 }))
    // Upper teeth.
    for (const k of [1, -1]) for (let i = 0; i < 5; i++) g.hull([[k * (0.045 + i * 0.03), -0.05, 1.1 - i * 0.05], [k * (0.07 + i * 0.03), -0.05, 1.08 - i * 0.05], [k * (0.055 + i * 0.03), -0.045, 1.07 - i * 0.05], [k * (0.055 + i * 0.03), -0.12, 1.09 - i * 0.05]], C(0xffffff))
  }, 40)
  s.part(on('head'), (g) => {
    trunk(g, [[0.62, -0.17, 0.22, 0.1], [0.86, -0.15, 0.185, 0.075], [1.06, -0.13, 0.11, 0.045], [1.12, -0.12, 0.05, 0.025]], (_i, k) => (k <= 1 ? FIN.gum : w))
    for (const k of [1, -1]) for (let i = 0; i < 4; i++) g.hull([[k * (0.045 + i * 0.032), -0.09, 1.07 - i * 0.055], [k * (0.07 + i * 0.032), -0.09, 1.05 - i * 0.055], [k * (0.055 + i * 0.032), -0.095, 1.03 - i * 0.055], [k * (0.055 + i * 0.032), -0.02, 1.06 - i * 0.055]], C(0xffffff))
  })
  s.part(on('bl'), (g) => g.hull([[-0.02, 0.06, -1.02], [0.02, 0.06, -1.02], [-0.02, -0.02, -1.04], [0.02, -0.02, -1.04], [0, 0.56, -1.46], [0, 0.5, -1.52], [0, 0.06, -1.24], [0, -0.32, -1.34], [0, -0.28, -1.4]], brushed(b, { k: 0.3 })))
  for (const k of [1, -1]) s.part(on(k > 0 ? 'fl' : 'fr'), (g) => g.hull([[k * 0.24, -0.1, 0.5], [k * 0.27, -0.16, 0.46], [k * 0.24, -0.13, 0.12], [k * 0.78, -0.3, 0.06], [k * 0.8, -0.32, -0.04], [k * 0.52, -0.2, 0.28]], brushed(a, { k: 0.3 })))
  return s.build()
}
