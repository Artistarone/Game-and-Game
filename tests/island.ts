// Runs the island for a long time without anyone interfering.
import { World } from '../src/sim/world.ts'
import { SPECIES, type Species } from '../src/sim/data.ts'

/** Everything that lives off the land; the old stones do not. */
export const KINDS = (Object.keys(SPECIES) as Species[]).filter((s) => SPECIES[s].cap > 0)
export function island(seed = 7) {
  const w = new World(seed)
  const p = w.addPlayer('me', '시험', { skin: 0, hair: 0, hairColor: 0, build: 0 })
  p.x = 5
  p.z = 88
  const count = () => Object.fromEntries(KINDS.map((s) => [s, w.animals.filter((a) => a.sp === s).length])) as Record<Species, number>
  const low = count()
  const high = count()
  const seen = { kills: 0 }
  const days = (d: number) => {
    const end = w.days + d
    while (w.days < end) {
      w.tick(1 / 8)
      p.hp = 100
      p.food = 100
      for (const e of w.events) if (e.t === 'animalGone' && e.by === 'wolf') seen.kills++
      w.events.length = 0
      const c = count()
      for (const s of KINDS) {
        low[s] = Math.min(low[s], c[s])
        high[s] = Math.max(high[s], c[s])
      }
    }
  }
  return { w, p, count, low, high, seen, days }
}
