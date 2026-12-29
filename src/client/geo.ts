// A small modelling kit. Every shape in the game is built here in code:
// chunky, bevelled, flat colours with painted-in shading.

import * as THREE from 'three'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'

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
    _v.set(x, y, z).applyMatrix4(this.at)
    _nm.getNormalMatrix(this.at)
    _n.set(nx, ny, nz).applyMatrix3(_nm).normalize()
    this.pos.push(_v.x, _v.y, _v.z)
    this.nor.push(_n.x, _n.y, _n.z)
    this.col.push(c.r, c.g, c.b)
  }

  /** A flat face, turned to look away from `mid`. */
  face(pts: V3[], paint: Paint, mid: V3 = [0, 0, 0]) {
    const [a, b, c] = pts
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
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
  loft(rings: Ring[], seg: number, paint: THREE.Color, opt: { along?: boolean; flat?: boolean; close?: boolean; twist?: number } = {}) {
    const n = rings.length
    const P: THREE.Vector3[][] = []
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3(1, 0, 0)
    const fwd = new THREE.Vector3(0, 0, 1)
    const cen = rings.map((r) => new THREE.Vector3(...r.p))
    for (let i = 0; i < n; i++) {
      const [rx, rz] = typeof rings[i].r === 'number' ? [rings[i].r as number, rings[i].r as number] : (rings[i].r as [number, number])
      let a = side
      let b = fwd
      if (opt.along) {
        const t = cen[Math.min(n - 1, i + 1)].clone().sub(cen[Math.max(0, i - 1)]).normalize()
        a = Math.abs(t.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(up, t).normalize()
        b = new THREE.Vector3().crossVectors(t, a).normalize()
        a = new THREE.Vector3().crossVectors(b, t).normalize()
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
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

function norm(v: V3): V3 {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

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
