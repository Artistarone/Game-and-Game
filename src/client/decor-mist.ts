// The island in the mist: grass that breathes, trunks as wide as houses, stones that wait for the sun.

import * as THREE from 'three'
import { HALF, SIZE, type Land } from '../sim/land.ts'
import { CAPS, DAWN, GATE_HALF, HOLLOW, MIST_GATES, MOON_POND, RAYS, SPIRES, STUMPS, TRUNKS } from '../sim/lands.ts'
import { clamp, mulberry, noise2, smoothstep, type Rng } from '../sim/rng.ts'
import { litter, twigs } from './beach.ts'
import { Decor, place, span } from './decor.ts'
import { clump, frond, green, limb, shard, stonePaint } from './flora.ts'
import { crest } from './gear.ts'
import { C, Geo, curve, mix, ramp, type Paint, type V3 } from './geo.ts'
import { broadLeaf, cap, capShelf, moonShards, PALE, roundStone, strings } from './glades.ts'
import { glowTexture, lambert, stylize, U } from './style.ts'

const { hypot, cos, sin } = Math
const VEIL = green(0x9fb4ff, 0x5a62ea, 0x4232b4, 0x241668)

/** A trunk whose top is lost in the mist. `gy` is the height of the ground, from the foot of the tree. */
function trunk(r: number, seed: number, gy: (x: number, z: number) => number): Geo {
  const rng = mulberry(8100 + seed)
  const g = new Geo()
  const S = 14
  const [s1, s2] = [rng() * 6, rng() * 6]
  const lobe = (a: number) => 1 + 0.13 * sin(a * 3 + s1) + 0.09 * sin(a * 5 + s2)
  const lean: V3 = [(rng() - 0.5) * 1.6, 0, (rng() - 0.5) * 1.6]
  const ring = (y: number, k: number, turn: number): V3[] => Array.from({ length: S }, (_, i) => {
    const a = (i / S) * 6.283 + turn
    const q = r * k * lobe(a) * (i % 2 ? 0.95 : 1.05)
    return [cos(a) * q + lean[0] * (y / 12) ** 2, y, sin(a) * q + lean[2] * (y / 12) ** 2] as V3
  })
  const haze = C(0x9a88ea)
  const bark: Paint = (x, y, z, nx, ny, nz) => {
    const a = Math.atan2(z, x)
    const side = 0.36 + nz * 0.12 + nx * 0.08 + ny * 0.24 + sin(a * 11 + y * 0.6 + s1) * 0.07
    const c = mix(C(0x35214f), C(0x6c4a86), clamp(0.25 + y * 0.09))
    // Moss climbs the side that never sees the sun.
    const moss = smoothstep(0.1, 0.5, noise2(a * 1.4 + s1, y * 0.5, seed + 3) + (nz < 0 ? 0.25 : 0) - y * 0.05)
    return mix(ramp(mix(c, C(0x2f6ab0), moss * 0.6), side), haze, smoothstep(4.5, 14, y) * 0.75)
  }
  const at: [number, number][] = [[-0.5, 1.6], [0.25, 1.32], [0.95, 1.12], [2, 0.98], [3.6, 0.88], [6, 0.8], [9, 0.74], [12.5, 0.68], [17, 0.6]]
  g.grid(at.map(([y, k], i) => ring(y, k, i * 0.05)), bark, { loop: true })
  // Roots like the backs of large animals.
  const n = 7 + (seed % 2)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.4
    const L = r * span(rng, 1.9, 2.7)
    const w = r * span(rng, 0.24, 0.34)
    const b = a + (rng() - 0.5) * 0.7
    const p = (d: number, y: number, e = a): V3 => {
      const [x, z] = [cos(e) * d, sin(e) * d]
      return [x, y + gy(x, z) * smoothstep(r * 0.8, r * 1.6, d), z]
    }
    const pts = curve([p(r * 0.75, r * 0.95), p(r * 1.18, r * 0.46), p(r * 1.62, r * 0.17, (a + b) / 2), p(L, -0.16, b)], 8)
    g.loft(pts.map((q, k) => ({ p: q, r: [w * (1.1 - k * 0.11), w * (1.35 - k * 0.15)] as [number, number] })), 7, (_x, y, _z, nx, ny, nz) => ramp(mix(C(0x35214f), C(0x6a4882), clamp(0.3 + y * 0.35)), 0.36 + ny * 0.32 + nz * 0.08 + nx * 0.05), { along: true, flat: true })
  }
  // Steps for something small.
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.283
    const y = span(rng, 0.7, 3.8)
    const k = r * lobe(a) * (y < 2 ? 1.02 : 0.88)
    capShelf(g, [cos(a) * k, y, sin(a) * k], a, span(rng, 0.26, 0.56), C(0x2c49b0), C(0x4fd8ff))
  }
  // Arms, and what hangs from them.
  g.bend = (_x, y) => Math.max(0, 7.5 - y) * 0.03
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + rng() * 0.7
    const L = r * 0.8 + span(rng, 1.8, 3.2)
    const y = span(rng, 5.6, 7.6)
    const e: V3 = [cos(a) * L, y + span(rng, -0.4, 0.8), sin(a) * L]
    limb(g, [[cos(a) * r * 0.5, y - 0.8, sin(a) * r * 0.5], [cos(a) * L * 0.6, y + 0.3, sin(a) * L * 0.6], e], 0.3, 0.1, C(0x6a4c8c), 6, 5)
    clump(g, e, [1.1, 0.5, 1.1], VEIL, 34, 0.62, rng, { wide: 0.42 })
    strings(g, [e[0], e[1] - 0.2, e[2]], 1.15, 9, [1.4, 3.7], VEIL, rng, 0.9, C(0x8ad8ff), 1.7)
  }
  g.bend = () => 0
  return g
}

/** Fingers that reach out of the ground, as if this were the bottom of a sea. */
function fingers(seed: number, c0 = 0xa01f9c, c1 = 0xff8ad8): Geo {
  const rng = mulberry(8300 + seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.07
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283 + rng() * 0.6
    const d = span(rng, 0.03, 0.22)
    const h = span(rng, 0.42, 0.98)
    const out = span(rng, 0.1, 0.3)
    const pts = curve([[cos(a) * d, -0.04, sin(a) * d], [cos(a) * (d + out * 0.7), h * 0.45, sin(a) * (d + out * 0.7)], [cos(a + 0.5) * (d + out * 0.8), h * 0.78, sin(a + 0.5) * (d + out * 0.8)], [cos(a) * (d + out), h, sin(a) * (d + out)]], 6)
    g.finish(0, 0.16, () => {
      g.loft(pts.map((p, k) => ({ p, r: (k === 6 ? 0.026 : 0.05) - k * 0.002, c: ramp(mix(C(c0), C(c1), k / 6), 0.42 + (i % 3) * 0.09) })), 5, C(c1), { along: true, flat: true })
      for (let k = 1; k < 6; k++) for (const s of [-1, 1]) {
        if (rng() < 0.25) continue
        const p = pts[k]
        const b = a + s * 1.5 + (rng() - 0.5) * 0.7
        const L = span(rng, 0.07, 0.13)
        g.loft([{ p, r: 0.026 }, { p: [p[0] + cos(b) * L, p[1] + L * 0.7, p[2] + sin(b) * L], r: 0.019 }], 4, ramp(mix(C(c0), C(c1), 0.35 + k * 0.12), 0.56), { along: true, flat: true })
      }
    })
  }
  g.bend = () => 0
  return g
}

/** Large leaves round a middle, with or without a bud in it. */
function broad(seed: number, o: { low: number; lit: number; L: number; n: number; bud?: number; up?: number }): Geo {
  const rng = mulberry(8400 + seed)
  const g = new Geo()
  g.bend = (_x, y) => y * 0.09
  for (let i = 0; i < o.n; i++) {
    const inner = i >= o.n * 0.6
    const a = i * 2.39996 + rng() * 0.3
    const L = o.L * span(rng, 0.85, 1.15) * (inner ? 0.72 : 1)
    broadLeaf(g, [cos(a) * 0.05, 0.03 + (inner ? 0.06 : 0), sin(a) * 0.05], a, L, L * 0.21, L * (o.up ?? 0.42) * (inner ? 1.5 : 1), L * 0.24, C(o.low), C(o.lit))
  }
  if (o.bud) {
    const c = C(o.bud)
    const y = o.L * 0.56
    g.strand([[0, 0, 0], [0.03, y * 0.6, 0.02], [0.05, y, 0.03]], 0.03, C(o.low), C(o.lit), { flat: 0.9, n: 3, root: 1 })
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.283
      const q = (r: number, w: number, h: number): V3 => [0.05 + cos(a + w) * r, y + h, 0.03 + sin(a + w) * r]
      g.finish(0, 0.12, () => {
        g.leaf([q(0.02, 0, -0.03), q(0.11, 0.45, 0.07), q(0.03, 0, 0.27)], [cos(a + 0.4), 0.5, sin(a + 0.4)], ramp(c, 0.56))
        g.leaf([q(0.02, 0, -0.03), q(0.03, 0, 0.27), q(0.11, -0.45, 0.07)], [cos(a - 0.4), 0.4, sin(a - 0.4)], ramp(c, 0.4))
      })
    }
  }
  g.bend = () => 0
  return g
}

/** Two trees that have grown into one another over a gap, hung with strips of cloth by those who went through. */
export function gateTree(seed: number, gy: (x: number, z: number) => number): Geo {
  const rng = mulberry(8500 + seed)
  const g = new Geo()
  const c = mix(PALE, C(0x7a66b8), 0.35)
  const H = GATE_HALF
  for (const s of [-1, 1]) {
    const b = gy(s * H, 0)
    const k = s * 0.24
    limb(g, [[s * H * 1.04, b - 0.3, 0], [s * H * 1.12, 1.2, k * 0.4], [s * H * 0.92, 2.6, k], [s * 0.5, 3.85, k * 1.3], [-s * 0.6, 4.5, -k * 0.8], [-s * 1.25, 5.3, -k * 1.6]], 0.44, 0.12, c, 7, 11)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + s
      const [x, z] = [s * H * 1.04 + cos(a) * 1.05, sin(a) * 1.05]
      limb(g, [[s * H * 1.04 + cos(a) * 0.2, b + 0.7, sin(a) * 0.2], [s * H * 1.04 + cos(a) * 0.62, b + 0.24, sin(a) * 0.62], [x, gy(x, z) - 0.12, z]], 0.2, 0.08, c, 5, 3)
    }
    limb(g, [[s * H * 0.98, 2.3, k * 0.8], [s * H * 1.5, 3.1, k * 2], [s * H * 1.75, 3.9, k * 2.4]], 0.14, 0.05, c, 5, 3)
    g.bend = (_x, y) => Math.max(0, y - 3) * 0.03
    clump(g, [s * H * 1.75, 4, k * 2.4], [0.85, 0.46, 0.8], VEIL, 32, 0.44, rng, { wide: 0.44 })
    clump(g, [-s * 1.35, 5.4, -k * 1.6], [0.95, 0.5, 0.85], VEIL, 34, 0.44, rng, { wide: 0.44 })
    strings(g, [s * H * 1.75, 3.8, k * 2.4], 0.8, 6, [0.5, 1.4], VEIL, rng, 1, C(0x8ae8ff), 1.2)
    strings(g, [-s * 1.3, 5.1, -k * 1.6], 0.8, 5, [0.4, 0.9], VEIL, rng, 1, C(0x8ae8ff), 1.2)
    g.bend = () => 0
  }
  clump(g, [0, 5, 0], [1.05, 0.5, 0.8], VEIL, 34, 0.46, rng, { wide: 0.44 })
  // Knotted to the arch, one for everybody who came back.
  for (let i = 0; i < 13; i++) {
    const u = -1 + (i / 12) * 2
    const y = 4.28 - Math.abs(u) ** 2.2 * 1.35
    const x = u * H * 0.86
    const col = C([0xc8404a, 0xf0ead8, 0x3f62c8, 0xe2a83c][Math.floor(rng() * 4)])
    const L = span(rng, 0.45, 0.95)
    const w = 0.055
    g.bend = (_x, yy) => 0.02 + Math.max(0, y - yy) * 0.2
    const z = (rng() - 0.5) * 0.4
    for (const [d, q] of [[1, 0.54], [-1, 0.4]] as const) g.leaf([[x - w, y, z + d * 0.02], [x + w, y, z + d * 0.02], [x + w * 1.2 + d * 0.03, y - L, z + d * 0.07], [x + d * 0.03, y - L * 0.88, z + d * 0.07], [x - w * 1.2 + d * 0.03, y - L, z + d * 0.07]], [0, 0.3, d], ramp(col, q))
    g.bend = () => 0
  }
  return g
}

/** An axe somebody left in the wood, long ago. */
function lostAxe(): Geo {
  const g = new Geo()
  g.move(0, 0, 0, () => {
    limb(g, [[0, 0.05, 0], [0.02, 0.45, 0], [0, 0.88, 0.02]], 0.03, 0.036, C(0x8a7484), 5, 4)
    g.finish(0.35, 0, () => g.hull([[-0.04, 0.0, -0.06], [0.04, 0, -0.06], [-0.045, 0.16, -0.07], [0.045, 0.16, -0.07], [-0.01, -0.08, 0.24], [0.01, -0.08, 0.24], [-0.01, 0.2, 0.26], [0.01, 0.2, 0.26]], (_x, _y, z, _nx, ny) => ramp(mix(C(0x8a4a3a), C(0xa89cb8), clamp(z * 3 + 0.2)), 0.46 + ny * 0.2)))
  }, 0.4, 0.35, 0.9)
  return g
}

export class MistDecor extends Decor {
  private crests!: THREE.MeshBasicMaterial
  private moon!: THREE.ShaderMaterial
  private sheet!: THREE.ShaderMaterial
  private motes!: THREE.ShaderMaterial

  protected *dress(): Generator<void> {
    const t = this.land
    const rng = mulberry(7373)
    const sway = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, gloss: true, rim: 0.3 })
    const flat = stylize(lambert({ side: THREE.DoubleSide }), { clear: true, rim: 0.1 })
    const loose = stylize(lambert(), { clear: true, gloss: true, rim: 0.4 })
    const tall = stylize(lambert({ side: THREE.DoubleSide }), {
      sway: true, hole: true, gloss: true, rim: 0.3, key: 'giant',
      edit: (s) => {
        s.fragmentShader = s.fragmentShader.replace('float styleFade = 1.0;', `
          // Lost in the mist above, and out of the way where it would stand before the player.
          float styleFade = 1.0 - smoothstep( 9.0, 15.0, vWorld.y );
          if ( vViewPosition.z < uHole.w - 1.2 ) styleFade = min( styleFade, 1.0 - smoothstep( uOver.x + 0.7, uOver.x + 2.4, vWorld.y ) );`)
      },
    })
    yield* this.grass({
      tall: 1.5, petals: [[0xe6ecff, 0xffe9a8], [0xff9ae6, 0x8a3ad8], [0xa8f2ff, 0x4a6ae0]], pebbles: [0x5a66b4, 0x8a90dc],
      k: (q, x, z) => (0.16 + 0.84 * smoothstep(-0.05, 0.45, noise2(x * 0.075, z * 0.075, 55))) * (1 - q.sand * 1.5) * (1 - q.dirt * 1.7) * (1 - q.rock * 1.15) * (1 - q.forest * 0.35) * (1 - 0.86 * smoothstep(5.2, 3.6, hypot(x - DAWN.x, z - DAWN.z))),
    })
    yield* this.cliffs(this.ribs([0x5a55a8, 0x4b4894, 0x6b63b8], 0xc4beff, 0x241a58), () => this.stones([0x4e60b8, 0x5b56a8, 0x6a74c8], 0))
    this.reefs([0x57529e, 0x4a4890, 0x6660b0])
    yield

    for (const [i, q] of TRUNKS.entries()) {
      const y = t.h(q.x, q.z)
      this.stand(trunk(q.r, i, (x, z) => t.h(q.x + x, q.z + z) - y), tall, q.x, y, q.z)
      yield
    }
    for (const [i, q] of MIST_GATES.entries()) {
      const y = t.h(q.x, q.z)
      const [c, s] = [cos(q.r), sin(q.r)]
      const m = this.stand(gateTree(i, (x, z) => t.h(q.x + x * c + z * s, q.z - x * s + z * c) - y), tall, q.x, y, q.z)
      m.rotation.y = q.r
      yield
    }
    for (const [i, q] of CAPS.entries()) {
      const g = new Geo()
      const r = mulberry(8600 + i)
      const hue = i % 3
      const o = { tone: [0x2a3a9a, 0x4a2a9c, 0x23508c][hue], light: [0x58d4ff, 0xc48aff, 0x6affe0][hue], glow: 0.62, sides: 12 }
      cap(g, 0, 0, q.s, r, { ...o, wide: 0.46, lean: 0.1 })
      for (let k = 0; k < 3; k++) {
        const a = r() * 6.283
        const d = q.s * span(r, 0.16, 0.36)
        const [x, z] = [cos(a) * d, sin(a) * d]
        g.move(0, t.h(q.x + x, q.z + z) - t.h(q.x, q.z), 0, () => cap(g, x, z, q.s * span(r, 0.16, 0.42), r, { ...o, wide: 0.42, lean: 0.16, sides: 10 }))
      }
      this.stand(g, tall, q.x, t.h(q.x, q.z), q.z)
      if (i % 4 === 3) yield
    }
    const glass = stylize(lambert(), { hole: true, gloss: true, rim: 0.7 })
    for (const [i, q] of SPIRES.entries()) {
      const m = this.stand(moonShards(i + 20, { h: q.h, n: 8 }), glass, q.x, t.h(q.x, q.z) - 0.1, q.z)
      m.rotation.y = i * 1.9
    }
    this.hill(t)
    this.pools()
    yield
    yield* this.small(t, rng, { sway, flat, loose })
    this.pond(t, rng, sway)
    this.veil(t)
    this.dust()
    yield
  }

  /** Nine stones round a place where something has lain. */
  private hill(t: Land) {
    const rng = mulberry(8700)
    const g = new Geo()
    const mark = new Geo()
    const y = t.h(DAWN.x, DAWN.z)
    const pale = stonePaint(0x8c86d0, 0, 7)
    for (const [i, s] of RAYS.entries()) {
      const [x, z] = [s.x - DAWN.x, s.z - DAWN.z]
      const w = 1.05 + 0.1 * (4 - Math.abs(i - 4))
      const put = (f: Geo, dy: number, draw: () => void) => f.move(x, t.h(s.x, s.z) - y + dy, z, draw, Math.atan2(-x, -z), -0.03)
      put(g, 0, () => {
        const p: V3[] = []
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [k, h] of [[1, -0.4], [1, s.h * 0.4], [0.86, s.h * 0.82], [0.5, s.h]] as const) p.push([sx * w * 0.5 * k * span(rng, 0.93, 1.05), h * span(rng, 0.97, 1.02), sz * 0.27 * (h > s.h * 0.9 ? 0.6 : 1) * span(rng, 0.94, 1.04)])
        g.hull(p, pale)
        for (let k = 0; k < 2; k++) roundStone(g, [span(rng, -0.6, 0.6), 0.02, span(rng, 0.2, 0.5) * (k ? 1 : -1)], [0.2, 0.15, 0.18], 0x6a74c8, i * 3 + k, 1)
      })
      put(mark, 0, () => crest(mark, (a, b) => [a * 0.33 * w, s.h * 0.62 + b * 0.36, 0.292 - Math.max(0, b) * 0.03], C(0xffffff), [0, s.h * 0.6, -1]))
    }
    this.stand(g, stylize(lambert(), { hole: true, rim: 0.5 }), DAWN.x, y, DAWN.z)
    this.crests = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
    const m = new THREE.Mesh(mark.build(), this.crests)
    m.position.set(DAWN.x, y, DAWN.z)
    m.renderOrder = 4
    this.group.add(m)
    // Grass pressed flat, all to one side.
    const bed = new Geo()
    for (let i = 0; i < 210; i++) {
      const a = rng() * 6.283
      const d = Math.sqrt(rng()) * 3.3
      const [x, z] = [cos(a) * d, sin(a) * d]
      const b = a + 1.4 + (rng() - 0.5) * 0.5
      const L = span(rng, 0.35, 0.75)
      const h = t.h(DAWN.x + x, DAWN.z + z) - y + 0.03
      const c = mix(C(0x8a7ce0), C(0xf0d8a8), rng() * 0.8)
      const w = 0.04
      bed.leaf([[x - sin(b) * w, h, z + cos(b) * w], [x + sin(b) * w, h, z - cos(b) * w], [x + cos(b) * L, h + 0.05, z + sin(b) * L]], [cos(b) * 0.2, 1, sin(b) * 0.2], ramp(c, 0.4 + rng() * 0.2))
    }
    this.stand(bed, stylize(lambert({ side: THREE.DoubleSide }), { clear: false, rim: 0 }), DAWN.x, y, DAWN.z, false)
  }

  /** Light on the ground under whatever shines, seen when it is dark. */
  private pools() {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.glow = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    const list = [...CAPS.map((q, i) => ({ x: q.x, z: q.z, r: q.s * 1.15, c: [0x3f9cff, 0x9a5cff, 0x3fe0c0][i % 3] })), ...SPIRES.map((q) => ({ x: q.x, z: q.z, r: q.h * 0.8, c: 0x8a90ff }))]
    const m = new THREE.InstancedMesh(g, this.glow, list.length)
    for (const [i, q] of list.entries()) {
      m.setMatrixAt(i, this.settle(q.x, q.z, 0, q.r, 1, q.r, -0.14))
      m.setColorAt(i, C(q.c))
    }
    m.renderOrder = 4
    m.computeBoundingSphere()
    this.group.add(m)
  }
  private glow!: THREE.MeshBasicMaterial

  private *small(t: Land, rng: Rng, m: Record<'sway' | 'flat' | 'loose', THREE.Material>): Generator<void> {
    const teal = [broad(1, { low: 0x14506c, lit: 0x3fb8b4, L: 0.72, n: 11, bud: 0xf0eaff }), broad(2, { low: 0x12486a, lit: 0x38a8b8, L: 0.62, n: 9 })].map((g) => this.bunch(g, m.sway))
    const star = [broad(3, { low: 0x165a72, lit: 0x35c0c0, L: 0.56, n: 8, up: 0.12 }), broad(4, { low: 0x1c4c86, lit: 0x4aa0dc, L: 0.5, n: 8, up: 0.12 })].map((g) => this.bunch(g, m.sway, false))
    const ochre = [broad(5, { low: 0x8a7a24, lit: 0xf0d850, L: 0.66, n: 12, up: 0.6 }), broad(6, { low: 0x9a7a20, lit: 0xf6c84a, L: 0.54, n: 10, up: 0.55, bud: 0xf4f0ff })].map((g) => this.bunch(g, m.sway))
    const reef = [fingers(1), fingers(2, 0x7a1fae, 0xf47aff), fingers(3, 0xb02a7a, 0xffa0c8)].map((g) => this.bunch(g, m.sway))
    const ferns = [0, 1].map((v) => {
      const g = new Geo()
      const r = mulberry(8800 + v)
      g.bend = (_x, y) => y * 0.1
      for (let i = 0; i < 9; i++) frond(g, [0, 0.02, 0], (i / 9) * 6.283 + r() * 0.4, span(r, 0.7, 1.1), span(r, 0.45, 0.7), 0.42, 0.28, C(v ? 0x3a2c9a : 0x1f5c8c), C(v ? 0xa884ff : 0x5fe0dc), r, 5)
      g.bend = () => 0
      return this.bunch(g, m.sway)
    })
    const chips = [0, 1].map((v) => {
      const g = new Geo()
      const r = mulberry(8850 + v)
      g.finish(0.3, 0.32, () => {
        for (let i = 0; i < 4; i++) {
          const a = i * 1.7 + r()
          g.move(cos(a) * 0.14 * i * 0.6, 0, sin(a) * 0.14 * i * 0.6, () => shard(g, span(r, 0.24, 0.62), span(r, 0.06, 0.11), C(v ? 0x8f8cff : 0xb09cf0), C(0xffffff), r), 0, sin(a) * 0.36, -cos(a) * 0.36)
        }
      })
      return this.bunch(g, m.loose)
    })
    const stones = [0, 1, 2].map((v) => {
      const g = new Geo()
      roundStone(g, [0, 0.1, 0], [0.3, 0.24, 0.27], [0x3f68c8, 0x5a62c8, 0x3a86c0][v], v * 5, 1)
      if (v) roundStone(g, [0.28, 0.05, 0.1], [0.15, 0.12, 0.14], 0x4a5cc0, v * 7, 1)
      return this.bunch(g, m.loose)
    })
    const fallen = this.bunch(litter(21, [0xd62ad6, 0xa826e0, 0x7a30e8]), m.flat, false)
    const red = this.bunch(litter(22, [0xe2562e, 0xc8382e, 0xf09a3a, 0xb02a4a]), m.flat, false)
    const sticks = [twigs(23), twigs(24)].map((g) => this.bunch(g, m.loose))
    const axe = this.bunch(lostAxe(), m.loose)
    for (const [x, z] of [[-39, 45], [-58, 31], [-30, 27]]) this.put(axe, x, z, place(x, t.h(x, z), z, rng() * 6, 1))
    const near = (x: number, z: number, o: { x: number; z: number; rx: number; rz: number }) => hypot((x - o.x) / o.rx, (z - o.z) / o.rz)
    for (let i = 0; i < 26000 * this.amount; i++) {
      if (i % 1500 === 1499) yield
      const x = span(rng, -108, 108)
      const z = span(rng, -108, 108)
      const h = t.h(x, z)
      if (h < 0.35 || t.slope(x, z) > 0.75) continue
      const trail = t.trailAt(x, z)
      const b = t.biome(x, z)
      const turn = rng() * 6.283
      const roll = rng()
      const v = i % 2
      const at = (k0: number, k1: number) => place(x, h, z, turn, span(rng, k0, k1))
      if (b === 'beach') {
        if (h > 0.7 && noise2(x * 0.14, z * 0.14, 211) > 0.2 && roll < 0.22) this.put(ferns[v], x, z, at(0.8, 1.2))
        else if (roll > 0.965) this.put(stones[i % 3], x, z, at(0.7, 1.5))
        continue
      }
      if (b === 'dawn') {
        if (hypot(x - DAWN.x, z - DAWN.z) > 10.4 && roll < 0.1) this.put(stones[i % 3], x, z, at(0.6, 1.2))
        continue
      }
      const patch = noise2(x * 0.11, z * 0.11, 201)
      const other = noise2(x * 0.13, z * 0.13, 202)
      if (b === 'dusk' ? roll > 0.5 : roll > 0.62) this.put(b === 'dusk' ? red : fallen, x, z, this.settle(x, z, turn, span(rng, 0.9, 1.6)))
      if (trail < 2) continue
      if (b === 'hollow') {
        if (roll < 0.12) this.put(chips[v], x, z, at(0.7, 1.5))
        else if (roll < 0.16) this.put(stones[i % 3], x, z, at(0.7, 1.7))
        continue
      }
      const wet = near(x, z, MOON_POND)
      if (wet < 1.55 && roll < 0.16) {
        this.put(roll < 0.09 ? reef[i % 3] : ferns[v], x, z, at(0.8, 1.35))
        continue
      }
      if (b === 'stumps') {
        if (roll < 0.03) this.put(sticks[v], x, z, at(0.8, 1.4))
        else if (other > 0.2 && roll < 0.1) this.put(ochre[v], x, z, at(0.7, 1.1))
        continue
      }
      if (patch > 0.18 && roll < 0.2) this.put(b === 'dusk' ? ochre[v] : teal[v], x, z, at(0.75, 1.3))
      else if (patch < -0.2 && other > 0 && roll < 0.24) this.put(reef[i % 3], x, z, at(0.7, 1.4))
      else if (other < -0.2 && roll < 0.22) this.put(ferns[b === 'dusk' ? 1 : v], x, z, at(0.7, 1.15))
      else if (roll > 0.02 && roll < 0.034) this.put(star[v], x, z, at(0.8, 1.4))
      else if (roll > 0.034 && roll < 0.05) this.put(stones[i % 3], x, z, at(0.6, 1.6))
    }
    // Small lights at the feet of the walls round the hollow.
    for (let i = 0; i < 500; i++) {
      const a = rng() * 6.283
      const k = span(rng, 0.8, 1.02)
      const [x, z] = [HOLLOW.x + cos(a) * HOLLOW.rx * k, HOLLOW.z + sin(a) * HOLLOW.rz * k]
      if (t.slope(x, z) > 0.8 || t.h(x, z) > 3 || t.trailAt(x, z) < 2) continue
      if (rng() < 0.4) this.put(chips[i % 2], x, z, place(x, t.h(x, z), z, rng() * 6, span(rng, 0.9, 2.1)))
    }
    // Dust of old wood round the stumps.
    for (let i = 0; i < 260 * this.amount; i++) {
      const [x, z] = [STUMPS.x + (rng() - 0.5) * STUMPS.rx * 1.8, STUMPS.z + (rng() - 0.5) * STUMPS.rz * 1.8]
      if (t.biome(x, z) === 'stumps') this.put(red, x, z, this.settle(x, z, rng() * 6, span(rng, 0.8, 1.3)))
    }
  }

  private pond(t: Land, rng: Rng, sway: THREE.Material) {
    const reeds = this.reeds(sway, [0x3a4ab0, 0x7fd0f0, 0x6a62c0, 0x8a3a9a])
    const pads = this.lilies(0x2f7f96, [0xf4eaff, 0xc79aff], 0.45)
    for (let i = 0; i < 700; i++) {
      const [x, z] = [MOON_POND.x + span(rng, -1.25, 1.25) * MOON_POND.rx, MOON_POND.z + span(rng, -1.25, 1.25) * MOON_POND.rz]
      const h = t.h(x, z)
      if (h > -0.35 && h < 0.3 && noise2(x * 0.18, z * 0.18, 71) > 0 && rng() < 0.6) this.put(reeds[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.7, 1.15)))
      if (h < -0.7 && hypot(x - MOON_POND.x, z - MOON_POND.z) > 4.2 && noise2(x * 0.2, z * 0.2, 72) > 0.1 && rng() < 0.32) this.put(pads, x, z, place(x, 0, z, rng() * 6.28, span(rng, 0.8, 1.3)))
    }
    // The moon lies in it, whatever the sky says.
    this.moon = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uCloud: U.uCloud, uK: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uCloud; uniform float uK; varying vec2 vP;
        void main() {
          vec2 p = vP + ( vec2( texture2D( uCloud, vP * 0.05 + uTime * 0.012 ).r, texture2D( uCloud, vP.yx * 0.05 - uTime * 0.010 ).r ) - 0.5 ) * 1.1;
          float r = length( p );
          float disc = smoothstep( 2.35, 2.2, r );
          float sea = smoothstep( 0.42, 0.6, texture2D( uCloud, p * 0.13 + 0.3 ).r );
          vec3 c = mix( vec3( 0.95, 0.93, 1.0 ), vec3( 0.66, 0.66, 0.98 ), sea ) * disc * 0.85;
          c += vec3( 0.42, 0.40, 1.0 ) * pow( smoothstep( 6.5, 1.8, r ), 2.0 ) * 0.42;
          // Broken where small waves cross it.
          c *= 0.72 + 0.28 * sin( p.y * 7.0 + uTime * 1.3 + p.x * 1.3 );
          gl_FragColor = vec4( c * uK, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), this.moon)
    m.position.set(MOON_POND.x, 0.02, MOON_POND.z)
    m.renderOrder = 3
    this.disc = m
    this.group.add(m)
  }
  private disc!: THREE.Mesh

  /** Mist that lies in the low places and moves by itself. */
  private veil(t: Land) {
    const step = 3
    const n = Math.floor(SIZE / step)
    const pos: number[] = []
    const low: number[] = []
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const [x, z] = [i * step - HALF, j * step - HALF]
      let h = 0
      let top = -9
      for (const [dx, dz] of [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) {
        const y = Math.max(0, t.h(x + dx, z + dz))
        h += y / 5
        top = Math.max(top, y)
      }
      pos.push(x, h * 0.4 + top * 0.6 + 0.5, z)
      // Thick in the hollow and by the pond, thin on the hill and out at sea.
      const hollow = smoothstep(1.15, 0.7, hypot((x - HOLLOW.x) / HOLLOW.rx, (z - HOLLOW.z) / HOLLOW.rz))
      const pond = smoothstep(1.7, 0.8, hypot((x - MOON_POND.x) / MOON_POND.rx, (z - MOON_POND.z) / MOON_POND.rz))
      const water = smoothstep(0.95, 0.6, hypot((x - MOON_POND.x) / MOON_POND.rx, (z - MOON_POND.z) / MOON_POND.rz))
      low.push(clamp((0.55 + hollow * 0.25 + pond * 0.35 - water * 0.55) * smoothstep(112, 96, hypot(x, z)) * smoothstep(9, 6.5, h)))
    }
    const idx: number[] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aLow', new THREE.Float32BufferAttribute(low, 1))
    g.setIndex(idx)
    this.sheet = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uCloud: U.uCloud, uMist: U.uMist, uLight: { value: new THREE.Color(1, 1, 1) }, uK: { value: 1 } },
      vertexShader: 'attribute float aLow; varying float vLow; varying vec3 vP; void main() { vLow = aLow; vP = position; vec4 q = modelMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `uniform float uTime; uniform sampler2D uCloud; uniform float uMist; uniform vec3 uLight; uniform float uK; varying float vLow; varying vec3 vP;
        void main() {
          float a = texture2D( uCloud, vP.xz * 0.013 + uTime * vec2( 0.0042, 0.0016 ) ).r;
          float b = texture2D( uCloud, vP.xz * 0.034 - uTime * vec2( 0.0031, 0.0052 ) ).r;
          float k = smoothstep( 0.49 - uMist * 0.2, 0.74 - uMist * 0.12, a * 0.6 + b * 0.4 + ( vLow - 0.5 ) * 0.16 );
          gl_FragColor = vec4( uLight, k * vLow * ( 0.36 + 0.3 * uMist ) * uK );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const m = new THREE.Mesh(g, this.sheet)
    m.renderOrder = 5
    this.group.add(m)
  }

  /** Specks of light that rise out of the ground wherever one looks. */
  private dust() {
    const rng = mulberry(8900)
    const n = Math.round(520 * Math.max(0.4, this.amount))
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      pos.set([rng() * BOX, rng() * 7, rng() * BOX], i * 3)
      seed.set([rng(), rng()], i * 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2))
    this.motes = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uAt: { value: new THREE.Vector3() }, uK: { value: 1 }, uPx: { value: 600 } },
      vertexShader: `attribute vec2 aSeed; uniform float uTime; uniform vec3 uAt; uniform float uPx; varying float vA; varying float vHue;
        void main() {
          float t = uTime * ( 0.12 + aSeed.x * 0.16 );
          vec3 p = position + vec3( sin( t * 1.7 + aSeed.y * 40.0 ) * 1.3 + t * 0.6, 0.0, cos( t * 1.3 + aSeed.x * 50.0 ) * 1.3 );
          // Always round the one who looks.
          p.xz = mod( p.xz - uAt.xz, ${BOX.toFixed(1)} ) - ${(BOX / 2).toFixed(1)} + uAt.xz;
          p.y = mod( position.y + t * 1.1, 7.0 );
          vA = smoothstep( 0.0, 0.9, p.y ) * smoothstep( 7.0, 4.2, p.y ) * ( 0.45 + 0.55 * sin( uTime * ( 0.8 + aSeed.x ) + aSeed.y * 60.0 ) );
          vHue = aSeed.x;
          p.y += uAt.y - 0.4;
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * ( 0.05 + 0.07 * aSeed.y * aSeed.y ) / - mv.z;
        }`,
      fragmentShader: `uniform float uK; varying float vA; varying float vHue;
        void main() {
          float d = length( gl_PointCoord - 0.5 ) * 2.0;
          float k = smoothstep( 1.0, 0.0, d );
          vec3 c = mix( vec3( 0.45, 0.85, 1.0 ), vec3( 0.95, 0.6, 1.0 ), smoothstep( 0.45, 0.75, vHue ) );
          c = mix( c, vec3( 1.0, 0.86, 0.55 ), step( 0.93, vHue ) );
          gl_FragColor = vec4( c * ( k * k * 0.9 + smoothstep( 0.35, 0.1, d ) ) * max( 0.0, vA ) * uK, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const m = new THREE.Points(g, this.motes)
    m.frustumCulled = false
    m.renderOrder = 6
    // It moves with the one who looks, not with the island.
    m.position.set(-this.land.ox, 0, -this.land.oz)
    this.group.add(m)
  }

  override see(x: number, z: number, r: number) {
    super.see(x, z, r)
    this.motes.uniforms.uAt.value.set(x, Math.max(0, this.land.h(x - this.land.ox, z - this.land.oz)), z)
    this.motes.uniforms.uPx.value = window.innerHeight * Math.min(devicePixelRatio || 1, 2) * 2
  }
  override update(_dt: number, light: THREE.Color, dark: number, hour: number) {
    const rise = smoothstep(4.6, 5.6, hour) * smoothstep(8, 6.6, hour)
    this.crests.color.setHex(0x8fd8ff).lerp(new THREE.Color(0xffc060), rise)
    this.crests.opacity = 0.22 + dark * 0.4 + rise * 0.75
    this.moon.uniforms.uK.value = 0.16 + 0.84 * dark
    this.disc.position.y = this.level.value + 0.02
    this.sheet.uniforms.uLight.value.copy(light).lerp(DAY, 0.55).lerp(NIGHT, dark * 0.75)
    this.glow.opacity = 0.16 + dark * 0.55
    this.motes.uniforms.uK.value = 0.5 + dark * 0.75
  }
}
const BOX = 46
const DAY = new THREE.Color(0.6, 0.42, 1)
const NIGHT = new THREE.Color(0.17, 0.15, 0.62)
