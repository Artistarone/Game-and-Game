// Checks drawings on walls, cloth and easels. Not part of the game.
import * as THREE from 'three'
import { World } from '../src/sim/world.ts'
import type { ItemId, PieceId } from '../src/sim/data.ts'
import { ITEMS } from '../src/sim/data.ts'
import { idOf, moodOf, read } from '../src/sim/ink.ts'
import { shelve } from '../src/sim/pictures.ts'
import { Stage } from '../src/client/stage.ts'
import { uFeet } from '../src/client/decor.ts'
import { Scenery } from '../src/client/scenery.ts'
import { NodeView } from '../src/client/nodes.ts'
import { HouseView, Ghost } from '../src/client/houses.ts'
import { PersonView } from '../src/client/person.ts'
import { gallery, onPaper } from '../src/client/pictures.ts'
import { STARTERS } from '../src/client/starters.ts'
import { markFloors, U } from '../src/client/style.ts'

const w = new World(7)
const me = w.addPlayer('me', '이름', { skin: 1, hair: 0, hairColor: 1, build: 0 })
document.getElementById('boot')?.remove()
const st = new Stage(document.getElementById('view') as HTMLCanvasElement, 'mid')
const scenery = new Scenery(w, st.gl, st.camera, 2048, 1)
for (const _ of scenery.begin(0, 0));
const { water } = scenery
const nodes = new NodeView(w)
for (const _ of nodes.build());
const houses = new HouseView(w)
const man = new PersonView(me.look)
const ghost = new Ghost()
st.scene.add(scenery.group, water.mesh, nodes.group, houses.group, man.group, ghost.group)
gallery.w = w

const ids: string[] = []
const sheets: HTMLCanvasElement[] = []
for (const [name, data] of STARTERS) {
  const id = idOf(data)
  const shown = read(data)!
  shelve(w, { id, by: 'me', name, data, mood: moodOf(shown), day: 0, n: 1 })
  ids.push(id)
  sheets.push(onPaper(shown))
  console.log(name, `${shown.w}x${shown.h}`, data.length, JSON.stringify(moodOf(shown)))
}
const rich = () => {
  me.bag.length = 60
  me.bag.fill(null)
  Object.keys(ITEMS).forEach((id, i) => { if (i < 28) me.bag[i] = { id: id as ItemId, n: 99 } })
  ;(['fiber', 'hideWolf', 'flowerBlue', 'flowerRed', 'flowerYellow'] as ItemId[]).forEach((id, i) => { me.bag[30 + i] = { id, n: 99 } })
}
const put = (p: PieceId, x: number, z: number, r: number, m: ItemId, art = -1) => {
  rich()
  me.x = x + (p === 'floor' || p === 'wall' ? 0 : 1)
  me.z = z + (p === 'floor' || p === 'wall' ? 0 : 1)
  const why = w.place(me, p, x, z, r, m)
  if (why) return console.log(p, x, z, why)
  const s = [...w.structs.values()].at(-1)!
  if (art >= 0) s.art = { id: ids[art], title: '', by: '', q: 2, no: 1 }
}
// A row of walls along the north, one to the west, floors before them.
const [X, Z] = [-4, 26]
for (const n of [...w.nodes.values()]) if (n.x > X * 2 - 4 && n.x < X * 2 + 22 && n.z > Z * 2 - 4 && n.z < Z * 2 + 14) w.dropNode(n)
for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) put('floor', (X + i) * 2 + 1, (Z + j) * 2 + 1, 0, 'pine')
for (let i = 0; i < 8; i++) put('wall', (X + i) * 2 + 1, Z * 2 + 0.1, 0, i > 5 ? 'stone' : 'oak')
for (let j = 0; j < 3; j++) put('wall', X * 2 + 0.1, (Z + j) * 2 + 1, 0, 'birch')
put('mural', X * 2 + 1, Z * 2 + 0.2, 0, 'stone', 3)
put('mural', X * 2 + 3, Z * 2 + 0.2, 0, 'stone', 3)
put('frame', X * 2 + 5, Z * 2 + 0.2, 0, 'oak', 2)
put('frame', X * 2 + 7, Z * 2 + 0.2, 0, 'birch', 3)
put('frame', X * 2 + 9, Z * 2 + 0.2, 0, 'pine')
put('mural', X * 2 + 11, Z * 2 + 0.2, 0, 'stone', 1)
put('frame', X * 2 + 13, Z * 2 + 0.2, 0, 'oak', 0)
put('mural', X * 2 + 15, Z * 2 + 0.2, 0, 'stone')
put('frame', X * 2 + 0.2, Z * 2 + 1, 0, 'oak', 1)
put('mural', X * 2 + 0.2, Z * 2 + 3, 0, 'stone', 2)
put('easel', X * 2 + 3, Z * 2 + 4, 0, 'oak', 3)
put('easel', X * 2 + 6, Z * 2 + 4, 0, 'birch', 2)
put('easel', X * 2 + 8.5, Z * 2 + 4, 0, 'pine')
put('rug', X * 2 + 11, Z * 2 + 3, 0, 'fiber', 0)
put('rug', X * 2 + 14, Z * 2 + 3, 0, 'hideWolf', 2)
put('banner', X * 2 + 1, Z * 2 + 8, 0, 'flowerBlue', 0)
put('banner', X * 2 + 4, Z * 2 + 8, 0, 'flowerRed', 1)
put('banner', X * 2 + 7, Z * 2 + 8, 0, 'flowerYellow', 3)
put('banner', X * 2 + 10, Z * 2 + 8, 0, 'flowerRed')
put('sign', X * 2 + 12.5, Z * 2 + 7.5, 0, 'oak', 1)
put('sign', X * 2 + 14.5, Z * 2 + 7.5, 0, 'pine', 0)
markFloors(w.bare())

const look = (o: { x?: number; z?: number; px?: number; pz?: number; dist?: number; hour?: number; yaw?: number; pitch?: number; sheet?: number; paint?: [number, number]; ghost?: [PieceId, number, number, number, ItemId] }) => {
  document.getElementById('sheet')?.remove()
  if (o.sheet !== undefined) {
    const box = document.createElement('div')
    box.id = 'sheet'
    box.style.cssText = 'position:fixed;inset:0;background:#7f9b86;display:flex;gap:16px;flex-wrap:wrap;padding:16px;z-index:99'
    sheets.forEach((c) => {
      c.style.cssText = 'height:340px;width:auto'
      box.append(c)
    })
    document.body.append(box)
    return 0
  }
  const [x, z] = [o.x ?? 0, o.z ?? 56]
  me.x = o.px ?? x
  me.z = o.pz ?? z
  U.uTime.value += 5
  st.distTo = o.dist ?? 25
  st.yawTo = o.yaw ?? 0
  st.pitch = o.pitch ?? null
  st.paintHour(o.hour ?? 10)
  const p = new THREE.Vector3(x, w.groundY(x, z), z)
  st.update(0, p, true)
  const { decor } = scenery.now
  decor.see(p.x, p.z, st.radius)
  nodes.dirty = true
  nodes.update(0, p, st.radius)
  water.mesh.position.set(p.x, w.tide(10), p.z)
  water.uniforms.uLevel.value = w.tide(10)
  water.uniforms.uLight.value.copy(st.waterLight)
  decor.level.value = w.tide(10)
  uFeet.value.set(me.x, me.z, 0)
  me.act = { k: 'idle' }
  me.dir = 0.4
  if (o.paint) {
    const s = [...w.structs.values()].filter((q) => q.piece === 'easel').at(-1)!
    me.act = { k: 'toil', what: 'paint', t: o.paint[1] * 3.2, len: 3.2, on: 's', art: ids[o.paint[0]], id: s.id }
    me.x = s.x
    me.z = s.z + 1.1
    me.dir = Math.PI
  }
  man.settle({ x: me.x, y: w.groundY(me.x, me.z), z: me.z, dir: me.dir, speed: 0, act: me.act, gear: me.gear, dead: 0, wet: 0, hurt: 0 })
  for (let i = 0; i < 20; i++) {
    gallery.tick()
    houses.dirty = true
    houses.update(0.1, me, p, st.radius, st.yaw, st.dark)
  }
  if (o.ghost) ghost.show(w, o.ghost[0], o.ghost[4], w.canPlace(o.ghost[0], o.ghost[1], o.ghost[2], o.ghost[3]), 1)
  else ghost.hide()
  st.hole(new THREE.Vector3(me.x, w.groundY(me.x, me.z) + 1, me.z), 1.6)
  st.draw()
  return st.gl.info.render
}
Object.assign(window, { look, ready: true })
