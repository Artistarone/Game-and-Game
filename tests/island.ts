// Runs an island for a long time without anyone interfering.
import { World } from '../src/sim/world.ts'
import { SPECIES, type Species } from '../src/sim/data.ts'
import type { LandId } from '../src/sim/land.ts'

/** Everything that lives off the land there; the old stones and the other great ones do not. */
export const kinds = (land: LandId = 'home') => (Object.keys(SPECIES) as Species[]).filter((s) => SPECIES[s].cap > 0 && (SPECIES[s].land ?? 'home') === land)
export function island(seed = 7, land: LandId = 'home', at: [number, number] = [5, 88]) {
  const KINDS = kinds(land)
  const w = new World(seed)
  const p = w.addPlayer('me', '시험', { skin: 0, hair: 0, hairColor: 0, build: 0 })
  const l = w.terrain.land(land)
  p.x = l.ox + at[0]
  p.z = l.oz + at[1]
  w.arriveAt(p.x, p.z)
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
      p.warm = 0
      for (const e of w.events) if (e.t === 'animalGone' && e.by === 'wolf') seen.kills++
      w.events.length = 0
      const c = count()
      for (const s of KINDS) {
        low[s] = Math.min(low[s], c[s])
        high[s] = Math.max(high[s], c[s])
      }
    }
  }
  return { w, p, count, low, high, seen, days, KINDS }
}
