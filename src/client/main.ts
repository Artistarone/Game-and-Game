// Ties the world, its picture, its sound and the player's hands together.

import * as THREE from 'three'
import { summonMount } from '../sim/animals.ts'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import { NODES, PIECES, SKILLS, SPECIES, item, nameOf, titleOf, QUALITY, type NodeKind } from '../sim/data.ts'
import { LAKE, SPAWN } from '../sim/terrain.ts'
import { World, josa, type Ev, type Look, type Player } from '../sim/world.ts'
import { BeastView } from './beasts.ts'
import { Decor, uFeet } from './decor.ts'
import { Fx, SHAPE } from './fx.ts'
import { C } from './geo.ts'
import { Ground, Water } from './ground.ts'
import { Ghost, HouseView } from './houses.ts'
import { Icons } from './icons.ts'
import { NodeView } from './nodes.ts'
import { PersonView } from './person.ts'
import { buildHit, groundHit, structHit, targetHit, type Found } from './pick.ts'
import { Pins } from './pins.ts'
import { Sound } from './sound.ts'
import { Stage, type Quality } from './stage.ts'
import { claim, dropSave, holds, leaveNext, movedOn, readSave, readSettings, takeNext, writeSave, writeSettings, type Next } from './store.ts'
import { markFloors, U } from './style.ts'
import { showTitle } from './title.ts'
import { UI, h, type Host, type Settings } from './ui.ts'

const canvas = document.getElementById('view') as HTMLCanvasElement
const bootBar = document.getElementById('boot-bar')!
const bootText = document.getElementById('boot-text')!
const coarse = matchMedia('(pointer: coarse)').matches

const breathe = () => new Promise<void>((r) => setTimeout(r, 0))
async function progress(p: number, text?: string) {
  bootBar.style.width = `${Math.round(p * 100)}%`
  bootBar.parentElement!.setAttribute('aria-valuenow', String(Math.round(p * 100)))
  if (text) bootText.textContent = text
  await breathe()
}

const WOODY: Partial<Record<NodeKind, number>> = { oak: 0xbd8656, birch: 0xeed9b4, pine: 0xd09056, palm: 0xd6a46c }
const LEAFY: Partial<Record<NodeKind, number>> = { oak: 0x8c9240, birch: 0xc6a83e, pine: 0x5f6e44, palm: 0xb8a448, bush: 0x8f9a40, fiber: 0xc4b45c }
const STONY: Partial<Record<NodeKind, number>> = { obsidianRock: 0x4e3d6c, copperRock: 0xd9814a, ironRock: 0x8f8bae, crystalRock: 0x7fe0ff }
const SAND = C(0xf0b88a)
const EARTH = C(0xb98d68)

class Game {
  readonly w: World
  readonly stage: Stage
  readonly settings: Settings
  readonly sound = new Sound()
  private ground!: Ground
  private water!: Water
  private decor!: Decor
  private nodes!: NodeView
  private houses!: HouseView
  private beasts!: BeastView
  private fx!: Fx
  private readonly ghost = new Ghost()
  private readonly pins = new Pins(document.getElementById('over')!)
  private readonly tip = h('div', { id: 'tip', hidden: true })
  private icons!: Icons
  private ui: UI | null = null
  private me: Player | null = null
  private man: PersonView | null = null
  private look: Look = { skin: 1, hair: 0, hairColor: 1, build: 0 }
  private playing = false
  private last = 0
  private clock = 0
  private saveDue = 10
  private readonly ray = new THREE.Raycaster()
  private readonly keys = new Set<string>()
  private readonly mouse = { x: -1, y: -1, down: false, since: 0, moved: false, button: 0, over: false }
  private readonly touches = new Map<number, { x: number; y: number }>()
  private pinch: { d: number; a: number; dist: number; yaw: number } | null = null
  private spin: { x: number; yaw: number } | null = null
  private hit: THREE.Vector3 | null = null
  private found: Found | null = null
  private dragged = ''
  private lastHurt = -9
  private readonly hurtOf = new Map<string, number>()
  private steps = 0
  private zoomIn = 0
  private titleYaw = 0
  private readonly titleHour = 14.8
  private slow = { t: 0, n: 0, wait: 4 }
  private saveOk = true
  private lastSkillLog = 0
  /** On the way to a new page: nothing more is kept from here. */
  private leaving = false
  /** The island went on in another window. */
  private taken = false
  private readonly from: Next

  constructor(w: World, settings: Settings, from: Next) {
    this.w = w
    this.settings = settings
    this.from = from
    this.look = from.look ?? this.look
    this.stage = new Stage(canvas, settings.quality)
    this.me = w.players[0] ?? null
  }

  async build() {
    const s = this.settings.quality
    const st = this.stage
    await progress(0.16, '땅을 칠하고 있습니다')
    this.ground = new Ground(st.gl, this.w.terrain, this.w.nodes.values(), Math.min(st.gl.capabilities.maxTextureSize, coarse || s === 'low' ? 2048 : 4096))
    await progress(0.42, '바다를 채우고 있습니다')
    this.water = new Water(this.ground)
    this.decor = new Decor(this.w.terrain, this.ground, s === 'low' ? 0.45 : coarse ? 0.6 : 1)
    await progress(0.6, '나무를 심고 있습니다')
    this.nodes = new NodeView(this.w)
    for (const p of this.nodes.build()) await progress(0.6 + p * 0.2)
    this.houses = new HouseView(this.w)
    markFloors(this.w.floors.keys())
    this.beasts = new BeastView(this.w)
    await progress(0.82, '짐승을 깨우고 있습니다')
    for (const p of this.beasts.build()) await progress(0.82 + p * 0.1)
    this.fx = new Fx(this.w)
    this.icons = new Icons()
    st.scene.add(this.ground.mesh, this.water.mesh, this.decor.group, this.nodes.group, this.houses.group, this.beasts.group, this.fx.group, this.ghost.group)
    document.getElementById('app')!.append(this.tip)
    await progress(0.93, '아침이 옵니다')
    this.makeMan(this.me?.look ?? this.look)
    st.yaw = st.yawTo = -1.95
    this.listen()
    if (!this.me && this.w.hour < 7) this.w.days = 7.4 / 24
    // Everything is made ready now, so that nothing stutters when it is first seen.
    if (st.gl.extensions.has('KHR_parallel_shader_compile')) await Promise.race([st.gl.compileAsync(st.scene, st.camera), new Promise((r) => setTimeout(r, 15000))])
    else st.gl.compile(st.scene, st.camera)
    await progress(0.98)
    this.frame(performance.now(), true)
    await progress(1)
    document.getElementById('boot')!.classList.add('off')
    setTimeout(() => document.getElementById('boot')?.remove(), 1000)
    const f = this.from
    if (f.anew) this.begin(this.w.addPlayer('me', f.name ?? '', { ...this.look }), true)
    else if (f.on && this.me) this.goOn(this.me)
    else this.title()
    requestAnimationFrame((t) => this.loop(t))
  }

  /** Back in the game without the title, seen from where it was seen before. */
  private goOn(p: Player) {
    const { yaw, dist } = this.from
    const newer = yaw !== undefined && dist !== undefined
    this.begin(p, false, newer ? ['새로워진 섬', '하던 곳에서 이어집니다'] : undefined)
    if (!newer) return
    this.stage.yawTo = yaw
    this.stage.distTo = dist
    this.zoomIn = 0
    this.snap = true
  }

  /** What a newer version of this page needs to go on from here. */
  hand(): Next {
    this.save()
    const name = document.querySelector<HTMLInputElement>('#title input')?.value
    return { on: this.playing && !this.taken, look: this.look, name, yaw: this.stage.yawTo, dist: this.stage.distTo, island: this.playing && !this.saveOk ? this.w.save() : undefined }
  }

  private leave(n: Next) {
    this.leaving = true
    leaveNext(n)
    location.reload()
  }

  private makeMan(look: Look) {
    if (this.man) {
      this.stage.scene.remove(this.man.group)
      this.man.dispose()
    }
    this.man = new PersonView({ ...look })
    this.stage.scene.add(this.man.group)
  }

  // --------------------------------------------------------------------- title

  private title() {
    const p = this.me
    this.stage.pitch = 0.1
    this.stage.distTo = 7.4
    showTitle({
      saved: p ? { name: p.name, title: titleOf(p.skills), day: this.w.day + 1 } : null,
      look: this.look,
      name: this.from.name,
      onLook: (l) => {
        this.look = l
        this.fresh = true
        this.makeMan(l)
      },
      onStart: (name) => {
        this.sound.start()
        if (this.me) {
          // A new person on a new island.
          dropSave()
          return this.leave({ anew: true, name, look: this.look })
        }
        this.begin(this.w.addPlayer('me', name, { ...this.look }), true)
      },
      onContinue: () => {
        this.sound.start()
        if (movedOn()) return this.leave({ on: true })
        this.begin(this.me!, false)
      },
    })
  }
  private fresh = false

  begin(p: Player, fresh: boolean, news: [string, string] = [`${this.w.day + 1}일째`, '섬으로 돌아왔습니다']) {
    this.me = p
    if (this.fresh || fresh) this.makeMan(p.look)
    this.playing = true
    this.stage.pitch = null
    this.stage.distTo = coarse ? 20 : 21
    this.stage.yawTo = 0
    this.stage.yaw = Math.atan2(Math.sin(this.stage.yaw), Math.cos(this.stage.yaw))
    this.zoomIn = 1
    const host: Host = {
      w: this.w, me: p, icons: this.icons, sound: this.sound, settings: this.settings,
      applySettings: () => this.applySettings(),
      restart: () => {
        dropSave()
        this.leave({})
      },
      goto: (x, z) => this.jump(x, z),
      callMount: () => this.me && summonMount(this.w, this.me),
      yaw: () => this.stage.yaw,
      onBuildChange: () => {
        this.ghost.hide()
        this.houses.hover = -1
        this.houses.dirty = true
        U.uGlowColor.value.setRGB(1, 0.93, 0.7)
      },
    }
    this.ui = new UI(host)
    this.ui.onRoll = () => this.roll()
    this.ui.onSay = (t) => {
      this.words = { text: t, until: this.clock + 5 }
    }
    this.ui.show(true)
    if (coarse) document.getElementById('app')!.classList.add('touch')
    if (fresh) {
      p.act = { k: 'wake', t: 0, len: 3.6 }
      this.w.events = []
      this.sound.wake()
      setTimeout(() => this.ui?.news('낯선 해변', '파도 소리에 눈을 떴습니다'), 2600)
    } else this.ui.news(...news)
    this.applySettings()
    this.nodes.dirty = true
    claim()
    this.save()
  }
  private words: { text: string; until: number } | null = null

  private jump(x: number, z: number) {
    const p = this.me!
    // The closest place that can be walked to from the beach.
    const [bx, bz] = this.w.route('person', SPAWN.x, SPAWN.z, x, z, 0.4).at(-1) ?? [SPAWN.x, SPAWN.z]
    p.x = bx
    p.z = bz
    p.y = this.w.groundY(bx, bz)
    this.w.halt(p)
    this.snap = true
  }
  private snap = false
  /** How far the view is lifted for someone in the saddle. */
  private high = 0

  private applySettings() {
    this.sound.setVolume(this.settings.volume)
    this.sound.setMusic(this.settings.music)
    if (this.quality !== this.settings.quality) {
      this.quality = this.settings.quality
      this.stage.setQuality(this.quality)
    }
    writeSettings(this.settings)
  }
  private quality: Quality = 'mid'

  private save() {
    if (!this.playing || this.leaving || this.gone()) return
    const ok = writeSave(this.w)
    if (!ok && this.saveOk) this.ui?.hint('이 브라우저에는 저장할 수 없습니다. 창을 닫으면 섬이 사라집니다.', 6)
    this.saveOk = ok
  }

  /** Stops here if this island is being played in another window. */
  private gone(): boolean {
    if (this.taken || !this.playing || holds()) return this.taken
    this.taken = true
    this.sound.suspend(true)
    document.getElementById('app')!.append(h('div', { id: 'taken' },
      h('b', null, '다른 창에서 이 섬을 이어 가고 있습니다'),
      h('button', { class: 'go', onclick: () => this.leave({ on: true }) }, '이 창에서 이어 가기')))
    return true
  }

  // --------------------------------------------------------------------- hands

  private listen() {
    const el = canvas
    addEventListener('resize', () => {
      this.stage.resize()
      this.ui?.refresh()
    })
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    // The painted ground lives on the graphics card. If the card drops it, start again from the save.
    el.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.save()
    })
    el.addEventListener('webglcontextrestored', () => location.reload())
    el.addEventListener('pointerdown', (e) => this.down(e))
    el.addEventListener('pointermove', (e) => this.move(e))
    for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, (e) => this.up(e))
    el.addEventListener('pointerleave', () => {
      this.mouse.over = false
    })
    el.addEventListener('wheel', (e) => {
      e.preventDefault()
      if (!this.playing) return
      this.stage.distTo = clamp(this.stage.distTo * Math.exp(clamp(e.deltaY, -120, 120) * 0.0013), 10, 36)
    }, { passive: false })
    addEventListener('keydown', (e) => this.key(e))
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => {
      this.keys.clear()
      this.mouse.down = false
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save()
      this.last = 0
      this.sound.suspend(document.hidden || this.gone())
    })
    addEventListener('storage', () => this.gone())
    addEventListener('pagehide', () => this.save())
  }

  private down(e: PointerEvent) {
    if (!this.playing) return
    this.sound.start()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // The pointer is already gone.
    }
    if (e.pointerType === 'touch' && this.touches.size === 2) {
      const [a, b] = [...this.touches.values()]
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), dist: this.stage.distTo, yaw: this.stage.yawTo }
      this.mouse.down = false
      if (this.me) this.w.steer(this.me, 0, 0)
      return
    }
    if (e.button === 1) {
      e.preventDefault()
      this.spin = { x: e.clientX, yaw: this.stage.yawTo }
      return
    }
    Object.assign(this.mouse, { x: e.clientX, y: e.clientY, down: true, since: this.clock, moved: false, button: e.button, over: true })
    this.aim()
    this.press()
  }
  private move(e: PointerEvent) {
    const t = this.touches.get(e.pointerId)
    if (t) Object.assign(t, { x: e.clientX, y: e.clientY })
    if (this.pinch && this.touches.size === 2) {
      const [a, b] = [...this.touches.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const g = Math.atan2(b.y - a.y, b.x - a.x)
      this.stage.distTo = clamp((this.pinch.dist * this.pinch.d) / Math.max(30, d), 10, 36)
      let turn = g - this.pinch.a
      if (turn > Math.PI) turn -= Math.PI * 2
      if (turn < -Math.PI) turn += Math.PI * 2
      this.stage.yawTo = this.pinch.yaw + turn
      return
    }
    if (this.spin) {
      this.stage.yawTo = this.spin.yaw - (e.clientX - this.spin.x) * 0.008
      return
    }
    this.mouse.x = e.clientX
    this.mouse.y = e.clientY
    this.mouse.over = true
    this.mouse.moved = true
  }
  private up(e: PointerEvent) {
    this.touches.delete(e.pointerId)
    if (this.touches.size < 2) this.pinch = null
    if (e.button === 1) this.spin = null
    if (this.mouse.down) {
      this.mouse.down = false
      this.dragged = ''
      if (this.me && this.steering) {
        this.w.steer(this.me, 0, 0)
        this.steering = false
      }
    }
    if (e.pointerType === 'touch') this.mouse.over = false
  }
  private steering = false

  private aim() {
    const r = canvas.getBoundingClientRect()
    const p = new THREE.Vector2(((this.mouse.x - r.left) / r.width) * 2 - 1, 1 - ((this.mouse.y - r.top) / r.height) * 2)
    this.ray.setFromCamera(p, this.stage.camera)
    this.hit = groundHit(this.w, this.ray.ray)
    this.found = this.hit && this.me && !this.ui?.build.on ? targetHit(this.w, this.ray.ray, this.hit) : null
  }
  private press() {
    const { w, me, ui } = this
    if (!me || !ui) return
    if (me.dead > 0) return
    if (ui.build.on) {
      if (this.mouse.button === 2) {
        if (!ui.build.remove && PIECES[ui.build.piece!].layer === 'prop') ui.turnPiece()
        return
      }
      this.placeNow(true)
      return
    }
    if (this.found) {
      w.use(me, this.found.target)
      const a = this.found.target.t === 'animal' ? w.animals.find((q) => q.id === this.found!.target.id) : null
      this.fx.click(this.found.x, this.found.z, a && a.owner !== me.id && !w.treat(me, a) ? 0xff7a5c : 0xfff2b8)
    } else if (this.hit) {
      w.goTo(me, this.hit.x, this.hit.z)
      this.fx.click(this.hit.x, this.hit.z, 0xf4fffb)
    }
  }
  private placeNow(first: boolean) {
    const { w, me, ui } = this
    const b = ui!.build
    if (b.remove) {
      if (!first) return
      const s = structHit(w, this.ray.ray, me!, this.houses.inside)
      if (!s) return
      const why = w.dismantle(me!, s.id)
      if (why) this.refuse(why)
      return
    }
    const at = buildHit(w, this.ray.ray, b.piece!, this.hit, me!)
    if (!at) return
    const c = w.canPlace(b.piece!, at.x, at.z, b.r)
    const key = `${c.tx},${c.tz},${c.r}`
    if (!first && (key === this.dragged || !c.ok || PIECES[b.piece!].layer === 'prop')) return
    this.dragged = key
    const why = w.place(me!, b.piece!, at.x, at.z, b.r, b.mat)
    if (why) {
      if (first) this.refuse(why)
    } else {
      me!.dir = Math.atan2(c.x - me!.x, c.z - me!.z)
      ui!.ranOut()
    }
  }
  private refuse(why: string) {
    this.ui!.hint(why)
    this.sound.no()
  }
  private roll() {
    const { me, w } = this
    if (!me) return
    let [x, z] = this.stick()
    if (!x && !z && me.speed < 1 && this.hit && !coarse) [x, z] = [this.hit.x - me.x, this.hit.z - me.z]
    w.roll(me, x, z)
  }
  /** Direction held on the keyboard, turned with the camera. */
  private stick(): [number, number] {
    const k = this.keys
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)
    const y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0)
    const a = this.stage.yaw
    return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)]
  }
  /** Reaches for the closest useful thing. */
  private nearest() {
    const { w, me } = this
    if (!me) return
    let best: Found['target'] | null = null
    let bd = 5.5
    const see = (target: Found['target'], x: number, z: number, ease = 0) => {
      const d = Math.hypot(x - me.x, z - me.z) - ease
      const front = Math.cos(Math.atan2(x - me.x, z - me.z) - me.dir)
      if (d - front * 0.7 < bd) {
        bd = d - front * 0.7
        best = target
      }
    }
    // What threatens comes first, then one's own mount, then one that would take a treat.
    for (const a of w.animals) see({ t: 'animal', id: a.id }, a.x, a.z, a.owner === me.id ? 1.6 : a.sp === 'wolf' || a.angry > 0 ? 2 : w.treat(me, a) ? 1 : 0)
    for (const p of w.piles.values()) see({ t: 'pile', id: p.id }, p.x, p.z, 1)
    for (const s of w.propsNear(me.x, me.z, 4)) if (['chest', 'bed', 'campfire', 'bench', 'furnace'].includes(s.piece)) see({ t: 'struct', id: s.id }, s.x, s.z, 0.4)
    for (const n of w.nodesNear(me.x, me.z, 5.5)) if (!n.gone) see({ t: 'node', id: n.id }, n.x, n.z, NODES[n.kind].solid)
    if (best) w.use(me, best)
  }

  private key(e: KeyboardEvent) {
    const ui = this.ui
    if (!this.playing || this.taken || !ui || !this.me) return
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const code = e.code
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code) && !(e.target instanceof HTMLButtonElement && code === 'Tab')) e.preventDefault()
    if (e.repeat) return
    this.keys.add(code)
    this.sound.start()
    const n = /^Digit([1-8])$/.exec(code)
    if (n && !ui.build.on) return ui.quick('bag', Number(n[1]) - 1)
    switch (code) {
      case 'Space': return this.roll()
      case 'KeyQ': this.stage.yawTo -= Math.PI / 4; return
      case 'KeyE': this.stage.yawTo += Math.PI / 4; return
      case 'KeyF': return this.nearest()
      case 'KeyI': case 'Tab': return ui.toggle('bag')
      case 'KeyC': return ui.toggle('craft')
      case 'KeyB': return ui.setBuild(!ui.build.on)
      case 'KeyK': case 'KeyN': return ui.toggle('me')
      case 'KeyM': return ui.toggleMap()
      case 'KeyR': if (ui.build.on) ui.turnPiece(); return
      case 'KeyX': if (ui.build.on) ui.toggleRemove(); return
      case 'Enter': if (!(e.target instanceof HTMLButtonElement)) ui.talk(); return
      case 'Escape': if (!ui.close()) ui.openWin('set'); return
    }
  }

  private control() {
    const { w, me, ui } = this
    if (!me || !ui) return
    const [x, z] = this.stick()
    if (x || z) {
      w.steer(me, x, z)
      this.keyed = true
    } else if (this.keyed) {
      w.steer(me, 0, 0)
      this.keyed = false
    }
    if (this.keys.has('KeyF') && me.act.k === 'idle' && !me.goal && !this.keyed) this.nearest()
    if (this.mouse.over) this.aim()
    else if (!this.mouse.down) {
      this.hit = null
      this.found = null
    }
    const held = this.mouse.down && this.clock - this.mouse.since > 0.2
    if (ui.build.on) {
      if (this.mouse.down && this.mouse.moved && this.mouse.button === 0) this.placeNow(false)
      const b = ui.build
      if (b.remove) {
        this.ghost.hide()
        const s = this.mouse.over ? structHit(w, this.ray.ray, me, this.houses.inside) : null
        U.uGlowColor.value.setRGB(1, 0.35, 0.22)
        if ((s?.id ?? -1) !== this.houses.hover) {
          this.houses.hover = s?.id ?? -1
          this.houses.dirty = true
        }
      } else {
        const at = this.mouse.over || coarse ? buildHit(w, this.ray.ray, b.piece!, this.hit, me) : null
        if (at) {
          const c = w.canPlace(b.piece!, at.x, at.z, b.r)
          const enough = w.bill(b.piece!, b.mat).every((q) => w.count(me, q.id) >= q.n)
          this.ghost.show(w, b.piece!, b.mat, { ...c, ok: c.ok && enough }, this.clock)
        } else this.ghost.hide()
      }
    } else if (held && this.hit && (!this.found || this.steering) && (!me.goal || this.steering)) {
      // Held down: run towards the pointer.
      const dx = this.hit.x - me.x
      const dz = this.hit.z - me.z
      const d = Math.hypot(dx, dz)
      this.steering = true
      if (d > 0.5) w.steer(me, dx / d, dz / d)
      else w.steer(me, 0, 0)
    }
  }
  private keyed = false

  /** Glow and name of what the pointer is on. */
  private point() {
    const f = this.playing && this.me && this.me.dead <= 0 && !this.asleep && this.mouse.over && !this.mouse.down ? this.found : null
    const id = f?.target.t === 'node' ? f.target.id : -1
    if (id !== this.nodes.hover) {
      this.nodes.hover = id
      this.nodes.dirty = true
    }
    if (!this.ui?.build.on) {
      const s = f?.target.t === 'struct' ? f.target.id : -1
      if (s !== this.houses.hover) {
        this.houses.hover = s
        this.houses.dirty = true
      }
    }
    this.beasts.hover = f?.target.t === 'animal' ? f.target.id : -1
    this.beasts.hoverKeeper = f?.target.t === 'keeper'
    this.fx.hoverPile = f?.target.t === 'pile' ? f.target.id : -1
    const t = f && !coarse ? this.label(f) : null
    this.tip.hidden = !t
    canvas.style.cursor = f ? 'pointer' : 'default'
    if (t) {
      this.tip.replaceChildren(h('b', null, t[0]), t[1] ? h('span', null, t[1]) : '')
      const w = this.tip.offsetWidth
      const x = Math.min(innerWidth - w - 8, this.mouse.x + 16)
      this.tip.style.transform = `translate(${x}px, ${Math.max(6, this.mouse.y - 34)}px)`
    }
  }
  private label(f: Found): [string, string] | null {
    const { w, me } = this
    if (f.target.t === 'node') {
      const n = w.nodes.get(f.target.id)
      if (!n) return null
      const d = NODES[n.kind]
      return [d.name, d.tool ? SKILLS[d.skill].name : n.kind === 'bottle' ? '읽기' : n.kind === 'crate' ? '열기' : '줍기']
    }
    if (f.target.t === 'animal') {
      const a = w.animals.find((q) => q.id === f.target.id)
      if (!a) return null
      const does = a.owner === me!.id ? '타기' : w.treat(me!, a) ? `${item(w.treat(me!, a)!).name} 주기` : '사냥'
      return [a.age < 0.7 ? `어린 ${SPECIES[a.sp].name}` : SPECIES[a.sp].name, does]
    }
    if (f.target.t === 'pile') {
      const p = w.piles.get(f.target.id)
      return p ? [p.kind === 'grave' ? (p.owner === me!.id ? '두고 온 가방' : '누군가의 가방') : '내려놓은 물건', '줍기'] : null
    }
    if (f.target.t === 'keeper') return ['섬지기', '']
    const s = w.structs.get(f.target.id)
    return s ? [PIECES[s.piece].name, { chest: '열기', bed: '눕기', campfire: '굽기', bench: '만들기', furnace: '녹이기' }[s.piece as string] ?? ''] : null
  }

  // --------------------------------------------------------------- what happened

  private happen(e: Ev) {
    const { w, fx, sound, me, ui, nodes, houses } = this
    if (!me || !ui) return
    const mine = 'by' in e && e.by === me.id
    switch (e.t) {
      case 'hitNode': {
        nodes.knock(e.id)
        const y = w.groundY(e.x, e.z)
        const dir = Math.atan2(me.x - e.x, me.z - e.z)
        const wood = WOODY[e.kind]
        const ex = e.x + Math.sin(dir) * 0.4
        const ez = e.z + Math.cos(dir) * 0.4
        if (wood !== undefined) {
          if (me.act.k === 'work' && me.act.tool === 'hand') sound.rustle(e.x, e.z)
          else {
            sound.chop(e.x, e.z)
            fx.chips(ex, y + 0.85, ez, 7, C(wood), dir)
          }
          fx.leaves(e.x, y + 3, e.z, 3, C(LEAFY[e.kind]!), 1.1)
        } else if (NODES[e.kind].tool === 'pick') {
          sound.mine(e.x, e.z)
          fx.chips(ex, y + 0.6, ez, 7, C(STONY[e.kind] ?? 0xa59d9f), dir)
          fx.impact(ex, y + 0.65, ez, 0xfff0c8)
        } else {
          sound.rustle(e.x, e.z)
          if (LEAFY[e.kind]) fx.leaves(e.x, y + 0.5, e.z, 6, C(LEAFY[e.kind]!), 0.35)
        }
        if (mine && NODES[e.kind].tool && me.act.k === 'work' && me.act.tool !== 'hand') this.stage.shake = Math.max(this.stage.shake, 0.22)
        break
      }
      case 'nodeGone': {
        nodes.fell(e.id, e.dir)
        const y = w.groundY(e.x, e.z)
        if (WOODY[e.kind] !== undefined) {
          sound.timber(e.x, e.z)
          const tx = e.x + Math.sin(e.dir) * 2.6
          const tz = e.z + Math.cos(e.dir) * 2.6
          setTimeout(() => {
            fx.leaves(tx, w.groundY(tx, tz) + 0.8, tz, 22, C(LEAFY[e.kind]!), 1.5)
            fx.dust(tx, tz, 10, EARTH, 0.9, 2.2)
            this.stage.shake = Math.max(this.stage.shake, 0.4)
          }, 1020)
        } else if (NODES[e.kind].tool === 'pick') {
          sound.crumble(e.x, e.z)
          fx.dust(e.x, e.z, 9, C(0xc9bcc2), 0.8, 1.6)
          fx.chips(e.x, y + 0.5, e.z, 12, C(STONY[e.kind] ?? 0x9b9296), 0, 3)
        } else if (e.kind === 'crate') {
          sound.crumble(e.x, e.z)
          fx.chips(e.x, y + 0.4, e.z, 12, C(0xb98a58))
        }
        break
      }
      case 'nodeBack': nodes.sprout(e.id); break
      case 'gain':
        if (!mine) break
        sound.pop()
        ui.log(e.make ? nameOf({ id: e.id, make: e.make }) : item(e.id).name, { icon: this.icons.kind(e.id), key: e.id, n: e.n })
        break
      case 'skill': {
        if (!mine) break
        // One line per skill at a time, as numbers creep up.
        ui.log(`${SKILLS[e.skill].name} ${e.to.toFixed(1)}`, { skill: true, key: `skill:${e.skill}` })
        if (Math.floor(e.to) > Math.floor(e.to - e.up) && this.clock - this.lastSkillLog > 1) {
          this.lastSkillLog = this.clock
          sound.skill()
        }
        break
      }
      case 'title':
        if (!mine) break
        ui.news(e.title, '이제 그렇게 불릴 만합니다')
        sound.rankUp()
        fx.sparkle(me.x, me.y + 1.2, me.z, 18, C(0xffe9a0), 0.7)
        break
      case 'say':
        if (mine) this.refuse(e.text)
        break
      case 'made': {
        if (!mine) break
        const q = e.stack.make?.q ?? 1
        const name = nameOf(e.stack)
        ui.log(name, { icon: this.icons.item(e.stack) })
        if (q >= 2) ui.news(name, q === 3 ? '손끝에서 걸작이 나왔습니다' : `${QUALITY[q]} 솜씨입니다`, this.icons.item(e.stack))
        sound.made(q)
        fx.sparkle(me.x + Math.sin(me.dir) * 0.5, me.y + 0.9, me.z + Math.cos(me.dir) * 0.5, q >= 2 ? 16 : 6, C(q === 3 ? 0xffd257 : 0xfff6da), 0.35)
        break
      }
      case 'built':
        houses.built(e.id)
        if (PIECES[e.piece].layer === 'floor') markFloors(w.floors.keys())
        this.nodes.dirty = true
        sound.place(w.structs.get(e.id)?.mat === 'stone' || e.piece === 'furnace' || e.piece === 'campfire')
        fx.dust(e.x, e.z, 6, EARTH, 0.55, 1.4)
        break
      case 'removed':
        houses.changed()
        if (PIECES[e.piece].layer === 'floor') markFloors(w.floors.keys())
        sound.undo()
        fx.dust(e.x, e.z, 6, EARTH, 0.6, 1.2)
        break
      case 'hurt': {
        const y = w.groundY(e.x, e.z)
        if (e.who === 'player') {
          this.lastHurt = this.clock
          this.pins.float('dmg me', `-${e.n}`, e.x, y + 2, e.z)
          this.stage.shake = Math.max(this.stage.shake, 0.6)
          sound.hit(e.x, e.z, true)
          ui.hurt(e.n / 40)
          fx.impact(e.x, y + 1.1, e.z, 0xff9a80)
        } else {
          this.pins.float('dmg', String(e.n), e.x, y + 1.3, e.z)
          sound.hit(e.x, e.z, false)
          fx.impact(e.x, y + 0.6, e.z, 0xfff1cc)
          this.stage.shake = Math.max(this.stage.shake, 0.25)
          this.hurtOf.set(String(e.id), this.clock)
        }
        break
      }
      case 'animalGone':
        this.beasts.drop(e.id)
        fx.dust(e.x, e.z, 5, EARTH, 0.6)
        break
      case 'cry': sound.cry(e.sp, e.mood, e.x, e.z); break
      case 'warn': fx.warn(e.x, e.z, e.dir, e.len, e.width, e.time); break
      case 'stomp': {
        const d = Math.hypot(e.x - me.x, e.z - me.z)
        sound.stomp(e.x, e.z)
        fx.dust(e.x, e.z, 5, EARTH, 0.9, 1.6)
        this.stage.shake = Math.max(this.stage.shake, 0.32 * clamp(1 - d / 14))
        break
      }
      case 'bloom': {
        nodes.sprout(e.id)
        const n = w.nodes.get(e.id)
        if (n) fx.sparkle(n.x, w.groundY(n.x, n.z) + 0.4, n.z, 7, C(0xd6ffa8), 0.4)
        break
      }
      case 'died':
        if (!mine) break
        ui.close()
        ui.setBuild(false)
        sound.death()
        setTimeout(() => ui.veil(true, '쓰러졌습니다', e.lost ? '가방은 쓰러진 자리에 푸른 빛으로 남습니다. 옷과 기술은 그대로입니다.' : '잃은 것은 없습니다.'), 1100)
        this.asleep = true
        break
      case 'woke':
        break
      case 'read':
        if (!mine) break
        sound.read()
        ui.letter(e.title, e.text)
        break
      case 'open': {
        if (!mine) break
        const s = w.structs.get(e.id)
        if (!s) break
        if (s.piece === 'chest') ui.openBox(s)
        else ui.openCraft(s.piece === 'campfire' ? '요리' : s.piece === 'furnace' ? '제련' : '옷')
        break
      }
      case 'tide':
        ui.log(e.phase === 'in' ? '바닷물이 차오릅니다' : '물이 빠졌습니다. 해변에 무언가 남았습니다', { skill: true })
        break
      case 'dawn':
        nodes.dirty = true
        ui.news(`${e.day + 1}일째 새벽`, '바다가 다녀간 해변에 새것이 밀려옵니다')
        sound.dawn()
        break
      case 'ate':
        if (!mine) break
        sound.eat()
        this.pins.float('heal', `${item(e.id).name}`, me.x, me.y + 2, me.z, 1, 0.7)
        break
      case 'dyed':
        if (!mine) break
        sound.made(1)
        for (let i = 0; i < 14; i++) fx.add({ x: me.x, y: me.y + 1.1, z: me.z, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 2.4, life: 0.8, size: 0.3, grow: 1.6, color: C(e.color), a: 0.7, shape: SHAPE.puff, drag: 2 })
        break
      case 'roll':
        sound.roll(me.x, me.z)
        this.kick(me.x, me.z, 7)
        break
      case 'swing': sound.swing(me.x, me.z); break
      case 'fed': {
        const y = w.groundY(e.x, e.z) + SPECIES[e.sp].tall * 0.8
        sound.rustle(e.x, e.z)
        fx.sparkle(e.x, y, e.z, e.won ? 22 : 6, C(e.won ? 0xffd98a : 0xffb3a0), e.won ? 0.9 : 0.5)
        if (!mine || !e.won) break
        sound.cry(e.sp, 'call', e.x, e.z)
        ui.news(`${SPECIES[e.sp].name}${josa(SPECIES[e.sp].name, '이', '가')} 곁을 내줍니다`, '이제 등에 탈 수 있습니다')
        break
      }
      case 'ride':
        sound.roll(e.x, e.z)
        if (e.on) this.fx.dust(e.x, e.z, 4, EARTH, 0.5, 1.2)
        break
    }
  }
  private asleep = false

  private surface(x: number, z: number): 'sand' | 'grass' | 'wood' | 'stone' | 'water' | 'dirt' {
    const w = this.w
    const f = w.floorAt(x, z)
    if (f) return f.mat === 'stone' ? 'stone' : 'wood'
    if (w.wet(x, z) > 0.06) return 'water'
    const b = w.terrain.biome(x, z)
    if (b === 'beach') return 'sand'
    if (b === 'rock' || b === 'ruins') return 'stone'
    return w.terrain.trailAt(x, z) < 1.6 ? 'dirt' : 'grass'
  }
  /** Dust, sand or water thrown up by feet. */
  private kick(x: number, z: number, n: number) {
    const s = this.surface(x, z)
    if (s === 'water') this.fx.splash(x, this.w.tide(), z, n, 0.8)
    else if (s === 'sand') this.fx.dust(x, z, n, SAND, 0.42, 0.9)
    else if (s === 'dirt') this.fx.dust(x, z, n, EARTH, 0.42, 0.9)
    else if (s === 'grass' && n > 3) this.fx.leaves(x, this.w.groundY(x, z) + 0.2, z, n, C(0xaaa850), 0.3)
  }

  // ---------------------------------------------------------------------- a frame

  private loop(t: number) {
    requestAnimationFrame((q) => this.loop(q))
    if (document.hidden || this.taken) return
    this.frame(t, false)
  }
  private frame(t: number, first: boolean) {
    const dt = this.last ? clamp((t - this.last) / 1000, 0, 0.12) : 0.016
    this.last = t
    this.step(dt, first)
    if (this.playing && this.settings.auto && !first) this.tune(dt)
  }
  /** Drops to a lighter picture when the machine cannot keep up. */
  private tune(dt: number) {
    const s = this.slow
    if (s.wait > 0) {
      s.wait -= dt
      return
    }
    s.t += dt
    s.n++
    if (s.t < 3) return
    const fps = s.n / s.t
    s.t = 0
    s.n = 0
    if (fps < 34 && this.settings.quality !== 'low') {
      this.settings.quality = this.settings.quality === 'high' ? 'mid' : 'low'
      this.applySettings()
      s.wait = 3
    }
  }

  step(dt: number, snap: boolean) {
    const { w, stage: st, man } = this
    const me = this.me
    this.clock += dt
    U.uTime.value = this.clock
    if (this.playing && me) {
      this.control()
      for (let left = dt; left > 1e-4; left -= 0.034) w.tick(Math.min(left, 0.034))
      for (const e of w.events.splice(0)) this.happen(e)
    }

    // The person.
    const p = this.playing ? me : null
    const here = p ?? { x: SPAWN.x, z: SPAWN.z, y: w.groundY(SPAWN.x, SPAWN.z), dir: 0, speed: 0, act: { k: 'idle' as const }, gear: { hand: null, body: null, head: null, back: null, pack: null }, dead: 0 }
    const old = !this.playing && me && !this.fresh ? me : null
    const spot = old ? { ...here, x: me!.x, z: me!.z, y: w.groundY(me!.x, me!.z), gear: me!.gear } : here
    if (man) {
      const ride = p?.ride ?? null
      const seat = ride ? this.beasts.carry(snap ? 0.5 : dt, ride, w.groundY(p!.x, p!.z)) : null
      man.update(snap ? 0.5 : dt, { seat, x: spot.x, y: spot.y, z: spot.z, dir: this.playing ? spot.dir : st.yaw + 0.25, speed: spot.speed, act: spot.act, gear: spot.gear, dead: spot.dead, wet: w.wet(spot.x, spot.z), hurt: Math.max(0, 1 - (this.clock - this.lastHurt) * 4) })
      const beat = ride ? this.beasts.at(ride.id)!.steps + 0.5 : man.steps
      if (beat !== this.steps) {
        this.steps = beat
        const s = this.surface(spot.x, spot.z)
        this.sound.step(s, spot.x, spot.z)
        if (spot.speed > 3.5 || s === 'water') this.kick(spot.x, spot.z, 2)
        if (s === 'sand') this.fx.footprint(spot.x, spot.z, spot.dir, beat % 2 < 1)
      }
    }

    // Asleep or gone: the picture darkens and opens again elsewhere.
    if (p) {
      if (p.act.k === 'sleep' && !this.asleep) {
        this.asleep = true
        this.ui!.veil(true, '', '', true)
      }
      if (this.asleep && p.dead <= 0 && p.act.k !== 'sleep') {
        this.asleep = false
        this.ui!.veil(false)
        this.sound.wake()
        this.snap = true
      }
    }

    // Camera.
    const focus = new THREE.Vector3(spot.x, spot.y + (this.high = lerp(this.high, p?.ride ? 0.9 : 0, 1 - Math.exp(-dt * 3))), spot.z)
    if (!this.playing) {
      this.titleYaw = -1.95 + Math.sin(this.clock * 0.12) * 0.05
      const wide = st.camera.aspect > 1.05
      st.yawTo = this.titleYaw
      st.distTo = wide ? 7.2 : 8.4
      const a = st.yaw
      const side = wide ? -clamp(st.camera.aspect * 0.78, 0.8, 1.6) : 0
      focus.x += Math.cos(a) * side
      focus.z -= Math.sin(a) * side
      focus.y += wide ? 0.1 : -1.15
    } else if (this.zoomIn > 0) this.zoomIn -= dt
    st.paintHour(this.playing ? w.hour : this.titleHour)
    st.update(this.zoomIn > 0 ? dt * 0.34 : dt, focus, snap || this.snap)
    this.snap = false

    // Everything around.
    const f = st.focus
    const R = st.radius
    this.decor.see(f.x, f.z, R)
    this.nodes.update(dt, f, R)
    this.houses.openChest = this.ui?.openChest ?? -1
    this.houses.update(dt, spot, f, R, st.yaw, st.dark)
    this.beasts.update(dt, f, R + 4, st.dark)
    const level = w.tide()
    this.water.uniforms.uLevel.value = level
    this.water.mesh.position.set(f.x, level, f.z)
    this.water.uniforms.uLight.value.copy(st.waterLight)
    this.decor.fall.uniforms.uLight.value.copy(st.waterLight)
    this.decor.runes.opacity = st.dark * 0.9
    this.decor.level.value = level
    this.fx.light.value.copy(st.waterLight)
    uFeet.value.set(spot.x, spot.z, 0)
    let torch: THREE.Vector3 | null = null
    if (man?.torch) torch = man.tip.getWorldPosition(new THREE.Vector3())
    this.fx.update(dt, f, R, st.dark, this.houses.lights, torch)
    st.hole(new THREE.Vector3(spot.x, spot.y + 1, spot.z), this.playing ? 1.7 : 0.01)

    if (this.playing && me) {
      this.point()
      this.labels(dt)
      this.ui!.update(dt, me.dead)
      this.sound.ambience(dt, {
        x: me.x, z: me.z, yaw: st.yaw, sea: Math.max(0, w.terrain.coastal(me.x, me.z) - 5), high: smoothstep(3, 9, me.y),
        fall: Math.hypot(me.x - LAKE.x, me.z - (LAKE.z - LAKE.rz)), fire: Math.min(99, ...this.houses.lights.filter((l) => l.kind !== 'lamp').map((l) => Math.hypot(l.x - me.x, l.z - me.z))), dark: st.dark, indoors: this.houses.inside,
      })
      this.saveDue -= dt
      if (this.saveDue < 0) {
        this.saveDue = 10
        this.save()
      }
    }
    st.draw()
  }

  /** Names, bars and speech over heads. */
  private labels(dt: number) {
    const { w, pins, stage: st } = this
    const me = this.me!
    pins.begin(st.camera, canvas.clientWidth, canvas.clientHeight)
    const lying = me.act.k === 'sleep' || me.act.k === 'wake' || me.dead > 0
    const top = me.y + (me.ride ? 3.75 : 2.08)
    if (this.settings.names && !lying && st.dist < 32) pins.hold('me', 'tag', me.x, top, me.z, `${me.name}\n${titleOf(me.skills)}`)
    if (this.words && this.clock < this.words.until) pins.hold('talk', 'talk', me.x, top + (this.settings.names ? 0.75 : 0.1), me.z, this.words.text)
    const a = me.act
    if (a.k === 'craft') pins.hold('making', 'life make', me.x, top + (this.settings.names ? 0.72 : 0.05), me.z, '', a.t / a.len)
    if (a.k === 'work' && a.tool !== 'hand') {
      const n = w.nodes.get(a.id)
      if (n && !n.gone) pins.hold('node', 'life node', n.x, w.groundY(n.x, n.z) + (NODES[n.kind].tool === 'pick' ? 1.9 : 2.3), n.z, '', n.hp / NODES[n.kind].hp)
    }
    for (const q of w.animals) {
      const max = SPECIES[q.sp].hp * (0.4 + 0.6 * q.age)
      if (q.hp < max - 0.5 && this.clock - (this.hurtOf.get(String(q.id)) ?? -99) < 8) pins.hold(`a${q.id}`, 'life', q.x, w.groundY(q.x, q.z) + SPECIES[q.sp].tall + 0.45, q.z, '', q.hp / max)
    }
    for (const q of w.piles.values()) if (q.kind === 'grave' && q.owner === me.id && Math.hypot(q.x - me.x, q.z - me.z) < 24) pins.hold(`g${q.id}`, 'tag', q.x, w.groundY(q.x, q.z) + 1.5, q.z, '두고 온 가방')
    pins.end(dt)
  }
}

async function start(from: Next) {
  await progress(0.04)
  const saved = from.anew ? null : from.island ?? readSave()
  let settings: Settings = { volume: 0.8, music: 0.7, quality: coarse ? 'low' : 'mid', auto: true, names: true }
  settings = { ...settings, ...readSettings() }
  let w: World
  try {
    w = saved ? World.load(saved) : new World(7)
  } catch {
    // An island saved by an older version that can no longer be read.
    w = new World(7)
  }
  const g = new Game(w, settings, from)
  hot?.snapshot?.(() => g.hand())
  await g.build()
  Object.assign(window, { game: g, ready: true })
}

/** Where this page is shown, a newer version can take over from the open one without losing the player's place. */
const hot = (window as { claude?: { hot?: { ready?(f: (d?: Next | null) => void): void; snapshot?(f: () => Next): void } } }).claude?.hot
let started = false
function boot(d?: Next | null) {
  if (started) return
  started = true
  start({ ...d, ...takeNext() }).catch((e: unknown) => {
    console.error(e)
    bootText.textContent = '이 기기에서는 3D 화면을 열 수 없습니다. 브라우저의 하드웨어 가속을 켜고 다시 열어 주세요.'
  })
}
if (hot?.ready) {
  hot.ready(boot)
  setTimeout(boot, 2500)
} else boot()
