// The places of the islands, and what they are called.

import { DAWN, HOLLOW, ISLETS, LIGHT, MIST_SHORE, MOON_POND, OASIS, QUAY, RED_GATE, RED_SHORE, RIBS, RING, SNOW_SHORE, SPRING, STUMPS, WHALER, FROZEN, HALL } from './lands.ts'
import { HILL, LAKE, RUINS } from './terrain.ts'
import type { LandId } from './land.ts'
import type { World } from './world.ts'

export type PlaceId =
  | 'shore' | 'coast' | 'village' | 'camp' | 'ruins' | 'lake' | 'hill' | 'birch' | 'oak' | 'pine' | 'meadow'
  | 'redShore' | 'canyon' | 'oasis' | 'dune' | 'ribs' | 'steppe' | 'mesa'
  | 'snowShore' | 'whaler' | 'snow' | 'taiga' | 'frozen' | 'spring' | 'hall' | 'ice'
  | 'quay' | 'ring' | 'light' | 'heath' | 'cove' | 'islet'
  | 'mistShore' | 'glow' | 'dusk' | 'stumps' | 'hollow' | 'pond' | 'dawn'
/** What the islands are called, and where they lie. */
export const LANDS: Record<LandId, { name: string; x: number; z: number }> = {
  home: { name: '첫 섬', x: 0, z: 0 }, red: { name: '붉은바위 섬', x: 480, z: 130 }, snow: { name: '흰숨 섬', x: -90, z: -520 }, port: { name: '까마귀 항구', x: -430, z: 250 }, mist: { name: '보라안개 섬', x: -560, z: -260 },
}
const on = (id: LandId, at: { x: number; z: number }, dx = 0, dz = 0): [number, number] => [LANDS[id].x + at.x + dx, LANDS[id].z + at.z + dz]
/** Name, first impression, and where the name stands on the map. */
export const PLACES: Record<PlaceId, { name: string; text: string; at?: [number, number] }> = {
  shore: { name: '낯선 해변', text: '파도 소리에 눈을 떴습니다', at: [6, 80] },
  coast: { name: '바람받이 해안', text: '파도가 물건을 두고 가는 곳입니다' },
  village: { name: '모닥불 마을', text: '밥 짓는 연기가 피어오릅니다' },
  camp: { name: '검은 갈퀴 야영지', text: '남의 것으로 사는 사람들입니다' },
  ruins: { name: '돌지기 폐허', text: '돌이 아직 따뜻합니다', at: [RUINS.x, RUINS.z] },
  lake: { name: '거울 호수', text: '바람이 이 앞에서 멎습니다', at: [LAKE.x, LAKE.z] },
  hill: { name: '푸른 수정 언덕', text: '바람에 쇳내가 섞여 있습니다', at: [HILL.x - 8, HILL.z + 2] },
  birch: { name: '흰나무 숲', text: '누군가 가지에 천을 묶어 두었습니다', at: [-66, 4] },
  oak: { name: '그늘숲', text: '한낮에도 어둑합니다', at: [76, -14] },
  pine: { name: '솔바람 고원', text: '곰이 다니는 길입니다', at: [-6, -58] },
  meadow: { name: '너른 들', text: '큰뿔이 풀을 뜯습니다', at: [36, 46] },
  redShore: { name: '녹슨 만', text: '모래가 벌써 뜨겁습니다', at: on('red', RED_SHORE) },
  canyon: { name: '붉은 협곡', text: '벽 사이로 바람이 웁니다', at: on('red', RED_GATE, 8, 2) },
  oasis: { name: '긴목 샘', text: '야자 그늘에 대상이 쉬어 갑니다', at: on('red', OASIS) },
  dune: { name: '우는 모래', text: '발밑에서 무언가 듣고 있습니다', at: on('red', RIBS, -44, -10) },
  ribs: { name: '모래왕의 갈비뼈', text: '모래가 고요합니다. 너무 고요합니다', at: on('red', RIBS) },
  steppe: { name: '마른 들', text: '달음새 떼가 먼지를 일으킵니다', at: on('red', { x: -62, z: 30 }) },
  mesa: { name: '넓은 상', text: '하늘에 차려 놓은 밥상 같습니다', at: on('red', { x: 20, z: -72 }) },
  snowShore: { name: '숨 얼어붙는 물가', text: '입김이 바로 눈이 됩니다', at: on('snow', SNOW_SHORE) },
  whaler: { name: '고래뼈 집', text: '굴뚝에서 연기가 납니다', at: on('snow', WHALER) },
  snow: { name: '흰 들', text: '발자국은 금세 지워집니다', at: on('snow', { x: 40, z: 2 }) },
  taiga: { name: '눈 이고 선 숲', text: '가지마다 눈이 숨을 죽이고 있습니다', at: on('snow', { x: -70, z: 6 }) },
  frozen: { name: '잠든 호수', text: '얼음 밑으로 그림자가 지나갑니다', at: on('snow', FROZEN) },
  spring: { name: '김 오르는 샘', text: '언 손가락이 풀립니다', at: on('snow', SPRING) },
  hall: { name: '흰거인의 방', text: '누군가 오래 앉아 있던 자리입니다', at: on('snow', HALL) },
  ice: { name: '푸른 얼음마루', text: '하늘이 발밑에도 있습니다', at: on('snow', { x: -50, z: -72 }) },
  quay: { name: '까마귀 부두', text: '여기에는 법이 없습니다', at: on('port', { x: (QUAY.x0 + QUAY.x1) / 2, z: 0 }) },
  ring: { name: '피모래 터', text: '돈을 거는 소리가 들립니다', at: on('port', RING) },
  light: { name: '외눈 등대', text: '불은 꺼진 적이 없다고 합니다', at: on('port', LIGHT) },
  heath: { name: '까마귀 언덕', text: '빨래와 깃발이 함께 펄럭입니다', at: on('port', { x: -34, z: 4 }) },
  cove: { name: '바람 자는 만', text: '배들이 서로 모르는 척 떠 있습니다' },
  islet: { name: '이름 없는 바위섬', text: '누가 땅을 판 자국이 있습니다', at: on('port', ISLETS[1]) },
  mistShore: { name: '메아리 없는 물가', text: '파도 소리가 등 뒤에서 뚝 그칩니다', at: on('mist', MIST_SHORE) },
  glow: { name: '숨 쉬는 숲', text: '풀잎이 천천히 밝아졌다 어두워집니다', at: on('mist', { x: -62, z: -2 }) },
  dusk: { name: '노을숲', text: '여기서는 늘 저녁입니다', at: on('mist', { x: 26, z: 50 }) },
  stumps: { name: '등걸벌', text: '누가 이 나무들을 다 베었을까요', at: on('mist', STUMPS) },
  hollow: { name: '안개 굳은 골', text: '안개가 바닥에 닿아 돌이 됩니다', at: on('mist', HOLLOW) },
  pond: { name: '달못', text: '달이 하늘보다 물에 먼저 뜹니다', at: on('mist', MOON_POND) },
  dawn: { name: '해돋이 언덕', text: '풀이 한쪽으로 누워 있습니다. 무언가 여기서 잠을 잡니다', at: on('mist', DAWN) },
}

/** What sailors call the water at some spot, or nothing on land. */
export function seaAt(w: World, x: number, z: number): string | null {
  if (w.terrain.biome(x, z) !== 'sea' || placeAt(w, x, z)) return null
  let best: LandId = 'home'
  let bd = Infinity
  for (const l of w.terrain.lands) {
    const d = Math.hypot(x - l.ox, z - l.oz)
    if (d < bd) [best, bd] = [l.id, d]
  }
  if (bd < 170) return { home: '첫 섬 앞바다', red: '녹슨 앞바다', snow: '성엣장 앞바다', port: '까마귀 앞바다', mist: '보라안개 앞바다' }[best]
  // Out of sight of any land it goes by where the wind comes from.
  if (z < -230) return '긴 겨울 바다'
  if (x > 170) return '해 뜨는 바다'
  if (x < -170) return '서쪽 큰물'
  return '이름 없는 바다'
}

/** Which of them this is. Out in the water it is none. */
export function placeAt(w: World, x: number, z: number): PlaceId | null {
  const l = w.terrain.at(x, z)
  if (l && l !== w.terrain.home) return abroad(l.id, x - l.ox, z - l.oz, w.terrain.biome(x, z))
  const near = (at: readonly [number, number] | null, r: number) => !!at && Math.hypot(x - at[0], z - at[1]) < r
  if (near(w.village, 17)) return 'village'
  if (near(w.camp, 13)) return 'camp'
  if (near([RUINS.x, RUINS.z], RUINS.r + 3)) return 'ruins'
  if (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.3) return 'lake'
  const b = w.terrain.biome(x, z)
  if (b === 'sea' || b === 'water') return null
  if (b === 'beach') return z > 60 && Math.abs(x) < 60 ? 'shore' : 'coast'
  return b === 'rock' ? 'hill' : (b as PlaceId)
}
function abroad(id: LandId, x: number, z: number, b: string): PlaceId | null {
  const by = (o: { x: number; z: number }, r: number) => Math.hypot(x - o.x, z - o.z) < r
  if (id === 'red') {
    if (b === 'sea') return null
    if (by(RIBS, 17)) return 'ribs'
    if (b === 'oasis' || b === 'water') return 'oasis'
    return b === 'beach' ? 'redShore' : (b as PlaceId)
  }
  if (id === 'snow') {
    if (b === 'sea') return null
    if (by(HALL, 18)) return 'hall'
    if (by(WHALER, 11)) return 'whaler'
    if (b === 'water' || (b === 'ice' && by(FROZEN, 30))) return 'frozen'
    return b === 'beach' ? 'snowShore' : (b as PlaceId)
  }
  if (id === 'mist') {
    if (b === 'sea') return null
    if (b === 'water' || Math.hypot((x - MOON_POND.x) / MOON_POND.rx, (z - MOON_POND.z) / MOON_POND.rz) < 1.2) return 'pond'
    return b === 'beach' ? 'mistShore' : (b as PlaceId)
  }
  if (id !== 'port') return null
  if (b === 'sea') return Math.hypot(x - 52, z) < 34 ? 'cove' : null
  if (ISLETS.some((o) => by(o, o.r + 3))) return 'islet'
  if (by(RING, RING.r + 3)) return 'ring'
  if (by(LIGHT, 10)) return 'light'
  return b === 'quay' ? 'quay' : 'heath'
}
