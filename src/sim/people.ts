// Who lives on the island besides you, what they wear and what they say.
// All their names and lines live here, so they can be edited or translated in one place.

import type { GearSlot, ItemId } from './data.ts'
import type { SkillId } from './data.ts'

export type Band = 'free' | 'settler' | 'raider'
export type Job = 'bandit' | 'chief'

/** A thing with what it is made of, how well, and its colour. */
export type Piece = [id: ItemId, parts: ItemId[], q?: number, dye?: number]
export interface Person {
  id: string
  name: string
  band: Band
  job: Job
  /** Skin, hair, hair colour, build, beard. */
  look: [number, number, number, number, number]
  gear: Partial<Record<GearSlot, Piece>>
  /** Life of the bare body. */
  max: number
  /** How good they are at what they do. */
  skill: number
  /** How quickly they read a fight, 0 to 1. */
  nerve: number
  /** Where they stay, counted from the middle of their camp or village. */
  post: [number, number]
  also?: Partial<Record<SkillId, number>>
}

export const RAIDERS: Person[] = [
  {
    id: 'r-mugyeom', name: '검은 갈퀴 무겸', band: 'raider', job: 'chief', look: [2, 2, 0, 1, 2], max: 290, skill: 42, nerve: 0.75, post: [3.5, -4],
    gear: { hand: ['axe', ['iron', 'oak', 'hideWolf'], 2], body: ['fur', ['hideBear', 'bone', 'fiber'], 2], head: ['skull', ['hideWolf', 'bone', 'fiber'], 2], back: ['cape', ['hideWolf', 'fiber'], 1] },
  },
  {
    id: 'r-jopil', name: '외눈 조필', band: 'raider', job: 'bandit', look: [1, 0, 1, 1, 1], max: 95, skill: 14, nerve: 0.45, post: [-4, 1],
    gear: { hand: ['sword', ['copper', 'oak', 'fiber'], 1], body: ['leather', ['hideBoar', 'fiber'], 1], head: ['hood', ['hideBoar', 'fiber'], 1] },
  },
  {
    id: 'r-dalgu', name: '쇠주먹 달구', band: 'raider', job: 'bandit', look: [3, 4, 0, 1, 2], max: 125, skill: 14, nerve: 0.3, post: [1, 4],
    gear: { hand: ['hammer', ['stone', 'oak', 'fiber'], 1], body: ['fur', ['hideBoar', 'bone', 'fiber'], 1] },
  },
  {
    id: 'r-yeondu', name: '살쾡이 연두', band: 'raider', job: 'bandit', look: [1, 1, 4, 0, 0], max: 80, skill: 18, nerve: 0.65, post: [5, 2],
    gear: { hand: ['twin', ['bone', 'pine', 'fiber'], 1], body: ['leather', ['hideWolf', 'fiber'], 1], head: ['hood', ['hideWolf', 'fiber'], 1] },
  },
  {
    id: 'r-sayul', name: '매눈 사율', band: 'raider', job: 'bandit', look: [2, 1, 0, 0, 0], max: 75, skill: 16, nerve: 0.55, post: [-2, -5],
    gear: { hand: ['bow', ['pine', 'flint', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 1], head: ['hood', ['hideDeer', 'fiber'], 1], back: ['cape', ['hideBoar', 'fiber'], 1] },
  },
  {
    id: 'r-myoun', name: '재투성이 묘운', band: 'raider', job: 'bandit', look: [0, 2, 5, 0, 0], max: 75, skill: 18, nerve: 0.55, post: [6, -2],
    gear: { hand: ['staff', ['obsidian', 'oak', 'fiber'], 1], body: ['leather', ['hideBoar', 'fiber'], 1, 0x4a2a30], back: ['cape', ['hideWolf', 'fiber'], 1] },
  },
  {
    id: 'r-gomchi', name: '길목의 곰치', band: 'raider', job: 'bandit', look: [2, 3, 1, 1, 1], max: 90, skill: 8, nerve: 0.35, post: [-29, 1],
    gear: { hand: ['spear', ['flint', 'pine', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 0], head: ['hat', ['fiber'], 1] },
  },
]

/** What they call out. One is picked by chance. */
export const LINES: Record<Band, Partial<Record<'see' | 'hurt' | 'help' | 'win' | 'fall' | 'idle' | 'lost' | 'chief', string[]>>> = {
  free: {},
  settler: {},
  raider: {
    see: ['가진 것 다 내려놔!', '길을 잘못 들었군.', '저기 하나 온다!', '바다가 또 선물을 보냈네.', '거기 서!'],
    hurt: ['제법인데?', '윽, 이놈이!', '피를 봤으니 그냥은 못 보낸다.'],
    help: ['둘러싸!', '놓치지 마!', '도망갈 길을 막아!'],
    win: ['맨몸으로 왔다 맨몸으로 가는군.', '다음엔 더 좋은 걸 들고 와라.', '오늘 저녁은 고기다.'],
    fall: ['이 섬은… 다시… 깨어나게 하지…', '두고… 보자…', '두령이… 가만있지 않을…'],
    lost: ['쳇, 놓쳤군.', '발은 빠르네.'],
    chief: ['쓸모없는 것들. 비켜라, 내가 한다.', '여기까지 온 건 네가 처음이다.'],
    idle: ['오늘은 바다가 뭘 토해 냈을까.', '돌지기가 밤마다 움직인다던데.', '두령이 고기 태우면 가만 안 둔댔어.', '별돌 하나면 배도 살 수 있다더라.', '마을 놈들 장작 쌓아 둔 것 봤나?', '무기는 손에 익은 게 최고지.'],
  },
}
