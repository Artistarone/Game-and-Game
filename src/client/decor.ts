// Scenery that cannot be used: grass, cliffs, reeds, shells, the waterfall, the ruins.

import * as THREE from 'three'
import { clamp, mulberry, noise2, polyDist, smoothstep, type Rng } from '../sim/rng.ts'
import { HALF, LAKE, RIVER, RUINS, SIZE, STREAM, type Terrain } from '../sim/terrain.ts'
import { RUIN_STONES } from '../sim/terrain.ts'
import { C, Geo, lum, mix, ramp, type V3 } from './geo.ts'
import { boulder, fan, ivy, stonePaint, stonePoints } from './flora.ts'
import { lambert, stylize, U } from './style.ts'
import { creepers, soilAt, type Ground } from './ground.ts'
import { bindweed, litter, seaweed, twigs, wreck } from './beach.ts'

const span = (r: Rng, a: number, b: number) => a + (b - a) * r()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
function place(x: number, y: number, z: number, ry: number, sx: number, sy = sx, sz = sx, rx = 0, rz = 0) {
  return _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).clone()
}

const CHUNK = 16
interface Bunch {
  geo: THREE.BufferGeometry
  mat: THREE.Material
  shadow: boolean
  at: Map<number, THREE.Matrix4[]>
}

/** Where the player stands, so that grass parts around them. */
export const uFeet = { value: new THREE.Vector3(0, 0, 999) }

export class Decor {
  readonly group = new THREE.Group()
  readonly fall: THREE.ShaderMaterial
  readonly runes: THREE.MeshBasicMaterial
  /** Height of the water, for what floats on it. */
  readonly level = { value: 0 }
  private readonly rng = mulberry(4242)
  private readonly bunches: Bunch[] = []
  private readonly chunks: { x: number; z: number; mesh: THREE.InstancedMesh }[] = []

  constructor(readonlyTerrain: Terrain, ground: Ground, grassiness: number) {
    const t = readonlyTerrain
    this.grass(t, ground, grassiness)
    this.cliffs(t)
    this.shore(t)
    this.small(t, grassiness)
    this.group.add(wreck(t))
    this.fall = this.waterfall(t)
    this.runes = this.ruins(t)
    this.bake()
  }

  private bunch(geo: Geo, mat: THREE.Material, shadow = true): Bunch {
    const b: Bunch = { geo: geo.build(), mat, shadow, at: new Map() }
    this.bunches.push(b)
    return b
  }
  private put(b: Bunch, x: number, z: number, m: THREE.Matrix4) {
    const k = Math.floor((x + HALF) / CHUNK) * 100 + Math.floor((z + HALF) / CHUNK)
    const l = b.at.get(k)
    if (l) l.push(m)
    else b.at.set(k, [m])
  }
  private bake() {
    for (const b of this.bunches) for (const [k, list] of b.at) {
      const mesh = new THREE.InstancedMesh(b.geo, b.mat, list.length)
      list.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.castShadow = b.shadow
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.group.add(mesh)
      this.chunks.push({ x: Math.floor(k / 100) * CHUNK + CHUNK / 2 - HALF, z: (k % 100) * CHUNK + CHUNK / 2 - HALF, mesh })
      b.at.delete(k)
    }
  }
  /** Only what is near the camera is considered at all. */
  see(x: number, z: number, r: number) {
    for (const c of this.chunks) c.mesh.visible = Math.abs(c.x - x) < r + CHUNK / 2 && Math.abs(c.z - z) < r + CHUNK / 2
  }

  private grass(t: Terrain, ground: Ground, amount: number) {
    const rng = this.rng
    const tuft = (n: number, h0: number, h1: number, w: number, spread: number, lean: number) => {
      const g = new Geo()
      g.bend = (_x, y) => y * y * 0.9 + y * 0.1
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28 + rng()
        const d = rng() * spread
        const h = span(rng, h0, h1)
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        const l = lean * span(rng, 0.5, 1.2) * h
        const b = rng() * 6.28
        const cx = Math.cos(b) * w
        const cz = Math.sin(b) * w
        const lo = new THREE.Color(0, rng(), 0)
        const m = new THREE.Color(0.5, lo.g, 0)
        const hi = new THREE.Color(1, lo.g, 0)
        const mx = x + Math.cos(a) * l * 0.35
        const mz = z + Math.sin(a) * l * 0.35
        const q = (p: V3, c: THREE.Color) => [p, c] as const
        const tri = (list: (readonly [V3, THREE.Color])[]) => {
          for (const [p, c] of list) {
            g.pos.push(...p)
            g.nor.push(0, 1, 0)
            g.col.push(c.r, c.g, c.b)
            g.sway.push(p[1])
          }
        }
        const A = q([x - cx, -0.02, z - cz], lo)
        const B = q([x + cx, -0.02, z + cz], lo)
        const D = q([mx - cx * 0.75, h * 0.55, mz - cz * 0.75], m)
        const E = q([mx + cx * 0.75, h * 0.55, mz + cz * 0.75], m)
        const T = q([x + Math.cos(a) * l, h, z + Math.sin(a) * l], hi)
        tri([A, B, E, A, E, D, D, E, T])
      }
      return g
    }
    const mat = stylize(lambert({ side: THREE.DoubleSide }), {
      sway: true, clear: true, rim: 0, key: 'grass', uniforms: { uPaint: { value: ground.painting.texture }, uFeet },
      edit: (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D uPaint; uniform vec3 uFeet;`)
          .replace('#include <color_vertex>', `#include <color_vertex>
            vec4 root = instanceMatrix[ 3 ];
            vec3 under = pow( textureLod( uPaint, vec2( root.x, - root.z ) / ${SIZE.toFixed(1)} + 0.5, 1.6 ).rgb, vec3( 2.2 ) );
            vec3 tip = under * ( 1.3 + color.g * 0.5 ) + vec3( 0.095, 0.082, 0.01 );
            vColor.rgb = mix( under * vec3( 0.7, 0.72, 0.74 ), tip, color.r * color.r * 0.6 + color.r * 0.4 );`)
          .replace('styled = modelMatrix * styled;', `styled = modelMatrix * styled;
            vec2 off = styled.xz - uFeet.xy;
            float near = smoothstep( 0.75, 0.0, length( off ) );
            styled.xz += normalize( off + 0.001 ) * near * aSway * 0.9;
            styled.y -= near * aSway * 0.45;`)
      },
    })
    const short = this.bunch(tuft(7, 0.12, 0.27, 0.042, 0.22, 0.75), mat, false)
    const tall = this.bunch(tuft(9, 0.26, 0.54, 0.05, 0.19, 0.7), mat, false)
    const daisies = [[C(0xfff2ea), C(0xe8a83a)], [C(0xffd98a), C(0xb8622e)], [C(0xd9a8dc), C(0xf6d07a)]].map(([petal, eye]) => this.bunch(this.daisy(petal, eye), stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0 }), false))
    const gravel = [0, 1].map((v) => {
      const g = new Geo()
      for (let i = 0; i < 4; i++) {
        const s = span(rng, 0.04, 0.095)
        g.hull(stonePoints(rng, [s, s * 0.6, s * 0.9], 9, 0.85).map((p) => [p[0] + Math.cos(i * 1.7 + v) * 0.22 * (i ? 1 : 0), p[1] + s * 0.3, p[2] + Math.sin(i * 1.7 + v) * 0.2 * (i ? 1 : 0)]), stonePaint(i % 2 ? 0xa89a90 : 0x8c8290))
      }
      return this.bunch(g, stylize(lambert(), { clear: true, rim: 0.2 }))
    })
    for (let i = 0; i < 118000 * amount; i++) {
      const x = span(rng, -106, 106)
      const z = span(rng, -106, 106)
      const h = t.h(x, z)
      if (h < 0.55) continue
      const q = soilAt(t, x, z)
      const trail = t.trailAt(x, z)
      if (q.sand < 0.3 && trail < 2.3 && trail > 0.7 && rng() < 0.05) this.put(gravel[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.7, 1.5)))
      if (q.rock > 0.5 && rng() < 0.05) this.put(gravel[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.9, 2)))
      if (q.forest < 0.3 && q.dirt < 0.2 && q.sand < 0.1 && q.rock < 0.2) {
        const patch = noise2(x * 0.16, z * 0.16, 91)
        if (patch > 0.42 && rng() < 0.3) this.put(daisies[Math.floor((noise2(x * 0.03, z * 0.03, 92) + 1) * 1.49)], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.8, 1.3)))
      }
      const lush = noise2(x * 0.12, z * 0.12, 51) * 0.6 + noise2(x * 0.4, z * 0.4, 52) * 0.4
      const k = (1 - q.sand * 1.5) * (1 - q.dirt * 1.7) * (1 - q.rock * 1.25) * (1 - q.forest * 0.62)
      if (rng() > k * smoothstep(-0.6, 0.25, lush)) continue
      const big = lush > 0.22 && rng() < 0.42
      this.put(big ? tall : short, x, z, place(x, h, z, rng() * 6.28, span(rng, 0.8, 1.35), span(rng, 0.8, 1.35) * (big ? 1 : 1.08)))
    }
  }

  private daisy(petal: THREE.Color, eye: THREE.Color) {
    const rng = this.rng
    const g = new Geo()
    g.bend = (_x, y) => y * 0.12
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + rng()
      const d = i ? span(rng, 0.1, 0.24) : 0
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      const h = span(rng, 0.13, 0.24)
      g.leaf([[x - 0.008, 0, z], [x + 0.008, 0, z], [x, h, z]], [0, 1, 0], C(0x7aa648))
      for (let k = 0; k < 6; k++) {
        const b = (k / 6) * 6.28 + a
        const q = (r: number, w: number, y: number): V3 => [x + Math.cos(b + w) * r, h + y, z + Math.sin(b + w) * r]
        g.leaf([q(0.01, 0, 0), q(0.042, 0.4, 0.008), q(0.062, 0, 0.004), q(0.042, -0.4, 0.008)], [0, 1, 0], lum(petal, 0.92 + rng() * 0.1))
      }
      g.blob([x, h + 0.01, z], [0.018, 0.012, 0.018], eye, { detail: 0 })
    }
    return g
  }

  private cliffs(t: Terrain) {
    const rng = this.rng
    const mat = stylize(lambert(), { hole: true, rim: 0.2 })
    const blocks: Bunch[] = []
    for (let v = 0; v < 6; v++) {
      const g = new Geo()
      const base = C([0x939096, 0x878699, 0x9f9894][v % 3])
      const lit = mix(base, C(0xffe2be), 0.46)
      const deep = C(0x46394e)
      const rockface = (_x: number, y: number, _z: number, nx: number, ny: number, nz: number) => {
        // Light spills over the edge, dusk gathers at the foot.
        const side = mix(deep, base, 0.34 + clamp(y) * 0.5 + nx * 0.14 + nz * 0.1)
        return ny > 0.35 ? mix(side, lit, (ny - 0.35) * 1.9) : ny < -0.1 ? mix(side, deep, 0.5) : side
      }
      // Upright buttresses with sharp ribs, one unit high, the tallest in the middle.
      const rib = (cx: number, cz: number, w: number, d: number, h: number, n: number) => {
        const pts: V3[] = []
        const turn = rng() * 6
        const lean = (rng() - 0.5) * 0.16
        for (let i = 0; i < n; i++) {
          const a = turn + ((i + (rng() - 0.5) * 0.55) / n) * 6.283
          const k = span(rng, 0.84, 1.16)
          const [x, z] = [Math.cos(a) * w * k, Math.sin(a) * d * k]
          const top = h * span(rng, 0.9, 1.02)
          pts.push([cx + x * 1.12, -0.1, cz + z * 1.12], [cx + x * 0.98, h * span(rng, 0.42, 0.6), cz + z * 0.98], [cx + x * 0.82 + lean, top * 0.93, cz + z * 0.82], [cx + x * 0.6 + lean, top, cz + z * 0.6])
        }
        g.hull(pts, rockface)
      }
      rib(0, -0.1, span(rng, 0.88, 1.1), 0.72, 1, 7)
      rib(-0.62 + (v % 3) * 0.12, 0.24, span(rng, 0.42, 0.6), 0.46, span(rng, 0.56, 0.8), 6)
      rib(0.64 - (v % 2) * 0.16, 0.3, span(rng, 0.36, 0.52), 0.42, span(rng, 0.34, 0.62), 6)
      if (v % 2) rib(0.1, 0.62, 0.34, 0.3, span(rng, 0.16, 0.3), 5)
      blocks.push(this.bunch(g, mat))
    }
    const taken: V3[] = []
    const cells: V3[] = []
    for (let j = 3; j < SIZE - 3; j++) for (let i = 3; i < SIZE - 3; i++) {
      const x = i - HALF + 0.5
      const z = j - HALF + 0.5
      if (t.slope(x, z) > 1.15 && t.h(x, z) > 0.4) cells.push([x, 0, z])
    }
    cells.sort(() => rng() - 0.5)
    for (const [x, , z] of cells) {
      if (taken.some((p) => Math.hypot(p[0] - x, p[2] - z) < 1.5)) continue
      // Water comes down here.
      if (Math.abs(x - LAKE.x) < 1.3 && Math.abs(z + 17.5) < 2.4) continue
      const gx = t.h(x + 0.8, z) - t.h(x - 0.8, z)
      const gz = t.h(x, z + 0.8) - t.h(x, z - 0.8)
      const l = Math.hypot(gx, gz) || 1
      const ox = -gx / l
      const oz = -gz / l
      const lo = t.h(x + ox * 1.5, z + oz * 1.5)
      const hi = t.h(x - ox * 1.5, z - oz * 1.5)
      const H = hi - lo
      if (H < 1.1) continue
      taken.push([x, 0, z])
      const b = blocks[Math.floor(rng() * blocks.length)]
      const y0 = Math.min(lo, t.h(x + ox * 2, z + oz * 2)) - 0.25
      this.put(b, x, z, place(x + ox * 0.12, y0, z + oz * 0.12, Math.atan2(ox, oz) + (rng() - 0.5) * 0.6, span(rng, 1.2, 1.7), (H + 0.25) * span(rng, 0.95, 1.12), span(rng, 1.05, 1.35)))
    }
    // Loose stones at the feet.
    const small = [0, 1, 2].map((v) => {
      const g = new Geo()
      g.hull(boulder(rng, 0.52, 0.62, 0.46, 5 + v), stonePaint([0x9c8f8c, 0x8d8492, 0xa79a8e][v], 0.26, v + 9))
      return this.bunch(g, mat)
    })
    for (const [x, , z] of taken) for (let k = 0; k < 2; k++) {
      if (rng() < 0.45) continue
      const a = rng() * 6.28
      const px = x + Math.cos(a) * 2.2
      const pz = z + Math.sin(a) * 2.2
      if (t.slope(px, pz) > 0.5 || t.h(px, pz) < -0.4) continue
      const s = span(rng, 0.35, 0.95)
      this.put(small[k], px, pz, place(px, t.h(px, pz) - 0.05, pz, rng() * 6.28, s))
    }
    // Rocks standing in the sea.
    for (let i = 0; i < 260; i++) {
      const a = rng() * 6.28
      const r = span(rng, 84, 122)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const h = t.h(x, z)
      if (h > -0.12 || h < -1.6 || noise2(x * 0.06, z * 0.06, 61) < 0.12) continue
      const s = span(rng, 0.7, 2.3)
      this.put(small[i % 3], x, z, place(x, h - 0.1, z, rng() * 6.28, s, s * span(rng, 0.9, 1.7), s))
    }
  }

  private shore(t: Terrain) {
    const rng = this.rng
    const sway = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0.2 })
    const hard = stylize(lambert(), { clear: true, rim: 0.4 })
    // Reeds.
    const reeds = [0, 1].map(() => {
      const g = new Geo()
      g.bend = (_x, y) => y * y * 0.11
      for (let i = 0; i < 15; i++) {
        const a = rng() * 6.28
        const d = rng() * 0.3
        const h = span(rng, 0.7, 1.45)
        const l = span(rng, 0.08, 0.36)
        const w = 0.026
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        const c = mix(C(0x6b8040), C(0xc2bd62), rng())
        const n: V3 = [Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3]
        g.leaf([[x - w, -0.3, z], [x + w, -0.3, z], [x + Math.cos(a) * l * 0.4 + w * 0.8, h * 0.6, z + Math.sin(a) * l * 0.4], [x + Math.cos(a) * l * 0.4 - w * 0.8, h * 0.6, z + Math.sin(a) * l * 0.4]], n, lum(c, 0.72))
        g.leaf([[x + Math.cos(a) * l * 0.4 - w * 0.8, h * 0.6, z + Math.sin(a) * l * 0.4], [x + Math.cos(a) * l * 0.4 + w * 0.8, h * 0.6, z + Math.sin(a) * l * 0.4], [x + Math.cos(a) * l, h, z + Math.sin(a) * l]], n, c)
        if (i % 4 === 0) {
          g.loft([{ p: [x, -0.2, z], r: 0.013 }, { p: [x * 1.2, h * 1.12, z * 1.2], r: 0.011 }], 3, C(0x9a9850), { along: true })
          g.blob([x * 1.2, h * 1.16, z * 1.2], [0.05, 0.15, 0.05], C(0x7a4a38), { detail: 1 })
        }
      }
      return this.bunch(g, sway)
    })
    // Lily pads.
    const lily = new Geo()
    for (const [x, z, s] of [[0, 0, 1], [0.62, 0.2, 0.7], [-0.3, 0.58, 0.55]] as V3[]) {
      const c = C(0x6f8f4a)
      const pts: V3[] = []
      for (let i = 0; i <= 11; i++) {
        const a = 0.35 + (i / 11) * 5.6
        pts.push([x + Math.cos(a) * 0.36 * s, 0.03, z + Math.sin(a) * 0.36 * s])
      }
      for (let i = 0; i < 11; i++) lily.leaf([[x, 0.02, z], pts[i], pts[i + 1]], [0, 1, 0], lum(c, 0.9 + (i % 2) * 0.16))
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28
      const q = (r: number, d: number, y: number): V3 => [Math.cos(a + d) * r, y, Math.sin(a + d) * r]
      lily.leaf([q(0.02, 0, 0.05), q(0.1, 0.3, 0.1), q(0.17, 0, 0.15 + (i % 2) * 0.05), q(0.1, -0.3, 0.1)], [0, 1, 0], i % 2 ? C(0xffd9e6) : C(0xf7a9c4))
    }
    lily.blob([0, 0.09, 0], 0.035, C(0xf7d25a), { detail: 1 })
    const pads = this.bunch(lily, stylize(lambert({ side: THREE.DoubleSide }), {
      rim: 0, key: 'float', uniforms: { uLevel: this.level },
      edit: (e) => {
        e.vertexShader = e.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLevel;').replace('styled = modelMatrix * styled;', `styled = modelMatrix * styled;
          styled.y += uLevel + sin( uTime * 1.1 + styled.x * 1.7 + styled.z ) * 0.012;`)
      },
    }), false)
    const lakeAt = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)
    for (let i = 0; i < 2600; i++) {
      const x = span(rng, -48, 6)
      const z = span(rng, -20, 78)
      const h = t.h(x, z)
      const nearRiver = polyDist(x, z, RIVER) < 6 || lakeAt(x, z) < 1.35
      if (!nearRiver) continue
      if (h > -0.4 && h < 0.4 && t.trailAt(x, z) > 2.6 && noise2(x * 0.14, z * 0.14, 71) > -0.02 && rng() < 0.55) this.put(reeds[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.75, 1.2)))
      if (h < -0.8 && lakeAt(x, z) < 0.95 && z > -12 && noise2(x * 0.17, z * 0.17, 72) > 0.22 && rng() < 0.3) this.put(pads, x, z, place(x, 0.0, z, rng() * 6.28, span(rng, 0.7, 1.15)))
    }
    // Shells and starfish.
    const shell = new Geo()
    shell.blob([0, 0.03, 0], [0.1, 0.05, 0.085], (x, _y, z) => (Math.sin(Math.atan2(z + 0.08, x) * 14) > 0 ? C(0xfff0e0) : C(0xf2b8a2)), { detail: 2 })
    const star = new Geo()
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28
      const q = (r: number, d: number, y: number): V3 => [Math.cos(a + d) * r, y, Math.sin(a + d) * r]
      star.leaf([[0, 0.055, 0], q(0.07, -0.62, 0.02), q(0.17, 0, 0.012)], [0, 0.95, 0.3], C(0xf08a5a))
      star.leaf([[0, 0.055, 0], q(0.17, 0, 0.012), q(0.07, 0.62, 0.02)], [0, 0.9, -0.3], C(0xd96f48))
    }
    const shells = this.bunch(shell, hard)
    const stars = this.bunch(star, hard)
    // Ferns and fallen leaves under the trees.
    const ferns = [21, 22].map((v) => this.bunch(fan(v), sway))
    for (let i = 0; i < 9000; i++) {
      const x = span(rng, -106, 106)
      const z = span(rng, -106, 106)
      const h = t.h(x, z)
      const b = t.biome(x, z)
      if (b === 'beach' && h > 0.05 && h < 0.7 && rng() < 0.09) this.put(rng() < 0.7 ? shells : stars, x, z, place(x, h, z, rng() * 6.28, span(rng, 0.7, 1.3)))
      if ((b === 'oak' || b === 'pine') && t.trailAt(x, z) > 2 && noise2(x * 0.12, z * 0.12, 81) > 0.05 && rng() < 0.36 && t.slope(x, z) < 0.6) this.put(ferns[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.6, 1.05)))
      // Broad fronds where the sand gives way to grass.
      if (b === 'beach' && h > 0.75 && noise2(x * 0.15, z * 0.15, 82) > 0.12 && rng() < 0.3 && t.trailAt(x, z) > 1.6) this.put(ferns[i % 2], x, z, place(x, h, z, rng() * 6.28, span(rng, 0.8, 1.3)))
    }
  }

  /** Little things that keep the ground from looking swept. */
  private small(t: Terrain, amount: number) {
    const rng = mulberry(808)
    const leaf = stylize(lambert({ side: THREE.DoubleSide }), { sway: true, clear: true, rim: 0.1 })
    const flat = stylize(lambert({ side: THREE.DoubleSide }), { clear: true, rim: 0.1 })
    // Broad lobed leaves in thick patches: green in the open, rust under the birches, dusky up high.
    const cover = [[ivy(31), ivy(32)], [ivy(33, 0xd6a552, 0xa67c42, 0x644f3a), ivy(34, 0xc6b558, 0x928d44, 0x565b38)], [ivy(35, 0x8fa468, 0x5a7850, 0x364f44), ivy(36, 0x96a35c, 0x647c48, 0x3a523c)]].map((l) => l.map((g) => this.bunch(g, leaf, false)))
    const vines = [bindweed(4), bindweed(5)].map((g) => this.bunch(g, leaf, false))
    const wrack = [seaweed(6), seaweed(7)].map((g) => this.bunch(g, flat, false))
    const sticks = [twigs(8), twigs(9)].map((g) => this.bunch(g, stylize(lambert(), { clear: true, rim: 0.2 })))
    const gold = this.bunch(litter(10, [0xe3b83f, 0xd19a35, 0xb8bf4e]), flat, false)
    const brown = this.bunch(litter(11, [0x9a7440, 0xb58a4a, 0x7f8a45]), flat, false)
    const needles = this.bunch(litter(12, [0x8a6a44, 0x6f7f4c, 0xa07c50]), flat, false)
    for (const [i, c] of creepers(t).entries()) {
      if (amount < 1 && (i * 0.618) % 1 > amount) continue
      this.put(cover[c.soil][i % 2], c.x, c.z, place(c.x, t.h(c.x, c.z), c.z, rng() * 6.283, c.s))
    }
    for (let i = 0; i < 30000 * amount; i++) {
      const x = span(rng, -106, 106)
      const z = span(rng, -106, 106)
      const h = t.h(x, z)
      if (h < 0.03 || t.slope(x, z) > 0.7) continue
      const b = t.biome(x, z)
      const v = i % 2
      const turn = rng() * 6.283
      const roll = rng()
      if (b === 'beach') {
        const patch = noise2(x * 0.13, z * 0.13, 121)
        if (h > 0.42 && patch > 0.1 && roll < 0.42) this.put(vines[v], x, z, place(x, h, z, turn, span(rng, 0.9, 1.5)))
        else if (h > 0.1 && h < 0.24 && noise2(x * 0.2, z * 0.2, 122) > -0.1 && roll < 0.55) this.put(wrack[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.4)))
        else if (roll > 0.94) this.put(sticks[v], x, z, place(x, h, z, turn, span(rng, 0.7, 1.3)))
        continue
      }
      if (t.trailAt(x, z) < 1.7) continue
      if (b === 'birch' && roll > 0.6) this.put(gold, x, z, place(x, h, z, turn, span(rng, 0.8, 1.3)))
      if (b === 'oak' && roll > 0.55) this.put(brown, x, z, place(x, h, z, turn, span(rng, 0.8, 1.3)))
      if (b === 'pine' && roll > 0.7) this.put(needles, x, z, place(x, h, z, turn, span(rng, 0.8, 1.3)))
    }
  }

  private waterfall(t: Terrain) {
    const pts: V3[] = []
    const top = STREAM.filter((p) => p[1] < -19)
    for (const [x, z] of top) pts.push([x, t.h(x, z) + 0.34, z])
    // Never uphill.
    for (let i = 1; i < pts.length; i++) pts[i][1] = Math.min(pts[i][1], pts[i - 1][1])
    const y = pts[pts.length - 1][1]
    pts.push([-12, y - 0.02, -18.2], [-12, y - 0.1, -17.3], [-12, y - 0.55, -16.75], [-12, y - 1.6, -16.35], [-12, y - 3, -16.12], [-12, -0.3, -16])
    const pos: number[] = []
    const uv: number[] = []
    let run = 0
    const n = pts.length
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(n - 1, i + 1)]
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
      if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])
      const w = i < 3 ? 0.5 + i * 0.2 : i > n - 6 ? 1.1 : 1.35
      const sx = (b[2] - a[2]) / l
      const sz = -(b[0] - a[0]) / l
      const steep = i > n - 5 ? 1 : 0
      for (const s of [-1, -0.33, 0.33, 1]) {
        const bulge = steep ? (1 - s * s) * 0.2 : 0
        pos.push(pts[i][0] + sx * w * s, pts[i][1], pts[i][2] + sz * w * s + bulge)
        uv.push(s, run)
      }
    }
    const idx: number[] = []
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < 3; k++) {
      const a = i * 4 + k
      idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    const mat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { uTime: U.uTime, uCloud: U.uCloud, uLight: { value: new THREE.Color(1, 1, 1) }, uFall: { value: run - 6 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform sampler2D uCloud; uniform vec3 uLight; uniform float uFall; varying vec2 vUv; varying vec3 vW;
        void main() {
          float fall = smoothstep( uFall, uFall + 1.6, vUv.y );
          float sp = mix( 0.9, 3.2, fall );
          vec2 q = vec2( vUv.x * mix( 0.16, 0.42, fall ), vUv.y * mix( 0.09, 0.05, fall ) - uTime * sp * 0.09 );
          float a = texture2D( uCloud, q ).r, b = texture2D( uCloud, q * vec2( 2.3, 1.7 ) + 0.37 ).r;
          float s = a * 0.6 + b * 0.4;
          vec3 c = mix( vec3( 0.26, 0.29, 0.62 ), vec3( 0.56, 0.60, 0.90 ), s );
          float foam = smoothstep( mix( 0.62, 0.44, fall ), mix( 0.7, 0.6, fall ), s ) + smoothstep( 1.4, 0.0, vW.y ) * fall * 0.7;
          c = mix( c, vec3( 0.90, 0.92, 1.0 ), clamp( foam, 0.0, 1.0 ) );
          float edge = smoothstep( 1.0, 0.72, abs( vUv.x ) + ( s - 0.5 ) * 0.3 );
          float e2 = smoothstep( 0.62, 0.95, abs( vUv.x ) + ( b - 0.5 ) * 0.5 );
          c = mix( c, vec3( 0.90, 0.92, 1.0 ), e2 * 0.7 );
          gl_FragColor = vec4( c * uLight, edge * mix( 0.72, 0.95, fall ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const m = new THREE.Mesh(g, mat)
    m.renderOrder = 3
    this.group.add(m)
    return mat
  }

  private ruins(t: Terrain) {
    const rng = mulberry(99)
    const y = t.h(RUINS.x, RUINS.z)
    const g = new Geo()
    const pale = stonePaint(0xaa9d9a, 0.32, 5)
    const slab = (w: number, h: number, d: number) => {
      const p: V3[] = []
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [k, yy] of [[1, -0.3], [1.02, h * 0.3], [0.9, h * 0.8], [0.72, h]] as const) p.push([sx * w * 0.5 * k * span(rng, 0.9, 1.05), yy * span(rng, 0.96, 1.03), sz * d * 0.5 * k * span(rng, 0.88, 1.08)])
      return p
    }
    for (const s of RUIN_STONES) {
      const gy = t.h(s.x, s.z) - y
      g.move(s.x - RUINS.x, gy + (s.fallen ? 0.42 : 0), s.z - RUINS.z, () => {
        g.hull(slab(s.w, s.h, 0.72), pale)
        // Carved lines.
        if (!s.fallen && s.h > 2) for (let i = 0; i < 4; i++) g.move(0, s.h * (0.32 + i * 0.13), 0.35, () => g.box(0.42 - (i % 2) * 0.16, 0.05, 0.06, C(0x6d6a72), 0.01))
      }, s.r, s.fallen ? 1.45 : 0)
    }
    // The arch still stands.
    g.move(0, 0, -8.6, () => {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.move(s * 1.65, i * 0.82 - 0.05, 0, () => g.hull(stonePoints(rng, [0.56, 0.47, 0.5], 20, 0.86).map((p) => [p[0], p[1] + 0.42, p[2]]), pale), rng() * 0.3)
      g.move(0, 3.2, 0, () => g.hull(stonePoints(rng, [2.45, 0.46, 0.56], 26, 0.9).map((p) => [p[0], p[1] + 0.36, p[2]]), pale), 0, 0, 0.03)
    })
    // Round floor.
    for (let ring = 0; ring < 3; ring++) {
      const n = [1, 9, 16][ring]
      const r0 = [0, 1.15, 2.35][ring]
      const r1 = [1.1, 2.3, 3.5][ring]
      for (let i = 0; i < n; i++) {
        if (ring === 2 && rng() < 0.16) continue
        const a0 = (i / n) * 6.283 + 0.02
        const a1 = ((i + 1) / n) * 6.283 - 0.02
        const h = 0.2 - ring * 0.045 + rng() * 0.03
        const c = lum(C(0xb3a59c), 0.86 + rng() * 0.2)
        const steps = ring === 0 ? 14 : 3
        const pts: V3[] = []
        for (let k = 0; k <= steps; k++) {
          const a = a0 + ((a1 - a0) * k) / steps
          for (const r of r0 ? [r0, r1] : [r1]) pts.push([Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(a) * r * 1.01, -0.2, Math.sin(a) * r * 1.01])
        }
        g.hull(pts, (_x, _y, _z, _nx, ny) => (ny > 0.5 ? c : ramp(c, 0.22)))
      }
    }
    const m = new THREE.Mesh(g.build(), stylize(lambert(), { hole: true, rim: 0.35 }))
    m.position.set(RUINS.x, y, RUINS.z)
    m.castShadow = m.receiveShadow = true
    this.group.add(m)

    // Markings in the floor that wake at night.
    const glow = new Geo()
    const ringOf = (r: number, w: number, from: number, to: number) => {
      const n = Math.ceil((to - from) * 9)
      for (let i = 0; i < n; i++) {
        const a = from + ((to - from) * i) / n
        const b = from + ((to - from) * (i + 1)) / n
        glow.leaf([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * (r + w), 0, Math.sin(a) * (r + w)], [Math.cos(b) * (r + w), 0, Math.sin(b) * (r + w)], [Math.cos(b) * r, 0, Math.sin(b) * r]], [0, 1, 0], C(0xffffff))
      }
    }
    ringOf(0.72, 0.07, 0, 6.283)
    for (let i = 0; i < 9; i++) ringOf(1.62, 0.07, (i / 9) * 6.283 + 0.12, ((i + 1) / 9) * 6.283 - 0.12)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283
      const q = (r: number, d: number): V3 => [Math.cos(a) * r - Math.sin(a) * d, 0, Math.sin(a) * r + Math.cos(a) * d]
      glow.leaf([q(0.88, -0.03), q(1.5, -0.03), q(1.5, 0.03), q(0.88, 0.03)], [0, 1, 0], C(0xffffff))
    }
    const rm = new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
    const gm = new THREE.Mesh(glow.build(), rm)
    gm.position.set(RUINS.x, y + 0.245, RUINS.z)
    gm.renderOrder = 4
    this.group.add(gm)
    return rm
  }
}
