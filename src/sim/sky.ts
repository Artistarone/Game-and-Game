// Wind, weather, and how warm it is. Everything here follows from the hour and the place alone,
// so nothing of it has to be kept or sent.

import { statsOf } from './data.ts'
import { hit } from './fight.ts'
import type { LandId } from './land.ts'
import { clamp, lerp, noise2, smoothstep } from './rng.ts'
import { tileOf, type Player, type World } from './world.ts'

export interface Sky {
  /** Where the wind blows to, and how hard: 1 is a good breeze. */
  dir: number
  wind: number
  /** All from 0 to 1. */
  rain: number
  snow: number
  sand: number
  /** Dark clouds, high waves. */
  storm: number
  /** Lights in the northern night. */
  aurora: number
  /** Fog between the trees. */
  mist: number
}
const SALT: Record<LandId | 'sea', number> = { home: 0, red: 11, snow: 23, port: 37, mist: 53, sea: 71 }
let last: { key: string; sky: Sky } | null = null

/** `want` puts a mood in place of the one the hour would bring: below 0 clear, 0.5 foul, 1 wild. */
export function skyAt(seed: number, days: number, land: LandId | null, want: number | null = null): Sky {
  const id = land ?? 'sea'
  const key = `${seed} ${id} ${Math.floor(days * 20000)} ${want}`
  if (last?.key === key) return last.sky
  const n = (f: number, k: number) => noise2(days * f, k * 3.7 + 0.5, seed + 900 + SALT[id] * 7 + k)
  // Clear spells and foul ones, each a good part of a day long. The first day is always kind.
  const foul = want ?? lerp(-1, n(2.3, 1), smoothstep(0.85, 1.1, days))
  const h = (days % 1) * 24
  const night = h < 5 || h > 20.4 ? 1 : 0
  const sky: Sky = {
    dir: 0.8 + 2.6 * noise2(days * 1.1, 9.5, seed + 901), wind: 0.62 + 0.38 * n(5, 2), rain: 0, snow: 0, sand: 0, storm: 0, aurora: 0, mist: 0,
  }
  if (id === 'snow') {
    sky.snow = 0.25 + 0.75 * smoothstep(-0.25, 0.5, foul)
    sky.storm = smoothstep(0.38, 0.62, foul)
    sky.aurora = night * smoothstep(0.35, 0, foul)
  } else if (id === 'red') sky.sand = smoothstep(0.36, 0.62, foul)
  else if (id === 'mist') {
    // It never rains there. The fog comes and goes, and it is thickest before dawn.
    sky.mist = clamp(0.24 + 0.76 * smoothstep(0.02, 0.5, foul) + 0.3 * smoothstep(2, 4.5, h) * (1 - smoothstep(5.4, 7, h)))
    sky.wind *= 0.62
  }
  else if (id === 'sea') {
    sky.storm = smoothstep(0.44, 0.7, foul)
    sky.rain = sky.storm
  } else sky.rain = smoothstep(id === 'port' ? 0.3 : 0.42, id === 'port' ? 0.55 : 0.66, foul)
  sky.wind = Math.max(0.15, sky.wind + 0.55 * Math.max(sky.storm, sky.sand, sky.rain * 0.4))
  last = { key, sky }
  return sky
}

/** Warm by itself, wet, roofed over: what a spot does to whoever stands there. */
function shelter(w: World, x: number, z: number): { fire: number; roof: boolean } {
  let fire = 0
  for (const s of w.propsNear(x, z, 6)) {
    const heat = s.piece === 'campfire' ? 1 : s.piece === 'furnace' ? 0.8 : s.piece === 'lamp' ? 0.12 : 0
    if (heat) fire = Math.max(fire, heat * smoothstep(6, 2.2, Math.hypot(s.x - x, s.z - z)))
  }
  return { fire, roof: w.roofs.has(`${tileOf(x)},${tileOf(z)}`) }
}
/** What the skin would come to feel here in the end, -100 freezing to 100 burning. */
export function climate(w: World, p: Player): number {
  const land = w.terrain.over(p.x, p.z)
  const sky = w.sky(p.x, p.z)
  const h = w.hour
  const sun = w.gloom ? 0 : smoothstep(6, 11, h) * (1 - smoothstep(16, 20, h))
  const { fire, roof } = shelter(w, p.x, p.z)
  const wet = p.swim ? 1 : p.aboard !== null ? 0 : clamp(w.wet(p.x, p.z) / 0.8)
  const biome = w.terrain.biome(p.x, p.z)
  let t = 0
  if (land?.id === 'snow') {
    t = lerp(-92, -72, sun) - 26 * sky.storm - (p.y > 7 ? 10 : 0)
    if (biome === 'spring') t = Math.max(t + 60, lerp(t, 34, clamp(wet * 1.6)))
    else t -= wet * 30
  } else if (land?.id === 'red') {
    t = lerp(-34, 78, sun) + 8 * sky.sand
    if (biome === 'oasis') t = lerp(t, 0, 0.4)
    if (biome === 'canyon' && t > 0) t *= 0.72
    t -= wet * (t > 0 ? 74 : 26)
  } else if (land?.id === 'mist') {
    // Dew on everything. It gets cold, but nobody dies of it.
    t = lerp(-40, -10, sun) - 12 * sky.mist - wet * 30
  } else {
    t = lerp(-14, 0, sun) - 12 * sky.rain - wet * 34 - (p.aboard !== null ? 12 * sky.storm : 0)
  }
  let warm = 0
  let shade = 0
  for (const s of Object.values(p.gear)) if (s) {
    const q = statsOf(s)
    warm += q.warm ?? 0
    shade += q.shade ?? 0
  }
  // Wet clothes keep nothing out.
  warm *= 1 - wet * 0.6
  if (t < 0) t = Math.min(t < -4 ? 6 : 0, t + warm + (roof ? 24 : 0) + fire * 78 + (p.gear.hand?.id === 'torch' ? 14 : 0))
  else t = Math.max(0, t + warm * 0.5 - Math.min(shade, 46) - (roof ? 40 : 0)) + fire * 26
  return clamp(t, -100, 100)
}
const FEELS: [number, string][] = [[-82, '얼어붙고 있습니다. 불을 피우거나 털옷을 입어야 합니다'], [-50, '손끝이 시립니다'], [50, '숨이 턱턱 막힙니다. 그늘이나 물이 있어야 합니다'], [82, '타들어 갑니다. 물에 들어가거나 그늘을 찾아야 합니다']]
/** Lets cold or heat creep into someone. */
export function chill(w: World, p: Player, dt: number) {
  const to = climate(w, p)
  const was = p.warm
  // Fire and warm water help faster than the wind hurts.
  const rate = Math.abs(to) < Math.abs(p.warm) || to * p.warm < 0 ? 5 : 0.95 + Math.abs(to - p.warm) * 0.006
  p.warm += clamp(to - p.warm, -rate * dt, rate * dt)
  for (const [at, text] of FEELS) if (at < 0 ? was > at && p.warm <= at : was < at && p.warm >= at) w.say(p, text)
  const hard = Math.abs(p.warm)
  if (hard > 50) p.food = Math.max(0, p.food - dt * 0.09)
  if (hard <= 82) return
  p.frost = (p.frost ?? 0) + dt
  if (p.frost < 2) return
  p.frost = 0
  hit(w, null, p, 2 + (hard - 82) * 0.22, { kind: p.warm < 0 ? 'frost' : 'fire', sure: true, dot: true })
}
