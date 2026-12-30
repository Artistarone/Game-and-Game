// Draws what is already in everybody's sketchbook, out of shapes in flat colours. Not part of the game: what comes out of it
// is kept in src/client/starters.ts, so that it is the same in every browser. Anew: node tools/starters.mjs

import type { Shown } from '../src/sim/ink.ts'
import { bring } from '../src/client/bring.ts'
import { CREST } from '../src/client/gear.ts'

type Layer = [colour: string, path: string]
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`
const ring = (x: number, y: number, r: number, w: number) => `${dot(x, y, r)}M${x + r - w} ${y}a${r - w} ${r - w} 0 1 1 ${-(r - w) * 2} 0a${r - w} ${r - w} 0 1 1 ${(r - w) * 2} 0z`
const waves = (y: number, h: number, w: number, n: number, off: number) => {
  let d = `M${off} ${y}`
  for (let i = 0; i < n; i++) d += `q${w / 4} ${-h} ${w / 2} 0t${w / 2} 0`
  return `${d}v${h * 0.9}`+ Array.from({ length: n }, () => `q${-w / 4} ${h} ${-w / 2} 0t${-w / 2} 0`).join('') + 'z'
}
const STARTERS: { name: string; w: number; h: number; layers: Layer[] }[] = [
  {
    name: '해를 품은 뿔', w: 200, h: 200, layers: [
      ['#2c2f5b', dot(100, 100, 96)], ['#dfa53c', ring(100, 100, 90, 5)], ['#d5502f', dot(100, 97, 30)], ['#f0b84a', dot(100, 97, 21)],
      ['#f5e7c8', CREST.filter((p) => p.some(([x, y]) => Math.hypot(x, y - 0.05) > 0.42)).map((p) => `M${p.map(([x, y]) => `${(100 + x * 74).toFixed(1)} ${(104 - y * 74).toFixed(1)}`).join('L')}z`).join('|')],
    ],
  },
  {
    name: '섬고래', w: 224, h: 184, layers: [
      ['#f6dc93', dot(160, 38, 24)],
      ['#7a4e3c', 'M74 84l4-28h5l2 28zM95 80l4-34h6l3 34zM117 84l3-24h5l4 26z'],
      ['#44703f', `${dot(80, 52, 17)}${dot(102, 38, 21)}${dot(123, 55, 16)}`], ['#6f9a4c', `${dot(76, 47, 11)}${dot(97, 31, 14)}${dot(119, 50, 10)}`],
      ['#28506f', 'M12 118C10 90 48 74 96 76C136 78 154 100 166 95C175 91 172 76 163 63C177 63 187 72 189 84C194 74 204 70 216 72C212 92 199 104 184 108C176 128 142 146 96 146C48 146 14 140 12 118z'],
      ['#6f9a4c', 'M54 82C68 70 122 70 136 90C112 80 80 77 54 82z'],
      ['#bcdcd8', 'M12 118C14 140 48 146 96 146C130 146 156 136 171 123C146 133 112 134 86 129C58 124 34 124 12 118z'],
      ['#7fb3b8', 'M22 127C46 135 78 137 104 138C78 140 46 139 22 129.500zM30 134C54 141 80 142 112 141C82 146 54 144 30 136.500z'],
      ['#f5e7c8', dot(42, 108, 5)], ['#1d2036', dot(41, 108, 2.8)], ['#28506f', 'M74 122C84 128 92 142 90 156C78 152 68 138 66 126z'],
      ['#5fa3b5', waves(158, 11, 44, 5, 2)], ['#a9d5d8', waves(171, 8, 36, 5, 22)],
    ],
  },
  {
    name: '불꼬리', w: 200, h: 190, layers: [
      ['#c93a24', 'M118 168C172 178 196 142 180 108C175 96 180 82 192 70C170 72 158 86 160 102C149 88 151 66 166 46C138 58 124 88 134 114C141 134 136 150 116 158z'],
      ['#f08c2e', 'M122 164C162 168 178 140 168 114C165 105 168 96 175 89C162 93 155 103 158 114C150 104 148 90 153 76C140 90 138 106 145 122C151 142 144 156 122 164z'],
      ['#fbd45e', 'M130 160C152 158 162 142 157 124C155 118 157 113 160 109C152 113 149 119 151 127C154 142 146 154 130 160z'],
      ['#d9622b', 'M88 88C66 108 58 140 62 172L132 172C146 146 140 112 118 94z'],
      ['#b54a20', 'M104 172C100 148 112 132 128 130C142 142 142 160 134 172z'],
      ['#f8e8cb', 'M82 96C70 114 66 138 74 158C88 148 96 124 96 102z'],
      ['#43243a', 'M62 158L60 176H84L82 158zM104 166L102 176H134L136 166z'],
      ['#d9622b', 'M34 80L66 54L60 16L84 40H100L120 14L122 56C126 78 110 98 88 99C68 99 48 92 34 80z'],
      ['#f8e8cb', 'M34 80C48 92 68 99 88 99C99 98 108 94 114 87C96 90 78 82 64 68z'],
      ['#43243a', `M66 27L78 40L70 49zM115 25L105 41L116 48zM76 69L89 63L87 73z${dot(36, 80, 5)}`],
    ],
  },
  {
    name: '해 지는 바다', w: 256, h: 192, layers: [
      ['#f6cf8e', 'M0 0H256V192H0z'], ['#f0a868', 'M0 34C60 22 120 44 256 28V192H0z'], ['#e27d56', 'M0 70C80 56 150 82 256 62V192H0z'],
      ['#fbe6b8', dot(170, 74, 40)], ['#d23f2c', dot(170, 74, 33)],
      ['#8c6188', 'M0 118L34 84L52 98L86 60L128 108L150 92L196 122L228 100L256 116V192H0z'],
      ['#b98aa0', 'M86 60L100 76L92 80L84 74L74 80L70 78zM34 84L42 91L36 94L28 92z'],
      ['#4b4372', 'M0 132L28 112L62 134L104 116L150 138H256V192H0z'],
      ['#2c6184', 'M0 136H256V192H0z'], ['#d9684a', 'M142 140H200V143H142zM150 147H190V150H150zM158 154H182V157H158z'],
      ['#f5e7c8', `${waves(152, 6, 34, 4, -6)}${waves(166, 7, 42, 7, -14)}`], ['#1f4766', 'M0 178q16-12 32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0V192H0z'],
    ],
  },
]
/** Each of them, with its name. */
export function* starters(): Generator<{ name: string; shown: Shown; data: string }> {
  for (const s of STARTERS) {
    const k = 3
    const c = document.createElement('canvas')
    c.width = s.w * k
    c.height = s.h * k
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.scale(k, k)
    for (const [colour, path] of s.layers) {
      g.fillStyle = colour
      // What lies across something else of the same colour does not cut a hole into it.
      for (const p of path.split('|')) g.fill(new Path2D(p), 'evenodd')
    }
    const made = bring({ w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data }, { ground: 'keep', colours: 31 })
    if (made) yield { name: s.name, shown: made.shown, data: made.data }
  }
}
Object.assign(window, { ready: true, look: () => [...starters()].map((s) => [s.name, s.data]) })
