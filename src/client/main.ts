// Ties the world, its picture, its sound and the player's hands together.

import * as THREE from 'three'
import { shoreOf } from '../sim/abroad.ts'
import { summonMount } from '../sim/animals.ts'
import { ARTS, artAt } from '../sim/arts.ts'
import { begin, hostile, isPerson, maxHp, SLOTS, type Body, type Ref, type Slot } from '../sim/fight.ts'
import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import { NODES, PIECES, SKILLS, SPECIES, item, nameOf, titleOf, QUALITY, type NodeKind, type PieceId, type Species } from '../sim/data.ts'
import { RIDES } from '../sim/rides.ts'
import { CAST, grown, watery, WINDOW } from '../sim/field.ts'
import { beyond } from '../sim/gates.ts'
import type { Crime } from '../sim/law.ts'
import { carryOut, type Act } from '../sim/orders.ts'
import { JOBS } from '../sim/people.ts'
import { boatOf, deckOf, hullName, HULLS, leaveBoat, nearSide, type Boat } from '../sim/sea.ts'
import { trusts, WHALE } from '../sim/whale.ts'
import { mine as built, nameFor, shut, whose } from '../sim/locks.ts'
import { LAKE, SPAWN } from '../sim/terrain.ts'
import { canvas as canvasOf } from '../sim/pictures.ts'
import { World, aimAt, josa, type Ev, type Look, type Player, type Tale } from '../sim/world.ts'
import type { Visit } from '../net/visit.ts'
import { ALL, ISLE, type Keep, type Woken } from '../net/keep.ts'
import { album } from './album.ts'
import { Lines, type Angler } from './angle.ts'
import { Bang } from './bang.ts'
import { BeastView } from './beasts.ts'
import { BoatView } from './boats.ts'
import { moonDyed } from './body.ts'
import { Crowd, onChair } from './crowd.ts'
import { strokeOf } from './daily.ts'
import { uFeet } from './decor.ts'
import { Door, pause, pulse, type Isle, type Way } from './door.ts'
import { Fx, SHAPE } from './fx.ts'
import { GateView } from './gates.ts'
import { C } from './geo.ts'
import { Ghost, HouseView, type Light } from './houses.ts'
import { Icons } from './icons.ts'
import { levelAt } from './level.ts'
import { NodeView } from './nodes.ts'
import { and, company, rank, shutOut, WANTED, type Circle } from './others.ts'
import { PersonView } from './person.ts'
import { buildHit, groundHit, calls, structHit, targetHit, turns, type Found } from './pick.ts'
import { gallery } from './pictures.ts'
import { Pins } from './pins.ts'
import { Scenery } from './scenery.ts'
import { Sound, type Surface } from './sound.ts'
import { Stage, type Quality } from './stage.ts'
import { claim, dropSave, holds, leaveNext, movedOn, readSave, fresh, readSelf, readSettings, setAside, soul, takeNext, writeSave, writeSelf, writeSettings, type Next } from './store.ts'
import { U } from './style.ts'
import { showTitle } from './title.ts'
import { CALM, Weather } from './weather.ts'
import { PLACES } from '../sim/places.ts'
import { UI, h, KEYS, type Host, type Settings } from './ui.ts'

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

const WOODY: Partial<Record<NodeKind, number>> = { oak: 0xbd8656, birch: 0xeed9b4, pine: 0xd09056, palm: 0xd6a46c, snowpine: 0xc99a74, datepalm: 0xcaa070, cactus: 0xb9cf86, moonTree: 0xd6ccf4, duskTree: 0xa86a62, ginkgo: 0xd9b784, greatStump: 0x9a6a72 }
const LEAFY: Partial<Record<NodeKind, number>> = { oak: 0x8c9240, birch: 0xc6a83e, pine: 0x5f6e44, palm: 0xb8a448, bush: 0x8f9a40, fiber: 0xc4b45c, snowpine: 0x8fa2ac, datepalm: 0x8ea048, cactus: 0x8fb060, snowbush: 0xdfe8f4, dryGrass: 0xd8b870, moonTree: 0x5a78e0, duskTree: 0xe2502c, ginkgo: 0xf0b43c, greatStump: 0xe2502c, glowcap: 0x6fd8ff, moonflower: 0xcfe0ff }
const STONY: Partial<Record<NodeKind, number>> = { obsidianRock: 0x4e3d6c, copperRock: 0xd9814a, ironRock: 0x8f8bae, crystalRock: 0x7fe0ff, sandRock: 0xe2a070, goldRock: 0xffc860, sulfurRock: 0xf0dc5a, iceRock: 0xcfeeff, frostRock: 0x8fc4e8, frozenCrate: 0xcfeeff, moonRock: 0xcbb8ff }
/** What is told when one of the great ones wakes, and when it falls. The sun's own fall is told by the sky. */
const GREAT: Partial<Record<Species, [string, string]>> = {
  golem: ['오래 잠들어 있던 돌이 눈을 떴습니다', '가슴에서 별돌이 굴러 나옵니다'], worm: ['발밑의 모래가 숨을 쉽니다', '모래가 다시 고요해집니다'],
  giant: ['눈 덮인 바위가 일어섭니다', '가슴에 언 심장이 남았습니다'], hart: ['뿔 사이의 해가 달아오릅니다', ''],
}
const SAND = C(0xf0b88a)
const EARTH = C(0xb98d68)
const RED = C(0xf09a6c)
const VIOLET = C(0x9c86dc)
const SNOW = C(0xf0ecff)
/** Seconds for which the island for all goes on in a window that nobody looks at, while nobody else is there. */
const DOZE = 300
/** What one does with things that are neither cut nor struck. */
const TAKES: Partial<Record<NodeKind, string>> = { bottle: '읽기', crate: '열기', barrel: '열기', frozenCrate: '깨서 열기', flotsam: '건지기', sunken: '끌어 올리기', cross: '파 보기', coral: '따기', bundle: '풀어 보기' }
/** What one steps up to in order to paint on it. */
const PAPERS: PieceId[] = ['easel', 'frame', 'mural', 'banner']
/** How far above the feet a name hangs over somebody in the saddle. */
const SADDLE: Partial<Record<Species, number>> = { moose: 3.75, horse: 3.45, deer: 3.2, boar: 3.0, wolf: 3.1, frostwolf: 3.1, bear: 3.2, scorpion: 2.6, runner: 3.5, mammoth: 5.1 }
/** What the village calls what one has done. */
const WRONGS: Record<Crime, string> = { theft: '도둑질', assault: '주먹질', murder: '살인', felling: '마을 나무에 손댄 것', daub: '남의 벽에 그린 그림' }

class Game {
  readonly w: World
  readonly stage: Stage
  readonly settings: Settings
  readonly sound = new Sound()
  private scenery!: Scenery
  private nodes!: NodeView
  private houses!: HouseView
  private beasts!: BeastView
  private fx!: Fx
  private bang!: Bang
  private crowd!: Crowd
  private boats!: BoatView
  private gates!: GateView
  /** The colour of the doors, spread over everything one sees. */
  private readonly haze = h('div', { id: 'haze' })
  private hazy = 0
  /** The hour that the sky shows, and for how long it still hurries after the clock. */
  private shown = 12
  private turnSky = 0
  /** Without its sun the sky stays at dusk all day. When the sun is taken away the day runs out within a few breaths. */
  private skyHour(dt: number, sudden: boolean): number {
    const h = this.w.hour
    let to = this.w.gloom && h > 4.2 && h < 21 ? 21 - 1.45 * Math.sin(clamp((h - 4.2) / 15.6) * Math.PI) ** 0.6 : h
    if (this.turnSky > 0 && !sudden) {
      this.turnSky -= dt
      const d = (to - this.shown + 24) % 24
      if (d > 0.03 && d < 23.9) to = (this.shown + Math.min(d, dt * 3.4)) % 24
      else this.turnSky = 0
    }
    return (this.shown = to)
  }
  /** How far the view has moved from the head of the whale to its middle. */
  private back = 0
  /** How far the view leans over to a ship that means harm. */
  private readonly aside = { x: 0, z: 0 }
  private readonly weather = new Weather()
  private strokes = 0
  private readonly lines = new Lines()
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
  private readonly mouse = { x: -1, y: -1, down: false, since: 0, moved: false, button: 0, over: false, spent: false }
  private readonly touches = new Map<number, { x: number; y: number }>()
  private pinch: { d: number; a: number; dist: number; yaw: number } | null = null
  private spin: { x: number; yaw: number } | null = null
  private hit: THREE.Vector3 | null = null
  private found: Found | null = null
  private dragged = ''
  private lastHurt = -9
  private readonly hurtOf = new Map<Ref, number>()
  /** Whom the fight is about right now, and since when. */
  private foe: { id: Ref; at: number } | null = null
  /** The old stone that has woken up. */
  private boss: Ref | null = null
  /** Seconds the picture still holds its breath after a heavy blow. */
  private stall = 0
  private readonly tipAt = new THREE.Vector3()
  private steps = 0
  private stroke = -1
  /** Where the line is meant to go as soon as one is close enough. */
  private toss: { x: number; z: number } | null = null
  private zoomIn = 0
  private titleYaw = 0
  private readonly titleHour = 14.8
  private slow = { t: 0, n: 0, wait: 4 }
  private saveOk = true
  private lastSkillLog = 0
  /** What has been met with for the first time since the page was opened. */
  private readonly known = new Set<string>()
  /** On the way to a new page: nothing more is kept from here. */
  private leaving = false
  /** The island went on in another window. */
  private taken = false
  private readonly from: Next
  /** The way to the others who have the game open. */
  private readonly door: Door
  /** Set while one is on somebody else's island. What happens there is decided over there. */
  private readonly visit: Visit | null
  /** Set while this window looks after the island for all. */
  private readonly keep: Keep | null
  private readonly woken: Woken | null
  /** On the island for all, in whatever part. */
  private readonly all: boolean
  /** Who one was on the island for all the last time. */
  private readonly self: ReturnType<typeof readSelf>
  /** Seconds for which nobody has looked at this window. */
  private away = 0
  /** Moment of the last beat while nobody looks at this window. */
  private dozed = 0
  /** Asks something of the world, here or wherever it goes on. */
  private readonly act: Act = (what, args, then) => {
    if (this.visit) return this.visit.ask(what, args, then)
    const r = carryOut(this.w, this.me!, what, args)
    then?.(r)
  }
  /** What can still be made ready while the game is already running, a little in every frame. */
  private readonly chores: Generator<unknown>[] = []

  constructor(w: World, settings: Settings, from: Next, door: Door, visit: Visit | null = null, woken: Woken | null = null) {
    this.w = w
    this.settings = settings
    this.from = from
    this.door = door
    this.visit = visit
    this.woken = woken
    this.keep = woken?.keep ?? null
    this.all = !!from.all
    this.self = from.all || from.visit ? null : readSelf()
    this.look = from.look ?? this.self?.look ?? this.look
    this.stage = new Stage(canvas, settings.quality)
    this.me = visit?.me ?? woken?.me ?? w.players.find((p) => !p.mind) ?? null
    album.open()
    Object.assign(gallery, { w, me: this.me?.id ?? 'me', own: (id: string) => album.data(id), fine: settings.quality !== 'low' })
    // Somewhere else the drawings are kept by whoever looks after the place.
    if (visit) gallery.send = (id, part, then) => this.act('sketch', [id, part], then)
    gallery.veil(!settings.pictures, settings.veiled)
  }

  async build() {
    const s = this.settings.quality
    const st = this.stage
    const at = this.me ?? SPAWN
    /** Shows how far a long piece of work is, without waiting for the screen after every step of it. */
    const watch = async (work: Generator<number>, from: number, to: number) => {
      let t = performance.now()
      for (const p of work) {
        if (performance.now() - t < 40) continue
        await progress(from + p * (to - from))
        t = performance.now()
      }
    }
    await progress(0.1, '땅을 칠하고 있습니다')
    this.scenery = new Scenery(this.w, st.gl, st.camera, Math.min(st.gl.capabilities.maxTextureSize, coarse || s === 'low' ? 2048 : 4096), s === 'low' ? 0.45 : coarse ? 0.6 : 1)
    await watch(this.scenery.begin(at.x, at.z), 0.1, 0.62)
    await progress(0.62, '나무를 심고 있습니다')
    this.nodes = new NodeView(this.w)
    await watch(this.nodes.build(), 0.62, 0.8)
    this.houses = new HouseView(this.w)
    this.beasts = new BeastView(this.w)
    await progress(0.8, '짐승을 깨우고 있습니다')
    await watch(this.beasts.build(), 0.8, 0.89)
    this.fx = new Fx(this.w)
    this.bang = new Bang(this.w, this.fx)
    this.gates = new GateView(this.w, this.fx)
    this.boats = new BoatView(this.w)
    this.boats.onSpray = (x, z, n) => this.fx.splash(x, this.w.tide() + 0.1, z, 2, 0.5 + n * 0.6)
    this.beasts.deck = (a) => {
      const b = boatOf(this.w, a)
      return b ? this.w.tide() + deckOf(this.w, b) + this.boats.lift({ aboard: b.id, x: a.x, z: a.z }) : null
    }
    this.crowd = new Crowd(this.w, this.boats)
    await watch(this.crowd.build(at.x, at.z, !coarse), 0.89, 0.92)
    this.chores.push(this.nodes.more(), this.beasts.more(), this.warmWhale())
    this.crowd.onStep = (p) => {
      if (p.swim) return this.stroked(p)
      const s = this.surface(p.x, p.z)
      this.sound.step(s, p.x, p.z)
      if (p.speed > 3.5) this.kick(p.x, p.z, 2)
    }
    this.crowd.onStroke = (p) => this.toil(p)
    this.crowd.seat = (p, dt) => (p.ride ? this.beasts.carry(dt, p.ride, p.y, p) : null)
    this.weather.onThunder = (far) => this.sound.rolling(far)
    this.crowd.covered = (x, z) => this.houses.covered(x, z, 0.7)
    this.icons = new Icons()
    st.scene.add(this.scenery.group, this.scenery.water.mesh, this.nodes.group, this.houses.group, this.boats.group, this.beasts.group, this.crowd.group, this.bang.group, this.gates.group, this.fx.group, this.weather.group, this.lines.group, this.ghost.group)
    canvas.after(this.haze)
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
    if (this.visit && !(await this.arrive(this.visit))) {
      // Whoever had it in hand has just left it. So one tries again, but not for ever.
      if (this.all && (this.from.tries ?? 0) < 4) return this.leave({ ...this.from, tries: (this.from.tries ?? 0) + 1 })
      return this.leave({ note: shutOut(this.all ? null : this.from.visit!.name, this.visit.why) })
    }
    await progress(1)
    document.getElementById('boot')!.classList.add('off')
    setTimeout(() => document.getElementById('boot')?.remove(), 1000)
    const f = this.from
    if (this.all) this.settle()
    else if (this.visit) this.begin(this.visit.me, this.visit.fresh, [`${f.visit!.name}의 섬`, `${this.w.day + 1}일째. ${this.visit.fresh ? '여기서는 맨몸으로 시작합니다' : '가진 것도 솜씨도 지난번 그대로입니다'}`])
    else if (f.anew) this.begin(this.w.addPlayer('me', f.name ?? '', { ...this.look }), true)
    else if (f.on && this.me) this.goOn(this.me)
    else this.title()
    requestAnimationFrame((t) => this.loop(t))
  }

  /** On the island for all, as the one who has woken it or as one of those who came after. */
  private settle() {
    const { visit, woken, from, w } = this
    const me = visit?.me ?? woken!.me
    const fresh = visit?.fresh ?? woken!.fresh
    writeSelf(me.name, me.look)
    // What the others and the island have been up to.
    const since = fresh ? undefined : me.left
    me.left = undefined
    const days = since === undefined ? 0 : w.days - since
    const news = since === undefined ? [] : w.heard(me, since - 0.001)
    this.begin(me, fresh && !from.on, [ISLE, from.on && days < 1 ? '섬은 이어집니다' : `${w.day + 1}일째. ${fresh ? '누구의 것도 아닌 섬입니다' : days >= 1 ? `당신이 없는 동안 ${Math.floor(days)}일이 지났습니다` : '돌아왔습니다'}`])
    if (from.on && from.yaw !== undefined && from.dist !== undefined) {
      this.stage.yawTo = from.yaw
      this.stage.distTo = from.dist
      this.zoomIn = 0
      this.snap = true
    }
    if (days >= 1 && news.length) this.ui!.letter('당신이 없는 동안', story(news))
  }
  /** Everything is drawn: now one can be let in over there. */
  private async arrive(v: Visit): Promise<boolean> {
    v.enter()
    for (let i = 0; i < 400 && v.state === 'wait'; i++) await pause(50)
    return v.state === 'in'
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
    const { yawTo: yaw, distTo: dist } = this.stage
    if (this.all) return { all: true, on: this.playing, name: this.me?.name, look: this.me?.look, yaw, dist, ...(this.keep ? { mine: this.keep.mine(), holder: this.from.holder } : {}) }
    // Back to where one is a guest, as the one who went there.
    if (this.visit) return { visit: this.from.visit, name: this.from.name, look: this.from.look, yaw, dist }
    this.save()
    const name = document.querySelector<HTMLInputElement>('#title input')?.value
    return { on: this.playing && !this.taken, look: this.look, name, yaw, dist, island: this.playing && !this.saveOk ? this.w.save() : undefined }
  }

  private leave(n: Next) {
    if (this.leaving) return
    this.leaving = true
    this.visit?.leave()
    leaveNext(n)
    location.reload()
  }
  /** Goes over to somebody else's island. One's own is kept as it is until one is back. */
  private travel(to: Isle, name: string, look: Look) {
    void this.partWith({ visit: { id: to.id, name: to.name }, name, look })
  }
  /** Leaves this island. The one for all is put back for whoever comes next. */
  private async partWith(n: Next) {
    const { keep } = this
    if (!keep) this.save()
    this.door.shut()
    if (keep && !keep.lost) {
      this.curtain('섬을 두고 갑니다', '다음 사람이 이어서 살 수 있게 갈무리하고 있습니다.')
      await Promise.race([keep.leave(), pause(6000)])
    }
    this.leave(n)
  }
  /** Does something as soon as somebody looks at this window. In a hidden one nothing would be drawn. */
  private whenSeen(f: () => void) {
    if (!document.hidden) return f()
    const look = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', look)
      f()
    }
    document.addEventListener('visibilitychange', look)
  }
  /** Looks after the key of the island for all, from the moment one has it. */
  tend() {
    const { keep } = this
    if (!keep || this.leaving || this.taken) return
    keep.tick()
    if (keep.trouble === 'room' && this.saveOk) this.ui?.hint('섬을 저장할 자리가 남아 있지 않습니다', 6)
    this.saveOk = keep.trouble !== 'room'
    if (!keep.lost) return
    if (!this.playing) return this.leave({ ...this.from, tries: (this.from.tries ?? 0) + 1 })
    this.door.shut()
    if (keep.lost === 'cut') {
      const { name, look } = this.me!
      return this.curtain('모두의 섬과 이어진 줄이 끊어졌습니다', '섬은 마지막으로 갈무리된 때의 모습으로 남아 있습니다.', h('div', { class: 'line' }, h('button', { class: 'go', onclick: () => this.leave({ all: true, on: true, name, look }) }, '다시 들어가기'), h('button', { class: 'soft', onclick: () => this.leave({ on: true }) }, '내 섬으로 돌아가기')))
    }
    this.curtain('섬이 이어지고 있습니다')
    this.whenSeen(() => this.leave(this.hand()))
  }
  /** Nobody has looked at this window for long, and nobody else is here: the island is put back until somebody does. */
  private doze() {
    void this.keep!.leave()
    this.door.shut()
    this.curtain('섬이 이어지고 있습니다')
    this.whenSeen(() => this.leave(this.hand()))
  }
  /** One goes on in another window oneself. */
  private giveWay() {
    if (this.taken || this.leaving) return
    void this.keep!.leave()
    this.door.shut()
    this.curtain('다른 창에서 이 섬을 이어 가고 있습니다', '', h('button', { class: 'go', onclick: () => this.leave(this.hand()) }, '이 창에서 이어 가기'))
  }
  /** Goes over to the island for all. */
  private toAll(name: string, look: Look) {
    void this.partWith({ all: true, name, look })
  }
  /** Something that stops the game here, until one goes on. */
  private curtain(title: string, text = '', ...more: HTMLElement[]) {
    this.taken = true
    this.sound.suspend(true)
    document.getElementById('taken')?.remove()
    document.getElementById('app')!.append(h('div', { id: 'taken' }, h('b', null, title), text ? h('p', null, text) : null, ...more))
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
      name: this.from.name ?? this.self?.name,
      onLook: (l) => {
        this.look = l
        if (!this.fresh) this.snap = true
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
      note: this.from.note,
      isles: () => this.door.isles(),
      all: () => {
        const { door } = this
        const { commons: c } = door
        const open = door.all()
        const waker = door.waker()
        door.watch()
        return c || open || waker !== null ? { kept: c?.kept ?? null, may: c ? c.may : false, me: c?.me ?? '', open, waker } : null
      },
      onAll: (name) => (name === null ? this.toAll(p!.name, p!.look) : this.toAll(name, this.look)),
      onVisit: (to, name) => (name === null ? this.travel(to, p!.name, p!.look) : this.travel(to, name, this.look)),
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
    const { door, visit, from } = this
    const circle: Circle = {
      isle: this.all ? ISLE : visit ? from.visit!.name : null,
      all: this.all,
      commons: () => (this.all ? null : door.all() || door.commons ? { open: door.all(), may: door.commons?.may ?? false } : null),
      folk: () => door.commons?.kept?.folk ?? [],
      toAll: () => this.toAll(visit ? (from.name ?? p.name) : p.name, visit ? (from.look ?? p.look) : p.look),
      open: () => (visit ? true : door.public ? this.settings.guests : null),
      welcome: (on) => {
        this.settings.guests = on
        this.applySettings()
        if (on) door.open(this.w, p, soul())
        else door.shut()
      },
      isles: () => door.isles().filter((i) => this.all || i.id !== from.visit?.id),
      travel: (to) => this.travel(to, visit ? (from.name ?? p.name) : p.name, visit ? (from.look ?? p.look) : p.look),
      bar: (id) => door.hearth?.bar(id),
      goHome: () => void this.partWith({ on: true }),
    }
    const host: Host = {
      w: this.w, me: p, act: this.act, circle, icons: this.icons, sound: this.sound, settings: this.settings,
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
    this.ui.onArt = (s) => this.art(s)
    this.ui.onSay = (t) => {
      this.words.set(p.id, { text: t, until: this.clock + 5 })
      this.act('speak', [t])
    }
    this.ui.show(true)
    if (coarse) document.getElementById('app')!.classList.add('touch')
    if (fresh) {
      p.act = { k: 'wake', t: 0, len: 3.6 }
      this.w.events = []
      this.sound.wake()
    }
    if (!fresh || visit) this.ui.news(...news)
    this.applySettings()
    this.nodes.dirty = true
    pulse(200, () => this.unseen())
    if (visit) {
      this.snap = true
      return
    }
    if (this.keep) {
      door.onHeir = () => this.giveWay()
      return door.open(this.w, p, ALL)
    }
    claim()
    this.save()
    if (this.settings.guests) door.open(this.w, p, soul())
  }
  /** What somebody just said. */
  private readonly words = new Map<string, { text: string; until: number }>()

  private jump(x: number, z: number) {
    const p = this.me!
    const { w } = this
    w.arriveAt(x, z)
    if (p.aboard !== null) leaveBoat(w, p)
    // The closest place that can be walked to from the beach.
    const from = shoreOf(w, x, z)
    const [bx, bz] = w.route('person', ...from, x, z, 0.4).at(-1) ?? from
    p.x = bx
    p.z = bz
    p.y = w.groundY(bx, bz)
    w.halt(p)
    this.snap = true
  }
  private snap = false
  /** How far the view is lifted for someone in the saddle. */
  private high = 0
  /** How wide the leaves overhead give way. */
  private over = 2.4

  private applySettings() {
    this.sound.setVolume(this.settings.volume)
    this.sound.setMusic(this.settings.music)
    gallery.veil(!this.settings.pictures, this.settings.veiled)
    if (this.quality !== this.settings.quality) {
      this.quality = this.settings.quality
      this.stage.setQuality(this.quality)
    }
    writeSettings(this.settings)
  }
  private quality: Quality = 'mid'

  private save() {
    if (this.keep) return void this.keep.save()
    if (!this.playing || this.leaving || this.visit || this.gone()) return
    const ok = writeSave(this.w)
    if (!ok && this.saveOk) this.ui?.hint('이 브라우저에는 저장할 수 없습니다. 창을 닫으면 섬이 사라집니다.', 6)
    this.saveOk = ok
  }

  /** Stops here if this island is being played in another window. */
  private gone(): boolean {
    if (this.taken || !this.playing || this.visit || this.keep || holds()) return this.taken
    this.taken = true
    this.door.shut()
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
      if (document.hidden) {
        this.save()
        this.dozed = performance.now()
        this.keys.clear()
        if (this.playing && this.me) this.act('steer', [0, 0])
      } else this.awake()
      this.last = 0
      this.sound.suspend(document.hidden || this.gone())
    })
    addEventListener('storage', () => this.gone())
    // A file that is let go over the page must not take its place.
    for (const n of ['dragover', 'drop'] as const) addEventListener(n, (e) => e.preventDefault())
    addEventListener('pagehide', () => {
      if (this.leaving) return
      if (this.keep) {
        leaveNext(this.hand())
        return this.keep.part()
      }
      if (!this.visit) this.save()
      else if (!this.leaving) leaveNext(this.hand())
    })
  }

  private down(e: PointerEvent) {
    if (!this.playing) return
    this.sound.start()
    if (this.rise()) return
    // A press beside the line one speaks into only puts it away.
    const said = this.ui?.hush()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    if (said) return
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
      if (this.me) this.act('steer', [0, 0])
      return
    }
    if (e.button === 1) {
      e.preventDefault()
      this.spin = { x: e.clientX, yaw: this.stage.yawTo }
      return
    }
    Object.assign(this.mouse, { x: e.clientX, y: e.clientY, down: true, since: this.clock, moved: false, button: e.button, over: true, spent: false })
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
        this.act('steer', [0, 0])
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
    this.found = this.hit && this.me && !this.ui?.build.on ? targetHit(this.w, this.ray.ray, this.hit, this.me, (x, z) => this.houses.covered(x, z), this.houses.cut) : null
  }
  /** Whoever lies awake while others are about gets up at any press. */
  private rise(): boolean {
    const a = this.me?.act
    if (!this.playing || a?.k !== 'sleep' || a.t < a.len) return false
    this.act('rise', [])
    return true
  }
  private press() {
    const { me, ui } = this
    if (!me || !ui) return
    if (me.dead > 0) return
    if (ui.build.on) {
      if (this.mouse.button === 2) {
        if (!ui.build.remove && turns(ui.build.piece!)) ui.turnPiece()
        return
      }
      this.placeNow(true)
      return
    }
    if (me.act.k === 'cling') return
    const right = this.mouse.button === 2
    const b = this.found && this.bodyAt(this.found)
    const foe = !!b && this.harm(b)
    this.toss = null
    if (ui.meet.page === 'pocket') ui.meet.close()
    if (!foe && this.tug()) this.mouse.spent = true
    else if (right && b && isPerson(b) && !foe) {
      // Up to them from behind, for what is in their pockets.
      this.act('use', [{ t: 'person', id: b.id, sly: true }])
      this.fx.click(b.x, b.z, 0xd9c4ff)
      this.mouse.spent = true
    } else if (right && b && !isPerson(b) && !b.owner && !me.ride && carries(b)) {
      // Up on it, before it knows what is happening.
      this.act('use', [{ t: 'animal', id: b.id, sly: true }])
      this.fx.click(b.x, b.z, 0xffd98a)
      this.mouse.spent = true
    } else if (this.found && !right) {
      if (b && foe) this.attack(b)
      else this.act('use', [this.found.target])
      this.fx.click(this.found.x, this.found.z, foe && (isPerson(b) || !b.guise) ? 0xff7a5c : 0xfff2b8)
    } else if (!right && this.angle()) this.mouse.spent = true
    else if (this.hit) {
      this.act('goTo', [this.hit.x, this.hit.z])
      this.fx.click(this.hit.x, this.hit.z, 0xf4fffb)
    }
  }
  /** Where the pointer meets open water. */
  private pool(): { x: number; z: number } | null {
    const { origin: o, direction: d } = this.ray.ray
    const level = this.w.tide()
    const t = (level - o.y) / d.y
    if (!this.hit || this.hit.y > level + 0.06 || t < 0) return null
    const [x, z] = [o.x + d.x * t, o.z + d.z * t]
    return watery(this.w, x, z) ? { x, z } : null
  }
  /** Pulls on the line. Says whether that was all the press was meant for. */
  private tug(): boolean {
    const { me } = this
    if (me?.act.k !== 'fish') return false
    const a = me.act
    if (a.t >= a.bite && a.t <= a.bite + WINDOW) {
      this.act('pull', [])
      return true
    }
    const at = this.pool()
    return !!at && Math.hypot(at.x - a.x, at.z - a.z) < 1.4
  }
  /** Throws the line out, if there is a rod in the hand and water under the pointer. */
  private angle(): boolean {
    const { w, me } = this
    const at = me?.gear.hand?.id === 'rod' ? this.pool() : null
    if (!me || !at) return false
    const [dx, dz] = [me.x - at.x, me.z - at.z]
    const d = Math.hypot(dx, dz)
    this.fx.click(at.x, at.z, 0xbfeaff)
    if (d < CAST && !me.ride && w.wet(me.x, me.z) <= 0.5) {
      this.act('castLine', [at.x, at.z], (why) => why && this.refuse(why))
      return true
    }
    // Too far off: first to where it can be reached from.
    for (let r = 2.2; r < CAST - 0.6; r += 0.4) {
      const [x, z] = [at.x + (dx / d) * r, at.z + (dz / d) * r]
      if (!w.terrain.canStand(x, z) || w.wet(x, z) > 0.25) continue
      this.act('goTo', [x, z])
      this.toss = at
      return true
    }
    return false
  }
  private bodyAt(f: Found): Body | null {
    return f.target.t === 'animal' || f.target.t === 'person' ? (this.w.body(f.target.id) ?? null) : null
  }
  /** Whether a plain click on them is meant to hurt. */
  private harm(b: Body): boolean {
    const { w, me } = this
    // Not Ctrl: together with W it would close the page.
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) return true
    if (isPerson(b)) return hostile(w, me!, b)
    return b.owner !== me!.id && !w.treat(me!, b)
  }
  private attack(b: Body) {
    this.act('use', [aimAt(b)])
    this.foe = { id: b.id, at: this.clock }
  }
  /** Uses an art, towards the pointer or, on a touch screen, towards whom one fights. */
  private art(s: Slot, byKey = false) {
    const { w, me, ui } = this
    if (!me || !ui || me.dead > 0 || ui.build.on) return
    const id = artAt(me, s)
    if (!id) return
    let to: { x: number; z: number } | null = null
    if (byKey && !coarse && this.mouse.over) {
      this.aim()
      to = this.found ? (this.bodyAt(this.found) ?? this.hit) : this.hit
    }
    if (!to) {
      const b = this.foe ? w.body(this.foe.id) : null
      to = b && b.hp > 0 && Math.hypot(b.x - me.x, b.z - me.z) < 14 ? b : w.nearFoe(me, me.x, me.z, 11)
    }
    const d = ARTS[id].aim === 'spot' ? 4 : 2
    this.act('cast', [s, to?.x ?? me.x + Math.sin(me.dir) * d, to?.z ?? me.z + Math.cos(me.dir) * d], (why) => {
      if (!why) return
      ui.bars.deny(s)
      this.sound.no()
    })
  }
  private placeNow(first: boolean) {
    const { w, me, ui } = this
    const b = ui!.build
    if (b.remove) {
      if (!first) return
      const s = structHit(w, this.ray.ray, me!, this.houses.inside, this.houses.cut)
      if (!s) return
      this.act('dismantle', [s.id], (why) => why && this.refuse(why))
      return
    }
    const at = buildHit(w, this.ray.ray, b.piece!, this.hit, me!, this.houses.cut)
    if (!at) return
    const c = w.canPlace(b.piece!, at.x, at.z, b.r)
    const key = `${c.tx},${c.tz},${c.r}`
    if (!first && (key === this.dragged || !c.ok || turns(b.piece!))) return
    this.dragged = key
    this.act('place', [b.piece!, at.x, at.z, b.r, b.mat], (why) => {
      if (why) {
        if (first) this.refuse(why)
        return
      }
      me!.dir = Math.atan2(c.x - me!.x, c.z - me!.z)
      ui!.ranOut()
    })
  }
  private refuse(why: string) {
    this.ui!.hint(why)
    this.sound.no()
  }
  private roll() {
    const { me } = this
    if (!me || this.rise()) return
    // By the water the same key pulls.
    if (me.act.k === 'fish') return this.act('pull', [])
    let [x, z] = this.stick()
    if (!x && !z && me.speed < 1 && this.hit && !coarse) [x, z] = [this.hit.x - me.x, this.hit.z - me.z]
    this.act('roll', [x, z, me.ride ? me.x : null, me.ride ? me.z : null])
  }
  /** Direction held on the keyboard, turned with the camera. */
  private stick(): [number, number] {
    const k = this.keys
    const on = (a: string, b: string) => (k.has(a) || (this.settings.hands === 'keys' && k.has(b)) ? 1 : 0)
    const x = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA')
    const y = on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW')
    const a = this.stage.yaw
    return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)]
  }
  /** Shapes the whale ahead of time, so that nothing stops when it comes up for the first time. */
  private *warmWhale() {
    yield* this.boats.whale.more()
    this.stage.gl.compile(this.boats.whale.group, this.stage.camera, this.stage.scene)
  }
  /** Reaches for the closest useful thing. */
  private nearest() {
    const { w, me } = this
    if (!me) return
    if (me.act.k === 'fish') return this.act('pull', [])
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
    for (const a of w.animals) if (!a.under) see({ t: 'animal', id: a.id, hit: this.harm(a) }, a.x, a.z, a.guise ? NODES.greatStump.solid : a.owner === me.id ? 1.6 : a.foe === me.id ? 2.5 : w.treat(me, a) ? 1 : 0)
    for (const p of w.players) if (p !== me && !p.dead && !this.houses.covered(p.x, p.z)) see({ t: 'person', id: p.id, hit: this.harm(p) }, p.x, p.z, p.mind?.foe === me.id ? 2.5 : 0.5)
    for (const p of w.piles.values()) see({ t: 'pile', id: p.id }, p.x, p.z, 1)
    for (const b of w.boats.values()) if (b.id !== me.aboard && b.own !== 'pirate') see({ t: 'boat', id: b.id }, ...nearSide(b, me.x, me.z), 1)
    for (const s of w.hangs.values()) if (Math.hypot(s.x - me.x, s.z - me.z) < 3 && calls(s, me) && !this.houses.covered(s.x, s.z)) see({ t: 'struct', id: s.id }, s.x, s.z)
    for (const s of w.propsNear(me.x, me.z, 4)) if (calls(s, me) && !this.houses.covered(s.x, s.z)) see({ t: 'struct', id: s.id }, s.x, s.z, s.piece === 'chair' ? -0.6 : s.piece === 'plot' && s.crop && grown(w, s) < 1 ? -3 : 0.4)
    for (const n of w.nodesNear(me.x, me.z, 5.5)) if (!n.gone) see({ t: 'node', id: n.id }, n.x, n.z, NODES[n.kind].solid)
    if (best) this.act('use', [best])
  }

  private key(e: KeyboardEvent) {
    const ui = this.ui
    if (!this.playing || this.taken || !ui || !this.me) return
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return
    const code = e.code
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code) && !(e.target instanceof HTMLButtonElement && code === 'Tab')) e.preventDefault()
    if (e.repeat) return
    this.keys.add(code)
    this.sound.start()
    if (code !== 'Escape' && this.rise()) return
    if ((code === 'KeyY' || code === 'KeyN') && ui.answer(code === 'KeyY')) return
    // On a wild back both hands are full.
    if (this.me.act.k === 'cling' && code !== 'Escape' && code !== 'KeyT') return
    const n = /^Digit([1-9])$/.exec(code)
    if (n && ui.meet.pick(Number(n[1]) - 1)) return
    if (n && Number(n[1]) < 9 && !ui.build.on) return ui.quick('bag', Number(n[1]) - 1)
    if (!ui.build.on) {
      const keys = KEYS[this.settings.hands]
      for (const q of SLOTS) if (keys[q] === code) return this.art(q, true)
    }
    switch (code) {
      case 'Space': return this.roll()
      case 'KeyZ': case 'Comma': this.stage.yawTo -= Math.PI / 4; return
      case 'Period': this.stage.yawTo += Math.PI / 4; return
      case 'KeyG': return this.nearest()
      case 'KeyT': return this.act('call', [], (why) => why && this.refuse(why))
      case 'KeyI': case 'Tab': return ui.toggle('bag')
      case 'KeyC': return ui.toggle('craft')
      case 'KeyB': return ui.setBuild(!ui.build.on)
      case 'KeyK': case 'KeyN': return ui.toggle('me')
      case 'KeyU': return ui.toggle('art')
      case 'KeyM': return ui.toggleMap()
      case 'KeyP': return ui.toggle('folk')
      case 'KeyR': if (ui.build.on) ui.turnPiece(); return
      case 'KeyX': if (ui.build.on) ui.toggleRemove(); else this.stage.yawTo += Math.PI / 4; return
      case 'KeyV':
        // Or the letter itself would land in the line that opens.
        e.preventDefault()
        return ui.talk()
      case 'Enter':
        if (e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (ui.meet.page === 'trade' || ui.meet.page === 'swap') ui.meet.strike()
        else if (ui.meet.page !== 'talk' && ui.meet.page !== 'show') ui.talk()
        return
      case 'Escape': if (!ui.close()) ui.openWin('set'); return
    }
  }

  private control() {
    const { w, me, ui } = this
    if (!me || !ui) return
    if (me.act.k === 'cling' || this.leant) {
      const on = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0)
      let lean = me.act.k === 'cling' ? on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') || ui.reins.lean : 0
      // Or one presses to the left or the right of oneself.
      if (me.act.k === 'cling' && !lean && this.mouse.down) lean = clamp((this.mouse.x - innerWidth / 2) / 80, -1, 1)
      if (Math.abs(lean - this.leant) > 0.04 || (!lean && this.leant)) {
        this.leant = lean
        this.act('steer', [lean, 0])
      }
      if (me.act.k === 'cling') {
        if (this.mouse.over) this.aim()
        this.found = null
        this.keyed = this.steering = false
        return
      }
    }
    const [x, z] = this.stick()
    if (x || z) {
      this.act('steer', [x, z])
      this.keyed = true
    } else if (this.keyed) {
      this.act('steer', [0, 0])
      this.keyed = false
    }
    if (this.keys.has('KeyG') && me.act.k === 'idle' && !me.goal && !this.keyed && !ui.meet.page) this.nearest()
    if (this.toss && me.act.k === 'idle' && !me.goal && !me.path) {
      const at = this.toss
      this.toss = null
      if (!this.keyed && !this.steering && Math.hypot(at.x - me.x, at.z - me.z) < CAST) this.act('castLine', [at.x, at.z])
    }
    if (this.mouse.over) this.aim()
    else if (!this.mouse.down) {
      this.hit = null
      this.found = null
    }
    const held = this.mouse.down && !this.mouse.spent && this.clock - this.mouse.since > 0.2
    if (ui.build.on) {
      if (this.mouse.down && this.mouse.moved && this.mouse.button === 0) this.placeNow(false)
      const b = ui.build
      if (b.remove) {
        this.ghost.hide()
        const s = this.mouse.over ? structHit(w, this.ray.ray, me, this.houses.inside, this.houses.cut) : null
        U.uGlowColor.value.setRGB(1, 0.35, 0.22)
        if ((s?.id ?? -1) !== this.houses.hover) {
          this.houses.hover = s?.id ?? -1
          this.houses.dirty = true
        }
      } else {
        const at = this.mouse.over || coarse ? buildHit(w, this.ray.ray, b.piece!, this.hit, me, this.houses.cut) : null
        if (at) {
          const c = w.canPlace(b.piece!, at.x, at.z, b.r)
          const enough = w.bill(b.piece!, b.mat, me).every((q) => w.count(me, q.id) >= q.n)
          this.ghost.show(w, b.piece!, b.mat, { ...c, ok: c.ok && enough }, this.clock)
        } else this.ghost.hide()
      }
    } else if (held && this.hit && (!this.found || this.steering || this.mouse.button === 2) && (!me.goal || this.steering)) {
      // Held down: run towards the pointer.
      const dx = this.hit.x - me.x
      const dz = this.hit.z - me.z
      const d = Math.hypot(dx, dz)
      this.steering = true
      this.act('steer', d > 0.5 ? [dx / d, dz / d] : [0, 0])
    }
  }
  private keyed = false
  /** How far one leans against a wild one that wants to be rid of one. */
  private leant = 0

  /** Glow and name of what the pointer is on. */
  private point() {
    const f = this.playing && this.me && this.me.dead <= 0 && !this.asleep && this.mouse.over && !this.mouse.down ? this.found : null
    const id = f?.target.t === 'node' ? f.target.id : -1
    if (id !== this.nodes.hover) {
      this.nodes.hover = id
      this.nodes.dirty = true
    }
    if (!this.ui?.build.on) {
      const s = f?.target.t === 'struct' ? f.target.id : (this.ui?.atelier.over ?? -1)
      if (s !== this.houses.hover) {
        this.houses.hover = s
        this.houses.dirty = true
      }
    }
    this.beasts.hover = f?.target.t === 'animal' ? f.target.id : -1
    this.beasts.hoverKeeper = f?.target.t === 'keeper'
    this.crowd.hover = f?.target.t === 'person' ? f.target.id : ''
    this.fx.hoverPile = f?.target.t === 'pile' ? f.target.id : -1
    this.boats.hover = f?.target.t === 'boat' ? f.target.id : -1
    const t = f && !coarse ? this.label(f) : null
    this.tip.hidden = !t
    const b = f && this.bodyAt(f)
    const aim = !!b && this.harm(b) && (isPerson(b) || !b.guise)
    canvas.classList.toggle('aim', aim)
    canvas.style.cursor = f && !aim ? 'pointer' : ''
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
      return [d.name, TAKES[n.kind] ?? (d.tool ? SKILLS[d.skill].name : '줍기')]
    }
    const b = this.bodyAt(f)
    if (b && isPerson(b) && !b.mind) return [b.name, this.harm(b) ? '싸우기' : '마주 보기']
    if (b && isPerson(b)) return [b.mind && b.band !== 'raider' ? `${JOBS[b.mind.job]} ${b.name}` : b.name, this.harm(b) ? '싸우기' : `${b.act.k === 'sleep' ? '깨우기' : '말 걸기'} · 오른쪽 버튼 주머니`]
    // Among stumps it is one of them.
    if (b && !isPerson(b) && b.guise) return [NODES.greatStump.name, SKILLS.wood.name]
    if (b && !isPerson(b)) {
      const own = b.owner === me!.id
      const does = own ? (b.down ? '돌보기' : carries(b) ? '타기' : RIDES[b.sp] ? '아직 어립니다' : b.stay ? '따라오게 하기' : '기다리게 하기') : this.harm(b) ? (SPECIES[b.sp].fierce ? '싸우기' : '사냥') : `${item(w.treat(me!, b)!).name} 주기`
      return [b.name ?? (b.age < 0.7 ? `어린 ${SPECIES[b.sp].name}` : SPECIES[b.sp].name), !b.owner && carries(b) && !me!.ride ? `${does} · 오른쪽 버튼 올라타기` : does]
    }
    if (f.target.t === 'pile') {
      const p = w.piles.get(f.target.id)
      return p ? [p.kind === 'grave' ? (p.owner === me!.id ? '두고 온 가방' : '떨어뜨린 짐') : '내려놓은 물건', '줍기'] : null
    }
    if (f.target.t === 'boat') {
      const q = w.boats.get(f.target.id)
      if (!q) return null
      if (q.kind === 'whale') return ['섬고래', trusts(w, me!) ? '올라타기' : '다가가기']
      const whose = q.own === me!.id ? '내 ' : q.own === 'pirate' ? '붉은 돛 ' : q.own ? `${this.person(q.own)?.name ?? '남'}의 ` : '주인 없는 '
      return [whose + hullName(q), q.crew.some((r) => typeof r === 'string' && this.person(r)?.band === 'pirate') ? '' : '타기']
    }
    if (f.target.t !== 'struct') return ['섬지기', '']
    const s = w.structs.get(f.target.id)
    if (!s) return null
    if (s.piece === 'plot') {
      const g = grown(w, s)
      return s.crop ? [`${item(s.crop.id).name} 밭`, g < 1 ? `${Math.floor(g * 100)}% 자람` : s.own ? '남의 밭에서 거두기' : '거두기'] : ['빈 밭', '심기']
    }
    const does: Record<string, string> = { chest: '열기', bed: s.own ? '' : '눕기', tent: s.own ? '' : '눕기', campfire: '굽기', bench: '만들기', furnace: '녹이기', stall: '보기', sign: s.own ? '읽기' : '쓰기', chair: '앉기', easel: '그리기', mural: '그리기', banner: '그리기', frame: '그림 걸기' }
    if (s.art && s.piece !== 'rug' && gallery.open(s.art.id)) return [s.art.title, `${s.art.by} 그림`]
    // Whose it is matters where one could take something out, or lie down.
    const other = !s.own && !built(me!, s) && ['chest', 'stall', 'bed', 'tent', 'sign'].includes(s.piece)
    if (s.lock && shut(w, me!, s)) return [`${nameFor(w, s.lock.by)}의 ${PIECES[s.piece].name}`, w.count(me!, 'wire') ? '곁쇠로 따기' : '잠겨 있음']
    return [`${s.own === 'village' ? '마을 ' : s.own === 'raider' ? '약탈자 ' : other ? `${nameFor(w, s.by ?? 'me')}의 ` : ''}${PIECES[s.piece].name}`, s.piece === 'sign' && other ? '읽기' : s.piece === 'chest' && whose(s, me!) && !s.own ? '뒤지기' : does[s.piece] ?? '']
  }

  // --------------------------------------------------------------- what happened

  private happen(e: Ev) {
    const { w, fx, sound, me, ui, nodes, houses } = this
    if (!me || !ui) return
    const mine = 'by' in e && e.by === me.id
    const lvl = (x: number, z: number) => levelAt(w, x, z)
    switch (e.t) {
      case 'hitNode': {
        if (!mine && !this.near(e.x, e.z)) break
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
        nodes.dirty = true
        if (!mine && !this.near(e.x, e.z)) break
        nodes.fell(e.id, e.dir)
        const y = w.groundY(e.x, e.z)
        if (e.kind === 'greatStump') {
          sound.crumble(e.x, e.z)
          fx.chips(e.x, y + 0.6, e.z, 16, C(WOODY.greatStump!), 0, 3)
          fx.dust(e.x, e.z, 9, VIOLET, 0.9, 1.8)
        } else if (WOODY[e.kind] !== undefined) {
          sound.timber(e.x, e.z)
          const tx = e.x + Math.sin(e.dir) * 2.6
          const tz = e.z + Math.cos(e.dir) * 2.6
          setTimeout(() => {
            fx.leaves(tx, w.groundY(tx, tz) + 0.8, tz, 22, C(LEAFY[e.kind]!), 1.5)
            fx.dust(tx, tz, 10, this.soil(tx, tz), 0.9, 2.2)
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
        ui.log(e.make ? nameOf({ id: e.id, make: e.make }) : item(e.id).name, { icon: e.make?.art ? this.icons.item(e) : this.icons.kind(e.id), key: e.id + (e.make?.art ?? ''), n: e.n })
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
        // A new name can wait until the fight is over.
        this.later = () => {
          ui.news(titleOf(me.skills), '이제 그렇게 불릴 만합니다')
          sound.rankUp()
          fx.sparkle(me.x, me.y + 1.2, me.z, 18, C(0xffe9a0), 0.7)
        }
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
        if (PIECES[e.piece].layer === 'floor' || e.piece === 'plot') this.scenery.floors()
        this.nodes.dirty = true
        if (!this.near(e.x, e.z)) break
        sound.place(w.structs.get(e.id)?.mat === 'stone' || e.piece === 'furnace' || e.piece === 'campfire')
        fx.dust(e.x, e.z, 6, EARTH, 0.55, 1.4)
        break
      case 'removed':
        houses.changed()
        if (PIECES[e.piece].layer === 'floor' || e.piece === 'plot') this.scenery.floors()
        if (!this.near(e.x, e.z)) break
        sound.undo()
        fx.dust(e.x, e.z, 6, EARTH, 0.6, 1.2)
        break
      case 'hurt': this.wound(e); break
      case 'healed': {
        if (e.who !== me.id) break
        if (e.n >= 1) this.pins.float('dmg heal', `+${Math.round(e.n)}`, e.x, me.y + 1.9, e.z, 0.9, 0.9)
        break
      }
      case 'miss':
        if (e.who === me.id || this.foe?.id === e.who) this.pins.float('note', '회피', e.x, lvl(e.x, e.z) + 2, e.z, 0.8, 0.7)
        break
      case 'block': {
        const y = lvl(e.x, e.z)
        this.bang.block(e.x, y + 1.15, e.z, e.dir)
        sound.clang(e.x, e.z)
        if (e.who === me.id) {
          this.pins.float('note gold', '막음', e.x, y + 2.1, e.z, 0.8, 0.7)
          this.stage.shake = Math.max(this.stage.shake, 0.3)
          this.stall = Math.max(this.stall, 0.05)
        }
        break
      }
      case 'broken':
        this.pins.float('note gold', '끊김', e.x, lvl(e.x, e.z) + 2.2, e.z, 1, 0.8)
        sound.broken(e.x, e.z)
        break
      case 'aura':
        if ((e.k === 'stun' || e.k === 'ice' || e.k === 'root') && this.near(e.x, e.z)) sound.state(e.k, e.x, e.z)
        break
      case 'mark': case 'unmark': break
      case 'zone': if (this.near(e.z.x, e.z.z)) sound.zone(e.z.k, e.z.x, e.z.z, e.z.life, e.z.el); break
      case 'art': {
        const b = w.body(e.who)
        if (b && this.near(e.x, e.z)) sound.art(e.art, e.x, e.z, e.el, Math.max(0, e.wait), isPerson(b) ? undefined : b.sp)
        break
      }
      case 'fx':
        if (!this.near(e.x, e.z)) break
        this.bang.play(e)
        sound.fx(e.k, e.x, e.z, e.n ?? 0, e.r ?? 1, e.el)
        break
      case 'boss':
        this.boss = e.on ? (w.animals.find((a) => a.sp === e.sp)?.id ?? null) : null
        if (e.on) ui.news(SPECIES[e.sp].name, GREAT[e.sp]?.[0] ?? '')
        else if (e.sp !== 'hart' && !w.animals.some((a) => a.sp === e.sp)) ui.news(`${SPECIES[e.sp].name}${josa(SPECIES[e.sp].name, '이', '가')} 무너졌습니다`, GREAT[e.sp]?.[1] ?? '')
        sound.boss(e.on)
        break
      case 'speak':
        if (e.text) this.words.set(e.who, { text: e.text, until: this.clock + 2.6 + e.text.length * 0.08 })
        // What those who play say to each other can be read again.
        if (e.text && company(w).length > 1) {
          const q = this.person(e.who)
          if (q && !q.mind) ui.log(e.text, { by: q.name })
        }
        break
      case 'personGone': {
        const v = this.crowd.view(e.id)
        if (v) fx.dust(v.group.position.x, v.group.position.z, 9, EARTH, 0.6, 1.2)
        this.crowd.drop(e.id)
        break
      }
      case 'animalGone':
        this.beasts.drop(e.id)
        fx.dust(e.x, e.z, 5, EARTH, 0.6)
        break
      case 'cry': sound.cry(e.sp, e.mood, e.x, e.z); break
      case 'stomp': {
        const d = Math.hypot(e.x - me.x, e.z - me.z)
        sound.stomp(e.x, e.z)
        fx.dust(e.x, e.z, 5, this.soil(e.x, e.z), 0.9, 1.6)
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
        while (ui.close());
        sound.death()
        setTimeout(() => ui.veil(true, '쓰러졌습니다', e.lost ? '가방은 쓰러진 자리에 푸른 빛으로 남습니다. 옷과 기술은 그대로입니다.' : '잃은 것은 없습니다.'), 1100)
        this.asleep = true
        break
      case 'woke':
        break
      case 'place': {
        if (!mine) break
        const { name, text } = PLACES[e.id]
        if (!e.first) break
        ui.news(name, text)
        sound.arrive()
        break
      }
      case 'read':
        if (!mine) break
        sound.read()
        ui.letter(e.title, e.text)
        break
      case 'open': {
        if (!mine) break
        const s = w.structs.get(e.id)
        if (!s) break
        if (s.box) ui.openBox(s)
        else if (s.piece === 'sign' && s.own) {
          if (s.own === 'village') return ui.openBoard(s)
          sound.read()
          ui.letter('팻말', s.text ?? '아무것도 적혀 있지 않습니다')
        } else if (s.piece === 'sign' && !built(me, s)) {
          if (s.art && !s.text) return ui.atelier.look(s.art, s)
          sound.read()
          ui.letter('팻말', s.text ?? '아무것도 적혀 있지 않습니다')
        } else if (s.piece === 'sign' || s.piece === 'plot') ui.openSpot(s)
        else if (PAPERS.includes(s.piece)) {
          if (typeof canvasOf(w, me, 's', s.id) !== 'string') ui.openArt(s)
          else if (s.art) ui.atelier.look(s.art, s)
        }
        else ui.openCraft(s.piece === 'campfire' ? '요리' : s.piece === 'furnace' ? '제련' : '옷')
        break
      }
      case 'talk': {
        const q = mine && this.person(e.who)
        if (q) ui.talkTo(q, { arrest: e.arrest, page: e.page })
        break
      }
      case 'meet': {
        const q = mine && this.person(e.who)
        if (q) ui.mateWith(q)
        break
      }
      case 'came':
        if (e.who === me.id) break
        if (!e.on) this.crowd.drop(e.who)
        ui.news(e.name, e.on ? '이 섬에 왔습니다' : '섬을 떠났습니다')
        ui.log(`${and(e.name)} ${e.on ? '왔습니다' : '떠났습니다'}`, { skill: true })
        if (e.on) sound.arrive()
        break
      case 'pact': {
        const asks = e.a === me.id
        if (!asks && e.b !== me.id) break
        const name = this.nameOf(asks ? e.b : e.a)
        if (e.st === 'asked') asks || sound.promise()
        else if (e.st === 'refused') asks && ui.hint(`${and(name)} 고개를 젓습니다`, 3.5)
        else if (e.st === 'open') sound.open()
        else if (e.st === 'done') {
          sound.coins()
          ui.hint(`${name}${josa(name, '과', '와')} 거래를 마쳤습니다`, 3.5)
        } else ui.hint(e.what === 'duel' ? '너무 멀어져 겨루기가 끝났습니다' : '거래를 그만두었습니다', 3.5)
        break
      }
      case 'pocket': {
        const q = mine && this.person(e.who)
        if (q) ui.pocketOf(q)
        break
      }
      case 'feel': {
        const q = this.person(e.who)
        if (!mine || !q || q.dead || !this.near(q.x, q.z) || houses.covered(q.x, q.z)) break
        this.pins.float(e.n > 0 ? 'note love' : 'note hate', e.n >= 6 ? '♥♥' : e.n > 0 ? '♥' : e.n < -8 ? '이런!' : '쳇', q.x, q.y + 2.35, q.z, 1.3, 0.7)
        sound.feel(e.n > 0)
        break
      }
      case 'crime': {
        if (!mine) break
        const name = this.nameOf(e.who)
        ui.news(`${name}${josa(name, '이', '가')} 보았습니다`, `${WRONGS[e.kind]}. 현상금 조개돈 ${e.all}`)
        sound.caughtOut()
        break
      }
      case 'fled':
        if (!mine) break
        ui.hint('경비에게 등을 돌렸습니다. 현상금이 늘었습니다', 3.5)
        sound.caughtOut()
        break
      case 'truce':
        if (!mine) break
        ui.hint('약탈자들이 당분간은 건드리지 않습니다', 3.5)
        sound.promise()
        break
      case 'deal': {
        const q = this.person(e.who)
        if (!mine || !q) break
        sound.coins()
        if (e.loved || e.gift) fx.sparkle(q.x, q.y + 1.3, q.z, e.loved ? 16 : 7, C(e.loved ? 0xffb0bc : 0xfff0c0), 0.5)
        break
      }
      case 'task': {
        if (!mine) break
        const name = this.nameOf(e.who)
        if (!e.got) sound.promise()
        ui.log(e.got ? `${name}의 부탁 ${e.got} / ${e.n}` : `${name}의 부탁을 맡았습니다`, { skill: true, key: `task:${e.who}` })
        if (e.got === e.n) ui.hint(`${name}에게 알려 주러 가면 됩니다`, 3.5)
        break
      }
      case 'done': {
        const q = this.person(e.who)
        if (!mine || !q) break
        ui.news('부탁을 마쳤습니다', `${q.name}${josa(q.name, '이', '가')} 고마워합니다`)
        sound.coins()
        sound.promise()
        fx.sparkle(q.x, q.y + 1.3, q.z, 16, C(0xffe39a), 0.5)
        break
      }
      case 'join': {
        const name = mine ? this.nameOf(e.who) : ''
        if (!name) break
        if (e.on) sound.promise()
        ui.news(name, e.on ? '이제 함께 다닙니다' : '제 갈 길로 돌아갑니다')
        break
      }
      case 'duel': {
        const won = e.a === me.id
        if (!won && e.b !== me.id) break
        const name = this.nameOf(won ? e.b : e.a)
        if (e.on && ui.meet.page === 'mate') ui.meet.close()
        if (e.on) ui.news(`${name}${josa(name, '과', '와')} 겨루기`, '먼저 무릎 꿇는 쪽이 집니다. 죽지는 않습니다')
        else ui.news(won ? '이겼습니다' : '졌습니다', won ? `${name}${josa(name, '이', '가')} 손을 내밉니다` : `${name}의 솜씨가 한 수 위였습니다`)
        if (!e.on) this.foe = null
        sound.duel(e.on)
        break
      }
      case 'field': {
        const s = w.structs.get(e.id)
        houses.changed()
        if (!s || !this.near(s.x, s.z)) break
        if (e.k === 'sown') fx.dust(s.x, s.z, 5, EARTH, 0.4, 0.8)
        else fx.leaves(s.x, s.y + 0.4, s.z, 10, C(0xd9b04c), 0.9)
        if (e.k === 'eaten' && !s.own) ui.log('짐승이 밭을 뜯어 먹었습니다', { skill: true, key: 'eaten' })
        break
      }
      case 'line': {
        const p = this.person(e.by)
        if (p && this.near(e.x, e.z)) sound.line(e.x, e.z, Math.hypot(e.x - p.x, e.z - p.z))
        break
      }
      case 'bite':
        if (!this.near(e.x, e.z)) break
        fx.splash(e.x, w.tide(), e.z, 5, 0.5)
        if (mine) sound.bite(e.x, e.z)
        else sound.slip(e.x, e.z)
        break
      case 'slip':
        if (mine) this.pins.float('note', '놓쳤다', e.x, w.tide() + 0.8, e.z, 1, 0.6)
        if (this.near(e.x, e.z)) sound.slip(e.x, e.z)
        break
      case 'caught': {
        const p = this.person(e.by)
        if (!p || !this.near(e.x, e.z)) break
        const v = mine ? this.man : this.crowd.view(p.id)
        fx.splash(e.x, w.tide(), e.z, 12, 1.1)
        this.lines.leap(e.id, e.x, w.tide(), e.z, () => new THREE.Vector3(p.x, p.y + 1.1, p.z).add(new THREE.Vector3(Math.sin(p.dir) * 0.45, v?.high ?? 0, Math.cos(p.dir) * 0.45)), () => fx.sparkle(p.x + Math.sin(p.dir) * 0.45, p.y + 1.1, p.z + Math.cos(p.dir) * 0.45, 6, C(0xd8f4ff), 0.3))
        const rare = e.id === 'moonfish' || e.id === 'pearl'
        if (!mine) break
        sound.landed(e.x, e.z, rare)
        if (rare) ui.news(item(e.id).name, e.id === 'pearl' ? '조개 하나가 줄에 딸려 왔습니다' : '달빛을 머금은 고기가 올라왔습니다', this.icons.kind(e.id))
        break
      }
      case 'sold': {
        const s = w.structs.get(e.id)
        const name = this.nameOf(e.who)
        ui.log(`${name}${josa(name, '이', '가')} ${nameOf(e.stack)} ${e.stack.n}개를 사 갔습니다. 조개돈`, { icon: this.icons.kind('coin'), n: e.n })
        if (!s || !this.near(s.x, s.z)) break
        this.pins.float('note gold', `+${e.n}`, s.x, s.y + 1.9, s.z, 1.4, 0.8)
        sound.coins()
        break
      }
      case 'march':
        sound.horn()
        ui.log('멀리서 뿔피리 소리가 들립니다', { skill: true })
        break
      case 'bell':
        sound.bell(e.x, e.z)
        if (Math.hypot(e.x - me.x, e.z - me.z) < 110) ui.news('마을의 종이 울립니다', '약탈자들이 들이닥쳤습니다')
        break
      case 'news':
        // What one did oneself one knows already.
        if (e.to ? e.to === me.id : !e.text.includes(me.name)) ui.log(e.text, { skill: true, ...(e.to ? { key: e.key } : {}) })
        break
      case 'pin':
        if (e.pin.by !== me.id) ui.log(`${and(e.pin.name)} 마을 알림판에 쪽지를 꽂았습니다`, { skill: true })
        break
      case 'lock': {
        const s = w.structs.get(e.id)
        houses.changed()
        if (!mine && !this.near(e.x, e.z)) break
        sound.lock(e.k, mine ? undefined : e.x, mine ? undefined : e.z)
        if (!mine) break
        if (e.k === 'on') ui.hint(`자물쇠를 채웠습니다. 이제 당신만 열 수 있습니다`, 3.5)
        else if (e.k === 'slip') ui.hint('걸쇠가 미끄러졌습니다', 1.4)
        else if (e.k === 'snap') ui.hint(w.count(me, 'wire') ? '곁쇠가 부러졌습니다' : '마지막 곁쇠가 부러졌습니다', 2)
        else if (e.k === 'open') ui.hint('자물쇠가 열렸습니다. 곧 다시 잠깁니다', 3)
        if (e.k === 'open' && s) fx.dust(s.x, s.z, 3, EARTH, 0.3, 0.5)
        break
      }
      case 'gate':
        this.gates.burst(e.x, e.z, e.by === me.id)
        this.gates.burst(e.tx, e.tz, e.by === me.id)
        sound.gate(e.x, e.z, e.by === me.id)
        if (e.by === me.id) {
          this.snap = true
          this.hazy = 1.25
          this.found = null
        } else sound.gate(e.tx, e.tz, false)
        break
      case 'gloom':
        if (e.on) {
          ui.news('해가 뜨지 않는다', e.by === me.id ? '해를 품고 있던 것을 당신이 쓰러뜨렸습니다' : `${this.nameOf(e.by) || '누군가'}의 손에 해를 품고 있던 것이 쓰러졌습니다`)
          ui.log('사흘 동안 해가 뜨지 않습니다. 밤에 나오는 것들이 낮에도 나옵니다')
        } else ui.news('사흘 만에 해가 뜹니다', '어린 것이 언덕에서 첫 해를 들어 올렸습니다')
        sound.gloom(e.on)
        this.turnSky = 8
        break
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
      case 'painted': {
        houses.changed()
        if (!this.near(e.x, e.z)) break
        const y = e.on === 's' ? (w.structs.get(e.id)?.y ?? 0) + 1.3 : lvl(e.x, e.z) + (e.on === 'b' ? 2.4 : 1.2)
        this.drops(e.art, e.x, y, e.z, 16, 1.7)
        const title = w.pictures.get(e.art)?.name ?? ''
        if (!mine) {
          this.sound.pop()
          break
        }
        sound.made(e.q)
        ui.log(`‘${title}’${josa(title, '을', '를')} 그렸습니다`, { skill: true, key: `art:${e.art}` })
        if (e.q >= 2) ui.news(`‘${title}’`, e.q === 3 ? '붓끝에서 걸작이 나왔습니다' : '뛰어난 솜씨로 그려졌습니다')
        break
      }
      case 'hung':
        houses.changed()
        if (!this.near(e.x, e.z)) break
        if (e.on) sound.place(false)
        else sound.undo()
        break
      case 'admired': {
        const q = this.person(e.who)
        if (!q || !this.near(q.x, q.z) || houses.covered(q.x, q.z)) break
        if (e.how === 'love') this.pins.float('note love', '♥', q.x, q.y + 2.35, q.z, 1.3, 0.7)
        if (!e.n) break
        this.pins.float('note gold', `+${e.n}`, e.x, lvl(e.x, e.z) + 1.5, e.z, 1.4, 0.8)
        sound.coins()
        break
      }
      case 'flag':
        houses.changed()
        if (mine) {
          ui.news(`‘${w.pictures.get(e.art)?.name ?? ''}’`, `${this.nameOf(e.who)}의 사람들이 이 그림을 깃발로 올렸습니다`)
          sound.promise()
        }
        if (this.near(e.x, e.z)) this.drops(e.art, e.x, lvl(e.x, e.z) + 2.4, e.z, 20, 2)
        break
      case 'dyed':
        if (!mine) break
        sound.made(1)
        for (let i = 0; i < 14; i++) fx.add({ x: me.x, y: me.y + 1.1, z: me.z, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 2.4, life: 0.8, size: 0.3, grow: 1.6, color: C(e.color), a: 0.7, shape: SHAPE.puff, drag: 2 })
        break
      case 'roll': {
        const p = w.players.find((q) => q.id === e.by)
        if (!p || !this.near(p.x, p.z)) break
        sound.roll(p.x, p.z)
        this.kick(p.x, p.z, 7)
        break
      }
      case 'swing': {
        const p = w.players.find((q) => q.id === e.by)
        if (p && this.near(p.x, p.z)) sound.swing(p.x, p.z, p.gear.hand?.id, e.len * 0.42)
        break
      }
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
        if (e.on) this.fx.dust(e.x, e.z, 4, this.soil(e.x, e.z), 0.5, 1.2)
        break
      // Out on the water.
      case 'board':
        if (!this.near(e.x, e.z)) break
        sound.creak(e.x, e.z, 1)
        sound.step(e.on ? 'wood' : this.surface(e.x, e.z), e.x, e.z)
        if (mine && e.on && e.id === WHALE) {
          sound.spout(e.x, e.z)
          if (this.first('ride')) ui.news('섬고래의 등', '누르는 곳으로 데려다줍니다. 원하면 어느 섬으로든')
        } else if (mine && e.on && me.helm && this.first('helm')) ui.hint('누르는 곳으로 배가 갑니다. 뭍을 누르면 배를 대고 내립니다', 4.5)
        break
      case 'launch':
        if (!this.near(e.x, e.z)) break
        sound.plunge(e.x, e.z, 1.3)
        fx.fountain(e.x, e.z, 2.2)
        break
      case 'bump': {
        if (!this.near(e.x, e.z)) break
        sound.knock(e.x, e.z, clamp(e.n / 8))
        fx.fountain(e.x, e.z, 1.2)
        if (me.aboard === e.id) this.stage.shake = Math.max(this.stage.shake, clamp(e.n / 11, 0.3, 0.8))
        break
      }
      case 'cracked': {
        if (!this.near(e.x, e.z)) break
        const b = w.boats.get(e.id)
        this.boats.crack(e.id)
        this.hurtOf.set(e.id, this.clock)
        sound.knock(e.x, e.z, clamp(e.n / 40, 0.1, 1))
        const y = w.tide() + (b ? HULLS[b.kind].deck : 0.4)
        fx.chips(e.x, y + 0.3, e.z, 5 + Math.min(12, e.n / 3), C(0xb08054), Math.random() * 6.283, 3.4)
        if (b && e.n >= 3) this.pins.float(me.aboard === e.id ? 'dmg me' : 'dmg', `${me.aboard === e.id ? '-' : ''}${Math.round(e.n)}`, e.x, y + (b.kind === 'sail' ? 2.6 : 1.4), e.z, 1)
        if (me.aboard === e.id) this.stage.shake = Math.max(this.stage.shake, clamp(0.2 + e.n / 60, 0, 0.8))
        break
      }
      case 'sunk':
        this.boats.sink(e.id, !!e.calm)
        if (!this.near(e.x, e.z)) break
        if (e.calm) {
          sound.undo()
          sound.plunge(e.x, e.z, 0.5)
          fx.fountain(e.x, e.z, 1.2)
          break
        }
        sound.sunk(e.x, e.z)
        fx.fountain(e.x, e.z, 3.6)
        fx.chips(e.x, w.tide() + 0.8, e.z, 22, C(0xb08054), 0, 5)
        this.stage.shake = Math.max(this.stage.shake, 0.7)
        break
      case 'swim':
        if (!this.near(e.x, e.z)) break
        sound.plunge(e.x, e.z, e.on ? 0.55 : 0.25)
        if (e.on) fx.fountain(e.x, e.z, 0.6)
        break
      case 'spout': {
        const d = Math.hypot(e.x - me.x, e.z - me.z)
        if (d > 130) break
        sound.spout(e.x, e.z)
        if (e.sad) fx.fountain(e.x, e.z, 5)
        else if (this.near(e.x, e.z)) fx.blow(e.x, e.z)
        if (d < 70 && this.first('whale')) ui.news('섬고래', '등에 숲을 인 고래가 숨을 쉬러 올라왔습니다')
        break
      }
      case 'cross':
        if (!mine) break
        sound.read()
        ui.news('보물 지도', '지도에 붉은 표시가 하나 생겼습니다', this.icons.kind('chart'))
        break
      case 'dug': {
        if (!this.near(e.x, e.z)) break
        const y = lvl(e.x, e.z)
        sound.hoard()
        fx.dust(e.x, e.z, 14, this.soil(e.x, e.z), 0.9, 2)
        fx.sparkle(e.x, y + 0.7, e.z, 30, C(0xffd668), 0.8)
        this.stage.shake = Math.max(this.stage.shake, 0.3)
        if (mine) ui.news('숨겨진 궤짝', '누군가 표시해 둔 자리가 맞았습니다')
        break
      }
      case 'land':
        // Whatever stands over there can be seen now.
        houses.changed()
        nodes.dirty = true
        break
      case 'dice':
        if (!mine) break
        sound.dice(e.won)
        ui.dice(e.mine, e.his, this.nameOf(e.who))
        break
    }
  }
  /** Whether this is the first time. */
  private first(what: string): boolean {
    if (this.known.has(what)) return false
    this.known.add(what)
    return true
  }
  private person(id: string) {
    return this.w.players.find((q) => q.id === id)
  }
  private nameOf(id: string) {
    return this.person(id)?.name ?? '누군가'
  }
  /** What is seen and heard of one stroke of everyday work. */
  private toil(p: Player) {
    const a = p.act
    const { fx, sound } = this
    if (a.k === 'mime') return sound.clap(p.x, p.z)
    if (a.k !== 'toil') return
    sound.toil(a.what, p.x, p.z)
    const far = { hoe: 1.15, sow: 0.7, reap: 0.7, stoke: 0.9, stir: 0.85 }[a.what as string] ?? 0.6
    const [x, z] = [p.x + Math.sin(p.dir) * far, p.z + Math.cos(p.dir) * far]
    if (a.what === 'paint') return this.drops(a.art!, x, p.y + (a.low ? 0.25 : 1.25), z, 2, 0.5)
    if (a.what === 'forge') {
      fx.impact(x, p.y + 0.92, z, 0xffcf7a)
      for (let i = 0; i < 4; i++) fx.add({ x, y: p.y + 0.95, z, vx: (Math.random() - 0.5) * 2.6, vy: 1 + Math.random() * 1.8, vz: (Math.random() - 0.5) * 2.6, life: 0.5, size: 0.07, grow: 0.3, color: C(0xffa63c), shape: SHAPE.dot, add: true, lit: true, grav: 7 })
    } else if (a.what === 'hoe') fx.chips(x, p.y + 0.06, z, 5, C(0x8a5f49), p.dir + Math.PI, 1.6)
    else if (a.what === 'sow') for (let i = 0; i < 5; i++) fx.add({ x: p.x + Math.sin(p.dir) * 0.4, y: p.y + 1.05, z: p.z + Math.cos(p.dir) * 0.4, vx: Math.sin(p.dir + (Math.random() - 0.5) * 1.6) * 1.6, vy: 0.7 + Math.random() * 0.6, vz: Math.cos(p.dir + (Math.random() - 0.5) * 1.6) * 1.6, life: 0.55, size: 0.065, color: C(0xe8c46a), shape: SHAPE.dot, grav: 6 })
    else if (a.what === 'reap') fx.leaves(x, p.y + 0.4, z, 3, C(0xd9b04c), 0.3)
    else if (a.what === 'stoke') for (let i = 0; i < 4; i++) fx.add({ x, y: p.y + 0.5, z, vx: (Math.random() - 0.5) * 0.7, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 0.7, life: 0.9, size: 0.07, grow: 0.3, color: C(0xff8a3a), shape: SHAPE.dot, add: true, lit: true, drag: 1 })
    else if (a.what === 'stir') fx.add({ x, y: p.y + 0.75, z, vy: 0.6, life: 1.1, size: 0.3, grow: 2, color: C(0xfff4e4), a: 0.3, shape: SHAPE.puff, drag: 0.6 })
  }
  /** Drops of paint in the colours of a drawing. */
  private drops(art: string, x: number, y: number, z: number, n: number, k = 1) {
    const pal = gallery.open(art) ? gallery.shown(art)?.pal : undefined
    for (let i = 0; i < n; i++) this.fx.add({ x, y: y + (Math.random() - 0.3) * 0.5, z, vx: (Math.random() - 0.5) * 1.5 * k, vy: 0.3 + Math.random() * 1.1 * k, vz: (Math.random() - 0.5) * 1.5 * k, life: 0.55 + Math.random() * 0.3, size: 0.05 + Math.random() * 0.05, grow: 0.5, color: C(pal?.length ? pal[Math.floor(Math.random() * pal.length)] : 0xd9b27c), shape: SHAPE.dot, drag: 0.6, grav: 6 })
  }
  /** One pull of the arms through the water. */
  private stroked(p: Player) {
    this.sound.stroke(p.x, p.z)
    const level = this.w.tide() + 0.03
    const c = C(0xe8fbff)
    const [s, k] = [Math.sin(p.dir), Math.cos(p.dir)]
    // One arm after the other throws up a little water, and the shoulders push a slow wave aside.
    const side = ++this.strokes % 2 ? 0.42 : -0.42
    const [x, z] = [p.x + s * 0.75 + k * side, p.z + k * 0.75 - s * side]
    for (let i = 0; i < 5; i++) this.fx.add({ x, y: level, z, vx: s * 0.5 + (Math.random() - 0.5) * 1.2, vy: 0.9 + Math.random() * 1.1, vz: k * 0.5 + (Math.random() - 0.5) * 1.2, life: 0.35 + Math.random() * 0.2, size: 0.07 + Math.random() * 0.08, color: c, a: 0.8, shape: SHAPE.dot, grav: 8 })
    this.fx.add({ x, y: level, z, life: 0.9, size: 0.25, grow: 3, color: c, a: 0.3, shape: SHAPE.puff, flat: true })
    if (this.strokes % 3 === 0) this.fx.add({ x: p.x, y: level, z: p.z, life: 2.6, size: 0.8, grow: 3.4, color: c, a: 0.16, shape: SHAPE.ring, flat: true })
  }
  private asleep = false
  private lies = false
  private later: (() => void) | null = null
  /** Close enough to be seen or heard. */
  private near(x: number, z: number) {
    return Math.hypot(x - this.stage.focus.x, z - this.stage.focus.z) < this.stage.radius + 6
  }

  /** Everything one sees, hears and feels of a blow. */
  private wound(e: Extract<Ev, { t: 'hurt' }>) {
    const { w, me } = this
    if (!me || !this.near(e.x, e.z)) return
    const b = w.body(e.who)
    const tall = !b || isPerson(b) ? 1.8 : SPECIES[b.sp].tall * (0.5 + 0.5 * b.age)
    const y = levelAt(w, e.x, e.z)
    const src = e.by === undefined ? undefined : w.body(e.by)
    const heavy = e.kind !== 'hit' && e.kind !== 'bleed' && !e.dot
    const mine = e.by === me.id || (!!src && !isPerson(src) && src.owner === me.id)
    const atMe = e.who === me.id
    this.hurtOf.set(e.who, this.clock)
    if (typeof e.who === 'string' && !atMe) this.crowd.hurt(e.who)
    this.bang.hurt(e.x, y + tall * 0.58, e.z, e.kind, heavy, src && src !== b ? src : undefined)
    // Numbers: large and golden for one's own heavy blows, red for what one takes.
    const kind = e.dot ? 'dot' : heavy ? 'big' : ''
    if (atMe) this.pins.float(`dmg me ${kind}`, `-${e.n}`, e.x, y + 2.1, e.z, e.dot ? 0.8 : 1.15)
    else if (mine) this.pins.float(`dmg ${kind} ${e.kind}`, String(e.n), e.x, y + tall * 0.8 + 0.4, e.z, e.dot ? 0.8 : heavy ? 1.25 : 1)
    else this.pins.float('dmg far', String(e.n), e.x, y + tall * 0.8 + 0.4, e.z, 0.8)
    if (e.dot) return
    this.sound.hit(e.x, e.z, atMe, heavy, e.kind)
    if (atMe) {
      this.lastHurt = this.clock
      this.ui!.hurt(e.n / 60)
      this.stage.shake = Math.max(this.stage.shake, clamp(0.25 + e.n / 40, 0, 0.9))
      if (heavy) this.stall = Math.max(this.stall, 0.07)
      if (src && !this.foe) this.foe = { id: src.id, at: this.clock }
    } else if (mine) {
      this.foe = { id: e.who, at: this.clock }
      this.stage.shake = Math.max(this.stage.shake, heavy ? 0.42 : 0.16)
      this.stall = Math.max(this.stall, heavy ? 0.075 : 0.022)
    }
  }
  /** Whose life is shown at the top. */
  private facing(): Body | null {
    const { w, me } = this
    if (!me) return null
    if (this.boss !== null) {
      const b = w.body(this.boss)
      if (b && b.hp > 0 && Math.hypot(b.x - me.x, b.z - me.z) < 34) return b
      if (!b) this.boss = null
    }
    const over = this.found && this.mouse.over && !coarse ? this.bodyAt(this.found) : null
    const plain = (b: Body) => isPerson(b) || !b.guise
    if (over && plain(over)) return over
    if (this.foe) {
      const b = w.body(this.foe.id)
      if (b && !plain(b)) return null
      if (b && b.hp > 0 && this.clock - this.foe.at < 9 && Math.hypot(b.x - me.x, b.z - me.z) < 24) return b
      this.foe = null
    }
    return null
  }

  private surface(x: number, z: number): Surface {
    const w = this.w
    const f = w.floorAt(x, z)
    if (f) return f.mat === 'stone' || f.mat === 'sandstone' ? 'stone' : 'wood'
    if (w.terrain.deep(x, z)) return levelAt(w, x, z) > w.tide() ? 'wood' : 'water'
    if (w.wet(x, z) > 0.06) return 'water'
    const b = w.terrain.biome(x, z)
    if (b === 'ice') return 'ice'
    if (b === 'snow' || b === 'taiga' || (b === 'beach' && w.terrain.at(x, z)?.id === 'snow')) return 'snow'
    if (b === 'beach' || b === 'dune') return 'sand'
    if (b === 'rock' || b === 'ruins' || b === 'mesa' || b === 'quay') return 'stone'
    return b === 'canyon' || b === 'spring' || w.terrain.trailAt(x, z) < 1.6 ? 'dirt' : 'grass'
  }
  /** The colour of what is kicked up here. */
  private soil(x: number, z: number): THREE.Color {
    const l = this.w.terrain.at(x, z)?.id
    return l === 'red' ? RED : l === 'snow' ? SNOW : l === 'mist' ? VIOLET : EARTH
  }
  /** Dust, sand or water thrown up by feet. */
  private kick(x: number, z: number, n: number) {
    const s = this.surface(x, z)
    if (s === 'water') this.fx.splash(x, this.w.tide(), z, n, 0.8)
    else if (s === 'sand') this.fx.dust(x, z, n, this.sand(x, z), 0.42, 0.9)
    else if (s === 'snow') this.fx.dust(x, z, n, SNOW, 0.36, 0.8)
    else if (s === 'dirt') this.fx.dust(x, z, n, this.soil(x, z), 0.42, 0.9)
    else if (s === 'grass' && n > 3) this.fx.leaves(x, this.w.groundY(x, z) + 0.2, z, n, C(this.w.terrain.at(x, z)?.id === 'mist' ? 0x6f7ce8 : 0xaaa850), 0.3)
  }
  private sand(x: number, z: number): THREE.Color {
    const l = this.w.terrain.at(x, z)?.id
    return l === 'red' ? RED : l === 'mist' ? C(0xcbb6ee) : SAND
  }
  /** On the misty island the ground lights up where somebody has put a foot. */
  private tread(x: number, z: number, big = 1) {
    const { w, fx } = this
    if (w.terrain.over(x, z)?.id !== 'mist' || w.floorAt(x, z) || w.wet(x, z) > 0.06) return
    const k = 0.35 + 0.65 * this.stage.dark
    const y = w.groundY(x, z)
    fx.add({ x, y: y + 0.05, z, life: 1.3, size: 0.24 * big, grow: 3.2, color: C(0x5fd2ff), a: 0.5 * k, shape: SHAPE.ring, flat: true, add: true, lit: true })
    for (let i = 0; i < 3; i++) fx.add({ x: x + (Math.random() - 0.5) * 0.5 * big, y: y + 0.08, z: z + (Math.random() - 0.5) * 0.5 * big, vx: (Math.random() - 0.5) * 0.5, vy: 0.3 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.5, life: 0.8 + Math.random() * 0.8, size: 0.05 + Math.random() * 0.08, color: C(i ? 0x7fe4ff : 0xd8a8ff), a: 0.9 * k, shape: SHAPE.dot, add: true, lit: true, rise: 0.25 })
  }

  // ---------------------------------------------------------------------- a frame

  private loop(t: number) {
    requestAnimationFrame((q) => this.loop(q))
    if (document.hidden || this.taken) return
    this.frame(t, false)
  }
  /** Lets the world go on for a moment, here or as it is told of from where it does. */
  private live(dt: number): Ev[] {
    const { w, visit, door } = this
    door.tick(dt)
    if (visit) {
      visit.look(this.ui!.inside)
      visit.tick(dt)
      if (visit.state === 'gone') this.lost()
      return w.events.splice(0)
    }
    const { hearth } = door
    hearth?.hear(dt)
    for (let left = dt; left > 1e-4; left -= 0.034) w.tick(Math.min(left, 0.034))
    const events = w.events.splice(0)
    hearth?.tell(dt, events)
    return events
  }
  /** What has been told of the island one visits, and is not drawn again by itself. */
  private catchUp() {
    const { visit } = this
    if (!visit) return
    const { stale } = visit
    if (stale.nodes) this.nodes.dirty = true
    if (stale.structs) this.houses.changed()
    if (stale.floors) this.scenery.floors()
    stale.nodes = stale.structs = stale.floors = false
    if (!visit.jumped) return
    visit.jumped = false
    this.snap = true
  }
  /** Nobody looks at this window, but others may be here whose island this is, or whose guest one is. */
  private unseen() {
    const { me, visit, door } = this
    if (!document.hidden || !this.playing || !me || this.taken) return
    const now = performance.now()
    const dt = clamp((now - this.dozed) / 1000, 0, 1.5)
    this.dozed = now
    if (this.keep) {
      this.away = door.hearth?.guests.size ? 0 : this.away + dt
      if (this.away > DOZE) return this.doze()
    } else if (!visit && !door.hearth?.guests.size) {
      // Only listens for a knock.
      door.tick(dt)
      door.hearth?.hear(dt)
      return
    }
    // Whoever is not at the keys comes to no harm at home.
    const { food, warm, breath, hp } = me
    if (!visit) me.safe = Math.max(me.safe, 2)
    for (const e of this.live(dt)) if (e.t === 'came' || e.t === 'personGone' || e.t === 'animalGone' || (e.t === 'speak' && !this.person(e.who)?.mind)) this.happen(e)
    if (!visit && me.dead <= 0) Object.assign(me, { food, warm, breath, hp: Math.max(hp, me.hp) })
  }
  /** Back at the window: everything is looked at anew. */
  private awake() {
    if (!this.playing) return
    this.away = 0
    this.nodes.dirty = true
    this.houses.changed()
    this.scenery.floors()
    this.catchUp()
    this.snap = true
  }
  /** The island one was visiting cannot be reached any more. */
  private lost() {
    if (this.leaving || this.taken) return
    if (this.all) {
      this.curtain('섬이 손에서 손으로 넘어가고 있습니다', '여기 있던 누군가가 이어받으면 하던 곳에서 이어집니다.')
      return this.whenSeen(() => this.leave(this.hand()))
    }
    this.taken = true
    this.sound.suspend(true)
    const { id, name } = this.from.visit!
    const barred = this.visit!.why === 'barred'
    const again = h('button', { class: 'go', hidden: barred, onclick: () => this.leave(this.hand()) }, '다시 건너가기')
    const text = h('p')
    const look = () => {
      const open = this.door.isles().some((i) => i.id === id)
      again.disabled = !open
      text.textContent = barred ? '가진 것과 익힌 것은 그 섬에 남아 있습니다.' : open ? '섬은 아직 열려 있습니다.' : `${and(name)} 섬을 닫았거나 연결이 끊어졌습니다. 다시 열리면 건너갈 수 있습니다.`
    }
    look()
    setInterval(look, 700)
    document.getElementById('app')!.append(h('div', { id: 'taken' }, h('b', null, barred ? `${and(name)} 당신을 섬에서 내보냈습니다` : `${name}의 섬에서 멀어졌습니다`), text, h('div', { class: 'line' }, again, h('button', { class: barred ? 'go' : 'soft', onclick: () => this.leave({ on: true }) }, '내 섬으로 돌아가기'))))
  }
  private frame(t: number, first: boolean) {
    const dt = this.last ? clamp((t - this.last) / 1000, 0, 0.12) : 0.016
    this.last = t
    this.step(dt, first)
    if (this.playing && this.settings.auto && !first) this.tune(dt)
  }
  /** Goes on with what is still to be made ready, for a few milliseconds. */
  private chore(ms: number) {
    const until = performance.now() + ms
    while (this.chores.length && performance.now() < until) if (this.chores[0].next().done) this.chores.shift()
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
    const real = dt
    // A heavy blow holds everything still for a blink, so that it is felt.
    if (this.stall > 0) {
      const held = Math.min(dt, this.stall)
      this.stall -= held
      dt = dt - held + held * 0.06
    }
    this.clock += dt
    U.uTime.value = this.clock
    if (this.playing && me) {
      this.control()
      // Where others are about, the world itself never holds still.
      const events = this.live(this.visit || this.door.hearth?.guests.size ? real : dt)
      this.catchUp()
      for (const e of events) {
        if (!this.visit) this.happen(e)
        else try {
          this.happen(e)
        } catch (err) {
          // Told by another screen: one odd thing must not stop the rest.
          console.debug('event', e.t, err)
        }
      }
      if (this.later && me.heat <= 0 && me.dead <= 0) {
        this.later()
        this.later = null
      }
    }

    this.boats.update(dt, st.focus, st.radius, st.dark)
    // The person.
    const p = this.playing ? me : null
    const here = p ?? { x: SPAWN.x, z: SPAWN.z, y: w.groundY(SPAWN.x, SPAWN.z), dir: 0, speed: 0, act: { k: 'idle' as const }, gear: { hand: null, body: null, head: null, back: null, pack: null }, dead: 0 }
    const old = !this.playing && me && !this.fresh ? me : null
    const spot = old ? { ...here, x: me!.x, z: me!.z, y: w.groundY(me!.x, me!.z), gear: me!.gear } : here
    if (man) {
      const ride = p?.ride ?? null
      const seat = ride ? this.beasts.carry(snap ? 0.5 : dt, ride, p!.y, p!) : null
      man.update(snap ? 0.5 : dt, { seat, view: st.yaw, chair: !!p && onChair(w, p), swim: !!p?.swim, helm: p && this.boats.helm(p), warm: p?.warm, x: spot.x, y: spot.y + (p ? this.boats.lift(p) : 0), z: spot.z, dir: this.playing ? spot.dir : st.yaw + 0.25, speed: spot.speed, act: spot.act, gear: spot.gear, dead: spot.dead, wet: p?.aboard ? 0 : w.wet(spot.x, spot.z), hurt: Math.max(0, 1 - (this.clock - this.lastHurt) * 4), auras: p?.auras, ready: !!p && p.heat > 0, thrown: !!p && w.shots.some((s) => s.by === p.id && (s.k === 'axe' || s.k === 'spear')) })
      const beat = ride ? this.beasts.at(ride.id)!.steps + 0.5 : man.steps
      if (beat !== this.steps) {
        this.steps = beat
        if (p?.swim) this.stroked(p)
        else {
          const s = this.surface(spot.x, spot.z)
          this.sound.step(s, spot.x, spot.z)
          if (spot.speed > 3.5 || s === 'water') this.kick(spot.x, spot.z, 2)
          if (s === 'sand' || s === 'snow') this.fx.footprint(spot.x, spot.z, spot.dir, beat % 2 < 1)
          this.tread(spot.x, spot.z, p?.ride ? 2 : 1)
        }
      }
    }

    if (p) {
      const s = strokeOf(p.act)
      if (s > this.stroke && s >= 0) this.toil(p)
      this.stroke = s
    }

    // Asleep or gone: the picture darkens and opens again elsewhere.
    if (p) {
      if (p.act.k === 'sleep' && !this.asleep) {
        this.asleep = true
        this.ui!.veil(true, '', '', true)
      }
      // The night only passes at once when everybody sleeps.
      const lies = p.act.k === 'sleep' && p.act.t > p.act.len + 0.4
      if (lies !== this.lies) {
        this.lies = lies
        if (lies) this.ui!.veil(true, '누워서 쉽니다', '깨어 있는 사람이 있어 밤이 그대로 흐릅니다. 아무 데나 누르면 일어납니다.')
      }
      if (this.asleep && p.dead <= 0 && p.act.k !== 'sleep') {
        this.asleep = false
        this.ui!.veil(false)
        this.sound.wake()
        this.snap = true
      }
    }

    // Camera.
    const focus = new THREE.Vector3(spot.x, spot.y + (this.high = lerp(this.high, p?.ride ? (SPECIES[p.ride.sp].tall > 3 ? 1.9 : 0.9) : p?.helm === 'sail' ? 0.8 : p?.helm === 'whale' ? 1.4 : p?.swim ? 0.7 : 0, 1 - Math.exp(-dt * 3))), spot.z)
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
    } else {
      if (this.zoomIn > 0) this.zoomIn -= dt
      // Closer to whoever one talks to, with both of them above the window.
      const q = this.ui!.meet.page && this.ui!.meet.page !== 'pocket' ? this.ui!.meet.who : null
      // Out on the water one wants to see what is coming.
      const deck = p && boatOf(w, p)
      st.leanTo = q ? 0.72 : deck ? { raft: 1.15, sail: 1.5, whale: 1.75 }[deck.kind] : 1
      if (deck?.kind === 'whale') {
        // One stands far ahead on it. When the tail comes down one wants to see that too.
        const big = p?.act.k === 'cast' && p.act.art === 'fluke'
        if (big) st.leanTo = 2.3
        this.back = lerp(this.back, big ? 0.9 : 0.3, 1 - Math.exp(-dt * 4))
        focus.x = lerp(focus.x, deck.x, this.back)
        focus.z = lerp(focus.z, deck.z, this.back)
      }
      let red: Boat | null = null
      if (deck && p && w.parley?.who === p.id) for (const b of w.boats.values()) if (b.own === 'pirate' && Math.hypot(b.x - p.x, b.z - p.z) < 30) red = b
      const k = red && !q && p ? 0.45 * Math.min(1, 14 / Math.hypot(red.x - p.x, red.z - p.z)) : 0
      if (k) st.leanTo = Math.max(st.leanTo, 1.8)
      for (const c of ['x', 'z'] as const) {
        this.aside[c] = lerp(this.aside[c], k ? (red![c] - p![c]) * k : 0, 1 - Math.exp(-dt * 1.8))
        focus[c] += this.aside[c]
      }
      if (q) {
        const down = st.camera.aspect > 1 ? 1.5 : 2.2
        focus.x += (q.x - spot.x) * 0.5 + Math.sin(st.yaw) * down
        focus.z += (q.z - spot.z) * 0.5 + Math.cos(st.yaw) * down
      }
    }
    const out = this.playing && me ? me : null
    this.weather.update(dt, out ? w.sky(out.x, out.z) : CALM, out ? w.terrain.over(out.x, out.z)?.id ?? null : null, w, st, this.scenery, this.fx, this.houses.inside, snap || this.snap)
    const hour = this.playing ? this.skyHour(dt, snap || this.snap) : this.titleHour
    st.paintHour(hour)
    st.update(this.zoomIn > 0 ? dt * 0.34 : dt, focus, snap || this.snap)
    const jumped = this.snap
    this.snap = false

    // Everything around.
    const f = st.focus
    const R = st.radius
    this.scenery.update(spot.x, spot.z, snap || jumped, p ? beyond(w, p) : null)
    if (p) this.gates.update(dt, p, f, R, st.dark)
    this.hazy = Math.max(0, this.hazy - dt * 0.62)
    const haze = Math.max(smoothstep(0, 1, this.hazy), p && !p.dead ? this.gates.near * 0.42 : 0)
    this.haze.style.opacity = haze < 0.005 ? '0' : haze.toFixed(3)
    if (this.playing) this.chore(2.5)
    const { decor } = this.scenery.now
    decor.see(f.x, f.z, R)
    this.nodes.update(dt, f, R)
    gallery.tick()
    this.houses.openChest = this.ui?.openChest ?? -1
    this.houses.update(dt, spot, f, R, st.yaw, st.dark)
    this.beasts.update(dt, f, R + 4, st.dark)
    this.crowd.update(dt, f, R, p, (q) => q.heat > 0 || (q.mind?.foe ?? null) !== null)
    if (this.playing && me) {
      this.bang.lifts.clear()
      if (man && man.high > 0.02) this.bang.lifts.set(me.id, me.y + man.high)
      for (const q of w.players) {
        const v = q === me ? null : this.crowd.view(q.id)
        if (v && v.high > 0.02) this.bang.lifts.set(q.id, q.y + v.high)
      }
      this.bang.update(dt, f, R, (by) => {
        const b = w.body(by)
        return by === me.id || (!!b && !hostile(w, b, me))
      }, (b) => b.auras.some((a) => a.k === 'hidden') && b !== me, (b) => (b === me ? man : isPerson(b) ? this.crowd.view(b.id) : null)?.tip.getWorldPosition(this.tipAt) ?? null)
      if (this.bang.shake > 0) {
        st.shake = Math.max(st.shake, this.bang.shake)
        this.bang.shake = 0
      }
    }
    const level = w.tide()
    const anglers: Angler[] = []
    if (this.playing) for (const q of w.players) if (q.act.k === 'fish' && !q.dead) {
      const v = q === me ? man : this.crowd.view(q.id)
      if (v) anglers.push({ act: q.act, tip: v.tip.getWorldPosition(new THREE.Vector3()) })
    }
    this.lines.update(dt, anglers, level, st.camera.position, this.clock)
    for (const { act: a } of anglers) if (a.t > 0 && Math.floor((this.clock - dt) * 0.8 + a.x) !== Math.floor(this.clock * 0.8 + a.x)) this.fx.add({ x: a.x, y: level + 0.03, z: a.z, life: 1.5, size: 0.24, grow: 3.4, color: C(0xe8fbff), a: 0.4, shape: SHAPE.ring, flat: true })
    const { water } = this.scenery
    water.uniforms.uLevel.value = level
    water.mesh.position.set(f.x, level, f.z)
    water.uniforms.uLight.value.copy(st.waterLight)
    this.boats.light.value.copy(st.waterLight)
    decor.update(dt, st.waterLight, st.dark, hour)
    decor.level.value = this.nodes.level.value = this.beasts.level.value = level
    this.fx.light.value.copy(st.waterLight)
    uFeet.value.set(spot.x, spot.z, 0)
    // Everybody who carries a flame, and everybody who shines without one.
    const torches: THREE.Vector3[] = []
    const shine: Light[] = []
    if (man?.torch) torches.push(man.tip.getWorldPosition(new THREE.Vector3()))
    if (this.playing) for (const q of w.players) {
      const v = q === me ? man : Math.hypot(q.x - f.x, q.z - f.z) < R + 4 ? this.crowd.view(q.id) : null
      if (!v || q.dead) continue
      if (v.torch && q !== me && torches.length < 4) torches.push(v.tip.getWorldPosition(new THREE.Vector3()))
      const [x, y, z] = v.group.position.toArray()
      if (q.gear.head?.id === 'crown') shine.push({ x, y: y + 1.95, z, kind: 'lamp', k: 0.95, halo: 0.42, id: -3000 })
      else if (q.auras.some((a) => a.k === 'glow')) shine.push({ x, y: y + 1, z, kind: 'glow', halo: 0, id: -3000 })
      else if (moonDyed(q.gear.body) || moonDyed(q.gear.back)) shine.push({ x, y: y + 1, z, kind: 'glow', k: 0.45, halo: 0, id: -3000 })
    }
    this.fx.update(dt, f, R, st.dark, [...this.houses.lights, ...this.boats.lights, ...this.beasts.lights, ...this.gates.lights, ...shine], torches)
    // In a fight one has to see who is coming.
    this.over = lerp(this.over, p && (p.heat > 0 || this.foe) ? 6 : p?.aboard ? 3.4 : 2.4, 1 - Math.exp(-dt * 3))
    st.hole(new THREE.Vector3(spot.x, spot.y + 1, spot.z), this.playing ? 1.7 : 0.01, this.playing ? this.over : 0.01)

    if (this.playing && me) {
      this.point()
      this.labels(dt)
      this.ui!.update(dt, me.dead)
      this.ui!.bars.update(dt, this.facing())
      this.sound.ambience(dt, {
        x: me.x, z: me.z, yaw: st.yaw, sea: Math.max(0, w.terrain.coastal(me.x, me.z) - 5), high: smoothstep(3, 9, me.y),
        fall: Math.hypot(me.x - LAKE.x, me.z - (LAKE.z - LAKE.rz)), fire: Math.min(99, ...this.houses.lights.filter((l) => l.kind === 'fire' || l.kind === 'furnace').map((l) => Math.hypot(l.x - me.x, l.z - me.z))), dark: st.dark, indoors: this.houses.inside,
        fight: this.boss !== null ? 1.6 : me.dead > 0 ? 0 : me.heat > 0 && this.foe ? 0.8 : 0,
        land: w.terrain.over(me.x, me.z)?.id ?? null, sky: w.sky(me.x, me.z), gate: this.gates.far, boat: me.helm === 'sail' || boatOf(w, me)?.kind === 'sail' ? 1 : me.aboard === null || me.aboard === WHALE ? 0 : 0.5,
      })
      this.saveDue -= dt
      if (this.saveDue < 0) {
        this.saveDue = 10
        this.save()
      }
    }
    // While one draws, what lies behind the sheet is only looked after now and then.
    this.veiled = this.ui?.drawing ? this.veiled + dt : 9
    if (this.veiled < 0.4) return
    this.veiled = 0
    st.draw()
  }
  private veiled = 0

  /** Names, bars and speech over heads. */
  private labels(dt: number) {
    const { w, pins, stage: st } = this
    const me = this.me!
    pins.begin(st.camera, canvas.clientWidth, canvas.clientHeight)
    const lying = me.act.k === 'sleep' || me.act.k === 'wake' || me.dead > 0
    const top = me.y + (me.ride ? (SADDLE[me.ride.sp] ?? 3.75) : 2.08)
    if (this.settings.names && !lying && st.dist < 32) pins.hold('me', 'tag', me.x, top, me.z, `${me.name}\n${titleOf(me.skills)}`)
    const a = me.act
    if (a.k === 'craft') pins.hold('making', 'life make', me.x, top + (this.settings.names ? 0.72 : 0.05), me.z, '', a.t / a.len)
    if (a.k === 'fish' && a.t >= a.bite && a.t < a.bite + WINDOW) pins.hold('bite', 'bite', a.x, w.tide() + 0.75, a.z, '!')
    if (a.k === 'work' && a.tool !== 'hand') {
      const n = w.nodes.get(a.id)
      if (n && !n.gone) pins.hold('node', 'life node', n.x, w.groundY(n.x, n.z) + (NODES[n.kind].tool === 'pick' ? 1.9 : 2.3), n.z, '', n.hp / NODES[n.kind].hp)
    }
    for (const q of w.animals) {
      const max = maxHp(q)
      if (!SPECIES[q.sp].boss && !q.guise && ((q.hp < max - 0.5 && this.clock - (this.hurtOf.get(q.id) ?? -99) < 8) || q.foe === me.id)) pins.hold(`a${q.id}`, q.owner === me.id ? 'life own' : 'life', q.x, levelAt(w, q.x, q.z) + SPECIES[q.sp].tall + 0.45, q.z, '', q.hp / max)
    }
    for (const b of w.boats.values()) if (b.id !== me.aboard && this.clock - (this.hurtOf.get(b.id) ?? -99) < 9) pins.hold(`b${b.id}`, b.own === me.id ? 'life own hull' : 'life hull', b.x, w.tide() + (b.kind === 'sail' ? 3.4 : 1.6), b.z, '', b.hp / HULLS[b.kind].hp)
    for (const q of w.players) {
      if (q === me || !this.crowd.view(q.id) || q.dead) continue
      const y = q.y + 2.06 + (this.crowd.view(q.id)?.high ?? 0) + (q.act.k === 'sleep' ? -1.25 : onChair(w, q) ? -0.45 : q.act.k === 'sit' ? -0.7 : 0)
      const foe = hostile(w, q, me)
      const far = Math.hypot(q.x - me.x, q.z - me.z)
      const near = far < 17
      const hot = (q.mind?.foe ?? null) !== null || q.hp < maxHp(q) - 1
      // Those who play are known by more than their trade.
      if (!q.mind) {
        const price = q.deeds.bounty >= WANTED
        if (this.settings.names || foe) pins.hold(`p${q.id}`, foe ? 'tag foe' : price ? 'tag foe mate' : 'tag mate', q.x, y + (hot ? 0.17 : 0) + (q.ride ? (SADDLE[q.ride.sp] ?? 3.75) - 2.08 : 0), q.z, `${q.name}\n${price ? `수배, 조개돈 ${q.deeds.bounty}` : rank(q)}`)
        if (hot) pins.hold(`l${q.id}`, foe ? 'life' : 'life own', q.x, y, q.z, '', q.hp / maxHp(q))
        continue
      }
      if (near && (this.settings.names || foe)) pins.hold(`p${q.id}`, foe ? 'tag foe' : 'tag', q.x, y + (hot ? 0.17 : 0), q.z, far < 8 && q.mind && q.band !== 'raider' ? `${q.name}\n${q.mind.with === me.id ? '동행' : q.act.k === 'sleep' ? '자는 중' : JOBS[q.mind.job]}` : q.name)
      if (hot) pins.hold(`l${q.id}`, foe ? 'life' : 'life own', q.x, y, q.z, '', q.hp / maxHp(q))
    }
    for (const [id, t] of this.words) {
      const q = w.players.find((o) => o.id === id)
      if (!q || q.dead || this.clock > t.until) {
        this.words.delete(id)
        continue
      }
      if (this.near(q.x, q.z) && !this.houses.covered(q.x, q.z) && q.id !== this.ui!.meet.who?.id) pins.hold(`t${id}`, 'talk', q.x, (q === me ? top : q.y + 2.06) + (this.settings.names ? 0.62 : 0.15), q.z, t.text)
    }
    for (const s of w.propsNear(me.x, me.z, 11)) if (s.piece === 'sign' && s.text && Math.hypot(s.x - me.x, s.z - me.z) < 10) pins.hold(`s${s.id}`, 'post', s.x, s.y + 1.75, s.z, s.text)
    for (const q of w.piles.values()) if (q.kind === 'grave' && q.owner === me.id && Math.hypot(q.x - me.x, q.z - me.z) < 24) pins.hold(`g${q.id}`, 'tag', q.x, levelAt(w, q.x, q.z) + 1.5, q.z, '두고 온 가방')
    pins.end(dt)
  }
}

/** What has happened since one was last here, in not too many lines. What concerns oneself is never left out. */
function story(news: Tale[]): string {
  // The same thing told once more only adds a day to the line.
  const lines = new Map<string, { text: string; own: boolean; days: number[] }>()
  for (const t of news) {
    const day = Math.floor(t.day) + 1
    const one = lines.get(t.text)
    if (!one) lines.set(t.text, { text: t.text, own: !!t.of, days: [day] })
    else if (!one.days.includes(day)) one.days.push(day)
  }
  const own = [...lines.values()].filter((l) => l.own).slice(-8)
  const rest = [...lines.values()].filter((l) => !l.own).slice(-Math.max(4, 11 - own.length))
  return [...own, ...rest].sort((a, b) => a.days[0] - b.days[0]).map((l) => `${l.days.slice(-3).join(', ')}일째. ${l.text}`).join('\n')
}

async function start(from: Next) {
  await progress(0.04)
  let settings: Settings = { volume: 0.8, music: 0.7, quality: coarse ? 'low' : 'mid', auto: true, names: true, hands: 'mouse', guests: true, pictures: true, veiled: [] }
  settings = { ...settings, ...readSettings() }
  const door = new Door(soul())
  if (from.all) {
    const holder = (from.holder ??= fresh())
    const way = await toAll(door, from, holder)
    if (way.k !== 'no') return show(new Game(way.k === 'keep' ? way.woken.w : way.visit.w, settings, from, door, way.k === 'visit' ? way.visit : null, way.k === 'keep' ? way.woken : null))
    from = { note: way.why || undefined }
  }
  if (from.visit) {
    const v = await cross(door, from)
    if (v) return show(new Game(v.w, settings, from, door, v))
    const { name } = from.visit
    from = { note: shutOut(name, door.why) }
  }
  // One's own is still there, too, if the way to another one has come to nothing.
  const saved = from.anew ? null : from.island ?? readSave()
  let w: World
  try {
    w = saved ? World.load(saved) : new World(7)
  } catch (e) {
    // It cannot be read, but maybe a later version can.
    console.debug('island', e)
    setAside()
    w = new World(7)
  }
  await show(new Game(w, settings, from, door))
}
async function show(g: Game) {
  hot?.snapshot?.(() => g.hand())
  pulse(1000, () => g.tend())
  await g.build()
  // For tools/play.mjs, which looks at the game from outside.
  Object.assign(window, { game: g, begin, ready: true })
}
/** To the island for all, which somebody else may have in hand or nobody. */
async function toAll(door: Door, from: Next, holder: string): Promise<Way> {
  let enough = false
  const stop = h('button', { class: 'soft', onclick: () => {
    enough = true
  } }, '그만두기')
  document.getElementById('boot')!.append(stop)
  // An island nobody looks at would be in the hands of somebody who cannot go on with it.
  while (document.hidden) await pause(200)
  const { name, look } = from.name !== undefined && from.look ? { name: from.name, look: from.look } : readSelf() ?? { name: '이름 없는 이', look: { skin: 1, hair: 0, hairColor: 1, build: 0 } }
  const way = await door.toAll({ name, look }, from.mine ?? null, holder, (text, part) => void progress(0.03 + part * 0.07, text), () => enough)
  stop.remove()
  // What was known of it has been handed on by now.
  delete from.mine
  return way
}
/** Over the water to somebody else's island. */
async function cross(door: Door, from: Next): Promise<Visit | null> {
  const { id, name } = from.visit!
  let enough = false
  const stop = h('button', { class: 'soft', onclick: () => {
    enough = true
  } }, '그만두기')
  document.getElementById('boot')!.append(stop)
  await progress(0.02, `${name}의 섬을 찾고 있습니다`)
  const v = await door.visit(id, { name: from.name ?? '', look: from.look ?? { skin: 1, hair: 0, hairColor: 1, build: 0 } }, (part) => void progress(0.03 + part * 0.07, part > 0 ? `${name}의 섬으로 건너가고 있습니다` : undefined), () => enough)
  stop.remove()
  return v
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
