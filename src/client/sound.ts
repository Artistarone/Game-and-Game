// All sound is made here from noise and simple waves. No recordings.

import { clamp, lerp, smoothstep } from '../sim/rng.ts'
import type { Element } from '../sim/fight.ts'
import type { LandId } from '../sim/land.ts'
import type { Sky } from '../sim/sky.ts'

export type Surface = 'sand' | 'grass' | 'wood' | 'stone' | 'water' | 'dirt' | 'snow' | 'ice'
/** Five notes, in the low, middle and high reach of the strings. */
const SCALE = [0, 2, 5, 7, 9]
/** Every land has its own five notes, its pace, and how high its tunes lie. */
const TUNES: Record<LandId | 'sea', { scale: number[]; pace: number; up: number; lilt: number[] }> = {
  home: { scale: SCALE, pace: 1, up: 0, lilt: [1, 1, 0.5, 1.5, 2] },
  red: { scale: [0, 1, 5, 7, 8], pace: 0.8, up: -2, lilt: [0.5, 0.5, 1, 0.5, 2.5] },
  snow: { scale: [0, 2, 3, 7, 8], pace: 1.5, up: 5, lilt: [1, 2, 1, 1.5, 2] },
  port: { scale: [0, 2, 4, 7, 9], pace: 0.62, up: 2, lilt: [1, 0.5, 1, 0.5, 1.5] },
  mist: { scale: [0, 3, 5, 6, 10], pace: 1.3, up: -4, lilt: [1, 1.5, 2, 1, 3] },
  sea: { scale: [0, 2, 5, 7, 10], pace: 1.25, up: 0, lilt: [1, 1, 2, 1.5, 3] },
}
const hz = (n: number) => 146.83 * 2 ** (n / 12)
/** How high each islander speaks. */
const VOICES: Record<string, number> = {
  's-hangyeol': 112, 's-daon': 176, 's-bomi': 226, 's-mujin': 92, 's-saebyeok': 198, 's-ideun': 134, 's-garam': 122, 's-sol': 98, 's-onyu': 184, 's-noeul': 152,
  'r-mugyeom': 82, 'r-jopil': 116, 'r-dalgu': 76, 'r-yeondu': 208, 'r-sayul': 126, 'r-myoun': 190, 'r-gomchi': 130,
  'p-seorin': 188, 'p-dambi': 218, 'p-oksim': 162, 'p-dogyeom': 96, 'p-hongi': 138, 'p-mireu': 124, 'p-chohui': 206, 'p-morae': 178, 'p-manseok': 80,
  'n-sara': 170, 'n-nuri': 144, 'n-harang': 104, 'n-iseul': 212, 'n-maru': 88, 'w-mureu': 118, 'w-seha': 194,
}
/** Where the mouth resonates for five vowels. */
const VOWELS = [[760, 1250], [420, 2100], [520, 920], [340, 820], [560, 1750]]

export class Sound {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private things!: GainNode
  private amb!: GainNode
  private tune!: GainNode
  private room!: ConvolverNode
  private white!: AudioBuffer
  private brown!: AudioBuffer
  private strings = new Map<number, AudioBuffer>()
  private sea!: GainNode
  private wind!: GainNode
  private fall!: GainNode
  private fire!: GainNode
  private crickets!: GainNode
  private rain!: GainNode
  private gale!: GainNode
  private grit!: GainNode
  private hum!: GainNode
  private hush!: GainNode
  private nextDrop = 2
  private nextCreak = 3
  private nextBird = 2
  private nextTune = 6
  /** How serious things are, and the beat that goes with it. */
  private heat = 0
  private drumAt = 0
  private drumStep = 0
  volume = 0.8
  music = 0.7
  private ear = { x: 0, z: 0, yaw: 0 }
  private last = new Map<string, number>()

  /** Browsers allow sound only after a click. */
  start() {
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    try {
      this.ctx = new AudioContext()
    } catch {
      return
    }
    const c = this.ctx
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 4
    this.out = c.createGain()
    this.out.gain.value = this.volume
    this.out.connect(comp).connect(c.destination)
    this.room = c.createConvolver()
    this.room.buffer = this.hall()
    const wet = c.createGain()
    wet.gain.value = 0.5
    this.room.connect(wet).connect(this.out)
    const bus = (v: number) => {
      const g = c.createGain()
      g.gain.value = v
      g.connect(this.out)
      return g
    }
    this.things = bus(0.9)
    this.amb = bus(0.75)
    this.tune = bus(this.music)
    this.tune.connect(this.room)
    this.white = this.noise(2, false)
    this.brown = this.noise(5, true)
    this.sea = this.bed(this.brown, 'lowpass', 520, 0.4, 0.11, 0.55)
    this.wind = this.bed(this.white, 'bandpass', 380, 0.7, 0.07, 0.5)
    this.fall = this.bed(this.white, 'lowpass', 900, 0.2, 0.9, 0.08)
    this.fire = this.bed(this.brown, 'bandpass', 700, 0.5, 7, 0.4)
    this.crickets = this.chirpBed()
    this.rain = this.bed(this.white, 'highpass', 2100, 0.3, 0.13, 0.18)
    this.gale = this.bed(this.white, 'bandpass', 520, 3.4, 0.19, 0.7)
    this.grit = this.bed(this.white, 'bandpass', 3100, 0.5, 0.31, 0.5)
    this.hum = this.choir([[73.5, 0.5, 0.13, 0], [110.2, 0.3, 0.21, -0.4], [109.3, 0.3, 0.17, 0.4], [220.6, 0.1, 0.29, 0.2], [311.3, 0.055, 0.37, -0.3], [466, 0.03, 0.23, 0.5]], 900)
    this.hush = this.choir([[220.4, 0.09, 0.05, 0.3], [329.4, 0.07, 0.07, -0.6], [493.5, 0.045, 0.11, 0.6], [740, 0.026, 0.09, 0.1], [987.4, 0.016, 0.15, -0.3]], 2200)
  }
  setVolume(v: number) {
    this.volume = v
    if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }
  setMusic(v: number) {
    this.music = v
    if (this.ctx) this.tune.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }
  suspend(yes: boolean) {
    if (this.ctx) void (yes ? this.ctx.suspend() : this.ctx.resume())
  }

  private noise(sec: number, brown: boolean) {
    const c = this.ctx!
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate)
    const d = b.getChannelData(0)
    let v = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      if (brown) {
        v = (v + 0.02 * w) / 1.02
        d[i] = v * 3.5
      } else d[i] = w
    }
    // Join the ends.
    const n = Math.floor(c.sampleRate * 0.2)
    for (let i = 0; i < n; i++) d[d.length - n + i] = lerp(d[d.length - n + i], d[i], i / n)
    return b
  }
  private hall() {
    const c = this.ctx!
    const n = c.sampleRate * 1.9
    const b = c.createBuffer(2, n, c.sampleRate)
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k)
      let low = 0
      for (let i = 0; i < n; i++) {
        low += ((Math.random() * 2 - 1) - low) * lerp(0.6, 0.12, i / n)
        d[i] = low * (1 - i / n) ** 2.6
      }
    }
    return b
  }
  /** Endless noise that swells and falls. */
  private bed(b: AudioBuffer, type: BiquadFilterType, f: number, q: number, rate: number, depth: number) {
    const c = this.ctx!
    const s = c.createBufferSource()
    s.buffer = b
    s.loop = true
    const flt = c.createBiquadFilter()
    flt.type = type
    flt.frequency.value = f
    flt.Q.value = q
    const swell = c.createGain()
    swell.gain.value = 1 - depth
    const lfo = c.createOscillator()
    lfo.frequency.value = rate
    const lg = c.createGain()
    lg.gain.value = depth
    lfo.connect(lg).connect(swell.gain)
    const g = c.createGain()
    g.gain.value = 0
    s.connect(flt).connect(swell).connect(g).connect(this.amb)
    s.start()
    lfo.start()
    return g
  }
  /** Voices that swell and fall against one another and never quite agree. */
  private choir(list: [f: number, v: number, rate: number, pan: number][], low: number) {
    const c = this.ctx!
    const g = c.createGain()
    g.gain.value = 0
    const flt = c.createBiquadFilter()
    flt.type = 'lowpass'
    flt.frequency.value = low
    flt.connect(g)
    for (const [f, v, rate, p] of list) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      const a = c.createGain()
      a.gain.value = v * 0.55
      const l = c.createOscillator()
      l.frequency.value = rate
      const lg = c.createGain()
      lg.gain.value = v * 0.45
      l.connect(lg).connect(a.gain)
      const pan = c.createStereoPanner()
      pan.pan.value = p
      o.connect(a).connect(pan).connect(flt)
      o.start()
      l.start()
    }
    g.connect(this.amb)
    return g
  }
  private chirpBed() {
    const c = this.ctx!
    const g = c.createGain()
    g.gain.value = 0
    for (const [f, r, p] of [[4300, 15, -0.5], [4720, 17.5, 0.5], [3900, 12.3, 0.1]]) {
      const o = c.createOscillator()
      o.frequency.value = f
      const am = c.createGain()
      am.gain.value = 0
      const l = c.createOscillator()
      l.type = 'square'
      l.frequency.value = r
      const lg = c.createGain()
      lg.gain.value = 0.012
      const slow = c.createOscillator()
      slow.frequency.value = r / 40
      const sg = c.createGain()
      sg.gain.value = 0.5
      const gate = c.createGain()
      gate.gain.value = 0.35
      slow.connect(sg).connect(gate.gain)
      const pan = c.createStereoPanner()
      pan.pan.value = p
      l.connect(lg).connect(am.gain)
      o.connect(am).connect(gate).connect(pan).connect(g)
      o.start()
      l.start()
      slow.start()
    }
    g.connect(this.amb)
    return g
  }

  /** Where the listener stands and what is around. */
  ambience(dt: number, at: { x: number; z: number; yaw: number; sea: number; high: number; fall: number; fire: number; dark: number; indoors: boolean; fight: number; land: LandId | null; sky: Sky; boat: number; gate: number }) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    this.ear = at
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, c.currentTime, 0.6)
    const room = at.indoors ? 0.4 : 1
    const { sky } = at
    const cold = at.land === 'snow'
    const dry = at.land === 'red'
    set(this.sea, smoothstep(34, 2, at.sea) * (0.58 + 0.5 * sky.storm) * room)
    set(this.wind, (0.035 + at.high * 0.06 + (cold || dry ? 0.03 : 0) + 0.05 * Math.max(0, sky.wind - 0.9)) * room)
    set(this.rain, sky.rain * 0.13 * (at.indoors ? 0.7 : 1))
    set(this.gale, (0.03 * smoothstep(0.7, 1.1, sky.wind) + 0.26 * Math.max(sky.storm, sky.sand * 0.8) + (cold ? 0.045 : 0)) * room)
    set(this.grit, sky.sand * 0.17 * room)
    set(this.fall, smoothstep(26, 4, at.fall) * 0.3 * room)
    set(this.fire, smoothstep(9, 1.5, at.fire) * 0.55)
    // A door of mist hums, and one hears it long before one sees it.
    set(this.hum, smoothstep(46, 3, at.gate) * 0.55)
    set(this.hush, at.land === 'mist' ? lerp(0.5, 0.85, at.dark) * room : 0)
    set(this.crickets, cold || !at.land || at.land === 'mist' ? 0 : smoothstep(0.4, 1, at.dark) * (0.35 + 0.65 * smoothstep(4, 20, at.sea)) * room * (1 - sky.rain))
    this.nextBird -= dt
    if (this.nextBird < 0) {
      this.nextBird = 1.6 + Math.random() * 5
      const calm = sky.rain + sky.sand + sky.storm < 0.4 && at.dark < 0.4
      if (calm && at.sea > 9 && (at.land === 'home' || (at.land === 'port' && Math.random() < 0.4))) this.bird()
      else if (calm && at.land === 'red' && at.sea > 9 && Math.random() < 0.25) this.kite()
      else if (calm && at.sea < 6 && Math.random() < (at.land === 'port' ? 0.8 : 0.4)) this.gull()
    }
    // On the misty island dew falls on crystal, and wood that stands alone turns round.
    this.nextDrop -= at.land === 'mist' ? dt : 0
    if (this.nextDrop < 0) {
      this.nextDrop = 0.8 + Math.random() * 4
      const [x, z] = [at.x + Math.random() * 20 - 10, at.z + Math.random() * 20 - 10]
      if (at.dark > 0.5 && Math.random() < 0.16) this.creak(x, z, 0.8)
      else {
        const to = this.dest(x, z, 0.32, 20, 1)
        if (to) this.bells(to, [[1175, 1397, 1760, 2093, 2349][Math.floor(Math.random() * 5)]], 0.1, 0.7 + Math.random() * 0.8)
      }
    }
    // Rigging and planks are never quite silent.
    this.nextCreak -= dt * (1 + sky.storm * 2)
    if (this.nextCreak < 0) {
      this.nextCreak = 2.4 + Math.random() * 4.5
      if (at.boat) this.creak(at.x + Math.random() * 4 - 2, at.z + Math.random() * 4 - 2, at.boat)
    }
    this.drums(dt, at.fight)
    this.nextTune -= dt * (this.heat > 0.3 ? 0 : 1)
    if (this.nextTune < 0) {
      this.nextTune = 22 + Math.random() * 26
      this.phrase(at.dark, TUNES[at.land ?? 'sea'])
    }
  }

  /** Drums come in when it is serious, and fade when it is over. */
  private drums(dt: number, level: number) {
    const c = this.ctx!
    this.heat += (level - this.heat) * Math.min(1, dt * (level > this.heat ? 1.5 : 0.45))
    if (this.heat < 0.12) {
      this.drumStep = 0
      return
    }
    const now = c.currentTime
    if (this.drumAt < now) this.drumAt = now + 0.05
    const v = this.heat
    while (this.drumAt < now + 0.16) {
      const at = this.drumAt - now
      const k = this.drumStep++ % 16
      const low = [1, 0, 0, 0.45, 0, 0, 0.8, 0, 0.9, 0, 0.4, 0, 0.7, 0, 0.55, 0.4][k]
      if (low) {
        this.tone(this.tune, { f: 104, f2: 48, d: 0.42, v: 0.5 * low * v, at })
        this.hiss(this.tune, { f: 320, q: 0.7, d: 0.07, v: 0.16 * low * v, at })
      }
      if (v > 0.6 && [2, 5, 7, 10, 13].includes(k)) this.hiss(this.tune, { f: 1900, q: 2.6, d: 0.04, v: 0.1 * v, at })
      // The old stones bring their own low string.
      if (v > 1.2 && k % 4 === 0) this.pluck(this.tune, [-10, -10, -7, -12][(this.drumStep >> 4) % 4] + (k === 12 ? 5 : 0), 0.3, at)
      this.drumAt += v > 1.2 ? 0.2 : 0.225
    }
  }

  private hear(x: number | undefined, z: number | undefined, far = 26): { gain: number; pan: number } {
    if (x === undefined || z === undefined) return { gain: 1, pan: 0 }
    const dx = x - this.ear.x
    const dz = z - this.ear.z
    const d = Math.hypot(dx, dz)
    const side = dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)
    return { gain: clamp(1 - d / far) ** 1.5, pan: clamp(side / 14, -0.8, 0.8) }
  }
  private dest(x?: number, z?: number, vol = 1, far = 26, wet = 0): AudioNode | null {
    const c = this.ctx
    if (!c || c.state !== 'running') return null
    const p = this.hear(x, z, far)
    if (p.gain < 0.01) return null
    const g = c.createGain()
    g.gain.value = p.gain * vol
    const s = c.createStereoPanner()
    s.pan.value = p.pan
    g.connect(s).connect(this.things)
    if (wet) {
      const w = c.createGain()
      w.gain.value = wet
      s.connect(w).connect(this.room)
    }
    return g
  }
  /** A burst of filtered noise. */
  private hiss(to: AudioNode, o: { f: number; f2?: number; q?: number; type?: BiquadFilterType; a?: number; hold?: number; d: number; v: number; at?: number }) {
    const c = this.ctx!
    const t = c.currentTime + (o.at ?? 0)
    const s = c.createBufferSource()
    s.buffer = this.white
    const f = c.createBiquadFilter()
    f.type = o.type ?? 'bandpass'
    f.frequency.setValueAtTime(o.f, t)
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.d)
    f.Q.value = o.q ?? 1
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(o.v, t + (o.a ?? 0.004))
    if (o.hold) g.gain.setValueAtTime(o.v, t + o.hold)
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.d)
    s.connect(f).connect(g).connect(to)
    s.loop = o.d > 0.45
    s.start(t, Math.random() * 1.5)
    s.stop(t + o.d + 0.05)
  }
  private tone(to: AudioNode, o: { f: number; f2?: number; type?: OscillatorType; a?: number; hold?: number; d: number; v: number; at?: number; vib?: number; vibRate?: number; low?: number }) {
    const c = this.ctx!
    const t = c.currentTime + (o.at ?? 0)
    const s = c.createOscillator()
    s.type = o.type ?? 'sine'
    s.frequency.setValueAtTime(o.f, t)
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.d)
    if (o.vib) {
      const l = c.createOscillator()
      l.frequency.value = o.vibRate ?? 6
      const lg = c.createGain()
      lg.gain.value = o.vib
      l.connect(lg).connect(s.frequency)
      l.start(t)
      l.stop(t + o.d)
    }
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(o.v, t + (o.a ?? 0.004))
    if (o.hold) g.gain.setValueAtTime(o.v, t + o.hold)
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.d)
    let end: AudioNode = s.connect(g)
    if (o.low) {
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = o.low
      end = end.connect(f)
    }
    end.connect(to)
    s.start(t)
    s.stop(t + o.d + 0.05)
  }
  /** A deep knock with a body of low noise. */
  private boom(to: AudioNode, v: number, f = 88, d = 0.5, at = 0) {
    this.tone(to, { f, f2: f * 0.36, d, v, at })
    this.tone(to, { f: f * 1.9, f2: f * 0.6, d: d * 0.4, v: v * 0.5, type: 'triangle', at })
    this.hiss(to, { f: 900, f2: 160, q: 0.5, type: 'lowpass', d: d * 0.8, v: v * 0.7, at })
  }
  /** Bits of stone coming down. */
  private rubble(to: AudioNode, v: number, n: number, over: number, at = 0) {
    for (let i = 0; i < n; i++) {
      const t = Math.random() ** 1.5 * over
      this.hiss(to, { f: 450 + Math.random() * 2200, q: 2.2, d: 0.05 + Math.random() * 0.07, v: v * (0.4 + Math.random() * 0.6) * (1 - (t / over) * 0.6), at: at + t })
    }
  }
  private crackle(to: AudioNode, v: number, over: number, at = 0) {
    for (let i = 0; i < 4 + over * 14; i++) this.hiss(to, { f: 1500 + Math.random() * 3600, q: 3, d: 0.02 + Math.random() * 0.03, v: v * Math.random(), at: at + Math.random() * over })
  }
  /** Thin bells: ice, metal, stars. */
  private bells(to: AudioNode, list: number[], v: number, d: number, at = 0, gap = 0) {
    list.forEach((f, i) => this.tone(to, { f: f * (0.99 + Math.random() * 0.02), d: d * (1 - i * 0.07), v: v / (1 + i * 0.35), at: at + i * gap }))
  }
  /** Air parted by something quick. `size` 1 is a sword, less is heavier. */
  private whoosh(to: AudioNode, size: number, v: number, top: number, at = 0) {
    const j = 0.92 + Math.random() * 0.16
    this.hiss(to, { f: 380 * size * j, f2: 2300 * size * j, q: 1.2, d: top + 0.17, v: v * 2.5, a: top, at })
    if (size >= 1) this.hiss(to, { f: 2600 * j, f2: 5200, q: 3, d: top + 0.12, v: v * 0.5, a: top, at })
  }
  private twang(to: AudioNode, v: number, at = 0) {
    this.tone(to, { f: 236, f2: 176, d: 0.13, v: 0.5 * v, type: 'triangle', at, vib: 26, vibRate: 74 })
    this.whoosh(to, 1.5, 0.15 * v, 0.05, at)
  }
  /** What a power sounds like when it lets go. */
  private burst(to: AudioNode, el: Element | undefined, v: number, at = 0) {
    if (el === 'fire') {
      this.hiss(to, { f: 260, f2: 1500, q: 0.5, d: 0.6, v: 0.85 * v, a: 0.04, at })
      this.boom(to, 0.6 * v, 92, 0.42, at)
      this.crackle(to, 0.3 * v, 0.6, at)
    } else if (el === 'frost') {
      this.bells(to, [2637, 3520, 4186, 5274], 0.13 * v, 0.55, at, 0.018)
      this.hiss(to, { f: 5400, f2: 2300, q: 0.8, d: 0.3, v: 0.42 * v, at })
      this.tone(to, { f: 250, f2: 110, d: 0.17, v: 0.5 * v, type: 'triangle', at })
    } else if (el === 'storm') {
      for (let i = 0; i < 3; i++) this.tone(to, { f: 2600 - i * 500, f2: 110, d: 0.1, v: 0.2 * v, type: 'sawtooth', low: 3800, at: at + i * 0.035 })
      this.hiss(to, { f: 3400, q: 0.5, type: 'highpass', d: 0.12, v: 0.4 * v, at })
    } else if (el === 'soul') {
      for (const f of [196, 233, 294]) this.tone(to, { f, f2: f * 0.7, d: 0.7, v: 0.2 * v, a: 0.03, vib: 7, vibRate: 5, at })
      this.hiss(to, { f: 900, f2: 300, q: 2, d: 0.45, v: 0.32 * v, at })
    } else if (el === 'moon') {
      // Cool and soft, like a glass that somebody strokes.
      this.bells(to, [784, 1175, 1480, 2217], 0.12 * v, 1.1, at, 0.025)
      this.hiss(to, { f: 1500, f2: 520, q: 1.6, d: 0.55, v: 0.32 * v, a: 0.05, at })
      this.tone(to, { f: 196, f2: 147, d: 0.5, v: 0.24 * v, a: 0.04, type: 'triangle', at })
    } else if (el === 'sun') {
      this.bells(to, [660, 990, 1320, 1980], 0.11 * v, 0.7, at, 0.012)
      this.hiss(to, { f: 420, f2: 2600, q: 0.5, d: 0.5, v: 0.6 * v, a: 0.05, at })
      this.boom(to, 0.5 * v, 110, 0.36, at)
    } else if (el === 'star') {
      this.boom(to, 0.8 * v, 84, 0.6, at)
      this.bells(to, [1175, 1568, 1976, 2637], 0.12 * v, 0.9, at, 0.03)
    } else {
      this.boom(to, 0.55 * v, 110, 0.3, at)
      this.hiss(to, { f: 1600, f2: 500, q: 0.6, d: 0.24, v: 0.35 * v, at })
    }
  }
  private thunder(to: AudioNode, v: number, at = 0) {
    this.hiss(to, { f: 1300, type: 'highpass', q: 0.4, d: 0.09, v: 0.9 * v, at })
    this.hiss(to, { f: 2400, f2: 240, type: 'lowpass', q: 0.4, d: 0.7, v: 0.8 * v, at: at + 0.02 })
    this.tone(to, { f: 74, f2: 34, d: 0.8, v: 0.75 * v, at: at + 0.02 })
  }
  private roarOf(to: AudioNode, f: number, d: number, v: number, at = 0) {
    for (const [k, g] of [[1, 1], [1.27, 0.6], [2.02, 0.35]]) this.tone(to, { f: f * k * 1.1, f2: f * k * 0.72, d, v: 0.5 * v * g, type: 'sawtooth', a: d * 0.14, hold: d * 0.45, low: f * 7, vib: f * 0.13, vibRate: 27 + k * 5, at })
    this.hiss(to, { f: f * 4.2, f2: f * 2.6, q: 1.1, d, v: 0.55 * v, a: d * 0.14, hold: d * 0.4, at })
  }

  /** Keeps the same sound from piling up. */
  private often(key: string, gap: number) {
    const now = this.ctx?.currentTime ?? 0
    if (now - (this.last.get(key) ?? -9) < gap) return true
    this.last.set(key, now)
    return false
  }

  // ------------------------------------------------------------------- strings

  /** A plucked silk string. */
  private pluckBuffer(n: number) {
    const had = this.strings.get(n)
    if (had) return had
    const c = this.ctx!
    const rate = c.sampleRate
    const f = hz(n)
    const len = Math.floor(rate * 2.6)
    const b = c.createBuffer(1, len, rate)
    const d = b.getChannelData(0)
    const p = Math.floor(rate / f)
    const ring = new Float32Array(p)
    let low = 0
    for (let i = 0; i < p; i++) {
      low += (Math.random() * 2 - 1 - low) * 0.5
      ring[i] = low
    }
    // Plucked a little way along the string.
    const at = Math.floor(p * 0.18)
    const body = Float32Array.from(ring, (v, i) => v - ring[(i + at) % p] * 0.75)
    let k = 0
    let last = 0
    for (let i = 0; i < len; i++) {
      const v = body[k]
      const nx = body[(k + 1) % p]
      last = v
      body[k] = (v * 0.5 + nx * 0.5) * 0.9965
      d[i] = last * (1 - i / len) * Math.min(1, i / 60)
      k = (k + 1) % p
    }
    this.strings.set(n, b)
    return b
  }
  private pluck(to: AudioNode, n: number, v: number, at: number, bend = 0, shake = 0) {
    const c = this.ctx!
    const t = c.currentTime + at
    const s = c.createBufferSource()
    s.buffer = this.pluckBuffer(n)
    // Pressing the string beside the bridge bends and shakes the note.
    if (bend) {
      s.playbackRate.setValueAtTime(2 ** (-bend / 12), t)
      s.playbackRate.linearRampToValueAtTime(1, t + 0.16)
    }
    if (shake) {
      const l = c.createOscillator()
      l.frequency.value = 5.2
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(shake, t + 0.5)
      l.connect(g).connect(s.playbackRate)
      l.start(t)
      l.stop(t + 2.6)
    }
    const g = c.createGain()
    g.gain.value = v
    s.connect(g).connect(to)
    s.start(t)
  }
  /** A short phrase that never quite repeats. */
  private phrase(dark: number, how: (typeof TUNES)['home']) {
    let i = 3 + Math.floor(Math.random() * 5)
    let at = 0
    const n = Math.round((5 + Math.floor(Math.random() * 6)) / Math.sqrt(how.pace))
    const slow = lerp(0.42, 0.62, dark) * how.pace
    for (let k = 0; k < n; k++) {
      const oct = Math.floor(i / 5)
      const note = how.scale[((i % 5) + 5) % 5] + oct * 12 - (dark > 0.5 ? 5 : 0) + how.up
      const end = k === n - 1
      this.pluck(this.tune, note, 0.2 + Math.random() * 0.09, at, Math.random() < 0.3 ? 2 : 0, end || Math.random() < 0.35 ? 0.012 : 0)
      if (Math.random() < 0.3 || end) this.pluck(this.tune, note - 12, 0.14, at + 0.02)
      at += slow * how.lilt[Math.floor(Math.random() * 5)]
      i = clamp(i + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)], 0, 11)
    }
  }
  private notes(list: number[], gap: number, v = 0.32) {
    const to = this.dest()
    if (!to) return
    list.forEach((n, i) => this.pluck(to, n, v, i * gap))
  }

  // -------------------------------------------------------------------- things

  step(s: Surface, x: number, z: number, soft = 1) {
    const to = this.dest(x, z, 0.5 * soft, 18)
    if (!to) return
    const j = 0.85 + Math.random() * 0.3
    if (s === 'sand') this.hiss(to, { f: 1500 * j, f2: 700, q: 0.6, d: 0.13, v: 0.3, a: 0.02 })
    else if (s === 'grass') {
      this.hiss(to, { f: 2600 * j, f2: 1500, q: 0.7, d: 0.09, v: 0.19, a: 0.01 })
      this.tone(to, { f: 90 * j, f2: 60, d: 0.06, v: 0.1 })
    } else if (s === 'dirt') {
      this.hiss(to, { f: 900 * j, q: 0.8, d: 0.07, v: 0.16 })
      this.tone(to, { f: 100 * j, f2: 62, d: 0.07, v: 0.16 })
    } else if (s === 'wood') {
      this.tone(to, { f: 190 * j, f2: 120, d: 0.09, v: 0.28, type: 'triangle' })
      this.hiss(to, { f: 700 * j, q: 2, d: 0.04, v: 0.12 })
    } else if (s === 'stone') this.hiss(to, { f: 2100 * j, q: 2.4, d: 0.05, v: 0.22 })
    else if (s === 'snow') {
      // Snow gives way in two small creaks.
      this.hiss(to, { f: 1100 * j, f2: 620, q: 2.2, d: 0.07, v: 0.26, a: 0.008 })
      this.hiss(to, { f: 1700 * j, f2: 900, q: 2.6, d: 0.09, v: 0.2, a: 0.012, at: 0.055 })
    } else if (s === 'ice') {
      this.hiss(to, { f: 3800 * j, q: 3, d: 0.04, v: 0.16 })
      this.tone(to, { f: 760 * j, f2: 640, d: 0.05, v: 0.07 })
    }
    else {
      this.hiss(to, { f: 800 * j, f2: 1900, q: 1, d: 0.2, v: 0.22, a: 0.03 })
      this.tone(to, { f: 300 * j, f2: 700, d: 0.08, v: 0.04, at: 0.05 })
    }
  }
  chop(x: number, z: number) {
    const to = this.dest(x, z, 0.9, 30, 0.18)
    if (!to) return
    const j = 0.92 + Math.random() * 0.16
    this.tone(to, { f: 210 * j, f2: 95, d: 0.14, v: 0.6, type: 'triangle' })
    this.hiss(to, { f: 1300 * j, q: 1.4, d: 0.07, v: 0.55 })
    this.hiss(to, { f: 3600, q: 1, d: 0.03, v: 0.2 })
  }
  mine(x: number, z: number) {
    const to = this.dest(x, z, 0.8, 32, 0.25)
    if (!to) return
    const j = 0.94 + Math.random() * 0.14
    for (const [f, v] of [[1750, 0.12], [2930, 0.09], [4410, 0.05]]) this.tone(to, { f: f * j, d: 0.22, v })
    this.hiss(to, { f: 2600 * j, q: 0.9, d: 0.05, v: 0.5 })
    this.tone(to, { f: 170, f2: 80, d: 0.09, v: 0.4, type: 'triangle' })
  }
  rustle(x: number, z: number) {
    const to = this.dest(x, z, 0.7, 20)
    if (!to) return
    for (let i = 0; i < 3; i++) this.hiss(to, { f: 2400 + Math.random() * 1800, q: 0.8, d: 0.09, v: 0.16, at: i * 0.05, a: 0.015 })
  }
  timber(x: number, z: number) {
    const to = this.dest(x, z, 1, 40, 0.3)
    if (!to) return
    for (let i = 0; i < 7; i++) this.hiss(to, { f: 500 + Math.random() * 500, q: 9, d: 0.06, v: 0.5, at: i * 0.1 * (1 - i * 0.05) })
    this.hiss(to, { f: 1800, f2: 900, q: 0.4, d: 0.7, v: 0.2, at: 0.6, a: 0.35 })
    this.tone(to, { f: 85, f2: 34, d: 0.55, v: 1, at: 1.02 })
    this.hiss(to, { f: 420, q: 0.5, d: 0.35, v: 0.8, at: 1.02 })
  }
  crumble(x: number, z: number) {
    const to = this.dest(x, z, 0.9, 30, 0.2)
    if (!to) return
    this.tone(to, { f: 110, f2: 45, d: 0.3, v: 0.7 })
    for (let i = 0; i < 8; i++) this.hiss(to, { f: 700 + Math.random() * 1600, q: 1.4, d: 0.09, v: 0.35, at: i * 0.045 + Math.random() * 0.03 })
  }
  /** A plain blow being swung. `lands` is when it arrives. */
  swing(x: number, z: number, hand: string | undefined, lands: number) {
    const to = this.dest(x, z, 0.7, 20)
    if (!to) return
    if (hand === 'bow') {
      this.hiss(to, { f: 620, f2: 1250, q: 9, d: lands, v: 0.7, a: lands * 0.75 })
      this.twang(to, 0.9, lands)
    } else if (hand === 'staff') {
      this.whoosh(to, 0.9, 0.26, lands * 0.8)
      this.bells(to, [1319, 1760], 0.06, 0.24, lands * 0.6, 0.04)
    } else {
      const size = { hammer: 0.5, pick: 0.62, axe: 0.75, twin: 1.35, spear: 1.15, sword: 1, torch: 0.7 }[hand ?? ''] ?? 0.85
      this.whoosh(to, size, hand ? 0.46 : 0.26, lands * 0.84)
      if (hand === 'torch') this.hiss(to, { f: 240, f2: 700, q: 0.6, d: lands + 0.3, v: 0.4, a: lands * 0.8 })
    }
  }
  roll(x: number, z: number) {
    const to = this.dest(x, z, 0.6, 18)
    if (!to) return
    this.hiss(to, { f: 420, f2: 1200, q: 0.8, d: 0.3, v: 0.35, a: 0.1 })
    this.tone(to, { f: 80, f2: 50, d: 0.16, v: 0.4, at: 0.16 })
  }
  hit(x: number, z: number, me: boolean, heavy: boolean, kind: string) {
    if (this.often(me ? 'hitme' : 'hit', 0.035)) return
    const to = this.dest(x, z, me ? 1 : 0.9, 26, heavy ? 0.12 : 0)
    if (!to) return
    const j = 0.93 + Math.random() * 0.14
    // A knock, a wet slap, and for the heavy ones something that cracks.
    this.tone(to, { f: (me ? 128 : 172) * j, f2: 56, d: heavy ? 0.22 : 0.14, v: heavy ? 1 : 0.75, type: 'triangle' })
    this.hiss(to, { f: (me ? 720 : 1150) * j, q: 0.8, d: 0.09, v: 0.55 })
    if (kind === 'hit' || kind === 'big' || kind === 'bleed') this.hiss(to, { f: 3300 * j, f2: 1500, q: 1.6, d: heavy ? 0.12 : 0.07, v: heavy ? 0.42 : 0.26 })
    else this.burst(to, kind as Element, 0.4)
    if (heavy) {
      this.tone(to, { f: 78, f2: 34, d: 0.34, v: 0.9 })
      this.hiss(to, { f: 2300 * j, q: 1.1, d: 0.045, v: 0.7 })
    }
  }
  /** Something turned aside. */
  clang(x: number, z: number) {
    const to = this.dest(x, z, 0.85, 28, 0.3)
    if (!to) return
    this.bells(to, [1240, 1870, 2790, 3960, 5230], 0.24, 0.6)
    this.hiss(to, { f: 4200, q: 0.8, d: 0.05, v: 0.7 })
    this.tone(to, { f: 230, f2: 120, d: 0.1, v: 0.5, type: 'triangle' })
  }
  /** Somebody was stopped in the middle of what he was calling. */
  broken(x: number, z: number) {
    const to = this.dest(x, z, 0.7, 24, 0.2)
    if (!to) return
    this.bells(to, [1480, 1110, 740], 0.28, 0.26, 0, 0.06)
    this.hiss(to, { f: 2600, f2: 700, q: 1.4, d: 0.22, v: 0.4 })
  }
  state(k: string, x: number, z: number) {
    if (this.often('state' + k, 0.15)) return
    const to = this.dest(x, z, 0.6, 22, 0.2)
    if (!to) return
    if (k === 'ice') {
      this.burst(to, 'frost', 0.8)
      for (let i = 0; i < 5; i++) this.hiss(to, { f: 3000 + Math.random() * 3000, q: 6, d: 0.05, v: 0.35, at: i * 0.04 })
    } else if (k === 'stun') this.bells(to, [1046, 1175, 1046, 1175], 0.09, 0.2, 0.05, 0.1)
    else this.hiss(to, { f: 700, f2: 340, q: 3, d: 0.24, v: 1.4 })
  }
  /** Things that stay on the ground for a while. */
  zone(k: string, x: number, z: number, life: number, el?: Element) {
    const to = this.dest(x, z, 0.85, 34, 0.18)
    if (!to) return
    if (k === 'quake') {
      this.boom(to, 0.9, 74, 0.9)
      this.hiss(to, { f: 170, f2: 420, q: 0.6, d: life + 0.6, v: 0.9, a: 0.05, hold: life })
      this.rubble(to, 0.75, 20, life + 0.5)
    } else if (k === 'wave') this.hiss(to, { f: 700, f2: 180, q: 0.5, d: 0.6, v: 0.6, a: 0.03 })
    else if (k === 'rain') for (let t = 0.35; t < life + 0.35; t += 0.09) {
      this.hiss(to, { f: 3600, f2: 1500, q: 2, d: 0.08, v: 0.16, a: 0.05, at: t })
      if (Math.random() < 0.6) this.tone(to, { f: 210 + Math.random() * 80, f2: 110, d: 0.05, v: 0.3, type: 'triangle', at: t + 0.07 })
    } else if (k === 'fire') {
      this.burst(to, 'fire', 0.55, 0.1)
      this.hiss(to, { f: 480, q: 0.6, d: life + 0.6, v: 0.22, a: 0.3, hold: life })
      this.crackle(to, 0.24, life)
    } else if (k === 'tornado') {
      for (const [f, f2, v] of [[240, 420, 0.7], [760, 1150, 0.32]]) this.hiss(to, { f, f2, q: 0.9, d: life + 0.7, v, a: 0.35, hold: life })
      this.burst(to, 'fire', 0.7)
      this.crackle(to, 0.3, life)
    } else if (k === 'storm') this.hiss(to, { f: 130, q: 0.8, d: life + 0.8, v: 0.8, a: 0.2, hold: life })
    else if (k === 'drain') for (const f of [110, 164.8, 220.5]) this.tone(to, { f, d: life + 0.6, v: 0.13, a: 0.5, hold: life, vib: 3, vibRate: 4.2, type: 'triangle' })
    else if (k === 'beams') for (const [f, v] of [[98, 0.3], [147.5, 0.18], [587, 0.05], [592, 0.05]]) this.tone(to, { f, d: life + 0.4, v, a: 0.5, hold: life, type: f < 200 ? 'sawtooth' : 'sine', low: 900, vib: f * 0.01, vibRate: 7 })
    else if (k === 'haze') {
      for (const [f, v] of [[146.8, 0.12], [220.4, 0.09], [440, 0.05], [659, 0.03]]) this.tone(to, { f, d: life + 0.8, v, a: 0.7, hold: life, vib: f * 0.006, vibRate: 2.6 })
      this.hiss(to, { f: 700, q: 1.2, d: life + 0.6, v: 0.2, a: 0.7, hold: life })
    } else if (k === 'sun') {
      for (const [f, v] of [[165, 0.16], [330, 0.1], [495, 0.06], [990, 0.02]]) this.tone(to, { f, d: life + 0.5, v, a: 0.25, hold: life, vib: f * 0.01, vibRate: 6 })
      this.hiss(to, { f: 900, q: 0.5, d: life + 0.5, v: 0.24, a: 0.2, hold: life })
      this.crackle(to, 0.16, life)
    } else if (k === 'fall') {
      this.tone(to, { f: el === 'star' ? 1900 : 1300, f2: el === 'star' ? 240 : 420, d: life + 0.02, v: el === 'star' ? 0.2 : 0.06, a: life * 0.6, hold: life * 0.92 })
      this.hiss(to, { f: 2600, f2: 500, q: 1, d: life + 0.02, v: el === 'star' ? 0.4 : 0.12, a: life * 0.8, hold: life * 0.92 })
      if (el === 'sun') this.tone(to, { f: 330, f2: 1320, d: life, v: 0.05, a: life * 0.7 })
    }
  }
  /** Somebody begins an art. `sp` is the kind of beast, `at` how long until it starts. */
  art(id: string, x: number, z: number, el: Element | undefined, at: number, sp?: string) {
    if (sp) return this.cry(sp, 'wind', x, z)
    const to = this.dest(x, z, 0.7, 24, 0.2)
    if (!to) return
    if (['firePillar', 'iceField', 'lightning', 'meteor', 'soulWalk', 'haze', 'sunrise'].includes(id)) {
      const f = { fire: 180, frost: 420, storm: 300, soul: 130, star: 250, moon: 370, sun: 220 }[el ?? 'frost']
      this.tone(to, { f, f2: f * 2.6, d: 0.56, v: 0.24, a: 0.36, type: 'triangle', vib: f * 0.05, vibRate: 13, at })
      this.hiss(to, { f: 700, f2: 3600, q: 2.4, d: 0.56, v: 0.3, a: 0.4, at })
      if (el === 'storm') for (let i = 0; i < 6; i++) this.tone(to, { f: 1600 + Math.random() * 1400, f2: 240, d: 0.03, v: 0.12, type: 'sawtooth', at: at + i * 0.08 })
    } else if (id === 'arrowRain') this.hiss(to, { f: 560, f2: 1350, q: 9, d: 0.46, v: 1.1, a: 0.38, at })
    else if (id === 'fan') this.hiss(to, { f: 620, f2: 1250, q: 9, d: 0.25, v: 1, a: 0.2, at })
    else if (id === 'parry') this.bells(to, [2350, 3520], 0.13, 0.4, at, 0.03)
    else if (id === 'rift') this.hiss(to, { f: 160, f2: 420, q: 1, d: 0.6, v: 0.6, a: 0.45, at })
    else if (id === 'orb') this.bells(to, [988, 1480], 0.14, 0.24, at + 0.05, 0.05)
  }
  /** What the effects sound like. */
  fx(k: string, x: number, z: number, n: number, r: number, el: Element | undefined) {
    if (this.often('fx' + k, k === 'bolt' || k === 'burst' || k === 'crash' ? 0.045 : 0.03)) return
    const wet = ['slam', 'crash', 'bolt', 'burst', 'nova', 'roar', 'shout'].includes(k) ? 0.3 : ['bless', 'gate', 'gateOff', 'wakes'].includes(k) ? 0.8 : 0.08
    const to = this.dest(x, z, 0.9, k === 'gate' || k === 'gateOff' ? 60 : k === 'crash' || k === 'bolt' || k === 'slam' ? 44 : 28, wet)
    if (!to) return
    switch (k) {
      case 'slash': case 'cutline': this.whoosh(to, r > 3.2 || n === 2 ? 0.6 : 1.05, 0.5, 0.05); break
      case 'whirl': this.whoosh(to, n >= 10 ? 0.7 : 1.3, n === 9 ? 0.6 : 0.4, 0.09); break
      case 'thrust': this.whoosh(to, 1.4, 0.55, 0.03); break
      case 'dash': this.whoosh(to, n === 2 ? 0.5 : 0.8, 0.45, 0.1); break
      case 'blink': case 'vanish': {
        this.hiss(to, { f: 3200, f2: 500, q: 1, d: 0.36, v: 0.42, a: 0.02 })
        this.tone(to, { f: 740, f2: 220, d: 0.3, v: 0.12 })
        break
      }
      case 'leap': this.whoosh(to, n === 2 ? 0.45 : 0.7, 0.5, 0.2); break
      case 'hop': case 'land': this.tone(to, { f: 96, f2: 52, d: 0.14, v: 0.5 }); this.hiss(to, { f: 700, q: 0.6, d: 0.12, v: 0.3 }); break
      case 'slam': {
        const big = clamp(r / 3, 0.6, 1.4) * (1 + n * 0.08)
        this.boom(to, 0.95 * big, 82, 0.6)
        this.hiss(to, { f: 1500, q: 0.7, d: 0.06, v: 0.7 })
        this.rubble(to, 0.55, 12, 0.6, 0.05)
        break
      }
      case 'crash': {
        if (el === 'star') {
          this.boom(to, 1, 62, 1.3)
          this.thunder(to, 0.6)
          this.burst(to, 'star', 0.7)
          this.rubble(to, 0.7, 22, 1.1, 0.1)
        } else {
          this.boom(to, 0.8, 96, 0.4)
          this.rubble(to, 0.6, 9, 0.4, 0.02)
        }
        break
      }
      case 'nova': this.burst(to, el, 1.1); this.whoosh(to, 0.5, 0.5, 0.08); break
      case 'spikes': this.burst(to, 'frost', 1.2); this.boom(to, 0.5, 120, 0.3); this.rubble(to, 0.4, 8, 0.3); break
      case 'burst': this.burst(to, el, 0.95); break
      case 'bolt': this.thunder(to, 0.75); break
      case 'arc': this.burst(to, 'storm', 0.7); break
      case 'roar': this.roarOf(to, r > 5.5 ? 92 : 130, 1.1, 0.7); break
      case 'shout': this.boom(to, 0.5, 100, 0.4); this.roarOf(to, 150, 0.5, 0.35); break
      case 'mend': this.bells(to, [587, 880, 1175, 1760], 0.12, 0.9, 0, 0.09); break
      case 'brace': this.bells(to, [392, 587, 1240, 1870], 0.2, 0.7); this.hiss(to, { f: 3600, q: 1, d: 0.06, v: 0.4 }); break
      case 'gust': this.hiss(to, { f: 500, f2: 2400, q: 0.9, d: 0.45, v: 0.5, a: 0.12 }); break
      case 'loose': if (el) this.burst(to, el, 0.4); else this.twang(to, 1); break
      case 'loft': this.twang(to, 1); this.tone(to, { f: 700, f2: 2100, d: 0.5, v: 0.07, a: 0.1 }); break
      case 'kick': this.whoosh(to, 0.8, 0.5, 0.05); break
      case 'stick': this.tone(to, { f: 260, f2: 130, d: 0.06, v: 0.4, type: 'triangle' }); this.hiss(to, { f: 1800, q: 2, d: 0.04, v: 0.3 }); break
      case 'rise': this.rubble(to, 0.6, 14, 0.7); this.boom(to, 0.5, 90, 0.5); break
      case 'splash': this.gush(to, clamp(r / 1.6, 0.4, 1.3)); break
      case 'snare':
        this.gnarl(to, 0.9, 0.35)
        this.rubble(to, 0.5, 9, 0.4)
        break
      case 'roots':
        this.boom(to, 0.6, 78, 0.5)
        for (let i = 0; i < 6; i++) this.gnarl(to, 0.7, 0.16, i * 0.08)
        this.rubble(to, 0.6, 16, 0.6)
        break
      case 'wakes':
        this.gnarl(to, 1, 0.8)
        this.boom(to, 0.7, 70, 0.5, 0.12)
        this.rubble(to, 0.6, 14, 0.6, 0.1)
        this.notes([-13, -12, -13], 0.09, 0.4)
        break
      case 'settle': this.gnarl(to, 0.5, 0.9); this.rubble(to, 0.3, 9, 0.9); break
      case 'bless':
        this.bells(to, [587, 880, 1175, 1480, 1760, 2349], 0.12, 2.4, 0, 0.16)
        for (const [f, v] of [[147, 0.3], [220, 0.2], [294, 0.14]]) this.tone(to, { f, d: 4, v, a: 1.1, hold: 1.8, vib: f * 0.006, vibRate: 4 })
        break
      case 'gate':
        for (let i = 0; i < 7; i++) this.gnarl(to, 0.55, 0.7, i * 0.32)
        this.tone(to, { f: 55, f2: 73.4, d: 3.2, v: 0.5, a: 1.8 })
        this.bells(to, [466, 587, 880, 1175], 0.07, 2.2, 1.4, 0.22)
        break
      case 'gateOff':
        this.hiss(to, { f: 1900, f2: 260, q: 1.2, d: 1.6, v: 0.4, a: 0.3 })
        this.gnarl(to, 0.5, 0.9, 0.3)
        break
      case 'burrow':
        this.hiss(to, { f: 900, f2: 260, q: 0.5, d: 1.3, v: 0.9, a: 0.1, hold: 0.5 })
        this.boom(to, 0.6, 60, 0.9)
        break
      case 'rumble':
        this.tone(to, { f: 38, f2: 62, d: 1.15, v: 0.9, a: 0.6 })
        this.hiss(to, { f: 190, f2: 460, q: 0.8, d: 1.1, v: 0.9, a: 0.8 })
        this.rubble(to, 0.45, 16, 1)
        break
      case 'erupt':
        this.boom(to, 1.1, 70, 0.9)
        this.roarOf(to, 74, 1.1, 0.8)
        this.hiss(to, { f: 1800, f2: 420, q: 0.4, d: 1.2, v: 0.8 })
        this.rubble(to, 0.6, 22, 1.1, 0.1)
        break
      case 'lob':
        this.whoosh(to, n ? 0.5 : 0.8, 0.5, 0.1)
        if (!n) this.hiss(to, { f: 420, f2: 900, q: 0.8, d: 0.9, v: 0.2, a: 0.2 })
        break
      case 'snowball':
        this.boom(to, 0.8, 62, 0.4)
        for (let i = 0; i < 9; i++) {
          this.tone(to, { f: 60 + i * 2, f2: 40, d: 0.14, v: 0.6 * (1 - i * 0.07), at: i * 0.115 })
          this.hiss(to, { f: 900, f2: 500, q: 1.4, d: 0.1, v: 0.5 * (1 - i * 0.07), at: i * 0.115 })
        }
        break
      case 'breath':
        if (n === 0) this.roarOf(to, 62, 2, 0.6)
        this.hiss(to, { f: 2600 + (n % 3) * 500, f2: 1700, q: 0.7, d: 0.4, v: 0.5, a: 0.08 })
        if (n % 2 === 0) this.bells(to, [3520, 4186, 5274], 0.05, 0.4)
        break
    }
  }
  /** Old wood that twists. */
  private gnarl(to: AudioNode, v: number, d: number, at = 0) {
    const f = 120 + Math.random() * 110
    this.hiss(to, { f, f2: f * (1.4 + Math.random() * 0.8), q: 15, d, v: 2.1 * v, a: d * 0.35, at })
    this.hiss(to, { f: f * 2.7, f2: f * 4, q: 17, d: d * 0.8, v: v * 0.9, a: d * 0.3, at: at + 0.03 })
    for (let i = 0; i < 2 + d * 5; i++) this.hiss(to, { f: 700 + Math.random() * 1700, q: 5, d: 0.025, v: v * 0.5, at: at + Math.random() * d })
  }
  /** Through a door of mist: the air is drawn in, goes round, and lets go on the other side. */
  gate(x: number, z: number, own: boolean) {
    const to = own ? this.dest(undefined, undefined, 0.9, 26, 1) : this.dest(x, z, 0.7, 34, 0.8)
    if (!to) return
    this.hiss(to, { f: 240, f2: 2600, q: 1.4, d: 0.75, v: 0.7, a: 0.5 })
    this.hiss(to, { f: 2200, f2: 320, q: 0.9, d: 1.5, v: 0.5, a: 0.05, at: 0.55 })
    this.tone(to, { f: 73.4, f2: 49, d: 1.8, v: 0.6, a: 0.3, at: 0.2 })
    this.bells(to, [587, 784, 932, 1175, 1568, 1865], 0.09, 1.9, 0.5, 0.07)
    if (own) [2, 5, 8, 12, 17].forEach((n, i) => this.pluck(to, n, 0.24, 1 + i * 0.2))
  }
  /** The sun is gone, or it comes back. */
  gloom(on: boolean) {
    const to = this.dest(undefined, undefined, 0.8, 26, 1)
    if (!to) return
    if (on) {
      for (const [f, v] of [[294, 0.22], [349, 0.2], [440, 0.16], [587, 0.1]]) this.tone(to, { f, f2: f * 0.5, d: 5, v, a: 0.8, hold: 1.4, vib: f * 0.006, vibRate: 3.3 })
      this.hiss(to, { f: 1400, f2: 180, q: 0.8, d: 4.4, v: 0.5, a: 0.6 })
      this.boom(to, 0.9, 52, 2.2, 0.9)
    } else {
      for (const [f, v] of [[147, 0.24], [220, 0.2], [294, 0.16], [370, 0.12], [440, 0.1]]) this.tone(to, { f: f * 0.75, f2: f, d: 5, v, a: 2.2, hold: 3, vib: f * 0.005, vibRate: 4 })
      this.notes([0, 4, 7, 12, 16, 19, 24], 0.26, 0.3)
    }
  }
  /** The old stone wakes, or lies down again. */
  boss(on: boolean) {
    const to = this.dest(undefined, undefined, 0.6, 26, 0.7)
    if (!to) return
    const f = on ? 55 : 65.4
    for (const [k, v] of [[1, 0.8], [1.5, 0.45], [2.01, 0.3], [3, 0.12]]) this.tone(to, { f: f * k, f2: f * k * (on ? 1.06 : 0.75), d: 3.4, v, a: 0.5, hold: 1.4, vib: f * k * 0.012, vibRate: 4 })
    this.boom(to, 1, 60, 1.4, 0.1)
    this.rubble(to, 0.6, 26, 2.2, 0.2)
  }
  place(stone: boolean) {
    const to = this.dest(undefined, undefined, 0.8, 26, 0.15)
    if (!to) return
    const j = 0.9 + Math.random() * 0.2
    if (stone) this.mine(this.ear.x, this.ear.z)
    else for (const [at, f] of [[0, 230], [0.09, 285]]) {
      this.tone(to, { f: f * j, f2: f * 0.55, d: 0.1, v: 0.5, type: 'triangle', at })
      this.hiss(to, { f: 1500, q: 1.5, d: 0.035, v: 0.25, at })
    }
  }
  undo() {
    const to = this.dest(undefined, undefined, 0.7)
    if (!to) return
    this.hiss(to, { f: 900, f2: 400, q: 1, d: 0.16, v: 0.4 })
    this.tone(to, { f: 200, f2: 110, d: 0.12, v: 0.3, type: 'triangle' })
  }
  splash(x: number, z: number) {
    const to = this.dest(x, z, 0.8, 24)
    if (to) this.hiss(to, { f: 700, f2: 2200, q: 0.7, d: 0.4, v: 0.4, a: 0.04 })
  }

  // --------------------------------------------------------------------- at sea

  /** Much water thrown up at once. */
  private gush(to: AudioNode, big: number, at = 0) {
    this.tone(to, { f: 130, f2: 46, d: 0.3, v: 0.6 * big, at })
    this.hiss(to, { f: 420, f2: 1900, q: 0.5, d: 0.5 + big * 0.35, v: 0.62 * big, a: 0.05, at })
    this.hiss(to, { f: 2900, f2: 1300, q: 0.7, d: 0.6 + big * 0.5, v: 0.2 * big, a: 0.2, at: at + 0.06 })
    for (let i = 0; i < 4 * big; i++) this.drop(to, 0.12, at + 0.35 + Math.random() * 0.7)
  }
  plunge(x: number, z: number, big = 1) {
    const to = this.dest(x, z, 0.9, 40, 0.15)
    if (to) this.gush(to, big)
  }
  /** Wood under strain. */
  creak(x: number, z: number, v = 1) {
    const to = this.dest(x, z, 0.34 * v, 24, 0.12)
    if (!to) return
    const f = 150 + Math.random() * 130
    const d = 0.4 + Math.random() * 0.5
    this.hiss(to, { f, f2: f * (1.2 + Math.random() * 0.5), q: 17, d, v: 1.7, a: d * 0.5 })
    this.hiss(to, { f: f * 2.6, f2: f * 3.4, q: 19, d: d * 0.8, v: 0.8, a: d * 0.4, at: 0.08 })
  }
  /** Something hard against the hull. */
  knock(x: number, z: number, hard: number) {
    const to = this.dest(x, z, 1, 50, 0.25)
    if (!to) return
    this.boom(to, 0.45 + hard * 0.5, 84, 0.45)
    this.tone(to, { f: 190, f2: 88, d: 0.2, v: 0.6, type: 'triangle' })
    for (let i = 0; i < 3 + hard * 5; i++) this.hiss(to, { f: 420 + Math.random() * 700, q: 8, d: 0.06, v: 0.7 * hard, at: 0.03 + i * 0.05 * Math.random() })
  }
  /** Planks give way, water rushes in. */
  sunk(x: number, z: number) {
    const to = this.dest(x, z, 1, 70, 0.4)
    if (!to) return
    this.boom(to, 0.9, 66, 0.9)
    for (let i = 0; i < 16; i++) this.hiss(to, { f: 340 + Math.random() * 800, q: 10, d: 0.08, v: 0.8, at: i * 0.09 + Math.random() * 0.06 })
    this.hiss(to, { f: 900, f2: 240, type: 'lowpass', q: 0.4, d: 3.4, v: 0.7, a: 0.6 })
    for (let i = 0; i < 12; i++) this.drop(to, 0.22, 0.9 + Math.random() * 2.2)
  }
  /** One pull of the arms. */
  stroke(x: number, z: number) {
    const to = this.dest(x, z, 0.5, 20)
    if (!to) return
    const j = 0.9 + Math.random() * 0.2
    this.hiss(to, { f: 520 * j, f2: 1500, q: 0.7, d: 0.36, v: 0.34, a: 0.09 })
    this.drop(to, 0.1, 0.2)
  }
  /** The great one breathes out, and says something nobody has understood yet. */
  spout(x: number, z: number) {
    const to = this.dest(x, z, 1, 130, 0.9)
    if (!to) return
    this.hiss(to, { f: 520, f2: 1500, q: 0.5, d: 2.6, v: 0.8, a: 0.12, hold: 0.7 })
    this.hiss(to, { f: 2400, f2: 1100, q: 0.4, d: 3.4, v: 0.25, a: 0.5 })
    for (const [k, v] of [[1, 0.4], [2.01, 0.2], [3.02, 0.08]]) {
      this.tone(to, { f: 110 * k, f2: 196 * k, d: 2.6, v, a: 0.7, vib: 2.4 * k, vibRate: 4.4, at: 2 })
      this.tone(to, { f: 208 * k, f2: 82 * k, d: 3.6, v, a: 0.5, vib: 2 * k, vibRate: 3.6, at: 4.2 })
    }
  }
  /** Two dice in a wooden cup. */
  dice(won: boolean) {
    const to = this.dest(undefined, undefined, 0.7, 26, 0.08)
    if (!to) return
    for (let i = 0; i < 11; i++) this.tone(to, { f: 1500 + Math.random() * 900, f2: 1100, d: 0.03, v: 0.16, type: 'triangle', at: i * 0.05 + Math.random() * 0.02 })
    for (const at of [0.66, 0.74, 0.86, 0.93]) this.tone(to, { f: 620 + Math.random() * 200, f2: 330, d: 0.05, v: 0.4, type: 'triangle', at })
    ;(won ? [12, 17, 21] : [5, 1]).forEach((n, i) => this.pluck(to, n, 0.3, 1.05 + i * 0.1))
  }
  /** Lid and hinges of something that has lain long in the ground. */
  hoard() {
    this.open()
    this.notes([5, 9, 12, 17, 21, 24, 29], 0.12, 0.36)
    const to = this.dest(undefined, undefined, 0.6, 26, 0.4)
    if (to) this.bells(to, [1568, 2093, 2637, 3136], 0.1, 1.2, 0.5, 0.09)
  }
  /** Far thunder after a flash. */
  rolling(far: number) {
    const to = this.dest(undefined, undefined, lerp(1, 0.4, far), 26, 0.7)
    if (!to) return
    const at = 0.2 + far * 2.4
    if (far < 0.35) this.hiss(to, { f: 1500, type: 'highpass', q: 0.4, d: 0.12, v: 0.5, at })
    this.hiss(to, { f: lerp(900, 260, far), f2: 80, type: 'lowpass', q: 0.4, d: 2.8 + far, v: 1, a: 0.06, at })
    for (let i = 0; i < 4; i++) this.tone(to, { f: 58 + Math.random() * 24, f2: 32, d: 0.9, v: 0.5, a: 0.05, at: at + i * 0.4 * Math.random() })
  }
  eat() {
    const to = this.dest(undefined, undefined, 0.7)
    if (!to) return
    for (let i = 0; i < 3; i++) this.hiss(to, { f: 1500 + i * 200, q: 2, d: 0.05, v: 0.35, at: i * 0.14 })
  }
  pop() {
    if (this.often('pop', 0.06)) return
    const to = this.dest(undefined, undefined, 0.45)
    if (to) this.tone(to, { f: 420 + Math.random() * 60, f2: 760, d: 0.08, v: 0.3 })
  }
  tick() {
    const to = this.dest(undefined, undefined, 0.35)
    if (to) this.tone(to, { f: 900, f2: 620, d: 0.05, v: 0.25, type: 'triangle' })
  }
  no() {
    if (this.often('no', 0.25)) return
    const to = this.dest(undefined, undefined, 0.5)
    if (!to) return
    this.tone(to, { f: 190, f2: 150, d: 0.12, v: 0.4, type: 'triangle' })
    this.tone(to, { f: 150, f2: 120, d: 0.14, v: 0.4, type: 'triangle', at: 0.1 })
  }
  made(q: number) {
    this.notes(q >= 3 ? [5, 9, 12, 17, 21, 24] : q === 2 ? [7, 12, 17, 21] : [9, 14, 17], q >= 3 ? 0.1 : 0.085, 0.36)
  }
  rankUp() {
    this.notes([0, 7, 12, 17, 21, 24], 0.11, 0.36)
  }
  skill() {
    if (this.often('skill', 0.5)) return
    const to = this.dest(undefined, undefined, 0.5)
    if (to) this.pluck(to, 19, 0.2, 0)
  }
  read() {
    const to = this.dest(undefined, undefined, 0.8)
    if (!to) return
    this.hiss(to, { f: 3200, f2: 1800, q: 0.6, d: 0.22, v: 0.18, a: 0.05 })
    this.notes([12, 9, 5], 0.2, 0.2)
  }
  open() {
    const to = this.dest(undefined, undefined, 0.6)
    if (!to) return
    this.hiss(to, { f: 620, f2: 900, q: 12, d: 0.22, v: 0.5, a: 0.04 })
    this.tone(to, { f: 140, f2: 100, d: 0.1, v: 0.3, type: 'triangle', at: 0.16 })
  }
  dawn() {
    this.notes([0, 5, 7, 12, 14, 19], 0.24, 0.26)
  }
  death() {
    this.notes([12, 8, 5, 0, -5], 0.34, 0.34)
  }
  wake() {
    this.notes([-5, 0, 7, 12], 0.4, 0.24)
  }
  arrive() {
    this.notes([0, 7, 14, 19], 0.3, 0.2)
  }

  // -------------------------------------------------------------------- people

  /** One murmured syllable. */
  voice(id: string, code: number) {
    if (this.often('voice', 0.062)) return
    const to = this.dest(undefined, undefined, 0.5, 26, 0.05)
    if (!to) return
    const c = this.ctx!
    const t = c.currentTime
    const f = (VOICES[id] ?? 140) * (0.93 + ((code * 7) % 11) / 72)
    const s = c.createOscillator()
    s.type = 'sawtooth'
    s.frequency.setValueAtTime(f * 1.05, t)
    s.frequency.linearRampToValueAtTime(f * 0.95, t + 0.08)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.2, t + 0.014)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085)
    VOWELS[code % 5].forEach((v, i) => {
      const b = c.createBiquadFilter()
      b.type = 'bandpass'
      b.frequency.value = v * (f > 150 ? 1.14 : 1)
      b.Q.value = 5
      const k = c.createGain()
      k.gain.value = i ? 0.55 : 1.1
      s.connect(b).connect(k).connect(g)
    })
    g.connect(to)
    s.start(t)
    s.stop(t + 0.1)
  }
  /** Shells changing hands. */
  coins() {
    const to = this.dest(undefined, undefined, 0.55, 26, 0.08)
    if (!to) return
    for (let i = 0; i < 5; i++) {
      const at = i * 0.055 + Math.random() * 0.03
      this.tone(to, { f: 2100 + Math.random() * 1900, d: 0.09, v: 0.16, type: 'triangle', at })
      this.hiss(to, { f: 5200, q: 2, d: 0.02, v: 0.16, at })
    }
  }
  /** A lock: shut, opened, rattled at, slipped, given way, and a wire that breaks in it. */
  lock(k: 'on' | 'off' | 'shut' | 'slip' | 'snap' | 'open', x?: number, z?: number) {
    const to = this.dest(x, z, 0.6)
    if (!to) return
    const click = (at: number, f: number, v = 0.3) => {
      this.tone(to, { f, f2: f * 0.8, d: 0.035, v, type: 'square', at })
      this.hiss(to, { f: f * 2.2, q: 3, d: 0.03, v: v * 0.8, at })
    }
    if (k === 'on' || k === 'off') {
      click(0, k === 'on' ? 900 : 1500, 0.2)
      click(0.1, k === 'on' ? 1500 : 1000, 0.3)
      this.tone(to, { f: 230, f2: 170, d: 0.09, v: 0.25, type: 'triangle', at: 0.1 })
    } else if (k === 'shut') for (let i = 0; i < 4; i++) click(i * 0.07 + Math.random() * 0.02, 520 + (i % 2) * 160, 0.2)
    else if (k === 'slip') {
      this.hiss(to, { f: 2600, f2: 1500, q: 4, d: 0.12, v: 0.16 })
      click(0.11, 760, 0.16)
    } else if (k === 'snap') {
      this.tone(to, { f: 3400, f2: 2500, d: 0.16, v: 0.16, type: 'triangle' })
      click(0, 2200, 0.3)
    } else {
      click(0, 1200, 0.22)
      click(0.09, 1700, 0.26)
      click(0.19, 2300, 0.3)
      this.tone(to, { f: 660, f2: 880, d: 0.16, v: 0.12, type: 'triangle', at: 0.2 })
    }
  }
  /** Something slipped out without a word. */
  pilfer() {
    const to = this.dest(undefined, undefined, 0.5)
    if (!to) return
    this.hiss(to, { f: 1700, f2: 900, q: 0.6, d: 0.2, v: 0.2, a: 0.07 })
    this.tone(to, { f: 2500, d: 0.05, v: 0.05, type: 'triangle', at: 0.13 })
  }
  /** Low strings when one has been seen. */
  caughtOut() {
    this.notes([-10, -9, -10], 0.13, 0.42)
    const to = this.dest(undefined, undefined, 0.7, 26, 0.3)
    if (to) this.boom(to, 0.5, 70, 0.6)
  }
  /** Somebody thinks better or worse of one. */
  feel(up: boolean) {
    if (this.often('feel', 0.4)) return
    const to = this.dest(undefined, undefined, 0.5)
    if (to) (up ? [14, 19] : [7, 3]).forEach((n, i) => this.pluck(to, n, 0.2, i * 0.09))
  }
  promise() {
    this.notes([7, 12, 14], 0.12, 0.28)
  }
  duel(on: boolean) {
    const to = this.dest(undefined, undefined, 0.8, 26, 0.25)
    if (!to) return
    if (on) for (const at of [0, 0.22, 0.44, 0.55]) this.boom(to, at > 0.5 ? 0.9 : 0.6, 96, 0.3, at)
    else this.notes([5, 9, 12, 17], 0.1, 0.32)
  }
  /** The village's bell, struck by someone in a hurry. */
  bell(x: number, z: number) {
    const to = this.dest(x, z, 0.9, 120, 0.5)
    if (!to) return
    for (let i = 0; i < 7; i++) for (const [k, v, d] of [[0.5, 0.2, 1.6], [1, 0.34, 1.3], [1.19, 0.2, 0.9], [1.5, 0.14, 0.7], [2, 0.18, 0.6], [2.74, 0.1, 0.35], [3.76, 0.06, 0.2]]) this.tone(to, { f: 523 * k * (1 + (Math.random() - 0.5) * 0.004), d, v: v * (i % 2 ? 0.8 : 1), at: i * 0.42 })
  }
  /** Far off, others are getting ready. */
  horn() {
    const to = this.dest(undefined, undefined, 0.32, 26, 1)
    if (!to) return
    for (const [f, at, d] of [[98, 0, 1.3], [146.8, 1.15, 2]]) for (const [k, v] of [[1, 0.5], [2, 0.3], [3, 0.16]]) this.tone(to, { f: f * k, d, v, a: 0.16, hold: d * 0.6, type: 'sawtooth', low: 620, vib: f * k * 0.008, vibRate: 5, at })
  }
  clap(x: number, z: number) {
    const to = this.dest(x, z, 0.4, 18, 0.1)
    if (to) this.hiss(to, { f: 1500 + Math.random() * 500, q: 1.4, d: 0.05, v: 0.5 })
  }

  // -------------------------------------------------------------- field and water

  /** The line goes out and the float comes down. */
  line(x: number, z: number, far: number) {
    const to = this.dest(x, z, 0.7, 26)
    if (!to) return
    this.whoosh(to, 1.6, 0.16, 0.1)
    this.drop(to, 0.35, 0.3 + far * 0.028)
  }
  private drop(to: AudioNode, v: number, at = 0) {
    this.tone(to, { f: 520, f2: 1250, d: 0.07, v, at })
    this.hiss(to, { f: 1400, f2: 2600, q: 1.2, d: 0.13, v: v * 0.4, at: at + 0.01 })
  }
  bite(x: number, z: number) {
    const to = this.dest(x, z, 1, 26)
    if (!to) return
    this.drop(to, 0.5)
    this.drop(to, 0.6, 0.11)
    this.tone(to, { f: 170, f2: 90, d: 0.2, v: 0.5, at: 0.1 })
    this.pluck(to, 24, 0.22, 0.04)
  }
  slip(x: number, z: number) {
    const to = this.dest(x, z, 0.6, 24)
    if (to) this.drop(to, 0.3)
  }
  landed(x: number, z: number, rare: boolean) {
    this.splash(x, z)
    this.notes(rare ? [12, 17, 21, 24, 29] : [12, 17], 0.09, 0.3)
  }
  /** Hands and tools at their everyday work. */
  toil(what: string, x: number, z: number) {
    const to = this.dest(x, z, 0.75, 22, what === 'forge' ? 0.2 : 0.05)
    if (!to) return
    const j = 0.92 + Math.random() * 0.16
    if (what === 'forge') {
      this.bells(to, [1560 * j, 2340 * j, 3710 * j], 0.2, 0.34)
      this.tone(to, { f: 300 * j, f2: 190, d: 0.07, v: 0.3, type: 'triangle' })
    } else if (what === 'hoe') {
      this.hiss(to, { f: 700 * j, f2: 300, q: 0.7, d: 0.14, v: 0.5 })
      this.tone(to, { f: 130, f2: 70, d: 0.1, v: 0.35 })
    } else if (what === 'stir') this.hiss(to, { f: 480 * j, f2: 900, q: 2.2, d: 0.3, v: 0.22, a: 0.1 })
    else if (what === 'stoke') this.hiss(to, { f: 300, f2: 900, q: 0.6, d: 0.5, v: 0.4, a: 0.2 })
    else if (what === 'paint') this.hiss(to, { f: 2100 * j, f2: 1150, q: 0.9, d: 0.26, v: 0.17, a: 0.07 })
    else if (what === 'knead') this.tone(to, { f: 120 * j, f2: 74, d: 0.12, v: 0.4 })
    else if (what === 'sow') for (let i = 0; i < 5; i++) this.hiss(to, { f: 3400, q: 3, d: 0.02, v: 0.14, at: i * 0.03 + Math.random() * 0.02 })
    else this.hiss(to, { f: 2400 * j, f2: 1300, q: 0.7, d: 0.12, v: 0.2, a: 0.02 })
  }

  // ----------------------------------------------------------------- creatures

  private bird() {
    const a = Math.random() * 6.283
    const to = this.dest(this.ear.x + Math.cos(a) * 9, this.ear.z + Math.sin(a) * 9, 0.32, 24, 0.6)
    if (!to) return
    const f = 2300 + Math.random() * 1900
    const n = 2 + Math.floor(Math.random() * 4)
    const kind = Math.random()
    for (let i = 0; i < n; i++) {
      if (kind < 0.5) this.tone(to, { f: f * (1 + i * 0.05), f2: f * 1.32, d: 0.09, v: 0.2, at: i * 0.13 })
      else this.tone(to, { f: f * 1.2, f2: f * (0.8 + (i % 2) * 0.3), d: 0.14, v: 0.18, at: i * 0.19, vib: 90, vibRate: 28 })
    }
  }
  private gull() {
    const to = this.dest(this.ear.x + 8, this.ear.z + 10, 0.22, 30, 0.6)
    if (!to) return
    for (let i = 0; i < 3; i++) this.tone(to, { f: 1250, f2: 820, d: 0.28, v: 0.2, at: i * 0.34, type: 'sawtooth', low: 2400, a: 0.05 })
  }
  /** A bird of prey, high above the canyon. */
  private kite() {
    const to = this.dest(this.ear.x - 7, this.ear.z - 9, 0.26, 30, 0.9)
    if (to) this.tone(to, { f: 2500, f2: 1650, d: 0.95, v: 0.16, a: 0.06, vib: 60, vibRate: 11, type: 'triangle' })
  }
  cry(sp: string, mood: string, x: number, z: number) {
    if (this.often(sp + mood, 0.12)) return
    const far = (sp === 'wolf' || sp === 'frostwolf') && mood === 'call' ? 90 : ['keeper', 'worm', 'giant', 'mammoth', 'hart'].includes(sp) ? 60 : 30
    const to = this.dest(x, z, 0.8, far, sp === 'keeper' || sp === 'hart' || mood === 'call' ? 0.7 : 0.2)
    if (!to) return
    if (sp === 'keeper') {
      // Long and low, felt more than heard.
      for (const [f, v] of [[62, 0.7], [93, 0.4], [124.5, 0.26], [187, 0.1]]) this.tone(to, { f, f2: f * 0.86, d: 3.1, v, a: 0.7, vib: f * 0.012, vibRate: 3.4 })
      this.hiss(to, { f: 220, q: 1.4, d: 2.4, v: 0.16, a: 0.8 })
    } else if (sp === 'wolf' && mood === 'call') {
      for (const k of [1, 1.504]) this.tone(to, { f: 330 * k, f2: 392 * k, d: 0.8, v: 0.28 / k, a: 0.3, low: 1400, type: 'triangle' })
      this.tone(to, { f: 392, f2: 285, d: 1.9, v: 0.3, a: 0.2, at: 0.7, vib: 7, vibRate: 5, low: 1200, type: 'triangle' })
    } else if (sp === 'wolf') {
      const hurt = mood === 'hurt'
      if (mood === 'attack') this.roarOf(to, 190, 0.28, 0.5)
      else this.tone(to, { f: hurt ? 620 : 120, f2: hurt ? 330 : 82, d: hurt ? 0.2 : 0.5, v: 0.5, type: 'sawtooth', low: hurt ? 1700 : 700, vib: hurt ? 0 : 16, vibRate: 34 })
    } else if (sp === 'boar') {
      this.tone(to, { f: mood === 'hurt' ? 300 : 130, f2: mood === 'hurt' ? 170 : 78, d: 0.34, v: 0.55, type: 'sawtooth', low: 900, vib: 28, vibRate: 42 })
      this.hiss(to, { f: 500, q: 2, d: 0.2, v: 0.3 })
    } else if (sp === 'moose') {
      // A deep, nasal groan.
      const f = mood === 'hurt' ? 210 : 138
      this.tone(to, { f, f2: f * 0.74, d: 0.75, v: 0.5, type: 'sawtooth', low: 620, a: 0.1, vib: 9, vibRate: 17 })
      this.tone(to, { f: f * 1.5, f2: f, d: 0.6, v: 0.2, type: 'triangle', a: 0.12 })
    } else if (sp === 'bear') {
      if (mood === 'hurt') this.roarOf(to, 128, 0.42, 0.6)
      else if (mood === 'attack') this.roarOf(to, 86, 1.15, 0.95)
      else this.roarOf(to, 66, 0.75, 0.4)
    } else if (sp === 'golem') {
      if (mood === 'hurt') this.rubble(to, 0.7, 6, 0.2)
      else {
        this.hiss(to, { f: 150, f2: 330, q: 1.6, d: 0.9, v: 1, a: 0.45 })
        this.rubble(to, 0.5, 9, 0.8)
        this.tone(to, { f: 46, f2: 66, d: 0.95, v: 0.6, a: 0.4 })
      }
    } else if (sp === 'sprite') {
      this.bells(to, mood === 'hurt' ? [880, 660] : [523, 784, 659], 0.16, 0.16, 0, 0.06)
      this.rubble(to, 0.35, 4, 0.15)
    } else if (sp === 'frostwolf') {
      // Higher than the grey ones, with something in it that rings.
      if (mood === 'call') {
        for (const k of [1, 1.335]) this.tone(to, { f: 440 * k, f2: 587 * k, d: 0.9, v: 0.24 / k, a: 0.35, low: 2000, type: 'triangle' })
        this.tone(to, { f: 587, f2: 392, d: 2.2, v: 0.28, a: 0.2, at: 0.8, vib: 8, vibRate: 5, low: 1700, type: 'triangle' })
      } else if (mood === 'attack') {
        this.roarOf(to, 230, 0.26, 0.45)
        this.bells(to, [2637, 3520], 0.05, 0.3)
      } else this.tone(to, { f: mood === 'hurt' ? 760 : 150, f2: mood === 'hurt' ? 410 : 100, d: mood === 'hurt' ? 0.2 : 0.5, v: 0.45, type: 'sawtooth', low: mood === 'hurt' ? 2100 : 800, vib: mood === 'hurt' ? 0 : 18, vibRate: 36 })
    } else if (sp === 'runner') {
      // A great bird: two hollow hoots, or a scream.
      if (mood === 'hurt' || mood === 'attack') this.tone(to, { f: mood === 'hurt' ? 1150 : 860, f2: 480, d: 0.3, v: 0.4, type: 'sawtooth', low: 2600, a: 0.02, vib: 70, vibRate: 31 })
      else for (const at of [0, 0.24]) this.tone(to, { f: 300, f2: 226, d: 0.2, v: 0.4, type: 'triangle', a: 0.03, at, vib: 12, vibRate: 22 })
    } else if (sp === 'scorpion') {
      const n = mood === 'hurt' ? 4 : 11
      for (let i = 0; i < n; i++) this.hiss(to, { f: 3000 + Math.random() * 1300, q: 7, d: 0.028, v: 0.8, at: i * (mood === 'attack' || mood === 'wind' ? 0.026 : 0.05) })
      if (mood === 'hurt' || mood === 'attack') this.tone(to, { f: 1500, f2: 900, d: 0.16, v: 0.16, type: 'sawtooth', low: 3000, vib: 200, vibRate: 60 })
    } else if (sp === 'worm') {
      this.roarOf(to, mood === 'hurt' ? 72 : 48, mood === 'hurt' ? 0.5 : 1.5, mood === 'hurt' ? 0.6 : 1)
      if (mood !== 'hurt') this.hiss(to, { f: 700, f2: 260, q: 0.5, d: 1.4, v: 0.5, a: 0.3 })
    } else if (sp === 'mammoth') {
      // It trumpets. Between times it only grumbles.
      if (mood === 'attack' || mood === 'call' || mood === 'hurt') {
        const d = mood === 'hurt' ? 0.5 : 1.25
        for (const [k, v] of [[1, 0.5], [2, 0.34], [3, 0.2]]) this.tone(to, { f: 250 * k, f2: 340 * k, d, v: v * 0.7, type: 'sawtooth', a: 0.09, hold: d * 0.5, low: 2300, vib: 16 * k, vibRate: 24 })
        this.hiss(to, { f: 1500, q: 1.4, d, v: 0.22, a: 0.1, hold: d * 0.4 })
      } else this.roarOf(to, 58, 0.9, 0.45)
    } else if (sp === 'seal') {
      for (const at of mood === 'hurt' ? [0] : [0, 0.26]) this.tone(to, { f: 330, f2: 215, d: 0.17, v: 0.5, type: 'sawtooth', low: 1100, a: 0.02, at, vib: 20, vibRate: 40 })
    } else if (sp === 'giant') {
      if (mood === 'hurt') this.roarOf(to, 78, 0.5, 0.7)
      else {
        this.roarOf(to, 50, mood === 'call' ? 2.4 : 1.4, 1)
        this.bells(to, [1975, 2637, 3136], 0.05, 0.9, 0.2, 0.08)
      }
    } else if (sp === 'hart') {
      // A stag's call, but with a bell in its throat.
      const f = mood === 'hurt' ? 233 : 147
      const d = mood === 'hurt' ? 0.6 : mood === 'call' ? 3 : 1.5
      for (const [k, v] of [[1, 0.4], [1.5, 0.22], [2, 0.18], [3, 0.08]]) this.tone(to, { f: f * k, f2: f * k * (mood === 'call' ? 1.2 : 0.8), d, v, type: k < 2 ? 'sawtooth' : 'triangle', a: d * 0.2, hold: d * 0.5, low: 1100, vib: f * k * 0.012, vibRate: 6 })
      this.bells(to, [587, 880, 1175, 1760], mood === 'hurt' ? 0.05 : 0.09, d * 0.9, d * 0.15, 0.09)
    } else if (sp === 'lurker') {
      if (mood === 'call') this.gnarl(to, 0.45, 0.5)
      else if (mood === 'hurt') {
        this.gnarl(to, 0.6, 0.16)
        this.tone(to, { f: 210, f2: 120, d: 0.13, v: 0.6, type: 'triangle' })
      } else {
        this.gnarl(to, 1, 0.7)
        this.roarOf(to, 74, 0.8, 0.4)
      }
    } else if (sp === 'fox') {
      // Two dry yips, or a short shriek.
      if (mood === 'hurt' || mood === 'alarm') this.tone(to, { f: 1180, f2: 620, d: 0.3, v: 0.34, type: 'sawtooth', low: 3000, a: 0.03, vib: 60, vibRate: 27 })
      else for (const at of [0, 0.19]) this.tone(to, { f: 640, f2: 980, d: 0.1, v: 0.36, type: 'sawtooth', low: 2400, a: 0.015, at })
    } else if (sp === 'hare') this.bells(to, mood === 'hurt' ? [1760, 1320] : [1976, 2637], 0.1, 0.3, 0, 0.05)
    else if (sp === 'shark') this.gush(to, mood === 'hurt' ? 0.8 : 0.5)
    else if (sp === 'deer') this.tone(to, { f: 720, f2: 420, d: 0.22, v: 0.32, type: 'triangle', vib: 25, vibRate: 30 })
    else this.tone(to, { f: 1900, f2: 2600, d: 0.12, v: 0.2 })
  }
  stomp(x: number, z: number) {
    const to = this.dest(x, z, 0.9, 30)
    if (!to) return
    this.tone(to, { f: 58, f2: 30, d: 0.3, v: 0.9 })
    this.hiss(to, { f: 260, q: 0.6, d: 0.16, v: 0.3 })
  }
}
