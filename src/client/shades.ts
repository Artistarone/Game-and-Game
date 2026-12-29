// Who lives in the mist: a stump that has feet, a fox with an ember for a tail, a pale hare, and the one that carries the sun.

import * as THREE from 'three'
import { clamp, lerp, mulberry, smoothstep } from '../sim/rng.ts'
import type { Animal } from '../sim/world.ts'
import { sunAt } from '../sim/mist.ts'
import { clump, green } from './flora.ts'
import { STUMP, rootAt, stumpBody, stumpRoot } from './glades.ts'
import { horn } from './gear.ts'
import { via, type Angles } from './gaits.ts'
import { C, brushed, curve, mix, ramp, tufts, type Geo, type Paint, type V3 } from './geo.ts'
import { LEGS, Skin, eye, leg, on, rib, ridge, ruff, trunk, type Bone, type Frame } from './skin.ts'
import { glowTexture } from './style.ts'

const { cos, sin, hypot, max, min, abs, PI } = Math

/** Where a root leaves the stump, and where it bends. */
const HIP = STUMP.r * 1.02
const KNEE = HIP + 0.55
const ROOTS: Bone[] = ['tail', 'fl', 'fr', 'neck', 'br', 'bl']
const way = (k: number) => (k / STUMP.legs) * PI * 2 + 0.135
const hip = (k: number): V3 => [cos(way(k)) * HIP, 0.3, sin(way(k)) * HIP]
const knee = (k: number): V3 => [cos(way(k)) * KNEE, 0.07, sin(way(k)) * KNEE]

export const SHADE_FRAMES: Record<'lurker' | 'fox' | 'hart' | 'hare', Frame> = {
  // Six roots: two arms in front, two legs behind, one stiff one on either side. The head is its face, which only shows when it is awake.
  lurker: {
    h: 0.4, half: 0, wide: 0.7, knee: 0.07, foot: 0, tail: hip(0), neck: hip(3), head: [0, 0.5, 0.42],
    at: { fl: hip(1), flk: knee(1), fr: hip(2), frk: knee(2), br: hip(4), brk: knee(4), bl: hip(5), blk: knee(5) }, up: { head: 'body' },
  },
  fox: { h: 0.5, half: 0.29, wide: 0.082, knee: 0.27, foot: 0.05, neck: [0, 0.6, 0.33], head: [0, 0.73, 0.49], tail: [0, 0.56, -0.39] },
  hare: { h: 0.19, half: 0.11, wide: 0.066, knee: 0.09, foot: 0.022, neck: [0, 0.25, 0.14], head: [0, 0.33, 0.19], tail: [0, 0.23, -0.2] },
  hart: { h: 1.95, half: 0.79, wide: 0.235, knee: 1.0, foot: 0.17, neck: [0, 2.24, 0.88], head: [0, 3.07, 1.31], tail: [0, 2.22, -1.05], sit: [0.62, -0.1, 0.1] },
}

// ------------------------------------------------------------------------ the stump

const EMBER = green(0xff9a50, 0xe2502c, 0xa22a34, 0x4e1834)
const bark = (k = 0.26): Paint => (_x, y, _z, nx, ny, nz) => ramp(mix(C(0x3a2140), C(0x7a4a5e), 0.2 + y * 0.45), 0.4 + ny * k + nz * 0.1 + nx * 0.05)

/** While it stands still it is exactly one of the great stumps. All else is under the ground or folded away. */
export function buildLurker(seed: number): THREE.BufferGeometry {
  const s = new Skin()
  s.part(on('body'), (g) => {
    stumpBody(g, seed)
    // Below it hangs the earth it stood in.
    const S = 9
    const ring = (y: number, r: number): V3[] => Array.from({ length: S }, (_, k) => [cos((k / S) * PI * 2) * r, y - (k % 2) * 0.05, sin((k / S) * PI * 2) * r] as V3)
    g.grid([ring(-0.03, STUMP.r * 1.2), ring(-0.16, STUMP.r * 0.9), ring(-0.3, STUMP.r * 0.4), ring(-0.34, 0.01)], (_x: number, _y: number, _z: number, _nx: number, ny: number) => ramp(C(0x3a2434), 0.4 + ny * 0.2), { loop: true, mid: [0, 0.2, 0] })
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4
      const r = STUMP.r * (0.35 + (i % 4) * 0.2)
      g.strand([[cos(a) * r, -0.1, sin(a) * r], [cos(a) * r * 1.05, -0.36, sin(a) * r * 1.05], [cos(a + 0.2) * r * 1.2, -0.56 - (i % 3) * 0.08, sin(a + 0.2) * r * 1.2]], 0.035, C(0x5a3450), C(0xb08a92), { flat: 0.7, n: 3, root: 1 })
    }
  }, 0)
  for (let k = 0; k < STUMP.legs; k++) {
    const n = ROOTS[k]
    const a = rootAt(k, seed)
    const stiff = n === 'neck' || n === 'tail'
    s.part((x, _y, z) => (stiff ? [n, n, 0] : [n, `${n}k` as Bone, smoothstep(KNEE - 0.16, KNEE + 0.12, hypot(x, z))]), (g) => g.move(cos(a) * HIP, 0, sin(a) * HIP, () => {
      stumpRoot(g, seed * 10 + k)
      // What one never sees of a stump.
      g.loft(curve([[0.5, -0.03, 0], [0.84, -0.2, 0.02], [0.98, -0.62, 0.04], [1.02, -1.12, 0]], 6).map((p, i) => ({ p, r: [0.115 * (1 - i * 0.13), 0.12 * (1 - i * 0.13)] as [number, number], c: mix(C(0x5a3450), C(0xb08a92), i / 6) })), 6, C(0x5a3450), { along: true, flat: true })
      for (let i = 0; i < 4; i++) {
        const y = -0.35 - i * 0.17
        const q = i % 2 ? 1 : -1
        g.strand([[0.93 + i * 0.02, y, 0], [0.98, y - 0.1, q * 0.09], [1.08, y - 0.24, q * 0.14]], 0.02, C(0x8a6272), C(0xc8a8a8), { flat: 0.8, n: 2, root: 1 })
      }
    }, -a), 0)
  }
  s.part(on('head'), (g) => {
    const at = (x: number, y: number, out: number): V3 => [x, y, Math.sqrt(max(0, 0.58 - x * x)) + out - 0.03]
    for (const k of [-1, 1]) {
      // Heavy lids of bark, and an ember behind each.
      g.hull([at(k * 0.06, 0.56, 0.02), at(k * 0.13, 0.7, 0.1), at(k * 0.4, 0.82, 0.04), at(k * 0.46, 0.68, 0.0), at(k * 0.12, 0.53, 0.09), at(k * 0.42, 0.64, 0.08), at(k * 0.26, 0.78, 0.13), at(k * 0.28, 0.6, -0.12)], bark(0.34))
      g.face([at(k * 0.085, 0.51, 0.055), at(k * 0.2, 0.585, 0.075), at(k * 0.4, 0.645, 0.06), at(k * 0.37, 0.53, 0.05), at(k * 0.24, 0.475, 0.055)], C(0x170a18), [0, 0.55, 0])
      g.finish(0, 1.5, () => {
        g.face([at(k * 0.125, 0.52, 0.07), at(k * 0.22, 0.58, 0.085), at(k * 0.355, 0.615, 0.075), at(k * 0.325, 0.545, 0.068), at(k * 0.23, 0.5, 0.07)], C(0xff8a2a), [0, 0.55, 0])
        g.face([at(k * 0.2, 0.53, 0.082), at(k * 0.235, 0.565, 0.092), at(k * 0.285, 0.565, 0.088), at(k * 0.25, 0.522, 0.08)], C(0xfff2b0), [0, 0.55, 0])
      })
    }
    // The mouth: a crack with splinters for teeth.
    g.face([at(-0.43, 0.36, 0.045), at(-0.24, 0.42, 0.06), at(0, 0.385, 0.066), at(0.24, 0.42, 0.06), at(0.43, 0.36, 0.045), at(0.27, 0.22, 0.05), at(0, 0.175, 0.055), at(-0.27, 0.22, 0.05)], C(0x1c0a18), [0, 0.3, 0])
    g.finish(0, 0.8, () => g.face([at(-0.25, 0.31, 0.056), at(0, 0.3, 0.072), at(0.25, 0.31, 0.056), at(0.16, 0.235, 0.056), at(0, 0.21, 0.062), at(-0.16, 0.235, 0.056)], C(0xc43a20), [0, 0.3, 0]))
    for (let i = 0; i < 7; i++) {
      const x = -0.33 + i * 0.11
      const up = 0.4 - abs(abs(x) - 0.2) * 0.12
      g.strand([at(x, up + 0.02, 0.06), at(x + 0.01, up - 0.045, 0.095), at(x + 0.012, up - 0.125 - (i % 2) * 0.03, 0.08)], 0.034, C(0xd8a07a), C(0xffe4b8), { flat: 0.6, n: 2, up: [0, 0, 1], root: 1 })
      if (i < 6) g.strand([at(x + 0.055, 0.19 + abs(x) * 0.12, 0.06), at(x + 0.05, 0.24 + abs(x) * 0.1, 0.09), at(x + 0.05, 0.3 + abs(x) * 0.05, 0.075)], 0.03, C(0xc88a6c), C(0xffdcac), { flat: 0.6, n: 2, up: [0, 0, 1], root: 1 })
    }
    // A beard of rootlets, which is what gives it its name.
    tufts(g, (t) => {
      const x = lerp(-0.46, 0.46, t)
      return { p: at(x, 0.19 + abs(x) * 0.16, 0.04), out: [x * 0.7, 0, 1], down: [x * 0.35, -1, 0.12] }
    }, 15, 0.5, 0.05, C(0x5a3450), C(0xd0aab0), 7 + seed, 0.4)
    // Two dead boughs that rise from its rim, still with some leaves.
    for (const k of [-1, 1]) {
      const p: V3[] = [[k * 0.4, 0.8, 0.3], [k * 0.66, 1.08, 0.3], [k * 0.68, 1.42, 0.16], [k * 0.94, 1.78, 0.2]]
      g.loft(curve(p, 6).map((q, i) => ({ p: q, r: 0.085 * (1 - i * 0.12), c: mix(C(0x4a2a44), C(0x9a6a72), i / 6) })), 6, C(0x5a3450), { along: true, flat: true })
      g.strand([p[1], [k * 0.96, 1.2, 0.36], [k * 1.14, 1.42, 0.5]], 0.05, C(0x4a2a44), C(0x9a6a72), { flat: 0.9, n: 3, root: 1 })
      g.strand([p[2], [k * 0.52, 1.66, 0.06], [k * 0.5, 1.92, 0.1]], 0.04, C(0x4a2a44), C(0x9a6a72), { flat: 0.9, n: 3, root: 1 })
      const rng = mulberry(40 + seed * 3 + k)
      clump(g, [k * 0.94, 1.84, 0.2], [0.2, 0.15, 0.2], EMBER, 16, 0.24, rng)
      clump(g, [k * 1.15, 1.46, 0.5], [0.15, 0.11, 0.15], EMBER, 12, 0.21, rng)
    }
  }, 0)
  return s.build()
}

/** Turns a root that points away at `a`: up for less than nothing, down for more, and round by `side`. */
const E = new THREE.Euler()
const Q = new THREE.Quaternion()
const N = new THREE.Vector3()
const S = new THREE.Quaternion()
const Y = new THREE.Vector3(0, 1, 0)
function bent(k: number, q: number, side = 0): V3 {
  const a = way(k)
  Q.setFromAxisAngle(N.set(sin(a), 0, -cos(a)), q)
  if (side) Q.premultiply(S.setFromAxisAngle(Y, side))
  E.setFromQuaternion(Q, 'YXZ')
  return [E.x, E.y, E.z]
}
/** How far it stands up on its roots. */
const TALL = 0.74
export function stumpPose(p: Angles, a: Animal, phase: number, clock: number): number {
  const set = (k: number, q: number, w = 0, side = 0) => {
    p[ROOTS[k]] = bent(k, q, side)
    if (ROOTS[k] !== 'neck' && ROOTS[k] !== 'tail') p[`${ROOTS[k]}k` as Bone] = bent(k, w)
  }
  const creep = clamp(a.speed / 3)
  if (a.guise) {
    // Nothing moves, unless it is on its way to somebody who is not looking.
    for (let k = 0; k < 6; k++) {
      const s = sin(phase * 2 + (k % 2) * PI)
      set(k, (-0.16 - max(0, s) * 0.2) * creep, 0.2 * creep, cos(phase * 2 + (k % 2) * PI) * 0.16 * creep)
    }
    p.body = [0.07 * creep, sin(phase) * 0.07 * creep, sin(phase * 2) * 0.05 * creep]
    return 0.13 * creep
  }
  const c = a.cast
  let up = TALL + sin(clock * 1.9) * 0.02
  // Three feet are always on the ground.
  for (let k = 0; k < 6; k++) {
    const ph = phase * 2 + (k % 2) * PI
    const lift = max(0, sin(ph)) * creep
    set(k, (k % 3 === 0 ? -0.1 : -0.5) - lift * 0.3, 0.82 + lift * 0.25, -cos(ph) * 0.24 * creep * (sin(way(k)) >= 0 ? 1 : -1))
  }
  p.body = [0.1 + 0.08 * creep, sin(phase) * 0.06 * creep, sin(phase * 2) * 0.06 * creep]
  p.head = [0, 0, 0]
  if (a.st === 'recover') {
    p.body[0] = 0.24 + sin(clock * 7) * 0.03
    up = TALL * 0.72
  }
  if (!c) return up
  const t = c.t
  const arms = (q: number, w: number, side = 0) => {
    set(1, q, w, side)
    set(2, q, w, -side)
  }
  switch (c.art) {
    case 'rootSnare': {
      // Both arms high, then down into the ground up to the elbow.
      const q = via(t, [0, 0], [0.42, 1], [0.62, 1.05], [0.74, -1], [1.3, -0.95], [1.6, 0])
      arms(q > 0 ? -0.5 - 1.15 * q : -0.5 - 0.95 * q, q > 0 ? 0.82 - 0.5 * q : 0.82 + 0.1 * q, 0.12)
      p.body[0] = q > 0 ? -0.3 * q : 0.42 * -q
      return up + (q < 0 ? 0.36 * q : 0.08 * q) + (t > 0.74 && t < 1.3 ? sin(clock * 34) * 0.012 : 0)
    }
    case 'rootLine': {
      const q = via(t, [0, 0], [0.5, 1], [0.76, 1.08], [0.88, -1], [1.25, -0.9], [1.6, 0])
      set(1, q > 0 ? -0.5 - 1.2 * q : -0.5 - 0.7 * q, q > 0 ? 0.82 - 0.7 * q : 0.82 + 0.72 * q, 0.3 * q)
      p.body = [q > 0 ? -0.2 * q : 0.34 * -q, 0.42 * q, 0.1 * q]
      return up + (q < 0 ? 0.24 * q : 0)
    }
    case 'trunkSlam': {
      // Up on the hind roots, and down with its whole weight.
      const q = via(t, [0, 0], [0.46, 1], [0.66, 1.06], [0.76, -1], [1.05, -0.9], [1.35, 0])
      arms(q > 0 ? -0.5 - 0.9 * q : 0.05, q > 0 ? 0.82 + 0.3 * q : 0.5, 0.3 * max(0, q))
      p.body[0] = q > 0 ? -0.62 * q : 0.66 * -q
      return up + (q > 0 ? 0.3 * q : 0.52 * q)
    }
  }
  return up
}

// -------------------------------------------------------------------------- the fox

const FOX = { a: C(0xe8622a), b: C(0xa8362a), w: C(0xffe6c4), dark: C(0x3a1f34) }
const FLAME = [C(0xc8341f), C(0xf2621f), C(0xffa02e), C(0xffd85e), C(0xfff6c8)]
const heat = (t: number) => {
  const q = clamp(t) * (FLAME.length - 1)
  const i = min(FLAME.length - 2, Math.floor(q))
  return mix(FLAME[i], FLAME[i + 1], q - i)
}
export function buildFox(): THREE.BufferGeometry {
  const s = new Skin()
  const F = SHADE_FRAMES.fox
  const { a, b, w, dark } = FOX
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.24, 0.38, z) * 0.55], (g) => {
    trunk(g, [[-0.44, 0.55, 0.032, 0.045], [-0.4, 0.54, 0.08, 0.095], [-0.28, 0.53, 0.105, 0.125], [-0.1, 0.525, 0.092, 0.105], [0.08, 0.525, 0.108, 0.14], [0.25, 0.55, 0.115, 0.165], [0.36, 0.59, 0.09, 0.14], [0.42, 0.625, 0.06, 0.1]], (_i, k) => (k <= 1 ? b : k >= 4 ? w : a))
    ridge(g, Array.from({ length: 8 }, (_, i) => [0, 0.655 - abs(i - 2) * 0.006, 0.34 - i * 0.1, 0.13] as [number, number, number, number]), b, a, 3, 0.4)
    for (const k of [1, -1]) tufts(g, (t) => ({ p: [k * 0.1, 0.6 - t * 0.06, 0.28 - t * 0.6], out: [k, 0.2, 0], down: [k * 0.05, -0.42, -0.86] }), 8, 0.12, 0.03, a, b, 11 + k, 0.4)
    ruff(g, [0, 0.56, 0.4], 0.075, 0.125, 0.4, 9, 0.17, 0.035, w, C(0xffffff), 9, [0.28, 0.72], 1)
  })
  s.part((_x, y, z) => ['neck', 'head', smoothstep(0.42, 0.5, z) * smoothstep(0.62, 0.7, y) * 0.55], (g) => {
    trunk(g, [[0.29, 0.6, 0.095, 0.125], [0.39, 0.665, 0.08, 0.1], [0.48, 0.715, 0.066, 0.08]], (_i, k) => (k <= 1 ? b : k >= 4 ? w : a), { tilt: 0.35 })
    ruff(g, [0, 0.64, 0.4], 0.085, 0.105, 0.3, 13, 0.15, 0.036, a, w, 6, [0, 1], 0.24)
  })
  s.part(on('head'), (g) => {
    trunk(g, [[0.455, 0.735, 0.055, 0.055], [0.49, 0.75, 0.084, 0.08], [0.56, 0.738, 0.077, 0.07], [0.615, 0.707, 0.045, 0.045], [0.71, 0.684, 0.027, 0.027], [0.77, 0.678, 0.017, 0.017]], (i, k) => (i >= 2 && k >= 2 ? w : k <= 1 ? (i < 2 ? b : a) : k >= 3 ? w : a))
    g.hull([[-0.014, 0.69, 0.765], [0.014, 0.69, 0.765], [-0.01, 0.672, 0.782], [0.01, 0.672, 0.782], [0, 0.692, 0.788]], brushed(C(0x1f1322), { k: 0.35 }))
    for (const k of [-1, 1]) {
      // Tall ears, dark towards the tip.
      g.hull([[k * 0.022, 0.81, 0.505], [k * 0.08, 0.782, 0.5], [k * 0.05, 0.79, 0.468], [k * 0.05, 0.79, 0.53], [k * 0.098, 0.975, 0.475]], (_x, y, _z, _nx, ny, nz) => ramp(mix(a, dark, smoothstep(0.86, 0.93, y)), 0.46 + ny * 0.2 + nz * 0.12))
      g.face([[k * 0.036, 0.812, 0.5315], [k * 0.07, 0.798, 0.5235], [k * 0.093, 0.94, 0.4885]], w, [k * 0.055, 0.82, 0.2])
      tufts(g, (t) => ({ p: [k * (0.078 - t * 0.02), 0.725 - t * 0.045, 0.55 - t * 0.04], out: [k, 0, 0.05], down: [k * 0.45, -0.32, -0.8] }), 5, 0.12, 0.03, w, C(0xffffff), 41 + k, 0.6)
    }
    eye(g, [0.0535, 0.752, 0.602], 0.018, 0.0095, 0.38, C(0xffe06a), 0.9, 0.88)
  })
  // The tail is the fire. Its tip is white.
  s.part(on('tail'), (g) => {
    const spine = curve([[0, 0.56, -0.38], [0, 0.6, -0.54], [0, 0.55, -0.74], [0, 0.56, -0.94], [0, 0.72, -1.12]], 9)
    const fat = [0.035, 0.06, 0.088, 0.112, 0.128, 0.132, 0.12, 0.092, 0.05, 0.004]
    g.finish(0, 0.18, () => g.loft(spine.map((p, i) => ({ p, r: fat[i], c: heat(i / 9.5) })), 7, a, { along: true, flat: true }))
    const rng = mulberry(8)
    spine.slice(1, 9).forEach((p, i) => {
      const q = spine[Math.min(9, i + 3)]
      for (let k = 0; k < 6; k++) {
        const u = (k / 6) * PI * 2 + i * 0.5
        const r = fat[i + 1]
        const L = 0.17 + rng() * 0.1
        const t = (i + 1) / 9.5
        g.finish(0, 0.12 + t * 0.3, () => g.strand([[p[0] + cos(u) * r * 0.6, p[1] + sin(u) * r * 0.6, p[2]], [lerp(p[0], q[0], 0.6) + cos(u) * r * 1.45, lerp(p[1], q[1], 0.6) + sin(u) * r * 1.45, lerp(p[2], q[2], 0.6) - 0.02], [q[0] + cos(u) * (r * 1.1 + 0.03), q[1] + sin(u) * r * 1.1 + 0.05, q[2] - L]], 0.046, heat(t + 0.05), heat(t + 0.42), { flat: 0.5, n: 3, up: [cos(u), sin(u), 0.1], root: 0.85 }))
      }
    })
  })
  for (const n of LEGS) {
    const hind = n[0] === 'b'
    leg(s, F, n, hind
      ? [[0.61, -0.015, 0.032, 0.075, -0.01], [0.5, -0.015, 0.06, 0.112], [0.385, 0.02, 0.05, 0.082], [0.305, -0.025, 0.033, 0.047], [0.235, -0.075, 0.026, 0.035, 0, 0.04], [0.15, -0.045, 0.023, 0.026], [0.05, 0, 0.027, 0.03]]
      : [[0.61, 0, 0.032, 0.075, -0.01], [0.48, 0.012, 0.052, 0.08], [0.345, 0, 0.039, 0.05], [0.245, 0.003, 0.029, 0.034, 0, 0.045], [0.15, 0, 0.024, 0.027], [0.05, 0.006, 0.028, 0.031]],
    (i) => (i >= 3 ? dark : a), { paw: dark, size: 0.041 })
  }
  return s.build()
}
/** Sitting up and looking round, the tail about its feet. */
export function foxSit(p: Angles, clock: number): number {
  p.body[0] = -0.72
  for (const n of ['fl', 'fr'] as const) {
    p[n] = [0.68, 0, 0]
    p[`${n}k`] = [0.04, 0, 0]
  }
  for (const n of ['bl', 'br'] as const) {
    p[n] = [-0.62, 0, n === 'bl' ? 0.16 : -0.16]
    p[`${n}k`] = [1.32, 0, 0]
  }
  p.neck[0] = 0.18
  p.head = [0.44 + sin(clock * 0.9) * 0.03, sin(clock * 0.5) * 0.12, sin(clock * 0.37) * 0.1]
  p.tail = [0.42, 0.5 + sin(clock * 1.7) * 0.22, 0]
  return -0.15
}

// ------------------------------------------------------------- the one with the sun

const DAY = { back: C(0xf0c988), side: C(0xe29a74), low: C(0x9a5a8a), night: C(0x3c2f74), deep: C(0x231d50), pale: C(0xfff4d8), gold: C(0xf0b03c), light: C(0xffe89a) }
/** Its coat is the sky before sunrise: light above, night at its feet. */
const sky = (y: number) => {
  const q = [[0.3, DAY.deep], [0.85, DAY.night], [1.42, DAY.low], [1.82, DAY.side], [2.2, DAY.back], [2.75, DAY.pale]] as [number, THREE.Color][]
  for (let i = 1; i < q.length; i++) if (y < q[i][0]) return mix(q[i - 1][1], q[i][1], smoothstep(q[i - 1][0], q[i][0], y))
  return DAY.pale
}
export function buildHart(): THREE.BufferGeometry {
  const s = new Skin()
  const F = SHADE_FRAMES.hart
  const star = (g: Geo, x: number, y: number, z: number, k: number, r: number) => g.finish(0, 1.1, () => g.hull([[x * k, y, z - r], [x * k, y, z + r], [(x - 0.012) * k, y + r * 1.25, z], [(x + 0.004) * k, y - r * 1.25, z], [(x + 0.03) * k, y, z], [(x - 0.05) * k, y, z]], DAY.light))
  s.part((_x, _y, z) => ['body', 'neck', smoothstep(0.7, 1.08, z) * 0.55], (g) => {
    const rows = [[-1.24, 2.07, 0.11, 0.15], [-1.12, 2.03, 0.27, 0.34], [-0.84, 2.02, 0.355, 0.41], [-0.42, 2.03, 0.315, 0.335], [0.12, 2.0, 0.355, 0.44], [0.6, 2.05, 0.365, 0.55], [0.95, 2.17, 0.27, 0.45], [1.1, 2.28, 0.15, 0.27]]
    g.grid(rows.map((r) => rib(r)), (_x: number, y: number, _z: number, _nx: number, ny: number, nz: number) => ramp(sky(y - 0.05), 0.5 + ny * 0.2 + nz * 0.07), { loop: true, cap: [true, true] })
    for (const k of [1, -1]) {
      // A ring of light on its shoulder: what others wear as a crest.
      const [cy, cz] = [2.13, 0.36]
      const x = (y: number) => 0.367 - abs(y - 2.03) * 0.15
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI * 2
        star(g, x(cy + sin(a) * 0.13), cy + sin(a) * 0.13, cz + cos(a) * 0.13, k, 0.028)
      }
      star(g, x(cy) + 0.006, cy, cz, k, 0.05)
    }
    // The first stars of the evening on its flanks.
    const rng = mulberry(71)
    for (const k of [1, -1]) for (let i = 0; i < 15; i++) {
      const z = -1.0 + i * 0.078
      const y = 1.98 + sin(i * 2.3) * 0.17 - i * 0.004
      star(g, 0.335 - abs(z + 0.9) * 0.012 - abs(y - 2.0) * 0.2, y, z, k, 0.014 + rng() * 0.024)
    }
    ruff(g, [0, 2.1, 1.02], 0.21, 0.34, 0.45, 13, 0.46, 0.085, DAY.side, DAY.pale, 4, [0.24, 0.76], 0.95)
    // Its mane runs down to the shoulders.
    const list: [number, number, number, number][] = []
    for (let i = 0; i < 10; i++) {
      const z = 1.0 - i * 0.09
      list.push([0, 2.6 - i * 0.022, z, 0.32], [0.09, 2.55 - i * 0.022, z - 0.05, 0.29], [-0.09, 2.55 - i * 0.022, z - 0.05, 0.29])
    }
    ridge(g, list, DAY.back, C(0xffffff), 2, 0.3)
  })
  s.part((_x, y) => ['neck', 'head', smoothstep(2.8, 3.07, y) * 0.6], (g) => {
    const ring = (y: number, z: number, rx: number, rz: number): V3[] => ([[0, 1], [0.66, 0.74], [1, 0], [0.62, -0.8], [0, -1], [-0.62, -0.8], [-1, 0], [-0.66, 0.74]] as [number, number][]).map(([x, c]) => [x * rx, y - c * rz * 0.4, z + c * rz])
    g.grid([ring(2.17, 0.84, 0.27, 0.37), ring(2.47, 1.0, 0.205, 0.28), ring(2.78, 1.15, 0.155, 0.21), ring(3.08, 1.28, 0.135, 0.172)], (_x: number, y: number, _z: number, _nx: number, ny: number, nz: number) => ramp(sky(y + 0.1), 0.5 + ny * 0.24 + nz * 0.06), { loop: true })
    // Long hair at its throat and its nape, in the colour of first light.
    tufts(g, (t) => {
      const q = t * 2 - 1
      return { p: [q * 0.12, 2.94 - (1 - abs(q)) * 0.05, 1.42 - abs(q) * 0.14], out: [q, 0, 0.8], down: [q * 0.1, -0.94, 0.16] }
    }, 9, 0.52, 0.075, DAY.back, C(0xffffff), 12, 0.55)
    tufts(g, (t) => {
      const q = t * 2 - 1
      return { p: [q * 0.17, 2.62 - (1 - abs(q)) * 0.05, 1.3 - abs(q) * 0.2], out: [q, 0, 0.8], down: [q * 0.12, -0.94, 0.1] }
    }, 11, 0.6, 0.085, DAY.side, DAY.pale, 13, 0.55)
    for (let i = 0; i < 15; i++) for (const x of [-0.06, 0, 0.06]) {
      const t = (i + abs(x) * 6) / 15
      const [y, z] = [lerp(3.24, 2.5, t), lerp(1.16, 0.72, t)]
      const w = sin(i * 2.7 + x * 30)
      g.strand([[x * 0.7, y, z + 0.05], [x * 2.2, y + 0.05, z - 0.12], [x * 3.4 + w * 0.05, y - 0.3 - w * 0.05, z - 0.27 - w * 0.04]], 0.095, ramp(DAY.back, 0.4 + (i % 3) * 0.09), C(0xffffff), { flat: 0.45, n: 3, up: [x * 8, 0.6, -0.6], root: 0.9 })
    }
  })
  s.part(on('head'), (g) => {
    trunk(g, [[1.1, 3.1, 0.094, 0.1], [1.2, 3.14, 0.155, 0.168], [1.385, 3.11, 0.147, 0.157], [1.57, 3.03, 0.1, 0.108], [1.78, 2.95, 0.077, 0.082], [1.865, 2.935, 0.056, 0.062]], (i, k) => (i >= 4 ? DAY.night : i === 3 ? DAY.side : k <= 1 ? DAY.back : DAY.pale), { k: 0.24 })
    g.hull([[-0.052, 2.977, 1.845], [0.052, 2.977, 1.845], [-0.037, 2.91, 1.872], [0.037, 2.91, 1.872], [0, 2.98, 1.886]], brushed(DAY.deep, { k: 0.3 }))
    // A small sun on its brow.
    g.finish(0.2, 1.1, () => g.hull([[0, 3.29, 1.37], [0.05, 3.25, 1.41], [-0.05, 3.25, 1.41], [0, 3.17, 1.475], [0, 3.265, 1.45], [0, 3.2, 1.36]], DAY.light))
    eye(g, [0.1435, 3.165, 1.43], 0.044, 0.032, -0.1, C(0xffb63a), 0.9, 1.04)
    for (const k of [-1, 1]) {
      g.hull([[k * 0.094, 3.25, 1.21], [k * 0.116, 3.2, 1.235], [k * 0.116, 3.24, 1.17], [k * 0.27, 3.34, 1.16], [k * 0.29, 3.27, 1.19], [k * 0.29, 3.3, 1.11], [k * 0.5, 3.35, 1.09]], brushed(DAY.back, { k: 0.28 }))
      g.face([[k * 0.14, 3.25, 1.236], [k * 0.27, 3.325, 1.192], [k * 0.44, 3.345, 1.127], [k * 0.29, 3.278, 1.2]], C(0xd88a94), [k * 0.22, 3.27, 0.6])
      antlers(g, k)
    }
    tufts(g, (t) => ({ p: [sin(t * 40) * 0.07, 3.27, 1.3 - t * 0.14], out: [sin(t * 40) * 0.4, 1, 0], down: [sin(t * 23) * 0.3, 0.2, -0.9] }), 9, 0.26, 0.05, DAY.back, C(0xffffff), 88, 0.4)
  })
  s.part(on('tail'), (g) => {
    for (const x of [-0.07, -0.035, 0, 0.035, 0.07]) g.strand([[x * 0.5, 2.24, -1.16], [x, 2.2, -1.36], [x * 1.6, 1.8 + abs(x) * 1.4, -1.44]], 0.07, DAY.back, C(0xffffff), { flat: 0.5, n: 4, up: [0, 0.3, 1], root: 0.8 })
  })
  for (const n of LEGS) {
    const hind = n[0] === 'b'
    const rows = hind
      ? [[2.24, -0.04, 0.084, 0.17, -0.04], [1.98, -0.04, 0.165, 0.31], [1.6, 0.04, 0.132, 0.215], [1.31, -0.04, 0.086, 0.124], [1.03, -0.19, 0.07, 0.1, 0, 0.13], [0.82, -0.17, 0.058, 0.071], [0.56, -0.095, 0.049, 0.057], [0.25, -0.04, 0.055, 0.064], [0.16, -0.01, 0.05, 0.058]]
      : [[2.24, 0, 0.075, 0.19, -0.05], [1.94, 0.02, 0.132, 0.215], [1.57, 0, 0.098, 0.132], [1.2, 0, 0.07, 0.086], [0.97, 0.02, 0.07, 0.079, 0, 0.13], [0.78, 0, 0.053, 0.058], [0.52, 0, 0.047, 0.053], [0.25, 0, 0.055, 0.062], [0.16, 0.02, 0.05, 0.057]]
    leg(s, F, n, rows, (i) => sky((rows[i][0] + (rows[i + 1]?.[0] ?? 0.1)) / 2 - 0.05), { hoof: DAY.gold, size: 0.105 })
    const k = n[1] === 'l' ? 1 : -1
    // Feathers over the hooves, and sparks up the leg.
    s.part(on(`${n}k` as Bone), (g) => {
      const z = hind ? -F.half - 0.05 : F.half
      tufts(g, (t) => ({ p: [k * F.wide + sin(t * PI * 2) * 0.055, 0.33, z + cos(t * PI * 2) * 0.06], out: [sin(t * PI * 2), 0, cos(t * PI * 2)], down: [sin(t * PI * 2) * 0.12, -1, -0.12] }), 8, 0.2, 0.045, DAY.night, DAY.light, 60 + LEGS.indexOf(n), 0.5)
      for (let i = 0; i < 4; i++) star(g, F.wide + 0.05 - i * 0.002, 0.46 + i * 0.13, z + (hind ? -0.06 - i * 0.02 : 0.0) + sin(i * 3) * 0.02, k, 0.014 + (i % 2) * 0.007)
    })
  }
  return s.build()
}
/** Two boughs of gold that close round a space, just wide enough for the sun. */
function antlers(g: Geo, k: number) {
  const base = C(0xa8702c)
  const tip = C(0xffe9a8)
  const beam: V3[] = [[k * 0.07, 3.26, 1.23], [k * 0.3, 3.5, 1.12], [k * 0.7, 3.78, 1.05], [k * 1.0, 4.28, 1.04], [k * 0.96, 4.84, 1.08], [k * 0.6, 5.3, 1.14]]
  g.finish(0.35, 0.22, () => {
    horn(g, beam, 0.088, base, tip, 13, 7)
    const tine = (...p: V3[]) => horn(g, p.map(([x, y, z]) => [k * x, y, z] as V3), 0.052, mix(base, tip, 0.35), tip, 6, 6)
    // Over the brow, then outwards, one above the other.
    tine([0.14, 3.34, 1.2], [0.2, 3.44, 1.48], [0.16, 3.72, 1.7])
    tine([0.34, 3.53, 1.11], [0.46, 3.62, 1.36], [0.46, 3.92, 1.52])
    tine([0.72, 3.8, 1.05], [1.02, 3.84, 0.98], [1.3, 4.06, 0.95])
    tine([0.95, 4.14, 1.04], [1.24, 4.28, 1.0], [1.42, 4.62, 1.0])
    tine([1.0, 4.44, 1.04], [1.2, 4.7, 1.08], [1.27, 5.06, 1.12])
    tine([0.95, 4.86, 1.08], [1.0, 5.14, 1.12], [0.96, 5.44, 1.16])
    tine([0.78, 5.12, 1.11], [0.76, 5.36, 1.1], [0.66, 5.64, 1.08])
    // Inwards, as if they held it.
    tine([0.86, 3.98, 1.05], [0.72, 4.02, 1.14], [0.6, 4.14, 1.2])
    tine([0.99, 4.66, 1.07], [0.84, 4.62, 1.15], [0.7, 4.66, 1.2])
  })
  // Drops of light hang from the outer points.
  for (const [x, y, z, l] of [[1.28, 4.05, 0.95, 0.34], [1.41, 4.6, 1.0, 0.44], [1.26, 5.02, 1.12, 0.3], [1.02, 3.84, 0.98, 0.26]]) {
    g.strand([[k * x, y, z], [k * (x + 0.01), y - l * 0.5, z], [k * x, y - l, z]], 0.008, tip, tip, { flat: 1, n: 2, root: 1 })
    g.finish(0, 1.3, () => g.blob([k * x, y - l - 0.03, z], [0.036, 0.055, 0.036], DAY.light, { detail: 0 }))
  }
}
/** Where the sun hangs, from the joint of its head. */
export const CRADLE: V3 = [0, 1.36, -0.2]

/** What only it does. Null when it is something all deer do. */
export function hartPose(p: Angles, a: Animal, clock: number): number | null {
  const F = SHADE_FRAMES.hart
  const b = sin(clock * 1.2)
  if (a.st === 'bow') {
    // One knee on the ground and the head low before whoever has waited.
    p.body[0] = 0.24
    p.fl = [-1.15, 0, 0]
    p.flk = [2.1, 0, 0]
    p.fr = [-0.72, 0, 0]
    p.frk = [0.12, 0, 0]
    for (const n of ['bl', 'br'] as const) p[n] = [-0.24, 0, 0]
    p.neck[0] = 0.72 + b * 0.02
    p.head[0] = 0.22
    return -0.42
  }
  if (a.st === 'rest') {
    p.neck[0] = 0.02 + b * 0.02
    p.head = [0.06, sin(clock * 0.3) * 0.14, 0]
    for (const n of ['fl', 'fr', 'bl', 'br'] as const) {
      p[n] = [n[0] === 'f' ? -1.2 : -1.05, 0, n[1] === 'l' ? 0.12 : -0.12]
      p[`${n}k`] = [n[0] === 'f' ? 2.35 : 1.95, 0, 0]
    }
    return -(F.h - F.wide * 1.3) * 0.8
  }
  const c = a.cast
  if (!c) return null
  const t = c.t
  const crouch = (q: number) => {
    for (const n of ['fl', 'fr'] as const) {
      p[n] = [-0.5 * q, 0, 0]
      p[`${n}k`] = [0.8 * q, 0, 0]
    }
    p.body[0] = 0.14 * q
    return -0.13 * F.h * q
  }
  switch (c.art) {
    case 'hornSweep': {
      const side = via(t, [0, 0], [0.5, -0.8], [0.6, -0.85], [0.78, 0.9], [1.05, 0])
      p.neck = [via(t, [0, 0], [0.5, 0.72], [0.8, 0.66], [1.1, 0]), side * 0.7, 0]
      p.head = [0.24, side * 0.5, side * 0.45]
      p.body[1] = side * 0.26
      return crouch(via(t, [0, 0], [0.4, 0.7], [0.8, 0.5], [1.1, 0]))
    }
    case 'sunCharge': {
      if (t < 1) {
        const up = crouch(0.75)
        p.neck[0] = 0.8
        p.head[0] = 0.34
        p.fr = [-0.3 - abs(sin(clock * 8)) * 0.6, 0, 0]
        return up
      }
      p.neck[0] = 0.85
      p.head[0] = 0.36
      return 0
    }
    case 'sunfall': {
      // It throws its head back, and light flies off.
      const beat = [0.8, 1.15, 1.5].reduce((q, at) => max(q, via(t - at, [-0.3, 0], [-0.08, 1], [0.06, -0.5], [0.2, 0])), 0)
      p.neck[0] = -0.24 * beat + 0.3 * via(t, [0, 0], [0.4, 1], [1.7, 1], [1.95, 0]) * (1 - beat)
      p.head[0] = -0.3 * beat
      p.fr = [-0.5 * beat, 0, 0]
      p.frk = [0.9 * beat, 0, 0]
      return 0
    }
    case 'daybreak': {
      // Twice up on its hind legs, twice down.
      const beat = t < 1.7 ? via(t, [0, 0], [0.9, 1], [1.26, 1.04], [1.4, -0.3], [1.6, 0]) : via(t, [1.6, 0], [1.82, 0.7], [1.92, 0.72], [2.0, -0.3], [2.4, 0])
      const q = max(0, beat)
      p.body[0] = -0.78 * q + 0.16 * max(0, -beat)
      for (const n of ['bl', 'br'] as const) p[n] = [0.68 * q, 0, 0]
      for (const [n, d] of [['fl', 0.9], ['fr', 1.25]] as const) {
        p[n] = [-d * q, 0, 0]
        p[`${n}k`] = [1.3 * q, 0, 0]
      }
      p.neck[0] = 0.34 * q
      return 0.36 * F.h * q
    }
    case 'noon': {
      const q = via(t, [0, 0], [1, 1], [6.8, 1], [7.2, 0])
      p.neck[0] = -0.2 * q
      p.head[0] = -0.24 * q + sin(clock * 30) * 0.012 * q
      p.fl = [-0.06 * q, 0, 0.09 * q]
      p.fr = [-0.06 * q, 0, -0.09 * q]
      return -0.03 * F.h * q
    }
  }
  return null
}

const rays = () => {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  x.translate(128, 128)
  const n = 16
  for (let i = 0; i < n; i++) {
    x.save()
    x.rotate((i / n) * PI * 2)
    const L = i % 2 ? 76 : 122
    const g = x.createLinearGradient(0, 30, 0, L)
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.beginPath()
    x.moveTo(-9, 34)
    x.lineTo(9, 34)
    x.lineTo(0, L)
    x.fill()
    x.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** The sun while it rests between the antlers, and on its way up from there. */
export class Orb {
  readonly group = new THREE.Group()
  /** How bright it is, 0 to 1. */
  power = 0
  private readonly core: THREE.Mesh
  private readonly spokes: THREE.Sprite[]
  private readonly halos: THREE.Sprite[]
  private flare = 0
  constructor() {
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.28, 0.7) }))
    const sprite = (map: THREE.Texture, color: number, order: number) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
      s.renderOrder = order
      this.group.add(s)
      return s
    }
    this.halos = [sprite(glowTexture(), 0xffb050, 6), sprite(glowTexture(), 0xff7a3a, 6)]
    const map = rays()
    this.spokes = [sprite(map, 0xffd27a, 7), sprite(map, 0xff9a4a, 7)]
    this.group.add(this.core)
    this.group.visible = false
  }
  /** `from` is the space between the antlers. Gives where it is now, or null while it is not there. */
  update(dt: number, clock: number, a: Animal, hour: number, from: THREE.Vector3, size: number): THREE.Vector3 | null {
    const calls = a.cast && (a.cast.art === 'sunfall' || a.cast.art === 'daybreak' || a.cast.art === 'noon')
    this.flare = lerp(this.flare, calls ? 1 : 0, 1 - Math.exp(-dt * 5))
    const away = sunAt(hour)
    const high = away * away
    const shown = max(1 - smoothstep(0.72, 1, away), this.flare)
    this.power = shown * (0.85 + this.flare * 0.5)
    this.group.visible = shown > 0.01
    if (!this.group.visible) return null
    const k = this.flare > 0.02 && away > 0.7 ? 0 : 1
    this.group.position.set(from.x + high * 34 * k, from.y + high * 46 * k + sin(clock * 1.4) * 0.03, from.z)
    const r = size * (1 + high * 3.2 * k) * (k ? 1 : this.flare) * (1 + this.flare * 0.25)
    const beat = 1 + sin(clock * 2.1) * 0.03
    this.core.scale.setScalar(max(0.001, r))
    this.core.rotation.set(clock * 0.2, clock * 0.3, 0)
    this.halos[0].scale.setScalar(2.5 * r * beat)
    this.halos[1].scale.setScalar(5.6 * r * beat)
    this.halos[0].material.opacity = 0.85 * shown
    this.halos[1].material.opacity = 0.42 * shown
    this.spokes.forEach((s, i) => {
      s.scale.setScalar((i ? 2.5 : 1.95) * r * (1 + sin(clock * (i ? 1.7 : 2.6)) * 0.05))
      s.material.rotation = clock * (i ? -0.13 : 0.18)
      s.material.opacity = (i ? 0.4 : 0.8) * shown
    })
    return this.group.position
  }
  private drop = 0
  /** It falls from the antlers, rolls out on the ground and goes dark. True as long as there is something to see. */
  fall(dt: number, ground: number): boolean {
    if (!this.group.visible) return false
    this.drop += dt
    const t = this.drop
    const r = this.core.scale.x
    this.group.position.y = max(ground + r * 0.34, this.group.position.y - t * 9.8 * dt)
    const out = 1 - smoothstep(1.1, 3.4, t)
    this.power = out * (0.8 + sin(t * 31) * 0.2)
    ;(this.core.material as THREE.MeshBasicMaterial).color.setRGB(0.35 + 1.35 * out, 0.1 + 1.18 * out * out, 0.12 + 0.58 * out ** 3)
    for (const [i, s] of this.halos.entries()) s.material.opacity = [0.85, 0.42][i] * this.power
    for (const s of this.spokes) s.material.opacity = 0.5 * out * out
    if (t > 3.4) this.core.scale.setScalar(max(0.001, r - dt * 0.4))
    return t < 4.6
  }
  dispose() {
    this.core.geometry.dispose()
    ;(this.core.material as THREE.Material).dispose()
    for (const s of [...this.halos, ...this.spokes]) s.material.dispose()
  }
}
