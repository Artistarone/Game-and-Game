// A bare viewer for checking the look of an island. Not part of the game.
import * as THREE from 'three'
import type { LandId } from '../src/sim/land.ts'
import { World } from '../src/sim/world.ts'
import { Stage } from '../src/client/stage.ts'
import { launch, type BoatKind } from '../src/sim/sea.ts'
import { BoatView } from '../src/client/boats.ts'
import { whaleOf } from '../src/sim/whale.ts'
import { Scenery } from '../src/client/scenery.ts'
import { HouseView } from '../src/client/houses.ts'
import { NodeView } from '../src/client/nodes.ts'
import { U } from '../src/client/style.ts'
import { Fx } from '../src/client/fx.ts'
import { CALM, Weather } from '../src/client/weather.ts'
import type { Sky } from '../src/sim/sky.ts'

const canvas = document.getElementById('view') as HTMLCanvasElement
const t0 = performance.now()
const log = (s: string) => console.log(`${s} ${(performance.now() - t0).toFixed(0)}ms`)
const w = new World(7)
document.getElementById('boot')?.remove()
const st = new Stage(canvas, 'mid')
const nodes = new NodeView(w)
for (const _ of nodes.build());
log('nodes')
const houses = new HouseView(w)
let scenery: Scenery | null = null
let boats: BoatView | null = null
let weather: Weather | null = null
let fx: Fx | null = null
interface Craft { kind: BoatKind; mat?: string; x: number; z: number; dir: number; v?: number; set?: number; dye?: number; bend?: number }
/** Places count from the middle of the island. */
const look = (o: { land?: LandId; x: number; z: number; dist?: number; hour?: number; yaw?: number; pitch?: number; time?: number; boats?: Craft[]; whale?: { x: number; z: number; dir: number; up?: number; v?: number }; sky?: Partial<Sky>; flash?: boolean }) => {
  const l = w.terrain.land(o.land ?? 'home')
  w.arriveAt(l.ox, l.oz)
  w.days = (o.hour ?? 10) / 24
  if (!scenery) {
    scenery = new Scenery(w, st.gl, st.camera, 4096, 1)
    for (const _ of scenery.begin(l.ox, l.oz));
    st.scene.add(scenery.group, scenery.water.mesh, nodes.group, houses.group)
    log('scenery')
  } else scenery.update(l.ox, l.oz, true)
  U.uTime.value = o.time ?? 12
  st.distTo = o.dist ?? 25
  st.yawTo = o.yaw ?? 0
  st.pitch = o.pitch ?? null
  st.paintHour(o.hour ?? 10)
  const [x, z] = [o.x + l.ox, o.z + l.oz]
  const p = new THREE.Vector3(x, Math.max(0, w.groundY(x, z)), z)
  st.update(0, p, true)
  scenery.now.decor.see(p.x, p.z, st.radius)
  // What stands before the middle of the picture makes way, as it does for a player.
  if (l.id !== 'home') st.hole(new THREE.Vector3(p.x, p.y + 1, p.z), 1.7, 1.7)
  nodes.dirty = true
  nodes.update(0, p, st.radius)
  houses.dirty = true
  houses.update(0.016, { x: 9e3, z: 9e3 }, p, st.radius, st.yaw, st.dark)
  const { water } = scenery
  water.uniforms.uLevel.value = w.tide(o.hour ?? 10)
  water.mesh.position.set(p.x, water.uniforms.uLevel.value, p.z)
  water.uniforms.uLight.value.copy(st.waterLight)
  scenery.now.decor.update(0.016, st.waterLight, st.dark, o.hour ?? 10)
  scenery.now.decor.level.value = water.uniforms.uLevel.value
  if (boats) st.scene.remove(boats.group)
  boats = null
  w.boats.clear()
  if (o.whale) {
    const k = Object.assign(whaleOf(w), { x: l.ox + o.whale.x, z: l.oz + o.whale.z, dir: o.whale.dir, v: o.whale.v ?? 2 })
    Object.assign(w.whale, { x: k.x, z: k.z, dir: k.dir, up: o.whale.up ?? 1 })
    o.boats ??= []
  }
  if (o.boats) {
    boats = new BoatView(w)
    boats.light.value.copy(st.waterLight)
    const list = o.boats.map((q) => Object.assign(launch(w, q.kind, l.ox + q.x, l.oz + q.z, 0, (q.mat ?? 'oak') as never, 'a'), { dir: q.dir, v: q.v ?? 0, set: q.set ?? 1, dye: q.dye }))
    // Lets them come from where they were six seconds ago.
    for (let k = 180; k >= 0; k--) {
      list.forEach((b, i) => {
        const q = o.boats![i]
        b.dir = q.dir - (q.bend ?? 0) * k * 0.033
        b.x = l.ox + q.x - Math.sin(b.dir) * b.v * k * 0.033
        b.z = l.oz + q.z - Math.cos(b.dir) * b.v * k * 0.033
      })
      boats.update(0.033, p, 200, st.dark)
    }
    U.uTime.value = o.time ?? 12
    st.scene.add(boats.group)
  }
  if (o.sky) {
    if (!weather) {
      weather = new Weather()
      fx = new Fx(w)
      st.scene.add(weather.group, fx.group)
    }
    const sky = { ...CALM, ...o.sky }
    const land = w.terrain.over(x, z)?.id ?? null
    if (o.flash) Object.assign(weather, { next: 0.4 })
    for (let i = 0; i < 60; i++) {
      U.uTime.value += 0.033
      weather.update(0.033, sky, land, w, st, scenery, fx!, false, i === 0)
      fx!.light.value.copy(st.waterLight)
      fx!.update(0.033, st.focus, st.radius, st.dark, [], null)
      if (o.flash && (weather as unknown as { flash: number }).flash > 0.8) break
    }
    st.paintHour(o.hour ?? 10)
    st.update(0, p, true)
    water.uniforms.uLight.value.copy(st.waterLight)
    if (boats) boats.light.value.copy(st.waterLight)
  }
  st.draw()
  return st.gl.info.render
}
Object.assign(window, { look, ready: true, st })
