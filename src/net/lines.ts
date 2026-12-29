// What must not be missed, told over cards of which only the latest is sure to be seen: every line is held up
// again until everybody has said that they have read it, and is read in the order in which it was written.

import type { Line, Run } from './wire.ts'
import { bytes } from './pack.ts'

interface Told {
  line: Line
  size: number
  /** When it was last held up. */
  at: number
}
/** Seconds after which a line that nobody has nodded at is put before everything new. */
const LATE = 0.34
/** Seconds after which it may be held up again where there is room to spare. */
const AGAIN = 0.11
const SPARE = 700

export class Lines {
  /** The number of the first line that somebody may still be missing. */
  private first = 1
  private list: Told[] = []

  /** The number the next line will have. */
  get next() {
    return this.first + this.list.length
  }
  get waiting() {
    return this.list.length
  }
  /** Whether there is something that has not been held up yet. */
  get news() {
    return this.list.some((q) => q.at < 0)
  }
  write(line: Line) {
    const s = JSON.stringify(line)
    this.list.push({ line, size: bytes(s) + 1, at: -9 })
  }
  /** Everybody has read this far. */
  read(upTo: number) {
    const n = Math.min(this.list.length, upTo - this.first + 1)
    if (n <= 0) return
    this.list.splice(0, n)
    this.first += n
  }
  /** Nobody listens any more. */
  clear() {
    this.first = this.next
    this.list = []
  }
  /** As much as fits into so many bytes. */
  hold(room: number, now: number): Run[] {
    const take = new Set<number>()
    let left = room - 6
    const add = (i: number) => {
      const q = this.list[i]
      // Beside another one it needs no number of its own.
      const n = q.size + (take.has(i - 1) || take.has(i + 1) ? 0 : 12)
      if (n > left) return false
      left -= n
      take.add(i)
      return true
    }
    const { list } = this
    for (let i = 0; i < list.length; i++) if (list[i].at >= 0 && now - list[i].at > LATE && !add(i)) break
    for (let i = 0; i < list.length; i++) if (list[i].at < 0 && !add(i)) break
    const until = left - SPARE
    for (let i = 0; i < list.length && left > until; i++) if (!take.has(i) && now - list[i].at > AGAIN && !add(i)) break
    const out: Run[] = []
    let was = -2
    for (const i of [...take].sort((a, b) => a - b)) {
      if (i !== was + 1) out.push([this.first + i])
      out[out.length - 1].push(list[i].line)
      list[i].at = now
      was = i
    }
    return out
  }
}

/** Reads such lines, puts them in order and says how far nothing is missing. */
export class Reader {
  /** The last line up to which everything has been read. */
  upTo: number
  private readonly early = new Map<number, Line>()

  constructor(from: number) {
    this.upTo = from - 1
  }
  read(runs: unknown): Line[] {
    if (!Array.isArray(runs)) return []
    for (const run of runs as unknown[]) {
      if (!Array.isArray(run) || !Number.isInteger(run[0])) continue
      for (let i = 1; i < run.length; i++) {
        const n = (run[0] as number) + i - 1
        if (n > this.upTo && n < this.upTo + 20000 && !this.early.has(n) && Array.isArray(run[i])) this.early.set(n, run[i] as Line)
      }
    }
    const out: Line[] = []
    for (let l = this.early.get(this.upTo + 1); l; l = this.early.get(this.upTo + 1)) {
      this.early.delete(++this.upTo)
      out.push(l)
    }
    return out
  }
}
