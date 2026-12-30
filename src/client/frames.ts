// What drawings are painted on: frames, easels, plastered walls, flags, rugs and signs, and where the paint lies.

import * as THREE from 'three'
import type { ItemId } from '../sim/data.ts'
import { lerp, mulberry } from '../sim/rng.ts'
import type { Struct, World } from '../sim/world.ts'
import { C, mix, norm, ramp, type Geo, type V3 } from './geo.ts'
import { Hewn, timber, worn } from './houses.ts'
import { flat, moved, type Patch } from './pictures.ts'

/** Unpainted cloth, and plaster. */
export const CLOTH = C(0xf0e2c6)
const PLASTER = C(0xe6d9c2)
const GILT = C(0xd8a24a)

/** The largest size at which a drawing fits into so much room. */
export function fit(w: number, h: number, W: number, H: number): [number, number] {
  const k = Math.min(W / w, H / h)
  return [w * k, h * k]
}
/** Room for a drawing on each of them, in metres. */
export const ROOM = { frame: [1.15, 1.15], easel: [0.92, 0.88], sign: [0.86, 0.5], carpet: [1.56, 1.56], hide: [0.86, 1.0], banner: [0.76, 1.1] } as const
/** Sizes go in steps, so that not every drawing needs a frame of its own. */
export const step = (v: number) => Math.round(v * 20) / 20

/** Height of the middle of what hangs in a frame. */
const EYE = 1.42
export function frameGeo(m: ItemId, w: number, h: number): Geo {
  const g = new Hewn()
  const c = worn(timber(m))
  const deep = worn(ramp(timber(m), 0.3))
  const t = 0.1
  const [x, y] = [w / 2 + 0.01, h / 2 + 0.01]
  g.move(0, EYE, 0, () => {
    g.face([[-x, -y, 0.026], [x, -y, 0.026], [x, y, 0.026], [-x, y, 0.026]], ramp(CLOTH, 0.5), [0, 0, -1])
    for (const k of [-1, 1]) {
      g.move(k * (x + t / 2 - 0.012), 0, 0, () => g.box(t, y * 2 + 0.03, 0.12, c, 0.03, true))
      g.move(0, k * (y + t / 2 - 0.012), 0.004, () => g.box(x * 2 + t * 2 - 0.02, t, 0.124, k > 0 ? c : deep, 0.03, true))
    }
    // A gilded line around the cloth, and leaves on the corners.
    g.finish(0.6, 0, () => {
      for (const k of [-1, 1]) {
        g.move(k * (x - 0.004), 0, 0.045, () => g.box(0.022, y * 2 - 0.02, 0.026, GILT, 0.006, true))
        g.move(0, k * (y - 0.004), 0.045, () => g.box(x * 2 - 0.02, 0.022, 0.026, GILT, 0.006, true))
        for (const j of [-1, 1]) g.move(k * (x + t / 2 - 0.014), j * (y + t / 2 - 0.014), 0.064, () => g.hull([[-0.062, 0, -0.01], [0, 0.062, -0.01], [0.062, 0, -0.01], [0, -0.062, -0.01], [0, 0, 0.026]], GILT))
      }
    })
  })
  return g
}

const LEAN = -0.2
const LEDGE: V3 = [0, 0.79, 0.15]
export function easelGeo(m: ItemId, w: number, h: number): Geo {
  const g = new Hewn()
  const c = timber(m)
  const wood = worn(c)
  const deep = worn(ramp(c, 0.3))
  const leg = (a: V3, b: V3, r: number) => g.loft([{ p: a, r }, { p: b, r: r * 0.8 }], 4, deep, { along: true, flat: true, twist: 0.78 })
  for (const k of [-1, 1]) leg([k * 0.44, 0, 0.32], [k * 0.08, 1.86, -0.13], 0.044)
  leg([0, 0, -0.62], [0, 1.72, -0.12], 0.04)
  g.move(0, 1.72, -0.1, () => g.box(0.26, 0.09, 0.08, wood, 0.025, true))
  g.move(0, 0.4, 0.23, () => g.box(0.72, 0.06, 0.04, wood, 0.015, true))
  g.move(0, 0.755, 0.18, () => g.box(Math.max(0.6, w + 0.08), 0.055, 0.15, wood, 0.02, true))
  // The cloth on its stretcher leans against the legs.
  g.move(...LEDGE, () => {
    g.move(0, h / 2, -0.012, () => g.box(w + 0.02, h + 0.02, 0.045, worn(ramp(CLOTH, 0.46)), 0.008, true))
    g.face([[-w / 2, 0.01, 0.0125], [w / 2, 0.01, 0.0125], [w / 2, h, 0.0125], [-w / 2, h, 0.0125]], ramp(CLOTH, 0.52), [0, 0, -1])
  }, 0, LEAN)
  // A stump with the paints, and brushes in a jar.
  g.move(0.62, 0, 0.3, () => {
    g.loft([{ p: [0, 0, 0], r: 0.17 }, { p: [0, 0.3, 0], r: 0.145 }], 8, ramp(C(0x7d5442), 0.46), { flat: true })
    g.loft([{ p: [0, 0.3, 0], r: 0.145, c: C(0xd8b088) }, { p: [0, 0.312, 0], r: 0.12, c: C(0xe2be96) }], 8, C(0xd8b088), { flat: true })
    for (const [x, z, col] of [[-0.075, 0.04, 0xc23c30], [0.02, 0.085, 0x2f62b8], [0.075, 0.01, 0xf0b83a]] as const) {
      g.loft([{ p: [x, 0.31, z], r: 0.026 }, { p: [x, 0.35, z], r: 0.038 }, { p: [x, 0.352, z], r: 0.03, c: C(col) }, { p: [x, 0.353, z], r: 0.004, c: C(col) }], 7, C(0xb0624a), { flat: true })
    }
    g.loft([{ p: [-0.01, 0.31, -0.06], r: 0.036 }, { p: [-0.01, 0.41, -0.06], r: 0.044 }], 7, C(0x8f9aa8), { flat: true })
    for (const [a, col] of [[-0.5, 0xc23c30], [0.35, 0x5a3a30]] as const) g.loft([{ p: [-0.01, 0.38, -0.06], r: 0.007 }, { p: [-0.01 + a * 0.13, 0.55, -0.075], r: 0.007 }, { p: [-0.01 + a * 0.145, 0.57, -0.077], r: 0.014, c: C(col) }, { p: [-0.01 + a * 0.17, 0.615, -0.08], r: 0.002, c: C(col) }], 5, C(0xcdb79e), { along: true, flat: true })
  })
  return g
}

/** A small painting on a counter, leaning back a little. */
export function smallGeo(w: number, h: number): Geo {
  const g = new Hewn()
  g.move(0, 0, 0, () => g.move(0, h / 2 + 0.012, -0.012, () => g.box(w + 0.03, h + 0.03, 0.024, worn(ramp(CLOTH, 0.5)), 0.005, true)), 0, SMALL)
  return g
}
const SMALL = -0.42
export const smallPatch = (w: number, h: number) => once(`small${w.toFixed(3)}x${h.toFixed(3)}`, () => moved(flat(-w / 2, w / 2, 0.012, 0.012 + h, 0.004), at(0, 0, 0, SMALL)))

/** From where to where a plastered wall reaches: half its width, its foot and its top. */
export const PLATE = { x: 1, y0: 0.2, y1: 2.32 }
/** How far in front of what it hangs on the paint lies. */
const SKIN = 0.036
export function plasterGeo(): Geo {
  const g = new Hewn()
  const { x, y0, y1 } = PLATE
  const r = mulberry(5)
  const n = 6
  const tones = Array.from({ length: n * n }, () => 0.47 + r() * 0.07)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n].map((u) => -x + u * x * 2)
    const [c, d] = [j / n, (j + 1) / n].map((v) => y0 + v * (y1 - y0))
    // Damp climbs up from below.
    const col = ramp(mix(PLASTER, C(0x9a8a80), j === 0 ? 0.3 : 0), tones[j * n + i])
    g.face([[a, c, SKIN], [b, c, SKIN], [b, d, SKIN], [a, d, SKIN]], col, [0, 1, -9])
  }
  const mid: V3 = [0, (y0 + y1) / 2, -0.05]
  g.face([[-x, y1, SKIN], [x, y1, SKIN], [x, y1, -0.16], [-x, y1, -0.16]], ramp(PLASTER, 0.74), mid)
  g.face([[-x, y0, SKIN], [x, y0, SKIN], [x, y0, -0.16], [-x, y0, -0.16]], ramp(PLASTER, 0.2), mid)
  for (const k of [-1, 1]) g.face([[k * x, y0, SKIN], [k * x, y1, SKIN], [k * x, y1, -0.16], [k * x, y0, -0.16]], ramp(PLASTER, 0.36), mid)
  return g
}

/** A woven rug, as long and wide as what is on it. */
export function carpetGeo(w: number, h: number): Geo {
  const g = new Hewn()
  const [x, z] = [w / 2 + 0.1, h / 2 + 0.1]
  const [rim, field] = [C(0x9c3a3c), ramp(CLOTH, 0.42)]
  const lay = (a: number, b: number, y: number, c: THREE.Color) => g.face([[-a, y, -b], [a, y, -b], [a, y, b], [-a, y, b]], c, [0, -1, 0])
  lay(x, z, 0.022, ramp(rim, 0.46))
  lay(x - 0.035, z - 0.035, 0.025, ramp(C(0xd8a24a), 0.5))
  lay(x - 0.055, z - 0.055, 0.028, ramp(rim, 0.36))
  lay(w / 2 + 0.012, h / 2 + 0.012, 0.031, field)
  for (const k of [-1, 1]) {
    g.face([[k * x, 0, -z], [k * x, 0, z], [k * x, 0.022, z], [k * x, 0.022, -z]], ramp(rim, 0.3), [0, 0, 0])
    const n = Math.round((x * 2) / 0.07)
    for (let i = 0; i < n; i++) {
      const u = -x + ((i + 0.5) / n) * x * 2
      g.leaf([[u - 0.022, 0.02, k * z], [u + 0.022, 0.02, k * z], [u + (i % 3) * 0.008 - 0.008, 0.008, k * (z + 0.075 + (i % 2) * 0.015)]], [0, 1, k * 0.3], ramp(CLOTH, 0.4 + (i % 2) * 0.12))
    }
  }
  return g
}

/** The cloth of a flag: half its width and its length, and how it falls. `x` goes from -1 to 1, `y` down from the pole in metres. */
export const FLAG = {
  W: 0.46,
  L: 1.86,
  /** Where the pole is, and into how many columns and rows it is cut. */
  top: 2.7,
  nx: 6,
  ny: 5,
  end: (x: number) => 1.84 - (1 - Math.abs(x)) * 0.4,
  fold: (x: number, t: number) => 0.14 + Math.sin(x * 7 + t * 2.4) * 0.03 * t + t * 0.05,
  sway: (y: number) => Math.max(0, 2.6 - y) * 0.05,
}
/** How far ahead the cloth hangs, on the very faces it is made of. */
function hangs(x: number, y: number): number {
  const { nx, ny, L, end, fold } = FLAG
  const i = Math.min(nx - 1, Math.max(0, Math.floor(((x + 1) / 2) * nx)))
  const [a, b] = [(i / nx) * 2 - 1, ((i + 1) / nx) * 2 - 1]
  const s = (x - a) / (b - a)
  const t = (y / lerp(end(a), end(b), s)) * ny
  const j = Math.min(ny - 1, Math.floor(t))
  const z = (c: number, k: number) => fold(c, (end(c) * k) / ny / L)
  return lerp(lerp(z(a, j), z(b, j), s), lerp(z(a, j + 1), z(b, j + 1), s), t - j)
}
function flagPatch(w: number, h: number): Patch {
  const { W, top, nx } = FLAG
  const e = w / 2 / W
  const cols = [-e, ...Array.from({ length: nx + 1 }, (_, i) => (i / nx) * 2 - 1).filter((x) => Math.abs(x) < e - 0.01), e]
  const y0 = 0.74 - h / 2
  const rows = Array.from({ length: 11 }, (_, i) => i / 10)
  const p: Patch = { pos: [], nor: [], uv: [], sway: [], idx: [] }
  for (const s of [1, -1]) {
    const from = p.sway.length
    for (const v of rows) for (const x of cols) {
      const y = y0 + v * h
      p.pos.push(x * W, top - y, hangs(x, y) + s * 0.011)
      p.nor.push(...norm([-Math.cos(x * 7 + (y / FLAG.L) * 2.4) * 0.3 * s, 0.25, s]))
      // From behind it can be read as well.
      p.uv.push(s > 0 ? (x + e) / (2 * e) : (e - x) / (2 * e), v)
      p.sway.push(FLAG.sway(top - y))
    }
    const n = cols.length
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      const q = from + j * n + i
      if (s > 0) p.idx.push(q, q + n, q + n + 1, q, q + n + 1, q + 1)
      else p.idx.push(q, q + n + 1, q + n, q, q + 1, q + n + 1)
    }
  }
  return p
}

const at = (x: number, y: number, z: number, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))
const done = new Map<string, Patch>()
const once = (key: string, make: () => Patch) => {
  let p = done.get(key)
  if (!p) done.set(key, (p = make()))
  return p
}
/** Where the paint lies on something that stands or hangs somewhere, before it is put there. `w` and `h` are those of the drawing. */
export function patchOf(w: World, s: Struct, id: string, width: number, height: number, whole: boolean): Patch | null {
  const { piece } = s
  if (piece === 'mural') return muralPatch(w, s, id, width, height, whole)
  const room = piece === 'rug' ? (s.mat === 'fiber' ? 'carpet' : 'hide') : piece
  if (!(room in ROOM)) return null
  const [W, H] = ROOM[room as keyof typeof ROOM]
  const [a, b] = fit(width, height, W, H)
  return once(`${room}${a.toFixed(3)}x${b.toFixed(3)}`, () => {
    const lie = (z: number) => flat(-a / 2, a / 2, -b / 2, b / 2, z)
    if (room === 'frame') return moved(lie(0.03), at(0, EYE, 0))
    if (room === 'easel') return moved(flat(-a / 2, a / 2, 0.012, 0.012 + b, 0.016), at(...LEDGE, LEAN))
    if (room === 'sign') return moved(moved(lie(0.045), at(0, 0.01, 0)), at(0, 1.2, 0.08, -0.08, -0.03))
    if (room === 'banner') return flagPatch(a, b)
    return moved(lie(room === 'carpet' ? 0.035 : 0.056), at(0, 0, 0, -Math.PI / 2))
  })
}
/** To the right of whoever looks at a wall. */
const RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]]
/** Walls side by side that carry the same drawing carry it together. */
function muralPatch(w: World, s: Struct, id: string, width: number, height: number, whole: boolean): Patch {
  const [dx, dz] = RIGHT[s.r]
  const along = (k: number) => {
    let n = 0
    while (n < 12) {
      const q = w.hangs.get(`${s.tx + dx * k * (n + 1)},${s.tz + dz * k * (n + 1)},${s.r}`)
      if (q?.piece !== 'mural' || q.art?.id !== id || q.y !== s.y) break
      n++
    }
    return n
  }
  const [left, right] = [along(-1), along(1)]
  const n = left + right + 1
  const [W, H] = [n * PLATE.x * 2, PLATE.y1 - PLATE.y0]
  const keep = Math.min(W / width, H / height)
  // A drawing without a gap may lose a little at its edges to fill the wall. One on nothing keeps clear of them.
  const k = whole ? Math.min(Math.max(W / width, H / height), keep * 1.14) : keep * 0.94
  const [a, b] = [width * k, height * k]
  // The middle of the drawing, as seen from this wall.
  const mid = ((n - 1) / 2 - left) * PLATE.x * 2
  const [x0, x1] = [Math.max(-PLATE.x, mid - a / 2), Math.min(PLATE.x, mid + a / 2)]
  const cy = (PLATE.y0 + PLATE.y1) / 2
  const [y0, y1] = [Math.max(PLATE.y0, cy - b / 2), Math.min(PLATE.y1, cy + b / 2)]
  if (x1 <= x0) return flat(0, 0, 0, 0, 0)
  return flat(x0, x1, y0, y1, SKIN + 0.004, [(x0 - mid + a / 2) / a, (x1 - mid + a / 2) / a, (cy + b / 2 - y1) / b, (cy + b / 2 - y0) / b])
}
