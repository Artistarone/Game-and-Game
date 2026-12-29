// The one that carries an island on its back: where it swims, whom it trusts, and what it does for them.

import { item } from './data.ts'
import { isPerson, mark, zone, type Body } from './fight.ts'
import { clamp, turn } from './rng.ts'
import { board, boatOf, floats, HULLS, hurtBoats, leaveBoat, nearSide, onBoat, place, rescue, step, tickBoat, helm, type Boat } from './sea.ts'
import type { Player, World } from './world.ts'

/** It is drawn, boarded and steered like a boat, under this number. */
export const WHALE = -7
/** Fish it takes before it lets somebody up. */
export const TRUST = 3
/** How deep it goes when it is down: only the crowns of its trees show then. */
export const SINK = 2.7
/** Where it breathes, ahead of its middle. */
export const BLOW = 7.6

/** Its way round the first island. */
const LOOP: [number, number][] = [[200, -120], [255, -300], [90, -335], [-130, -300], [-250, -190], [-245, 40], [-190, 250], [60, 270], [235, 310], [290, 90]]

export interface Whale {
  x: number
  z: number
  dir: number
  /** Which stretch of its way it is on, and its own clock. */
  at: number
  t: number
  /** 0 with only treetops above the water, 1 with its whole back dry. */
  up: number
  /** The day after which it leaves something for company again. */
  gift: number
  /** Fish it has had from each. */
  friends: Record<string, number>
  /** Until which day it shuns everyone, and until when it stays up. */
  sore: number
  calm: number
  /** Seconds until it breathes again. */
  breath: number
  /** Where somebody has left it, far from its way, and on which day. */
  left: [number, number, number] | null
}
export const newWhale = (): Whale => ({ x: 210, z: -150, dir: 0, at: 0, t: 0, up: 0, gift: 0, friends: {}, sore: 0, calm: 0, breath: 0, left: null })

export function whaleOf(w: World): Boat {
  const k = w.whale
  let b = w.boats.get(WHALE)
  if (!b) {
    // Somebody has kept something under the stones up there, long ago.
    const hold = Array(8).fill(null)
    hold[0] = { id: 'ambergris', n: 1 }
    hold[1] = { id: 'coral', n: 4 }
    hold[2] = { id: 'star', n: 1 }
    b = { id: WHALE, kind: 'whale', mat: 'oak', x: k.x, z: k.z, dir: k.dir, v: 0, hp: HULLS.whale.hp, own: 'sea', crew: HULLS.whale.seats.map(() => null), hold, paid: [], rush: 0, knock: 0, set: 0, born: w.now }
    w.boats.set(WHALE, b)
  }
  return b
}
export const trusts = (w: World, p: { id: string }) => (w.whale.friends[p.id] ?? 0) >= TRUST

/** Why it does not let somebody up. Whoever shares a catch with it wins it over. */
export function shy(w: World, p: Player): string | null {
  const k = w.whale
  if (k.sore > w.days) return '섬고래가 당신을 피해 깊이 잠겨 있습니다'
  if (k.up < 0.6) return '섬고래가 물에 잠겨 있습니다. 숨을 쉬러 올라올 때를 기다리세요'
  const n = k.friends[p.id] ?? 0
  if (n >= TRUST || p.mind) return null
  const s = p.bag.find((q) => q && !q.make && item(q.id).tags?.includes('fish'))
  if (!s) return n > 0 ? '섬고래가 더 줄 것이 없는지 기다립니다' : '섬고래가 커다란 눈으로 물끄러미 바라봅니다. 배가 고파 보입니다'
  w.take(p, s.id, 1)
  k.friends[p.id] = n + 1
  k.calm = w.now + 25
  const b = whaleOf(w)
  const [x, z] = nearSide(b, p.x, p.z)
  w.emit({ t: 'fx', k: 'splash', x, z, r: 1.5 })
  w.gain(p, 'tame', 4)
  if (n + 1 < TRUST) return '섬고래가 물고기를 받아먹고 낮게 웁니다'
  p.deeds.karma = Math.min(100, p.deeds.karma + 3)
  w.tell(`${p.name}, 섬고래와 벗이 되었다.`)
  return '섬고래가 등을 낮춥니다. 이제 올라탈 수 있습니다'
}
/** It has been struck. Whoever is on it is thrown off, and it is not seen for a day. */
export function startle(w: World, b: Boat, by: Body | null) {
  const k = w.whale
  if (k.sore > w.days) return
  k.sore = w.days + 1
  k.calm = 0
  for (const r of [...b.crew]) {
    const q = r === null ? undefined : w.body(r)
    if (!q) continue
    if (isPerson(q)) leaveBoat(w, q)
    else {
      step(w, q)
      rescue(w, q)
    }
  }
  w.emit({ t: 'fx', k: 'splash', x: b.x, z: b.z, r: 5 })
  w.emit({ t: 'spout', x: b.x, z: b.z, sad: true })
  hurtBoats(w, b.x, b.z, 7, 60, null)
  if (!by || !isPerson(by) || by.mind) return
  k.friends[by.id] = 0
  by.deeds.karma = Math.max(-100, by.deeds.karma - 8)
  w.say(by, '섬고래가 몸을 뒤틀더니 바다 깊이 사라졌습니다')
}

/** Its own way through the water, with or without somebody on its back. */
function roam(w: World, b: Boat, dt: number) {
  const k = w.whale
  // A friend who is about to go under is worth a detour.
  const lost = k.sore > w.days ? undefined : w.players.find((p) => !p.mind && !p.dead && p.swim && p.breath < 24 && trusts(w, p) && Math.hypot(p.x - b.x, p.z - b.z) < 170)
  const way = LOOP[k.at % LOOP.length]
  if (Math.hypot(way[0] - b.x, way[1] - b.z) < 16) k.at = (k.at + 1) % LOOP.length
  const off = Math.min(...LOOP.map(([x, z]) => Math.hypot(x - b.x, z - b.z)))
  if (!k.left && off > 190) k.left = [b.x, b.z, w.days]
  if (k.left && w.days > k.left[2] + 1 && !w.players.some((p) => !p.mind && Math.hypot(p.x - b.x, p.z - b.z) < 140)) {
    k.left = null
    ;[b.x, b.z] = way
  }
  const [tx, tz] = lost ? [lost.x, lost.z] : k.left ? [k.left[0] + Math.sin(k.t * 0.06) * 24, k.left[1] + Math.cos(k.t * 0.06) * 24] : way
  const was = b.dir
  // It lingers where somebody comes close to look at it.
  const met = k.up > 0.3 && w.players.some((p) => !p.mind && !p.dead && Math.hypot(...(([a, c]) => [a - p.x, c - p.z])(nearSide(b, p.x, p.z))) < 13)
  const pace = lost ? 9 : k.sore > w.days ? 4.5 : met ? 0.6 : 2.2
  b.dir += clamp(turn(b.dir, Math.atan2(tx - b.x, tz - b.z)), -0.16 * (pace / 2.2) * dt, 0.16 * (pace / 2.2) * dt)
  b.v += clamp(pace - b.v, -1.5 * dt, (lost ? 4 : 0.7) * dt)
  const [x, z] = [b.x + Math.sin(b.dir) * b.v * dt, b.z + Math.cos(b.dir) * b.v * dt]
  if (floats(w, 'whale', x, z, b.dir, b.id) || !floats(w, 'whale', b.x, b.z, was, b.id)) [b.x, b.z] = [x, z]
  else {
    // Something lies in its way: it stops, and turns off.
    b.v = Math.max(0, b.v - 5 * dt)
    b.dir = was
    const veer = was + 0.3 * dt
    if (floats(w, 'whale', b.x, b.z, veer, b.id)) b.dir = veer
  }
  place(w, b, turn(was, b.dir))
  if (lost && k.up > 0.3 && Math.hypot(...(([a, c]) => [a - lost.x, c - lost.z])(nearSide(b, lost.x, lost.z))) < 3.2) {
    if (!board(w, lost, b)) w.say(lost, '섬고래가 당신을 등에 태워 물 위로 올렸습니다')
  }
}
export function tickWhale(w: World, dt: number) {
  const k = w.whale
  const b = whaleOf(w)
  const h = HULLS.whale
  k.t += dt
  const pilot = helm(w, b)
  const taken = b.crew.some((r) => r !== null)
  // It does not go under with somebody on its back. Otherwise it comes up to breathe, and sinks again.
  const down = k.sore > w.days
  if (taken) k.calm = w.now + 14
  const up = !down && (taken || w.now < k.calm || k.t % 46 < 25)
  k.up = clamp(k.up + (up ? 0.24 : -0.24) * dt)
  if (pilot && !pilot.mind) {
    k.left = null
    tickBoat(w, b, dt)
  } else roam(w, b, dt)
  Object.assign(k, { x: b.x, z: b.z, dir: b.dir })
  k.breath -= dt
  if (k.up > 0.7 && k.breath <= 0) {
    k.breath = taken ? 26 : 17
    const [x, z] = onBoat(b, 0, BLOW)
    w.emit({ t: 'spout', x, z })
  }
  for (const p of w.players) {
    if (p.mind || p.dead) continue
    // Whoever swims where it comes up finds themselves on its back, or beside it.
    if (p.swim && k.up > 0.35) {
      const [dx, dz] = [p.x - b.x, p.z - b.z]
      const right = dx * Math.cos(b.dir) - dz * Math.sin(b.dir)
      const ahead = dx * Math.sin(b.dir) + dz * Math.cos(b.dir)
      if (Math.abs(right) < h.wide * 0.9 && Math.abs(ahead) < h.len * 0.9) {
        if (!trusts(w, p) || k.up < 0.6 || board(w, p, b)) {
          if (!trusts(w, p) || k.up > 0.9) [p.x, p.z] = onBoat(b, (right < 0 ? -1 : 1) * (h.wide + 0.7), ahead)
        } else w.say(p, '섬고래가 당신을 등에 태워 물 위로 올렸습니다')
      }
    }
    // It lets boats be, and those who keep it company it leaves something.
    if (p.aboard !== null && w.days > k.gift && k.up > 0.9 && Math.hypot(p.x - b.x, p.z - b.z) < 24) {
      k.gift = w.days + 1
      const [x, z] = onBoat(b, 0, -h.len - 3)
      w.leave(x, z, [{ id: 'ambergris', n: 1 }], '', 'grave')
      w.say(p, '섬고래가 지나간 자리에 무언가 떠올랐습니다')
      p.deeds.karma = Math.min(100, p.deeds.karma + 2)
    }
  }
}

/** Sends a column of water to a spot. It throws back whoever stands there, and puts out what burns. */
export function shower(w: World, p: Player, x: number, z: number) {
  const b = boatOf(w, p)
  if (!b) return
  const wait = 1.05
  x += Math.sin(b.dir) * b.v * wait
  z += Math.cos(b.dir) * b.v * wait
  const [hx, hz] = onBoat(b, 0, BLOW)
  mark(w, p, 'disc', x, z, 0, 3.6, 0, wait)
  w.emit({ t: 'fx', k: 'jet', x: hx, z: hz, y: w.tide() + 2.2, tx: x, tz: z, time: wait, who: p.id })
  const q = zone(w, p, 'fall', x, z, { r: 3.6, life: wait, mul: 1, el: 'frost', blow: { kind: 'frost', push: 3.4, slow: [0.4, 3], stop: true } })
  q.dmg = 38
  for (const f of w.zones) if (f.k === 'fire' && Math.hypot(f.x - x, f.z - z) < 4.6) f.life = Math.min(f.life, f.t + wait)
}
/** The tail comes down. */
export function slap(w: World, p: Player) {
  const b = boatOf(w, p)
  if (!b) return
  const [x, z] = onBoat(b, 0, -HULLS.whale.len)
  w.emit({ t: 'fx', k: 'splash', x, z, r: 4.5 })
  const q = zone(w, p, 'wave', x, z, { r: 18, life: 1.4, v: 13, mul: 1, el: 'frost', blow: { kind: 'big', push: 4, slow: [0.5, 3], stop: true } })
  q.dmg = 42
  hurtBoats(w, x, z, 15, 120, p)
}
