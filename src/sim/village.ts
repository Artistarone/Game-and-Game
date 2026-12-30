// The village: its houses, and what the people in it do all day.

import { NODES, SPECIES, type ItemId, type PieceId, type Stack } from './data.ts'
import { range, turn } from './rng.ts'
import { type Player, type Struct, type Toil, type World } from './world.ts'
import { shoo } from './animals.ts'
import { makeNode } from './populate.ts'
import { hostile } from './fight.ts'
import { grown, tend, watery } from './field.ts'
import { call, speak, warm } from './law.ts'
import { personOf, SETTLERS } from './people.ts'
import { keep, likes, stow, wants, worth } from './trade.ts'
import { adores, admire, fancy, homeward, scrub } from './tastes.ts'
import { LAKE } from './terrain.ts'

/** Metres from the middle of the village, which is always on the corner of four tiles. */
type Spot = [x: number, z: number]
export interface House {
  at: Spot
  /** Tiles from west to east and from north to south. */
  w: number
  d: number
  door: ['s' | 'e' | 'w', number]
  wall: ItemId
  trim: ItemId
  roof: ItemId
  floor: ItemId
  things: [PieceId, number, number, ItemId, number?][]
}
const HOUSES: House[] = [
  // The smith and the woodcutter.
  { at: [2, -8], w: 3, d: 2, door: ['s', 1], wall: 'stone', trim: 'oak', roof: 'oak', floor: 'stone', things: [['bed', 3, -6, 'oak', 0], ['bed', 7, -6, 'oak', 0], ['chest', 5, -7.3, 'oak', 0], ['lamp', 4.2, -4.8, 'oak'], ['rug', 5, -5.2, 'hideBoar']] },
  // The cook and the healer.
  { at: [-8, -8], w: 3, d: 2, door: ['s', 1], wall: 'birch', trim: 'pine', roof: 'fiber', floor: 'pine', things: [['bed', -7, -6, 'pine', 0], ['bed', -3, -6, 'pine', 0], ['chest', -5, -7.3, 'pine', 0], ['lamp', -5.9, -4.8, 'oak'], ['pot', -3.1, -4.7, 'flowerRed'], ['rug', -5, -5.4, 'fiber']] },
  // The tailor and the hunter.
  { at: [-12, -2], w: 2, d: 2, door: ['e', 1], wall: 'pine', trim: 'birch', roof: 'birch', floor: 'birch', things: [['bed', -11, 0, 'birch', 0], ['bed', -9.4, -0.8, 'birch', 0], ['chest', -11.4, 1.4, 'birch', 1], ['lamp', -10.1, 1.4, 'oak']] },
  // The guards.
  { at: [6, 2], w: 2, d: 2, door: ['w', 1], wall: 'stone', trim: 'pine', roof: 'pine', floor: 'oak', things: [['bed', 7.2, 3.2, 'oak', 0], ['bed', 9, 3.2, 'oak', 0], ['chest', 9.4, 5.4, 'oak', 1], ['lamp', 8, 5.3, 'oak']] },
  // The farmer and the fisherman.
  { at: [-4, 6], w: 2, d: 2, door: ['s', 1], wall: 'oak', trim: 'birch', roof: 'fiber', floor: 'pine', things: [['bed', -3, 7.8, 'pine', 0], ['bed', -1, 7.8, 'pine', 0], ['chest', -3.4, 9.4, 'pine', 1], ['lamp', -2, 6.8, 'oak']] },
]
/** What stands out in the open. */
const YARD: [PieceId, number, number, ItemId, number?][] = [
  ['campfire', -3.5, 0.5, 'oak'], ['chair', -5.5, 1, 'oak', 1], ['chair', -4.5, 2.4, 'birch', 2], ['chair', -2.4, 2.3, 'oak', 2], ['chair', -1.5, 0.5, 'pine', 3], ['chair', -2.5, -1.2, 'oak', 0],
  ['table', -5.5, -2.5, 'pine', 1], ['pot', -7.6, -3.3, 'flowerYellow'], ['pot', -2.4, -3.3, 'flowerRed'],
  ['furnace', 3.4, -2.6, 'stone', 0], ['bench', 6.4, -2.5, 'oak', 0], ['lamp', 8.4, -3.5, 'oak'],
  ['bench', -10.4, 3.4, 'birch', 0], ['banner', -12.4, 3, 'flowerBlue'], ['banner', -8.4, 3, 'flowerRed'], ['rug', -10.4, 5, 'hideDeer'],
  ['stall', 9.6, -3.4, 'flowerYellow', 0], ['sign', 4, 0.5, 'pine', 0],
  ['lamp', 11, -1, 'oak'], ['lamp', 11, 1.4, 'oak'], ['banner', 11.6, 2.6, 'flowerBlue', 1], ['banner', 11.6, -2, 'flowerBlue', 1], ['lamp', -5.4, 4.4, 'oak'], ['lamp', 3.4, 7.4, 'oak'], ['chest', 3, 6, 'pine', 0],
]
/** Tiles of the field, and its fence. */
const FIELD = { x: 4, z: 8, w: 3, d: 3 }
const SITES: Spot[] = [[2, 32], [-52, 40], [30, 4], [86, 34], [-60, 6]]

export function foundVillage(w: World): boolean {
  if (w.village) return true
  const fits = ([cx, cz]: Spot) => {
    for (const s of w.structs.values()) if (Math.hypot(s.x - cx, s.z - cz) < 17) return false
    for (const h of HOUSES) for (let i = 0; i <= h.w; i++) for (let j = 0; j <= h.d; j++) {
      const [x, z] = [cx + h.at[0] + i * 2, cz + h.at[1] + j * 2]
      if (!w.terrain.canStand(x, z) || w.terrain.h(x, z) < 0.6 || w.terrain.slope(x, z) > 0.3) return false
    }
    return true
  }
  const at = SITES.find(fits)
  if (!at) return false
  w.village = at
  build(w, at)
  shoo(w, at[0], at[1], 20)
  return true
}
/** Takes away what grows on a rectangle of ground. */
export function clearPlot(w: World, x: number, z: number, W: number, D: number) {
  for (const n of [...w.nodesNear(x + W / 2, z + D / 2, Math.max(W, D) / 2 + 1)]) {
    const r = 0.4 + NODES[n.kind].solid * n.s
    if (n.x > x - r && n.x < x + W + r && n.z > z - r && n.z < z + D + r) w.dropNode(n)
  }
}
/** Puts up a house with everything in it. */
export function raiseHouse(w: World, cx: number, cz: number, h: House, own: string) {
  const [x0, z0] = [cx + h.at[0], cz + h.at[1]]
  clearPlot(w, x0, z0, h.w * 2, h.d * 2)
  for (let i = 0; i < h.w; i++) for (let j = 0; j < h.d; j++) w.raise('floor', x0 + i * 2 + 1, z0 + j * 2 + 1, h.floor, 0, own)
  const side = (s: 'n' | 's' | 'e' | 'w', k: number): PieceId => (h.door[0] === s && h.door[1] === k ? 'door' : s === 'n' ? 'wall' : (s === 's' ? h.w : h.d) > 2 || k === 0 ? 'window' : 'wall')
  const put = (s: 'n' | 's' | 'e' | 'w', k: number, x: number, z: number, r: number) => {
    const piece = side(s, k)
    w.raise(piece, x, z, piece === 'wall' ? h.wall : h.trim, r, own)
  }
  for (let i = 0; i < h.w; i++) {
    put('n', i, x0 + i * 2 + 1, z0, 0)
    put('s', i, x0 + i * 2 + 1, z0 + h.d * 2, 0)
  }
  for (let j = 0; j < h.d; j++) {
    put('w', j, x0, z0 + j * 2 + 1, 1)
    put('e', j, x0 + h.w * 2, z0 + j * 2 + 1, 1)
  }
  for (let i = 0; i < h.w; i++) for (let j = 0; j < h.d; j++) w.raise('roof', x0 + i * 2 + 1, z0 + j * 2 + 1, h.roof, 0, own)
  for (const [piece, x, z, mat, r] of h.things) w.raise(piece, cx + x, cz + z, mat, r ?? 0, own)
}
function build(w: World, [cx, cz]: Spot) {
  const own = 'village'
  const clear = (x: number, z: number, W: number, D: number) => clearPlot(w, x, z, W, D)
  for (const h of HOUSES) raiseHouse(w, cx, cz, h, own)
  // Open ground in the middle, so that everybody sees the fire.
  for (const n of [...w.nodesNear(cx, cz - 0.5, 8)]) if (['oak', 'birch', 'pine', 'palm'].includes(n.kind)) w.dropNode(n)
  // The old tree under which they all came to their senses stands behind it, between two houses.
  clear(cx - 1.4, cz - 8, 2.8, 2.8)
  w.addNode(makeNode(w.nextId++, 'oak', cx, cz - 6.8, w.rng, 1.3))
  for (const [piece, x, z, mat, r] of YARD) {
    clear(cx + x - 0.6, cz + z - 0.6, 1.2, 1.2)
    w.raise(piece, cx + x, cz + z, mat, r ?? 0, own)
  }
  const f = FIELD
  clear(cx + f.x, cz + f.z, f.w * 2, f.d * 2)
  for (let i = 0; i < f.w; i++) for (let j = 0; j < f.d; j++) {
    const s = w.raise('plot', cx + f.x + i * 2 + 1, cz + f.z + j * 2 + 1, 'branch', 0, own)
    const id = (['barley', 'barley', 'pumpkin'] as ItemId[])[j]
    s.crop = { id, from: w.days - range(w.rng, 0.2, 0.9), ripe: w.days + range(w.rng, 0.1, 0.8) }
  }
  for (let i = 0; i < f.w; i++) {
    if (i !== 1) w.raise('fence', cx + f.x + i * 2 + 1, cz + f.z, 'oak', 0, own)
    w.raise('fence', cx + f.x + i * 2 + 1, cz + f.z + f.d * 2, 'oak', 0, own)
  }
  for (let j = 0; j < f.d; j++) {
    w.raise('fence', cx + f.x, cz + f.z + j * 2 + 1, 'oak', 1, own)
    w.raise('fence', cx + f.x + f.w * 2, cz + f.z + j * 2 + 1, 'oak', 1, own)
  }
  for (const s of w.structs.values()) if (s.own === own && s.piece === 'sign') s.text = '마을 알림판'
  fillStores(w)
}

/** Every morning the village's chests and its stall hold a little more. */
function fillStores(w: World) {
  const pool: [ItemId, number, number][] = [
    ['oak', 6, 12], ['birch', 5, 10], ['stone', 5, 10], ['fiber', 6, 14], ['barley', 4, 9], ['bread', 1, 3], ['meat', 1, 3], ['bandage', 1, 2], ['copper', 1, 3], ['hideDeer', 1, 3], ['coin', 6, 18], ['iron', 1, 2], ['pumpkin', 1, 2], ['bone', 2, 4], ['flint', 1, 4], ['dyeBlue', 1, 1], ['dyeRed', 1, 1],
  ]
  const fresh: [ItemId, number, number][] = [['pumpkin', 1, 3], ['berry', 3, 6], ['bread', 1, 3], ['coconut', 1, 3], ['mushroom', 2, 4], ['flowerRed', 1, 2], ['bream', 1, 2]]
  for (const s of w.structs.values()) {
    if (s.own !== 'village' || !s.box) continue
    const from = s.piece === 'stall' ? fresh : pool
    for (let i = 0; i < 2; i++) {
      const [id, a, b] = from[Math.floor(w.rng() * from.length)]
      const n = Math.round(range(w.rng, a, b))
      const same = s.box.find((q) => q?.id === id)
      if (same) same.n = Math.min(id === 'coin' ? 60 : 24, same.n + n)
      else {
        const k = s.box.indexOf(null)
        if (k >= 0 && k < 9) s.box[k] = { id, n }
      }
    }
  }
}

/** What an islander has on them when the day begins. It comes back bit by bit. */
export function stock(w: World, p: Player, share = 1) {
  const t = personOf(p.id)
  if (!t) return
  const have = (id: ItemId) => p.bag.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0)
  for (const [id, n] of [...(t.keeps ?? []), ['coin', t.purse ?? 20] as [ItemId, number]]) {
    const gap = n - have(id)
    if (gap > 0) stow(p, { id, n: Math.max(1, Math.round(gap * share * range(w.rng, 0.7, 1))) })
    // Too much of anything is passed on to others.
    else if (gap < -n) for (const s of p.bag) if (s?.id === id) s.n = Math.max(1, Math.round(s.n + gap * 0.4))
  }
  const makes = t.makes ?? []
  if (makes.length) {
    const own = () => p.bag.filter((s) => s?.make && s.id !== 'painting').length
    const goal = Math.min(makes.length, 5)
    // A few old pieces find a buyer, a few new ones are made.
    if (share < 1) p.bag.forEach((s, i) => { if (s?.make && s.id !== 'painting' && w.rng() < 0.22) p.bag[i] = null })
    for (let k = 0; own() < goal && k < 12; k++) {
      const [id, parts, q, dye] = makes[Math.floor(w.rng() * makes.length)]
      if (p.bag.some((s) => s?.id === id && s.make?.parts[0] === parts[0])) continue
      const luck = w.rng()
      stow(p, { id, n: 1, make: { parts, q: q ?? (luck > 0.94 ? 3 : luck > 0.7 ? 2 : 1), by: p.name, ...(dye === undefined ? {} : { dye }) } })
    }
  }
  // Odds and ends that nobody asked for wander off.
  if (share < 1) p.bag.forEach((s, i) => { if (s && !s.make && s.id !== 'coin' && !t.keeps?.some((k) => k[0] === s.id) && w.rng() < 0.4) p.bag[i] = s.n > 3 ? { ...s, n: Math.floor(s.n / 2) } : null })
}

/** At dawn: new goods, new wishes, old grudges a little fainter. */
export function dawn(w: World) {
  fillStores(w)
  scrub(w)
  for (const p of w.players) if (p.mind) {
    if (p.band !== 'raider' && p.band !== 'pirate') stock(w, p, 0.6)
    wish(w, p)
  }
}
/** Now and then someone needs a hand. */
export function wish(w: World, p: Player) {
  const m = p.mind!
  if (m.ask && (m.ask.by ? w.days < m.ask.until : w.rng() < 0.6)) return
  m.ask = null
  const list = NEEDS[p.id]
  if (!list || w.rng() < 0.35) return
  const [what, n] = list[Math.floor(w.rng() * list.length)]
  const beast = what === 'raider' || what in SPECIES
  const pay = beast ? (what === 'raider' ? 34 : { rabbit: 5, deer: 9, boar: 18, wolf: 22, bear: 110, moose: 30, horse: 26, golem: 300, sprite: 10, runner: 24, scorpion: 34, worm: 420, mammoth: 90, frostwolf: 30, seal: 12, giant: 480, shark: 45, lurker: 55, fox: 12, hart: 600, hare: 6 }[what as keyof typeof SPECIES]) * n : worth({ id: what as ItemId }) * n * 1.7 + 6
  m.ask = { t: beast ? 'hunt' : 'bring', ...(beast ? { sp: what as never } : { id: what as ItemId }), n, got: 0, pay: Math.round(pay), by: null, until: w.days + 4 }
}
const NEEDS: Record<string, [string, number][]> = {
  's-hangyeol': [['wolf', 2], ['raider', 2], ['bandage', 3]], 's-daon': [['raider', 3], ['bear', 1], ['wolf', 3]], 's-bomi': [['mushroom', 6], ['meat', 5], ['moonfish', 1], ['pumpkin', 3]],
  's-mujin': [['iron', 4], ['obsidian', 2], ['crystal', 2], ['ironOre', 6]], 's-saebyeok': [['hideWolf', 3], ['flowerBlue', 6], ['hideBear', 2], ['hideDeer', 4]], 's-ideun': [['boar', 2], ['rabbit', 3], ['bone', 6]],
  's-garam': [['mushroom', 5], ['fiber', 16], ['bread', 2]], 's-sol': [['coconut', 3], ['copper', 3], ['bandage', 2]], 's-onyu': [['wolf', 2], ['flint', 5], ['bear', 1]], 's-noeul': [['flowerRed', 5], ['crystal', 1], ['bone', 6], ['mushroom', 6]],
  'p-seorin': [['shark', 3], ['gold', 4], ['ambergris', 1]], 'p-oksim': [['tuna', 4], ['crab', 4], ['barley', 10]], 'p-mireu': [['spruce', 12], ['hideMammoth', 3], ['oak', 30]], 'p-chohui': [['sting', 2], ['coral', 4], ['snowberry', 6]], 'p-morae': [['moonfish', 1], ['bread', 4]],
  'n-sara': [['scorpion', 3], ['ice', 6], ['coconut', 6]], 'n-nuri': [['berry', 8], ['fiber', 16]], 'n-harang': [['goldOre', 6], ['crystal', 2], ['frostIron', 2]], 'n-iseul': [['scorpion', 4], ['bandage', 4], ['worm', 1]],
  'w-mureu': [['frostwolf', 3], ['bread', 6], ['date', 6], ['giant', 1]], 'w-seha': [['berry', 6], ['coconut', 3]],
  'r-jopil': [['pearl', 1], ['iron', 5], ['dyeJade', 1]], 'r-dalgu': [['meat', 6], ['bread', 4]], 'r-myoun': [['obsidian', 3]], 'r-mugyeom': [['star', 1], ['crystal', 4]],
}

// ------------------------------------------------------------------------- a day

export type Plan = 'work' | 'meal' | 'dusk' | 'sleep' | 'watch' | 'flee'
/** What someone would be doing at this hour. */
function planOf(w: World, p: Player): Plan {
  const t = personOf(p.id)!
  const h = (w.hour + ((p.name.charCodeAt(0) % 7) - 3) * 0.12 + 24) % 24
  if (t.job === 'guard') {
    if (t.owl) return h > 18.4 || h < 6.6 ? 'watch' : h > 17 ? 'meal' : h > 15.5 || h < 7.4 ? 'dusk' : 'sleep'
    return h > 6 && h < 18.8 ? 'watch' : h >= 18.8 && h < 21.2 ? 'dusk' : 'sleep'
  }
  if (h > 21.6 || h < 5.4) return 'sleep'
  if (h < 6.6 || (h > 12 && h < 12.9)) return 'meal'
  return h > 18.1 ? 'dusk' : 'work'
}
const near = (p: Player, x: number, z: number) => Math.hypot(p.x - x, p.z - z)

export function daily(w: World, p: Player, dt: number) {
  const m = p.mind!
  const v = w.village
  if (!v) return
  // Whoever is being spoken to stands and listens.
  const by = w.players.find((q) => q.talking === p.id)
  if (by && p.act.k !== 'sleep') {
    if (p.goal || p.path) w.halt(p)
    if (p.act.k !== 'sit') {
      if (p.act.k !== 'idle') p.act = { k: 'idle' }
      p.dir += turn(p.dir, Math.atan2(by.x - p.x, by.z - p.z)) * Math.min(1, dt * 8)
    }
    return
  }
  if (m.flee) return run(w, p, dt)
  if (m.hunt && arrest(w, p)) return
  const plan = planOf(w, p)
  if (plan !== m.plan) {
    m.plan = plan
    m.wait = Math.min(m.wait, range(w.rng, 0, 1.5))
    if (plan !== 'sleep') m.at = 0
  }
  if (p.act.k === 'sleep') {
    if (plan === 'sleep') return
    rise(w, p)
  }
  if (p.act.k === 'fish' && plan !== 'work') p.act = { k: 'idle' }
  if (p.path || p.goal || m.wait > 0 || (p.act.k !== 'idle' && p.act.k !== 'sit')) {
    if (p.act.k === 'sit') p.speed = 0
    return
  }
  if ((plan === 'work' || plan === 'dusk') && ((p.mind!.job !== 'fisher' && shop(w, p)) || homeward(w, p) || admire(w, p))) return
  switch (plan) {
    case 'sleep': return bed(w, p)
    case 'watch': return patrol(w, p)
    case 'work': return work(w, p)
    default: return hearth(w, p, plan)
  }
}
function rise(w: World, p: Player) {
  p.act = { k: 'idle' }
  for (let i = 0; i < 3; i++) w.slide(p, 0, 0.3, 0.3, 'person')
  p.mind!.wait = 0.6
}
/** The bed someone sleeps in. */
export function bedOf(w: World, p: Player): Struct | null {
  const t = personOf(p.id)
  if (!t?.bed || !w.village) return null
  const [h, k] = t.bed
  const [, x, z] = HOUSES[h].things.filter((q) => q[0] === 'bed')[k]
  for (const s of w.propsNear(w.village[0] + x, w.village[1] + z, 0.8)) if (s.piece === 'bed') return s
  return null
}
function bed(w: World, p: Player) {
  const m = p.mind!
  const b = bedOf(w, p)
  if (!b) return void (p.act = { k: 'sit' })
  if (near(p, b.x, b.z) > 1.9) {
    if (m.at++ > 4) Object.assign(p, { x: b.x, z: b.z })
    else w.goTo(p, b.x, b.z)
    m.wait = 0.5
    return
  }
  Object.assign(p, { x: b.x, z: b.z, y: w.groundY(b.x, b.z), dir: b.r * (Math.PI / 2), speed: 0 })
  p.path = null
  p.act = { k: 'sleep', t: 0, len: 9 }
}
/** Where there is room between the chairs around the fire. */
const GAPS = [3.2, 3.75, 4.3, 1.05, 2.1, 5.4, 6.2]
/** By the fire: to eat, to sit, to talk, and when the mood is right to dance. */
function hearth(w: World, p: Player, plan: Plan) {
  const m = p.mind!
  const [cx, cz] = w.village!
  const [fx, fz] = [cx - 3.5, cz + 0.5]
  // Chairs for those who come first, the grass between them for the others.
  const i = SETTLERS.findIndex((q) => q.id === p.id)
  const seats = [...w.propsNear(fx, fz, 3.4)].filter((s) => s.piece === 'chair' && s.own)
  const seat = seats[i] && !w.players.some((q) => !q.mind && near(q, seats[i].x, seats[i].z) < 0.5) ? seats[i] : null
  const a = GAPS[(i + GAPS.length * 2 - seats.length) % GAPS.length]
  const [x, z] = seat ? [seat.x, seat.z] : [fx + Math.sin(a) * 2.6, fz + Math.cos(a) * 2.6]
  if (near(p, x, z) > (seat ? 0.3 : 0.9) && m.at++ < 3) {
    w.goTo(p, x, z)
    m.wait = 0.3
    return
  }
  if (seat && near(p, x, z) < 1.3) Object.assign(p, { x, z })
  p.dir = seat ? seat.r * (Math.PI / 2) : Math.atan2(fx - p.x, fz - p.z)
  const crowd = w.players.some((q) => !q.mind && near(q, fx, fz) < 14)
  if (plan === 'meal') {
    if (w.rng() < 0.5) p.act = { k: 'eat', t: 0, len: 1.4 }
    else p.act = { k: 'sit' }
    if (crowd) speak(w, p, w.hour < 9 ? 'dawn' : 'idle', 0.3)
    m.wait = range(w.rng, 2, 5)
    return
  }
  // Dancing catches on.
  const dancing = w.players.filter((q) => q.act.k === 'mime' && q.act.what === 'dance' && near(q, fx, fz) < 9).length
  if (!seat && w.hour > 19 && w.hour < 21 && w.rng() < (dancing ? 0.6 : 0.09)) {
    p.act = { k: 'mime', what: 'dance', t: 0, len: range(w.rng, 5, 9) }
    m.wait = range(w.rng, 6, 11)
    return
  }
  p.act = dancing && w.rng() < 0.7 ? { k: 'mime', what: 'clap', t: 0, len: 4 } : { k: 'sit' }
  if (crowd) speak(w, p, 'dusk', 0.35)
  m.wait = range(w.rng, 4, 10)
}

/** Round the village and back, with an eye on the road. */
const ROUND: Spot[] = [[11.5, 0.3], [12.8, 7], [11, 15.5], [3, 14.8], [-6, 9.4], [-13.6, 5], [-13.8, -3.4], [-6, -9.6], [0.4, -9.8], [9.6, -9], [11.5, 0.3], [1, 0]]
function patrol(w: World, p: Player) {
  const m = p.mind!
  const [cx, cz] = w.village!
  const [x, z] = ROUND[m.at % ROUND.length]
  if (near(p, cx + x, cz + z) > 1.6 && m.tries++ < 3) {
    w.goTo(p, cx + x, cz + z)
    m.wait = 0.4
    return
  }
  m.tries = 0
  m.at++
  if (x === 11.5) p.dir = Math.PI / 2
  if (w.players.some((q) => !q.mind && near(q, p.x, p.z) < 12)) speak(w, p, 'idle', 0.2)
  m.wait = range(w.rng, x === 11.5 ? 8 : 1, x === 11.5 ? 16 : 3)
}

/** Has a look at what others have laid out on a stall of their own, and pays into its box. */
function shop(w: World, p: Player): boolean {
  const m = p.mind!
  if (m.visit === null) {
    if (w.rng() > 0.05 || m.shopped === w.day) return false
    for (const s of w.structs.values()) if (s.piece === 'stall' && !s.own && s.box?.some((q) => q && q.id !== 'coin') && near(p, s.x, s.z) < 70) m.visit = s.id
    if (m.visit === null) return false
    m.tries = 0
  }
  const s = w.structs.get(m.visit)
  if (!s?.box || m.tries > 12) {
    m.visit = null
    return false
  }
  if (near(p, s.x, s.z) > 2.1) {
    m.tries++
    w.goTo(p, s.x, s.z)
    m.wait = 0.5
    return true
  }
  m.visit = null
  m.shopped = w.day
  m.wait = range(w.rng, 2, 4)
  p.dir = Math.atan2(s.x - p.x, s.z - p.z)
  if (!customer(w, p, s)) speak(w, p, 'idle', 0.4)
  return true
}
/** Picks what they like best off somebody's stall and leaves the shells for it. Whoever set it up need not be there. */
export function customer(w: World, p: Player, s: Struct): { n: number; coins: number } | null {
  if (!s.box) return null
  const purse = w.count(p, 'coin')
  let best = -1
  let bv = 0
  s.box.forEach((q, i) => {
    if (!q || q.id === 'coin' || worth(q) > purse) return
    // Nobody buys a picture they do not like.
    if (q.id === 'painting' && fancy(p, q) < 0.5) return
    const v = (likes(p, q.id) || adores(p, q) ? 6 : wants(p, q.id) ? 3 : q.make ? 1.6 : 1) * (0.4 + w.rng())
    if (v > bv) [best, bv] = [i, v]
  })
  const q = s.box[best]
  if (!q) return null
  const n = q.make ? 1 : Math.min(q.n, Math.floor(purse / worth(q)), likes(p, q.id) || wants(p, q.id) ? 10 : 4)
  const coins = Math.max(1, Math.round(Math.min(purse, worth(q) * n * (q.id === 'painting' ? Math.max(1, fancy(p, q) * 0.7) : 1))))
  const till = s.box.find((c) => c?.id === 'coin')
  if (till) till.n += coins
  else if (n >= q.n) s.box[best] = { id: 'coin', n: coins }
  else if (s.box.includes(null)) s.box[s.box.indexOf(null)] = { id: 'coin', n: coins }
  else return null
  w.take(p, 'coin', coins)
  keep(w, p, { ...q, n })
  q.n -= n
  if (q.n <= 0 && s.box[best] === q) s.box[best] = null
  w.emit({ t: 'sold', id: s.id, stack: { ...q, n }, n: coins, who: p.id })
  return { n, coins }
}

// -------------------------------------------------------------------------- work

/** Something to do with the hands, facing a thing. */
function toil(w: World, p: Player, x: number, z: number, tx: number, tz: number, what: Toil, len: number) {
  const m = p.mind!
  const [cx, cz] = w.village!
  if (near(p, cx + x, cz + z) > 0.55 && m.tries++ < 3) {
    w.goTo(p, cx + x, cz + z)
    m.wait = 0.3
    return
  }
  m.tries = 0
  m.at++
  p.dir = Math.atan2(cx + tx - p.x, cz + tz - p.z)
  p.act = { k: 'toil', what, t: 0, len }
  m.wait = range(w.rng, 0.5, 2.5)
}
function stroll(w: World, p: Player, r = 7) {
  const [cx, cz] = w.village!
  for (let i = 0; i < 6; i++) {
    const [x, z] = [cx + range(w.rng, -r, r), cz + range(w.rng, -r * 0.6, r)]
    if (!w.open(Math.floor(x) + 128, Math.floor(z) + 128, 'person') || w.floorAt(x, z)) continue
    w.goTo(p, x, z)
    break
  }
  p.mind!.wait = range(w.rng, 2, 6)
  speak(w, p, 'idle', w.players.some((q) => !q.mind && near(q, p.x, p.z) < 14) ? 0.35 : 0)
}
function work(w: World, p: Player) {
  const m = p.mind!
  const [cx, cz] = w.village!
  const k = m.at
  switch (m.job) {
    case 'smith':
      // Heats the metal, beats it, has a look at it.
      return k % 5 === 4 ? (m.at++, stroll(w, p, 5)) : k % 5 < 2 ? toil(w, p, 3.4, -1.5, 3.4, -2.6, 'stoke', 5) : toil(w, p, 6.4, -1.4, 6.4, -2.5, 'forge', 8)
    case 'cook':
      return k % 4 === 3 ? toil(w, p, -5.5, -1.5, -5.5, -2.5, 'knead', 7) : k % 4 === 1 ? (m.at++, stroll(w, p, 5)) : toil(w, p, -3.5, -0.8, -3.5, 0.5, 'stir', 9)
    case 'tailor':
      return k % 4 === 3 ? (m.at++, stroll(w, p, 6)) : toil(w, p, -10.4, 4.5, -10.4, 3.4, 'sew', 9)
    case 'healer':
      if (k % 5 === 2) return toil(w, p, -7.6, -2.6, -7.6, -3.3, 'pick', 4)
      if (k % 5 === 3) return toil(w, p, -2.4, -2.5, -2.4, -3.3, 'pick', 4)
      m.at++
      // No more than is needed: others want flowers too.
      if (k % 5 !== 0 || p.bag.reduce((n, s) => n + (s?.id.startsWith('flower') ? s.n : 0), 0) > 12) return stroll(w, p)
      return gather(w, p, (n) => n.startsWith('flower') || n === 'mushroom' || n === 'bush', 26) ? undefined : stroll(w, p)
    case 'woodman':
      if (k % 3 === 2 || p.bag.reduce((n, s) => n + (s?.id === 'oak' ? s.n : 0), 0) > 66) return (m.at++, stroll(w, p, 6))
      m.at++
      return gather(w, p, (n) => n === 'oak' || n === 'birch' || n === 'pine', 44, 12) ? undefined : stroll(w, p)
    case 'farmer': return farm(w, p)
    case 'fisher': return angle(w, p)
    case 'hunter': return stalk(w, p)
    default:
      m.at++
      p.dir = Math.atan2(cx - p.x, cz - p.z)
      return stroll(w, p)
  }
}
/** Off to pick or fell the next thing of a kind. */
function gather(w: World, p: Player, kind: (k: string) => boolean, far: number, least = 0): boolean {
  const m = p.mind!
  const [cx, cz] = w.village!
  let best = null as { id: number } | null
  let bd = Infinity
  for (const n of w.nodesNear(p.x, p.z, 26)) {
    const home = Math.hypot(n.x - cx, n.z - cz)
    if (n.gone || !kind(n.kind) || home > far || home < least) continue
    const d = Math.hypot(n.x - p.x, n.z - p.z) + w.rng() * 6
    if (d < bd) [best, bd] = [n, d]
  }
  m.wait = range(w.rng, 1, 3)
  if (!best) {
    if (near(p, cx, cz) > 20) w.goTo(p, cx, cz)
    return false
  }
  w.use(p, { t: 'node', id: best.id })
  return true
}
function farm(w: World, p: Player) {
  const m = p.mind!
  const mine = [...w.plots()].filter((s) => s.own === 'village')
  m.wait = range(w.rng, 0.4, 1.2)
  const ripe = mine.find((s) => s.crop && grown(w, s) >= 1)
  const bare = mine.find((s) => !s.crop)
  const s = ripe ?? bare
  if (s) {
    if (near(p, s.x, s.z) > 1.4) {
      if (m.tries++ < 4) w.goTo(p, s.x, s.z)
      else m.wait = 20
      return
    }
    m.tries = 0
    p.sow = w.rng() < 0.3 && w.count(p, 'pumpkin') > 1 ? 'pumpkin' : 'barley'
    if (!ripe && !w.count(p, p.sow)) stow(p, { id: 'barley', n: 3 })
    return tend(w, p, s)
  }
  const q = mine[m.at % Math.max(1, mine.length)]
  if (!q || m.at % 5 === 4) return (m.at++, stroll(w, p, 8))
  const [cx, cz] = w.village!
  toil(w, p, q.x - cx, q.z - cz, q.x - cx + 0.6, q.z - cz + 0.4, 'hoe', 6)
}
/** Where the water is closest. */
export function shore(w: World): [stand: Spot, float: Spot] | null {
  const [cx, cz] = w.village!
  const [dx, dz] = [LAKE.x + 3 - cx, LAKE.z - cz]
  const L = Math.hypot(dx, dz)
  let last: Spot | null = null
  for (let d = 6; d < L; d += 0.5) {
    const [x, z] = [cx + (dx / L) * d, cz + (dz / L) * d]
    if (w.terrain.canStand(x, z) && w.terrain.h(x, z) > 0.05) last = [x, z]
    else if (last && watery(w, x, z)) {
      const e = d + 2.2
      return [last, [cx + (dx / L) * e, cz + (dz / L) * e]]
    }
  }
  return null
}
function angle(w: World, p: Player) {
  const m = p.mind!
  const at = shore(w)
  if (!at) return stroll(w, p)
  const [[x, z], [fx, fz]] = at
  if (near(p, x, z) > 1.2) {
    if (m.tries++ < 4) w.goTo(p, x, z)
    else stroll(w, p)
    return
  }
  m.tries = 0
  if (p.gear.hand?.id !== 'rod') {
    const i = p.bag.findIndex((s) => s?.id === 'rod')
    if (i >= 0) w.useSlot(p, i)
    else p.gear.hand = { id: 'rod', n: 1, make: { parts: ['birch', 'fiber'], q: 1, by: p.name } }
  }
  p.dir = Math.atan2(fx - p.x, fz - p.z)
  p.act = { k: 'fish', x: fx, z: fz, t: -0.9, bite: range(w.rng, 4, 14), told: false }
  m.wait = 0
}
/** Takes no more than the woods can spare. */
function stalk(w: World, p: Player) {
  const m = p.mind!
  const [cx, cz] = w.village!
  m.wait = range(w.rng, 1, 3)
  if (m.kills < 2 || m.day !== w.day) {
    if (m.day !== w.day) [m.day, m.kills] = [w.day, 0]
    const count = (sp: string) => w.animals.filter((a) => a.sp === sp).length
    let best = null as (typeof w.animals)[number] | null
    let bd = 60
    for (const a of w.animals) {
      if (a.owner || a.age < 0.8 || !(a.sp === 'deer' || a.sp === 'rabbit' || a.sp === 'boar') || count(a.sp) <= SPECIES[a.sp].floor + 2 || Math.hypot(a.x - cx, a.z - cz) > 62) continue
      const d = near(p, a.x, a.z)
      if (d < bd) [best, bd] = [a, d]
    }
    if (best) {
      if (bd > 13) {
        const t = 1 - 10 / bd
        w.goTo(p, p.x + (best.x - p.x) * t, p.z + (best.z - p.z) * t)
        m.wait = 0.5
        return
      }
      m.foe = best.id
      m.angry = 20
      return
    }
  }
  if (near(p, cx, cz) > 16) return w.goTo(p, cx + range(w.rng, -9, -5), cz + range(w.rng, 2, 5))
  if (m.at++ % 3 === 0) return toil(w, p, -8.6, 4.9, -9.6, 4.6, 'sew', 7)
  stroll(w, p, 9)
}

// ------------------------------------------------------------------ when it gets rough

/** Away from whoever means harm, towards a guard or indoors. */
export function scare(w: World, p: Player, from: { x: number; z: number }, t = 8) {
  const m = p.mind!
  if (m.with) return
  if (!m.flee) speak(w, p, 'flee', 0.8)
  m.flee = { x: from.x, z: from.z, t }
  m.wait = 0
}
function run(w: World, p: Player, dt: number) {
  const m = p.mind!
  const f = m.flee!
  if ((f.t -= dt) <= 0) {
    m.flee = null
    w.halt(p)
    return
  }
  if (p.act.k === 'sleep') rise(w, p)
  if (p.path || m.wait > 0) return
  m.wait = 0.6
  const g = w.players.filter((q) => q.mind?.job === 'guard' && !q.dead && q.act.k !== 'sleep' && near(p, q.x, q.z) < 40 && Math.hypot(q.x - f.x, q.z - f.z) + 2 > near(p, q.x, q.z)).sort((a, b) => near(p, a.x, a.z) - near(p, b.x, b.z))[0]
  const b = bedOf(w, p)
  const to = g ? { x: g.x, z: g.z } : b && Math.hypot(b.x - f.x, b.z - f.z) > 5 ? b : { x: p.x + (p.x - f.x) * 2, z: p.z + (p.z - f.z) * 2 }
  if (near(p, to.x, to.z) > 2.4) w.goTo(p, to.x, to.z)
  else {
    p.dir = Math.atan2(f.x - p.x, f.z - p.z)
    p.act = { k: 'mime', what: 'cower', t: 0, len: 1.5 }
  }
}

/** A guard has a word with someone. True while it takes up all their attention. */
function arrest(w: World, g: Player): boolean {
  const m = g.mind!
  const p = w.players.find((q) => q.id === m.hunt)
  if (!p || p.dead || p.deeds.bounty < 1 || near(g, p.x, p.z) > 44) {
    m.hunt = null
    m.held = null
    return false
  }
  const d = near(g, p.x, p.z)
  if (m.held) {
    // Turned one's back on the law.
    if (d > 6.5 || w.now > m.held.until) {
      m.held = null
      m.hunt = null
      p.talking = null
      p.deeds.bounty += 10
      call(w, p, g.x, g.z, true)
      w.emit({ t: 'fled', by: p.id })
    }
    return true
  }
  if (d > 2.6) {
    if (m.wait <= 0) {
      w.goTo(g, p.x, p.z)
      m.wait = 0.35
      if (d < 12) speak(w, g, 'halt', 0.5)
    }
    return true
  }
  w.halt(g)
  g.dir = Math.atan2(p.x - g.x, p.z - g.z)
  m.held = { until: w.now + 25 }
  m.hush = 0
  speak(w, g, 'halt', 2)
  if (!p.goal || !('hit' in p.goal && p.goal.hit)) w.halt(p)
  p.talking = g.id
  w.emit({ t: 'talk', by: p.id, who: g.id, arrest: true })
  return true
}

/** Looks up from what one is doing. */
export function lookout(w: World, p: Player) {
  const m = p.mind!
  if (p.act.k === 'sleep' || !w.village) return
  const t = personOf(p.id)!
  const [cx, cz] = w.village
  const guard = t.job === 'guard'
  const sight = guard ? (w.night ? 14 : 18) : 9
  for (const q of w.players) {
    if (q === p || q.dead || near(p, q.x, q.z) > sight) continue
    // Known faces from the notice board.
    if (guard && !q.mind && q.deeds.bounty >= 12 && !m.hunt && !q.auras.some((a) => a.k === 'hidden') && w.sees('person', p.x, p.z, q.x, q.z)) {
      if (q.deeds.bounty >= 100) {
        m.foe = q.id
        m.angry = 20
        speak(w, p, 'halt', 0.8)
        return
      }
      m.hunt = q.id
      return
    }
    if (q.band !== 'raider' || !hostile(w, p, q) || !w.sees('person', p.x, p.z, q.x, q.z)) continue
    if (t.brave) {
      m.foe = q.id
      m.angry = 16
      speak(w, p, 'see', 0.7)
    } else scare(w, p, q)
    call(w, q, p.x, p.z, true)
    return
  }
  for (const a of w.animals) {
    // The keeper of the stones walks where it likes. They step aside for it.
    if (!SPECIES[a.sp].fierce || SPECIES[a.sp].boss || a.sp === 'sprite' || a.owner || near(p, a.x, a.z) > (guard ? 13 : 7)) continue
    if (guard ? Math.hypot(a.x - cx, a.z - cz) < 24 : a.foe !== null) {
      if (t.brave) {
        m.foe = a.id
        m.angry = 12
      } else scare(w, p, a, 5)
      return
    }
  }
}

// ----------------------------------------------------------------- those who walk along

/** Keeps close to the one they said they would go with, and lends a hand. */
export function along(w: World, p: Player, dt: number) {
  const m = p.mind!
  const L = w.players.find((q) => q.id === m.with)
  const d = L ? near(p, L.x, L.z) : 999
  if (!L || L.dead || d > 70 || (w.days > m.until && L.heat <= 0)) {
    m.with = null
    w.halt(p)
    if (L) w.emit({ t: 'join', by: L.id, who: p.id, on: false })
    return
  }
  if (L.talking === p.id) {
    if (p.goal || p.path) w.halt(p)
    p.dir += turn(p.dir, Math.atan2(L.x - p.x, L.z - p.z)) * Math.min(1, dt * 8)
    return
  }
  // Their fight is one's own.
  if (m.foe === null) {
    const g = L.goal && 'hit' in L.goal && L.goal.hit && L.heat > 0 ? w.body(L.goal.id) : undefined
    const at = g && g !== p ? g : [...w.players.filter((q) => q.mind?.foe === L.id), ...w.animals.filter((a) => a.foe === L.id && !a.owner)].find((b) => Math.hypot(b.x - L.x, b.z - L.z) < 14)
    if (at && at.id !== L.duel) {
      m.foe = at.id
      m.angry = 14
      return
    }
  }
  if (p.goal?.t === 'node') {
    if (d > 13) w.halt(p)
    return
  }
  if (p.act.k === 'work') return
  if (m.wait > 0) return
  m.wait = 0.35
  if (L.act.k === 'work') {
    const n = w.nodes.get(L.act.id)
    if (n) for (const q of w.nodesNear(L.x, L.z, 9)) if (!q.gone && q.id !== n.id && NODES[q.kind].tool === NODES[n.kind].tool && (NODES[n.kind].tool || q.kind === n.kind) && !w.players.some((o) => o.goal?.t === 'node' && o.goal.id === q.id)) return w.use(p, { t: 'node', id: q.id })
  }
  if (d > 3.4) w.goTo(p, L.x - Math.sin(L.dir) * 1.8 + range(w.rng, -0.8, 0.8), L.z - Math.cos(L.dir) * 1.8 + range(w.rng, -0.8, 0.8))
  else if (L.act.k === 'sit' && p.act.k === 'idle') p.act = { k: 'sit' }
  else if (w.rng() < 0.02) speak(w, p, 'idle')
}

// ----------------------------------------------------------------------- a bad night

/** The raiders come for what others have. Nobody has to be there for it to happen. */
export function tickRaid(w: World, dt: number) {
  const v = w.village
  const h = w.hour
  if (!w.raid) {
    if (!v || !w.camp || h < 22 || h > 22.2 || w.raidDay === w.day) return
    w.raidDay = w.day
    const plotted = w.plot > 0
    // While there is no sun they come every time.
    if (!plotted && !w.gloom && (w.day < 1 || w.rng() > 0.4)) return
    startRaid(w)
    return
  }
  const r = w.raid
  r.t -= dt
  const band = w.players.filter((p) => r.who.includes(p.id) && !p.dead)
  const over = r.t <= 0 || !band.length || (h > 4 && h < 12) || (r.st === 'home' && band.every((p) => near(p, v![0], v![1]) > 34))
  // With half of them down, or enough on their backs, they make off.
  if (r.st === 'sack' && (band.length * 2 <= r.who.length || r.done.length > 4)) {
    r.st = 'home'
    for (const p of band) if (p.mind!.foe !== null) Object.assign(p.mind!, { foe: null, angry: 0, look: 4 })
    if (band[0]) speak(w, band[0], 'lost', 2)
  }
  for (const p of band) {
    const m = p.mind!
    if (over || r.st === 'home') {
      if (m.base) {
        m.home = m.base
        m.base = undefined
        m.wait = 0
      }
      continue
    }
    // Some of them keep the village busy, the others are here for the chests.
    if (r.st === 'sack' && r.who.indexOf(p.id) > 2 && m.foe === null) m.look = Math.max(m.look, 0.6)
    if (m.foe !== null || p.path || p.goal || m.wait > 0) continue
    let box: Struct | null = null
    let bd = Infinity
    for (const s of w.propsNear(v![0], v![1], 18)) if (s.own === 'village' && s.box?.some(Boolean) && !r.done.includes(s.id)) {
      const d = near(p, s.x, s.z)
      if (d < bd) [box, bd] = [s, d]
    }
    if (!box) {
      r.st = 'home'
      continue
    }
    if (bd > 1.9) {
      w.goTo(p, box.x, box.z)
      m.wait = 0.8
      if (m.at++ > 14) r.done.push(box.id)
      continue
    }
    m.at = 0
    r.done.push(box.id)
    p.act = { k: 'eat', t: 0, len: 1 }
    for (let k = 0; k < 3; k++) {
      const i = box.box!.findIndex(Boolean)
      if (i < 0) break
      stow(p, box.box![i] as Stack)
      box.box![i] = null
      r.loot++
    }
    m.wait = 1.4
  }
  // The bell rings when somebody on watch sees them, or when they are already at the door.
  const eyes = w.players.filter((q) => q.mind && q.band === 'settler' && !q.dead && q.act.k !== 'sleep')
  if (r.st === 'march' && band.some((p) => near(p, v![0], v![1]) < 26 && (near(p, v![0], v![1]) < 7 || r.done.length > 0 || eyes.some((q) => near(q, p.x, p.z) < 13 && w.sees('person', q.x, q.z, p.x, p.z))))) {
    r.st = 'sack'
    w.emit({ t: 'bell', x: v![0], z: v![1] })
    for (const p of w.players) if (p.band === 'settler' && p.mind && !p.dead) {
      if (personOf(p.id)!.brave) {
        if (p.act.k === 'sleep') rise(w, p)
        p.mind.foe = band[0].id
        p.mind.angry = 20
      } else if (p.act.k !== 'sleep') scare(w, p, band[0], 14)
    }
    const g = w.players.find((p) => p.mind?.job === 'guard' && !p.dead)
    if (g) speak(w, g, 'bell', 2)
  }
  if (over) {
    const home = band.length
    w.tell(r.loot ? `약탈자들이 마을 상자를 털어 갔다.` : home ? `약탈자들이 마을을 넘보다 물러났다.` : `마을이 약탈자들을 막아 냈다.`)
    for (const p of w.players) if (!p.mind && r.by[p.id]) {
      if (r.by[p.id] > 0) for (const q of w.players) if (q.band === 'settler') warm(w, q, p, 6 + r.by[p.id] * 3)
    }
    w.raid = null
    w.plot = 0
  }
}
export function startRaid(w: World): boolean {
  if (w.raid || !w.village) return false
  const v = w.village
  const band = w.players.filter((p) => p.band === 'raider' && !p.dead && !p.mind!.with && p.mind!.foe === null)
  const go = band.filter((p) => p.mind!.job !== 'chief' || w.plot > 0).slice(0, 7)
  if (go.length < 3) return false
  go.forEach((p, i) => {
    const m = p.mind!
    m.base = m.home
    m.home = [v[0] + 9 + (i % 2) * 3, v[1] - 1 + i * 1.6]
    m.at = 0
    m.wait = i * 0.5
    p.act = { k: 'idle' }
  })
  w.raid = { st: 'march', t: 260, who: go.map((p) => p.id), done: [], loot: 0, by: {} }
  w.emit({ t: 'march' })
  return true
}

