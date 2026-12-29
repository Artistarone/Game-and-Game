// Tools for whoever makes this game: any hour, any weather, any place, any gear. None of it belongs in the finished game.

import { item, type GearSlot, type ItemId, type PieceId } from '../sim/data.ts'
import { maxHp } from '../sim/fight.ts'
import { feel } from '../sim/law.ts'
import { LANDS, PLACES, type PlaceId } from '../sim/places.ts'
import { board, floats, launch, type BoatKind } from '../sim/sea.ts'
import { startRaid } from '../sim/village.ts'
import { TRUST, whaleOf } from '../sim/whale.ts'
import { h, type Host } from './ui.ts'

type Made = [ItemId, ...ItemId[]]
const MOON = item('dyeMoon').dye!
const TRIPS: [string, PlaceId[]][] = [
  [LANDS.home.name, ['shore', 'birch', 'lake', 'oak', 'pine', 'ruins', 'hill']],
  [LANDS.red.name, ['redShore', 'canyon', 'steppe', 'mesa', 'oasis', 'dune', 'ribs']],
  [LANDS.snow.name, ['snowShore', 'whaler', 'taiga', 'snow', 'spring', 'frozen', 'hall']],
  [LANDS.port.name, ['quay', 'ring', 'light', 'heath', 'islet']],
  [LANDS.mist.name, ['mistShore', 'glow', 'dusk', 'stumps', 'hollow', 'pond', 'dawn']],
]
const SKIES: [string, number | null][] = [['맑게', -0.6], ['궂게', 0.52], ['사납게', 1], ['저절로', null]]
const CLOTHES: [string, ...Made[]][] = [
  ['가죽옷', ['leather', 'hideDeer', 'fiber'], ['cape', 'hideDeer', 'fiber']], ['털가죽 갑옷', ['fur', 'hideWolf', 'bone', 'fiber'], ['skull', 'hideWolf', 'bone', 'fiber']],
  ['눈밭 차림', ['fur', 'hideFrost', 'ivory', 'fiber'], ['hood', 'hideMammoth', 'fiber'], ['cape', 'hideMammoth', 'fiber']], ['사막 차림', ['leather', 'hideScorp', 'fiber'], ['hat', 'fiber'], ['cape', 'feather', 'fiber']],
  ['판금 갑옷', ['plate', 'iron', 'hideDeer', 'fiber'], ['helm', 'iron', 'hideDeer', 'fiber']], ['황금 갑옷', ['plate', 'gold', 'hideDeer', 'fiber'], ['helm', 'gold', 'hideDeer', 'fiber']], ['서리쇠 갑옷', ['plate', 'frostIron', 'hideSeal', 'fiber'], ['helm', 'frostIron', 'hideSeal', 'fiber']],
  ['달빛 옷', ['leather', 'hideFox', 'fiber'], ['cape', 'hideFox', 'fiber'], ['crown', 'sunhorn', 'hideFox', 'fiber']],
]
const ARMS: [string, ...Made[]][] = [
  ['쇠 검', ['sword', 'iron', 'oak', 'fiber']], ['수정 쌍검', ['twin', 'crystal', 'oak', 'fiber']], ['쇠 큰망치', ['hammer', 'iron', 'oak', 'fiber']], ['쇠 도끼', ['axe', 'iron', 'oak', 'fiber']], ['쇠 창', ['spear', 'iron', 'oak', 'fiber']], ['활', ['bow', 'oak', 'iron', 'fiber']], ['횃불', ['torch', 'oak', 'fiber']],
  ['독침 창', ['spear', 'sting', 'spruce', 'fiber']], ['얼음 도끼', ['axe', 'ice', 'spruce', 'fiber']], ['황금 검', ['sword', 'gold', 'oak', 'fiber']],
  ['달수정 쌍검', ['twin', 'moonstone', 'moonwood', 'fiber']], ['해뿔 창', ['spear', 'sunhorn', 'heartwood', 'fiber']],
]
const STAVES: [string, ...Made[]][] = [['불', ['staff', 'obsidian', 'oak', 'fiber']], ['서리', ['staff', 'crystal', 'oak', 'fiber']], ['벼락', ['staff', 'copper', 'oak', 'fiber']], ['넋', ['staff', 'bone', 'oak', 'fiber']], ['별', ['staff', 'star', 'oak', 'fiber']], ['달', ['staff', 'moonstone', 'moonwood', 'fiber']], ['해', ['staff', 'sunhorn', 'heartwood', 'fiber']]]
const HEAPS: [string, [ItemId, number][]][] = [
  ['집 지을 재료', [['oak', 60], ['birch', 40], ['stone', 60], ['fiber', 60]]],
  ['배 지을 재료', [['oak', 60], ['hideDeer', 12], ['fiber', 60], ['iron', 10]]],
  ['옷과 무기 재료', [['iron', 12], ['crystal', 8], ['bone', 8], ['hideDeer', 8], ['hideWolf', 8], ['oak', 12], ['fiber', 40], ['flowerRed', 6]]],
  ['밭과 씨앗', [['barley', 12], ['pumpkin', 6], ['berry', 8], ['flowerRed', 6], ['flowerBlue', 6], ['branch', 20], ['stone', 10]]],
  ['바다 건너 재료', [['spruce', 12], ['gold', 8], ['frostIron', 8], ['ice', 8], ['sulfur', 8], ['sandstone', 12], ['coral', 4], ['ivory', 4], ['sting', 4], ['firepot', 6]]],
  ['안개 섬 재료', [['moonwood', 40], ['duskwood', 40], ['heartwood', 3], ['moonstone', 10], ['sunhorn', 3], ['hideFox', 6], ['glowcap', 6], ['nut', 6], ['flowerMoon', 6], ['dyeMoon', 2]]],
  ['물고기', [['carp', 4], ['bream', 4], ['tuna', 2]]],
]

export function maker(host: Host): HTMLElement {
  const { w, me, sound } = host
  const chip = (n: string, f: () => void) => h('button', { class: 'chip', onclick: f }, n)
  const row = (n: string, ...kids: (Node | null)[]) => h('div', { class: 'field' }, h('span', null, n), h('div', { class: 'line' }, ...kids))
  const go = (n: string, x: number, z: number) => chip(n, () => {
    host.goto(x, z)
    sound.tick()
  })
  // Dresses the player at once. What was worn goes into the bag.
  const wear = ([n, ...list]: [string, ...Made[]], dye?: number) => chip(n, () => {
    for (const [id, ...parts] of list) {
      const slot = item(id).slot!
      w.takeOff(me, slot)
      me.gear[slot] = { id, n: 1, make: { parts, q: 2, by: me.name, ...(dye !== undefined && id !== 'crown' && { dye }) } }
    }
    sound.pop()
  })
  const heap = ([n, list]: [string, [ItemId, number][]]) => chip(n, () => {
    for (const [id, k] of list) w.give(me, { id, n: k })
  })
  /** The closest water a hull fits into. */
  const water = (kind: BoatKind): [number, number, number] | null => {
    for (let r = 2; r < 110; r += r < 20 ? 1 : 3) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      const [x, z] = [me.x + Math.sin(a) * r, me.z + Math.cos(a) * r]
      for (const q of [0, 1]) if (floats(w, kind, x, z, q * (Math.PI / 2))) return [x, z, q]
    }
    return null
  }
  const sail = (n: string, kind: BoatKind) => chip(n, () => {
    const at = water(kind)
    if (!at) return w.say(me, '물가에서 다시 눌러 주세요')
    const [x, z, r] = at
    let b
    if (kind === 'whale') {
      b = whaleOf(w)
      Object.assign(b, { x, z, dir: r * (Math.PI / 2), v: 0 })
      Object.assign(w.whale, { x, z, up: 1, sore: 0, calm: w.now + 30, left: null })
      w.whale.friends[me.id] = TRUST
    } else b = launch(w, kind, x, z, r, 'oak', me.id, w.bill(kind as PieceId, 'oak'))
    host.goto(x, z)
    board(w, me, b)
    sound.pop()
  })
  const hour = (n: string, v: number) => chip(n, () => {
    w.days = Math.floor(w.days) + v / 24
    sound.tick()
  })
  return h('div', null,
    h('p', { class: 'empty' }, '빠르게 둘러보기 위한 도구입니다. 완성판에는 들어가지 않습니다.'),
    row('시간', hour('새벽', 5.4), hour('아침', 8.5), hour('한낮', 13), hour('해질녘', 18.4), hour('밤', 22)),
    row('날씨', ...SKIES.map(([n, v]) => chip(n, () => {
      w.foul = v
      sound.tick()
    }))),
    ...TRIPS.map(([n, list], i) => row(n,
      ...(i ? [] : [w.village ? go('모닥불 마을', w.village[0] + 5, w.village[1] + 5) : null, w.camp ? go('검은 갈퀴 야영지', w.camp[0] - 9, w.camp[1] + 9) : null]),
      ...list.map((k) => go(PLACES[k].name, ...PLACES[k].at!)))),
    row('만나기', chip('곰', () => {
      const b = w.animals.find((a) => a.sp === 'bear' && !a.owner)
      if (b) host.goto(b.x + 7, b.z + 5)
    }), ...([['불꼬리', 'fox'], ['등걸아비', 'lurker'], ['해뿔', 'hart']] as const).map(([n, sp]) => chip(n, () => {
      const b = w.animals.find((a) => a.sp === sp && !a.owner)
      if (b) host.goto(b.x + 8, b.z + 6)
      else w.say(me, `${LANDS.mist.name}에 먼저 가 보세요`)
    })), chip('섬지기', () => host.goto(w.keeper.x + Math.sin(w.keeper.dir + 1.2) * 5, w.keeper.z + Math.cos(w.keeper.dir + 1.2) * 5))),
    row('탈것', chip('길들인 큰뿔', () => {
      host.callMount()
      sound.pop()
    }), sail('뗏목', 'raft'), sail('돛배', 'sail'), sail('섬고래', 'whale')),
    row('차림', ...CLOTHES.map((c) => wear(c, c[0] === '달빛 옷' ? MOON : undefined)), chip('맨몸', () => {
      for (const g of ['body', 'head', 'back'] as GearSlot[]) me.gear[g] = null
      sound.pop()
    })),
    row('무기', ...ARMS.map((c) => wear(c))),
    row('지팡이', ...STAVES.map((c) => wear(c))),
    row('재료', ...HEAPS.map(heap), wear(['낚싯대', ['rod', 'birch', 'fiber']]), chip('체력과 포만 채우기', () => {
      me.hp = maxHp(me)
      Object.assign(me, { food: 100, warm: 0, cds: {} })
    })),
    row('섬사람과의 일', chip('조개돈 200', () => w.give(me, { id: 'coin', n: 200 })),
      chip('마을과 친해지기', () => {
        for (const q of w.players) if (q.band === 'settler' && q.mind) q.mind.feel[me.id] = Math.min(100, feel(q, me) + 25)
        sound.pop()
      }),
      chip('현상금 40', () => {
        me.deeds.bounty += 40
        sound.pop()
      }),
      chip('죄 씻기', () => {
        Object.assign(me.deeds, { bounty: 0, karma: 0, raid: 0 })
        sound.pop()
      }),
      chip('약탈자 불러들이기', () => {
        w.days = Math.floor(w.days) + 22 / 24
        startRaid(w)
        sound.pop()
      })))
}
