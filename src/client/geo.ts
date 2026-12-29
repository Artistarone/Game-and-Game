// A small modelling kit. Every shape in the game is built here in code:
// chunky, bevelled, flat colours with painted-in shading.

import * as THREE from 'three'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'
import { hash2, mulberry } from '../sim/rng.ts'

export type V3 = [number, number, number]
export type Paint = THREE.Color | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color)

const _v = new THREE.Vector3()
const _n = new THREE.Vector3()
const _nm = new THREE.Matrix3()

export const C = (hex: number) => new THREE.Color(hex)
/** Mixes two colours. */
export const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)))
/** Lighter (>1) or darker (<1). */
export const lum = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k)

/** One colour along a painter's ramp: 0 deep and cool, 0.5 as it is, 1 light and warm. */
export function ramp(c: THREE.Color, t: number): THREE.Color {
  const k = Math.max(-1, Math.min(1, t * 2 - 1))
  if (k < 0) return new THREE.Color(c.r * (1 + 0.6 * k), c.g * (1 + 0.68 * k), c.b * (1 + 0.46 * k) - 0.012 * k)
  return new THREE.Color(c.r * (1 + 0.42 * k) + 0.05 * k, c.g * (1 + 0.34 * k) + 0.035 * k, c.b * (1 + 0.16 * k) + 0.012 * k)
}
/** Paints a part the way a brush would: light on top, deep and cool underneath. */
export const brushed = (c: THREE.Color, o: { from?: number; to?: number; k?: number; at?: number } = {}) => {
  const { from, to, k = 0.2, at = 0.5 } = o
  return (_x: number, y: number, _z: number, _nx: number, ny: number, nz: number) => {
    const h = from === undefined || to === undefined ? 0 : ((y - from) / (to - from) - 0.5) * k * 1.5
    return ramp(c, at + ny * k + nz * k * 0.25 + h)
  }
}

/** Every plane its own tone, light from above. */
export const planes = (c: THREE.Color, k = 0.16): Paint => (_x, _y, _z, nx, ny, nz) => ramp(c, 0.48 + ny * 0.3 + nz * 0.07 + (hash2(Math.round(nx * 40), Math.round(ny * 40 + nz * 700)) - 0.5) * k)
/** A knocked-about lump. */
export const lump = (g: Geo, p: V3, r: number, c: THREE.Color, seed: number, sq = 0.8, n = 13) => {
  const rng = mulberry(seed)
  const pts: V3[] = []
  for (let i = 0; i < n; i++) {
    // Spread evenly, then knocked about.
    const y = 1 - ((i + 0.5) / n) * 2
    const a = i * 2.39996 + rng() * 0.7
    const s = Math.sqrt(1 - y * y)
    const k = r * (0.84 + rng() * 0.26)
    pts.push([p[0] + Math.cos(a) * s * k, p[1] + y * k * sq, p[2] + Math.sin(a) * s * k])
  }
  g.hull(pts, planes(c))
}

export interface Ring {
  /** Centre. */
  p: V3
  /** Half width and half depth. */
  r: number | [number, number]
  c?: THREE.Color
}

export class Geo {
  readonly pos: number[] = []
  readonly nor: number[] = []
  readonly col: number[] = []
  readonly sway: number[] = []
  readonly mat: number[] = []
  /** How polished what is added from now on is: 0 dull, 1 metal. */
  shine = 0
  /** How much it glows by itself. */
  glow = 0
  /** Applied to everything added from now on. */
  readonly at = new THREE.Matrix4()
  /** How much the wind moves what is added from now on, by height. */
  bend: (x: number, y: number, z: number) => number = () => 0

  /** Runs `f` with a transform on top of the current one. */
  with(m: THREE.Matrix4, f: () => void): this {
    const old = this.at.clone()
    this.at.multiply(m)
    f()
    this.at.copy(old)
    return this
  }
  move(x: number, y: number, z: number, f: () => void, ry = 0, rx = 0, rz = 0, s: number | V3 = 1) {
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
    return this.with(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), sc), f)
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: Paint) {
    const c = typeof paint === 'function' ? paint(x, y, z, nx, ny, nz) : paint
    this.sway.push(this.bend(x, y, z))
    this.mat.push(this.shine, this.glow)
    _v.set(x, y, z).applyMatrix4(this.at)
    _nm.getNormalMatrix(this.at)
    _n.set(nx, ny, nz).applyMatrix3(_nm).normalize()
    this.pos.push(_v.x, _v.y, _v.z)
    this.nor.push(_n.x, _n.y, _n.z)
    this.col.push(c.r, c.g, c.b)
  }

  /** A flat face, turned to look away from `mid`. */
  face(pts: V3[], paint: Paint, mid: V3 = [0, 0, 0]) {
    // Summed over all edges, so that a corner that is flat does no harm.
    let nx = 0
    let ny = 0
    let nz = 0
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]]
      nx += (a[1] - b[1]) * (a[2] + b[2])
      ny += (a[2] - b[2]) * (a[0] + b[0])
      nz += (a[0] - b[0]) * (a[1] + b[1])
    }
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    let cx = 0
    let cy = 0
    let cz = 0
    for (const p of pts) {
      cx += p[0] / pts.length
      cy += p[1] / pts.length
      cz += p[2] / pts.length
    }
    let list = pts
    if (nx * (cx - mid[0]) + ny * (cy - mid[1]) + nz * (cz - mid[2]) < 0) {
      list = [...pts].reverse()
      nx = -nx
      ny = -ny
      nz = -nz
    }
    for (let i = 1; i < list.length - 1; i++) for (const p of [list[0], list[i], list[i + 1]]) this.vert(p[0], p[1], p[2], nx, ny, nz, paint)
    return this
  }

  /** Runs `f` with another finish. */
  finish(shine: number, glow: number, f: () => void): this {
    const was = [this.shine, this.glow]
    this.shine = shine
    this.glow = glow
    f()
    ;[this.shine, this.glow] = was
    return this
  }

  /**
   * Faces between rows of points. `loop` joins the ends of each row.
   * Faces look away from `mid`, or from the middle of each row.
   */
  grid(rows: V3[][], paint: Paint | ((i: number, k: number) => Paint), o: { loop?: boolean; mid?: V3; cap?: [boolean, boolean]; cells?: boolean } = {}): this {
    const n = rows[0].length
    const m = o.loop ? n : n - 1
    const cen = rows.map((r) => r.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n] as V3, [0, 0, 0] as V3))
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < m; k++) {
      const q = [rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]]
      const mid = o.mid ?? ([0, 1, 2].map((c) => (cen[i][c] + cen[i + 1][c]) / 2) as V3)
      const c = o.cells ? (paint as (i: number, k: number) => Paint)(i, k) : (paint as Paint)
      // Split along the shorter diagonal, which keeps planes clean.
      if (dist(q[0], q[2]) <= dist(q[1], q[3])) {
        this.face([q[0], q[1], q[2]], c, mid)
        this.face([q[0], q[2], q[3]], c, mid)
      } else {
        this.face([q[0], q[1], q[3]], c, mid)
        this.face([q[1], q[2], q[3]], c, mid)
      }
    }
    if (o.cap) for (const [e, i] of [[0, 0], [1, rows.length - 1]] as const) if (o.cap[e]) {
      const c = o.cells ? (paint as (i: number, k: number) => Paint)(i, 0) : (paint as Paint)
      const inner = cen[i === 0 ? 1 : rows.length - 2]
      for (let k = 0; k < n; k++) this.face([cen[i], rows[i][k], rows[i][(k + 1) % n]], c, inner)
    }
    return this
  }

  /** A plate of armour or a stiff panel over the surface f(u, v), with a raised rim and real thickness. */
  plate(f: (u: number, v: number) => V3, from: V3, o: { nu?: number; nv?: number; main: Paint; rim?: Paint; ru?: number; rv?: number; lift?: number; thick?: number; sides?: [boolean, boolean, boolean, boolean]; shineRim?: number }): this {
    const { nu = 6, nv = 4, ru = 0.08, rv = 0.1, lift = 0.006, thick = 0.016 } = o
    const [s0, s1, t0, t1] = o.sides ?? [true, true, true, true]
    const cut = (n: number, r: number, a: boolean, b: boolean) => {
      const lo = o.rim && a ? r : 0
      const hi = o.rim && b ? 1 - r : 1
      const mid = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n)
      return [...(lo > 0 ? [0] : []), ...mid, ...(hi < 1 ? [1] : [])]
    }
    const U = cut(nu, ru, s0, s1)
    const V = cut(nv, rv, t0, t1)
    const e = 0.004
    const nor = (u: number, v: number): V3 => {
      const a = f(Math.min(1, u + e), v)
      const b = f(Math.max(0, u - e), v)
      const c = f(u, Math.min(1, v + e))
      const d = f(u, Math.max(0, v - e))
      const p = f(u, v)
      const n = norm(cross(sub(a, b), sub(c, d)))
      return n[0] * (p[0] - from[0]) + n[1] * (p[1] - from[1]) + n[2] * (p[2] - from[2]) < 0 ? [-n[0], -n[1], -n[2]] : n
    }
    const at = (u: number, v: number, out: number): V3 => {
      const p = f(u, v)
      const n = nor(u, v)
      return [p[0] + n[0] * out, p[1] + n[1] * out, p[2] + n[2] * out]
    }
    const isRim = (i: number, j: number) => !!o.rim && ((s0 && i === 0) || (s1 && i === U.length - 2) || (t0 && j === 0) || (t1 && j === V.length - 2))
    const mean = (q: V3[]): V3 => [0, 1, 2].map((c) => q.reduce((a, p) => a + p[c], 0) / q.length) as V3
    const was = this.shine
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const r = isRim(i, j)
      const c = r ? o.rim! : o.main
      this.shine = r ? (o.shineRim ?? was) : was
      const h = r ? lift : 0
      const co: [number, number][] = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]]
      const q = co.map(([u, v]) => at(u, v, h))
      const inner = mean(co.map(([u, v]) => at(u, v, h - 0.1)))
      this.face([q[0], q[1], q[2]], c, inner)
      this.face([q[0], q[2], q[3]], c, inner)
      const under = co.map(([u, v]) => at(u, v, h - thick))
      this.face([under[0], under[1], under[2], under[3]], (...a) => ramp(typeof o.main === 'function' ? o.main(...a) : o.main, 0.05), mean(q.map((p, k) => [p[0] * 2 - under[k][0], p[1] * 2 - under[k][1], p[2] * 2 - under[k][2]] as V3)))
      // Steps where the rim meets the field, and the outer edges.
      for (let k = 0; k < 4; k++) {
        const [di, dj] = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]
        const ni = i + di
        const nj = j + dj
        const edge = ni < 0 || nj < 0 || ni >= U.length - 1 || nj >= V.length - 1
        const a = co[k]
        const b = co[(k + 1) % 4]
        if (edge) this.face([at(...a, h), at(...b, h), at(...b, h - thick), at(...a, h - thick)], c, mean(co.map(([u, v]) => at(u, v, h - thick / 2))))
        else if (r && !isRim(ni, nj) && lift > 0) this.face([at(...a, h), at(...b, h), at(...b, 0), at(...a, 0)], c, mean(co.map(([u, v]) => at(u, v, h / 2))))
      }
    }
    this.shine = was
    return this
  }

  /** A blade of hair or fur: diamond section, thick near the root and pointed at the tip. */
  strand(pts: V3[], w: number, c0: THREE.Color, c1: THREE.Color, o: { flat?: number; n?: number; up?: V3; mid?: V3; root?: number } = {}): this {
    const n = o.n ?? pts.length
    const p = pts.length === n + 1 ? pts : curve(pts, n)
    const up = o.up ?? [0, 1, 0]
    const flat = o.flat ?? 0.45
    const root = o.root ?? 0.55
    const rows: V3[][] = []
    let was: V3 | null = null
    for (let i = 0; i < p.length; i++) {
      const t = i / (p.length - 1)
      const dir = norm(sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)]))
      // The ridge points up, or away from the middle of what the lock lies on.
      let a = cross(o.mid ? norm(sub(p[i], o.mid)) : up, dir)
      if (Math.hypot(...a) < 0.1) a = was ?? cross([0, 0, 1], dir)
      a = norm(a)
      // A lock that bends over must not turn inside out.
      if (was && a[0] * was[0] + a[1] * was[1] + a[2] * was[2] < 0) a = [-a[0], -a[1], -a[2]]
      was = a
      const b = norm(cross(dir, a))
      const r = w * (t < 0.35 ? root + (1 - root) * (t / 0.35) : 1 - ((t - 0.35) / 0.65) ** 1.35) + 0.0006
      rows.push([[1, 0], [0, flat], [-1, 0], [0, -flat]].map(([x, y]) => [p[i][0] + (a[0] * x + b[0] * y) * r, p[i][1] + (a[1] * x + b[1] * y) * r, p[i][2] + (a[2] * x + b[2] * y) * r] as V3))
    }
    return this.grid(rows, (i: number, k: number) => ramp(mix(c0, c1, i / (rows.length - 1)), k === 0 || k === 1 ? 0.62 : 0.36), { loop: true, cells: true })
  }

  /** Softens the edges between faces that meet at less than `deg`, from vertex `from` on. */
  crease(deg: number, from = 0): this {
    const cos = Math.cos((deg * Math.PI) / 180)
    const { pos, nor } = this
    const n = pos.length / 3
    const fn: number[] = []
    const key = new Map<string, number[]>()
    for (let i = from; i < n; i += 3) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i * 3, i * 3 + 9)
      const ux = bx - ax
      const uy = by - ay
      const uz = bz - az
      const vx = cx - ax
      const vy = cy - ay
      const vz = cz - az
      let x = uy * vz - uz * vy
      let y = uz * vx - ux * vz
      let z = ux * vy - uy * vx
      const l = Math.hypot(x, y, z) || 1e-9
      // Faces may be wound either way: trust the normal they came with.
      const s = x * nor[i * 3] + y * nor[i * 3 + 1] + z * nor[i * 3 + 2] < 0 ? -1 : 1
      x = (x / l) * s
      y = (y / l) * s
      z = (z / l) * s
      fn.push(x, y, z, l)
      for (let k = 0; k < 3; k++) {
        const j = (i + k) * 3
        const id = `${Math.round(pos[j] * 4000)},${Math.round(pos[j + 1] * 4000)},${Math.round(pos[j + 2] * 4000)}`
        const had = key.get(id)
        if (had) had.push(i + k)
        else key.set(id, [i + k])
      }
    }
    for (const list of key.values()) for (const v of list) {
      const f = Math.floor((v - from) / 3) * 4
      let x = 0
      let y = 0
      let z = 0
      for (const q of list) {
        const g = Math.floor((q - from) / 3) * 4
        if (fn[f] * fn[g] + fn[f + 1] * fn[g + 1] + fn[f + 2] * fn[g + 2] < cos) continue
        x += fn[g] * fn[g + 3]
        y += fn[g + 1] * fn[g + 3]
        z += fn[g + 2] * fn[g + 3]
      }
      const l = Math.hypot(x, y, z) || 1
      nor[v * 3] = x / l
      nor[v * 3 + 1] = y / l
      nor[v * 3 + 2] = z / l
    }
    return this
  }

  /** Box with cut edges. Standing on y = 0 unless `mid`. */
  box(w: number, h: number, d: number, paint: Paint, b = 0.03, mid = false) {
    const x = w / 2
    const y = h / 2
    const z = d / 2
    b = Math.min(b, x * 0.8, y * 0.8, z * 0.8)
    const o = mid ? 0 : y
    const m: V3 = [0, o, 0]
    const px = (sx: number, sy: number, sz: number): V3 => [sx * x, o + sy * (y - b), sz * (z - b)]
    const py = (sx: number, sy: number, sz: number): V3 => [sx * (x - b), o + sy * y, sz * (z - b)]
    const pz = (sx: number, sy: number, sz: number): V3 => [sx * (x - b), o + sy * (y - b), sz * z]
    for (const s of [-1, 1]) {
      this.face([px(s, -1, -1), px(s, 1, -1), px(s, 1, 1), px(s, -1, 1)], paint, m)
      this.face([py(-1, s, -1), py(1, s, -1), py(1, s, 1), py(-1, s, 1)], paint, m)
      this.face([pz(-1, -1, s), pz(1, -1, s), pz(1, 1, s), pz(-1, 1, s)], paint, m)
    }
    if (b > 0) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      this.face([px(s, t, -1), px(s, t, 1), py(s, t, 1), py(s, t, -1)], paint, m)
      this.face([px(s, -1, t), px(s, 1, t), pz(s, 1, t), pz(s, -1, t)], paint, m)
      this.face([py(-1, s, t), py(1, s, t), pz(1, s, t), pz(-1, s, t)], paint, m)
      for (const u of [-1, 1]) this.face([px(s, t, u), py(s, t, u), pz(s, t, u)], paint, m)
    }
    return this
  }

  /** Smooth tube through rings lying in the xz plane by default, or facing along the path. */
  loft(rings: Ring[], seg: number, paint: Paint, opt: { along?: boolean; flat?: boolean; close?: boolean; twist?: number; carry?: boolean } = {}) {
    const n = rings.length
    const P: THREE.Vector3[][] = []
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3(1, 0, 0)
    const fwd = new THREE.Vector3(0, 0, 1)
    const cen = rings.map((r) => new THREE.Vector3(...r.p))
    let held = side
    for (let i = 0; i < n; i++) {
      const [rx, rz] = typeof rings[i].r === 'number' ? [rings[i].r as number, rings[i].r as number] : (rings[i].r as [number, number])
      let a = side
      let b = fwd
      if (opt.along) {
        const t = cen[Math.min(n - 1, i + 1)].clone().sub(cen[Math.max(0, i - 1)]).normalize()
        // Carried along from the ring before, a tube never turns over on itself.
        if (opt.carry && i) a = held.addScaledVector(t, -held.dot(t)).normalize()
        else a = Math.abs(t.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(up, t).normalize()
        b = new THREE.Vector3().crossVectors(t, a).normalize()
        a = new THREE.Vector3().crossVectors(b, t).normalize()
        held = a.clone()
      }
      const row: THREE.Vector3[] = []
      for (let k = 0; k < seg; k++) {
        const g = (k / seg) * Math.PI * 2 + (opt.twist ?? 0)
        row.push(cen[i].clone().addScaledVector(a, Math.cos(g) * rx).addScaledVector(b, Math.sin(g) * rz))
      }
      P.push(row)
    }
    const colOf = (i: number) => rings[i].c ?? paint
    if (opt.flat) {
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
        const q = [P[i][k], P[i][(k + 1) % seg], P[i + 1][(k + 1) % seg], P[i + 1][k]].map((v) => [v.x, v.y, v.z] as V3)
        const m = cen[i].clone().add(cen[i + 1]).multiplyScalar(0.5)
        this.face(q, colOf(i), [m.x, m.y, m.z])
      }
    } else {
      const N: THREE.Vector3[][] = P.map((row, i) =>
        row.map((v, k) => {
          const du = P[i][(k + 1) % seg].clone().sub(P[i][(k + seg - 1) % seg])
          const dv = P[Math.min(n - 1, i + 1)][k].clone().sub(P[Math.max(0, i - 1)][k])
          const nn = new THREE.Vector3().crossVectors(du, dv).normalize()
          return nn.dot(v.clone().sub(cen[i])) < 0 ? nn.negate() : nn
        }),
      )
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg
        const q: [number, number][] = [[i, k], [i, k2], [i + 1, k2], [i, k], [i + 1, k2], [i + 1, k]]
        const a = P[i][k]
        const fn = new THREE.Vector3().crossVectors(P[i][k2].clone().sub(a), P[i + 1][k2].clone().sub(a))
        const flip = fn.dot(N[i][k].clone().add(N[i + 1][k2])) < 0
        for (const [r, c] of flip ? q.reverse() : q) {
          const v = P[r][c]
          const m = N[r][c]
          this.vert(v.x, v.y, v.z, m.x, m.y, m.z, colOf(r))
        }
      }
    }
    if (opt.close !== false) for (const i of [0, n - 1]) {
      const inner = i === 0 ? cen[Math.min(1, n - 1)] : cen[Math.max(0, n - 2)]
      this.face(P[i].map((v) => [v.x, v.y, v.z] as V3), colOf(i), [inner.x, inner.y, inner.z])
    }
    return this
  }

  /** Rounded lump. `shape` pushes the surface in or out. */
  blob(p: V3, r: number | V3, paint: Paint, opt: { detail?: number; shape?: (x: number, y: number, z: number) => number; flat?: boolean; round?: boolean } = {}) {
    const g = ico(opt.detail ?? 2)
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r
    const pts = g.v.map(([x, y, z]) => {
      const k = opt.shape ? opt.shape(x, y, z) : 1
      return [p[0] + x * rx * k, p[1] + y * ry * k, p[2] + z * rz * k] as V3
    })
    if (opt.flat) {
      for (const [a, b, c] of g.f) this.face([pts[a], pts[b], pts[c]], paint, p)
      return this
    }
    let nn: V3[]
    if (opt.round) nn = g.v.map(([x, y, z]) => norm([x / rx, y / ry, z / rz]))
    else {
      nn = pts.map(() => [0, 0, 0] as V3)
      for (const [a, b, c] of g.f) {
        const [A, B, D] = [pts[a], pts[b], pts[c]]
        const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
        const w: V3 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]]
        const q: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
        for (const i of [a, b, c]) {
          nn[i][0] += q[0]
          nn[i][1] += q[1]
          nn[i][2] += q[2]
        }
      }
      nn = nn.map(norm)
    }
    for (const f of g.f) for (const i of f) this.vert(pts[i][0], pts[i][1], pts[i][2], nn[i][0], nn[i][1], nn[i][2], paint)
    return this
  }

  /** Smooth surface over shared points. */
  mesh(pts: V3[], faces: [number, number, number][], paint: Paint) {
    const nn = pts.map(() => [0, 0, 0] as V3)
    for (const [a, b, c] of faces) {
      const [A, B, D] = [pts[a], pts[b], pts[c]]
      const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
      const w: V3 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]]
      const q: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      for (const i of [a, b, c]) for (let k = 0; k < 3; k++) nn[i][k] += q[k]
    }
    const n = nn.map(norm)
    for (const f of faces) for (const i of f) this.vert(pts[i][0], pts[i][1], pts[i][2], n[i][0], n[i][1], n[i][2], paint)
    return this
  }

  /** Faceted stone wrapped round a cloud of points. */
  hull(pts: V3[], paint: Paint) {
    const h = new ConvexHull().setFromPoints(pts.map((p) => new THREE.Vector3(...p)))
    let mx = 0
    let my = 0
    let mz = 0
    for (const p of pts) {
      mx += p[0] / pts.length
      my += p[1] / pts.length
      mz += p[2] / pts.length
    }
    for (const f of h.faces) {
      const v: V3[] = []
      let e = f.edge
      do {
        const q = e.head().point
        v.push([q.x, q.y, q.z])
        e = e.next
      } while (e !== f.edge)
      this.face(v, paint, [mx, my, mz])
    }
    return this
  }

  /** A single two-sided leaf or blade with a given normal, so it is lit softly. */
  leaf(pts: V3[], n: V3, paint: Paint) {
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) this.vert(p[0], p[1], p[2], n[0], n[1], n[2], paint)
    return this
  }

  get tris() {
    return this.pos.length / 9
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1))
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 2))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

/** A run of thick tufts along a line. */
export function tufts(g: Geo, at: (t: number) => { p: V3; out: V3; down: V3 }, n: number, len: number, wide: number, c: THREE.Color, tip: THREE.Color, seed: number, lift = 0.5) {
  const rng = mulberry(seed)
  for (let i = 0; i < n; i++) {
    const { p, out, down } = at((i + rng() * 0.4) / n)
    const L = len * (0.75 + 0.45 * rng())
    const go = (a: number, b: number): V3 => [p[0] + out[0] * a + down[0] * b, p[1] + out[1] * a + down[1] * b, p[2] + out[2] * a + down[2] * b]
    const t = rng()
    g.strand([go(-0.01, 0), go(L * 0.34 * lift * 1.5, L * 0.22), go(L * 0.42 * lift, L)], wide * (0.85 + 0.3 * rng()), ramp(c, 0.3 + t * 0.3), mix(c, tip, 0.3 + t * 0.5), { flat: 0.42, n: 4, up: out, root: 0.8 })
  }
}


export function norm(v: V3): V3 {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const icos = new Map<number, { v: V3[]; f: [number, number, number][] }>()
/** Unit sphere of triangles, vertices shared. */
export function ico(detail: number) {
  const had = icos.get(detail)
  if (had) return had
  const t = (1 + Math.sqrt(5)) / 2
  const v: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm)
  let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  for (let i = 0; i < detail; i++) {
    const mid = new Map<string, number>()
    const half = (a: number, b: number) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`
      let m = mid.get(k)
      if (m === undefined) {
        m = v.length
        v.push(norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2]))
        mid.set(k, m)
      }
      return m
    }
    f = f.flatMap(([a, b, c]) => {
      const x = half(a, b)
      const y = half(b, c)
      const z = half(c, a)
      return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] as [number, number, number][]
    })
  }
  const out = { v, f }
  icos.set(detail, out)
  return out
}

/** Points on a curve through the given ones. */
export function curve(pts: V3[], n: number): V3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  return c.getPoints(n).map((p) => [p.x, p.y, p.z])
}
