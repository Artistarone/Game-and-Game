// The world's rules. No drawing here, so the same code can run on a server later.

import { clamp, lerp, mulberry, polyDist, range, segDist, smoothstep, turn, type Rng } from './rng.ts'
import { HALF, HUT, KEEPER_ROUTE, RUINS, SIZE, SPAWN, Terrain, WORLD, cellAt, type Biome, type LandId } from './terrain.ts'
import { GROUND, WATER, type Land } from './land.ts'
import { FIRST, landOf, makeNode, populate, strew, type Node } from './populate.ts'
import { clear, findPath, type Ground } from './path.ts'
import {
  CROPS, DISHES, DRIFT_NOTES, ITEMS, LOOT, NODES, PIECES, RECIPES, noteOf, SKILL_IDS, SPECIES, item, stackMax, statsOf, titleOf,
  type GearSlot, type ItemId, type NodeKind, type PieceId, type SkillId, type Species, type Stack, type Station, type Tag,
} from './data.ts'
import { DEEP, makeKeeper, newcomers, populateAnimals, settleBeasts, tickAnimals, tickKeeper, type Animal, type Keeper } from './animals.ts'
import { ARTS, artAt, reachOf, type ArtId } from './arts.ts'
import { RIDES, carries, newRein, type Rein } from './rides.ts'
import { airY, canter, grab, holdBack, leap, letGo, nurse, paceOf, soar, tickCling } from './riding.ts'
import {
  aura, begin, bound, far, girth, hit, hostile, isPerson, maxHp, mastery, off, pace, power, put, shoot, tempo, elementOf, tickAuras, tickCast, tickFight,
  type Aura, type AuraKind, type Body, type Cast, type Element, type HurtKind, type Mark, type Ref, type Shot, type Slot, type Zone,
} from './fight.ts'
import { hoard, MIND, settleFolk, tickFolk, type Band, type Mind } from './folk.ts'
import { crime, DEEDS, forgive, toss, type Crime, type Deeds } from './law.ts'
import { finishToil, nibble, tend, tickFish } from './field.ts'
import { dawn, tickRaid } from './village.ts'
import { restock, settleLand, shoreOf, tickPirates } from './abroad.ts'
import { board, boatFits, launch, leaveBoat, nearSide, onDeck, plunder, sailTo, tickSea, unrollOrThrow, type Boat } from './sea.ts'
import { newWhale } from './whale.ts'
import { chill, skyAt, type Sky } from './sky.ts'
import type { Mime } from './talk.ts'
import { placeAt, PLACES, type PlaceId } from './places.ts'
import { mine, nameFor, tackle } from './locks.ts'
import { asItem, HOLDERS, onward, shelve, sweep, type Art, type On, type Picture } from './pictures.ts'
import { beyond, tickGates } from './gates.ts'
import { brighten } from './mist.ts'
import { GATE_HALF } from './lands.ts'
import { tickCompany, type Asked, type Plea, type Swap, type Wrong } from './company.ts'

export type { Node } from './populate.ts'
export type { Animal, Keeper } from './animals.ts'
export type { Aura, Body, Cast, Element, Mark, Ref, Shot, Slot, Zone } from './fight.ts'
export type { Band, Mind } from './folk.ts'
export type { Deeds } from './law.ts'
export type { Mime } from './talk.ts'
export type { Boat } from './sea.ts'
export type { Art, Picture } from './pictures.ts'

/** Real seconds for one day on the island. */
export const DAY_SECONDS = 840
export const BAG_SLOTS = 24
const RUN = 5.4
/** Through water that is over one's head. */
const SWIM = 2.5
/** Seconds one can swim without a rest. */
export const BREATH = 50

export interface Look {
  skin: number
  hair: number
  hairColor: number
  build: number
  /** Older islands do not have one. */
  beard?: number
}
export type Bag = (Stack | null)[]

export interface Struct {
  id: number
  piece: PieceId
  mat: ItemId
  x: number
  y: number
  z: number
  /** Quarter turns for props, 0 or 1 for the direction of an edge. */
  r: number
  tx: number
  tz: number
  paid: { id: ItemId; n: number }[]
  box?: Bag
  /** Time it was put down, for a small pop. */
  born: number
  /** Whose it is, if it is not simply yours: a band, or one person. */
  own?: string
  /** What grows in a field, since when, and the day it is ripe. */
  crop?: { id: ItemId; from: number; ripe: number }
  /** What is written on it. */
  text?: string
  /** Who put it up, if somebody who plays did. */
  by?: string
  /** Keeps everybody else out of a box, and what it is made of. */
  lock?: { by: string; with: Stack }
  /** What is painted on it, or hangs in it. */
  art?: Art
}
/** Something people talk about, or something only one of them has to know. */
export interface Tale {
  day: number
  text: string
  of?: string
  /** What is told once a day and added to. */
  key?: string
  gone?: [string, number][]
  who?: string
}
/** A slip of paper on the notice board. */
export interface Pin {
  by: string
  name: string
  day: number
  text: string
}
/** Raiders on their way to the village, in it, or on their way back. */
export interface Raid {
  st: 'march' | 'sack' | 'home'
  t: number
  who: string[]
  done: number[]
  loot: number
  /** Which players had a hand in it: above nothing for the village, below against it. */
  by: Record<string, number>
}
/** Work of the hands that is not picking or felling. */
export type Toil = 'sow' | 'reap' | 'hoe' | 'forge' | 'stoke' | 'stir' | 'knead' | 'sew' | 'pick' | 'paint'
export interface Pile {
  id: number
  kind: 'pile' | 'grave'
  x: number
  z: number
  items: Stack[]
  owner: string
  until: number
}

/** With `hit` one means harm, without it one only walks up. */
/** What one is on the way to. With a drawing in mind, it is painted there, and then on whatever else is on the list. */
export type Target = { t: 'node' | 'struct' | 'pile' | 'keeper' | 'boat'; id: number; art?: string; rest?: number[] } | { t: 'animal'; id: number; hit?: boolean; sly?: boolean } | { t: 'person'; id: string; hit?: boolean; sly?: boolean }
export type Act =
  | { k: 'idle' }
  | { k: 'work'; id: number; t: number; len: number; hit: boolean; tool: 'axe' | 'pick' | 'hand' }
  | { k: 'swing'; id: Ref; t: number; len: number; hit: boolean; n: number }
  | Cast
  | { k: 'craft'; recipe: string; picks: ItemId[]; t: number; len: number }
  | { k: 'roll'; t: number; len: number; dx: number; dz: number }
  | { k: 'eat'; t: number; len: number }
  /** On an animal's back, over whatever is in the way, or without height in a dash along the ground. */
  | { k: 'leap'; t: number; len: number; sx: number; sz: number; x: number; z: number; high: number; lx: number; lz: number; seen?: Ref[] }
  /** On the back of a wild one: which way one is slipping, which way it throws one, seconds until it thinks of something else, and how tired of it it is. */
  | { k: 'cling'; t: number; tip: number; side: number; next: number; calm: number }
  | { k: 'toil'; what: Toil; t: number; len: number; id?: number; on?: On; art?: string; low?: boolean; rest?: number[] }
  | { k: 'fish'; x: number; z: number; t: number; bite: number; told: boolean }
  | { k: 'mime'; what: Mime; t: number; len: number }
  | { k: 'sit' }
  | { k: 'sleep'; t: number; len: number }
  | { k: 'wake'; t: number; len: number }

export interface Player {
  id: string
  name: string
  look: Look
  x: number
  y: number
  z: number
  dir: number
  /** Metres per second right now. */
  speed: number
  hp: number
  /** Life of the bare body. What one wears comes on top. */
  max: number
  food: number
  skills: Record<SkillId, number>
  bag: Bag
  gear: Record<GearSlot, Stack | null>
  act: Act
  goal: Target | null
  path: [number, number][] | null
  input: { x: number; z: number }
  home: { x: number; z: number } | null
  notes: string[]
  dead: number
  safe: number
  rollWait: number
  hurtAt: number
  repath: number
  /** How well the walk is going: corners left, the closest one has come to the next, and seconds without getting closer. */
  walk: { left: number; best: number; t: number }
  /** Coarse grid of places seen, for the map: of the first island, and of the others. */
  seen: Uint8Array
  saw: Partial<Record<LandId, Uint8Array>>
  /** Stretches of open sea one has crossed, on a grid over the whole world. */
  sailed: Uint8Array
  /** The boat one is on, and where it is meant to go. */
  aboard: number | null
  course: { x: number; z: number; tries: number; then?: Target } | null
  /** What kind of boat one has the helm of. */
  helm: Boat['kind'] | null
  /** In water over one's head, and how many more seconds one can take it. */
  swim: boolean
  breath: number
  /** From -100, freezing, to 100, burning up. */
  warm: number
  /** Seconds since it last bit. */
  frost?: number
  /** Crosses on the map from charts one has unrolled. */
  crosses: [number, number][]
  /** Where one is, for how long that has not been true any more, and everywhere one has been. */
  place: PlaceId | null
  placeT: number
  been: PlaceId[]
  /** The animal one sits on. While ridden it is here and not among the others. */
  ride: Animal | null
  /** How the two of them are going along, and which one has carried one last. */
  rein: Rein
  steed?: number
  auras: Aura[]
  /** Seconds until each art can be used again. */
  cds: Record<string, number>
  /** Being thrown about. */
  kx: number
  kz: number
  /** Seconds since when a fight still counts as going on. */
  heat: number
  /** An art asked for a moment too early. */
  next: { slot: Slot; x: number; z: number; t: number } | null
  /** Strokes in a row, for the hands to take turns. */
  beat: number
  /** The weapon put away for a tool. */
  arm: Stack['make'] | null
  armWait: number
  band: Band
  deeds: Deeds
  /** Whom one is talking to. */
  talking: string | null
  /** Whom one is having a friendly fight with. */
  duel: string | null
  /** What one is about to put in the ground. */
  sow: ItemId | null
  /** What another player has asked of one, what lies between the two, and who struck first. */
  asked: Asked | null
  swap: Swap | null
  wronged: Wrong | null
  /** A lock that gives way to one's hands for the moment. */
  pried: { id: number; until: number } | null
  /** Day on which they went away. Those who are here have none. */
  left?: number
  /** What another player is good at, as far as it is known on this screen. */
  title?: string
  /** People who live here on their own have one. */
  mind?: Mind
  /** Those who play from somewhere else have one. */
  led?: Led
}
/**
 * Somebody whose feet are moved on another screen. There every step is taken at once, and here the body
 * follows to where it is said to be. Only when the world itself moves it, by a blow or a boat, the word
 * of the world counts, until it has been heard on the other side.
 */
export interface Led {
  x: number
  z: number
  dir: number
  /** On their way somewhere, so that they do not turn round to strike back. */
  busy: boolean
  /** How often the world has moved them, and how often they know of. */
  hop: number
  seen: number
  /** Where the world has left them last. */
  px: number
  pz: number
  /** Seconds they have been somewhere else than they say. */
  off: number
  /** Where the world would like them to walk, and how often it has asked. */
  to: { x: number; z: number; n: number } | null
}
export const newLed = (p: { x: number; z: number; dir: number }): Led => ({ x: p.x, z: p.z, dir: p.dir, busy: false, hop: 1, seen: 0, px: p.x, pz: p.z, off: 0, to: null })
/** What has changed since somebody last looked. */
export interface Changes {
  nodes: Set<number>
  structs: Set<number>
  pictures: Set<string>
}
export const nothingNew = (): Changes => ({ nodes: new Set(), structs: new Set(), pictures: new Set() })

/** Things that happened, for the client to show and sound. */
export type Ev =
  | { t: 'hitNode'; id: number; x: number; z: number; kind: NodeKind; by: string }
  | { t: 'nodeGone'; id: number; x: number; z: number; kind: NodeKind; by: string; dir: number }
  | { t: 'nodeBack'; id: number }
  | { t: 'gain'; by: string; id: ItemId; n: number; x: number; z: number; make?: Stack['make'] }
  | { t: 'skill'; by: string; skill: SkillId; to: number; up: number }
  | { t: 'title'; by: string; title: string }
  | { t: 'say'; by: string; text: string }
  | { t: 'made'; by: string; stack: Stack }
  | { t: 'built'; id: number; piece: PieceId; x: number; y: number; z: number }
  | { t: 'removed'; id: number; piece: PieceId; x: number; y: number; z: number }
  | { t: 'hurt'; who: Ref; by?: Ref; n: number; x: number; z: number; kind: HurtKind; dot?: boolean }
  | { t: 'healed'; who: Ref; n: number; x: number; z: number }
  | { t: 'miss'; who: Ref; x: number; z: number }
  | { t: 'block'; who: Ref; x: number; z: number; dir: number }
  | { t: 'broken'; who: Ref; x: number; z: number }
  | { t: 'aura'; who: Ref; k: AuraKind; n: number; x: number; z: number }
  | { t: 'mark'; m: Mark }
  | { t: 'unmark'; by: Ref }
  | { t: 'zone'; z: Zone }
  | { t: 'art'; who: Ref; art: ArtId; x: number; z: number; dir: number; tx: number; tz: number; len: number; el?: Element; wait: number }
  | { t: 'fx'; k: string; x: number; z: number; y?: number; dir?: number; r?: number; n?: number; tx?: number; tz?: number; who?: Ref; el?: Element; time?: number }
  | { t: 'boss'; sp: Species; on: boolean; x: number; z: number }
  | { t: 'speak'; who: string; text: string }
  | { t: 'personGone'; id: string }
  | { t: 'animalGone'; id: number; sp: Species; x: number; z: number; by: 'player' | 'wolf' }
  | { t: 'cry'; sp: Species | 'keeper'; x: number; z: number; mood: 'call' | 'alarm' | 'attack' | 'hurt' }
  | { t: 'stomp'; x: number; z: number }
  | { t: 'bloom'; id: number }
  | { t: 'died'; by: string; x: number; z: number; lost: boolean }
  | { t: 'woke'; by: string }
  | { t: 'place'; by: string; id: PlaceId; first: boolean }
  | { t: 'read'; by: string; title: string; text: string }
  | { t: 'open'; by: string; id: number }
  | { t: 'tide'; phase: 'in' | 'out' }
  | { t: 'dawn'; day: number }
  | { t: 'ate'; by: string; id: ItemId }
  | { t: 'dyed'; by: string; color: number }
  | { t: 'painted'; by: string; on: On; id: number; x: number; z: number; art: string; q: number }
  | { t: 'hung'; by: string; id: number; x: number; z: number; on: boolean }
  | { t: 'admired'; who: string; by: string; x: number; z: number; how: 'love' | 'fine' | 'cold'; n: number }
  | { t: 'flag'; by: string; who: string; x: number; z: number; art: string }
  | { t: 'roll'; by: string }
  | { t: 'swing'; by: string; n: number; len: number }
  | { t: 'fed'; by: string; id: number; sp: Species; x: number; z: number; won: boolean }
  | { t: 'ride'; by: string; on: boolean; x: number; z: number }
  | { t: 'leap'; by: string; on: boolean; x: number; z: number }
  | { t: 'gallop'; by: string; x: number; z: number }
  | { t: 'thud'; by: string; x: number; z: number; n: number }
  | { t: 'whistle'; by: string; x: number; z: number; id: number }
  | { t: 'buck'; by: string; x: number; z: number; side: number }
  | { t: 'thrown'; by: string; x: number; z: number }
  | { t: 'down'; id: number; sp: Species; x: number; z: number; by: string; on: boolean }
  | { t: 'talk'; by: string; who: string; arrest?: boolean; page?: 'trade' }
  | { t: 'pocket'; by: string; who: string }
  | { t: 'feel'; who: string; by: string; n: number }
  | { t: 'crime'; by: string; kind: Crime; n: number; all: number; who: string }
  | { t: 'fled'; by: string }
  | { t: 'truce'; by: string; who: string }
  | { t: 'deal'; by: string; who: string; gift: boolean; loved: boolean }
  | { t: 'task'; by: string; who: string; got: number; n: number }
  | { t: 'done'; by: string; who: string }
  | { t: 'join'; by: string; who: string; on: boolean }
  | { t: 'duel'; a: string; b: string; on: boolean }
  | { t: 'field'; id: number; by: string; k: 'sown' | 'reaped' | 'eaten' }
  | { t: 'line'; by: string; x: number; z: number }
  | { t: 'bite'; by: string; x: number; z: number }
  | { t: 'slip'; by: string; x: number; z: number }
  | { t: 'caught'; by: string; id: ItemId; x: number; z: number }
  | { t: 'sold'; id: number; stack: Stack; n: number; who: string }
  | { t: 'march' }
  | { t: 'board'; by: string; id: number; on: boolean; x: number; z: number }
  | { t: 'launch'; id: number; x: number; z: number }
  | { t: 'bump'; id: number; x: number; z: number; n: number }
  | { t: 'sunk'; id: number; x: number; z: number; calm?: boolean }
  | { t: 'cracked'; id: number; x: number; z: number; n: number; by?: Ref }
  | { t: 'swim'; by: string; on: boolean; x: number; z: number }
  | { t: 'spout'; x: number; z: number; sad?: boolean }
  | { t: 'cross'; by: string; x: number; z: number }
  | { t: 'dug'; by: string; x: number; z: number }
  | { t: 'land'; id: LandId }
  /** Through a door of mist, from one place to another. */
  | { t: 'gloom'; on: boolean; by: string }
  | { t: 'gate'; by: string; x: number; z: number; tx: number; tz: number; to: LandId; far: boolean }
  | { t: 'dice'; by: string; who: string; mine: [number, number]; his: [number, number]; won: boolean; n: number }
  | { t: 'came'; who: string; name: string; on: boolean }
  | { t: 'meet'; by: string; who: string }
  /** Between two who play: `a` has asked `b`, and what became of it. */
  | { t: 'pact'; a: string; b: string; what: Plea; st: 'asked' | 'refused' | 'open' | 'done' | 'off' }
  | { t: 'bell'; x: number; z: number }
  | { t: 'news'; text: string; to?: string; key?: string }
  | { t: 'pin'; pin: Pin }
  | { t: 'lock'; by: string; id: number; x: number; z: number; k: 'on' | 'off' | 'shut' | 'slip' | 'snap' | 'open' }

export const SEEN = 64
export const SAILED = 128
/** What a person has besides body and belongings. Kept islands from before get it on opening. */
const FRESH = () => ({ course: null, helm: null, swim: false, breath: BREATH, walk: { left: -1, best: 0, t: 0 }, auras: [] as Aura[], cds: {} as Record<string, number>, kx: 0, kz: 0, heat: 0, next: null, beat: 0, place: null, placeT: 0, arm: null, armWait: 0, band: 'free' as Band, talking: null, duel: null, sow: null, asked: null, swap: null, wronged: null, pried: null, rein: newRein() })
/** Things made for fighting, as against tools one can also fight with. */
const ARMS: ItemId[] = ['sword', 'twin', 'hammer', 'spear', 'bow', 'staff']
export const aimAt = (b: Body): Target => (isPerson(b) ? { t: 'person', id: b.id, hit: true } : { t: 'animal', id: b.id, hit: true })
/** What has room for things inside. */
const HOLDS: PieceId[] = ['chest', 'stall']
const tileKey = (tx: number, tz: number) => `${tx},${tz}`
export const edgeKey = (tx: number, tz: number, r: number) => `${tx},${tz},${r}`
export const tileOf = (v: number) => Math.floor(v / 2)
/** Sides of a wall are counted by the tile they look into and which way they look, in quarter turns like furniture. */
export const hangKey = (tx: number, tz: number, r: number) => `${tx},${tz},${r}`
export const edgeOf = (tx: number, tz: number, r: number): [tx: number, tz: number, r: number] => (r === 0 ? [tx, tz, 0] : r === 1 ? [tx, tz, 1] : r === 2 ? [tx, tz + 1, 0] : [tx + 1, tz, 1])
/** Where on the ground it hangs: a hand's breadth from the middle of the wall. */
const onWall = (tx: number, tz: number, r: number): [x: number, z: number] => [tx * 2 + 1 + [0, -0.83, 0, 0.83][r], tz * 2 + 1 + [-0.83, 0, 0.83, 0][r]]
/** Ways to get about: on foot, on paws, on foot and swimming, as a boat, as a fish. */
export type Walker = 'person' | 'beast' | 'swimmer' | 'boat' | 'fish'
/** What is kept of an island across the sea. */
interface Kept {
  lay: number
  changed: [number, number, number][]
  lost: number[]
}

export class World implements Ground {
  readonly terrain: Terrain
  readonly rng: Rng
  /** Days since the beginning; the fraction is the time of day. */
  days = 6.3 / 24
  nodes = new Map<number, Node>()
  animals: Animal[] = []
  keeper: Keeper
  structs = new Map<number, Struct>()
  piles = new Map<number, Pile>()
  players: Player[] = []
  /** People who fell and have not woken yet. */
  resting: Player[] = []
  events: Ev[] = []
  marks: Mark[] = []
  shots: Shot[] = []
  zones: Zone[] = []
  /** Day on which the old stones get up again. */
  stoneBack = 0
  /** Where the raiders have settled. */
  get camp() {
    return this.terrain.home.pit as [number, number] | null
  }
  set camp(at: [number, number] | null) {
    this.terrain.home.pit = at
  }
  /** The middle of the village. */
  get village() {
    return this.terrain.home.yard as [number, number] | null
  }
  set village(at: [number, number] | null) {
    this.terrain.home.yard = at
  }
  raid: Raid | null = null
  /** The last day on which the raiders thought about it. */
  raidDay = -1
  /** Above nothing once somebody has talked them into it. */
  plot = 0
  /** What people will be telling each other. */
  tales: Tale[] = []
  /** What is pinned to the village's notice board, the newest last. */
  pins: Pin[] = []
  /** What everybody who has ever played here is called. */
  names: Record<string, string> = {}
  nextId = 100000
  boats = new Map<number, Boat>()
  /** Days on which the other great ones are back. */
  beastBack: Partial<Record<Species, number>> = {}
  /** Gentle giant of the open sea. */
  whale = newWhale()
  /** Weather somebody has asked for instead of what the day brings. Is not kept. */
  foul: number | null = null
  /** Seconds until the sea is looked at again, and the day on which another ship sets out. */
  seaWait = 0
  pirateBack = 0
  /** What two in the fighting ring have put down. */
  stake: { by: string; who: string; n: number } | null = null
  /** People who play, but not right now. They are kept as they left. */
  away: Player[] = []
  /**
   * On a visitor's screen this is only a likeness of a world that goes on elsewhere. It is drawn and walked
   * about in like any other, but what comes of things is decided over there.
   */
  mirror = false
  /** People of the island who are out of sight of a visitor. */
  yonder: Player[] = []
  /** Kept up to date for those who keep likenesses alive. */
  changes: Changes | null = null
  /** Day on which the sun comes up again, if somebody has struck down the one that carries it. */
  gloom = 0
  /** The door of mist on the first island, while there is one: its middle, and the way one comes out. */
  door: [x: number, z: number, r: number] | null = null
  /** Whom the red sail has told to stop, and until when there is time to answer. */
  parley: { who: string; from: number; until: number; last?: boolean } | null = null
  floors = new Map<string, Struct>()
  edges = new Map<string, Struct>()
  roofs = new Map<string, Struct>()
  /** What hangs on walls. */
  hangs = new Map<string, Struct>()
  /** Drawings people have brought along, and those of which only some pieces have come so far. */
  pictures = new Map<string, Picture>()
  readonly lent = new Map<string, { id: string; parts: string[] }>()
  readonly baseCount: number
  /** Differs as soon as the island is strewn differently, since kept numbers then mean other trees. */
  private readonly lay: number
  private readonly gone = new Set<number>()
  private readonly nodeCells = new Map<number, Node[]>()
  private readonly solid = new Uint8Array(WORLD * WORLD)
  /** Square metres that lie under a floor. */
  private readonly planks = new Uint8Array(WORLD * WORLD)
  private readonly wallN = new Uint8Array(WORLD * WORLD)
  private readonly wallW = new Uint8Array(WORLD * WORLD)
  /** Who is asking for a path right now: people may use doors. */
  private walker: Walker = 'person'
  /** Islands somebody who plays is close to. The others stand still until then. */
  private readonly up = new Set<LandId>(['home'])
  /** An island rising from the sea, bit by bit, because somebody is on their way there. */
  private birth: Generator<void> | null = null
  /** Numbers of what each island across the sea was strewn with, and what is kept of those that have not risen yet. */
  private readonly sown = new Map<LandId, { lay: number; last: number }>()
  private kept: Partial<Record<LandId, Kept>> = {}
  private tideWas = 0
  private nib = 0
  /** Seconds this world has been running. */
  now = 0

  constructor(seed = 7) {
    this.terrain = new Terrain(seed)
    this.rng = mulberry(seed * 31 + 1)
    for (const n of populate(this.terrain.home)) this.addNode(n)
    this.fix(this.terrain.home)
    this.baseCount = this.nodes.size
    this.lay = layOf([...this.nodes.values()])
    this.enrich()
    populateAnimals(this)
    this.keeper = makeKeeper()
    this.oldHut()
    settleFolk(this)
    this.events = []
  }

  // ---------------------------------------------------------------- time

  /** Tiles where nothing grows by itself: under floors, and in fields. */
  *bare() {
    yield* this.floors.keys()
    for (const s of this.structs.values()) if (s.piece === 'plot') yield tileKey(s.tx, s.tz)
  }
  get hour() {
    return (this.days % 1) * 24
  }
  get day() {
    return Math.floor(this.days)
  }
  /** Dark enough for all that waits for the dark. */
  get night() {
    const h = this.hour
    return h < 5.2 || h > 20 || this.gloom > 0
  }
  /** Water level. The sea comes in before dawn and leaves things behind. */
  tide(hour = this.hour): number {
    const dawn = smoothstep(2.6, 4.6, hour) * (1 - smoothstep(5.4, 7.2, hour))
    const dusk = smoothstep(15.5, 17.5, hour) * (1 - smoothstep(18.5, 20.5, hour))
    return -0.05 + 0.4 * dawn + 0.16 * dusk
  }

  emit(e: Ev) {
    this.events.push(e)
  }
  /** Wind and weather over a spot. */
  sky(x: number, z: number): Sky {
    return skyAt(this.terrain.seed, this.days, this.terrain.over(x, z)?.id ?? null, this.foul)
  }

  // ---------------------------------------------------------------- islands

  /** Things on an island that never move, and the rocks in front of its coast. */
  private fix(l: Land) {
    for (const [x, z, r] of l.things) this.blockDisc(l.ox + x, l.oz + z, r, 1)
    for (const [x, z, s] of l.skerries()) this.blockDisc(l.ox + x, l.oz + z, s * 0.9, 1)
  }
  /** Sets up the door of mist, or takes it away. The roots on both sides of it stand in the way like any tree. */
  hang(at: World['door']) {
    for (const [d, by] of [[this.door, -1], [at, 1]] as const) if (d) for (const s of [-1, 1]) this.blockDisc(d[0] + Math.cos(d[2]) * s * GATE_HALF, d[1] - Math.sin(d[2]) * s * GATE_HALF, 0.35, by)
    this.door = at
  }
  /** Lets an island rise, with all that grows and lives on it. */
  private *bear(l: Land): Generator<void> {
    yield* this.terrain.rising(l)
    const k = this.terrain.lands.indexOf(l)
    const kept = this.kept[l.id]
    const nodes = strew(l, k)
    yield
    const lay = layOf(nodes)
    this.sown.set(l.id, { lay, last: FIRST(k) + nodes.length })
    // Whoever keeps a likeness strews the island the same way, and knows what is kept.
    const told = this.changes
    this.changes = null
    for (const n of nodes) this.addNode(n)
    this.fix(l)
    if (kept && (this.mirror || kept.lay === lay)) this.restore(kept)
    this.changes = told
    // Where somebody has built nothing stands in the way.
    for (const s of this.structs.values()) if (Math.abs(s.x - l.ox) < HALF && Math.abs(s.z - l.oz) < HALF) {
      this.trim(s)
      // Islands kept by older versions have piers that lie on the bed of the sea.
      if (s.piece === 'dock' && s.y < 0) {
        s.y = this.floorHeight(s.tx, s.tz, 'dock').y
        this.changes?.structs.add(s.id)
      }
    }
    if (!this.mirror) settleLand(this, l)
    this.emit({ t: 'land', id: l.id })
  }
  /** The same, at once, for whoever is suddenly there. */
  arriveAt(x: number, z: number) {
    const l = this.terrain.over(x, z)
    if (!l || l.ready) return
    // Whatever is half risen is seen to first.
    if (this.birth) for (const _ of this.birth);
    this.birth = null
    if (!l.ready) for (const _ of this.bear(l));
    this.up.add(l.id)
  }
  private tickLands(real = this.players.filter((p) => !p.mind)) {
    this.up.clear()
    for (const l of this.terrain.lands) {
      let d = real.length || l !== this.terrain.home ? Infinity : 0
      for (const p of real) d = Math.min(d, Math.hypot(p.x - l.ox, p.z - l.oz))
      if (!l.ready && d < 142) this.arriveAt(l.ox, l.oz)
      if (l.ready && d < 235) this.up.add(l.id)
      else if (!l.ready && d < 290) this.birth ??= this.bear(l)
    }
    // What lies behind a door of mist rises as soon as somebody comes near it.
    if (!this.birth) for (const p of real) {
      const l = beyond(this, p)
      if (l && !l.ready) this.birth ??= this.bear(l)
    }
    for (let i = 0; i < 4 && this.birth; i++) if (this.birth.next().done) this.birth = null
  }
  /** Whether anything moves here. Nobody watches the islands that nobody is close to. */
  awake(x: number, z: number): boolean {
    const l = this.terrain.over(x, z)
    return (!!l && this.up.has(l.id)) || this.players.some((p) => !p.mind && Math.hypot(p.x - x, p.z - z) < 110)
  }

  tick(dt: number) {
    this.now += dt
    this.tickLands()
    const before = this.hour
    this.days += (dt / DAY_SECONDS) * this.haste
    if (before < 5 && this.hour >= 5) {
      this.morning()
    }
    brighten(this)
    const level = this.tide()
    if (this.tideWas < 0.1 && level >= 0.1 && this.hour < 12) this.emit({ t: 'tide', phase: 'in' })
    if (this.tideWas >= 0.1 && level < 0.1 && this.hour < 12) this.emit({ t: 'tide', phase: 'out' })
    this.tideWas = level

    for (const id of this.gone) {
      const n = this.nodes.get(id)
      if (!n) this.gone.delete(id)
      else if (n.back && this.days >= n.back && !this.players.some((p) => Math.hypot(p.x - n.x, p.z - n.z) < 1.2)) {
        this.comeBack(n)
        this.emit({ t: 'nodeBack', id })
      }
    }
    for (const [id, p] of this.piles) if (this.days > p.until) this.piles.delete(id)
    tickRaid(this, dt)
    tickFolk(this, dt)
    tickSea(this, dt)
    tickPirates(this, dt)
    for (const p of [...this.players]) if (!p.mind || this.awake(p.x, p.z)) this.tickPlayer(p, dt)
    tickGates(this)
    if ((this.nib -= dt) <= 0) {
      this.nib = 1.7
      nibble(this)
    }
    tickAnimals(this, dt)
    tickFight(this, dt)
    tickKeeper(this, dt)
    tickCompany(this)
  }
  /** On a visitor's screen: time goes by, and islands rise ahead of this one person. */
  pass(p: Player | null, dt: number) {
    this.now += dt
    this.days += (dt / DAY_SECONDS) * this.haste
    if (p) this.tickLands([p])
  }
  /** Nights pass a little faster than days. */
  private get haste() {
    const h = this.hour
    return h > 20.5 || h < 4.8 ? 1.9 : 0.78
  }
  /** On a visitor's screen: what has become of one thing that grows, `0` if it is no more. */
  turnOut(id: number, to: 0 | [back: number, bare: number] | Node) {
    const n = this.nodes.get(id)
    if (to === 0 || !Array.isArray(to)) {
      if (n) this.dropNode(n)
      if (to) this.addNode({ ...to })
      else if (!n) this.keep(id)?.lost.push(id)
      return
    }
    const [back, bare] = to
    if (!n) return void this.keep(id)?.changed.push([id, back, bare])
    if (back && !n.gone) {
      this.block(n, -1)
      n.gone = true
      this.gone.add(id)
    } else if (!back && n.gone) this.comeBack(n)
    n.back = back || n.back
    n.bare = bare
  }
  /** What is remembered of an island that has not risen yet. */
  private keep(id: number): Kept | null {
    const l = this.terrain.lands[landOf(id)]
    return !l || l.ready ? null : (this.kept[l.id] ??= { lay: 0, changed: [], lost: [] })
  }
  /** Anyone who can be struck, by the word or number they are known by. */
  body(id: Ref): Body | undefined {
    return typeof id === 'string' ? this.players.find((p) => p.id === id) : this.animals.find((a) => a.id === id)
  }

  // ---------------------------------------------------------------- ground

  /** Whether something that never gives way stands on this square metre. */
  blocked(x: number, z: number): boolean {
    const k = cellAt(Math.floor(x + HALF), Math.floor(z + HALF))
    return k < 0 || this.solid[k] !== 0
  }
  open(i: number, j: number, who = this.walker): boolean {
    const k = cellAt(i, j)
    if (k < 0 || this.solid[k] !== 0) return false
    const walk = this.terrain.walk
    if (who === 'boat') return walk[k] === WATER && this.planks[k] === 0
    if (who === 'fish') return walk[k] === WATER
    return walk[k] === GROUND || (who === 'swimmer' && walk[k] === WATER) || this.planks[k] !== 0
  }
  /** Swimming is slow, so one goes round a lake if there is a way. And a hull keeps clear of land and rocks where it can. */
  toll(i: number, j: number): number {
    const walk = this.terrain.walk
    if (this.walker === 'swimmer') return walk[cellAt(i, j)] === WATER ? 2.4 : 1
    if (this.walker !== 'boat') return 1
    for (let q = 1; q <= 3; q++) for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) {
      const k = cellAt(i + a, j + b)
      if (k < 0 || walk[k] !== WATER || this.solid[k] !== 0 || this.planks[k] !== 0) return 11 - 3 * q
    }
    return 1
  }
  link(i: number, j: number, di: number, dj: number): boolean {
    const pass = (v: number) => v === 0 || (v === 2 && (this.walker === 'person' || this.walker === 'swimmer'))
    const h = (a: number, b: number, d: number) => pass(this.wallW[cellAt(d > 0 ? a + 1 : a, b)] ?? 1)
    const v = (a: number, b: number, d: number) => pass(this.wallN[cellAt(a, d > 0 ? b + 1 : b)] ?? 1)
    if (di && !h(i, j, di)) return false
    if (dj && !v(i, j, dj)) return false
    if (di && dj) return h(i, j + dj, di) && v(i + di, j, dj)
    return true
  }
  floorAt(x: number, z: number): Struct | undefined {
    return this.floors.get(tileKey(tileOf(x), tileOf(z)))
  }
  /** Height one stands at. */
  groundY(x: number, z: number): number {
    return this.floorAt(x, z)?.y ?? this.terrain.h(x, z)
  }
  /** The same, but nothing sinks below the water. */
  surfaceY(x: number, z: number): number {
    return Math.max(this.groundY(x, z), this.tide() - 0.06)
  }
  /** Whether somebody has put a roof over this spot. */
  roofed(x: number, z: number): boolean {
    return this.roofs.has(tileKey(tileOf(x), tileOf(z)))
  }
  /** Whether one can stand here, on ground or on a floor. */
  stands(x: number, z: number): boolean {
    return this.terrain.canStand(x, z) || this.floorAt(x, z) !== undefined
  }
  /** Whether a wall is between two spots. Fences are low enough to throw over. */
  walled(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5))
    let [tx, tz] = [tileOf(ax), tileOf(az)]
    for (let i = 1; i <= n; i++) {
      const [nx, nz] = [tileOf(lerp(ax, bx, i / n)), tileOf(lerp(az, bz, i / n))]
      const e = nx !== tx ? this.edges.get(edgeKey(Math.max(nx, tx), tz, 1)) : undefined
      const f = nz !== tz ? this.edges.get(edgeKey(nx, Math.max(nz, tz), 0)) : undefined
      if ((e && e.piece !== 'fence') || (f && f.piece !== 'fence')) return true
      tx = nx
      tz = nz
    }
    return false
  }
  /** How deep the water is here, 0 on dry ground. */
  wet(x: number, z: number): number {
    if (this.floorAt(x, z)) return 0
    return Math.max(0, this.tide() - this.terrain.h(x, z))
  }
  route(who: Walker, ax: number, az: number, bx: number, bz: number, near: number, cells?: number) {
    this.walker = who
    return findPath(this, ax, az, bx, bz, near, cells)
  }
  sees(who: Walker, ax: number, az: number, bx: number, bz: number) {
    this.walker = who
    return clear(this, ax, az, bx, bz)
  }

  /** Moves a body, sliding along whatever is in the way. Returns how far it really went. */
  slide(b: { x: number; z: number }, dx: number, dz: number, r: number, who: Walker): number {
    const ox = b.x
    const oz = b.z
    const t = this.terrain
    const ok = (x: number, z: number) => (who === 'fish' ? t.deep(x, z) : t.canStand(x, z) || this.floorAt(x, z) !== undefined || (who === 'swimmer' && t.deep(x, z)))
    const stuck = !ok(ox, oz)
    const old = t.at(ox, oz)
    let x = ox + dx
    let z = oz + dz
    if (!stuck && !ok(x, z)) {
      if (ok(x, oz)) z = oz
      else if (ok(ox, z)) x = ox
      else return 0
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const n of this.nodesNear(x, z, 2)) {
        const s = NODES[n.kind].solid
        if (n.gone || s === 0) continue
        const min = s * n.s + r
        const d = Math.hypot(x - n.x, z - n.z)
        if (d < min && d > 1e-4) {
          x = n.x + ((x - n.x) / d) * min
          z = n.z + ((z - n.z) / d) * min
        }
      }
      if (old) for (const [lx, lz, size] of old.things) {
        const [sx, sz] = [old.ox + lx, old.oz + lz]
        const min = size + r
        const d = Math.hypot(x - sx, z - sz)
        if (d < min && d > 1e-4) {
          x = sx + ((x - sx) / d) * min
          z = sz + ((z - sz) / d) * min
        }
      }
      const tx = tileOf(x)
      const tz = tileOf(z)
      for (let i = tx - 1; i <= tx + 1; i++) {
        for (let j = tz - 1; j <= tz + 1; j++) {
          for (let e = 0; e < 2; e++) {
            const w = this.edges.get(edgeKey(i, j, e))
            if (!w || (w.piece === 'door' && who !== 'beast')) continue
            const ax = i * 2
            const az = j * 2
            const bx = e === 0 ? ax + 2 : ax
            const bz = e === 0 ? az : az + 2
            const [d, along] = segDist(x, z, ax, az, bx, bz)
            const min = r + 0.12
            if (d < min) {
              const cx = lerp(ax, bx, along)
              const cz = lerp(az, bz, along)
              // Stay on the side one came from.
              let nx = x - cx
              let nz = z - cz
              const side = e === 0 ? Math.sign(oz - az) : Math.sign(ox - ax)
              if (along > 0 && along < 1) {
                if (e === 0) {
                  nx = 0
                  nz = side || 1
                } else {
                  nx = side || 1
                  nz = 0
                }
              } else {
                const l = Math.hypot(nx, nz) || 1
                nx /= l
                nz /= l
              }
              x = cx + nx * min
              z = cz + nz * min
            }
          }
        }
      }
      for (const s of this.propsNear(x, z, 2)) {
        const rad = PIECES[s.piece].solid
        if (!rad) continue
        const min = rad + r * 0.8
        const d = Math.hypot(x - s.x, z - s.z)
        if (d < min && d > 1e-4) {
          x = s.x + ((x - s.x) / d) * min
          z = s.z + ((z - s.z) / d) * min
        }
      }
    }
    const k = this.keeper
    if (k) {
      const d = Math.hypot(x - k.x, z - k.z)
      if (d < 1.9 + r && d > 1e-4) {
        x = k.x + ((x - k.x) / d) * (1.9 + r)
        z = k.z + ((z - k.z) / d) * (1.9 + r)
      }
    }
    if (!stuck && !ok(x, z)) return 0
    b.x = x
    b.z = z
    return Math.hypot(x - ox, z - oz)
  }

  // ---------------------------------------------------------------- things that grow

  private cellKey(x: number, z: number) {
    return (Math.floor((x + HALF) / 4) + 512) * 4096 + Math.floor((z + HALF) / 4) + 512
  }
  addNode(n: Node) {
    this.changes?.nodes.add(n.id)
    this.nodes.set(n.id, n)
    const k = this.cellKey(n.x, n.z)
    const list = this.nodeCells.get(k)
    if (list) list.push(n)
    else this.nodeCells.set(k, [n])
    if (n.gone) this.gone.add(n.id)
    else this.block(n, 1)
  }
  dropNode(n: Node) {
    this.changes?.nodes.add(n.id)
    if (!n.gone) this.block(n, -1)
    this.nodes.delete(n.id)
    this.gone.delete(n.id)
    const list = this.nodeCells.get(this.cellKey(n.x, n.z))
    if (list) list.splice(list.indexOf(n), 1)
  }
  private block(n: Node, by: number) {
    const s = NODES[n.kind].solid
    if (s) this.blockDisc(n.x, n.z, s * n.s, by)
  }
  private blockDisc(x: number, z: number, r: number, by: number) {
    const R = r + 0.28
    for (let i = Math.floor(x - R + HALF); i <= Math.floor(x + R + HALF); i++)
      for (let j = Math.floor(z - R + HALF); j <= Math.floor(z + R + HALF); j++) {
        const k = cellAt(i, j)
        if (k >= 0 && Math.hypot(i + 0.5 - HALF - x, j + 0.5 - HALF - z) < R) this.solid[k] += by
      }
  }
  *nodesNear(x: number, z: number, r: number): Generator<Node> {
    const a = Math.floor((x - r + HALF) / 4)
    const b = Math.floor((x + r + HALF) / 4)
    const c = Math.floor((z - r + HALF) / 4)
    const d = Math.floor((z + r + HALF) / 4)
    for (let i = a; i <= b; i++)
      for (let j = c; j <= d; j++) {
        const list = this.nodeCells.get((i + 512) * 4096 + j + 512)
        if (list) yield* list
      }
  }
  private comeBack(n: Node) {
    this.changes?.nodes.add(n.id)
    n.gone = false
    n.hp = NODES[n.kind].hp
    n.bare = 0
    this.gone.delete(n.id)
    this.block(n, 1)
  }
  private finishNode(n: Node, by: string, dir: number) {
    this.changes?.nodes.add(n.id)
    n.gone = true
    this.block(n, -1)
    this.emit({ t: 'nodeGone', id: n.id, x: n.x, z: n.z, kind: n.kind, by, dir })
    const re = NODES[n.kind].regrow
    if (!re || n.tide) {
      this.nodes.delete(n.id)
      const list = this.nodeCells.get(this.cellKey(n.x, n.z))!
      list.splice(list.indexOf(n), 1)
    } else {
      n.back = this.days + re * range(this.rng, 0.85, 1.25)
      this.gone.add(n.id)
    }
  }

  /**
   * Rocks that later versions added. They come on top of what the island was strewn with,
   * so that on an island someone already lives on, every tree they cut stays the same tree.
   */
  private enrich() {
    const rng = mulberry(this.terrain.seed * 77 + 3)
    const t = this.terrain
    const lay = (kind: NodeKind, want: number, gap: number, where: (b: Biome, h: number) => boolean) => {
      let have = 0
      for (const n of this.nodes.values()) if (n.kind === kind) have++
      const r = NODES[kind].solid
      for (let tries = 0; have < want && tries < 6000; tries++) {
        const x = range(rng, -108, 108)
        const z = range(rng, -108, 108)
        if (!where(t.biome(x, z), t.h(x, z)) || t.slope(x, z) > 0.5 || !t.canStand(x, z) || t.trailAt(x, z) < 2.2) continue
        if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r || polyDist(x, z, KEEPER_ROUTE) < 4.4 || this.floorAt(x, z)) continue
        if (this.players.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue
        let free = true
        for (const n of this.nodesNear(x, z, gap)) if (NODES[n.kind].solid && Math.hypot(n.x - x, n.z - z) < (n.kind === kind ? gap : r + NODES[n.kind].solid * n.s + 1)) free = false
        for (const s of this.propsNear(x, z, 3)) if (Math.hypot(s.x - x, s.z - z) < 2.5) free = false
        if (!free) continue
        this.addNode(makeNode(this.nextId++, kind, x, z, rng, range(rng, 0.9, 1.2)))
        have++
      }
    }
    lay('ironRock', 10, 9, (b, h) => b === 'rock' || (b === 'pine' && h > 3.4))
    lay('crystalRock', 6, 7, (b, h) => b === 'rock' && h > 6)
  }

  /** Clears away what grows where this now stands. */
  private trim(s: Struct) {
    if (PIECES[s.piece].layer === 'floor') for (const n of this.blockers(s.tx, s.tz, 0.1)) this.dropNode(n)
    else if (PIECES[s.piece].layer === 'prop') for (const n of [...this.nodesNear(s.x, s.z, 2)]) if (Math.hypot(n.x - s.x, n.z - s.z) < 0.7 + NODES[n.kind].solid * n.s) this.dropNode(n)
  }

  morning() {
    this.emit({ t: 'dawn', day: this.day })
    sweep(this)
    this.bringTide()
    hoard(this)
    restock(this)
    forgive(this)
    dawn(this)
  }
  /** Something people will talk about. */
  tell(text: string, o: Omit<Tale, 'day' | 'text'> = {}) {
    // Something that is only known better by now takes the place of what was told before.
    const same = o.key ? this.tales.findIndex((t) => t.key === o.key && t.of === o.of && Math.floor(t.day) === this.day) : -1
    if (same >= 0) this.tales.splice(same, 1)
    this.tales.push({ day: this.days, text, ...o })
    if (this.tales.length > 80) this.tales.shift()
    if (!this.mirror) this.emit({ t: 'news', text, ...(o.of ? { to: o.of } : {}), ...(o.key ? { key: o.key } : {}) })
  }
  /** What has been told since a certain day that this person may hear. */
  heard(p: Player, since = -1): Tale[] {
    return this.tales.filter((t) => t.day > since && (!t.of || t.of === p.id))
  }
  /** Whatever should be back by now is back, without anybody seeing it come. */
  catchUp() {
    for (const id of this.gone) {
      const n = this.nodes.get(id)
      if (!n) this.gone.delete(id)
      else if (n.back && this.days >= n.back) this.comeBack(n)
    }
    for (const [id, p] of this.piles) if (this.days > p.until) this.piles.delete(id)
    this.tideWas = this.tide()
  }
  *plots(): Generator<Struct> {
    for (const s of this.propList) if (s.piece === 'plot') yield s
  }
  /** Where those who broke the peace spend the night. */
  cage(): [number, number] | null {
    return this.village ? [this.village[0] + 8, this.village[1] + 4.4] : null
  }
  /** What the sea brings each dawn. */
  bringTide() {
    for (const n of [...this.nodes.values()]) if (n.tide) this.dropNode(n)
    const spots: [number, number][] = []
    for (let tries = 0; tries < 4000 && spots.length < 9; tries++) {
      const a = range(this.rng, 0.12, Math.PI - 0.12)
      const r = range(this.rng, 60, 125)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const h = this.terrain.h(x, z)
      if (h < 0.12 || h > 0.5 || this.terrain.biome(x, z) !== 'beach') continue
      if (this.floorAt(x, z) || spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 7)) continue
      spots.push([x, z])
    }
    spots.forEach(([x, z], i) => {
      const kind: NodeKind = i === 0 ? 'crate' : i === 1 ? 'bottle' : i === 2 && this.rng() < 0.4 ? 'crate' : 'driftwood'
      const n = makeNode(this.nextId++, kind, x, z, this.rng)
      n.tide = true
      if (kind === 'bottle') n.note = `d${Math.floor(this.rng() * DRIFT_NOTES.length)}`
      this.addNode(n)
    })
    for (const l of this.terrain.lands) if (l.ready && l !== this.terrain.home && this.up.has(l.id)) this.drift(l, 5)
  }
  /** The same on an island across the sea. */
  private drift(l: Land, n: number) {
    for (let tries = 0; tries < 900 && n > 0; tries++) {
      const [x, z] = [range(this.rng, -115, 115), range(this.rng, -115, 115)]
      const h = l.h(x, z)
      if (h < 0.12 || h > 0.5 || l.biome(x, z) !== 'beach' || this.floorAt(l.ox + x, l.oz + z) || [...this.nodesNear(l.ox + x, l.oz + z, 5)].length > 1) continue
      const kind: NodeKind = n === 5 ? 'crate' : n === 4 ? 'bottle' : n === 3 && this.rng() < 0.5 ? 'barrel' : 'driftwood'
      const q = makeNode(this.nextId++, kind, l.ox + x, l.oz + z, this.rng)
      q.tide = true
      if (kind === 'bottle') q.note = `d${Math.floor(this.rng() * DRIFT_NOTES.length)}`
      this.addNode(q)
      n--
    }
  }

  // ---------------------------------------------------------------- people

  newPerson(id: string, name: string, look: Look): Player {
    return {
      id, name, look, x: SPAWN.x, z: SPAWN.z, y: 0, dir: Math.PI, speed: 0, hp: 100, max: 100, food: 70,
      skills: Object.fromEntries(SKILL_IDS.map((s) => [s, 0])) as Record<SkillId, number>,
      bag: Array(BAG_SLOTS).fill(null),
      gear: { hand: null, body: null, head: null, back: null, pack: null },
      act: { k: 'idle' }, goal: null, path: null, input: { x: 0, z: 0 }, home: null, notes: [],
      dead: 0, safe: 0, rollWait: 0, hurtAt: -99, repath: 0, seen: new Uint8Array(SEEN * SEEN), saw: {}, sailed: new Uint8Array(SAILED * SAILED), aboard: null, warm: 0, crosses: [], been: [], ride: null, deeds: DEEDS(),
      ...FRESH(),
    }
  }
  addPlayer(id: string, name: string, look: Look): Player {
    const p = this.newPerson(id, name, look)
    this.names[id] = name
    p.y = this.groundY(p.x, p.z)
    this.players.push(p)
    return p
  }

  gain(p: Player, skill: SkillId, amount = 1) {
    const s = p.skills[skill]
    if (s >= 100) return
    const chance = clamp(1.02 - s / 105, 0.05, 1)
    if (this.rng() > chance) return
    const up = Math.round((0.2 + this.rng() * 0.6) * amount * (s < 15 ? 1.6 : 1) * 10) / 10
    const was = titleOf(p.skills)
    p.skills[skill] = Math.min(100, Math.round((s + up) * 10) / 10)
    this.emit({ t: 'skill', by: p.id, skill, to: p.skills[skill], up })
    const now = titleOf(p.skills)
    if (now !== was) this.emit({ t: 'title', by: p.id, title: now })
  }

  say(p: Player, text: string) {
    this.emit({ t: 'say', by: p.id, text })
  }

  count(p: Player, id: ItemId): number {
    let n = 0
    for (const s of p.bag) if (s?.id === id) n += s.n
    return n
  }
  /** Puts things in a bag. Whatever does not fit is left on the ground. */
  give(p: Player, stack: Stack, quiet = false) {
    let left = stack.n
    const total = left
    if (!stack.make) {
      for (const s of p.bag) {
        if (left && s && s.id === stack.id && !s.make && s.n < stackMax(s.id)) {
          const k = Math.min(left, stackMax(s.id) - s.n)
          s.n += k
          left -= k
        }
      }
    }
    while (left > 0) {
      const i = p.bag.indexOf(null)
      if (i < 0) break
      const k = Math.min(left, stack.make ? 1 : stackMax(stack.id))
      p.bag[i] = { ...stack, n: k }
      left -= k
    }
    if (!quiet && total > left) this.emit({ t: 'gain', by: p.id, id: stack.id, n: total - left, x: p.x, z: p.z, make: stack.make })
    if (left > 0) {
      this.say(p, '가방이 가득 찼습니다')
      this.leave(p.x + 0.6, p.z + 0.4, [{ ...stack, n: left }], p.id)
    }
  }
  take(p: Player, id: ItemId, n: number): boolean {
    if (this.count(p, id) < n) return false
    for (let i = p.bag.length - 1; i >= 0 && n > 0; i--) {
      const s = p.bag[i]
      if (s?.id !== id) continue
      const k = Math.min(n, s.n)
      s.n -= k
      n -= k
      if (s.n === 0) p.bag[i] = null
    }
    return true
  }
  leave(x: number, z: number, items: Stack[], owner: string, kind: Pile['kind'] = 'pile') {
    if (kind === 'pile') {
      for (const q of this.piles.values()) {
        if (q.kind === 'pile' && Math.hypot(q.x - x, q.z - z) < 1.4) {
          q.items.push(...items)
          q.until = this.days + 1
          return q
        }
      }
    }
    const pile: Pile = { id: this.nextId++, kind, x, z, items, owner, until: this.days + (kind === 'grave' ? 3 : 1) }
    this.piles.set(pile.id, pile)
    return pile
  }

  // What a person asks for ------------------------------------------------

  steer(p: Player, x: number, z: number) {
    const l = Math.hypot(x, z)
    p.input = l > 0.01 ? { x: x / Math.max(1, l), z: z / Math.max(1, l) } : { x: 0, z: 0 }
    if (l > 0.01 && !p.dead) {
      p.goal = null
      p.path = null
      p.course = null
      p.talking = null
      if (['work', 'craft', 'eat', 'toil', 'fish', 'mime', 'sit'].includes(p.act.k) || (p.act.k === 'swing' && p.act.hit)) p.act = { k: 'idle' }
    }
  }
  /** In the middle of something that walking does not cut short. */
  private busy(p: Player) {
    return p.act.k === 'roll' || p.act.k === 'cast' || p.act.k === 'leap' || p.act.k === 'cling'
  }
  goTo(p: Player, x: number, z: number): void {
    if (p.dead || p.act.k === 'sleep' || p.act.k === 'wake') return
    p.goal = null
    p.talking = null
    if (p.aboard !== null) return sailTo(this, p, x, z)
    if (p.led) p.led.to = { x, z, n: (p.led.to?.n ?? 0) + 1 }
    else p.path = this.route(this.gait(p), p.x, p.z, x, z, 0.6, p.mind ? 7000 : undefined)
    p.walk.left = -1
    if (!this.busy(p) && !(p.ride && p.act.k === 'swing')) p.act = { k: 'idle' }
  }
  /** Only those who play take to the water. */
  gait(p: Player): Walker {
    return p.mind || p.ride ? 'person' : 'swimmer'
  }
  use(p: Player, target: Target) {
    if (p.dead || p.act.k === 'sleep' || p.act.k === 'wake') return
    if (p.goal && p.goal.t === target.t && p.goal.id === target.id && p.act.k !== 'idle') return
    p.talking = null
    p.goal = target
    p.path = null
    p.repath = 0
    if (!this.busy(p) && p.act.k !== 'swing') p.act = { k: 'idle' }
  }
  /** Uses what one carries or wears. Asked for a moment too early, it waits its turn. */
  cast(p: Player, slot: Slot, x: number, z: number, wait = 0): string | null {
    const id = artAt(p, slot)
    if (!id || p.dead || p.act.k === 'sleep' || p.act.k === 'wake' || p.act.k === 'cling') return null
    if (p.swim) return '헤엄치는 동안에는 쓸 수 없습니다'
    if (p.aboard !== null && ['glide', 'moonfall', 'cutIn', 'gallop', 'shadow', 'hopShot'].includes(id)) leaveBoat(this, p, x, z)
    const a = ARTS[id]
    const later = () => {
      p.next = { slot, x, z, t: 0.6 }
      return null
    }
    if (p.cds[id]) return p.cds[id] < 0.4 ? later() : '아직 쓸 수 없습니다'
    if (bound(p) && !a.free) return later()
    if (id === 'firepots' && !p.mind && !this.take(p, 'firepot', 1)) return '불항아리가 없습니다. 유황으로 만듭니다'
    if (a.len <= 0.06) {
      const c = begin(this, p, id, x, z, 0)
      for (const [, f] of a.steps ?? []) f(this, p, c)
      return null
    }
    if (p.act.k === 'roll' || p.act.k === 'leap' || (p.act.k === 'cast' && !a.free)) return later()
    // Some things can only be done on one's own feet.
    if (p.ride && id === 'glide') this.dismount(p, false)
    if (p.act.k === 'swing') p.beat++
    p.next = null
    p.act = begin(this, p, id, x, z, wait)
    p.heat = Math.max(p.heat, a.use ? 4 : 0)
    if (!a.move && !p.ride) p.path = null
    // Whoever is meant by it is who one goes on fighting.
    if (a.use && !p.mind && !(p.goal && 'hit' in p.goal && p.goal.hit) && !p.input.x && !p.input.z) {
      const foe = this.nearFoe(p, a.aim === 'spot' ? x : p.x + Math.sin(p.dir) * 2.5, a.aim === 'spot' ? z : p.z + Math.cos(p.dir) * 2.5, 4)
      if (foe) p.goal = aimAt(foe)
    }
    return null
  }
  /** Whoever is close to a spot and at odds with this person. */
  nearFoe(p: Player, x: number, z: number, r: number, only?: (b: Body) => boolean): Body | null {
    let best: Body | null = null
    for (const b of [...this.players, ...this.animals]) {
      const d = Math.hypot(b.x - x, b.z - z) - girth(b)
      // Nobody strikes a tree stump for no reason, or the one that carries the sun.
      if (d >= r || !hostile(this, p, b) || (only && !only(b)) || (!isPerson(b) && (!SPECIES[b.sp].dmg || b.guise || (b.sp === 'hart' && b.angry <= 0)))) continue
      r = d
      best = b
    }
    return best
  }
  halt(p: Player) {
    p.goal = null
    p.path = null
    p.course = null
    if (!this.busy(p) && p.act.k !== 'sleep' && p.act.k !== 'wake') p.act = { k: 'idle' }
  }
  /** Out of the way with a roll, or, in the saddle, off the ground together. */
  roll(p: Player, dx: number, dz: number, from?: [number, number]) {
    if (p.swim || p.aboard !== null) return
    if (p.ride && RIDES[p.ride.sp] && !p.dead) return leap(this, p, dx, dz, from)
    if (p.dead || p.rollWait > 0 || p.act.k === 'sleep' || p.act.k === 'wake' || bound(p) || aura(p, 'root')) return
    // What has already been let loose cannot be rolled out of.
    if (p.act.k === 'cast' && p.act.i > 0 && p.act.t < p.act.len * 0.7) return
    if (p.act.k === 'cast') off(p, 'guard')
    const l = Math.hypot(dx, dz)
    if (l < 0.01) {
      dx = Math.sin(p.dir)
      dz = Math.cos(p.dir)
    } else {
      dx /= l
      dz /= l
    }
    p.act = { k: 'roll', t: 0, len: 0.46, dx, dz }
    p.dir = Math.atan2(dx, dz)
    p.path = null
    p.rollWait = 0.85
    p.safe = Math.max(p.safe, 0.4)
    p.next = null
    this.emit({ t: 'roll', by: p.id })
  }

  stations(p: Player): Set<Station> {
    const out = new Set<Station>()
    for (const s of this.propsNear(p.x, p.z, 4.5)) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 4.2) continue
      if (s.piece === 'campfire') out.add('fire')
      if (s.piece === 'bench') out.add('bench')
      if (s.piece === 'furnace') {
        out.add('furnace')
        out.add('fire')
      }
    }
    return out
  }
  craft(p: Player, recipeId: string, picks: ItemId[]): string | null {
    const r = RECIPES.find((q) => q.id === recipeId)
    if (!r || p.dead) return '지금은 만들 수 없습니다'
    if (r.station && !this.stations(p).has(r.station)) return `${{ fire: '모닥불', bench: '작업대', furnace: '화덕' }[r.station]} 가까이에서 만들 수 있습니다`
    const need = new Map<ItemId, number>()
    r.slots.forEach((s, i) => {
      const id = picks[i]
      need.set(id, (need.get(id) ?? 0) + s.n)
    })
    for (const [i, s] of r.slots.entries()) {
      const d = ITEMS[picks[i]] as { tags?: Tag[] } | undefined
      if (!d || (s.id && s.id !== picks[i]) || (s.tag && !d.tags?.includes(s.tag))) return '재료가 맞지 않습니다'
    }
    for (const [id, n] of need) if (this.count(p, id) < n) return '재료가 모자랍니다'
    this.dismount(p)
    p.goal = null
    p.path = null
    p.act = { k: 'craft', recipe: r.id, picks, t: 0, len: r.time * (1 - p.skills[r.skill] / 250) }
    return null
  }
  private finishCraft(p: Player, recipeId: string, picks: ItemId[]) {
    const r = RECIPES.find((q) => q.id === recipeId)!
    const need = new Map<ItemId, number>()
    r.slots.forEach((s, i) => need.set(picks[i], (need.get(picks[i]) ?? 0) + s.n))
    for (const [id, n] of need) if (this.count(p, id) < n) return
    for (const [id, n] of need) this.take(p, id, n)
    let out = r.out as ItemId
    if (r.id === 'dye') out = ({ flowerRed: 'dyeRed', flowerBlue: 'dyeBlue', flowerYellow: 'dyeYellow', flowerMoon: 'dyeMoon' } as Partial<Record<ItemId, ItemId>>)[picks[0]] ?? 'dyeRed'
    const stack: Stack = { id: out, n: r.n ?? 1 }
    if (item(out).kind === 'gear' || out === 'lock' || DISHES.includes(out)) {
      const s = p.skills[r.skill]
      const roll = this.rng() * 100 + s * 0.8
      stack.make = { parts: picks, q: roll > 128 ? 3 : roll > 86 ? 2 : roll < 14 ? 0 : 1, by: p.name }
    }
    this.give(p, stack, true)
    this.emit({ t: 'made', by: p.id, stack })
    this.gain(p, r.skill, 1.6)
    // The first tool of a kind goes straight to the hand.
    const slot = item(out).slot
    if (slot && !p.gear[slot]) {
      const i = p.bag.findIndex((q) => q?.id === out && q.make === stack.make)
      if (i >= 0) this.useSlot(p, i)
    }
  }

  /** Uses, wears or eats what is in a bag slot. */
  useSlot(p: Player, i: number) {
    const s = p.bag[i]
    if (!s || p.dead) return
    const d = item(s.id)
    if (s.id === 'firepot' || s.id === 'chart') return unrollOrThrow(this, p, i)
    if (d.slot) {
      const old = p.gear[d.slot]
      if (d.slot === 'pack' && old) {
        p.gear.pack = { ...s, n: 1 }
        p.bag[i] = old
        return
      }
      p.gear[d.slot] = { ...s, n: 1 }
      p.bag[i] = old
      if (d.slot === 'pack') while (p.bag.length < BAG_SLOTS + 8) p.bag.push(null)
      return
    }
    const st = statsOf(s)
    if (st.fill || st.heal) {
      const well = p.hp > maxHp(p) - 1
      if (d.kind === 'food' && p.food > 98 && well) return this.say(p, '배가 부릅니다')
      if (d.kind !== 'food' && well) return this.say(p, '다친 곳이 없습니다')
      if (p.cds.eat) return this.say(p, '아직 삼키는 중입니다')
      p.food = Math.min(100, p.food + (st.fill ?? 0))
      // It does its good over a few seconds, so nobody eats their way through a fight.
      if (st.heal) put(this, p, 'mend', 4, st.heal / 4)
      // Hot food warms, wet fruit cools.
      const warm = d.warm ?? (s.make ? Math.min(0, ...s.make.parts.map((q) => item(q).warm ?? 0)) * 0.5 : 0)
      if (warm) p.warm = clamp(p.warm + warm, warm > 0 ? -100 : Math.min(p.warm, -10), warm > 0 ? Math.max(p.warm, 10) : 100)
      // Some of it shines through.
      if (s.id === 'glowcap' || s.make?.parts.includes('glowcap')) put(this, p, 'glow', s.id === 'glowcap' ? 150 : 300)
      p.cds.eat = 5
      if (--s.n <= 0) p.bag[i] = null
      this.halt(p)
      p.act = { k: 'eat', t: 0, len: 0.8 }
      this.emit({ t: 'ate', by: p.id, id: s.id })
      return
    }
    if (d.dye !== undefined && d.kind === 'use') {
      const worn = p.gear.body ?? p.gear.back ?? p.gear.head
      if (!worn && !p.helm) return this.say(p, '물들일 옷을 입고 있지 않습니다')
      return this.dye(p, i, p.gear.body ? 'body' : p.gear.back ? 'back' : 'head')
    }
    if (s.id === 'lock') this.say(p, '당신의 상자를 열면 채울 수 있습니다')
    if (s.id === 'wire') this.say(p, '남의 자물쇠가 채워진 상자를 누르면 씁니다')
  }
  dye(p: Player, i: number, slot: GearSlot) {
    // Whoever stands at the helm of their own boat dyes its sail.
    const b = p.helm ? this.boats.get(p.aboard!) : undefined
    const color = p.bag[i] ? item(p.bag[i]!.id).dye : undefined
    if (b && b.own === p.id && color !== undefined) {
      b.dye = color
      this.take(p, p.bag[i]!.id, 1)
      this.emit({ t: 'dyed', by: p.id, color })
      return
    }
    const s = p.bag[i]
    const worn = p.gear[slot]
    if (!s || !worn?.make || item(s.id).dye === undefined) return
    worn.make = { ...worn.make, dye: item(s.id).dye }
    if (--s.n <= 0) p.bag[i] = null
    this.emit({ t: 'dyed', by: p.id, color: worn.make.dye! })
  }
  takeOff(p: Player, slot: GearSlot) {
    const g = p.gear[slot]
    if (!g) return
    if (slot === 'pack') {
      if (p.bag.slice(BAG_SLOTS).some(Boolean) || !p.bag.slice(0, BAG_SLOTS).includes(null)) return this.say(p, '배낭을 비워야 벗을 수 있습니다')
      p.bag.length = BAG_SLOTS
    }
    const i = p.bag.indexOf(null)
    if (i < 0) return this.say(p, '가방이 가득 찼습니다')
    p.bag[i] = g
    p.gear[slot] = null
  }
  putDown(p: Player, i: number) {
    const s = p.bag[i]
    if (!s || p.dead) return
    p.bag[i] = null
    toss(this, p, this.leave(p.x + Math.sin(p.dir) * 0.8, p.z + Math.cos(p.dir) * 0.8, [s], p.id))
  }
  move(p: Player, from: number, to: number, box?: Bag, way: 'bag' | 'in' | 'out' = 'bag') {
    const a = way === 'out' ? box! : p.bag
    const b = way === 'in' ? box! : p.bag
    const s = a[from]
    const q = b[to]
    if (!s || (a === b && from === to)) return
    if (q && q.id === s.id && !q.make && !s.make) {
      const k = Math.min(s.n, stackMax(s.id) - q.n)
      q.n += k
      s.n -= k
      if (s.n === 0) a[from] = null
    } else {
      a[from] = q ?? null
      b[to] = s
    }
  }
  /** Sends a whole stack to the other side. */
  shift(p: Player, from: number, box: Bag, way: 'in' | 'out') {
    const a = way === 'out' ? box : p.bag
    const b = way === 'in' ? box : p.bag
    const s = a[from]
    if (!s) return
    if (!s.make) for (const q of b) {
      if (q && q.id === s.id && !q.make && q.n < stackMax(q.id)) {
        const k = Math.min(s.n, stackMax(s.id) - q.n)
        q.n += k
        s.n -= k
        if (s.n === 0) {
          a[from] = null
          return
        }
      }
    }
    const i = b.indexOf(null)
    if (i >= 0) {
      b[i] = s
      a[from] = null
    }
  }

  /** Swaps in the best tool one carries for a job. */
  private ready(p: Player, stat: 'chop' | 'mine' | 'dmg'): number {
    let best = p.gear.hand ? (statsOf(p.gear.hand)[stat] ?? 0) : 0
    let at = -1
    p.bag.forEach((s, i) => {
      if (!s || item(s.id).slot !== 'hand') return
      const v = statsOf(s)[stat] ?? 0
      if (v > best + 0.01) {
        best = v
        at = i
      }
    })
    if (at >= 0) {
      const had = p.gear.hand
      if (stat !== 'dmg' && had?.make && ARMS.includes(had.id)) p.arm = had.make
      this.useSlot(p, at)
    }
    return best
  }
  /** Takes the weapon back that was put away for a tool. */
  private rearm(p: Player) {
    const i = p.bag.findIndex((s) => s?.make && s.make === p.arm)
    p.arm = null
    p.armWait = 0
    if (i >= 0) this.useSlot(p, i)
  }

  // A person's moment to moment -------------------------------------------

  private tickPlayer(p: Player, dt: number) {
    p.safe = Math.max(0, p.safe - dt)
    p.rollWait = Math.max(0, p.rollWait - dt)
    p.heat = Math.max(0, p.heat - dt)
    if (p.dead > 0) {
      p.dead -= dt
      p.speed = 0
      if (p.dead <= 0) this.wake(p)
      return
    }
    tickAuras(this, p, dt)
    if (p.hp <= 0) return
    const most = maxHp(p)
    if (!p.mind) {
      p.food = Math.max(0, p.food - dt * 0.075 * (p.gear.head?.id === 'hat' ? 0.7 : 1))
      this.look(p)
      this.notice(p, dt)
      chill(this, p, dt)
      this.dive(p, dt)
      if (p.hp <= 0) return
    }
    if (p.food > 0 && this.now - p.hurtAt > 5 && Math.abs(p.warm) < 80) p.hp += dt * (p.food > 60 ? 1.4 : 0.7)
    p.hp = Math.min(p.hp, most)
    if (p.led) this.heed(p, p.led, dt)
    if (p.act.k === 'leap') {
      // In the air there is nothing one could do about it.
      soar(this, p, p.act, dt)
      if (p.led) [p.led.px, p.led.pz] = [p.x, p.z]
      return
    }
    if (p.act.k === 'cling') return tickCling(this, p, p.act, dt)
    if (bound(p)) {
      p.speed = 0
      letGo(p)
      if (p.aboard === null) p.y = lerp(p.y, this.feetY(p), clamp(dt * 18))
      return
    }
    if (p.next && (p.next.t -= dt) > 0) {
      const q = p.next
      p.next = null
      this.cast(p, q.slot, q.x, q.z)
      if (p.next) (p.next as { t: number }).t = q.t
    } else p.next = null

    const a = p.act
    const pace_ = this.legs(p)
    let vx = 0
    let vz = 0
    let turned = false
    /** Whether the feet are moved by whoever plays. */
    let own = false
    if (a.k === 'roll') {
      a.t += dt
      const v = tumble(a)
      if (p.led) [[vx, vz], own] = [this.trail(p, p.led, 12), true]
      else [vx, vz] = [a.dx * v, a.dz * v]
      if (a.t >= a.len) p.act = { k: 'idle' }
    } else if (a.k === 'sleep') {
      a.t += dt
      if (a.t >= a.len && !p.mind) this.slumber(p, a, dt)
    } else if (a.k === 'wake') {
      a.t += dt
      if (a.t >= a.len) {
        p.act = { k: 'idle' }
        this.emit({ t: 'woke', by: p.id })
      }
    } else if (a.k === 'craft') {
      a.t += dt
      if (a.t >= a.len) {
        p.act = { k: 'idle' }
        this.finishCraft(p, a.recipe, a.picks)
      }
    } else if (a.k === 'eat') {
      a.t += dt
      if (a.t >= a.len) p.act = { k: 'idle' }
    } else if (a.k === 'toil') {
      a.t += dt
      if (a.t >= a.len) {
        p.act = { k: 'idle' }
        finishToil(this, p, a)
      }
    } else if (a.k === 'mime') {
      a.t += dt
      if (a.t >= a.len) p.act = { k: 'idle' }
    } else if (a.k === 'fish') tickFish(this, p, a, dt)
    else if (a.k === 'sit' && !p.mind) p.hp = Math.min(most, p.hp + dt * 2.4)
    else if (a.k === 'work') this.tickWork(p, a, dt)
    else if (a.k === 'swing') {
      this.tickSwing(p, a, dt)
      if (p.hp <= 0) return
      // The animal goes on while its rider strikes.
      if (p.ride && p.led) [[vx, vz], own] = [this.trail(p, p.led, this.leash(p, pace_)), true]
      else if (p.ride) [vx, vz] = this.amble(p, pace_, dt)
    } else if (a.k === 'cast') {
      const v = tickCast(this, p, a, dt)
      if (p.hp <= 0) return
      if (v) {
        ;[vx, vz] = v
        turned = true
      } else if (this.strides(p, a)) {
        const k = pace_ * this.strides(p, a)
        if (p.led && p.aboard === null) [[vx, vz], own] = [this.trail(p, p.led, this.leash(p, k)), true]
        else [vx, vz] = this.amble(p, k, dt)
      }
    }

    if (p.aboard !== null) {
      // The boat does the going. Hands are free for everything else.
      if (!p.mind && !p.goal && p.act.k === 'idle' && p.heat > 0 && this.now - p.hurtAt < 4) {
        const foe = this.nearFoe(p, p.x, p.z, 5.5, (b) => (isPerson(b) ? b.mind?.foe : b.foe) === p.id)
        if (foe) p.goal = aimAt(foe)
      }
      if (p.goal && p.act.k === 'idle') onDeck(this, p, dt)
      p.speed = 0
      return
    }
    if (p.act.k === 'idle' || p.act.k === 'eat') {
      own = !!p.led
      if (p.led && !p.goal) [vx, vz] = this.trail(p, p.led, this.leash(p, pace_))
      else if (p.input.x || p.input.z) {
        vx = p.input.x * pace_
        vz = p.input.z * pace_
      } else if (p.goal) [vx, vz] = this.pursue(p, dt, pace_)
      else if (p.path) [vx, vz] = this.follow(p, pace_, dt)
      if (!p.mind && !p.goal && !p.swim && p.heat > 0 && this.now - p.hurtAt < 4 && !(p.led ? p.led.busy : p.input.x || p.input.z || p.path)) {
        // Whoever stands there being struck strikes back.
        const foe = this.nearFoe(p, p.x, p.z, 4.5, (b) => (isPerson(b) ? b.mind?.foe : b.foe) === p.id)
        if (foe) p.goal = aimAt(foe)
      }
      if (p.arm && !(p.goal && (p.goal.t === 'node' || p.goal.t === 'struct')) && ((p.armWait += dt) > 1.6 || p.heat > 0)) this.rearm(p)
      if (p.goal?.t === 'node') p.armWait = 0
    }
    this.go(p, vx, vz, dt, a.k !== 'roll' && !turned, !!p.led && own)
    if (p.led && own) {
      p.led.px = p.x
      p.led.pz = p.z
      if (p.led.hop === p.led.seen && (p.act.k === 'idle' || p.act.k === 'eat' || p.act.k === 'roll')) p.dir = p.led.dir
    }
  }
  /** Metres per second at a run, in the saddle or in the water. */
  private legs(p: Player): number {
    if (p.ride) return pace(p) * paceOf(p)
    return pace(p) * (p.swim ? SWIM : RUN) * (Math.abs(p.warm) > 50 ? 0.86 : 1)
  }
  /** Share of the usual pace that is kept in the middle of an art. In the saddle the animal does the going. */
  private strides(p: Player, c: Cast): number {
    const a = ARTS[c.art]
    return c.t <= 0 ? 0 : p.ride ? (a.flow ? 0 : (a.ride ?? a.move ?? 1)) : (a.move ?? 0)
  }
  /** How fast a body may follow one who is moved on another screen. */
  private leash(p: Player, k: number): number {
    return p.ride ? Math.max(k, RIDES[p.ride.sp]!.run) * 1.5 : k * 1.5
  }
  /** Walks on in the middle of an art that leaves the feet free. */
  private amble(p: Player, k: number, dt: number): [number, number] {
    if (p.aboard !== null) return [0, 0]
    if (p.input.x || p.input.z) return [p.input.x * k, p.input.z * k]
    if (p.path) return this.follow(p, k, dt)
    if (p.goal && 'hit' in p.goal && p.goal.hit) {
      // Goes along with whoever it is meant for.
      const q = this.body(p.goal.id)
      const d = q ? Math.hypot(q.x - p.x, q.z - p.z) : 0
      if (q && d > (p.ride ? girth(p) + girth(q) + reachOf(p) * 0.7 : 1.5)) return [((q.x - p.x) / d) * k, ((q.z - p.z) / d) * k]
    }
    return [0, 0]
  }
  /** Moves the body, turns it the way it goes and sets its feet on the ground. `loose`: the wading has been done already. */
  private go(p: Player, vx: number, vz: number, dt: number, face: boolean, loose = false) {
    const ran = p.rein.run
    if (p.ride && !loose) [vx, vz] = canter(p, vx, vz, dt, face)
    const full = Math.hypot(vx, vz)
    if (full > 0.01) {
      const wade = p.swim || loose ? 1 : 1 - (p.ride ? 0.25 : 0.45) * clamp(this.wet(p.x, p.z) / 0.6)
      const [ox, oz] = [p.x, p.z]
      const went = this.slide(p, vx * dt * wade, vz * dt * wade, p.ride ? 0.45 : 0.3, this.gait(p))
      p.speed = lerp(p.speed, dt > 0 ? went / dt : 0, p.ride ? 0.5 : 0.4)
      if (p.ride) {
        const q = p.rein
        if (loose) this.shadowed(p, dt)
        else if (dt > 0 && went < full * wade * dt * 0.93) {
          // Something is in the way: it slides along it, or stops dead.
          const v = went / dt
          if (v < full * 0.45 && full > 5.5) {
            this.emit({ t: 'thud', by: p.id, x: p.x, z: p.z, n: full })
            q.run = false
            q.t = -0.8
          }
          Object.assign(q, { v: Math.min(q.v, Math.max(v * 1.02, q.v - 34 * dt)), vx: (p.x - ox) / dt, vz: (p.z - oz) / dt })
        }
        if (q.run && !ran) this.emit({ t: 'gallop', by: p.id, x: p.x, z: p.z })
        if (p.ride.owner) p.ride.bond = Math.min(100, (p.ride.bond ?? 0) + went * 0.004)
      } else if (face) p.dir = Math.atan2(vx, vz)
      // Nobody rides into a house.
      if (!this.mirror && p.ride && this.roofs.has(tileKey(tileOf(p.x), tileOf(p.z)))) {
        const [ix, iz] = [p.x, p.z]
        p.x = ox
        p.z = oz
        this.dismount(p, false)
        p.x = ix
        p.z = iz
      }
    } else p.speed = lerp(p.speed, 0, 0.5)
    p.y = lerp(p.y, this.feetY(p), clamp(dt * (p.swim ? 7 : 18)))
    if (p.ride) Object.assign(p.ride, { x: p.x, z: p.z, dir: p.dir, speed: p.speed, st: p.speed > 0.3 ? 'walk' : 'idle', hurt: 0 })
  }

  /** Of one who rides on another screen only the way they go is known. What that costs their animal is reckoned here. */
  private shadowed(p: Player, dt: number) {
    const [a, q] = [p.ride!, p.rein]
    const R = RIDES[a.sp]!
    q.run = p.speed > R.trot * 1.12
    Object.assign(q, { v: p.speed, vx: Math.sin(p.dir) * p.speed, vz: Math.cos(p.dir) * p.speed })
    a.wind = q.run ? Math.max(0, (a.wind ?? R.wind) - dt) : Math.min(R.wind * 1.45, (a.wind ?? R.wind) + (R.wind / R.rest) * dt)
  }

  // Feet that are moved on another screen --------------------------------

  /** Notices when the world has moved such a body, and when it is not where it is said to be. */
  private heed(p: Player, q: Led, dt: number) {
    if (Math.hypot(p.x - q.px, p.z - q.pz) > 0.004) q.hop++
    q.px = p.x
    q.pz = p.z
    // Until they have heard of it, what they say is about somewhere else.
    if (q.hop !== q.seen) {
      Object.assign(q, { x: p.x, z: p.z, off: 0 })
      return
    }
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    q.off = d > 1.4 ? q.off + dt : 0
    if (q.off < 1.2 && d < 12) return
    q.hop++
    q.off = 0
  }
  /** After them, at no more than so many metres per second. */
  private trail(p: Player, q: Led, most: number): [number, number] {
    const [dx, dz] = [q.x - p.x, q.z - p.z]
    const d = Math.hypot(dx, dz)
    if (q.hop !== q.seen || d < 0.02) return [0, 0]
    const v = Math.min(most, d / 0.1)
    return [(dx / d) * v, (dz / d) * v]
  }
  /** On a visitor's screen: their own feet move at once, the way the world will move them a moment later. */
  tread(p: Player, dt: number) {
    p.swim = p.aboard === null && !p.dead && this.terrain.deep(p.x, p.z) && !this.floorAt(p.x, p.z)
    if (p.aboard !== null || p.dead > 0) {
      p.speed = 0
      return
    }
    const a = p.act
    let v: [number, number] = [0, 0]
    if (a.k === 'leap') {
      soar(this, p, a, dt)
      return this.look(p)
    }
    if (a.k === 'cling') return tickCling(this, p, a, dt)
    if (a.k === 'roll') {
      a.t += dt
      v = [a.dx * tumble(a), a.dz * tumble(a)]
      if (a.t >= a.len) p.act = { k: 'idle' }
    } else if (!bound(p)) {
      const k = this.legs(p)
      if (a.k === 'cast') v = this.amble(p, k * this.strides(p, a), dt)
      else if (a.k === 'swing' && p.ride) v = this.amble(p, k, dt)
      else if (a.k === 'idle' || a.k === 'eat') {
        if (p.input.x || p.input.z) v = [p.input.x * k, p.input.z * k]
        else if (p.goal) v = this.pursue(p, dt, k)
        else if (p.path) v = this.follow(p, k, dt)
      }
    }
    this.go(p, ...v, dt, a.k !== 'roll')
    this.look(p)
  }

  /** The night is only skipped when nobody is left awake. Until then one lies there and rests. */
  private slumber(p: Player, a: Extract<Act, { k: 'sleep' }>, dt: number) {
    const real = this.players.filter((q) => !q.mind)
    const h = this.hour
    if (real.some((q) => q.act.k !== 'sleep' || q.act.t < q.act.len)) {
      p.hp = Math.min(maxHp(p), p.hp + dt * 3)
      if (a.t > a.len + 45 || (a.t > a.len + 4 && h > 6 && h < 18.5 && p.hp > maxHp(p) - 1)) this.rise(p)
      return
    }
    this.days += (h < 6 ? 6 - h : 30 - h) / 24
    this.morning()
    for (const q of real) {
      q.food = Math.max(12, q.food - 14)
      q.hp = maxHp(q)
      this.rise(q)
    }
  }
  /** Gets up from a bed. */
  rise(p: Player) {
    if (p.act.k === 'sleep') p.act = { k: 'wake', t: 0, len: 1.2 }
  }

  /** Height of the soles: on the ground, or hanging in the water. */
  feetY(p: Player): number {
    if (p.act.k === 'leap' && p.act.high) return airY(this, p.act)
    return p.swim ? this.tide() - 1.2 : this.groundY(p.x, p.z)
  }
  /** Swimming takes strength, and what one wears drags. */
  private dive(p: Player, dt: number) {
    const swim = p.aboard === null && !p.dead && this.terrain.deep(p.x, p.z) && !this.floorAt(p.x, p.z)
    if (swim !== p.swim) {
      p.swim = swim
      this.emit({ t: 'swim', by: p.id, on: swim, x: p.x, z: p.z })
      if (swim) {
        if (p.ride) this.dismount(p, false)
        if (p.act.k !== 'idle' && p.act.k !== 'eat') p.act = { k: 'idle' }
        p.sow = null
      }
    }
    if (!swim) {
      p.breath = Math.min(BREATH, p.breath + dt * 9)
      return
    }
    const slick = [p.gear.body, p.gear.back, p.gear.head].filter((s) => s?.make && (s.make.parts[0] === 'hideSeal' || s.make.parts[0] === 'hideShark')).length
    p.breath -= (dt * (1 + this.armor(p) / 26)) / (1 + slick * 0.45)
    if (p.breath > 0) return
    if (p.breath < -1) {
      p.breath = 0
      hit(this, null, p, 7, { sure: true, dot: true })
      if (p.hp > 0) this.say(p, '힘이 빠집니다. 뭍으로 가야 합니다')
    }
  }

  /** What this person could offer an animal that is still wild and calm. */
  treat(p: Player, a: Animal): ItemId | null {
    if (a.owner || a.foe !== null || a.angry > 0 || a.age < 0.7) return null
    return SPECIES[a.sp].likes?.find((id) => this.count(p, id) > 0) ?? null
  }
  /** Bite by bite it gets used to whoever feeds it, and in the end it lets itself be ridden. */
  private feed(p: Player, a: Animal, id: ItemId) {
    this.take(p, id, 1)
    a.trust = Math.min(1, (a.trust ?? 0) + (range(this.rng, 0.16, 0.24) + p.skills.tame / 400) * (a.sp === 'bear' || a.sp === 'scorpion' ? 0.5 : a.sp === 'wolf' ? 0.8 : a.sp === 'rabbit' ? 2 : 1))
    // With every bite it gets larger, until it could carry somebody.
    const R = RIDES[a.sp]
    if (R && R.size > (a.big ?? 1)) {
      const share = a.hp / maxHp(a)
      a.big = Math.max(a.big ?? 1, lerp(1, R.size, a.trust))
      a.hp = share * maxHp(a)
    }
    a.dir = Math.atan2(p.x - a.x, p.z - a.z)
    a.st = 'eat'
    a.t = 1.6
    a.hunger = Math.max(0, a.hunger - 0.2)
    this.gain(p, 'tame', 1.6)
    const won = a.trust >= 1
    if (won) {
      a.owner = p.id
      a.home = undefined
    }
    this.emit({ t: 'fed', by: p.id, id: a.id, sp: a.sp, x: a.x, z: a.z, won })
    p.act = { k: 'eat', t: 0, len: 1.15 }
    if (won || !this.treat(p, a)) p.goal = null
  }
  /** Up on its back, at whatever pace it is going. One that has been whistled for takes its person on to wherever they were going. */
  mount(p: Player, a: Animal) {
    const i = this.animals.indexOf(a)
    if (i < 0 || p.ride) return
    this.animals.splice(i, 1)
    const on = a.call ? p.path?.at(-1) : undefined
    Object.assign(p, { ride: a, x: a.x, z: a.z, dir: a.dir, path: null, repath: 0, act: { k: 'idle' }, ...(a.call ? {} : { goal: null }) })
    if (a.owner === p.id) p.steed = a.id
    const v = Math.max(a.speed, Math.min(p.speed, 5))
    Object.assign(p.rein, { v, vx: Math.sin(p.dir) * v, vz: Math.cos(p.dir) * v, run: false, t: 0 })
    Object.assign(a, { call: 0, foe: null, cast: null, stuck: 0, stay: false, detour: false })
    this.emit({ t: 'ride', by: p.id, on: true, x: p.x, z: p.z })
    if (on && !p.led) this.goTo(p, on[0], on[1])
  }
  /** Down again, on the left side if there is room. */
  dismount(p: Player, step = true) {
    const a = p.ride
    if (!a) return
    p.ride = null
    letGo(p)
    if (p.act.k === 'leap' || p.act.k === 'cling') p.act = { k: 'idle' }
    Object.assign(a, { x: p.x, z: p.z, dir: p.dir, speed: 0, st: 'idle', t: 2, stuck: 0 })
    this.animals.push(a)
    if (step) for (let i = 0; i < 4; i++) this.slide(p, Math.cos(a.dir) * 0.3, -Math.sin(a.dir) * 0.3, 0.3, 'person')
    this.emit({ t: 'ride', by: p.id, on: false, x: p.x, z: p.z })
  }

  private look(p: Player) {
    const c = SIZE / SEEN
    // One sees further over open water.
    const out = p.aboard !== null || p.swim
    const R = p.aboard !== null ? 38 : 17
    if (out) {
      const q = WORLD / SAILED
      const [x, z] = [(p.x + WORLD / 2) / q, (p.z + WORLD / 2) / q]
      for (let i = Math.floor(x - R / q); i <= x + R / q; i++) for (let j = Math.floor(z - R / q); j <= z + R / q; j++)
        if (i >= 0 && j >= 0 && i < SAILED && j < SAILED && Math.hypot(i + 0.5 - x, j + 0.5 - z) * q < R + 4) p.sailed[j * SAILED + i] = 1
    }
    for (const l of this.terrain.lands) {
      const [x, z] = [p.x - l.ox, p.z - l.oz]
      if (!l.ready || Math.abs(x) > HALF + R || Math.abs(z) > HALF + R) continue
      const grid = l === this.terrain.home ? p.seen : (p.saw[l.id] ??= new Uint8Array(SEEN * SEEN))
      for (let i = Math.max(0, Math.floor((x - R + HALF) / c)); i <= Math.min(SEEN - 1, (x + R + HALF) / c); i++)
        for (let j = Math.max(0, Math.floor((z - R + HALF) / c)); j <= Math.min(SEEN - 1, (z + R + HALF) / c); j++)
          if (Math.hypot((i + 0.5) * c - HALF - x, (j + 0.5) * c - HALF - z) < R) grid[j * SEEN + i] = 1
    }
  }

  /** Coming to another place, once one is properly there. */
  private notice(p: Player, dt: number) {
    if (p.act.k === 'sleep' || (p.act.k === 'wake' && p.act.t < 1.8)) return
    const id = placeAt(this, p.x, p.z)
    p.placeT = id && id !== p.place ? p.placeT + dt : 0
    if (!id || p.placeT < 0.8) return
    p.place = id
    p.placeT = 0
    const first = !p.been.includes(id)
    if (first) p.been.push(id)
    this.emit({ t: 'place', by: p.id, id, first })
  }

  private follow(p: Player, speed: number, dt: number): [number, number] {
    const go = p.walk
    while (p.path && p.path.length) {
      const [x, z] = p.path[0]
      const d = Math.hypot(x - p.x, z - p.z)
      const next = p.path[1]
      // In the saddle one cuts the corner as soon as the way beyond it is in sight.
      if (p.ride ? d < (next ? 0.9 : 0.45) || (next && d < 2.8 && this.sees('person', p.x, p.z, next[0], next[1])) : d < (next ? 0.35 : 0.12)) {
        p.path.shift()
        continue
      }
      // Whoever comes no nearer to where they are going gives it up.
      if (go.left !== p.path.length || d < go.best - 0.05) Object.assign(go, { left: p.path.length, best: d, t: 0 })
      else if ((go.t += dt) > (p.ride ? 2.4 : 0.7)) {
        go.left = -1
        return this.forget(p)
      }
      const v = p.ride ? holdBack(p, p.path, speed) : speed
      return [((x - p.x) / d) * v, ((z - p.z) / d) * v]
    }
    p.path = null
    go.left = -1
    return [0, 0]
  }

  /** Where whatever is after lies, and how close one has to come to lay hands on it. */
  private within(p: Player, g: Target): [x: number, z: number, reach: number] | null {
    if (g.t === 'node') {
      const n = this.nodes.get(g.id)
      return !n || n.gone ? null : [n.x, n.z, NODES[n.kind].solid ? NODES[n.kind].solid * n.s + 0.85 : NODES[n.kind].afloat ? 1.6 : 0.95]
    }
    if (g.t === 'animal' || g.t === 'person') {
      const n = this.body(g.id)
      if (!n || n.hp <= 0 || (isPerson(n) ? n.dead > 0 : n.under === DEEP)) return null
      let reach = g.hit ? girth(n) + reachOf(p) * 0.85 + girth(p) - 0.35 : girth(n) + 1.3
      if (g.hit && far(p.gear.hand)) {
        reach = reachOf(p)
        if (Math.hypot(n.x - p.x, n.z - p.z) < reach && (this.walled(p.x, p.z, n.x, n.z) || !this.clearShot(p, n))) reach = 1.5
      }
      return [n.x, n.z, reach]
    }
    if (g.t === 'struct' || g.t === 'pile') {
      const s = (g.t === 'pile' ? this.piles : this.structs).get(g.id)
      // One steps in front of what hangs on a wall.
      if (s && 'piece' in s && PIECES[s.piece].layer === 'hang') return [s.x + Math.sin(s.r * (Math.PI / 2)) * 1.05, s.z + Math.cos(s.r * (Math.PI / 2)) * 1.05, 0.7]
      return s ? [s.x, s.z, g.t === 'struct' || p.swim ? 1.5 : 1.1] : null
    }
    if (g.t === 'boat') {
      const b = this.boats.get(g.id)
      return b ? [...nearSide(b, p.x, p.z), 3.4] : null
    }
    return [this.keeper.x, this.keeper.z, 3.4]
  }
  /** Walks up to whatever was asked for and starts on it. */
  private pursue(p: Player, dt: number, pace: number): [number, number] {
    const g = p.goal!
    const at = this.within(p, g)
    if (!at) return this.forget(p)
    const [tx, tz, reach] = at
    const d = Math.hypot(tx - p.x, tz - p.z)
    // Between two screens there is always a little play. A visitor goes a hand closer and waits for word.
    if (d <= reach + (p.led ? 0.45 : this.mirror ? -0.15 : 0)) {
      p.path = null
      if (!p.ride) p.dir = Math.atan2(tx - p.x, tz - p.z)
      if (!this.mirror) this.arrive(p, g)
      return [0, 0]
    }
    if (p.led) return this.trail(p, p.led, this.leash(p, pace))
    // Nobody runs up to one that does not know them.
    if (g.t === 'animal' && !g.hit && d < 7.5 && !p.ride) {
      const a = this.animals.find((q) => q.id === g.id)
      if (a && !a.owner) pace = Math.min(pace, 2.3)
    }
    if (p.ride) pace = Math.min(pace, 1.6 + Math.sqrt(2 * RIDES[p.ride.sp]!.stop * 0.7 * Math.max(0, d - reach)))
    p.repath -= dt
    if (!p.path || ((g.t === 'animal' || g.t === 'person') && p.repath <= 0)) {
      p.repath = 0.35
      p.path = this.route(this.gait(p), p.x, p.z, tx, tz, reach, p.mind ? 7000 : undefined)
      p.walk.left = -1
      const end = p.path[p.path.length - 1]
      if (!end || (Math.hypot(end[0] - tx, end[1] - tz) > reach + 1.5 && Math.hypot(end[0] - p.x, end[1] - p.z) < 0.8)) {
        if (!p.mind) this.say(p, '그쪽으로는 갈 수 없습니다')
        return this.forget(p)
      }
    }
    const v = this.follow(p, pace, dt)
    if (!p.path && d > reach) {
      // Close, but something is in the way.
      if (this.sees(this.gait(p), p.x, p.z, tx, tz) || d < reach + 0.7) return [((tx - p.x) / d) * pace, ((tz - p.z) / d) * pace]
      return this.forget(p)
    }
    return v
  }
  /** Whether nothing higher than a head stands between. */
  private clearShot(p: Player, b: Body): boolean {
    const g = this.groundY(p.x, p.z) + 1.55
    const d = Math.hypot(b.x - p.x, b.z - p.z)
    for (let k = 1; k < d; k += 1) if (this.terrain.h(lerp(p.x, b.x, k / d), lerp(p.z, b.z, k / d)) > g) return false
    return true
  }
  private forget(p: Player): [number, number] {
    p.goal = null
    p.path = null
    return [0, 0]
  }

  arrive(p: Player, g: Target) {
    if (p.swim && ((g.t === 'animal' || g.t === 'person') || g.t === 'struct')) {
      this.say(p, '헤엄치는 동안에는 손을 쓸 수 없습니다')
      this.forget(p)
      return
    }
    if (g.t === 'boat') {
      p.goal = null
      this.dismount(p, false)
      const why = board(this, p, this.boats.get(g.id)!)
      if (why) this.say(p, why)
      return
    }
    // Hands are free for work only on the ground. Striking, talking and marvelling can be done from the saddle.
    if (p.ride && g.t !== 'keeper' && !('hit' in g && g.hit) && !(g.t === 'person' && !g.sly)) return this.dismount(p)
    if (g.t === 'node') {
      const n = this.nodes.get(g.id)!
      const d = NODES[n.kind]
      if (n.kind === 'moonflower' && !this.night) {
        this.say(p, '해가 있는 동안에는 봉오리를 열지 않습니다')
        this.forget(p)
        return
      }
      let tool: 'axe' | 'pick' | 'hand' = 'hand'
      if (d.tool) {
        const v = this.ready(p, d.tool === 'axe' ? 'chop' : 'mine')
        if (v > 0) tool = d.tool
        else if (!d.bare) {
          this.say(p, '맨손으로는 캘 수 없습니다')
          this.forget(p)
          return
        } else if (n.bare >= 2) {
          this.say(p, '손으로 딸 만한 것이 더 없습니다')
          this.forget(p)
          return
        }
      }
      const speed = tool === 'hand' ? 1 : (statsOf(p.gear.hand!).speed ?? 1)
      const len = (tool === 'hand' ? (d.tool ? 0.9 : 0.55) : 0.86) / (speed * (1 + p.skills[d.skill] / 220))
      p.act = { k: 'work', id: n.id, t: 0, len, hit: false, tool }
    } else if ((g.t === 'animal' || g.t === 'person') && g.hit) {
      // Bare hands reach for the best weapon in the bag, a chosen one stays.
      if (p.arm) this.rearm(p)
      if (!p.gear.hand || p.gear.hand.id === 'pick') this.ready(p, 'dmg')
      const s = p.gear.hand ? (statsOf(p.gear.hand).speed ?? 1) : 1.2
      p.act = { k: 'swing', id: g.id, t: 0, len: 0.78 / (s * tempo(p) * (1 + p.skills[mastery(p.gear.hand)] / 320)), hit: false, n: p.beat++ }
      this.emit({ t: 'swing', by: p.id, n: p.act.n, len: p.act.len })
    } else if (g.t === 'animal') {
      const a = this.animals.find((q) => q.id === g.id)!
      p.goal = null
      if (a.owner === p.id && a.down) {
        p.goal = g
        return nurse(this, p, a)
      }
      if (a.owner === p.id) {
        if (RIDES[a.sp] && a.age >= 0.95) return this.mount(p, a)
        // Stay here, or come along again.
        a.stay = !a.stay
        a.foe = null
        a.st = a.stay ? 'rest' : 'idle'
        a.t = 3
        p.act = { k: 'eat', t: 0, len: 0.5 }
        this.say(p, a.stay ? `${SPECIES[a.sp].name}에게 기다리라고 했습니다` : `${SPECIES[a.sp].name}에게 따라오라고 했습니다`)
        return
      }
      if (g.sly && !a.owner && carries(a)) return grab(this, p, a)
      const treat = this.treat(p, a)
      if (!treat) return
      p.goal = g
      this.feed(p, a, treat)
    } else if (g.t === 'person') {
      p.goal = null
      // Two who play settle between themselves what comes next.
      if (!this.players.find((q) => q.id === g.id)?.mind) return this.emit({ t: 'meet', by: p.id, who: g.id })
      if (g.sly) return this.emit({ t: 'pocket', by: p.id, who: g.id })
      p.talking = g.id
      this.emit({ t: 'talk', by: p.id, who: g.id })
    } else if (g.t === 'pile') {
      const q = this.piles.get(g.id)!
      this.piles.delete(q.id)
      for (const s of q.items) this.give(p, s)
      p.goal = null
      p.act = { k: 'eat', t: 0, len: 0.45 }
    } else if (g.t === 'keeper') {
      p.goal = null
      this.emit({ t: 'cry', sp: 'keeper', x: this.keeper.x, z: this.keeper.z, mood: 'call' })
    } else {
      const s = this.structs.get(g.id)!
      p.goal = null
      if (PIECES[s.piece].layer === 'hang') p.dir = s.r * (Math.PI / 2) + Math.PI
      if (g.t === 'struct' && g.art) return onward(this, p, g.id, g.art, g.rest)
      if (s.piece === 'plot') return tend(this, p, s)
      if (s.piece === 'chair') {
        if (this.players.some((q) => q !== p && !q.dead && q.act.k !== 'work' && Math.hypot(q.x - s.x, q.z - s.z) < 0.35)) return this.say(p, '누가 앉아 있습니다')
        Object.assign(p, { x: s.x, z: s.z, dir: s.r * (Math.PI / 2), act: { k: 'sit' } })
        return
      }
      if ((s.piece === 'bed' || s.piece === 'tent') && s.own) return this.say(p, '남의 잠자리입니다')
      if (s.piece === 'bed' || s.piece === 'tent') {
        p.home = { x: s.x, z: s.z }
        if (!this.night && this.hour < 18.5) this.say(p, '이제 여기서 깨어납니다. 아직은 잠이 오지 않습니다')
        else if (p.heat > 0 || this.animals.some((q) => q.foe === p.id) || this.players.some((q) => q.mind?.foe === p.id)) this.say(p, '쫓기는 동안에는 잘 수 없습니다')
        else {
          p.x = s.x
          p.z = s.z
          p.dir = s.r * (Math.PI / 2)
          p.act = { k: 'sleep', t: 0, len: 2.2 }
        }
      } else tackle(this, p, s)
    }
  }

  private tickWork(p: Player, a: Extract<Act, { k: 'work' }>, dt: number) {
    a.t += dt
    const n = this.nodes.get(a.id)
    if (!n || n.gone) {
      p.act = { k: 'idle' }
      return
    }
    p.dir = Math.atan2(n.x - p.x, n.z - p.z)
    const d = NODES[n.kind]
    if (!a.hit && a.t >= a.len * 0.55) {
      a.hit = true
      this.emit({ t: 'hitNode', id: n.id, x: n.x, z: n.z, kind: n.kind, by: p.id })
      const skill = p.skills[d.skill]
      if (a.tool === 'hand' && d.tool) {
        n.bare++
        this.changes?.nodes.add(n.id)
        const b = d.bare!
        this.give(p, { id: b.id, n: Math.round(range(this.rng, b.n[0], b.n[1])) })
        this.gain(p, 'forage', 0.5)
        if (d.thorns) {
          this.say(p, '가시에 찔렸습니다')
          hit(this, null, p, d.thorns, { sure: true, dot: true })
          if (p.hp <= 0) return
        }
      } else if (d.tool) {
        const power = statsOf(p.gear.hand!)[d.tool === 'axe' ? 'chop' : 'mine'] ?? 5
        n.hp -= power * (1 + skill / 160)
        this.gain(p, d.skill, 0.8)
        if (n.hp <= 0) {
          this.reap(p, n)
          // The trees that shade the village are somebody's.
          if (d.tool === 'axe' && !p.mind && this.village && Math.hypot(n.x - this.village[0], n.z - this.village[1]) < 15) crime(this, p, 'felling', null)
        }
      } else {
        this.gain(p, 'forage', 1)
        this.reap(p, n)
      }
    }
    if (a.t >= a.len) {
      p.act = { k: 'idle' }
      if (this.nodes.get(a.id)?.gone !== false) {
        p.goal = null
        this.nextNode(p, n)
      } else if (a.tool === 'hand' && n.bare >= 2) p.goal = null
    }
  }
  /** Keeps going with the next one nearby, so one click is enough. */
  private nextNode(p: Player, n: Node) {
    if (LOOT.includes(n.kind) || n.kind === 'bottle') return
    let best: Node | null = null
    let bd = NODES[n.kind].solid ? 7.5 : 5.5
    for (const q of this.nodesNear(p.x, p.z, bd)) {
      if (q.gone || q.kind !== n.kind) continue
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d < bd) {
        bd = d
        best = q
      }
    }
    if (best && p.bag.includes(null)) {
      p.goal = { t: 'node', id: best.id }
      p.path = null
    }
  }
  private reap(p: Player, n: Node) {
    const d = NODES[n.kind]
    if (n.kind === 'bottle') {
      const drift = n.note!.startsWith('d')
      const note = drift ? null : noteOf(n.note!)
      if (!p.notes.includes(n.note!)) p.notes.push(n.note!)
      this.emit({ t: 'read', by: p.id, title: note?.title ?? '병에 든 쪽지', text: note?.text ?? DRIFT_NOTES[Number(n.note!.slice(1))] })
      this.finishNode(n, p.id, p.dir)
      return
    }
    if (n.kind !== 'crate' && LOOT.includes(n.kind)) {
      for (const s of plunder(this, p, n)) this.give(p, s)
      this.gain(p, d.skill, 1.2)
      this.finishNode(n, p.id, p.dir)
      return
    }
    if (n.kind === 'crate') {
      const pool: [ItemId, number][] = [['dyeWhite', 1], ['dyeInk', 1], ['dyeJade', 1], ['copper', 2], ['obsidian', 2], ['fiber', 12], ['hideDeer', 3], ['coconut', 4], ['iron', 2], ['barley', 5], ['pumpkin', 2], ['coin', 18]]
      const a = pool.splice(Math.floor(this.rng() * 3), 1)[0]
      const b = pool[2 + Math.floor(this.rng() * (pool.length - 2))]
      this.give(p, { id: a[0], n: a[1] })
      this.give(p, { id: b[0], n: b[1] })
      this.finishNode(n, p.id, p.dir)
      return
    }
    const more = 1 + p.skills[d.skill] / 130
    // Those who walk with someone work for them.
    const to = (p.mind?.with && this.players.find((q) => q.id === p.mind!.with)) || p
    for (const y of d.yields) {
      if (y.chance !== undefined && this.rng() > y.chance) continue
      const k = Math.round(range(this.rng, y.n[0], y.n[1]) * more * (d.solid ? n.s : 1))
      if (k > 0) this.give(to, { id: y.id, n: k })
    }
    this.gain(p, d.skill, 1.2)
    this.finishNode(n, p.id, p.dir)
  }

  /** Something heavy runs into small trees, and they give way. */
  ram(p: Player, n: number) {
    const [x, z] = [p.x + Math.sin(p.dir) * 0.7, p.z + Math.cos(p.dir) * 0.7]
    for (const t of [...this.nodesNear(x, z, 1.6)]) {
      const d = NODES[t.kind]
      if (t.gone || d.tool !== 'axe' || d.solid > 0.5 || Math.hypot(t.x - x, t.z - z) > d.solid * t.s + 0.95) continue
      t.hp -= n
      this.emit({ t: 'hitNode', id: t.id, x: t.x, z: t.z, kind: t.kind, by: p.id })
      if (t.hp <= 0) this.reap(p, t)
    }
  }
  private tickSwing(p: Player, a: Extract<Act, { k: 'swing' }>, dt: number) {
    a.t += dt
    const n = this.body(a.id)
    const dir = n ? Math.atan2(n.x - p.x, n.z - p.z) : p.dir
    // In the saddle only the shoulders turn.
    if (!p.ride) p.dir = dir
    if (!a.hit && a.t >= a.len * 0.42) {
      a.hit = true
      const hand = p.gear.hand
      const reach = reachOf(p) + girth(p) - 0.35
      if (far(hand)) {
        // Aims at where the other will be.
        if (n) {
          const v = hand!.id === 'bow' ? 26 : 17
          const t = Math.hypot(n.x - p.x, n.z - p.z) / v
          const [x, z] = [n.x + Math.sin(n.dir) * n.speed * t * 0.85, n.z + Math.cos(n.dir) * n.speed * t * 0.85]
          const el = elementOf(hand)
          shoot(this, p, hand!.id === 'bow' ? 'arrow' : 'ember', Math.atan2(x - p.x, z - p.z), { range: reach + 2.5, v, mul: 1, r: 0.35, el, blow: { kind: el, push: 0.2 } })
          this.emit({ t: 'fx', k: 'loose', who: p.id, x: p.x, z: p.z, dir, el })
        }
      } else {
        this.emit({ t: 'fx', k: 'slash', who: p.id, x: p.x, z: p.z, dir, r: reach + 0.5, time: 0.85, n: (hand ? (hand.id === 'hammer' || hand.id === 'pick' ? 2 : hand.id === 'torch' ? 6 : 0) : 4) + (a.n % 2) * (hand?.id === 'hammer' || hand?.id === 'pick' || hand?.id === 'torch' ? 0 : 1) })
        // Over the side of a boat one leans out.
        if (n && Math.hypot(n.x - p.x, n.z - p.z) < girth(n) + reach + (p.aboard === null ? 0.6 : 2.2)) {
          const dmg = power(this, p)
          // Whoever crowds in beside gets half of it.
          for (const q of [...this.players, ...this.animals]) {
            if (q === n || !hostile(this, p, q) || Math.hypot(q.x - p.x, q.z - p.z) > girth(q) + reach || Math.abs(turn(dir, Math.atan2(q.x - p.x, q.z - p.z))) > 0.8) continue
            if (isPerson(q) || q.foe !== null) hit(this, p, q, dmg * 0.5)
          }
          hit(this, p, n, dmg, hand?.id === 'torch' ? { kind: 'fire', burn: 0.12 } : {})
        }
      }
    }
    if (p.act === a && a.t >= a.len) p.act = { k: 'idle' }
  }
  armor(p: Player): number {
    let v = 0
    for (const s of Object.values(p.gear)) if (s) v += statsOf(s).armor ?? 0
    return v
  }
  /** The bag stays where one fell. What one wears and knows does not. */
  die(p: Player) {
    if (p.aboard !== null) leaveBoat(this, p)
    p.swim = false
    p.course = null
    this.dismount(p)
    const items = p.bag.filter((s): s is Stack => s !== null)
    p.bag = p.bag.map(() => null)
    if (items.length) this.leave(p.x, p.z, items, p.mind ? '' : p.id, 'grave')
    p.hp = 0
    p.dead = 4.2
    p.goal = null
    p.path = null
    p.act = { k: 'idle' }
    p.auras = []
    p.next = null
    p.talking = p.duel = p.sow = null
    p.kx = p.kz = 0
    for (const a of this.animals) if (a.foe === p.id) a.foe = null
    for (const q of this.players) if (q.mind?.foe === p.id) q.mind.foe = null
    this.marks = this.marks.filter((m) => m.by !== p.id)
    this.emit({ t: 'unmark', by: p.id })
    this.emit({ t: 'died', by: p.id, x: p.x, z: p.z, lost: items.length > 0 })
  }
  /** Lets somebody who has fallen come round. */
  wake(p: Player) {
    if (p.mind) return
    const h = p.home && [...this.structs.values()].some((s) => (s.piece === 'bed' || s.piece === 'tent') && Math.hypot(s.x - p.home!.x, s.z - p.home!.z) < 0.5) ? p.home : null
    p.home = h
    // The sea puts everyone ashore on the island they were close to.
    const [sx, sz] = shoreOf(this, p.x, p.z)
    p.x = h?.x ?? sx
    p.z = h?.z ?? sz
    this.arriveAt(p.x, p.z)
    p.y = this.groundY(p.x, p.z)
    p.dir = h ? p.dir : Math.PI
    p.dead = 0
    p.hp = maxHp(p) * 0.7
    p.heat = 0
    p.cds = {}
    p.food = Math.max(45, p.food)
    p.breath = BREATH
    p.warm = 0
    p.safe = 4
    p.act = { k: 'wake', t: 0, len: 2.4 }
  }

  // ---------------------------------------------------------------- building

  *propsNear(x: number, z: number, r: number): Generator<Struct> {
    for (const s of this.propList) if (Math.abs(s.x - x) < r && Math.abs(s.z - z) < r) yield s
  }
  private propList: Struct[] = []

  /** How high a floor would lie here, and why it may not, if so. */
  private floorHeight(tx: number, tz: number, piece: PieceId = 'floor'): { y: number; why?: string } {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => this.floors.get(tileKey(tx + a, tz + b))).find((f) => f && f.y > 0)
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= 2; j++) {
        const h = this.terrain.h(tx * 2 + i, tz * 2 + j)
        lo = Math.min(lo, h)
        hi = Math.max(hi, h)
      }
    if (piece === 'dock') {
      // On posts, out over the water, from land or from another floor.
      const y = near?.y ?? Math.max(0.72, hi + 0.14)
      if (lo < -4.7) return { y, why: '물이 너무 깊어 기둥이 닿지 않습니다' }
      if (!near && lo < -1.1) return { y, why: '뭍이나 다른 바닥에 이어서 놓습니다' }
      return hi > y + 0.03 ? { y, why: '땅이 바닥보다 높습니다' } : { y }
    }
    const y = near?.y ?? Math.max(0.5, hi + 0.14)
    if (lo < -1.1) return { y, why: '물이 너무 깊습니다' }
    if (hi > y + 0.03) return { y, why: '땅이 바닥보다 높습니다' }
    return y - lo > 1.7 ? { y, why: '땅이 너무 가파릅니다' } : { y }
  }
  private blockers(tx: number, tz: number, pad = 0.15): Node[] {
    const out: Node[] = []
    for (const n of this.nodesNear(tx * 2 + 1, tz * 2 + 1, 3)) {
      const r = NODES[n.kind].solid * n.s + pad
      if (n.x > tx * 2 - r && n.x < tx * 2 + 2 + r && n.z > tz * 2 - r && n.z < tz * 2 + 2 + r) out.push(n)
    }
    return out
  }
  /** Why a piece cannot go here, or where exactly it would sit. */
  canPlace(piece: PieceId, x: number, z: number, r: number): { ok: true; x: number; y: number; z: number; tx: number; tz: number; r: number } | { ok: false; why: string; x: number; y: number; z: number; tx: number; tz: number; r: number } {
    const layer = PIECES[piece].layer
    let tx = tileOf(x)
    let tz = tileOf(z)
    if (layer === 'boat') {
      const why = boatFits(this, piece as Boat['kind'], x, z, r)
      const at = { x, z, tx, tz, r, y: this.tide() }
      return why ? { ok: false, why, ...at } : { ok: true, ...at }
    }
    if (layer === 'floor') {
      const at = { x: tx * 2 + 1, z: tz * 2 + 1, tx, tz, r: 0 }
      const { y, why } = this.floorHeight(tx, tz, piece)
      const gy = why && piece !== 'dock' ? this.terrain.h(at.x, at.z) + 0.1 : y
      const no = (why: string) => ({ ok: false as const, why, ...at, y: gy })
      if (this.floors.has(tileKey(tx, tz))) return no('이미 바닥이 있습니다')
      if (why) return no(why)
      const b = this.blockers(tx, tz).find((n) => !n.gone && NODES[n.kind].solid > 0)
      if (b) return no(`${NODES[b.kind].name}${josa(NODES[b.kind].name, '이', '가')} 막고 있습니다`)
      return { ok: true, ...at, y: gy }
    }
    if (layer === 'roof') {
      const f = this.floors.get(tileKey(tx, tz))
      const at = { x: tx * 2 + 1, z: tz * 2 + 1, tx, tz, r: 0, y: (f?.y ?? this.terrain.h(tx * 2 + 1, tz * 2 + 1)) + 2.5 }
      if (!f) return { ok: false, why: '지붕 아래에는 바닥이 있어야 합니다', ...at }
      if (this.roofs.has(tileKey(tx, tz))) return { ok: false, why: '이미 지붕이 있습니다', ...at }
      const held =
        [this.edges.get(edgeKey(tx, tz, 0)), this.edges.get(edgeKey(tx, tz, 1)), this.edges.get(edgeKey(tx, tz + 1, 0)), this.edges.get(edgeKey(tx + 1, tz, 1))].some((e) => e && e.piece !== 'fence') ||
        [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.roofs.has(tileKey(tx + a, tz + b)))
      if (!held) return { ok: false, why: '벽이 받쳐 주어야 합니다', ...at }
      return { ok: true, ...at }
    }
    if (layer === 'edge') {
      // Nearest edge of the tile under the pointer.
      const fx = x - tx * 2
      const fz = z - tz * 2
      const d = [fz, fx, 2 - fz, 2 - fx]
      const k = d.indexOf(Math.min(...d))
      let e = 0
      if (k === 1) e = 1
      if (k === 2) tz++
      if (k === 3) {
        tx++
        e = 1
      }
      const f1 = this.floors.get(tileKey(tx, tz))
      const f2 = this.floors.get(e === 0 ? tileKey(tx, tz - 1) : tileKey(tx - 1, tz))
      const f = f1 ?? f2
      const at = { x: tx * 2 + (e === 0 ? 1 : 0), z: tz * 2 + (e === 0 ? 0 : 1), tx, tz, r: e }
      const y = f?.y ?? this.terrain.h(at.x, at.z)
      if (piece !== 'fence' && !f) return { ok: false, why: '벽은 바닥 가장자리에 세웁니다', ...at, y }
      const old = this.edges.get(edgeKey(tx, tz, e))
      if (old?.piece === piece) return { ok: false, why: '이미 있습니다', ...at, y }
      if (old?.own) return { ok: false, why: '남의 것입니다', ...at, y }
      if (!f) {
        if (this.terrain.h(at.x, at.z) < -0.6) return { ok: false, why: '물이 너무 깊습니다', ...at, y }
        for (const n of this.nodesNear(at.x, at.z, 2)) {
          const [dist] = segDist(n.x, n.z, tx * 2, tz * 2, tx * 2 + (e === 0 ? 2 : 0), tz * 2 + (e === 0 ? 0 : 2))
          if (!n.gone && NODES[n.kind].solid && dist < NODES[n.kind].solid * n.s) return { ok: false, why: `${NODES[n.kind].name}${josa(NODES[n.kind].name, '이', '가')} 막고 있습니다`, ...at, y }
        }
      }
      return { ok: true, ...at, y }
    }
    if (layer === 'hang') {
      // The wall nearest to the pointer, on the side the pointer is on.
      const [fx, fz] = [x - tx * 2, z - tz * 2]
      const near = [fz, fx, 2 - fz, 2 - fx]
      const side = near.indexOf(Math.min(...near))
      const wall = this.edges.get(edgeKey(...edgeOf(tx, tz, side)))
      const [hx, hz] = onWall(tx, tz, side)
      const at = { x: hx, z: hz, tx, tz, r: side, y: wall?.y ?? this.groundY(hx, hz) }
      const why = wall?.piece !== 'wall' ? '벽이 있어야 합니다' : wall.own && piece !== 'mural' ? '남의 벽입니다' : this.hangs.has(hangKey(tx, tz, side)) ? '이미 무언가 있습니다' : null
      return why ? { ok: false, why, ...at } : { ok: true, ...at }
    }
    // Furniture snaps to half metres, a field to the whole tile.
    const px = piece === 'plot' ? tx * 2 + 1 : Math.round(x * 2) / 2
    const pz = piece === 'plot' ? tz * 2 + 1 : Math.round(z * 2) / 2
    tx = tileOf(px)
    tz = tileOf(pz)
    const at = { x: px, z: pz, tx, tz, r, y: this.groundY(px, pz) }
    const no = (why: string) => ({ ok: false as const, why, ...at })
    if (piece === 'plot') {
      if (this.floorAt(px, pz)) return no('밭은 맨땅에 냅니다')
      const soil = this.terrain.biome(px, pz)
      if (soil === 'beach' || soil === 'dune' || soil === 'mesa' || this.terrain.h(px, pz) < 0.5) return no('모래에서는 아무것도 자라지 않습니다')
      if (soil === 'snow' || soil === 'ice' || soil === 'taiga') return no('언 땅에는 씨가 들지 않습니다. 더운물 곁이라면 모를까요')
      if (soil === 'quay') return no('돌바닥에는 씨가 들지 않습니다')
      for (const s of this.propsNear(px, pz, 1.4)) if (s.piece !== 'plot' || (s.x === px && s.z === pz)) return no('다른 것이 놓여 있습니다')
      for (const n of this.nodesNear(px, pz, 2)) if (!n.gone && NODES[n.kind].solid && Math.hypot(n.x - px, n.z - pz) < NODES[n.kind].solid * n.s + 1) return no(`${NODES[n.kind].name}${josa(NODES[n.kind].name, '이', '가')} 막고 있습니다`)
      return this.terrain.slope(px, pz) > 0.4 ? no('땅이 너무 가파릅니다') : { ok: true, ...at }
    }
    if (!this.floorAt(px, pz) && (!this.terrain.canStand(px, pz) || this.terrain.h(px, pz) < 0.05)) return no('여기에는 놓을 수 없습니다')
    if (!this.floorAt(px, pz) && this.terrain.slope(px, pz) > 0.5) return no('땅이 너무 가파릅니다')
    const rad = Math.max(0.3, PIECES[piece].solid ?? 0.4)
    for (const n of this.nodesNear(px, pz, 2)) if (!n.gone && NODES[n.kind].solid && Math.hypot(n.x - px, n.z - pz) < NODES[n.kind].solid * n.s + rad) return no(`${NODES[n.kind].name}${josa(NODES[n.kind].name, '이', '가')} 막고 있습니다`)
    for (const s of this.propsNear(px, pz, 2)) {
      const flat = piece === 'rug' || s.piece === 'rug'
      if (Math.hypot(s.x - px, s.z - pz) < (flat ? (s.piece === piece ? 0.9 : 0) : rad * 0.8 + (PIECES[s.piece].solid ?? 0.4) * 0.8)) return no('다른 것이 놓여 있습니다')
    }
    for (let e = 0; e < 2; e++) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const w = this.edges.get(edgeKey(tx + i, tz + j, e))
      if (!w) continue
      const [dist] = segDist(px, pz, w.tx * 2, w.tz * 2, w.tx * 2 + (e === 0 ? 2 : 0), w.tz * 2 + (e === 0 ? 0 : 2))
      if (dist < (piece === 'rug' ? 0.2 : Math.min(rad, 0.45))) return no('벽에 너무 가깝습니다')
    }
    return { ok: true, ...at }
  }

  costOf(piece: PieceId, mat: ItemId): { id: ItemId; n: number; tag?: Tag }[] {
    return PIECES[piece].cost.map((c, i) => ({ id: i === 0 && c.tag ? mat : (c.id ?? mat), n: c.n, tag: c.tag }))
  }
  /** Materials a piece could be made from. */
  matsFor(piece: PieceId): ItemId[] {
    const c = PIECES[piece].cost[0]
    if (c.id) {
      const other = PIECES[piece].cost.find((q) => q.tag)
      if (!other) return [c.id]
      return (Object.keys(ITEMS) as ItemId[]).filter((i) => item(i).tags?.includes(other.tag!))
    }
    return (Object.keys(ITEMS) as ItemId[]).filter((i) => item(i).tags?.includes(c.tag!))
  }
  /** What a piece takes. The first thing that can be chosen is `mat`, for any other whatever one has most of is used. */
  bill(piece: PieceId, mat: ItemId, p?: Player): { id: ItemId; n: number }[] {
    let chosen = false
    return PIECES[piece].cost.map((c) => {
      if (c.id) return { id: c.id, n: c.n }
      if (!chosen) {
        chosen = true
        return { id: mat, n: c.n }
      }
      let best: ItemId = c.tag === 'hide' ? 'hideDeer' : 'oak'
      let most = p ? this.count(p, best) : 0
      if (p) for (const s of p.bag) if (s && !s.make && item(s.id).tags?.includes(c.tag!) && this.count(p, s.id) > most) {
        best = s.id
        most = this.count(p, s.id)
      }
      return { id: best, n: c.n }
    })
  }
  place(p: Player, piece: PieceId, x: number, z: number, r: number, mat: ItemId): string | null {
    const at = this.canPlace(piece, x, z, r)
    if (!at.ok) return at.why
    if (Math.hypot(at.x - p.x, at.z - p.z) > 18) return '너무 멉니다'
    const bill = this.bill(piece, mat, p)
    const { layer } = PIECES[piece]
    const old = layer === 'edge' ? this.edges.get(edgeKey(at.tx, at.tz, at.r)) : undefined
    // A wall of the village can be painted on, too. Whether they like that is another matter.
    const wall = layer === 'hang' ? this.edges.get(edgeKey(...edgeOf(at.tx, at.tz, at.r))) : undefined
    const no = (old && this.others(p, old)) || (wall && !wall.own && this.others(p, wall))
    if (no) return no
    for (const b of bill) if (this.count(p, b.id) < b.n) return `${item(b.id).name}${josa(item(b.id).name, '이', '가')} 모자랍니다`
    for (const b of bill) this.take(p, b.id, b.n)
    if (layer === 'boat') {
      launch(this, piece as Boat['kind'], at.x, at.z, at.r, mat, p.id, bill)
      this.gain(p, 'build', piece === 'sail' ? 8 : 3)
      return null
    }
    if (old) this.remove(old, p, piece === 'wall')
    const s: Struct = { id: this.nextId++, piece, mat, x: at.x, y: at.y, z: at.z, r: at.r, tx: at.tx, tz: at.tz, paid: bill, born: this.now, by: p.id }
    if (HOLDS.includes(piece)) s.box = Array(BAG_SLOTS).fill(null)
    this.addStruct(s)
    this.emit({ t: 'built', id: s.id, piece, x: s.x, y: s.y, z: s.z })
    this.gain(p, 'build', layer === 'prop' ? 1.4 : 0.8)
    if (piece === 'bed' || piece === 'tent') p.home = { x: s.x, z: s.z }
    // The first roof over one's head is worth a word.
    if (piece === 'roof' && !p.deeds.house) {
      p.deeds.house = 1
      const at = placeAt(this, s.x, s.z)
      this.tell(`${p.name}${josa(p.name, '이', '가')} ${at ? `${PLACES[at].name}에 ` : ''}집을 지었다.`)
    }
    return null
  }
  addStruct(s: Struct) {
    this.changes?.structs.add(s.id)
    this.structs.set(s.id, s)
    const layer = PIECES[s.piece].layer
    if (layer === 'floor') {
      this.floors.set(tileKey(s.tx, s.tz), s)
      this.plank(s, 1)
      for (const n of this.blockers(s.tx, s.tz, 0.1)) if (n.gone || !NODES[n.kind].solid) this.dropNode(n)
    } else if (layer === 'roof') this.roofs.set(tileKey(s.tx, s.tz), s)
    else if (layer === 'edge') {
      this.edges.set(edgeKey(s.tx, s.tz, s.r), s)
      this.setWall(s, s.piece === 'door' ? 2 : 1)
    } else if (layer === 'hang') this.hangs.set(hangKey(s.tx, s.tz, s.r), s)
    else {
      this.propList.push(s)
      const r = PIECES[s.piece].solid
      if (r && r > 0.3) this.blockDisc(s.x, s.z, r - 0.1, 1)
      const wide = s.piece === 'plot' ? 1.35 : 0.7
      for (const n of [...this.nodesNear(s.x, s.z, 2)]) if (!NODES[n.kind].solid && n.kind !== 'bottle' && Math.hypot(n.x - s.x, n.z - s.z) < wide) this.dropNode(n)
    }
  }
  private plank(s: Struct, v: number) {
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = cellAt(s.tx * 2 + HALF + a, s.tz * 2 + HALF + b)
      if (k >= 0) this.planks[k] = v
    }
  }
  private setWall(s: Struct, v: number) {
    const i = s.tx * 2 + HALF
    const j = s.tz * 2 + HALF
    for (let k = 0; k < 2; k++) {
      const c = s.r === 0 ? cellAt(i + k, j) : cellAt(i, j + k)
      if (c < 0) continue
      if (s.r === 0) this.wallN[c] = v
      else this.wallW[c] = v
    }
  }
  /** Whose work it is, if this person may not take it apart. */
  others(p: Player, s: Struct): string | null {
    if (s.own) return '남의 것입니다'
    // At home one may tidy up after everybody, and so one may on one's own floor.
    if (mine(p, s) || p.id === 'me') return null
    const { layer } = PIECES[s.piece]
    if (layer !== 'floor') for (const [i, j] of [[0, 0], ...(layer === 'edge' || layer === 'hang' ? [[[0, -1], [-1, 0], [0, 1], [1, 0]][s.r]] : [])]) {
      const f = this.floors.get(tileKey(s.tx + i, s.tz + j))
      if (f?.by && mine(p, f)) return null
    }
    const name = nameFor(this, s.by ?? 'me')
    return `${name}${josa(name, '이', '가')} 지은 것입니다`
  }
  /** Takes a piece apart. Everything that went into it comes back. */
  dismantle(p: Player, id: number): string | null {
    const s = this.structs.get(id)
    if (!s) return null
    if (Math.hypot(s.x - p.x, s.z - p.z) > 18) return '너무 멉니다'
    const no = this.others(p, s)
    if (no) return no
    if (s.lock && s.lock.by !== p.id) return '자물쇠가 채워져 있습니다'
    if (s.box?.some(Boolean)) return `${PIECES[s.piece].name}${josa(PIECES[s.piece].name, '이', '가')} 비어 있지 않습니다`
    if (PIECES[s.piece].layer === 'floor') {
      const on = this.propList.find((q) => tileOf(q.x) === s.tx && tileOf(q.z) === s.tz && q.piece !== 'rug')
      if (on) return `위에 ${PIECES[on.piece].name}${josa(PIECES[on.piece].name, '이', '가')} 있습니다`
      const roof = this.roofs.get(tileKey(s.tx, s.tz))
      if (roof) this.remove(roof, p)
      for (const [x, z, e, ox, oz] of [[s.tx, s.tz, 0, 0, -1], [s.tx, s.tz, 1, -1, 0], [s.tx, s.tz + 1, 0, 0, 1], [s.tx + 1, s.tz, 1, 1, 0]]) {
        const w = this.edges.get(edgeKey(x, z, e))
        if (w && w.piece !== 'fence' && !this.floors.has(tileKey(s.tx + ox, s.tz + oz))) this.remove(w, p)
      }
    }
    this.remove(s, p)
    if (s.lock) this.give(p, s.lock.with, true)
    return null
  }
  /** `keep`: another wall takes its place, and what hangs there stays. */
  remove(s: Struct, p: Player | null, keep = false) {
    this.changes?.structs.add(s.id)
    this.structs.delete(s.id)
    const layer = PIECES[s.piece].layer
    if (layer === 'floor') {
      this.floors.delete(tileKey(s.tx, s.tz))
      this.plank(s, 0)
    }
    else if (layer === 'roof') this.roofs.delete(tileKey(s.tx, s.tz))
    else if (layer === 'edge') {
      this.edges.delete(edgeKey(s.tx, s.tz, s.r))
      this.setWall(s, 0)
      if (!keep) for (const [a, b, r] of s.r === 0 ? [[0, 0, 0], [0, -1, 2]] : [[0, 0, 1], [-1, 0, 3]]) {
        const h = this.hangs.get(hangKey(s.tx + a, s.tz + b, r))
        if (h) this.remove(h, p)
      }
    } else if (layer === 'hang') this.hangs.delete(hangKey(s.tx, s.tz, s.r))
    else {
      this.propList.splice(this.propList.indexOf(s), 1)
      const r = PIECES[s.piece].solid
      if (r && r > 0.3) this.blockDisc(s.x, s.z, r - 0.1, -1)
    }
    this.emit({ t: 'removed', id: s.id, piece: s.piece, x: s.x, y: s.y, z: s.z })
    if (p) for (const b of s.paid) this.give(p, { id: b.id, n: b.n }, true)
    if (p && s.art && HOLDERS.includes(s.piece)) this.give(p, asItem(s.art), true)
  }

  /** Whether nobody has built or stands within so many metres. */
  free(x: number, z: number, r: number): boolean {
    for (const s of this.structs.values()) if (Math.hypot(s.x - x, s.z - z) < r) return false
    return !this.players.some((p) => !p.mind && Math.hypot(p.x - x, p.z - z) < r + 5)
  }
  /** Takes away what grows on a round piece of ground. */
  clearGround(x: number, z: number, r: number) {
    for (const n of [...this.nodesNear(x, z, r)]) if (Math.hypot(n.x - x, n.z - z) < r - (NODES[n.kind].solid ? 0 : 1.5)) this.dropNode(n)
  }
  /** Puts something up that belongs to someone, without asking for materials. Edges: the middle of the edge. On a wall: the middle of the tile it looks into. */
  raise(piece: PieceId, x: number, z: number, mat: ItemId, r: number, own?: string): Struct {
    const layer = PIECES[piece].layer
    const s: Struct = {
      id: this.nextId++, piece, mat, x, z, y: this.groundY(x, z), r, tx: tileOf(x), tz: tileOf(z), paid: this.bill(piece, mat), born: -99, ...(own ? { own } : {}),
    }
    if (layer === 'floor') {
      const { y, why } = this.floorHeight(s.tx, s.tz, piece)
      // The piers of the harbour stand in water that is deeper than others may build in.
      s.y = why && piece !== 'dock' ? this.terrain.h(x, z) + 0.15 : y
    }
    if (layer === 'roof') s.y = (this.floors.get(tileKey(s.tx, s.tz))?.y ?? s.y) + 2.5
    if (layer === 'edge') s.y = (this.floors.get(tileKey(s.tx, s.tz)) ?? this.floors.get(r === 0 ? tileKey(s.tx, s.tz - 1) : tileKey(s.tx - 1, s.tz)))?.y ?? this.terrain.h(x, z)
    if (layer === 'hang') {
      ;[s.x, s.z] = onWall(s.tx, s.tz, r)
      s.y = this.edges.get(edgeKey(...edgeOf(s.tx, s.tz, r)))?.y ?? s.y
    }
    if (HOLDS.includes(piece)) s.box = Array(BAG_SLOTS).fill(null)
    this.addStruct(s)
    return s
  }

  /** A house someone left behind. It shows what can be done here. */
  private oldHut() {
    const tx = tileOf(HUT.x)
    const tz = tileOf(HUT.z)
    const put = (piece: PieceId, x: number, z: number, mat: ItemId, r = 0) => {
      const layer = PIECES[piece].layer
      const y = 1.62
      const s: Struct = {
        id: this.nextId++, piece, mat, y, r, tx: layer === 'prop' ? tileOf(x) : x, tz: layer === 'prop' ? tileOf(z) : z,
        x: layer === 'prop' ? x : x * 2 + (layer === 'edge' ? (r === 0 ? 1 : 0) : 1),
        z: layer === 'prop' ? z : z * 2 + (layer === 'edge' ? (r === 0 ? 0 : 1) : 1),
        paid: this.bill(piece, mat), born: -99,
      }
      if (layer === 'roof') s.y = y + 2.5
      if (piece === 'chest') s.box = Array(BAG_SLOTS).fill(null)
      this.addStruct(s)
      return s
    }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!(i === 1 && j === 1)) put('floor', tx + i, tz + j, (i + j) % 2 ? 'oak' : 'pine')
    put('wall', tx - 1, tz - 1, 'oak', 0)
    put('window', tx, tz - 1, 'pine', 0)
    put('wall', tx + 1, tz - 1, 'oak', 0)
    put('wall', tx - 1, tz - 1, 'oak', 1)
    put('window', tx - 1, tz, 'oak', 1)
    put('wall', tx + 2, tz - 1, 'pine', 1)
    put('door', tx, tz + 2, 'pine', 0)
    put('wall', tx - 1, tz + 2, 'oak', 0)
    put('roof', tx - 1, tz - 1, 'fiber')
    put('roof', tx, tz - 1, 'fiber')
    put('roof', tx + 1, tz - 1, 'fiber')
    put('roof', tx - 1, tz, 'fiber')
    const c = put('chest', tx * 2 + 3, tz * 2 - 1, 'oak', 0)
    c.box![0] = { id: 'birch', n: 8 }
    c.box![1] = { id: 'fiber', n: 10 }
    c.box![2] = { id: 'coconut', n: 2 }
    c.box![3] = { id: 'dyeJade', n: 1 }
    put('table', tx * 2 - 1, tz * 2 - 1, 'pine', 0)
  }

  // ---------------------------------------------------------------- saving

  /** What has become of the things with these numbers. */
  private fate(from: number, to: number) {
    const changed: [number, number, number][] = []
    const lost: number[] = []
    for (let id = from; id <= to; id++) {
      const n = this.nodes.get(id)
      if (!n) lost.push(id)
      else if (n.gone || n.bare) changed.push([id, n.gone ? n.back : 0, n.bare])
    }
    return { changed, lost }
  }
  /** Brings it about again. */
  private restore({ changed, lost }: { changed: [number, number, number][]; lost: number[] }) {
    for (const id of lost) {
      const n = this.nodes.get(id)
      if (n) this.dropNode(n)
    }
    for (const [id, back, bare] of changed) {
      const n = this.nodes.get(id)
      if (!n) continue
      n.bare = bare
      if (back) {
        this.block(n, -1)
        n.gone = true
        n.back = back
        this.gone.add(id)
      }
    }
  }
  save() {
    // An island that is only just rising is not kept half done.
    if (this.birth) for (const _ of this.birth);
    this.birth = null
    const lands: Partial<Record<LandId, Kept>> = { ...this.kept }
    this.terrain.lands.forEach((l, k) => {
      const s = this.sown.get(l.id)
      if (s) lands[l.id] = { lay: s.lay, ...this.fate(FIRST(k) + 1, s.last) }
    })
    return {
      v: 1, seed: this.terrain.seed, lay: this.lay, days: this.days, nextId: this.nextId, ...this.fate(1, this.baseCount), lands,
      extra: [...this.nodes.values()].filter((n) => n.id > this.baseCount && n.id < FIRST(1)),
      boats: [...this.boats.values()].filter((b) => b.own !== 'pirate').map((b) => ({ ...b, v: 0 })),
      beastBack: this.beastBack, whale: this.whale, pirateBack: this.pirateBack, gloom: this.gloom,
      pictures: [...this.pictures.values()].map((q): Picture => ({ ...q, fresh: undefined })),
      structs: [...this.structs.values()].map((s) => ({ ...s, born: -99 })), piles: [...this.piles.values()],
      animals: this.animals.filter((a) => a.sp !== 'sprite' && a.sp !== 'shark').map((a) => ({ ...a, foe: null, prey: null, st: 'idle' as const, t: 1, cast: null, auras: [], cds: {}, lead: undefined })),
      keeper: this.keeper, stoneBack: this.stoneBack, camp: this.camp, village: this.village, raidDay: this.raidDay, plot: this.plot, tales: this.tales, pins: this.pins, names: this.names,
      players: [...this.players.filter((p) => !p.mind), ...this.away].map(resting),
      folk: [...this.players.filter((p) => p.mind && p.band !== 'pirate'), ...this.resting].map(resting),
    }
  }
  /** Things this version of the game no longer has are left behind, so that a kept island always opens. */
  static load(d: ReturnType<World['save']>, self = 'me'): World {
    const w = new World(d.seed)
    for (const q of d.pictures ?? []) shelve(w, { ...q })
    const known = <T extends { id: ItemId; make?: Stack['make'] }>(q: T | null): q is T =>
      !!q && q.id in ITEMS && (q.make?.parts ?? []).every((m) => m in ITEMS) && (q.id !== 'painting' || !q.make || w.pictures.has(q.make.art ?? ''))
    const bag = (b: Bag, size = b.length): Bag => Array.from({ length: size }, (_, i) => (known(b[i] ?? null) ? b[i] : null))
    for (const s of [...w.structs.values()]) w.remove(s, null)
    w.days = d.days
    w.kept = d.lands ?? {}
    if (d.lay === w.lay) w.restore(d)
    for (const n of [...w.nodes.values()]) if (n.id > w.baseCount) w.dropNode(n)
    for (const n of d.extra) if (n.kind in NODES) w.addNode({ ...n })
    for (const s of d.structs) if (s.piece in PIECES && s.mat in ITEMS) w.addStruct({ ...s, paid: s.paid.filter(known), ...(s.box ? { box: bag(s.box) } : {}), ...(s.crop && !(s.crop.id in CROPS) ? { crop: undefined } : {}), ...(s.lock && !known(s.lock.with) ? { lock: undefined } : {}), ...(s.art && !w.pictures.has(s.art.id) ? { art: undefined } : {}) })
    for (const p of d.piles) w.piles.set(p.id, { ...p, items: p.items.filter(known) })
    // Those that were won over before they could be ridden have grown into it by now.
    const woken = (a: Animal): Animal => ({ ...a, auras: [], cds: {}, cast: null, ...(a.call ? { call: 0 } : {}), ...(a.owner && RIDES[a.sp] ? { big: Math.max(a.big ?? 1, RIDES[a.sp]!.size) } : {}) })
    w.animals = d.animals.filter((a) => a.sp in SPECIES).map(woken)
    w.stoneBack = d.stoneBack ?? 0
    w.beastBack = d.beastBack ?? {}
    w.pirateBack = d.pirateBack ?? 0
    w.gloom = d.gloom ?? 0
    Object.assign(w.whale, d.whale)
    for (const b of d.boats ?? []) w.boats.set(b.id, { ...b, hold: bag(b.hold), ...(b.art && !w.pictures.has(b.art) ? { art: undefined } : {}) })
    w.camp = d.camp ?? null
    w.village = d.village ?? null
    w.raidDay = d.raidDay ?? -1
    w.plot = d.plot ?? 0
    w.tales = d.tales ?? []
    w.pins = d.pins ?? []
    w.names = d.names ?? {}
    Object.assign(w.keeper, d.keeper)
    w.nextId = d.nextId
    w.players = []
    w.resting = []
    for (const p of [...d.players, ...(d.folk ?? [])] as unknown as Player[]) {
      const grid = (s: unknown) => (s ? Uint8Array.from(s as string, (c) => Number(c)) : new Uint8Array(SEEN * SEEN))
      const seen = grid(p.seen)
      const sailed = p.sailed ? Uint8Array.from(p.sailed as unknown as string, (c) => Number(c)) : new Uint8Array(SAILED * SAILED)
      const saw = Object.fromEntries(Object.entries(p.saw ?? {}).map(([k, v]) => [k, grid(v)])) as Player['saw']
      const aboard = p.aboard !== undefined && p.aboard !== null && w.boats.has(p.aboard) ? p.aboard : null
      const gear = { ...p.gear }
      for (const k of Object.keys(gear) as GearSlot[]) if (!known(gear[k])) gear[k] = null
      const skills = Object.fromEntries(SKILL_IDS.map((k) => [k, p.skills[k] ?? 0])) as Player['skills']
      const ride = p.ride?.owner && RIDES[p.ride.sp] ? woken(p.ride) : null
      if (p.ride && !ride && p.ride.sp in SPECIES) w.animals.push(woken(p.ride))
      const q: Player = { ...p, ...FRESH(), band: p.band ?? 'free', max: p.max ?? 100, skills, gear, bag: bag(p.bag, Math.max(p.bag.length, BAG_SLOTS)), seen, saw, sailed, aboard, warm: p.warm ?? 0, crosses: p.crosses ?? [], been: (p.been ?? []).filter((k) => k in PLACES), ride, deeds: { ...DEEDS(), ...p.deeds } }
      if (q.mind) q.mind = { ...MIND(), ...q.mind }
      // Whoever came to visit is not here before they knock again.
      if (!q.mind) w.names[q.id] = q.name
      if (!q.mind && q.id !== self) q.aboard = null
      ;(q.mind ? (q.mind.back > w.days ? w.resting : w.players) : q.id === self ? w.players : w.away).push(q)
    }
    for (const p of w.players) if (!p.mind) w.arriveAt(p.x, p.z)
    // Everyone aboard has a place there, and no place is kept for somebody who is gone.
    for (const b of w.boats.values()) b.crew = b.crew.map((r) => (r !== null && w.body(r)?.aboard === b.id ? r : null))
    for (const q of [...w.players, ...w.animals]) if (q.aboard !== null && q.aboard !== undefined && !w.boats.get(q.aboard)?.crew.includes(q.id)) q.aboard = null
    w.enrich()
    settleBeasts(w)
    newcomers(w)
    settleFolk(w)
    w.events = []
    w.tideWas = w.tide()
    return w
  }
  /** The likeness of a world that goes on elsewhere, for somebody who visits it. Who else is about they are told later. */
  static likeness(d: ReturnType<World['save']>, id: string): { w: World; me: Player } {
    const w = World.load(d)
    const me = w.away.find((p) => p.id === id)
    if (!me) throw new Error('not expected there')
    w.mirror = true
    w.away = []
    w.yonder = [...w.players, ...w.resting].filter((p) => p.mind)
    w.resting = []
    w.animals = []
    w.players = [me]
    w.arriveAt(me.x, me.z)
    w.events = []
    return { w, me }
  }
}

/** How fast a roll goes at a moment. */
const tumble = (a: { t: number; len: number }) => 9.5 * (1 - (a.t / a.len) * 0.55)
/** Tells one way of strewing an island from another. */
function layOf(nodes: Node[]): number {
  let lay = nodes.length
  for (const n of nodes) lay = (Math.imul(lay, 31) + n.kind.length + Math.round(n.x * 8) * 7 + Math.round(n.z * 8) * 13) | 0
  return lay
}
/** A person as they are put away: standing still, with nothing going on. */
const resting = (p: Player) => ({
  ...p, ...FRESH(), led: undefined, title: undefined, band: p.band, act: { k: 'idle' as const }, goal: null, path: null, input: { x: 0, z: 0 }, dead: 0, hp: p.dead ? 70 : p.hp, hurtAt: -99, seen: p.mind ? '' : [...p.seen].join(''), sailed: p.mind || !p.sailed.includes(1) ? '' : [...p.sailed].join(''), saw: Object.fromEntries(Object.entries(p.saw).map(([k, v]) => [k, [...v!].join('')])),
  ...(p.mind ? { mind: { ...p.mind, foe: null, st: 'idle' as const, wait: 0, hunt: null, held: null, flee: null, home: p.mind.base ?? p.mind.home, base: undefined, step: null } } : {}),
})
/** Korean particles depend on whether the last syllable is closed. */
export function josa(word: string, closed: string, openEnd: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00
  return c >= 0 && c < 11172 && c % 28 > 0 ? closed : openEnd
}
