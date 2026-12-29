// The scenery of the islands across the sea: the red canyon, the white fields, the harbour.

import * as THREE from 'three'
import type { Land } from '../sim/land.ts'
import { ARCHES, FROZEN, HALL, HOLES, ICE_TEETH, ISLETS, JAWS, LIGHT, OASIS, PIERS, QUAY, RED_GATE, RED_POOL, RIBS, RING, SPRING, THRONE, type Port, type Red } from '../sim/lands.ts'
import { clamp, mulberry, noise2, smoothstep } from '../sim/rng.ts'
import { litter, seaweed, twigs } from './beach.ts'
import { Decor, HomeDecor, place, span, type Bunch } from './decor.ts'
import { boulder, clump, fan, green, stonePaint, stonePoints } from './flora.ts'
import { C, Geo, curve, lum, mix, ramp, type Paint, type V3 } from './geo.ts'
import { MistDecor } from './decor-mist.ts'
import type { Ground } from './ground.ts'
import { Hewn, stones, worn } from './houses.ts'
import { lush } from './soils.ts'
import { glowTexture, lambert, stylize, U } from './style.ts'

const { hypot, cos, sin, PI } = Math

/** Cloth on a line, one colour after the other. */
function bunting(g: Geo, a: V3, b: V3, n: number, colors: number[], size: number, sag: number, seed: number) {
  const rng = mulberry(seed)
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t]
  g.bend = () => 0.02
  g.loft(Array.from({ length: 13 }, (_, i) => ({ p: at(i / 12), r: 0.018 })), 4, C(0x7a5e4c), { along: true, flat: true })
  const l = hypot(b[0] - a[0], b[2] - a[2]) || 1
  const [dx, dz] = [(b[0] - a[0]) / l, (b[2] - a[2]) / l]
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n)
    const w = size * span(rng, 0.42, 0.52)
    const h = size * span(rng, 0.9, 1.15)
    const c = C(colors[i % colors.length])
    g.bend = (_x, y) => 0.02 + Math.max(0, p[1] - y) * 0.32
    const q = (s: number, d: number): V3 => [p[0] + dx * s * w, p[1] - d * h, p[2] + dz * s * w]
    g.leaf([q(-1, 0), q(0, 0), q(0, 0.62), q(-1, 0.72)], [-dz, 0.4, dx], ramp(c, 0.56))
    g.leaf([q(0, 0), q(1, 0), q(1, 0.72), q(0, 0.62)], [-dz, 0.4, dx], ramp(c, 0.4))
    g.leaf([q(-1, 0.72), q(0, 0.62), q(-0.52, 1)], [-dz, 0.3, dx], ramp(c, 0.44))
    g.leaf([q(1, 0.72), q(0, 0.62), q(0.52, 1)], [-dz, 0.3, dx], ramp(c, 0.32))
  }
  g.bend = () => 0
}

// ----------------------------------------------------------------- the red island

const RED = [0x9c4c3a, 0x8a4038, 0xad5a40]
/** Layers in the stone, thin and uneven. */
const strata = (y: number, seed: number) => noise2(y * 5.3, seed * 7.1, 31) * 0.5 + noise2(y * 14, seed * 3.3, 32) * 0.5
const redrock = (tone: number, seed: number, high = 1): Paint => {
  const base = C(tone)
  const lit = C(0xeb9c62)
  const deep = C(0x54283a)
  return (_x, y, _z, nx, ny, nz) => {
    const side = mix(deep, base, 0.4 + clamp(y / high) * 0.42 + nx * 0.13 + nz * 0.1)
    const band = strata(y / high * 1.6, seed)
    const c = ramp(side, 0.5 + band * 0.2)
    return ny > 0.4 ? mix(c, lit, (ny - 0.4) * 1.5) : ny < -0.1 ? mix(c, deep, 0.5) : c
  }
}

class RedDecor extends Decor {
  /** Broad worn blocks laid on one another, one unit high. */
  private slabs(): Bunch[] {
    const rng = this.rng
    this.hard ??= stylize(lambert(), { hole: true, rim: 0.2 })
    return Array.from({ length: 6 }, (_, v) => {
      const g = new Geo()
      const courses = 2 + (v % 2)
      let y = -0.12
      for (let c = 0; c < courses; c++) {
        const top = c === courses - 1 ? 1 : ((c + 1) / courses) * span(rng, 0.9, 1.12)
        const w = (1.06 - c * 0.07) * span(rng, 0.92, 1.1)
        const d = (0.92 - c * 0.13) * span(rng, 0.95, 1.08)
        const off = (rng() - 0.5) * 0.24
        const n = 7
        const turn = rng()
        const pts: V3[] = []
        for (let i = 0; i < n; i++) {
          const a = ((i + turn + (rng() - 0.5) * 0.45) / n) * 2 * PI
          const round = (Math.abs(cos(a)) ** 3 + Math.abs(sin(a)) ** 3) ** (-1 / 3)
          const x = cos(a) * w * round + off
          const z = sin(a) * d * round - c * 0.12
          const u = (k: number) => y + (top - y) * k
          pts.push([x * 0.96, y, z * 0.96], [x * 1.05, u(span(rng, 0.3, 0.42)), z * 1.05], [x, u(0.78), z], [x * 0.8, u(1), z * 0.8 - 0.05])
        }
        g.hull(pts, redrock(RED[(v + c) % 3], v * 3 + c))
        y = top - 0.07
      }
      // Fallen pieces lean against it.
      if (v % 3 !== 1) g.hull(boulder(rng, 0.36, 0.34, 0.3, 6).map((p) => [p[0] + (v % 2 ? 0.66 : -0.7), p[1], p[2] + 0.82]), redrock(RED[v % 3], v + 20))
      return this.bunch(g, this.hard!)
    })
  }

  protected *dress(): Generator<void> {
    const t = this.land as Red
    const rng = mulberry(5151)
    yield* this.grass({
      tall: 1.25, petals: [[0xffe27a, 0xb8622e], [0xffb0a0, 0xf6d07a]], pebbles: [0xa85c46, 0xc98a62],
      k: (q, x, z) => {
        const clear = (1 - q.sand * 1.6) * (1 - q.dirt * 1.5) * (1 - q.rock * 1.2)
        // Thick under the palms, in golden patches on the plain, hardly any on the dunes.
        const dry = smoothstep(-0.1, 0.35, noise2(x * 0.055, z * 0.055, 53)) * (1 - q.gold * 0.88) * (1 - q.cool * 0.55) * 0.85
        return clear * Math.max(q.forest * 1.2, dry)
      },
    })
    yield* this.cliffs(this.slabs(), () => this.stones([0xa85a44, 0x90483c, 0xbf7250], 0), { wide: [1.35, 1.9], deep: [1.1, 1.45] })
    this.reefs([0x8e4a42, 0x7a4048, 0xa5604a])
    yield
    for (const a of ARCHES) this.arch(a)
    yield
    this.bones()
    this.flags()
    yield

    // Under the palms: fronds, reeds and lilies.
    const sway = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0.2 })
    const flat = stylize(lambert({ side: THREE.DoubleSide }), { clear: true, rim: 0.1 })
    const reeds = this.reeds(sway)
    const pads = this.lilies()
    const ferns = [41, 42].map((v) => this.bunch(fan(v, 1.15), sway))
    const inPool = (x: number, z: number) => hypot((x - RED_POOL.x) / RED_POOL.rx, (z - RED_POOL.z) / RED_POOL.rz)
    for (let i = 0; i < 3400; i++) {
      const x = OASIS.x + span(rng, -1.25, 1.25) * OASIS.rx
      const z = OASIS.z + span(rng, -1.25, 1.25) * OASIS.rz
      const h = t.h(x, z)
      const r = inPool(x, z)
      if (r < 1.3 && h > -0.45 && h < 0.42 && t.trailAt(x, z) > 2 && noise2(x * 0.2, z * 0.2, 71) > -0.12 && rng() < 0.4) this.put(reeds[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.8, 1.25)))
      else if (r < 0.7 && h < -0.6 && noise2(x * 0.24, z * 0.24, 72) > 0.1 && rng() < 0.12) this.put(pads, x, z, place(x, 0, z, rng() * 6.28, span(rng, 0.8, 1.3)))
      else if (h > 0.5 && lush(t, x, z, h) > 0.45 && t.trailAt(x, z) > 1.6 && t.slope(x, z) < 0.6 && noise2(x * 0.22, z * 0.22, 73) > 0.12 && rng() < 0.13) this.put(ferns[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.8, 1.35)))
    }
    yield

    // Thorn bushes, bleached twigs, chips of red stone, shells on the beach.
    const thorns = [51, 52, 53].map((v) => this.bunch(thorn(v), sway))
    const sticks = [8, 9].map((v) => this.bunch(twigs(v), stylize(lambert(), { clear: true, rim: 0.2 })))
    const chips = [0, 1].map((v) => {
      const g = new Geo()
      for (let i = 0; i < 5; i++) {
        const s = span(rng, 0.08, 0.2)
        g.hull(boulder(rng, s, s * 0.7, s * 0.9, 5).map((p) => [p[0] + cos(i * 1.4 + v) * 0.4, p[1], p[2] + sin(i * 1.4 + v) * 0.36]), redrock(RED[i % 3], i, 0.3))
      }
      return this.bunch(g, stylize(lambert(), { clear: true, rim: 0.2 }))
    })
    const wrack = this.bunch(seaweed(16), flat, false)
    const tussock = [54, 55].map((v) => this.bunch(straw(v), sway))
    for (let i = 0; i < 17000 * this.amount; i++) {
      if (i % 2000 === 1999) yield
      const x = span(rng, -112, 112)
      const z = span(rng, -112, 112)
      const h = t.h(x, z)
      if (h < 0.05 || t.slope(x, z) > 0.7) continue
      const b = t.biome(x, z)
      const v = i % 2
      const roll = rng()
      const turn = rng() * 6.28
      const far = t.trailAt(x, z)
      if (b === 'beach') {
        if (h < 0.24 && h > 0.1 && roll < 0.24) this.put(wrack, x, z, place(x, h, z, turn, span(rng, 0.7, 1.3)))
        else if (roll > 0.95) this.put(sticks[v], x, z, place(x, h, z, turn, span(rng, 0.8, 1.5)))
        continue
      }
      if (far < 1.8) continue
      if (roll < 0.05) this.put(chips[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.5)))
      else if (b === 'steppe' || b === 'canyon' || b === 'mesa') {
        const patch = noise2(x * 0.1, z * 0.1, 81)
        if (roll < 0.075 && patch > -0.1) this.put(thorns[i % 3], x, z, place(x, h, z, turn, span(rng, 0.65, 1.2)))
        else if (roll > 0.8 && patch > 0.05 && b !== 'mesa') this.put(tussock[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.25)))
        else if (roll > 0.985) this.put(sticks[v], x, z, place(x, h, z, turn, span(rng, 0.9, 1.6)))
      } else if (b === 'dune' && roll > 0.975) this.put(tussock[v], x, z, place(x, h, z, turn, span(rng, 0.55, 0.9)))
    }
  }

  /** Stone that the wind has eaten through. */
  private arch(a: (typeof ARCHES)[number]) {
    const rng = mulberry(Math.round(a.x * 13 + a.z))
    const g = new Geo()
    const n = 20
    const seg = 10
    const reach = a.w + 1.2
    const foot = this.land.h(a.x, a.z)
    const seed = Math.floor(a.x)
    const H = a.h * 0.86
    // Up one leg, over, and down the other.
    const run = (f: number): [number, number] => [Math.sign(cos(f * PI)) * Math.abs(cos(f * PI)) ** 0.62 * reach, sin(f * PI) ** 0.72 * H]
    const low = [0, 1].map((e) => this.land.h(a.x + cos(a.r) * run(e)[0], a.z - sin(a.r) * run(e)[0]) - foot)
    const rows: V3[][] = []
    for (let i = 0; i <= n; i++) {
      const f = i / n
      const [x, y0] = run(f)
      const [p, q] = [run(Math.max(0, f - 0.03)), run(Math.min(1, f + 0.03))]
      const l = hypot(q[0] - p[0], q[1] - p[1])
      // Outwards, seen from under the arch.
      const [ux, uy] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l].map((c) => -c)
      const up = sin(f * PI)
      const y = y0 + (i === 0 || i === n ? low[i ? 1 : 0] - 0.7 : 0)
      const thick = 1.85 - up * 0.72 + Math.max(0, 0.35 - y0) * 0.6
      const deep = 1.75 - up * 0.42
      rows.push(Array.from({ length: seg }, (_, k) => {
        const g2 = ((k + 0.5) / seg) * 6.283
        const [c, s] = [cos(g2), sin(g2)]
        // Hard layers stick out, soft ones have worn away.
        const yy = y + uy * c * thick
        const e = 1 + strata(yy / a.h * 1.6, seed + 2) * 0.3 + (rng() - 0.5) * 0.1
        const o = Math.sign(c) * Math.abs(c) ** 0.8 * thick * e
        return [x + ux * o, y + uy * o, Math.sign(s) * Math.abs(s) ** 0.8 * deep * e] as V3
      }))
    }
    const tones = RED.map((c) => redrock(c, seed, a.h))
    g.grid(rows, (i: number, k: number) => tones[(i * 5 + k * 3) % 3], { loop: true, cells: true })
    // Flat slabs lie on top, and a few have come down.
    for (const x of [-1.5, 0.6, 2.1]) g.hull(boulder(rng, span(rng, 1, 1.5), 0.42, 1.2, 7).map((p) => [p[0] + x, p[1] + H + 0.92 - Math.abs(x) * 0.2, p[2]]), redrock(RED[2], seed + 5, a.h))
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const [x, z] = [s * (reach + span(rng, -2.3, 2)), (i - 1) * 2.1 + rng() * 0.5]
      const r = span(rng, 0.35, 0.72)
      g.hull(boulder(rng, r, r * 0.9, r * 0.85, 6).map((p) => [p[0] + x, p[1] + this.land.h(a.x + cos(a.r) * x + sin(a.r) * z, a.z - sin(a.r) * x + cos(a.r) * z) - foot, p[2] + z]), redrock(RED[i], seed + i, 1.2))
    }
    const m = this.stand(g, this.hard!, a.x, foot, a.z)
    m.rotation.y = a.r
  }

  /** What is left of something very large. */
  private bones() {
    const t = this.land
    const rng = mulberry(66)
    const g = new Geo()
    const pale = C(0xead9ba)
    const old = C(0xa98a72)
    const bone = (at = 0.5): Paint => (_x, y, _z, _nx, ny, nz) => ramp(mix(old, pale, clamp(0.35 + y * 0.35)), at + ny * 0.2 + nz * 0.05)
    const Y = t.h(RIBS.x, RIBS.z)
    const gy = (x: number, z: number) => t.h(RIBS.x + x, RIBS.z + z) - Y
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const x = -6 + i * 4
      const z = s * (3.3 - Math.abs(i - 1.4) * 0.5)
      const k = 1 - Math.abs(i - 1.4) * 0.14
      const b = gy(x, z)
      const p = curve([[x, b - 0.8, z], [x - 0.1, b + 1.2 * k, z + s * 0.42], [x - 0.35, b + 3 * k, z + s * 0.16], [x - 0.75, b + 4.4 * k, z - s * 1.05], [x - 1.05, b + 4.9 * k, z - s * 2.15]], 11)
      // One of them broke off long ago.
      const upTo = i === 2 && s === 1 ? 6 : 12
      g.loft(p.slice(0, upTo).map((q, j) => ({ p: q, r: [0.4 * (1 - j * 0.062), 0.27 * (1 - j * 0.058)] as [number, number] })), 6, bone(), { along: true, flat: true, carry: true })
    }
    // The backbone, half under the sand.
    for (let i = 0; i < 15; i++) {
      const x = -13.5 + i * 1.42 - (i < 5 ? (5 - i) * 0.1 : 0)
      const z = i < 5 ? (5 - i) ** 1.6 * 0.24 : 0
      const k = i < 5 ? 0.45 + i * 0.11 : 1
      const b = gy(x, z)
      g.hull(stonePoints(rng, [0.52 * k, 0.4 * k, 0.56 * k], 14, 0.8).map((q) => [q[0] + x, q[1] + b + 0.02, q[2] + z] as V3), bone())
      g.hull([[x - 0.16 * k, b + 0.1, z - 0.08], [x + 0.2 * k, b + 0.1, z - 0.08], [x - 0.16 * k, b + 0.1, z + 0.08], [x + 0.2 * k, b + 0.1, z + 0.08], [x - 0.3 * k, b + 0.74 * k, z], [x - 0.08 * k, b + 0.7 * k, z]], bone(0.56))
      for (const s of [-1, 1]) g.hull([[x - 0.16 * k, b, z + s * 0.3 * k], [x + 0.16 * k, b, z + s * 0.3 * k], [x, b + 0.24 * k, z + s * 0.34 * k], [x - 0.1 * k, b + 0.02, z + s * 1.02 * k], [x + 0.08 * k, b + 0.1, z + s * 0.96 * k]], bone(0.46))
    }
    // The skull: a long snout, and teeth as long as an arm.
    const sx = 11.5
    const b = gy(sx, 0) - 0.12
    g.move(sx - 0.4, b, 0, () => {
      const skull = (list: V3[], at = 0.5) => g.hull(list, bone(at))
      const both = (l: V3[]) => [...l, ...l.map((p) => [p[0], p[1], -p[2]] as V3)]
      skull(both([[-1.7, 0.3, 0.9], [-1.5, 1.35, 0.75], [-0.6, 1.9, 0.62], [0.35, 1.75, 0.66], [0.6, 0.62, 1.05], [-1.2, 0.2, 1.2], [-0.2, 0.42, 1.36], [-0.5, 1.2, 1.24]]))
      skull(both([[0.3, 0.72, 0.98], [0.3, 1.68, 0.56], [1.8, 1.24, 0.42], [2.75, 0.86, 0.3], [2.95, 0.5, 0.36], [1.6, 0.62, 0.78]]))
      skull(both([[-1.4, -0.15, 1.05], [-1.2, 0.24, 1.12], [0.4, 0.12, 0.98], [2.5, 0.0, 0.36], [2.6, 0.22, 0.34], [0.6, 0.3, 0.92], [0.2, -0.2, 0.8]]), 0.42)
      // Hollow eyes.
      for (const s of [-1, 1]) {
        g.hull([[-0.35, 0.98, s * 1.2], [0.2, 1.02, s * 1.16], [0.32, 1.38, s * 1.0], [-0.1, 1.56, s * 0.96], [-0.5, 1.34, s * 1.1], [-0.1, 1.2, s * 1.33]], C(0x33202e))
        g.hull([[2.1, 1.02, s * 0.3], [2.5, 0.9, s * 0.3], [2.4, 1.02, s * 0.14], [2.15, 1.14, s * 0.18]], C(0x33202e))
        // Ridge over the eye, swept back into a horn.
        g.strand([[0.5, 1.5, s * 0.95], [-0.2, 1.78, s * 1.1], [-1.1, 1.95, s * 1.35], [-2.1, 2.35, s * 1.75]], 0.26, C(0xc9ad8c), C(0xf6e6c6), { flat: 0.8, n: 6, root: 0.9 })
        for (let i = 0; i < 7; i++) {
          const f = i / 6
          const [x, z] = [0.55 + f * 2.25, s * (0.98 - f * 0.62)]
          g.strand([[x, 0.7 - f * 0.12, z], [x + 0.06, 0.36 - f * 0.1, z * 1.05], [x + 0.02, 0.02 + rng() * 0.12, z * 1.02]], 0.105 - f * 0.03, C(0xd9c39e), C(0xfff6e2), { flat: 0.8, n: 3, root: 1 })
        }
      }
    }, 0.06, 0, -0.05)
    this.stand(g, this.hard!, RIBS.x, Y, RIBS.z)
  }

  /** Colours that travellers have tied up where the canyon begins. */
  private flags() {
    const g = new Geo()
    const c = [0xb93f34, 0xe8b54a, 0x3f6f8e, 0xefe0c4, 0x4f8a72]
    const [cr, sr] = [cos(RED_GATE.r), sin(RED_GATE.r)]
    const y = this.land.h(RED_GATE.x, RED_GATE.z)
    // Across the gate, and down to two poles in front of it.
    const at = (x: number, h: number, z: number): V3 => [x * cos(ARCHES[0].r) + z * sin(ARCHES[0].r), h, -x * sin(ARCHES[0].r) + z * cos(ARCHES[0].r)]
    bunting(g, at(-4.4, 4.6, 0.9), at(4.4, 4.8, 0.9), 13, c, 0.42, 0.75, 3)
    for (const s of [-1, 1]) {
      const pole: V3 = [-6.5 * cr, 0, s * 4.6 + sr]
      const py = this.land.h(RED_GATE.x + pole[0], RED_GATE.z + pole[2]) - y
      g.loft([{ p: [pole[0], py - 0.3, pole[2]], r: 0.085 }, { p: [pole[0] + 0.05, py + 3.1, pole[2]], r: 0.06 }], 5, C(0x7d5240), { flat: true })
      bunting(g, [pole[0], py + 3, pole[2]], at(s * -4.9, 4.4, -0.6), 9, s > 0 ? c : [...c].reverse(), 0.36, 0.6, 5 + s)
    }
    this.stand(g, stylize(lambert({ side: THREE.DoubleSide }), { sway: true, hole: true, rim: 0.2 }), RED_GATE.x, y, RED_GATE.z)
  }
}

/** A dry bush that is mostly thorns. */
function thorn(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.03
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + rng() * 0.5
    const l = span(rng, 0.45, 0.85)
    const h = span(rng, 0.4, 0.95)
    const p: V3[] = [[cos(a) * 0.05, -0.03, sin(a) * 0.05], [cos(a) * l * 0.35, h * 0.45, sin(a) * l * 0.35], [cos(a + 0.2) * l * 0.75, h * 0.72, sin(a + 0.2) * l * 0.75], [cos(a - 0.1) * l, h, sin(a - 0.1) * l]]
    g.strand(p, 0.03, C(0x7a4438), C(0xc98f62), { flat: 0.9, n: 5, root: 1 })
    for (let k = 0; k < 4; k++) {
      const f = 0.35 + k * 0.17
      const j = Math.min(2, Math.floor(f * 3))
      const q = p[j].map((c, m) => c + (p[j + 1][m] - c) * (f * 3 - j)) as V3
      const b = a + (rng() - 0.5) * 2.4
      const m = span(rng, 0.14, 0.3)
      const e: V3 = [q[0] + cos(b) * m, q[1] + span(rng, 0.05, 0.22), q[2] + sin(b) * m]
      g.strand([q, e], 0.014, C(0x8c5440), C(0xd9a878), { flat: 0.9, n: 2, root: 1 })
      // The few leaves it can afford.
      if (rng() < 0.55) {
        const s = span(rng, 0.045, 0.08)
        g.leaf([[e[0] - s, e[1], e[2]], [e[0], e[1] + s * 0.6, e[2] - s], [e[0] + s, e[1], e[2]], [e[0], e[1] - s * 0.3, e[2] + s]], [0, 1, 0], mix(C(0x8d8f3e), C(0xd2b654), rng()))
      }
    }
  }
  g.bend = () => 0
  return g
}
/** A thick tuft of straw-coloured grass. */
function straw(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * y * 0.22
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.28 + rng() * 0.4
    const h = span(rng, 0.4, 0.82)
    const l = span(rng, 0.14, 0.42)
    const w = 0.03
    const d = rng() * 0.12
    const [x, z] = [cos(a) * d, sin(a) * d]
    const m: V3 = [x + cos(a) * l * 0.4, h * 0.62, z + sin(a) * l * 0.4]
    const [px, pz] = [-sin(a) * w, cos(a) * w]
    const c = mix(C(0xb98a3e), C(0xf6d27c), rng())
    g.leaf([[x - px, -0.02, z - pz], [x + px, -0.02, z + pz], [m[0] + px * 0.8, m[1], m[2] + pz * 0.8], [m[0] - px * 0.8, m[1], m[2] - pz * 0.8]], [cos(a) * 0.3, 0.9, sin(a) * 0.3], ramp(c, 0.34))
    g.leaf([[m[0] - px * 0.8, m[1], m[2] - pz * 0.8], [m[0] + px * 0.8, m[1], m[2] + pz * 0.8], [x + cos(a) * l, h, z + sin(a) * l]], [cos(a) * 0.3, 0.9, sin(a) * 0.3], ramp(c, 0.62))
  }
  g.bend = () => 0
  return g
}

// ----------------------------------------------------------------- the white island

const SNOW = C(0xe6eaff)
const SHADE = C(0x8f94dc)
/** Snow as it lies: bright on top, blue where it turns away. */
const snowy = (k = 1): Paint => (_x, _y, _z, nx, ny, nz) => mix(SHADE, SNOW, clamp(0.42 + ny * 0.5 * k + nz * 0.12 + nx * 0.06))
/** Stone with snow on whatever looks up. */
const capped = (tone: number, seed: number): Paint => {
  const p = stonePaint(tone, 0, seed)
  return (x, y, z, nx, ny, nz) => (ny > 0.42 ? mix(p(x, y, z, nx, ny, nz), SNOW, smoothstep(0.42, 0.62, ny)) : p(x, y, z, nx, ny, nz))
}

class SnowDecor extends Decor {
  protected *dress(): Generator<void> {
    const t = this.land
    const rng = mulberry(6161)
    const snow = stylize(lambert(), { hole: true, rim: 0.35 })
    const loose = stylize(lambert(), { clear: true, rim: 0.3 })
    const sway = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0.25 })
    // Only what is tall enough looks out of the snow, under the trees.
    yield* this.grass({ tall: 1.3, petals: [], pebbles: [0x7a749c, 0x9a94b8], k: (q, x, z) => (1 - q.sand * 2) * (1 - q.dirt * 2) * (1 - q.rock * 1.4) * (1 - q.forest * 3) * (0.035 + q.gold * 0.24 * smoothstep(-0.1, 0.4, noise2(x * 0.09, z * 0.09, 54))) })

    // A lip of snow hangs over every wall of ice.
    const caps = [0, 1, 2].map((v) => {
      const g = new Geo()
      g.blob([0, 0, 0], [1, 0.34, 0.82], snowy(), { detail: 2, shape: (x, y, z) => (y < 0 ? 0.62 : 1) * (1 + 0.1 * sin(x * 4.2 + v * 2) + 0.08 * sin(z * 5 + v * 3.1)) })
      for (let i = 0; i < 5; i++) {
        const x = -0.72 + i * 0.34 + rng() * 0.1
        const l = span(rng, 0.16, 0.5)
        const z = 0.74 * Math.sqrt(1 - x * x * 0.8)
        g.finish(0.35, 0.1, () => g.loft([{ p: [x, -0.02, z], r: 0.055 }, { p: [x + 0.01, -0.06 - l * 0.5, z + 0.01], r: 0.034 }, { p: [x, -0.08 - l, z], r: 0.003 }], 5, mix(C(0x8fb2f4), C(0xe8f4ff), rng()), { flat: true }))
      }
      return this.bunch(g, snow)
    })
    const ice = this.ribs([0x7e78bc, 0x6c66aa, 0x8f8ccb], 0xe8ecff, 0x3b3576)
    yield* this.cliffs(ice, () => ([0x77709a, 0x68628e, 0x8b84a8] as const).map((c, v) => {
      const g = new Geo()
      g.hull(boulder(this.rng, 0.52, 0.56, 0.46, 5 + v), capped(c, v + 9))
      return this.bunch(g, snow)
    }), {
      wide: [1.25, 1.75],
      top: (e) => {
        const back = 0.55
        const [x, z] = [e.x - e.ox * back, e.z - e.oz * back]
        this.put(caps[Math.floor(rng() * 3)], x, z, place(x, e.hi - 0.06, z, Math.atan2(e.ox, e.oz) + (rng() - 0.5) * 0.3, span(rng, 1.35, 1.85), span(rng, 0.9, 1.35), span(rng, 1.35, 1.75)))
      },
    })
    this.reefs([0x6a6490, 0x7c76a2, 0x5c5684])
    yield

    // Pillars round the hall, and what the giant sits on.
    const teeth = new Geo()
    const Y = t.h(HALL.x, HALL.z)
    teeth.finish(0.55, 0.12, () => {
      for (const q of ICE_TEETH) teeth.move(q.x - HALL.x, t.h(q.x, q.z) - Y - 0.2, q.z - HALL.z, () => {
        shard(teeth, q.h, 0.84, rng)
        for (let i = 0; i < 3; i++) teeth.move(cos(i * 2.1 + q.r) * 0.66, 0, sin(i * 2.1 + q.r) * 0.66, () => shard(teeth, q.h * span(rng, 0.28, 0.56), 0.36, rng), 0, sin(i * 2.1 + q.r) * 0.34, -cos(i * 2.1 + q.r) * 0.34)
      }, 0, cos(q.r) * 0.02 + sin(q.r) * 0.16, -cos(q.r) * 0.16)
      teeth.move(THRONE.x - HALL.x, 0, THRONE.z - HALL.z, () => {
        for (let i = 0; i < 7; i++) {
          const u = i - 3
          teeth.move(u * 0.46, -0.2, -0.75 + Math.abs(u) * 0.12, () => shard(teeth, 4.6 - Math.abs(u) * 0.72, 0.42, rng), 0, -0.1, -u * 0.1)
        }
      })
    })
    teeth.move(THRONE.x - HALL.x, 0, THRONE.z - HALL.z, () => {
      teeth.hull([[-1.5, -0.2, -0.7], [1.5, -0.2, -0.7], [1.6, -0.2, 0.9], [-1.6, -0.2, 0.9], [-1.4, 0.95, -0.6], [1.4, 0.95, -0.6], [1.42, 0.86, 0.72], [-1.42, 0.86, 0.72]], capped(0x6a6aa6, 3))
      for (const s of [-1, 1]) teeth.hull(boulder(rng, 0.42, 1.5, 0.8, 6).map((p) => [p[0] + s * 1.62, p[1], p[2] + 0.1]), capped(0x7672b0, 5 + s))
    })
    this.stand(teeth, stylize(lambert(), { hole: true, gloss: true, rim: 0.6 }), HALL.x, Y, HALL.z)
    yield

    // Jaws of a whale where the path leaves the shore.
    const heap = this.mound()
    const jaw = new Geo()
    const bone: Paint = (_x, y, _z, _nx, ny, nz) => ramp(mix(C(0x9a8a94), C(0xf0e4d4), clamp(0.3 + y * 0.18)), 0.5 + ny * 0.2 + nz * 0.06)
    const jy = t.h((JAWS[0].x + JAWS[1].x) / 2, JAWS[0].z)
    const mid = (JAWS[0].x + JAWS[1].x) / 2
    for (const [k, j] of JAWS.entries()) {
      const s = k ? 1 : -1
      const b = t.h(j.x, j.z) - jy
      const x = j.x - mid
      jaw.loft(curve([[x, b - 0.6, 0], [x + s * 0.4, b + 1.4, 0.05], [x + s * 0.2, b + 3.3, 0.1], [x - s * 1.1, b + 4.9, 0.1], [x - s * 2.3, b + 5.5, 0.12]], 12).map((p, i) => ({ p, r: [0.3 - i * 0.015, 0.2 - i * 0.009] as [number, number] })), 6, bone, { along: true, flat: true, carry: true })
      this.put(heap, j.x, j.z, this.settle(j.x, j.z, 0, 1.5, 0.55, 1.4))
    }
    bunting(jaw, [-2.5, 3.5, 0.2], [2.5, 3.6, 0.2], 7, [0xb04a4a, 0xe8d9c0, 0x4a5f9a], 0.34, 0.45, 9)
    this.stand(jaw, stylize(lambert({ side: THREE.DoubleSide }), { sway: true, hole: true, rim: 0.4 }), mid, jy, JAWS[0].z)

    // The rim of the warm spring, and of the holes in the ice.
    const rim = [0, 1, 2].map((v) => {
      const g = new Geo()
      g.hull(boulder(rng, 0.42, 0.42, 0.38, 6), stonePaint([0xa5806e, 0x8a6a68, 0xb6907c][v], 0, v + 31))
      return this.bunch(g, loose)
    })
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * 6.283 + rng() * 0.08
      // Outwards until the bank is dry.
      for (let r = 0.6; r < 1.5; r += 0.03) {
        const x = SPRING.x + cos(a) * SPRING.rx * r
        const z = SPRING.z + sin(a) * SPRING.rz * r
        const h = t.h(x, z)
        if (h < 0.1) continue
        if (t.trailAt(x, z) > 1.8 && rng() < 0.72) this.put(rim[i % 3], x, z, place(x, h - 0.12, z, rng() * 6.28, span(rng, 0.5, 1.15)))
        break
      }
    }
    const chunk = [0, 1].map(() => {
      const g = new Geo()
      g.finish(0.4, 0.06, () => g.hull(boulder(rng, 0.3, 0.26, 0.24, 5), (_x, _y, _z, nx, ny) => mix(C(0x7f9ce8), C(0xf2f8ff), clamp(0.4 + ny * 0.5 + nx * 0.15))))
      return this.bunch(g, stylize(lambert(), { gloss: true, clear: true, rim: 0.5 }))
    })
    for (const o of HOLES) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + rng() * 0.4
      const d = span(rng, 1.55, 2)
      this.put(chunk[i % 2], o.x + cos(a) * d, o.z + sin(a) * d, place(o.x + cos(a) * d, t.h(o.x + cos(a) * d, o.z + sin(a) * d) - 0.03, o.z + sin(a) * d, rng() * 6, span(rng, 0.5, 1)))
    }
    yield

    // Drifts, bare shrubs, fallen needles, floes.
    const shrubs = [61, 62].map((v) => this.bunch(bare(v), sway))
    const needles = this.bunch(litter(13, [0x6e5a78, 0x84707e, 0x5f6a72]), stylize(lambert({ side: THREE.DoubleSide }), { clear: true, rim: 0.1 }), false)
    const rocks = [0, 1].map((v) => {
      const g = new Geo()
      for (let i = 0; i < 3; i++) g.hull(boulder(rng, 0.22 - i * 0.04, 0.2, 0.2 - i * 0.03, 5).map((p) => [p[0] + cos(i * 2 + v) * 0.24, p[1], p[2] + sin(i * 2 + v) * 0.24]), capped([0x6f688f, 0x857ea6][i % 2], i + v))
      return this.bunch(g, loose)
    })
    for (let i = 0; i < 15000 * this.amount; i++) {
      if (i % 2000 === 1999) yield
      const x = span(rng, -110, 110)
      const z = span(rng, -110, 110)
      const h = t.h(x, z)
      const slope = t.slope(x, z)
      if (h < 0.1 || slope > 0.7) continue
      const b = t.biome(x, z)
      const turn = rng() * 6.28
      const roll = rng()
      if (t.trailAt(x, z) < 1.9) continue
      if (b === 'spring') continue
      if (hypot((x - FROZEN.x) / FROZEN.rx, (z - FROZEN.z) / FROZEN.rz) < 0.96 && h < 0.7) {
        if (roll < 0.012) this.put(heap, x, z, this.settle(x, z, turn, span(rng, 1.2, 2.6), span(rng, 0.12, 0.26), span(rng, 0.7, 1.4)))
        continue
      }
      // The wind lays them all the same way.
      if (roll < 0.075) this.put(heap, x, z, this.settle(x, z, 0.5 + noise2(x * 0.02, z * 0.02, 87) + (rng() - 0.5) * 0.4, span(rng, 1.2, 3.2), span(rng, 0.2, 0.52), span(rng, 0.7, 1.5)))
      else if (roll < 0.095) this.put(rocks[i % 2], x, z, place(x, h, z, turn, span(rng, 0.8, 1.6)))
      else if (b === 'taiga' && roll > 0.75) this.put(needles, x, z, place(x, h, z, turn, span(rng, 0.8, 1.4)))
      else if (b !== 'beach' && b !== 'ice' && roll > 0.7 && noise2(x * 0.11, z * 0.11, 84) > 0.2) this.put(shrubs[i % 2], x, z, place(x, h, z, turn, span(rng, 0.7, 1.25)))
    }
    const floes = [0, 1, 2].map((v) => {
      const g = new Geo()
      const pts: V3[] = []
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.28 + rng() * 0.6
        const r = span(rng, 0.75, 1.1)
        pts.push([cos(a) * r, 0.13, sin(a) * r * 0.8], [cos(a) * r * 1.08, 0.02, sin(a) * r * 0.86], [cos(a) * r * 0.9, -0.2, sin(a) * r * 0.7])
      }
      g.hull(pts, (_x, _y, _z, nx, ny) => (ny > 0.6 ? lum(SNOW, 0.96 + v * 0.02) : mix(C(0x5f78d0), C(0xb8d0ff), clamp(0.4 + nx * 0.3))))
      return this.bunch(g, this.afloat(), false)
    })
    for (let i = 0; i < 1500; i++) {
      const a = rng() * 6.283
      const r = span(rng, 78, 125)
      const [x, z] = [cos(a) * r, sin(a) * r]
      const h = t.h(x, z)
      if (h > -0.35 || h < -2.4 || t.trailAt(x, z) < 14 || noise2(x * 0.07, z * 0.07, 85) < 0.16) continue
      this.put(floes[i % 3], x, z, place(x, 0, z, rng() * 6.28, span(rng, 0.45, 1.5)))
    }
    yield
  }
}
/** A long splinter of ice. */
function shard(g: Geo, h: number, r: number, rng: () => number) {
  const n = 6
  const p: V3[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.45
    p.push([cos(a) * r * 0.92, -0.2, sin(a) * r * 0.92], [cos(a) * r, h * 0.36, sin(a) * r], [cos(a) * r * 0.7, h * (0.62 + rng() * 0.2), sin(a) * r * 0.7])
  }
  p.push([(rng() - 0.5) * r * 0.5, h, (rng() - 0.5) * r * 0.5])
  g.hull(p, (_x, y, _z, nx, ny, nz) => mix(mix(C(0x4a55b4), C(0x7f97ea), clamp(y / h)), C(0xe4f4ff), clamp(ny * 0.7 + nx * 0.36 + nz * 0.2)))
}
/** A shrub without leaves, snow in its forks. */
function bare(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.03
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + rng() * 0.6
    const l = span(rng, 0.25, 0.55)
    const h = span(rng, 0.45, 0.95)
    const p: V3[] = [[0, -0.03, 0], [cos(a) * l * 0.4, h * 0.5, sin(a) * l * 0.4], [cos(a + 0.3) * l, h, sin(a + 0.3) * l]]
    g.strand(p, 0.026, C(0x5c4a66), C(0x9a86a4), { flat: 0.9, n: 4, root: 1 })
    for (let k = 0; k < 3; k++) {
      const f = 0.4 + k * 0.2
      const q: V3 = [cos(a + 0.15) * l * f, h * f * 1.05, sin(a + 0.15) * l * f]
      const b = a + (rng() - 0.5) * 2.4
      const e: V3 = [q[0] + cos(b) * 0.2, q[1] + 0.16, q[2] + sin(b) * 0.2]
      g.strand([q, e], 0.013, C(0x6d5a78), C(0xb4a2bc), { flat: 0.9, n: 2, root: 1 })
      if (rng() < 0.6) g.blob([(q[0] + e[0]) / 2, (q[1] + e[1]) / 2 + 0.03, (q[2] + e[2]) / 2], [0.085, 0.042, 0.075], snowy(), { detail: 0 })
    }
  }
  g.blob([0, 0.02, 0], [0.34, 0.12, 0.3], snowy(0.8), { detail: 1 })
  g.bend = () => 0
  return g
}

// ----------------------------------------------------------------- the harbour

const QUAYS = [C(0xa9806a), C(0x967062), C(0x8a6d6e), C(0xb98f74)]
class PortDecor extends Decor {
  private lamp!: THREE.MeshBasicMaterial
  private readonly beams: THREE.Mesh[] = []
  private halo!: THREE.Sprite
  private bulbs!: THREE.MeshBasicMaterial

  protected *dress(): Generator<void> {
    const t = this.land as Port
    const rng = mulberry(7171)
    yield* this.grass({ tall: 1.15, petals: [[0xe6a8d8, 0xffe39a], [0xfff2ea, 0xe8a83a]], k: (q) => (1 - q.sand * 1.6) * (1 - q.dirt * 1.7) * (1 - q.rock * 1.25) * (1 - q.forest * 4) })
    yield* this.cliffs(this.ribs([0x857e98, 0x766f8c, 0x938a9c], 0xf2d4c0, 0x3e355a), () => this.stones([0x8c849c, 0x7b7390, 0x9c92a2], 0.2))
    this.reefs([0x7f7894, 0x6e6788, 0x8f869c], 0.1)
    yield
    this.quay()
    yield
    this.lighthouse(t)
    this.ring()
    this.lights()
    yield

    // Heather in cushions, and what the sea throws up.
    const sway = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0.2 })
    const flat = stylize(lambert({ side: THREE.DoubleSide }), { clear: true, rim: 0.1 })
    const heather = [71, 72, 73].map((v) => this.bunch(heath(v), sway, false))
    const wrack = [6, 7].map((v) => this.bunch(seaweed(v), flat, false))
    const sticks = [8, 9].map((v) => this.bunch(twigs(v), stylize(lambert(), { clear: true, rim: 0.2 })))
    const ferns = [44, 45].map((v) => this.bunch(fan(v, 0.8), sway))
    for (let i = 0; i < 26000 * this.amount; i++) {
      if (i % 2000 === 1999) yield
      const x = span(rng, -108, 108)
      const z = span(rng, -108, 108)
      const h = t.h(x, z)
      if (h < 0.06 || t.slope(x, z) > 0.75) continue
      const b = t.biome(x, z)
      const roll = rng()
      const turn = rng() * 6.28
      const v = i % 2
      if (b === 'beach') {
        if (h < 0.26 && roll < 0.3) this.put(wrack[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.4)))
        else if (roll > 0.93) this.put(sticks[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.4)))
        continue
      }
      if (b === 'quay' || t.trailAt(x, z) < 1.8 || hypot(x - RING.x, z - RING.z) < RING.r + 1 || hypot(x - LIGHT.x, z - LIGHT.z) < 3.4) continue
      const patch = noise2(x * 0.1, z * 0.1, 86)
      if (patch > 0.08 && roll < 0.42) this.put(heather[i % 3], x, z, place(x, h, z, turn, span(rng, 0.65, 1.2)))
      else if (patch < -0.2 && roll > 0.93) this.put(ferns[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.1)))
    }
    // Every islet has one crooked bush that the wind has combed.
    const crook = this.bunch(windswept(), sway)
    for (const o of ISLETS) this.put(crook, o.x, o.z, place(o.x, t.h(o.x, o.z), o.z, 0.4, span(rng, 1, 1.5)))
  }

  /** The wall that boats lie against, its posts and chains, and steps down to the sand. */
  private quay() {
    const t = this.land
    const rng = mulberry(72)
    const g = new Hewn()
    const X = QUAY.x1 + 0.42
    // Big blocks below, a coping of flat ones on top.
    g.move(X, 0, 0, () => stones(g, QUAY.z0 - 1, QUAY.z1 + 1, -1.7, QUAY.y - 0.14, 0.62, 5, 0.52, QUAYS), PI / 2)
    g.move(X - 0.12, 0, 0, () => stones(g, QUAY.z0 - 1.1, QUAY.z1 + 1.1, QUAY.y - 0.16, QUAY.y + 0.07, 0.95, 6, 0.23, QUAYS), PI / 2)
    // Weed where the tide comes and goes.
    for (let i = 0; i < 46; i++) {
      const z = span(rng, QUAY.z0, QUAY.z1)
      const l = span(rng, 0.25, 0.6)
      g.strand([[X + 0.33, span(rng, -0.05, 0.3), z], [X + 0.4, -0.2, z + 0.05], [X + 0.36, -0.2 - l, z]], 0.07, C(0x5c6b3a), C(0x43583c), { flat: 0.3, n: 3, up: [1, 0, 0], root: 1 })
    }
    // Posts with a chain between them, open where a pier begins.
    const gap = (z: number) => PIERS.some((p) => Math.abs(z - p.z - 0) < 2.2)
    let last: number | null = null
    for (let z = QUAY.z0 + 1; z <= QUAY.z1 - 0.5; z += 3.2) {
      if (gap(z)) {
        last = null
        continue
      }
      g.move(X - 0.2, QUAY.y, z, () => {
        g.box(0.34, 1.15, 0.34, worn(C(0x7d5a46)), 0.04)
        g.move(0, 0.94, 0, () => g.box(0.42, 0.13, 0.42, C(0x4b5580), 0.03))
        g.move(0, 1.13, 0, () => g.hull([[-0.17, 0, -0.17], [0.17, 0, -0.17], [0.17, 0, 0.17], [-0.17, 0, 0.17], [0, 0.17, 0]], ramp(C(0x8d6a52), 0.62)))
      }, (rng() - 0.5) * 0.12)
      if (last !== null && !gap((last + z) / 2)) for (let i = 0; i < 13; i++) {
        const f = (i + 0.5) / 13
        const y = QUAY.y + 0.88 - sin(f * PI) * 0.42
        const lean = cos(f * PI) * 0.42
        g.move(X - 0.2, y, last + (z - last) * f, () => g.box(i % 2 ? 0.045 : 0.13, i % 2 ? 0.13 : 0.045, 0.26, C(0x4f6cb0), 0.015, true), 0, lean)
      }
      last = z
    }
    // Steps down to the sand in the south.
    for (let i = 0; i < 6; i++) {
      const z = QUAY.z1 - 0.1 + i * 0.52
      const y = QUAY.y - 0.02 - i * 0.2
      let x = 7.1
      while (x < 12.9) {
        const w = Math.min(12.9 - x, span(rng, 0.8, 1.4))
        g.move(x + w / 2, y - 0.17, z, () => g.box(w - 0.02, 0.34, 0.66, ramp(QUAYS[Math.floor(rng() * 4)], 0.42 + rng() * 0.2), 0.05, true))
        x += w
      }
    }
    for (const x of [6.7, 13.3]) g.move(x, QUAY.y - 1.3, QUAY.z1 + 0.9, () => stones(g, -1.6, 1.6, 0, 1.5, 0.55, 8 + x, 0.42, QUAYS), PI / 2)
    // Posts in the water, where a boat can be made fast.
    for (const p of PIERS) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const [x, z] = [p.x + 3 + i * 5.6, p.z + s * (p.w * 1 + 0.55)]
      g.move(x, 0, z, () => {
        g.loft([{ p: [0, -4, 0], r: 0.19 }, { p: [0.02, 1.7, 0], r: 0.16 }, { p: [0.02, 1.78, 0], r: 0.13 }], 7, worn(C(0x72543f)), { flat: true })
        for (let k = 0; k < 3; k++) g.loft(Array.from({ length: 9 }, (_, n) => ({ p: [cos((n / 8) * 6.283) * 0.2, 1.02 + k * 0.07, sin((n / 8) * 6.283) * 0.2] as V3, r: 0.035 })), 4, ramp(C(0xc2a274), 0.42 + k * 0.1), { along: true, close: false, flat: true })
      })
    }
    // Boxes, coils and a net hung up to dry, out of everybody's way.
    for (const [x, z, s, r] of [[29.2, -23.2, 1, 0.2], [28.3, -23.6, 0.8, 0.9], [29, -22.3, 0.7, -0.3], [28.9, -23.1, 0.62, 0.5]] as [number, number, number, number][]) {
      const y = QUAY.y + (s === 0.62 ? 0.75 : 0)
      g.move(x, y, z, () => {
        g.box(0.78 * s, 0.74 * s, 0.78 * s, worn(C(0x9c7452)), 0.03)
        for (const k of [-1, 1]) g.move(k * 0.27 * s, 0, 0, () => g.box(0.12 * s, 0.77 * s, 0.82 * s, worn(C(0x6d4e3c)), 0.02))
      }, r)
    }
    g.move(28.6, QUAY.y, 23.4, () => {
      for (let i = 0; i < 4; i++) g.loft(Array.from({ length: 15 }, (_, k) => ({ p: [cos((k / 14) * 6.283) * (0.42 - i * 0.03), 0.06 + i * 0.09, sin((k / 14) * 6.283) * (0.42 - i * 0.03)] as V3, r: 0.055 })), 5, ramp(C(0xc2a274), 0.38 + i * 0.08), { along: true, close: false, flat: true })
    })
    this.stand(g, stylize(lambert(), { rim: 0.3 }))
    void t
  }

  /** Seen from far out at sea. */
  private lighthouse(t: Port) {
    const y0 = t.h(LIGHT.x, LIGHT.z)
    const rng = mulberry(73)
    const g = new Hewn()
    const n = 14
    const H = 10.2
    const rows = 17
    const ring = (y: number, r: number, turn = 0): V3[] => Array.from({ length: n }, (_, k) => [cos(((k + turn) / n) * 6.283) * r, y, sin(((k + turn) / n) * 6.283) * r] as V3)
    const wide = (f: number) => 2.5 - 0.95 * f ** 0.8
    for (let i = 0; i < rows; i++) {
      const [a, b] = [i / rows, (i + 1) / rows]
      const red = (i >= 5 && i <= 7) || (i >= 11 && i <= 13)
      g.grid([ring(a * H - (i ? 0 : 0.4), wide(a) + 0.02, (i % 2) * 0.5), ring(b * H - 0.03, wide(b), (i % 2) * 0.5)], (_i: number, k: number) => {
        const c = red ? C(0xa8463e) : C(0xdccdbc)
        const q = ramp(mix(c, C(0x9088a8), rng() * 0.16), 0.36 + rng() * 0.22)
        return (_x: number, y: number, _z: number, nx: number, _ny: number, nz: number) => ramp(q, 0.44 + (y / H) * 0.12 + nx * 0.05 + nz * 0.08 - (k % 2) * 0.02)
      }, { loop: true, cells: true })
    }
    g.move(0, -0.35, 0, () => g.loft([{ p: [0, 0, 0], r: 3 }, { p: [0, 0.55, 0], r: 2.86 }, { p: [0, 0.72, 0], r: 2.6 }], n, (_x, y, _z, _nx, ny) => ramp(QUAYS[2], 0.36 + ny * 0.26 + y * 0.1), { flat: true }))
    // Door towards the path, small windows up the stairs.
    g.move(0, 0.32, 0, () => {
      g.move(0, 0, 2.42, () => {
        g.box(1.15, 1.95, 0.3, worn(C(0x6e4c3c)), 0.05)
        for (const u of [-0.32, 0, 0.32]) g.move(u, 0.08, 0.1, () => g.box(0.27, 1.75, 0.14, worn(C(0x8d6448)), 0.02))
        for (const u of [0.45, 1.3]) g.move(0, u, 0.19, () => g.box(0.98, 0.1, 0.05, C(0x4b5580), 0.01))
        for (const s of [-1, 1]) g.move(s * 0.68, 0, 0.02, () => g.box(0.26, 2.05, 0.42, worn(C(0xa9988c)), 0.05))
        g.move(0, 2, 0.02, () => g.box(1.7, 0.28, 0.46, worn(C(0xb4a294)), 0.06))
      })
    }, 0.35)
    for (const [k, y] of [[1.4, 3.6], [3.6, 5.6], [0.4, 7.4], [5.1, 4.4]] as const) {
      const r = wide(y / H) - 0.02
      g.move(cos(k) * r, y, sin(k) * r, () => {
        g.box(0.62, 0.86, 0.2, worn(C(0xa9988c)), 0.04, true)
        g.finish(0, 0.75, () => g.box(0.34, 0.56, 0.26, C(0xffcf7e), 0.02, true))
      }, PI / 2 - k)
    }
    // Gallery and lantern.
    g.loft([{ p: [0, H - 0.5, 0], r: 1.6 }, { p: [0, H - 0.05, 0], r: 2.3 }, { p: [0, H + 0.12, 0], r: 2.34 }], n, (_x, _y, _z, _nx, ny) => ramp(C(0x8d7a80), 0.42 + ny * 0.24), { flat: true })
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283
      g.move(cos(a) * 2.18, H + 0.1, sin(a) * 2.18, () => g.box(0.09, 0.85, 0.09, C(0x4b5580), 0.015))
    }
    for (const y of [0.55, 0.92]) g.loft(Array.from({ length: n + 1 }, (_, k) => ({ p: [cos((k / n) * 6.283) * 2.18, H + y, sin((k / n) * 6.283) * 2.18] as V3, r: 0.045 })), 4, C(0x5f6ea6), { along: true, close: false, flat: true })
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283
      g.move(cos(a) * 1.18, H + 0.1, sin(a) * 1.18, () => g.box(0.15, 1.75, 0.15, worn(C(0x6e5a6a)), 0.02), -a)
    }
    g.loft([{ p: [0, H + 1.8, 0], r: 1.62 }, { p: [0, H + 2.05, 0], r: 1.5 }, { p: [0, H + 3.05, 0], r: 0.24 }, { p: [0, H + 3.2, 0], r: 0.1 }], 9, (_x, y, _z, nx, _ny, nz) => ramp(C(0xa8463e), 0.4 + (y - H - 1.8) * 0.1 + nx * 0.1 + nz * 0.1), { flat: true })
    g.finish(0.8, 0, () => g.blob([0, H + 3.34, 0], 0.2, C(0xe0a052), { detail: 1 }))
    this.stand(g, stylize(lambert(), { hole: true, gloss: true, rim: 0.35 }), LIGHT.x, y0, LIGHT.z)
    // The light itself, and what it throws out over the sea.
    this.lamp = new THREE.MeshBasicMaterial({ color: 0xffe2a0 })
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), this.lamp)
    lamp.position.set(LIGHT.x, y0 + H + 1, LIGHT.z)
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc26a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }))
    this.halo.scale.setScalar(9)
    this.halo.position.copy(lamp.position)
    this.halo.renderOrder = 5
    this.group.add(lamp, this.halo)
    for (const s of [0, PI]) {
      const cone = new THREE.CylinderGeometry(5.6, 0.5, 62, 20, 1, true).translate(0, 31, 0).rotateX(PI / 2)
      const m = new THREE.Mesh(cone, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
        vertexShader: 'varying float vL; varying float vF; void main() { vL = position.z / 62.0; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vF = abs( dot( normalize( normalMatrix * normal ), normalize( - p.xyz ) ) ); gl_Position = projectionMatrix * p; }',
        fragmentShader: 'uniform float uK; varying float vL; varying float vF; void main() { float a = pow( 1.0 - vL, 1.7 ) * smoothstep( 0.0, 0.02, vL ) * smoothstep( 0.05, 0.9, vF ) * uK; gl_FragColor = vec4( vec3( 1.0, 0.82, 0.5 ) * a, a ); }',
      }))
      m.position.copy(lamp.position)
      m.rotation.set(0.05, s, 0, 'YXZ')
      m.renderOrder = 5
      m.frustumCulled = false
      this.beams.push(m)
      this.group.add(m)
    }
  }

  /** Banners round the place where people fight for money. */
  private ring() {
    const g = new Geo()
    const y = this.land.h(RING.x, RING.z)
    const c = [0xa8323a, 0x38508c, 0xd9a441, 0x3f7a6a]
    for (let i = 0; i < 4; i++) {
      const a = 0.6 + (i / 4) * 6.283
      const [x, z] = [cos(a) * (RING.r + 1.3), sin(a) * (RING.r + 1.3)]
      const b = this.land.h(RING.x + x, RING.z + z) - y
      g.loft([{ p: [x, b - 0.4, z], r: 0.1 }, { p: [x, b + 3.9, z], r: 0.07 }], 5, C(0x6e4c3c), { flat: true })
      const [dx, dz] = [-sin(a), cos(a)]
      g.loft([{ p: [x - dx * 0.62, b + 3.7, z - dz * 0.62], r: 0.045 }, { p: [x + dx * 0.62, b + 3.7, z + dz * 0.62], r: 0.045 }], 5, C(0x8d6448), { along: true, flat: true })
      const q = (u: number, v: number): V3 => [x + dx * u * 0.52 + cos(a) * 0.08, b + 3.66 - v, z + dz * u * 0.52 + sin(a) * 0.08]
      g.bend = (_x, yy) => Math.max(0, b + 3.6 - yy) * 0.09
      const col = C(c[i])
      for (const s of [-1, 1]) {
        g.leaf([q(0, 0), q(s, 0), q(s, 1.5), q(0, 1.7)], [cos(a) + dx * s * 0.4, 0.4, sin(a) + dz * s * 0.4], ramp(col, s > 0 ? 0.55 : 0.38))
        g.leaf([q(0, 1.7), q(s, 1.5), q(s * 0.62, 2.2)], [cos(a), 0.3, sin(a)], ramp(col, s > 0 ? 0.42 : 0.3))
      }
      // Two crossed marks: a fight for money.
      const m = (u: number, v: number): V3 => {
        const p = q(u, v)
        return [p[0] + cos(a) * 0.012, p[1], p[2] + sin(a) * 0.012]
      }
      for (const s of [-1, 1]) g.leaf([m(-0.42 * s, 0.42), m(-0.3 * s, 0.36), m(0.42 * s, 1.06), m(0.3 * s, 1.12)], [cos(a), 0.4, sin(a)], C(0xf4e2bc))
      g.bend = () => 0
    }
    this.stand(g, stylize(lambert({ side: THREE.DoubleSide }), { sway: true, hole: true, rim: 0.2 }), RING.x, y, RING.z)
  }

  /** Coloured lamps on lines across the square. */
  private lights() {
    const g = new Geo()
    const b = new Geo()
    const hues = [0xff8a5c, 0xffd257, 0x7fe0b0, 0x8ab8ff, 0xff9ad0]
    const posts: [number, number][] = [[29.4, -17.5], [18.5, -21.6], [17.2, 18.6], [29.3, 6.4], [29.4, 17.8]]
    for (const [x, z] of posts) {
      g.loft([{ p: [x, QUAY.y - 0.3, z], r: 0.1 }, { p: [x, QUAY.y + 4.3, z], r: 0.07 }], 6, C(0x7a563f), { flat: true })
      g.hull([[x - 0.12, QUAY.y + 4.3, z - 0.12], [x + 0.12, QUAY.y + 4.3, z - 0.12], [x + 0.12, QUAY.y + 4.3, z + 0.12], [x - 0.12, QUAY.y + 4.3, z + 0.12], [x, QUAY.y + 4.55, z]], C(0x4b5580))
    }
    for (const [i, j] of [[0, 1], [3, 0], [3, 2], [3, 4], [2, 4]] as const) {
      const [a, c] = [posts[i], posts[j]]
      const L = hypot(a[0] - c[0], a[1] - c[1])
      const at = (f: number): V3 => [a[0] + (c[0] - a[0]) * f, QUAY.y + 4.2 - sin(f * PI) * L * 0.055, a[1] + (c[1] - a[1]) * f]
      g.loft(Array.from({ length: 15 }, (_, k) => ({ p: at(k / 14), r: 0.016 })), 4, C(0x54465c), { along: true, close: false, flat: true })
      const n = Math.round(L / 1.35)
      for (let k = 0; k < n; k++) {
        const p = at((k + 0.5) / n)
        const h = C(hues[(k + i) % hues.length])
        b.blob([p[0], p[1] - 0.17, p[2]], [0.12, 0.15, 0.12], h, { detail: 1 })
        g.blob([p[0], p[1] - 0.03, p[2]], [0.06, 0.05, 0.06], C(0x54465c), { detail: 0 })
      }
    }
    this.stand(g, stylize(lambert(), { hole: true, rim: 0.3 }))
    this.bulbs = new THREE.MeshBasicMaterial({ vertexColors: true })
    const m = new THREE.Mesh(b.build(), this.bulbs)
    this.group.add(m)
  }

  override update(dt: number, _light: THREE.Color, dark: number) {
    const turn = U.uTime.value * 0.42
    for (const [i, b] of this.beams.entries()) {
      b.rotation.y = turn + i * PI
      ;(b.material as THREE.ShaderMaterial).uniforms.uK.value = dark * 0.34
      b.visible = dark > 0.03
    }
    this.halo.material.opacity = 0.12 + dark * 0.75
    this.lamp.color.setRGB(1 + dark * 2.6, 0.86 + dark * 1.6, 0.52 + dark * 0.6)
    this.bulbs.color.setScalar(0.85 + dark * 1.9)
    void dt
  }
}
/** A cushion of heather in bloom. */
function heath(seed: number): Geo {
  const rng = mulberry(seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.12
  const bloom = [C(0xc27ab8), C(0xa862a8), C(0xe09ac4)][seed % 3]
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996 + rng() * 0.5
    const d = Math.sqrt(i / 30) * 0.42
    const [x, z] = [cos(a) * d, sin(a) * d]
    const h = span(rng, 0.2, 0.4) * (1.15 - d * 0.9)
    const l = 0.1
    const top: V3 = [x + cos(a) * l, h, z + sin(a) * l]
    const w = 0.035
    const [px, pz] = [-sin(a) * w, cos(a) * w]
    const c = mix(C(0x5d6b3e), C(0x8d9650), rng())
    g.leaf([[x - px, -0.02, z - pz], [x + px, -0.02, z + pz], [top[0] + px, h * 0.62, top[2] + pz], [top[0] - px, h * 0.62, top[2] - pz]], [cos(a) * 0.4, 0.85, sin(a) * 0.4], ramp(c, 0.4))
    const p = mix(bloom, C(0xffd6ea), rng() * 0.35)
    for (const s of [-1, 1]) g.leaf([[top[0] - px * 1.5, h * 0.55, top[2] - pz * 1.5], [top[0] + px * 1.5, h * 0.55, top[2] + pz * 1.5], [top[0] + cos(a) * 0.03, h * 1.12, top[2] + sin(a) * 0.03]], [cos(a) * 0.5 + px * s * 9, 0.8, sin(a) * 0.5 + pz * s * 9], ramp(p, s > 0 ? 0.58 : 0.4))
  }
  g.bend = () => 0
  return g
}
/** A small tree the wind has pushed over to one side. */
function windswept(): Geo {
  const rng = mulberry(74)
  const g = new Geo()
  g.bend = (_x, y) => Math.max(0, y - 0.6) * 0.03
  g.loft(curve([[0, -0.2, 0], [0.12, 0.7, 0], [0.55, 1.4, 0.05], [1.25, 1.85, 0.1]], 7).map((p, i) => ({ p, r: 0.17 - i * 0.014 })), 6, (_x, y, _z, _nx, ny) => ramp(C(0x6e5252), 0.4 + y * 0.08 + ny * 0.2), { along: true, flat: true })
  const pal = green(0xb4b25a, 0x7f8a45, 0x55623f, 0x33403c)
  clump(g, [1.35, 2, 0.1], [0.95, 0.42, 0.66], pal, 40, 0.42, rng, { wide: 0.42 })
  clump(g, [0.7, 1.75, -0.35], [0.62, 0.32, 0.5], pal, 24, 0.38, rng, { wide: 0.42 })
  clump(g, [2.1, 1.95, 0.25], [0.6, 0.28, 0.44], pal, 22, 0.36, rng, { wide: 0.42 })
  g.bend = () => 0
  return g
}

export function decorOf(land: Land, ground: Ground, amount: number): Decor {
  switch (land.id) {
    case 'red': return new RedDecor(land, ground, amount)
    case 'snow': return new SnowDecor(land, ground, amount)
    case 'port': return new PortDecor(land, ground, amount)
    case 'mist': return new MistDecor(land, ground, amount)
    default: return new HomeDecor(land, ground, amount)
  }
}
