// Creatures: rabbit, deer, boar, wolf, and the Keeper that walks round the island.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep, turn } from '../sim/rng.ts'
import type { Species } from '../sim/data.ts'
import type { Animal, Keeper, World } from '../sim/world.ts'
import { C, Geo, curve, lum, mix, type Ring, type V3 } from './geo.ts'
import { glowTexture, lambert, stylize } from './style.ts'

/** Four-legged frame. Everything faces +z. */
interface Frame {
  /** Height of the spine, half length between hips and shoulders. */
  h: number
  half: number
  /** Leg: distance from the middle, knee height, foot height. */
  wide: number
  knee: number
  foot: number
  neck: V3
  head: V3
  tail: V3
}
const FRAMES: Record<Species | 'keeper', Frame> = {
  rabbit: { h: 0.17, half: 0.1, wide: 0.06, knee: 0.08, foot: 0.02, neck: [0, 0.22, 0.13], head: [0, 0.29, 0.17], tail: [0, 0.2, -0.19] },
  deer: { h: 0.92, half: 0.36, wide: 0.12, knee: 0.46, foot: 0.08, neck: [0, 1.05, 0.42], head: [0, 1.42, 0.62], tail: [0, 1.04, -0.5] },
  boar: { h: 0.52, half: 0.33, wide: 0.15, knee: 0.26, foot: 0.06, neck: [0, 0.62, 0.42], head: [0, 0.58, 0.56], tail: [0, 0.66, -0.52] },
  wolf: { h: 0.62, half: 0.36, wide: 0.12, knee: 0.33, foot: 0.06, neck: [0, 0.74, 0.44], head: [0, 0.88, 0.62], tail: [0, 0.68, -0.48] },
  keeper: { h: 1.35, half: 1.15, wide: 0.92, knee: 0.7, foot: 0.12, neck: [0, 1.35, 1.55], head: [0, 1.6, 2.35], tail: [0, 1.1, -1.75] },
}
const NAMES = ['body', 'neck', 'head', 'tail', 'fl', 'flk', 'fr', 'frk', 'bl', 'blk', 'br', 'brk'] as const
type Bone = (typeof NAMES)[number]
const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>

class Skin {
  readonly g = new Geo()
  readonly si: number[] = []
  readonly sw: number[] = []
  part(w: (x: number, y: number, z: number) => [Bone, Bone, number], f: (g: Geo) => void) {
    const from = this.g.pos.length / 3
    f(this.g)
    for (let i = from; i < this.g.pos.length / 3; i++) {
      const [a, b, k] = w(this.g.pos[i * 3], this.g.pos[i * 3 + 1], this.g.pos[i * 3 + 2])
      this.si.push(I[a], I[b], 0, 0)
      this.sw.push(1 - k, k, 0, 0)
    }
    return this
  }
  build() {
    const g = this.g.build()
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    return g
  }
}
const on = (b: Bone) => (): [Bone, Bone, number] => [b, b, 0]

function eyes(g: Geo, x: number, y: number, z: number, r: number, c = C(0x231a1c)) {
  for (const k of [-1, 1]) {
    g.blob([k * x, y, z], r, c, { detail: 2 })
    g.blob([k * (x + r * 0.55), y + r * 0.45, z + r * 0.55], r * 0.32, C(0xffffff), { detail: 1 })
  }
}
/** Tufts of fur lying backwards. */
function tufts(g: Geo, n: number, at: (i: number, r: () => number) => { p: V3; n: V3; l: number; w: number }, c: (r: number) => THREE.Color, seed: number, dir: V3 = [0, -0.35, -1]) {
  const rng = mulberry(seed)
  for (let i = 0; i < n; i++) {
    const q = at(i, rng)
    const d = new THREE.Vector3(...dir).normalize()
    const nn = new THREE.Vector3(...q.n).normalize()
    const side = new THREE.Vector3().crossVectors(d, nn).normalize().multiplyScalar(q.w)
    const p = new THREE.Vector3(...q.p)
    const e = p.clone().addScaledVector(d, q.l).addScaledVector(nn, q.l * 0.32)
    const col = c(rng())
    const m: V3 = [nn.x, nn.y + 0.25, nn.z]
    g.leaf([[p.x - side.x, p.y - side.y, p.z - side.z], [p.x + side.x, p.y + side.y, p.z + side.z], [e.x, e.y, e.z]], m, col)
  }
}

function leg(s: Skin, F: Frame, name: 'fl' | 'fr' | 'bl' | 'br', R: { top: number; knee: number; foot: number; long?: number; back?: number }, top: THREE.Color, low: THREE.Color, hoof: THREE.Color) {
  const k = name[1] === 'l' ? 1 : -1
  const z = name[0] === 'f' ? F.half : -F.half
  const hind = name[0] === 'b'
  const x = F.wide * k
  const b = R.back ?? 0
  s.part((_x, y) => [name, `${name}k` as Bone, smoothstep(F.knee + 0.06, F.knee - 0.06, y)], (g) => {
    g.loft([
      { p: [x * 0.75, F.h + R.top * 0.35, z - (hind ? 0.02 : 0)], r: [R.top * 0.72, R.top * 1.1], c: top },
      { p: [x, F.h - R.top * 0.4, z], r: [R.top * 0.9, R.top * (hind ? 1.35 : 1.05)], c: top },
      { p: [x, lerp(F.h, F.knee, 0.6), z + (hind ? b * 0.4 : 0)], r: [R.top * 0.66, R.top * 0.85], c: top },
      { p: [x, F.knee, z + (hind ? -b : b * 0.2)], r: [R.knee, R.knee * 1.12], c: mix(top, low, 0.6) },
      { p: [x, lerp(F.knee, F.foot, 0.55), z + (hind ? -b * 0.75 : 0)], r: [R.knee * 0.8, R.knee * 0.85], c: low },
      { p: [x, F.foot + 0.01, z], r: [R.foot * 0.9, R.foot], c: low },
    ], 9, top)
    g.loft([{ p: [x, F.foot + 0.02, z], r: [R.foot * 0.95, R.foot * 1.02] }, { p: [x, F.foot * 0.3, z + R.foot * 0.35], r: [R.foot * 1.15, R.foot * 1.4] }, { p: [x, 0, z + R.foot * 0.4], r: [R.foot * 1.15, R.foot * 1.4] }], 9, hoof)
  })
}

const loftZ = (g: Geo, list: [number, number, number, number, THREE.Color?][], seg: number, c: THREE.Color) => g.loft(list.map(([z, y, rx, ry, k]): Ring => ({ p: [0, y, z], r: [rx, ry], c: k })), seg, c, { along: true })

const BUILD: Record<Species, () => THREE.BufferGeometry> = {
  rabbit() {
    const s = new Skin()
    const F = FRAMES.rabbit
    const a = C(0xc9a57c)
    const b = C(0xa88560)
    const w = C(0xf6ecdc)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.1, 0.18, z) * 0.7], (g) => {
      g.blob([0, 0.17, -0.06], [0.115, 0.125, 0.16], (_x, y) => mix(w, y > 0.2 ? b : a, smoothstep(0.07, 0.13, y)), { detail: 3 })
      g.blob([0, 0.18, 0.08], [0.085, 0.095, 0.1], (_x, y) => mix(w, a, smoothstep(0.12, 0.17, y)), { detail: 2 })
    })
    s.part(on('head'), (g) => {
      g.blob([0, 0.295, 0.19], [0.072, 0.07, 0.088], (_x, y, z) => mix(a, w, z > 0.24 && y < 0.29 ? 0.85 : 0), { detail: 3, shape: (_x, _y, z) => (z > 0.4 ? 0.95 : 1) })
      g.blob([0, 0.288, 0.279], [0.013, 0.01, 0.009], C(0xd9828a), { detail: 1 })
      eyes(g, 0.056, 0.31, 0.222, 0.0165)
      for (const k of [-1, 1]) {
        g.loft([{ p: [k * 0.03, 0.345, 0.165], r: [0.02, 0.012] }, { p: [k * 0.042, 0.42, 0.142], r: [0.031, 0.014] }, { p: [k * 0.05, 0.49, 0.118], r: [0.027, 0.012] }, { p: [k * 0.054, 0.535, 0.1], r: [0.008, 0.005] }], 8, b)
        g.leaf([[k * 0.03, 0.36, 0.177], [k * 0.026 + 0.018, 0.42, 0.158], [k * 0.05, 0.51, 0.122], [k * 0.058 - 0.016 + 0, 0.42, 0.158]], [0, 0.2, 1], C(0xe9b4a4))
      }
    })
    s.part(on('tail'), (g) => g.blob([0, 0.2, -0.215], 0.045, w, { detail: 2 }))
    for (const n of ['fl', 'fr'] as const) {
      const k = n === 'fl' ? 1 : -1
      s.part(on(n), (g) => {
        g.loft([{ p: [k * 0.045, 0.13, 0.11], r: 0.026 }, { p: [k * 0.045, 0.02, 0.125], r: 0.019 }], 7, a)
        g.blob([k * 0.045, 0.017, 0.142], [0.022, 0.017, 0.036], w, { detail: 1 })
      })
    }
    for (const n of ['bl', 'br'] as const) {
      const k = n === 'bl' ? 1 : -1
      s.part(on(n), (g) => {
        g.blob([k * 0.085, 0.12, -0.085], [0.045, 0.08, 0.09], b, { detail: 2 })
        g.blob([k * 0.085, 0.022, -0.03], [0.027, 0.021, 0.085], w, { detail: 2 })
      })
    }
    void F
    return s.build()
  },

  deer() {
    const s = new Skin()
    const F = FRAMES.deer
    const a = C(0xc98a52)
    const b = C(0xa4683a)
    const w = C(0xf6e8d0)
    const hoof = C(0x3c2f2c)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.34, 0.5, z) * 0.5], (g) => {
      loftZ(g, [[-0.58, 0.98, 0.05, 0.06, w], [-0.54, 0.97, 0.13, 0.15, mix(a, w, 0.5)], [-0.42, 0.95, 0.19, 0.215, a], [-0.18, 0.93, 0.2, 0.22, a], [0.1, 0.93, 0.205, 0.235, a], [0.32, 0.96, 0.18, 0.235, a], [0.47, 1.0, 0.12, 0.18, a], [0.54, 1.04, 0.05, 0.09, a]], 16, a)
      // Spots and a darker back.
      const rng = mulberry(3)
      for (let i = 0; i < 26; i++) {
        const z = -0.46 + rng() * 0.8
        const t = 0.35 + rng() * 0.75
        const k = i % 2 ? 1 : -1
        g.blob([k * Math.sin(t) * 0.196, 0.945 + Math.cos(t) * 0.225, z], [0.017, 0.017, 0.022], w, { detail: 1 })
      }
      g.loft([[-0.5, 1.115], [-0.2, 1.148], [0.15, 1.165], [0.42, 1.18]].map(([z, y]) => ({ p: [0, y, z] as V3, r: [0.04, 0.012] as [number, number] })), 7, b, { along: true })
      g.blob([0, 0.79, 0.02], [0.14, 0.075, 0.38], w, { detail: 2 })
    })
    s.part((_x, y) => ['neck', 'head', smoothstep(1.32, 1.42, y) * 0.6], (g) => {
      g.loft([{ p: [0, 1.0, 0.4], r: [0.125, 0.16] }, { p: [0, 1.14, 0.48], r: [0.092, 0.115] }, { p: [0, 1.28, 0.55], r: [0.072, 0.088] }, { p: [0, 1.4, 0.6], r: [0.066, 0.078] }], 12, a, { along: true })
      g.loft([{ p: [0, 0.98, 0.525], r: [0.07, 0.03] }, { p: [0, 1.13, 0.572], r: [0.055, 0.03] }, { p: [0, 1.27, 0.622], r: [0.045, 0.03] }], 9, w, { along: true })
    })
    s.part(on('head'), (g) => {
      loftZ(g, [[0.52, 1.44, 0.05, 0.05], [0.57, 1.45, 0.082, 0.085], [0.65, 1.445, 0.082, 0.085], [0.75, 1.41, 0.055, 0.058], [0.84, 1.385, 0.045, 0.044, w], [0.885, 1.38, 0.036, 0.033, C(0x3a2c2a)], [0.9, 1.38, 0.016, 0.014, C(0x3a2c2a)]], 12, a)
      eyes(g, 0.072, 1.468, 0.665, 0.02)
      for (const k of [-1, 1]) {
        g.loft([{ p: [k * 0.06, 1.5, 0.56], r: [0.018, 0.012] }, { p: [k * 0.13, 1.54, 0.535], r: [0.042, 0.016] }, { p: [k * 0.2, 1.565, 0.51], r: [0.03, 0.012] }, { p: [k * 0.235, 1.57, 0.5], r: [0.006, 0.004] }], 8, b, { along: true })
        // Antlers.
        const ant = C(0xead9b8)
        g.loft(curve([[k * 0.035, 1.52, 0.57], [k * 0.1, 1.65, 0.5], [k * 0.2, 1.78, 0.5], [k * 0.21, 1.95, 0.58]], 8).map((p, i) => ({ p, r: 0.021 - i * 0.0018 })), 7, ant, { along: true })
        g.loft([{ p: [k * 0.1, 1.65, 0.5], r: 0.015 }, { p: [k * 0.1, 1.71, 0.6], r: 0.012 }, { p: [k * 0.09, 1.79, 0.655], r: 0.003 }], 6, ant, { along: true })
        g.loft([{ p: [k * 0.2, 1.8, 0.505], r: 0.013 }, { p: [k * 0.29, 1.88, 0.5], r: 0.01 }, { p: [k * 0.32, 1.96, 0.53], r: 0.003 }], 6, ant, { along: true })
      }
    })
    s.part(on('tail'), (g) => g.loft([{ p: [0, 1.06, -0.53], r: 0.035 }, { p: [0, 1.0, -0.6], r: [0.045, 0.028], c: w }, { p: [0, 0.91, -0.63], r: 0.01, c: w }], 8, b, { along: true }))
    for (const n of ['fl', 'fr', 'bl', 'br'] as const) leg(s, F, n, { top: n[0] === 'f' ? 0.075 : 0.095, knee: 0.034, foot: 0.03, back: 0.07 }, a, lum(b, 0.85), hoof)
    return s.build()
  },

  boar() {
    const s = new Skin()
    const F = FRAMES.boar
    const a = C(0x7a5a47)
    const b = C(0x53392f)
    const pale = C(0x9d7b62)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.3, 0.5, z) * 0.6], (g) => {
      loftZ(g, [[-0.56, 0.6, 0.09, 0.1, b], [-0.52, 0.6, 0.18, 0.2, a], [-0.35, 0.6, 0.235, 0.26, a], [-0.05, 0.62, 0.255, 0.285, a], [0.25, 0.66, 0.255, 0.305, a], [0.42, 0.66, 0.215, 0.27, a], [0.55, 0.63, 0.15, 0.19, a]], 16, a)
      g.blob([0, 0.42, -0.02], [0.19, 0.12, 0.42], pale, { detail: 2 })
      // Bristles along the back.
      tufts(g, 110, (i, r) => {
        const z = 0.52 - (i / 110) * 1.05
        const x = (r() - 0.5) * 0.15
        const y = 0.875 + z * 0.11 - Math.abs(x) * 0.25 - Math.max(0, -z - 0.25) * 0.25
        return { p: [x, y, z], n: [x * 2, 1, 0], l: 0.13 + r() * 0.07, w: 0.021 }
      }, (r) => mix(b, C(0x2e2222), r), 5, [0, 0.35, -1])
      tufts(g, 120, (_i, r) => {
        const t = 0.4 + r() * 1.35
        const k = r() < 0.5 ? 1 : -1
        const z = 0.45 - r() * 0.9
        return { p: [k * Math.sin(t) * 0.25, 0.63 + z * 0.05 + Math.cos(t) * 0.28, z], n: [k * Math.sin(t), Math.cos(t), 0], l: 0.08 + r() * 0.05, w: 0.022 }
      }, (r) => mix(a, r > 0.6 ? pale : b, 0.35), 6)
    })
    s.part(on('head'), (g) => {
      loftZ(g, [[0.44, 0.62, 0.17, 0.2, a], [0.56, 0.6, 0.175, 0.195, a], [0.68, 0.565, 0.135, 0.15, a], [0.8, 0.525, 0.095, 0.105, lum(a, 0.92)], [0.9, 0.505, 0.08, 0.085, lum(a, 0.85)], [0.935, 0.503, 0.083, 0.083, C(0xb98472)], [0.95, 0.503, 0.07, 0.07, C(0xb98472)]], 14, a)
      for (const k of [-1, 1]) {
        g.blob([k * 0.028, 0.507, 0.95], [0.014, 0.019, 0.01], C(0x40272a), { detail: 1 })
        g.loft(curve([[k * 0.07, 0.465, 0.82], [k * 0.125, 0.47, 0.86], [k * 0.145, 0.54, 0.86], [k * 0.13, 0.605, 0.83]], 6).map((p, i) => ({ p, r: 0.022 - i * 0.0032 })), 7, C(0xf6eeda), { along: true })
        g.loft([{ p: [k * 0.12, 0.74, 0.52], r: [0.045, 0.02] }, { p: [k * 0.16, 0.81, 0.5], r: [0.05, 0.018] }, { p: [k * 0.18, 0.885, 0.47], r: [0.008, 0.006] }], 8, b)
      }
      eyes(g, 0.125, 0.645, 0.685, 0.018)
      tufts(g, 40, (i, r) => ({ p: [(r() - 0.5) * 0.18, 0.79 - (i / 40) * 0.06, 0.6 - r() * 0.16], n: [0, 1, 0.2], l: 0.13, w: 0.02 }), (r) => mix(b, C(0x2e2222), r), 8, [0, 0.4, -1])
    })
    s.part(on('tail'), (g) => {
      g.loft(curve([[0, 0.7, -0.55], [0, 0.66, -0.63], [0.02, 0.55, -0.64]], 4).map((p) => ({ p, r: 0.014 })), 6, b, { along: true })
      g.blob([0.02, 0.52, -0.64], [0.025, 0.045, 0.025], C(0x2e2222), { detail: 1 })
    })
    for (const n of ['fl', 'fr', 'bl', 'br'] as const) leg(s, F, n, { top: n[0] === 'f' ? 0.1 : 0.115, knee: 0.052, foot: 0.045, back: 0.03 }, a, b, C(0x2c2322))
    return s.build()
  },

  wolf() {
    const s = new Skin()
    const F = FRAMES.wolf
    const a = C(0x7f8b9c)
    const b = C(0x59636f)
    const w = C(0xe6e9ea)
    s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.3, 0.48, z) * 0.55], (g) => {
      loftZ(g, [[-0.55, 0.68, 0.06, 0.07, a], [-0.5, 0.67, 0.13, 0.145, a], [-0.34, 0.66, 0.16, 0.18, a], [-0.08, 0.66, 0.155, 0.175, a], [0.16, 0.66, 0.18, 0.215, a], [0.34, 0.69, 0.18, 0.225, a], [0.48, 0.74, 0.13, 0.17, a]], 14, a)
      g.blob([0, 0.53, 0.18], [0.125, 0.09, 0.27], w, { detail: 2 })
      tufts(g, 150, (_i, r) => {
        const t = r() * 1.5
        const k = r() < 0.5 ? 1 : -1
        const z = 0.46 - r() * 0.94
        const R = z > 0.1 ? 0.18 : 0.158
        return { p: [k * Math.sin(t) * R, 0.665 + (z > 0.2 ? 0.02 : 0) + Math.cos(t) * R * 1.12, z], n: [k * Math.sin(t), Math.cos(t), 0], l: 0.09 + r() * 0.06, w: 0.024 }
      }, (r) => mix(a, r > 0.55 ? b : C(0xa3adb9), 0.28), 6)
    })
    s.part((_x, y, z) => ['neck', 'head', smoothstep(0.52, 0.62, z) * smoothstep(0.78, 0.88, y) * 0.5], (g) => {
      g.loft([{ p: [0, 0.68, 0.36], r: [0.15, 0.19] }, { p: [0, 0.78, 0.48], r: [0.135, 0.165] }, { p: [0, 0.86, 0.58], r: [0.105, 0.125] }], 12, a, { along: true })
      // Ruff.
      tufts(g, 90, (i, r) => {
        const t = (i / 90) * 6.283
        const q = r()
        const R = 0.155 - q * 0.035
        return { p: [Math.sin(t) * R, 0.73 + q * 0.1 + Math.cos(t) * R * 1.1, 0.44 + q * 0.12 - Math.cos(t) * 0.05], n: [Math.sin(t), Math.cos(t), 0.2], l: 0.13 + r() * 0.05, w: 0.034 }
      }, (r) => mix(a, r > 0.5 ? w : b, 0.26), 7, [0, -0.55, -0.7])
    })
    s.part(on('head'), (g) => {
      loftZ(g, [[0.52, 0.9, 0.08, 0.08, a], [0.58, 0.9, 0.115, 0.115, a], [0.67, 0.89, 0.108, 0.1, a], [0.74, 0.865, 0.07, 0.07, a], [0.84, 0.845, 0.047, 0.045, w], [0.9, 0.842, 0.036, 0.034, w], [0.912, 0.846, 0.02, 0.018, w]], 14, a)
      g.blob([0, 0.868, 0.905], [0.021, 0.017, 0.016], C(0x25202a), { detail: 1 })
      g.loft([{ p: [0, 0.905, 0.74], r: [0.045, 0.02] }, { p: [0, 0.875, 0.86], r: [0.03, 0.014] }], 8, b, { along: true })
      for (const k of [-1, 1]) {
        g.blob([k * 0.075, 0.862, 0.66], [0.05, 0.05, 0.07], w, { detail: 2 })
        g.hull([[k * 0.03, 0.965, 0.6], [k * 0.105, 0.945, 0.59], [k * 0.06, 0.95, 0.63], [k * 0.085, 1.09, 0.575], [k * 0.07, 0.955, 0.565]], b)
        g.leaf([[k * 0.045, 0.975, 0.627], [k * 0.09, 0.968, 0.617], [k * 0.08, 1.06, 0.594]], [0, 0.1, 1], C(0xc9a79c))
        g.blob([k * 0.066, 0.914, 0.722], [0.017, 0.013, 0.014], C(0xf4b93a), { detail: 1 })
        g.blob([k * 0.068, 0.914, 0.732], [0.007, 0.01, 0.008], C(0x1d1618), { detail: 1 })
      }
    })
    s.part(on('tail'), (g) => {
      g.loft([{ p: [0, 0.72, -0.5], r: 0.04 }, { p: [0, 0.66, -0.62], r: 0.068 }, { p: [0, 0.55, -0.74], r: 0.078 }, { p: [0, 0.44, -0.82], r: 0.05, c: b }, { p: [0, 0.38, -0.85], r: 0.01, c: b }], 9, a, { along: true })
      tufts(g, 40, (i, r) => {
        const q = i / 40
        const t = r() * 6.283
        return { p: [Math.sin(t) * 0.06, 0.68 - q * 0.24 + Math.cos(t) * 0.05, -0.56 - q * 0.24], n: [Math.sin(t), Math.cos(t), 0], l: 0.09, w: 0.024 }
      }, (r) => mix(a, b, r), 9, [0, -0.6, -0.7])
    })
    for (const n of ['fl', 'fr', 'bl', 'br'] as const) leg(s, F, n, { top: n[0] === 'f' ? 0.072 : 0.092, knee: 0.036, foot: 0.035, back: 0.07 }, a, w, lum(w, 0.86))
    return s.build()
  },
}

function buildKeeper(): THREE.BufferGeometry {
  const s = new Skin()
  const F = FRAMES.keeper
  const skin = C(0x9aa38c)
  const dark = C(0x6d7666)
  const pale = C(0xcfd0b4)
  const moss = C(0x7fae48)
  const mossL = C(0xa9cf5c)
  const shell = C(0x84705a)
  const shellL = C(0xa9927a)
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(1.15, 1.6, z) * 0.6], (g) => {
    loftZ(g, [[-1.75, 1.12, 0.2, 0.18, skin], [-1.5, 1.12, 0.66, 0.44, skin], [-0.9, 1.1, 0.98, 0.55, skin], [0, 1.1, 1.06, 0.58, skin], [0.9, 1.14, 0.96, 0.56, skin], [1.4, 1.22, 0.62, 0.46, skin], [1.65, 1.3, 0.36, 0.34, skin]], 18, skin)
    g.blob([0, 0.82, 0], [0.92, 0.36, 1.4], pale, { detail: 2 })
    // Shell: plates with moss grown over them.
    g.blob([0, 1.42, -0.12], [1.32, 0.98, 1.62], (x, y, z) => {
      const n = Math.sin(x * 3.1 + z * 1.7) + Math.sin(z * 3.7 - x * 1.3)
      return mix(shell, moss, smoothstep(1.65, 2.05, y + n * 0.14))
    }, { detail: 3, shape: (_x, y) => (y < -0.05 ? 0.94 + y * 0.3 : 1) })
    for (let r = 0; r < 3; r++) {
      const n = [13, 9, 5][r]
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 6.283 + r * 0.3
        const el = [0.14, 0.62, 1.08][r]
        const R = Math.cos(el)
        const q: V3 = [Math.sin(t) * R * 1.34, 1.42 + Math.sin(el) * 1.0, -0.12 + Math.cos(t) * R * 1.64]
        const w = [0.36, 0.38, 0.4][r]
        const rng = mulberry(r * 20 + i)
        const up = r === 0 ? 0 : 1
        const pts: V3[] = []
        for (let k = 0; k < 10; k++) {
          const u = (k / 10) * 6.283
          const cu = Math.cos(u) * w * (0.85 + rng() * 0.25)
          const sv = Math.sin(u) * w * (0.8 + rng() * 0.25)
          // Tangent frame on the dome.
          const tx: V3 = [Math.cos(t), 0, -Math.sin(t)]
          const ty: V3 = [-Math.sin(t) * Math.sin(el), Math.cos(el), -Math.cos(t) * Math.sin(el)]
          const nn: V3 = [Math.sin(t) * R, Math.sin(el), Math.cos(t) * R]
          for (const [o, z] of [[-0.05, 1], [0.05, 0.72]]) pts.push([q[0] + tx[0] * cu * z + ty[0] * sv * z + nn[0] * o, q[1] + ty[1] * sv * z + nn[1] * o, q[2] + tx[2] * cu * z + ty[2] * sv * z + nn[2] * o])
        }
        g.hull(pts, (x, y, z, _nx, ny) => mix(mix(shell, shellL, 0.5 + ny * 0.6), mix(moss, mossL, 0.5 + 0.5 * Math.sin(x * 7 + z * 5)), up * smoothstep(1.75, 2.2, y + Math.sin(x * 4 + z * 3) * 0.16)))
      }
    }
    // Grass and flowers on its back.
    const rng = mulberry(12)
    for (let i = 0; i < 240; i++) {
      const t = rng() * 6.283
      const el = 0.7 + rng() * 0.85
      const R = Math.cos(el)
      const p: V3 = [Math.sin(t) * R * 1.36, 1.42 + Math.sin(el) * 1.02, -0.12 + Math.cos(t) * R * 1.66]
      const a = rng() * 6.283
      const h = 0.1 + rng() * 0.17
      g.leaf([[p[0] - Math.cos(a) * 0.022, p[1], p[2] - Math.sin(a) * 0.022], [p[0] + Math.cos(a) * 0.022, p[1], p[2] + Math.sin(a) * 0.022], [p[0] + (rng() - 0.5) * 0.1, p[1] + h, p[2] + (rng() - 0.5) * 0.1]], [0, 1, 0], mix(moss, mossL, rng()))
      if (i % 9 === 0) {
        const c = [C(0xf3c12f), C(0xffffff), C(0xe8716a), C(0x7d9ff0)][Math.floor(rng() * 4)]
        for (let k = 0; k < 5; k++) {
          const u = (k / 5) * 6.283
          g.leaf([[p[0], p[1] + h, p[2]], [p[0] + Math.cos(u - 0.5) * 0.055, p[1] + h + 0.02, p[2] + Math.sin(u - 0.5) * 0.055], [p[0] + Math.cos(u + 0.5) * 0.055, p[1] + h + 0.02, p[2] + Math.sin(u + 0.5) * 0.055]], [0, 1, 0], c)
        }
      }
    }
    // A small tree that has taken root.
    const bark = C(0x8a6547)
    g.loft(curve([[0.05, 2.25, -0.35], [0.0, 2.65, -0.42], [0.16, 3.0, -0.4], [0.1, 3.35, -0.45]], 7).map((p, i) => ({ p, r: 0.13 - i * 0.011 })), 9, bark, { along: true })
    g.loft([{ p: [0.13, 2.9, -0.4], r: 0.06 }, { p: [0.45, 3.2, -0.25], r: 0.035 }], 7, bark, { along: true })
    g.loft([{ p: [0.03, 2.75, -0.42], r: 0.055 }, { p: [-0.35, 3.05, -0.55], r: 0.03 }], 7, bark, { along: true })
    for (const [x, y, z, r] of [[0.1, 3.6, -0.45, 0.52], [0.52, 3.32, -0.22, 0.38], [-0.4, 3.24, -0.58, 0.4], [0.02, 3.32, -0.88, 0.34], [0.05, 3.28, 0.02, 0.33]]) {
      g.blob([x, y, z], [r, r * 0.78, r], (_x, yy) => mix(C(0x5c9a42), C(0xa9d65e), (yy - y) / r * 0.6 + 0.4), { detail: 2, shape: (a, b, c) => 1 + 0.1 * Math.sin(a * 7 + b * 5) * Math.cos(c * 6) })
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4
        const yy = 1 - (i / 34) * 1.6
        const q = Math.sqrt(1 - yy * yy)
        const p: V3 = [x + Math.cos(a) * q * r, y + yy * r * 0.78, z + Math.sin(a) * q * r]
        g.leaf([[p[0] - 0.09, p[1], p[2]], [p[0], p[1] + 0.05, p[2] - 0.09], [p[0] + 0.09, p[1], p[2]], [p[0], p[1] - 0.03, p[2] + 0.09]], [Math.cos(a) * q * 0.6, yy * 0.6 + 0.5, Math.sin(a) * q * 0.6], mix(C(0x74b34c), C(0xc0e36c), yy * 0.5 + 0.4))
      }
    }
  })
  s.part((_x, _y, z) => ['neck', 'head', smoothstep(2.0, 2.4, z) * 0.7], (g) => {
    g.loft([{ p: [0, 1.28, 1.4], r: [0.42, 0.4] }, { p: [0, 1.38, 1.75], r: [0.33, 0.33] }, { p: [0, 1.52, 2.1], r: [0.29, 0.29] }, { p: [0, 1.6, 2.35], r: [0.3, 0.29] }], 14, skin, { along: true })
    for (let i = 0; i < 4; i++) g.loft([{ p: [0, 1.31 + i * 0.075, 1.5 + i * 0.2], r: [0.41 - i * 0.03, 0.4 - i * 0.025] }, { p: [0, 1.325 + i * 0.075, 1.54 + i * 0.2], r: [0.42 - i * 0.03, 0.41 - i * 0.025] }], 14, dark, { along: true, close: false })
  })
  s.part(on('head'), (g) => {
    loftZ(g, [[2.12, 1.62, 0.16, 0.15], [2.22, 1.64, 0.31, 0.29], [2.45, 1.64, 0.38, 0.34], [2.7, 1.58, 0.345, 0.3], [2.95, 1.5, 0.27, 0.225, mix(skin, pale, 0.5)], [3.12, 1.46, 0.2, 0.16, mix(skin, pale, 0.7)], [3.19, 1.45, 0.09, 0.07, mix(skin, pale, 0.7)]], 18, skin)
    g.loft([{ p: [0, 1.3, 2.4], r: [0.27, 0.06] }, { p: [0, 1.29, 2.75], r: [0.25, 0.07] }, { p: [0, 1.32, 3.05], r: [0.18, 0.06] }, { p: [0, 1.36, 3.14], r: [0.07, 0.03] }], 12, pale, { along: true })
    for (const k of [-1, 1]) {
      g.blob([k * 0.315, 1.7, 2.66], [0.07, 0.085, 0.085], C(0x2c2a2e), { detail: 3 })
      g.blob([k * 0.35, 1.735, 2.7], [0.022, 0.028, 0.026], C(0xffffff), { detail: 1 })
      g.loft(curve([[k * 0.24, 1.86, 2.52], [k * 0.33, 1.84, 2.66], [k * 0.33, 1.77, 2.8]], 6).map((p) => ({ p, r: [0.055, 0.035] as [number, number] })), 8, mix(moss, skin, 0.35), { along: true })
      g.blob([k * 0.085, 1.53, 3.14], [0.02, 0.026, 0.02], dark, { detail: 1 })
      // Short mossy horns.
      g.loft(curve([[k * 0.2, 1.88, 2.36], [k * 0.36, 2.06, 2.22], [k * 0.44, 2.28, 2.22]], 6).map((p, i) => ({ p, r: 0.075 - i * 0.0105 })), 9, C(0xcdbf9d), { along: true })
    }
    const rng = mulberry(20)
    for (let i = 0; i < 60; i++) {
      const x = (rng() - 0.5) * 0.42
      const z = 2.3 + rng() * 0.36
      const h = 0.06 + rng() * 0.09
      g.leaf([[x - 0.02, 1.95 - Math.abs(x) * 0.3, z], [x + 0.02, 1.95 - Math.abs(x) * 0.3, z], [x + (rng() - 0.5) * 0.08, 1.95 + h, z - 0.05]], [0, 1, 0], mix(moss, mossL, rng()))
    }
  })
  s.part(on('tail'), (g) => g.loft([{ p: [0, 1.12, -1.6], r: 0.24 }, { p: [0, 0.98, -1.95], r: 0.17 }, { p: [0, 0.8, -2.25], r: 0.1 }, { p: [0, 0.7, -2.42], r: 0.02 }], 11, skin, { along: true }))
  for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
    const k = n[1] === 'l' ? 1 : -1
    const z = n[0] === 'f' ? F.half : -F.half
    const x = F.wide * k
    s.part((_x, y) => [n, `${n}k` as Bone, smoothstep(F.knee + 0.18, F.knee - 0.18, y)], (g) => {
      g.loft([{ p: [x * 0.7, 1.38, z], r: [0.3, 0.42] }, { p: [x, 1.1, z], r: [0.36, 0.44] }, { p: [x * 1.05, 0.78, z + 0.02], r: [0.31, 0.35] }, { p: [x * 1.05, 0.45, z + 0.02], r: [0.28, 0.31], c: mix(skin, dark, 0.3) }, { p: [x * 1.05, 0.2, z + 0.03], r: [0.31, 0.34], c: dark }, { p: [x * 1.05, 0.04, z + 0.05], r: [0.35, 0.39], c: dark }, { p: [x * 1.05, 0, z + 0.05], r: [0.33, 0.37], c: lum(dark, 0.7) }], 14, skin)
      for (const u of [-0.55, 0, 0.55]) g.blob([x * 1.05 + Math.sin(u) * 0.32, 0.07, z + 0.05 + Math.cos(u) * 0.35], [0.085, 0.075, 0.085], pale, { detail: 1 })
      g.loft([{ p: [x * 1.05, 0.86, z + 0.02], r: [0.335, 0.375] }, { p: [x * 1.05, 0.78, z + 0.02], r: [0.35, 0.385] }, { p: [x * 1.05, 0.7, z + 0.02], r: [0.315, 0.35] }], 14, mix(moss, skin, 0.25), { close: false })
    })
  }
  return s.build()
}

type Angles = Record<Bone, V3>
class Body {
  readonly group = new THREE.Group()
  readonly bones: THREE.Bone[] = []
  readonly by = {} as Record<Bone, THREE.Bone>
  readonly mesh: THREE.SkinnedMesh
  readonly mat: THREE.MeshLambertMaterial
  readonly now: Angles
  readonly base: V3
  y = 0
  constructor(kind: Species | 'keeper', geo: THREE.BufferGeometry, mat: THREE.MeshLambertMaterial) {
    const F = FRAMES[kind]
    this.mat = mat
    const at: Record<Bone, V3> = {
      body: [0, F.h, 0], neck: F.neck, head: F.head, tail: F.tail,
      fl: [F.wide, F.h, F.half], flk: [F.wide, F.knee, F.half], fr: [-F.wide, F.h, F.half], frk: [-F.wide, F.knee, F.half],
      bl: [F.wide, F.h, -F.half], blk: [F.wide, F.knee, -F.half], br: [-F.wide, F.h, -F.half], brk: [-F.wide, F.knee, -F.half],
    }
    const up: Partial<Record<Bone, Bone>> = { neck: 'body', head: 'neck', tail: 'body', fl: 'body', flk: 'fl', fr: 'body', frk: 'fr', bl: 'body', blk: 'bl', br: 'body', brk: 'br' }
    for (const n of NAMES) {
      const b = new THREE.Bone()
      this.by[n] = b
      this.bones.push(b)
    }
    for (const n of NAMES) {
      const p = up[n]
      if (p) {
        this.by[p].add(this.by[n])
        this.by[n].position.set(at[n][0] - at[p][0], at[n][1] - at[p][1], at[n][2] - at[p][2])
      } else {
        this.group.add(this.by[n])
        this.by[n].position.set(...at[n])
      }
    }
    this.base = at.body
    this.mesh = new THREE.SkinnedMesh(geo, mat)
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.group.add(this.mesh)
    this.group.updateMatrixWorld(true)
    this.mesh.bind(new THREE.Skeleton(this.bones))
    this.now = Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles
  }
  set(a: Angles, y: number, k: number) {
    for (const n of NAMES) {
      const q = this.now[n]
      for (let i = 0; i < 3; i++) q[i] = lerp(q[i], a[n][i], k)
      this.by[n].rotation.set(q[0], q[1], q[2], 'YXZ')
    }
    this.y = lerp(this.y, y, k)
    this.by.body.position.y = this.base[1] + this.y
  }
}
const zero = (): Angles => Object.fromEntries(NAMES.map((n) => [n, [0, 0, 0]])) as unknown as Angles

class Beast {
  readonly body: Body
  readonly sp: Species
  private phase = Math.random() * 6
  private clock = Math.random() * 20
  private dir: number
  x: number
  z: number
  private y: number
  private scale = 1
  /** Falling over after the last blow. */
  gone = 0
  steps = 0
  constructor(a: Animal, y: number, geo: THREE.BufferGeometry) {
    this.sp = a.sp
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.6, key: 'person' })
    const k = 0.92 + a.tint * 0.16
    mat.color.setRGB(k * (1 + (a.tint - 0.5) * 0.1), k, k * (1 - (a.tint - 0.5) * 0.12))
    this.body = new Body(a.sp, geo, mat)
    this.dir = a.dir
    this.x = a.x
    this.z = a.z
    this.y = y
  }
  get group() {
    return this.body.group
  }
  dispose() {
    this.body.mat.dispose()
    this.body.mesh.skeleton.dispose()
  }
  update(dt: number, a: Animal | null, y: number, hover: boolean) {
    this.clock += dt
    const g = this.group
    if (!a) {
      // It lies down on its side and fades into the ground.
      this.gone += dt
      const f = smoothstep(0, 0.45, this.gone)
      g.rotation.set(0, this.dir, f * 1.45, 'YXZ')
      g.position.y = this.y + FRAMES[this.sp].wide * f * 0.8 - smoothstep(1.4, 2.4, this.gone) * 0.9
      this.body.mat.emissiveIntensity = Math.max(0, 0.6 - this.gone * 2)
      return this.gone < 2.4
    }
    const far = Math.hypot(a.x - this.x, a.z - this.z) > 4
    const f = far ? 1 : 1 - Math.exp(-dt * 18)
    this.x = lerp(this.x, a.x, f)
    this.z = lerp(this.z, a.z, f)
    this.y = lerp(this.y, y, far ? 1 : 1 - Math.exp(-dt * 14))
    const spin = turn(this.dir, a.dir)
    this.dir += spin * (1 - Math.exp(-dt * 10))
    this.scale = lerp(0.48, 1, a.age) * (0.95 + a.tint * 0.1)
    const p = zero()
    const F = FRAMES[a.sp]
    let up = 0
    const breath = Math.sin(this.clock * 2.1)
    p.neck[0] += breath * 0.02
    p.tail[1] = Math.sin(this.clock * 3.1) * 0.18
    p.head[1] = Math.sin(this.clock * 0.7) * 0.3 * (Math.sin(this.clock * 0.31) > 0.3 ? 1 : 0)
    const size = F.h * 2 * this.scale
    if (a.sp === 'rabbit') {
      if (a.speed > 0.3) {
        const was = this.phase
        this.phase += (dt * a.speed) / (0.55 + a.speed * 0.1)
        if (Math.floor(was) !== Math.floor(this.phase)) this.steps++
        const h = this.phase % 1
        const air = Math.sin(h * Math.PI)
        up = air * (0.1 + a.speed * 0.028)
        const s = Math.sin(h * Math.PI * 2)
        p.body[0] = -s * 0.32
        for (const n of ['fl', 'fr'] as const) p[n] = [-0.9 * air + 0.4 * (1 - air), 0, 0]
        for (const n of ['bl', 'br'] as const) p[n] = [1.1 * air - 0.2 * (1 - air), 0, 0]
        p.head[0] = s * 0.2
      } else if (a.st === 'graze') {
        p.neck[0] = 0.55
        p.head[0] = 0.3 + Math.sin(this.clock * 14) * 0.04
      } else if (Math.sin(this.clock * 0.43 + a.tint * 9) > 0.45) {
        // Sits up and looks round.
        p.body[0] = -0.6
        up = 0.03
        p.head[0] = 0.45
        p.fl = [0.5, 0, 0]
        p.fr = [0.5, 0, 0]
      } else p.head[0] = Math.sin(this.clock * 11) * 0.02
    } else {
      const top = a.sp === 'deer' ? 7 : a.sp === 'wolf' ? 6.6 : 5.6
      const run = smoothstep(2.4, top * 0.8, a.speed)
      if (a.speed > 0.15) {
        const was = this.phase
        this.phase += (dt * a.speed * Math.PI * 2) / (size * lerp(0.95, 2.1, run))
        if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++
        const step = (n: 'fl' | 'fr' | 'bl' | 'br', walkOff: number, runOff: number) => {
          const ph = this.phase + lerp(walkOff, runOff, run)
          const amp = lerp(0.42, 0.85, run)
          const s = Math.sin(ph)
          p[n] = [-s * amp, 0, 0]
          const lift = Math.max(0, Math.cos(ph))
          p[`${n}k`] = [(n[0] === 'f' ? 1 : -0.55) * lift * lerp(0.7, 1.25, run) + (n[0] === 'b' ? lift * 0.3 : 0), 0, 0]
        }
        step('fl', 0, 0)
        step('fr', Math.PI, 0.55)
        step('bl', Math.PI * 1.5, Math.PI * 0.9)
        step('br', Math.PI * 0.5, Math.PI * 1.08)
        const s = Math.sin(this.phase + 0.4)
        up = lerp(Math.abs(Math.sin(this.phase * 2)) * 0.015, Math.max(0, s) * 0.16, run) * F.h
        p.body[0] = -s * 0.13 * run
        p.neck[0] += lerp(Math.sin(this.phase * 2) * 0.05, 0.22 + s * 0.12, run)
        p.head[0] += -0.18 * run
        p.tail[0] = a.sp === 'deer' ? -1.3 * run : 0.55 * run
      }
      if (a.st === 'graze' || a.st === 'eat') {
        const chew = Math.sin(this.clock * 7) * 0.05
        p.neck[0] = a.sp === 'deer' ? 1.55 : a.sp === 'boar' ? 0.5 : 0.95
        p.head[0] = (a.sp === 'deer' ? 0.1 : a.sp === 'boar' ? 0.35 : 0.2) + chew
        p.head[1] = Math.sin(this.clock * 1.3) * 0.2
        if (a.sp === 'deer') {
          p.fl = [-0.28, 0, 0.1]
          p.fr = [-0.1, 0, -0.1]
        }
      }
      if (a.st === 'windup') {
        const q = Math.sin(this.clock * 30) * 0.02
        up = -0.17 * F.h
        for (const n of ['fl', 'fr'] as const) {
          p[n] = [-0.55, 0, 0]
          p[`${n}k`] = [0.85, 0, 0]
        }
        for (const n of ['bl', 'br'] as const) {
          p[n] = [0.32, 0, 0]
          p[`${n}k`] = [-0.5, 0, 0]
        }
        p.body[0] = 0.12 + q
        p.neck[0] = a.sp === 'boar' ? 0.35 : 0.1
        p.head[0] = a.sp === 'boar' ? 0.25 : -0.12
        p.tail[0] = 0.4
        if (a.sp === 'boar') p.fr = [-0.3 - Math.abs(Math.sin(this.clock * 9)) * 0.6, 0, 0]
      }
      if (a.st === 'lunge' && a.sp === 'wolf') {
        up = 0.34 * F.h
        p.body[0] = -0.2
        for (const n of ['fl', 'fr'] as const) p[n] = [-1.25, 0, 0]
        for (const n of ['bl', 'br'] as const) p[n] = [0.95, 0, 0]
        p.neck[0] = -0.1
        p.head[0] = -0.2
      }
      if (a.st === 'recover') {
        p.neck[0] = 0.45
        p.head[0] = 0.15 + Math.sin(this.clock * 8) * 0.06
        up = Math.sin(this.clock * 8) * 0.012
      }
      if (a.st === 'rest') {
        up = -(F.h - F.wide * 1.15) * 0.82
        for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
          p[n] = [n[0] === 'f' ? -1.25 : -1.1, 0, 0]
          p[`${n}k`] = [n[0] === 'f' ? 2.3 : 1.9, 0, 0]
        }
        p.neck[0] = 0.35
        p.head[0] = 0.12
      }
    }
    if (a.hurt > 0) {
      p.body[2] = a.hurt * 0.12
      p.neck[0] -= a.hurt * 0.4
    }
    p.body[2] += clamp(-spin * 0.25, -0.2, 0.2)
    const quick = a.st === 'lunge' || a.st === 'windup' ? 26 : 18
    this.body.set(p, up / this.scale, 1 - Math.exp(-dt * quick))
    g.position.set(this.x, this.y, this.z)
    g.rotation.set(0, this.dir, 0)
    g.scale.setScalar(this.scale)
    const m = this.body.mat
    if (a.hurt > 0.02) {
      m.emissive.setRGB(1, 0.35, 0.28)
      m.emissiveIntensity = a.hurt * 0.75
    } else {
      m.emissive.setRGB(1, 0.86, 0.6)
      m.emissiveIntensity = hover ? 0.16 : 0
    }
    return true
  }
}

/** The gentle giant. */
class KeeperView {
  readonly body: Body
  private readonly lights: THREE.Points
  private clock = 0
  constructor() {
    const mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.55, hole: true, key: 'keeper' })
    this.body = new Body('keeper', buildKeeper(), mat)
    // Mushrooms and flowers on its back glow at night.
    const rng = mulberry(4)
    const pos: number[] = []
    const col: number[] = []
    for (let i = 0; i < 46; i++) {
      const t = rng() * 6.283
      const el = 0.35 + rng() * 1.0
      pos.push(Math.sin(t) * Math.cos(el) * 1.45, 1.42 + Math.sin(el) * 1.12 - FRAMES.keeper.h, -0.12 + Math.cos(t) * Math.cos(el) * 1.75)
      const c = [C(0x8ff5e0), C(0xfff0a0), C(0xa8d8ff)][Math.floor(rng() * 3)]
      col.push(c.r, c.g, c.b)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    this.lights = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), size: 0.85, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }))
    this.body.by.body.add(this.lights)
  }
  get group() {
    return this.body.group
  }
  update(dt: number, k: Keeper, y: number, dark: number, hover: boolean) {
    this.clock += dt
    const p = zero()
    const ph = k.stride * Math.PI
    const go = clamp(k.speed / 0.8)
    const leg = (n: 'fl' | 'fr' | 'bl' | 'br', off: number) => {
      const f = ph + off
      p[n] = [-Math.sin(f) * 0.3 * go, 0, 0]
      p[`${n}k`] = [Math.max(0, Math.cos(f)) * (n[0] === 'f' ? 0.55 : 0.4) * go, 0, 0]
    }
    leg('fl', 0)
    leg('br', Math.PI * 0.45)
    leg('fr', Math.PI)
    leg('bl', Math.PI * 1.45)
    let up = Math.abs(Math.sin(ph)) * 0.05 * go
    const slow = Math.sin(this.clock * 0.9)
    p.body[2] = Math.sin(ph) * 0.028 * go
    p.neck = [slow * 0.04 + Math.sin(ph * 2) * 0.03 * go, k.look * 0.55, 0]
    p.head = [slow * 0.03, k.look * 0.5, 0]
    p.tail[1] = Math.sin(this.clock * 0.8) * 0.25
    if (k.st === 'rest' && !k.look) p.neck[0] = 0.32
    if (k.st === 'sleep') {
      up = -0.72 + slow * 0.02
      for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
        p[n] = [n[0] === 'f' ? -1.1 : 1.0, 0, n[1] === 'l' ? 0.35 : -0.35]
        p[`${n}k`] = [n[0] === 'f' ? 1.4 : -1.3, 0, 0]
      }
      p.neck[0] = 0.38
      p.head[0] = -0.1
    }
    this.body.set(p, up, 1 - Math.exp(-dt * 5))
    this.group.position.set(k.x, y, k.z)
    this.group.rotation.y = k.dir
    ;(this.lights.material as THREE.PointsMaterial).opacity = dark * (0.75 + slow * 0.2)
    this.body.mat.emissive.setRGB(1, 0.9, 0.6)
    this.body.mat.emissiveIntensity = hover ? 0.12 : 0
  }
}

export class BeastView {
  readonly group = new THREE.Group()
  private readonly geos = new Map<Species, THREE.BufferGeometry>()
  private readonly live = new Map<number, Beast>()
  private falling: Beast[] = []
  readonly keeper = new KeeperView()
  private readonly world: World
  hover = -1
  hoverKeeper = false

  constructor(world: World) {
    this.world = world
    this.group.add(this.keeper.group)
  }
  *build(): Generator<number> {
    let i = 0
    for (const sp of ['rabbit', 'deer', 'boar', 'wolf'] as Species[]) {
      this.geos.set(sp, BUILD[sp]())
      yield ++i / 4
    }
  }
  at(id: number): Beast | undefined {
    return this.live.get(id)
  }
  /** Lets a creature fall where it stood. */
  drop(id: number) {
    const b = this.live.get(id)
    if (!b) return
    this.live.delete(id)
    this.falling.push(b)
  }
  update(dt: number, focus: THREE.Vector3, radius: number, dark: number) {
    const w = this.world
    const seen = new Set<number>()
    for (const a of w.animals) {
      if (Math.hypot(a.x - focus.x, a.z - focus.z) > radius) continue
      seen.add(a.id)
      let b = this.live.get(a.id)
      const y = w.groundY(a.x, a.z)
      if (!b) {
        b = new Beast(a, y, this.geos.get(a.sp)!)
        this.live.set(a.id, b)
        this.group.add(b.group)
      }
      b.update(dt, a, y, a.id === this.hover)
    }
    for (const [id, b] of this.live) if (!seen.has(id)) {
      this.live.delete(id)
      this.group.remove(b.group)
      b.dispose()
    }
    this.falling = this.falling.filter((b) => {
      if (b.update(dt, null, 0, false)) return true
      this.group.remove(b.group)
      b.dispose()
      return false
    })
    const k = w.keeper
    const near = Math.hypot(k.x - focus.x, k.z - focus.z) < radius + 4
    this.keeper.group.visible = near
    if (near) this.keeper.update(dt, k, w.groundY(k.x, k.z), dark, this.hoverKeeper)
  }
}
