// The two rulers across the sea: what lives under the sand, and what sits in the hall of ice.

import type * as THREE from 'three'
import { mulberry, smoothstep } from '../sim/rng.ts'
import { boulder } from './flora.ts'
import { horn } from './gear.ts'
import { C, brushed, curve, mix, ramp, tufts, type Geo, type Paint, type V3 } from './geo.ts'
import { on, type Bone, type Skin } from './skin.ts'

const { cos, sin, hypot } = Math

// ------------------------------------------------------------------------ 모래왕
const WO = { a: C(0x8e4032), b: C(0x4a2030), lit: C(0xe8935a), belly: C(0xe6b98c), flesh: C(0xc93f58), deep: C(0x3a1024), tooth: C(0xf6e6c8), sand: C(0xe39a5e) }
export function buildWorm(s: Skin): THREE.BufferGeometry {
  // The line it follows out of the ground, and how thick it is there.
  const line = curve([[0, -1.6, -0.35], [0, -0.2, -0.22], [0, 1.15, -0.06], [0, 2.3, 0.0], [0, 3.2, 0.36], [0, 3.72, 1.05]], 26)
  const wide = (t: number) => 1.22 - 0.2 * t + 0.12 * smoothstep(0.75, 1, t)
  /** Where it bends: the ground, a third of the way up, two thirds, the head. */
  const joints: [Bone, number][] = [['body', 0.45], ['tail', 1.7], ['neck', 2.8], ['head', 9]]
  const bind = (_x: number, y: number, z: number): [Bone, Bone, number] => {
    const h = y + Math.max(0, z - 0.3) * 0.5
    for (let i = 0; i < 3; i++) {
      const at = [1.15, 2.25, 3.25][i]
      if (h < at + 0.28) return [joints[i][0], joints[i + 1][0], smoothstep(at - 0.28, at + 0.28, h)]
    }
    return ['head', 'head', 0]
  }
  const seg = 12
  const N = line.length - 1
  const frame = (i: number) => {
    const [p, q] = [line[Math.max(0, i - 1)], line[Math.min(N, i + 1)]]
    const l = hypot(q[1] - p[1], q[2] - p[2])
    // Along it, and across towards its belly, which faces forward.
    return { t: [0, (q[1] - p[1]) / l, (q[2] - p[2]) / l] as V3, f: [0, -(q[2] - p[2]) / l, (q[1] - p[1]) / l] as V3 }
  }
  const ring = (i: number, k: number, along = 0): V3[] => {
    const { t, f } = frame(i)
    const c = line[i]
    const r = wide(i / N) * k
    return Array.from({ length: seg }, (_, j) => {
      const a = ((j + 0.5) / seg) * 6.283
      const e = r * (1 + (cos(a) < -0.4 ? 0.07 : 0))
      return [sin(a) * e, c[1] + f[1] * cos(a) * e + t[1] * along, c[2] + f[2] * cos(a) * e + t[2] * along] as V3
    })
  }
  s.part(bind, (g) => {
    // Every ring laps over the one below.
    for (let i = 0; i < N; i += 2) {
      const e = Math.min(N, i + 2)
      const tone = (i / 2) % 2 ? WO.a : mix(WO.a, WO.b, 0.28)
      const rows = [ring(i, 0.9), ring(i, 1.07, 0.04), ring(i + 1, 1.03), ring(e, 0.93, 0.03)]
      g.grid(rows, (r: number, k: number) => {
        const front = cos(((k + 1) / seg) * 6.283) > 0.45
        const base = front ? mix(WO.belly, WO.a, r === 0 ? 0.6 : 0.12 + (k % 2) * 0.1) : r === 0 ? WO.b : r === 1 ? mix(tone, WO.lit, 0.2) : tone
        return (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number) => ramp(base, 0.47 + ny * 0.22 + nz * 0.06 + nx * 0.05)
      }, { loop: true, cells: true })
      // Two crests of thorns down its back.
      const { t, f } = frame(i + 1)
      const c = line[i + 1]
      if (c[1] > 0.4) for (const k of [-1, 0, 1]) {
        const a = 3.1416 + k * 0.62
        const r = wide(i / N) * 1.0
        const o: V3 = [sin(a), f[1] * cos(a), f[2] * cos(a)]
        const l = (k ? 0.34 : 0.52) * (1 - (i / N) * 0.2)
        const p: V3 = [o[0] * r, c[1] + o[1] * r, c[2] + o[2] * r]
        horn(g, [p, [p[0] + o[0] * l * 0.6 + t[0] * 0.05, p[1] + o[1] * l * 0.6 + t[1] * 0.05, p[2] + o[2] * l * 0.6 + t[2] * 0.05], [p[0] + o[0] * l * 0.9 - t[0] * l * 0.5, p[1] + o[1] * l * 0.9 - t[1] * l * 0.5, p[2] + o[2] * l * 0.9 - t[2] * l * 0.5]], 0.12, WO.b, WO.tooth, 4, 6)
      }
    }
  }, 26)
  // The head: a ring of gum, and a throat that goes on and on.
  const { t: ht, f: hf } = frame(N)
  const hc = line[N]
  /** A point in the mouth: round it, out from its middle, and forward. */
  const mouth = (a: number, r: number, u: number): V3 => [sin(a) * r, hc[1] + hf[1] * cos(a) * r + ht[1] * u, hc[2] + hf[2] * cos(a) * r + ht[2] * u]
  const loop = (r: number, u: number): V3[] => Array.from({ length: seg }, (_, j) => mouth(((j + 0.5) / seg) * 6.283, r, u))
  s.part(on('head'), (g) => {
    g.grid([loop(1.12, -0.06), loop(1.2, 0.16), loop(1.06, 0.3)], (i: number) => (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number) => ramp(i ? mix(WO.lit, WO.a, 0.35) : WO.a, 0.48 + ny * 0.22 + nz * 0.08 + nx * 0.04), { loop: true, cells: true })
    // Inside, painted darker the deeper it goes.
    const inner = [loop(1.06, 0.3), loop(0.88, 0.2), loop(0.74, -0.1), loop(0.5, -0.5), loop(0.1, -0.7)]
    for (let i = 0; i < 4; i++) g.grid([inner[i], inner[i + 1]], (_i: number, k: number) => ramp(mix(WO.flesh, WO.deep, [0.05, 0.35, 0.78, 1][i]), 0.42 + (k % 2) * 0.12), { loop: true, cells: true, mid: mouth(0, 0, 3) })
    for (const [n, r, u, l, w] of [[14, 0.98, 0.26, 0.4, 0.085], [12, 0.8, 0.06, 0.34, 0.075], [9, 0.62, -0.2, 0.26, 0.06]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r
      horn(g, [mouth(a, r, u), mouth(a, r - l * 0.35, u + l * 0.5), mouth(a + 0.05, r - l * 0.95, u + l * 0.55)], w, mix(WO.tooth, WO.a, 0.35), C(0xfffaec), 3, 5)
    }
    // Small eyes that have forgotten what light is.
    for (const k of [1, -1]) for (let i = 0; i < 3; i++) g.finish(0.8, 0.85, () => g.blob(mouth(3.1416 + k * (0.75 + i * 0.24), 1.17, -0.02 - i * 0.12), 0.075 - i * 0.012, C(0xffc23a), { detail: 0 }))
  }, 24)
  // Four jaws that open like a flower.
  for (const [b, a] of [['fl', 2.36], ['fr', -2.36], ['bl', 0.78], ['br', -0.78]] as [Bone, number][]) s.part(on(b), (g) => {
    const at = (d: number, r: number, u: number): V3 => mouth(a + d, r, u)
    const out: V3[] = [at(-0.52, 1.12, 0.18), at(0.52, 1.12, 0.18), at(-0.4, 1.24, 0.62), at(0.4, 1.24, 0.62), at(0, 1.3, 0.3), at(0, 1.28, 0.8), at(0, 0.98, 1.28), at(-0.4, 1.0, 0.56), at(0.4, 1.0, 0.56), at(0, 0.98, 0.3)]
    g.hull(out, (_x, _y, _z, nx, ny, nz) => ramp(WO.a, 0.48 + ny * 0.26 + nz * 0.08 + nx * 0.05))
    g.hull([at(-0.34, 1.02, 0.34), at(0.34, 1.02, 0.34), at(-0.28, 0.98, 0.66), at(0.28, 0.98, 0.66), at(0, 0.92, 1.12), at(0, 0.92, 0.6)], ramp(WO.flesh, 0.5))
    horn(g, [at(0, 1.08, 1.1), at(0, 1.0, 1.52), at(0, 0.7, 1.82), at(0, 0.36, 1.9)], 0.17, WO.b, WO.tooth, 7, 6)
    for (const k of [-1, 1]) horn(g, [at(k * 0.3, 1.06, 0.62), at(k * 0.24, 0.9, 0.95), at(k * 0.12, 0.62, 1.06)], 0.085, mix(WO.tooth, WO.a, 0.3), C(0xfffaec), 4, 5)
  }, 24)
  // Sand it has pushed up on its way.
  s.part(on('body'), (g) => {
    const rng = mulberry(5)
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * 6.283 + rng() * 0.2
      const r = 1.32 + (i % 3) * 0.24 + rng() * 0.2
      const q = 0.3 + rng() * 0.32
      g.hull(boulder(rng, q * 1.2, q * 0.8, q, 6).map((p) => [p[0] + sin(a) * r, p[1] - 0.1, p[2] + cos(a) * r - 0.2] as V3), (_x, _y, _z, nx, ny, nz) => ramp(WO.sand, 0.42 + ny * 0.24 + nx * 0.06 + nz * 0.06))
    }
  }, 24)
  return s.build()
}

// ------------------------------------------------------------------------ 흰거인
const GI = { a: C(0xcfd8f6), b: C(0x8c98d8), w: C(0xffffff), skin: C(0x6a86c8), deep: C(0x3f4f94), horn: C(0xb8a08e), hornL: C(0xf6ead6), hide: C(0x6e4a40), ice: C(0x7fb6ff) }
const flesh = (tone: THREE.Color): Paint => (_x, _y, _z, nx, ny, nz) => ramp(tone, 0.46 + ny * 0.22 + nz * 0.08 + nx * 0.04)
const mass = (g: Geo, c: V3, r: V3, seed: number, tone: THREE.Color) => {
  const rng = mulberry(seed)
  const q = () => 0.84 + rng() * 0.2
  const pts: V3[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    pts.push([c[0] + x * r[0] * q(), c[1] + y * r[1] * 0.56 * q(), c[2] + z * r[2] * q()], [c[0] + x * r[0] * 0.62 * q(), c[1] + y * r[1] * q(), c[2] + z * r[2] * 0.66 * q()])
  }
  g.hull(pts, flesh(tone))
}
/** Fur round a limb or the trunk, hanging down. */
const shag = (g: Geo, c: V3, rx: number, rz: number, n: number, L: number, seed: number, o: { c?: THREE.Color; tip?: THREE.Color; w?: number; arc?: [number, number]; lean?: number } = {}) => tufts(g, (t) => {
  const [a0, a1] = o.arc ?? [0, 6.283]
  const a = a0 + (a1 - a0) * t
  return { p: [c[0] + sin(a) * rx, c[1], c[2] + cos(a) * rz], out: [sin(a), 0.15, cos(a)], down: [sin(a) * 0.16, -0.96, cos(a) * 0.16 - (o.lean ?? 0)] }
}, n, L, o.w ?? L * 0.26, o.c ?? GI.a, o.tip ?? GI.w, seed, 0.34)
export function buildGiant(s: Skin): THREE.BufferGeometry {
  s.part(on('body'), (g) => {
    mass(g, [0, 1.52, -0.02], [0.6, 0.4, 0.46], 1, GI.b)
    mass(g, [0, 2.08, 0.04], [0.74, 0.5, 0.56], 2, GI.b)
    mass(g, [0, 2.74, 0.06], [1.04, 0.56, 0.68], 3, GI.a)
    mass(g, [0, 3.08, -0.3], [0.86, 0.42, 0.54], 4, GI.b)
    // Bare skin on the chest, blue with cold.
    for (const k of [1, -1]) g.hull([[k * 0.04, 2.98, 0.66], [k * 0.52, 3.02, 0.6], [k * 0.6, 2.7, 0.66], [k * 0.42, 2.48, 0.76], [k * 0.06, 2.46, 0.78], [k * 0.3, 2.74, 0.86], [k * 0.3, 2.74, 0.5]], flesh(GI.skin))
    for (let r = 0; r < 2; r++) for (const k of [1, -1]) g.hull([[k * 0.03, 2.38 - r * 0.24, 0.6], [k * 0.3, 2.38 - r * 0.24, 0.58], [k * 0.03, 2.19 - r * 0.24, 0.6], [k * 0.27, 2.19 - r * 0.24, 0.56], [k * 0.15, 2.28 - r * 0.24, 0.69], [k * 0.15, 2.28 - r * 0.24, 0.4]], flesh(mix(GI.skin, GI.deep, 0.15)))
    // Fur in layers, longest over the shoulders.
    shag(g, [0, 3.3, -0.2], 0.72, 0.52, 19, 0.6, 11, { lean: 0.25, tip: GI.w })
    shag(g, [0, 3.02, -0.08], 1.02, 0.66, 21, 0.62, 12, { arc: [0.75, 5.53] })
    shag(g, [0, 2.6, 0], 0.98, 0.66, 19, 0.6, 13, { arc: [0.72, 5.56], c: GI.b })
    shag(g, [0, 2.16, 0.0], 0.78, 0.6, 17, 0.56, 14, { arc: [0.6, 5.68], c: GI.a })
    // Ice has grown on its back where nobody ever scratches.
    g.finish(0.6, 0.2, () => {
      for (const [x, y, z, h, l] of [[-0.42, 3.24, -0.62, 0.72, -0.35], [0.1, 3.36, -0.7, 0.95, 0.06], [0.52, 3.2, -0.6, 0.6, 0.4], [-0.12, 2.9, -0.84, 0.5, -0.12], [0.34, 2.86, -0.8, 0.44, 0.24]]) {
        const w = h * 0.17
        g.hull([[x - w, y, z], [x + w, y, z], [x, y, z - w], [x, y, z + w], [x - w * 0.8 + l * h * 0.5, y + h * 0.6, z - h * 0.32], [x + w * 0.8 + l * h * 0.5, y + h * 0.6, z - h * 0.32], [x + l * h, y + h, z - h * 0.55]], (_x, yy, _z, nx, ny, nz) => mix(mix(C(0x4a6cd8), C(0xa8d4ff), Math.min(1, Math.max(0, (yy - y) / h))), C(0xf4fcff), Math.max(0, ny * 0.5 + nx * 0.3 + nz * 0.15)))
      }
    })
    // A belt of hide, with what is left of those who came before.
    g.grid([1.86, 1.62].map((y) => Array.from({ length: 10 }, (_, i) => [sin((i / 10) * 6.283) * 0.72, y, cos((i / 10) * 6.283) * 0.58] as V3)), brushed(GI.hide, { k: 0.28 }), { loop: true })
    for (const [x, l] of [[-0.42, 0.62], [-0.14, 0.8], [0.15, 0.74], [0.42, 0.58]]) g.hull([[x - 0.15, 1.72, 0.5], [x + 0.15, 1.72, 0.5], [x - 0.15, 1.72, 0.58], [x + 0.15, 1.72, 0.58], [x - 0.13, 1.72 - l * 0.8, 0.62], [x + 0.13, 1.72 - l * 0.82, 0.62], [x, 1.72 - l, 0.6]], brushed(ramp(GI.hide, x > 0 ? 0.42 : 0.52), { k: 0.24 }))
    for (const k of [-1, 1]) {
      g.hull([[k * 0.3 - 0.1, 1.86, 0.6], [k * 0.3 + 0.1, 1.86, 0.6], [k * 0.3 - 0.12, 1.72, 0.66], [k * 0.3 + 0.12, 1.72, 0.66], [k * 0.3 - 0.06, 1.6, 0.68], [k * 0.3 + 0.06, 1.6, 0.68], [k * 0.3, 1.78, 0.74], [k * 0.3, 1.76, 0.54]], brushed(C(0xe9dcc6), { k: 0.3 }))
      for (const q of [-1, 1]) g.hull([[k * 0.3 + q * 0.03, 1.77, 0.7], [k * 0.3 + q * 0.085, 1.77, 0.67], [k * 0.3 + q * 0.055, 1.71, 0.705], [k * 0.3 + q * 0.055, 1.74, 0.72]], C(0x35223a))
    }
  }, 22)
  s.part(on('head'), (g) => {
    mass(g, [0, 3.36, 0.5], [0.42, 0.42, 0.42], 21, GI.a)
    // A flat blue face under a heavy brow.
    g.hull([[-0.3, 3.5, 0.82], [0.3, 3.5, 0.82], [-0.34, 3.26, 0.84], [0.34, 3.26, 0.84], [-0.26, 3.04, 0.86], [0.26, 3.04, 0.86], [0, 3.3, 0.98], [0, 3.05, 0.95], [0, 3.5, 0.9]], flesh(GI.skin))
    g.hull([[-0.4, 3.56, 0.74], [0.4, 3.56, 0.74], [-0.36, 3.42, 0.9], [0.36, 3.42, 0.9], [-0.13, 3.4, 1.02], [0.13, 3.4, 1.02], [-0.2, 3.6, 0.92], [0.2, 3.6, 0.92], [0, 3.52, 1.01]], flesh(GI.deep))
    g.hull([[-0.09, 3.36, 0.96], [0.09, 3.36, 0.96], [-0.14, 3.18, 0.98], [0.14, 3.18, 0.98], [0, 3.22, 1.12], [0, 3.36, 1.02]], flesh(mix(GI.skin, GI.deep, 0.3)))
    g.finish(0, 1, () => { for (const k of [1, -1]) g.hull([[k * 0.1, 3.375, 0.955], [k * 0.25, 3.41, 0.915], [k * 0.22, 3.33, 0.93], [k * 0.12, 3.32, 0.955], [k * 0.17, 3.36, 0.99]], C(0xaaf2ff)) })
    // The jaw juts out, and two teeth with it.
    g.hull([[-0.32, 3.12, 0.6], [0.32, 3.12, 0.6], [-0.3, 3.06, 0.94], [0.3, 3.06, 0.94], [-0.22, 2.86, 0.96], [0.22, 2.86, 0.96], [-0.24, 2.84, 0.62], [0.24, 2.84, 0.62], [0, 2.98, 1.1]], flesh(GI.skin))
    g.hull([[-0.24, 3.12, 0.95], [0.24, 3.12, 0.95], [-0.2, 3.05, 1.03], [0.2, 3.05, 1.03], [0, 3.04, 1.08], [0, 3.1, 0.9]], C(0x2a1c3a))
    for (const k of [1, -1]) {
      horn(g, [[k * 0.2, 3.03, 1.0], [k * 0.25, 3.12, 1.08], [k * 0.24, 3.28, 1.09]], 0.05, GI.horn, C(0xfffaf0), 4, 6)
      // Horns that turn once and come forward.
      horn(g, [[k * 0.32, 3.6, 0.46], [k * 0.66, 3.78, 0.3], [k * 0.88, 3.62, 0.36], [k * 0.86, 3.34, 0.62], [k * 0.7, 3.28, 0.86]], 0.155, GI.horn, GI.hornL, 11, 7)
      g.hull([[k * 0.4, 3.4, 0.5], [k * 0.42, 3.24, 0.54], [k * 0.38, 3.3, 0.62], [k * 0.62, 3.3, 0.4], [k * 0.6, 3.2, 0.42]], flesh(GI.skin))
    }
    // A mane, and a beard full of icicles.
    shag(g, [0, 3.72, 0.4], 0.3, 0.3, 13, 0.46, 31, { lean: 0.45 })
    shag(g, [0, 3.44, 0.38], 0.42, 0.36, 15, 0.5, 32, { arc: [0.95, 5.33], lean: 0.2, c: GI.b })
    tufts(g, (t) => ({ p: [(t - 0.5) * 0.56, 2.9 + Math.abs(t - 0.5) * 0.3, 0.98 - Math.abs(t - 0.5) * 0.3], out: [(t - 0.5) * 0.7, -0.1, 0.9], down: [(t - 0.5) * 0.2, -1, 0.05] }), 11, 0.62, 0.14, GI.a, GI.w, 33, 0.24)
    g.finish(0.7, 0.18, () => { for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.095; g.loft([{ p: [x, 2.84, 1.02], r: 0.036 }, { p: [x, 2.6 - (i % 3) * 0.09, 1.03], r: 0.022 }, { p: [x, 2.38 - (i % 3) * 0.12, 1.02], r: 0.002 }], 5, mix(GI.ice, C(0xffffff), 0.35 + (i % 2) * 0.3), { flat: true }) } })
  }, 22)
  s.part(on('neck'), (g) => mass(g, [0, 3.12, 0.28], [0.4, 0.3, 0.34], 41, GI.b), 22)
  for (const k of [1, -1]) {
    const [arm, fore, leg, shin] = (k > 0 ? ['fl', 'flk', 'bl', 'blk'] : ['fr', 'frk', 'br', 'brk']) as Bone[]
    s.part(on(arm), (g) => {
      mass(g, [k * 1.16, 2.92, 0], [0.42, 0.42, 0.44], 51 + k, GI.a)
      mass(g, [k * 1.36, 2.38, 0.04], [0.29, 0.46, 0.31], 54 + k, GI.b)
      shag(g, [k * 1.2, 3.1, 0], 0.42, 0.44, 13, 0.52, 57 + k)
      shag(g, [k * 1.34, 2.62, 0.04], 0.33, 0.35, 11, 0.5, 60 + k, { c: GI.b })
    }, 22)
    s.part(on(fore), (g) => {
      mass(g, [k * 1.5, 1.66, 0.12], [0.33, 0.44, 0.34], 63 + k, GI.b)
      shag(g, [k * 1.48, 1.92, 0.1], 0.36, 0.37, 12, 0.56, 66 + k)
      shag(g, [k * 1.52, 1.58, 0.14], 0.35, 0.36, 12, 0.46, 69 + k, { c: GI.b })
      // Hands like shovels.
      mass(g, [k * 1.54, 1.04, 0.2], [0.24, 0.26, 0.29], 72 + k, GI.skin)
      for (let i = 0; i < 4; i++) {
        const z = -0.04 + i * 0.155
        g.hull([[k * 1.44, 0.96, z], [k * 1.64, 0.96, z], [k * 1.44, 0.96, z + 0.14], [k * 1.64, 0.96, z + 0.14], [k * 1.4, 0.68, z + 0.02], [k * 1.6, 0.64, z + 0.02], [k * 1.4, 0.68, z + 0.13], [k * 1.6, 0.64, z + 0.13], [k * 1.36, 0.54, z + 0.08]], flesh(mix(GI.skin, GI.deep, (i % 2) * 0.2)))
        horn(g, [[k * 1.42, 0.6, z + 0.08], [k * 1.36, 0.48, z + 0.09], [k * 1.26, 0.42, z + 0.09]], 0.045, C(0x3a3560), C(0x1c1a38), 3, 5)
      }
      g.hull([[k * 1.36, 1.12, 0.36], [k * 1.42, 0.94, 0.38], [k * 1.3, 0.9, 0.52], [k * 1.24, 1.0, 0.52], [k * 1.32, 1.0, 0.3], [k * 1.22, 0.84, 0.58]], flesh(GI.skin))
    }, 22)
    s.part(on(leg), (g) => {
      mass(g, [k * 0.48, 1.16, 0], [0.38, 0.42, 0.4], 81 + k, GI.b)
      shag(g, [k * 0.5, 1.34, 0], 0.38, 0.4, 13, 0.56, 84 + k)
    }, 22)
    s.part(on(shin), (g) => {
      mass(g, [k * 0.53, 0.56, 0.02], [0.31, 0.4, 0.33], 87 + k, GI.b)
      shag(g, [k * 0.53, 0.84, 0.02], 0.33, 0.35, 12, 0.46, 90 + k)
      shag(g, [k * 0.53, 0.52, 0.02], 0.31, 0.33, 12, 0.34, 93 + k, { c: GI.b })
      // Broad bare feet.
      g.hull([[k * 0.32, 0, -0.26], [k * 0.72, 0, -0.26], [k * 0.34, 0.26, -0.2], [k * 0.7, 0.26, -0.2], [k * 0.28, 0, 0.48], [k * 0.82, 0, 0.44], [k * 0.36, 0.24, 0.3], [k * 0.7, 0.24, 0.28]], flesh(GI.skin))
      for (let i = 0; i < 4; i++) {
        const x = k * (0.34 + i * 0.135)
        g.hull([[x - 0.06, 0, 0.42], [x + 0.06, 0, 0.42], [x - 0.055, 0.16, 0.4], [x + 0.055, 0.16, 0.4], [x - 0.05, 0, 0.62 - i * 0.025], [x + 0.05, 0, 0.62 - i * 0.025], [x, 0.11, 0.6 - i * 0.025]], flesh(mix(GI.skin, GI.deep, (i % 2) * 0.2)))
        horn(g, [[x, 0.07, 0.58 - i * 0.025], [x, 0.05, 0.66 - i * 0.025], [x, 0.0, 0.72 - i * 0.025]], 0.035, C(0x3a3560), C(0x1c1a38), 2, 5)
      }
    }, 22)
  }
  return s.build()
}
