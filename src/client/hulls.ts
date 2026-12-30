// The two boats one can build: a raft of lashed logs, and a planked ship with one great sail.
// z points ahead, x to the right, and the water lies at 0.

import * as THREE from 'three'
import type { ItemId } from '../sim/data.ts'
import { mulberry, range as span } from '../sim/rng.ts'
import { CREST, crest } from './gear.ts'
import { C, Geo, curve, mix, ramp, type Paint, type V3 } from './geo.ts'
import { copy, Hewn, timber, worn } from './houses.ts'
import { canvasTexture } from './style.ts'

const { sin, cos, PI, max, abs, sign } = Math
const ROPE = C(0xc4a272)
const IRON = C(0x565468)
const BRASS = C(0xd8a24a)
const CREAM = C(0xf0dcbc)
const INDIGO = C(0x3f4f96)

const LONG = 4.6
/** Half the width of the ship at the rail, along it from -1 to 1. */
const beam = (u: number) => 1.5 * (u > 0 ? max(0, 1 - u ** 2.7) : 1 - 0.36 * (-u) ** 2.4)
const rail = (u: number) => 1.5 + 0.95 * max(0, u) ** 2.6 + 0.6 * max(0, -u) ** 2.6
const keel = (u: number) => -0.8 + 1.0 * max(0, u) ** 4.5 + 0.45 * max(0, -u) ** 3
/** The skin of the ship: `v` runs from the keel to the rail. */
function skin(u: number, v: number, side: number, out = 0): V3 {
  const a = (Math.min(1, v) * PI) / 2
  const w = max(0, beam(u) + out) * max(0, sin(a)) ** 0.62
  return [side * w, keel(u) + (rail(u) - keel(u)) * (1 - max(0, cos(a)) ** 0.9), u * LONG + max(0, u) ** 6 * 0.55 * v]
}
/** Where on the skin a height is reached. */
function levelAt(u: number, y: number): number {
  let [a, b] = [0, 1]
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2
    if (skin(u, m, 1)[1] < y) a = m
    else b = m
  }
  return b
}
const rope = (g: Geo, a: V3, b: V3, r = 0.022, sag = 0) => g.loft(Array.from({ length: sag ? 7 : 2 }, (_, i) => {
  const t = i / (sag ? 6 : 1)
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t] as V3, r }
}), 4, ROPE, { along: true, flat: true, close: false })
/** A few turns of rope round a pole that lies along x, y or z. */
const lash = (g: Geo, p: V3, r: number, n: number, axis: 'x' | 'y' | 'z', c = ROPE) => {
  for (let i = 0; i < n; i++) {
    const d = (i - (n - 1) / 2) * 0.055
    g.loft([0, 1].map((k) => ({ p: [p[0] + (axis === 'x' ? d + k * 0.05 - 0.025 : 0), p[1] + (axis === 'y' ? d + k * 0.05 - 0.025 : 0), p[2] + (axis === 'z' ? d + k * 0.05 - 0.025 : 0)] as V3, r })), 7, ramp(c, 0.4 + (i % 2) * 0.16), { along: true, flat: true })
  }
}
function barrel(g: Geo, r: number, h: number, c: THREE.Color) {
  const n = 9
  const rows = [0.82, 0.98, 1, 0.98, 0.82].map((q, i) => Array.from({ length: n }, (_, k) => [cos((k / n) * 6.283) * q * r, (i / 4) * h, sin((k / n) * 6.283) * q * r] as V3))
  g.grid(rows, (_i: number, k: number) => ramp(c, 0.34 + ((k * 5) % 4) * 0.09), { loop: true, cells: true })
  g.loft([{ p: [0, h - 0.03, 0], r: r * 0.8 }, { p: [0, h - 0.02, 0], r: r * 0.7 }], n, ramp(c, 0.56), { flat: true })
  g.finish(0.5, 0, () => { for (const y of [0.16, 0.84]) g.loft([0, 0.07].map((d) => ({ p: [0, y * h + d - 0.035, 0] as V3, r: r * 0.965 })), n, IRON, { flat: true, close: false }) })
}
function coil(g: Geo, r: number) {
  for (let i = 0; i < 3; i++) g.loft(Array.from({ length: 13 }, (_, k) => ({ p: [cos((k / 12) * 6.283) * (r - i * 0.03), 0.045 + i * 0.07, sin((k / 12) * 6.283) * (r - i * 0.03)] as V3, r: 0.045 })), 5, ramp(ROPE, 0.38 + i * 0.12), { along: true, close: false, flat: true })
}

/** The ship without what moves on it. */
export function shipGeo(mat: ItemId, pirate = false): Geo {
  const g = new Hewn()
  const rng = mulberry(pirate ? 912 : 911)
  const wood = pirate ? C(0x5a4048) : mix(timber(mat), C(0xa27050), 0.25)
  const pale = mix(ramp(wood, 0.8), C(0xffe0b4), 0.35)
  const dark = ramp(wood, 0.2)
  const paint = pirate ? C(0x8c2a30) : INDIGO
  const trim = pirate ? C(0x2e2430) : CREAM
  const N = 13
  const at = (i: number) => -1 + (i / N) * 2
  // Planks lie over each other like scales, the two at the top painted.
  const rows = 7
  for (const s of [-1, 1]) for (let k = 0; k < rows; k++) {
    const [v0, v1] = [0.3 + (k / rows) * 0.7, 0.3 + ((k + 1) / rows) * 0.7]
    const tone = 0.32 + rng() * 0.26
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i), at(i + 1)]
      const old = rng()
      const c = k === rows - 1 ? ramp(paint, 0.42 + old * 0.16) : k === rows - 2 ? mix(trim, wood, old > 0.8 ? 0.5 : old * 0.14) : ramp(wood, tone + (old - 0.5) * 0.16)
      // Each one steps out a little over the next below, with a dark line under its edge.
      const vm = v1 - 0.017
      const q = [skin(a, v0, s, 0.06), skin(b, v0, s, 0.06), skin(b, vm, s, 0.015), skin(a, vm, s, 0.015)]
      const mid: V3 = [0, 0.4, (a + b) * 0.5 * LONG]
      g.face([...[a, b].map((u) => skin(u, v0 + 0.02, s, 0.056)), q[2], q[3]], c, mid)
      g.face([q[0], q[1], skin(b, v0 + 0.02, s, 0.056), skin(a, v0 + 0.02, s, 0.056)], mix(c, C(0xffe4bc), 0.3), mid)
      if (k < rows - 1) g.face([q[3], q[2], skin(b, v1 + 0.004, s, 0.012), skin(a, v1 + 0.004, s, 0.012)], ramp(dark, 0.24), mid)
    }
  }
  // Below the water it only has to be there.
  for (const s of [-1, 1]) g.grid([0, 0.16, 0.31].map((v) => Array.from({ length: N + 1 }, (_, i) => skin(at(i), v, s, 0))), dark, { mid: [0, 0.6, 0] })
  // Inside: a low wall all round the deck, and ribs against it.
  const inner = (u: number, y: number, s: number): V3 => skin(u, levelAt(u, y), s, -0.09)
  for (const s of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i), Math.min(at(i + 1), 0.985)]
      const [ma, mb] = [rail(a) * 0.5 + 0.47, rail(b) * 0.5 + 0.47]
      for (const [y0, y1, z0, z1, t] of [[0.92, 0.92, ma, mb, 0.3], [ma, mb, rail(a) - 0.02, rail(b) - 0.02, 0.44]]) g.face([inner(a, y0, s), inner(b, y1, s), inner(b, z1, s), inner(a, z0, s)], ramp(wood, t + rng() * 0.12), [s * 9, 1, (a + b) * 0.5 * LONG])
    }
    for (const u of [-0.84, -0.62, -0.4, -0.18, 0.04, 0.26, 0.48, 0.68, 0.84]) {
      const [p, q] = [inner(u, 0.95, s), inner(u, rail(u) + 0.04, s)]
      g.loft([{ p: [p[0] - s * 0.03, p[1], p[2]], r: 0.07 }, { p: [q[0] - s * 0.03, q[1], q[2]], r: 0.055 }], 5, ramp(dark, 0.52), { flat: true })
    }
    // The rail, thick and worn pale by hands.
    g.loft(Array.from({ length: N + 2 }, (_, i) => {
      const p = skin(-1 + (i / (N + 1)) * 1.985, 1, s, -0.03)
      return { p: [p[0], p[1] + 0.03, p[2]] as V3, r: [0.11, 0.06] as [number, number] }
    }), 6, brushedRail(pale), { along: true, flat: true })
  }
  // The flat stern, with a panel cut into it.
  const back = (s: number, v: number) => skin(-1, v, s, 0.03)
  for (let k = 0; k < rows + 1; k++) {
    const [v0, v1] = [0.12 + (k / (rows + 1)) * 0.88, 0.12 + ((k + 1) / (rows + 1)) * 0.88]
    g.face([back(-1, v0), back(1, v0), back(1, v1), back(-1, v1)], k === rows ? paint : ramp(wood, 0.3 + rng() * 0.26), [0, 0.5, 0])
  }
  g.loft([-1, 0, 1].map((s) => ({ p: [s * beam(-1) * 1.04, rail(-1) + 0.05 + (1 - abs(s)) * 0.16, -LONG - 0.02] as V3, r: [0.12, 0.08] as [number, number] })), 6, brushedRail(pale), { along: true, flat: true })
  g.move(0, 1.42, -LONG - 0.06, () => { for (const x of [-0.52, 0, 0.52]) g.hull([[x - 0.17, 0, 0], [x + 0.17, 0, 0], [x, 0.24, 0], [x, -0.24, 0], [x, 0, -0.06]], ramp(trim, 0.5)) })
  // Keel, stem and the head at the bow.
  g.loft(curve([[0, -0.78, -LONG], [0, -0.86, 0], [0, -0.74, LONG * 0.55], [0, -0.1, LONG * 0.92], [0, 1.0, LONG * 1.05], [0, 2.3, LONG * 1.13], [0, 3.05, LONG * 1.12], [0, 3.42, LONG * 1.03]], 22).map((p, i) => ({ p, r: [0.11, 0.15 - max(0, i - 14) * 0.004] as [number, number] })), 6, ramp(dark, 0.62), { along: true, flat: true, carry: true })
  prow(g, pirate, pale)

  // Deck boards, laid lengthwise with their joints apart.
  const depth = 0.05
  for (let k = -6; k <= 6; k++) {
    const x = k * 0.232
    const reach = (from: number, to: number) => {
      let z = from
      while (abs(z - to) > 0.05 && abs(skin(z / LONG, levelAt(z / LONG, 0.95), 1, -0.1)[0]) > abs(x) + 0.02) z += sign(to - from) * 0.05
      return z
    }
    let z = reach(0, -LONG + 0.02)
    const end = reach(0, LONG * 0.97)
    let first = true
    while (z < end - 0.12) {
      const l = Math.min(end - z, first ? 1.2 + ((k + 7) % 3) * 0.7 : span(rng, 1.9, 2.7))
      const c = mix(ramp(pale, 0.3 + rng() * 0.28), C(0x9c8c98), rng() * 0.16)
      g.move(x, 0.95 - depth / 2, z + l / 2, () => g.box(0.222, depth, l - 0.015, worn(c), 0.012, true))
      z += l
      first = false
    }
  }
  // The hold under its grating, and what lies about.
  g.move(0, 0.95, -0.85, () => {
    for (const s of [-1, 1]) {
      g.move(s * 0.56, 0.07, 0, () => g.box(0.12, 0.15, 1.06, dark, 0.025, true))
      g.move(0, 0.07, s * 0.5, () => g.box(1.22, 0.15, 0.12, dark, 0.025, true))
    }
    for (let i = 0; i < 4; i++) g.move(-0.36 + i * 0.24, 0.1, 0, () => g.box(0.11, 0.06, 0.96, ramp(wood, 0.6), 0.015, true))
    for (let i = 0; i < 4; i++) g.move(0, 0.115, -0.36 + i * 0.24, () => g.box(1.04, 0.05, 0.1, ramp(wood, 0.7), 0.015, true))
    g.box(1.06, 0.05, 0.94, C(0x2c2230), 0.01)
  })
  g.move(-1.02, 0.95, -0.35, () => barrel(g, 0.27, 0.66, C(0x9a6a4c)), 0.4)
  g.move(1.04, 0.95, -0.5, () => coil(g, 0.27))
  g.move(0.98, 0.95, 0.12, () => barrel(g, 0.21, 0.5, C(0x8a5f49)), 1)
  g.move(0.42, 0.95, 3.42, () => coil(g, 0.2))
  // Shields of the crew along the rail.
  if (!pirate) for (const s of [-1, 1]) for (const [i, u] of [-0.34, -0.1, 0.14, 0.38].entries()) {
    const p = skin(u, 0.93, s, 0.08)
    const c = [C(0xc2453a), C(0xe6b04c), C(0x3f7f9c), C(0xd98f4c)][(i + (s > 0 ? 2 : 0)) % 4]
    g.move(p[0], p[1], p[2], () => {
      g.loft([{ p: [0, 0, 0], r: 0.33 }, { p: [0, 0.035, 0], r: 0.35 }, { p: [0, 0.075, 0], r: 0.3 }], 9, ramp(CREAM, 0.5), { flat: true })
      const wedge = (from: number, n: number, q: THREE.Color) => { for (let k = 0; k < n; k++) g.face([[0, 0.12, 0], [cos(from + (k / 9) * 6.283) * 0.29, 0.078, sin(from + (k / 9) * 6.283) * 0.29], [cos(from + ((k + 1) / 9) * 6.283) * 0.29, 0.078, sin(from + ((k + 1) / 9) * 6.283) * 0.29]], q, [0, -1, 0]) }
      for (let k = 0; k < 9; k++) wedge((k / 9) * 6.283, 1, k % 3 === 0 ? ramp(CREAM, 0.55) : ramp(c, 0.4 + (k % 2) * 0.12))
      g.finish(0.7, 0, () => g.blob([0, 0.12, 0], [0.09, 0.06, 0.09], BRASS, { detail: 0, flat: true }))
    }, 0, 0, -s * (PI / 2 - 0.12))
  }
  // A lantern at the stern.
  g.move(0, rail(-1) + 0.16, -LONG, () => {
    g.loft(curve([[0, 0, 0], [0, 0.75, -0.06], [0, 0.98, -0.3], [0, 0.84, -0.46]], 9).map((p, i) => ({ p, r: 0.05 - i * 0.002 })), 6, ramp(IRON, 0.5), { along: true, flat: true, carry: true })
    g.move(0, 0.42, -0.47, () => lamp(g))
  })
  return g
}
/** Mast and ropes, apart from the hull because they give way to the view. */
export function mastGeo(kind: 'raft' | 'sail', mat: ItemId, pirate = false): Geo {
  const g = new Hewn()
  if (kind === 'raft') {
    const wood = timber(mat)
    // A short mast between two feet.
    g.loft(curve([[0, 0.1, 0.62], [0.02, 1.8, 0.62], [0, 3.15, 0.56]], 6).map((p, i) => ({ p, r: 0.07 - i * 0.004 })), 6, ramp(wood, 0.6), { flat: true })
    for (const s of [-1, 1]) g.loft([{ p: [s * 0.42, 0.3, 0.62], r: 0.045 }, { p: [s * 0.03, 0.95, 0.62], r: 0.04 }], 5, ramp(wood, 0.3), { along: true, flat: true })
    lash(g, [0, 0.93, 0.62], 0.1, 3, 'y')
    rope(g, [0, 3.05, 0.57], [-1.05, 0.3, -1.3], 0.015, 0.05)
    rope(g, [0, 3.05, 0.57], [1.05, 0.3, -1.3], 0.015, 0.05)
    rope(g, [0, 3.05, 0.57], [0, 0.26, 1.7], 0.015, 0.04)
    return g
  }
  const wood = pirate ? C(0x5a4048) : mix(timber(mat), C(0xa27050), 0.25)
  const pale = mix(ramp(wood, 0.8), C(0xffe0b4), 0.35)
  const dark = ramp(wood, 0.2)
  // The mast, held by ropes to all sides.
  const M = 0.35
  g.loft(curve([[0, 0.2, M], [0, 3, M], [0, 8.5, M - 0.12]], 9).map((p, i) => ({ p, r: 0.155 - i * 0.0085 })), 7, (_x, y, _z, nx, _ny, nz) => ramp(pale, 0.34 + nx * 0.14 + nz * 0.06 + (y > 7.6 ? 0.2 : 0)), { flat: true })
  g.move(0, 0.95, M, () => { for (let i = 0; i < 6; i++) g.move(cos(i * 1.047) * 0.2, 0.12, sin(i * 1.047) * 0.2, () => g.box(0.12, 0.26, 0.12, dark, 0.02, true), -i * 1.047) })
  lash(g, [0, 1.5, M], 0.165, 5, 'y')
  lash(g, [0, 6.7, M - 0.07], 0.13, 4, 'y')
  const top: V3 = [0, 7.75, M - 0.1]
  for (const s of [-1, 1]) for (const u of [-0.26, 0.02]) {
    const p = skin(u, 1, s, 0.02)
    rope(g, top, p, 0.02)
    g.move(p[0], p[1] + 0.12, p[2], () => g.box(0.09, 0.16, 0.13, dark, 0.03, true))
  }
  rope(g, top, [0, 3.2, LONG * 1.09], 0.022, 0.12)
  for (const s of [-1, 1]) rope(g, top, [s * 0.72, rail(-1) + 0.06, -LONG + 0.02], 0.02, 0.1)
  return g
}
const brushedRail = (c: THREE.Color): Paint => (_x, _y, _z, _nx, ny) => ramp(c, 0.42 + ny * 0.3)
/** What hangs glows by itself in the dark. */
function lamp(g: Geo) {
  g.finish(0, 1.1, () => g.loft([{ p: [0, 0.02, 0], r: 0.075 }, { p: [0, 0.13, 0], r: 0.095 }, { p: [0, 0.25, 0], r: 0.07 }], 6, C(0xffc870), { flat: true }))
  g.finish(0.6, 0, () => {
    g.loft([{ p: [0, 0.24, 0], r: 0.14 }, { p: [0, 0.36, 0], r: 0.03 }, { p: [0, 0.42, 0], r: 0.03 }], 6, IRON, { flat: true })
    g.loft([{ p: [0, -0.03, 0], r: 0.09 }, { p: [0, 0.02, 0], r: 0.11 }], 6, IRON, { flat: true })
    for (let i = 0; i < 3; i++) g.move(cos(i * 2.094) * 0.1, 0.13, sin(i * 2.094) * 0.1, () => g.box(0.018, 0.24, 0.018, IRON, 0.004, true))
  })
}
/** The head of a stag looks ahead, or on the red ship a beak. */
function prow(g: Hewn, pirate: boolean, pale: THREE.Color) {
  const c = pirate ? C(0x2e2430) : ramp(pale, 0.6)
  g.move(0, 3.42, LONG * 1.03, () => {
    if (pirate) {
      g.loft([{ p: [0, 0.02, -0.18], r: [0.13, 0.2] }, { p: [0, 0.12, 0.16], r: [0.15, 0.22] }, { p: [0, 0.02, 0.52], r: [0.08, 0.13] }, { p: [0, -0.18, 0.98], r: [0.025, 0.04] }], 6, brushedRail(c), { along: true, flat: true, carry: true })
      g.finish(0, 0.9, () => { for (const s of [-1, 1]) g.blob([s * 0.135, 0.17, 0.2], 0.045, C(0xff5a3a), { detail: 0, flat: true }) })
      return
    }
    g.loft([{ p: [0, 0.0, -0.2], r: [0.13, 0.17] }, { p: [0, 0.14, 0.06], r: [0.15, 0.19] }, { p: [0, 0.08, 0.36], r: [0.11, 0.14] }, { p: [0, -0.06, 0.66], r: [0.075, 0.09] }], 6, brushedRail(c), { along: true, flat: true, carry: true })
    for (const s of [-1, 1]) {
      g.move(s * 0.12, 0.24, -0.02, () => g.hull([[0, 0, 0.05], [0, 0, -0.07], [s * 0.03, 0.05, 0], [s * 0.25, 0.09, -0.12]], ramp(c, 0.5)))
      g.finish(0.4, 0, () => {
        // Antlers, gilded.
        const beamPts = curve([[s * 0.06, 0.26, 0.02], [s * 0.24, 0.5, -0.12], [s * 0.42, 0.86, -0.1], [s * 0.38, 1.18, 0.06]], 9)
        g.loft(beamPts.map((p, i) => ({ p, r: 0.042 - i * 0.0036 })), 5, BRASS, { along: true, flat: true, carry: true })
        for (const [i, d] of [[2, [0.02, 0.2, 0.2]], [4, [0.06, 0.24, 0.2]], [6, [0.2, 0.22, 0.02]]] as [number, V3][]) {
          const p = beamPts[i]
          g.loft([{ p, r: 0.032 }, { p: [p[0] + s * d[0], p[1] + d[1], p[2] + d[2]], r: 0.008 }], 5, BRASS, { along: true, flat: true })
        }
      })
      g.blob([s * 0.125, 0.19, 0.2], 0.035, C(0x2c2230), { detail: 0, flat: true })
    }
  })
}
/** The wheel in front of whoever steers. It turns about z. */
export function wheelGeo(mat: ItemId): Geo {
  const g = new Hewn()
  const c = ramp(timber(mat), 0.7)
  g.loft(Array.from({ length: 17 }, (_, k) => ({ p: [cos((k / 16) * 6.283) * 0.4, sin((k / 16) * 6.283) * 0.4, 0] as V3, r: 0.042 })), 5, ramp(c, 0.4), { along: true, close: false, flat: true, carry: true })
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.283
    g.loft([{ p: [cos(a) * 0.07, sin(a) * 0.07, 0], r: 0.026 }, { p: [cos(a) * 0.46, sin(a) * 0.46, 0], r: 0.024 }, { p: [cos(a) * 0.52, sin(a) * 0.52, 0], r: 0.034 }, { p: [cos(a) * 0.62, sin(a) * 0.62, 0], r: 0.024 }], 5, ramp(c, 0.6), { along: true, flat: true })
  }
  g.finish(0.7, 0, () => g.loft([{ p: [0, 0, -0.07], r: 0.085 }, { p: [0, 0, 0.07], r: 0.085 }], 7, BRASS, { along: true, flat: true }))
  return g
}
/** What the wheel stands on. */
export function standGeo(mat: ItemId): Geo {
  const g = new Hewn()
  const c = ramp(timber(mat), 0.3)
  g.move(0, 0.45, 0.08, () => g.box(0.24, 0.9, 0.2, c, 0.04, true))
  g.move(0, 0.05, 0.08, () => g.box(0.46, 0.12, 0.4, c, 0.03, true))
  return g
}
/** Hangs at the stern and turns with the wheel. */
export function rudderGeo(mat: ItemId): Geo {
  const g = new Hewn()
  const c = ramp(timber(mat), 0.36)
  g.hull([[-0.05, 1.25, 0], [0.05, 1.25, 0], [-0.05, -0.9, 0], [0.05, -0.9, 0], [-0.04, 1.1, -0.28], [0.04, 1.1, -0.28], [-0.03, 0.1, -0.62], [0.03, 0.1, -0.62], [-0.03, -0.85, -0.66], [0.03, -0.85, -0.66]], worn(c))
  g.finish(0.5, 0, () => { for (const y of [0.25, 0.95]) g.move(0, y, -0.12, () => g.box(0.13, 0.09, 0.4, IRON, 0.02, true)) })
  return g
}
/** The spar the great sail hangs from. It turns about the mast. */
export function yardGeo(mat: ItemId, long: number): Geo {
  const g = new Hewn()
  const c = ramp(timber(mat), 0.6)
  g.loft([-1, -0.5, 0, 0.5, 1].map((s) => ({ p: [s * long, -0.12 * s * s, 0.2] as V3, r: 0.095 - abs(s) * 0.045 })), 6, brushedRail(c), { along: true, flat: true })
  for (let i = -5; i <= 5; i++) lash(g, [(i / 5.6) * long, -0.12 * (i / 5.6) ** 2 - 0.02, 0.2], 0.1, 1, 'x')
  return g
}

/** A raft: logs side by side, two beams across, everything tied. */
export function raftGeo(mat: ItemId): Geo {
  const g = new Hewn()
  const rng = mulberry(733)
  const wood = timber(mat)
  for (let i = 0; i < 7; i++) {
    const x = -1.08 + i * 0.36
    const r = span(rng, 0.17, 0.2)
    const [a, b] = [-1.72 + span(rng, -0.12, 0.16), 1.72 + span(rng, -0.2, 0.14)]
    const c = mix(ramp(wood, 0.3 + rng() * 0.26), C(0x8a7f8c), rng() * 0.2)
    const w = span(rng, -0.03, 0.03)
    g.loft([a, a + 0.05, 0, b - 0.05, b].map((z, k) => ({ p: [x + (k === 2 ? w : 0), 0.08 + (k === 2 ? 0.02 : 0), z] as V3, r: k === 0 || k === 4 ? r * 0.86 : r })), 7, (_x, y, _z, nx, ny) => ramp(c, 0.36 + ny * 0.3 + nx * 0.08 + (y < 0 ? -0.1 : 0)), { along: true, flat: true, twist: i })
    for (const [z, s] of [[a, -1], [b, 1]]) g.loft([{ p: [x, 0.08, z + s * 0.004], r: r * 0.8 }, { p: [x, 0.08, z + s * 0.012], r: r * 0.5 }], 7, mix(C(0xf0cf9c), wood, 0.2), { along: true, flat: true })
  }
  // Boards to stand on.
  for (let i = 0; i < 9; i++) {
    const z = -1.42 + i * 0.355
    if (i === 4 || i === 7) continue
    g.move(span(rng, -0.05, 0.05), 0.275, z, () => g.box(2.14 + span(rng, -0.1, 0.1), 0.05, 0.28, worn(mix(ramp(wood, 0.44 + rng() * 0.3), C(0xf0d8b0), 0.16)), 0.014, true), span(rng, -0.03, 0.03))
  }
  for (const z of [0, 1.06]) {
    g.loft([{ p: [-1.3, 0.3, z], r: 0.07 }, { p: [1.3, 0.3, z], r: 0.062 }], 6, brushedRail(ramp(wood, 0.24)), { along: true, flat: true })
    for (let i = 0; i < 7; i++) lash(g, [-1.08 + i * 0.36, 0.24, z], 0.135, 2, 'x')
  }
  // Whatever was at hand.
  g.move(-0.78, 0.3, 1.36, () => barrel(g, 0.2, 0.44, C(0x9a6a4c)), 0.3)
  g.move(0.86, 0.3, 1.3, () => coil(g, 0.2))
  // Where the oar rests.
  g.move(1.12, 0.3, -0.72, () => { for (const s of [-1, 1]) g.loft([{ p: [0, 0, s * 0.03], r: 0.035 }, { p: [0, 0.42, s * 0.11], r: 0.026 }], 5, ramp(wood, 0.36), { along: true, flat: true }) })
  return g
}
/** The oar, from the hand at the origin's side down into the water. It hangs in its fork at 0. */
export function oarGeo(mat: ItemId): Geo {
  const g = new Hewn()
  const c = ramp(timber(mat), 0.66)
  g.loft([{ p: [-0.74, 0.62, 0], r: 0.03 }, { p: [0, 0, 0], r: 0.036 }, { p: [1.05, -0.86, 0], r: 0.034 }], 6, brushedRail(c), { along: true, flat: true })
  g.hull([[0.95, -0.72, 0.02], [1.02, -0.86, 0.09], [1.02, -0.86, -0.09], [1.56, -1.3, 0.13], [1.56, -1.3, -0.13], [1.62, -1.38, 0], [1.3, -1.02, 0.02], [1.3, -1.02, -0.02]], worn(ramp(c, 0.56)))
  return g
}

// ------------------------------------------------------------------------ cloth

/** The painted cloth of a sail, and whose it is. */
export function sailTexture(dye: number, kind: 'crest' | 'claw' | 'mat', art?: { id: string; paper: HTMLCanvasElement }): THREE.Texture {
  const S = 512
  return canvasTexture(`sail${kind}${dye}${art?.id ?? ''}`, S, S, (c) => {
    const rng = mulberry(dye % 9973)
    const base = C(dye)
    const css = (q: THREE.Color) => `#${q.getHexString()}`
    if (kind === 'mat') {
      // Leaves woven over and under.
      const n = 16
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        c.fillStyle = css(ramp(base, ((i + j) % 2 ? 0.62 : 0.4) + rng() * 0.12))
        c.fillRect((i * S) / n, (j * S) / n, S / n + 1, S / n + 1)
        c.fillStyle = 'rgba(70,44,30,0.22)'
        if ((i + j) % 2) c.fillRect((i * S) / n, ((j + 0.86) * S) / n, S / n, S / n / 7)
        else c.fillRect(((i + 0.86) * S) / n, (j * S) / n, S / n / 7, S / n)
      }
      return
    }
    // Seven lengths of cloth sewn together, no two of quite the same colour.
    const n = 7
    for (let i = 0; i < n; i++) {
      const x = (i * S) / n
      const g = c.createLinearGradient(0, 0, 0, S)
      const t = 0.5 + (rng() - 0.5) * 0.14 + (i % 2 ? 0.05 : 0)
      g.addColorStop(0, css(ramp(base, t - 0.1)))
      g.addColorStop(0.6, css(ramp(base, t)))
      g.addColorStop(1, css(ramp(base, t + 0.12)))
      c.fillStyle = g
      c.fillRect(x, 0, S / n + 1, S)
      c.fillStyle = 'rgba(60,30,50,0.2)'
      c.fillRect(x, 0, 3, S)
    }
    const line = kind === 'claw' ? C(0x2e2030) : mix(base, C(0xc23c36), 0.86)
    const pale = mix(base, C(0xfff2d8), 0.8)
    // A broad hem, and two bands.
    c.strokeStyle = css(kind === 'claw' ? line : pale)
    c.lineWidth = 26
    c.strokeRect(6, 6, S - 12, S - 12)
    c.fillStyle = css(line)
    for (const y of [0.13, 0.83]) c.fillRect(20, S * y, S - 40, S * 0.032)
    c.save()
    c.translate(S / 2, S * 0.49)
    if (art) {
      // The sail is a little wider than it is high.
      const { paper: p } = art
      const k = Math.min(3.7 / p.width, 2.62 / p.height)
      const [w, h] = [(p.width * k * S) / 4.9, (p.height * k * S) / 4.15]
      c.imageSmoothingQuality = 'high'
      c.drawImage(p, -w / 2, S * 0.005 - h / 2, w, h)
    } else if (kind === 'crest') {
      // Antlers around a rising sun. y points up in the drawing it is taken from.
      c.scale(S * 0.3, -S * 0.3)
      c.fillStyle = css(line)
      for (const poly of CREST) {
        c.beginPath()
        poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
        c.fill()
      }
    } else {
      // Three slashes through a black disc.
      c.fillStyle = css(line)
      c.beginPath()
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283
        const r = S * (0.25 + (i % 2) * 0.03)
        c.lineTo(cos(a) * r, sin(a) * r)
      }
      c.fill()
      c.fillStyle = css(ramp(base, 0.62))
      for (const d of [-1, 0, 1]) {
        c.beginPath()
        c.moveTo(S * (d * 0.105 + 0.09), -S * (0.21 - abs(d) * 0.03))
        c.lineTo(S * (d * 0.105 + 0.05), S * 0.02)
        c.lineTo(S * (d * 0.105 - 0.09), S * (0.21 - abs(d) * 0.03))
        c.lineTo(S * (d * 0.105 - 0.01), -S * 0.02)
        c.fill()
      }
    }
    c.restore()
    // Patches with their stitches.
    for (let i = 0; i < 3; i++) {
      const [x, y, w, h] = [S * (0.08 + rng() * 0.74), S * (0.2 + rng() * 0.56), S * (0.06 + rng() * 0.05), S * (0.07 + rng() * 0.05)]
      if (abs(x + w / 2 - S / 2) < S * 0.3 && abs(y - S / 2) < S * 0.3) continue
      c.fillStyle = css(ramp(mix(base, C(0xb09a8c), 0.3), 0.36 + rng() * 0.3))
      c.fillRect(x, y, w, h)
      c.strokeStyle = 'rgba(60,34,40,0.5)'
      c.lineWidth = 2
      c.setLineDash([7, 6])
      c.strokeRect(x + 3, y + 3, w - 6, h - 6)
      c.setLineDash([])
    }
  })
}
/** Cloth hung from a spar: 1 wide and 1 high, to be shaped by the wind on the card. */
export function clothGeo(nx = 10, ny = 8): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny).translate(0, -0.5, 0)
  const n = g.attributes.position.count
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
  return g
}
/** A whole boat under sail in one piece, for its picture and for choosing where to put it. */
export function boatGeo(kind: 'raft' | 'sail', mat: ItemId): Geo {
  const ship = kind === 'sail'
  const g = ship ? shipGeo(mat) : raftGeo(mat)
  copy(g, mastGeo(kind, mat))
  const [wide, H, mz, top] = ship ? [2.45, 4.15, 0.28, 7.05] : [0.98, 1.72, 0.6, 2.82]
  g.move(0, top, mz, () => copy(g, yardGeo(mat, wide * 1.06)))
  if (ship) {
    g.move(0, 0.95, -2.94, () => copy(g, standGeo(mat)))
    g.move(0, 1.94, -2.98, () => copy(g, wheelGeo(mat)), 0, -0.2)
  } else g.move(1.12, 0.74, -0.72, () => copy(g, oarGeo(mat)))
  // The wind has filled it.
  const at = (u: number, v: number, out = 0): V3 => [u * wide * (1 - v * 0.06), top - v * H - 0.12 * u * u * (1 - v), mz + 0.2 + (sin(v * 3) * 0.82 + v * 0.3) * (1 - u * u * 0.72) * wide * 0.27 + out]
  const base = ship ? CREAM : C(0xcfa766)
  const red = C(0xc23c36)
  const [nx, ny] = [7, ship ? 12 : 6]
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [a, b, c, d] = [(i / nx) * 2 - 1, ((i + 1) / nx) * 2 - 1, j / ny, (j + 1) / ny]
    const band = ship && (j === 1 || j === ny - 2)
    const col = ramp(band ? red : base, ship ? 0.42 + (i % 2) * 0.09 + d * 0.12 : (i + j) % 2 ? 0.6 : 0.42)
    const q = [at(a, c), at(b, c), at(b, d), at(a, d)]
    g.leaf(q, [(a + b) * 0.2, 0.2, 1], col)
    g.leaf(q.map(([x, y, z]) => [x, y, z - 0.02] as V3), [-(a + b) * 0.2, 0.1, -1], ramp(col, 0.4))
  }
  if (ship) crest(g, (x, y) => at(x * 0.6, 0.5 - y * 0.29, 0.05), () => ramp(red, 0.5), [0, 5, -3])
  return g
}
/** A long thin flag, tied at the origin and blown along x. */
export function pennantGeo(c: number, long: number): Geo {
  const g = new Geo()
  g.bend = (x) => max(0, x) * 0.3
  const col = C(c)
  const n = 6
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n]
    const h = (t: number) => 0.24 * (1 - t * 0.72)
    const y = (t: number) => -t * 0.1 + sin(t * 7) * 0.035
    const z = (t: number) => sin(t * 5.4) * 0.09 * t
    g.leaf([[a * long, y(a) - h(a), z(a)], [b * long, y(b) - h(b), z(b)], [b * long, y(b) + h(b), z(b)], [a * long, y(a) + h(a), z(a)]], [0.2, 0.6, 0.75], i % 2 ? ramp(col, 0.42) : ramp(col, 0.58))
  }
  return g
}
export const lampOf = () => {
  const g = new Hewn()
  lamp(g)
  return g
}
/** Half the outline of a hull at the water, from bow to stern, for the foam around it. */
export function waterline(kind: 'raft' | 'sail'): [number, number][] {
  if (kind === 'raft') return [[0, 1.86], [0.9, 1.8], [1.3, 1.62], [1.32, 0], [1.3, -1.6], [0.9, -1.82], [0, -1.86]]
  const out: [number, number][] = [[0, LONG * 1.0]]
  for (let i = 1; i <= 9; i++) {
    const u = 0.94 - (i / 9) * 1.94
    out.push([skin(u, levelAt(u, 0.02), 1, 0.05)[0], u * LONG])
  }
  out.push([0, -LONG - 0.06])
  return out
}
