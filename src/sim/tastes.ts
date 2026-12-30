// What people make of a picture. Everybody has a taste of their own, and nobody is asked to be kind.
// Whoever likes one leaves shells before it, buys it, hangs it on the wall of their own house, or flies it from every pole.

import { edgeKey, edgeOf, josa, tileOf, type Player, type Struct, type World } from './world.ts'
import { nightAt } from './abroad.ts'
import { crime, stir, utter, warm, watchers } from './law.ts'
import { known, nameFor } from './locks.ts'
import { HUES, type Hue, type Mood } from './ink.ts'
import { asArt, moodFor, type Art } from './pictures.ts'
import { clamp, hash2, range } from './rng.ts'
import { stow } from './trade.ts'
import { bedOf } from './village.ts'
import type { Stack } from './data.ts'

interface Taste {
  /** What they look for, or cannot stand: from -1 to 1. */
  light?: number
  warm?: number
  vivid?: number
  busy?: number
  even?: number
  likes?: Hue[]
  hates?: Hue[]
  /** What they say when they love it, when it is all right, and when it leaves them cold. `{빛}` is what it is mostly painted in. */
  love: string
  fine: string
  cold: string
}
const TASTES: Record<string, Taste> = {
  's-hangyeol': { even: 0.6, busy: -0.7, likes: ['blue', 'white'], love: '멀리서도 알아보겠습니다. 방패에 그려도 되겠군요.', fine: '단정합니다. 보초 설 때 볼 게 생겼습니다.', cold: '제 눈에는 어지럽습니다. 밤에 보면 곰인 줄 알겠습니다.' },
  's-daon': { light: -0.8, vivid: 0.2, likes: ['red', 'black'], hates: ['yellow', 'pink'], love: '…좋네. 밤에 보면 더 좋겠어.', fine: '나쁘지 않아.', cold: '눈부셔. 치워.' },
  's-bomi': { warm: 0.9, vivid: 0.3, likes: ['orange', 'yellow'], hates: ['gray'], love: '배고파지는 색이에요! {빛}이 꼭 잘 익은 호박 같아요.', fine: '솥 옆에 두면 예쁘겠어요.', cold: '음… 식은 국 같아요. 미안해요.' },
  's-mujin': { warm: 0.6, light: -0.4, even: 0.3, likes: ['orange', 'red', 'gray'], hates: ['pink'], love: '쇳물 같은 빛이야. 망치질할 맛이 나겠어.', fine: '선이 곧군. 손이 떨리지 않았어.', cold: '너무 말랑해. 두드리면 부서지겠어.' },
  's-saebyeok': { vivid: 0.5, busy: 0.6, likes: ['blue', 'green', 'purple'], love: '빛깔을 이렇게 놓을 줄 아는 사람은 처음 봐요. 옷감으로 짜고 싶어요.', fine: '{빛}을 조금만 더 눌렀으면 좋겠어요. 그래도 좋아요.', cold: '색이 서로 모르는 척하네요.' },
  's-ideun': { light: 0.4, warm: 0.3, likes: ['green', 'yellow', 'brown'], hates: ['purple'], love: '밭에 걸어 두면 까마귀가 절하고 가겠어요.', fine: '해가 잘 드는 그림이네요.', cold: '흙냄새가 안 나요. 저는 흙냄새 나는 게 좋더라고요.' },
  's-garam': { busy: -0.8, vivid: -0.3, likes: ['blue', 'green'], hates: ['red'], love: '물속을 보는 것 같아. 찌를 던지고 싶네.', fine: '조용해서 좋아. 고기가 안 놀라겠어.', cold: '시끄러운 그림이야. 고기 다 도망가.' },
  's-sol': { vivid: 0.5, even: 0.4, warm: 0.3, likes: ['brown', 'green', 'red'], love: '하하! 이거 크게 새겨서 문에 달자!', fine: '나무로 깎으면 볼만하겠는데!', cold: '뭔지 모르겠어! 그래도 열심히 했네!' },
  's-onyu': { light: -0.5, vivid: -0.5, busy: 0.4, likes: ['green', 'brown', 'white'], hates: ['pink'], love: '숨죽이고 보게 돼요. 사슴 볼 때처럼.', fine: '오래 보면 더 보일 것 같아요.', cold: '너무 환해요. 짐승이 다 달아나겠어요.' },
  's-noeul': { vivid: -0.4, warm: 0.4, busy: -0.3, likes: ['pink', 'orange', 'purple'], love: '보고 있으니 맥이 느려지는군. 약이 따로 없네.', fine: '아픈 사람 머리맡에 두면 좋겠네.', cold: '머리가 지끈거리는군. 빛깔에 열이 있어.' },
  'p-seorin': { even: 0.5, vivid: 0.3, likes: ['black', 'yellow', 'red'], love: '이건 걸어 두면 값이 오르겠군. 제대로 쳐주지.', fine: '흠. 벽에 구멍 난 데가 있긴 한데.', cold: '돈 냄새가 안 나.' },
  'p-dambi': { light: -0.4, busy: 0.4, likes: ['purple', 'black', 'yellow'], love: '베끼는 놈이 셋은 나오겠어. 칭찬이야.', fine: '쉿, 이거 진짜 네가 그린 거야?', cold: '이건 훔칠 생각이 안 드네. 미안.' },
  'p-oksim': { warm: 0.8, vivid: 0.4, likes: ['red', 'orange'], hates: ['blue'], love: '솥 위에 걸자. 김이 서려도 {빛}은 안 죽겠어.', fine: '밥맛 떨어질 정도는 아니야.', cold: '그건 저쪽 벽에. 저쪽 안 보이는 벽에.' },
  'p-dogyeom': { vivid: 0.7, busy: -0.3, likes: ['red', 'black'], hates: ['pink'], love: '주먹이 보인다. 좋은 그림이야.', fine: '그림은 모르지만 그린 놈이 세다는 건 알겠군.', cold: '한 대 맞은 눈으로 보면 이렇게 보이지.' },
  'p-hongi': { busy: 0.7, vivid: 0.6, likes: ['yellow', 'red', 'purple'], love: '이거 걸고 한 판 하자! …안 돼? 아깝네.', fine: '운이 붙은 {빛}이야. 여섯은 아니고 넷쯤.', cold: '꽝이네. 누구나 꽝이 있어.' },
  'p-mireu': { even: 0.7, busy: -0.3, likes: ['blue', 'white', 'brown'], love: '돛에 그리자. 수평선에서 그것만 보일걸.', fine: '이물에 새겨도 되겠어.', cold: '배가 가라앉을 그림이야. 농담. 반쯤.' },
  'p-chohui': { light: -0.3, vivid: 0.4, likes: ['red', 'white'], love: '피보다 붉게 잘 뽑았네. 보고 있으면 손이 안 떨려.', fine: '상처 꿰매는 동안 볼 게 생겼네.', cold: '이거 보고 토하는 사람 나오면 내 일이 늘어.' },
  'p-morae': { light: 0.8, warm: 0.5, likes: ['yellow', 'white', 'orange'], hates: ['black'], love: '등불 같은 그림이구먼. 배들이 이걸 보고 오겠네.', fine: '밤이 덜 길겠어.', cold: '어둡구먼. 내 눈이 그런 건지.' },
  'p-manseok': { busy: 0.8, vivid: 0.5, even: -0.4, love: '두 개로 보여! 둘 다 좋아!', fine: '으흐, 그림이 도는 거야, 내가 도는 거야?', cold: '술 깨는 그림이네. 별로란 소리야.' },
  'n-sara': { warm: 0.6, even: 0.5, likes: ['orange', 'yellow', 'red'], love: '우리 깃발에 있던 무늬 같아요. 멀리서 보면 집이 보이는 그림.', fine: '그늘에 두고 오래 볼게요.', cold: '모래 위에서는 금방 지워질 것 같아요.' },
  'n-nuri': { even: -0.6, vivid: 0.5, busy: 0.3, likes: ['orange', 'green'], love: '달음새가 고개를 돌렸어요! 걔가 보는 건 좋은 거예요.', fine: '바람 부는 쪽으로 기운 그림이네요.', cold: '얘가 재채기를 해요. …그냥 모래예요.' },
  'n-harang': { even: 0.5, light: -0.4, likes: ['yellow', 'gray', 'black'], love: '무게가 있는 그림이야. 저울에 안 올려도 알아.', fine: '값을 매기라면 매길 수 있지.', cold: '가볍군. 빛깔이 덜 녹았어.' },
  'n-iseul': { busy: -0.8, light: -0.2, vivid: -0.2, likes: ['black', 'blue', 'white'], love: '…어디서 본 적 있는 것 같아. 좋은 뜻이야.', fine: '깔끔해. 숨은 게 없어.', cold: '눈이 여러 군데로 가. 위험한 그림이야.' },
  'n-maru': { busy: 0.6, vivid: 0.6, warm: 0.3, likes: ['red', 'yellow'], love: '둥, 두둥! 이 그림은 그런 소리예요!', fine: '박자가 있어요. 조금 느리지만요.', cold: '조용하네요. 북이 심심하대요.' },
  'w-mureu': { warm: 0.8, light: -0.2, likes: ['red', 'orange', 'brown'], hates: ['white', 'blue'], love: '눈 속에서도 보이겠구먼. 우리 문에 걸어도 되겠나?', fine: '따뜻한 그림일세.', cold: '눈이 시리네. 여기선 그게 제일 나빠.' },
  // She cannot see. She holds her hand over it.
  'w-seha': { warm: 1.3, love: '나는 못 봐. 말해 줘, 무슨 빛이야? …{빛}. 응, 손끝이 따뜻해졌어.', fine: '손으로 더듬어 보면 붓이 간 길이 만져져. 오래 걸렸겠다.', cold: '손끝이 시려. 눈보라 쪽에는 세워 두지 마.' },
  'r-mugyeom': { light: -0.7, even: 0.6, vivid: 0.2, likes: ['black', 'red', 'gray'], hates: ['pink'], love: '우리 깃발로 쓰겠다. 값은… 네 목숨을 붙여 두는 것으로 하지.', fine: '겁은 없는 그림이군.', cold: '치워라. 꽃 냄새 난다.' },
  'r-jopil': { vivid: 0.4, light: 0.2, likes: ['yellow', 'white', 'purple'], love: '한쪽 눈으로 봐도 좋은 건 좋은 거지. 팔 거면 말해.', fine: '임자는 있겠어.', cold: '이건 덤으로 줘도 안 받아.' },
  'r-dalgu': { warm: 0.5, busy: -0.5, likes: ['red', 'brown', 'orange'], love: '…좋다. 왠지 배고프다.', fine: '음.', cold: '모르겠어. 때리면 되나?' },
  'r-yeondu': { even: -0.5, vivid: 0.5, likes: ['green', 'yellow', 'pink'], love: '뒤에서 보니까 더 예쁜데? 아, 앞으로 봐야지.', fine: '훔칠까 말까 고민했어.', cold: '밤에나 봐 줄게.' },
  'r-sayul': { even: 0.7, busy: -0.4, likes: ['red', 'white', 'black'], love: '저기 저 점, 거기가 과녁이네. 좋은 그림이야.', fine: '멀리서 보는 게 낫군.', cold: '초점이 없어. 쏠 데가 없잖아.' },
  'r-myoun': { warm: 0.9, light: -0.4, likes: ['red', 'orange', 'black'], hates: ['blue', 'green'], love: '타고 있어. 안 꺼지게 그렸네.', fine: '재 빛이라도 섞지 그랬어.', cold: '태우면 예쁘겠다. …농담이야.' },
  'r-gomchi': { warm: 0.4, light: 0.5, likes: ['yellow', 'pink', 'green'], love: '우와, 이거 네가 그린 거야? 나도 그려 주면 안 돼?', fine: '따뜻해 보인다….', cold: '나는 잘 모르지만, 열심히 한 건 알겠어.' },
}
/** Those who say what flies from the poles of their people. */
const FLAGS: Record<string, string> = { 's-saebyeok': 'village', 'p-seorin': 'port', 'n-sara': 'nomad' }

export type Verdict = 'love' | 'fine' | 'cold'
export interface Opinion {
  how: Verdict
  score: number
  line: string
}
const upTo = (v: number, mid: number, wide: number) => clamp((v - mid) / wide, -1, 1)
/** What one would call it: the strongest colour in it, if there is enough of one. */
export function mainHue(m: Mood): Hue {
  const plain: Hue[] = ['white', 'black', 'gray']
  return (m.hues.find(([h, n]) => !plain.includes(h) && n > 0.16) ?? m.hues[0] ?? ['white', 1])[0]
}
/** What somebody makes of a drawing. The same one is always the same to them. */
export function opinion(q: Player, art: string | undefined): Opinion | null {
  const t = TASTES[q.id]
  const m = moodFor(art)
  if (!t || !m) return null
  const of = (list: Hue[] | undefined) => (list ? clamp(m.hues.reduce((n, [h, v]) => n + (list.includes(h) ? v : 0), 0) * 2.2) : 0)
  // Nobody can say why, but there is always something to it that cannot be said.
  const whim = (hash2(q.id.charCodeAt(2) * 31 + q.id.charCodeAt(3), parseInt(art!.slice(1, 9), 36) % 9973) - 0.5) * 0.36
  const score = 0.1 + whim
    + (t.light ?? 0) * upTo(m.light, 0.6, 0.28) * 0.42 + (t.warm ?? 0) * m.warm * 0.42 + (t.vivid ?? 0) * upTo(m.vivid, 0.4, 0.36) * 0.42
    + (t.busy ?? 0) * upTo(m.busy, 0.2, 0.22) * 0.42 + (t.even ?? 0) * upTo(m.even, 0.72, 0.26) * 0.42 + of(t.likes) * 0.42 - of(t.hates) * 0.5
  const how: Verdict = score >= 0.4 ? 'love' : score < -0.14 ? 'cold' : 'fine'
  return { how, score, line: t[how].replace('{빛}', HUES[mainHue(m)]) }
}
/** How much more, or less, than others somebody gives for a painting. */
export function fancy(q: Player, s: Pick<Stack, 'id' | 'make'>): number {
  const o = opinion(q, s.make?.art)
  return !o ? 0.6 : o.how === 'love' ? 2 + clamp(o.score) * 2 : o.how === 'fine' ? 0.95 : 0.15
}
export const adores = (q: Player, s: Pick<Stack, 'id' | 'make'>) => s.id === 'painting' && opinion(q, s.make?.art)?.how === 'love'

const recall = (q: Player, art: string) => {
  const m = q.mind!
  m.saw = [...(m.saw ?? []).filter((a) => a !== art), art].slice(-40)
}
/** What it does to them to have seen it for the first time. */
function moved(w: World, q: Player, art: string, o: Opinion) {
  if (q.mind!.saw?.includes(art)) return
  recall(q, art)
  const by = w.pictures.get(art)?.by
  const p = by === undefined ? undefined : known(w, by)
  if (!p) return
  warm(w, q, p, { love: 3, fine: 0.5, cold: 0 }[o.how])
  w.gain(p, 'paint', { love: 1.2, fine: 0.3, cold: 0.1 }[o.how])
  if (o.how === 'love') stir(p, { fame: 0.6 })
}

// ------------------------------------------------------------------- showing one's sketches

/** Holds a drawing under somebody's nose. */
export function show(w: World, p: Player, q: Player, art: string): string {
  const o = opinion(q, art)
  if (!o || !w.pictures.has(art)) return '…'
  const mine = w.pictures.get(art)!.by === p.id
  moved(w, q, art, o)
  if (o.how !== 'love' || !mine) return o.line
  if (q.id === 'r-mugyeom') {
    raise(w, q, art, 'raider')
    return o.line
  }
  if (!FLAGS[q.id]) return o.line
  q.mind!.wish = art
  return `${o.line} ${{ village: '마을 깃발로 걸어도 될까요?', port: '항구 깃발로 쓰지. 어때?', nomad: '저희 깃발에 써도 될까요?' }[FLAGS[q.id]]}`
}
/** They may put it on every flag they have. */
export function lendFlag(w: World, p: Player, q: Player): string {
  const art = q.mind!.wish
  q.mind!.wish = undefined
  if (!art || !w.pictures.has(art) || !FLAGS[q.id]) return '…'
  warm(w, q, p, 6)
  for (const o of w.players) if (o !== q && o.band === q.band && o.mind) warm(w, o, p, 1.4)
  raise(w, q, art, FLAGS[q.id])
  return { village: '고마워요. 바람 부는 날이 기다려지겠어요.', port: '좋아. 이제 배들이 저걸 보고 들어올 거야.', nomad: '이제 어디로 가든 당신이 함께 가는 셈이네요.' }[FLAGS[q.id]]!
}
/** A drawing goes up on all poles of a people. */
function raise(w: World, q: Player, id: string, own: string) {
  const pic = w.pictures.get(id)!
  const by = known(w, pic.by)
  const art: Art = { id, title: pic.name, by: nameFor(w, pic.by), q: 2, no: ++pic.n }
  const poles = [...w.structs.values()].filter((s) => s.piece === 'banner' && s.own === own)
  // The raiders have never had a flag before.
  if (!poles.length && own === 'raider' && w.camp) for (const [x, z] of [[-3.5, -6.5], [6.5, 5.5]]) poles.push(w.raise('banner', w.camp[0] + x, w.camp[1] + z, 'flowerRed', 0, own))
  if (!poles.length) return
  for (const s of poles) {
    s.art = art
    w.changes?.structs.add(s.id)
  }
  pic.fresh = undefined
  w.changes?.pictures.add(id)
  if (by) stir(by, { fame: 5, ...(own === 'raider' ? { raid: 12 } : { karma: 2 }) })
  w.emit({ t: 'flag', by: pic.by, who: q.id, x: poles[0].x, z: poles[0].z, art: id })
  const whose = { village: '마을', port: '까마귀 항구', nomad: '대상', raider: '약탈자들' }[own]
  w.tell(`${whose} 깃발에 ${art.by}의 그림 ‘${art.title}’${josa(art.title, '이', '가')} 올랐다.`)
}
/** What somebody says about the picture on one's back, if it is worth a word. */
export function noticesCape(p: Player, q: Player): string | null {
  const o = opinion(q, p.gear.back?.make?.art)
  if (!o) return null
  const soft = q.band === 'settler' || q.band === 'nomad'
  return { love: soft ? '그 망토의 그림, 직접 넣은 거예요? 자꾸 눈이 가네요.' : '그 망토 어디서 났어? 그림이 좋은데.', fine: '망토에 그림을 넣었네. 멀리서도 알아보겠어.', cold: '망토가… 눈에 띄긴 하네.' }[o.how]
}

// ------------------------------------------------------------- pictures out in the open

/** Where one stands to look at it. */
export function before(s: Struct): [x: number, z: number] {
  const a = s.r * (Math.PI / 2)
  const d = s.piece === 'rug' ? 1.3 : s.piece === 'mural' ? 2 : 1.5
  return [s.x + Math.sin(a) * d, s.z + Math.cos(a) * d]
}
const near = (p: Player, x: number, z: number) => Math.hypot(p.x - x, p.z - z)
/** Goes to look at a picture somebody has put up outside, says a word about it, and leaves a few shells if it is worth it. */
export function admire(w: World, p: Player): boolean {
  const m = p.mind!
  if (m.gaze == null) {
    if (!w.pictures.size || w.rng() > 0.07) return false
    let best: Struct | null = null
    let bd = 62
    for (const s of w.structs.values()) {
      if (!s.art || m.saw?.includes(s.art.id) || !w.pictures.has(s.art.id)) continue
      const [x, z] = before(s)
      // What hangs indoors is nobody's business.
      if (w.roofs.has(`${tileOf(x)},${tileOf(z)}`)) continue
      const d = near(p, x, z)
      if (d < bd) [best, bd] = [s, d]
    }
    if (!best) return false
    m.gaze = best.id
    m.tries = 0
  }
  const s = w.structs.get(m.gaze)
  if (!s?.art || m.tries > 9) {
    // Not to be reached. They will hear about it from others.
    if (s?.art) recall(p, s.art.id)
    m.gaze = null
    return false
  }
  const [x, z] = before(s)
  if (near(p, x, z) > 1.2) {
    m.tries++
    w.goTo(p, x, z)
    m.wait = 0.5
    return true
  }
  m.gaze = null
  w.halt(p)
  p.dir = Math.atan2(s.x - p.x, s.z - p.z)
  m.wait = range(w.rng, 5, 8)
  const o = opinion(p, s.art.id)
  if (!o) return true
  const by = w.pictures.get(s.art.id)!.by
  const first = !m.saw?.includes(s.art.id)
  moved(w, p, s.art.id, o)
  utter(w, p, o.line, 2)
  let n = 0
  if (o.how === 'love') {
    p.act = { k: 'mime', what: 'clap', t: 0, len: 2.6 }
    // To whoever painted it, wherever they are.
    n = first && by !== p.id ? Math.min(w.count(p, 'coin'), Math.round((3 + o.score * 6) * [1, 1, 1.5, 2.4][s.art.q])) : 0
    if (n > 0) {
      w.take(p, 'coin', n)
      w.leave(s.x + (x - s.x) * 0.5, s.z + (z - s.z) * 0.5, [{ id: 'coin', n }], by)
      const title = s.art.title
      w.tell(`${p.name}${josa(p.name, '이', '가')} 당신의 그림 ‘${title}’ 앞에 조개돈 ${n}개를 놓고 갔습니다.`, { of: by })
    }
  }
  w.emit({ t: 'admired', who: p.id, by, x: s.x, z: s.z, how: o.how, n })
  return true
}

// ----------------------------------------------------------------- on their own walls

/** Both sides of every wall of the house around a place, those one sees first in front. */
function faces(w: World, x: number, z: number): [tx: number, tz: number, r: number][] {
  const key = (a: number, b: number) => `${a},${b}`
  const todo: [number, number][] = [[tileOf(x), tileOf(z)]]
  if (!w.floors.has(key(...todo[0]))) return []
  const room = new Set([key(...todo[0])])
  const out: [number, number, number][] = []
  const inner: [number, number, number][] = []
  for (const [a, b] of todo) for (let r = 0; r < 4; r++) {
    const wall = w.edges.get(edgeKey(...edgeOf(a, b, r)))
    const [c, d] = [a + [0, -1, 0, 1][r], b + [-1, 0, 1, 0][r]]
    if (!wall) {
      if (room.has(key(c, d)) || !w.floors.has(key(c, d))) continue
      room.add(key(c, d))
      todo.push([c, d])
    } else if (wall.piece === 'wall') {
      inner.push([a, b, r])
      if (!w.floors.has(key(c, d))) out.push([c, d, (r + 2) % 4])
    }
  }
  const first = [3, 2, 0, 1]
  const sorted = (l: typeof out) => l.sort((p, q) => first.indexOf(p[2]) - first.indexOf(q[2]))
  return [...sorted(out), ...sorted(inner)]
}
/** Where somebody of the island sleeps. */
const homeOf = (w: World, p: Player): [number, number] | null => {
  const b = bedOf(w, p)
  return b ? [b.x, b.z] : nightAt(w, p)
}
/** How many pictures one person has up at home. */
const FEW = 3
/** Whether somebody has a wall to hang a picture on. */
export const housed = (w: World, p: Player): boolean => {
  const at = homeOf(w, p)
  return !!at && faces(w, ...at).length > 0
}
/** Takes a painting home and puts it up where people can see it. */
export function homeward(w: World, p: Player): boolean {
  const m = p.mind!
  if (!m.hang) return false
  const art = asArt(m.hang)
  const at = homeOf(w, p)
  const mine = [...w.hangs.values()].filter((s) => s.own && s.by === p.id)
  // The one they like least makes room.
  const old = mine.length >= FEW ? mine.sort((a, b) => (opinion(p, a.art?.id)?.score ?? 0) - (opinion(p, b.art?.id)?.score ?? 0))[0] : null
  const free = at && art && w.pictures.has(art.id) ? (old ? [old.tx, old.tz, old.r] as const : faces(w, ...at).find(([a, b, r]) => {
    const [x, z] = [a * 2 + 1, b * 2 + 1]
    return !w.hangs.has(`${a},${b},${r}`) && w.stands(x, z) && !w.blocked(x, z)
  })) : null
  if (!art || !free) {
    stow(p, m.hang)
    m.hang = null
    return false
  }
  const [a, b, r] = free
  const turn = r * (Math.PI / 2)
  const [x, z] = [a * 2 + 1 + Math.sin(turn) * 0.2, b * 2 + 1 + Math.cos(turn) * 0.2]
  if (near(p, x, z) > 0.8 && m.tries++ < 8) {
    w.goTo(p, x, z)
    m.wait = 0.4
    return true
  }
  m.tries = 0
  m.hang = null
  if (old) w.remove(old, null)
  const s = w.raise('frame', a * 2 + 1, b * 2 + 1, 'oak', r, p.band === 'settler' ? 'village' : p.band)
  Object.assign(s, { by: p.id, art, born: w.now })
  w.emit({ t: 'built', id: s.id, piece: s.piece, x: s.x, y: s.y, z: s.z })
  p.dir = turn + Math.PI
  p.act = { k: 'toil', what: 'forge', t: 0, len: 2.6 }
  m.wait = 1
  recall(p, art.id)
  w.tell(`${p.name}${josa(p.name, '이', '가')} ${art.by}의 그림 ‘${art.title}’${josa(art.title, '을', '를')} 집에 걸었다.`)
  return true
}

// --------------------------------------------------------------------- without asking

/** What they may say when one is about to show them something. */
export const curious = (q: Player): string[] => (q.band === 'raider' ? ['그림? 어디 한번 보자.', '꺼내 봐. 웃기면 가만 안 둔다.']
  : /(요|니다)[.!?…]*$/.test(TASTES[q.id]?.fine ?? '') ? ['그림이요? 어디 봐요.', '직접 그린 거예요? 보여 주세요.'] : ['그림? 어디 보자.', '오, 뭘 그렸는데?', '이리 가까이 들어 봐.'])
/** Somebody has painted on a wall that is not theirs. Whoever sees it and likes it has seen nothing. */
export function daubed(w: World, p: Player, s: Struct) {
  const wall = w.edges.get(edgeKey(...edgeOf(s.tx, s.tz, s.r)))
  if (!wall?.own || !s.art) return
  const eyes = watchers(w, p).filter((q) => q.band === (wall.own === 'village' ? 'settler' : wall.own))
  const all = eyes.map((q) => ({ q, o: opinion(q, s.art!.id) }))
  for (const { q, o } of all) if (o) moved(w, q, s.art.id, o)
  const fan = all.find((e) => e.o?.how === 'love')
  if (fan) {
    fan.q.mind!.hush = 0
    utter(w, fan.q, fan.o!.line, 2)
  } else if (wall.own === 'village') crime(w, p, 'daub', null)
}
/** At dawn those who live behind a wall decide whether what is on it since last night may stay. */
export function scrub(w: World) {
  for (const s of [...w.hangs.values()]) {
    const wall = w.edges.get(edgeKey(...edgeOf(s.tx, s.tz, s.r)))
    if (s.piece !== 'mural' || s.own || wall?.own !== 'village') continue
    const lives = w.players.filter((q) => q.band === 'settler' && q.mind).map((q) => ({ q, b: bedOf(w, q) })).filter((e) => e.b).sort((a, b) => Math.hypot(a.b!.x - s.x, a.b!.z - s.z) - Math.hypot(b.b!.x - s.x, b.b!.z - s.z))[0]?.q
    if (!lives) continue
    const o = opinion(lives, s.art?.id)
    if (s.art && o?.how === 'love') {
      // It belongs to the house now.
      s.own = 'village'
      s.by = lives.id
      w.changes?.structs.add(s.id)
      w.tell(`${lives.name}의 담벼락에 밤사이 그림이 생겼다. ${lives.name}${josa(lives.name, '은', '는')} 그대로 두기로 했다.`)
    } else {
      w.remove(s, null)
      w.tell(`${lives.name}${josa(lives.name, '이', '가')} 담벼락에 그려진 ${s.art ? `그림 ‘${s.art.title}’${josa(s.art.title, '을', '를')}` : '회칠을'} 물로 씻어 냈다.`)
    }
  }
}
