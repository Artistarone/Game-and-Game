// The sign of every art, drawn on a field of 32 by 32. `f` fills, `s` strokes, `k` cuts a dark line into what is filled.

import type { ArtId } from '../sim/arts.ts'

const at = (a: number, r: number, x = 16, y = 16) => `${(x + Math.sin(a) * r).toFixed(1)} ${(y - Math.cos(a) * r).toFixed(1)}`
const star = (n: number, r0: number, r1: number, x = 16, y = 16) => `M${Array.from({ length: n * 2 }, (_, i) => at((i / n) * Math.PI, i % 2 ? r0 : r1, x, y)).join(' L')} Z`
const dot = (x: number, y: number, r: number) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`
const petals = (n: number, r0: number, r1: number, w: number, twist = 0.5) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2
  return `M${at(a, r0)} Q${at(a - w, (r0 + r1) / 2)} ${at(a + twist, r1)} Q${at(a + w + twist, (r0 + r1) / 2)} ${at(a, r0)} Z`
}).join(' ')
/** An arrow from one spot to another. */
const arrow = (x0: number, y0: number, x1: number, y1: number, w = 1.3, head = 4.6) => {
  const l = Math.hypot(x1 - x0, y1 - y0)
  const [dx, dy] = [(x1 - x0) / l, (y1 - y0) / l]
  const p = (d: number, o: number) => `${(x0 + dx * d - dy * o).toFixed(1)} ${(y0 + dy * d + dx * o).toFixed(1)}`
  return `M${p(0, w)} L${p(l - head, w)} L${p(l - head, head * 0.72)} L${p(l, 0)} L${p(l - head, -head * 0.72)} L${p(l - head, -w)} L${p(0, -w)} Z`
}
const FLAME = 'M17 3 C18 9 25 12 25 20 C25 26 21 29 16 29 C11 29 7 26 7 20 C7 16 9 14 11 11 C12 14 13 15 14 15 C13 11 14 6 17 3 Z'
const small = (x: number, y: number, k: number) => `M${x} ${y - 6 * k} C${x + 1 * k} ${y - 2 * k} ${x + 4.5 * k} ${y - 1 * k} ${x + 4.5 * k} ${y + 3 * k} C${x + 4.5 * k} ${y + 6 * k} ${x + 2 * k} ${y + 8 * k} ${x} ${y + 8 * k} C${x - 2 * k} ${y + 8 * k} ${x - 4.5 * k} ${y + 6 * k} ${x - 4.5 * k} ${y + 3 * k} C${x - 4.5 * k} ${y} ${x - 1 * k} ${y - 1 * k} ${x} ${y - 6 * k} Z`
const SHIELD = 'M16 3 L27 7 V15 C27 22 22 26 16 29 C10 26 5 22 5 15 V7 Z'
const BOOT = 'M9 4 H18 L19 15 L28 20 V26 H8 L10 17 Z'

export const GLYPHS: Partial<Record<ArtId, [('f' | 's' | 'k'), string][]>> = {
  cutIn: [['f', 'M28 3 L29 5 L15 22 L10 23 L11 18 Z'], ['f', 'M7.5 19 L13.5 25 L11.5 27 L5.5 21 Z M5 25 L8 28 L5.5 30 L3 27.5 Z'], ['s', 'M3 6 H15 M3 11.5 H10']],
  parry: [['s', SHIELD], ['f', 'M14.8 7 H17.2 V18 H21 V20.5 H17.2 V25 H14.8 V20.5 H11 V18 H14.8 Z']],
  moonfall: [['f', 'M23 3 C11 3 4 11 4 20 C4 23.5 5 26 7 28.5 C7 17 13 9 26 8 Z'], ['f', arrow(22, 11, 22, 30, 1.8, 7)]],
  twice: [['f', 'M4 4 C15 9 23 17 28 28 C16 23 9 15 4 4 Z'], ['f', 'M28 4 C17 9 9 17 4 28 C16 23 23 15 28 4 Z']],
  shadow: [['f', 'M18 4 L29 16 L18 28 L21.5 16 Z'], ['f', 'M10 7 L18.5 16 L10 25 L12.5 16 Z'], ['f', 'M4 10 L9.5 16 L4 22 L5.5 16 Z']],
  petals: [['f', petals(6, 4, 14.5, 0.5, 0.55)], ['f', dot(16, 16, 2.4)]],
  shove: [['f', 'M5 6 H18 V17 H5 Z M10 17 H13.5 V29 H10 Z'], ['s', 'M22 6 L28 3.5 M23 11.5 H30 M22 17 L28 19.5']],
  tremor: [['f', 'M12.5 2 H19.5 V9 H24 L16 17 L8 9 H12.5 Z'], ['s', 'M9 18.5 C12 22 20 22 23 18.5 M5 22 C10 28.5 22 28.5 27 22']],
  rift: [['f', 'M2.5 28 L7 15 L11 22 L15.5 4 L20.5 20 L25 11 L29.5 28 Z'], ['k', 'M15.5 9 L14 20 L16.5 27 M25 16 L23.5 26']],
  pierce: [['f', 'M29 3 L26.5 14.5 L23 11 L7 27.5 L4.5 25 L21 9 L17.5 5.5 Z']],
  harpoon: [['f', 'M29 3 L27 13 L23.5 10.5 L20 14 L22 17 L15 17 L15 10 L18 12 L21.5 8.5 L19 5 Z'], ['s', 'M15 17 C11 20 14 24 10 25 C7 26 6 24 3 28']],
  gallop: [['f', arrow(5, 16, 30, 16, 2.4, 11)], ['s', 'M4 8 H14 M4 24 H14']],
  chop: [['f', 'M13 3 C22 2 29 8 29 18 L21 16 L15.5 10 Z M17 10.5 L21 14.5 L7 29.5 L3 25.5 Z']],
  boomerang: [['f', 'M15 9 C20 8 24 12 24 17 L19 16 L12 23 L9.5 20.5 L16 14 Z'], ['s', 'M6 19 A11.5 11.5 0 1 1 19 28'], ['f', 'M6 25 L1.5 16.5 L11 16.5 Z']],
  whirl: [['s', 'M16 16 C16 12.5 21 12.5 21 17 C21 23 11 23 11 15.5 C11 6 26 6 26 17 C26 29.5 5 29.5 5 14']],
  fan: [['f', arrow(16, 29, 16, 3, 1.2, 6)], ['f', arrow(13.5, 28, 5, 6, 1.2, 6)], ['f', arrow(18.5, 28, 27, 6, 1.2, 6)]],
  hopShot: [['f', arrow(9, 9, 30, 9, 1.4, 7)], ['s', 'M25 27 C21 18 13 18 8 22'], ['f', 'M3 27.5 L4.5 17.5 L12.5 24 Z']],
  arrowRain: [['f', arrow(8, 3, 8, 20, 1.2, 6)], ['f', arrow(16, 7, 16, 25, 1.2, 6)], ['f', arrow(24, 3, 24, 20, 1.2, 6)], ['s', 'M5 28.5 H27']],
  orb: [['f', dot(16, 16, 6)], ['f', star(8, 8.5, 14.5)], ['k', 'M12.5 15 C13 13 14.5 12.5 16 12.5']],
  ripple: [['f', dot(16, 16, 3)], ['s', 'M16 8 A8 8 0 0 1 24 16 M16 24 A8 8 0 0 1 8 16 M16 3 A13 13 0 0 0 3 16 M16 29 A13 13 0 0 0 29 16 M7 7 L10 10 M22 22 L25 25']],
  firePillar: [['f', FLAME], ['k', 'M16 26 C13 26 12 23.5 12.5 21 C13 19 15 18 15.5 15.5 C18 18 20 19.5 19.5 22.5 C19.2 25 18 26 16 26']],
  iceField: [['f', 'M16 2 L20.5 10 V23 L16 29 L11.5 23 V10 Z M6.5 12 L9.5 16 V25 L6.5 28 L3.5 25 V16 Z M25.5 12 L28.5 16 V25 L25.5 28 L22.5 25 V16 Z'], ['k', 'M16 6 V25']],
  lightning: [['f', 'M20 1 L6 18 H14 L11 31 L26 12 H17.5 Z']],
  soulWalk: [['f', 'M16 3 C22.5 3 26 8 26 14 V28 L22 25 L19 29 L16 25.5 L13 29 L10 25 L6 28 V14 C6 8 9.5 3 16 3 Z'], ['k', 'M12 12.5 V15.5 M20 12.5 V15.5']],
  meteor: [['f', star(5, 4.2, 10, 11.5, 20.5)], ['s', 'M29 3 L20 12 M29 11 L22.5 17.5 M21 3 L14.5 9.5']],
  jabs: [['f', 'M7 12 C7 10 10 9.5 11 11 C11 8 15 7.5 16 9.5 C17 7.5 20.5 8 20.5 10.5 C22 9 25 10 25 12.5 V19 C25 25 21 28 16 28 C10 28 7 25 7 20 Z'], ['k', 'M11 11.5 V16 M16 10.5 V16 M20.5 11.5 V16 M8.5 19 H17']],
  kick: [['f', BOOT], ['s', 'M4 29.5 H28 M22 6 L28 4 M23 11 H29']],
  grit: [['f', 'M16 29 C5 20.5 2 15 3.5 9.5 C5 4 12.5 3 16 9 C19.5 3 27 4 28.5 9.5 C30 15 27 20.5 16 29 Z'], ['k', 'M17 9 L13 16 H19 L15 23']],
  torchSwing: [['f', small(20, 13, 1.35)], ['s', 'M3 12 C4 23 12 29 24 28']],
  scatter: [['f', `${small(8, 20, 0.95)} ${small(24, 20, 0.95)} ${small(16, 9, 1.05)}`]],
  flare: [['f', small(16, 15, 1.2)], ['f', star(12, 11.5, 15.5)], ['k', dot(16, 16, 10.5)]],
  breathe: [['s', 'M3 11.5 H18 C24 11.5 24 4 18.5 4 C16.5 4 15 5 15 7 M3 17 H24 C30 17 30 25.5 24 25.5 C21.5 25.5 20 24 20 22 M3 22.5 H13']],
  hide: [['f', 'M28 4 C12 4 4 12 4 22 L7.5 27 C19 28 28 19 28 4 Z'], ['k', 'M5 27 L20 12 M12 19 H19 M14 17 V11']],
  lightFeet: [['f', 'M12 9 H19 L20 18 L28 22 V27 H11 L12.5 19 Z'], ['f', 'M10.5 11 C5 10 2 6 2 3 C5 5 8 5 11 6 Z M10.5 16.5 C6 16.5 3.5 14 3 11.5 C5.5 13 8 12.5 10.5 13 Z']],
  beastBlood: [['f', 'M7 3 C4 14 7 23 13 29 C10 20 9.5 12 7 3 Z M16 2 C13 13 15 22 20 30 C18.5 20 18 12 16 2 Z M25 3 C22.5 12 23 20 27 27 C26.5 19 26.5 11 25 3 Z']],
  brace: [['f', SHIELD], ['k', 'M16 6 V26 M8 13 H24']],
  drink: [['f', 'M16 2 C21.5 9.5 26 15 26 20.5 C26 25.5 21.5 29.5 16 29.5 C10.5 29.5 6 25.5 6 20.5 C6 15 10.5 9.5 16 2 Z'], ['k', 'M16 15 V25 M11 20 H21']],
  deftHands: [['s', 'M27 16 A11 11 0 1 1 22 7 M16 9 V16.5 L21 20'], ['f', 'M19 2.5 L28 5.5 L21 12 Z']],
  howlMask: [['f', 'M16 3 C24 3 28 8 28 15 C28 19 26 21 23 22 V28 H9 V22 C6 21 4 19 4 15 C4 8 8 3 16 3 Z'], ['k', 'M9 13.5 L13 15.5 L10 18 Z M23 13.5 L19 15.5 L22 18 Z M13 24 V28 M16 23.5 V28 M19 24 V28']],
  resolve: [['f', star(8, 9, 15)], ['k', dot(16, 16, 6)], ['f', dot(16, 16, 2.6)]],
  whaler: [['f', 'M30.500 1.500 L28 14.500 L24 11 L20.500 14.500 L22.500 20.500 L13 19 L11.500 9.500 L17.500 11.500 L21 8 L17.500 4 Z'], ['s', 'M15 17 L4.500 27.500 M3 20 C6 17.500 10 21 7 24'], ['s', 'M13 28.500 C16 26 18 26 21 28.500 C24 31 26 31 29 28.500']],
  fullSail: [['f', 'M13 3.500 C27 6 30 17 25 25 H13 Z'], ['k', 'M13 10.500 C19 10.500 25 11.500 28 13.500 M13 18 C19 17.500 24 18 27.500 20'], ['s', 'M10 2 V29.500 M2 8.500 H7 M2 14.500 H7 M2 20.500 H7']],
  firepots: [['f', 'M9.500 17.500 H22.500 L25 22 C25 27 21 30 16 30 C11 30 7 27 7 22 Z'], ['f', small(16, 9, 0.9)], ['k', 'M8.500 21.500 H23.500'], ['s', 'M2.500 14 C3.500 8 6.500 4.500 10 3 M29.500 14 C28.500 8 25.500 4.500 22 3']],
  paddle: [['f', 'M4 3.500 L6.500 1.500 L20 15.500 C27 16.500 30.500 22 30 29.500 C22.500 30 17 26.500 16.500 19 Z'], ['k', 'M20.500 19.500 L26.500 26'], ['s', 'M2 22 C4.500 19.500 7 19.500 9.500 22 C12 24.500 13 24.500 14.500 23.500 M2 28.500 C4.500 26 7 26 9.500 28.500 C12 31 14.500 31 17 28.500']],
  glide: [['f', 'M2 24 C6 11 17 4 30 4 C28.5 8 26 10.5 23 11.5 C26 11.5 27 12 28 12.5 C25.5 17 22 18 18.5 18 C21 19 22 19.5 23 20.5 C18 26 9 26.5 2 24 Z'], ['k', 'M6 22 C10 15 16 10 23 8']],
}
export const ROLL: [('f' | 's' | 'k'), string][] = [['s', 'M8 23 A10.5 10.5 0 1 1 22 26'], ['f', 'M8 30 L3 20.5 L13 20.5 Z']]

/** Makes the picture. */
export function glyph(parts: [('f' | 's' | 'k'), string][] | undefined): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const s = document.createElementNS(NS, 'svg')
  s.setAttribute('viewBox', '0 0 32 32')
  s.setAttribute('class', 'glyph')
  s.setAttribute('aria-hidden', 'true')
  for (const [k, d] of parts ?? []) {
    const p = document.createElementNS(NS, 'path')
    p.setAttribute('d', d)
    p.setAttribute('class', k)
    s.append(p)
  }
  return s
}
