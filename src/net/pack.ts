// Making things small, because everything somebody holds up for the others to see has to fit on one small card.

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const AT = new Uint8Array(128)
for (let i = 0; i < ABC.length; i++) AT[ABC.charCodeAt(i)] = i

/** A whole number in so many letters. */
export function put(v: number, n: number): string {
  let s = ''
  v = Math.max(0, Math.min(64 ** n - 1, Math.round(v) || 0))
  for (let i = 0; i < n; i++) {
    s = ABC[v % 64] + s
    v = Math.floor(v / 64)
  }
  return s
}
export function get(s: string, at: number, n: number): number {
  let v = 0
  for (let i = 0; i < n; i++) v = v * 64 + (AT[s.charCodeAt(at + i) & 127] ?? 0)
  return v
}
/** Bytes of a text once it is on its way. */
export function bytes(s: string): number {
  let n = s.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    // Two halves of one sign make four bytes together.
    if (c > 127) n += c > 2047 && (c < 0xd800 || c > 0xdfff) ? 2 : 1
  }
  return n
}
export const size = (v: unknown): number => bytes(JSON.stringify(v) ?? '')
export const round = (v: number, by = 100): number => Math.round(v * by) / by
/** The same without what comes after the second place. */
export const slim = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_k, x: unknown) => (typeof x === 'number' && !Number.isInteger(x) ? round(x) : x))) as T

// ------------------------------------------------------------------ whole islands

const FLAT = 'z'
const PLAIN = 'p'
/** More than any island takes. Whatever claims to be larger is not one. */
const MOST = 6_000_000

async function through(data: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out: Uint8Array[] = []
  let n = 0
  const read = new Blob([data]).stream().pipeThrough(by as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>).getReader()
  for (;;) {
    const { done, value } = await read.read()
    if (done) break
    if ((n += value.length) > MOST) throw new Error('too large')
    out.push(value)
  }
  const all = new Uint8Array(n)
  let at = 0
  for (const p of out) {
    all.set(p, at)
    at += p.length
  }
  return all
}
/** Presses a long text into few letters. */
export async function squeeze(text: string): Promise<string> {
  let b: Uint8Array = new TextEncoder().encode(text)
  const flat = typeof CompressionStream !== 'undefined'
  if (flat) b = await through(b as Uint8Array<ArrayBuffer>, new CompressionStream('deflate-raw'))
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return (flat ? FLAT : PLAIN) + btoa(s)
}
/** The same without pressing it, for when there is no time left. */
export function plain(text: string): string {
  const b = new TextEncoder().encode(text)
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return PLAIN + btoa(s)
}
export async function unfold(s: string): Promise<string> {
  const raw = atob(s.slice(1))
  if (raw.length > MOST) throw new Error('too large')
  const b = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(s[0] === FLAT ? await through(b, new DecompressionStream('deflate-raw')) : b)
}
