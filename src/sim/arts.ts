// What fighters can do. Nobody studies these: the thing in the hand and the things one wears carry them.
// All names and texts of the arts live here. A number like 1.2 is a share of a plain blow.

import { range } from './rng.ts'
import { statsOf, type GearSlot, type ItemId, type Stack } from './data.ts'
import {
  ahead, aura, breakCast, cone, disc, elementOf, fly, foesOf, heal, hit, hostile, isPerson, landing, line, mark, maxHp, off, power, put, rush, shoot, zone,
  type Blow, type Body, type Cast, type Element, type Slot,
} from './fight.ts'
import { wakeStones } from './animals.ts'
import { boatOf, burnAt, gnaw, type BoatKind } from './sea.ts'
import { shower, slap } from './whale.ts'
import type { Animal, Player, World } from './world.ts'

export type ArtId =
  // The hand.
  | 'cutIn' | 'parry' | 'moonfall' | 'twice' | 'shadow' | 'petals' | 'shove' | 'tremor' | 'rift' | 'pierce' | 'harpoon' | 'gallop'
  | 'chop' | 'boomerang' | 'whirl' | 'fan' | 'hopShot' | 'arrowRain' | 'orb' | 'ripple' | 'firePillar' | 'iceField' | 'lightning' | 'soulWalk' | 'meteor' | 'haze' | 'sunrise'
  | 'jabs' | 'kick' | 'grit' | 'torchSwing' | 'scatter' | 'flare'
  // What one wears.
  | 'breathe' | 'hide' | 'lightFeet' | 'beastBlood' | 'brace' | 'drink' | 'deftHands' | 'howlMask' | 'resolve' | 'firstLight' | 'glide'
  // Beasts and stones.
  | 'bite' | 'howl' | 'gore' | 'toss' | 'antlers' | 'stamp' | 'claws' | 'pounce' | 'bearRoar'
  | 'slab' | 'pound' | 'rings' | 'hail' | 'gaze' | 'summon' | 'bump'
  // Those across the sea.
  | 'talons' | 'pincer' | 'sting' | 'dive' | 'gulp' | 'spit' | 'sandBreath' | 'tusks' | 'trample' | 'stampede' | 'lunge'
  | 'snowball' | 'crush' | 'frostBreath' | 'iceRain' | 'leapCrush' | 'whiteout'
  | 'rootSnare' | 'rootLine' | 'trunkSlam' | 'hornSweep' | 'sunCharge' | 'sunfall' | 'daybreak' | 'noon'
  // Ships.
  | 'whaler' | 'fullSail' | 'firepots' | 'paddle' | 'spray' | 'surge' | 'fluke'

export interface Art {
  name: string
  text: string
  /** Seconds until it can be used again. */
  cd: number
  /** What the pointer decides: nothing, a direction, or a spot. */
  aim: 'self' | 'way' | 'spot'
  range?: number
  len: number
  /** Share of the usual pace that is kept while it lasts. None means one stands still. */
  move?: number
  /** A bar shows until this moment, and a hard knock before it breaks the art off. */
  bar?: number
  /** Can be used while stunned. */
  free?: boolean
  /** How far away the other should be for someone who fights by himself. */
  use?: [number, number]
  /** A better moment than any other. */
  when?: 'hurt' | 'bound' | 'crowd' | 'start'
  /** How long a beast needs to gather itself afterwards. */
  rest?: number
  /** Colour of its button. */
  tone: 'steel' | 'blood' | 'earth' | 'wind' | 'life' | 'gold' | Element
  start?: (w: World, b: Body, c: Cast) => void
  steps?: [number, (w: World, b: Body, c: Cast) => void][]
  flow?: (w: World, b: Body, c: Cast, dt: number) => [number, number] | null
  done?: (w: World, b: Body, c: Cast) => void
}

type FxOptions = { r?: number; n?: number; el?: Element; tx?: number; tz?: number; dir?: number; x?: number; z?: number; time?: number }
const fx = (w: World, b: Body, k: string, o: FxOptions = {}) => w.emit({ t: 'fx', k, who: b.id, x: b.x, z: b.z, dir: b.dir, ...o })
/** A stroke that can be seen: a crescent of the given reach and half angle. `n` turns it over. */
const stroke = (w: World, b: Body, r: number, half: number, mul: number, blow: Blow = {}, n = 0) => {
  fx(w, b, 'slash', { r, time: half, n, ...(blow.el && { el: blow.el }) })
  return cone(w, b, r, half, mul, blow)
}
const calm = (b: Body, own: string) => {
  for (const k in b.cds) if (k !== own) b.cds[k] *= 0.6
}
/** Spots around whoever stands near, for things that fall from above. */
const scatterAt = (w: World, b: Body, n: number, r: number, f: (x: number, z: number, i: number) => void) => {
  const list = [...foesOf(w, b, b.x, b.z, 17)].filter(isPerson)
  for (let i = 0; i < n; i++) {
    const q = list[i % Math.max(1, list.length)]
    const a = w.rng() * 6.283
    const d = i < list.length ? 0.3 : range(w.rng, 1.5, r)
    const [x, z] = q ? [q.x + Math.sin(a) * d, q.z + Math.cos(a) * d] : [b.x + Math.sin(a) * range(w.rng, 3, 9), b.z + Math.cos(a) * range(w.rng, 3, 9)]
    f(x, z, i)
  }
}

export const ARTS: Record<ArtId, Art> = {
  // ------------------------------------------------------------------------ sword
  cutIn: {
    name: '파고들기', text: '앞으로 파고들며 벱니다. 맞히면 기세가 하나 쌓입니다. 기세는 셋까지, 쌓일수록 손과 발이 빨라집니다.', cd: 3, aim: 'way', len: 0.42, use: [0, 4.4], tone: 'steel',
    flow: (_w, _b, c) => rush(c, 0, 0.17, 3.6),
    steps: [[0, (w, b) => fx(w, b, 'dash', { time: 0.17 })], [0.15, (w, b) => {
      if (stroke(w, b, 2.6, 1.15, 1.15, { kind: 'big' }).length) put(w, b, 'quick', 6, 0.1, { max: 3 })
    }]],
  },
  parry: {
    name: '받아치기', text: '잠깐 동안 앞에서 오는 것을 전부 막습니다. 가까이에서 친 상대는 되받아 기절시키고, 기세가 하나 쌓입니다.', cd: 9, aim: 'way', len: 0.95, use: [0, 3], tone: 'gold',
    steps: [[0.04, (w, b) => { put(w, b, 'guard', 0.85, 1) }]],
    done: (_w, b) => off(b, 'guard'),
  },
  moonfall: {
    name: '달내림', text: '뛰어올라 떨어지며 벱니다. 쌓은 기세를 모두 써서 더 세게 내려치고, 셋이면 칼바람이 앞으로 뻗어 나갑니다.', cd: 12, aim: 'spot', range: 8, len: 0.9, use: [2, 8], tone: 'steel',
    start: (w, b, c) => { ;[c.x, c.z] = landing(w, b, c.x, c.z, 8); c.n = aura(b, 'quick')?.n ?? 0 },
    flow: (_w, b, c) => { fly(b, c, 0.1, 0.52); return null },
    steps: [[0.1, (w, b, c) => { if (isPerson(b)) b.safe = 0.3; fx(w, b, 'leap', { tx: c.x, tz: c.z, time: 0.42 }) }], [0.54, (w, b, c) => {
      off(b, 'quick')
      fx(w, b, 'slam', { r: 3, n: c.n })
      disc(w, b, b.x, b.z, 3, [1.6, 2.2, 2.9, 3.7][c.n], { kind: 'big', push: 1.2, stop: true })
      if (c.n === 3) shoot(w, b, 'crescent', c.dir, { range: 9, v: 19, mul: 1.1, r: 1.2, pierce: true, blow: { push: 1.2 } })
    }]],
  },
  // ------------------------------------------------------------------- twin swords
  twice: {
    name: '두 번 베기', text: '한 걸음 나아가며 엇갈려 벱니다. 상처가 벌어져 피가 납니다. 출혈은 셋까지 쌓입니다.', cd: 2.6, aim: 'way', len: 0.42, use: [0, 3], tone: 'blood',
    flow: (_w, _b, c) => rush(c, 0.04, 0.2, 1.4),
    steps: [[0.1, (w, b) => { stroke(w, b, 2.5, 1.2, 0.62) }], [0.25, (w, b) => { stroke(w, b, 2.5, 1.2, 0.62, { bleed: 0.2 }, 1) }]],
  },
  shadow: {
    name: '그림자 걸음', text: '맞지 않는 몸이 되어 상대를 지나치며 벱니다.', cd: 7, aim: 'way', len: 0.34, use: [2, 6], tone: 'wind',
    flow: (_w, _b, c) => rush(c, 0, 0.2, 6.2),
    steps: [[0, (w, b) => { if (isPerson(b)) b.safe = 0.32; fx(w, b, 'blink', { time: 0.2 }) }], [0.2, (w, b, c) => {
      const d = Math.hypot(b.x - c.sx, b.z - c.sz)
      line(w, b, c.sx, c.sz, c.dir, d + 0.8, 1.7, 1.1, { kind: 'big', push: 0.1, bleed: 0.12 })
      fx(w, b, 'cutline', { x: c.sx, z: c.sz, dir: c.dir, r: d + 0.8 })
    }]],
  },
  petals: {
    name: '꽃보라', text: '춤추듯 돌며 여덟 번 벱니다. 마지막 칼이 벌어진 상처를 한꺼번에 터뜨립니다.', cd: 14, aim: 'self', len: 1.72, move: 0.75, use: [0, 2.8], tone: 'blood',
    steps: [...Array.from({ length: 8 }, (_, i): [number, (w: World, b: Body, c: Cast) => void] => [0.14 + i * 0.19, (w, b) => {
      fx(w, b, 'whirl', { r: 2.9, n: i })
      disc(w, b, b.x, b.z, 2.9, 0.42, { push: 0.05 })
    }]), [1.62, (w, b) => {
      fx(w, b, 'whirl', { r: 3.4, n: 9 })
      for (const q of [...foesOf(w, b, b.x, b.z, 3.4)]) {
        const cut = aura(q, 'bleed')
        hit(w, b, q, power(w, b) * (0.7 + 0.6 * (cut?.n ?? 0)), { kind: cut ? 'big' : 'hit', push: 1.6, at: b })
        off(q, 'bleed')
      }
    }]],
  },
  // ----------------------------------------------------------------------- hammer
  shove: {
    name: '밀어치기', text: '크게 휘둘러 앞에 있는 것을 멀리 날려 보냅니다.', cd: 4, aim: 'way', len: 0.64, use: [0, 3.2], tone: 'earth',
    steps: [[0.27, (w, b) => { stroke(w, b, 3.4, 1.05, 1.2, { kind: 'big', push: 3.2, stop: true }, 2) }]],
  },
  tremor: {
    name: '땅울림', text: '땅을 내리쳐 물결을 일으킵니다. 닿은 상대는 느려지고, 하려던 일이 끊깁니다.', cd: 9, aim: 'self', len: 0.74, use: [0, 4.4], when: 'crowd', tone: 'earth',
    steps: [[0.36, (w, b) => {
      const [x, z] = ahead(b, 1.1)
      fx(w, b, 'slam', { x, z, r: 2 })
      zone(w, b, 'wave', x, z, { r: 5.2, life: 0.4, v: 13, mul: 0.95, blow: { slow: [0.45, 3], stop: true, push: 0.4 } })
    }]],
  },
  rift: {
    name: '땅가르기', text: '힘을 모아 내리치면 땅이 갈라지며 바위가 줄지어 솟습니다. 맞은 상대는 공중으로 떠오릅니다.', cd: 15, aim: 'way', range: 11, len: 1.05, use: [1, 9], tone: 'earth',
    steps: [[0.52, (w, b) => {
      const [x, z] = ahead(b, 1.3)
      fx(w, b, 'slam', { x, z, r: 2.2 })
      zone(w, b, 'quake', x, z, { r: 10.5, w: 2.5, v: 25, life: 0.5, mul: 2.6, blow: { kind: 'big', air: 0.85, stop: true, push: 0.6 } })
    }]],
  },
  // ------------------------------------------------------------------------ spear
  pierce: {
    name: '꿰뚫기', text: '길게 찔러 줄지어 선 것을 모두 꿰뚫습니다. 맞히면 겨눔이 쌓여 다음 창끝이 매서워집니다.', cd: 3, aim: 'way', len: 0.4, use: [0, 5], tone: 'steel',
    flow: (_w, _b, c) => rush(c, 0.05, 0.16, 0.9),
    steps: [[0.15, (w, b) => {
      fx(w, b, 'thrust', { r: 5.4 })
      if (line(w, b, b.x, b.z, b.dir, 5.4, 1.1, 1.25, { kind: 'big' }).length) put(w, b, 'might', 6, 0.09, { max: 3 })
    }]],
  },
  harpoon: {
    name: '작살', text: '밧줄 묶은 창을 던져 맞은 상대를 앞으로 끌어옵니다.', cd: 10, aim: 'way', range: 11, len: 0.5, use: [4, 10], tone: 'wind',
    steps: [[0.16, (w, b, c) => { shoot(w, b, 'spear', c.dir, { range: 11, v: 27, mul: 0.95, r: 0.45, blow: { pull: 1.8, root: 0.9, stop: true } }) }]],
  },
  gallop: {
    name: '돌진', text: '창을 겨누고 내달립니다. 부딪힌 상대는 떠오르고, 멈추는 자리에서 한 번 더 휩씁니다.', cd: 14, aim: 'way', range: 11, len: 0.98, use: [3, 10], tone: 'wind',
    flow: (w, b, c) => {
      if (c.t > 0.7) return null
      const v = rush(c, 0.08, 0.7, 11.5)
      if (v) for (const q of foesOf(w, b, ...ahead(b, 1), 1.3)) {
        if (c.seen.includes(q.id)) continue
        c.seen.push(q.id)
        hit(w, b, q, power(w, b) * 1.7, { kind: 'big', air: 0.7, push: 2.6, stop: true })
      }
      return v
    },
    steps: [[0.08, (w, b) => { put(w, b, 'steady', 0.7); fx(w, b, 'dash', { time: 0.62, n: 1 }) }], [0.78, (w, b) => { stroke(w, b, 3.4, 1.5, 1.1, { push: 1.6 }, 1) }]],
  },
  // -------------------------------------------------------------------------- axe
  chop: {
    name: '찍어 베기', text: '어깨로 넘겨 크게 찍습니다. 깊은 상처에서 피가 멎지 않습니다. 출혈은 셋까지 쌓입니다.', cd: 3, aim: 'way', len: 0.52, use: [0, 2.7], tone: 'blood',
    steps: [[0.22, (w, b) => { stroke(w, b, 2.9, 1.15, 1.05, { kind: 'big', bleed: 0.16 }, 1) }]],
  },
  boomerang: {
    name: '도끼 던지기', text: '도끼를 던집니다. 날아갔다 돌아오며 두 번 베고, 맞은 상대는 느려집니다.', cd: 8, aim: 'way', range: 8.5, len: 0.42, use: [2, 8], tone: 'steel',
    steps: [[0.17, (w, b, c) => { shoot(w, b, 'axe', c.dir, { range: 8.5, v: 17, mul: 0.85, r: 0.7, pierce: true, back: true, blow: { slow: [0.35, 2], bleed: 0.08 } }) }]],
  },
  whirl: {
    name: '소용돌이', text: '도끼를 휘두르며 돕니다. 걸으면서 돌 수 있고, 벨 때마다 체력이 조금 돌아옵니다.', cd: 16, aim: 'self', len: 2.55, move: 0.9, use: [0, 2.9], when: 'crowd', tone: 'blood',
    steps: Array.from({ length: 7 }, (_, i): [number, (w: World, b: Body, c: Cast) => void] => [0.2 + i * 0.35, (w, b) => {
      fx(w, b, 'whirl', { r: 3, n: 10 + i })
      disc(w, b, b.x, b.z, 3, 0.62, { leech: 0.25, push: 0.15 })
    }]),
  },
  // -------------------------------------------------------------------------- bow
  fan: {
    name: '세 갈래 화살', text: '화살 셋을 부채처럼 펼쳐 쏩니다. 가까울수록 많이 맞습니다.', cd: 3.6, aim: 'way', range: 10, len: 0.5, use: [0, 9], tone: 'wind',
    steps: [[0.26, (w, b, c) => { fx(w, b, 'loose'); for (const k of [-0.2, 0, 0.2]) shoot(w, b, 'arrow', c.dir + k, { range: 10.5, v: 27, mul: 0.85, blow: { push: 0.5 } }) }]],
  },
  hopShot: {
    name: '물러쏘기', text: '뒤로 뛰며 쏩니다. 맞은 상대는 발이 느려집니다.', cd: 8, aim: 'way', len: 0.52, use: [0, 4.5], tone: 'wind',
    flow: (_w, _b, c) => rush(c, 0.04, 0.34, -5.2),
    steps: [[0.04, (w, b) => { if (isPerson(b)) b.safe = 0.3; fx(w, b, 'hop') }], [0.16, (w, b, c) => { shoot(w, b, 'arrow', c.dir, { range: 11, v: 29, mul: 1, blow: { slow: [0.5, 2.2], push: 1, stop: true } }) }]],
  },
  arrowRain: {
    name: '화살비', text: '하늘로 쏘아 올린 화살이 정한 자리에 쏟아집니다.', cd: 15, aim: 'spot', range: 12.5, len: 0.75, bar: 0.45, use: [3, 12], when: 'crowd', tone: 'wind',
    steps: [[0.45, (w, b, c) => { fx(w, b, 'loft', { tx: c.x, tz: c.z }); zone(w, b, 'rain', c.x, c.z, { r: 3.5, life: 2.7, tick: 0.36, wait: 0.35, mul: 0.5, blow: { slow: [0.3, 0.7], push: 0 } }) }]],
  },
  // ------------------------------------------------------------------------ staff
  orb: {
    name: '던지는 빛', text: '지팡이에 물린 돌의 힘을 쏩니다. 부딪히면 터집니다. 불은 태우고, 서리는 셋이 쌓이면 얼리고, 벼락은 옆으로 튀고, 넋은 체력을 가져옵니다.', cd: 2.8, aim: 'way', range: 12, len: 0.42, use: [0, 11], tone: 'gold',
    steps: [[0.17, (w, b, c) => { shoot(w, b, 'orb', c.dir, { range: 12, v: 18, mul: 1.2, r: 0.4, boom: 1.9, el: c.el, blow: { kind: c.el } }) }]],
  },
  ripple: {
    name: '밀어내는 숨', text: '몸에서 힘이 터져 나와 둘레의 것을 밀어냅니다.', cd: 10, aim: 'self', len: 0.5, use: [0, 3.4], tone: 'gold',
    steps: [[0.15, (w, b, c) => { fx(w, b, 'nova', { r: 4.6, el: c.el }); disc(w, b, b.x, b.z, 4.6, 0.85, { kind: c.el, el: c.el, push: 2.8, stop: true }) }]],
  },
  firePillar: {
    name: '불기둥', text: '불의 소용돌이가 일어나 앞으로 천천히 나아가며 모두 태웁니다.', cd: 17, aim: 'spot', range: 10.5, len: 0.85, bar: 0.5, use: [2, 10], tone: 'fire',
    steps: [[0.5, (w, b, c) => { zone(w, b, 'tornado', c.x, c.z, { r: 2.4, life: 3.8, tick: 0.4, v: 1.5, dir: c.dir, mul: 0.62, el: 'fire', blow: { kind: 'fire', push: 0 } }) }]],
  },
  iceField: {
    name: '얼음밭', text: '정한 자리에서 얼음 기둥이 솟아 상대를 가둡니다. 언 땅은 한동안 발을 붙잡습니다.', cd: 17, aim: 'spot', range: 10.5, len: 0.85, bar: 0.45, use: [2, 10], tone: 'frost',
    steps: [[0.45, (w, b, c) => {
      fx(w, b, 'spikes', { x: c.x, z: c.z, r: 3.7, el: 'frost' })
      for (const q of disc(w, b, c.x, c.z, 3.7, 1.7, { kind: 'frost', push: 0.1, stop: true })) if (q.hp > 0 && !aura(q, 'steady')) { put(w, q, 'ice', isPerson(q) ? 1.5 : 2.2, 0, { by: b.id }); breakCast(w, q) }
      zone(w, b, 'frost', c.x, c.z, { r: 3.7, life: 3.4, tick: 0.5, mul: 0.16, blow: { kind: 'frost', slow: [0.4, 0.8], push: 0 } })
    }]],
  },
  lightning: {
    name: '벼락', text: '정한 자리 둘레의 상대에게 벼락이 여섯 번 떨어집니다.', cd: 17, aim: 'spot', range: 11.5, len: 0.8, bar: 0.45, use: [2, 11], tone: 'storm',
    steps: [[0.45, (w, b, c) => { zone(w, b, 'storm', c.x, c.z, { r: 4.6, life: 1.7, tick: 0.29, mul: 1, el: undefined, blow: { kind: 'storm', stun: 0.35, stop: true, push: 0.2 } }) }]],
  },
  soulWalk: {
    name: '넋걷이', text: '몸 둘레에 넋이 맴돌며 가까이 있는 것의 기운을 거두어 옵니다. 걸으면서 쓸 수 있습니다.', cd: 17, aim: 'self', len: 0.55, use: [0, 4], tone: 'soul',
    steps: [[0.3, (w, b) => { fx(w, b, 'nova', { r: 4.6, el: 'soul' }); zone(w, b, 'drain', b.x, b.z, { r: 4.6, life: 4.6, tick: 0.5, mul: 0.42, blow: { kind: 'soul', leech: 0.6, push: 0, slow: [0.2, 0.8] } }) }]],
  },
  meteor: {
    name: '별똥별', text: '하늘에서 별을 끌어내립니다. 떨어지는 데 시간이 걸리지만, 그 자리에 남는 것은 없습니다.', cd: 20, aim: 'spot', range: 13, len: 0.95, bar: 0.55, use: [3, 12], tone: 'star',
    steps: [[0.55, (w, b, c) => { mark(w, b, 'disc', c.x, c.z, 0, 4.4, 0, 1.15); zone(w, b, 'fall', c.x, c.z, { r: 4.4, life: 1.15, mul: 4.4, el: 'star', blow: { kind: 'star', air: 0.9, push: 2.2, stop: true } }) }]],
  },
  haze: {
    name: '달안개', text: '정한 자리에 달빛 어린 안개를 깝니다. 우리 편은 그 안에서 숨을 고르고 눈에 띄지 않으며, 상대는 느려지고 기운이 빠집니다.', cd: 18, aim: 'spot', range: 10.5, len: 0.7, bar: 0.4, use: [0, 9], when: 'hurt', tone: 'moon',
    steps: [[0.4, (w, b, c) => { fx(w, b, 'nova', { x: c.x, z: c.z, r: 4.8, el: 'moon' }); zone(w, b, 'haze', c.x, c.z, { r: 4.8, life: 6.5, tick: 0.5, mul: 0.2, el: 'moon', blow: { kind: 'moon', slow: [0.35, 0.9], push: 0 } }) }]],
  },
  sunrise: {
    name: '해맞이', text: '정한 자리에서 작은 해가 떠오릅니다. 높이 뜰수록 넓고 뜨겁게 비춥니다. 숨은 것이 드러납니다.', cd: 18, aim: 'spot', range: 11, len: 0.8, bar: 0.5, use: [2, 11], tone: 'sun',
    steps: [[0.5, (w, b, c) => { fx(w, b, 'nova', { x: c.x, z: c.z, r: 3, el: 'sun' }); zone(w, b, 'sun', c.x, c.z, { r: 4.4, life: 3.8, tick: 0.4, mul: 0.4, el: 'sun', blow: { kind: 'sun', push: 0.05 } }) }]],
  },
  // ------------------------------------------------------------------ hands and torch
  jabs: {
    name: '연타', text: '주먹을 세 번 내지릅니다. 마지막 주먹이 가장 무겁습니다.', cd: 2.6, aim: 'way', len: 0.6, use: [0, 1.8], tone: 'life',
    flow: (_w, _b, c) => rush(c, 0.02, 0.4, 1),
    steps: [[0.1, (w, b) => { stroke(w, b, 1.9, 0.8, 0.6, {}, 4) }], [0.25, (w, b) => { stroke(w, b, 1.9, 0.8, 0.6, {}, 5) }], [0.44, (w, b) => { stroke(w, b, 2, 0.8, 1.2, { kind: 'big', push: 1.2 }, 4) }]],
  },
  kick: {
    name: '걷어차기', text: '힘껏 차서 밀어내고, 하려던 일을 끊습니다.', cd: 6, aim: 'way', len: 0.46, use: [0, 2], tone: 'earth',
    steps: [[0.18, (w, b) => { fx(w, b, 'kick'); cone(w, b, 2.3, 0.8, 1.1, { kind: 'big', push: 3.6, stop: true }) }]],
  },
  grit: {
    name: '악으로 버티기', text: '묶이거나 기절해도 쓸 수 있습니다. 몸을 추스르고 한동안 힘이 납니다.', cd: 20, aim: 'self', len: 0.45, free: true, when: 'bound', tone: 'life',
    steps: [[0.05, (w, b) => { off(b, 'stun', 'ice', 'root', 'slow', 'chill', 'weak'); put(w, b, 'might', 6, 0.35); heal(w, b, 20); fx(w, b, 'shout', { r: 2 }) }]],
  },
  torchSwing: {
    name: '불 휘두르기', text: '불길을 크게 휘둘러 옮겨 붙입니다.', cd: 3, aim: 'way', len: 0.46, use: [0, 2.6], tone: 'fire',
    steps: [[0.18, (w, b) => { fx(w, b, 'slash', { r: 2.8, time: 1.1, n: 6, el: 'fire' }); cone(w, b, 2.8, 1.1, 1.2, { kind: 'fire', burn: 0.3 }) }]],
  },
  scatter: {
    name: '불씨 뿌리기', text: '불씨를 던져 땅에 불을 놓습니다. 짐승은 다가오지 못합니다.', cd: 9, aim: 'spot', range: 6.5, len: 0.45, use: [1, 6], tone: 'fire',
    steps: [[0.18, (w, b, c) => { zone(w, b, 'fire', c.x, c.z, { r: 2, life: 5, tick: 0.5, wait: 0.2, mul: 0.7, blow: { kind: 'fire', push: 0, burn: 0.15 } }) }]],
  },
  flare: {
    name: '화르륵', text: '횃불을 크게 일으켜 둘레를 태웁니다. 짐승은 달아납니다.', cd: 15, aim: 'self', len: 0.6, use: [0, 3.6], when: 'crowd', tone: 'fire',
    steps: [[0.22, (w, b) => { fx(w, b, 'nova', { r: 4.4, el: 'fire' }); disc(w, b, b.x, b.z, 4.4, 1.8, { kind: 'fire', burn: 0.2, push: 2.2, weak: [0.3, 4] }) }]],
  },

  // ------------------------------------------------------------------ what one wears
  breathe: {
    name: '숨 고르기', text: '가만히 서서 숨을 고르면 체력이 돌아옵니다. 움직이면 그칩니다.', cd: 24, aim: 'self', len: 2.6, when: 'hurt', tone: 'life',
    steps: [[0.1, (w, b) => { put(w, b, 'mend', 2.6, 13); fx(w, b, 'mend') }]],
    done: () => {},
  },
  hide: {
    name: '숨죽이기', text: '풀처럼 몸을 낮춥니다. 치거나 맞기 전까지 짐승도 사람도 알아보지 못합니다. 걸음은 느려집니다.', cd: 20, aim: 'self', len: 0.5, tone: 'wind',
    steps: [[0.25, (w, b) => {
      put(w, b, 'hidden', 9)
      fx(w, b, 'vanish')
      for (const a of w.animals) if (a.foe === b.id && !a.cast) a.foe = null
      for (const p of w.players) if (p.mind?.foe === b.id) p.mind.foe = null
    }]],
  },
  lightFeet: {
    name: '가벼운 발', text: '한동안 발이 빨라지고, 구르기를 바로 다시 할 수 있습니다.', cd: 14, aim: 'self', len: 0.05, move: 1, when: 'start', tone: 'wind',
    steps: [[0, (w, b) => { put(w, b, 'haste', 4, 0.4); off(b, 'slow', 'root', 'chill'); if (isPerson(b)) b.rollWait = 0; fx(w, b, 'gust') }]],
  },
  beastBlood: {
    name: '짐승의 피', text: '한동안 더 세게 치고, 치는 만큼 체력이 돌아옵니다.', cd: 22, aim: 'self', len: 0.5, when: 'start', tone: 'blood',
    steps: [[0.2, (w, b) => { put(w, b, 'might', 7, 0.25); put(w, b, 'leech', 7, 0.2); fx(w, b, 'shout', { r: 3 }) }]],
  },
  brace: {
    name: '버티기', text: '갑옷만큼의 보호막을 두릅니다. 그동안은 밀리지도 기절하지도 않습니다.', cd: 20, aim: 'self', len: 0.35, when: 'hurt', tone: 'gold',
    steps: [[0.08, (w, b) => { put(w, b, 'shield', 6, 30 + (isPerson(b) ? w.armor(b) * 1.3 : 0)); put(w, b, 'steady', 6); fx(w, b, 'brace') }]],
  },
  drink: {
    name: '그늘에서 한 모금', text: '모자를 눌러쓰고 목을 축입니다. 체력이 돌아오고 배도 조금 찹니다.', cd: 36, aim: 'self', len: 1.1, when: 'hurt', tone: 'life',
    steps: [[0.6, (w, b) => { heal(w, b, 28); if (isPerson(b)) b.food = Math.min(100, b.food + 10); fx(w, b, 'mend') }]],
  },
  deftHands: {
    name: '재빠른 손', text: '다른 기술들을 다시 쓸 때까지의 시간이 크게 줄어듭니다.', cd: 28, aim: 'self', len: 0.05, move: 1, tone: 'wind',
    steps: [[0, (w, b) => { calm(b, 'deftHands'); put(w, b, 'quick', 5, 0.1, { max: 3 }); fx(w, b, 'gust') }]],
  },
  howlMask: {
    name: '포효', text: '해골 너머로 울부짖습니다. 둘레의 상대는 움찔하고 힘이 빠집니다.', cd: 22, aim: 'self', len: 0.65, use: [0, 5], when: 'crowd', tone: 'soul',
    steps: [[0.22, (w, b) => { fx(w, b, 'roar', { r: 6 }); disc(w, b, b.x, b.z, 6, 0.3, { weak: [0.3, 5], slow: [0.4, 2], stop: true, push: 0.6 }) }]],
  },
  resolve: {
    name: '뚝심', text: '기절해도 쓸 수 있습니다. 몸을 묶은 것을 떨쳐 내고 보호막을 두릅니다.', cd: 24, aim: 'self', len: 0.05, move: 1, free: true, when: 'bound', tone: 'gold',
    steps: [[0, (w, b) => { off(b, 'stun', 'ice', 'air', 'root', 'slow', 'chill', 'weak', 'burn', 'bleed'); put(w, b, 'steady', 3); put(w, b, 'shield', 5, 26); fx(w, b, 'brace') }]],
  },
  firstLight: {
    name: '첫 빛', text: '이마 위의 해가 활짝 타오릅니다. 둘레의 우리 편은 빛을 얻어 천천히 낫고, 상대는 눈이 부셔 휘청입니다.', cd: 26, aim: 'self', len: 0.6, use: [0, 6], when: 'hurt', tone: 'sun',
    steps: [[0.2, (w, b) => {
      fx(w, b, 'nova', { r: 7, el: 'sun' })
      for (const q of w.players) if (!q.dead && Math.hypot(q.x - b.x, q.z - b.z) < 7 && (q === b || (isPerson(b) && !hostile(w, b, q)))) {
        put(w, q, 'mend', 6, 7)
        put(w, q, 'glow', 40)
      }
      disc(w, b, b.x, b.z, 7, 0.4, { kind: 'sun', slow: [0.45, 3], weak: [0.25, 4], stop: true, push: 0.8 })
    }]],
  },
  glide: {
    name: '바람 타기', text: '망토로 바람을 받아 멀리 뛰어 건넙니다. 얕은 물과 낮은 턱은 문제가 되지 않습니다.', cd: 15, aim: 'spot', range: 8.5, len: 0.55, tone: 'wind',
    start: (w, b, c) => { ;[c.x, c.z] = landing(w, b, c.x, c.z, 8.5) },
    flow: (_w, b, c) => { fly(b, c, 0.02, 0.5); return null },
    steps: [[0, (w, b, c) => { if (isPerson(b)) b.safe = 0.5; fx(w, b, 'leap', { tx: c.x, tz: c.z, time: 0.48, n: 1 }) }], [0.5, (w, b) => fx(w, b, 'land')]],
  },

  // -------------------------------------------------------------------------- beasts
  bite: {
    name: '덮쳐 물기', text: '', cd: 1.7, aim: 'way', len: 0.98, rest: 0.75, use: [0, 3.9], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 4.7, 1.1, 0.58),
    flow: (_w, _b, c) => rush(c, 0.58, 0.92, 4.2),
    steps: [[0.58, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }) }], ...sweepSteps(0.6, 0.92, 4, (w, b, c) => bump(w, b, c, 0.75, 1, (b as Animal).sp === 'frostwolf' ? { el: 'frost', kind: 'frost' } : { bleed: 0.1 }))],
  },
  howl: {
    name: '울음', text: '', cd: 20, aim: 'self', len: 1.5, bar: 1.35, rest: 0.3, use: [3, 14], when: 'crowd', tone: 'soul',
    steps: [[0.3, (w, b) => w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'call' })], [1.35, (w, b) => {
      fx(w, b, 'roar', { r: 5 })
      for (const q of w.animals) if (q.sp === (b as Animal).sp && Math.hypot(q.x - b.x, q.z - b.z) < 15 && !q.owner === !(b as Animal).owner) {
        put(w, q, 'haste', 8, 0.25)
        put(w, q, 'might', 8, 0.3)
      }
    }]],
  },
  gore: {
    name: '들이받기', text: '', cd: 3.4, aim: 'way', len: 1.55, rest: 1, use: [2.2, 7], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 8.6, (b as Animal).sp === 'moose' ? 1.7 : 1.3, 0.78),
    flow: (w, b, c) => {
      const v = rush(c, 0.78, 1.5, 8)
      // Whatever does not give way stops it, and that hurts.
      if (v && c.t > 0.86 && (b as Animal).stuck > 0.09) {
        c.t = c.len
        fx(w, b, 'crash', { ...{ x: b.x + Math.sin(c.dir) * 0.7, z: b.z + Math.cos(c.dir) * 0.7 }, r: 1.2 })
        put(w, b, 'stun', 1.8)
        return null
      }
      return v
    },
    steps: [[0.78, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'dash', { time: 0.7, n: 2 }) }], ...sweepSteps(0.8, 1.5, 9, (w, b, c) => bump(w, b, c, 0.75, 1.1, { push: 2.8, stun: 0.5 }))],
  },
  toss: {
    name: '엄니 휘두르기', text: '', cd: 4, aim: 'way', len: 0.72, rest: 0.6, use: [0, 2.4], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 2.7, 1, 0.45),
    steps: [[0.45, (w, b) => { stroke(w, b, 2.7, 1, 0.85, { push: 2.2 }, 7) }]],
  },
  antlers: {
    name: '뿔 휘두르기', text: '', cd: 3.6, aim: 'way', len: 0.85, rest: 0.6, use: [0, 3], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 3.4, 1.15, 0.55),
    steps: [[0.55, (w, b) => { stroke(w, b, 3.4, 1.15, 1, { push: 3 }, 7) }]],
  },
  stamp: {
    name: '발 구르기', text: '', cd: 9, aim: 'self', len: 1.15, rest: 0.8, use: [0, 2.8], tone: 'earth',
    start: (w, b) => mark(w, b, 'disc', b.x, b.z, 0, 3.4, 0, 0.85),
    steps: [[0.85, (w, b) => { fx(w, b, 'slam', { r: 3.4 }); disc(w, b, b.x, b.z, 3.4, 1.2, { stun: 0.9, kind: 'big' }) }]],
  },
  claws: {
    name: '앞발 후리기', text: '', cd: 2.2, aim: 'way', len: 1.15, rest: 0.55, use: [0, 3.1], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 3.5, 1.1, 0.52),
    steps: [[0.52, (w, b) => { stroke(w, b, 3.5, 1.1, 0.9, { push: 0.6, bleed: 0.08 }, 7) }], [0.86, (w, b) => { stroke(w, b, 3.5, 1.1, 0.9, { push: 1.6, bleed: 0.08 }, 8) }]],
  },
  pounce: {
    name: '덮치기', text: '', cd: 9, aim: 'spot', range: 8, len: 1.35, rest: 1, use: [3.4, 8], tone: 'earth',
    start: (w, b, c) => { ;[c.x, c.z] = landing(w, b, c.x, c.z, 8); mark(w, b, 'disc', c.x, c.z, 0, 2.9, 0, 1.1) },
    flow: (_w, b, c) => { fly(b, c, 0.66, 1.1); return null },
    steps: [[0.66, (w, b, c) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'leap', { tx: c.x, tz: c.z, time: 0.44, n: 2 }) }], [1.1, (w, b) => { fx(w, b, 'slam', { r: 2.9 }); disc(w, b, b.x, b.z, 2.9, 1.35, { stun: 0.7, kind: 'big' }) }]],
  },
  bearRoar: {
    name: '울부짖음', text: '', cd: 17, aim: 'self', len: 1.5, bar: 1.05, rest: 0.4, use: [0, 8], tone: 'soul',
    steps: [[1.05, (w, b) => { w.emit({ t: 'cry', sp: 'bear', x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'roar', { r: 7.5 }); zone(w, b, 'wave', b.x, b.z, { r: 7.5, life: 0.45, v: 17, mul: 0.45, blow: { slow: [0.45, 3], weak: [0.25, 5], stop: true } }); put(w, b, 'might', 10, 0.25) }]],
  },
  // ---------------------------------------------------------------------- the old stones
  slab: {
    name: '땅 일으키기', text: '', cd: 5.5, aim: 'way', len: 1.75, rest: 0.7, use: [2.5, 12], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'line', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 1), c.dir, 12.5, 2.8, 1),
    steps: [[1, (w, b) => {
      const [x, z] = ahead(b, 1.2)
      fx(w, b, 'slam', { x, z, r: 2.6 })
      zone(w, b, 'quake', x, z, { r: 12, w: 2.8, v: 24, life: 0.55, mul: 1.1, blow: { kind: 'big', air: 0.8, stop: true } })
    }]],
  },
  pound: {
    name: '내려찍기', text: '', cd: 2.4, aim: 'way', len: 1.35, rest: 0.5, use: [0, 4.6], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'disc', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 2.6), 0, 3.6, 0, 0.75),
    steps: [[0.75, (w, b) => { const [x, z] = ahead(b, 2.6); fx(w, b, 'slam', { x, z, r: 3.6 }); disc(w, b, x, z, 3.6, 1, { push: 2.2, kind: 'big' }) }]],
  },
  rings: {
    name: '세 겹 울림', text: '', cd: 15, aim: 'self', len: 3.7, bar: 1.2, rest: 0.9, use: [0, 11], tone: 'gold',
    steps: [1.2, 2.1, 3].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => { fx(w, b, 'slam', { r: 2.8 }); zone(w, b, 'wave', b.x, b.z, { r: 12.5, life: 1.4, v: 9, mul: 0.8, el: undefined, blow: { push: 1.4, stop: true } }) }]),
  },
  hail: {
    name: '돌비', text: '', cd: 12, aim: 'self', len: 1.7, bar: 0.8, rest: 0.5, use: [4, 16], tone: 'earth',
    steps: [0.8, 1.15, 1.5].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => scatterAt(w, b, 4, 5, (x, z) => { mark(w, b, 'disc', x, z, 0, 2.1, 0, 1.05); zone(w, b, 'fall', x, z, { r: 2.1, life: 1.05, mul: 0.85, blow: { push: 1, stop: true } }) })]),
  },
  gaze: {
    name: '눈빛', text: '', cd: 30, aim: 'self', len: 7.3, bar: 1.1, rest: 1.2, use: [0, 13], when: 'hurt', tone: 'frost',
    steps: [[1.1, (w, b) => { zone(w, b, 'beams', b.x, b.z, { r: 12.5, w: 3, v: w.rng() < 0.5 ? 0.62 : -0.62, life: 6, tick: 0.4, mul: 0.55, el: undefined, blow: { kind: 'frost', push: 0.2 } }) }]],
  },
  summon: {
    name: '깨어나라', text: '', cd: 26, aim: 'self', len: 1.8, bar: 1.3, rest: 0.4, use: [0, 16], when: 'hurt', tone: 'gold',
    steps: [[1.3, (w, b) => { fx(w, b, 'roar', { r: 5 }); wakeStones(w, b as Animal, 3) }]],
  },
  bump: {
    name: '들이박기', text: '', cd: 1.8, aim: 'way', len: 0.86, rest: 0.6, use: [0, 3.2], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 3.8, 1, 0.5),
    flow: (_w, _b, c) => rush(c, 0.5, 0.8, 3.4),
    steps: sweepSteps(0.52, 0.8, 4, (w, b, c) => bump(w, b, c, 0.7, 1, { push: 1 })),
  },
  // -------------------------------------------------------------------- the red island
  talons: {
    name: '걷어차기', text: '', cd: 2.6, aim: 'way', len: 0.7, rest: 0.5, use: [0, 2.6], tone: 'wind',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 2.9, 0.8, 0.42),
    steps: [[0.42, (w, b) => { stroke(w, b, 2.9, 0.8, 1, { push: 2.6 }, 7) }]],
  },
  pincer: {
    name: '집게질', text: '', cd: 2.4, aim: 'way', len: 0.85, rest: 0.45, use: [0, 2.7], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 3, 0.95, 0.5),
    steps: [[0.5, (w, b) => { stroke(w, b, 3, 0.95, 0.85, { root: 0.6 }, 7) }]],
  },
  sting: {
    name: '독침', text: '', cd: 5, aim: 'way', len: 1.1, rest: 0.8, use: [1, 4.6], tone: 'life',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 5.2, 1.1, 0.68),
    steps: [[0.68, (w, b, c) => { fx(w, b, 'thrust', { r: 5.2 }); line(w, b, b.x, b.z, c.dir, 5.2, 1.1, 1.05, { kind: 'big', bleed: 0.2, weak: [0.2, 5] }) }]],
  },
  dive: {
    name: '모래 속으로', text: '', cd: 8.5, aim: 'spot', range: 30, len: 2.55, rest: 1.5, use: [0, 30], tone: 'earth',
    start: (w, b) => { (b as Animal).under = 2.1; fx(w, b, 'burrow', { r: 3 }) },
    steps: [[1, (w, b, c) => {
      const foe = c.foe === undefined ? undefined : w.body(c.foe)
      if (foe) [c.x, c.z] = [foe.x + Math.sin(foe.dir) * foe.speed * 0.35, foe.z + Math.cos(foe.dir) * foe.speed * 0.35]
      if (!w.terrain.canStand(c.x, c.z) || w.floorAt(c.x, c.z) || w.terrain.slope(c.x, c.z) > 0.6) [c.x, c.z] = [b.x, b.z]
      mark(w, b, 'disc', c.x, c.z, 0, 3.7, 0, 1.05)
      fx(w, b, 'rumble', { x: c.x, z: c.z, r: 3.7, time: 1.05 })
    }], [2.05, (w, b, c) => {
      Object.assign(b, { x: c.x, z: c.z, under: 0 })
      fx(w, b, 'erupt', { r: 3.7 })
      disc(w, b, b.x, b.z, 3.7, 1.3, { kind: 'big', air: 0.9, push: 2, stop: true })
    }]],
  },
  gulp: {
    name: '삼키기', text: '', cd: 3.2, aim: 'way', len: 1.35, rest: 0.8, use: [0, 5.6], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 6.2, 0.62, 0.8),
    steps: [[0.8, (w, b) => { fx(w, b, 'slam', { ...at(ahead(b, 3.6)), r: 2.6 }); cone(w, b, 6.2, 0.62, 1.15, { kind: 'big', pull: 2.6, bleed: 0.08 }) }]],
  },
  spit: {
    name: '모래 뱉기', text: '', cd: 7, aim: 'self', len: 1.8, bar: 0.6, rest: 0.6, use: [4.5, 22], tone: 'earth',
    steps: [0.6, 0.95, 1.3].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => scatterAt(w, b, 3, 5, (x, z) => { mark(w, b, 'disc', x, z, 0, 2.3, 0, 1); fx(w, b, 'lob', { tx: x, tz: z, time: 1, n: 1 }); zone(w, b, 'fall', x, z, { r: 2.3, life: 1, mul: 0.75, blow: { slow: [0.4, 2.5], stop: true } }) })]),
  },
  sandBreath: {
    name: '모래 바람', text: '', cd: 17, aim: 'way', len: 2.3, bar: 1.15, rest: 1.1, use: [2, 15], when: 'hurt', tone: 'gold',
    start: (w, b, c) => { for (const k of [-0.62, 0, 0.62]) mark(w, b, 'line', b.x, b.z, c.dir + k, 16, 2.6, 1.2) },
    steps: [[1.2, (w, b, c) => { fx(w, b, 'roar', { r: 5 }); for (const k of [-0.62, 0, 0.62]) zone(w, b, 'quake', b.x, b.z, { r: 16, w: 2.6, v: 21, life: 0.85, dir: c.dir + k, mul: 1.1, blow: { kind: 'big', push: 3, stop: true, weak: [0.25, 4] } }) }]],
  },
  // -------------------------------------------------------------------- the white island
  tusks: {
    name: '엄니 쓸기', text: '', cd: 3.4, aim: 'way', len: 1.1, rest: 0.7, use: [0, 3.6], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 4.4, 1.1, 0.7),
    steps: [[0.7, (w, b) => { stroke(w, b, 4.4, 1.1, 1, { push: 3.8 }, 7) }]],
  },
  trample: {
    name: '짓밟기', text: '', cd: 10, aim: 'self', len: 1.4, rest: 0.9, use: [0, 3.4], tone: 'earth',
    start: (w, b) => mark(w, b, 'disc', b.x, b.z, 0, 4.3, 0, 1),
    steps: [[1, (w, b) => { fx(w, b, 'slam', { r: 4.3 }); disc(w, b, b.x, b.z, 4.3, 1.15, { stun: 0.9, kind: 'big' }) }]],
  },
  stampede: {
    name: '내달리기', text: '', cd: 9, aim: 'way', len: 2.05, rest: 1.3, use: [4, 12], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 13, 2.8, 1),
    flow: (_w, _b, c) => rush(c, 1, 1.95, 11.5),
    steps: [[1, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'dash', { time: 0.9, n: 2 }) }], ...sweepSteps(1.02, 1.95, 10, (w, b, c) => bump(w, b, c, 1.5, 1.4, { air: 0.7, push: 3, kind: 'big' }))],
  },
  snowball: {
    name: '눈덩이 굴리기', text: '', cd: 5.5, aim: 'way', len: 1.6, rest: 0.6, use: [5, 18], tone: 'frost',
    start: (w, b, c) => mark(w, b, 'line', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 1), c.dir, 18, 2.8, 0.95),
    steps: [[0.95, (w, b, c) => { fx(w, b, 'snowball', { dir: c.dir, r: 18, time: 1.05 }); zone(w, b, 'quake', ...ahead(b, 1), { r: 18, w: 2.8, v: 17, life: 1.05, el: 'frost', mul: 1.05, blow: { kind: 'frost', push: 3.4, stop: true } }) }]],
  },
  crush: {
    name: '내려치기', text: '', cd: 2.6, aim: 'way', len: 1.4, rest: 0.5, use: [0, 4.8], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'disc', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 2.7), 0, 3.7, 0, 0.8),
    steps: [[0.8, (w, b) => { const [x, z] = ahead(b, 2.7); fx(w, b, 'slam', { x, z, r: 3.7 }); disc(w, b, x, z, 3.7, 1, { push: 2.4, kind: 'big' }) }]],
  },
  frostBreath: {
    name: '서리 숨결', text: '', cd: 14, aim: 'way', len: 3.1, bar: 1.1, rest: 0.8, use: [0, 9], tone: 'frost',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 10, 0.55, 1.1),
    steps: Array.from({ length: 8 }, (_, i): [number, (w: World, b: Body, c: Cast) => void] => [1.1 + i * 0.23, (w, b, c) => { fx(w, b, 'breath', { dir: c.dir, r: 10, el: 'frost', n: i }); cone(w, b, 10, 0.55, 0.24, { kind: 'frost', el: 'frost', push: 0.35 }, c.dir) }]),
  },
  iceRain: {
    name: '고드름비', text: '', cd: 13, aim: 'self', len: 1.9, bar: 0.8, rest: 0.5, use: [3, 18], tone: 'frost',
    steps: [0.8, 1.15, 1.5].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => scatterAt(w, b, 4, 5.5, (x, z) => { mark(w, b, 'disc', x, z, 0, 2.2, 0, 1.05); zone(w, b, 'fall', x, z, { r: 2.2, life: 1.05, mul: 0.8, el: 'frost', blow: { kind: 'frost', push: 0.6, stop: true } }) })]),
  },
  leapCrush: {
    name: '뛰어내리기', text: '', cd: 11, aim: 'spot', range: 14, len: 1.7, rest: 1.1, use: [5, 14], tone: 'earth',
    start: (w, b, c) => { ;[c.x, c.z] = landing(w, b, c.x, c.z, 14); mark(w, b, 'disc', c.x, c.z, 0, 4.4, 0, 1.4) },
    flow: (_w, b, c) => { fly(b, c, 0.8, 1.4); return null },
    steps: [[0.8, (w, b, c) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'leap', { tx: c.x, tz: c.z, time: 0.6, n: 2 }) }], [1.4, (w, b) => { fx(w, b, 'slam', { r: 4.4 }); disc(w, b, b.x, b.z, 4.4, 1.3, { stun: 0.8, kind: 'big', push: 1.5 }) }]],
  },
  whiteout: {
    name: '눈보라', text: '', cd: 24, aim: 'self', len: 2, bar: 1.4, rest: 0.4, use: [0, 16], when: 'hurt', tone: 'frost',
    steps: [[1.4, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'call' }); fx(w, b, 'nova', { r: 9, el: 'frost' }); zone(w, b, 'wave', b.x, b.z, { r: 14, life: 1.1, v: 13, mul: 0.6, el: 'frost', blow: { kind: 'frost', slow: [0.45, 4], stop: true, push: 1 } }); put(w, b, 'might', 14, 0.25) }]],
  },
  // ----------------------------------------------------------------- the island in the mist
  rootSnare: {
    name: '옭아매기', text: '', cd: 8, aim: 'spot', range: 9, len: 1.6, rest: 0.7, use: [0, 9], tone: 'life',
    start: (w, b, c) => { mark(w, b, 'disc', c.x, c.z, 0, 2.5, 0, 0.95); fx(w, b, 'rumble', { x: c.x, z: c.z, r: 2.5, time: 0.95 }) },
    steps: [[0.95, (w, b, c) => { fx(w, b, 'snare', { x: c.x, z: c.z, r: 2.5, time: 1.7 }); disc(w, b, c.x, c.z, 2.5, 0.7, { root: 1.7, push: 0, stop: true }) }]],
  },
  rootLine: {
    name: '뿌리 뻗기', text: '', cd: 5, aim: 'way', len: 1.6, rest: 0.7, use: [2.6, 11], tone: 'life',
    start: (w, b, c) => mark(w, b, 'line', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 0.8), c.dir, 11, 1.9, 0.85),
    steps: [[0.85, (w, b, c) => { fx(w, b, 'roots', { ...at(ahead({ x: b.x, z: b.z, dir: c.dir }, 0.8)), dir: c.dir, r: 11, time: 0.5 }); zone(w, b, 'quake', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 0.8), { r: 11, w: 1.9, v: 22, life: 0.55, dir: c.dir, mul: 1, blow: { kind: 'big', air: 0.5, stop: true } }) }]],
  },
  trunkSlam: {
    name: '몸통 찍기', text: '', cd: 2.6, aim: 'way', len: 1.35, rest: 0.6, use: [0, 3.6], tone: 'earth',
    start: (w, b, c) => mark(w, b, 'disc', ...ahead({ x: b.x, z: b.z, dir: c.dir }, 1.5), 0, 2.9, 0, 0.75),
    steps: [[0.75, (w, b) => { const [x, z] = ahead(b, 1.5); fx(w, b, 'slam', { x, z, r: 2.9 }); disc(w, b, x, z, 2.9, 1.1, { push: 1.8, kind: 'big' }) }]],
  },
  hornSweep: {
    name: '뿔 쓸기', text: '', cd: 2.4, aim: 'way', len: 1.25, rest: 0.45, use: [0, 4.4], tone: 'gold',
    start: (w, b, c) => mark(w, b, 'cone', b.x, b.z, c.dir, 5.2, 1.2, 0.68),
    steps: [[0.68, (w, b) => { stroke(w, b, 5.2, 1.2, 1, { push: 3.2, el: 'sun', kind: 'sun' }, 7) }]],
  },
  sunCharge: {
    name: '빛살 돌진', text: '', cd: 7.5, aim: 'way', len: 1.95, rest: 0.8, use: [5, 16], tone: 'gold',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 17, 2.7, 1),
    flow: (_w, _b, c) => rush(c, 1, 1.8, 15.5),
    // Where it has run the ground still burns with light.
    steps: [[1, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'attack' }); fx(w, b, 'dash', { time: 0.8, n: 2 }) }], ...sweepSteps(1.02, 1.8, 9, (w, b, c) => {
      bump(w, b, c, 1.4, 1.35, { air: 0.6, push: 2.6, kind: 'big' })
      if (c.n++ % 2) zone(w, b, 'fire', b.x, b.z, { r: 1.7, life: 3.4, tick: 0.5, mul: 0.22, el: 'sun', blow: { kind: 'sun', push: 0 } })
    })],
  },
  sunfall: {
    name: '햇살비', text: '', cd: 11, aim: 'self', len: 1.95, bar: 0.8, rest: 0.5, use: [3, 20], tone: 'gold',
    steps: [0.8, 1.15, 1.5].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => scatterAt(w, b, 4, 5.5, (x, z) => { mark(w, b, 'disc', x, z, 0, 2.1, 0, 1); zone(w, b, 'fall', x, z, { r: 2.1, life: 1, mul: 0.8, el: 'sun', blow: { kind: 'sun', push: 0.8, stop: true } }) })]),
  },
  daybreak: {
    name: '해돋이', text: '', cd: 16, aim: 'self', len: 2.5, bar: 1.4, rest: 0.8, use: [0, 13], tone: 'gold',
    steps: [1.4, 2].map((t): [number, (w: World, b: Body, c: Cast) => void] => [t, (w, b) => { fx(w, b, 'nova', { r: 9, el: 'sun' }); zone(w, b, 'wave', b.x, b.z, { r: 14, life: 1.25, v: 11.5, mul: 0.75, el: 'sun', blow: { kind: 'sun', push: 1.6, stop: true, weak: [0.2, 4] } }) }]),
  },
  noon: {
    name: '한낮', text: '', cd: 28, aim: 'self', len: 7.2, bar: 1.2, rest: 1.1, use: [0, 14], when: 'hurt', tone: 'gold',
    steps: [[1.2, (w, b) => { w.emit({ t: 'cry', sp: (b as Animal).sp, x: b.x, z: b.z, mood: 'call' }); zone(w, b, 'beams', b.x, b.z, { r: 13, w: 4, v: w.rng() < 0.5 ? 0.5 : -0.5, life: 5.6, tick: 0.4, mul: 0.5, el: 'sun', blow: { kind: 'sun', push: 0.2 } }) }]],
  },
  // ------------------------------------------------------------------------ at sea
  lunge: {
    name: '물어뜯기', text: '', cd: 3.4, aim: 'way', len: 1.2, rest: 1.7, use: [0, 6.4], tone: 'blood',
    start: (w, b, c) => mark(w, b, 'line', b.x, b.z, c.dir, 7.6, 1.5, 0.7),
    flow: (_w, _b, c) => rush(c, 0.7, 1.12, 6.8),
    steps: [[0.7, (w, b) => fx(w, b, 'splash', { r: 1.6 })], ...sweepSteps(0.72, 1.12, 5, (w, b, c) => bump(w, b, c, 1, 1, { bleed: 0.12, kind: 'big' })), [1.14, (w, b) => gnaw(w, b as Animal)]],
  },
  whaler: {
    name: '고래 작살', text: '뱃머리에서 굵은 작살을 쏩니다. 맞은 것은 배 곁으로 끌려옵니다. 지친 뱃사람은 물에 빠집니다.', cd: 4, aim: 'way', range: 24, len: 0.5, use: [4, 21], tone: 'steel',
    steps: [[0.16, (w, b, c) => { shoot(w, b, 'spear', c.dir, { range: 24, v: 34, mul: 1, r: 0.75, blow: { kind: 'big', pull: 3.4, root: 0.8, stop: true } }).dmg = 48; fx(w, b, 'loose') }]],
  },
  fullSail: {
    name: '바람 잡기', text: '돛을 활짝 펴고 바람을 가득 받습니다. 한동안 배가 훨씬 빨라집니다.', cd: 15, aim: 'self', len: 0.05, move: 1, when: 'start', tone: 'wind',
    steps: [[0, (w, b) => { const s = boatOf(w, b); if (s) s.rush = 6; fx(w, b, 'gust') }]],
  },
  firepots: {
    name: '불항아리 쏘기', text: '불항아리를 멀리 쏘아 보냅니다. 떨어진 자리는 물 위에서도 타고, 배를 태웁니다. 가방에 든 불항아리를 하나 씁니다.', cd: 3, aim: 'spot', range: 24, len: 0.6, use: [6, 22], tone: 'fire',
    steps: [[0.2, (w, b, c) => { if (isPerson(b)) burnAt(w, b, c.x, c.z, 0.55 + Math.hypot(c.x - b.x, c.z - b.z) * 0.035) }]],
  },
  paddle: {
    name: '힘껏 젓기', text: '두 팔로 힘껏 저어 앞으로 쑥 나아갑니다.', cd: 8, aim: 'self', len: 0.05, move: 1, when: 'start', tone: 'wind',
    steps: [[0, (w, b) => { const s = boatOf(w, b); if (s) s.rush = 2.6; fx(w, b, 'splash', { r: 1.4 }) }]],
  },
  spray: {
    name: '물벼락', text: '섬고래가 숨구멍으로 물기둥을 쏘아 가리킨 자리에 쏟습니다. 맞은 것은 밀려나고 느려지며, 불은 꺼집니다.', cd: 5, aim: 'spot', range: 26, len: 0.6, use: [5, 24], tone: 'frost',
    steps: [[0.2, (w, b, c) => { if (isPerson(b)) shower(w, b, c.x, c.z) }]],
  },
  surge: {
    name: '물살 가르기', text: '섬고래가 온몸으로 물을 밀고 나아갑니다. 앞을 막는 배는 부서집니다.', cd: 14, aim: 'self', len: 0.05, move: 1, when: 'start', tone: 'wind',
    steps: [[0, (w, b) => { const s = boatOf(w, b); if (s) s.rush = 6; fx(w, b, 'gust') }]],
  },
  fluke: {
    name: '꼬리치기', text: '꼬리를 높이 들어 바다를 내리칩니다. 둘레의 배와 짐승이 물결에 휩쓸립니다.', cd: 11, aim: 'self', len: 1.5, use: [0, 14], tone: 'earth',
    steps: [[0, (w, b) => fx(w, b, 'gust')], [0.95, (w, b) => { if (isPerson(b)) slap(w, b) }]],
  },
}
const at = ([x, z]: [number, number]) => ({ x, z })

/** Checks again and again while a body rushes along. */
function sweepSteps(from: number, to: number, n: number, f: (w: World, b: Body, c: Cast) => void): [number, (w: World, b: Body, c: Cast) => void][] {
  return Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / (n - 1), f])
}
/** Strikes whoever is run into, once. */
function bump(w: World, b: Body, c: Cast, r: number, mul: number, o: Blow) {
  const [x, z] = ahead(b, 0.5)
  for (const q of [...foesOf(w, b, x, z, r)]) {
    if (c.seen.includes(q.id)) continue
    c.seen.push(q.id)
    hit(w, b, q, power(w, b) * mul, o)
  }
}

// ------------------------------------------------------------------------ who carries what

const HAND: Partial<Record<ItemId, [ArtId, ArtId, ArtId]>> = {
  sword: ['cutIn', 'parry', 'moonfall'],
  twin: ['twice', 'shadow', 'petals'],
  hammer: ['shove', 'tremor', 'rift'],
  pick: ['shove', 'tremor', 'rift'],
  spear: ['pierce', 'harpoon', 'gallop'],
  axe: ['chop', 'boomerang', 'whirl'],
  bow: ['fan', 'hopShot', 'arrowRain'],
  torch: ['torchSwing', 'scatter', 'flare'],
}
const FISTS: [ArtId, ArtId, ArtId] = ['jabs', 'kick', 'grit']
const CALLS: Record<Element, ArtId> = { fire: 'firePillar', frost: 'iceField', storm: 'lightning', soul: 'soulWalk', star: 'meteor', moon: 'haze', sun: 'sunrise' }
const WORN: Partial<Record<ItemId, ArtId>> = {
  grass: 'hide', leather: 'lightFeet', fur: 'beastBlood', plate: 'brace', hat: 'drink', hood: 'deftHands', skull: 'howlMask', helm: 'resolve', crown: 'firstLight', cape: 'glide',
}
/** The arts a thing carries, for the hand three and for the rest one. */
export function artsOf(s: Stack | null): ArtId[] {
  if (!s) return FISTS
  if (s.id === 'staff') return ['orb', 'ripple', CALLS[elementOf(s) ?? 'frost']]
  return HAND[s.id] ?? (WORN[s.id] ? [WORN[s.id]!] : [])
}
/** What a boat can do. Whoever has the helm uses this instead of what is in the hand. */
const DECK: Record<BoatKind, [ArtId | null, ArtId | null, ArtId | null]> = { raft: [null, 'paddle', null], sail: ['whaler', 'fullSail', 'firepots'], whale: ['spray', 'surge', 'fluke'] }
export function artAt(p: Pick<Player, 'gear'> & { helm?: BoatKind | null }, slot: Slot): ArtId | null {
  const g: Record<GearSlot, Stack | null> = p.gear
  if (p.helm && (slot === 'q' || slot === 'w' || slot === 'e')) return DECK[p.helm][slot === 'q' ? 0 : slot === 'w' ? 1 : 2]
  if (slot === 'q' || slot === 'w' || slot === 'e') return artsOf(g.hand)[slot === 'q' ? 0 : slot === 'w' ? 1 : 2]
  if (slot === 'r') return g.body ? (WORN[g.body.id] ?? 'breathe') : 'breathe'
  if (slot === 'd') return g.head ? (WORN[g.head.id] ?? null) : null
  return g.back ? (WORN[g.back.id] ?? null) : null
}
/**
 * Where the blow of a person's art lands, for the sign on the ground that warns of it:
 * shape, radius or length, half angle or width, where it starts, and when it strikes.
 */
export const SIGNS: Partial<Record<ArtId, ['disc' | 'cone' | 'line', number, number, 'self' | 'ahead' | 'spot', number]>> = {
  moonfall: ['disc', 3, 0, 'spot', 0.54], shadow: ['line', 7, 1.7, 'self', 0.2], petals: ['disc', 2.9, 0, 'self', 0.14],
  shove: ['cone', 3.4, 1.05, 'self', 0.27], tremor: ['disc', 5.2, 0, 'ahead', 0.42], rift: ['line', 10.5, 2.5, 'ahead', 0.56],
  harpoon: ['line', 11, 0.9, 'self', 0.3], gallop: ['line', 12, 1.8, 'self', 0.2], chop: ['cone', 2.9, 1.15, 'self', 0.22], whirl: ['disc', 3, 0, 'self', 0.2],
  fan: ['cone', 10, 0.32, 'self', 0.3], arrowRain: ['disc', 3.5, 0, 'spot', 0.8], ripple: ['disc', 4.6, 0, 'self', 0.15],
  firePillar: ['disc', 2.6, 0, 'spot', 0.5], iceField: ['disc', 3.7, 0, 'spot', 0.45], lightning: ['disc', 4.6, 0, 'spot', 0.5], haze: ['disc', 4.8, 0, 'spot', 0.4], sunrise: ['disc', 4.4, 0, 'spot', 0.5],
}
/** How much life someone is missing, 0 to 1. */
export const wounded = (b: Body) => 1 - b.hp / maxHp(b)
export const reachOf = (p: Pick<Player, 'gear'>) => (p.gear.hand ? (statsOf(p.gear.hand).reach ?? 1.4) : 1.25)
