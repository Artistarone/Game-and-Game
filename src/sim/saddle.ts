// What one does in the saddle: strokes of one's own in passing, and what the animal under one can do.

import { SPECIES, type ItemId, type Stack } from './data.ts'
import { ahead, cone, disc, foesOf, hit, hostile, isPerson, line, onLine, power, put, rush, shoot, zone, type Blow, type Body, type Cast, type Slot } from './fight.ts'
import { RIDES, fullWind, windOf } from './rides.ts'
import { over } from './riding.ts'
import { bump, fx, stroke, sweepSteps } from './strokes.ts'
import { clamp, turn } from './rng.ts'
import type { Art } from './arts.ts'
import type { Animal, World } from './world.ts'

export type SaddleArt =
  // One's own hand, in passing.
  | 'sideCut' | 'rideSlam' | 'couch' | 'turnShot'
  // The animal's own.
  | 'hindKick' | 'swiftWind' | 'heave' | 'crownCharge' | 'prick' | 'skyStep' | 'tuskFlick' | 'berserk' | 'maul' | 'packCall' | 'frostBite' | 'snowRun'
  | 'paw' | 'bearStand' | 'runnerKick' | 'windFeet' | 'pinch' | 'venom' | 'tuskSweep' | 'trampleOn'

type Step = [number, (w: World, b: Body, c: Cast) => void]
/** From 0 at a standstill to 1 at a full gallop. */
const dash = (b: Body) => clamp((b.speed - 3) / 8.5)
const cry = (w: World, b: Body, mood: 'call' | 'attack') => { if (isPerson(b) && b.ride) w.emit({ t: 'cry', sp: b.ride.sp, x: b.x, z: b.z, mood }) }
/** Everyone in passing, but each of them only once. */
function pass(w: World, b: Body, c: Cast, r: number, half: number, dir: number, mul: number, o: Blow) {
  const reach = r + (isPerson(b) && b.ride ? SPECIES[b.ride.sp].radius * 0.6 : 0)
  for (const q of [...foesOf(w, b, b.x, b.z, reach)]) {
    if (c.seen.includes(q.id)) continue
    const d = Math.hypot(q.x - b.x, q.z - b.z)
    if (d > 1 && Math.abs(turn(dir, Math.atan2(q.x - b.x, q.z - b.z))) > half) continue
    c.seen.push(q.id)
    hit(w, b, q, power(w, b) * mul, o)
  }
}
/** Lets itself be led a little even in the middle of a charge. */
function lead(b: Body, c: Cast, dt: number, most: number) {
  if (!isPerson(b)) return
  const { x, z } = b.input
  if (Math.hypot(x, z) > 0.2) c.dir += clamp(turn(c.dir, Math.atan2(x, z)), -most * dt, most * dt)
  b.dir = c.dir
}
/** Straight into a gallop, with breath for more of it. */
function away(b: Body, share: number) {
  if (!isPerson(b) || !b.ride) return
  b.ride.wind = Math.min(fullWind(b.ride), Math.max(0, windOf(b.ride)) + fullWind(b.ride) * share)
  b.rein.run = true
}

export const SADDLE: Record<SaddleArt, Art> = {
  sideCut: {
    name: '스쳐 베기', text: '달리며 곁을 스치듯 벱니다. 빠를수록 깊이 베여, 전력으로 달리면 두 배가 넘습니다.', cd: 1.7, aim: 'way', len: 0.5, tone: 'steel',
    steps: [[0.1, (w, b, c) => fx(w, b, 'slash', { r: 3.6, time: 1.3, n: 0, dir: c.dir })], ...sweepSteps(0.12, 0.38, 6, (w, b, c) => {
      const k = dash(b)
      pass(w, b, c, 3, 1.35, c.dir, 1.05 + 1.3 * k, { kind: k > 0.45 ? 'big' : 'hit', push: 0.4 + 1.2 * k, ...(k > 0.6 ? { bleed: 0.12 } : {}) })
    })],
  },
  rideSlam: {
    name: '달려 내려치기', text: '몸을 기울여 내려칩니다. 달리던 힘이 실리면 맞은 상대가 기절합니다.', cd: 3, aim: 'way', len: 0.66, tone: 'earth',
    steps: [[0.22, (w, b, c) => fx(w, b, 'slash', { r: 3.5, time: 0.95, n: 2, dir: c.dir })], ...sweepSteps(0.24, 0.42, 5, (w, b, c) => {
      const k = dash(b)
      pass(w, b, c, 2.9, 1, c.dir, 1.35 + 1.4 * k, { kind: 'big', push: 1.4 + 2 * k, stop: true, ...(k > 0.4 ? { stun: 0.5 + 0.5 * k } : {}) })
    })],
  },
  couch: {
    name: '창 겨누기', text: '창을 겨드랑이에 끼고 내닫습니다. 창끝에 닿은 것은 모두 꿰이고, 전력으로 달리면 세 배 넘게 아픕니다.', cd: 6, aim: 'self', nose: true, len: 1.9, ride: 1.22, tone: 'steel',
    steps: [[0.05, (w, b) => { put(w, b, 'steady', 1.9); fx(w, b, 'dash', { time: 1.7, n: 1 }) }], ...sweepSteps(0.18, 1.86, 20, (w, b, c) => {
      const k = dash(b)
      for (const q of [...foesOf(w, b, ...ahead(b, 2.2), 2.4)]) {
        if (c.seen.includes(q.id) || !onLine(q, b.x, b.z, b.dir, 0.3, 4.2, 1.5)) continue
        c.seen.push(q.id)
        fx(w, b, 'thrust', { r: 4.2 })
        hit(w, b, q, power(w, b) * (1 + 2.5 * k), { kind: 'big', push: 1.5 + 3 * k, stop: true, ...(k > 0.5 ? { air: 0.65 } : {}) })
      }
    })],
  },
  turnShot: {
    name: '돌아 쏘기', text: '어느 쪽으로 달리든 몸을 돌려 화살 셋을 잇달아 쏩니다.', cd: 3, aim: 'way', range: 13, len: 1.02, tone: 'wind',
    start: (w, b, c) => {
      const q = isPerson(b) ? w.nearFoe(b, c.x, c.z, 3.4) : null
      if (q) c.foe = q.id
    },
    steps: [0.2, 0.5, 0.8].map((t): Step => [t, (w, b, c) => {
      const q = c.foe === undefined ? undefined : w.body(c.foe)
      if (q && q.hp > 0) {
        const lag = Math.hypot(q.x - b.x, q.z - b.z) / 30
        c.dir = Math.atan2(q.x + Math.sin(q.dir) * q.speed * lag * 0.8 - b.x, q.z + Math.cos(q.dir) * q.speed * lag * 0.8 - b.z)
      }
      fx(w, b, 'loose', { dir: c.dir })
      shoot(w, b, 'arrow', c.dir, { range: 13, v: 30, mul: 0.78, blow: { push: 0.4 } })
    }]),
  },
  // ------------------------------------------------------------------------- horse
  hindKick: {
    name: '뒷발차기', text: '뒤따르는 것을 두 뒷발로 걷어차 멀리 날려 보냅니다.', cd: 5, aim: 'self', beast: true, nose: true, len: 0.7, ride: 0.3, use: [0, 3], tone: 'earth',
    steps: [[0.24, (w, b) => {
      const back = b.dir + Math.PI
      fx(w, b, 'slash', { dir: back, r: 3.4, time: 0.85, n: 7 })
      cone(w, b, 3.3, 0.95, 1.7, { kind: 'big', push: 4.4, stun: 0.5, stop: true }, back)
    }]],
  },
  swiftWind: {
    name: '갈기 바람', text: '숨이 돌아오고, 한동안 바람처럼 달립니다. 그동안은 아무것도 발을 묶지 못합니다.', cd: 22, aim: 'self', beast: true, len: 0.05, tone: 'wind',
    steps: [[0, (w, b) => { b.auras = b.auras.filter((a) => a.k !== 'slow' && a.k !== 'root' && a.k !== 'chill'); put(w, b, 'haste', 4.6, 0.3); put(w, b, 'steady', 2.4); away(b, 0.7); cry(w, b, 'call'); fx(w, b, 'gust') }]],
  },
  // ------------------------------------------------------------------- the great deer
  heave: {
    name: '떠받기', text: '뿔을 아래에서 위로 쳐올려 앞에 있는 것을 띄웁니다.', cd: 4.2, aim: 'way', beast: true, nose: true, len: 0.62, ride: 0.55, use: [0, 3.4], tone: 'earth',
    steps: [[0.25, (w, b) => { stroke(w, b, 3.7, 1.05, 1.3, { kind: 'big', air: 0.75, push: 1.6, stop: true }, 7) }]],
  },
  crownCharge: {
    name: '큰뿔 돌진', text: '뿔을 낮추고 내달립니다. 걸리는 것은 모두 떠오르고, 작은 나무쯤은 넘어갑니다.', cd: 15, aim: 'way', range: 17, beast: true, nose: true, len: 1.34, use: [4, 15], tone: 'gold',
    flow: (_w, b, c, dt) => { lead(b, c, dt, 0.9); return rush(c, 0.12, 1.22, 17) },
    steps: [[0.12, (w, b) => { put(w, b, 'steady', 1.3); cry(w, b, 'attack'); fx(w, b, 'dash', { time: 1.1, n: 2 }) }], ...sweepSteps(0.16, 1.22, 14, (w, b, c) => { bump(w, b, c, 1.8, 2, { air: 0.75, push: 3.4, kind: 'big', stop: true }); fell(w, b, 14) })],
  },
  // -------------------------------------------------------------------------- deer
  prick: {
    name: '뿔 찌르기', text: '톡 튀어 나가며 뿔끝으로 찌릅니다.', cd: 2.6, aim: 'way', beast: true, nose: true, len: 0.44, use: [0, 4], tone: 'blood',
    flow: (_w, _b, c) => rush(c, 0.04, 0.2, 2.8),
    steps: [[0.16, (w, b) => { fx(w, b, 'thrust', { r: 3.4 }); line(w, b, b.x, b.z, b.dir, 3.6, 1.5, 1.45, { kind: 'big', bleed: 0.12, push: 0.8 }) }]],
  },
  skyStep: {
    name: '허공 딛기', text: '가리킨 곳으로 나무 위를 훌쩍 건너뜁니다. 내려앉는 바람에 둘레가 밀려납니다.', cd: 13, aim: 'spot', range: 15, beast: true, nose: true, len: 0.05, use: [6, 15], tone: 'wind',
    steps: [[0, (w, b, c) => {
      if (!isPerson(b) || !b.ride) return
      const [x, z] = over(w, b.x, b.z, c.dir, Math.min(15, Math.max(3, Math.hypot(c.x - b.x, c.z - b.z))), 5.4) ?? [b.x, b.z]
      const far = Math.hypot(x - b.x, z - b.z)
      b.act = { k: 'leap', t: 0, len: 0.75 + far * 0.036, sx: b.x, sz: b.z, x, z, high: 2.6 + far * 0.19, lx: 0, lz: 0 }
      b.safe = Math.max(b.safe, b.act.len * 0.9)
      b.rein.v = Math.max(b.rein.v, 7)
      cry(w, b, 'call')
      w.emit({ t: 'leap', by: b.id, on: true, x: b.x, z: b.z })
      fx(w, b, 'gust')
    }]],
  },
  // -------------------------------------------------------------------------- boar
  tuskFlick: {
    name: '엄니 후리기', text: '엄니로 모질게 후려 상처를 벌립니다.', cd: 2.6, aim: 'way', beast: true, nose: true, len: 0.46, ride: 0.6, use: [0, 3], tone: 'blood',
    steps: [[0.17, (w, b) => { stroke(w, b, 3, 1.2, 1.25, { push: 1.6, bleed: 0.14 }, 7) }]],
  },
  berserk: {
    name: '막무가내', text: '앞뒤 가리지 않고 내달립니다. 닿는 것은 모두 거푸 들이받히고, 무엇에도 멈추지 않습니다.', cd: 18, aim: 'self', beast: true, nose: true, len: 4.2, ride: 1.32, use: [0, 6], tone: 'fire',
    steps: [[0, (w, b) => { put(w, b, 'steady', 4.2); away(b, 0.6); cry(w, b, 'attack'); fx(w, b, 'shout', { r: 2.4 }) }], ...sweepSteps(0.15, 4.1, 24, (w, b, c) => {
      if (c.n++ % 5 === 0) c.seen = []
      pass(w, b, c, 1.7, 3.2, b.dir, 0.85, { kind: 'big', push: 2.2, stop: true })
      fell(w, b, 6)
    })],
  },
  // ------------------------------------------------------------------------ wolves
  maul: {
    name: '물어 흔들기', text: '달려들어 물고 흔듭니다. 깊이 물린 상대는 걸음이 느려집니다.', cd: 2.8, aim: 'way', beast: true, nose: true, len: 0.5, use: [0, 4.2], tone: 'blood',
    flow: (_w, _b, c) => rush(c, 0.03, 0.18, 3.1),
    steps: [[0.15, (w, b) => { cry(w, b, 'attack'); fx(w, b, 'slash', { r: 2.9, time: 0.7, n: 7 }); cone(w, b, 3, 0.8, 1.35, { kind: 'big', bleed: 0.18, slow: [0.32, 1.8] }) }]],
  },
  packCall: {
    name: '무리의 울음', text: '길게 울어 곁의 우리 편에게 힘과 빠른 발을 줍니다. 늑대들은 한동안 덤비지 않습니다.', cd: 24, aim: 'self', beast: true, nose: true, len: 0.95, ride: 0.35, use: [0, 9], tone: 'soul',
    steps: [[0.22, (w, b) => cry(w, b, 'call')], [0.5, (w, b) => {
      fx(w, b, 'roar', { r: 8 })
      for (const q of [...w.players, ...w.animals]) {
        if (Math.hypot(q.x - b.x, q.z - b.z) > 12 || (q !== b && (hostile(w, b, q) || (!isPerson(q) && !q.owner)))) continue
        put(w, q, 'might', 8, 0.2)
        put(w, q, 'haste', 5, 0.16)
      }
      for (const q of w.animals) if (!q.owner && (q.sp === 'wolf' || q.sp === 'frostwolf') && Math.hypot(q.x - b.x, q.z - b.z) < 26) {
        if (q.foe === b.id) q.foe = null
        q.st = 'flee'
        q.t = 5
      }
      disc(w, b, b.x, b.z, 8, 0.2, { weak: [0.25, 5], push: 0.2 })
    }]],
  },
  frostBite: {
    name: '서리 이빨', text: '물린 자리가 얼어붙습니다. 세 번 물리면 온몸이 업니다.', cd: 2.6, aim: 'way', beast: true, nose: true, len: 0.5, use: [0, 4.2], tone: 'frost',
    flow: (_w, _b, c) => rush(c, 0.03, 0.18, 3.1),
    steps: [[0.15, (w, b) => { cry(w, b, 'attack'); fx(w, b, 'slash', { r: 2.9, time: 0.7, n: 7, el: 'frost' }); cone(w, b, 3, 0.8, 1.2, { kind: 'frost', el: 'frost' }) }]],
  },
  snowRun: {
    name: '눈보라 걸음', text: '한동안 더 빨리 달리며, 지나간 자리마다 서릿발을 세웁니다. 뒤쫓는 것은 발이 묶입니다.', cd: 19, aim: 'self', beast: true, nose: true, len: 4, ride: 1.24, use: [0, 8], tone: 'frost',
    steps: [[0, (w, b) => { away(b, 0.5); fx(w, b, 'nova', { r: 3, el: 'frost' }) }], ...sweepSteps(0.1, 3.9, 12, (w, b) => { zone(w, b, 'frost', ...ahead(b, -0.8), { r: 2.3, life: 3.2, tick: 0.5, mul: 0.2, blow: { kind: 'frost', slow: [0.45, 1], push: 0 } }) })],
  },
  // -------------------------------------------------------------------------- bear
  paw: {
    name: '앞발 후리기', text: '양 앞발로 번갈아 후려칩니다.', cd: 2.8, aim: 'way', beast: true, nose: true, len: 0.82, ride: 0.45, use: [0, 3.4], tone: 'blood',
    steps: [[0.2, (w, b) => { stroke(w, b, 3.5, 1.15, 0.95, { push: 0.4, bleed: 0.08 }, 7) }], [0.52, (w, b) => { stroke(w, b, 3.5, 1.15, 1.15, { kind: 'big', push: 2.2, bleed: 0.08, stop: true }, 8) }]],
  },
  bearStand: {
    name: '일어서서 울부짖기', text: '뒷발로 일어서서 울부짖어 상대의 힘을 빼고, 온 무게로 내려앉습니다.', cd: 18, aim: 'self', beast: true, nose: true, len: 1.4, ride: 0, use: [0, 4], tone: 'soul',
    steps: [[0.05, (w, b) => { put(w, b, 'steady', 1.4) }], [0.42, (w, b) => { cry(w, b, 'attack'); fx(w, b, 'roar', { r: 7.5 }); zone(w, b, 'wave', b.x, b.z, { r: 7.5, life: 0.4, v: 19, mul: 0.4, blow: { slow: [0.45, 3], weak: [0.3, 6], stop: true } }) }], [1, (w, b) => {
      const [x, z] = ahead(b, 1.7)
      fx(w, b, 'slam', { x, z, r: 3.7 })
      disc(w, b, x, z, 3.7, 1.9, { kind: 'big', stun: 1, push: 1.4 })
    }]],
  },
  // ------------------------------------------------------------------------ runner
  runnerKick: {
    name: '걷어차기', text: '긴 다리로 내질러 날려 보냅니다.', cd: 2.6, aim: 'way', beast: true, nose: true, len: 0.48, ride: 0.6, use: [0, 3.2], tone: 'wind',
    steps: [[0.17, (w, b) => { stroke(w, b, 3.3, 0.9, 1.35, { kind: 'big', push: 3.8, stop: true }, 7) }]],
  },
  windFeet: {
    name: '바람 발', text: '발이 땅에 닿지 않는 듯 달립니다. 처음 한순간은 무엇도 맞히지 못합니다.', cd: 17, aim: 'self', beast: true, len: 0.05, use: [6, 20], tone: 'wind',
    steps: [[0, (w, b) => { if (isPerson(b)) b.safe = Math.max(b.safe, 0.9); put(w, b, 'haste', 3.4, 0.42); away(b, 0.5); fx(w, b, 'blink', { time: 0.5 }); fx(w, b, 'gust') }]],
  },
  // ---------------------------------------------------------------------- scorpion
  pinch: {
    name: '집게로 붙들기', text: '두 집게로 집어 그 자리에 붙들어 둡니다.', cd: 3.4, aim: 'way', beast: true, nose: true, len: 0.52, ride: 0.5, use: [0, 3], tone: 'earth',
    steps: [[0.2, (w, b) => { stroke(w, b, 3.3, 1, 1.1, { root: 1, slow: [0.3, 2] }, 7) }]],
  },
  venom: {
    name: '독침', text: '꼬리를 어느 쪽으로든 내리꽂습니다. 독은 오래 남아 힘을 뺍니다.', cd: 7, aim: 'way', range: 7, beast: true, len: 0.62, ride: 0.8, use: [0, 6], tone: 'life',
    steps: [[0.26, (w, b, c) => { fx(w, b, 'thrust', { r: 6.6, dir: c.dir }); line(w, b, b.x, b.z, c.dir, 6.6, 1.5, 1.7, { kind: 'big', bleed: 0.26, weak: [0.25, 6] }) }]],
  },
  // ----------------------------------------------------------------------- mammoth
  tuskSweep: {
    name: '엄니 쓸기', text: '엄니를 크게 휘둘러 앞을 쓸어 버립니다.', cd: 4, aim: 'way', beast: true, nose: true, len: 0.86, ride: 0.5, use: [0, 4.4], tone: 'earth',
    steps: [[0.36, (w, b) => { stroke(w, b, 5, 1.2, 1.2, { kind: 'big', push: 4.6, stop: true }, 7) }]],
  },
  trampleOn: {
    name: '짓밟으며 나아가기', text: '땅을 울리며 나아갑니다. 발아래 있는 것은 짓밟히고, 작은 나무는 쓰러집니다.', cd: 18, aim: 'self', beast: true, nose: true, len: 3.4, ride: 1.4, use: [0, 6], tone: 'gold',
    steps: [[0, (w, b) => { put(w, b, 'steady', 3.4); away(b, 0.4); cry(w, b, 'attack') }], ...sweepSteps(0.3, 3.3, 8, (w, b) => {
      const [x, z] = ahead(b, 1)
      fx(w, b, 'slam', { x, z, r: 3.3 })
      disc(w, b, x, z, 3.3, 0.7, { kind: 'big', stun: 0.35, push: 1.2, stop: true })
      fell(w, b, 40)
    })],
  },
}
/** The heavy ones do not go round every tree. What gives way is felled, and lies there for whoever wants it. */
function fell(w: World, b: Body, n: number) {
  if (isPerson(b) && !w.mirror) w.ram(b, n)
}

const HAND: Partial<Record<ItemId, SaddleArt | 'orb' | 'torchSwing'>> = { sword: 'sideCut', twin: 'sideCut', axe: 'sideCut', hammer: 'rideSlam', pick: 'rideSlam', spear: 'couch', bow: 'turnShot', staff: 'orb', torch: 'torchSwing' }
/** In the saddle one strikes in passing with what is in the hand, and the rest is up to the animal. */
export function saddleArt(a: Animal, hand: Stack | null, slot: 'q' | 'w' | 'e' | Slot): SaddleArt | 'orb' | 'torchSwing' | 'kick' | null {
  if (slot === 'q') return (hand && HAND[hand.id]) ?? 'kick'
  return RIDES[a.sp]?.arts[slot === 'w' ? 0 : 1] as SaddleArt ?? null
}
