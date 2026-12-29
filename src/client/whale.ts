// The one that carries an island on its back: its body, the wood that grows on it, and what shows of it through the water.

import * as THREE from 'three'
import { clamp, hash2, lerp, mulberry, noise2, smoothstep, turn } from '../sim/rng.ts'
import { isPerson } from '../sim/fight.ts'
import { HULLS, type Boat } from '../sim/sea.ts'
import { BLOW, SINK, WHALE } from '../sim/whale.ts'
import type { World } from '../sim/world.ts'
import type { NodeKind } from '../sim/data.ts'
import { boulder, modelOf, stonePaint } from './flora.ts'
import { NOISE } from './ground.ts'
import { copy, type Light } from './houses.ts'
import { C, Geo, brushed, mix, ramp, tufts, type V3 } from './geo.ts'
import { lambert, stylize, U } from './style.ts'

const { sin, cos, abs, max, min, hypot, sign } = Math

/** From the snout to the root of the tail: how far ahead, half its width, its back and its belly. */
const FORM: [number, number, number, number][] = [
  [12.9, 0.5, -0.2, -0.75], [12.35, 1.5, 0.22, -1.5], [10.9, 2.4, 0.82, -2.5], [8.8, 2.95, 1.32, -3.1], [6.3, 3.3, 1.68, -3.5], [3.3, 3.5, 1.86, -3.7], [0.2, 3.46, 1.9, -3.6],
  [-3, 3.12, 1.8, -3.2], [-6, 2.5, 1.46, -2.6], [-8.6, 1.72, 0.94, -1.9], [-10.9, 0.98, 0.42, -1.2], [-12.6, 0.56, 0.12, -0.6], [-13.7, 0.4, 0.02, -0.36],
]
/** Half its width, its back and its belly at any place along it. */
function form(z: number): [number, number, number] {
  let i = 0
  while (i < FORM.length - 2 && FORM[i + 1][0] > z) i++
  const [a, b] = [FORM[i], FORM[i + 1]]
  const t = clamp((a[0] - z) / (a[0] - b[0]))
  const s = t * t * (3 - 2 * t) * 0.45 + t * 0.55
  return [1, 2, 3].map((k) => lerp(a[k], b[k], s)) as [number, number, number]
}
const waist = (top: number, low: number) => lerp(low, top, 0.6)
/** Height of its back beside its middle line. */
function back(x: number, z: number) {
  const [w, top, low] = form(z)
  const m = waist(top, low)
  return m + (top - m) * (1 - min(1, abs(x) / w) ** 2.5) ** (1 / 2.5)
}
/** Half its width at some height. */
function broad(y: number, z: number) {
  const [w, top, low] = form(z)
  const m = waist(top, low)
  const h = y > m ? (y - m) / (top - m) : (m - y) / (m - low)
  return h >= 1 ? 0 : w * (1 - h ** 2.3) ** (1 / 2.3)
}

const SKIN = { back: C(0x415c8e), high: C(0x7ea6ce), side: C(0x34467a), pale: C(0xefe6e6), fold: C(0xa39bca), knob: C(0xefe2cc) }
const EARTH = C(0x6a4a3a)
const GRASS = { lit: C(0xc9c04e), top: C(0x93a042), low: C(0x55713a) }
const RUNE = C(0x7ff5dc)

function bodyGeo(): Geo {
  const g = new Geo()
  const rng = mulberry(31)
  const N = 20
  const zs: number[] = []
  for (let z = 12.9; z > -13.7; z -= z > 10.5 ? 0.62 : 1.24) zs.push(z)
  zs.push(-13.7)
  const rows = zs.map((z, r): V3[] => {
    const [w, top, low] = form(z)
    const m = waist(top, low)
    return Array.from({ length: N }, (_, k) => {
      const a = ((k + (r % 2) * 0.5) / N) * 6.283
      const [s, c] = [sin(a), cos(a)]
      const x = w * sign(s) * abs(s) ** 0.84
      const y = m + (c > 0 ? (top - m) * c ** 0.8 : -(m - low) * abs(c) ** 0.9)
      return [x, y, z]
    })
  })
  const tone = (z: number, y: number, x: number, h: number) => {
    const [w, top, low] = form(z)
    const m = waist(top, low)
    const up = (y - m) / (top - m)
    // The pale jaw reaches up to the snout, and falls away towards the fins.
    const jaw = m - lerp(0.3, -0.62, smoothstep(4, 11.5, z)) * (top - m)
    if (y < jaw) return mix(SKIN.pale, SKIN.fold, (h > 0.5 ? 0.2 : 0.62) + (y < low * 0.6 ? 0.2 : 0))
    const c = up > 0.45 ? mix(SKIN.back, SKIN.high, (up - 0.45) * 0.5 + h * 0.2) : mix(SKIN.side, SKIN.back, clamp(up + 0.6) + h * 0.14)
    return abs(x) / w > 0.55 && h > 0.86 ? mix(c, SKIN.high, 0.4) : c
  }
  g.finish(0.42, 0, () => g.grid(rows, (i: number, k: number) => {
    const h = hash2(i * 7 + 3, k * 13 + 5)
    return (x: number, y: number, z: number, nx: number, ny: number, nz: number) => ramp(tone(z, y, x, h), 0.45 + ny * 0.2 + nz * 0.05 + nx * 0.04 + (h - 0.5) * 0.08)
  }, { loop: true, cells: true, cap: [true, true] }))
  // Knobs on its head and along its lip, as old as it is.
  const knob = (x: number, z: number, r: number, bare = false) => {
    const y = back(x, z)
    g.move(x, y - r * 0.1, z, () => g.loft([{ p: [0, 0, 0], r }, { p: [0, r * 0.55, 0], r: r * 0.66 }, { p: [0, r * (bare ? 0.7 : 0.48), 0], r: r * 0.26, c: bare ? SKIN.high : C(0xb99c98) }], 6, brushed(bare ? mix(SKIN.back, SKIN.high, 0.7) : SKIN.knob, { k: 0.3 }), { close: true }), rng() * 6, sign(x) * -0.4 * (abs(x) / form(z)[0]))
  }
  for (const [x, z] of [[0.3, 12], [-0.6, 11.4], [0.9, 11], [-1.4, 10.6], [1.7, 10], [-0.2, 10.4], [-2, 9.4], [2.2, 8.9], [0.1, 9.3], [-1.1, 9.1], [1.2, 8.9]]) knob(x, z, 0.12 + rng() * 0.1, true)
  for (const [cx, cz, n] of [[2.5, 6.2, 9], [-2.6, 7.2, 8], [2.7, -1.6, 7], [-2.5, -3.6, 8], [-1.6, -7.6, 6], [1.5, -8.4, 6]]) for (let i = 0; i < n; i++) {
    const [a, d] = [rng() * 6.283, Math.sqrt(rng()) * 0.62]
    const [x, z] = [cx + cos(a) * d * 0.7, cz + sin(a) * d]
    if (abs(x) < form(z)[0] * 0.94) knob(x, z, 0.06 + rng() * 0.09)
  }
  // The two holes it breathes through, in a raised rim.
  for (const s of [1, -1]) g.move(s * 0.24, back(0.24, BLOW) + 0.02, BLOW, () => {
    const ring = (rx: number, rz: number, y: number): V3[] => Array.from({ length: 8 }, (_, k) => [cos(k * 0.7854) * rx, y, sin(k * 0.7854) * rz])
    g.grid([ring(0.3, 0.56, -0.08), ring(0.2, 0.44, 0.1), ring(0.12, 0.34, 0.07)], brushed(SKIN.high, { k: 0.26 }), { loop: true, mid: [0, -0.5, 0] })
    g.face(ring(0.12, 0.34, 0.06), C(0x1c1838), [0, -1, 0])
  }, s * 0.3, 0, s * -0.12)
  // Eyes that have seen everything.
  for (const s of [1, -1]) {
    const z = 9
    const x = broad(0.62, z)
    g.move(s * (x - 0.06), 0.66, z, () => {
      g.blob([0, 0, 0], [0.2, 0.36, 0.46], brushed(SKIN.high, { k: 0.24 }), { detail: 1 })
      g.finish(0.9, 0.12, () => g.blob([s * 0.1, -0.02, 0], [0.18, 0.2, 0.24], C(0xe0a03a), { detail: 1, round: true }))
      g.finish(0.9, 0, () => g.blob([s * 0.2, -0.02, 0.02], [0.1, 0.13, 0.13], C(0x1a1230), { detail: 1, round: true }))
      g.finish(0.4, 1, () => g.blob([s * 0.27, 0.06, 0.07], 0.035, C(0xffffff), { detail: 0 }))
      // Heavy lid.
      g.move(s * 0.09, 0.13, 0, () => g.loft([{ p: [0, 0, -0.44], r: [0.03, 0.02] }, { p: [s * 0.1, 0.03, -0.2], r: [0.12, 0.07] }, { p: [s * 0.12, 0.05, 0.05], r: [0.13, 0.08] }, { p: [s * 0.06, 0, 0.42], r: [0.03, 0.02] }], 5, brushed(SKIN.back, { k: 0.26 }), { along: true }))
    }, 0, 0, 0, 1.4)
  }
  // Two old harpoons. Grass has grown over the ropes.
  for (const [x, z, a, l] of [[2.6, 4.2, 0.5, 1.5], [-2.35, -5, -0.7, 1.2]]) g.move(x, back(x, z) - 0.2, z, () => {
    g.loft([{ p: [0, 0, 0], r: 0.05 }, { p: [0, l, 0], r: 0.04 }], 5, brushed(C(0x8a6248), { k: 0.24 }), { close: true })
    g.loft([{ p: [0, l - 0.16, 0], r: 0.075 }, { p: [0, l - 0.02, 0], r: 0.075 }], 6, brushed(C(0x9a86a8), { k: 0.24 }), { close: true })
    g.strand([[0, l - 0.1, 0], [0.2, l * 0.5, 0.1], [0.34, 0.16, 0.05], [0.6, 0.04, 0.3]], 0.05, C(0xb7a070), C(0x7d8a45), { n: 5 })
  }, a, 0.35, a * -0.8)
  // The flukes, spread flat.
  for (const s of [1, -1]) {
    const lead: [number, number][] = [[0.24, -12.7], [1.2, -13.1], [2.5, -14.1], [3.7, -15.5]]
    const trail: [number, number][] = [[0.12, -14.4], [1, -14.6], [2.1, -15.05], [3.7, -15.6]]
    g.finish(0.42, 0, () => {
      for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
        const h = (k: number) => side * [0.26, 0.17, 0.1, 0.01][k]
        const a: V3 = [s * lead[i][0], h(i), lead[i][1]]
        const b: V3 = [s * lead[i + 1][0], h(i + 1), lead[i + 1][1]]
        const c: V3 = [s * trail[i + 1][0], h(i + 1) * 0.3, trail[i + 1][1]]
        const d: V3 = [s * trail[i][0], h(i) * 0.3, trail[i][1]]
        g.face([a, b, c, d], side > 0 ? ramp(mix(SKIN.back, SKIN.high, i * 0.22), 0.52 + i * 0.03) : ramp(mix(SKIN.pale, SKIN.fold, 0.3 + i * 0.1), 0.45), [0, -side * 9, -14])
      }
    })
  }
  return g
}

/** Where the soil lies, and how high. */
const SOIL = { from: 6.9, to: -8.9 }
const rim = (z: number) => form(z)[0] * 0.86 * smoothstep(SOIL.from + 0.5, SOIL.from - 1.8, z) ** 0.5 * smoothstep(SOIL.to - 0.4, SOIL.to + 2.4, z) ** 0.5 + (noise2(z * 0.9, 3, 5) - 0.5) * 0.5
const turf = (x: number, z: number) => {
  const r = max(0.05, rim(z))
  return back(min(abs(x), r) * sign(x), z) + 0.13 + (1 - min(1, abs(x) / r) ** 3) * 0.12 + (noise2(x * 0.7 + 9, z * 0.7, 3) - 0.5) * 0.12
}

/** What grows and stands up there: kind, variant, to the right, ahead, size, turn. */
const WOOD: [NodeKind, number, number, number, number, number][] = [
  ['oak', 0, -1.15, -3.1, 0.74, 0.4], ['oak', 2, 1.3, -5.1, 0.62, 2.1], ['birch', 1, 1.5, -2.1, 0.6, 1], ['pine', 0, 0.2, -6.7, 0.52, 0], ['pine', 1, -1.35, -6, 0.44, 2], ['birch', 0, -2.1, -0.8, 0.46, 3],
  ['bush', 0, 2.05, -0.3, 0.62, 0.5], ['bush', 1, -1.9, 1.2, 0.5, 2], ['bush', 2, 0.2, -1.6, 0.6, 1], ['fiber', 0, 2.2, 2.4, 0.6, 0], ['fiber', 1, -2.2, 3.4, 0.6, 1], ['fiber', 2, 1.5, 5.7, 0.55, 2],
  ['flowerBlue', 0, 1.9, 4.6, 0.8, 0], ['flowerBlue', 1, -1.7, 4.7, 0.8, 1], ['flowerYellow', 0, -1.1, 5.7, 0.8, 0], ['flowerRed', 1, 2, 1.2, 0.8, 2], ['flowerYellow', 2, 0.6, 6.1, 0.7, 2], ['mushroom', 0, -0.3, -4.4, 0.8, 0], ['mushroom', 1, 0.7, -3.6, 0.7, 1],
]
/** Everything that grows, one piece after the other. */
function* woodGeo(g: Geo): Generator<void> {
  const rng = mulberry(77)
  // The soil: planes of grass, higher in the middle.
  const rows: V3[][] = []
  for (let z = SOIL.from; z > SOIL.to; z -= 0.5) rows.push(Array.from({ length: 13 }, (_, k) => {
    const x = (k / 6 - 1) * rim(z)
    return [x, turf(x, z), z] as V3
  }))
  g.grid(rows, (x: number, _y: number, z: number, nx: number, ny: number, nz: number) => {
    // Broad soft patches, as on the island below it, and a trodden path to its head.
    const n = noise2(x * 0.55 + 4, z * 0.55, 8)
    const m = noise2(x * 1.5, z * 1.5 + 7, 9)
    const way = smoothstep(0.75, 0.1, abs(x + sin(z * 0.8) * 0.3)) * smoothstep(-0.6, 1, z)
    const c = mix(mix(GRASS.low, GRASS.top, 0.3 + n * 0.9), GRASS.lit, smoothstep(0.5, 0.85, m) * 0.6)
    return ramp(mix(c, C(0xb48a58), max(way * (0.35 + m * 0.6), smoothstep(0.7, 0.82, n) * 0.6)), 0.4 + ny * 0.14 + nz * 0.1 + nx * 0.08)
  }, { mid: [0, -6, -1] })
  yield
  // Roots and grass hang over the edge all the way round.
  const edge = (t: number): { p: V3; out: V3; down: V3 } => {
    const s = t < 0.5 ? 1 : -1
    const u = t < 0.5 ? t * 2 : 2 - t * 2
    const z = lerp(SOIL.from + 0.05, SOIL.to + 0.05, u)
    const x = s * rim(z)
    const slant = clamp((abs(x) / form(z)[0]) ** 3)
    const end = 1 - smoothstep(0, 0.07, u) + smoothstep(0.93, 1, u)
    const out: V3 = [s * (1 - end * 0.6), 0.2, end * (u < 0.5 ? 0.8 : -0.8)]
    return { p: [x, turf(x, z) - 0.02, z], out, down: [s * (1 - slant) * 0.7, -0.45 - slant * 0.6, end * (u < 0.5 ? 0.7 : -0.7)] }
  }
  tufts(g, edge, 74, 1.05, 0.13, EARTH, C(0x9a7552), 4, 0.35)
  tufts(g, edge, 120, 0.62, 0.3, GRASS.low, GRASS.top, 5, 0.5)
  tufts(g, edge, 96, 0.4, 0.26, GRASS.top, GRASS.lit, 6, 0.62)
  yield
  // Stones that somebody has set in a half circle, older than any village.
  for (let i = 0; i < 5; i++) {
    const a = -1.15 + i * 0.575
    const [x, z] = [sin(a) * 1.75, 1.75 - cos(a) * 2]
    const tall = [0.95, 1.25, 1.62, 1.2, 0.8][i]
    g.move(x, turf(x, z) - 0.12, z, () => {
      g.hull(boulder(mulberry(40 + i), 0.3, tall, 0.22, 5), stonePaint(0x8d86a4, 0.35, i))
      g.finish(0.2, 1.1, () => {
        const y = tall * 0.62
        const signs = [[[0, 0, 0.035, 0.26], [0.07, 0.03, 0.03, 0.1]], [[0, 0, 0.035, 0.3], [-0.07, 0.06, 0.03, 0.12]], [[0, 0.05, 0.035, 0.4], [0.08, 0.1, 0.03, 0.14], [-0.08, 0.02, 0.03, 0.14]], [[0, 0, 0.035, 0.28], [0.07, -0.05, 0.03, 0.1]], [[0, 0, 0.035, 0.2]]]
        for (const [dx, dy, w, h] of signs[i]) g.move(dx, y + dy, 0.21 - dy * 0.1, () => g.box(w, h, 0.03, RUNE, 0.004, true))
      })
    }, a * 0.9, 0.06, 0)
  }
  yield
  for (const [kind, v, x, z, s, ry] of WOOD) {
    const from = modelOf(kind, v, false)
    if (!from) continue
    // It moves with the wind as far as its size lets it.
    g.move(x, turf(x, z) - 0.06, z, () => copy(g, from), ry, 0, 0, s)
    yield
  }
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.283
    const [x, z] = [cos(a) * 2, 2.2 + sin(a) * 2.6]
    if (abs(x) < rim(z) * 0.9) g.move(x, turf(x, z) - 0.05, z, () => g.hull(boulder(mulberry(60 + i), 0.16, 0.12, 0.14, 5), stonePaint(0x9a92a8, 0.4, i)), a)
  }
}

/** What one sees of it through the water: x, z, and how much. */
function shadeGeo(): THREE.BufferGeometry {
  const pos: number[] = []
  const at: number[] = []
  const quad = (q: [number, number, number, number][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[i][0], 0, q[i][1])
      at.push(q[i][2], q[i][3])
    }
  }
  const zs: number[] = []
  for (let z = 13.6; z > -14; z -= 0.92) zs.push(z)
  const row = (z: number): [number, number, number, number][] => {
    const w = z > 12.8 ? 0.2 : form(z)[0]
    const e = smoothstep(13.6, 12, z)
    return [[-w * 1.28 - 0.3, z, 0, 0], [-w * 0.86, z, e, 0], [0, z, e, 0], [w * 0.86, z, e, 0], [w * 1.28 + 0.3, z, 0, 0]]
  }
  for (let i = 0; i < zs.length - 1; i++) {
    const [a, b] = [row(zs[i]), row(zs[i + 1])]
    for (let k = 0; k < 4; k++) quad([a[k], a[k + 1], b[k + 1], b[k]])
  }
  // Long pale fins, and the flukes.
  const fin = (pts: [number, number][], wide: number[]) => {
    const p = pts.map(([x, z], i) => {
      const [a, b] = [pts[max(0, i - 1)], pts[min(pts.length - 1, i + 1)]]
      const l = hypot(b[0] - a[0], b[1] - a[1])
      const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
      const w = wide[i]
      const e = i === pts.length - 1 ? 0 : 1
      return [[x + nx * w * 1.5, z + nz * w * 1.5, 0, 1], [x + nx * w * 0.6, z + nz * w * 0.6, e, 1], [x - nx * w * 0.6, z - nz * w * 0.6, e, 1], [x - nx * w * 1.5, z - nz * w * 1.5, 0, 1]] as [number, number, number, number][]
    })
    for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 3; k++) quad([p[i][k], p[i][k + 1], p[i + 1][k + 1], p[i + 1][k]])
  }
  for (const s of [1, -1]) {
    fin([[s * 2.5, 6.4], [s * 4.3, 5.5], [s * 5.9, 3.9], [s * 7, 1.9], [s * 7.5, 0.4]], [0.95, 0.95, 0.8, 0.55, 0.2])
    fin([[0, -13.4], [s * 1.5, -13.9], [s * 2.9, -14.9], [s * 4, -16]], [0.8, 0.75, 0.5, 0.1])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aS', new THREE.Float32BufferAttribute(at, 2))
  return g
}

export class WhaleView {
  readonly group = new THREE.Group()
  readonly lights: Light[] = []
  hover = false
  /** Called where water runs off it. */
  onSpray: (x: number, z: number, n: number) => void = () => {}
  private readonly w: World
  private readonly body = new THREE.Group()
  private readonly shade: THREE.Mesh
  private readonly skirt: THREE.Mesh
  private readonly mats: THREE.MeshLambertMaterial[] = []
  private readonly tail = { value: 0 }
  private readonly seen = { value: 0 }
  private readonly line: Float32Array
  private readonly laps: Float32Array
  private making: Generator<void> | null
  private clock = 0
  private spray = 0
  private lift0 = 0
  private was = 0
  private lined = -1
  private roll = 0
  private dir = 0
  private slapped = -9

  constructor(w: World, foam: THREE.Material, light: THREE.IUniform) {
    this.w = w
    this.shade = new THREE.Mesh(shadeGeo(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uLight: light, uSeen: this.seen, uTail: this.tail },
      vertexShader: 'attribute vec2 aS; uniform float uTail; varying vec2 vS; varying vec3 vP; void main() { vS = aS; vec3 q = position; float b = max( 0.0, - 6.5 - q.z ); q.z += abs( uTail ) * b * b * 0.03; vec4 w = modelMatrix * vec4( q, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform float uTime; uniform vec3 uLight; uniform float uSeen; varying vec2 vS; varying vec3 vP;
        ${NOISE}
        void main() {
          float n = vn( vP.xz * 1.1 + uTime * 0.35 ) * 0.6 + vn( vP.xz * 2.7 - uTime * 0.4 ) * 0.4;
          float k = smoothstep( 0.12, 0.62, vS.x + ( n - 0.5 ) * 0.5 );
          if ( k < 0.02 ) discard;
          vec3 c = mix( vec3( 0.065, 0.135, 0.31 ), vec3( 0.22, 0.50, 0.64 ), vS.y * ( 0.7 + n * 0.5 ) );
          c += vec3( 0.08, 0.16, 0.22 ) * smoothstep( 0.6, 0.78, n ) * ( 1.0 - vS.y );
          gl_FragColor = vec4( c * uLight, k * uSeen * mix( 0.78, 0.56, vS.y ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.shade.renderOrder = 2.5
    this.shade.frustumCulled = false
    // Foam where the water meets its sides.
    const n = 64
    this.line = new Float32Array(n * 3 * 3)
    this.laps = new Float32Array(n * 3 * 3)
    const idx: number[] = []
    for (let i = 0; i < n; i++) for (const j of [0, 1]) {
      const q = (i + 1) % n
      idx.push(i * 3 + j, q * 3 + j, i * 3 + j + 1, q * 3 + j, q * 3 + j + 1, i * 3 + j + 1)
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.BufferAttribute(this.line, 3).setUsage(THREE.DynamicDrawUsage))
    sg.setAttribute('aW', new THREE.BufferAttribute(this.laps, 3).setUsage(THREE.DynamicDrawUsage))
    sg.setIndex(idx)
    this.skirt = new THREE.Mesh(sg, foam)
    this.skirt.renderOrder = 3
    this.skirt.frustumCulled = false
    this.group.add(this.body, this.shade, this.skirt)
    this.group.visible = false
    this.making = this.make()
  }
  /** Builds it piece by piece. */
  *make(): Generator<void> {
    const bend = {
      key: 'whale', uniforms: { uTail: this.tail },
      edit: (e: { vertexShader: string }) => {
        e.vertexShader = e.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTail;')
          .replace('#include <begin_vertex>', `
            vec3 transformed = position;
            float behind = max( 0.0, - 6.5 - position.z );
            transformed.y += uTail * behind * behind * 0.062;
            transformed.z += uTail * behind * 0.124 * position.y + uTail * uTail * behind * behind * 0.03;`)
      },
    }
    const add = (g: Geo, mat: THREE.MeshLambertMaterial) => {
      const m = new THREE.Mesh(g.build(), mat)
      m.castShadow = m.receiveShadow = true
      this.body.add(m)
      this.mats.push(mat)
    }
    add(bodyGeo(), stylize(lambert(), { gloss: true, rim: 0.42, ...bend }))
    yield
    const g = new Geo()
    for (const _ of woodGeo(g)) yield
    add(g, stylize(lambert({ side: THREE.DoubleSide }), { sway: true, hole: true, gloss: true, rim: 0.36 }))
  }
  /** Goes on building it, while there is time. */
  *more(): Generator<void> {
    while (this.making && !this.making.next().done) yield
    this.making = null
  }
  /** Lines of foam for how deep it lies now. */
  private lay(sunk: number) {
    const n = this.line.length / 9
    for (let i = 0; i < n; i++) {
      const half = n / 2
      const s = i < half ? 1 : -1
      const u = (i % half) / (half - 1)
      const z = lerp(12.86, -11.6, s > 0 ? u : 1 - u)
      const w = broad(sunk, z)
      const dry = w > 0.02 ? 1 : 0
      const end = z > 11 ? (z - 11) / 1.9 : 0
      for (const [j, d] of [-0.3, 0.05, 0.66].entries()) {
        const o = (i * 3 + j) * 3
        this.line[o] = s * (w + d * (1 - end * 0.6))
        this.line[o + 1] = 0
        this.line[o + 2] = z + d * end * 0.9
        this.laps[o] = [0, 0.1, 0.78][j]
        this.laps[o + 1] = -1
        this.laps[o + 2] = dry
      }
    }
    const { position, aW } = this.skirt.geometry.attributes
    position.needsUpdate = aW.needsUpdate = true
  }
  update(dt: number, focus: THREE.Vector3, radius: number, dark: number) {
    const { w } = this
    const k = w.whale
    const b: Boat | undefined = w.boats.get(WHALE)
    this.lights.length = 0
    const near = !!b && hypot(b.x - focus.x, b.z - focus.z) < radius + 20
    this.group.visible = near
    if (!near || !b) return
    if (this.making) {
      for (const _ of this.making);
      this.making = null
    }
    this.clock += dt
    const t = this.clock
    const level = w.tide()
    const sunk = (1 - smoothstep(0, 1, k.up)) * SINK
    const rise = dt > 0 ? (this.was - sunk) / dt : 0
    this.was = sunk
    const spun = dt > 0 ? turn(this.dir, b.dir) / dt : 0
    this.dir = b.dir
    this.roll = lerp(this.roll, clamp(-spun * 0.22, -0.09, 0.09), 1 - Math.exp(-dt * 1.2))
    this.lift0 = sin(t * 0.62) * 0.07 + sin(t * 0.41 + 1) * 0.05
    this.body.position.set(b.x, level + this.lift0 - sunk, b.z)
    this.body.rotation.set(sin(t * 0.5) * 0.01 - clamp(rise * 0.045, -0.05, 0.05), b.dir, this.roll + sin(t * 0.37) * 0.013, 'YXZ')
    // Slow strokes of its tail, and the one great blow.
    const pilot = b.crew[0] === null ? undefined : w.body(b.crew[0])
    const cast = pilot && isPerson(pilot) && pilot.act.k === 'cast' && pilot.act.art === 'fluke' ? pilot.act.t : -1
    if (cast >= 0) this.slapped = t - cast
    const s = t - this.slapped
    const beat = sin(t * (0.9 + b.v * 0.16)) * (0.16 + min(1, b.v / 6) * 0.26)
    const blow = s < 2.2 ? (s < 0.86 ? smoothstep(0, 0.8, s) * 1.5 : s < 1 ? lerp(1.5, -0.4, (s - 0.86) / 0.14) : lerp(-0.4, 0, smoothstep(1, 2, s))) : 0
    this.tail.value = s < 2.2 ? lerp(beat, blow, smoothstep(0, 0.15, s) * (1 - smoothstep(1.8, 2.2, s))) : beat
    const glow = this.hover ? 0.16 : 0
    for (const m of this.mats) m.emissive.setRGB(1, 0.93, 0.7).multiplyScalar(glow)
    // Through the water, and around it.
    this.seen.value = lerp(0.72, 1, k.up)
    this.shade.position.set(b.x, level + 0.012, b.z)
    this.shade.rotation.y = b.dir
    if (abs(sunk - this.lined) > 0.015) {
      this.lined = sunk
      this.lay(sunk)
    }
    this.skirt.position.set(b.x, level + 0.022, b.z)
    this.skirt.rotation.y = b.dir
    // Water runs off as it comes up.
    this.spray -= dt
    if (this.spray < 0 && (rise > 0.12 || b.v > 4)) {
      this.spray = 0.05
      const z = rise > 0.12 ? lerp(-9, 11, Math.random()) : 11 + Math.random()
      const x = (Math.random() < 0.5 ? -1 : 1) * broad(sunk, z)
      this.onSpray(b.x + cos(b.dir) * x + sin(b.dir) * z, b.z - sin(b.dir) * x + cos(b.dir) * z, rise > 0.12 ? 0.7 : b.v / HULLS.whale.speed)
    }
    if (dark > 0.12 && k.up > 0.3) for (const [x, z, id] of [[0, -0.3, 0], [1.6, 1, 1], [-1.6, 1, 2]]) {
      const q = new THREE.Vector3(x, turf(x, z) + 0.8, z + 0.3).applyEuler(this.body.rotation).add(this.body.position)
      this.lights.push({ x: q.x, y: q.y, z: q.z, kind: 'rune', id: -900 - id })
    }
  }
  /** How much higher or lower than in still water somebody on its back stands. */
  lift(b: Boat, x: number, z: number): number {
    const [dx, dz] = [x - b.x, z - b.z]
    const right = dx * cos(b.dir) - dz * sin(b.dir)
    const ahead = dx * sin(b.dir) + dz * cos(b.dir)
    const r = this.body.rotation
    return this.lift0 - sin(r.x) * ahead + sin(r.z) * right + turf(right, ahead) + 0.02 - HULLS.whale.deck
  }
}
