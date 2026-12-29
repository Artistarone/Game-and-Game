// What becomes of an island while nobody is there. The days are gone through in broad strokes,
// each with its night, its dawn and its trade, so that whoever comes back finds that life went on.

import { balance } from './animals.ts'
import { nameOf, SPECIES, type Species } from './data.ts'
import { maxHp } from './fight.ts'
import { brighten } from './mist.ts'
import { personOf } from './people.ts'
import { clamp } from './rng.ts'
import { stow } from './trade.ts'
import { customer } from './village.ts'
import { DAY_SECONDS, josa, type World } from './world.ts'

const DAWN = 5 / 24
/** Days that are gone through one by one. Of all before those only the number is left. */
const MOST = 45
/** Kinds that are rare enough for people to talk about a young one. */
const DEAR: Species[] = ['moose', 'deer', 'bear']

/** So many seconds have gone by without anybody. Gives back the days. */
export function lapse(w: World, sec: number): number {
  const from = w.days
  const to = from + Math.max(0, sec) / DAY_SECONDS
  if (to - from < 0.1) {
    w.days = to
    return to - from
  }
  w.days = Math.max(from, to - MOST)
  w.raid = null
  const sold = new Map<number, { n: number; coins: number }>()
  for (let d = Math.ceil(w.days - DAWN); d + DAWN <= to; d++) {
    w.days = d + DAWN
    night(w)
    w.morning()
    brighten(w)
    trade(w, sold)
    breed(w)
  }
  for (const [id, { n, coins }] of sold) {
    const s = w.structs.get(id)
    if (s) w.tell(`당신의 좌판에서 물건 ${n}개가 팔렸습니다. 조개돈 ${coins}개가 들어 있습니다.`, { of: s.by ?? 'me' })
  }
  w.days = to
  rest(w, to - from)
  w.catchUp()
  w.events = []
  return to - from
}

/** Some nights the raiders come, and nobody who plays is there to have a hand in it. */
function night(w: World) {
  if (!w.village || !w.camp || w.day < 2 || w.rng() > 0.26) return
  w.raidDay = w.day
  const band = w.players.filter((p) => p.band === 'raider' && p.mind && !p.dead)
  if (band.length < 3) return
  if (w.rng() < 0.5) {
    const own = (who: string) => [...w.structs.values()].filter((s) => s.own === who && s.piece === 'chest' && s.box)
    const from = own('village').filter((s) => s.box!.some(Boolean))
    const into = own('raider')
    const took = new Set<string>()
    let n = 0
    for (const s of from.slice(0, 3)) for (let k = 0; k < 2; k++) {
      const i = s.box!.findIndex(Boolean)
      const at = into[n % Math.max(1, into.length)]?.box
      const j = at?.indexOf(null) ?? -1
      if (i < 0 || j < 0) continue
      took.add(nameOf(s.box![i]!))
      at![j] = s.box![i]
      s.box![i] = null
      n++
    }
    if (n) {
      const [a, b] = took
      const what = b ? `${a}${josa(a, '과', '와')} ${b}` : a
      return w.tell(`약탈자들이 밤에 마을의 ${what}${josa(what, '을', '를')} 털어 갔다.`)
    }
  }
  // Somebody has to pay for having tried.
  const down = band.filter((p) => p.mind!.job !== 'chief')[Math.floor(w.rng() * (band.length - 1))]
  const brave = w.players.filter((p) => p.band === 'settler' && p.mind && !p.dead && personOf(p.id)?.brave)
  const by = brave[Math.floor(w.rng() * brave.length)]
  if (!down || !by) return
  const s = down.bag.find((q) => q && q.id !== 'coin')
  if (s) {
    stow(by, { ...s })
    down.bag[down.bag.indexOf(s)] = null
  }
  w.tell(`밤에 약탈자들이 왔다가 ${by.name}에게 쫓겨 갔다. ${down.name}${josa(down.name, '이', '가')} 짐을 두고 달아났다.`)
}

/** Whoever lives near a stall looks at it once a day. */
function trade(w: World, sold: Map<number, { n: number; coins: number }>) {
  for (const s of w.structs.values()) {
    if (s.piece !== 'stall' || s.own || !s.box?.some((q) => q && q.id !== 'coin')) continue
    for (const p of w.players) {
      if (!p.mind || p.dead || p.band !== 'settler' || w.rng() > 0.45 || Math.hypot(p.mind.home[0] - s.x, p.mind.home[1] - s.z) > 80) continue
      const got = customer(w, p, s)
      if (!got) continue
      const sum = sold.get(s.id) ?? { n: 0, coins: 0 }
      sold.set(s.id, { n: sum.n + got.n, coins: sum.coins + got.coins })
    }
  }
}

/** Beasts go on being born, and a few of them are talked about. */
function breed(w: World) {
  const count = (sp: Species) => w.animals.reduce((n, a) => n + (a.sp === sp && !a.owner && a.age < 0.2 ? 1 : 0), 0)
  const had = DEAR.map(count)
  for (const a of w.animals) {
    if (a.age < 1) a.age = Math.min(1, a.age + 1 / 1.1)
    a.hunger = Math.min(a.hunger, 0.4)
  }
  for (let k = 0; k < 3; k++) balance(w)
  DEAR.forEach((sp, i) => {
    if (count(sp) > had[i] && w.rng() < 0.4) w.tell(`${SPECIES[sp].name} 새끼가 태어났다.`)
  })
}

/** Wounds have closed, and beasts are no longer where they were. */
function rest(w: World, days: number) {
  for (const p of w.players) if (p.mind && !p.dead) {
    p.hp = maxHp(p)
    Object.assign(p.mind, { foe: null, hunt: null, held: null, flee: null, with: null })
  }
  for (const a of w.animals) {
    if (SPECIES[a.sp].boss) continue
    a.hp = maxHp(a)
    Object.assign(a, { foe: null, prey: null, angry: 0 })
    if (a.owner || days < 0.4) continue
    const r = clamp(days * 12, 4, 26)
    for (let k = 0; k < 8; k++) {
      const [x, z] = [a.x + (w.rng() - 0.5) * r * 2, a.z + (w.rng() - 0.5) * r * 2]
      if (!w.stands(x, z) || w.floorAt(x, z)) continue
      Object.assign(a, { x, z, tx: x, tz: z })
      break
    }
  }
}
