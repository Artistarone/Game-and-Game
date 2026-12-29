// The places of the island, and what they are called.

import { HILL, LAKE, RUINS } from './terrain.ts'
import type { World } from './world.ts'

export type PlaceId = 'shore' | 'coast' | 'village' | 'camp' | 'ruins' | 'lake' | 'hill' | 'birch' | 'oak' | 'pine' | 'meadow'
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
}

/** Which of them this is. Out in the water it is none. */
export function placeAt(w: World, x: number, z: number): PlaceId | null {
  const near = (at: readonly [number, number] | null, r: number) => !!at && Math.hypot(x - at[0], z - at[1]) < r
  if (near(w.village, 17)) return 'village'
  if (near(w.camp, 13)) return 'camp'
  if (near([RUINS.x, RUINS.z], RUINS.r + 3)) return 'ruins'
  if (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.3) return 'lake'
  const b = w.terrain.biome(x, z)
  if (b === 'sea' || b === 'water') return null
  if (b === 'beach') return z > 60 && Math.abs(x) < 60 ? 'shore' : 'coast'
  return b === 'rock' ? 'hill' : b
}
