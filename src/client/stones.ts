// The old stones that get up at night: a great one with a fallen star in its chest, and the small ones it calls.

import type * as THREE from 'three'
import { mulberry, smoothstep } from '../sim/rng.ts'
import type { Bone, Skin } from './creatures.ts'
import { C, mix, ramp, tufts, type Geo, type Paint, type V3 } from './geo.ts'

const ST = { cool: C(0x8f8aa0), warm: C(0xbfae98), deep: C(0x4a4258), moss: C(0x74873a), mossL: C(0xb9bb55), root: C(0x6b4636), star: C(0xffb648), pale: C(0xffe6a0) }
const on = (b: Bone) => (): [Bone, Bone, number] => [b, b, 0]

const rock = (tone: THREE.Color, moss: number): Paint => (x, y, z, nx, ny, nz) => {
  const c = mix(tone, ST.warm, smoothstep(0.15, 0.95, ny) * 0.75 + nz * 0.08)
  const m = moss * smoothstep(0.5, 0.85, ny + Math.sin(x * 7 + z * 5) * 0.12)
  return ramp(mix(c, mix(ST.moss, ST.mossL, 0.5 + 0.5 * Math.sin(x * 4 + z * 6)), m), 0.47 + ny * 0.2 + nz * 0.07 - Math.abs(nx) * 0.03 + y * 0)
}
/** One rough block with broken corners. */
function block(g: Geo, c: V3, r: V3, seed: number, moss = 0, tone = ST.cool, lean: V3 = [0, 0, 0]) {
  const rng = mulberry(seed)
  const q = () => 0.8 + rng() * 0.26
  const pts: V3[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const add = (a: number, b: number, d: number) => {
      const y = sy * r[1] * b
      pts.push([c[0] + sx * r[0] * a + lean[0] * y, c[1] + y, c[2] + sz * r[2] * d + lean[2] * y])
    }
    add(q(), 0.62 * q(), q())
    add(0.68 * q(), q(), 0.72 * q())
  }
  g.hull(pts, rock(tone, moss))
}
/** Grass and moss that hang over an edge. */
const beard = (g: Geo, c: V3, rx: number, rz: number, n: number, L: number, seed: number) =>
  tufts(g, (t) => {
    const a = t * 6.283
    return { p: [c[0] + Math.sin(a) * rx, c[1], c[2] + Math.cos(a) * rz], out: [Math.sin(a), 0.2, Math.cos(a)], down: [Math.sin(a) * 0.25, -0.9, Math.cos(a) * 0.25] }
  }, Math.round(n * 1.7), L * 0.8, L * 0.17, ST.moss, ST.mossL, seed, 0.4)
/** The light inside. */
function star(g: Geo, c: V3, r: number, glow = 1) {
  g.finish(0.4, glow, () => {
    const pts: V3[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283
      pts.push([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2]], [c[0] + Math.sin(a + 0.5) * r * 0.5, c[1] + Math.cos(a + 0.5) * r * 0.5, c[2] + r * 0.6])
    }
    g.hull(pts, (_x, _y, _z, nx, ny) => mix(ST.star, ST.pale, 0.4 + ny * 0.3 + nx * 0.2))
  })
}
const crack = (g: Geo, pts: V3[], w: number) => g.finish(0, 0.95, () => g.strand(pts, w, ST.star, ST.pale, { flat: 0.4, n: 4, up: [0, 0, 1], root: 1 }))
const eyes = (g: Geo, x: number, y: number, z: number, w: number, h: number) => {
  g.finish(0, 1, () => {
    for (const k of [-1, 1]) g.hull([[k * (x - w), y + h * 0.7, z], [k * (x + w), y - h * 0.3 + h, z - 0.02], [k * (x + w * 0.8), y - h * 0.4, z - 0.02], [k * (x - w * 0.6), y - h, z], [k * x, y, z + w * 0.4], [k * x, y, z - w]], ST.pale)
  })
}

export function buildGolem(s: Skin): THREE.BufferGeometry {
  s.part(on('body'), (g) => {
    block(g, [0, 1.45, -0.06], [0.56, 0.34, 0.44], 1, 0, ST.deep)
    block(g, [0, 1.92, 0.02], [0.66, 0.38, 0.5], 2)
    block(g, [0, 2.5, 0.08], [1.08, 0.54, 0.68], 3, 0.35)
    block(g, [0.04, 2.86, -0.4], [0.86, 0.42, 0.52], 4, 1)
    // The stones it once stood among still stick out of its back.
    block(g, [-0.5, 3.36, -0.46], [0.22, 0.6, 0.15], 5, 0.4, ST.cool, [-0.2, 0, -0.25])
    block(g, [0.08, 3.6, -0.6], [0.25, 0.78, 0.17], 6, 0.4, ST.cool, [0.05, 0, -0.3])
    block(g, [0.6, 3.24, -0.44], [0.2, 0.5, 0.14], 7, 0.4, ST.cool, [0.28, 0, -0.2])
    beard(g, [0, 3.12, -0.34], 0.78, 0.44, 18, 0.34, 8)
    beard(g, [0, 1.6, 0], 0.5, 0.42, 14, 0.36, 9)
    // The star sits in a hollow, and the chest has split all round it.
    block(g, [0, 2.44, 0.7], [0.36, 0.33, 0.1], 21, 0, ST.deep)
    star(g, [0, 2.44, 0.79], 0.19)
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + (i % 3) * 0.12
      const L = [0.95, 0.6, 0.78][i % 3]
      const k = i % 2 ? 1 : -1
      const p = (r: number, w: number): V3 => [Math.sin(a + w) * r * 1.15, 2.44 + Math.cos(a + w) * r * 0.62, 0.785 - r * r * 0.07]
      crack(g, [p(0.3, 0), p(L * 0.5, 0.2 * k), p(L * 0.62, 0.02), p(L * 0.85, 0.16 * k), p(L, 0.05)], 0.014)
      crack(g, [p(L * 0.5, 0.2 * k), p(L * 0.68, 0.42 * k), p(L * 0.8, 0.4 * k)], 0.009)
    }
    for (const k of [-1, 1]) g.strand([[k * 0.4, 1.3, 0.35], [k * 0.66, 1.75, 0.42], [k * 0.5, 2.1, 0.62], [k * 0.86, 2.5, 0.62]], 0.055, ST.root, ST.moss, { flat: 0.8, n: 6, up: [0, 0, 1], root: 1 })
  }, 20)
  s.part(on('head'), (g) => {
    block(g, [0, 3.06, 0.6], [0.37, 0.3, 0.36], 11, 0.8)
    block(g, [0, 3.2, 0.82], [0.4, 0.12, 0.2], 12, 0.3, ST.warm)
    block(g, [0, 2.84, 0.7], [0.27, 0.13, 0.28], 13, 0, ST.deep)
    eyes(g, 0.15, 3.05, 0.94, 0.075, 0.05)
    for (const k of [-1, 1]) {
      block(g, [k * 0.44, 3.38, 0.46], [0.1, 0.34, 0.1], 14 + k, 0.2, ST.warm, [k * 0.45, 0, -0.2])
      block(g, [k * 0.72, 3.62, 0.44], [0.075, 0.2, 0.08], 16 + k, 0, ST.warm, [k * 0.1, 0, 0])
    }
    beard(g, [0, 2.76, 0.72], 0.22, 0.22, 10, 0.34, 18)
  }, 20)
  for (const k of [1, -1]) {
    const [arm, fore, leg, shin] = (k > 0 ? ['fl', 'flk', 'bl', 'blk'] : ['fr', 'frk', 'br', 'brk']) as Bone[]
    s.part(on(arm), (g) => {
      block(g, [k * 1.3, 2.74, 0.02], [0.52, 0.48, 0.54], 21 + k, 1)
      block(g, [k * 1.42, 2.1, 0.06], [0.28, 0.4, 0.3], 24 + k, 0, ST.deep)
      beard(g, [k * 1.32, 2.72, 0.02], 0.46, 0.48, 14, 0.34, 26 + k)
      crack(g, [[k * 1.24, 2.34, 0.36], [k * 1.42, 2.16, 0.4], [k * 1.38, 1.96, 0.4]], 0.03)
    }, 20)
    s.part(on(fore), (g) => {
      block(g, [k * 1.52, 1.4, 0.14], [0.38, 0.5, 0.4], 31 + k, 0.25)
      block(g, [k * 1.56, 0.78, 0.24], [0.48, 0.38, 0.48], 34 + k, 0.2, ST.warm)
      for (const u of [-0.28, 0, 0.28]) block(g, [k * 1.52 + u, 0.55, 0.56], [0.14, 0.24, 0.18], 37 + k + u * 10, 0)
      crack(g, [[k * 1.46, 1.74, 0.5], [k * 1.6, 1.5, 0.54], [k * 1.5, 1.28, 0.55], [k * 1.6, 1.08, 0.58]], 0.034)
    }, 20)
    s.part(on(leg), (g) => {
      block(g, [k * 0.48, 1.12, 0.0], [0.36, 0.38, 0.38], 41 + k, 0)
    }, 20)
    s.part(on(shin), (g) => {
      block(g, [k * 0.53, 0.58, 0.02], [0.37, 0.36, 0.4], 44 + k, 0.5)
      block(g, [k * 0.55, 0.18, 0.14], [0.45, 0.2, 0.55], 47 + k, 0.2, ST.warm)
      beard(g, [k * 0.53, 0.76, 0.02], 0.34, 0.36, 9, 0.26, 49 + k)
    }, 20)
  }
  s.part(on('neck'), (g) => block(g, [0, 2.86, 0.4], [0.28, 0.2, 0.28], 51, 0, ST.deep), 20)
  return s.build()
}

export function buildSprite(s: Skin): THREE.BufferGeometry {
  s.part(on('body'), (g) => {
    block(g, [0, 0.46, 0], [0.31, 0.24, 0.27], 61)
    star(g, [0, 0.46, 0.27], 0.075)
    g.finish(0.6, 0.55, () => {
      for (const [x, z, h, l] of [[-0.08, -0.2, 0.3, -0.3], [0.1, -0.22, 0.38, 0.2], [0.02, -0.26, 0.24, 0]]) g.hull([[x - 0.05, 0.55, z], [x + 0.05, 0.55, z], [x, 0.55, z - 0.06], [x, 0.55, z + 0.05], [x + l * h - 0.03, 0.55 + h * 0.75, z - h * 0.3], [x + l * h + 0.03, 0.55 + h * 0.75, z - h * 0.3], [x + l * h * 1.2, 0.55 + h, z - h * 0.42]], (_x, y) => mix(ST.star, ST.pale, y - 0.5))
    })
  }, 20)
  s.part(on('head'), (g) => {
    block(g, [0, 0.8, 0.05], [0.29, 0.2, 0.27], 63, 1, ST.warm)
    eyes(g, 0.11, 0.79, 0.3, 0.045, 0.04)
    beard(g, [0, 0.86, 0.04], 0.26, 0.25, 12, 0.17, 65)
  }, 20)
  for (const k of [1, -1]) {
    const [arm, fore, leg, shin] = (k > 0 ? ['fl', 'flk', 'bl', 'blk'] : ['fr', 'frk', 'br', 'brk']) as Bone[]
    s.part(on(arm), (g) => block(g, [k * 0.38, 0.52, 0.03], [0.1, 0.13, 0.1], 71 + k, 0, ST.deep), 20)
    s.part(on(fore), (g) => block(g, [k * 0.42, 0.3, 0.09], [0.14, 0.14, 0.14], 74 + k, 0.4), 20)
    s.part(on(leg), (g) => block(g, [k * 0.15, 0.26, 0], [0.1, 0.1, 0.11], 77 + k, 0, ST.deep), 20)
    s.part(on(shin), (g) => block(g, [k * 0.16, 0.1, 0.04], [0.13, 0.11, 0.17], 80 + k, 0.2), 20)
  }
  return s.build()
}
