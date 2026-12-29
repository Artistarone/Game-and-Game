// All sound is made here from noise and simple waves. No recordings.

import { clamp, lerp, smoothstep } from '../sim/rng.ts'

type Surface = 'sand' | 'grass' | 'wood' | 'stone' | 'water' | 'dirt'
/** Five notes, in the low, middle and high reach of the strings. */
const SCALE = [0, 2, 5, 7, 9]
const hz = (n: number) => 146.83 * 2 ** (n / 12)

export class Sound {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private fx!: GainNode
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
  private nextBird = 2
  private nextTune = 6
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
    this.fx = bus(0.9)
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
  ambience(dt: number, at: { x: number; z: number; yaw: number; sea: number; high: number; fall: number; fire: number; dark: number; indoors: boolean }) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    this.ear = at
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, c.currentTime, 0.6)
    const room = at.indoors ? 0.4 : 1
    set(this.sea, smoothstep(34, 2, at.sea) * 0.58 * room)
    set(this.wind, (0.035 + at.high * 0.06) * room)
    set(this.fall, smoothstep(26, 4, at.fall) * 0.3 * room)
    set(this.fire, smoothstep(9, 1.5, at.fire) * 0.55)
    set(this.crickets, smoothstep(0.4, 1, at.dark) * (0.35 + 0.65 * smoothstep(4, 20, at.sea)) * room)
    this.nextBird -= dt
    if (this.nextBird < 0) {
      this.nextBird = 1.6 + Math.random() * 5
      if (at.dark < 0.4 && at.sea > 9) this.bird()
      else if (at.dark < 0.4 && at.sea < 6 && Math.random() < 0.4) this.gull()
    }
    this.nextTune -= dt
    if (this.nextTune < 0) {
      this.nextTune = 22 + Math.random() * 26
      this.phrase(at.dark)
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
    g.connect(s).connect(this.fx)
    if (wet) {
      const w = c.createGain()
      w.gain.value = wet
      s.connect(w).connect(this.room)
    }
    return g
  }
  /** A burst of filtered noise. */
  private hiss(to: AudioNode, o: { f: number; f2?: number; q?: number; type?: BiquadFilterType; a?: number; d: number; v: number; at?: number }) {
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
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.d)
    s.connect(f).connect(g).connect(to)
    s.start(t, Math.random() * 1.5)
    s.stop(t + o.d + 0.05)
  }
  private tone(to: AudioNode, o: { f: number; f2?: number; type?: OscillatorType; a?: number; d: number; v: number; at?: number; vib?: number; vibRate?: number; low?: number }) {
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
  private phrase(dark: number) {
    let i = 3 + Math.floor(Math.random() * 5)
    let at = 0
    const n = 5 + Math.floor(Math.random() * 6)
    const slow = lerp(0.42, 0.62, dark)
    for (let k = 0; k < n; k++) {
      const oct = Math.floor(i / 5)
      const note = SCALE[((i % 5) + 5) % 5] + oct * 12 - (dark > 0.5 ? 5 : 0)
      const end = k === n - 1
      this.pluck(this.tune, note, 0.2 + Math.random() * 0.09, at, Math.random() < 0.3 ? 2 : 0, end || Math.random() < 0.35 ? 0.012 : 0)
      if (Math.random() < 0.3 || end) this.pluck(this.tune, note - 12, 0.14, at + 0.02)
      at += slow * [1, 1, 0.5, 1.5, 2][Math.floor(Math.random() * 5)]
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
  swing(x: number, z: number) {
    const to = this.dest(x, z, 0.6, 18)
    if (to) this.hiss(to, { f: 500, f2: 1700, q: 1.6, d: 0.2, v: 0.32, a: 0.08 })
  }
  roll(x: number, z: number) {
    const to = this.dest(x, z, 0.6, 18)
    if (!to) return
    this.hiss(to, { f: 420, f2: 1200, q: 0.8, d: 0.3, v: 0.35, a: 0.1 })
    this.tone(to, { f: 80, f2: 50, d: 0.16, v: 0.4, at: 0.16 })
  }
  hit(x: number, z: number, me: boolean) {
    const to = this.dest(x, z, 0.9, 26)
    if (!to) return
    this.tone(to, { f: me ? 130 : 180, f2: 60, d: 0.14, v: 0.8, type: 'triangle' })
    this.hiss(to, { f: me ? 700 : 1100, q: 0.8, d: 0.09, v: 0.55 })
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
  cry(sp: string, mood: string, x: number, z: number) {
    if (this.often(sp + mood, 0.12)) return
    const far = sp === 'wolf' && mood === 'call' ? 90 : sp === 'keeper' ? 60 : 30
    const to = this.dest(x, z, 0.8, far, sp === 'keeper' || mood === 'call' ? 0.7 : 0.2)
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
      this.tone(to, { f: hurt ? 620 : 120, f2: hurt ? 330 : 82, d: hurt ? 0.2 : 0.5, v: 0.5, type: 'sawtooth', low: hurt ? 1700 : 700, vib: hurt ? 0 : 16, vibRate: 34 })
    } else if (sp === 'boar') {
      this.tone(to, { f: mood === 'hurt' ? 300 : 130, f2: mood === 'hurt' ? 170 : 78, d: 0.34, v: 0.55, type: 'sawtooth', low: 900, vib: 28, vibRate: 42 })
      this.hiss(to, { f: 500, q: 2, d: 0.2, v: 0.3 })
    } else if (sp === 'moose') {
      // A deep, nasal groan.
      const f = mood === 'hurt' ? 210 : 138
      this.tone(to, { f, f2: f * 0.74, d: 0.75, v: 0.5, type: 'sawtooth', low: 620, a: 0.1, vib: 9, vibRate: 17 })
      this.tone(to, { f: f * 1.5, f2: f, d: 0.6, v: 0.2, type: 'triangle', a: 0.12 })
    } else if (sp === 'deer') this.tone(to, { f: 720, f2: 420, d: 0.22, v: 0.32, type: 'triangle', vib: 25, vibRate: 30 })
    else this.tone(to, { f: 1900, f2: 2600, d: 0.12, v: 0.2 })
  }
  stomp(x: number, z: number) {
    const to = this.dest(x, z, 0.9, 30)
    if (!to) return
    this.tone(to, { f: 58, f2: 30, d: 0.3, v: 0.9 })
    this.hiss(to, { f: 260, q: 0.6, d: 0.16, v: 0.3 })
  }
}
