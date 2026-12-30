// Pictures of things, taken from the same models that stand in the world.

import * as THREE from 'three'
import { item, type ItemId, type PieceId, type Stack } from '../sim/data.ts'
import type { Animal, Look, Player } from '../sim/world.ts'
import { lookOfBeast } from './beasts.ts'
import { BUILD } from './creatures.ts'
import { Geo } from './geo.ts'
import { crop } from './goods.ts'
import { copy, pieceGeo } from './houses.ts'
import { PersonView, type Doing } from './person.ts'
import { gallery } from './pictures.ts'
import { lambert, stylize } from './style.ts'
import { iconGeo, iconTurn } from './things.ts'

const SIZE = 132
/** Pictures keep their own light: no clouds pass over them. */
const STILL = { uCloudy: { value: 0 }, uRim: { value: new THREE.Color(0.5, 0.44, 0.62) }, uTime: { value: 0 }, uHole: { value: new THREE.Vector4(-999, -999, 1, 0) }, uOver: { value: new THREE.Vector2(999, 1) } }
/** Warm from the upper left, violet from behind. */
function light(scene: THREE.Scene, sun: number) {
  const a = new THREE.DirectionalLight(0xffeccb, sun)
  a.position.set(-2.4, 4.5, 3.6)
  const b = new THREE.DirectionalLight(0xb9a6ff, 1.1)
  b.position.set(3, 1.5, -3)
  scene.add(a, b, new THREE.HemisphereLight(0xe9dcff, 0x9c7468, 2.1))
}

export class Icons {
  private readonly gl: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  private readonly mat = stylize(lambert({ side: THREE.DoubleSide }), { rim: 0.3, gloss: true, uniforms: STILL, key: 'icon' })
  private readonly done = new Map<string, string>()
  private readonly holder = new THREE.Group()

  constructor() {
    const c = document.createElement('canvas')
    this.gl = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.gl.setPixelRatio(1)
    this.gl.setSize(SIZE, SIZE, false)
    this.gl.toneMapping = THREE.CustomToneMapping
    light(this.scene, 3.1)
    this.scene.add(this.holder)
    this.cam.position.set(0, 0, 8)
  }

  private take(key: string, make: () => Geo | THREE.BufferGeometry, turn: [number, number, number], pad = 1.12): string {
    const had = this.done.get(key)
    if (had) return had
    const g = make()
    const geo = g instanceof Geo ? g.build() : g
    const m = new THREE.Mesh(geo, this.mat)
    m.rotation.set(turn[0], turn[1], turn[2], 'ZXY')
    this.holder.add(m)
    m.updateMatrixWorld(true)
    // Frame whatever it is tightly.
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    const p = geo.getAttribute('position')
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))
    const c = box.getCenter(new THREE.Vector3())
    const s = box.getSize(new THREE.Vector3())
    const r = (Math.max(s.x, s.y) / 2) * pad
    this.cam.left = c.x - r
    this.cam.right = c.x + r
    this.cam.top = c.y + r
    this.cam.bottom = c.y - r
    this.cam.position.z = box.max.z + 2
    this.cam.far = s.z + 6
    this.cam.updateProjectionMatrix()
    this.gl.render(this.scene, this.cam)
    const url = this.gl.domElement.toDataURL('image/webp', 0.92)
    this.holder.remove(m)
    geo.dispose()
    this.done.set(key, url)
    return url
  }
  /** A painting looks like what is painted on it. */
  private painting(id: string, art: HTMLCanvasElement): string {
    const key = `*${id}`
    const had = this.done.get(key)
    if (had) return had
    const c = document.createElement('canvas')
    c.width = c.height = SIZE
    const g = c.getContext('2d')!
    const k = (SIZE - 26) / Math.max(art.width, art.height)
    const [w, h] = [Math.max(34, art.width * k), Math.max(34, art.height * k)]
    g.translate(SIZE / 2 - 2, SIZE / 2 - 2)
    g.rotate(-0.045)
    g.fillStyle = '#8f7354'
    g.fillRect(-w / 2 - 1, -h / 2 - 1, w + 10, h + 11)
    g.fillStyle = '#f2e5ca'
    g.fillRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10)
    g.imageSmoothingQuality = 'high'
    g.drawImage(art, (-art.width * k) / 2, (-art.height * k) / 2, art.width * k, art.height * k)
    const url = c.toDataURL('image/webp', 0.94)
    this.done.set(key, url)
    return url
  }
  /** A cape with what is embroidered on its back. */
  private emblem(key: string, s: Pick<Stack, 'id' | 'make'>, art: HTMLCanvasElement): string {
    const name = `${key}*${s.make!.art}`
    const had = this.done.get(name)
    if (had) return had
    this.take(name, () => iconGeo(s), iconTurn(s.id))
    const c = document.createElement('canvas')
    c.width = c.height = SIZE
    const g = c.getContext('2d')!
    g.drawImage(this.gl.domElement, 0, 0)
    const k = (SIZE * 0.42) / Math.max(art.width, art.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(art, (SIZE - art.width * k) / 2, SIZE * 0.52 - (art.height * k) / 2, art.width * k, art.height * k)
    const url = c.toDataURL('image/webp', 0.92)
    this.done.set(name, url)
    return url
  }
  item(s: Pick<Stack, 'id' | 'make'>): string {
    const art = s.id === 'painting' ? s.make?.art : undefined
    const paper = gallery.open(art) ? gallery.paper(art) : null
    if (paper) return this.painting(art!, paper)
    const key = s.id + (s.make ? s.make.parts.join() + (s.make.dye ?? '') : '')
    const worn = s.id === 'cape' && gallery.open(s.make?.art) ? gallery.paper(s.make!.art) : null
    if (worn) return this.emblem(key, s, worn)
    return this.take(key, () => iconGeo(s), iconTurn(s.id))
  }
  kind(id: ItemId): string {
    // Things that are always made of something are shown in a plain version.
    const plain: Partial<Record<ItemId, ItemId[]>> = {
      axe: ['stone', 'oak', 'fiber'], pick: ['stone', 'oak', 'fiber'], spear: ['stone', 'oak', 'fiber'], sword: ['iron', 'oak', 'fiber'], twin: ['crystal', 'oak', 'fiber'], bow: ['oak', 'flint', 'fiber'], staff: ['crystal', 'oak', 'fiber'], hammer: ['stone', 'oak', 'fiber'],
      torch: ['oak', 'fiber'], skewer: ['meat', 'mushroom'], leather: ['hideDeer', 'fiber'], hood: ['hideDeer', 'fiber'], pack: ['hideDeer', 'fiber'], cape: ['hideWolf', 'fiber'], fur: ['hideWolf', 'bone', 'fiber'], skull: ['hideWolf', 'bone', 'fiber'],
      rod: ['birch', 'fiber'], lock: ['iron', 'iron'], stew: ['meat', 'mushroom', 'pumpkin'], plate: ['iron', 'hideDeer', 'fiber'], helm: ['iron', 'hideDeer', 'fiber'], grass: ['fiber'], hat: ['fiber'], crown: ['sunhorn', 'hideDeer', 'fiber'],
    }
    return this.item({ id, make: plain[id] && { parts: plain[id]!, q: 1, by: '' } })
  }
  /** An animal from the side, with its saddle if it has one. */
  beast(a: Animal, tack: boolean): string {
    const v = lookOfBeast(a)
    return this.take(`~${a.sp}${v}${tack}`, () => BUILD[a.sp](tack, v), [0.12, 1.0, 0], 1.04)
  }
  /** Head and shoulders of somebody, dressed as they are right now. */
  face(p: Pick<Player, 'id' | 'look' | 'gear'>): string {
    const key = `@${p.id}${(['head', 'body', 'back'] as const).map((g) => (p.gear[g] ? p.gear[g].id + (p.gear[g].make?.parts.join('') ?? '') + (p.gear[g].make?.dye ?? '') + (gallery.open(p.gear[g].make?.art) && gallery.shown(p.gear[g].make.art) ? p.gear[g].make.art : '') : '-')).join()}`
    const had = this.done.get(key)
    if (had) return had
    const v = new PersonView({ ...p.look })
    v.settle({ x: 0, y: 0, z: 0, dir: 0.42, speed: 0, act: { k: 'idle' }, gear: { ...p.gear, hand: null, pack: null }, dead: 0, wet: 0, hurt: 0 })
    const scene = new THREE.Scene()
    light(scene, 3)
    scene.add(v.group)
    const cam = new THREE.PerspectiveCamera(17, FACE[0] / FACE[1], 0.1, 20)
    cam.position.set(0, 1.74, 3.1)
    cam.lookAt(0, 1.55, 0)
    this.gl.setSize(FACE[0], FACE[1], false)
    this.gl.render(scene, cam)
    const url = this.gl.domElement.toDataURL('image/webp', 0.92)
    this.gl.setSize(SIZE, SIZE, false)
    v.dispose()
    this.done.set(key, url)
    return url
  }
  piece(p: PieceId, m: ItemId): string {
    const turn: [number, number, number] = p === 'floor' || p === 'dock' || p === 'rug' ? [0.75, 0.7, 0] : p === 'sail' || p === 'raft' ? [0.24, 0.9, 0] : [0.4, 0.62, 0]
    return this.take(`:${p}${m}`, () => {
      const g = pieceGeo(p, m)
      // A field without anything in it is only mud.
      if (p === 'plot') copy(g, crop('barley', 4))
      return g
    }, turn, 1.08)
  }
}

/** Pixels of a face, as wide and as high. */
const FACE = [232, 272]
/** The figure in the bag window. */
export class Portrait {
  private readonly gl: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.PerspectiveCamera(24, 0.7, 0.1, 30)
  private readonly man: PersonView
  turn = 0.35
  constructor(canvas: HTMLCanvasElement, look: Look) {
    this.gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.gl.toneMapping = THREE.CustomToneMapping
    light(this.scene, 3)
    this.man = new PersonView(look)
    this.scene.add(this.man.group)
    this.cam.position.set(0, 1.32, 5.8)
    this.cam.lookAt(0, 1.01, 0)
  }
  draw(dt: number, gear: Doing['gear']) {
    const c = this.gl.domElement
    const w = c.clientWidth
    const h = c.clientHeight
    if (!w || !h) return
    const r = Math.min(2, devicePixelRatio || 1)
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
      this.gl.setPixelRatio(r)
      this.gl.setSize(w, h, false)
      this.cam.aspect = w / h
      this.cam.updateProjectionMatrix()
    }
    this.man.update(dt, { x: 0, y: 0, z: 0, dir: this.turn, speed: 0, act: { k: 'idle' }, gear, dead: 0, wet: 0, hurt: 0 })
    this.gl.render(this.scene, this.cam)
  }
  dispose() {
    this.man.dispose()
    this.gl.dispose()
  }
}
export const itemColor = (id: ItemId) => `#${item(id).color.toString(16).padStart(6, '0')}`
