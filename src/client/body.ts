// People. One body, dressed in whatever they made for themselves.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep, type Rng } from '../sim/rng.ts'
import type { GearSlot, ItemId, Stack } from '../sim/data.ts'
import { item } from '../sim/data.ts'
import type { Look } from '../sim/world.ts'
import { C, Geo, curve, ico, lum, mix, type Ring, type V3 } from './geo.ts'

export const SKINS = [0xf6d3b8, 0xe9b793, 0xcf9468, 0xa96d47, 0x7d4c34, 0x573526]
export const HAIRS = [0x2b2422, 0x5a3a26, 0x9a5f34, 0xd7a657, 0xb8452f, 0x8b8f98, 0xf0ece2, 0x3e6f7a]
export const HAIR_STYLES = ['짧은 머리', '묶은 머리', '긴 머리', '곱슬머리', '민머리']
export const BUILDS = ['날렵한 몸', '다부진 몸']

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const
export type BoneName = (typeof BONES)[number]
const I = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>
const PARENT: Record<BoneName, BoneName | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR',
}
const HEAD_Y = 1.655

/** Joint positions for a build between slim (0) and broad (1). */
export function joints(b: number): Record<BoneName, V3> {
  const sh = lerp(0.182, 0.214, b)
  const hp = lerp(0.092, 0.098, b)
  return {
    hips: [0, 0.9, 0], spine: [0, 1.02, 0], chest: [0, 1.17, 0], neck: [0, 1.44, 0], head: [0, 1.51, 0],
    armL: [sh, 1.335, 0], foreL: [sh, 1.08, 0], handL: [sh, 0.845, 0], armR: [-sh, 1.335, 0], foreR: [-sh, 1.08, 0], handR: [-sh, 0.845, 0],
    legL: [hp, 0.88, 0], shinL: [hp, 0.49, 0], footL: [hp, 0.1, 0], legR: [-hp, 0.88, 0], shinR: [-hp, 0.49, 0], footR: [-hp, 0.1, 0],
  }
}

type Weigh = (x: number, y: number, z: number) => [number, number, number]
/** Weights along a limb: which two bones share a height, and how. */
function chain(list: BoneName[], at: number[], soft = 0.055): Weigh {
  return (_x, y) => {
    for (let i = 0; i < at.length; i++) {
      if (y > at[i] + soft) return [I[list[i]], I[list[i]], 0]
      if (y > at[i] - soft) return [I[list[i]], I[list[i + 1]], smoothstep(at[i] + soft, at[i] - soft, y)]
    }
    const k = I[list[list.length - 1]]
    return [k, k, 0]
  }
}
const only = (b: BoneName): Weigh => () => [I[b], I[b], 0]

class Figure {
  readonly g = new Geo()
  readonly si: number[] = []
  readonly sw: number[] = []
  part(w: Weigh, f: (g: Geo) => void) {
    const from = this.g.pos.length / 3
    f(this.g)
    for (let i = from; i < this.g.pos.length / 3; i++) {
      const [a, b, k] = w(this.g.pos[i * 3], this.g.pos[i * 3 + 1], this.g.pos[i * 3 + 2])
      this.si.push(a, b, 0, 0)
      this.sw.push(1 - k, k, 0, 0)
    }
  }
  build() {
    const g = this.g.build()
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    return g
  }
}

const span = (r: Rng, a: number, b: number) => a + (b - a) * r()

export interface Wear {
  id: ItemId
  main: THREE.Color
  trim: THREE.Color
  fur: boolean
}
export function wearOf(s: Stack | null): Wear | null {
  if (!s) return null
  const hide = s.make ? item(s.make.parts[0]) : item(s.id)
  const base = C(s.id === 'hat' ? 0xe6cc7e : hide.color)
  return { id: s.id, main: s.make?.dye !== undefined ? C(s.make.dye) : base, trim: s.make?.dye !== undefined ? base : lum(base, 0.62), fur: !!s.make && ['hideWolf', 'hideRabbit', 'hideBoar'].includes(s.make.parts[0]) }
}

export interface Outfit {
  look: Look
  body: Wear | null
  head: Wear | null
  back: Wear | null
  pack: Wear | null
}

// Outline of the body: height, half width, half depth. Slim and broad.
const TORSO: [number, number, number, number, number][] = [
  [0.81, 0.09, 0.08, 0.1, 0.085], [0.86, 0.152, 0.112, 0.152, 0.115], [0.93, 0.158, 0.116, 0.155, 0.12], [1.02, 0.132, 0.099, 0.15, 0.115],
  [1.11, 0.14, 0.103, 0.17, 0.122], [1.21, 0.164, 0.118, 0.202, 0.137], [1.29, 0.176, 0.114, 0.215, 0.132], [1.345, 0.17, 0.098, 0.207, 0.113], [1.385, 0.13, 0.083, 0.163, 0.096], [1.415, 0.086, 0.07, 0.106, 0.082], [1.45, 0.058, 0.06, 0.071, 0.071], [1.55, 0.054, 0.057, 0.066, 0.068],
]
const ARM: [number, number, number][] = [[1.386, 0.012, 0.016], [1.378, 0.034, 0.045], [1.352, 0.053, 0.071], [1.31, 0.06, 0.082], [1.25, 0.056, 0.08], [1.17, 0.049, 0.069], [1.105, 0.044, 0.058], [1.07, 0.045, 0.058], [1.0, 0.046, 0.065], [0.92, 0.037, 0.05], [0.865, 0.032, 0.041]]
const LEG: [number, number, number][] = [[0.92, 0.075, 0.08], [0.85, 0.09, 0.096], [0.74, 0.086, 0.094], [0.62, 0.071, 0.08], [0.52, 0.058, 0.066], [0.47, 0.058, 0.066], [0.39, 0.061, 0.071], [0.29, 0.054, 0.062], [0.18, 0.041, 0.048], [0.09, 0.04, 0.046]]

function between(t: [number, number, number][] | [number, number, number, number, number][], y0: number, y1: number, b: number, grow: number, c?: (y: number) => THREE.Color): { y: number; rx: number; rz: number; c?: THREE.Color }[] {
  const at = (y: number) => {
    let i = 0
    const down = t[0][0] > t[1][0]
    while (i < t.length - 2 && (down ? t[i + 1][0] > y : t[i + 1][0] < y)) i++
    const [p, q] = [t[i], t[i + 1]]
    const k = clamp((y - p[0]) / (q[0] - p[0]))
    if (p.length === 5) {
      const Q = q as [number, number, number, number, number]
      return [lerp(lerp(p[1], Q[1], k), lerp(p[3], Q[3], k), b), lerp(lerp(p[2], Q[2], k), lerp(p[4], Q[4], k), b)]
    }
    const r = lerp(lerp(p[1], q[1], k), lerp(p[2], q[2], k), b)
    return [r, r]
  }
  const ys = [y0, ...t.map((r) => r[0]).filter((y) => y > Math.min(y0, y1) + 0.012 && y < Math.max(y0, y1) - 0.012), y1].sort((a, z) => z - a)
  return ys.map((y) => {
    const [rx, rz] = at(y)
    return { y, rx: rx + grow, rz: rz + grow, c: c?.(y) }
  })
}
const rings = (list: { y: number; rx: number; rz: number; c?: THREE.Color }[], x = 0): Ring[] => list.map((r) => ({ p: [x, r.y, 0], r: [r.rx, r.rz], c: r.c }))

export function buildBody(o: Outfit): THREE.BufferGeometry {
  const f = new Figure()
  const b = o.look.build
  const J = joints(b)
  const skin = C(SKINS[o.look.skin % SKINS.length])
  const warm = mix(skin, C(0xc4604a), 0.22)
  const deep = mix(skin, C(0x7a3a34), 0.3)
  const torsoW = chain(['neck', 'chest', 'spine', 'hips'], [1.435, 1.16, 0.985], 0.06)
  const armW = (s: 'L' | 'R') => chain([`arm${s}`, `fore${s}`, `hand${s}`], [1.085, 0.855], 0.05)
  const legW = (s: 'L' | 'R') => chain(['hips', `leg${s}`, `shin${s}`, `foot${s}`], [0.9, 0.495, 0.115], 0.055)

  // Skin ----------------------------------------------------------------
  f.part(torsoW, (g) => {
    g.loft(rings(between(TORSO, 0.81, 1.56, b, 0, (y) => (y > 1.47 ? mix(skin, deep, 0.35) : skin))), 16, skin)
  })
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1
    const ax = J.armL[0] * k
    f.part(armW(s), (g) => {
      g.loft(rings(between(ARM, 1.386, 0.865, b, 0), ax), 12, skin)
      // Hand: palm, curled fingers, thumb.
      const m = 1.12 + b * 0.14
      g.blob([ax, 0.812, 0.006], [0.031 * m, 0.05 * m, 0.043 * m], skin, { detail: 2 })
      for (let i = 0; i < 4; i++) {
        const z = 0.036 - i * 0.0205
        g.loft([{ p: [ax, 0.785, z * m], r: 0.0135 * m }, { p: [ax - k * 0.004, 0.745, z * m], r: 0.0135 * m }, { p: [ax - k * 0.02, 0.715, z * m], r: 0.012 * m, c: warm }, { p: [ax - k * 0.034, 0.712, z * m], r: 0.007 * m, c: warm }], 6, skin, { along: true })
      }
      g.loft([{ p: [ax - k * 0.006, 0.83, 0.034 * m], r: 0.016 * m }, { p: [ax - k * 0.014, 0.795, 0.062 * m], r: 0.015 * m }, { p: [ax - k * 0.02, 0.765, 0.068 * m], r: 0.009 * m, c: warm }], 6, skin, { along: true })
    })
    const lx = J.legL[0] * k
    f.part(legW(s), (g) => {
      g.loft(rings(between(LEG, 0.92, 0.09, b, 0), lx), 10, skin)
      const boots = o.body?.id === 'leather'
      if (!boots) {
        g.loft([{ p: [lx, 0.075, -0.075], r: [0.03, 0.03] }, { p: [lx, 0.058, -0.055], r: [0.04, 0.048] }, { p: [lx, 0.062, 0.01], r: [0.044, 0.052] }, { p: [lx, 0.042, 0.075], r: [0.05, 0.036] }, { p: [lx, 0.028, 0.125], r: [0.05, 0.024], c: warm }], 10, skin, { along: true })
        for (let i = 0; i < 5; i++) {
          const t = i / 4
          const x = lx + k * lerp(-0.034, 0.04, t)
          const r = i === 0 ? 0.02 : 0.0135 - i * 0.0008
          g.blob([x, r * 0.95 + 0.004, 0.142 - t * t * 0.032 + (i === 0 ? 0.006 : 0)], [r, r * 0.95, r * 1.35], warm, { detail: 1 })
        }
      }
    })
  }
  head(f, skin, warm, deep, b)
  if (o.look.hair !== 4) hair(f, o.look, o.head)

  // Clothes ---------------------------------------------------------------
  const linen = C(0xe6dcc4)
  const w = o.body
  if (!w || w.id === 'grass') {
    // What one wakes up in: strips of sailcloth.
    const rag = mulberry(5)
    f.part(torsoW, (g) => {
      g.loft(rings(between(TORSO, 1.13, 1.3, b, 0.01, (y) => lum(linen, y > 1.27 || y < 1.15 ? 0.82 : 0.98))), 16, linen)
      g.loft([{ p: [0.05, 1.3, 0.1], r: 0.02 }, { p: [0.105, 1.375, 0.04], r: 0.018 }, { p: [0.09, 1.375, -0.05], r: 0.018 }, { p: [0.03, 1.29, -0.105], r: 0.02 }], 6, linen, { along: true })
      for (const y of [1.18, 1.235]) g.loft(rings([{ y: y - 0.006, rx: lerp(0.172, 0.206, b), rz: lerp(0.126, 0.145, b), c: lum(linen, 0.8) }, { y: y + 0.006, rx: lerp(0.176, 0.212, b), rz: lerp(0.129, 0.148, b), c: lum(linen, 0.8) }]), 16, linen, { close: false })
    })
    if (!w) {
      f.part((x, y) => [I.hips, x > 0 ? I.legL : I.legR, 0.7 * smoothstep(0.93, 0.76, y)], (g) => {
        const R = (y: number, k: number, d: number, c: THREE.Color): Ring => ({ p: [0, y, 0], r: [k, d], c })
        const wide = lerp(0, 0.008, b)
        g.loft([R(0.99, 0.15 + wide, 0.115, lum(linen, 0.86)), R(0.95, 0.17 + wide, 0.13, linen), R(0.86, 0.186 + wide, 0.143, linen), R(0.77, 0.196 + wide, 0.15, lum(linen, 0.94)), R(0.735, 0.198 + wide, 0.152, lum(linen, 0.84))], 20, linen, { close: false })
        // Torn hem, and a loose end at the side.
        for (let i = 0; i < 22; i++) {
          const q = (i / 22) * 6.283
          const at = (t: number, y: number, k = 1): V3 => [Math.sin(q + t) * (0.198 + wide) * k, y, Math.cos(q + t) * 0.152 * k]
          g.leaf([at(-0.15, 0.737), at(0.15, 0.737), at(0.02, 0.737 - span(rag, 0.02, 0.075), 1.02)], [Math.sin(q), 0.2, Math.cos(q)], lum(linen, 0.82))
        }
        for (const [t, L] of [[1.15, 0.2], [1.42, 0.15]]) g.leaf([[Math.sin(t - 0.1) * 0.176, 0.955, Math.cos(t - 0.1) * 0.137], [Math.sin(t + 0.12) * 0.176, 0.955, Math.cos(t + 0.12) * 0.137], [Math.sin(t + 0.1) * 0.224, 0.955 - L, Math.cos(t + 0.1) * 0.172], [Math.sin(t - 0.08) * 0.224, 0.955 - L, Math.cos(t - 0.08) * 0.172]], [Math.sin(t), 0.2, Math.cos(t)], lum(linen, 1.04))
        const cord = C(0xa98a5c)
        for (let i = 0; i < 3; i++) g.loft(rings([{ y: 0.952 + i * 0.013, rx: 0.171 + wide - i * 0.004, rz: 0.131, c: lum(cord, 0.85) }, { y: 0.9585 + i * 0.013, rx: 0.177 + wide - i * 0.004, rz: 0.136, c: cord }, { y: 0.965 + i * 0.013, rx: 0.171 + wide - i * 0.004, rz: 0.131, c: lum(cord, 0.85) }]), 18, cord, { close: false })
      })
    }
    for (const s of ['L', 'R'] as const) {
      const lx = J.legL[0] * (s === 'L' ? 1 : -1)
      f.part(legW(s), (g) => g.loft(rings(between(LEG, 0.92, 0.77, b, 0.008, () => lum(linen, 0.72)), lx), 10, linen))
    }
    f.part(chain(['spine', 'hips'], [0.985], 0.05), (g) => g.loft(rings(between(TORSO, 0.82, 0.96, b, 0.008, () => lum(linen, 0.72))), 16, linen))
  }
  if (w?.id === 'grass') {
    const rng = mulberry(12)
    const lo = lum(w.main, 0.66)
    f.part((x) => [I.hips, x > 0 ? I.legL : I.legR, 0.45], (g) => {
      for (const [n, y0, len, r, tone] of [[26, 0.965, 0.36, 0.155, 0.8], [24, 0.99, 0.27, 0.172, 1]] as const) for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + rng() * 0.12
        const L = len * span(rng, 0.85, 1.15)
        const q = (d: number, t: number, y: number): V3 => [Math.sin(a + t) * d * 1.06, y, Math.cos(a + t) * d * 0.82]
        const c = lum(mix(w.main, C(0xf0e7a0), rng() * 0.3), tone * span(rng, 0.88, 1.08))
        const n1: V3 = [Math.sin(a), 0.35, Math.cos(a)]
        g.leaf([q(r, -0.1, y0), q(r, 0.1, y0), q(r + 0.055, 0.12, y0 - L * 0.55), q(r + 0.055, -0.12, y0 - L * 0.55)], n1, lum(c, 0.86))
        g.leaf([q(r + 0.055, -0.12, y0 - L * 0.55), q(r + 0.055, 0.12, y0 - L * 0.55), q(r + 0.075, 0.02, y0 - L)], n1, c)
      }
      g.loft(rings([{ y: 1.0, rx: 0.172, rz: 0.135, c: lo }, { y: 0.965, rx: 0.176, rz: 0.139, c: lo }]), 16, lo)
    })
    f.part((x, y) => (Math.abs(x) > 0.17 ? [I.chest, x > 0 ? I.armL : I.armR, 0.55] : torsoW(x, y, 0)), (g) => {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * 6.283
        const L = span(rng, 0.2, 0.29)
        const rx = lerp(0.1, 0.12, b)
        const q = (d: number, t: number, y: number): V3 => [Math.sin(a + t) * (rx + d * 1.25), y, Math.cos(a + t) * (0.085 + d * 0.62)]
        const c = lum(mix(w.main, C(0xd8e08a), rng() * 0.35), span(rng, 0.86, 1.08))
        const n1: V3 = [Math.sin(a) * 0.8, 0.7, Math.cos(a) * 0.8]
        g.leaf([q(0, -0.12, 1.43), q(0, 0.12, 1.43), q(0.105, 0.11, 1.36), q(0.105, -0.11, 1.36)], n1, lum(c, 0.86))
        g.leaf([q(0.105, -0.11, 1.36), q(0.105, 0.11, 1.36), q(0.125, 0.01, 1.4 - L)], n1, c)
      }
    })
  }
  if (w?.id === 'leather') {
    const cloth = C(0x6d5f52)
    const boot = lum(mix(w.trim, C(0x4a3628), 0.5), 0.9)
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1
      const lx = J.legL[0] * k
      f.part(legW(s), (g) => {
        g.loft(rings(between(LEG, 0.92, 0.36, b, 0.014, (y) => lum(cloth, y > 0.6 ? 0.92 : 1)), lx), 12, cloth)
        g.loft(rings([...between(LEG, 0.4, 0.12, b, 0.022), ].map((r, i) => ({ ...r, c: i === 0 ? lum(boot, 1.35) : lum(boot, 0.95) })), lx), 12, boot)
        g.loft(rings([{ y: 0.405, rx: 0.092, rz: 0.092, c: lum(boot, 1.5) }, { y: 0.36, rx: 0.095, rz: 0.095, c: lum(boot, 1.4) }], lx), 12, boot)
        g.blob([lx, 0.068, 0.034], [0.062, 0.062, 0.15], (_x, y) => lum(boot, 0.82 + y * 2.4), { detail: 3, shape: (_x, y, z) => (y < -0.35 ? 0.94 : 1) * (z > 0 ? 1 - 0.1 * y * z : 1) })
        g.blob([lx, 0.1, -0.03], [0.058, 0.075, 0.078], boot, { detail: 2 })
        const sole = (y: number, q: number): Ring => ({ p: [lx, y, 0.034], r: [0.066 * q, 0.154 * q], c: lum(boot, 0.52) })
        g.loft([sole(0, 0.97), sole(0.008, 1), sole(0.026, 1), sole(0.03, 0.96)], 18, boot)
      })
      const ax = J.armL[0] * k
      f.part(armW(s), (g) => {
        g.loft(rings([{ y: 1.404, rx: 0.02, rz: 0.02, c: w.main }, ...between(ARM, 1.38, 1.115, b, 0.019, (y) => lum(w.main, y < 1.16 ? 0.78 : 0.97))], ax), 14, w.main)
        g.loft(rings([{ y: 0.985, rx: 0.06 + b * 0.016, rz: 0.06 + b * 0.016, c: lum(w.trim, 1.15) }, { y: 0.965, rx: 0.058 + b * 0.016, rz: 0.058 + b * 0.016, c: w.trim }, { y: 0.885, rx: 0.047 + b * 0.012, rz: 0.047 + b * 0.012, c: lum(w.trim, 0.85) }], ax), 12, w.trim)
      })
    }
    f.part(torsoW, (g) => {
      g.loft(rings(between(TORSO, 0.97, 1.425, b, 0.02, (y) => lum(w.main, 0.82 + (y - 0.97) * 0.5))), 20, w.main, { close: false })
      g.loft(rings([{ y: 1.418, rx: lerp(0.108, 0.128, b), rz: lerp(0.092, 0.104, b), c: w.trim }, { y: 1.436, rx: lerp(0.092, 0.108, b), rz: lerp(0.082, 0.094, b), c: lum(w.trim, 1.1) }, { y: 1.44, rx: lerp(0.07, 0.084, b), rz: lerp(0.066, 0.08, b), c: lum(w.trim, 0.6) }]), 16, w.trim, { close: false })
      // Lacing down the front.
      for (let i = 0; i < 4; i++) g.move(0, 1.13 + i * 0.058, lerp(0.124, 0.146, b) + 0.012 - (i > 2 ? 0.012 : 0), () => g.box(0.062, 0.012, 0.012, lum(linen, 0.95), 0.004), 0, 0, i % 2 ? 0.45 : -0.45)
      g.loft(rings([{ y: 1.04, rx: lerp(0.158, 0.178, b), rz: lerp(0.127, 0.143, b), c: w.trim }, { y: 0.985, rx: lerp(0.168, 0.178, b), rz: lerp(0.134, 0.142, b), c: lum(w.trim, 0.86) }]), 18, w.trim)
      g.move(0, 1.012, lerp(0.135, 0.146, b), () => g.box(0.052, 0.05, 0.018, C(0xe2b25a), 0.008, true))
    })
    // Skirt of the tunic follows the legs.
    f.part((x, y) => [I.hips, x > 0 ? I.legL : I.legR, 0.62 * smoothstep(0.96, 0.74, y)], (g) => {
      const R = (y: number, k: number, c: THREE.Color): Ring => ({ p: [0, y, 0], r: [k, k * 0.8], c })
      g.loft([R(0.99, 0.166, lum(w.main, 0.8)), R(0.9, 0.19, lum(w.main, 0.9)), R(0.8, 0.208, w.main), R(0.745, 0.216, lum(w.main, 0.96)), R(0.72, 0.217, w.trim), R(0.695, 0.21, lum(w.trim, 0.8))], 20, w.main, { close: false })
    })
    if (w.fur) furRing(f, torsoW, 1.405, lerp(0.12, 0.142, b), lerp(0.1, 0.115, b), w.trim, 0.075)
  }
  if (o.pack) pack(f, o.pack, b)
  if (o.head) headwear(f, o.head)
  return f.build()
}

function furRing(f: Figure, w: Weigh, y: number, rx: number, rz: number, c: THREE.Color, len: number) {
  const rng = mulberry(31)
  const light = mix(c, C(0xffffff), 0.35)
  f.part(w, (g) => {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283 + row * 0.13 + rng() * 0.08
      const dy = 0.03 - row * 0.03
      const s = Math.sin(a)
      const q = Math.cos(a)
      const r = 1 + row * 0.12
      const L = len * span(rng, 0.8, 1.2)
      const n: V3 = [s * 0.7, 0.7, q * 0.7]
      const col = mix(c, light, rng() * 0.7 + (row === 0 ? 0.25 : 0))
      g.leaf([[s * rx * r - q * 0.024, y + dy + 0.02, q * rz * r + s * 0.024], [s * rx * r + q * 0.024, y + dy + 0.02, q * rz * r - s * 0.024], [s * (rx * r + L * 0.75), y + dy - L * 0.7, q * (rz * r + L * 0.75)]], n, col)
      g.leaf([[s * rx * r + q * 0.024, y + dy + 0.02, q * rz * r - s * 0.024], [s * rx * r - q * 0.024, y + dy + 0.02, q * rz * r + s * 0.024], [s * (rx * r + L * 0.75), y + dy - L * 0.7, q * (rz * r + L * 0.75)]], n, col)
    }
  })
}

const HEAD_R: V3 = [0.147, 0.18, 0.16]
/** Points of the head: narrow jaw, flat brow, soft cheeks. */
export function headPoint(x: number, y: number, z: number, grow = 0): V3 {
  let [px, py, pz] = [x * (HEAD_R[0] + grow), y * (HEAD_R[1] + grow), z * (HEAD_R[2] + grow)]
  if (y < 0) {
    const t = -y
    px *= 1 - 0.36 * t ** 1.8
    pz *= 1 - (z > 0 ? 0.12 : 0.34) * t ** 1.5
    if (z > 0) pz += 0.012 * t
  } else {
    pz *= z > 0 ? 1 - 0.05 * y : 1 + 0.07 * y
    px *= 1 + 0.03 * y
  }
  if (z > 0.55) pz -= (z - 0.55) * 0.022
  return [px, HEAD_Y + py, pz + 0.012]
}
function head(f: Figure, skin: THREE.Color, warm: THREE.Color, deep: THREE.Color, b: number) {
  f.part(only('head'), (g) => {
    const s = ico(3)
    g.mesh(s.v.map(([x, y, z]) => headPoint(x, y, z)), s.f, (x, y, z) => {
      const jaw = smoothstep(HEAD_Y - 0.1, HEAD_Y - 0.18, y) * 0.35
      const cheek = z > 0.05 ? Math.exp(-(((Math.abs(x) - 0.082) / 0.034) ** 2) - ((y - HEAD_Y + 0.045) / 0.032) ** 2) * 0.55 : 0
      return mix(mix(skin, warm, cheek), deep, jaw)
    })
    // Nose and ears.
    g.loft([{ p: [0, HEAD_Y + 0.022, 0.158], r: [0.009, 0.007] }, { p: [0, HEAD_Y - 0.012, 0.172], r: [0.0125, 0.011] }, { p: [0, HEAD_Y - 0.034, 0.18], r: [0.0175, 0.013], c: mix(skin, warm, 0.6) }, { p: [0, HEAD_Y - 0.046, 0.168], r: [0.013, 0.008], c: mix(skin, deep, 0.5) }], 9, skin)
    for (const k of [-1, 1]) {
      g.move(k * 0.146, HEAD_Y - 0.012, 0.0, () => {
        g.blob([0, 0, 0], [0.017, 0.037, 0.026], skin, { detail: 2 })
        g.blob([k * 0.009, 0, 0.004], [0.009, 0.022, 0.014], warm, { detail: 1 })
      }, k * 0.35, 0, k * -0.12)
    }
  })
  void b
}

/** A lock of hair: thick at the root, pointed at the tip. */
function lock(g: Geo, pts: V3[], w: number, c0: THREE.Color, c1: THREE.Color, flat = 0.55) {
  const p = curve(pts, 6)
  g.loft(p.map((q, i) => {
    const t = i / 6
    const r = w * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.72)) + 0.002
    return { p: q, r: [r, r * flat] as [number, number], c: mix(c0, c1, t) }
  }), 7, c0, { along: true })
}

function hair(f: Figure, look: Look, hat: Wear | null) {
  const c = C(HAIRS[look.hairColor % HAIRS.length])
  const lit = mix(c, C(0xffe2b8), 0.24)
  const dark = lum(c, 0.62)
  const rng = mulberry(50 + look.hair)
  const on = (a: number, y: number, out: number): V3 => {
    // A point over the head: a = 0 is the front.
    const s = Math.sqrt(Math.max(0, 1 - y * y))
    const p = headPoint(Math.sin(a) * s, y, Math.cos(a) * s)
    const k = [Math.sin(a) * s, y, Math.cos(a) * s]
    return [p[0] + k[0] * out, p[1] + k[1] * out, p[2] + k[2] * out]
  }
  const covered = hat !== null
  const hooded = hat?.id === 'hood'
  f.part(only('head'), (g) => {
    // Cap that follows the skull, with a hairline that leaves the face free.
    const s = ico(3)
    const line = (x: number, z: number) => {
      const a = Math.atan2(Math.abs(x), z)
      return a < 0.75 ? 0.5 : a < 1.35 ? lerp(0.5, 0.05, (a - 0.75) / 0.6) : lerp(0.05, -0.62, Math.min(1, (a - 1.35) / 0.7))
    }
    const keep = s.f.filter((t) => t.every((i) => s.v[i][1] > line(s.v[i][0], s.v[i][2]) - 0.06))
    g.mesh(s.v.map(([x, y, z]) => headPoint(x, y, z, covered ? 0.006 : 0.014 + 0.008 * Math.max(0, y))), keep, (_x, y) => mix(dark, c, (y - HEAD_Y) * 6 + 0.35))

    if (look.hair === 3) {
      // Curls.
      for (let i = 0; i < 110; i++) {
        const y = 1 - (i / 110) * 1.5
        const a = i * 2.39996
        if (y < line(Math.sin(a), Math.cos(a)) + 0.03 || (covered && y > 0.25) || (hooded && Math.cos(a) < 0.35)) continue
        const p = on(a, y, 0.03 + rng() * 0.018)
        const r = span(rng, 0.03, 0.046)
        g.blob(p, r, (_x, yy) => mix(dark, lit, (yy - p[1]) / r * 0.4 + 0.45), { detail: 1 })
      }
      return
    }
    // Locks run from the crown down to the hairline.
    const n = look.hair === 0 ? 16 : 18
    if (!covered) for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
      const a = ((i + ring * 0.5) / n) * 6.283 + (rng() - 0.5) * 0.12
      const front = Math.cos(a) > 0.62
      const end = look.hair === 0 ? (front ? span(rng, 0.42, 0.52) : span(rng, -0.42, -0.1)) : front ? 0.5 : -0.38
      const e = Math.max(end, line(Math.sin(a), Math.cos(a)) - 0.04) - (look.hair === 0 && !front ? rng() * 0.1 : 0)
      const w = span(rng, 0.034, 0.044)
      const tone = rng() * 0.5
      const sweep = look.hair === 0 ? 0.34 : 0.1
      if (ring === 0) lock(g, [on(a - 0.5, 0.96, 0.012), on(a - 0.2, 0.75, 0.034), on(a + sweep * 0.5, lerp(0.75, e, 0.55), 0.028), on(a + sweep, e, 0.012)], w, mix(c, lit, tone), mix(c, dark, 0.25))
      else lock(g, [on(a, 0.985, 0.022), on(a + 0.1, 0.88, 0.046), on(a + sweep, lerp(0.8, e, 0.4), 0.036)], w * 0.86, mix(c, lit, 0.4 + tone), mix(c, lit, tone * 0.4))
    }
    // Fringe.
    for (let i = 0; i < 7; i++) {
      const a = -0.72 + (i / 6) * 1.44
      if (covered && i % 2) continue
      const side = look.hair === 0 ? 0.24 : a > 0.05 ? 0.42 : -0.34
      const low = look.hair === 1 ? 0.4 : 0.24 + Math.abs(a) * -0.3
      if (covered) lock(g, [on(a * 0.9, 0.52, 0.002), on(a + side * 0.4, 0.38, 0.012), on(a + side * 0.8, low - 0.06 - rng() * 0.05, 0.01)], 0.026, mix(c, lit, 0.2), mix(c, dark, 0.15))
      else lock(g, [on(a * 0.6, 0.86, 0.016), on(a, 0.64, 0.032), on(a + side * 0.6, (0.64 + low) / 2, 0.025), on(a + side, low - rng() * 0.05, 0.012)], 0.032, mix(c, lit, 0.3 + rng() * 0.4), mix(c, dark, 0.15))
    }
    // Sideburns and nape.
    if (!hooded) for (const k of [-1, 1]) lock(g, [on(k * 1.18, 0.4, 0.02), on(k * 1.25, 0.05, 0.02), on(k * 1.28, -0.28, 0.008)], 0.026, c, dark)
    if (look.hair === 0 && !hooded) for (let i = 0; i < 9; i++) {
      const a = 1.9 + (i / 8) * 2.48
      lock(g, [on(a, 0.12, 0.02), on(a, -0.28, 0.026), on(a + 0.08, -0.66 - rng() * 0.12, 0.012)], 0.036, mix(c, lit, rng() * 0.3), dark)
    }
    if (look.hair === 1 && !hooded) {
      // Tied at the back of the crown.
      const t: V3 = [0, HEAD_Y + 0.105, -0.17]
      g.blob(t, [0.04, 0.036, 0.034], C(0xd9604a), { detail: 1 })
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283
        const s1 = 0.03 + rng() * 0.022
        lock(g, [t, [Math.cos(a) * 0.05, t[1] + 0.05 + Math.sin(a) * 0.03, t[2] - 0.07], [Math.cos(a) * s1 * 2, t[1] - 0.07 + Math.sin(a) * 0.02, t[2] - 0.13 - rng() * 0.02], [Math.cos(a) * s1, t[1] - 0.25 - rng() * 0.06, t[2] - 0.1]], 0.03, mix(c, lit, rng() * 0.6), mix(c, dark, 0.3))
      }
    }
  })
  if (look.hair === 2 && !hooded) {
    // Long hair hangs from the head and rests on the back.
    f.part((_x, y) => [I.head, I.chest, 0.8 * smoothstep(1.56, 1.3, y)], (g) => {
      const shell = (y: number, rx: number, rz: number, z: number, k: number): Ring => ({ p: [0, y, z], r: [rx, rz], c: mix(dark, c, k) })
      g.loft([shell(HEAD_Y + 0.02, 0.142, 0.1, -0.05, 0.7), shell(HEAD_Y - 0.1, 0.14, 0.08, -0.066, 0.6), shell(1.44, 0.134, 0.06, -0.09, 0.5), shell(1.33, 0.118, 0.046, -0.112, 0.35), shell(1.23, 0.085, 0.03, -0.122, 0.15), shell(1.19, 0.04, 0.012, -0.124, 0)], 14, c)
      for (let i = 0; i < 21; i++) {
        const q = i / 20
        const a = 1.36 + q * 3.56
        const back = Math.sin(q * Math.PI)
        const tip = 1.24 - back * 0.07 + rng() * 0.05
        const s1 = Math.sin(a)
        const c1 = Math.cos(a)
        const w = span(rng, 0.026, 0.034)
        lock(g, [on(a, 0.32, 0.014), on(a, -0.1, 0.022), [s1 * 0.148, HEAD_Y - 0.13, c1 * 0.1 - 0.05], [s1 * 0.142, 1.42, c1 * 0.075 - 0.078], [s1 * 0.12, 1.32, c1 * 0.055 - 0.1], [s1 * 0.09, tip, c1 * 0.03 - 0.118]], w, mix(c, lit, rng() * 0.6), mix(c, dark, 0.3), 0.6)
      }
      // Two locks in front of the ears.
      for (const k of [-1, 1]) lock(g, [on(k * 1.05, 0.42, 0.016), on(k * 1.2, 0.0, 0.022), on(k * 1.22, -0.5, 0.016), [k * 0.118, 1.42, 0.066], [k * 0.1, 1.29, 0.13]], 0.03, mix(c, lit, 0.4), mix(c, dark, 0.1))
    })
  }
}

function headwear(f: Figure, w: Wear) {
  if (w.id === 'hat') {
    f.part(only('head'), (g) => {
      g.move(0, HEAD_Y + 0.062, -0.008, () => {
        const rs: [number, number][] = [[0.36, -0.045], [0.33, -0.028], [0.285, -0.008], [0.235, 0.01], [0.185, 0.026], [0.172, 0.052], [0.158, 0.098], [0.128, 0.142], [0.08, 0.17], [0.02, 0.18]]
        const list: Ring[] = rs.map(([r, y], i) => ({ p: [0, y, 0], r: [r, r * 0.96], c: i === 5 ? lum(w.trim, 0.9) : lum(w.main, 0.86 + (i % 2) * 0.14) }))
        g.loft(list, 22, w.main)
        g.loft([{ p: [0, -0.047, 0], r: [0.358, 0.345], c: lum(w.main, 0.6) }, { p: [0, -0.012, 0], r: [0.2, 0.19], c: lum(w.main, 0.5) }], 22, w.main, { close: false })
        g.loft([{ p: [0, 0.028, 0], r: [0.187, 0.18], c: C(0xc75a43) }, { p: [0, 0.062, 0], r: [0.174, 0.168], c: C(0xb14a38) }], 20, C(0xc75a43), { close: false })
      }, 0, -0.07, 0.03)
    })
  } else {
    // Hood: up over the head, open at the face.
    f.part((_x, y) => [I.head, I.chest, 0.8 * smoothstep(1.58, 1.42, y)], (g) => {
      const s = ico(3)
      const keep = s.f.filter((t) => t.every((i) => {
        const [x, y, z] = s.v[i]
        return !(z > 0.36 && Math.hypot(x / 0.74, (y + 0.06) / 0.8) < 1)
      }))
      const pts = s.v.map(([x, y, z]) => {
        const p = headPoint(x, y, z, 0.034)
        const back = z < 0 ? -z * 0.03 * Math.max(0, y + 0.4) : 0
        return [p[0] * (y < -0.3 ? 1.12 : 1), p[1] + (y > 0.6 ? (y - 0.6) * 0.03 : 0) - (y < -0.5 ? 0.05 : 0), p[2] - back] as V3
      })
      g.mesh(pts, keep, (_x, y) => lum(w.main, 0.72 + (y - 1.45) * 1.05))
      g.mesh(pts.map(([x, y, z]) => [x * 0.97, y, z * 0.97] as V3), keep.map(([a, b, c]) => [a, c, b]), lum(w.main, 0.4))
      const rim: Ring[] = []
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * 6.283
        rim.push({ p: [Math.sin(a) * 0.122, HEAD_Y - 0.012 + Math.cos(a) * 0.15, 0.118 - Math.abs(Math.sin(a)) * 0.022 + (Math.cos(a) > 0 ? 0.012 : 0.0)], r: 0.017, c: w.trim })
      }
      g.loft(rim, 7, w.trim, { along: true, close: false })
      g.loft([{ p: [0, 1.5, 0], r: [0.12, 0.115], c: lum(w.main, 0.8) }, { p: [0, 1.42, 0.0], r: [0.175, 0.145], c: lum(w.main, 0.92) }, { p: [0, 1.35, 0.0], r: [0.225, 0.165], c: w.main }, { p: [0, 1.325, 0.0], r: [0.23, 0.168], c: w.trim }], 18, w.main, { close: false })
      if (w.fur) for (const k of [-1, 1]) g.loft([{ p: [k * 0.07, HEAD_Y + 0.17, -0.02], r: [0.034, 0.02] }, { p: [k * 0.088, HEAD_Y + 0.225, -0.025], r: [0.024, 0.014] }, { p: [k * 0.1, HEAD_Y + 0.265, -0.03], r: [0.005, 0.004] }], 7, w.trim)
    })
  }
}

function pack(f: Figure, w: Wear, b: number) {
  f.part(only('chest'), (g) => {
    const z = -lerp(0.2, 0.225, b)
    g.move(0, 1.03, z, () => {
      g.box(0.26, 0.31, 0.15, lum(w.main, 0.92), 0.045)
      g.move(0, 0.2, -0.004, () => g.box(0.275, 0.12, 0.168, w.main, 0.045))
      g.move(0, 0.05, -0.08, () => g.box(0.17, 0.12, 0.05, lum(w.main, 0.84), 0.02))
      for (const k of [-1, 1]) g.move(k * 0.07, 0.13, -0.088, () => g.box(0.024, 0.11, 0.018, lum(w.trim, 0.8), 0.005))
    })
    // Bedroll on top.
    const r: Ring[] = [-0.17, -0.165, 0.165, 0.17].map((x, i) => ({ p: [x, 1.385, z + 0.0], r: i === 0 || i === 3 ? 0.035 : 0.052, c: i === 0 || i === 3 ? C(0xd8c49a) : C(0xb4694c) }))
    g.loft(r, 10, C(0xb4694c), { along: true })
    for (const k of [-1, 1]) g.loft([{ p: [k * 0.1, 1.38, 0.0], r: 0.001 }, { p: [k * 0.1, 1.39, 0.0], r: 0.001 }], 3, w.trim)
    for (const k of [-1, 1]) {
      const p = curve([[k * 0.095, 1.36, -0.13], [k * 0.105, 1.425, -0.03], [k * 0.11, 1.385, 0.09], [k * 0.12, 1.24, lerp(0.128, 0.15, b)], [k * 0.15, 1.1, 0.075], [k * 0.15, 1.06, -0.09]], 12)
      g.loft(p.map((q) => ({ p: q, r: [0.018, 0.009] as [number, number] })), 6, lum(w.trim, 0.85), { along: true })
    }
  })
}

// ------------------------------------------------------------------------- face

export type Mood = 'calm' | 'blink' | 'hurt' | 'glad' | 'asleep'
/** Front of the head, slightly raised, for the painted features. */
export function faceGeometry(): THREE.BufferGeometry {
  const s = ico(3)
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  for (const t of s.f) {
    if (!t.every((i) => s.v[i][2] > 0.18)) continue
    for (const i of t) {
      const [x, y, z] = s.v[i]
      const p = headPoint(x, y, z, 0.0022)
      pos.push(...p)
      const l = Math.hypot(x / HEAD_R[0], y / HEAD_R[1], z / HEAD_R[2])
      nor.push(x / HEAD_R[0] / l, y / HEAD_R[1] / l, z / HEAD_R[2] / l)
      uv.push(p[0] / 0.3 + 0.5, (p[1] - HEAD_Y + 0.17) / 0.3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

export function paintFace(c: CanvasRenderingContext2D, look: Look, mood: Mood) {
  const S = 512
  c.clearRect(0, 0, S, S)
  const skin = C(SKINS[look.skin % SKINS.length])
  const css = (k: THREE.Color, a = 1) => {
    const q = k.clone().convertLinearToSRGB()
    return `rgba(${Math.round(q.r * 255)},${Math.round(q.g * 255)},${Math.round(q.b * 255)},${a})`
  }
  const hairC = look.hair === 4 ? lum(C(0x4a3428), 0.9) : lum(C(HAIRS[look.hairColor % HAIRS.length]), 0.72)
  const lineC = mix(skin, C(0x3a1c18), 0.72)
  const ink = C(0x2a1a1a)
  // y runs down on a canvas; the eyes sit just below the middle of the head.
  const ey = 222
  const ex = 92
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const k of [-1, 1]) {
    const x = 256 + k * ex
    c.save()
    c.translate(x, ey)
    c.scale(k, 1)
    if (mood === 'calm' || mood === 'hurt') {
      const open = mood === 'hurt' ? 0.55 : 1
      const shape = new Path2D()
      shape.moveTo(-31, 6)
      shape.quadraticCurveTo(-24, -33 * open, 4, -33 * open)
      shape.quadraticCurveTo(30, -30 * open, 35, -2)
      shape.quadraticCurveTo(30, 25 * open, 4, 27 * open)
      shape.quadraticCurveTo(-20, 26 * open, -31, 6)
      c.fillStyle = '#fbf7f0'
      c.fill(shape)
      c.save()
      c.clip(shape)
      const g = c.createRadialGradient(0, 3, 4, 0, 0, 26)
      g.addColorStop(0, '#7a4e2e')
      g.addColorStop(0.62, '#4f2f1e')
      g.addColorStop(1, '#2a1712')
      c.fillStyle = g
      c.beginPath()
      c.ellipse(0, -1, 22, 27, 0, 0, 7)
      c.fill()
      c.fillStyle = '#140c0c'
      c.beginPath()
      c.ellipse(0, -1, 10, 13, 0, 0, 7)
      c.fill()
      c.fillStyle = 'rgba(60,30,40,0.28)'
      c.fillRect(-50, -40, 100, 19)
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.ellipse(-8 * k, -13, 6.5, 7.5, 0, 0, 7)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.beginPath()
      c.ellipse(8 * k, 11, 3.4, 3.8, 0, 0, 7)
      c.fill()
      c.restore()
      // Upper lid, heavier towards the outside.
      c.strokeStyle = css(ink)
      c.lineWidth = 8
      c.beginPath()
      c.moveTo(-31, 5)
      c.quadraticCurveTo(-24, -34 * open, 4, -34 * open)
      c.quadraticCurveTo(29, -31 * open, 36, -5)
      c.stroke()
      c.lineWidth = 6
      c.beginPath()
      c.moveTo(33, -10)
      c.lineTo(43, -17)
      c.stroke()
      c.strokeStyle = css(lineC, 0.45)
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(-14, 28 * open)
      c.quadraticCurveTo(8, 32 * open, 28, 18 * open)
      c.stroke()
    } else {
      c.strokeStyle = css(ink)
      c.lineWidth = 8
      c.beginPath()
      const up = mood === 'glad' ? -26 : 20
      c.moveTo(-30, 4)
      c.quadraticCurveTo(3, 4 + up, 35, 0)
      c.stroke()
    }
    // Brow.
    c.fillStyle = css(hairC)
    c.beginPath()
    const tilt = mood === 'hurt' ? 13 : 0
    c.moveTo(-32, -56 + tilt)
    c.quadraticCurveTo(4, -78 + tilt * 0.4, 42, -56 - tilt * 0.2)
    c.quadraticCurveTo(6, -66 + tilt * 0.4, -30, -43 + tilt)
    c.closePath()
    c.fill()
    c.restore()
  }
  // Mouth.
  c.strokeStyle = css(lineC)
  c.lineWidth = 6
  c.beginPath()
  if (mood === 'hurt') {
    c.moveTo(226, 384)
    c.quadraticCurveTo(256, 366, 286, 384)
  } else if (mood === 'glad') {
    c.moveTo(216, 366)
    c.quadraticCurveTo(256, 402, 296, 366)
  } else {
    c.moveTo(226, 374)
    c.quadraticCurveTo(256, 384, 286, 373)
  }
  c.stroke()
  c.strokeStyle = css(mix(skin, C(0xb0504a), 0.45), 0.55)
  c.lineWidth = 5
  c.beginPath()
  c.moveTo(240, 398)
  c.quadraticCurveTo(256, 402, 272, 398)
  c.stroke()
}

export type Slots = Record<GearSlot, Stack | null>
