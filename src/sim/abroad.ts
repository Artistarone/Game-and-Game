// The islands across the sea come to life: who lives there, in what, and how their days go.
// All places in here are counted from the middle of their own island, unless it says otherwise.

import type { ItemId, PieceId, Species } from './data.ts'
import { makeAnimal, populateAnimals } from './animals.ts'
import { artAt, ARTS } from './arts.ts'
import { bound, far, girth, hostile, isPerson, maxHp, type Body, type Slot } from './fight.ts'
import { castLine } from './field.ts'
import { makePerson } from './folk.ts'
import type { Land, LandId } from './land.ts'
import { LIGHT, MIST_SHORE, PIERS, QUAY, RED_SHORE, RING, SNOW_SHORE, WHALER } from './lands.ts'
import { speak } from './law.ts'
import { CARAVAN, HARBOUR, PIRATES, WHALERS, type Person } from './people.ts'
import { LANDS } from './places.ts'
import { range, turn } from './rng.ts'
import { alight, boatOf, chart, helm, HULLS, launch, type Boat } from './sea.ts'
import type { Mime } from './talk.ts'
import { admire, homeward } from './tastes.ts'
import { SPAWN } from './terrain.ts'
import { dearest, worth } from './trade.ts'
import { clearPlot, raiseHouse, type House } from './village.ts'
import { aimAt, type Player, type Toil, type World } from './world.ts'

type Spot = [x: number, z: number]
/** Where a group has settled: the point their places are counted from. It lies on the corner of four tiles. */
export const CAMP: Spot = [-4, -6]
const PORT: Spot = [0, 0]
const HERMIT: Spot = [WHALER.x, WHALER.z]

// ------------------------------------------------------------------------ what stands there

const PORT_HOUSES: House[] = [
  // Where one eats, drinks and hears things.
  { at: [4, -24], w: 5, d: 3, door: ['s', 2], wall: 'pine', trim: 'oak', roof: 'oak', floor: 'oak', things: [['table', 6, -20.5, 'oak', 0], ['chair', 6, -19.3, 'oak', 2], ['chair', 5, -21.5, 'oak', 1], ['table', 12, -20.5, 'pine', 0], ['chair', 12, -19.3, 'oak', 2], ['chair', 13.2, -21.5, 'oak', 3], ['lamp', 9, -20.5, 'oak'], ['chest', 13, -23.3, 'oak', 0], ['bed', 5, -22.8, 'pine', 0], ['rug', 9, -22, 'hideBoar']] },
  // The one to whom it all belongs.
  { at: [18, -24], w: 4, d: 3, door: ['s', 1], wall: 'stone', trim: 'oak', roof: 'pine', floor: 'stone', things: [['bed', 24.6, -22.6, 'oak', 0], ['chest', 19, -23.3, 'oak', 0], ['chest', 20.4, -23.3, 'oak', 0], ['table', 22, -21, 'oak', 1], ['chair', 23.3, -21, 'oak', 3], ['lamp', 19, -19.2, 'oak'], ['rug', 21.4, -19.4, 'hideShark'], ['pot', 25.2, -19, 'flowerRed']] },
  // Goods that were never seen here.
  { at: [4, -14], w: 2, d: 2, door: ['e', 1], wall: 'oak', trim: 'pine', roof: 'fiber', floor: 'pine', things: [['bed', 5, -12.4, 'oak', 0], ['bed', 6.8, -12.8, 'oak', 0], ['chest', 4.8, -10.6, 'oak', 1], ['lamp', 6, -10.6, 'oak']] },
  // The one with the needles.
  { at: [4, 4], w: 2, d: 2, door: ['e', 0], wall: 'birch', trim: 'oak', roof: 'fiber', floor: 'birch', things: [['bed', 5, 6.6, 'birch', 0], ['chest', 7, 7.4, 'birch', 0], ['lamp', 4.7, 4.7, 'oak'], ['pot', 7.3, 6.2, 'flowerRed']] },
  // Sawdust everywhere.
  { at: [4, 12], w: 3, d: 3, door: ['e', 1], wall: 'oak', trim: 'pine', roof: 'oak', floor: 'pine', things: [['bed', 5, 13.4, 'oak', 0], ['bench', 6.6, 17, 'oak', 0], ['chest', 9, 17.2, 'pine', 0], ['lamp', 9.2, 12.8, 'oak'], ['table', 5.2, 16, 'pine', 1]] },
]
const PORT_YARD: [PieceId, number, number, ItemId, number?][] = [
  ['campfire', 18, 0, 'oak'], ['chair', 16, 0.5, 'oak', 1], ['chair', 17, 2, 'pine', 2], ['chair', 19.4, 1.8, 'oak', 2], ['chair', 20, -0.5, 'pine', 3], ['chair', 18.5, -2, 'oak', 0],
  ['stall', 11.5, -11, 'flowerRed', 1], ['stall', 12.5, 7.5, 'flowerBlue', 0], ['furnace', 13, 13.5, 'stone', 3], ['bench', 13, 16, 'oak', 3],
  ['table', 23, 6, 'oak', 0], ['chair', 23, 7.4, 'oak', 2], ['chair', 23, 4.6, 'oak', 0], ['chair', 21.6, 6, 'pine', 1],
  ['lamp', 30, -20, 'oak'], ['lamp', 30, -9, 'oak'], ['lamp', 30, -2, 'oak'], ['lamp', 30, 7, 'oak'], ['lamp', 30, 15, 'oak'], ['lamp', 30, 22, 'oak'], ['lamp', 3, -2.5, 'oak'], ['lamp', 3, 2.5, 'oak'],
  ['banner', 14, -17, 'flowerRed', 0], ['banner', 27, -17, 'flowerBlue', 0], ['banner', 15, 11, 'flowerYellow', 1], ['sign', 4, 1.6, 'pine', 1], ['rug', 21, -14, 'hideShark'],
]
const NOMAD_YARD: [PieceId, number, number, ItemId, number?][] = [
  ['campfire', 0, 0, 'palm'], ['rug', 1.6, 1.8, 'feather', 0], ['rug', -1.9, 1.5, 'fiber', 1], ['rug', -0.4, -2.2, 'feather', 0], ['tent', -5, -4.5, 'feather', 3], ['tent', 1.5, -7, 'hideScorp', 0], ['tent', -6.5, 1.5, 'hideDeer', 3],
  ['lamp', 2.8, -3, 'palm'], ['lamp', -3.6, 4, 'palm'], ['banner', 3.5, 5, 'flowerRed', 0], ['banner', -7.6, -2, 'flowerYellow', 1], ['chest', -3, -6.4, 'palm', 0], ['chest', -7.4, 3.8, 'palm', 1], ['bench', -4.4, -1.6, 'palm', 1], ['furnace', -8.4, -6, 'sandstone', 1],
]
const HERMIT_HOUSE: House = { at: [-6, -4], w: 3, d: 2, door: ['s', 1], wall: 'spruce', trim: 'spruce', roof: 'spruce', floor: 'spruce', things: [['bed', -5, -2, 'spruce', 0], ['bed', -1.2, -2.2, 'spruce', 0], ['chest', -3, -3.3, 'spruce', 0], ['lamp', -3.9, -0.7, 'spruce'], ['rug', -3, -1.5, 'hideMammoth']] }
const HERMIT_YARD: [PieceId, number, number, ItemId, number?][] = [['campfire', 2.5, 2.5, 'spruce'], ['chair', 4.2, 3, 'spruce', 3], ['chair', 2, 4.2, 'spruce', 2], ['bench', 4, -1, 'spruce', 3], ['chest', 2.5, -2.5, 'spruce', 0], ['lamp', -7, 1.5, 'spruce'], ['fence', 6, -3, 'spruce', 1], ['fence', 6, -1, 'spruce', 1]]

const OWN: Partial<Record<LandId, string>> = { red: 'nomad', snow: 'hermit', port: 'port' }
function yard(w: World, x: number, z: number, list: typeof PORT_YARD, own: string) {
  for (const [piece, a, b, mat, r] of list) {
    clearPlot(w, x + a - 0.6, z + b - 0.6, 1.2, 1.2)
    w.raise(piece, x + a, z + b, mat, r ?? 0, own)
  }
}
function build(w: World, l: Land) {
  const own = OWN[l.id]!
  const at = ([x, z]: Spot): Spot => [l.ox + x, l.oz + z]
  if (l.id === 'red') {
    const [x, z] = at(CAMP)
    w.clearGround(x, z, 8.5)
    yard(w, x, z, NOMAD_YARD, own)
  } else if (l.id === 'snow') {
    const [x, z] = at(HERMIT)
    w.clearGround(x, z, 7.5)
    raiseHouse(w, x, z, HERMIT_HOUSE, own)
    yard(w, x, z, HERMIT_YARD, own)
  } else if (l.id === 'port') {
    const [x, z] = at(PORT)
    for (const n of [...w.nodesNear(x + 16, z, 30)]) if (n.x > x + QUAY.x0 && n.x < x + QUAY.x1 + 1 && Math.abs(n.z - z) < QUAY.z1 && n.kind !== 'barrel') w.dropNode(n)
    for (const h of PORT_HOUSES) raiseHouse(w, x, z, h, own)
    yard(w, x, z, PORT_YARD, own)
    for (const p of PIERS) for (let i = 0; i < p.n; i++) for (let k = 0; k < p.w; k++) w.raise('dock', x + p.x + i * 2, z + p.z + k * 2, i % 3 ? 'oak' : 'pine', 0, own)
    // The ring, with a way in on two sides.
    w.clearGround(x + RING.x, z + RING.z, RING.r + 1)
    const [cx, cz] = [x + RING.x + 1, z + RING.z + 1]
    for (let i = -3; i < 3; i++) {
      for (const s of [-1, 1]) {
        w.raise('fence', cx + i * 2 + 1, cz + s * 6, 'oak', 0, own)
        if (i !== (s < 0 ? 0 : -1)) w.raise('fence', cx + s * 6, cz + i * 2 + 1, 'oak', 1, own)
      }
    }
    for (const [a, b] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) w.raise('lamp', cx + a, cz + b, 'oak', 0, own)
    w.raise('tent', cx - 9, cz + 1, 'hideMammoth', 3, own)
    // Whoever keeps the light sleeps beside it.
    w.raise('tent', x + LIGHT.x + 5.5, z + LIGHT.z - 1, 'hideMoose', 1, own)
    w.raise('campfire', x + LIGHT.x + 5, z + LIGHT.z + 3.5, 'oak', 0, own)
    w.raise('chest', x + LIGHT.x + 7.5, z + LIGHT.z + 0.5, 'oak', 1, own)
  }
  for (const s of w.structs.values()) if (s.own === own && s.piece === 'sign') s.text = '까마귀 부두\n\n법 없음. 외상 없음.\n잃어버린 물건은 잃어버린 것.'
  store(w, own)
}
/** What lies in the chests of those who live there. */
function store(w: World, own: string) {
  const pool: Record<string, [ItemId, number, number][]> = {
    port: [['oak', 6, 14], ['fiber', 8, 16], ['iron', 2, 4], ['copper', 2, 5], ['gold', 1, 2], ['sulfur', 3, 6], ['firepot', 2, 4], ['coin', 20, 60], ['bandage', 2, 5], ['tuna', 1, 3], ['dyeInk', 1, 2], ['pearl', 1, 1], ['hideShark', 1, 3], ['obsidian', 1, 3]],
    nomad: [['date', 4, 9], ['cactus', 3, 6], ['feather', 3, 6], ['goldOre', 2, 5], ['sulfur', 3, 7], ['sandstone', 6, 12], ['coin', 10, 30], ['copper', 2, 4], ['hideScorp', 1, 2]],
    hermit: [['spruce', 6, 14], ['hideSeal', 1, 3], ['hideFrost', 1, 2], ['meat', 3, 6], ['ivory', 1, 1], ['snowberry', 4, 8], ['ice', 4, 8], ['coin', 8, 20], ['bone', 3, 6]],
  }
  for (const s of w.structs.values()) {
    if (s.own !== own || !s.box) continue
    for (let i = 0; i < 3; i++) {
      const [id, a, b] = pool[own][Math.floor(w.rng() * pool[own].length)]
      const n = Math.round(range(w.rng, a, b))
      const same = s.box.find((q) => q?.id === id)
      if (same) same.n = Math.min(id === 'coin' ? 120 : 30, same.n + n)
      else if (s.box.indexOf(null) < 9) s.box[s.box.indexOf(null)] = { id, n }
    }
  }
}
export function restock(w: World) {
  for (const own of Object.values(OWN)) store(w, own)
}

/** Houses, people and beasts of an island that has just risen. What is there already is let be. */
export function settleLand(w: World, l: Land) {
  const own = OWN[l.id]
  // Nobody has ever stayed on the island in the mist.
  if (!own) return populateAnimals(w, l.id)
  let there = false
  for (const s of w.structs.values()) if (s.own === own) there = true
  if (!there) build(w, l)
  const come = (list: Person[], [x, z]: Spot) => {
    for (const t of list) if (!w.players.some((p) => p.id === t.id) && !w.resting.some((p) => p.id === t.id)) w.players.push(makePerson(w, t, [l.ox + x, l.oz + z]))
  }
  if (l.id === 'red') {
    come(CARAVAN, CAMP)
    if (!w.animals.some((a) => a.owner === 'n-nuri')) for (const [x, z] of [[-9.5, 5.5], [-7, 8.5]]) {
      const a = makeAnimal(w, 'runner', l.ox + CAMP[0] + x, l.oz + CAMP[1] + z)
      a.owner = 'n-nuri'
      w.animals.push(a)
    }
  } else if (l.id === 'snow') come(WHALERS, HERMIT)
  else if (l.id === 'port') come(HARBOUR, PORT)
  populateAnimals(w, l.id)
}
/** Where one comes to: the shore of the island one has fallen on or near. */
export function shoreOf(w: World, x: number, z: number): [number, number] {
  let l: Land = w.terrain.home
  let d = Infinity
  for (const q of w.terrain.lands) {
    const e = Math.hypot(x - q.ox, z - q.oz)
    if (e < d && (SHORES[q.id] || q === w.terrain.home)) [l, d] = [q, e]
  }
  const s = SHORES[l.id]
  return s ? [l.ox + s[0], l.oz + s[1]] : [SPAWN.x, SPAWN.z]
}
const SHORES: Partial<Record<LandId, Spot>> = { red: [RED_SHORE.x, RED_SHORE.z], snow: [SNOW_SHORE.x, SNOW_SHORE.z], port: [4, 51], mist: [MIST_SHORE.x - 2, MIST_SHORE.z - 1] }

// ------------------------------------------------------------------------ what lies buried

const HIDDEN: [LandId, number, number][] = [
  ['home', -20, -93], ['home', 38, -57], ['home', -91, -30], ['red', 112, 4], ['red', -32, -59], ['red', 43, 62], ['red', 72, -1], ['snow', -86, -31], ['snow', -81, 51], ['snow', 70, -28],
  ['port', -20, -56], ['port', -49, 18], ['port', -84, -66], ['port', -78, 73], ['port', 26, -98], ['port', 82, 88], ['port', 96, -70],
  ['mist', -86, 6], ['mist', 28, -84], ['mist', 30, 76],
]
/** Spots where somebody may have hidden something, in the world. */
export const TREASURES: [number, number][] = HIDDEN.map(([id, x, z]) => [LANDS[id].x + x, LANDS[id].z + z])
/** What rises when one digs where one should not. */
export function guardians(w: World, p: Player, x: number, z: number) {
  const land = w.terrain.at(x, z)?.id
  const sp: Species = w.terrain.deep(x, z) ? 'shark' : land === 'red' ? 'scorpion' : land === 'snow' ? 'frostwolf' : land === 'mist' ? 'lurker' : 'sprite'
  for (let i = 0; i < (sp === 'sprite' ? 3 : 2); i++) for (let k = 0; k < 14; k++) {
    const a = w.rng() * 6.283
    const d = sp === 'shark' ? 14 : range(w.rng, 4.5, 7)
    const [ax, az] = [x + Math.sin(a) * d, z + Math.cos(a) * d]
    if (sp === 'shark' ? !w.terrain.deep(ax, az) || w.blocked(ax, az) : !w.stands(ax, az)) continue
    const q = makeAnimal(w, sp, ax, az)
    Object.assign(q, { foe: p.id, angry: 25, st: 'recover', t: 0.9, dir: a + Math.PI, ...(sp === 'sprite' ? { home: [x, z] } : {}) })
    w.animals.push(q)
    w.emit({ t: 'fx', k: sp === 'shark' ? 'splash' : 'rise', x: ax, z: az, r: 1 })
    break
  }
}

// ------------------------------------------------------------------------ how a day goes

type Do = 'stand' | 'sit' | 'bed' | 'fish' | Toil | Mime
/** A place, what one looks at from there, and what one does. */
type Stay = [x: number, z: number, fx: number, fz: number, what: Do]
interface Days {
  day: Stay[]
  eve: Stay[]
  night: Stay
}
const DAYS: Record<string, Days> = {
  'p-seorin': { day: [[17, -5.5, 30, -5, 'stand'], [28.6, -5, 40, -5, 'stand'], [28.6, 9, 40, 9, 'stand'], [21.6, -16.6, 21, -8, 'stand']], eve: [[18.5, -2, 18, 0, 'sit'], [24, -8, 18, 0, 'stand']], night: [24.6, -22.6, 0, 0, 'bed'] },
  'p-dambi': { day: [[9.6, -10, 20, -9, 'stand'], [9.6, -10, 11.5, -11, 'stand'], [10, -13, 11.5, -11, 'pick']], eve: [[9.6, -10, 20, -9, 'stand']], night: [5, -12.4, 0, 0, 'bed'] },
  'p-oksim': { day: [[7, -21.8, 6, -20.5, 'stir'], [11, -21.8, 12, -20.5, 'knead'], [9, -17, 14, -8, 'stand']], eve: [[7, -21.8, 6, -20.5, 'stir'], [9, -17, 14, -8, 'stand']], night: [5, -22.8, 0, 0, 'bed'] },
  'p-dogyeom': { day: [[-20, 24, -10, 24, 'stand'], [-18, 26, -20, 24, 'cheer'], [-22, 22, -20, 24, 'hoe']], eve: [[-20, 24, -10, 24, 'stand'], [-23, 25, -10, 24, 'cheer']], night: [-26.6, 25, -20, 24, 'sit'] },
  'p-hongi': { day: [[23, 7.4, 23, 6, 'sit']], eve: [[23, 7.4, 23, 6, 'sit']], night: [6.8, -12.8, 0, 0, 'bed'] },
  'p-mireu': { day: [[12, 16, 13, 16, 'forge'], [16, 21, 18, 22, 'sew'], [16, 23, 19, 22, 'forge'], [28.6, 12, 40, 11, 'stand']], eve: [[19.4, 1.8, 18, 0, 'sit']], night: [5, 13.4, 0, 0, 'bed'] },
  'p-chohui': { day: [[9.4, 5, 20, 5, 'stand'], [11, 7.2, 12.5, 7.5, 'pick'], [9.4, 8.6, 20, 8, 'sew']], eve: [[17, 2, 18, 0, 'sit'], [9.4, 5, 20, 5, 'stand']], night: [5, 6.6, 0, 0, 'bed'] },
  'p-morae': { day: [[-29, -28, -20, -28, 'sit'], [-31, -29, -10, 0, 'stand'], [-27.6, -30.4, -29, -29.5, 'stoke']], eve: [[-31, -29, -10, 0, 'stand'], [-29, -28, -29, -29.5, 'sit']], night: [-31, -29, 30, 20, 'stand'] },
  'p-manseok': { day: [[27.6, 18, 40, 18, 'lie'], [26, 14, 40, 14, 'stand']], eve: [[16, 0.5, 18, 0, 'sit'], [20.6, 2.4, 18, 0, 'dance']], night: [27.6, 18, 40, 18, 'lie'] },
  'n-sara': { day: [[1.6, 1.6, 0, 0, 'sit'], [2.6, 5, 10, 8, 'stand'], [-3, -5, -3, -6.4, 'pick']], eve: [[1.6, 1.8, 0, 0, 'sit'], [1.6, 1.8, 0, 0, 'clap']], night: [-3.4, -3.4, 0, 0, 'lie'] },
  'n-nuri': { day: [[-5.4, 5.2, -9, 6, 'stand'], [-5, 7, -7, 8.5, 'stir'], [-2.6, 5.4, 4, 8, 'stand']], eve: [[-1.9, 1.5, 0, 0, 'sit'], [2.4, 0.6, 0, 0, 'dance']], night: [-5, 3.2, 0, 0, 'lie'] },
  'n-harang': { day: [[-7.2, -6, -8.4, -6, 'forge'], [-5.4, -1.6, -4.4, -1.6, 'forge'], [-7.2, -5, -8.4, -6, 'stoke']], eve: [[-0.4, -2.2, 0, 0, 'sit']], night: [-6.4, -0.8, 0, 0, 'lie'] },
  'n-iseul': { day: [[4.6, 7, 9, 12, 'stand'], [-1.5, 8, 4, 14, 'stand'], [5, 3, 12, 0, 'stand']], eve: [[4.6, 7, 9, 12, 'stand']], night: [3.4, 3.6, 9, 12, 'stand'] },
  'n-maru': { day: [[-1.6, -3.6, 0, 0, 'sit'], [-0.4, -2.2, 0, 0, 'knead']], eve: [[-2.6, -0.8, 0, 0, 'knead'], [-2.6, -0.8, 0, 0, 'knead'], [-1.4, 2.6, 0, 0, 'dance']], night: [0.4, -5, 0, 0, 'lie'] },
  'w-mureu': { day: [[2.9, -1, 4, -1, 'sew'], [4.2, 1, 12, 6, 'stand'], [1.2, -2.4, 2.5, -2.5, 'pick'], [4.2, 3, 2.5, 2.5, 'sit']], eve: [[4.2, 3, 2.5, 2.5, 'sit']], night: [-5, -2, 0, 0, 'bed'] },
  'w-seha': { day: [[-48.4, -33.4, -51, -34, 'fish']], eve: [[2, 4.2, 2.5, 2.5, 'sit']], night: [-1.2, -2.2, 0, 0, 'bed'] },
}
/** The point somebody's places are counted from, in the world. */
function rootOf(w: World, p: Player): Spot | null {
  const id: LandId = p.id[0] === 'p' ? 'port' : p.id[0] === 'n' ? 'red' : 'snow'
  const l = w.terrain.land(id)
  const [x, z] = id === 'port' ? PORT : id === 'red' ? CAMP : HERMIT
  return l.ready ? [l.ox + x, l.oz + z] : null
}
/** Where somebody out there sleeps. */
export function nightAt(w: World, p: Player): Spot | null {
  const root = DAYS[p.id] ? rootOf(w, p) : null
  return root && [root[0] + DAYS[p.id].night[0], root[1] + DAYS[p.id].night[1]]
}
/** What the people of the other islands do when nobody troubles them. */
export function dwell(w: World, p: Player, dt: number) {
  const m = p.mind!
  const by = w.players.find((q) => q.talking === p.id)
  if (by && p.act.k !== 'sleep') {
    if (p.goal || p.path) w.halt(p)
    if (p.act.k !== 'sit') {
      if (p.act.k !== 'idle') p.act = { k: 'idle' }
      p.dir += turn(p.dir, Math.atan2(by.x - p.x, by.z - p.z)) * Math.min(1, dt * 8)
    }
    return
  }
  const days = DAYS[p.id]
  const root = rootOf(w, p)
  if (!days || !root) return
  // The harbour lives by night.
  const late = p.band === 'port' ? 2.4 : 22.4
  const h = w.hour
  const plan = h > (p.band === 'port' ? 8 : 5.6) && h < 18.2 ? 'work' : (late > 12 ? h >= 18.2 && h < late : h >= 18.2 || h < late) ? 'dusk' : 'sleep'
  if (plan !== m.plan) {
    m.plan = plan
    m.at = m.tries = 0
    m.wait = Math.min(m.wait, range(w.rng, 0, 2))
    if (p.act.k === 'sleep' || p.act.k === 'fish' || p.act.k === 'sit' || p.act.k === 'mime') {
      if (p.act.k === 'sleep') for (let i = 0; i < 3; i++) w.slide(p, 0, 0.3, 0.3, 'person')
      p.act = { k: 'idle' }
    }
  }
  if (p.act.k === 'sleep' || p.act.k === 'fish') return
  if (p.path || p.goal || m.wait > 0 || (p.act.k !== 'idle' && p.act.k !== 'sit')) {
    if (p.act.k === 'sit') p.speed = 0
    return
  }
  if (plan !== 'sleep' && (homeward(w, p) || admire(w, p))) return
  const list = plan === 'work' ? days.day : plan === 'dusk' ? days.eve : [days.night]
  const [sx, sz, fx, fz, what] = list[m.at % list.length]
  const [x, z] = [root[0] + sx, root[1] + sz]
  const d = Math.hypot(p.x - x, p.z - z)
  if (d > (what === 'bed' ? 1.9 : 0.5) && m.tries++ < 4) {
    w.goTo(p, x, z)
    m.wait = 0.4
    return
  }
  m.tries = 0
  m.at++
  p.dir = Math.atan2(root[0] + fx - p.x, root[1] + fz - p.z)
  const crowd = w.players.some((q) => !q.mind && Math.hypot(q.x - p.x, q.z - p.z) < 13)
  if (crowd) speak(w, p, plan === 'dusk' ? 'dusk' : h < 9 ? 'dawn' : 'idle', 0.32)
  if (what === 'bed') {
    let r = 0
    for (const s of w.propsNear(x, z, 0.8)) if (s.piece === 'bed') r = s.r
    Object.assign(p, { x, z, y: w.groundY(x, z), dir: r * (Math.PI / 2), speed: 0, path: null, act: { k: 'sleep', t: 0, len: 9 } })
  } else if (what === 'fish') {
    if (castLine(w, p, root[0] + fx, root[1] + fz)) m.wait = 6
  } else if (what === 'stand') m.wait = range(w.rng, 6, 16)
  else if (what === 'sit') {
    // Where a chair is one sits on it, elsewhere on the ground.
    if (d < 1.2) Object.assign(p, { x, z })
    p.act = { k: 'sit' }
    m.wait = range(w.rng, 9, 22)
  } else if (what === 'lie' || what === 'dance' || what === 'clap' || what === 'cheer') {
    p.act = { k: 'mime', what, t: 0, len: what === 'lie' ? 40 : range(w.rng, 4, 9) }
    m.wait = range(w.rng, 1, 4)
  } else {
    p.act = { k: 'toil', what: what as Toil, t: 0, len: range(w.rng, 3, 7) }
    m.wait = range(w.rng, 0.5, 2.5)
  }
}

// ------------------------------------------------------------------------ those aboard

/** Arts that need no more room than a deck has. */
const DECK_ARTS = (id: string) => !ARTS[id as keyof typeof ARTS].flow && !['hopShot', 'glide', 'soulWalk'].includes(id)
/** On a ship the feet stay where they are. The hands do not. */
export function deckhand(w: World, p: Player) {
  const m = p.mind!
  if (bound(p)) return
  const b = boatOf(w, p)
  if (!b) return
  const L = m.with ? w.players.find((q) => q.id === m.with) : null
  // The contract holds until they are back on land.
  if (m.with && (!L || (L.aboard !== p.aboard && Math.hypot(L.x - p.x, L.z - p.z) > 60))) m.with = null
  if (!m.with && p.band !== 'pirate') return alight(w, p)
  if (m.look <= 0) {
    m.look = range(w.rng, 0.3, 0.6)
    let best: Body | null = null
    let bd = far(p.gear.hand) || p.helm ? 22 : 9
    for (const q of [...w.players, ...w.animals]) {
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d >= bd || q.id === p.id || (q.aboard ?? null) === p.aboard || !hostile(w, p, q)) continue
      // Companions leave those alone who leave them alone.
      if (L && !(isPerson(q) ? q.band === 'pirate' || q.mind?.foe === L.id : q.foe === L.id || q.sp === 'shark')) continue
      if (!L && !isPerson(q)) continue
      // While the two captains talk nobody else opens the quarrel.
      if (L && isPerson(q) && q.band === 'pirate' && truce(w, L)) continue
      ;[best, bd] = [q, d]
    }
    if (best && m.foe === null) speak(w, p, 'see', 0.3)
    m.foe = best?.id ?? null
  }
  const foe = m.foe === null ? undefined : w.body(m.foe)
  if (!foe || foe.hp <= 0) {
    m.foe = null
    if (p.goal) w.halt(p)
    return
  }
  // Between two blows the red sail shouts, reloads, and holds on to something.
  if (p.band === 'pirate' && p.beat !== m.seen) {
    m.seen = p.beat
    m.tries = w.now + range(w.rng, 1.5, 2.9)
    p.goal = null
  }
  if (p.act.k !== 'idle') return
  const d = Math.hypot(foe.x - p.x, foe.z - p.z)
  if (m.wait <= 0) for (const s of ['e', 'w', 'q', 'r'] as Slot[]) {
    const id = artAt(p, s)
    if (!id || p.cds[id] || !DECK_ARTS(id)) continue
    const a = ARTS[id]
    if (id === 'fullSail' || id === 'paddle') continue
    if (!a.use || d < a.use[0] || d > a.use[1] + girth(foe)) continue
    // A raft is not worth a pot of fire.
    if (id === 'firepots' && (!isPerson(foe) || boatOf(w, foe)?.kind !== 'sail')) continue
    const lead = Math.min(1.1, d / 26)
    const v = isPerson(foe) ? (boatOf(w, foe)?.v ?? foe.speed) : foe.speed
    const dir = isPerson(foe) ? (boatOf(w, foe)?.dir ?? foe.dir) : foe.dir
    w.cast(p, s, foe.x + Math.sin(dir) * v * lead, foe.z + Math.cos(dir) * v * lead, 0.45)
    m.wait = range(w.rng, 2.2, 4.4) * (1.5 - 0.6 * m.nerve) * (p.helm ? 2 : 1.3)
    return
  }
  if (p.band === 'pirate' && w.now < m.tries) return void (p.goal && w.halt(p))
  if (!p.helm && !(p.goal && 'hit' in p.goal && p.goal.hit && p.goal.id === foe.id)) w.use(p, aimAt(foe))
}

// ------------------------------------------------------------------------ the red sail

/** Where they lie in wait, counted from the harbour. */
const PATROL: Spot[] = [[96, -26], [128, 60], [70, 132], [-40, 140], [-120, 92], [-138, -20], [-90, -120], [30, -146], [110, -96]]
let think = 0
export function tickPirates(w: World, dt: number) {
  const l = w.terrain.land('port')
  const near = w.players.some((p) => !p.mind && !p.dead && Math.hypot(p.x - l.ox, p.z - l.oz) < 260)
  let ship: Boat | undefined
  for (const b of w.boats.values()) if (b.own === 'pirate') ship = b
  if (!ship) {
    if (!near || !l.ready || w.days < w.pirateBack) return
    // It sets out where nobody is looking.
    const at = PATROL.find(([x, z]) => w.players.every((p) => p.mind || Math.hypot(p.x - l.ox - x, p.z - l.oz - z) > 95))
    if (!at) return
    ship = launch(w, 'sail', l.ox + at[0], l.oz + at[1], 0, 'oak', 'pirate')
    ship.dye = 0xb8322a
    const loot: [ItemId, number, number][] = [['coin', 40, 110], ['gold', 1, 4], ['iron', 2, 5], ['firepot', 2, 5], ['pearl', 0, 2], ['hideShark', 1, 3], ['bandage', 2, 5], ['oak', 6, 14], ['dyeInk', 0, 2]]
    ship.hold = ship.hold.map((_, i) => {
      const q = loot[i]
      const n = q ? Math.round(range(w.rng, q[1], q[2])) : 0
      return n > 0 ? { id: q[0], n } : null
    })
    if (w.rng() < 0.5) ship.hold[loot.length] = chart(w, '비연')
    PIRATES.forEach((t, i) => {
      const p = makePerson(w, t, [ship!.x, ship!.z])
      p.aboard = ship!.id
      ship!.crew[[0, 1, 3, 4][i]] = p.id
      w.players.push(p)
    })
    return
  }
  const crew = w.players.filter((p) => p.band === 'pirate' && p.aboard === ship!.id && !p.dead)
  if (!crew.length) {
    // Whoever comes first may have it.
    ship.own = ''
    w.pirateBack = w.days + 1.4
    w.tell('붉은 돛의 배가 주인을 잃고 떠돈다.')
    return
  }
  // Nobody watches, nobody sails. Far from everyone it is simply gone.
  if (!near) {
    w.boats.delete(ship.id)
    w.players = w.players.filter((p) => p.band !== 'pirate')
    return
  }
  let cap = helm(w, ship)
  if (!cap) {
    const at = ship.crew.indexOf(crew[0].id)
    if (at > 0) {
      ship.crew[0] = crew[0].id
      ship.crew[at] = null
    }
    cap = crew[0]
  }
  if ((think -= dt) > 0) return
  think = 0.7
  let prey: Player | null = null
  let pd = 78
  for (const p of w.players) {
    // They will not come near the one that carries an island.
    if (p.mind || p.dead || p.aboard === null || passage(w, p) || boatOf(w, p)?.kind === 'whale') continue
    // Nobody fights in front of the harbour. It scares the money.
    if (Math.hypot(p.x - l.ox - 46, p.z - l.oz) < 44) continue
    const d = Math.hypot(p.x - ship.x, p.z - ship.z)
    if (d < pd) [prey, pd] = [p, d]
  }
  const m = cap.mind!
  if (w.parley && w.now > w.parley.until + 60 && prey?.id !== w.parley.who) w.parley = null
  if (prey) {
    const b = boatOf(w, prey)
    if (w.parley?.who !== prey.id) {
      if (pd < 17) {
        w.parley = { who: prey.id, from: w.now, until: w.now + 15 }
        hail(w, cap, prey)
      }
    } else if (w.now < w.parley.until) {
      if (pd > 34) provoke(w, prey)
    } else if (!w.parley.last && prey.hp < maxHp(prey) * 0.4 && pd < 26) {
      // The dead pay nothing. Before it comes to that they ask once more.
      w.parley = { who: prey.id, from: w.now, until: w.now + 13, last: true }
      for (const p of [prey, ...w.players.filter((q) => q.aboard === ship!.id || q.mind?.with === prey.id)]) {
        if (p.mind) p.mind.foe = null
        if (p.goal && 'hit' in p.goal && p.goal.hit) w.halt(p)
        if (p.act.k === 'swing') p.act = { k: 'idle' }
      }
      const ours = (s: { by: Body['id'] }) => s.by === prey.id || crew.some((p) => p.id === s.by)
      for (const k of ['shots', 'zones', 'marks'] as const) for (let i = w[k].length; i--; ) if (ours(w[k][i] as { by: Body['id'] })) w[k].splice(i, 1)
      hail(w, cap, prey)
    }
    // Alongside, a little ahead, on the side where they already are.
    const off = b ? turn(b.dir, Math.atan2(ship.x - b.x, ship.z - b.z)) : 1
    const side = Math.abs(off) < 0.3 || Math.abs(off) > 2.85 ? 1 : Math.sign(off)
    const dir = b?.dir ?? prey.dir
    const v = b?.v ?? 0
    // They keep their distance until there is something to throw, and give way to a bow that comes towards them.
    const gap = (b?.kind === 'sail' ? 8.5 : 6) + (w.parley?.who === prey.id && w.now >= w.parley.until ? 0 : 5) + (v > 2 && Math.abs(off) < 1.2 && pd > 14 ? 12 : 0)
    const [x, z] = [prey.x + Math.cos(dir) * side * gap + Math.sin(dir) * v * 1.6, prey.z - Math.sin(dir) * side * gap + Math.cos(dir) * v * 1.6]
    cap.path = Math.hypot(x - ship.x, z - ship.z) < 3 ? null : w.route('boat', ship.x, ship.z, x, z, 3, 7000)
    if (pd > 30 && !ship.rush && w.rng() < 0.1) ship.rush = 5
    return
  }
  // Whoever has paid is given room: they sheer off on the side where they are.
  for (const p of w.players) {
    const b = p.mind ? null : boatOf(w, p)
    if (!b || Math.hypot(b.x - ship.x, b.z - ship.z) > 20) continue
    const side = Math.sign(turn(b.dir, Math.atan2(ship.x - b.x, ship.z - b.z))) || 1
    const [x, z] = [ship.x + Math.sin(b.dir) * 14 + Math.cos(b.dir) * side * 20, ship.z + Math.cos(b.dir) * 14 - Math.sin(b.dir) * side * 20]
    if (w.terrain.coastal(x, z) < -8) {
      cap.path = [[x, z]]
      return
    }
  }
  const [px, pz] = PATROL[m.at % PATROL.length]
  if (Math.hypot(l.ox + px - ship.x, l.oz + pz - ship.z) < 14) m.at++
  else if (!cap.path?.length) cap.path = w.route('boat', ship.x, ship.z, l.ox + px, l.oz + pz, 6, 9000)
}
function hail(w: World, cap: Player, prey: Player) {
  cap.mind!.hush = 0
  speak(w, cap, 'halt', 2)
  prey.talking = cap.id
  // They do not all let go at the same moment.
  for (const p of w.players) if (p.band === 'pirate') p.mind!.wait = w.parley!.until - w.now + range(w.rng, 0.3, 5)
  w.emit({ t: 'talk', by: prey.id, who: cap.id, arrest: true })
}
/** Whether there is still time to answer them. */
export const truce = (w: World, p: Player) => w.parley?.who === p.id && w.now < w.parley.until
/** Whether the red sail lets someone pass. */
export const passage = (w: World, p: Player) => p.deeds.sea > w.days
/** Whoever runs or strikes has given an answer too. */
export function provoke(w: World, by: Body) {
  const p = isPerson(by) ? (by.mind ? w.players.find((q) => q.id === by.mind!.with) : by) : w.players.find((q) => q.id === by.owner)
  // An arrow that was already on its way breaks no word.
  if (!p || p.mind || (w.parley?.who === p.id && (w.now >= w.parley.until || w.now < w.parley.from + 1))) return
  w.parley = { who: p.id, from: 0, until: w.now, last: w.parley?.who === p.id && w.parley.last }
  for (const q of w.players) if (q.band === 'pirate' && q.mind) [q.mind.look, q.mind.wait] = [0, range(w.rng, 0.3, 5)]
  if (p.talking && w.players.some((q) => q.id === p.talking && q.band === 'pirate')) p.talking = null
}
/** What they want for letting one go. */
export const tribute = (w: World, p: Player) => Math.round(Math.min(200, Math.max(40, w.count(p, 'coin') * 0.3)) * (w.parley?.who === p.id && w.parley.last ? 1.5 : 1))
/** The three best things out of someone's bag. True if it was worth the trouble. */
export function frisk(w: World, p: Player): boolean {
  const red = [...w.boats.values()].find((q) => q.own === 'pirate')
  const best = dearest(p.bag, 3).filter((i) => worth(p.bag[i]!) * p.bag[i]!.n >= 4)
  for (const i of best) {
    const at = red?.hold.indexOf(null) ?? -1
    if (red && at >= 0) red.hold[at] = p.bag[i]
    p.bag[i] = null
  }
  return best.length > 0
}
/** Hands over what is in the hold. */
export function strip(w: World, p: Player) {
  const [b, red] = [boatOf(w, p), [...w.boats.values()].find((q) => q.own === 'pirate')]
  if (!b) return
  for (const s of b.hold) if (s && red) {
    const at = red.hold.indexOf(null)
    if (at >= 0) red.hold[at] = s
  }
  b.hold.fill(null)
}

// ------------------------------------------------------------------------ a ship for shells

export const SHIP_PRICE = 320
/** A free place along the piers. */
export function berth(w: World): { x: number; z: number; r: number } | null {
  const l = w.terrain.land('port')
  for (const p of PIERS) for (const s of [1, -1]) for (const i of [3, 6]) {
    const [x, z] = [l.ox + p.x + i * 2, l.oz + p.z + s * (1.4 + HULLS.sail.wide + 0.4)]
    if (w.canPlace('sail', x, z, 1).ok) return { x, z, r: 1 }
  }
  return null
}
