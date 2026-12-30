// What things are worth, and how two people come to terms.
// There is no shop: whoever sells something has it on them, and whoever buys pays with what is in their bag.

import { DISHES, RECIPES, item, stackMax, type ItemId, type Stack, type Tag } from './data.ts'
import { clamp } from './rng.ts'
import { personOf } from './people.ts'
import { feel, stir, warm } from './law.ts'
import { priceOf } from './pictures.ts'
import { adores, fancy, housed } from './tastes.ts'
import type { Bag, Player, World } from './world.ts'

/** Everything is counted in shells. */
const WORTH: Partial<Record<ItemId, number>> = {
  coin: 1, branch: 0.5, birch: 1.5, oak: 1.6, pine: 1.5, palm: 1.4, stone: 1, flint: 3, obsidian: 10, bone: 3, ore: 3.5, copper: 9, ironOre: 6, iron: 15, crystal: 22, star: 90, fiber: 0.7,
  hideRabbit: 3, hideDeer: 6, hideBoar: 9, hideWolf: 11, hideBear: 26, hideMoose: 18, berry: 1, mushroom: 1.5, coconut: 2.5, meat: 3, barley: 1.3, pumpkin: 5,
  carp: 4, sweetfish: 6, bream: 8, squid: 7, moonfish: 45, bread: 7, flowerRed: 1.5, flowerBlue: 1.5, flowerYellow: 1.5, dyeRed: 7, dyeBlue: 7, dyeYellow: 7, dyeWhite: 28, dyeInk: 28, dyeJade: 34, bandage: 5, pearl: 60,
  sandstone: 1.2, sulfur: 4, goldOre: 13, gold: 32, sting: 20, wormTooth: 95, spruce: 2, ice: 1.6, frostOre: 12, frostIron: 30, ivory: 24, frostHeart: 110, sharkTooth: 12, coral: 14, ambergris: 160,
  hideScorp: 15, feather: 7, hideFrost: 16, hideSeal: 12, hideMammoth: 24, hideShark: 14, tuna: 12, swordfish: 26, crab: 6, cactus: 2, date: 3, snowberry: 3, firepot: 9, chart: 70, wire: 5,
  moonwood: 4, duskwood: 3.5, heartwood: 30, moonstone: 28, sunhorn: 150, hideFox: 22, nut: 2.5, glowcap: 5, flowerMoon: 8, dyeMoon: 34,
}
const CARE = [0.7, 1, 1.7, 3.4]
export function worth(s: Pick<Stack, 'id' | 'make'>): number {
  if (s.id === 'painting') return priceOf(s)
  if (!s.make || s.id === 'chart') return WORTH[s.id] ?? 2
  const sum = (n: (i: number) => number) => s.make!.parts.reduce((v, p, i) => v + (WORTH[p] ?? 1) * n(i), 0)
  if (DISHES.includes(s.id)) return (sum(() => 1) * 1.5 + 2) * CARE[s.make.q]
  const r = RECIPES.find((q) => q.out === s.id)
  return (sum((i) => r?.slots[i]?.n ?? 1) * 1.35 + 5) * CARE[s.make.q] + (s.make.dye === undefined ? 0 : 5)
}

const fits = (id: ItemId, list: (ItemId | Tag)[] | undefined) => !!list?.some((k) => k === id || item(id).tags?.includes(k as Tag))
export const likes = (q: Player, id: ItemId) => !!personOf(q.id)?.likes?.includes(id)
export const wants = (q: Player, id: ItemId) => fits(id, personOf(q.id)?.wants)
const held = (q: Player, id: ItemId) => q.bag.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0)
/** How much of a thing is plenty for someone. */
const plenty = (q: Player, id: ItemId, v: number) => Math.max(personOf(q.id)?.keeps?.find((k) => k[0] === id)?.[1] ?? 0, 5, 40 / Math.sqrt(Math.max(1, v)))
/** A friend asks less, and so does whoever faces someone who knows how to bargain. */
const ease = (p: Player, q: Player) => clamp(feel(q, p), -100, 100) / 420 + p.skills.trade / 520

/** What `q` asks `p` for `n` of these. */
export function ask(p: Player, q: Player, s: Stack, n: number): number {
  if (s.id === 'coin') return n
  const v = worth(s)
  const few = s.make ? 0 : Math.max(0, 1 - held(q, s.id) / plenty(q, s.id, v))
  return v * n * 1.22 * (1 + few * 0.3) * (likes(q, s.id) ? 1.5 : 1) * (1 - ease(p, q))
}
/** What `q` gives `p` for `n` of these. The more they already have, the less they care. */
export function bid(p: Player, q: Player, s: Stack, n: number): number {
  if (s.id === 'coin') return n
  const v = worth(s)
  const care = s.id === 'painting' ? fancy(q, s) : likes(q, s.id) ? 1.5 : wants(q, s.id) ? 1.15 : q.band === 'raider' ? 0.85 : s.make ? 0.7 : 0.6
  const P = plenty(q, s.id, v) * (wants(q, s.id) || likes(q, s.id) ? 1.6 : 1)
  let sum = 0
  if (s.make) sum = n
  else for (let i = 0, h = held(q, s.id); i < n; i++) sum += 1 / (1 + ((h + i) / P) ** 1.3)
  return v * sum * 0.82 * care * (1 + ease(p, q) * 0.8)
}

/** So many out of a slot of a bag. */
export type Lot = [slot: number, n: number]
export function weigh(p: Player, q: Player, give: Lot[], take: Lot[]): { give: number; take: number } {
  const sum = (bag: Bag, lots: Lot[], f: typeof ask) => lots.reduce((v, [i, n]) => v + (bag[i] ? f(p, q, bag[i]!, n) : 0), 0)
  return { give: sum(p.bag, give, bid), take: sum(q.bag, take, ask) }
}
/** Takes so many out of a slot. */
export function lift(bag: Bag, [i, n]: Lot): Stack | null {
  const s = bag[i]
  if (!s) return null
  const k = Math.min(n, s.n)
  s.n -= k
  if (s.n <= 0) bag[i] = null
  return { ...s, n: k }
}
/** How many slots are still needed for these. */
export function room(bag: Bag, freed: number, items: Stack[]): boolean {
  let slots = bag.filter((s) => !s).length + freed
  for (const s of items) {
    const space = s.make ? 0 : bag.reduce((v, b) => v + (b?.id === s.id && !b.make ? stackMax(s.id) - b.n : 0), 0)
    if (s.n > space) slots -= Math.ceil((s.n - space) / (s.make ? 1 : stackMax(s.id)))
  }
  return slots >= 0
}
/** Hands things over both ways, if the other is content. Giving more than one takes is a present. */
export function deal(w: World, p: Player, q: Player, give: Lot[], take: Lot[]): string | null {
  const v = weigh(p, q, give, take)
  if (Math.round(v.give) < Math.round(v.take)) return '그걸로는 모자랍니다'
  const gone = give.filter(([i, n]) => (p.bag[i]?.n ?? 0) <= n).length
  if (!room(p.bag, gone, take.map(([i, n]) => ({ ...q.bag[i]!, n })))) return '가방에 자리가 없습니다'
  const mine = give.map((l) => lift(p.bag, l)).filter((s): s is Stack => !!s)
  const theirs = take.map((l) => lift(q.bag, l)).filter((s): s is Stack => !!s)
  const loved = mine.some((s) => likes(q, s.id) || adores(q, s))
  for (const s of mine) keep(w, q, s)
  for (const s of theirs) w.give(p, s)
  const over = v.give - v.take
  const gift = !theirs.length && over >= 0.5
  if (over >= 1.5) warm(w, q, p, clamp(over / (gift ? 3 : 6), 0.5, 12) * (loved ? 1.6 : 1) * (gift ? 1 : 0.6))
  else if (theirs.length || mine.length) warm(w, q, p, 0.4)
  if (gift) stir(p, { karma: Math.min(4, over / 6), raid: q.band === 'raider' ? Math.min(14, over / 3) : 0 })
  else if (q.band === 'raider') stir(p, { raid: Math.min(3, v.give / 25) })
  w.gain(p, 'trade', gift ? 0.4 : clamp((v.give + v.take) / 30, 0.3, 2.4))
  w.emit({ t: 'deal', by: p.id, who: q.id, gift, loved })
  return null
}
/** What somebody of the island has got: a painting they love goes up at home, everything else into the bag. */
export function keep(w: World, q: Player, s: Stack) {
  if (!q.mind!.hang && adores(q, s) && housed(w, q)) q.mind!.hang = s
  else stow(q, s)
}
/** Puts a thing in an islander's bag. When it is full they let the cheapest go. */
export function stow(q: Player, s: Stack) {
  if (!s.make) for (const b of q.bag) if (b && b.id === s.id && !b.make && s.n > 0) {
    const k = Math.min(s.n, stackMax(s.id) - b.n)
    b.n += k
    s = { ...s, n: s.n - k }
  }
  while (s.n > 0) {
    let i = q.bag.indexOf(null)
    if (i < 0) {
      let least = Infinity
      q.bag.forEach((b, k) => {
        const v = b!.id === 'coin' ? Infinity : worth(b!) * b!.n
        if (v < least) [least, i] = [v, k]
      })
    }
    const k = Math.min(s.n, s.make ? 1 : stackMax(s.id))
    q.bag[i] = { ...s, n: k }
    s = { ...s, n: s.n - k }
  }
}
/** What is asked for so many of a thing on a stall that nobody stands behind. */
export const tagged = (s: Stack, n = s.n): number => Math.max(1, Math.ceil(worth(s) * n * 1.25))
/** Takes something off a stall and leaves the shells for it. */
export function buy(w: World, p: Player, box: Bag, i: number, n = 1): string | null {
  const s = box[i]
  if (!s || s.id === 'coin') return null
  const k = Math.min(n, s.n)
  const price = tagged(s, k)
  if (w.count(p, 'coin') < price) return `조개돈이 모자랍니다. ${price}개가 듭니다`
  if (!room(p.bag, 0, [{ ...s, n: k }])) return '가방에 자리가 없습니다'
  w.take(p, 'coin', price)
  w.give(p, lift(box, [i, k])!)
  const till = box.find((c) => c?.id === 'coin')
  const free = box.indexOf(null)
  if (till) till.n += price
  else if (free >= 0) box[free] = { id: 'coin', n: price }
  w.gain(p, 'trade', Math.min(1.5, price / 30))
  return null
}
/** The best things in a bag, the dearest first. */
export const dearest = (bag: Bag, n: number): number[] =>
  bag.map((s, i) => [s ? worth(s) * s.n : 0, i]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, i]) => i)

