// Clothes, armour and headwear. Heavy shapes, clean trims, one strong colour each.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep } from '../sim/rng.ts'
import type { ItemId } from '../sim/data.ts'
import type { Wear } from './body.ts'
import { hand } from './body.ts'
import { Figure, I, Shape, headAt, onHead, only, share, skullRows, type Side, type Weigh, type Weights } from './figure.ts'
import { C, Geo, brushed, curve, mix, ramp, tufts, type Paint, type V3 } from './geo.ts'

const SIDES = ['L', 'R'] as const
const sideOf = (s: Side) => (s === 'L' ? 1 : -1)
const TAU = Math.PI * 2
export const STEEL = C(0xb7adc6)
const DARK = C(0x322c42)
const BONE = C(0xe8dcc4)
const GOLD = C(0xd9a24c)
const LEATHER = C(0x6b4431)

/** The mark of the island: two antlers around a rising sun. Triangles and quads in a square of side 2. */
export const CREST: [number, number][][] = (() => {
  const out: [number, number][][] = []
  for (const k of [-1, 1]) {
    // Half of the sun, with a ray above it.
    out.push([[0, 0.3], [k * 0.17, 0.22], [k * 0.24, 0.03], [k * 0.15, -0.16], [0, -0.23]], [[0, 0.42], [0, 0.86], [k * 0.075, 0.44]], [[k * 0.18, 0.36], [k * 0.31, 0.27], [k * 0.4, 0.55]])
    // The beam, then the tines.
    const beam: [number, number, number][] = [[0.05, -0.86, 0.1], [0.36, -0.56, 0.1], [0.58, -0.12, 0.095], [0.58, 0.34, 0.075], [0.4, 0.8, 0.0]]
    for (let i = 0; i < beam.length - 1; i++) {
      const [x, y, w] = beam[i]
      const [u, v, z] = beam[i + 1]
      const l = Math.hypot(u - x, v - y)
      const [nx, ny] = [(v - y) / l, -(u - x) / l]
      out.push([[k * (x + nx * w), y + ny * w], [k * (u + nx * z), v + ny * z], [k * (u - nx * z), v - ny * z], [k * (x - nx * w), y - ny * w]])
    }
    out.push([[k * 0.36, -0.52], [k * 0.52, -0.32], [k * 0.86, -0.46]], [[k * 0.56, -0.1], [k * 0.6, 0.14], [k * 0.96, 0.18]], [[k * 0.58, 0.3], [k * 0.5, 0.52], [k * 0.86, 0.72]])
  }
  return out
})()
/** Lays the mark on a surface given by `at(x, y)`, x and y from -1 to 1. */
export function crest(g: Geo, at: (x: number, y: number) => V3, paint: Paint, from: V3) {
  for (const p of CREST) g.face(p.map(([x, y]) => at(x, y)), paint, from)
}

/** A thick band made by rounding a strip over: closed on the outside, with crisp edges. */
function hoop(sh: Shape, g: Geo, ring: (y: number, out: number) => V3[], y0: number, y1: number, out: number, paint: Paint, lip = 0.006, base = 0) {
  sh.band(g, [ring(y0, base), ring(y0 - lip * 0.4, out), ring(y1 + lip * 0.4, out), ring(y1, base)], paint)
}

/** A boot: shaft, folded cuff, foot and sole. */
function boot(f: Figure, sh: Shape, w: Weights, s: Side, o: { top: number; main: THREE.Color; cuff: THREE.Color; sole: THREE.Color; shine?: number; pointed?: boolean; cap?: THREE.Color; fold?: boolean }) {
  const k = sideOf(s)
  const x = sh.J.legL[0] * k
  const m = lerp(0.9, 1.08, sh.b)
  f.part(w.leg(s), (g) => {
    g.finish(o.shine ?? 0, 0, () => {
      g.grid(sh.legRows(s, o.top, 0.075, (y) => lerp(0.013, 0.02, clamp((y - 0.1) / (o.top - 0.1)))), brushed(o.main, { from: 0.08, to: o.top, k: 0.2 }), { loop: true })
      if (o.fold !== false) sh.band(g, [sh.leg(s, o.top + 0.012, 0.012), sh.leg(s, o.top + 0.016, 0.026), sh.leg(s, o.top - 0.05, 0.038), sh.leg(s, o.top - 0.056, 0.018)], brushed(o.cuff, { k: 0.24 }))
      const row = (z: number, y: number, hx: number, hy: number, ox = 0): V3[] => ([[0.5, 1], [0.94, 0.35], [1, -1], [-1, -1], [-0.94, 0.35], [-0.5, 1]] as [number, number][]).map(([a, c]) => [x + (k * ox + a * hx) * m, Math.max(0.02, (y + c * hy) * m), z * m])
      const toe = o.pointed ? [row(0.12, 0.036, 0.043, 0.026), row(0.178, 0.028, 0.012, 0.012)] : [row(0.118, 0.043, 0.05, 0.031, 0.002), row(0.152, 0.034, 0.036, 0.018, 0.002)]
      g.grid([row(-0.098, 0.05, 0.034, 0.036), row(-0.078, 0.064, 0.044, 0.056), row(-0.01, 0.076, 0.05, 0.072), row(0.052, 0.054, 0.053, 0.048), ...toe], brushed(o.main, { from: 0, to: 0.13, k: 0.2 }), { loop: true, cap: [true, true] })
      if (o.cap) g.grid([row(0.074, 0.05, 0.0575, 0.046, 0.002), row(0.126, 0.044, 0.052, 0.034, 0.002), row(0.164, 0.034, 0.035, 0.018, 0.002)], brushed(o.cap, { k: 0.24 }), { loop: true, cap: [true, true] })
    })
    const sole = (y: number, q: number): V3[] => ([[-0.104, 0.028], [-0.09, 0.05], [0.0, 0.05], [0.07, 0.06], [0.13, 0.05], [o.pointed ? 0.188 : 0.166, o.pointed ? 0.008 : 0.024]] as [number, number][]).flatMap(([z, h], i, l) => (i === l.length - 1 ? [[z, h]] : [[z, h]])).map(([z, h]) => [x + k * h * q * m, y, z * q * m] as V3)
    const ring = (y: number, q: number) => {
      const a = sole(y, q)
      return [...a, ...a.slice().reverse().map(([px, py, pz]) => [2 * x - px, py, pz] as V3)]
    }
    g.grid([ring(0.034, 0.98), ring(0.028, 1.02), ring(0.002, 1)], brushed(o.sole, { k: 0.2 }), { loop: true, cap: [true, true] })
  }, 36)
}

// ------------------------------------------------------------------------ bodies

export function gearBody(f: Figure, sh: Shape, w: Weights, o: Wear, caped: boolean) {
  if (o.id === 'grass') grass(f, sh, w, o)
  else if (o.id === 'leather') leather(f, sh, w, o, caped)
  else if (o.id === 'plate') plate(f, sh, w, o)
  else if (o.id === 'fur') fur(f, sh, w, o)
}

const legsW = (k: number, top: number, low: number): Weigh => (x, y) => [I.hips, x > 0 ? I.legL : I.legR, k * smoothstep(top, low, y)]

function grass(f: Figure, sh: Shape, w: Weights, o: Wear) {
  const { J, b } = sh
  const rng = mulberry(12)
  const waist = J.spine[1] - 0.035
  const dry = mix(o.main, C(0xf2dd94), 0.45)
  const green = mix(o.main, C(0x5f7434), 0.55)
  const skirt = (n: number, y0: number, len: number, out: number, wide: number, tone: number) => {
    for (let i = 0; i < n; i++) {
      const u = ((i + rng() * 0.5) / n) * 2
      const L = len * lerp(0.82, 1.14, rng())
      const p = sh.on(u, y0, out, 1)
      const q = sh.on(u, y0, out + 0.045 + rng() * 0.02, 1)
      const c = rng() < 0.3 ? green : rng() < 0.55 ? dry : o.main
      f.g.strand([p, [q[0], y0 - L * 0.5, q[2]], [q[0] * 1.08, y0 - L, q[2] * 1.08]], wide, ramp(c, tone - 0.1), ramp(c, tone + 0.14), { flat: 0.3, n: 4, up: [p[0], 0.05, p[2]], root: 0.9 })
    }
  }
  f.part(legsW(0.55, waist, waist - 0.4), () => {
    skirt(22, waist - 0.01, 0.4, 0.016, 0.026, 0.36)
    skirt(20, waist + 0.012, 0.27, 0.03, 0.028, 0.54)
  }, 20)
  f.part(only('hips'), (g) => {
    const ring = (y: number, out: number) => sh.around(y, out, 1)
    hoop(sh, g, ring, waist + 0.03, waist - 0.02, 0.052, brushed(ramp(o.main, 0.3), { k: 0.24 }), 0.008, 0.01)
    for (let i = 0; i < 9; i++) {
      const u = (i / 9) * 2 + 0.1
      const p = sh.on(u, waist + 0.005, 0.054, 1)
      g.move(p[0], p[1], p[2], () => g.box(0.018, 0.056, 0.012, ramp(dry, 0.6), 0.004, true), Math.atan2(p[0], p[2]), 0, i % 2 ? 0.4 : -0.4)
    }
  }, 34)
  // A mantle of broad blades over the shoulders.
  const wide = J.armL[0] + lerp(0.045, 0.075, b)
  f.part((x, y) => (Math.abs(x) > J.armL[0] * 0.92 ? [I.chest, x > 0 ? I.armL : I.armR, 0.6] : w.torso(x, y, 0)), (g) => {
    for (const [n, len, r0, r1, y0, tone] of [[24, 0.21, 0.3, 1.0, J.neck[1] - 0.03, 0.4], [20, 0.13, 0.12, 0.72, J.neck[1] + 0.004, 0.58]] as const) for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.5) / n) * TAU
      const L = len * lerp(0.85, 1.15, rng())
      const at = (r: number, y: number): V3 => [Math.sin(a) * (0.055 + r * (wide - 0.04)), y, Math.cos(a) * (0.055 + r * lerp(0.105, 0.14, b)) - 0.006]
      const c = rng() < 0.35 ? green : rng() < 0.6 ? dry : o.main
      const e = at(r1, 0)
      g.strand([at(r0, y0), at((r0 + r1) * 0.55, y0 - 0.028), [e[0], y0 - 0.1 - Math.abs(Math.sin(a)) * 0.01, e[2]], [e[0] * 1.05, y0 - 0.1 - L, e[2] * 1.08]], 0.03, ramp(c, tone - 0.08), ramp(c, tone + 0.14), { flat: 0.3, n: 5, up: [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4], root: 0.75 })
    }
    const ring = (y: number, q: number): V3[] => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * TAU) * lerp(0.078, 0.1, b) * q, y, Math.cos((i / 12) * TAU) * lerp(0.076, 0.095, b) * q - 0.008])
    const y = J.neck[1] + 0.012
    sh.band(g, [ring(y + 0.02, 0.9), ring(y + 0.014, 1.12), ring(y - 0.014, 1.16), ring(y - 0.02, 0.98)], brushed(ramp(o.main, 0.3), { k: 0.25 }))
  }, 20)
  for (const s of SIDES) f.part(w.arm(s), (g) => {
    const y = J.foreL[1] - 0.09
    hoop(sh, g, (yy, out) => sh.arm(s, yy, out), y, y - 0.1, 0.016, brushed(ramp(o.main, 0.4), { k: 0.25 }), 0.006, 0.002)
  }, 34)
}

/** Hide clothes of someone who works in them: tunic, belt, one hard shoulder, tall boots. */
function leather(f: Figure, sh: Shape, w: Weights, o: Wear, caped: boolean) {
  const { J, b } = sh
  const cloth = mix(C(0x4d4152), o.trim, 0.25)
  const shirt = C(0xd8c7ae)
  const strap = mix(LEATHER, o.trim, 0.3)
  const edge = mix(o.main, C(0xf6e4c0), 0.62)
  const waist = J.spine[1] - 0.02
  const top = J.neck[1] - 0.015
  const hipY = J.legL[1]
  // Trousers and boots.
  f.part((x, y) => [I.hips, x > 0 ? I.legL : I.legR, 0.6 * smoothstep(hipY + 0.02, hipY - 0.08, y)], (g) => g.grid(sh.torsoRows(waist, hipY - 0.045, 0.013, 1), brushed(cloth, { from: 0.3, to: hipY, k: 0.18 }), { loop: true, cap: [false, true] }), 38)
  for (const s of SIDES) {
    f.part(w.leg(s), (g) => g.grid(sh.legRows(s, hipY + 0.04, 0.3, (y) => lerp(0.018, 0.012, clamp((y - 0.4) / 0.4))), brushed(cloth, { from: 0.3, to: hipY, k: 0.18 }), { loop: true }), 38)
    boot(f, sh, w, s, { top: J.shinL[1] - 0.06, main: strap, cuff: o.trim, sole: C(0x2e2430), cap: ramp(strap, 0.3) })
    f.part(w.leg(s), (g) => {
      for (const y of [0.17, 0.27]) hoop(sh, g, (yy, out) => sh.leg(s, yy, out), y + 0.012, y - 0.014, 0.026, brushed(ramp(strap, 0.24), { k: 0.24 }), 0.005, 0.012)
    }, 34)
  }
  // Tunic with a hem that follows the legs.
  f.part(w.torso, (g) => {
    g.grid(sh.torsoRows(top, waist, (y) => lerp(0.024, 0.02, (y - waist) / (top - waist)), 0.55), brushed(o.main, { from: waist, to: top, k: 0.18 }), { loop: true })
    // Darker panels at the sides, sewn on with a pale seam.
    for (const k of [1, -1]) g.plate((u, v) => sh.on(k * lerp(0.3, 0.86, u), lerp(top - 0.18, waist + 0.01, v), 0.029, 0.55), [0, lerp(waist, top, 0.4), 0], { nu: 4, nv: 5, main: brushed(strap, { from: waist, to: top, k: 0.2 }), rim: brushed(edge, { k: 0.2 }), ru: 0.07, rv: 0.05, lift: 0.003, thick: 0.006 })
    // The opening at the neck, shirt under it, laced.
    const v = (u: number, y: number, out: number) => sh.on(u, y, out, 0.55)
    g.face([v(-0.12, top - 0.004, 0.027), v(0.12, top - 0.004, 0.027), v(0.02, top - 0.17, 0.0275), v(-0.02, top - 0.17, 0.0275)], ramp(shirt, 0.62), [0, top, 0])
    for (const k of [-1, 1]) {
      const p = [v(k * 0.13, top, 0.026), v(k * 0.075, top - 0.09, 0.028), v(k * 0.02, top - 0.18, 0.028)]
      g.loft(p.map((q) => ({ p: q, r: [0.012, 0.007] as [number, number] })), 5, ramp(edge, 0.52), { along: true, flat: true })
    }
    for (let i = 0; i < 3; i++) {
      const y = top - 0.05 - i * 0.042
      const q = v(0, y, 0.036)
      g.move(q[0], q[1], q[2], () => g.box(0.07 - i * 0.016, 0.008, 0.008, ramp(LEATHER, 0.36), 0.002, true), 0, 0, i % 2 ? 0.3 : -0.3)
    }
  }, 40)
  f.part(legsW(0.92, waist + 0.01, hipY - 0.09), (g) => {
    // Four panels, split at the front, the back and the sides.
    const low = J.shinL[1] + lerp(0.2, 0.19, b)
    for (const [u0, u1] of [[0.03, 0.49], [0.51, 0.97], [1.03, 1.49], [1.51, 1.97]]) {
      g.plate((u, v) => {
        const y = lerp(waist + 0.01, low + 0.02 * Math.sin(u * Math.PI), v)
        const p = sh.on(lerp(u0, u1, u), Math.max(y, hipY - 0.02), 0.024 + Math.sqrt(v) * 0.062, 1)
        // Wide enough at the sides for the thighs beneath it.
        return [p[0] * (1 + 0.14 * Math.sqrt(v)), y, p[2] * (p[2] < 0 ? 1 - 0.13 * v : 1)]
      }, [0, 0.8, 0], { nu: 3, nv: 3, main: brushed(o.main, { from: low, to: waist, k: 0.2 }), rim: brushed(edge, { k: 0.2 }), ru: 0.09, rv: 0.12, sides: [true, true, false, true], lift: 0.004, thick: 0.012 })
    }
  }, 30)
  // Belt, buckle, pouch, and a strap across the chest.
  f.part(only('hips'), (g) => {
    const ring = (y: number, out: number) => sh.around(y, out, 1)
    hoop(sh, g, ring, waist + 0.028, waist - 0.034, 0.036, brushed(strap, { k: 0.26 }), 0.007, 0.016)
    const p = sh.on(0, waist, 0.04, 1)
    g.finish(0.8, 0, () => g.move(0, waist - 0.003, p[2] + 0.004, () => {
      g.box(0.072, 0.066, 0.016, brushed(GOLD, { k: 0.26 }), 0.012, true)
      g.move(0, 0, 0.007, () => g.box(0.036, 0.032, 0.01, ramp(strap, 0.16), 0.006, true))
    }))
    const q = sh.on(-0.5, waist - 0.05, 0.05, 1)
    g.move(q[0], q[1], q[2], () => {
      g.box(0.09, 0.09, 0.055, brushed(strap, { k: 0.24 }), 0.016, true)
      g.move(0, 0.026, 0.012, () => g.box(0.098, 0.044, 0.05, brushed(ramp(strap, 0.66), { k: 0.24 }), 0.014, true))
      g.finish(0.7, 0, () => g.move(0, 0.008, 0.04, () => g.box(0.016, 0.02, 0.008, GOLD, 0.004, true)))
    }, Math.atan2(q[0], q[2]))
  }, 34)
  f.part(w.torso, (g) => {
    const pts = curve([sh.on(-0.52, waist + 0.02, 0.03, 0.55), sh.on(-0.22, lerp(waist, top, 0.36), 0.034, 0.55), sh.on(0.12, lerp(waist, top, 0.7), 0.034, 0.55), sh.on(0.4, top - 0.015, 0.032, 0.55), [J.armL[0] * 0.62, J.armL[1] + 0.062, 0], sh.on(0.66, top - 0.03, 0.034, 0.55), sh.on(0.95, lerp(waist, top, 0.62), 0.034, 0.55), sh.on(1.3, lerp(waist, top, 0.25), 0.032, 0.55), sh.on(1.48, waist + 0.02, 0.03, 0.55)], 22)
    const rows = pts.map((p, i) => {
      const n = Math.hypot(p[0], p[2]) || 1
      const a = pts[Math.max(0, i - 1)]
      const c = pts[Math.min(pts.length - 1, i + 1)]
      const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
      const out = new THREE.Vector3(p[0] / n, i > 8 && i < 13 ? 1.4 : 0.1, p[2] / n).normalize()
      const s = new THREE.Vector3().crossVectors(d, out).normalize().multiplyScalar(0.021)
      return [[1, 0], [0.8, 0.008], [-0.8, 0.008], [-1, 0]].map(([k, u]) => [p[0] + s.x * k + out.x * u, p[1] + s.y * k + out.y * u, p[2] + s.z * k + out.z * u] as V3)
    })
    g.grid(rows, brushed(ramp(strap, 0.36), { k: 0.24 }), { mid: [0, lerp(waist, top, 0.5), 0] })
  }, 30)
  // Collar, scarf, or a ring of fur.
  f.part(w.torso, (g) => {
    if (o.fur) {
      const y = top + 0.012
      for (let r = 0; r < 2; r++) tufts(g, (t) => {
        const a = t * TAU
        const d: V3 = [Math.sin(a), 0.35, Math.cos(a)]
        const q = lerp(0.105, 0.14, b) + r * 0.028
        return { p: [Math.sin(a) * q, y - r * 0.026, Math.cos(a) * q * 0.8 - 0.012], out: d, down: [Math.sin(a) * 0.55, -0.82, Math.cos(a) * 0.4] }
      }, 17, 0.12, 0.034, o.trim, mix(o.main, C(0xffffff), 0.45), 31 + r, 0.8)
    } else {
      const ring = (y: number, q: number, dz = 0): V3[] => Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * TAU
        return [Math.sin(a) * lerp(0.088, 0.112, b) * q, y + Math.cos(a) * -0.016, Math.cos(a) * lerp(0.082, 0.1, b) * q - 0.01 + dz]
      })
      const red = C(0xab3a2b)
      g.grid([ring(top - 0.012, 1.24, 0.006), ring(top + 0.022, 1.3, 0.008), ring(top + 0.05, 1.08), ring(top + 0.056, 0.92), ring(top + 0.03, 0.84)], brushed(red, { k: 0.26 }), { loop: true })
      if (!caped) g.plate((u, v) => [lerp(-0.012, 0.055, u) + v * 0.03, top + 0.012 - v * 0.17, sh.on(0.12, top - 0.02 - v * 0.14, 0.046 - v * 0.014, 0.6)[2] + 0.004], [0, top, -0.1], { nu: 2, nv: 3, main: brushed(red, { from: top - 0.16, to: top, k: 0.2 }), thick: 0.007 })
    }
  }, 34)
  for (const s of SIDES) {
    f.part(w.arm(s), (g) => {
      // Sleeve, then a hard cuff with a lace, then the glove.
      const cut = J.foreL[1] + 0.05
      g.grid(sh.armRows(s, sh.armT[0][0], J.handL[1] + 0.02, (y) => (y > cut ? 0.02 : 0.013)), (x, y, z, nx, ny, nz) => (brushed(y > cut - 0.01 ? o.main : shirt, { k: 0.2 }) as (...a: number[]) => THREE.Color)(x, y, z, nx, ny, nz), { loop: true, cap: [true, false] })
      const ring = (yy: number, out: number) => sh.arm(s, yy, out)
      hoop(sh, g, ring, cut + 0.016, cut - 0.018, 0.031, brushed(edge, { k: 0.24 }), 0.006, 0.012)
      const [y0, y1] = [J.foreL[1] - 0.065, J.handL[1] + 0.02]
      sh.band(g, [ring(y0 + 0.004, 0.012), ring(y0, 0.034), ring(y0 - 0.035, 0.028), ring(y1 + 0.02, 0.021), ring(y1, 0.026), ring(y1 - 0.004, 0.01)], brushed(strap, { from: y1, to: y0, k: 0.24 }))
      for (const t of [0.3, 0.68]) hoop(sh, g, ring, lerp(y0, y1, t) + 0.01, lerp(y0, y1, t) - 0.012, lerp(0.036, 0.03, t), brushed(ramp(strap, 0.2), { k: 0.2 }), 0.004, 0.02)
    }, 38)
    f.part(only(`hand${s}`), (g) => hand(g, sideOf(s), J.armL[0] * sideOf(s), J.handL[1], lerp(0.95, 1.14, b), (_x, y, _z, _nx, ny) => ramp(strap, (y < J.handL[1] - 0.075 ? 0.66 : 0.4) + ny * 0.2), ramp(strap, 0.5)))
  }
  // One hard shoulder, on the side that takes the blows.
  shoulder(f, sh, 'L', { main: brushed(ramp(strap, 0.52), { k: 0.24 }), rim: brushed(edge, { k: 0.24 }), size: 0.94, lames: 2, shine: 0.12, shineRim: 0 })
}

/** A cupped shoulder guard of overlapping plates. */
function shoulder(f: Figure, sh: Shape, s: Side, o: { main: Paint; rim: Paint; size: number; lames: number; shine: number; shineRim: number; crest?: Paint; spike?: Paint }) {
  const { J, b } = sh
  const k = sideOf(s)
  const m = lerp(0.86, 1.06, b) * o.size
  const cx = J.armL[0] + 0.006
  const cy = J.armL[1] + 0.004
  const at = (turn: number, th: number, grow: number, drop: number): V3 => {
    // turn: 0 outwards, towards the front when positive. th: 0 on top, a quarter turn at the side.
    const r: V3 = [0.128 * m + grow, 0.118 * m + grow, 0.142 * m + grow]
    const st = Math.sin(th)
    return [k * (cx - 0.022 * (1 - st) + Math.cos(turn) * st * r[0]), cy + Math.cos(th) * r[1] - drop, Math.sin(turn) * st * r[2]]
  }
  f.part(share('chest', `arm${s}`, 0.62), (g) => {
    g.finish(o.shine, 0, () => {
      for (let i = o.lames; i >= 1; i--) {
        const [t0, t1] = [1.2, 1.66]
        g.plate((u, v) => at(lerp(-1.5, 1.5, u), lerp(t0, t1, v), 0.0 - i * 0.004, i * 0.047 * m - 0.012), [k * cx, cy - 0.08, 0], { nu: 6, nv: 1, main: o.main, rim: o.rim, ru: 0.06, rv: 0.3, sides: [true, true, false, true], shineRim: o.shineRim, thick: 0.014, lift: 0.006 })
      }
      g.plate((u, v) => at(lerp(-1.78, 1.78, u), lerp(0.12, 1.42, v), 0.012, 0), [k * cx, cy - 0.03, 0], { nu: 7, nv: 3, main: o.main, rim: o.rim, ru: 0.055, rv: 0.13, shineRim: o.shineRim, thick: 0.018, lift: 0.008 })
      if (o.crest) crest(g, (x, y) => at(-x * 0.42, 0.86 - y * 0.34, 0.0165, 0), o.crest, [k * cx, cy - 0.03, 0])
      if (o.spike) {
        const p = at(0, 0.62, 0.01, 0)
        g.strand([p, [p[0] + k * 0.03, p[1] + 0.05, 0], [p[0] + k * 0.036, p[1] + 0.115, 0]], 0.03, C(0xe8dcc4), C(0xb59a78), { flat: 1, n: 3, up: [0, 0, 1], root: 1 })
      }
    })
  }, 36)
}

/** Plates and their edges, by the metal they were beaten from. */
const METALS: Partial<Record<ItemId, [THREE.Color, THREE.Color]>> = { copper: [C(0xb8683c), C(0xf0c790)], gold: [C(0xd8911c), C(0xfff0b0)], frostIron: [C(0x6a8fd6), C(0xeef9ff)] }

/** Full plate: dark cloth beneath, coloured steel, pale trim, a strip of cloth with the island's mark. */
function plate(f: Figure, sh: Shape, w: Weights, o: Wear) {
  const { J, b } = sh
  const main = o.dyed ? o.main : METALS[o.of]?.[0] ?? C(0x5c5a86)
  const trimC = METALS[o.of]?.[1] ?? STEEL
  const field = brushed(main, { k: 0.26 })
  const trim = brushed(trimC, { k: 0.24, at: 0.54 })
  const under = brushed(DARK, { k: 0.2 })
  const cloth = C(0xb5322a)
  const waist = J.spine[1] - 0.012
  const top = J.neck[1] - 0.012
  const hipY = J.legL[1]
  const SH = 0.85
  const steel = { shineRim: 0.75, lift: 0.0075, thick: 0.016 }

  f.part(w.torso, (g) => g.grid(sh.torsoRows(J.neck[1] + 0.05, hipY - 0.06, 0.012, 1), under, { loop: true, cap: [true, true] }), 40)
  // Chest and back.
  const bulge = (y: number) => 0.03 + 0.018 * Math.sin(clamp((y - waist) / (top - waist)) * Math.PI * 0.94)
  f.part(w.torso, (g) => g.finish(SH, 0, () => {
    for (const k of [1, -1]) {
      g.plate((u, v) => {
        const y = lerp(top + 0.004 - 0.045 * (1 - u) ** 2, waist + 0.055 - 0.03 * (1 - u), v)
        const p = sh.on(k * u * 0.6, y, bulge(y), 0.9)
        return [p[0], y, p[2] + (1 - u) ** 2 * 0.02]
      }, [0, lerp(waist, top, 0.5), 0], { nu: 4, nv: 4, main: field, rim: trim, ru: 0.1, rv: 0.09, ...steel })
      g.plate((u, v) => {
        const y = lerp(top + 0.012, waist + 0.05, v)
        return sh.on(k * lerp(1, 0.52, u), y, bulge(y) * 0.92, 0.9)
      }, [0, lerp(waist, top, 0.5), 0], { nu: 3, nv: 3, main: field, rim: trim, ru: 0.1, rv: 0.08, ...steel })
    }
    // Bands over the belly.
    for (let i = 0; i < 2; i++) {
      const y = waist + 0.052 - i * 0.034
      g.plate((u, v) => sh.on(u * 2, y - v * 0.042, 0.034 - i * 0.003 - v * 0.004, 1), [0, y, 0], { nu: 12, nv: 1, main: field, rim: trim, rv: 0.34, sides: [false, false, false, true], ...steel })
    }
  }), 34)
  // A collar that stands up around the neck.
  f.part(w.torso, (g) => g.finish(SH, 0, () => {
    const rx = lerp(0.098, 0.124, b)
    g.plate((u, v) => {
      const a = (u - 0.5) * 2 * 2.5
      const q = lerp(1, 0.93, v)
      return [Math.sin(a) * rx * q, lerp(top + 0.092 - Math.cos(a) * 0.026, top - 0.012 - Math.cos(a) * 0.02, v), Math.cos(a) * rx * 0.98 * q - 0.004 + (Math.abs(a) < 0.5 ? 0.012 * (1 - Math.abs(a) * 2) : 0)]
    }, [0, top + 0.03, 0], { nu: 8, nv: 2, main: field, rim: trim, ru: 0.05, rv: 0.2, ...steel })
  }), 34)

  // Belt, then plates that hang over the thighs, and the strip of cloth.
  f.part(only('hips'), (g) => {
    hoop(sh, g, (y, out) => sh.around(y, out, 1), waist - 0.004, waist - 0.056, 0.042, brushed(C(0x4a2f2a), { k: 0.24 }), 0.007, 0.012)
    const p = sh.on(0, waist - 0.03, 0.05, 1)
    g.finish(0.9, 0, () => g.move(0, waist - 0.03, p[2], () => g.hull([[-0.044, 0, 0], [0.044, 0, 0], [0, 0.044, 0], [0, -0.044, 0], [-0.026, 0, 0.016], [0.026, 0, 0.016], [0, 0.026, 0.016], [0, -0.026, 0.016]], brushed(GOLD, { k: 0.26 }))))
  }, 34)
  for (const s of SIDES) {
    const k = sideOf(s)
    f.part(share('hips', `leg${s}`, 0.55), (g) => g.finish(SH, 0, () => {
      for (const [a0, a1, len, out] of [[0.22, 1.12, 0.25, 0.05], [1.18, 2.3, 0.2, 0.052]] as const) for (let i = 1; i >= 0; i--) {
        const L = len * 0.6
        g.plate((u, v) => {
          const y = waist - 0.05 - i * L * 0.72 - v * L * (1 - 0.18 * Math.abs(u - 0.5))
          const p = sh.on((k * lerp(a0, a1, u)) / Math.PI * 1.35, Math.max(y, hipY - 0.02), out + i * 0.012 + v * 0.02, 1)
          return [p[0], y, p[2]]
        }, [0, waist - 0.1, 0], { nu: 3, nv: 2, main: field, rim: trim, ru: 0.1, rv: 0.16, sides: [true, true, false, true], ...steel })
      }
    }), 34)
  }
  for (const back of [false, true]) f.part((x, y) => [I.hips, x > 0 ? I.legL : I.legR, 0.42 * smoothstep(waist, waist - 0.35, y)], (g) => {
    const low = J.shinL[1] - 0.05
    const half = lerp(0.066, 0.078, b)
    const z0 = sh.on(back ? 1 : 0, waist - 0.04, 0.046, 1)[2]
    const at = (u: number, v: number, out = 0): V3 => {
      const y = lerp(waist - 0.035, low - (u > 0.5 ? 1 - u : u) * -0.06, v)
      return [lerp(-half, half, u) * (1 + v * 0.35), y, (z0 + (back ? -1 : 1) * (Math.sin(v * 2.2) * 0.03 + 0.012 * Math.cos((u - 0.5) * 5) + out))]
    }
    g.plate((u, v) => at(u, v), [0, 0.8, 0], { nu: 4, nv: 5, main: brushed(cloth, { from: low, to: waist, k: 0.24 }), rim: brushed(BONE, { k: 0.2 }), ru: 0.11, rv: 0.05, sides: [true, true, false, true], lift: 0.002, thick: 0.007 })
    if (!back) crest(g, (x, y) => at(0.5 + x * 0.34, 0.5 - y * 0.15, 0.0125), brushed(BONE, { k: 0.1 }), [0, 0.8, 0])
  }, 30)

  for (const s of SIDES) {
    const k = sideOf(s)
    shoulder(f, sh, s, { main: field, rim: trim, size: 1.04, lames: 2, shine: SH, shineRim: 0.75, crest: s === 'L' ? brushed(trimC, { k: 0.1, at: 0.62 }) : undefined })
    f.part(w.arm(s), (g) => g.grid(sh.armRows(s, J.armL[1] + 0.02, J.handL[1], 0.012), under, { loop: true }), 40)
    f.part(only(`arm${s}`), (g) => g.finish(SH, 0, () => g.plate((u, v) => sh.armAt(s, lerp(-1.1, 4.0, u), lerp(J.foreL[1] + 0.15, J.foreL[1] + 0.045, v), 0.024), [k * J.armL[0], J.foreL[1] + 0.1, 0], { nu: 6, nv: 1, main: field, rim: trim, ru: 0.07, rv: 0.2, ...steel })), 34)
    f.part(only(`fore${s}`), (g) => g.finish(SH, 0, () => {
      const X = k * J.armL[0]
      // Elbow with a wing, and a flared cuff.
      g.move(X, J.foreL[1], -0.01, () => g.hull(([[0, 0.052, -0.062], [0.05, 0, -0.07], [-0.05, 0, -0.07], [0, -0.052, -0.062], [0, 0, -0.1], [0.07 * k, 0.03, -0.01], [0.07 * k, -0.03, -0.01], [0.088 * k, 0, -0.045], [-0.055 * k, 0.03, -0.02], [-0.055 * k, -0.03, -0.02]] as V3[]).map(([x, y, z]) => [x * 1.05, y, z] as V3), trim))
      const [y0, y1] = [J.foreL[1] - 0.045, J.handL[1] + 0.012]
      g.plate((u, v) => sh.armAt(s, u * TAU + 2.6, lerp(y0, y1, v), lerp(0.034, 0.03, v) - 0.012 * Math.sin(v * Math.PI) + 0.016 * (1 - v) ** 3), [X, (y0 + y1) / 2, 0], { nu: 8, nv: 3, main: field, rim: trim, rv: 0.13, sides: [false, false, true, true], ...steel })
    }), 34)
    f.part(only(`hand${s}`), (g) => g.finish(0.6, 0, () => {
      const X = k * J.armL[0]
      const y = J.handL[1]
      g.plate((u, v) => {
        const a = lerp(-1.75, 1.75, u)
        return [X + k * (0.004 + Math.cos(a) * lerp(0.05, 0.034, v)), y + lerp(0.012, -0.07, v), Math.sin(a) * lerp(0.058, 0.054, v)]
      }, [X, y - 0.03, 0], { nu: 5, nv: 2, main: field, rim: trim, ru: 0.08, rv: 0.16, sides: [false, false, true, true], ...steel })
      hand(g, k, X, y, lerp(1, 1.18, b), brushed(mix(DARK, trimC, 0.42), { k: 0.24 }), brushed(mix(DARK, trimC, 0.6), { k: 0.24 }))
    }), 30)
    // Legs.
    f.part(w.leg(s), (g) => g.grid(sh.legRows(s, hipY + 0.04, 0.12, 0.012), under, { loop: true }), 40)
    const X = k * J.legL[0]
    f.part(only(`leg${s}`), (g) => g.finish(SH, 0, () => g.plate((u, v) => sh.legAt(s, lerp(-1.5, 2.3, u), lerp(J.shinL[1] + 0.27, J.shinL[1] + 0.06, v), 0.026), [X, J.shinL[1] + 0.2, 0], { nu: 5, nv: 2, main: field, rim: trim, ru: 0.08, rv: 0.12, ...steel })), 34)
    f.part(only(`shin${s}`), (g) => g.finish(SH, 0, () => {
      const y = J.shinL[1]
      g.move(X, y, 0.0, () => g.hull(([[0, 0.085, 0.082], [0.06, 0.02, 0.07], [-0.06, 0.02, 0.07], [0, -0.075, 0.084], [0, 0.012, 0.122], [0.096 * k, 0.03, 0.012], [0.096 * k, -0.022, 0.012], [0.112 * k, 0.034, -0.02], [-0.076 * k, 0.02, 0.01], [-0.076 * k, -0.02, 0.01], [0.044, 0.055, 0.074], [-0.044, 0.055, 0.074]] as V3[]).map(([a, c, d]) => [a * lerp(0.9, 1, b), c, d * lerp(0.9, 1, b)] as V3), trim))
      g.plate((u, v) => sh.legAt(s, u * TAU + Math.PI, lerp(y - 0.055, 0.13, v), 0.024 + 0.012 * v ** 3 + (Math.cos(u * TAU + Math.PI) > 0.9 ? 0.008 : 0)), [X, 0.3, 0], { nu: 8, nv: 3, main: field, rim: trim, rv: 0.08, sides: [false, false, true, true], ...steel })
    }), 34)
    boot(f, sh, w, s, { top: 0.16, main, cuff: trimC, sole: C(0x2a2434), shine: SH, pointed: true, fold: false, cap: trimC })
  }
}

/** Someone who lives off the mountain: a mantle of fur and bone, straps, a long dark cloth. */
function fur(f: Figure, sh: Shape, w: Weights, o: Wear) {
  const { J, b } = sh
  const coat = mix(o.main, C(0xcdb894), 0.25)
  const tip = mix(o.main, C(0xf6ecd8), 0.72)
  const strap = LEATHER
  const night = C(0x3a2f3c)
  const waist = J.spine[1] - 0.03
  const top = J.neck[1]
  // Straps that cross, with a ring of bone where they meet.
  f.part(w.torso, (g) => {
    for (const k of [1, -1]) {
      const pts = curve([sh.on(-0.5 * k, waist + 0.03, 0.01, 0.4), sh.on(-0.26 * k, lerp(waist, top, 0.36), 0.014, 0.6), sh.on(0, lerp(waist, top, 0.58), 0.015, 0.8), sh.on(0.3 * k, lerp(waist, top, 0.82), 0.014, 0.5), [J.armL[0] * 0.6 * k, J.armL[1] + 0.05, 0.02], sh.on(0.72 * k, J.armL[1] - 0.01, 0.014, 0.5), sh.on(1.02 * k, lerp(waist, top, 0.5), 0.014, 0.5), sh.on(1.4 * k, waist + 0.05, 0.012, 0.5)], 18)
      const rows = pts.map((p, i) => {
        const n = Math.hypot(p[0], p[2]) || 1
        const a = pts[Math.max(0, i - 1)]
        const c = pts[Math.min(pts.length - 1, i + 1)]
        const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
        const out = new THREE.Vector3(p[0] / n, i > 7 && i < 12 ? 1.4 : 0.1, p[2] / n).normalize()
        const e = new THREE.Vector3().crossVectors(d, out).normalize().multiplyScalar(0.024)
        return [[1, -0.004], [0.8, 0.008], [-0.8, 0.008], [-1, -0.004]].map(([q, u]) => [p[0] + e.x * q + out.x * u, p[1] + e.y * q + out.y * u, p[2] + e.z * q + out.z * u] as V3)
      })
      g.grid(rows, brushed(ramp(strap, 0.44), { k: 0.24 }), { mid: [0, lerp(waist, top, 0.5), 0] })
    }
    const c = sh.on(0, lerp(waist, top, 0.58), 0.028, 0.8)
    g.move(c[0], c[1], c[2], () => {
      g.hull(Array.from({ length: 8 }, (_, i) => [Math.sin((i / 8) * TAU) * 0.04, Math.cos((i / 8) * TAU) * 0.04, 0] as V3).concat(Array.from({ length: 8 }, (_, i) => [Math.sin((i / 8) * TAU) * 0.03, Math.cos((i / 8) * TAU) * 0.03, 0.014] as V3)), brushed(BONE, { k: 0.26 }))
      g.hull([[0, 0.022, 0.014], [0.016, 0, 0.014], [0, -0.022, 0.014], [-0.016, 0, 0.014], [0, 0, 0.026]], C(0xb5322a))
    })
  }, 30)
  // Mantle: three rows of tufts, then teeth of bone.
  const wide = J.armL[0]
  f.part((x, y) => (Math.abs(x) > wide * 0.8 ? [I.chest, x > 0 ? I.armL : I.armR, 0.55 * smoothstep(wide * 0.8, wide * 1.1, Math.abs(x))] : w.torso(x, y, 0)), (g) => {
    const ell = (a: number, q: number, y: number): V3 => [Math.sin(a) * lerp(0.07, wide + lerp(0.052, 0.082, b), q), y - 0.12 * q ** 2.2 * Math.abs(Math.sin(a)) ** 3, Math.cos(a) * lerp(0.075, lerp(0.128, 0.165, b), q) - 0.012]
    const base = [0, 0.4, 0.75, 1].map((q) => Array.from({ length: 20 }, (_, i) => ell((i / 20) * TAU, q, top + 0.035 - q * 0.05)))
    g.grid(base, brushed(ramp(coat, 0.24), { k: 0.2 }), { loop: true, mid: [0, top - 0.35, 0] })
    for (const [q, y, n, L, wd, seed] of [[1, top - 0.018, 26, 0.2, 0.042, 3], [0.74, top + 0.004, 22, 0.17, 0.042, 4], [0.42, top + 0.03, 17, 0.13, 0.036, 5]] as const) tufts(g, (t) => {
      const a = t * TAU
      const p = ell(a, q, y)
      return { p, out: [Math.sin(a) * 0.75, 0.62, Math.cos(a) * 0.75], down: [Math.sin(a) * 0.52, -0.84, Math.cos(a) * 0.42] }
    }, n, L, wd, coat, tip, seed, 0.72)
  }, 22)
  for (const s of SIDES) {
    const k = sideOf(s)
    f.part(share('chest', `arm${s}`, 0.6), (g) => {
      for (const [a, h, L] of [[0.55, 0.0, 0.15], [0, 0.02, 0.2], [-0.55, 0.0, 0.14]]) {
        const p: V3 = [k * (wide + 0.018), J.armL[1] + 0.075 + h, a * 0.13]
        g.strand([p, [p[0] + k * L * 0.42, p[1] + L * 0.28, p[2] * 1.25], [p[0] + k * L * 0.62, p[1] + L * 0.92, p[2] * 1.4]], 0.026, C(0xcbb48e), C(0xf5ecda), { flat: 0.9, n: 4, up: [0, 0, 1], root: 1 })
      }
    }, 30)
    // Heavy bracers with bone edges, cloth round the hands.
    f.part(w.arm(s), (g) => {
      const ring = (yy: number, out: number) => sh.arm(s, yy, out)
      const [y0, y1] = [J.foreL[1] - 0.045, J.handL[1] + 0.012]
      sh.band(g, [ring(y0 + 0.004, 0.004), ring(y0, 0.036), ring(y0 - 0.05, 0.028), ring(y1 + 0.02, 0.022), ring(y1, 0.028), ring(y1 - 0.004, 0.004)], brushed(strap, { from: y1, to: y0, k: 0.24 }))
      hoop(sh, g, ring, y0 + 0.008, y0 - 0.02, 0.043, brushed(BONE, { k: 0.26 }), 0.006, 0.02)
      hoop(sh, g, ring, y1 + 0.02, y1 - 0.004, 0.033, brushed(BONE, { k: 0.26 }), 0.006, 0.014)
      for (const t of [0.34, 0.6]) hoop(sh, g, ring, lerp(y0, y1, t) + 0.009, lerp(y0, y1, t) - 0.011, lerp(0.037, 0.031, t), brushed(ramp(strap, 0.18), { k: 0.2 }), 0.004, 0.02)
    }, 36)
    boot(f, sh, w, s, { top: J.shinL[1] - 0.1, main: ramp(strap, 0.36), cuff: coat, sole: C(0x2a2026), fold: false })
    f.part(only(`shin${s}`), (g) => {
      const y = J.shinL[1]
      const X = k * J.legL[0]
      tufts(g, (t) => {
        const a = t * TAU
        const p = sh.legAt(s, a, y - 0.09, 0.014)
        return { p, out: [Math.sin(a) * k, 0.3, Math.cos(a)], down: [Math.sin(a) * k * 0.42, -0.9, Math.cos(a) * 0.42] }
      }, 13, 0.11, 0.032, coat, tip, 21, 0.7)
      // A knee of bone: brow, two eyes, two tusks.
      const m = lerp(0.88, 1.04, b)
      g.move(X, y + 0.005, 0.05, () => {
        g.hull(([[-0.052, 0.062, 0.012], [0.052, 0.062, 0.012], [0, 0.078, 0.03], [-0.064, 0.012, 0.004], [0.064, 0.012, 0.004], [0, 0.03, 0.06], [-0.03, -0.058, 0.024], [0.03, -0.058, 0.024], [0, -0.066, 0.04], [0, -0.02, 0.062]] as V3[]).map((p) => p.map((v) => v * m) as V3), brushed(BONE, { k: 0.28 }))
        for (const q of [-1, 1]) {
          g.face([[q * 0.012, 0.012, 0.0615], [q * 0.042, 0.026, 0.044], [q * 0.044, 0.002, 0.041], [q * 0.02, -0.006, 0.058]].map((p) => p.map((v) => v * m) as V3), C(0xd9641e), [0, 0, -0.1])
          g.strand([[q * 0.03 * m, -0.04 * m, 0.034 * m], [q * 0.06 * m, -0.056 * m, 0.05 * m], [q * 0.066 * m, -0.015 * m, 0.066 * m]], 0.011, BONE, C(0xfff6e6), { flat: 0.9, n: 3, root: 1 })
        }
      })
    }, 26)
  }
  // Broad belt with a horned buckle, long cloths before and behind.
  f.part(only('hips'), (g) => {
    const ring = (y: number, out: number) => sh.around(y, out, 1)
    hoop(sh, g, ring, waist + 0.036, waist - 0.05, 0.036, brushed(strap, { k: 0.26 }), 0.008, 0.01)
    hoop(sh, g, ring, waist + 0.044, waist + 0.026, 0.042, brushed(BONE, { k: 0.22 }), 0.005, 0.02)
    hoop(sh, g, ring, waist - 0.038, waist - 0.058, 0.042, brushed(BONE, { k: 0.22 }), 0.005, 0.02)
    const p = sh.on(0, waist, 0.044, 1)
    g.move(0, waist - 0.006, p[2], () => {
      g.finish(0.8, 0, () => g.hull([[-0.05, 0.03, 0], [0.05, 0.03, 0], [-0.036, -0.044, 0], [0.036, -0.044, 0], [0, 0.036, 0.022], [0, -0.05, 0.014], [-0.03, 0.0, 0.02], [0.03, 0, 0.02]], brushed(GOLD, { k: 0.28 })))
      for (const q of [-1, 1]) g.strand([[q * 0.042, 0.016, 0.008], [q * 0.088, 0.02, 0.014], [q * 0.1, 0.066, 0.016]], 0.015, C(0xc9b28c), C(0xf6ecda), { flat: 0.9, n: 3, up: [0, 0, 1], root: 1 })
    })
  }, 34)
  for (const back of [false, true]) f.part((x, y) => [I.hips, x > 0 ? I.legL : I.legR, 0.5 * smoothstep(waist, waist - 0.35, y)], (g) => {
    const low = J.shinL[1] - (back ? 0.2 : 0.1)
    const half = lerp(0.1, 0.12, b) * (back ? 1.25 : 1)
    const z0 = sh.on(back ? 1 : 0, waist - 0.04, 0.03, 1)[2]
    g.plate((u, v) => {
      const y = lerp(waist - 0.03, low + 0.05 * Math.sin(u * 9) * v, v)
      return [lerp(-half, half, u) * (1 + v * 0.16), y, z0 * (1 - 0.35 * Math.abs(u - 0.5) ** 1.5) + (back ? -1 : 1) * (Math.sin(v * 2.1) * 0.035 + 0.012 * Math.cos(u * 11))]
    }, [0, 0.8, 0], { nu: 6, nv: 5, main: brushed(night, { from: low, to: waist, k: 0.26 }), rim: brushed(C(0xc78a3c), { k: 0.2 }), ru: 0.06, rv: 0.05, sides: [true, true, false, true], lift: 0.002, thick: 0.008 })
  }, 30)
}

// ------------------------------------------------------------------------ heads

export function gearHead(f: Figure, b: number, o: Wear) {
  const { y: hy, s } = headAt(b)
  if (o.id === 'hat') f.part(only('head'), (g) => g.move(0, hy, 0, () => strawHat(g, o), 0, -0.1, 0.05, s), 30)
  else if (o.id === 'helm') f.part(only('head'), (g) => g.move(0, hy, 0, () => helm(g, b, o), 0, 0, 0, 1), 30)
  else if (o.id === 'skull') f.part(only('head'), (g) => g.move(0, hy, 0, () => skullHelm(g, b, o)), 28)
  else if (o.id === 'crown') f.part(only('head'), (g) => g.move(0, hy, 0, () => sunCrown(g, b, o)), 28)
  else hood(f, b, o)
}

function strawHat(g: Geo, o: Wear) {
  const n = 16
  const rng = mulberry(4)
  const wob = Array.from({ length: n }, () => rng() - 0.5)
  const ring = (r: number, y: number, w = 0): V3[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    return [Math.sin(a) * r * (1 + wob[i] * w * 0.5), y + wob[(i * 5) % n] * w * 0.4, Math.cos(a) * r * 0.98 * (1 + wob[i] * w * 0.5) - 0.012]
  })
  const straw = (i: number, k: number) => ramp(o.main, 0.42 + ((i * 7 + k * 3) % 5) * 0.07)
  g.grid([ring(0.285, 0.018, 0.1), ring(0.24, 0.045, 0.05), ring(0.17, 0.066), ring(0.112, 0.075), ring(0.106, 0.128), ring(0.09, 0.162), ring(0.05, 0.176)], straw, { loop: true, cells: true, cap: [false, true], mid: [0, -0.12, 0] })
  g.grid([ring(0.285, 0.018, 0.1), ring(0.28, 0.008, 0.1), ring(0.2, 0.034), ring(0.09, 0.05)], (_x, _y, _z, _nx, ny) => ramp(o.main, 0.2 + ny * 0.05), { loop: true, mid: [0, 0.6, 0] })
  g.grid([ring(0.114, 0.076), ring(0.119, 0.082), ring(0.1155, 0.108), ring(0.109, 0.112)], brushed(C(0xa93628), { k: 0.24 }), { loop: true })
  // A gull's feather in the band.
  g.strand([[0.1, 0.088, -0.05], [0.135, 0.15, -0.09], [0.125, 0.22, -0.15]], 0.018, C(0xf4ece0), C(0x5b5468), { flat: 0.25, n: 4, up: [1, 0, 0.5], root: 0.4 })
}

/** Closed helm: a keel over the crown, a beaked visor, and a long plume. */
function helm(g: Geo, b: number, o: Wear) {
  const { s } = headAt(b)
  const main = METALS[o.of]?.[0] ?? C(0x5c5a86)
  const trimC = METALS[o.of]?.[1] ?? STEEL
  const plume = o.dyed ? o.main : C(0xc2281f)
  const field = brushed(main, { k: 0.26 })
  const trim = brushed(trimC, { k: 0.24, at: 0.54 })
  const opt = { shineRim: 0.75, lift: 0.006, thick: 0.012 }
  const at = (a: number, y: number, out: number): V3 => {
    // A rounder, simpler head than the one inside.
    const t = clamp((y + 0.13) / 0.27)
    const r = Math.sqrt(Math.max(0.0004, 1 - clamp((t - 0.42) / 0.58) ** 2.2))
    const taper = lerp(0.9, 1, clamp(t / 0.34))
    return [Math.sin(a) * (0.094 + out) * r * taper * s, y * s, (Math.cos(a) * (0.116 + out) * r * taper - 0.008) * s]
  }
  const mid: V3 = [0, 0, 0]
  g.grid([-0.125, -0.02, 0.06, 0.115].map((y) => Array.from({ length: 14 }, (_, i) => at((i / 14) * TAU, y, 0.002))), brushed(C(0x1c1826), { k: 0.1 }), { loop: true })
  g.finish(0.85, 0, () => {
    for (const k of [1, -1]) g.plate((u, v) => {
      const a = k * lerp(0, Math.PI, u)
      const y = lerp(0.138, u > 0.42 ? -0.128 : lerp(0.045, -0.128, clamp((u - 0.26) / 0.16)), v)
      return at(a, y, 0.014)
    }, mid, { nu: 8, nv: 4, main: field, rim: trim, ru: 0.05, rv: 0.11, sides: [false, false, false, true], ...opt })
    // Keel.
    g.grid(Array.from({ length: 9 }, (_, i) => {
      const t = i / 8
      const a = lerp(-1.05, 1.62, t)
      const r = 0.128 + 0.018 * Math.sin(t * Math.PI)
      const [cy, cz] = [Math.cos(a) * r + 0.012, -Math.sin(a) * r * 0.98 - 0.008]
      const [ly, lz] = [Math.cos(a) * (r - 0.03) + 0.012, -Math.sin(a) * (r - 0.03) * 0.98 - 0.008]
      return [[0.013, ly, lz], [0.0055, cy, cz], [-0.0055, cy, cz], [-0.013, ly, lz]].map(([x, y, z]) => [x * s, y * s, z * s] as V3)
    }), trim, { mid: [0, 0, 0] })
    // Visor: comes to a beak, with one long slit.
    const beak = (a: number, v: number) => 0.024 + 0.05 * Math.max(0, 1 - Math.abs(a) / 0.95) ** 1.1 * Math.sin(clamp(v * 1.02 + 0.1) * Math.PI) ** 0.8
    const vis = (a: number, v: number, out = 0): V3 => at(a, lerp(0.05, -0.122, v), beak(a, v) + out)
    for (const k of [1, -1]) {
      g.plate((u, v) => vis(k * u * 1.36, v * 0.2), mid, { nu: 5, nv: 1, main: trim, sides: [false, true, true, true], ...opt })
      g.plate((u, v) => vis(k * u * 1.36, lerp(0.31, 1, v)), mid, { nu: 5, nv: 3, main: field, rim: trim, ru: 0.09, rv: 0.12, sides: [false, true, true, true], ...opt })
      for (let i = 0; i < 3; i++) g.face([vis(k * (0.2 + i * 0.17), 0.56, 0.002), vis(k * (0.27 + i * 0.17), 0.56, 0.002), vis(k * (0.25 + i * 0.17), 0.78 - i * 0.04, 0.002), vis(k * (0.18 + i * 0.17), 0.78 - i * 0.04, 0.002)], C(0x1a1622), mid)
      g.move(k * 0.112 * s, 0.006, 0.008 * s, () => g.hull([[0, 0.026, 0], [0, -0.026, 0], [0, 0, 0.026], [0, 0, -0.026], [k * 0.014, 0.014, 0.01], [k * 0.014, -0.014, 0.01], [k * 0.014, 0.0, -0.016]], brushed(GOLD, { k: 0.28 })))
    }
    // Neck guard.
    g.plate((u, v) => {
      const a = u * TAU
      const q = lerp(0.1, 0.142, v)
      return [Math.sin(a) * q * 0.94 * s, lerp(-0.112, -0.158, v) * s, (Math.cos(a) * q - 0.006) * s]
    }, [0, 0.12, 0], { nu: 12, nv: 1, main: field, rim: trim, rv: 0.36, sides: [false, false, false, true], ...opt })
  })
  plumeOf(g, [0, 0.146 * s, -0.012 * s], plume, 1)
}
/** Feathers that rise and fall back. */
export function plumeOf(g: Geo, p: V3, c: THREE.Color, m: number) {
  g.finish(0.85, 0, () => g.move(...p, () => g.hull([[-0.014, 0, -0.014], [0.014, 0, -0.014], [0.014, 0, 0.014], [-0.014, 0, 0.014], [-0.01, 0.034, -0.01], [0.01, 0.034, -0.01], [0.01, 0.034, 0.01], [-0.01, 0.034, 0.01]], brushed(GOLD, { k: 0.3 }))))
  for (const [x, up, back, len, w, t] of [[0, 0.17, 0.05, 0.3, 0.032, 0.62], [0.03, 0.14, 0.08, 0.28, 0.028, 0.45], [-0.03, 0.145, 0.075, 0.29, 0.028, 0.75], [0.05, 0.095, 0.1, 0.24, 0.025, 0.3], [-0.05, 0.1, 0.1, 0.25, 0.025, 0.5], [0.0, 0.1, 0.13, 0.33, 0.03, 0.35], [0.022, 0.06, 0.12, 0.3, 0.026, 0.55], [-0.022, 0.06, 0.12, 0.31, 0.026, 0.2]] as const) {
    g.strand([[p[0], p[1] + 0.025, p[2]], [p[0] + x * 0.8 * m, p[1] + up * 0.85 * m, p[2] - back * 0.3 * m], [p[0] + x * 1.5 * m, p[1] + up * m, p[2] - back * 1.25 * m], [p[0] + x * 1.6 * m, p[1] + (up * 0.42 - 0.02) * m, p[2] - len * 0.78 * m], [p[0] + x * 1.3 * m, p[1] + (up * 0.05 - 0.08) * m, p[2] - len * m]], w * m, ramp(c, t * 0.6 + 0.1), ramp(c, t * 0.6 + 0.3), { flat: 0.4, n: 7, up: [x * 4, 1, 0], root: 0.35 })
  }
}

/** A curved horn with rings on it. */
export function horn(g: Geo, pts: V3[], r: number, c0: THREE.Color, c1: THREE.Color, n = 9, sides = 6) {
  const p = curve(pts, n)
  g.loft(p.map((q, i) => {
    const t = i / n
    return { p: q, r: r * (1 - t) ** 0.72 * (i % 2 ? 0.93 : 1.05) + 0.001, c: mix(c0, c1, t * 1.1 - 0.05 + (i % 2) * 0.06) }
  }), sides, c0, { along: true, flat: true, carry: true })
}

/** The small sun of the stag: a disc and its rays, facing +z. */
export function smallSun(g: Geo, p: V3, r: number, glow = 1) {
  const at = (a: number, q: number, z = 0): V3 => [Math.sin(a) * r * q, Math.cos(a) * r * q, z * r]
  const c: Paint = (_x, _y, _z, nx, ny, nz) => ramp(C(0xffa41c), 0.52 + ny * 0.18 + nx * 0.12 + Math.abs(nz) * 0.1)
  g.finish(0, glow, () => g.move(...p, () => {
    g.hull([...Array.from({ length: 10 }, (_, i) => at((i / 10) * TAU, 0.62)), ...[1, -1].flatMap((k) => Array.from({ length: 5 }, (_, i) => at((i / 5) * TAU + 0.3, 0.34, 0.2 * k)))], (x, y, z, ...n) => mix(C(0xfff0b4), (c as (...q: number[]) => THREE.Color)(x, y, z, ...n), Math.min(1, (Math.hypot(x, y) / (r * 0.62)) ** 1.5)))
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU
      g.hull([at(a - 0.19, 0.74), at(a + 0.19, 0.74), at(a, i % 2 ? 0.98 : 1.24), at(a, 0.82, 0.09), at(a, 0.82, -0.09)], c)
    }
  }))
}

/** A band of pale gold. Two horns rise from it, and between them hangs a small sun. */
function sunCrown(g: Geo, b: number, o: Wear) {
  const { s } = headAt(b)
  const rows = skullRows(b)
  const gold = o.dyed ? o.main : C(0xdf9c38)
  const on = (a: number, y: number, out: number) => onHead(rows, a, y * s, out * s)
  const N = 26
  const ring = (y: number, out: number): V3[] => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * TAU
    // It stands higher over the brow, and lower behind.
    return on(a, y + 0.007 * Math.cos(a), out)
  })
  g.finish(0.9, 0.06, () => {
    g.grid([ring(0.06, 0.02), ring(0.058, 0.03), ring(0.064, 0.034), ring(0.07, 0.031), ring(0.084, 0.031), ring(0.09, 0.034), ring(0.096, 0.03), ring(0.094, 0.018)], (i: number) => brushed(i === 1 || i === 5 ? mix(gold, C(0xfff0c0), 0.5) : gold, { k: 0.26 }), { loop: true, cells: true, mid: [0, 0.078 * s, 0] })
    // Leaves of gold along the band, larger towards the brow.
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.4
      const L = 0.044 - Math.abs(i - 4) * 0.005
      const [p, q, t] = [on(a, 0.088, 0.032), on(a, 0.088 + L * 0.5, 0.039), on(a, 0.09 + L, 0.03)]
      for (const k of [-1, 1]) g.face([p, on(a + k * 0.09, 0.088 + L * 0.42, 0.032), t, q], brushed(mix(gold, C(0xfff0c0), k > 0 ? 0.4 : 0.05), { k: 0.24 }), [0, 0.07 * s, 0])
    }
  })
  const q = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s]
  const [low, tip] = [mix(gold, C(0xb06a24), 0.3), C(0xfff2c4)]
  g.finish(0.5, 0.26, () => {
    for (const k of [1, -1]) {
      horn(g, [q(k * 0.09, 0.09, 0.03), q(k * 0.142, 0.17, 0.004), q(k * 0.168, 0.27, -0.012), q(k * 0.12, 0.385, 0.004)], 0.0195 * s, low, tip, 11, 6)
      horn(g, [q(k * 0.128, 0.15, 0.01), q(k * 0.196, 0.196, 0.03), q(k * 0.226, 0.264, 0.034)], 0.0135 * s, low, tip, 8, 6)
      horn(g, [q(k * 0.166, 0.25, -0.01), q(k * 0.226, 0.312, -0.028), q(k * 0.224, 0.386, -0.036)], 0.0125 * s, mix(low, tip, 0.35), tip, 8, 6)
      horn(g, [q(k * 0.1, 0.104, 0.03), q(k * 0.116, 0.142, 0.074), q(k * 0.1, 0.19, 0.094)], 0.0115 * s, low, tip, 7, 6)
    }
  })
  smallSun(g, q(0, 0.262, 0.012), 0.062 * s)
}

/** A great skull worn over the brow, with the horns still on it. */
function skullHelm(g: Geo, b: number, o: Wear) {
  const { s } = headAt(b)
  const rows = skullRows(b)
  const dark = C(0x2c2330)
  void rows
  const at = (a: number, y: number, out: number): V3 => {
    const t = clamp((y + 0.13) / 0.265)
    const r = Math.sqrt(Math.max(0.0004, 1 - clamp((t - 0.42) / 0.58) ** 2.2))
    return [Math.sin(a) * (0.09 + out) * r * s, y * s, (Math.cos(a) * (0.112 + out) * r - 0.01) * s]
  }
  const mid: V3 = [0, 0, 0]
  const bone = brushed(BONE, { k: 0.28 })
  // Leather cap with cheek pieces.
  for (const k of [1, -1]) g.plate((u, v) => {
    const a = k * lerp(0.2, Math.PI, u)
    const y0 = 0.136
    const y1 = u < 0.18 ? 0.04 : u < 0.42 ? lerp(0.03, -0.1, clamp((u - 0.18) / 0.1)) : -0.1
    return at(a, lerp(y0, y1, v), 0.012)
  }, mid, { nu: 8, nv: 4, main: brushed(dark, { k: 0.24 }), rim: brushed(C(0xc78a3c), { k: 0.24 }), ru: 0.05, rv: 0.1, sides: [false, false, false, true], lift: 0.004, thick: 0.01 })
  // The skull: brow ridge, long nose, hollow eyes.
  const q = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s]
  for (const k of [1, -1]) {
    g.face([q(0, 0.128, 0.052), q(k * 0.052, 0.112, 0.056), q(k * 0.07, 0.07, 0.086), q(0, 0.08, 0.126)], bone, mid)
    g.face([q(0, 0.08, 0.126), q(k * 0.07, 0.07, 0.086), q(k * 0.074, 0.044, 0.094), q(k * 0.02, 0.046, 0.137)], bone, mid)
    g.face([q(k * 0.052, 0.112, 0.056), q(k * 0.092, 0.082, 0.026), q(k * 0.098, 0.05, 0.034), q(k * 0.074, 0.044, 0.094), q(k * 0.07, 0.07, 0.086)], bone, mid)
    g.face([q(k * 0.02, 0.046, 0.137), q(k * 0.074, 0.044, 0.094), q(k * 0.066, 0.02, 0.092), q(k * 0.026, 0.016, 0.133)], (_x, _y, _z, _nx, ny) => ramp(BONE, 0.2 + ny * 0.1), mid)
    g.face([q(0, 0.08, 0.126), q(k * 0.02, 0.046, 0.137), q(k * 0.017, -0.012, 0.158), q(0, -0.014, 0.168)], bone, mid)
    g.face([q(k * 0.02, 0.046, 0.137), q(k * 0.034, 0.01, 0.128), q(k * 0.03, -0.018, 0.138), q(k * 0.017, -0.012, 0.158)], bone, mid)
    g.face([q(0, -0.014, 0.168), q(k * 0.017, -0.012, 0.158), q(k * 0.03, -0.018, 0.138), q(0, -0.026, 0.14)], (_x, _y, _z, _nx, ny) => ramp(BONE, 0.3 + ny * 0.1), [0, 0.05, 0.1])
    g.face([q(k * 0.074, 0.044, 0.094), q(k * 0.098, 0.05, 0.034), q(k * 0.094, 0.012, 0.03), q(k * 0.076, -0.014, 0.068), q(k * 0.066, 0.02, 0.092)], bone, mid)
    // Great horns, out, back and up.
    horn(g, [q(k * 0.074, 0.088, 0.02), q(k * 0.15, 0.118, 0.0), q(k * 0.228, 0.086, 0.008), q(k * 0.25, 0.018, 0.066), q(k * 0.2, 0.004, 0.138), q(k * 0.17, 0.052, 0.18)], 0.037 * s, C(0x7d654c), C(0xe9dbc0), 12, 6)
    g.strand([q(k * 0.028, 0.124, 0.05), q(k * 0.05, 0.176, 0.034), q(k * 0.046, 0.22, 0.0)], 0.015 * s, C(0xb59a78), C(0xf5ecda), { flat: 0.9, n: 3, up: [0, 0, 1], root: 1 })
  }
  g.finish(0.8, 0, () => g.move(...q(0, 0.1, 0.108), () => g.hull([[0, 0.02, 0], [0.016, 0, 0], [0, -0.02, 0.006], [-0.016, 0, 0], [0, 0, 0.018]], brushed(GOLD, { k: 0.3 }))))
  // Hair of the beast down the back.
  if (o.fur) tufts(g, (t) => {
    const a = lerp(1.9, Math.PI * 2 - 1.9, t)
    const p = at(a, -0.05, 0.016)
    return { p, out: [Math.sin(a), 0.2, Math.cos(a)], down: [Math.sin(a) * 0.3, -0.92, Math.cos(a) * 0.3] }
  }, 11, 0.13, 0.028, o.main, mix(o.main, C(0xffffff), 0.4), 8, 0.6)
}

/** Hood with a deep edge, a short cape on the shoulders, a point at the back. */
function hood(f: Figure, b: number, o: Wear) {
  const { y: hy, s } = headAt(b)
  const sh = new Shape(b)
  const J = sh.J
  const at = (a: number, y: number, out: number): V3 => {
    const t = clamp((y + 0.14) / 0.29)
    const r = Math.sqrt(Math.max(0.0004, 1 - clamp((t - 0.45) / 0.55) ** 2.4))
    const back = Math.max(0, -Math.cos(a))
    return [Math.sin(a) * (0.1 + out) * r * s, (y + back * 0.012) * s + hy, (Math.cos(a) * (0.118 + out) * r - 0.008 - back * 0.026 * clamp(t * 1.4)) * s]
  }
  const paint = brushed(o.main, { from: hy - 0.2, to: hy + 0.14, k: 0.22 })
  f.part((_x, y) => [I.head, I.chest, 0.85 * smoothstep(hy - 0.1, hy - 0.2, y)], (g) => {
    const mid: V3 = [0, hy, 0]
    const open = 0.92
    for (const k of [1, -1]) g.plate((u, v) => {
      // The edge of the hood runs from over the brow down to the chin.
      const y = lerp(0.15, -0.135, v)
      const edge = open * Math.sin(clamp(v * 1.06 + 0.02) * Math.PI) ** 0.55
      const a = lerp(edge, Math.PI, u)
      const p = at(k * a, y, 0.014 + (1 - u) ** 6 * 0.012)
      return [p[0], p[1], p[2] + (1 - u) ** 3 * 0.022 * s]
    }, mid, { nu: 6, nv: 6, main: paint, rim: brushed(o.trim, { k: 0.24 }), ru: 0.085, sides: [true, false, false, false], lift: 0.006, thick: 0.014 })
    g.strand([[0, hy + 0.1 * s, -0.1 * s], [0, hy + 0.072 * s, -0.19 * s], [0, hy - 0.03 * s, -0.235 * s]], 0.062 * s, ramp(o.main, 0.5), ramp(o.main, 0.3), { flat: 0.95, n: 4, up: [0, 1, 0.3], root: 1 })
    if (o.fur) for (const k of [-1, 1]) {
      // Ears still on the hide.
      const e = at(k * 0.62, 0.125, 0.012)
      g.hull([[e[0] - 0.026, e[1] - 0.014, e[2]], [e[0] + 0.026, e[1] - 0.014, e[2]], [e[0], e[1] - 0.01, e[2] - 0.03], [e[0] + k * 0.018, e[1] + 0.07, e[2] - 0.012]], brushed(o.trim, { k: 0.3 }))
      g.face([[e[0] - 0.014, e[1] - 0.006, e[2] + 0.004], [e[0] + 0.016, e[1] - 0.006, e[2] + 0.004], [e[0] + k * 0.014, e[1] + 0.045, e[2] - 0.003]], ramp(o.main, 0.75), [e[0], e[1], e[2] - 0.2])
    }
  }, 34)
  f.part((x, y) => (Math.abs(x) > J.armL[0] * 0.86 ? [I.chest, x > 0 ? I.armL : I.armR, 0.4] : [I.chest, I.neck, 0.3 * smoothstep(J.neck[1] - 0.02, J.neck[1] + 0.04, y)]), (g) => {
    const wide = J.armL[0] + lerp(0.03, 0.052, b)
    const ring = (q: number, y: number, dip = 0): V3[] => Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * TAU
      return [Math.sin(a) * lerp(0.085, wide, q), y - (Math.cos(a) > 0.8 ? dip : 0) - 0.055 * q ** 2 * Math.abs(Math.sin(a)) ** 3, Math.cos(a) * lerp(0.085, lerp(0.145, 0.182, b), q) - 0.01]
    })
    const y = J.neck[1]
    g.grid([ring(0.05, y + 0.06), ring(0.34, y + 0.026), ring(0.74, y - 0.02), ring(1, y - 0.075, 0.03)], brushed(o.main, { from: y - 0.1, to: y + 0.05, k: 0.22 }), { loop: true, mid: [0, y - 0.3, 0] })
    g.grid([ring(0.99, y - 0.066, 0.03), ring(1.05, y - 0.07, 0.03), ring(1.07, y - 0.1, 0.034), ring(1, y - 0.104, 0.034)], brushed(o.trim, { k: 0.24 }), { loop: true })
    g.finish(0.8, 0, () => g.move(0, y - 0.006, lerp(0.118, 0.142, b), () => g.hull([[-0.03, 0, 0], [0.03, 0, 0], [0, 0.026, 0], [0, -0.026, 0], [0, 0, 0.018]], brushed(GOLD, { k: 0.3 }))))
  }, 34)
}

// ------------------------------------------------------------------------ capes

/** What holds a cape: a folded collar or a ring of fur, and a clasp. */
export function gearBack(f: Figure, sh: Shape, o: Wear, over: boolean) {
  const { J, b } = sh
  const out = over ? 0.035 : 0.012
  const y = J.neck[1] - (over ? 0.03 : 0.008)
  f.part((x, yy) => [I.chest, I.neck, Math.abs(x) < 0.09 ? 0.35 * smoothstep(J.neck[1], J.neck[1] + 0.05, yy) : 0], (g) => {
    const at = (a: number, q: number, dy: number): V3 => [Math.sin(a) * (lerp(0.1, 0.13, b) + out) * q, y + dy - Math.cos(a) * 0.03, Math.cos(a) * (lerp(0.092, 0.12, b) + out) * q - 0.012]
    if (o.fur) {
      const tip = mix(o.trim, C(0xf6ecd8), 0.75)
      for (let r = 0; r < 3; r++) tufts(g, (t) => {
        const a = t * TAU
        return { p: at(a, 1 + r * 0.24, 0.035 - r * 0.03), out: [Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8], down: [Math.sin(a) * 0.6, -0.78, Math.cos(a) * 0.5] }
      }, 15 + r * 3, 0.12, 0.036, o.dyed ? o.trim : o.main, tip, 40 + r, 0.8)
    } else {
      const ring = (q: number, dy: number) => Array.from({ length: 14 }, (_, i) => at((i / 14) * TAU, q, dy))
      g.grid([ring(1.0, -0.016), ring(1.3, -0.012), ring(1.34, 0.014), ring(1.06, 0.056), ring(0.86, 0.05)], brushed(o.main, { from: y - 0.05, to: y + 0.06, k: 0.24 }), { loop: true })
    }
    const p = at(0, over ? 1.5 : 1.36, -0.018)
    g.finish(0.85, 0, () => {
      for (const k of [-1, 1]) g.move(p[0] + k * 0.05, p[1] + 0.004, p[2] - 0.012, () => g.hull([[-0.024, 0, 0], [0.024, 0, 0], [0, 0.026, 0], [0, -0.026, 0], [0, 0, 0.018]], brushed(GOLD, { k: 0.3 })))
      g.loft([{ p: [p[0] - 0.05, p[1], p[2] - 0.002], r: 0.006 }, { p: [p[0], p[1] - 0.014, p[2] + 0.008], r: 0.006 }, { p: [p[0] + 0.05, p[1], p[2] - 0.002], r: 0.006 }], 5, GOLD, { along: true, flat: true })
    })
  }, 30)
}

// ------------------------------------------------------------------------- pack

export function gearPack(f: Figure, sh: Shape, o: Wear) {
  const { J, b } = sh
  const y0 = J.chest[1] - 0.12
  const z = -sh.torso[5][3] - 0.03
  const strap = mix(LEATHER, o.trim, 0.4)
  const m = lerp(0.94, 1.12, b)
  f.part(only('chest'), (g) => {
    g.move(0, y0, z, () => {
      const row = (y: number, hx: number, d0: number, d1: number): V3[] => ([[1, 0], [1, 0.75], [0.72, 1], [-0.72, 1], [-1, 0.75], [-1, 0]] as [number, number][]).map(([a, c]) => [a * hx, y, -lerp(d0, d1, c)])
      g.grid([row(0, 0.1, 0.012, 0.13), row(0.03, 0.135, 0, 0.175), row(0.15, 0.148, 0, 0.19), row(0.27, 0.138, 0, 0.165)], brushed(o.main, { from: 0, to: 0.3, k: 0.22 }), { loop: true, cap: [true, true] })
      // Lid.
      g.grid([row(0.24, 0.152, -0.004, 0.196), row(0.285, 0.156, -0.004, 0.196), row(0.325, 0.13, 0.02, 0.15)], brushed(ramp(o.main, 0.6), { k: 0.24 }), { loop: true, cap: [true, true] })
      for (const k of [-1, 1]) {
        g.move(k * 0.078, 0.145, -0.192, () => g.box(0.026, 0.2, 0.012, brushed(strap, { k: 0.2 }), 0.004, true))
        g.finish(0.8, 0, () => g.move(k * 0.078, 0.2, -0.2, () => g.box(0.036, 0.034, 0.012, brushed(GOLD, { k: 0.3 }), 0.006, true)))
      }
      g.move(0, 0.085, -0.19, () => g.box(0.12, 0.1, 0.04, brushed(ramp(o.main, 0.36), { k: 0.24 }), 0.014, true))
    }, 0, 0, 0, m)
    // Bedroll.
    const by = y0 + 0.365 * m
    const roll = (x: number, r: number): V3[] => Array.from({ length: 8 }, (_, i) => [x, by + Math.cos((i / 8) * TAU) * r, z - 0.085 * m + Math.sin((i / 8) * TAU) * r])
    const L = 0.2 * m
    g.grid([roll(-L, 0.03), roll(-L, 0.052), roll(-L + 0.012, 0.058), roll(L - 0.012, 0.058), roll(L, 0.052), roll(L, 0.03)], brushed(C(0xb5533c), { k: 0.26 }), { loop: true, cap: [true, true] })
    for (const k of [-1, 1]) g.grid([roll(k * 0.1 * m - 0.013, 0.058), roll(k * 0.1 * m - 0.012, 0.064), roll(k * 0.1 * m + 0.012, 0.064), roll(k * 0.1 * m + 0.013, 0.058)], brushed(strap, { k: 0.24 }), { loop: true })
    for (const k of [-1, 1]) {
      const top = J.neck[1]
      const p = curve([[k * 0.1, top - 0.09, z + 0.01], [k * 0.115, top + 0.02, -0.03], sh.on(k * 0.27, top - 0.075, 0.03, 0.6), sh.on(k * 0.32, J.chest[1] + 0.05, 0.03, 0.6), sh.on(k * 0.52, J.chest[1] - 0.06, 0.026, 0.6), sh.on(k * 0.74, J.chest[1] - 0.085, 0.024, 0.6)], 11)
      const rows = p.map((q, i) => {
        const a = p[Math.max(0, i - 1)]
        const c = p[Math.min(p.length - 1, i + 1)]
        const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
        const n = Math.hypot(q[0], q[2]) || 1
        const out = new THREE.Vector3((q[0] / n) * 0.7, q[1] > top - 0.04 ? 1.2 : 0.1, q[2] / n).normalize()
        const e = new THREE.Vector3().crossVectors(d, out).normalize().multiplyScalar(0.021)
        return [[1, -0.004], [0.75, 0.009], [-0.75, 0.009], [-1, -0.004]].map(([t, u]) => [q[0] + e.x * t + out.x * u, q[1] + e.y * t + out.y * u, q[2] + e.z * t + out.z * u] as V3)
      })
      g.grid(rows, brushed(strap, { k: 0.26 }), { mid: [0, J.chest[1], 0] })
    }
  }, 34)
}
