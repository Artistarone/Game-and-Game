// A bare viewer for checking the look of the island. Not part of the game.
import * as THREE from 'three'
import { World } from '../src/sim/world.ts'
import { Stage } from '../src/client/stage.ts'
import { Ground, Water } from '../src/client/ground.ts'
import { Decor } from '../src/client/decor.ts'
import { NodeView } from '../src/client/nodes.ts'
import { U } from '../src/client/style.ts'

const canvas = document.getElementById('view') as HTMLCanvasElement
const t0 = performance.now()
const log = (s: string) => console.log(`${s} ${(performance.now() - t0).toFixed(0)}ms`)
const w = new World(7)
log('world')
document.getElementById('boot')?.remove()
const st = new Stage(canvas, 'mid')
const g = new Ground(st.gl, w.terrain, w.nodes.values(), 4096)
log('ground')
const water = new Water(g)
const decor = new Decor(w.terrain, g, 1)
log('decor')
const nodes = new NodeView(w)
for (const _ of nodes.build());
log('nodes')
st.scene.add(g.mesh, water.mesh, decor.group, nodes.group)
let tris = 0
nodes.group.traverse((o) => { if ((o as THREE.Mesh).geometry) tris += (o as THREE.Mesh).geometry.getAttribute('position').count / 3 })
console.log('node model tris', tris)
const look = (o: { x: number; z: number; dist?: number; hour?: number; yaw?: number; pitch?: number; time?: number }) => {
  U.uTime.value = o.time ?? 12
  st.distTo = o.dist ?? 25
  st.yawTo = o.yaw ?? 0
  st.pitch = o.pitch ?? null
  st.paintHour(o.hour ?? 10)
  const p = new THREE.Vector3(o.x, w.groundY(o.x, o.z), o.z)
  st.update(0, p, true)
  decor.see(p.x, p.z, st.radius)
  nodes.dirty = true
  nodes.update(0, p, st.radius)
  water.uniforms.uLevel.value = w.tide(o.hour ?? 10)
  water.mesh.position.set(p.x, water.uniforms.uLevel.value, p.z)
  water.uniforms.uLight.value.copy(st.waterLight)
  decor.fall.uniforms.uLight.value.copy(st.waterLight)
  decor.runes.opacity = st.dark * 0.9
  decor.level.value = water.uniforms.uLevel.value
  st.draw()
  return st.gl.info.render
}
Object.assign(window, { look, ready: true, st })
