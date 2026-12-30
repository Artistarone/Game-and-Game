// What the pointer is on.

import * as THREE from 'three'
import { NODES, PIECES, SPECIES, type PieceId } from '../sim/data.ts'
import { deckOf, HULLS } from '../sim/sea.ts'
import { mine } from '../sim/locks.ts'
import type { Player, Struct, Target, World } from '../sim/world.ts'
import { levelAt } from './level.ts'

/** Pieces that stand free and can face four ways. */
export const turns = (p: PieceId) => PIECES[p].layer === 'prop' || PIECES[p].layer === 'boat'

/** Where a line of sight meets the ground, a floor, or the water above it. */
export function groundHit(w: World, ray: THREE.Ray): THREE.Vector3 | null {
  const { origin: o, direction: d } = ray
  const level = w.tide()
  const at = (t: number) => o.y + d.y * t - Math.max(level, w.groundY(o.x + d.x * t, o.z + d.z * t))
  let t0 = Math.max(0, d.y < 0 ? (18 - o.y) / d.y : 0)
  if (d.y > -0.02) return null
  let last = at(t0)
  for (let t = t0 + 0.4; t < 260; t += 0.4) {
    const v = at(t)
    if (v <= 0) {
      let a = t - 0.4
      let b = t
      if (last <= 0) a = Math.max(0, a)
      for (let i = 0; i < 9; i++) {
        const m = (a + b) / 2
        if (at(m) > 0) a = m
        else b = m
      }
      return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b)
    }
    last = v
    t0 = t
  }
  return null
}

/** Closest approach of a sight line to an upright post: how far off, and how deep. */
function post(ray: THREE.Ray, x: number, z: number, y0: number, y1: number): [number, number] {
  const { origin: o, direction: d } = ray
  const ox = o.x - x
  const oz = o.z - z
  const a = d.x * d.x + d.z * d.z
  let t = a > 1e-6 ? -(ox * d.x + oz * d.z) / a : 0
  let y = o.y + d.y * t
  if (y > y1 || y < y0) {
    // Nearest to an end instead.
    y = y > y1 ? y1 : y0
    t = -(ox * d.x + (o.y - y) * d.y + oz * d.z)
  }
  return [Math.hypot(ox + d.x * t, o.y + d.y * t - y, oz + d.z * t), t]
}

export interface Found {
  target: Target
  x: number
  y: number
  z: number
}

/** Things one can do something with, as against things one walks past. */
const USEFUL: PieceId[] = ['chest', 'bed', 'tent', 'campfire', 'bench', 'furnace', 'plot', 'stall', 'sign', 'chair', 'easel']
/** Whether there is something to be done with it, or something on it to be looked at. */
export const calls = (s: Struct, me?: Player) => USEFUL.includes(s.piece) || (['banner', 'frame', 'mural'].includes(s.piece) && (!!s.art || (!s.own && !!me && mine(me, s))))
/** How wide and how tall they are under the pointer. */
const SIZES: Partial<Record<PieceId, [number, number]>> = { bed: [0.95, 0.7], tent: [1.2, 1.5], furnace: [0.75, 1.5], plot: [1.15, 0.45], stall: [1.25, 1.7], sign: [0.5, 1.35], chair: [0.42, 0.9], easel: [0.62, 1.75], banner: [0.52, 2.9] }
/** What hangs on a wall: half its width, its foot and its top. */
const FACES: Partial<Record<PieceId, [number, number, number]>> = { frame: [0.7, 0.72, 2.12], mural: [1, 0.2, 2.32] }
/** How far along the line of sight something is met that hangs on a wall and is seen from the front. */
function faced(ray: THREE.Ray, s: Struct): number | null {
  const { origin: o, direction: d } = ray
  const [nx, nz] = [Math.sin((s.r * Math.PI) / 2), Math.cos((s.r * Math.PI) / 2)]
  const away = d.x * nx + d.z * nz
  if (away > -0.02) return null
  const t = ((s.x - o.x) * nx + (s.z - o.z) * nz) / away
  const [wide, foot, top] = FACES[s.piece]!
  const y = o.y + d.y * t - s.y
  const along = (o.x + d.x * t - s.x) * nz - (o.z + d.z * t - s.z) * nx
  return t > 0 && y > foot && y < top && Math.abs(along) < wide ? t : null
}

/** `covered` tells what is out of sight under a roof, `cut` whether the wall something hangs on has given way. */
export function targetHit(w: World, ray: THREE.Ray, hit: THREE.Vector3, me?: Player, covered: (x: number, z: number) => boolean = () => false, cut: (s: Struct) => boolean = () => false): Found | null {
  let best: Found | null = null
  let score = 1.0001
  const see = (target: Target, x: number, z: number, y: number, r: number, tall: number, ease = 1) => {
    const [d, t] = post(ray, x, z, y + 0.1, y + tall)
    // Nearer to the middle and nearer to the eye wins.
    const s = d / r + t * 0.004
    if (d < r && s * ease < score) {
      score = s * ease
      best = { target, x, y, z }
    }
  }
  for (const n of w.nodesNear(hit.x, hit.z, 9)) {
    if (n.gone) continue
    const d = NODES[n.kind]
    see({ t: 'node', id: n.id }, n.x, n.z, d.afloat ? w.tide() : w.groundY(n.x, n.z), d.pick * Math.max(0.8, n.s), d.tall * n.s, d.solid > 0.5 ? 1 : 0.8)
  }
  for (const a of w.animals) if (!a.under && Math.hypot(a.x - hit.x, a.z - hit.z) < 8) see({ t: 'animal', id: a.id }, a.x, a.z, levelAt(w, a.x, a.z), SPECIES[a.sp].radius + 0.5, SPECIES[a.sp].tall, 0.6)
  for (const p of w.players) if (p !== me && !p.dead && Math.hypot(p.x - hit.x, p.z - hit.z) < 8 && !p.auras.some((a) => a.k === 'hidden') && !covered(p.x, p.z)) see({ t: 'person', id: p.id }, p.x, p.z, p.y, 0.75, 1.8, 0.6)
  for (const s of w.propsNear(hit.x, hit.z, 4)) {
    if (!calls(s, me) || covered(s.x, s.z)) continue
    const [r, tall] = SIZES[s.piece] ?? [0.75, 0.7]
    see({ t: 'struct', id: s.id }, s.x, s.z, s.y, r, tall, s.piece === 'plot' || s.piece === 'chair' ? 1 : 0.8)
  }
  // Whatever hangs on a wall is seen before what stands behind that wall.
  let close = Infinity
  for (const s of w.hangs.values()) {
    if (Math.hypot(s.x - hit.x, s.z - hit.z) > 7 || !calls(s, me) || score < 0.6) continue
    const t = faced(ray, s)
    if (t === null || t > close || covered(s.x, s.z) || cut(s)) continue
    close = t
    score = 0.7
    best = { target: { t: 'struct', id: s.id }, x: s.x, y: s.y + 1.4, z: s.z }
  }
  // A boat is found by where the line of sight goes through it. The one under one's own feet is left alone.
  const { origin: o, direction: d } = ray
  for (const b of w.boats.values()) {
    if (b.id === me?.aboard || (b.kind === 'whale' && w.whale.sore > w.days)) continue
    const h = HULLS[b.kind]
    const deck = Math.max(0, deckOf(w, b))
    for (const up of [deck + 0.6, deck, deck * 0.4]) {
      const t = (w.tide() + up - o.y) / d.y
      const [dx, dz] = [o.x + d.x * t - b.x, o.z + d.z * t - b.z]
      const right = dx * Math.cos(b.dir) - dz * Math.sin(b.dir)
      const ahead = dx * Math.sin(b.dir) + dz * Math.cos(b.dir)
      if (Math.abs(right) > h.wide + 0.2 || Math.abs(ahead) > h.len + 0.3 || score < 0.9) continue
      score = 0.9
      best = { target: { t: 'boat', id: b.id }, x: b.x, y: w.tide() + deck + (b.kind === 'whale' ? 1.2 : 0), z: b.z }
      break
    }
  }
  for (const p of w.piles.values()) if (Math.hypot(p.x - hit.x, p.z - hit.z) < 6) see({ t: 'pile', id: p.id }, p.x, p.z, levelAt(w, p.x, p.z), 0.75, 0.7, 0.6)
  const k = w.keeper
  if (Math.hypot(k.x - hit.x, k.z - hit.z) < 12) see({ t: 'keeper', id: 0 }, k.x, k.z, w.groundY(k.x, k.z), 1.7, 2.2)
  return best
}

/** Where a piece being placed would go. */
export function buildHit(w: World, ray: THREE.Ray, piece: PieceId, hit: THREE.Vector3 | null, me: { x: number; z: number }, cut: (s: Struct) => boolean = () => false): THREE.Vector3 | null {
  const { origin: o, direction: d } = ray
  const layer = PIECES[piece].layer
  const plane = (y: number) => {
    const t = (y - o.y) / d.y
    return t > 0 ? new THREE.Vector3(o.x + d.x * t, y, o.z + d.z * t) : null
  }
  if (layer === 'boat') return plane(w.tide())
  if (layer === 'hang') {
    // On the wall under the pointer, on the side one sees.
    let near = Infinity
    let at: THREE.Vector3 | null = null
    for (const s of w.edges.values()) {
      if (s.piece !== 'wall' || Math.hypot(s.x - me.x, s.z - me.z) > 19 || cut(s)) continue
      const along = s.r === 0
      const t = along ? (s.z - o.z) / d.z : (s.x - o.x) / d.x
      const y = o.y + d.y * t
      const u = along ? o.x + d.x * t - s.x : o.z + d.z * t - s.z
      if (t < 0 || t > near || Math.abs(u) > 1 || y < s.y || y > s.y + 2.5) continue
      near = t
      const v = Math.max(-0.7, Math.min(0.7, u))
      at = along ? new THREE.Vector3(s.x + v, s.y, s.z - Math.sign(d.z) * 0.2) : new THREE.Vector3(s.x - Math.sign(d.x) * 0.2, s.y, s.z + v)
    }
    return at ?? hit
  }
  if (layer !== 'floor' || !hit) {
    // Floors in reach, highest first, so that the one on top wins.
    const ys = new Set<number>()
    for (const f of w.floors.values()) if (Math.hypot(f.x - me.x, f.z - me.z) < 24) ys.add(f.y)
    for (const y of [...ys].sort((a, b) => b - a)) {
      const p = plane(layer === 'roof' ? y + 2.5 : y)
      if (!p) continue
      const at = w.floorAt(p.x, p.z)
      if (at && at.y === y) return p
      // Just outside an edge still means that edge.
      if (layer === 'edge') for (const [a, b] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) if (w.floorAt(p.x + a, p.z + b)?.y === y) return p
    }
  }
  return hit
}

/** The built piece under the pointer. */
export function structHit(w: World, ray: THREE.Ray, me: { x: number; z: number }, skipRoofs: boolean, cut: (s: Struct) => boolean = () => false): Struct | null {
  const { origin: o, direction: d } = ray
  let best: Struct | null = null
  let near = Infinity
  const take = (s: Struct, t: number) => {
    if (t > 0 && t < near) {
      near = t
      best = s
    }
  }
  for (const s of w.structs.values()) {
    if (Math.hypot(s.x - me.x, s.z - me.z) > 19) continue
    const layer = PIECES[s.piece].layer
    if (layer === 'floor' || layer === 'roof') {
      if (layer === 'roof' && skipRoofs) continue
      const y = layer === 'roof' ? s.y + 0.45 : s.y
      const t = (y - o.y) / d.y
      const x = o.x + d.x * t
      const z = o.z + d.z * t
      if (Math.abs(x - s.x) < 1 && Math.abs(z - s.z) < 1) take(s, t + (layer === 'floor' ? 0.05 : 0))
    } else if (layer === 'edge') {
      const along = s.r === 0
      const t = along ? (s.z - o.z) / d.z : (s.x - o.x) / d.x
      const y = o.y + d.y * t
      const u = along ? o.x + d.x * t - s.x : o.z + d.z * t - s.z
      if (Math.abs(u) < 1 && y > s.y && y < s.y + (s.piece === 'fence' ? 1.1 : skipRoofs ? 1.4 : 2.5)) take(s, t)
    } else if (layer === 'hang') {
      const t = cut(s) ? null : faced(ray, s)
      if (t !== null) take(s, t - 0.02)
    } else {
      const [far, t] = post(ray, s.x, s.z, s.y + 0.05, s.y + (s.piece === 'moonlamp' ? 1.85 : s.piece === 'lamp' ? 1.5 : 0.7))
      if (far < 0.6) take(s, t - 0.6)
    }
  }
  return best
}
