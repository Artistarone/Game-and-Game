// The map drawn from the same land one walks on, uncovered by walking.

import { clamp, hash2, lerp, smoothstep } from '../sim/rng.ts'
import { HALF, SIZE } from '../sim/terrain.ts'
import { SEEN, type Player, type World } from '../sim/world.ts'
import { PLACES } from '../sim/places.ts'

const N = 512
const COLORS: Record<string, [number, number, number]> = {
  sea: [96, 98, 156], water: [98, 100, 162], beach: [232, 172, 116], meadow: [174, 174, 88], birch: [196, 180, 92], oak: [132, 142, 66], pine: [104, 118, 82], rock: [170, 146, 130], ruins: [180, 164, 126],
}

export class MapPainter {
  private readonly land = document.createElement('canvas')
  private readonly fog = document.createElement('canvas')
  private readonly whole = document.createElement('canvas')
  private readonly w: World
  private count = -1

  constructor(w: World) {
    this.w = w
    this.land.width = this.land.height = N
    this.whole.width = this.whole.height = N
    this.fog.width = this.fog.height = SEEN
    const c = this.land.getContext('2d')!
    const img = c.createImageData(N, N)
    const t = w.terrain
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * SIZE - HALF
      const z = ((j + 0.5) / N) * SIZE - HALF
      const h = t.h(x, z)
      const b = t.biome(x, z)
      let [r, g, l] = COLORS[b]
      if (b === 'sea' || b === 'water' || h < 0) {
        const d = clamp(-h / 3)
        ;[r, g, l] = [lerp(158, 62, d), lerp(146, 62, d), lerp(192, 112, d)]
        // Contour lines at sea, as on old charts.
        if (h < -0.4 && Math.abs(((h * 1.6) % 1) + 0.5) < 0.09) [r, g, l] = [r + 24, g + 20, l + 28]
      } else {
        // Light from the north-west.
        const s = clamp((t.h(x - 1.2, z - 1.2) - t.h(x + 1.2, z + 1.2)) * -0.32, -0.34, 0.34)
        const k = 1 + s + (hash2(i >> 1, j >> 1) - 0.5) * 0.05
        const up = 1 + smoothstep(2.5, 9, h) * 0.07
        ;[r, g, l] = [r * k * up, g * k * up, l * k * up]
        const p = t.trailAt(x, z)
        if (p > 0.4) [r, g, l] = [lerp(r, 214, 0.75), lerp(g, 164, 0.75), lerp(l, 106, 0.75)]
        if (t.slope(x, z) > 1.1) [r, g, l] = [r * 0.62 + 16, g * 0.55 + 14, l * 0.6 + 26]
      }
      const o = (j * N + i) * 4
      img.data[o] = r
      img.data[o + 1] = g
      img.data[o + 2] = l
      img.data[o + 3] = 255
    }
    c.putImageData(img, 0, 0)
    // Trees as little marks.
    for (const n of w.nodes.values()) if (['oak', 'birch', 'pine', 'palm'].includes(n.kind)) {
      const x = ((n.x + HALF) / SIZE) * N
      const y = ((n.z + HALF) / SIZE) * N
      c.fillStyle = n.kind === 'birch' ? 'rgba(166,146,44,.85)' : n.kind === 'pine' ? 'rgba(66,84,62,.88)' : n.kind === 'palm' ? 'rgba(146,136,54,.92)' : 'rgba(86,98,38,.85)'
      c.beginPath()
      c.arc(x, y, 1.9, 0, 7)
      c.fill()
    }
  }

  /** Paints what has been seen. */
  private refresh(p: Player) {
    let n = 0
    for (const v of p.seen) n += v
    n = n * 1000 + this.w.structs.size
    if (n === this.count) return
    this.count = n
    const f = this.fog.getContext('2d')!
    const img = f.createImageData(SEEN, SEEN)
    for (let i = 0; i < p.seen.length; i++) img.data[i * 4 + 3] = p.seen[i] ? 0 : 255
    for (let i = 0; i < p.seen.length; i++) {
      img.data[i * 4] = 226
      img.data[i * 4 + 1] = 205
      img.data[i * 4 + 2] = 166
    }
    f.putImageData(img, 0, 0)
    const c = this.whole.getContext('2d')!
    c.drawImage(this.land, 0, 0)
    for (const s of this.w.structs.values()) {
      const q = N / SIZE
      if (s.piece === 'floor') {
        c.fillStyle = this.w.roofs.has(`${s.tx},${s.tz}`) ? '#8e4a34' : '#c08a56'
        c.fillRect((s.tx * 2 + HALF) * q, (s.tz * 2 + HALF) * q, 2 * q, 2 * q)
      }
    }
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    c.filter = 'blur(5px)'
    c.drawImage(this.fog, 0, 0, N, N)
    c.filter = 'none'
  }

  private marks(p: Player) {
    const list: { x: number; z: number; color: string; name: string }[] = []
    // Places one has set eyes on.
    const c = SIZE / SEEN
    const place = (at: [number, number] | null, color: string, name: string) => {
      if (at && p.seen[Math.floor((at[1] + HALF) / c) * SEEN + Math.floor((at[0] + HALF) / c)]) list.push({ x: at[0], z: at[1], color, name })
    }
    place(this.w.village, '#e0a02e', '마을')
    place(this.w.camp, '#6a3550', '약탈자 야영지')
    for (const q of this.w.players) if (q.mind?.with === p.id && !q.dead) list.push({ x: q.x, z: q.z, color: '#8db83a', name: '동행' })
    if (p.home) list.push({ x: p.home.x, z: p.home.z, color: '#2f9a94', name: '잠자리' })
    for (const a of this.w.animals) if (a.owner === p.id && a !== p.ride) list.push({ x: a.x, z: a.z, color: '#7a4a35', name: '길들인 큰뿔' })
    for (const q of this.w.piles.values()) if (q.kind === 'grave' && q.owner === p.id) list.push({ x: q.x, z: q.z, color: '#4aa3f0', name: '두고 온 가방' })
    return list
  }
  legend(p: Player) {
    const seen = new Map(this.marks(p).map((m) => [m.name, m.color]))
    return [['나', '#d4472c'], ...seen] as [string, string][]
  }

  private dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fillStyle = color
    c.fill()
    c.lineWidth = r * 0.42
    c.strokeStyle = '#fff'
    c.stroke()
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

  full(canvas: HTMLCanvasElement, p: Player) {
    this.refresh(p)
    const r = Math.min(2, devicePixelRatio || 1)
    const s = Math.round((canvas.clientWidth || 500) * r)
    if (canvas.width !== s) canvas.width = canvas.height = s
    const c = canvas.getContext('2d')!
    c.imageSmoothingQuality = 'high'
    c.drawImage(this.whole, 0, 0, s, s)
    const at = (x: number, z: number): [number, number] => [((x + HALF) / SIZE) * s, ((z + HALF) / SIZE) * s]
    for (const m of this.marks(p)) this.dot(c, ...at(m.x, m.z), 6 * r, m.color)
    // Where one has been has a name.
    const small = s / r < 420
    c.font = `700 ${(small ? 11 : 14) * r}px ${getComputedStyle(canvas).getPropertyValue('--serif') || 'serif'}`
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.lineWidth = 3.4 * r
    c.strokeStyle = 'rgba(244,230,200,.86)'
    c.fillStyle = '#4a2a2c'
    for (const id of p.been) {
      const own = id === 'village' ? this.w.village : id === 'camp' ? this.w.camp : null
      const spot = own ?? PLACES[id].at
      if (!spot) continue
      const [x, y] = at(spot[0], spot[1])
      const up = y - (own ? 13 : -4) * r
      c.strokeText(PLACES[id].name, x, up)
      c.fillText(PLACES[id].name, x, up)
    }
    this.arrow(c, ...at(p.x, p.z), p.dir, 10 * r)
  }

  /** Round map that turns with the camera, with the sun and moon on its rim. */
  mini(canvas: HTMLCanvasElement, p: Player, yaw: number, hour: number) {
    this.refresh(p)
    const r = Math.min(2, devicePixelRatio || 1)
    const s = Math.round((canvas.clientWidth || 148) * r)
    if (canvas.width !== s) canvas.width = canvas.height = s
    const c = canvas.getContext('2d')!
    const span = 74
    const k = s / span
    c.save()
    c.fillStyle = '#e2cda6'
    c.fillRect(0, 0, s, s)
    c.translate(s / 2, s / 2)
    c.rotate(yaw)
    c.scale(k, k)
    c.drawImage(this.whole, -p.x - HALF, -p.z - HALF, SIZE, SIZE)
    c.restore()
    const at = (x: number, z: number): [number, number] => {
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
      return [s / 2 + a, s / 2 + b]
    }
    for (const m of this.marks(p)) this.dot(c, ...at(m.x, m.z), 4.6 * r, m.color)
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
    this.dot(c, s / 2 + Math.cos(a) * R, s / 2 + Math.sin(a) * R, 4.4 * r, day ? '#ffc04a' : '#dcd6ff')
  }
}
