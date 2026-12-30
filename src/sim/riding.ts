// In the saddle: how two go along together, leap, call for each other, how one stays on a wild one,
// and what a blow does to both of them.

import { HALF } from './terrain.ts'
import { clamp, lerp, range, turn } from './rng.ts'
import { NODES, PIECES, SPECIES, item, type ItemId } from './data.ts'
import { aura, bound, foesOf, girth, heal, hit, maxHp, put, type Blow, type Body } from './fight.ts'
import { set } from './animals.ts'
import { RIDES, carries, fullWind, hearts, windOf } from './rides.ts'
import { josa, type Act, type Animal, type Player, type World } from './world.ts'

export type Leap = Extract<Act, { k: 'leap' }>
export type Cling = Extract<Act, { k: 'cling' }>

/** How fast it carries its rider at best, in metres per second. */
export function paceOf(p: Player): number {
  const R = RIDES[p.ride!.sp]!
  return p.rein.run ? R.run * (1 + 0.012 * hearts(p.ride!)) : R.trot
}
/** Breath comes back in a trot, and sooner still when it stands. */
export function rest(a: Animal, dt: number, still = false) {
  const full = fullWind(a)
  a.wind = Math.min(full, windOf(a) + (full / RIDES[a.sp]!.rest) * dt * (still ? 1.6 : 1))
}
/** An animal has weight. It gathers speed, holds back in a bend and slides on a little before it goes where its nose points. */
export function canter(p: Player, vx: number, vz: number, dt: number, free: boolean): [number, number] {
  const a = p.ride!
  const R = RIDES[a.sp]!
  const q = p.rein
  const want = Math.hypot(vx, vz)
  // Flung ahead by an art of its own.
  if (!free) {
    Object.assign(q, { v: Math.min(want, R.run * 1.3), vx, vz })
    return [vx, vz]
  }
  let goal = 0
  let bend = 0
  if (want > 0.01) {
    const to = turn(p.dir, Math.atan2(vx, vz))
    bend = Math.abs(to)
    const most = lerp(R.turn[0], R.turn[1], clamp((q.v - 1.5) / (R.run - 1.5))) * dt
    p.dir += clamp(to, -most, most)
    goal = want * (1 - 0.76 * clamp((bend - 0.45) / 1.6))
  }
  q.v = goal > q.v ? Math.min(goal, q.v + R.quick * (1.2 - 0.7 * clamp(q.v / R.run)) * dt) : Math.max(goal, q.v - R.stop * dt)
  const k = 1 - Math.exp(-R.grip * dt)
  q.vx += (Math.sin(p.dir) * q.v - q.vx) * k
  q.vz += (Math.cos(p.dir) * q.v - q.vz) * k
  if (q.v < 0.02 && Math.hypot(q.vx, q.vz) < 0.05) q.vx = q.vz = 0
  // Let run straight on for a moment it breaks into a gallop by itself, and keeps it up as long as its breath lasts.
  if (q.run) {
    a.wind = windOf(a) - dt
    if (a.wind <= 0 || want < 0.01 || bend > 1.75) {
      q.run = false
      q.t = a.wind <= 0 ? -1.2 : -0.1
      if (a.wind <= 0) a.wind = -0.12 * fullWind(a)
    }
  } else {
    rest(a, dt, q.v < 0.5)
    q.t = want > R.trot * 0.7 && bend < 0.75 && q.v > R.trot * 0.78 ? q.t + dt : Math.min(0, q.t + dt)
    if (q.t > 0.85 && windOf(a) > 1.4 && !aura(p, 'slow')) q.run = true
  }
  return [q.vx, q.vz]
}
/** As fast as it can go and still make the next corner, and stop where it is meant to. */
export function holdBack(p: Player, path: [number, number][], most: number): number {
  const R = RIDES[p.ride!.sp]!
  const [x, z] = path[0]
  const d = Math.hypot(x - p.x, z - p.z)
  const bend = Math.abs(turn(p.dir, Math.atan2(x - p.x, z - p.z)))
  let v = most
  const wide = Math.sin(Math.min(bend, Math.PI / 2))
  if (wide > 0.06) v = Math.min(v, Math.max(2.4, (lerp(R.turn[0], R.turn[1], clamp((p.rein.v - 1.5) / (R.run - 1.5))) * d) / (2 * wide)))
  let then = 0.6
  if (path[1]) {
    const next = Math.abs(turn(Math.atan2(x - p.x, z - p.z), Math.atan2(path[1][0] - x, path[1][1] - z)))
    then = most * (1 - 0.8 * clamp((next - 0.3) / 1.5))
  }
  return Math.min(v, Math.sqrt(then * then + 2 * R.stop * 0.7 * Math.max(0, d - 0.25)))
}

// ------------------------------------------------------------------------- leaps

/** The farthest spot that way on which one can come down, if nothing higher than the leap is in between. */
export function over(w: World, x: number, z: number, dir: number, far: number, high: number): [number, number] | null {
  const [sx, sz] = [Math.sin(dir), Math.cos(dir)]
  const g = w.groundY(x, z)
  for (let d = far; d > 0.8; d -= 0.4) {
    const [ex, ez] = [x + sx * d, z + sz * d]
    if (!w.open(Math.floor(ex) + HALF, Math.floor(ez) + HALF, 'person') || w.roofed(ex, ez)) continue
    const ge = w.groundY(ex, ez)
    if (ge - g > high * 0.9 || g - ge > 9) continue
    if (clears(w, x, z, ex, ez, g, ge, high)) return [ex, ez]
  }
  return null
}
function clears(w: World, x: number, z: number, ex: number, ez: number, g: number, ge: number, high: number): boolean {
  const n = Math.ceil(Math.hypot(ex - x, ez - z) / 0.4)
  for (let i = 1; i < n; i++) {
    const q = i / n
    const [px, pz] = [lerp(x, ex, q), lerp(z, ez, q)]
    const y = lerp(g, ge, q) + 4 * high * q * (1 - q)
    if (w.groundY(px, pz) > y + 0.15 || w.roofed(px, pz)) return false
    for (const k of w.nodesNear(px, pz, 1.8)) {
      const s = NODES[k.kind].solid
      if (k.gone || !s || Math.hypot(k.x - px, k.z - pz) > s * k.s + 0.3) continue
      if (w.groundY(k.x, k.z) + NODES[k.kind].tall * k.s * 0.8 > y) return false
    }
    for (const s of w.propsNear(px, pz, 1.4)) if (PIECES[s.piece].solid && Math.hypot(s.x - px, s.z - pz) < PIECES[s.piece].solid! + 0.25 && s.y + 1 > y) return false
    const l = w.terrain.at(px, pz)
    if (l && high < 3) for (const [lx, lz, size] of l.things) if (Math.hypot(l.ox + lx - px, l.oz + lz - pz) < size + 0.3) return false
    if (Math.hypot(w.keeper.x - px, w.keeper.z - pz) < 2.3) return false
  }
  return high > 3 || !w.walled(x, z, ex, ez)
}
/** How high the feet are in the middle of a leap. */
export function airY(w: World, a: Leap): number {
  const q = clamp(a.t / a.len)
  return lerp(w.groundY(a.sx, a.sz), w.groundY(a.x, a.z), q) + 4 * a.high * q * (1 - q)
}
/** Off the ground together, or a dash along it. `from` is where somebody who plays elsewhere has set out from. */
export function leap(w: World, p: Player, dx: number, dz: number, from?: [number, number]) {
  const a = p.ride!
  const { leap: L, run } = RIDES[a.sp]!
  if (p.rollWait > 0 || bound(p) || aura(p, 'root') || p.act.k === 'leap' || p.act.k === 'cling') return
  if (p.act.k === 'cast' && p.act.i > 0 && p.act.t < p.act.len * 0.7) return
  const [x, z] = from && Math.hypot(from[0] - p.x, from[1] - p.z) < 5 ? from : [p.x, p.z]
  const to = Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : p.dir
  const dir = L.any ? to : p.dir + clamp(turn(p.dir, to), -0.75, 0.75)
  // From a standstill it is a hop. At a gallop it goes as far as it would have run in that time, and a little further.
  const far = (L.any || !L.high ? L.far * (0.85 + 0.15 * clamp(p.rein.v / run)) : Math.min(L.far * 1.45, Math.max(L.far * (0.42 + 0.58 * clamp(p.rein.v / run)), p.rein.v * L.time * 1.08))) * (windOf(a) < 0.3 ? 0.6 : 1)
  const [ex, ez] = L.high ? (over(w, x, z, dir, far, L.high) ?? [x, z]) : [x + Math.sin(dir) * far, z + Math.cos(dir) * far]
  const went = Math.hypot(ex - x, ez - z)
  p.act = { k: 'leap', t: 0, len: L.time * (0.62 + 0.38 * clamp(went / L.far)), sx: x, sz: z, x: ex, z: ez, high: L.high * (0.55 + 0.45 * clamp(went / L.far)), lx: p.x - x, lz: p.z - z }
  if (!L.any || Math.abs(turn(p.dir, dir)) < 1) p.dir = dir
  a.wind = Math.max(-1, windOf(a) - L.cost)
  p.next = null
  p.rollWait = 1.05
  p.safe = Math.max(p.safe, L.high ? p.act.len * 0.75 : 0.22)
  w.emit({ t: 'leap', by: p.id, on: true, x: p.x, z: p.z })
}
/** Carries them through the air, or along the ground if it is only a dash. */
export function soar(w: World, p: Player, c: Leap, dt: number) {
  const a = p.ride
  const far = Math.hypot(c.x - c.sx, c.z - c.sz)
  const v = far / c.len
  c.t += dt
  const q = clamp(c.t / c.len)
  if (c.high) {
    const lag = (1 - q) ** 2
    p.x = lerp(c.sx, c.x, q) + c.lx * lag
    p.z = lerp(c.sz, c.z, q) + c.lz * lag
    p.y = airY(w, c)
    p.speed = v
  } else {
    const [ox, oz] = [p.x, p.z]
    const went = w.slide(p, ((c.x - c.sx) / c.len) * dt, ((c.z - c.sz) / c.len) * dt, 0.45, 'person')
    p.speed = dt > 0 ? went / dt : 0
    p.y = lerp(p.y, w.feetY(p), clamp(dt * 18))
    // Whoever stands in the way of a dash is run down.
    if (a && w.mirror === false) for (const f of [...foesOf(w, p, p.x, p.z, girth(p) + 0.5)]) {
      if (c.seen?.includes(f.id)) continue
      ;(c.seen ??= []).push(f.id)
      hit(w, p, f, mountPower(w, p) * 0.8, { push: 2.4, stop: true, stun: SPECIES[a.sp].mass! > 0.6 ? 0.5 : 0, at: { x: ox - (c.x - c.sx), z: oz - (c.z - c.sz) } })
    }
  }
  if (a) Object.assign(a, { x: p.x, z: p.z, dir: p.dir, speed: p.speed, st: 'walk' })
  if (c.t < c.len) return
  if (p.act === c) p.act = { k: 'idle' }
  if (!a) return
  const R = RIDES[a.sp]!
  // It lands running.
  const on = Math.min(R.run, Math.max(p.rein.v * 0.94, v * 0.8))
  const [ux, uz] = far > 0.3 ? [(c.x - c.sx) / far, (c.z - c.sz) / far] : [0, 0]
  Object.assign(p.rein, { v: far > 0.3 ? on * Math.max(0, Math.cos(turn(p.dir, Math.atan2(ux, uz)))) : 0, vx: ux * on, vz: uz * on })
  w.emit({ t: 'leap', by: p.id, on: false, x: p.x, z: p.z })
  if (c.high && !w.mirror) for (const f of [...foesOf(w, p, p.x, p.z, girth(p) + 0.9)]) hit(w, p, f, mountPower(w, p) * 0.6, { push: 1.8, stop: (SPECIES[a.sp].mass ?? 0) > 0.5 })
}

// ------------------------------------------------------------------------ blows

/** What a blow of the animal is worth while somebody sits on it. */
export function mountPower(w: World, p: Player): number {
  const a = p.ride!
  let v = SPECIES[a.sp].dmg || 9
  v *= 1.55 * (1 + p.skills.tame / 120) * (1 + hearts(a) * 0.05) * Math.sqrt(a.big ?? 1)
  const m = aura(p, 'might')
  if (m) v *= 1 + m.v * m.n
  const s = aura(p, 'weak')
  if (s) v *= 1 - s.v
  return v * range(w.rng, 0.94, 1.08)
}
/** What is left of a blow for the one in the saddle. The animal takes its share, and goes down when it has had enough. */
export function share(w: World, p: Player, src: Body | null, n: number, o: Blow): number {
  const a = p.ride!
  const R = RIDES[a.sp]
  if (!R) return n
  const arm = SPECIES[a.sp].armor ?? 0
  const took = Math.max(1, Math.round(n * R.shield * (1 - arm / (arm + 34))))
  a.hp -= took
  a.hurt = 1
  w.emit({ t: 'hurt', who: a.id, by: src?.id, n: took, x: p.x, z: p.z, kind: o.kind ?? 'hit' })
  // A hard knock breaks its stride. The heavy ones hardly notice.
  if (o.stop || took > maxHp(a) * 0.06 * (1 + 2 * (SPECIES[a.sp].mass ?? 0))) {
    p.rein.run = false
    p.rein.t = Math.min(p.rein.t, -0.9)
  }
  if (a.hp <= 0) {
    w.dismount(p, false)
    lieDown(w, a)
    put(w, p, 'slow', 0.8, 0.5)
  }
  return n * (1 - R.shield)
}
/** Out of the saddle, whether one likes it or not. */
export function unseat(w: World, p: Player, side = 0) {
  const a = p.ride
  if (!a) return
  const wild = !a.owner
  const [sx, sz] = [Math.cos(p.dir) * side, -Math.sin(p.dir) * side]
  p.act = { k: 'idle' }
  w.dismount(p, false)
  w.emit({ t: 'thrown', by: p.id, x: p.x, z: p.z })
  if (side) Object.assign(p, { kx: sx * 6, kz: sz * 6 })
  if (!wild) return
  // One that nobody owns makes sure that it stays that way.
  if (SPECIES[a.sp].dmg && (SPECIES[a.sp].fierce || w.rng() < 0.45)) {
    a.foe = p.id
    a.angry = 9
    set(a, 'recover', 1.1)
  } else {
    a.tx = a.x - sx * 12 + Math.sin(a.dir) * 6
    a.tz = a.z - sz * 12 + Math.cos(a.dir) * 6
    set(a, 'flee', 4)
  }
}
/** Seconds one of them lies there if nobody looks after it. */
const DOWN = 80
/** It has had enough. An animal that belongs to somebody does not die of it: it lies there until it has strength again. */
export function lieDown(w: World, a: Animal) {
  Object.assign(a, { hp: 1, down: DOWN, foe: null, prey: null, cast: null, auras: [], speed: 0, call: 0, hurt: 0 })
  set(a, 'rest', DOWN)
  w.marks = w.marks.filter((m) => m.by !== a.id)
  w.emit({ t: 'unmark', by: a.id })
  w.emit({ t: 'down', id: a.id, sp: a.sp, x: a.x, z: a.z, by: a.owner ?? '', on: true })
}
export function tickDown(w: World, a: Animal, dt: number) {
  a.speed = 0
  a.st = 'rest'
  a.down = Math.max(0, a.down! - dt)
  if (a.down) return
  a.hp = Math.max(a.hp, maxHp(a) * 0.4)
  set(a, 'idle', 2)
  w.emit({ t: 'down', id: a.id, sp: a.sp, x: a.x, z: a.z, by: a.owner ?? '', on: false })
}
/** What it likes best of what this person carries. */
export const tidbit = (w: World, p: Player, a: Animal): ItemId | null => SPECIES[a.sp].likes?.find((id) => w.count(p, id) > 0) ?? null
/** Kneels beside one that is down. With something it likes it is up again at once. */
export function nurse(w: World, p: Player, a: Animal) {
  const id = tidbit(w, p, a)
  if (id) w.take(p, id, 1)
  a.down = id ? 0.01 : Math.max(0.01, a.down! - 18)
  a.bond = Math.min(100, (a.bond ?? 0) + (id ? 4 : 1.2))
  if (id) a.hp = maxHp(a) * 0.55
  w.emit({ t: 'fed', by: p.id, id: a.id, sp: a.sp, x: a.x, z: a.z, won: false })
  w.gain(p, 'tame', 1.4)
  p.act = { k: 'eat', t: 0, len: 1.15 }
  if (a.down < 0.1) p.goal = null
}
/** Something from the hand for the one that carries one, or for one's own that stands close by. */
export function spoil(w: World, p: Player): string | null {
  const a = p.ride ?? w.animals.filter((q) => q.owner === p.id && Math.hypot(q.x - p.x, q.z - p.z) < 3.4).sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0]
  if (!a || !a.owner || p.dead) return null
  const { name, likes } = SPECIES[a.sp]
  const id = tidbit(w, p, a)
  if (!id) return likes ? `${name}${josa(name, '은', '는')} ${likes.map((l) => item(l).name).join(', ')}${josa(item(likes.at(-1)!).name, '을', '를')} 좋아합니다. 가방에 없습니다` : null
  if (a.hunger < 0.06 && a.hp > maxHp(a) * 0.95 && (!RIDES[a.sp] || windOf(a) > fullWind(a) * 0.6)) return `${name}${josa(name, '은', '는')} 배가 부릅니다`
  w.take(p, id, 1)
  a.bond = Math.min(100, (a.bond ?? 0) + 2 + a.hunger * 6)
  a.hunger = Math.max(0, a.hunger - 0.3)
  if (RIDES[a.sp]) a.wind = fullWind(a)
  heal(w, a, maxHp(a) * 0.3)
  if (a.down) nurse(w, p, a)
  w.gain(p, 'tame', 0.8)
  w.emit({ t: 'fed', by: p.id, id: a.id, sp: a.sp, x: a.x, z: a.z, won: false })
  if (!p.ride && !p.act.k.startsWith('c')) p.act = { k: 'eat', t: 0, len: 1.15 }
  return null
}

// ----------------------------------------------------------------------- whistling

/** Down again, up on whoever stands near enough, or a whistle for one's own. */
export function call(w: World, p: Player): string | null {
  if (p.dead || p.aboard !== null || bound(p) || ['sleep', 'wake', 'leap', 'cling', 'roll', 'cast'].includes(p.act.k)) return null
  if (p.ride) {
    w.dismount(p)
    return null
  }
  if (p.swim) return '헤엄치는 동안에는 탈 수 없습니다'
  const from = (a: Animal) => Math.hypot(a.x - p.x, a.z - p.z) - girth(a)
  const near = w.animals.filter((a) => carries(a) && (a.aboard ?? null) === null && from(a) < 60).sort((a, b) => from(a) - from(b))
  const own = near.find((a) => a.owner === p.id)
  if (own && from(own) < 1.7) {
    w.mount(p, own)
    return null
  }
  const wild = near.find((a) => !a.owner && from(a) < 1.9)
  if (wild) {
    grab(w, p, wild)
    return null
  }
  const mine = w.animals.filter((a) => a.owner === p.id && carries(a) && (a.aboard ?? null) === null)
  if (!mine.length) {
    const hurt = w.animals.find((a) => a.owner === p.id && a.down)
    if (hurt) return `${SPECIES[hurt.sp].name}${josa(SPECIES[hurt.sp].name, '이', '가')} 쓰러져 있습니다. 곁에 가서 돌봐 주세요`
    return '부를 짐승이 없습니다. 좋아하는 먹이를 주거나, 몰래 다가가 올라타 길들입니다'
  }
  // The one that carried one last comes first.
  const a = mine.find((q) => q.id === p.steed) ?? own ?? mine[0]
  Object.assign(a, { call: 18, stay: false, foe: null, stuck: 0 })
  if (a.st === 'rest' || a.st === 'graze') set(a, 'idle', 0)
  if (from(a) > 42) bring(w, a, p, 27)
  w.emit({ t: 'whistle', by: p.id, x: p.x, z: p.z, id: a.id })
  return null
}
/** Out of sight, but not far, on ground from which there is a way. */
function bring(w: World, a: Animal, p: Player, far: number) {
  const a0 = w.rng() * 6.283
  for (let i = 0; i < 28; i++) {
    const g = a0 + i * 2.4
    const d = far - (i % 7) * (far / 11)
    const [x, z] = [p.x + Math.sin(g) * d, p.z + Math.cos(g) * d]
    if (!w.terrain.canStand(x, z) || w.floorAt(x, z) || w.blocked(x, z)) continue
    const way = w.route('beast', x, z, p.x, p.z, 2, 2600)
    const end = way.at(-1)
    if (!end || Math.hypot(end[0] - p.x, end[1] - p.z) > 3) continue
    Object.assign(a, { x, z, tx: x, tz: z, dir: g + Math.PI, st: 'chase', t: 0 })
    return
  }
}
/** It has been whistled for: there it comes at a gallop, and whoever called gets on without waiting for it to stop. */
export function answer(w: World, a: Animal, dt: number): boolean {
  const p = w.players.find((q) => q.id === a.owner)
  a.call = Math.max(0, a.call! - dt)
  if (!p || p.dead || p.ride || p.aboard !== null || !a.call) {
    a.call = 0
    return false
  }
  const d = Math.hypot(p.x - a.x, p.z - a.z)
  if (d < girth(a) + 1.05) {
    if (!p.swim && !bound(p) && ['idle', 'eat', 'swing', 'mime'].includes(p.act.k)) w.mount(p, a)
    else a.speed = 0
    return true
  }
  // Whoever is kept waiting for too long is not looked for any longer, it simply is there.
  if (a.call < 10 && d > 14 && Math.floor(a.call) !== Math.floor(a.call + dt)) bring(w, a, p, 13)
  const R = RIDES[a.sp]!
  const v = Math.min(R.run * 1.08, Math.max(p.speed + 3.4, d * 2.2 + 2))
  if ((a.t -= dt) <= 0 || a.stuck > 0.3) {
    a.t = 0.5
    a.stuck = 0
    const clear = w.sees('beast', a.x, a.z, p.x, p.z)
    const way = clear ? [] : w.route('beast', a.x, a.z, p.x, p.z, 1.2, 4000)
    const next = way.find(([x, z]) => Math.hypot(x - a.x, z - a.z) > 1) ?? [p.x, p.z]
    ;[a.tx, a.tz] = next as [number, number]
    a.st = 'chase'
    a.detour = !clear
  }
  gallopTo(w, a, a.detour ? a.tx : p.x, a.detour ? a.tz : p.z, v, dt)
  return true
}
/** Runs like something that is glad to run: gathers speed instead of having it at once. */
function gallopTo(w: World, a: Animal, x: number, z: number, v: number, dt: number) {
  const to = turn(a.dir, Math.atan2(x - a.x, z - a.z))
  a.dir += clamp(to, -8 * dt, 8 * dt)
  const goal = v * (1 - 0.7 * clamp((Math.abs(to) - 0.4) / 1.5))
  const now = goal > a.speed ? Math.min(goal, a.speed + RIDES[a.sp]!.quick * dt) : Math.max(goal, a.speed - 24 * dt)
  const went = w.slide(a, Math.sin(a.dir) * now * dt, Math.cos(a.dir) * now * dt, SPECIES[a.sp].radius * 0.8, 'beast')
  if (went < now * dt * 0.4) a.stuck += dt
  a.speed = dt > 0 ? went / dt : 0
}

// ------------------------------------------------------------------ on a wild one

/** Onto the back of one that has never carried anybody. */
export function grab(w: World, p: Player, a: Animal) {
  if (!w.animals.includes(a)) return
  w.mount(p, a)
  Object.assign(a, { foe: null, angry: 0, cast: null, prey: null })
  p.act = { k: 'cling', t: 0, tip: 0, side: w.rng() < 0.5 ? -1 : 1, next: 1.2, calm: (a.trust ?? 0) * 0.5 }
  p.rein.run = false
  w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'alarm' })
}
/** Whether it runs or bucks at this moment. */
export const bolts = (t: number) => t % 3.3 < 1.9
/** It wants one thing, whoever sits on it another. One leans against the side it throws one to, until it is tired of it. */
export function tickCling(w: World, p: Player, c: Cling, dt: number) {
  const a = p.ride
  if (!a) {
    p.act = { k: 'idle' }
    return
  }
  const R = RIDES[a.sp]!
  c.t += dt
  if (w.mirror) {
    p.speed = lerp(p.speed, bolts(c.t) ? R.run * 0.66 : 0.4, clamp(dt * 6))
    return
  }
  const hard = R.wild[0] * (1.12 - 0.42 * c.calm) * (1 - Math.min(0.35, p.skills.tame / 280))
  if ((c.next -= dt) <= 0) {
    c.side = w.rng() < 0.65 ? -c.side : c.side
    c.next = range(w.rng, 1, 1.9) / (0.75 + 0.3 * hard)
    w.emit({ t: 'buck', by: p.id, x: p.x, z: p.z, side: c.side })
    if (w.rng() < 0.3) w.emit({ t: 'cry', sp: a.sp, x: a.x, z: a.z, mood: 'alarm' })
  }
  // For the first moments it is as surprised as they are. Whoever hangs on far to one side does not calm it.
  const force = Math.min(1, 0.35 + c.t / 2.5)
  const lean = clamp(p.input.x, -1, 1)
  c.tip += (c.side * hard * 0.5 * force + c.tip * 0.7 * force + lean * 1.3) * dt
  c.calm = Math.max(0, c.calm + (dt / R.wild[1]) * (1.2 - 1.3 * Math.abs(c.tip)) * (1 + p.skills.tame / 160))
  // It runs in arcs, stops short, and throws itself about.
  const v = bolts(c.t) ? R.run * 0.66 : 0.5
  p.dir += c.side * (bolts(c.t) ? 1.1 : 2.3) * dt
  p.rein.v = lerp(p.rein.v, v, clamp(dt * 5))
  const went = w.slide(p, Math.sin(p.dir) * p.rein.v * dt, Math.cos(p.dir) * p.rein.v * dt, 0.45, 'person')
  if (went < p.rein.v * dt * 0.6) p.dir += (a.tint > 0.5 ? 1 : -1) * 4.5 * dt
  p.speed = dt > 0 ? went / dt : 0
  p.y = lerp(p.y, w.feetY(p), clamp(dt * 18))
  Object.assign(a, { x: p.x, z: p.z, dir: p.dir, speed: p.speed, st: 'walk' })
  if (Math.abs(c.tip) >= 1) {
    const side = Math.sign(c.tip)
    unseat(w, p, side)
    a.trust = Math.max(0, Math.min(0.6, (a.trust ?? 0) + c.calm * 0.25))
    hit(w, null, p, 5 + 6 * R.wild[0], { sure: true, dot: true })
    if (p.hp > 0) put(w, p, 'air', 0.55)
    w.gain(p, 'tame', 1)
    return
  }
  if (c.calm < 1) return
  Object.assign(a, { owner: p.id, trust: 1, home: undefined, big: Math.max(a.big ?? 1, R.size), bond: Math.max(a.bond ?? 0, 12), stay: false, wind: undefined })
  Object.assign(p.rein, { vx: Math.sin(p.dir) * p.rein.v, vz: Math.cos(p.dir) * p.rein.v })
  p.act = { k: 'idle' }
  w.gain(p, 'tame', 14)
  w.emit({ t: 'fed', by: p.id, id: a.id, sp: a.sp, x: a.x, z: a.z, won: true })
}
/** Everything that has to do with sitting on an animal is over. */
export function letGo(p: Player) {
  Object.assign(p.rein, { v: 0, vx: 0, vz: 0, run: false, t: 0 })
}
