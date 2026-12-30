// Boats, and everything that happens out on the water.

import { NODES, SPECIES, item, type ItemId, type Make, type Stack } from './data.ts'
import { reachOf } from './arts.ts'
import { head, makeAnimal, set } from './animals.ts'
import { begin, bound, far, girth, hostile, isPerson, mark, maxHp, zone, type Body, type Ref } from './fight.ts'
import { fellPerson } from './folk.ts'
import { HALF } from './land.ts'
import { makeNode, type Node } from './populate.ts'
import { clamp, pick, range, segDist, turn } from './rng.ts'
import { guardians, TREASURES } from './abroad.ts'
import { shy, SINK, startle, tickWhale } from './whale.ts'
import { BAG_SLOTS, josa, type Animal, type Bag, type Player, type Target, type World } from './world.ts'

export type BoatKind = 'raft' | 'sail' | 'whale'
export interface Boat {
  id: number
  kind: BoatKind
  /** The wood it is made of. */
  mat: ItemId
  x: number
  z: number
  dir: number
  /** Metres per second. */
  v: number
  hp: number
  /** Whose it is: somebody who plays, or a band. */
  own: string
  /** Who is where. The first place is at the helm. */
  crew: (Ref | null)[]
  hold: Bag
  paid: { id: ItemId; n: number }[]
  /** Seconds of a full sail left, and seconds until the next knock can hurt. */
  rush: number
  knock: number
  /** How far the sail is up, 0 to 1. */
  set: number
  born: number
  dye?: number
  /** The drawing on its sail. */
  art?: string
  /** Where it last made headway, and for how long it has not since. */
  stuck?: { x: number; z: number; t: number }
}
export interface Hull {
  name: string
  /** Half its length and half its width. */
  len: number
  wide: number
  /** Height of the deck above the water. */
  deck: number
  speed: number
  turn: number
  gain: number
  hp: number
  /** Points along the keel that must stay afloat. */
  keel: number[]
  /** Places on deck: to the right, and forward. */
  seats: [number, number][]
}
export const HULLS: Record<BoatKind, Hull> = {
  raft: { name: '뗏목', len: 1.75, wide: 1.25, deck: 0.3, speed: 4.1, turn: 1.5, gain: 2.2, hp: 90, keel: [-0.9, 0.9], seats: [[0, -1.1], [-0.65, 0.45], [0.65, 0.6]] },
  sail: { name: '돛배', len: 4.6, wide: 1.5, deck: 0.95, speed: 8.4, turn: 0.95, gain: 1.9, hp: 420, keel: [-3.4, -1.2, 1.2, 3.4], seats: [[0, -3.5], [-0.85, -1.7], [0.85, -1.7], [-0.9, 1.3], [0.9, 1.3], [0, 2.7], [0, -2.3]] },
  // It carries whoever it trusts, and nobody builds one.
  whale: { name: '섬고래', len: 11, wide: 3, deck: 2.05, speed: 6.6, turn: 0.52, gain: 1.1, hp: 9999, keel: [-9, -6, -3, 0, 3, 6, 9], seats: [[0, 4.9], [-1.25, 3.7], [1.25, 3.7], [-1.5, 2.1], [1.5, 2.1], [0, 0.9], [0, 3.1]] },
}
/** How high its deck lies above the water just now. */
export const deckOf = (w: World, b: Boat) => HULLS[b.kind].deck - (b.kind === 'whale' ? (1 - w.whale.up) * SINK : 0)
/** How far one can step or climb from it. */
const stride = (b: Boat) => (b.kind === 'raft' ? 4.4 : b.kind === 'sail' ? 5.6 : 7)
/** From the deck to the world. */
export const onBoat = (b: Boat, right: number, ahead: number): [number, number] => [b.x + Math.cos(b.dir) * right + Math.sin(b.dir) * ahead, b.z - Math.sin(b.dir) * right + Math.cos(b.dir) * ahead]
/** The point of a hull closest to somebody. */
export function nearSide(b: Boat, x: number, z: number): [number, number] {
  const h = HULLS[b.kind]
  const [dx, dz] = [x - b.x, z - b.z]
  const right = dx * Math.cos(b.dir) - dz * Math.sin(b.dir)
  const ahead = dx * Math.sin(b.dir) + dz * Math.cos(b.dir)
  return onBoat(b, clamp(right, -h.wide * 0.8, h.wide * 0.8), clamp(ahead, -h.len, h.len))
}
const gapTo = (b: Boat, x: number, z: number) => {
  const [a, c] = nearSide(b, x, z)
  return Math.hypot(a - x, c - z)
}
export const boatOf = (w: World, p: { aboard?: number | null }): Boat | undefined => (p.aboard === null || p.aboard === undefined ? undefined : w.boats.get(p.aboard))
/** Whoever has the helm. */
export function helm(w: World, b: Boat): Player | null {
  const r = b.crew[0]
  const p = typeof r === 'string' ? w.body(r) : undefined
  return p && isPerson(p) && p.aboard === b.id ? p : null
}

/** Whether a hull lies free here. */
export function floats(w: World, kind: BoatKind, x: number, z: number, dir: number, self?: number): boolean {
  const h = HULLS[kind]
  const [s, c] = [Math.sin(dir), Math.cos(dir)]
  for (const k of h.keel) {
    const [px, pz] = [x + s * k, z + c * k]
    if (!w.terrain.deep(px, pz) || w.blocked(px, pz) || w.floorAt(px, pz)) return false
    for (const e of [-0.8, 0.8]) {
      const [qx, qz] = [px + c * h.wide * e, pz - s * h.wide * e]
      if (w.terrain.h(qx, qz) > -0.4 || w.floorAt(qx, qz)) return false
    }
  }
  for (const b of w.boats.values()) if (b.id !== self) {
    const o = HULLS[b.kind]
    if (Math.hypot(b.x - x, b.z - z) > o.len + h.len) continue
    const [ax, az] = [b.x - Math.sin(b.dir) * (o.len - o.wide), b.z - Math.cos(b.dir) * (o.len - o.wide)]
    const [bx, bz] = [b.x + Math.sin(b.dir) * (o.len - o.wide), b.z + Math.cos(b.dir) * (o.len - o.wide)]
    for (const k of h.keel) if (segDist(x + s * k, z + c * k, ax, az, bx, bz)[0] < (o.wide + h.wide) * 0.92) return false
  }
  return true
}
/** Why a boat cannot be put in the water here. */
export function boatFits(w: World, kind: BoatKind, x: number, z: number, r: number): string | null {
  if (!w.terrain.deep(x, z)) return '더 깊은 물에 띄웁니다'
  return floats(w, kind, x, z, r * (Math.PI / 2)) ? null : '배가 뜰 자리가 모자랍니다'
}
export function launch(w: World, kind: BoatKind, x: number, z: number, r: number, mat: ItemId, own: string, paid: { id: ItemId; n: number }[] = []): Boat {
  const h = HULLS[kind]
  const b: Boat = { id: w.nextId++, kind, mat, x, z, dir: r * (Math.PI / 2), v: 0, hp: h.hp, own, crew: h.seats.map(() => null), hold: Array(kind === 'sail' ? BAG_SLOTS : 8).fill(null), paid, rush: 0, knock: 0, set: 0, born: w.now }
  w.boats.set(b.id, b)
  w.emit({ t: 'launch', id: b.id, x, z })
  return b
}
/** Takes a boat out of the water. All that went into it comes back. */
export function haulOut(w: World, p: Player, b: Boat): string | null {
  if (b.own !== p.id) return '남의 배입니다'
  if (b.hold.some(Boolean)) return '짐칸이 비어 있지 않습니다'
  if (b.crew.some((r) => r !== null && r !== p.id)) return '아직 타고 있는 이가 있습니다'
  if (p.aboard === b.id && !leaveBoat(w, p)) return '뭍 가까이에서 거둘 수 있습니다'
  w.boats.delete(b.id)
  for (const s of b.paid) w.give(p, { ...s }, true)
  w.emit({ t: 'sunk', id: b.id, x: b.x, z: b.z, calm: true })
  return null
}
/** Mends a hull with whatever wood is at hand. */
export function mend(w: World, p: Player, b: Boat): string | null {
  const most = HULLS[b.kind].hp
  if (b.hp >= most) return '고칠 데가 없습니다'
  const wood = p.bag.find((s) => s && !s.make && item(s.id).tags?.includes('wood') && w.count(p, s.id) >= 3)
  if (!wood) return '나무 셋이 있어야 합니다'
  w.take(p, wood.id, 3)
  b.hp = Math.min(most, b.hp + most * 0.22)
  w.gain(p, 'build', 1)
  p.act = { k: 'toil', what: 'forge', t: 0, len: 1.2 }
  return null
}

// ------------------------------------------------------------------- on and off

function takeSeat(w: World, q: Body, b: Boat, at: number) {
  b.crew[at] = q.id
  q.aboard = b.id
  if (isPerson(q)) Object.assign(q, { path: null, course: null, swim: false, kx: 0, kz: 0 })
  else Object.assign(q, { st: 'idle', t: 2, foe: null, speed: 0, kx: 0, kz: 0 })
  place(w, b)
}
/** Climbs aboard, with everyone who walks along. */
export function board(w: World, p: Player, b: Boat): string | null {
  if (b.kind === 'whale') {
    const why = shy(w, p)
    if (why) return why
  }
  if (b.crew.some((r) => {
    const q = r === null ? undefined : w.body(r)
    return q && (hostile(w, p, q) || hostile(w, q, p))
  })) return '아직 배를 지키는 이가 있습니다'
  const free = helm(w, b) && !helm(w, b)!.mind ? b.crew.indexOf(null, 1) : 0
  if (free < 0) return '더 탈 자리가 없습니다'
  // Whoever lies at the helm of an empty boat makes room.
  if (b.crew[free] !== null) {
    const to = b.crew.indexOf(null, 1)
    if (to < 0) return '더 탈 자리가 없습니다'
    b.crew[to] = b.crew[free]
  }
  if (b.own !== p.id && !p.mind && b.kind !== 'whale') {
    const owner = w.players.find((q) => q.id === b.own && !q.mind)
    if (!owner) {
      w.say(p, b.own ? '주인 없는 틈에 배를 차지했습니다' : `이제 이 ${HULLS[b.kind].name}${josa(HULLS[b.kind].name, '은', '는')} 당신 것입니다`)
      b.own = p.id
    }
  }
  if (p.aboard !== null) step(w, p)
  takeSeat(w, p, b, free)
  w.emit({ t: 'board', by: p.id, id: b.id, on: true, x: p.x, z: p.z })
  for (const q of [...w.players.filter((q) => q.mind?.with === p.id && !q.dead), ...w.animals.filter((a) => a.owner === p.id && !a.stay && a.foe === null)]) {
    // The great ones only fit in front of the mast, and on a raft not at all.
    const big = isPerson(q) ? 0 : SPECIES[q.sp].radius
    const at = big > 0.6 ? (b.kind === 'raft' || b.crew[5] !== null ? -1 : 5) : b.crew.indexOf(null, 1)
    if (at < 0) continue
    if ((q.aboard ?? null) === null && Math.hypot(q.x - p.x, q.z - p.z) < 18) takeSeat(w, q, b, at)
  }
  return null
}
/** Gets up from a place on deck. */
export function step(w: World, q: Body) {
  const b = boatOf(w, q)
  if (b) {
    const at = b.crew.indexOf(q.id)
    if (at >= 0) b.crew[at] = null
    // Another one who plays takes over.
    if (at === 0) {
      const next = b.crew.findIndex((r) => typeof r === 'string' && w.players.some((p) => p.id === r && !p.mind))
      if (next > 0) {
        b.crew[0] = b.crew[next]
        b.crew[next] = null
      }
    }
  }
  q.aboard = null
  if (isPerson(q)) {
    q.helm = null
    q.path = null
  }
}
/** Somebody who has no more business aboard gets off as soon as there is land. */
export function alight(w: World, q: Player) {
  const b = boatOf(w, q)
  if (b && b.v < 1 && footing(w, b, q.x, q.z, 4.4)) leaveBoat(w, q)
}
/** The best spot to set foot on from a boat, on the way to x, z. */
function footing(w: World, b: Boat, x: number, z: number, reach: number): [number, number] | null {
  let best: [number, number] | null = null
  let bd = Infinity
  const R = Math.ceil(HULLS[b.kind].len + reach)
  const [ci, cj] = [Math.floor(b.x + HALF), Math.floor(b.z + HALF)]
  for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
    if (!w.open(i, j, 'person')) continue
    const [px, pz] = [i + 0.5 - HALF, j + 0.5 - HALF]
    const g = gapTo(b, px, pz)
    if (g > reach || w.groundY(px, pz) > 2.6) continue
    const d = Math.hypot(px - x, pz - z) + g * 0.4 + w.wet(px, pz) * 1.5
    if (d < bd) [best, bd] = [[px, pz], d]
  }
  return best
}
/** Leaves a boat: ashore if there is a shore, or else into the water. Tells whether it was the shore. */
export function leaveBoat(w: World, p: Player, x = p.x, z = p.z): boolean {
  const b = boatOf(w, p)
  if (!b) return false
  const at = footing(w, b, x, z, stride(b))
  step(w, p)
  p.course = null
  if (at) Object.assign(p, { x: at[0], z: at[1], y: w.groundY(...at) })
  else {
    const side = turn(b.dir, Math.atan2(x - b.x, z - b.z)) > 0 ? 1 : -1
    for (const [s, f] of [[side, 0], [-side, 0], [0, -1], [0, 1]]) {
      const h = HULLS[b.kind]
      const [px, pz] = onBoat(b, s * (h.wide + 0.9), f * (h.len + 0.9))
      if (!w.terrain.deep(px, pz) || w.blocked(px, pz)) continue
      Object.assign(p, { x: px, z: pz })
      break
    }
  }
  w.emit({ t: 'board', by: p.id, id: b.id, on: false, x: p.x, z: p.z })
  if (at) for (const r of [...b.crew]) {
    const q = r === null ? undefined : w.body(r)
    if (!q || !(isPerson(q) ? q.mind?.with === p.id : q.owner === p.id)) continue
    step(w, q)
    const to = footing(w, b, at[0] + range(w.rng, -2, 2), at[1] + range(w.rng, -2, 2), 6.5) ?? at
    Object.assign(q, { x: to[0], z: to[1] })
    if (isPerson(q)) q.y = w.groundY(...to)
  }
  return !!at
}

// ---------------------------------------------------------------------- sailing

/** Somebody at the helm wants to get to a spot. Land they reach on foot in the end. */
export function sailTo(w: World, p: Player, x: number, z: number, then?: Target): void {
  const b = boatOf(w, p)
  if (!b) {
    p.aboard = null
    return
  }
  p.goal = null
  if (p.act.k === 'fish' || p.act.k === 'sit' || p.act.k === 'mime') p.act = { k: 'idle' }
  const ashore = !w.terrain.deep(x, z) || !!w.floorAt(x, z)
  if (ashore && gapTo(b, x, z) < 13) {
    const at = footing(w, b, x, z, stride(b))
    if (at && Math.hypot(at[0] - x, at[1] - z) < gapTo(b, x, z) + 1 && leaveBoat(w, p, x, z)) return then ? w.use(p, then) : w.goTo(p, x, z)
  }
  if (helm(w, b) !== p) return w.say(p, '키를 잡은 사람이 따로 있습니다')
  p.course = { x, z, tries: 0, ...(then ? { then } : {}) }
  p.path = w.route('boat', b.x, b.z, x, z, ashore ? 3 : 1)
}
/** The way there has come to an end. */
function madeIt(w: World, p: Player, b: Boat): void {
  const c = p.course
  p.path = null
  if (!c) return
  const d = gapTo(b, c.x, c.z)
  if (!w.terrain.deep(c.x, c.z) || w.floorAt(c.x, c.z)) {
    if (footing(w, b, c.x, c.z, Math.max(6, stride(b))) && b.v < 3) {
      p.course = null
      if (leaveBoat(w, p, c.x, c.z)) return c.then ? w.use(p, c.then) : w.goTo(p, c.x, c.z)
      return
    }
    if (b.v >= 3) return
  } else if (d < 5) {
    p.course = null
    if (c.then) p.goal = c.then
    return
  }
  // Farther than one can see: on from here.
  if ((c.tries += b.stuck && b.stuck.t > 1 ? 3 : 1) > 14) {
    p.course = null
    return
  }
  p.path = w.route('boat', b.x, b.z, c.x, c.z, 3)
  const end = p.path[p.path.length - 1]
  if (!end || Math.hypot(end[0] - b.x, end[1] - b.z) < 3) {
    p.course = null
    p.path = null
    w.say(p, b.kind === 'whale' ? '섬고래는 얕은 물에 들어가지 않습니다' : '배로는 더 갈 수 없습니다')
  }
}
/** Where the helm is to point, and how much of the wind is taken. */
function wish(w: World, p: Player, b: Boat): [number, number] | null {
  if (bound(p) || p.hp <= 0 || p.act.k === 'fish') return null
  const l = Math.hypot(p.input.x, p.input.z)
  if (l > 0.05) return [Math.atan2(p.input.x, p.input.z), Math.min(1, l)]
  while (p.path && p.path.length) {
    const [x, z] = p.path[0]
    const d = Math.hypot(x - b.x, z - b.z)
    const end = p.path.length === 1
    if (d < (end ? 1.4 + b.v * 0.3 : 3 + b.v * 0.45) + (b.kind === 'whale' ? 3.4 : 0)) {
      p.path.shift()
      continue
    }
    return [Math.atan2(x - b.x, z - b.z), end ? clamp((d - 1) / (b.v * 1.6 + 1), 0.22, 1) : 1]
  }
  if (p.path || p.course) madeIt(w, p, b)
  return null
}
/** Everyone on deck goes along. */
export function place(w: World, b: Boat, by = 0) {
  const h = HULLS[b.kind]
  const y = w.tide() + deckOf(w, b)
  b.crew.forEach((r, i) => {
    if (r === null) return
    const q = w.body(r)
    if (!q || q.aboard !== b.id || (isPerson(q) && q.dead > 0)) {
      // On a visitor's screen they may only not have been heard of yet.
      if (!w.mirror) b.crew[i] = null
      return
    }
    const [x, z] = onBoat(b, ...h.seats[i])
    q.x = x
    q.z = z
    q.dir += by
    if (isPerson(q)) {
      q.y = y
      q.helm = i === 0 ? b.kind : null
      if (i === 0 && q.act.k === 'idle' && !q.goal) q.dir += turn(q.dir, b.dir) * 0.2
    }
  })
}
export function tickBoat(w: World, b: Boat, dt: number) {
  const h = HULLS[b.kind]
  b.rush = Math.max(0, b.rush - dt)
  b.knock = Math.max(0, b.knock - dt)
  const p = helm(w, b)
  const to = p && wish(w, p, b)
  const sky = w.sky(b.x, b.z)
  // With the wind one is quick, against it one has to work.
  const along = Math.cos(turn(sky.dir, b.dir))
  const blow = b.kind === 'sail' ? 1 + (0.22 * along + 0.06) * Math.min(1.3, sky.wind) : 1 + 0.08 * along * sky.wind
  const was = b.dir
  b.set += clamp((to ? 1 : 0) - b.set, -dt * 0.7, dt * 1.1)
  if (to) {
    const [dir, much] = to
    const off = turn(b.dir, dir)
    const bend = h.turn * (0.45 + 0.55 * clamp(b.v / h.speed)) * (b.rush > 0 ? 1.25 : 1)
    const next = b.dir + clamp(off, -bend * dt, bend * dt)
    if (floats(w, b.kind, b.x, b.z, next, b.id)) b.dir = next
    else nudge(w, b, next)
    // The red sail is heavy with what was never theirs. A good hand gets away.
    let want = h.speed * much * blow * (b.rush > 0 ? 1.55 : 1) * (b.own === 'pirate' ? 0.88 : 1) * clamp(0.25 + 0.75 * Math.cos(off), 0.18, 1)
    // Whoever only says where to go can rely on a careful hand at the helm.
    if (p.path) for (const s of [0.9, 1.8]) if (b.v > 1.5 && !floats(w, b.kind, b.x + Math.sin(b.dir) * b.v * s, b.z + Math.cos(b.dir) * b.v * s, b.dir, b.id)) want = Math.min(want, s < 1 ? 1.4 : 3)
    b.v += clamp(want - b.v, -h.gain * 1.3 * dt, h.gain * (b.rush > 0 ? 2.4 : 1) * dt)
  } else b.v = Math.max(0, b.v - (0.5 + b.v * 0.55) * dt)
  if (Math.abs(b.v) > 0.01) {
    const [nx, nz] = [b.x + Math.sin(b.dir) * b.v * dt, b.z + Math.cos(b.dir) * b.v * dt]
    if (floats(w, b.kind, nx, nz, b.dir, b.id)) [b.x, b.z] = [nx, nz]
    else {
      if (b.v > 4.6 && !b.knock) {
        b.knock = 1.6
        w.emit({ t: 'bump', id: b.id, x: b.x + Math.sin(b.dir) * h.len, z: b.z + Math.cos(b.dir) * h.len, n: b.v })
        rammed(w, b)
        if (b.kind !== 'whale') hurtBoat(w, b, (b.v - 3) * 5, p)
        if (b.hp <= 0) return
        b.v *= -0.3
      } else if (b.v > 0) {
        // Scrapes along whatever it is.
        b.v = Math.min(b.v, 2.2) * (1 - 2 * dt)
        if (!nudge(w, b, b.dir)) b.v = 0
      } else b.v = 0
      if (p?.path && b.v < 0.5) {
        p.path = null
        madeIt(w, p, b)
        if (!boatOf(w, p)) return
      }
    }
  }
  // A hull that wriggles about on the spot has come as far as it can.
  const k = (b.stuck ??= { x: b.x, z: b.z, t: 0 })
  if (!p?.path || Math.hypot(b.x - k.x, b.z - k.z) > 0.8) Object.assign(k, { x: b.x, z: b.z, t: 0 })
  else if ((k.t += dt) > 1.2) {
    madeIt(w, p, b)
    k.t = 0
    if (!boatOf(w, p)) return
  }
  place(w, b, turn(was, b.dir))
  if (p && !p.mind) p.breath = Math.min(p.breath + dt * 9, 50)
}
/** Moves a stuck hull a little to where there is water. */
function nudge(w: World, b: Boat, dir: number): boolean {
  for (const r of [0.12, 0.35]) for (let k = 0; k < 8; k++) {
    const a = dir + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (Math.PI / 4)
    const [x, z] = [b.x + Math.sin(a) * r, b.z + Math.cos(a) * r]
    if (!floats(w, b.kind, x, z, dir, b.id)) continue
    Object.assign(b, { x, z, dir })
    return true
  }
  return false
}
/** Runs into another boat. */
function rammed(w: World, b: Boat) {
  const [x, z] = onBoat(b, 0, HULLS[b.kind].len + 0.6)
  for (const o of w.boats.values()) if (o !== b && gapTo(o, x, z) < 1.4) hurtBoat(w, o, b.v * { raft: 3, sail: 9, whale: 20 }[b.kind], helm(w, b))
}
export function hurtBoat(w: World, b: Boat, n: number, by: Body | null) {
  if (n <= 0 || b.hp <= 0) return
  if (b.kind === 'whale') return startle(w, b, by)
  b.hp -= n
  w.emit({ t: 'cracked', id: b.id, x: b.x, z: b.z, n, by: by?.id })
  if (b.hp <= 0) sink(w, b, by)
}
/** Whatever bursts close by tears at the hull. Nobody's own fire burns their own boat. */
export function hurtBoats(w: World, x: number, z: number, r: number, n: number, by: Body | null) {
  for (const b of [...w.boats.values()]) if (gapTo(b, x, z) < r && !(by && by.aboard === b.id)) hurtBoat(w, b, n, by)
}
function sink(w: World, b: Boat, by: Body | null) {
  w.boats.delete(b.id)
  w.emit({ t: 'sunk', id: b.id, x: b.x, z: b.z })
  for (const r of b.crew) {
    const q = r === null ? undefined : w.body(r)
    if (!q) continue
    q.aboard = null
    if (isPerson(q)) {
      Object.assign(q, { helm: null, path: null, course: null, goal: null })
      if (q.mind && !q.mind.with) fellPerson(w, q, by)
      else if (!q.mind) w.say(q, '배가 가라앉았습니다')
      else rescue(w, q)
    } else rescue(w, q)
  }
  const left = b.hold.filter((s): s is Stack => !!s)
  if (left.length) w.leave(b.x, b.z, left, b.own, 'grave')
  // Planks and barrels stay on the water.
  for (let i = 0; i < (b.kind === 'sail' ? 3 : 1); i++) float(w, b.x + range(w.rng, -4, 4), b.z + range(w.rng, -4, 4))
}
/** Somebody worn down who is dragged at falls into the water. Those who cannot swim are lost. */
export function overboard(w: World, p: Player, by: Body | null): boolean {
  const b = boatOf(w, p)
  if (!b || p.hp > maxHp(p) * 0.45 || p.mind?.with) return false
  const side = by ? Math.sign(turn(b.dir, Math.atan2(by.x - b.x, by.z - b.z))) || 1 : 1
  step(w, p)
  const [x, z] = onBoat(b, side * (HULLS[b.kind].wide + 1.1), 0)
  if (w.terrain.deep(x, z) && !w.blocked(x, z)) Object.assign(p, { x, z })
  p.course = null
  w.emit({ t: 'fx', k: 'splash', x: p.x, z: p.z, r: 1.2 })
  if (p.mind) fellPerson(w, p, by)
  return !!p.mind
}
/** A tame beast or a companion who has lost their place finds dry land. */
export function rescue(w: World, q: Body) {
  if (!w.terrain.deep(q.x, q.z) || w.floorAt(q.x, q.z)) return
  for (let r = 2; r < 90; r += 2) for (let k = 0; k < 16; k++) {
    const [x, z] = [q.x + Math.sin(k * 0.3927) * r, q.z + Math.cos(k * 0.3927) * r]
    if (!w.terrain.canStand(x, z)) continue
    q.x = x
    q.z = z
    return
  }
}

// ------------------------------------------------------------------- from the deck

/** Metres one can reach over the side with a hook. */
const HOOK = 4.6
/** Goes about what was asked for without leaving the boat, or takes the boat there. */
export function onDeck(w: World, p: Player, dt: number) {
  const b = boatOf(w, p)!
  const g = p.goal!
  const stop = () => {
    p.goal = null
    p.path = null
  }
  if ((g.t === 'animal' || g.t === 'person') && g.hit) {
    const q = w.body(g.id)
    if (!q || q.hp <= 0 || (isPerson(q) && q.dead > 0)) return stop()
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    const reach = far(p.gear.hand) ? reachOf(p) + 1.5 : girth(q) + 3.4
    if (d <= reach) {
      p.dir = Math.atan2(q.x - p.x, q.z - p.z)
      return w.arrive(p, g)
    }
    if (helm(w, b) !== p) return stop()
    p.repath -= dt
    if (p.repath <= 0) {
      p.repath = 0.6
      p.path = d > reach * 0.8 ? w.route('boat', b.x, b.z, q.x, q.z, reach * 0.7, 9000) : null
    }
    return
  }
  let at: [number, number] | null = null
  if (g.t === 'node') {
    const n = w.nodes.get(g.id)
    if (n && !n.gone) at = [n.x, n.z]
  } else if (g.t === 'pile') {
    const q = w.piles.get(g.id)
    if (q) at = [q.x, q.z]
  } else if (g.t === 'boat') {
    const o = w.boats.get(g.id)
    p.goal = null
    if (!o) return
    if (o === b) return void leaveBoat(w, p)
    if (gapTo(o, p.x, p.z) < 6.5) {
      const why = board(w, p, o)
      if (why) w.say(p, why)
      return
    }
    return sailTo(w, p, o.x, o.z, g)
  } else if (g.t === 'struct') {
    const s = w.structs.get(g.id)
    if (s) at = [s.x, s.z]
  } else {
    const q = g.t === 'keeper' ? w.keeper : w.body(g.id)
    if (q) at = [q.x, q.z]
  }
  if (!at) return stop()
  const wet = w.terrain.deep(...at) && !w.floorAt(...at)
  if (wet && gapTo(b, ...at) < HOOK) {
    p.path = null
    p.course = null
    p.dir = Math.atan2(at[0] - p.x, at[1] - p.z)
    return w.arrive(p, g)
  }
  sailTo(w, p, at[0], at[1], g)
}

/** Throws a burning pot to a spot. */
export function burnAt(w: World, p: Player, x: number, z: number, wait = 0.75) {
  // What is thrown from a deck keeps the way of the ship. Sailors at the red mast have allowed for it already.
  const b = boatOf(w, p)
  if (b && !p.mind) {
    x += Math.sin(b.dir) * b.v * wait
    z += Math.cos(b.dir) * b.v * wait
  }
  mark(w, p, 'disc', x, z, 0, 3, 0, wait)
  w.emit({ t: 'fx', k: 'lob', x: p.x, z: p.z, y: p.y + 1.6, tx: x, tz: z, time: wait, who: p.id })
  const q = zone(w, p, 'fall', x, z, { r: 3, life: wait, mul: 1, el: 'fire', blow: { kind: 'fire', push: 1.2, burn: 0.15, stop: true } })
  q.dmg = 34
  const f = zone(w, p, 'fire', x, z, { r: 2.6, life: 4.5, tick: 0.5, wait, mul: 1, blow: { kind: 'fire', push: 0 } })
  f.dmg = 5
}
/** What a chart or a pot in the bag is good for. */
export function unrollOrThrow(w: World, p: Player, i: number) {
  const s = p.bag[i]!
  if (s.id === 'firepot') {
    if (p.cds.pot) return
    if (p.swim) return w.say(p, '물속에서는 불이 붙지 않습니다')
    p.cds.pot = 1.6
    if (--s.n <= 0) p.bag[i] = null
    p.act = { k: 'toil', what: 'pick', t: 0, len: 0.45 }
    p.goal = null
    return burnAt(w, p, p.x + Math.sin(p.dir) * 8, p.z + Math.cos(p.dir) * 8)
  }
  const at = s.make?.at ?? somewhere(w)
  p.bag[i] = null
  p.crosses.push(at)
  if (p.crosses.length > 8) p.crosses.shift()
  w.emit({ t: 'cross', by: p.id, x: at[0], z: at[1] })
}

// ---------------------------------------------------------------- what the sea holds

/** A place where somebody has hidden something. A few lie on the bottom of the sea. */
export function somewhere(w: World): [number, number] {
  if (w.rng() < 0.22) {
    const a = w.rng() * 6.283
    return [Math.round(Math.cos(a) * range(w.rng, 170, 230)), Math.round(Math.sin(a) * range(w.rng, 170, 230))]
  }
  return [...pick(w.rng, TREASURES)]
}
export const chart = (w: World, by = '이름 모를 이'): Stack => ({ id: 'chart', n: 1, make: { parts: ['fiber'], q: 1, by, at: somewhere(w) } })

const POOLS: Partial<Record<Node['kind'], [number, number, [ItemId, number, number][]]>> = {
  barrel: [1, 2, [['coin', 5, 16], ['bread', 1, 2], ['bandage', 1, 2], ['fiber', 4, 8], ['bream', 1, 2], ['copper', 1, 3], ['barley', 3, 7], ['sulfur', 2, 3], ['dyeInk', 1, 1]]],
  frozenCrate: [2, 3, [['frostOre', 2, 4], ['hideFrost', 1, 2], ['iron', 2, 3], ['snowberry', 3, 6], ['coin', 12, 30], ['bandage', 2, 4], ['crystal', 1, 2], ['pearl', 1, 1], ['dyeWhite', 1, 2]]],
  // Somebody has walked through the mist with this, and did not walk back.
  bundle: [2, 3, [['coin', 12, 40], ['bread', 1, 3], ['bandage', 2, 4], ['wire', 1, 2], ['moonstone', 1, 2], ['iron', 2, 3], ['dyeInk', 1, 1], ['dyeJade', 1, 1], ['pearl', 1, 1], ['hideWolf', 1, 3], ['firepot', 1, 2], ['obsidian', 1, 3], ['glowcap', 2, 4], ['star', 1, 1]]],
  flotsam: [2, 3, [['oak', 4, 8], ['fiber', 6, 12], ['coconut', 2, 4], ['hideBoar', 1, 2], ['coin', 8, 26], ['iron', 1, 3], ['sulfur', 2, 5], ['dyeJade', 1, 1], ['dyeWhite', 1, 1], ['firepot', 1, 3], ['bread', 2, 3]]],
}
/** What is inside, different every time. */
export function plunder(w: World, p: Player, n: Node): Stack[] {
  const pool = POOLS[n.kind]
  if (!pool) {
    p.crosses = p.crosses.filter(([x, z]) => Math.hypot(x - n.x, z - n.z) > 12)
    guardians(w, p, n.x, n.z)
    w.emit({ t: 'dug', by: p.id, x: n.x, z: n.z })
    return hoardOf(w, p)
  }
  const out: Stack[] = []
  const left = [...pool[2]]
  for (let i = Math.round(range(w.rng, pool[0], pool[1])); i > 0; i--) {
    const [id, a, b] = left.splice(Math.floor(w.rng() * left.length), 1)[0]
    out.push({ id, n: Math.round(range(w.rng, a, b)) })
  }
  if (w.rng() < (n.kind === 'barrel' ? 0.09 : 0.18)) out.push(chart(w))
  return out
}
const FINDS: [ItemId, Make['parts']][] = [
  ['sword', ['gold', 'oak', 'fiber']], ['sword', ['star', 'birch', 'fiber']], ['twin', ['crystal', 'birch', 'fiber']], ['hammer', ['frostIron', 'oak', 'hideBear']], ['axe', ['wormTooth', 'oak', 'fiber']], ['spear', ['sting', 'birch', 'fiber']],
  ['bow', ['spruce', 'sharkTooth', 'fiber']], ['staff', ['coral', 'birch', 'fiber']], ['plate', ['gold', 'hideDeer', 'fiber']], ['helm', ['gold', 'hideDeer', 'fiber']], ['cape', ['hideMammoth', 'fiber']], ['skull', ['hideFrost', 'bone', 'fiber']],
]
/** A real treasure. */
function hoardOf(w: World, p: Player): Stack[] {
  const [id, parts] = pick(w.rng, FINDS)
  w.tell(`${p.name}${josa(p.name, '이', '가')} 숨겨진 궤짝을 찾아냈다.`)
  p.deeds.fame = Math.min(100, p.deeds.fame + 5)
  return [
    { id: 'coin', n: Math.round(range(w.rng, 90, 190)) }, { id: 'gold', n: Math.round(range(w.rng, 3, 6)) }, { id: 'pearl', n: Math.round(range(w.rng, 1, 3)) },
    { id, n: 1, make: { parts, q: w.rng() < 0.4 ? 3 : 2, by: '이름 모를 이', ...(w.rng() < 0.5 ? { dye: pick(w.rng, [0xd64a3c, 0x3f6fc4, 0x2fa58c, 0x343944, 0xf3f0e6]) } : {}) } },
    ...(w.rng() < 0.35 ? [chart(w)] : []),
  ]
}
/** Something that floats. The next dawn takes it away again. */
function float(w: World, x: number, z: number) {
  if (!w.terrain.deep(x, z) || w.blocked(x, z)) return
  const n = makeNode(w.nextId++, 'flotsam', x, z, w.rng)
  n.tide = true
  w.addNode(n)
}
const JAWS = 24
/** A fin in the water. It comes closer round after round. */
export function tickShark(w: World, a: Animal, dt: number) {
  let p: Player | null = null
  let d = JAWS + 8
  for (const q of w.players) {
    if (q.mind || q.dead || !(q.swim || q.aboard !== null)) continue
    const e = Math.hypot(q.x - a.x, q.z - a.z) * (q.swim ? 0.6 : 1)
    if (e < d) [p, d] = [q, e]
  }
  const speed = SPECIES.shark.speed
  const cruise = () => {
    if (head(w, a, a.tx, a.tz, 2.6, dt, 2) || a.t <= 0 || a.stuck > 0.6) {
      const g = a.dir + range(w.rng, -1.4, 1.4)
      Object.assign(a, { tx: a.x + Math.sin(g) * 16, tz: a.z + Math.cos(g) * 16, stuck: 0 })
      set(a, 'walk', 9)
    }
  }
  if (a.st === 'recover') {
    head(w, a, a.x + Math.sin(a.dir) * 6, a.z + Math.cos(a.dir) * 6, 3, dt, 0.5)
    if (a.t <= 0) set(a, 'chase', 8)
    return
  }
  if (!p || a.hp < maxHp(a) * 0.3) return cruise()
  const b = boatOf(w, p)
  // A ship is too large to bite, and what carries an island even more so.
  if (b?.kind === 'whale') return cruise()
  if (b?.kind === 'sail' && a.angry <= 0) {
    const g = Math.atan2(a.x - b.x, a.z - b.z) + 0.5
    head(w, a, b.x + Math.sin(g) * 11, b.z + Math.cos(g) * 11, Math.max(4, b.v + 1.5), dt, 0.5)
    return
  }
  if (a.st !== 'chase') set(a, 'chase', range(w.rng, 6, 9))
  const g = Math.atan2(a.x - p.x, a.z - p.z)
  if (a.t > 0 && a.angry <= 0) {
    const ring = 5.5 + a.t * 0.9
    head(w, a, p.x + Math.sin(g + 0.55) * ring, p.z + Math.cos(g + 0.55) * ring, speed * 0.62, dt, 0.3)
    return
  }
  if (Math.hypot(a.x - p.x, a.z - p.z) < 6.4 && !a.cds.lunge) {
    a.cast = begin(w, a, 'lunge', p.x, p.z)
    a.cast.foe = p.id
    a.foe = p.id
    a.st = 'cast'
    return
  }
  head(w, a, p.x, p.z, speed, dt, 2.4)
}
/** The bite of one that misses goes into the raft. */
export function gnaw(w: World, a: Animal) {
  for (const b of w.boats.values()) if (b.kind !== 'whale' && gapTo(b, a.x, a.z) < 1.6) return hurtBoat(w, b, b.kind === 'raft' ? 9 : 3, a)
}

export function tickSea(w: World, dt: number) {
  for (const b of [...w.boats.values()]) if (b.kind !== 'whale' && (b.v || b.set || b.crew.some((r) => r !== null))) tickBoat(w, b, dt)
  for (const p of w.players) if (p.aboard !== null && !w.boats.has(p.aboard)) Object.assign(p, { aboard: null, helm: null })
  const near = w.players.filter((p) => !p.mind && !p.dead)
  if (near.some((p) => Math.hypot(p.x - w.whale.x, p.z - w.whale.z) < 340)) tickWhale(w, dt)
  w.seaWait -= dt
  if (w.seaWait > 0) return
  w.seaWait = 3
  for (const p of near) {
    const out = w.terrain.coastal(p.x, p.z)
    // Crosses turn into something one can dig for as one comes close.
    for (const [x, z] of p.crosses) {
      const wet = w.terrain.deep(x, z)
      if (Math.hypot(x - p.x, z - p.z) > 60 || (!wet && !w.terrain.at(x, z)) || [...w.nodesNear(x, z, 2)].some((n) => n.kind === 'cross' || n.kind === 'sunken')) continue
      w.addNode(makeNode(w.nextId++, wet ? 'sunken' : 'cross', x, z, w.rng))
    }
    if (out > -14 || (p.aboard === null && !p.swim)) continue
    const about = [...w.nodesNear(p.x, p.z, 80)].filter((n) => NODES[n.kind].afloat)
    if (about.length < 3 && w.rng() < 0.22) {
      const a = p.dir + range(w.rng, -1.1, 1.1)
      const d = range(w.rng, 38, 62)
      const [x, z] = [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d]
      if (w.terrain.coastal(x, z) < -10) float(w, x, z)
    }
    const fins = w.animals.filter((a) => a.sp === 'shark')
    const b = boatOf(w, p)
    if (fins.length < (w.night ? 3 : 2) && w.rng() < (p.swim ? 0.3 : b?.kind === 'raft' ? 0.09 : 0.05)) {
      const a = w.rng() * 6.283
      const [x, z] = [p.x + Math.sin(a) * 34, p.z + Math.cos(a) * 34]
      if (w.terrain.coastal(x, z) < -9) {
        const s = makeAnimal(w, 'shark', x, z)
        s.dir = a + Math.PI
        w.animals.push(s)
      }
    }
  }
  for (const a of [...w.animals]) if (a.sp === 'shark' && !near.some((p) => Math.hypot(p.x - a.x, p.z - a.z) < 75)) w.animals.splice(w.animals.indexOf(a), 1)
}
export const hullName = (b: Boat) => b.kind === 'whale' ? HULLS.whale.name : `${item(b.mat).adj ?? ''} ${HULLS[b.kind].name}`.trim()
