// Maps drawn from the same land one walks on, uncovered by walking and by sailing.

import { clamp, hash2, lerp, mulberry, smoothstep } from '../sim/rng.ts'
import { HALF, SIZE, WORLD, type Land, type LandId } from '../sim/land.ts'
import { LANDS, PLACES, type PlaceId } from '../sim/places.ts'
import { atOdds } from '../sim/company.ts'
import { door, nightOf } from '../sim/gates.ts'
import { homes, nameFor } from '../sim/locks.ts'
import { SAILED, SEEN, type Player, type World } from '../sim/world.ts'

const N = 512
type Rgb = [number, number, number]
const COLORS: Record<string, Rgb> = {
  sea: [96, 98, 156], water: [98, 100, 162], beach: [232, 172, 116], meadow: [174, 174, 88], birch: [196, 180, 92], oak: [132, 142, 66], pine: [104, 118, 82], rock: [170, 146, 130], ruins: [180, 164, 126],
  dune: [238, 172, 122], steppe: [214, 166, 98], mesa: [206, 122, 94], canyon: [222, 150, 108], oasis: [150, 160, 80],
  snow: [226, 220, 240], taiga: [168, 176, 190], ice: [160, 182, 226], spring: [178, 190, 196], quay: [182, 146, 122], heath: [146, 138, 100],
  glow: [128, 116, 178], dusk: [198, 124, 96], stumps: [156, 128, 146], hollow: [172, 158, 220], dawn: [226, 184, 128],
}
/** Colour of deep water, of paper, and of ink. */
const DEEP: Rgb = [62, 62, 112]
const PAPER = '#e2cda6'
const INK = '#4a2a2c'
const TREES: Partial<Record<string, string>> = {
  oak: 'rgba(86,98,38,.85)', birch: 'rgba(166,146,44,.85)', pine: 'rgba(66,84,62,.88)', palm: 'rgba(146,136,54,.92)', datepalm: 'rgba(96,112,50,.92)', cactus: 'rgba(90,120,72,.85)', snowpine: 'rgba(84,96,120,.9)',
  moonTree: 'rgba(80,70,166,.88)', duskTree: 'rgba(178,70,46,.85)', ginkgo: 'rgba(214,158,48,.9)', greatStump: 'rgba(112,74,88,.9)', moonRock: 'rgba(232,226,255,.95)',
}
/** What the great chart shows: its middle, and metres from there to the edge. */
const CHART = { x: -40, z: -135, r: 700 }

const canvasOf = (n: number) => {
  const c = document.createElement('canvas')
  c.width = c.height = n
  return c
}

/** One island on paper. */
interface Sheet {
  land: Land
  base: HTMLCanvasElement
  /** With what has been built, and without what nobody has seen. */
  whole: HTMLCanvasElement
  count: number
  work: Generator<void> | null
}
interface Mark {
  x: number
  z: number
  color: string
  name: string
  cross?: boolean
  house?: boolean
  /** What this very one is called, and the colour that is written in. */
  who?: string
  ink?: string
}
export type View = 'land' | 'sea'

export class MapPainter {
  private readonly w: World
  private readonly sheets = new Map<LandId, Sheet>()
  private readonly fog = canvasOf(SEEN + 4)
  private readonly wash = canvasOf(SAILED)
  private readonly paper = canvasOf(N)
  private washed = -1

  constructor(w: World, me: Player) {
    this.w = w
    // Old paper: fibres, stains, darker towards the edge.
    const c = this.paper.getContext('2d')!
    const r = mulberry(5)
    c.fillStyle = PAPER
    c.fillRect(0, 0, N, N)
    for (let i = 0; i < 26; i++) {
      const [x, y, s] = [r() * N, r() * N, 30 + r() * 90]
      const g = c.createRadialGradient(x, y, 0, x, y, s)
      g.addColorStop(0, `rgba(${r() < 0.5 ? '150,104,58' : '255,240,206'},${0.05 + r() * 0.08})`)
      g.addColorStop(1, 'rgba(150,104,58,0)')
      c.fillStyle = g
      c.fillRect(0, 0, N, N)
    }
    c.lineWidth = 0.7
    for (let i = 0; i < 260; i++) {
      const [x, y, a, l] = [r() * N, r() * N, r() * 3.14, 4 + r() * 16]
      c.strokeStyle = r() < 0.5 ? 'rgba(120,80,48,.10)' : 'rgba(255,246,222,.22)'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      c.stroke()
    }
    const l = w.terrain.over(me.x, me.z) ?? w.terrain.home
    this.finish(this.sheet(l.ready ? l : w.terrain.home))
  }

  private sheet(land: Land): Sheet {
    let s = this.sheets.get(land.id)
    if (!s) {
      s = { land, base: canvasOf(N), whole: canvasOf(N), count: -1, work: null }
      s.work = this.paint(s)
      this.sheets.set(land.id, s)
    }
    return s
  }
  private finish(s: Sheet) {
    while (s.work && !s.work.next().done);
    s.work = null
  }
  /** Draws an island row by row, so that it can be done while one sails towards it. */
  private *paint({ land: t, base }: Sheet): Generator<void> {
    const c = base.getContext('2d')!
    const img = c.createImageData(N, 1)
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * SIZE - HALF
        const z = ((j + 0.5) / N) * SIZE - HALF
        const h = t.h(x, z)
        const b = t.biome(x, z)
        let [r, g, l] = COLORS[b] ?? COLORS.meadow
        if (b === 'sea' || b === 'water' || h < 0) {
          const d = clamp(-h / 3)
          ;[r, g, l] = [lerp(158, DEEP[0], d), lerp(146, DEEP[1], d), lerp(192, DEEP[2], d)]
          // Contour lines at sea, as on old charts.
          if (h < -0.4 && h > -4.4 && Math.abs(((h * 1.6) % 1) + 0.5) < 0.09) [r, g, l] = [r + 24, g + 20, l + 28]
        } else {
          // Light from the north-west.
          const s = clamp((t.h(x - 1.2, z - 1.2) - t.h(x + 1.2, z + 1.2)) * -0.32, -0.34, 0.34)
          const k = 1 + s + (hash2(i >> 1, j >> 1) - 0.5) * 0.05
          const up = 1 + smoothstep(2.5, 9, h) * 0.07
          ;[r, g, l] = [r * k * up, g * k * up, l * k * up]
          const p = t.trailAt(x, z)
          if (p < 1.4 && b !== 'quay') [r, g, l] = b === 'snow' || b === 'taiga' || b === 'ice' ? [lerp(r, 176, 0.5), lerp(g, 160, 0.5), lerp(l, 190, 0.5)] : [lerp(r, 214, 0.75), lerp(g, 164, 0.75), lerp(l, 106, 0.75)]
          if (t.slope(x, z) > 1.1) [r, g, l] = [r * 0.62 + 16, g * 0.55 + 14, l * 0.6 + 26]
        }
        const o = i * 4
        img.data[o] = r
        img.data[o + 1] = g
        img.data[o + 2] = l
        img.data[o + 3] = 255
      }
      c.putImageData(img, 0, j)
      yield
    }
    // Trees as little marks.
    for (const n of this.w.nodes.values()) {
      const tree = TREES[n.kind]
      if (!tree || Math.abs(n.x - t.ox) > HALF || Math.abs(n.z - t.oz) > HALF) continue
      c.fillStyle = tree
      c.beginPath()
      c.arc(((n.x - t.ox + HALF) / SIZE) * N, ((n.z - t.oz + HALF) / SIZE) * N, 1.9, 0, 7)
      c.fill()
    }
  }

  /** What one has seen of an island, or nothing if one has never been near. */
  private seen(p: Player, id: LandId): Uint8Array | undefined {
    return id === 'home' ? p.seen : p.saw[id]
  }
  /** Leaves on a sheet only what has been seen. */
  private refresh(p: Player, s: Sheet) {
    const seen = this.seen(p, s.land.id)
    let n = 0
    if (seen) for (const v of seen) n += v
    n = n * 1000 + this.w.structs.size
    if (n === s.count || s.work) return
    s.count = n
    const f = this.fog.getContext('2d')!
    // Two cells wider all round, so that a coast that has been seen does not fade at the edge of the paper.
    const m = SEEN + 4
    const img = f.createImageData(m, m)
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) img.data[(j * m + i) * 4 + 3] = seen?.[clamp(j - 2, 0, SEEN - 1) * SEEN + clamp(i - 2, 0, SEEN - 1)] ? 0 : 255
    f.putImageData(img, 0, 0)
    const c = s.whole.getContext('2d')!
    c.clearRect(0, 0, N, N)
    c.drawImage(s.base, 0, 0)
    const q = N / SIZE
    for (const o of this.w.structs.values()) {
      if (o.piece !== 'floor' && o.piece !== 'dock') continue
      c.fillStyle = this.w.roofs.has(`${o.tx},${o.tz}`) ? '#8e4a34' : '#c08a56'
      c.fillRect((o.tx * 2 - s.land.ox + HALF) * q, (o.tz * 2 - s.land.oz + HALF) * q, 2 * q, 2 * q)
    }
    c.save()
    c.globalCompositeOperation = 'destination-out'
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    c.filter = 'blur(5px)'
    const e = (2 / SEEN) * N
    c.drawImage(this.fog, -e, -e, N + e * 2, N + e * 2)
    c.restore()
  }
  /** The open water one has crossed. */
  private refreshWash(p: Player) {
    let n = 0
    for (const v of p.sailed) n += v
    if (n === this.washed) return
    this.washed = n
    const c = this.wash.getContext('2d')!
    const img = c.createImageData(SAILED, SAILED)
    for (let i = 0; i < p.sailed.length; i++) {
      img.data[i * 4] = DEEP[0]
      img.data[i * 4 + 1] = DEEP[1]
      img.data[i * 4 + 2] = DEEP[2]
      img.data[i * 4 + 3] = p.sailed[i] ? 255 : 0
    }
    c.putImageData(img, 0, 0)
  }
  /** The island one is on, or the closest one that has been charted. */
  private around(p: Player): Land {
    const { terrain } = this.w
    const l = terrain.over(p.x, p.z)
    if (l?.ready) return l
    let best = terrain.home as Land
    let bd = Infinity
    for (const q of terrain.lands) {
      const d = Math.hypot(q.ox - p.x, q.oz - p.z)
      if (q.ready && this.seen(p, q.id) && d < bd) [best, bd] = [q, d]
    }
    return best
  }
  private homes: ReturnType<typeof homes> = []
  private homesOf = ''
  /** Houses of those who play, looked for anew when something has been built. */
  private houses(): ReturnType<typeof homes> {
    const { w } = this
    const now = `${w.structs.size},${w.roofs.size}`
    if (now !== this.homesOf) this.homes = homes(w)
    this.homesOf = now
    return this.homes
  }
  /** What the first of the two maps is called. */
  title(p: Player): string {
    return LANDS[this.around(p).id].name
  }

  private gate = ''
  private marks(p: Player): Mark[] {
    const { w } = this
    const list: Mark[] = []
    // Places one has set eyes on.
    const c = SIZE / SEEN
    const place = (at: [number, number] | null, color: string, name: string) => {
      if (at && p.seen[Math.floor((at[1] + HALF) / c) * SEEN + Math.floor((at[0] + HALF) / c)]) list.push({ x: at[0], z: at[1], color, name })
    }
    place(w.village, '#e0a02e', '마을')
    place(w.camp, '#6a3550', '약탈자 야영지')
    for (const q of w.players) if (q.mind?.with === p.id && !q.dead && q.aboard === null) list.push({ x: q.x, z: q.z, color: '#8db83a', name: '동행' })
    for (const q of this.houses()) {
      const l = w.terrain.over(q.x, q.z)
      const seen = l && this.seen(p, l.id)
      if (l && seen?.[Math.floor((q.z - l.oz + HALF) / c) * SEEN + Math.floor((q.x - l.ox + HALF) / c)]) list.push({ x: q.x, z: q.z, color: '#a8502e', house: true, name: '집', who: q.by === p.id ? '내 집' : `${nameFor(w, q.by)}의 집`, ink: '#6b2f1c' })
    }
    // Doors of mist: tonight's one is only put down once one has stood before it.
    if (w.door) {
      const key = `${nightOf(w.days)} ${w.door[0]}`
      if (Math.hypot(w.door[0] - p.x, w.door[1] - p.z) < 40) this.gate = key
      if (this.gate === key) list.push({ x: w.door[0], z: w.door[1], color: '#9a6cf0', name: '안개문' })
    }
    const saw = p.saw.mist
    if (saw) for (let n = 1; n < 5; n++) {
      const d = door(w, n)!
      const { ox, oz } = w.terrain.land('mist')
      if (saw[Math.floor((d.z - oz + HALF) / c) * SEEN + Math.floor((d.x - ox + HALF) / c)]) list.push({ x: d.x, z: d.z, color: '#9a6cf0', name: '안개문' })
    }
    if (p.home) list.push({ x: p.home.x, z: p.home.z, color: '#2f9a94', name: '잠자리' })
    for (const b of w.boats.values()) if (b.own === p.id && b.id !== p.aboard) list.push({ x: b.x, z: b.z, color: '#c98a4a', name: '내 배' })
    for (const a of w.animals) if (a.owner === p.id && a !== p.ride && (a.aboard ?? null) === null) list.push({ x: a.x, z: a.z, color: '#7a4a35', name: '길들인 짐승' })
    for (const q of w.piles.values()) if (q.kind === 'grave' && q.owner === p.id) list.push({ x: q.x, z: q.z, color: '#4aa3f0', name: '두고 온 가방' })
    for (const [x, z] of p.crosses) list.push({ x, z, color: '#c22f22', name: '표시된 자리', cross: true })
    // Others who play find each other, unless they have just come to blows.
    for (const q of w.players) if (!q.mind && q !== p && !q.dead && !atOdds(p, q) && !q.auras.some((a) => a.k === 'hidden')) list.push({ x: q.x, z: q.z, color: '#7a4ec2', name: '함께 있는 사람', who: q.name })
    return list
  }
  legend(p: Player, view: View): [string, string][] {
    const l = this.around(p)
    const here = this.marks(p).filter((m) => view === 'sea' || (Math.abs(m.x - l.ox) < HALF && Math.abs(m.z - l.oz) < HALF))
    return [['나', '#d4472c'], ...new Map(here.map((m) => [m.name, m.color]))] as [string, string][]
  }

  private dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, m: Pick<Mark, 'color' | 'cross' | 'house'>) {
    c.save()
    if (m.cross) {
      c.lineCap = 'round'
      for (const [w, s] of [[r * 1.15, 'rgba(255,244,222,.9)'], [r * 0.62, m.color]] as [number, string][]) {
        c.lineWidth = w
        c.strokeStyle = s
        c.beginPath()
        c.moveTo(x - r, y - r * 0.9)
        c.lineTo(x + r, y + r)
        c.moveTo(x + r * 0.9, y - r)
        c.lineTo(x - r * 0.9, y + r * 0.95)
        c.stroke()
      }
    } else {
      c.beginPath()
      if (m.house) for (const [i, k] of [[-1.25, 0], [0, -1.2], [1.25, 0], [0.86, 0], [0.86, 1], [-0.86, 1], [-0.86, 0]]) c.lineTo(x + i * r, y + k * r)
      else c.arc(x, y, r, 0, 7)
      c.closePath()
      c.lineJoin = 'round'
      c.fillStyle = m.color
      c.lineWidth = r * (m.house ? 0.7 : 0.42)
      c.strokeStyle = '#fff'
      // The rim of a house lies around it, so that its corners stay sharp.
      if (m.house) c.stroke()
      c.fill()
      if (!m.house) c.stroke()
    }
    c.restore()
  }
  private arrow(c: CanvasRenderingContext2D, x: number, y: number, dir: number, s: number) {
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI - dir)
    c.beginPath()
    c.moveTo(0, -s)
    c.lineTo(s * 0.72, s * 0.8)
    c.lineTo(0, s * 0.4)
    c.lineTo(-s * 0.72, s * 0.8)
    c.closePath()
    c.fillStyle = '#d4472c'
    c.strokeStyle = '#fff'
    c.lineWidth = s * 0.3
    c.lineJoin = 'round'
    c.stroke()
    c.fill()
    c.restore()
  }
  /** Names of those who play, beside where they are. */
  private names(c: CanvasRenderingContext2D, p: Player, at: (x: number, z: number) => [number, number], r: number, font: string, on: (x: number, z: number) => boolean = () => true) {
    c.save()
    c.font = font
    c.lineWidth = 3.4 * r
    c.strokeStyle = 'rgba(244,230,200,.9)'
    for (const m of this.marks(p)) {
      if (!m.who || !on(m.x, m.z)) continue
      const [x, y] = at(m.x, m.z)
      c.fillStyle = m.ink ?? '#4a2b86'
      c.strokeText(m.who, x, y - 11 * r)
      c.fillText(m.who, x, y - 11 * r)
    }
    c.restore()
  }
  /** Small strokes on open water. */
  private ripple(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
    c.beginPath()
    c.moveTo(x - s, y)
    c.quadraticCurveTo(x - s * 0.5, y - s * 0.7, x, y)
    c.quadraticCurveTo(x + s * 0.5, y - s * 0.7, x + s, y)
    c.stroke()
  }

  full(canvas: HTMLCanvasElement, p: Player, view: View) {
    const r = Math.min(2, devicePixelRatio || 1)
    const s = Math.round((canvas.clientWidth || 500) * r)
    if (canvas.width !== s) canvas.width = canvas.height = s
    const c = canvas.getContext('2d')!
    c.imageSmoothingQuality = 'high'
    c.drawImage(this.paper, 0, 0, s, s)
    const small = s / r < 420
    const font = (n: number) => `700 ${(small ? n * 0.8 : n) * r}px ${getComputedStyle(canvas).getPropertyValue('--serif') || 'serif'}`
    c.textAlign = 'center'
    c.lineJoin = 'round'
    if (view === 'sea') return this.chart(c, p, s, r, font)
    const land = this.around(p)
    const sheet = this.sheet(land)
    this.finish(sheet)
    this.refresh(p, sheet)
    c.drawImage(sheet.whole, 0, 0, s, s)
    const at = (x: number, z: number): [number, number] => [((x - land.ox + HALF) / SIZE) * s, ((z - land.oz + HALF) / SIZE) * s]
    const on = (x: number, z: number) => Math.abs(x - land.ox) < HALF && Math.abs(z - land.oz) < HALF
    for (const m of this.marks(p)) if (on(m.x, m.z)) this.dot(c, ...at(m.x, m.z), 6 * r, m)
    // Where one has been has a name.
    c.font = font(14)
    c.lineWidth = 3.4 * r
    c.strokeStyle = 'rgba(244,230,200,.86)'
    c.fillStyle = INK
    for (const id of p.been) {
      const own = id === 'village' ? this.w.village : id === 'camp' ? this.w.camp : null
      const spot = own ?? PLACES[id as PlaceId].at
      if (!spot || !on(spot[0], spot[1])) continue
      const [x, y] = at(spot[0], spot[1])
      const up = y - (own ? 13 : -4) * r
      c.strokeText(PLACES[id].name, x, up)
      c.fillText(PLACES[id].name, x, up)
    }
    this.names(c, p, at, r, font(13), on)
    if (on(p.x, p.z)) this.arrow(c, ...at(p.x, p.z), p.dir, 10 * r)
  }

  /** All that is known of the sea, on one sheet. */
  private chart(c: CanvasRenderingContext2D, p: Player, s: number, r: number, font: (n: number) => string) {
    const { w } = this
    const k = s / (CHART.r * 2)
    const at = (x: number, z: number): [number, number] => [(x - CHART.x + CHART.r) * k, (z - CHART.z + CHART.r) * k]
    this.refreshWash(p)
    c.save()
    c.filter = `blur(${3 * r}px)`
    const [wx, wy] = at(-WORLD / 2, -WORLD / 2)
    c.globalAlpha = 0.86
    c.drawImage(this.wash, wx, wy, WORLD * k, WORLD * k)
    c.restore()
    // Lines of the wind, from the rose out over everything.
    const rose: [number, number] = [s * 0.85, s * 0.15]
    c.save()
    c.strokeStyle = 'rgba(122,72,50,.16)'
    c.lineWidth = r
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * 6.2832
      c.beginPath()
      c.moveTo(...rose)
      c.lineTo(rose[0] + Math.cos(a) * s * 1.6, rose[1] + Math.sin(a) * s * 1.6)
      c.stroke()
    }
    // Waves, where one has seen them.
    c.lineWidth = 1.3 * r
    for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) {
      const [u, v] = [(i + 0.5 + (hash2(i, j) - 0.5) * 0.8) / 26, (j + 0.5 + (hash2(j, i + 9) - 0.5) * 0.8) / 26]
      const [x, z] = [CHART.x + (u * 2 - 1) * CHART.r, CHART.z + (v * 2 - 1) * CHART.r]
      if (w.terrain.lands.some((l) => Math.hypot(l.ox - x, l.oz - z) < 136)) continue
      const o = p.sailed[Math.floor(((z + WORLD / 2) / WORLD) * SAILED) * SAILED + Math.floor(((x + WORLD / 2) / WORLD) * SAILED)]
      c.strokeStyle = o ? 'rgba(206,204,246,.5)' : 'rgba(122,72,50,.17)'
      this.ripple(c, u * s, v * s, 5 * r)
    }
    c.restore()
    c.lineJoin = 'round'
    for (const l of w.terrain.lands) {
      const [x, y] = at(l.ox, l.oz)
      const q = this.seen(p, l.id)
      if (!q || !l.ready) {
        // Somebody has heard of it. Nobody has drawn it.
        c.save()
        c.strokeStyle = 'rgba(110,62,46,.55)'
        c.setLineDash([5 * r, 6 * r])
        c.lineWidth = 1.7 * r
        c.beginPath()
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * 6.2832
          const d = SIZE * k * (0.4 + 0.05 * Math.sin(a * 3 + l.ox) + 0.03 * Math.sin(a * 5 + l.oz))
          c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
        }
        c.stroke()
        c.restore()
        c.font = font(30)
        c.fillStyle = 'rgba(110,62,46,.6)'
        c.fillText('?', x, y + 10 * r)
        continue
      }
      const sheet = this.sheet(l)
      this.finish(sheet)
      this.refresh(p, sheet)
      const d = SIZE * k
      c.drawImage(sheet.whole, x - d / 2, y - d / 2, d, d)
      c.font = font(15)
      c.lineWidth = 3.4 * r
      c.strokeStyle = 'rgba(244,230,200,.86)'
      c.fillStyle = INK
      c.strokeText(LANDS[l.id].name, x, y + d / 2 + 6 * r)
      c.fillText(LANDS[l.id].name, x, y + d / 2 + 6 * r)
    }
    this.rose(c, rose[0], rose[1], s * 0.075)
    for (const m of this.marks(p)) if (m.cross || m.who || m.name === '내 배' || m.name === '두고 온 가방' || m.name === '잠자리') this.dot(c, ...at(m.x, m.z), (m.cross ? 5.4 : 4) * r, m)
    this.names(c, p, at, r, font(13))
    this.arrow(c, ...at(p.x, p.z), p.dir, 9 * r)
  }
  private rose(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
    c.save()
    c.translate(x, y)
    c.strokeStyle = INK
    c.lineWidth = s * 0.03
    for (const q of [0.62, 0.7]) {
      c.beginPath()
      c.arc(0, 0, s * q, 0, 7)
      c.stroke()
    }
    for (const [n, long, wide] of [[1, 0.78, 0.17], [0, 1.05, 0.2]]) for (let i = 0; i < 4; i++) {
      c.save()
      c.rotate((i / 4) * 6.2832 + n * 0.7854)
      for (const q of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(q * s * wide, -s * wide)
        c.lineTo(0, -s * long)
        c.closePath()
        c.fillStyle = q > 0 ? INK : i === 0 && !n ? '#c8412c' : '#f2dfb8'
        c.fill()
        c.stroke()
      }
      c.restore()
    }
    c.font = `700 ${s * 0.32}px serif`
    c.fillStyle = INK
    for (const [t, a] of [['북', 0], ['동', 1], ['남', 2], ['서', 3]] as [string, number][]) c.fillText(t, Math.sin(a * 1.5708) * s * 1.27, -Math.cos(a * 1.5708) * s * 1.27 + s * 0.11)
    c.restore()
  }

  /** Round map that turns with the camera, with the sun and moon on its rim. */
  mini(canvas: HTMLCanvasElement, p: Player, yaw: number, hour: number) {
    // A little further on the sheet of an island one is coming to.
    const until = performance.now() + 3
    for (const l of this.w.terrain.lands) {
      if (!l.ready || Math.hypot(l.ox - p.x, l.oz - p.z) > 260) continue
      const s = this.sheet(l)
      while (s.work && performance.now() < until) if (s.work.next().done) s.work = null
      this.refresh(p, s)
    }
    this.refreshWash(p)
    const r = Math.min(2, devicePixelRatio || 1)
    const s = Math.round((canvas.clientWidth || 148) * r)
    if (canvas.width !== s) canvas.width = canvas.height = s
    const c = canvas.getContext('2d')!
    // Out at sea one looks further.
    this.span += ((p.aboard !== null ? 118 : 74) - this.span) * 0.12
    const { span } = this
    const k = s / span
    c.save()
    c.fillStyle = PAPER
    c.fillRect(0, 0, s, s)
    c.translate(s / 2, s / 2)
    c.rotate(yaw)
    c.scale(k, k)
    c.imageSmoothingQuality = 'high'
    c.drawImage(this.wash, -p.x - WORLD / 2, -p.z - WORLD / 2, WORLD, WORLD)
    if (p.aboard !== null || p.swim) {
      c.strokeStyle = 'rgba(206,204,246,.4)'
      c.lineWidth = 0.8
      const g = 23
      const [i0, j0] = [Math.floor((p.x - span * 0.7) / g), Math.floor((p.z - span * 0.7) / g)]
      for (let j = j0; j < j0 + (span * 1.4) / g + 1; j++) for (let i = i0; i < i0 + (span * 1.4) / g + 1; i++) this.ripple(c, (i + hash2(i, j)) * g - p.x, (j + hash2(j, i + 5)) * g - p.z, 3.4)
    }
    for (const l of this.w.terrain.lands) {
      const q = this.sheets.get(l.id)
      if (!q || Math.abs(l.ox - p.x) > HALF + span || Math.abs(l.oz - p.z) > HALF + span) continue
      // The wash of the open sea ends where an island's own sheet begins.
      c.fillStyle = PAPER
      c.fillRect(l.ox - HALF - p.x, l.oz - HALF - p.z, SIZE, SIZE)
      c.drawImage(q.whole, l.ox - HALF - p.x, l.oz - HALF - p.z, SIZE, SIZE)
    }
    c.restore()
    const at = (x: number, z: number): [number, number, number] => {
      const dx = (x - p.x) * k
      const dz = (z - p.z) * k
      let a = dx * Math.cos(yaw) - dz * Math.sin(yaw)
      let b = dx * Math.sin(yaw) + dz * Math.cos(yaw)
      const d = Math.hypot(a, b)
      const max = s / 2 - 13 * r
      if (d > max) {
        a *= max / d
        b *= max / d
      }
      return [s / 2 + a, s / 2 + b, d / k]
    }
    for (const m of this.marks(p)) {
      const [x, y, d] = at(m.x, m.z)
      // What lies on another island is no use on this small one.
      if (d < (m.who ? 1200 : m.cross ? 420 : 280)) this.dot(c, x, y, 4.6 * r, m)
    }
    this.arrow(c, s / 2, s / 2, p.dir - yaw, 7.5 * r)
    // The day runs along the rim: sunrise left, noon on top, sunset right.
    const R = s / 2 - 5 * r
    c.lineWidth = 6 * r
    c.strokeStyle = 'rgba(48,28,40,.62)'
    c.beginPath()
    c.arc(s / 2, s / 2, R, 0, 7)
    c.stroke()
    const day = hour >= 5.2 && hour < 20
    const t = day ? (hour - 5.2) / 14.8 : ((hour - 20 + 24) % 24) / 9.2
    const a = Math.PI * (1 + t)
    this.dot(c, s / 2 + Math.cos(a) * R, s / 2 + Math.sin(a) * R, 4.4 * r, { color: !day ? '#dcd6ff' : this.w.gloom ? '#6a4a78' : '#ffc04a' })
  }
  private span = 74
}
