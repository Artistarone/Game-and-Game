// A small stage for checking figures. Not part of the game.
import * as THREE from 'three'
import { Stage } from '../src/client/stage.ts'
import { PersonView, type Doing } from '../src/client/person.ts'
import type { GearSlot, ItemId, Stack } from '../src/sim/data.ts'
import type { Act } from '../src/sim/world.ts'
import { stylize, U } from '../src/client/style.ts'
import { BeastView } from '../src/client/beasts.ts'

document.getElementById('boot')?.remove()
const st = new Stage(document.getElementById('view') as HTMLCanvasElement, 'high')
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), stylize(new THREE.MeshLambertMaterial({ color: 0x8fae5a })))
floor.receiveShadow = true
st.scene.add(floor)
const S = (id: ItemId, ...parts: ItemId[]): Stack => ({ id, n: 1, make: { parts, q: 1, by: '' } })
const none = (): Record<GearSlot, Stack | null> => ({ hand: null, body: null, head: null, back: null, pack: null })
interface Fig {
  look?: [number, number, number, number, number?]
  act?: Act
  speed?: number
  gear?: Partial<Record<GearSlot, [ItemId, ...ItemId[]]>>
  dye?: number
  dir?: number
  /** Seconds of movement before the picture. */
  run?: number
  dead?: number
  hurt?: number
  busy?: boolean
  chair?: boolean
  ride?: string
}
const cast: PersonView[] = []
const zoo = (list: { sp: string; x: number; z: number; dir: number; st?: string; speed?: number; age?: number; run?: number; hurt?: number; owner?: string; art?: [string, number] }[], keeper?: { x: number; z: number; dir: number; st: string; speed: number }, dark = 0, level = 0, hour = 10) => {
  const world = { animals: list.map((a, i) => ({ id: i + 1, tint: (i * 0.37) % 1, age: 1, hurt: 0, st: 'idle', speed: 0, foe: null, auras: [], cds: {}, ...a, cast: a.art ? { k: 'cast', art: a.art[0], t: a.art[1], len: 2, i: 0, x: 0, z: 0, sx: 0, sz: 0, dir: 0, n: 0, seen: [] } : null })), keeper: { stride: 0.3, look: 0, t: 0, at: 0, ...(keeper ?? { x: 999, z: 999, dir: 0, st: 'walk', speed: 0 }) }, groundY: () => 0, hour }
  const v = new BeastView(world as never)
  v.level.value = level
  for (const _ of v.build());
  for (let i = 0; i < 40; i++) v.update(0.03, new THREE.Vector3(), 60, dark)
  st.scene.add(v.group)
  return v
}
let beasts: BeastView | null = null
const look = (o: { zoo?: Parameters<typeof zoo>[0]; keeper?: Parameters<typeof zoo>[1]; dark?: number; level?: number; figs: Fig[]; gap?: number; dist?: number; pitch?: number; hour?: number; yaw?: number; y?: number }) => {
  for (const c of cast.splice(0)) {
    st.scene.remove(c.group)
    c.dispose()
  }
  if (beasts) st.scene.remove(beasts.group)
  beasts = o.zoo ? zoo(o.zoo, o.keeper, o.dark, o.level, o.hour) : null
  const gap = o.gap ?? 1.2
  o.figs.forEach((f, i) => {
    const [skin, hair, hairColor, build, beard = 0] = f.look ?? [1, 0, 1, 0]
    const v = new PersonView({ skin, hair, hairColor, build, beard })
    st.scene.add(v.group)
    cast.push(v)
    const gear = none()
    for (const [k, g] of Object.entries(f.gear ?? {})) {
      const s = S(g[0], ...(g.slice(1) as ItemId[]))
      if (f.dye !== undefined && (k === 'body' || k === 'back')) s.make!.dye = f.dye
      gear[k as GearSlot] = s
    }
    const d: Doing = { x: (i - (o.figs.length - 1) / 2) * gap, y: 0, z: 0, dir: f.dir ?? 0, speed: 0, act: { k: 'idle' }, gear, dead: f.dead ?? 0, wet: 0, hurt: f.hurt ?? 0, busy: f.busy, chair: f.chair }
    for (let k = 0; k < 40; k++) v.update(0.03, d)
    const act = f.act ?? d.act
    const mount = f.ride ? { id: 900 + i, sp: f.ride, x: d.x, z: 0, dir: d.dir, tint: 0.5, age: 1, hurt: 0, st: 'walk', speed: f.speed ?? 0, owner: 'a', hp: 1, auras: [], cds: {}, cast: null } : null
    if (mount) for (let k = 0; k < 40; k++) beasts!.carry(0.02, mount as never, 0)
    for (let q = 0; q < (f.run ?? 0.6); q += 0.02) v.update(0.02, { ...d, speed: f.speed ?? 0, act, seat: mount ? beasts!.carry(0.02, mount as never, 0) : null })
    if (act.k !== 'idle') for (let k = 0; k < 6; k++) v.update(0.012, { ...d, speed: 0, act })
  })
  U.uTime.value = 4
  st.distTo = o.dist ?? 9
  st.yawTo = o.yaw ?? 0
  st.pitch = o.pitch ?? 0.35
  st.paintHour(o.hour ?? 10)
  st.update(0, new THREE.Vector3(0, o.y ?? 0, 0), true)
  st.draw()
  return st.gl.info.render
}
Object.assign(window, { look, ready: true })
