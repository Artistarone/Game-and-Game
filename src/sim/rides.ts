// Animals that carry people. Each goes in its own way, because each has a body of its own.

import type { Species } from './data.ts'
import type { ArtId } from './arts.ts'
import type { Animal } from './world.ts'

export interface Ride {
  /** Metres per second as soon as one sets out, and at a gallop. */
  trot: number
  run: number
  /** How fast it gathers speed and loses it again, in metres per second every second. */
  quick: number
  stop: number
  /** How fast it can turn on the spot and at a full gallop, in radians per second. */
  turn: [number, number]
  /** How soon its body follows its nose. The heavy ones slide on through a bend. */
  grip: number
  /** Seconds of gallop it has in it, and how many it takes to get them back. */
  wind: number
  rest: number
  /** What it does when one gives it the spurs: how far and how high, in how many seconds, and what that costs in breath. Without height it is a dash along the ground. */
  leap: { name: string; far: number; high: number; time: number; cost: number; any?: boolean }
  /** Share of a blow that it takes for whoever sits on it. */
  shield: number
  /** How large it is by the time it carries somebody, and how large a wild one has to be to be jumped on. */
  size: number
  needs: number
  /** How hard it is to stay on a wild one, and for how many seconds. */
  wild: [number, number]
  /** Its own blow, and the great one. */
  arts: [ArtId, ArtId]
  /** What it walks on, for the sound and the marks it leaves. */
  foot: 'hoof' | 'paw' | 'claw' | 'pad' | 'leg'
  /** What is special about it. */
  text: string
}

export const RIDES: Partial<Record<Species, Ride>> = {
  horse: {
    trot: 7.8, run: 12.6, quick: 11, stop: 17, turn: [8, 2.7], grip: 7, wind: 11, rest: 9, leap: { name: '도약', far: 7.6, high: 1.7, time: 0.74, cost: 1.3 },
    shield: 0.55, size: 1, needs: 0.9, wild: [0.95, 9], arts: ['hindKick', 'swiftWind'], foot: 'hoof', text: '들판을 오래 달리고 울타리와 바위를 훌쩍 넘습니다',
  },
  moose: {
    trot: 7.2, run: 10.8, quick: 7.5, stop: 12, turn: [6, 2], grip: 4.6, wind: 9, rest: 9, leap: { name: '도약', far: 5.4, high: 1.25, time: 0.64, cost: 1.6 },
    shield: 0.65, size: 1, needs: 0.9, wild: [1.2, 13], arts: ['heave', 'crownCharge'], foot: 'hoof', text: '큰 뿔로 들이받아 길을 엽니다',
  },
  deer: {
    trot: 8, run: 12, quick: 14, stop: 22, turn: [10, 3.8], grip: 10, wind: 7.5, rest: 7, leap: { name: '높이뛰기', far: 8.6, high: 2.7, time: 0.88, cost: 1 },
    shield: 0.4, size: 1.22, needs: 0.9, wild: [0.8, 7], arts: ['prick', 'skyStep'], foot: 'hoof', text: '몸이 가벼워 가장 높이 뜁니다. 나무도 넘습니다',
  },
  boar: {
    trot: 6.8, run: 10.6, quick: 12, stop: 14, turn: [8, 2], grip: 6, wind: 7, rest: 8, leap: { name: '들이받기', far: 6, high: 0, time: 0.44, cost: 1.2 },
    shield: 0.55, size: 1.42, needs: 1.3, wild: [1.05, 9], arts: ['tuskFlick', 'berserk'], foot: 'hoof', text: '앞에 무엇이 있든 들이받고 봅니다',
  },
  wolf: {
    trot: 7.6, run: 11.6, quick: 15, stop: 22, turn: [11, 4.2], grip: 11, wind: 8, rest: 7, leap: { name: '옆뛰기', far: 5.4, high: 1, time: 0.46, cost: 1, any: true },
    shield: 0.45, size: 1.5, needs: 1.35, wild: [1.1, 11], arts: ['maul', 'packCall'], foot: 'paw', text: '어느 쪽으로든 재빨리 몸을 뺍니다',
  },
  frostwolf: {
    trot: 7.5, run: 11.4, quick: 15, stop: 22, turn: [11, 4.2], grip: 12, wind: 9, rest: 7, leap: { name: '옆뛰기', far: 5.6, high: 1, time: 0.46, cost: 1, any: true },
    shield: 0.48, size: 1.45, needs: 1.32, wild: [1.35, 12], arts: ['frostBite', 'snowRun'], foot: 'paw', text: '지나간 자리에 서리를 남깁니다',
  },
  bear: {
    trot: 6.4, run: 10, quick: 8, stop: 14, turn: [7, 2.4], grip: 6.5, wind: 7, rest: 9, leap: { name: '덮치기', far: 4.6, high: 0.95, time: 0.52, cost: 1.4 },
    shield: 0.7, size: 1.05, needs: 0.9, wild: [1.5, 15], arts: ['paw', 'bearStand'], foot: 'paw', text: '웬만한 매는 대신 맞고 되갚아 줍니다',
  },
  runner: {
    trot: 9, run: 14.2, quick: 13, stop: 11, turn: [7, 1.9], grip: 4.8, wind: 12, rest: 10, leap: { name: '활공', far: 8, high: 1.35, time: 1.05, cost: 1.4 },
    shield: 0.45, size: 1, needs: 0.9, wild: [1, 10], arts: ['runnerKick', 'windFeet'], foot: 'claw', text: '가장 빠르지만 급히 돌지 못합니다',
  },
  scorpion: {
    trot: 6.6, run: 8.8, quick: 18, stop: 28, turn: [9, 5.4], grip: 15, wind: 10, rest: 8, leap: { name: '옆걸음', far: 4.6, high: 0, time: 0.3, cost: 0.9, any: true },
    shield: 0.7, size: 1.2, needs: 0.9, wild: [1.05, 12], arts: ['pinch', 'venom'], foot: 'leg', text: '등 뒤로도 독침을 놓습니다',
  },
  mammoth: {
    trot: 5.8, run: 9.4, quick: 4.4, stop: 8.5, turn: [2.6, 1.15], grip: 3, wind: 15, rest: 12, leap: { name: '밀고 나가기', far: 5, high: 0, time: 0.7, cost: 2 },
    shield: 0.8, size: 1, needs: 0.9, wild: [1.4, 17], arts: ['tuskSweep', 'trampleOn'], foot: 'pad', text: '무엇도 멈춰 세우지 못합니다',
  },
}
export const RIDE_KINDS = Object.keys(RIDES) as Species[]

/** How two are going along together right now. */
export interface Rein {
  /** How fast it goes the way its nose points, and where the two of them are really carried. */
  v: number
  vx: number
  vz: number
  run: boolean
  /** For how long it has been let run straight on. */
  t: number
}
export const newRein = (): Rein => ({ v: 0, vx: 0, vz: 0, run: false, t: 0 })

/** From 0 to 5: how well it knows the one it carries. */
export const hearts = (a: Animal): number => Math.min(5, Math.floor((a.bond ?? 0) / 20))
/** The better they know each other, the longer it runs for them. */
export const fullWind = (a: Animal): number => RIDES[a.sp]!.wind * (1 + 0.09 * hearts(a))
export const windOf = (a: Animal): number => Math.min(a.wind ?? Infinity, fullWind(a))
/** Whether somebody could sit on it. */
export const carries = (a: Animal): boolean => !!RIDES[a.sp] && a.age >= 0.95 && (a.big ?? 1) >= RIDES[a.sp]!.needs && !a.under && !a.guise && !a.down
export const HEART_NAMES = ['낯선 사이', '아는 사이', '따르는 사이', '믿는 사이', '한 몸 같은 사이', '둘도 없는 짝']
