// Checks buildings on the real island. Not part of the game.
import * as THREE from 'three'
import { World } from '../src/sim/world.ts'
import type { ItemId, PieceId } from '../src/sim/data.ts'
import { ITEMS, PIECES } from '../src/sim/data.ts'
import { Stage } from '../src/client/stage.ts'
import { Ground, Water } from '../src/client/ground.ts'
import { Decor, uFeet } from '../src/client/decor.ts'
import { NodeView } from '../src/client/nodes.ts'
import { HouseView, Ghost } from '../src/client/houses.ts'
import { PersonView } from '../src/client/person.ts'
import { markFloors, U } from '../src/client/style.ts'

const w = new World(7)
const me = w.addPlayer('me', '이름', { skin: 1, hair: 0, hairColor: 1, build: 0 })
document.getElementById('boot')?.remove()
const st = new Stage(document.getElementById('view') as HTMLCanvasElement, 'mid')
const g = new Ground(st.gl, w.terrain, w.nodes.values(), 2048)
const water = new Water(g)
const decor = new Decor(w.terrain, g, 1)
const nodes = new NodeView(w)
for (const _ of nodes.build());
const houses = new HouseView(w)
const man = new PersonView(me.look)
const ghost = new Ghost()
st.scene.add(g.mesh, water.mesh, decor.group, nodes.group, houses.group, man.group, ghost.group)

const rich = () => {
  me.bag.length = 60
  me.bag.fill(null)
  Object.keys(ITEMS).forEach((id, i) => { if (i < 28) me.bag[i] = { id: id as ItemId, n: 99 } })
}
/** Plans are drawn with letters: floors under everything. */
const build = (tx: number, tz: number, plan: string[], o: { floor: ItemId; wall: ItemId; roof: ItemId; door?: [number, number, number]; windows?: [number, number, number][] }) => {
  const put = (p: PieceId, x: number, z: number, r: number, m: ItemId) => {
    rich()
    me.x = x
    me.z = z
    const why = w.place(me, p, x, z, r, m)
    if (why) console.log(p, x, z, why)
  }
  for (const n of [...w.nodes.values()]) if (n.x > tx * 2 - 2 && n.x < (tx + 8) * 2 && n.z > tz * 2 - 2 && n.z < (tz + 7) * 2) w.dropNode(n)
  const has = (i: number, j: number) => (plan[j]?.[i] ?? '.') === '#'
  plan.forEach((row, j) => [...row].forEach((c, i) => c === '#' && put('floor', (tx + i) * 2 + 1, (tz + j) * 2 + 1, 0, o.floor)))
  const edge = (i: number, j: number, r: number) => {
    const p = o.door && o.door[0] === i && o.door[1] === j && o.door[2] === r ? 'door' : o.windows?.some((q) => q[0] === i && q[1] === j && q[2] === r) ? 'window' : 'wall'
    const m = p === 'wall' ? o.wall : o.wall === 'stone' ? 'oak' : o.wall
    // Nudge into a tile that has a floor so that the edge is the nearest one.
    if (r === 0) put(p, (tx + i) * 2 + 1, (tz + j) * 2 + (has(i, j) ? 0.1 : -0.1), 0, m)
    else put(p, (tx + i) * 2 + (has(i, j) ? 0.1 : -0.1), (tz + j) * 2 + 1, 0, m)
  }
  for (let j = 0; j <= plan.length; j++) for (let i = 0; i <= 8; i++) {
    if (has(i, j) !== has(i, j - 1)) edge(i, j, 0)
    if (has(i, j) !== has(i - 1, j)) edge(i, j, 1)
  }
  for (let k = 0; k < 6; k++) plan.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '#' && !w.roofs.has(`${tx + i},${tz + j}`) && !(w.canPlace('roof', (tx + i) * 2 + 1, (tz + j) * 2 + 1, 0).ok === false && k < 5)) put('roof', (tx + i) * 2 + 1, (tz + j) * 2 + 1, 0, o.roof)
  }))
}
const prop = (p: PieceId, x: number, z: number, r: number, m: ItemId) => {
  rich()
  me.x = x + 1
  me.z = z + 1
  const why = w.place(me, p, x, z, r, m)
  if (why) console.log(p, x, z, why)
}
const look = (o: { x: number; z: number; px?: number; pz?: number; dist?: number; hour?: number; yaw?: number; pitch?: number; ghost?: [PieceId, number, number, number, ItemId] }) => {
  me.x = o.px ?? o.x
  me.z = o.pz ?? o.z
  U.uTime.value += 5
  st.distTo = o.dist ?? 25
  st.yawTo = o.yaw ?? 0
  st.pitch = o.pitch ?? null
  st.paintHour(o.hour ?? 10)
  const p = new THREE.Vector3(o.x, w.groundY(o.x, o.z), o.z)
  st.update(0, p, true)
  decor.see(p.x, p.z, st.radius)
  nodes.dirty = true
  nodes.update(0, p, st.radius)
  water.mesh.position.set(p.x, w.tide(10), p.z)
  water.uniforms.uLevel.value = w.tide(10)
  water.uniforms.uLight.value.copy(st.waterLight)
  decor.level.value = w.tide(10)
  uFeet.value.set(me.x, me.z, 0)
  man.settle({ x: me.x, y: w.groundY(me.x, me.z), z: me.z, dir: 0.4, speed: 0, act: { k: 'idle' }, gear: me.gear, dead: 0, wet: 0, hurt: 0 })
  for (let i = 0; i < 20; i++) {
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
build(-2, 26, ['###', '###', '###'], { floor: 'pine', wall: 'birch', roof: 'fiber', door: [1, 3, 0], windows: [[0, 1, 1], [1, 0, 0], [3, 1, 1], [0, 3, 0]] })
prop('bed', -3, 53.5, 0, 'oak')
prop('chest', -1, 53, 0, 'oak')
prop('table', 0.5, 55, 0, 'pine')
prop('chair', 0.5, 56.5, 2, 'pine')
prop('rug', -1, 55.5, 0, 'hideWolf')
prop('lamp', 1.5, 53, 3, 'oak')
prop('pot', -3.5, 57, 0, 'flowerRed')
build(4, 26, ['####', '####', '##..'], { floor: 'stone', wall: 'stone', roof: 'oak', door: [2, 2, 0], windows: [[0, 1, 1], [1, 0, 0], [4, 0, 1], [0, 3, 0]] })
prop('campfire', 3, 61, 0, 'oak')
prop('banner', 4.6, 58.6, 0, 'flowerBlue')
prop('banner', -5.4, 58.8, 0, 'flowerRed')
prop('bench', -5.5, 60.5, 0, 'oak')
prop('furnace', 13.5, 60, 0, 'stone')
prop('lamp', 5.5, 61.5, 0, 'oak')
prop('chair', 1.5, 61, 1, 'oak')
for (let i = 0; i < 6; i++) { rich(); me.x = -8 + i * 2; me.z = 64; w.place(me, 'fence', -7 + i * 2, 64.05, 0, i % 2 ? 'oak' : 'birch') }
markFloors(w.floors.keys())
void PIECES
