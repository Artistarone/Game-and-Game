// People. One body, dressed in whatever they made for themselves.
// Big flat planes, crisp edges, and colour laid on the way a brush would.

import * as THREE from 'three'
import { lerp, mulberry, smoothstep } from '../sim/rng.ts'
import type { GearSlot, ItemId, Stack } from '../sim/data.ts'
import { item } from '../sim/data.ts'
import type { Look } from '../sim/world.ts'
import { Figure, I, Shape, headAt, joints, onHead, only, skullRows, weightsOf, type Weights } from './figure.ts'
import { gearBack, gearBody, gearHead, gearPack } from './gear.ts'
import { C, Geo, brushed, curve, lum, mix, ramp, type Paint, type V3 } from './geo.ts'

export { BONES, headAt, joints, type BoneName } from './figure.ts'

export const SKINS = [0xf4c9aa, 0xe5aa85, 0xcb8c60, 0xa36540, 0x7a4a32, 0x553525]
export const HAIRS = [0x2a2226, 0x5b3a28, 0x9c5f34, 0xdca850, 0xc0392a, 0x8d8b98, 0xf2ece4, 0x35707c]
export const HAIR_STYLES = ['짧은 머리', '묶은 머리', '긴 머리', '곱슬머리', '민머리']
export const BEARDS = ['없음', '짧게', '길게']
export const BUILDS = ['날렵한 몸', '다부진 몸']

export interface Wear {
  id: ItemId
  main: THREE.Color
  trim: THREE.Color
  fur: boolean
  dyed: boolean
  /** Dyed with moonlight. */
  glow: boolean
  /** What it was mostly made of. */
  of: ItemId
}
export function wearOf(s: Stack | null): Wear | null {
  if (!s) return null
  const of = s.make ? s.make.parts[0] : s.id
  const base = C(s.id === 'hat' ? 0xdcb866 : item(of).color)
  const dyed = s.make?.dye !== undefined
  return { id: s.id, main: dyed ? C(s.make!.dye!) : base, trim: dyed ? base : ramp(base, 0.24), dyed, glow: moonDyed(s), fur: !!s.make && ['hideWolf', 'hideRabbit', 'hideBoar', 'hideMoose', 'hideBear', 'hideFrost', 'hideMammoth', 'hideFox', 'feather'].includes(of), of }
}

export interface Outfit {
  look: Look
  body: Wear | null
  head: Wear | null
  back: Wear | null
  pack: Wear | null
}

/** Which parts of the skin are out of sight under what is worn. */
const HIDES: Partial<Record<ItemId, { torso?: boolean; legs?: boolean; arms?: boolean; hands?: boolean; feet?: boolean }>> = {
  leather: { legs: true, feet: true, hands: true },
  plate: { torso: true, legs: true, arms: true, hands: true, feet: true },
  fur: { feet: true },
}

/** Whether something was dyed with the flower that opens at night. */
export const moonDyed = (s: Stack | null) => !!s && s.make?.dye === item('dyeMoon').dye
/** Cloth dyed with moonlight shines a little by itself, most where the dye took. */
export function moonlit(f: Figure, o: Wear, draw: () => void) {
  const { mat, col } = f.g
  const from = mat.length / 2
  draw()
  if (o.glow) for (let i = from; i < mat.length / 2; i++) mat[i * 2 + 1] = Math.max(mat[i * 2 + 1], 0.32 * Math.min(1, Math.max(0, col[i * 3 + 2] - col[i * 3]) * 4))
}

export function buildBody(o: Outfit): THREE.BufferGeometry {
  const f = new Figure()
  const b = o.look.build
  const sh = new Shape(b)
  const w = weightsOf(b)
  const skin = C(SKINS[o.look.skin % SKINS.length])
  const hide = (o.body && HIDES[o.body.id]) ?? {}

  flesh(f, sh, w, skin, hide)
  const closed = o.head?.id === 'helm'
  if (!closed) {
    head(f, b, skin)
    if (o.look.hair !== 4) hair(f, o.look, o.head?.id === 'crown' ? null : o.head)
  }
  if (o.look.beard) beard(f, o.look, o.head)
  // Nobody goes without: only a whole outfit takes the place of the torn breeches.
  if (o.body?.id !== 'leather' && o.body?.id !== 'plate') rags(f, sh, w, o.body?.id ?? null)
  if (o.body) moonlit(f, o.body, () => gearBody(f, sh, w, o.body!, !!o.back))
  if (o.back) moonlit(f, o.back, () => gearBack(f, sh, o.back!, o.body?.id === 'plate'))
  if (o.pack) gearPack(f, sh, o.pack)
  if (o.head) moonlit(f, o.head, () => gearHead(f, b, o.head!))
  return f.build()
}

/** Skin, warm where the blood is near and cool where the light does not reach. */
function skinPaint(skin: THREE.Color, sh: Shape): Paint {
  const red = mix(skin, C(0xc2503e), 0.3)
  const elbow = sh.J.foreL[1]
  const knee = sh.J.shinL[1]
  return (_x, y, _z, _nx, ny, nz) => {
    const near = Math.max(Math.exp(-(((y - elbow) / 0.035) ** 2)) * (Math.abs(_x) > sh.J.armL[0] * 0.8 ? 1 : 0), Math.exp(-(((y - knee) / 0.04) ** 2)))
    return ramp(mix(skin, red, near * 0.5), 0.5 + ny * 0.24 + nz * 0.06)
  }
}

function flesh(f: Figure, sh: Shape, w: Weights, skin: THREE.Color, hide: { torso?: boolean; legs?: boolean; arms?: boolean; hands?: boolean; feet?: boolean }) {
  const J = sh.J
  const b = sh.b
  const paint = skinPaint(skin, sh)
  const deep = mix(skin, C(0x8a3a34), 0.34)
  f.part(w.torso, (g) => {
    const top = sh.torso[0][0]
    const rows = sh.torsoRows(top, hide.torso ? J.neck[1] - 0.05 : sh.torso[sh.torso.length - 1][0])
    g.grid(rows, (x, y, z, nx, ny, nz) => {
      const c = (paint as (...a: number[]) => THREE.Color)(x, y, z, nx, ny, nz)
      // The shade of the jaw falls on the neck; the middle line of the trunk lies a little deeper.
      const neck = smoothstep(J.neck[1] - 0.02, J.neck[1] + 0.05, y) * (z > 0 ? 0.75 : 0.35)
      return mix(c, ramp(deep, 0.4), neck)
    }, { loop: true })
    if (!hide.torso && b > 0.5) {
      // Collarbones and navel.
      for (const k of [-1, 1]) g.face([[k * 0.012, 1.508, 0.112], [k * 0.125, 1.532, 0.079], [k * 0.118, 1.52, 0.094]], ramp(skin, 0.68), [0, 1.45, 0])
      g.face([[-0.007, 1.118, 0.1145], [0.007, 1.118, 0.1145], [0, 1.098, 0.112]], ramp(deep, 0.2), [0, 1.1, 0])
    }
  }, 34)
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1
    const ax = J.armL[0] * k
    if (!hide.arms) f.part(w.arm(s), (g) => g.grid(sh.armRows(s, sh.armT[0][0], J.handL[1] - 0.004), paint, { loop: true, cap: [true, true] }), 38)
    if (!hide.hands) f.part(only(`hand${s}`), (g) => hand(g, k, ax, J.handL[1], lerp(0.86, 1.06, b), paint, ramp(mix(skin, C(0xc2503e), 0.25), 0.5)))
    if (!hide.legs) f.part(w.leg(s), (g) => g.grid(sh.legRows(s, sh.legT[0][0], 0.09), paint, { loop: true, cap: [true, true] }), 38)
    if (!hide.feet) f.part(w.leg(s), (g) => foot(g, k, J.legL[0] * k, lerp(0.88, 1.06, b), paint))
  }
}

/** A big square hand, closed round something that runs forward. */
export function hand(g: Geo, k: number, x: number, y: number, m: number, paint: Paint, tips: Paint) {
  const row = (dy: number, hx: number, hz: number, ox = 0): V3[] => ([[0.6, 1], [1, 0.55], [1, -0.55], [0.6, -1], [-0.6, -1], [-1, -0.55], [-1, 0.55], [-0.6, 1]] as [number, number][]).map(([a, c]) => [x + k * ox * m + a * hx * m, y + dy * m, c * hz * m])
  g.grid([row(0.012, 0.022, 0.028), row(-0.016, 0.026, 0.038, 0.001), row(-0.05, 0.027, 0.047, 0.002), row(-0.084, 0.022, 0.046, 0.001)], paint, { loop: true, cap: [false, true] })
  const seg = (pts: [number, number, number][], r: number, c: Paint) => {
    const p = pts.map(([a, u, z]) => [x + k * a * m, y + u * m, z * m] as V3)
    const rows = p.map((q, i) => {
      const d = i === p.length - 1 ? [q[0] - p[i - 1][0], q[1] - p[i - 1][1]] : [p[i + 1][0] - q[0], p[i + 1][1] - q[1]]
      const l = Math.hypot(d[0], d[1]) || 1
      const n = [-d[1] / l, d[0] / l]
      const w = r * m * (i === p.length - 1 ? 0.8 : 1)
      return [[1, 0.86], [1, -0.86], [-1, -0.86], [-1, 0.86]].map(([u, v]) => [q[0] + n[0] * u * w, q[1] + n[1] * u * w, q[2] + v * w] as V3)
    })
    g.grid(rows, c, { loop: true, cap: [true, true] })
  }
  for (let i = 0; i < 4; i++) {
    const z = 0.0345 - i * 0.0232
    const L = i === 0 || i === 3 ? 0.92 : 1
    seg([[0.006, -0.078, z], [0.001, -0.112 * L, z], [-0.026, -0.128 * L, z]], 0.0125, paint)
    seg([[-0.022, -0.126 * L, z], [-0.045, -0.112 * L, z], [-0.041, -0.09, z]], 0.0115, tips)
  }
  seg([[0, -0.022, 0.034], [-0.014, -0.052, 0.058], [-0.032, -0.082, 0.053]], 0.0148, paint)
  seg([[-0.032, -0.08, 0.053], [-0.047, -0.1, 0.034]], 0.0125, tips)
}

function foot(g: Geo, k: number, x: number, m: number, paint: Paint) {
  const row = (z: number, y: number, hx: number, hy: number, ox = 0): V3[] => ([[0.55, 1], [1, 0.1], [1, -1], [-1, -1], [-1, 0.1], [-0.55, 1]] as [number, number][]).map(([a, c]) => [x + (k * ox + a * hx) * m, Math.max(0.002, (y + c * hy) * m), z * m])
  g.grid([row(-0.085, 0.032, 0.026, 0.03), row(-0.06, 0.042, 0.036, 0.042), row(-0.01, 0.052, 0.04, 0.052), row(0.05, 0.036, 0.046, 0.036), row(0.105, 0.025, 0.051, 0.025, 0.002)], paint, { loop: true, cap: [true, true] })
  for (let i = 0; i < 5; i++) {
    const w = i === 0 ? 0.0165 : 0.0098
    const at = i === 0 ? -0.034 : -0.0085 + (i - 1) * 0.0188
    const L = i === 0 ? 0.046 : 0.038 - i * 0.0055
    g.move(x + k * at * m, 0, 0.1 * m, () => g.hull([[-w, 0.002, 0], [w, 0.002, 0], [-w, 0.034, 0], [w, 0.034, 0], [-w * 0.86, 0.002, L], [w * 0.86, 0.002, L], [-w * 0.8, 0.017, L], [w * 0.8, 0.017, L]].map((p) => p.map((v) => v * m) as V3), paint))
  }
}

// ------------------------------------------------------------------------- head

function head(f: Figure, b: number, skin: THREE.Color) {
  const { y: hy, s } = headAt(b)
  const rows = skullRows(b)
  const red = mix(skin, C(0xc44a3c), 0.36)
  const deep = mix(skin, C(0x7a3340), 0.42)
  f.part(only('head'), (g) => {
    g.move(0, hy, 0, () => {
      const dome = [[0.42, 0.0135], [0.74, 0.0085]].map(([q, up]) => rows[0].map(([x, y, z]) => [x * q, y + up * s, (z + 0.014) * q - 0.014] as V3))
      g.grid([...dome, ...rows], (x, y, z, _nx, ny, nz) => {
        const u = y / s
        const ax = Math.abs(x) / s
        let c = ramp(skin, 0.52 + ny * 0.2 + nz * 0.07)
        const cheek = z > 0.03 ? Math.exp(-(((ax - 0.05) / 0.024) ** 2) - ((u + 0.028) / 0.022) ** 2) * 0.55 : 0
        const tip = ax < 0.02 && z > 0.1 ? 0.35 : 0
        c = mix(c, red, Math.max(cheek, tip))
        // Under the brow, under the nose, under the jaw.
        const under = Math.max(smoothstep(-0.092, -0.12, u) * 0.5 * (nz < 0.75 ? 1 : 0.3), z > 0.05 && ax > 0.012 && ax < 0.06 ? Math.exp(-(((u - 0.013) / 0.011) ** 2)) * 0.32 : 0)
        return mix(c, deep, under)
      }, { loop: true, cap: [true, true] })
      for (const k of [-1, 1]) g.hull(([[0.073, 0.018, -0.004], [0.073, -0.034, 0], [0.083, 0.026, -0.02], [0.096, 0.021, -0.034], [0.094, -0.006, -0.036], [0.081, -0.035, -0.012], [0.072, 0, -0.03]] as V3[]).map(([x, y, z]) => [x * k * s * 1.02, y * s, z * s]), (_x, _y, _z, nx, ny) => mix(ramp(skin, 0.5 + ny * 0.2), red, 0.35 + 0.2 * Math.abs(nx)))
    })
  }, 46)
}

/** Where hair starts, by angle from the nose. */
function hairline(a: number): number {
  const t = Math.abs(a)
  const p: [number, number][] = [[0, 0.07], [0.5, 0.071], [0.82, 0.076], [1.02, 0.05], [1.16, 0.006], [1.3, -0.008], [1.42, 0.03], [1.85, 0.034], [2.05, -0.03], [2.5, -0.066], [Math.PI, -0.078]]
  let i = 0
  while (i < p.length - 2 && p[i + 1][0] < t) i++
  return lerp(p[i][1], p[i + 1][1], Math.min(1, (t - p[i][0]) / (p[i + 1][0] - p[i][0])))
}

function hair(f: Figure, look: Look, hat: Wear | null) {
  const b = look.build
  const { y: hy, s } = headAt(b)
  const rows = skullRows(b)
  const c = C(HAIRS[look.hairColor % HAIRS.length])
  const rng = mulberry(50 + look.hair)
  const on = (a: number, y: number, out: number): V3 => {
    const p = onHead(rows, a, y * s, out * s)
    return [p[0], p[1] + hy, p[2]]
  }
  const at = (x: number, y: number, z: number): V3 => [x * s, y * s + hy, z * s]
  const hood = !!hat && hat.id !== 'hat'
  const covered = !!hat
  const COLS = 24
  const thick = covered ? 0.004 : look.hair === 0 ? 0.007 : 0.011
  const shade = Array.from({ length: COLS * 5 }, () => 0.34 + rng() * 0.22)
  const lock = (g: Geo, pts: V3[], w: number, tone: number, flat = 0.42, n = 6, loose = false) => {
    // Ridge up and away from the skull, so that light and dark planes fall along the lock.
    const m = pts[Math.floor(pts.length / 2)]
    g.strand(pts, w * s, ramp(c, 0.38 + tone * 0.4), ramp(c, 0.24 + tone * 0.34), { flat, n, ...(loose ? { up: [m[0] * 6, 0.25, (m[2] + 0.012) * 6] as V3 } : { mid: [0, hy, -0.012] as V3 }), root: 0.6 })
  }
  f.part(only('head'), (g) => {
    // The cap follows the skull and leaves the face free.
    const long = look.hair === 2 && !covered
    const caps: V3[][] = [0, 0.3, 0.65, 1].map((t) => Array.from({ length: COLS }, (_, i) => {
      const a = (i / COLS) * Math.PI * 2
      const q = a > Math.PI ? a - Math.PI * 2 : a
      const y0 = hairline(q) + (long && Math.abs(q) < 0.8 ? 0.022 * Math.cos(q * 1.9) : 0)
      return on(a, lerp(y0, 0.116, t), t === 0 ? 0.002 : thick * (t === 1 ? 0.9 : 1))
    }))
    caps.push(caps[3].map(([x, y, z]) => [x * 0.55, y + 0.013 * s, (z + 0.015) * 0.55 - 0.015] as V3))
    g.grid(caps, (i: number, k: number) => ramp(c, shade[i * COLS + k] * (i === 0 ? 0.8 : 1)), { loop: true, cells: true, mid: [0, hy, -0.01] })
    g.face([...caps[4]], ramp(c, 0.5), [0, hy, 0])

    if (look.hair === 3) {
      // Curls: chipped lumps, packed close.
      for (let i = 0; i < 88; i++) {
        const y = 0.128 - (i / 88) * 0.21
        const a = i * 2.39996
        const q = Math.atan2(Math.sin(a), Math.cos(a))
        if (y < hairline(q) + 0.004 || (covered && y > 0.03) || (hood && Math.abs(q) < 1.2)) continue
        const p = on(q, Math.min(0.126, y), 0.018 + rng() * 0.013)
        const r = (0.026 + rng() * 0.013) * s
        const t0 = rng() * 0.16
        g.move(p[0], p[1], p[2], () => g.blob([0, 0, 0], [r, r * 0.86, r * 1.06], (_x, _y, _z, _nx, ny) => ramp(c, 0.36 + ny * 0.24 + t0), { detail: 0, flat: true }), rng() * 6, rng() * 6)
      }
      return
    }
    if (look.hair === 0) {
      // Swept back from the brow, short at the sides.
      if (!covered) {
        for (const [x, w, h, t] of [[0, 0.024, 0.024, 0.5], [-0.024, 0.024, 0.022, 0.2], [0.024, 0.024, 0.02, 0.8], [-0.045, 0.022, 0.012, 0.6], [0.045, 0.022, 0.012, 0.15], [-0.062, 0.018, -0.002, 0.3], [0.062, 0.018, -0.002, 0.45]] as const) {
          const q = 1 - (x / 0.085) ** 2
          lock(g, [at(x * 0.86, 0.067, 0.083 * Math.sqrt(q) + 0.006), at(x * 1.02, 0.103 + h * 0.8, 0.08 * Math.sqrt(q)), at(x * 1.06, 0.122 + h, 0.022), at(x * 0.98, 0.112 + h * 0.8, -0.055), at(x * 0.86, 0.066 + h * 0.2, -0.112), at(x * 0.7, 0.03, -0.128)], w, t, 0.55, 6)
        }
        // One lock has come loose over the brow.
        lock(g, [at(0.018, 0.082, 0.088), at(0.032, 0.076, 0.108), at(0.047, 0.05, 0.102), at(0.052, 0.024, 0.094)], 0.011, 0.7, 0.45, 5)
      }
      if (!hood) for (let i = 0; i < 11; i++) {
        const a = 1.62 + (i / 10) * 3.04
        const q = a > Math.PI ? a - Math.PI * 2 : a
        lock(g, [on(q, 0.06, 0.006), on(q, 0.02, 0.012), on(q, hairline(q) - 0.012 - rng() * 0.008, 0.003)], 0.019, rng() * 0.6, 0.4, 4)
      }
      if (!hood) for (const k of [-1, 1]) lock(g, [on(k * 1.2, 0.06, 0.006), on(k * 1.22, 0.02, 0.008), on(k * 1.24, -0.032, 0.003)], 0.014, 0.3, 0.4, 4)
      return
    }
    if (look.hair === 1) {
      // Drawn back into a tail.
      const knot: V3 = at(0, 0.07, -0.128)
      if (!covered) for (let i = 0; i < 13; i++) {
        const a = -1.32 + (i / 12) * 2.64
        const y0 = hairline(a)
        const x = Math.sin(a) * 0.062
        lock(g, [on(a, y0 - 0.002, 0.001), on(a * 1.02, lerp(y0, 0.116, 0.6), 0.013), at(x * 0.95, 0.142 - x * x * 7, 0.004), at(x * 0.62, 0.124 - x * x * 3, -0.078), [knot[0] + a * 0.006, knot[1] + 0.01, knot[2] + 0.018]], 0.0225, rng(), 0.36, 7)
      }
      if (!hood) {
        for (let i = 0; i < 7; i++) {
          const a = 1.75 + (i / 6) * 2.78
          const q = a > Math.PI ? a - Math.PI * 2 : a
          lock(g, [on(q, hairline(q), 0.001), on(q, lerp(hairline(q), 0.07, 0.5), 0.012), [knot[0], knot[1] - 0.008, knot[2] + 0.015]], 0.019, rng() * 0.7, 0.4, 5)
        }
        g.move(knot[0], knot[1], knot[2] - 0.004, () => g.blob([0, 0, 0], [0.024 * s, 0.022 * s, 0.018 * s], C(0xb23a2c), { detail: 1, flat: true }))
      }
      for (const k of [-1, 1]) lock(g, [on(k * 0.86, 0.078, 0.006), on(k * 1.0, 0.045, 0.016), on(k * 1.06, -0.005, 0.014), on(k * 1.08, -0.06, 0.012)], 0.011, 0.75, 0.45, 5)
    }
    if (look.hair === 2 && !covered) {
      // Parted at the side: long planes fall away from the parting and frame the face.
      for (const k of [-1, 1]) for (let i = 0; i < (k < 0 ? 6 : 5); i++) {
        const z = 0.058 - i * 0.03
        const p = at(0.022, 0.127 + (i === 0 ? -0.006 : 0.008), z)
        const a = k * (k < 0 ? 0.52 + i * 0.3 : 0.62 + i * 0.32)
        lock(g, [p, on(a * (k < 0 ? 0.55 : 0.72), 0.112 - (i === 0 ? 0.012 : 0), 0.021), on(a, 0.066, 0.024), on(k * (1.02 + i * 0.27), 0.004, 0.022), on(k * (1.08 + i * 0.28), -0.05, 0.018)], 0.03, rng(), 0.4, 7)
      }
      for (let i = 0; i < 5; i++) {
        const a = 2.3 + (i / 4) * 1.68
        const q = a > Math.PI ? a - Math.PI * 2 : a
        lock(g, [at(0.01, 0.132, -0.03), on(q, 0.1, 0.02), on(q, 0.04, 0.024), on(q, -0.03, 0.022)], 0.034, rng(), 0.4, 6)
      }
    }
  }, 24)

  if (look.hair === 1 && !hood) f.part((_x, y) => [I.head, I.chest, 0.75 * smoothstep(hy - 0.06, hy - 0.26, y)], (g) => {
    const K = at(0, 0.07, -0.13)
    for (const [dx, dz, L, w, t] of [[0, -0.012, 0.34, 0.03, 0.6], [-0.026, 0.004, 0.3, 0.025, 0.2], [0.026, 0.004, 0.31, 0.025, 0.85], [-0.012, 0.018, 0.26, 0.022, 0.1], [0.014, 0.018, 0.25, 0.022, 0.4]] as const) {
      lock(g, [K, [K[0] + dx * 0.7, K[1] + 0.024, K[2] - 0.045 + dz], [K[0] + dx * 1.5, K[1] - 0.07, K[2] - 0.075 + dz], [K[0] + dx * 1.3, K[1] - L * 0.62, K[2] - 0.05 + dz * 0.6], [K[0] + dx * 0.5, K[1] - L, K[2] - 0.062]], w, t, 0.5, 7, true)
    }
  }, 24)
  if (look.hair === 2 && !hood) f.part((_x, y) => [I.head, I.chest, 0.8 * smoothstep(hy - 0.1, hy - 0.26, y)], (g) => {
    const J = joints(b)
    const chest = J.neck[1]
    const wide = lerp(0.1, 0.112, b)
    for (let i = 0; i < 12; i++) {
      const q = i / 11
      const a = 1.1 + q * (Math.PI * 2 - 2.2)
      const back = Math.sin(q * Math.PI)
      const s1 = Math.sin(a)
      const c1 = Math.cos(a)
      const n = a > Math.PI ? a - Math.PI * 2 : a
      const tip = chest - 0.04 - back * 0.13 + rng() * 0.03
      const rest = -lerp(0.07, 0.1, b)
      lock(g, [on(n, 0.03, 0.016), on(n, -0.05, 0.022), [s1 * wide * 1.06, hy - 0.15 * s, c1 * 0.09 - 0.03], [s1 * wide * 1.2, chest + 0.035, c1 * 0.075 + rest * back * 0.9 - 0.012], [s1 * wide * 0.95, tip, c1 * 0.05 + rest * back * 1.25 + (1 - back) * 0.07]], 0.037 + rng() * 0.004, rng(), 0.34, 7, true)
    }
  }, 24)
}

function beard(f: Figure, look: Look, hat: Wear | null) {
  const b = look.build
  const { y: hy, s } = headAt(b)
  const rows = skullRows(b)
  const c = C(HAIRS[look.hairColor % HAIRS.length])
  const rng = mulberry(7)
  const long = look.beard === 2
  const on = (a: number, y: number, out: number): V3 => {
    const p = onHead(rows, a, y * s, out * s)
    return [p[0], p[1] + hy, p[2]]
  }
  f.part((_x, y) => [I.head, I.chest, long ? 0.35 * smoothstep(hy - 0.16, hy - 0.26, y) : 0], (g) => {
    const lock = (pts: V3[], w: number, tone: number, n = 4) => g.strand(pts, w * s, ramp(c, 0.34 + tone * 0.38), ramp(c, 0.24 + tone * 0.3), { flat: 0.55, n, up: [0, 0.1, 1], root: 0.75 })
    const drop = long ? 0.115 : 0.022
    // Along the jaw, from ear to ear, then the chin and the moustache.
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9 - ring; i++) {
      const a = -1.2 + ((i + ring * 0.5) / 8) * 2.4
      const mid = 1 - (Math.abs(a) / 1.25) ** 1.6
      const y0 = lerp(-0.012, -0.078, Math.min(1, (1.25 - Math.abs(a)) / 0.62)) - ring * 0.012
      const len = 0.03 + mid * drop * (ring ? 1 : 0.7)
      lock([on(a, y0, 0.002), on(a * 0.98, Math.max(-0.118, y0 - 0.026), 0.013 + mid * 0.004), [on(a, -0.1, 0.012)[0] * (long ? 0.7 : 0.94), hy + (y0 - 0.026 - len) * s, on(a * 0.9, -0.104, 0.006)[2] * (0.94 + mid * 0.06)]], long ? 0.027 : 0.0225, rng())
    }
    for (const k of [-1, 1]) lock([on(k * 0.02, -0.053, 0.004), on(k * 0.26, -0.057, 0.013), on(k * 0.52, -0.074, 0.011), on(k * 0.6, -0.1 - (long ? 0.02 : 0), 0.012)], 0.0105, 0.6 + k * 0.2, 5)
    void hat
  }, 24)
}

// -------------------------------------------------------------- what one wakes in

/** Torn breeches, a rope, strips of sailcloth. */
function rags(f: Figure, sh: Shape, w: Weights, under: ItemId | null) {
  const { b, J } = sh
  const linen = C(0xd9c6a0)
  const cloth = C(0x77604e)
  const rope = C(0xb98f55)
  const red = C(0xa63a2c)
  const rng = mulberry(5)
  const waist = J.spine[1] - 0.03
  const legs = (y0: number, y1: number, k: number) => (x: number, y: number): [number, number, number] => [I.hips, x > 0 ? I.legL : I.legR, k * smoothstep(y0, y1, y)]
  f.part(legs(J.legL[1] + 0.02, J.legL[1] - 0.08, 0.6), (g) => {
    g.grid(sh.torsoRows(waist, J.legL[1] - 0.045, (y) => lerp(0.02, 0.012, (y - J.legL[1]) * 8), 1), brushed(cloth, { from: J.legL[1] - 0.05, to: waist, k: 0.18 }), { loop: true })
  }, 36)
  const hem = J.shinL[1] + 0.055
  for (const s of ['L', 'R'] as const) {
    f.part(w.leg(s), (g) => {
      const rows = sh.legRows(s, J.legL[1] + 0.02, hem, (y) => lerp(0.026, 0.014, (y - hem) / 0.4))
      g.grid(rows, brushed(cloth, { from: hem, to: J.legL[1], k: 0.2, at: 0.48 }), { loop: true })
      const last = rows[rows.length - 1]
      // Torn edge.
      for (let i = 0; i < 8; i++) {
        const p = last[i]
        const q = last[(i + 1) % 8]
        const m: V3 = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2]
        const d = 0.022 + rng() * 0.05
        const o: V3 = [lerp(J.legL[0] * (s === 'L' ? 1 : -1), m[0], 1.05), hem - d, lerp(0, m[2], 1.05)]
        g.face([p, q, o], ramp(cloth, 0.3 + rng() * 0.25), [J.legL[0] * (s === 'L' ? 1 : -1), hem, 0])
      }
      // A patch over one knee, strips round the shins.
      if (s === 'R') g.plate((u, v) => sh.legAt(s, lerp(-0.62, 0.75, u + (v - 0.5) * 0.12), lerp(hem + 0.17, hem + 0.055, v + (u - 0.5) * 0.1), 0.0265), [-J.legL[0], hem + 0.1, 0], { nu: 3, nv: 1, main: brushed(ramp(linen, 0.34), { k: 0.2 }), thick: 0.006 })
      const shin = under === 'fur' ? 0 : 4
      for (let i = 0; i < shin; i++) {
        const y = J.shinL[1] - 0.12 - i * 0.052 - rng() * 0.01
        const tilt = (i % 2 ? 1 : -1) * 0.012
        const ring = (yy: number, gr: number) => sh.leg(s, yy, gr).map(([x, yv, z]) => [x, yv + z * tilt * 8, z] as V3)
        sh.band(g, [ring(y, 0.002), ring(y - 0.004, 0.011), ring(y - 0.042, 0.011), ring(y - 0.047, 0.002)], brushed(ramp(linen, 0.42 + (i % 2) * 0.1), { k: 0.2 }))
      }
    }, 36)
  }
  // Rope, wound twice, and the ends of it.
  f.part(only('hips'), (g) => {
    for (let i = 0; i < 2; i++) {
      const y = waist - 0.022 - i * 0.024
      const ring = (dy: number, gr: number) => sh.around(y + dy, gr, 1).map(([x, yy, z]) => [x, yy + x * (i ? 0.05 : -0.04), z] as V3)
      sh.band(g, [ring(0.012, 0.02), ring(0.007, 0.031), ring(-0.007, 0.031), ring(-0.012, 0.02)], brushed(ramp(rope, i ? 0.42 : 0.54), { k: 0.24 }))
    }
  }, 30)
  if (under !== 'fur') f.part((_x, y) => [I.hips, I.legL, 0.75 * smoothstep(waist - 0.05, waist - 0.26, y)], (g) => {
    const at = sh.on(0.62, waist - 0.035, 0.036, 1)
    g.move(at[0], at[1], at[2], () => {
      g.box(0.044, 0.044, 0.03, brushed(red, { k: 0.25 }), 0.01, true)
      g.plate((u, v) => [lerp(-0.034, 0.036, u) * (1 + v * 0.5) - 0.01 * v, -0.01 - v * 0.27 - (u - 0.5) * 0.05 * v, 0.008 + 0.018 * Math.sin(v * 2.4) + Math.sin(u * 5 + 1) * 0.006], [0, -0.12, -0.2], { nu: 3, nv: 4, main: brushed(red, { from: -0.28, to: 0, k: 0.2 }), thick: 0.006 })
      g.plate((u, v) => [lerp(0.012, 0.062, u) + 0.02 * v, -0.008 - v * 0.18, -0.004 + 0.02 * v], [0, -0.1, -0.2], { nu: 2, nv: 3, main: brushed(ramp(red, 0.34), { k: 0.2 }), thick: 0.006 })
    }, 0.55)
  }, 30)
  if (b < 0.5) {
    // A wrap of sailcloth round the chest.
    f.part(w.torso, (g) => {
      const top = J.armL[1] - 0.028
      const low = J.chest[1] - 0.005
      g.grid(sh.torsoRows(top, low, 0.009, 0.4), brushed(linen, { from: low, to: top, k: 0.2 }), { loop: true })
      for (const [y, t] of [[top - 0.012, 0.03], [top - 0.052, -0.05], [low + 0.022, 0.04]]) {
        const ring = (dy: number, gr: number) => sh.around(y + dy, gr, 0.4).map(([x, yy, z]) => [x, yy + x * t, z] as V3)
        sh.band(g, [ring(0.013, 0.008), ring(0.01, 0.0155), ring(-0.012, 0.0155), ring(-0.016, 0.008)], brushed(ramp(linen, 0.46), { k: 0.26 }))
      }
    }, 36)
  }
  // A cord with a shell on it, and a strip round one forearm.
  if (under !== 'fur') f.part(w.torso, (g) => {
    const low = lerp(0.115, 0.135, b)
    const y = J.neck[1]
    const wide = lerp(0.07, 0.092, b)
    // From the shell up over the shoulders and round behind the neck.
    const half = [sh.face(0.012, y - low, 0.006), sh.face(wide * 0.52, y - low * 0.56, 0.006), sh.face(wide * 0.96, y - low * 0.12, 0.007), sh.on(0.36, y + 0.012, 0.007), sh.on(0.52, y + 0.026, 0.007), sh.on(0.7, y + 0.022, 0.007), sh.on(0.86, y + 0.014, 0.006), sh.on(1, y + 0.01, 0.006, 1)]
    const loop = curve([...half.slice().reverse(), ...half.slice(0, -1).map(([x, yy, z]) => [-x, yy, z] as V3), half[half.length - 1]], 40)
    g.loft(loop.map((p) => ({ p, r: 0.0042 })), 4, C(0x5d3f2c), { along: true, flat: true, close: false })
    const q = sh.face(0, J.neck[1] - low - 0.012, 0.01)
    g.hull([[q[0] - 0.013, q[1] + 0.012, q[2]], [q[0] + 0.013, q[1] + 0.012, q[2]], [q[0], q[1] + 0.014, q[2] + 0.009], [q[0] - 0.009, q[1] - 0.012, q[2]], [q[0] + 0.009, q[1] - 0.012, q[2]], [q[0], q[1] - 0.026, q[2] + 0.002], [q[0], q[1], q[2] + 0.012]], (_x, _y, _z, nx, ny) => ramp(C(0xe9dcc6), 0.55 + ny * 0.25 + nx * 0.16))
  }, 0)
  if (under !== 'fur') f.part(w.arm('R'), (g) => {
    for (let i = 0; i < 3; i++) {
      const y = J.foreL[1] - 0.075 - i * 0.05
      const ring = (dy: number, gr: number) => sh.arm('R', y + dy, gr).map(([x, yy, z]) => [x, yy + z * (i % 2 ? 0.12 : -0.1), z] as V3)
      sh.band(g, [ring(0, 0.001), ring(-0.004, 0.009), ring(-0.04, 0.009), ring(-0.045, 0.001)], brushed(ramp(linen, 0.44 + (i % 2) * 0.1), { k: 0.22 }))
    }
  }, 36)
}

// ------------------------------------------------------------------------- face

export type Mood = 'calm' | 'blink' | 'hurt' | 'glad' | 'asleep'
/** The square of the head that is painted: half width, bottom and top. */
const FACE = { x: 0.092, y0: -0.118, y1: 0.076 }
/** Front of the head, slightly raised, for the painted features. */
export function faceGeometry(b: number): THREE.BufferGeometry {
  const { y: hy, s } = headAt(b)
  const rows = skullRows(b)
  const g = new Geo()
  const uv: number[] = []
  g.move(0, hy, 0, () => {
    for (const k of [1, -1]) {
      const half = rows.slice(1).map((r) => Array.from({ length: 6 }, (_, i) => r[k > 0 ? i : (r.length - i) % r.length]).map(([x, y, z]) => {
        const l = Math.hypot(x, z) || 1
        return [x + (x / l) * 0.0016, y, z + 0.0018] as V3
      }))
      g.grid(half, C(0xffffff), { mid: [0, 0, 0] })
    }
  })
  g.crease(46)
  for (let i = 0; i < g.pos.length; i += 3) uv.push(g.pos[i] / s / FACE.x / 2 + 0.5, ((g.pos[i + 1] - hy) / s - FACE.y0) / (FACE.y1 - FACE.y0))
  const out = g.build()
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return out
}

/** Paints eyes, brows, lips. The canvas is 512 square. */
export function paintFace(c: CanvasRenderingContext2D, look: Look, mood: Mood) {
  const skin = C(SKINS[look.skin % SKINS.length])
  const hairC = C(HAIRS[look.hairColor % HAIRS.length])
  const css = (k: THREE.Color, a = 1) => `rgba(${k.clone().convertLinearToSRGB().toArray().map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join()},${a})`
  const X = (x: number) => (x / FACE.x / 2 + 0.5) * 512
  const Y = (y: number) => (1 - (y - FACE.y0) / (FACE.y1 - FACE.y0)) * 512
  const slim = look.build < 0.5
  const ink = mix(C(0x241318), skin, 0.06)
  const shade = mix(lum(skin, 0.42), C(0x6a2434), 0.4)
  const brow = mix(lum(hairC, 0.72), ink, look.hairColor === 0 ? 0.2 : 0.34)
  const poly = (pts: [number, number][], fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))))
    c.closePath()
    c.fill()
  }
  c.clearRect(0, 0, 512, 512)
  c.lineJoin = 'miter'
  // Clear pixels carry the colour of the skin, so that edges do not turn dark.
  c.fillStyle = css(skin, 0.004)
  c.fillRect(0, 0, 512, 512)
  const open = mood === 'calm' ? 1 : mood === 'hurt' ? 0.55 : 0
  for (const k of [-1, 1]) {
    const p = (x: number, y: number): [number, number] => [k * x, y]
    // Shadow of the brow over the eye, and beside the nose.
    poly([p(0.016, 0.022), p(0.03, 0.021), p(0.058, 0.017), p(0.06, 0.006), p(0.044, 0.0115), p(0.022, 0.008), p(0.0125, -0.004), p(0.011, 0.012)], css(shade, 0.34))
    poly([p(0.0135, -0.03), p(0.021, -0.036), p(0.019, -0.044), p(0.0125, -0.046)], css(shade, 0.36))
    // Light on the cheekbone.
    poly([p(0.034, -0.018), p(0.062, -0.006), p(0.06, -0.016), p(0.042, -0.028)], css(ramp(skin, 0.86), 0.4))
    const e = 0.0375
    const top = 0.0115 * (slim ? 1.12 : 0.92)
    const low = 0.0072 * (slim ? 1.08 : 0.9)
    const lid: [number, number][] = [p(e - 0.0165, -0.0015), p(e - 0.011, 0.006 * open), p(e - 0.002, top * open), p(e + 0.008, top * 0.92 * open), p(e + 0.0155, 0.0045 * open + 0.001)]
    if (open > 0) {
      const under: [number, number][] = [p(e + 0.0155, 0.0045 * open + 0.001), p(e + 0.009, -low * 0.86), p(e - 0.003, -low), p(e - 0.0125, -0.0045)]
      c.save()
      c.beginPath()
      ;[...lid, ...under].forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))))
      c.closePath()
      c.fillStyle = '#f4ece6'
      c.fill()
      c.clip()
      const iris = [0x5a3420, 0x47602e, 0x2f5f82][(look.hairColor + look.skin) % 3]
      const ix = X(k * (e - 0.001))
      const iy = Y(0.0022)
      const r = X(0.0086) - X(0)
      c.fillStyle = css(lum(C(iris), 0.5))
      c.beginPath()
      c.arc(ix, iy, r, 0, 7)
      c.fill()
      c.fillStyle = css(lum(C(iris), 1.5))
      c.beginPath()
      c.arc(ix, iy + r * 0.24, r * 0.74, 0, 7)
      c.fill()
      c.fillStyle = '#160c10'
      c.beginPath()
      c.arc(ix, iy, r * 0.46, 0, 7)
      c.fill()
      c.fillStyle = 'rgba(70,40,60,0.36)'
      c.fillRect(0, Y(0.02), 512, Y(0.0062) - Y(0.02))
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.arc(ix - r * 0.42, iy - r * 0.46, r * 0.27, 0, 7)
      c.fill()
      c.restore()
      poly([p(e - 0.0125, -0.0048), p(e - 0.003, -low - 0.0004), p(e + 0.009, -low * 0.9), p(e + 0.0135, 0.0004), p(e + 0.0095, -low * 1.25), p(e - 0.003, -low * 1.32)], css(shade, 0.6))
      // Upper lid: one heavy, tapering stroke.
      const w = slim ? 0.0052 : 0.0042
      poly([p(e - 0.0185, -0.0035), ...lid.slice(1).map(([x, y]) => [x, y] as [number, number]), p(e + 0.0205 + (slim ? 0.003 : 0), 0.0068 * open + 0.0035), p(e + 0.0095, (top + w) * open + 0.0008), p(e - 0.002, (top + w * 0.95) * open + 0.0008), p(e - 0.012, 0.0088 * open + 0.0012)], css(ink))
    } else {
      const up = mood === 'glad' ? 0.0075 : -0.0045
      poly([p(e - 0.0165, 0), p(e - 0.002, up), p(e + 0.0165, 0.0005), p(e + 0.0165, 0.004), p(e - 0.002, up + (mood === 'glad' ? 0.0052 : 0.004)), p(e - 0.0165, 0.0028)], css(ink))
    }
    // Brow: two straight edges.
    const t = mood === 'hurt' ? 0.007 : mood === 'glad' ? 0.004 : 0
    const h = slim ? 0.0062 : 0.0092
    const y = slim ? 0.0265 : 0.0215
    poly([p(0.0135, y - 0.002 + (mood === 'hurt' ? -0.003 : 0)), p(0.0425, y + 0.0065 + t * 0.4), p(0.0635, y - 0.0005 + t), p(0.0425, y + 0.0065 + h + t * 0.4), p(0.0135, y - 0.002 + h * 1.05)], css(brow))
  }
  // Under the nose, the mouth, the chin.
  poly([[-0.013, -0.0475], [0.013, -0.0475], [0.007, -0.0545], [-0.007, -0.0545]], css(shade, 0.42))
  for (const k of [-1, 1]) poly([[k * 0.004, -0.0445], [k * 0.0105, -0.0425], [k * 0.0095, -0.047], [k * 0.0045, -0.0475]], css(ink, 0.75))
  const lip = mix(skin, C(slim ? 0xb83c3c : 0xa04a40), slim ? 0.55 : 0.36)
  const m = slim ? 0.0195 : 0.0225
  const my = -0.0695
  if (mood === 'glad') {
    poly([[-m, my + 0.004], [0, my + 0.001], [m, my + 0.004], [m * 0.62, my - 0.0085], [-m * 0.62, my - 0.0085]], css(C(0x5a1c20)))
    poly([[-m * 0.84, my + 0.0026], [0, my + 0.0008], [m * 0.84, my + 0.0026], [m * 0.7, my - 0.0018], [-m * 0.7, my - 0.0018]], '#f6efe6')
  } else {
    const turn = mood === 'hurt' ? -0.0045 : 0.0004
    poly([[-m, my + turn], [-0.006, my + 0.0056], [0, my + 0.0042], [0.006, my + 0.0056], [m, my + turn], [0, my - 0.0008]], css(lum(lip, 0.76)))
    poly([[-m * 0.86, my + turn * 0.7], [0, my - 0.0012], [m * 0.86, my + turn * 0.7], [m * 0.42, my - 0.0082], [-m * 0.42, my - 0.0082]], css(lum(lip, 1.06)))
    poly([[-m - 0.001, my + turn + 0.0008], [0, my + 0.0006], [m + 0.001, my + turn + 0.0008], [0, my - 0.002]], css(ink, 0.92))
  }
  poly([[-0.0125, -0.0815], [0.0125, -0.0815], [0.008, -0.0865], [-0.008, -0.0865]], css(shade, 0.3))
  if (!slim && !look.beard) {
    // A day or two without a blade.
    poly([[-0.07, -0.03], [-0.052, -0.05], [-0.034, -0.057], [-0.026, -0.084], [0, -0.0885], [0.026, -0.084], [0.034, -0.057], [0.052, -0.05], [0.07, -0.03], [0.07, -0.118], [-0.07, -0.118]], css(mix(shade, hairC, 0.5), 0.17))
    poly([[-0.026, -0.0535], [0, -0.0515], [0.026, -0.0535], [0.029, -0.063], [0, -0.0615], [-0.029, -0.063]], css(mix(shade, hairC, 0.5), 0.17))
  }
}

export type Slots = Record<GearSlot, Stack | null>
