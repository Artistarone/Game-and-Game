// Drawings as they look in the world: clean edges from close by, brushwork on cloth and plaster, and lit by the same
// sun as everything else.

import * as THREE from 'three'
import { read, type Shown } from '../sim/ink.ts'
import type { World } from '../sim/world.ts'
import { grainTexture, stylize, U } from './style.ts'

/** Which colour lies nearest to every dot one can see through, or a dark seam would show from afar. */
function spread(s: Shown): Uint8Array {
  const { w, h, px } = s
  const near = Uint8Array.from(px)
  const line = new Int32Array(w * h)
  let n = 0
  for (let i = 0; i < near.length; i++) if (near[i]) line[n++] = i
  if (n === near.length) return near
  for (let k = 0; k < n; k++) {
    const i = line[k]
    const x = i % w
    const give = (j: number) => {
      if (near[j]) return
      near[j] = near[i]
      line[n++] = j
    }
    if (x > 0) give(i - 1)
    if (x < w - 1) give(i + 1)
    if (i >= w) give(i - w)
    if (i < w * (h - 1)) give(i + w)
  }
  return near
}
/** Dots along an edge that are looked at in one direction, at most. */
const REACH = 40
/**
 * Straightens the steps along every edge that runs in one direction: where one colour ends a dot higher or lower than beside
 * it, the edge is taken to lean from one step to the next. `lay` hears which half of which dot gives way to which other
 * colour, and how much of it.
 */
function straighten(px: Uint8Array, n: number, m: number, along: number, across: number, rare: Uint32Array, lay: (i: number, j: number, u: number, v: number, c: number, part: number) => void) {
  const get = (i: number, j: number) => (i < 0 || j < 0 || i >= n || j >= m ? -1 : px[i * along + j * across])
  /** Which way the edge goes on beyond one of its ends, one dot up or one dot down, and for how long it stays there. */
  const turn = (i: number, j: number, a: number, b: number, way: number): [step: number, long: number] => {
    let up = get(i, j - 1) === b
    let down = get(i, j) === a
    if (up && down) {
      // Two dots that only touch at their corners belong together if there are few of them.
      if (rare[b] < rare[a]) down = false
      else up = false
    }
    // Further than one dot means that it is a corner and meant to be one.
    if (!up && !down) return [0, 0]
    const c = up ? b : a
    const k = up ? j - 1 : j
    const next = up ? j - 2 : j + 1
    if (get(i, next) === c) return [0, 0]
    let long = 1
    while (long < REACH && get(i + way * long, k) === c && get(i + way * long, next) === (up ? a : b)) long++
    return [up ? -1 : 1, long]
  }
  for (let j = 1; j < m; j++) {
    const row = j * across
    for (let i = 0; i < n;) {
      const a = px[i * along + row - across]
      const b = px[i * along + row]
      if (a === b) {
        i++
        continue
      }
      let end = i + 1
      while (end < n && px[end * along + row - across] === a && px[end * along + row] === b) end++
      const l = end - i
      const [p, near] = turn(i - 1, j, a, b, -1)
      const [q, far] = turn(end, j, a, b, 1)
      if (p || q) {
        const even = p * q < 0 && l <= Math.max(near, far) * 3 + 2
        const half = p && q ? l / 2 : l
        const [r0, r1] = [Math.min(half, near / 2 + 1), Math.min(half, far / 2 + 1)]
        for (let k = 0; k < l * 2; k++) {
          const t = k / 2 + 0.25
          const d = even ? p * 0.5 + ((q - p) * 0.5 * t) / l : p * 0.5 * Math.max(0, 1 - t / r0) + q * 0.5 * Math.max(0, 1 - (l - t) / r1)
          if (d > 0) lay(i + (k >> 1), j, k & 1, 0, a, d * 2)
          else if (d < 0) lay(i + (k >> 1), j - 1, k & 1, 1, b, -d * 2)
        }
      }
      i = end
    }
  }
}
/** Four dots for each one that was drawn, with the steps along the edges made straight. */
export function enlarge(s: Shown): { w: number; h: number; data: Uint8ClampedArray<ArrayBuffer> } {
  const { w, h, px, pal } = s
  const near = spread(s)
  const W = w * 2
  const data = new Uint8ClampedArray(W * h * 2 * 4)
  const rare = new Uint32Array(pal.length + 1)
  for (const c of px) rare[c]++
  /** What else is on each of the small dots, and how much of it. */
  const other = new Uint8Array(W * h * 2)
  const part = new Float32Array(W * h * 2)
  const lay = (o: number, c: number, k: number) => {
    if (k <= part[o]) return
    part[o] = k
    other[o] = c
  }
  straighten(px, w, h, 1, w, rare, (x, y, u, v, c, k) => lay((y * 2 + v) * W + x * 2 + u, c, k))
  straighten(px, h, w, w, 1, rare, (y, x, v, u, c, k) => lay((y * 2 + v) * W + x * 2 + u, c, k))
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < W; x++) {
    const i = (y >> 1) * w + (x >> 1)
    const o = y * W + x
    const c = px[i]
    const k = part[o]
    const d = k ? other[o] : c
    // A colour next to nothing keeps its own colour and only thins out.
    const p = pal[(c || d || near[i]) - 1] ?? 0
    const q = pal[(d || c || near[i]) - 1] ?? 0
    for (let e = 0; e < 3; e++) {
      const z = 16 - e * 8
      data[o * 4 + e] = ((q >> z) & 255) * k + ((p >> z) & 255) * (1 - k)
    }
    data[o * 4 + 3] = 255 * ((d ? k : 0) + (c ? 1 - k : 0))
  }
  return { w: W, h: h * 2, data }
}
/** As it was drawn, dot for dot. */
function plain(s: Shown) {
  const near = spread(s)
  const data = new Uint8ClampedArray(s.w * s.h * 4)
  for (let i = 0; i < s.px.length; i++) {
    const c = s.pal[near[i] - 1] ?? 0
    data.set([c >> 16, (c >> 8) & 255, c & 255, s.px[i] ? 255 : 0], i * 4)
  }
  return { w: s.w, h: s.h, data }
}
/** On a sheet of its own, for windows and for cloth that is painted together with it. */
export function onPaper(s: Shown, fine = true): HTMLCanvasElement {
  const { w, h, data } = fine ? enlarge(s) : plain(s)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0)
  return c
}

interface Sheet {
  map: THREE.DataTexture
  w: number
  h: number
  /** How many things show it now, and when that was last so. */
  held: number
  at: number
}
/** Asks for one piece of a drawing, and gets of how many it is and its letters. */
type Send = (id: string, part: number, then: (r: unknown) => void) => void
/** How many drawings are kept ready while nobody looks at them. */
const SPARE = 40

/** Knows every drawing of the world one is in, and gets ready what is to be seen. */
class Gallery {
  w: World | null = null
  /** Who looks. */
  me = 'me'
  /** Letters of the drawings one has oneself. They need not be sent for. */
  own: (id: string) => string | undefined = () => undefined
  /** Only what one has drawn oneself is shown. */
  private shy = false
  /** What one does not want to see. */
  private veiled: string[] = []
  /** Twice as fine. */
  fine = true
  /** Set in somebody else's world, where drawings have to be sent for. */
  send: Send | null = null
  /** Counts up whenever there is more or less to be seen than before. */
  rev = 0
  private readonly drawn = new Map<string, Shown | null>()
  private readonly sheets = new Map<string, Sheet>()
  private readonly papers = new Map<string, HTMLCanvasElement>()
  /** What is to be seen but is not ready, and how far away it is. */
  private readonly due = new Map<string, number>()
  private got: { id: string; parts: string[]; t: number } | null = null
  /** What could not be had, and when to ask again. */
  private readonly sore = new Map<string, number>()

  /** A drawing that may be shown to whoever looks. */
  open(id: string | undefined | null): id is string {
    if (!id) return false
    const q = this.w?.pictures.get(id)
    return !!q && (q.by === this.me || (!this.shy && !this.veiled.includes(id)))
  }
  private data(id: string): string {
    return this.w?.pictures.get(id)?.data || this.own(id) || ''
  }
  /** The drawing itself, if it is here. */
  shown(id: string, far = 9): Shown | null {
    const had = this.drawn.get(id)
    if (had !== undefined) return had
    const data = this.data(id)
    if (!data) {
      this.want(id, far)
      return null
    }
    const s = read(data)
    this.drawn.set(id, s)
    return s
  }
  private want(id: string, far: number) {
    this.due.set(id, Math.min(far, this.due.get(id) ?? Infinity))
  }
  /** Ready to be put on something. Otherwise it is made ready as soon as there is time. */
  sheet(id: string, far = 9): Sheet | null {
    const q = this.sheets.get(id)
    if (!q) this.want(id, far)
    return q ?? null
  }
  paper(id: string): HTMLCanvasElement | null {
    const had = this.papers.get(id)
    if (had) return had
    const s = this.shown(id, 0)
    if (!s) return null
    const c = onPaper(s)
    this.papers.set(id, c)
    if (this.papers.size > 60) this.papers.delete(this.papers.keys().next().value!)
    return c
  }
  /** Shows more or less of what others have drawn. */
  veil(shy: boolean, veiled: string[]) {
    if (this.shy !== shy || this.veiled.join() !== veiled.join()) this.rev++
    this.shy = shy
    this.veiled = [...veiled]
  }

  /** A little work in every frame, what is nearest first. */
  tick() {
    const now = U.uTime.value
    if (this.got && now - this.got.t > 9) this.lose(this.got.id)
    if (!this.due.size) return
    let next = ''
    let miss = ''
    for (const [id, far] of this.due) {
      if (!this.w?.pictures.has(id)) this.due.delete(id)
      else if (this.data(id)) {
        if (!next || far < this.due.get(next)!) next = id
      } else if (now > (this.sore.get(id) ?? 0) && (!miss || far < this.due.get(miss)!)) miss = id
    }
    if (next) {
      this.due.delete(next)
      const s = this.shown(next)
      if (s && !this.sheets.has(next)) {
        this.make(next, s, now)
        this.rev++
      }
    }
    if (miss && !this.got && this.send) {
      this.got = { id: miss, parts: [], t: now }
      this.fetch(miss, 0)
    }
  }
  private make(id: string, s: Shown, now: number) {
    const { w, h, data } = this.fine ? enlarge(s) : plain(s)
    const map = new THREE.DataTexture(data, w, h)
    map.colorSpace = THREE.SRGBColorSpace
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 8
    map.needsUpdate = true
    this.sheets.set(id, { map, w: s.w, h: s.h, held: 0, at: now })
    const idle = [...this.sheets].filter(([k, q]) => !q.held && k !== id)
    if (idle.length <= SPARE) return
    const [old, q] = idle.reduce((a, b) => (b[1].at < a[1].at ? b : a))
    q.map.dispose()
    this.sheets.delete(old)
  }
  private lose(id: string) {
    this.got = null
    this.sore.set(id, U.uTime.value + 20)
  }
  private fetch(id: string, i: number) {
    this.send!(id, i, (r) => {
      const g = this.got
      if (g?.id !== id || g.parts.length !== i) return
      if (!Array.isArray(r) || typeof r[0] !== 'number' || typeof r[1] !== 'string') return this.lose(id)
      g.parts.push(r[1])
      g.t = U.uTime.value
      if (i + 1 < r[0]) return this.fetch(id, i + 1)
      this.got = null
      const q = this.w?.pictures.get(id)
      if (q) q.data = g.parts.join('')
      this.drawn.delete(id)
      // What is not a drawing after all is not asked for again so soon.
      if (!this.shown(id)) this.sore.set(id, U.uTime.value + 60)
    })
  }
}
export const gallery = new Gallery()

// ------------------------------------------------------------------ on cloth and walls

/** A piece of a surface: its points, and which part of the drawing lies there. */
export interface Patch {
  pos: number[]
  nor: number[]
  uv: number[]
  sway: number[]
  idx: number[]
}
/** Upright and flat, facing ahead. `u` and `v` say which part of the drawing it shows, from the upper left. */
export function flat(x0: number, x1: number, y0: number, y1: number, z: number, [u0, u1, v0, v1] = [0, 1, 0, 1]): Patch {
  return { pos: [x0, y1, z, x0, y0, z, x1, y0, z, x1, y1, z], nor: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uv: [u0, v0, u0, v1, u1, v1, u1, v0], sway: [0, 0, 0, 0], idx: [0, 1, 2, 0, 2, 3] }
}
/** The same after something has been moved. */
export function moved(p: Patch, m: THREE.Matrix4): Patch {
  const pos = [...p.pos]
  const nor = [...p.nor]
  const nm = new THREE.Matrix3().getNormalMatrix(m)
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.length; i += 3) {
    v.fromArray(pos, i).applyMatrix4(m).toArray(pos, i)
    v.fromArray(nor, i).applyMatrix3(nm).normalize().toArray(nor, i)
  }
  return { ...p, pos, nor }
}

export interface Shine {
  glow?: number
  /** How far it gives way together with its wall. */
  fade?: number
  /** How much of it has been painted so far. */
  done?: number
  /** On a wall, which opens where it hides somebody. */
  wall?: boolean
}
const BRUSH = {
  key: 'print',
  uniforms: { uGrain: { value: null as THREE.Texture | null } },
  edit: (s: { vertexShader: string; fragmentShader: string }) => {
    s.vertexShader = s.vertexShader.replace('varying vec3 vWorld;', 'varying vec3 vWorld;\nattribute float aDone;\nvarying float vDone;').replace('vFx = aFx;', 'vFx = aFx;\nvDone = aDone;')
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWorld;', 'varying vec3 vWorld;\nvarying float vDone;\nuniform sampler2D uGrain;').replace('#include <map_fragment>', `#include <map_fragment>
      // Paint is never quite even.
      diffuseColor.rgb *= 0.9 + 0.2 * texture2D( uGrain, vMapUv * 0.8 ).r;
      if ( vDone < 0.999 ) {
        // Row after row, one way and back.
        float row = vMapUv.y * 6.0;
        float way = mod( floor( row ), 2.0 ) < 0.5 ? vMapUv.x : 1.0 - vMapUv.x;
        float rough = texture2D( uGrain, vMapUv * vec2( 0.35, 1.7 ) ).r - 0.5;
        float when = ( floor( row ) + clamp( way + rough * 0.22 - abs( fract( row ) - 0.5 ) * 0.12, 0.0, 1.0 ) ) / 6.0;
        diffuseColor.a *= step( when, vDone );
      }`)
  },
}
interface Print {
  sheet: Sheet
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  pos: number[]
  nor: number[]
  uv: number[]
  fx: number[]
  sway: number[]
  done: number[]
  idx: number[]
  sum: number
  idle: number
}
/** Everything that shows a drawing, all of the same drawing in one piece. */
export class Prints {
  readonly group = new THREE.Group()
  private readonly all = new Map<string, Print>()

  constructor() {
    // So that both kinds of paint are mixed before the first picture is seen.
    const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    map.colorSpace = THREE.SRGBColorSpace
    map.needsUpdate = true
    for (const wall of [true, false]) {
      const m = new THREE.Mesh(this.blank([0, -99, 0, 0, -99, 0, 0, -99, 0]), this.paint(map, wall))
      m.frustumCulled = false
      this.group.add(m)
    }
  }
  private paint(map: THREE.Texture, wall: boolean) {
    BRUSH.uniforms.uGrain.value ??= grainTexture()
    return stylize(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }), { fx: true, sway: true, hole: wall, rim: 0.08, ...BRUSH })
  }
  private blank(pos: number[]) {
    const g = new THREE.BufferGeometry()
    const n = pos.length / 3
    const set = (k: string, list: number[], size: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(list, size))
    set('position', pos, 3)
    set('normal', Array(n * 3).fill(0), 3)
    set('uv', Array(n * 2).fill(0), 2)
    set('aFx', Array(n * 3).fill(0), 3)
    set('aSway', Array(n).fill(0), 1)
    set('aDone', Array(n).fill(1), 1)
    return g
  }

  begin() {
    for (const p of this.all.values()) for (const k of ['pos', 'nor', 'uv', 'fx', 'sway', 'done', 'idx'] as const) p[k].length = 0
  }
  /** Shows a drawing on a patch that has been put somewhere. Returns false as long as it is not ready. */
  add(id: string, patch: Patch, m: THREE.Matrix4, far: number, o: Shine = {}): boolean {
    const sheet = gallery.sheet(id, far)
    if (!sheet) return false
    const key = id + (o.wall ? '|' : '')
    let p = this.all.get(key)
    if (!p) {
      const mesh = new THREE.Mesh(this.blank([]), this.paint(sheet.map, !!o.wall))
      mesh.receiveShadow = true
      mesh.renderOrder = -4
      this.group.add(mesh)
      sheet.held++
      this.all.set(key, (p = { sheet, mesh, pos: [], nor: [], uv: [], fx: [], sway: [], done: [], idx: [], sum: 0, idle: 0 }))
    }
    const q = moved(patch, m)
    const from = p.pos.length / 3
    p.pos.push(...q.pos)
    p.nor.push(...q.nor)
    p.uv.push(...q.uv)
    p.sway.push(...q.sway)
    for (const i of q.idx) p.idx.push(from + i)
    for (let i = 0; i < q.sway.length; i++) {
      p.fx.push(-9, o.glow ?? 0, o.fade ?? 0)
      p.done.push(o.done ?? 1)
    }
    return true
  }
  end() {
    for (const [key, p] of this.all) {
      p.mesh.visible = p.idx.length > 0
      if (!p.idx.length) {
        // Nobody has seen it for a while: its place may be taken.
        if (++p.idle < 40) continue
        p.sheet.held--
        p.sheet.at = U.uTime.value
        p.mesh.geometry.dispose()
        p.mesh.material.dispose()
        this.group.remove(p.mesh)
        this.all.delete(key)
        continue
      }
      p.idle = 0
      let sum = p.idx.length
      for (const list of [p.pos, p.fx, p.done, p.uv]) for (let i = 0; i < list.length; i++) sum = (sum * 1.000003 + list[i] * (1 + (i % 89))) % 1e9
      if (sum === p.sum) continue
      p.sum = sum
      const g = p.mesh.geometry
      const n = p.pos.length / 3
      if (g.getAttribute('position').count !== n) {
        g.dispose()
        p.mesh.geometry = this.blank(Array(n * 3).fill(0))
      }
      const to = p.mesh.geometry
      for (const [k, list] of [['position', p.pos], ['normal', p.nor], ['uv', p.uv], ['aFx', p.fx], ['aSway', p.sway], ['aDone', p.done]] as const) {
        const a = to.getAttribute(k) as THREE.BufferAttribute
        ;(a.array as Float32Array).set(list)
        a.needsUpdate = true
      }
      to.setIndex([...p.idx])
      to.computeBoundingSphere()
    }
  }
}
