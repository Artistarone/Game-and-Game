// Everything the world is made of: materials, recipes, buildings, creatures, writings.
// All text the player reads about things lives here, so it can be edited or translated in one place.

import type { Biome, LandId } from './land.ts'

export type SkillId = 'wood' | 'mine' | 'forage' | 'craft' | 'build' | 'cook' | 'fight' | 'bow' | 'spell' | 'tame' | 'farm' | 'fish' | 'trade' | 'sneak' | 'paint'

export const SKILLS: Record<SkillId, { name: string; job: string; how: string }> = {
  wood: { name: '벌목', job: '나무꾼', how: '나무를 벨수록 늘어납니다' },
  mine: { name: '채광', job: '광부', how: '바위를 캘수록 늘어납니다' },
  forage: { name: '채집', job: '채집꾼', how: '풀, 열매, 꽃을 거둘수록 늘어납니다' },
  craft: { name: '제작', job: '장인', how: '도구와 옷을 만들수록 늘어납니다' },
  build: { name: '건축', job: '목수', how: '집을 지을수록 늘어납니다' },
  cook: { name: '요리', job: '요리사', how: '음식을 구울수록 늘어납니다' },
  fight: { name: '무예', job: '싸움꾼', how: '날과 자루로 맞붙을수록 늘어납니다' },
  bow: { name: '활', job: '궁수', how: '화살이 맞을수록 늘어납니다' },
  spell: { name: '주술', job: '주술사', how: '지팡이의 힘을 부릴수록 늘어납니다' },
  tame: { name: '길들이기', job: '조련사', how: '짐승을 먹이고 함께 지낼수록 늘어납니다' },
  farm: { name: '농사', job: '농부', how: '심고 거둘수록 늘어납니다' },
  fish: { name: '낚시', job: '낚시꾼', how: '물고기를 낚을수록 늘어납니다' },
  trade: { name: '흥정', job: '장사꾼', how: '사고팔수록 늘어납니다' },
  sneak: { name: '밤손', job: '밤손님', how: '남몰래 집어 올수록 늘어납니다' },
  paint: { name: '그림', job: '화가', how: '그리고, 그 그림을 누가 좋아할수록 늘어납니다' },
}
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[]

/** There are no classes. What a person does most becomes what they are called. */
export function titleOf(skills: Record<SkillId, number>): string {
  let best: SkillId = 'wood'
  for (const s of SKILL_IDS) if (skills[s] > skills[best]) best = s
  const v = skills[best]
  if (v < 5) return '떠밀려온 사람'
  const rank = v < 20 ? '서툰' : v < 40 ? '손에 익은' : v < 65 ? '이름난' : v < 90 ? '뛰어난' : '전설의'
  return `${rank} ${SKILLS[best].job}`
}

export type Tag = 'wood' | 'handle' | 'head' | 'blade' | 'metal' | 'bind' | 'hide' | 'flower' | 'food' | 'fuel' | 'wall' | 'roof' | 'rug' | 'gem' | 'fish'

export interface ItemDef {
  name: string
  kind: 'mat' | 'food' | 'gear' | 'use'
  desc: string
  color: number
  tags?: Tag[]
  /** Word put in front of what is made from it. */
  adj?: string
  sharp?: number
  hard?: number
  light?: number
  /** How well it keeps the cold out, for hides. Above nothing for food that warms, below for food that cools. */
  warm?: number
  fill?: number
  heal?: number
  slot?: GearSlot
  dye?: number
}
export type GearSlot = 'hand' | 'body' | 'head' | 'back' | 'pack'
export const SLOT_NAMES: Record<GearSlot, string> = { hand: '손', body: '몸', head: '머리', back: '어깨', pack: '등' }

export const ITEMS = {
  branch: { name: '나뭇가지', kind: 'mat', color: 0x9a7350, tags: ['handle', 'fuel'], light: 0.92, adj: '나뭇가지', desc: '아무 데서나 줍는 가지. 자루로 쓸 수 있습니다.' },
  birch: { name: '자작나무', kind: 'mat', color: 0xe9d3a4, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 1.18, hard: 0.85, adj: '자작나무', desc: '가볍고 밝은 나무. 자루로 쓰면 손이 빨라집니다.' },
  oak: { name: '참나무', kind: 'mat', color: 0xb0753f, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 0.98, hard: 1.3, adj: '참나무', desc: '무겁고 단단한 나무. 자루로 쓰면 힘이 실립니다.' },
  pine: { name: '소나무', kind: 'mat', color: 0xcf9360, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 1.07, hard: 1.08, adj: '소나무', desc: '북쪽 고원의 붉은 나무. 고루 쓸 만합니다.' },
  palm: { name: '야자나무', kind: 'mat', color: 0xc4a878, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 1.1, hard: 0.92, adj: '야자나무', desc: '해변에서 자라는 결이 거친 나무.' },
  stone: { name: '돌', kind: 'mat', color: 0x9fa5a3, tags: ['head', 'wall'], sharp: 0.85, hard: 1, adj: '돌', desc: '어디에나 있는 돌. 모든 것의 시작입니다.' },
  flint: { name: '부싯돌', kind: 'mat', color: 0x656a78, tags: ['head'], sharp: 1.15, hard: 1, adj: '부싯돌', desc: '깨뜨리면 날이 서는 돌.' },
  obsidian: { name: '흑요석', kind: 'mat', color: 0x3a3048, tags: ['head', 'blade', 'gem'], sharp: 1.65, hard: 0.95, adj: '흑요석', desc: '언덕 위 검은 유리. 무엇보다 날카롭습니다. 지팡이에 물리면 불이 입니다.' },
  bone: { name: '뼈', kind: 'mat', color: 0xece4cf, tags: ['head', 'blade', 'gem'], sharp: 1.05, hard: 0.75, adj: '뼈', desc: '가볍고 뾰족합니다. 지팡이에 물리면 넋이 따릅니다.' },
  ore: { name: '구리 광석', kind: 'mat', color: 0xb0704c, desc: '붉은 줄이 든 돌. 화덕에서 녹입니다.' },
  copper: { name: '구리', kind: 'mat', color: 0xe08a4e, tags: ['head', 'blade', 'metal', 'gem'], sharp: 1.35, hard: 1.6, adj: '구리', desc: '단단하고 빛나는 금속. 지팡이에 물리면 벼락을 부릅니다.' },
  ironOre: { name: '쇠 광석', kind: 'mat', color: 0x6c5f80, desc: '묵직하고 검푸른 돌. 화덕에서 녹입니다.' },
  iron: { name: '쇠', kind: 'mat', color: 0x8f8ba4, tags: ['head', 'blade', 'metal'], sharp: 1.55, hard: 2, adj: '쇠', desc: '섬에서 가장 단단한 금속. 갑옷이 됩니다.' },
  crystal: { name: '푸른 수정', kind: 'mat', color: 0x35c3ea, tags: ['head', 'blade', 'gem'], sharp: 1.95, hard: 1.2, adj: '수정', desc: '가장 높은 곳에서 스스로 빛나는 돌. 지팡이에 물리면 서리가 내립니다.' },
  star: { name: '별돌', kind: 'mat', color: 0xffc46a, tags: ['head', 'blade', 'gem'], sharp: 2.3, hard: 2.1, adj: '별돌', desc: '돌지기의 가슴에서 나온 돌. 하늘에서 떨어졌다고도 합니다.' },
  sandstone: { name: '사암', kind: 'mat', color: 0xd98a5a, tags: ['head', 'wall'], sharp: 0.8, hard: 1.05, adj: '사암', desc: '붉은 섬의 돌. 벽으로 쌓으면 한낮에도 서늘합니다.' },
  sulfur: { name: '유황', kind: 'mat', color: 0xe9d13f, desc: '노란 가루. 불을 만나면 성을 냅니다.' },
  goldOre: { name: '금 광석', kind: 'mat', color: 0xd9a441, desc: '붉은 바위에 박힌 노란 줄. 화덕에서 녹입니다.' },
  gold: { name: '금', kind: 'mat', color: 0xffc93c, tags: ['head', 'blade', 'metal'], sharp: 1.3, hard: 1.35, adj: '황금', desc: '무르지만 눈부십니다. 누구나 값을 쳐줍니다.' },
  sting: { name: '독침', kind: 'mat', color: 0x7c2f4a, tags: ['head', 'blade'], sharp: 1.75, hard: 0.85, adj: '독침', desc: '아직 독이 남아 있습니다. 날로 쓰면 벤 자리가 오래 아픕니다.' },
  wormTooth: { name: '모래왕 이빨', kind: 'mat', color: 0xf0d8b0, tags: ['head', 'blade'], sharp: 2.25, hard: 2, adj: '모래왕', desc: '팔뚝만 한 이빨. 바위를 씹던 것입니다.' },
  spruce: { name: '눈소나무', kind: 'mat', color: 0xb7bdd6, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 1.03, hard: 1.24, adj: '눈소나무', desc: '추위에 결이 촘촘해진 흰 나무.' },
  ice: { name: '얼음', kind: 'mat', color: 0xbfe2fa, tags: ['head', 'wall'], sharp: 1.3, hard: 0.6, adj: '얼음', desc: '눈섬의 얼음은 녹지 않습니다. 벽으로 쌓으면 빛이 비칩니다.' },
  frostOre: { name: '서리쇠 광석', kind: 'mat', color: 0x7f92c8, desc: '손이 달라붙을 만큼 찬 돌. 화덕에서 녹입니다.' },
  frostIron: { name: '서리쇠', kind: 'mat', color: 0xa6c3ea, tags: ['head', 'blade', 'metal'], sharp: 1.8, hard: 2.4, adj: '서리쇠', desc: '불에 달궈도 차가운 쇠. 아는 금속 가운데 가장 단단합니다.' },
  ivory: { name: '상아', kind: 'mat', color: 0xf6ead2, tags: ['head', 'blade'], sharp: 1.5, hard: 1.5, adj: '상아', desc: '크고 흰 엄니. 묵직하고 매끈합니다.' },
  frostHeart: { name: '서리심장', kind: 'mat', color: 0x8fe6ff, tags: ['head', 'blade', 'gem'], sharp: 2.4, hard: 2.1, adj: '서리심장', desc: '흰거인의 가슴에서 아직도 뛰는 얼음. 지팡이에 물리면 겨울을 부릅니다.' },
  sharkTooth: { name: '상어 이빨', kind: 'mat', color: 0xf1ede2, tags: ['head', 'blade'], sharp: 1.7, hard: 1, adj: '상어 이빨', desc: '톱니가 선 세모꼴 이빨.' },
  coral: { name: '산호', kind: 'mat', color: 0xff7a7a, tags: ['gem', 'head'], sharp: 1.35, hard: 0.9, adj: '산호', desc: '얕은 바다 밑에서 자라는 붉은 가지. 지팡이에 물리면 넋이 따릅니다.' },
  moonwood: { name: '달나무', kind: 'mat', color: 0xb9b4e6, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 1.26, hard: 1, adj: '달나무', desc: '속까지 푸르스름한 나무. 자루로 쓰면 아무것도 들지 않은 것 같습니다.' },
  duskwood: { name: '노을나무', kind: 'mat', color: 0xd05a44, tags: ['wood', 'handle', 'fuel', 'wall', 'roof'], light: 0.94, hard: 1.5, adj: '노을나무', desc: '베면 속이 노을처럼 붉습니다. 무겁고 질깁니다.' },
  heartwood: { name: '등걸심', kind: 'mat', color: 0xf06a4a, tags: ['handle'], light: 1.2, hard: 1.75, adj: '등걸심', desc: '걸어 다니던 그루터기의 속. 쥐고 있으면 아직도 조금씩 움직입니다.' },
  moonstone: { name: '달수정', kind: 'mat', color: 0xcfc6ff, tags: ['head', 'blade', 'gem'], sharp: 2.05, hard: 1.3, adj: '달수정', desc: '안개가 굳은 돌. 밤이면 안쪽이 밝습니다. 지팡이에 물리면 안개를 부립니다.' },
  sunhorn: { name: '해뿔', kind: 'mat', color: 0xffd98a, tags: ['head', 'blade', 'gem'], sharp: 2.5, hard: 2.2, adj: '해뿔', desc: '해를 받치던 뿔. 손에 쥐면 새벽처럼 따뜻합니다. 지팡이에 물리면 작은 해가 뜹니다.' },
  ambergris: { name: '용연향', kind: 'mat', color: 0xd8c9a8, desc: '섬고래가 두고 간 것. 냄새를 맡으면 바다가 보입니다. 아주 비쌉니다.' },
  fiber: { name: '풀섬유', kind: 'mat', color: 0xb7c069, tags: ['bind', 'roof', 'rug'], adj: '짚', desc: '질긴 풀을 비벼 꼰 끈.' },
  hideRabbit: { name: '토끼 가죽', kind: 'mat', color: 0xd8bf9c, tags: ['hide', 'rug'], hard: 0.6, warm: 0.9, adj: '토끼 가죽', desc: '부드럽지만 얇습니다.' },
  hideDeer: { name: '사슴 가죽', kind: 'mat', color: 0xbd8450, tags: ['hide', 'rug'], hard: 0.95, warm: 0.8, adj: '사슴 가죽', desc: '질기고 가볍습니다.' },
  hideBoar: { name: '멧돼지 가죽', kind: 'mat', color: 0x6d5243, tags: ['hide', 'rug'], hard: 1.35, warm: 1, adj: '멧돼지 가죽', desc: '두껍고 뻣뻣합니다.' },
  hideWolf: { name: '늑대 가죽', kind: 'mat', color: 0x6a5a5c, tags: ['hide', 'rug'], hard: 1.2, warm: 1.4, adj: '늑대 가죽', desc: '검은 털이 빽빽합니다.' },
  hideBear: { name: '곰 가죽', kind: 'mat', color: 0x5a3c2e, tags: ['hide', 'rug'], hard: 1.65, warm: 1.8, adj: '곰', desc: '주먹도 칼날도 파묻히는 두꺼운 털.' },
  hideMoose: { name: '큰뿔 가죽', kind: 'mat', color: 0x4a3a40, tags: ['hide', 'rug'], hard: 1.5, warm: 1.5, adj: '큰뿔', desc: '검고 두꺼운 털. 아주 질깁니다.' },
  hideScorp: { name: '전갈 껍질', kind: 'mat', color: 0x8a3b34, tags: ['hide'], hard: 1.8, warm: 0.1, adj: '전갈', desc: '붉은 갑옷 조각. 칼이 미끄러집니다.' },
  feather: { name: '달음새 깃', kind: 'mat', color: 0xe07a3e, tags: ['hide', 'rug'], hard: 0.55, warm: 1.1, adj: '깃털', desc: '바람보다 빠른 새의 깃. 옷으로 엮습니다.' },
  hideFrost: { name: '서리늑대 가죽', kind: 'mat', color: 0xcdd5ea, tags: ['hide', 'rug'], hard: 1.3, warm: 1.7, adj: '서리늑대', desc: '눈보라 속에서도 식지 않는 흰 털.' },
  hideSeal: { name: '바다표범 가죽', kind: 'mat', color: 0x7d8799, tags: ['hide', 'rug'], hard: 1.1, warm: 1.5, adj: '바다표범', desc: '물이 배지 않습니다. 입고 헤엄치면 숨이 오래갑니다.' },
  hideMammoth: { name: '털코끼리 가죽', kind: 'mat', color: 0x7a4f3a, tags: ['hide', 'rug'], hard: 1.7, warm: 2.3, adj: '털코끼리', desc: '손이 다 들어가도록 깊은 털. 이보다 따뜻한 것은 없습니다.' },
  hideFox: { name: '불꼬리 털', kind: 'mat', color: 0xf08a4a, tags: ['hide', 'rug'], hard: 0.9, warm: 1.6, adj: '불꼬리', desc: '어두운 곳에서도 꺼지지 않는 털.' },
  hideShark: { name: '상어 가죽', kind: 'mat', color: 0x5f7a92, tags: ['hide'], hard: 1.45, warm: 0.5, adj: '상어', desc: '한쪽으로는 매끈하고 반대쪽으로는 줄 같습니다. 물속에서 힘을 덜어 줍니다.' },
  berry: { name: '산딸기', kind: 'food', color: 0xd9364f, tags: ['food'], fill: 6, heal: 4, adj: '산딸기', desc: '새콤합니다.' },
  mushroom: { name: '버섯', kind: 'food', color: 0xd98d5f, tags: ['food'], fill: 8, heal: 2, adj: '버섯', desc: '숲 그늘에서 자랍니다.' },
  coconut: { name: '야자열매', kind: 'food', color: 0x8a5f3c, tags: ['food'], fill: 12, heal: 5, warm: -26, adj: '야자', desc: '시원한 물이 들어 있습니다. 더울 때 좋습니다.' },
  meat: { name: '생고기', kind: 'food', color: 0xd4626a, tags: ['food'], fill: 6, heal: 0, adj: '고기', desc: '불에 구우면 훨씬 낫습니다.' },
  skewer: { name: '꼬치', kind: 'food', color: 0xb5713c, desc: '무엇을 꽂느냐에 따라 달라집니다.' },
  barley: { name: '보리', kind: 'mat', color: 0xe8c057, adj: '보리', desc: '한 줌 심으면 한 아름이 됩니다. 불 곁에서 빵이 됩니다.' },
  pumpkin: { name: '호박', kind: 'food', color: 0xea8430, tags: ['food'], fill: 14, heal: 4, adj: '호박', desc: '묵직하고 답니다. 하나를 심으면 덩굴이 뻗습니다.' },
  carp: { name: '붕어', kind: 'food', color: 0xb58d4c, tags: ['food', 'fish'], fill: 7, heal: 3, adj: '붕어', desc: '호수 바닥을 뒤지고 다니는 고기.' },
  sweetfish: { name: '은어', kind: 'food', color: 0xa9cbb8, tags: ['food', 'fish'], fill: 8, heal: 6, adj: '은어', desc: '맑은 물에만 삽니다. 동틀 녘과 해 질 녘에 잘 뭅니다.' },
  bream: { name: '도미', kind: 'food', color: 0xe4746a, tags: ['food', 'fish'], fill: 12, heal: 7, adj: '도미', desc: '물이 차오를 때 바닷가로 오는 붉은 고기.' },
  squid: { name: '오징어', kind: 'food', color: 0xe6c3c6, tags: ['food', 'fish'], fill: 9, heal: 5, adj: '오징어', desc: '밤바다에서 올라옵니다.' },
  moonfish: { name: '달고기', kind: 'food', color: 0xbfe0ff, tags: ['food', 'fish'], fill: 16, heal: 22, adj: '달고기', desc: '달빛이 밴 듯 빛나는 고기. 본 사람이 드뭅니다.' },
  tuna: { name: '다랑어', kind: 'food', color: 0x4a6a9a, tags: ['food', 'fish'], fill: 18, heal: 9, adj: '다랑어', desc: '깊은 바다를 쉬지 않고 달리는 고기.' },
  swordfish: { name: '청새치', kind: 'food', color: 0x3f7fc0, tags: ['food', 'fish'], fill: 22, heal: 12, adj: '청새치', desc: '긴 창을 달고 물 위로 솟구칩니다. 배 위에서만 낚입니다.' },
  crab: { name: '게', kind: 'food', color: 0xe05a3a, tags: ['food', 'fish'], fill: 10, heal: 8, adj: '게', desc: '껍데기째 구우면 바다가 통째로 익습니다.' },
  cactus: { name: '선인장', kind: 'food', color: 0x5fa35a, tags: ['food'], fill: 7, heal: 5, warm: -34, adj: '선인장', desc: '가시를 털면 물이 가득합니다. 먹으면 몸이 식습니다.' },
  date: { name: '대추야자', kind: 'food', color: 0xa05a2c, tags: ['food'], fill: 13, heal: 6, adj: '대추야자', desc: '햇볕을 오래 머금은 단맛.' },
  snowberry: { name: '눈딸기', kind: 'food', color: 0x8fc4ff, tags: ['food'], fill: 6, heal: 9, adj: '눈딸기', desc: '얼어도 달고, 씹으면 속이 환합니다.' },
  nut: { name: '은행', kind: 'food', color: 0xf2cf5a, tags: ['food'], fill: 8, heal: 7, adj: '은행', desc: '냄새는 고약해도 구우면 고소합니다.' },
  glowcap: { name: '빛버섯', kind: 'food', color: 0x4fd6ff, tags: ['food'], fill: 5, heal: 3, adj: '빛버섯', desc: '먹으면 한동안 몸에서 빛이 납니다. 그 빛을 싫어하는 것이 있습니다.' },
  bread: { name: '보리빵', kind: 'food', color: 0xc98a45, fill: 30, heal: 12, desc: '갓 구우면 집 밖까지 냄새가 납니다.' },
  stew: { name: '스튜', kind: 'food', color: 0xb8622f, warm: 45, desc: '세 가지가 한 솥에서 어우러집니다. 오래 든든하고 몸이 데워집니다.' },
  pearl: { name: '진주', kind: 'mat', color: 0xf7efe9, desc: '조개가 오래 품은 빛. 누구나 값을 쳐줍니다.' },
  coin: { name: '조개돈', kind: 'mat', color: 0xf2d3a0, desc: '섬사람들이 돈으로 쓰는 반들반들한 조개.' },
  flowerRed: { name: '붉은 꽃', kind: 'mat', color: 0xe2483d, tags: ['flower'], dye: 0xd64a3c, adj: '붉은', desc: '붉은 물이 듭니다.' },
  flowerBlue: { name: '푸른 꽃', kind: 'mat', color: 0x4d7fe0, tags: ['flower'], dye: 0x3f6fc4, adj: '푸른', desc: '푸른 물이 듭니다.' },
  flowerYellow: { name: '노란 꽃', kind: 'mat', color: 0xf3c12f, tags: ['flower'], dye: 0xe9b22e, adj: '노란', desc: '노란 물이 듭니다.' },
  flowerMoon: { name: '달맞이꽃', kind: 'mat', color: 0xb9d4ff, tags: ['flower'], dye: 0xa9b6ff, adj: '달빛', desc: '밤에만 꽃잎을 엽니다. 달빛 물이 듭니다.' },
  dyeRed: { name: '붉은 염료', kind: 'use', color: 0xd64a3c, dye: 0xd64a3c, desc: '입은 옷을 물들입니다.' },
  dyeBlue: { name: '푸른 염료', kind: 'use', color: 0x3f6fc4, dye: 0x3f6fc4, desc: '입은 옷을 물들입니다.' },
  dyeYellow: { name: '노란 염료', kind: 'use', color: 0xe9b22e, dye: 0xe9b22e, desc: '입은 옷을 물들입니다.' },
  dyeWhite: { name: '흰 염료', kind: 'use', color: 0xf3f0e6, dye: 0xf3f0e6, desc: '바다가 가져다준 빛깔. 섬에서는 구할 수 없습니다.' },
  dyeInk: { name: '먹빛 염료', kind: 'use', color: 0x2c3038, dye: 0x343944, desc: '바다가 가져다준 빛깔. 섬에서는 구할 수 없습니다.' },
  dyeJade: { name: '비취 염료', kind: 'use', color: 0x2fa58c, dye: 0x2fa58c, desc: '바다가 가져다준 빛깔. 섬에서는 구할 수 없습니다.' },
  dyeMoon: { name: '달빛 염료', kind: 'use', color: 0xa9b6ff, dye: 0xa9b6ff, desc: '물들인 옷이 어두운 곳에서 은은하게 빛납니다.' },
  firepot: { name: '불항아리', kind: 'use', color: 0xe8743a, desc: '보는 쪽으로 던집니다. 터진 자리는 물 위에서도 탑니다. 배에서는 멀리 쏘아 보냅니다.' },
  chart: { name: '보물 지도', kind: 'use', color: 0xe8cf9a, desc: '누군가 표시를 해 두었습니다. 펼치면 그 자리가 지도에 새겨집니다.' },
  lock: { name: '자물쇠', kind: 'use', color: 0x8f8ba4, desc: '상자를 열고 채웁니다. 단단한 쇠일수록 오래 버팁니다.' },
  wire: { name: '곁쇠', kind: 'use', color: 0x9fa5a3, desc: '남의 자물쇠를 따는 가는 쇠. 서두르면 부러집니다.' },
  painting: { name: '그림', kind: 'use', color: 0xe9d9b6, desc: '액자나 이젤에 걸고, 팔고, 선물합니다. 좋아하는 사람은 저마다 다릅니다.' },
  bandage: { name: '풀 붕대', kind: 'use', color: 0xdfe3b8, heal: 40, desc: '감고 있으면 상처가 서서히 아뭅니다.' },
  axe: { name: '도끼', kind: 'gear', color: 0x9fa5a3, slot: 'hand', desc: '나무를 벱니다.' },
  pick: { name: '곡괭이', kind: 'gear', color: 0x9fa5a3, slot: 'hand', desc: '바위를 캡니다.' },
  spear: { name: '창', kind: 'gear', color: 0x9fa5a3, slot: 'hand', desc: '멀리서 찌릅니다.' },
  sword: { name: '검', kind: 'gear', color: 0x8f8ba4, slot: 'hand', desc: '고르게 잘 듭니다.' },
  twin: { name: '쌍검', kind: 'gear', color: 0x35c3ea, slot: 'hand', desc: '두 손에 하나씩. 쉬지 않고 벱니다.' },
  hammer: { name: '큰망치', kind: 'gear', color: 0x9fa5a3, slot: 'hand', desc: '느리지만 한 번에 무너뜨립니다.' },
  bow: { name: '활', kind: 'gear', color: 0xb0753f, slot: 'hand', desc: '닿지 않는 곳에서 싸웁니다.' },
  staff: { name: '지팡이', kind: 'gear', color: 0x35c3ea, slot: 'hand', desc: '무엇을 물렸느냐에 따라 부르는 힘이 다릅니다.' },
  torch: { name: '횃불', kind: 'gear', color: 0xffa03c, slot: 'hand', desc: '들고 있으면 밝고, 늑대가 꺼립니다.' },
  rod: { name: '낚싯대', kind: 'gear', color: 0x9a7350, slot: 'hand', desc: '들고 물을 누르면 줄을 던집니다. 찌가 잠기면 바로 당기세요.' },
  grass: { name: '풀옷', kind: 'gear', color: 0xb7c069, slot: 'body', desc: '없는 것보다는 낫습니다.' },
  leather: { name: '옷', kind: 'gear', color: 0xbd8450, slot: 'body', desc: '가죽에 따라 단단함이 달라집니다.' },
  fur: { name: '털가죽 갑옷', kind: 'gear', color: 0x6a5a5c, slot: 'body', desc: '털과 뼈를 두른 산사람의 차림.' },
  plate: { name: '판금 갑옷', kind: 'gear', color: 0x8f8ba4, slot: 'body', desc: '온몸을 쇠로 감쌉니다. 염료를 쓰면 쇠에 빛깔이 입혀집니다.' },
  hat: { name: '밀짚모자', kind: 'gear', color: 0xe3c878, slot: 'head', desc: '햇볕을 가려 배가 천천히 고파집니다.' },
  hood: { name: '두건', kind: 'gear', color: 0xbd8450, slot: 'head', desc: '머리를 지켜 줍니다.' },
  skull: { name: '뿔 투구', kind: 'gear', color: 0xece4cf, slot: 'head', desc: '커다란 뿔이 달린 해골을 눌러씁니다.' },
  helm: { name: '투구', kind: 'gear', color: 0x8f8ba4, slot: 'head', desc: '얼굴까지 가립니다. 염료를 쓰면 깃털이 물듭니다.' },
  crown: { name: '해뿔 관', kind: 'gear', color: 0xffd98a, slot: 'head', desc: '쓰면 이마 위에 해가 뜹니다. 짐승이 놀라지 않습니다.' },
  cape: { name: '망토', kind: 'gear', color: 0x6a5a5c, slot: 'back', desc: '바람에 날립니다.' },
  pack: { name: '배낭', kind: 'gear', color: 0xbd8450, slot: 'pack', desc: '가방이 여덟 칸 늘어납니다.' },
} satisfies Record<string, ItemDef>
export type ItemId = keyof typeof ITEMS
export const item = (id: ItemId): ItemDef => ITEMS[id]
export const STACK_MAX = 99
/** How many lie in one slot. Shells take no room. */
export const stackMax = (id: ItemId) => (id === 'coin' ? 999 : STACK_MAX)

export const QUALITY = ['거친', '', '뛰어난', '걸작'] as const
const Q_MUL = [0.88, 1, 1.18, 1.45]

/** What sets one crafted thing apart from another. */
export interface Make {
  parts: ItemId[]
  q: number
  by: string
  dye?: number
  /** Where the cross on a chart is. */
  at?: [number, number]
  /** The drawing on it, what it is called, and which one after the first this is. */
  art?: string
  title?: string
  no?: number
}
export interface Stack {
  id: ItemId
  n: number
  make?: Make
}

export type Station = 'fire' | 'bench' | 'furnace'
export const STATION_NAMES: Record<Station, string> = { fire: '모닥불', bench: '작업대', furnace: '화덕' }
export interface RecipeSlot {
  label: string
  tag?: Tag
  id?: ItemId
  n: number
}
export interface Recipe {
  id: string
  out: ItemId
  n?: number
  group: string
  station?: Station
  skill: 'craft' | 'cook'
  time: number
  slots: RecipeSlot[]
}
export const RECIPES: Recipe[] = [
  { id: 'axe', out: 'axe', group: '도구', skill: 'craft', time: 1.6, slots: [{ label: '날', tag: 'head', n: 1 }, { label: '자루', tag: 'handle', n: 1 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'pick', out: 'pick', group: '도구', skill: 'craft', time: 1.6, slots: [{ label: '날', tag: 'head', n: 2 }, { label: '자루', tag: 'handle', n: 1 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'spear', out: 'spear', group: '무기', skill: 'craft', time: 1.6, slots: [{ label: '날', tag: 'head', n: 1 }, { label: '자루', tag: 'handle', n: 2 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'sword', out: 'sword', group: '무기', skill: 'craft', station: 'bench', time: 2, slots: [{ label: '날', tag: 'blade', n: 3 }, { label: '자루', tag: 'handle', n: 1 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'twin', out: 'twin', group: '무기', skill: 'craft', station: 'bench', time: 2.4, slots: [{ label: '날', tag: 'blade', n: 5 }, { label: '자루', tag: 'handle', n: 2 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'hammer', out: 'hammer', group: '무기', skill: 'craft', time: 2, slots: [{ label: '머리', tag: 'head', n: 5 }, { label: '자루', tag: 'handle', n: 2 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'bow', out: 'bow', group: '무기', skill: 'craft', time: 1.8, slots: [{ label: '활대', tag: 'wood', n: 3 }, { label: '촉', tag: 'head', n: 2 }, { label: '시위', tag: 'bind', n: 5 }] },
  { id: 'staff', out: 'staff', group: '무기', skill: 'craft', station: 'bench', time: 2.4, slots: [{ label: '돌', tag: 'gem', n: 2 }, { label: '자루', tag: 'handle', n: 2 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'torch', out: 'torch', group: '도구', skill: 'craft', time: 1, slots: [{ label: '자루', tag: 'handle', n: 1 }, { label: '심지', tag: 'bind', n: 3 }] },
  { id: 'rod', out: 'rod', group: '도구', skill: 'craft', time: 1.6, slots: [{ label: '대', tag: 'handle', n: 2 }, { label: '줄', tag: 'bind', n: 5 }] },
  { id: 'firepot', out: 'firepot', n: 3, group: '도구', skill: 'craft', time: 1.6, slots: [{ label: '유황', id: 'sulfur', n: 2 }, { label: '심지', tag: 'bind', n: 2 }, { label: '그릇', tag: 'head', n: 1 }] },
  { id: 'lock', out: 'lock', group: '도구', skill: 'craft', station: 'bench', time: 2, slots: [{ label: '몸통', tag: 'metal', n: 2 }, { label: '걸쇠', tag: 'metal', n: 1 }] },
  { id: 'wire', out: 'wire', n: 3, group: '도구', skill: 'craft', time: 1.4, slots: [{ label: '가는 쇠', tag: 'metal', n: 1 }] },
  { id: 'bandage', out: 'bandage', group: '도구', skill: 'craft', time: 1, slots: [{ label: '천', tag: 'bind', n: 4 }] },
  { id: 'grass', out: 'grass', group: '옷', skill: 'craft', time: 1.8, slots: [{ label: '엮을 풀', tag: 'bind', n: 8 }] },
  { id: 'hat', out: 'hat', group: '옷', skill: 'craft', time: 1.6, slots: [{ label: '엮을 풀', tag: 'bind', n: 6 }] },
  { id: 'leather', out: 'leather', group: '옷', skill: 'craft', station: 'bench', time: 2.2, slots: [{ label: '가죽', tag: 'hide', n: 3 }, { label: '실', tag: 'bind', n: 3 }] },
  { id: 'hood', out: 'hood', group: '옷', skill: 'craft', station: 'bench', time: 1.8, slots: [{ label: '가죽', tag: 'hide', n: 2 }, { label: '실', tag: 'bind', n: 2 }] },
  { id: 'fur', out: 'fur', group: '갑옷', skill: 'craft', station: 'bench', time: 2.6, slots: [{ label: '털가죽', tag: 'hide', n: 4 }, { label: '뼈', id: 'bone', n: 3 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'skull', out: 'skull', group: '갑옷', skill: 'craft', station: 'bench', time: 2, slots: [{ label: '털가죽', tag: 'hide', n: 1 }, { label: '뼈', id: 'bone', n: 4 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'plate', out: 'plate', group: '갑옷', skill: 'craft', station: 'bench', time: 3.2, slots: [{ label: '금속', tag: 'metal', n: 6 }, { label: '안감', tag: 'hide', n: 2 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'helm', out: 'helm', group: '갑옷', skill: 'craft', station: 'bench', time: 2.4, slots: [{ label: '금속', tag: 'metal', n: 3 }, { label: '안감', tag: 'hide', n: 1 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'crown', out: 'crown', group: '갑옷', skill: 'craft', station: 'bench', time: 3, slots: [{ label: '뿔', id: 'sunhorn', n: 2 }, { label: '안감', tag: 'hide', n: 1 }, { label: '끈', tag: 'bind', n: 2 }] },
  { id: 'cape', out: 'cape', group: '옷', skill: 'craft', station: 'bench', time: 2, slots: [{ label: '가죽', tag: 'hide', n: 2 }, { label: '실', tag: 'bind', n: 2 }] },
  { id: 'pack', out: 'pack', group: '옷', skill: 'craft', time: 2, slots: [{ label: '가죽', tag: 'hide', n: 2 }, { label: '끈', tag: 'bind', n: 4 }] },
  { id: 'dye', out: 'dyeRed', group: '염료', skill: 'craft', time: 1.2, slots: [{ label: '꽃', tag: 'flower', n: 3 }] },
  { id: 'skewer', out: 'skewer', group: '요리', skill: 'cook', station: 'fire', time: 1.8, slots: [{ label: '첫 재료', tag: 'food', n: 1 }, { label: '둘째 재료', tag: 'food', n: 1 }] },
  { id: 'bread', out: 'bread', n: 2, group: '요리', skill: 'cook', station: 'fire', time: 2, slots: [{ label: '보리', id: 'barley', n: 3 }] },
  { id: 'stew', out: 'stew', group: '요리', skill: 'cook', station: 'fire', time: 2.6, slots: [{ label: '첫 재료', tag: 'food', n: 1 }, { label: '둘째 재료', tag: 'food', n: 1 }, { label: '셋째 재료', tag: 'food', n: 1 }] },
  { id: 'copper', out: 'copper', group: '제련', skill: 'craft', station: 'furnace', time: 2.4, slots: [{ label: '광석', id: 'ore', n: 2 }, { label: '땔감', tag: 'fuel', n: 1 }] },
  { id: 'iron', out: 'iron', group: '제련', skill: 'craft', station: 'furnace', time: 2.8, slots: [{ label: '광석', id: 'ironOre', n: 2 }, { label: '땔감', tag: 'fuel', n: 2 }] },
  { id: 'gold', out: 'gold', group: '제련', skill: 'craft', station: 'furnace', time: 2.4, slots: [{ label: '광석', id: 'goldOre', n: 2 }, { label: '땔감', tag: 'fuel', n: 1 }] },
  { id: 'frostIron', out: 'frostIron', group: '제련', skill: 'craft', station: 'furnace', time: 3.2, slots: [{ label: '광석', id: 'frostOre', n: 2 }, { label: '땔감', tag: 'fuel', n: 3 }] },
]

/** Food that keeps the taste of what went into it. */
export const DISHES: ItemId[] = ['skewer', 'stew']
/** What can be put in the ground: days until it is ripe, and how much comes back. */
export const CROPS: Partial<Record<ItemId, { days: number; n: [number, number] }>> = {
  barley: { days: 1, n: [3, 5] }, pumpkin: { days: 1.5, n: [2, 3] }, berry: { days: 0.9, n: [4, 6] }, mushroom: { days: 0.8, n: [3, 4] }, fiber: { days: 0.7, n: [4, 6] },
  glowcap: { days: 1.2, n: [2, 3] }, flowerMoon: { days: 1.2, n: [2, 3] },
  flowerRed: { days: 0.9, n: [2, 4] }, flowerYellow: { days: 0.9, n: [2, 4] }, flowerBlue: { days: 0.9, n: [2, 4] },
}

/** Name shown for a stack, built from what it was made of. */
export function nameOf(s: Pick<Stack, 'id' | 'make'>): string {
  const base = item(s.id)
  if (!s.make) return base.name
  const p = s.make.parts
  if (s.id === 'painting') return `그림 ‘${s.make.title ?? ''}’`
  if (s.id === 'skewer') {
    const a = item(p[0]).adj
    const b = item(p[1]).adj
    return a === b ? `${a} 꼬치` : `${a} ${b} 꼬치`
  }
  if (s.id === 'stew') return `${[...new Set(p.map((q) => item(q).adj))].slice(0, 2).join(' ')} 스튜`
  const adj = ['axe', 'pick', 'spear', 'sword', 'twin', 'hammer', 'bow', 'staff', 'leather', 'fur', 'plate', 'helm', 'hood', 'cape', 'pack', 'lock'].includes(s.id) ? item(p[0]).adj + ' ' : ''
  const q = QUALITY[s.make.q]
  return `${q ? q + ' ' : ''}${adj}${base.name}`
}

export interface Stats {
  chop?: number
  mine?: number
  dmg?: number
  reach?: number
  speed?: number
  armor?: number
  /** Life added by what one wears. */
  life?: number
  slots?: number
  fill?: number
  heal?: number
  glow?: boolean
  /** Keeps the cold out. */
  warm?: number
  /** Keeps the sun off. */
  shade?: number
  /** How long a lock holds out. */
  hold?: number
}
export const STAT_NAMES: Partial<Record<keyof Stats, string>> = {
  chop: '벌목', mine: '채광', dmg: '위력', reach: '길이', speed: '빠르기', armor: '방어', life: '체력', warm: '보온', shade: '그늘', slots: '칸', fill: '포만', heal: '회복', hold: '버팀',
}
export function statsOf(s: Pick<Stack, 'id' | 'make'>): Stats {
  const d = item(s.id)
  if (!s.make || s.id === 'chart' || s.id === 'painting') return d.kind === 'food' || d.heal ? { fill: d.fill, heal: d.heal } : {}
  const q = Q_MUL[s.make.q]
  const [a, b, c] = s.make.parts.map(item)
  const force = b?.hard ? 0.55 + b.hard * 0.45 : 0.92
  const speed = b?.light ?? 1
  switch (s.id) {
    case 'axe': return { chop: 10 * a.sharp! * force * q, dmg: 9 * a.sharp! * force * q, speed, reach: 1.5 }
    case 'pick': return { mine: 10 * a.hard! * force * q, dmg: 7 * a.hard! * force * q, speed: speed * 0.95, reach: 1.5 }
    case 'spear': return { dmg: 13 * a.sharp! * force * q, speed: speed * 0.95, reach: 2.5 }
    case 'sword': return { dmg: 14 * a.sharp! * force * q, speed: speed * 1.08, reach: 1.75 }
    case 'twin': return { dmg: 11.5 * a.sharp! * force * q, speed: speed * 1.42, reach: 1.65 }
    case 'hammer': return { dmg: 23 * a.hard! * force * q, speed: speed * 0.66, reach: 1.95, mine: 5 * a.hard! * force * q }
    case 'bow': return { dmg: 13 * s.make.parts.map(item)[1].sharp! ** 0.8 * (0.55 + a.hard! * 0.45) * q, speed: 0.92 * (a.light ?? 1), reach: 10.5 }
    case 'staff': return { dmg: 13 * a.sharp! ** 0.85 * q, speed: speed * 0.9, reach: 9 }
    case 'torch': return { dmg: 6, speed: 1, reach: 1.5, glow: true }
    case 'rod': return { dmg: 4, speed: 1, reach: 1.9 }
    case 'grass': return { armor: 2 * q, shade: 10 }
    case 'leather': return { armor: 7 * a.hard! * q, life: 10, warm: 14 * (a.warm ?? 0.8), shade: 6 }
    case 'fur': return { armor: 9 * a.hard! * q, life: 25, warm: 30 * (a.warm ?? 0.8) }
    case 'plate': return { armor: 13 * a.hard! * q, life: 40 }
    case 'helm': return { armor: 5 * a.hard! * q, life: 10 }
    case 'skull': return { armor: 5 * q, life: 10, warm: 7 * (a.warm ?? 0.8) }
    case 'crown': return { armor: 7 * q, life: 30, warm: 12, glow: true }
    case 'hat': return { shade: 26 }
    case 'hood': return { armor: 3 * a.hard! * q, warm: 9 * (a.warm ?? 0.8), shade: 10 }
    case 'cape': return { armor: 2 * a.hard! * q, warm: 12 * (a.warm ?? 0.8), shade: 14 }
    case 'pack': return { slots: 8 }
    case 'lock': return { hold: (a.hard! * 0.75 + b.hard! * 0.35) * q }
    case 'skewer': {
      const m = 1.9 * q
      return { fill: (a.fill! + b.fill!) * m, heal: (a.heal! + b.heal! + 6) * m }
    }
    case 'stew': {
      const m = 2.1 * q
      return { fill: (a.fill! + b.fill! + (c?.fill ?? 0)) * m, heal: (a.heal! + b.heal! + (c?.heal ?? 0) + 10) * m }
    }
    default: return {}
  }
}

export type PieceId =
  | 'raft' | 'sail' | 'dock'
  | 'floor' | 'wall' | 'window' | 'door' | 'roof' | 'fence'
  | 'campfire' | 'bench' | 'furnace' | 'chest' | 'bed' | 'lamp' | 'table' | 'chair' | 'rug' | 'pot' | 'banner' | 'tent'
  | 'plot' | 'stall' | 'sign' | 'moonlamp'
  | 'easel' | 'frame' | 'mural'
export interface PieceDef {
  name: string
  desc: string
  group: '집' | '살림' | '마당' | '바다'
  /** `hang` is on one side of a wall. */
  layer: 'floor' | 'edge' | 'roof' | 'prop' | 'boat' | 'hang'
  /** First cost entry is the material that decides the colour. */
  cost: { tag?: Tag; id?: ItemId; n: number }[]
  /** Radius that blocks walking, for props. */
  solid?: number
}
export const PIECES: Record<PieceId, PieceDef> = {
  floor: { name: '바닥', desc: '집은 바닥에서 시작합니다. 어디든 놓을 수 있습니다.', group: '집', layer: 'floor', cost: [{ tag: 'wall', n: 2 }] },
  wall: { name: '벽', desc: '바닥 가장자리에 세웁니다.', group: '집', layer: 'edge', cost: [{ tag: 'wall', n: 3 }] },
  window: { name: '창문', desc: '밤에 불을 켜면 빛이 샙니다.', group: '집', layer: 'edge', cost: [{ tag: 'wood', n: 3 }] },
  door: { name: '문', desc: '사람은 지나가고 짐승은 막습니다.', group: '집', layer: 'edge', cost: [{ tag: 'wood', n: 3 }] },
  roof: { name: '지붕', desc: '바닥 위에 얹습니다. 모양은 저절로 잡힙니다.', group: '집', layer: 'roof', cost: [{ tag: 'roof', n: 2 }] },
  fence: { name: '울타리', desc: '맨땅에도 세울 수 있습니다.', group: '집', layer: 'edge', cost: [{ tag: 'wood', n: 1 }] },
  campfire: { name: '모닥불', desc: '음식을 굽고, 늑대를 쫓습니다.', group: '살림', layer: 'prop', cost: [{ id: 'stone', n: 3 }, { tag: 'fuel', n: 3 }], solid: 0.45 },
  bench: { name: '작업대', desc: '가죽옷을 만들 수 있습니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 5 }, { id: 'stone', n: 2 }], solid: 0.7 },
  furnace: { name: '화덕', desc: '구리 광석을 녹입니다.', group: '살림', layer: 'prop', cost: [{ id: 'stone', n: 10 }], solid: 0.7 },
  chest: { name: '상자', desc: '여기 넣어 둔 것은 죽어도 잃지 않습니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 4 }], solid: 0.45 },
  bed: { name: '잠자리', desc: '자면 아침이 옵니다. 죽으면 여기서 깨어납니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 2 }, { id: 'fiber', n: 6 }] },
  tent: { name: '천막', desc: '어디에나 치는 잠자리. 죽으면 여기서 깨어납니다.', group: '살림', layer: 'prop', cost: [{ tag: 'hide', n: 4 }, { tag: 'wood', n: 3 }], solid: 0.95 },
  lamp: { name: '등불', desc: '밤을 밝힙니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 1 }, { id: 'fiber', n: 2 }], solid: 0.15 },
  moonlamp: { name: '달등', desc: '달수정을 얹은 등. 비가 와도 꺼지지 않고, 등걸이 그 곁에 오지 못합니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 1 }, { id: 'moonstone', n: 2 }], solid: 0.15 },
  table: { name: '탁자', desc: '집을 집답게 만듭니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 3 }], solid: 0.55 },
  chair: { name: '의자', desc: '집을 집답게 만듭니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 2 }] },
  rug: { name: '깔개', desc: '가죽이나 짚으로 짭니다.', group: '살림', layer: 'prop', cost: [{ tag: 'rug', n: 3 }] },
  pot: { name: '화분', desc: '꽃 빛깔을 집에 들입니다.', group: '살림', layer: 'prop', cost: [{ tag: 'flower', n: 1 }, { id: 'stone', n: 1 }], solid: 0.2 },
  easel: { name: '이젤', desc: '천을 펴고 그립니다. 다 그린 그림은 떼어 걸거나 팔거나 선물합니다.', group: '살림', layer: 'prop', cost: [{ tag: 'wood', n: 3 }], solid: 0.35 },
  frame: { name: '액자', desc: '벽의 안이나 밖에 답니다. 밖에 걸면 지나는 사람이 봅니다.', group: '살림', layer: 'hang', cost: [{ tag: 'wood', n: 2 }] },
  mural: { name: '벽화', desc: '벽에 회를 바르고 그립니다. 나란히 바른 벽에 같은 그림을 그리면 하나로 이어집니다.', group: '살림', layer: 'hang', cost: [{ id: 'stone', n: 2 }] },
  banner: { name: '깃발', desc: '꽃 빛깔대로 물든 천에 섬의 뿔을 새깁니다. 당신의 그림을 넣을 수도 있습니다.', group: '마당', layer: 'prop', cost: [{ tag: 'flower', n: 2 }, { id: 'fiber', n: 4 }, { id: 'branch', n: 2 }], solid: 0.2 },
  plot: { name: '밭', desc: '풀을 걷고 이랑을 냅니다. 보리, 열매, 버섯, 꽃, 풀까지 심을 수 있습니다.', group: '마당', layer: 'prop', cost: [{ id: 'branch', n: 2 }, { id: 'stone', n: 1 }] },
  stall: { name: '좌판', desc: '물건을 올려 두면 지나는 섬사람이 사 갑니다. 셈은 상자 안에 두고 갑니다.', group: '마당', layer: 'prop', cost: [{ tag: 'flower', n: 2 }, { tag: 'wood', n: 5 }, { id: 'fiber', n: 4 }], solid: 0.95 },
  sign: { name: '팻말', desc: '하고 싶은 말을 적어 세웁니다.', group: '마당', layer: 'prop', cost: [{ tag: 'wood', n: 2 }], solid: 0.15 },
  raft: { name: '뗏목', desc: '물에 띄우고 올라타면 어디든 갑니다. 둘이 더 탈 수 있습니다.', group: '바다', layer: 'boat', cost: [{ tag: 'wood', n: 10 }, { id: 'fiber', n: 8 }] },
  sail: { name: '돛배', desc: '바람을 받아 달립니다. 일곱이 타고, 짐칸이 있고, 작살과 불항아리를 쏩니다.', group: '바다', layer: 'boat', cost: [{ tag: 'wood', n: 32 }, { tag: 'hide', n: 6 }, { id: 'fiber', n: 24 }] },
  dock: { name: '나루', desc: '기둥 위에 까는 널. 물 위로 다리와 집을 낼 수 있습니다.', group: '바다', layer: 'floor', cost: [{ tag: 'wood', n: 2 }] },
}
export const PIECE_IDS = Object.keys(PIECES) as PieceId[]

export type NodeKind =
  | 'oak' | 'birch' | 'pine' | 'palm'
  | 'rock' | 'copperRock' | 'obsidianRock' | 'ironRock' | 'crystalRock'
  | 'bush' | 'fiber' | 'mushroom' | 'flowerRed' | 'flowerBlue' | 'flowerYellow' | 'pebble' | 'driftwood'
  | 'crate' | 'bottle'
  // The red island.
  | 'cactus' | 'datepalm' | 'sandRock' | 'goldRock' | 'sulfurRock' | 'dryGrass' | 'bones'
  // The white island.
  | 'snowpine' | 'iceRock' | 'frostRock' | 'snowbush' | 'frozenCrate'
  // The harbour and the sea.
  | 'barrel' | 'coral' | 'flotsam' | 'sunken' | 'cross'
  // The island in the mist.
  | 'moonTree' | 'duskTree' | 'ginkgo' | 'greatStump' | 'glowcap' | 'moonRock' | 'moonflower' | 'bundle'

export interface NodeDef {
  name: string
  skill: SkillId
  tool?: 'axe' | 'pick'
  hp: number
  /** Radius that blocks walking. */
  solid: number
  /** Radius for the pointer. */
  pick: number
  tall: number
  /** Given when worked out. */
  yields: { id: ItemId; n: [number, number]; chance?: number }[]
  /** Given by bare hands when a tool is missing. */
  bare?: { id: ItemId; n: [number, number] }
  /** What bare hands pay for it. */
  thorns?: number
  /** Lies on the water. */
  afloat?: boolean
  /** Days until it is back. 0 means it never is. */
  regrow: number
}
export const NODES: Record<NodeKind, NodeDef> = {
  oak: { name: '참나무', skill: 'wood', tool: 'axe', hp: 46, solid: 0.55, pick: 0.95, tall: 3.2, yields: [{ id: 'oak', n: [5, 7] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1.3 },
  birch: { name: '자작나무', skill: 'wood', tool: 'axe', hp: 30, solid: 0.35, pick: 0.8, tall: 3.4, yields: [{ id: 'birch', n: [4, 5] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1 },
  pine: { name: '소나무', skill: 'wood', tool: 'axe', hp: 38, solid: 0.42, pick: 0.85, tall: 3.6, yields: [{ id: 'pine', n: [4, 6] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1.1 },
  palm: { name: '야자나무', skill: 'wood', tool: 'axe', hp: 26, solid: 0.3, pick: 0.75, tall: 3.4, yields: [{ id: 'palm', n: [3, 4] }, { id: 'coconut', n: [1, 2] }], bare: { id: 'coconut', n: [1, 1] }, regrow: 1 },
  rock: { name: '바위', skill: 'mine', tool: 'pick', hp: 38, solid: 0.85, pick: 1.05, tall: 1.1, yields: [{ id: 'stone', n: [5, 7] }, { id: 'flint', n: [1, 2], chance: 0.6 }], regrow: 1.2 },
  copperRock: { name: '구리 바위', skill: 'mine', tool: 'pick', hp: 48, solid: 0.85, pick: 1.05, tall: 1.2, yields: [{ id: 'ore', n: [3, 5] }, { id: 'stone', n: [2, 3] }], regrow: 1.6 },
  obsidianRock: { name: '흑요석', skill: 'mine', tool: 'pick', hp: 56, solid: 0.7, pick: 1, tall: 1.4, yields: [{ id: 'obsidian', n: [2, 3] }], regrow: 2 },
  ironRock: { name: '쇠 바위', skill: 'mine', tool: 'pick', hp: 62, solid: 0.9, pick: 1.1, tall: 1.4, yields: [{ id: 'ironOre', n: [3, 5] }, { id: 'stone', n: [2, 3] }], regrow: 1.8 },
  crystalRock: { name: '푸른 수정', skill: 'mine', tool: 'pick', hp: 70, solid: 0.8, pick: 1.1, tall: 1.8, yields: [{ id: 'crystal', n: [2, 3] }], regrow: 2.4 },
  bush: { name: '산딸기 덤불', skill: 'forage', hp: 1, solid: 0, pick: 0.8, tall: 0.9, yields: [{ id: 'berry', n: [3, 5] }], regrow: 0.6 },
  fiber: { name: '질긴 풀', skill: 'forage', hp: 1, solid: 0, pick: 0.6, tall: 0.9, yields: [{ id: 'fiber', n: [2, 3] }], regrow: 0.5 },
  mushroom: { name: '버섯', skill: 'forage', hp: 1, solid: 0, pick: 0.45, tall: 0.4, yields: [{ id: 'mushroom', n: [1, 3] }], regrow: 0.7 },
  flowerRed: { name: '붉은 꽃', skill: 'forage', hp: 1, solid: 0, pick: 0.45, tall: 0.6, yields: [{ id: 'flowerRed', n: [1, 2] }], regrow: 0.8 },
  flowerBlue: { name: '푸른 꽃', skill: 'forage', hp: 1, solid: 0, pick: 0.45, tall: 0.6, yields: [{ id: 'flowerBlue', n: [1, 2] }], regrow: 0.8 },
  flowerYellow: { name: '노란 꽃', skill: 'forage', hp: 1, solid: 0, pick: 0.45, tall: 0.6, yields: [{ id: 'flowerYellow', n: [1, 2] }], regrow: 0.8 },
  pebble: { name: '돌멩이', skill: 'forage', hp: 1, solid: 0, pick: 0.5, tall: 0.3, yields: [{ id: 'stone', n: [1, 2] }, { id: 'flint', n: [1, 1], chance: 0.14 }], regrow: 0.6 },
  driftwood: { name: '떠밀려온 나무', skill: 'forage', hp: 1, solid: 0, pick: 0.75, tall: 0.4, yields: [{ id: 'branch', n: [2, 3] }], regrow: 0 },
  crate: { name: '떠밀려온 상자', skill: 'forage', hp: 1, solid: 0.4, pick: 0.7, tall: 0.7, yields: [], regrow: 0 },
  bottle: { name: '병에 든 쪽지', skill: 'forage', hp: 1, solid: 0, pick: 0.6, tall: 0.4, yields: [], regrow: 0 },
  cactus: { name: '선인장', skill: 'wood', tool: 'axe', hp: 20, solid: 0.34, pick: 0.75, tall: 2, yields: [{ id: 'cactus', n: [3, 4] }, { id: 'fiber', n: [1, 2] }], bare: { id: 'cactus', n: [1, 1] }, thorns: 4, regrow: 0.9 },
  datepalm: { name: '대추야자나무', skill: 'wood', tool: 'axe', hp: 36, solid: 0.42, pick: 0.85, tall: 4, yields: [{ id: 'palm', n: [4, 5] }, { id: 'date', n: [2, 4] }], bare: { id: 'date', n: [1, 2] }, regrow: 1 },
  sandRock: { name: '사암 바위', skill: 'mine', tool: 'pick', hp: 32, solid: 0.9, pick: 1.1, tall: 1.2, yields: [{ id: 'sandstone', n: [6, 9] }, { id: 'flint', n: [1, 2], chance: 0.4 }], regrow: 1.1 },
  goldRock: { name: '금 바위', skill: 'mine', tool: 'pick', hp: 66, solid: 0.9, pick: 1.1, tall: 1.4, yields: [{ id: 'goldOre', n: [3, 4] }, { id: 'sandstone', n: [2, 3] }], regrow: 2.2 },
  sulfurRock: { name: '유황 더미', skill: 'mine', tool: 'pick', hp: 26, solid: 0.6, pick: 0.95, tall: 0.9, yields: [{ id: 'sulfur', n: [4, 6] }], regrow: 1.4 },
  dryGrass: { name: '마른 풀', skill: 'forage', hp: 1, solid: 0, pick: 0.6, tall: 0.9, yields: [{ id: 'fiber', n: [2, 3] }], regrow: 0.5 },
  bones: { name: '뼈 무더기', skill: 'forage', hp: 1, solid: 0, pick: 0.7, tall: 0.5, yields: [{ id: 'bone', n: [2, 3] }], regrow: 1.4 },
  snowpine: { name: '눈소나무', skill: 'wood', tool: 'axe', hp: 42, solid: 0.45, pick: 0.9, tall: 3.8, yields: [{ id: 'spruce', n: [5, 6] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1.2 },
  iceRock: { name: '얼음 기둥', skill: 'mine', tool: 'pick', hp: 28, solid: 0.75, pick: 1, tall: 1.8, yields: [{ id: 'ice', n: [5, 8] }], regrow: 0.9 },
  frostRock: { name: '서리쇠 바위', skill: 'mine', tool: 'pick', hp: 76, solid: 0.9, pick: 1.1, tall: 1.4, yields: [{ id: 'frostOre', n: [3, 4] }, { id: 'ice', n: [1, 2] }], regrow: 2 },
  snowbush: { name: '눈딸기 덤불', skill: 'forage', hp: 1, solid: 0, pick: 0.75, tall: 0.8, yields: [{ id: 'snowberry', n: [3, 4] }], regrow: 0.7 },
  frozenCrate: { name: '얼어붙은 상자', skill: 'mine', tool: 'pick', hp: 46, solid: 0.6, pick: 0.95, tall: 1, yields: [], regrow: 3 },
  barrel: { name: '버려진 통', skill: 'forage', hp: 1, solid: 0.4, pick: 0.65, tall: 0.95, yields: [], regrow: 1.6 },
  coral: { name: '산호', skill: 'forage', hp: 1, solid: 0, pick: 0.8, tall: 0.7, yields: [{ id: 'coral', n: [1, 2] }], regrow: 1.8 },
  flotsam: { name: '떠다니는 짐', skill: 'forage', hp: 1, solid: 0, pick: 1.1, tall: 0.6, yields: [], regrow: 0, afloat: true },
  sunken: { name: '가라앉은 궤짝', skill: 'forage', hp: 1, solid: 0, pick: 1.3, tall: 0.6, yields: [], regrow: 0, afloat: true },
  moonTree: { name: '달나무', skill: 'wood', tool: 'axe', hp: 34, solid: 0.42, pick: 0.85, tall: 3.9, yields: [{ id: 'moonwood', n: [4, 6] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1.2 },
  duskTree: { name: '노을나무', skill: 'wood', tool: 'axe', hp: 50, solid: 0.55, pick: 0.95, tall: 3.4, yields: [{ id: 'duskwood', n: [5, 7] }, { id: 'branch', n: [1, 2] }], bare: { id: 'branch', n: [1, 1] }, regrow: 1.4 },
  ginkgo: { name: '은행나무', skill: 'wood', tool: 'axe', hp: 26, solid: 0.34, pick: 0.75, tall: 3.2, yields: [{ id: 'nut', n: [4, 6] }, { id: 'branch', n: [2, 3] }], bare: { id: 'nut', n: [1, 2] }, regrow: 1 },
  greatStump: { name: '큰 그루터기', skill: 'wood', tool: 'axe', hp: 40, solid: 0.95, pick: 1.2, tall: 1.2, yields: [{ id: 'duskwood', n: [3, 5] }, { id: 'glowcap', n: [1, 1], chance: 0.4 }], regrow: 1.8 },
  glowcap: { name: '빛버섯', skill: 'forage', hp: 1, solid: 0, pick: 0.5, tall: 0.5, yields: [{ id: 'glowcap', n: [1, 2] }], regrow: 0.8 },
  moonRock: { name: '달수정', skill: 'mine', tool: 'pick', hp: 66, solid: 0.8, pick: 1.1, tall: 2.4, yields: [{ id: 'moonstone', n: [2, 3] }], regrow: 2.2 },
  moonflower: { name: '달맞이꽃', skill: 'forage', hp: 1, solid: 0, pick: 0.5, tall: 0.6, yields: [{ id: 'flowerMoon', n: [1, 2] }], regrow: 0.9 },
  bundle: { name: '주인 잃은 보따리', skill: 'forage', hp: 1, solid: 0, pick: 0.65, tall: 0.6, yields: [], regrow: 4 },
  cross: { name: '표시된 땅', skill: 'mine', tool: 'pick', hp: 34, solid: 0, pick: 0.9, tall: 0.3, yields: [], regrow: 0 },
}
/** Nodes that hold something different every time. */
export const LOOT: NodeKind[] = ['crate', 'frozenCrate', 'barrel', 'flotsam', 'sunken', 'cross', 'bundle']

export type Species =
  | 'rabbit' | 'deer' | 'boar' | 'wolf' | 'moose' | 'bear' | 'golem' | 'sprite'
  | 'runner' | 'scorpion' | 'worm' | 'mammoth' | 'frostwolf' | 'seal' | 'giant' | 'shark'
  | 'lurker' | 'fox' | 'hart' | 'hare' | 'horse'
export interface SpeciesDef {
  name: string
  hp: number
  speed: number
  dmg: number
  radius: number
  tall: number
  /** Largest number the island holds. */
  cap: number
  /** Below this, others wander in from elsewhere, so nothing dies out for good. */
  floor: number
  home: Biome[]
  /** The island it lives on, if it is not the first one. */
  land?: LandId | 'sea'
  /** Takes the edge off blows, as armour does. */
  armor?: number
  /** 0 is flung about like a leaf, 1 does not budge. */
  mass?: number
  /** Goes for people without being hurt first. */
  fierce?: boolean
  /** What it eats out of a hand, if it can be won over at all. */
  likes?: ItemId[]
  /** Shown with a name and a large bar. */
  boss?: boolean
  drops: { id: ItemId; n: [number, number] }[]
}
export const SPECIES: Record<Species, SpeciesDef> = {
  rabbit: { name: '토끼', hp: 12, speed: 6.4, dmg: 0, radius: 0.25, tall: 0.5, cap: 16, floor: 5, home: ['meadow', 'birch'], likes: ['berry', 'mushroom'], drops: [{ id: 'meat', n: [1, 1] }, { id: 'hideRabbit', n: [1, 1] }] },
  deer: { name: '사슴', hp: 38, speed: 7.2, dmg: 0, radius: 0.45, tall: 1.6, cap: 9, floor: 3, home: ['oak', 'birch', 'meadow'], likes: ['berry', 'mushroom', 'coconut'], drops: [{ id: 'meat', n: [2, 3] }, { id: 'hideDeer', n: [2, 2] }, { id: 'bone', n: [1, 2] }] },
  boar: { name: '멧돼지', hp: 110, speed: 5.6, dmg: 13, radius: 0.5, tall: 1, cap: 6, floor: 2, home: ['oak', 'pine'], mass: 0.35, likes: ['mushroom', 'pumpkin', 'nut'], drops: [{ id: 'meat', n: [3, 4] }, { id: 'hideBoar', n: [2, 2] }, { id: 'bone', n: [1, 2] }] },
  wolf: { name: '늑대', hp: 72, speed: 6.6, dmg: 12, radius: 0.45, tall: 1.05, cap: 6, floor: 3, home: ['pine', 'rock'], fierce: true, likes: ['meat'], drops: [{ id: 'meat', n: [1, 2] }, { id: 'hideWolf', n: [2, 2] }, { id: 'bone', n: [1, 3] }] },
  moose: { name: '큰뿔', hp: 230, speed: 6.4, dmg: 16, radius: 0.75, tall: 2.5, cap: 4, floor: 2, home: ['birch', 'oak', 'meadow'], mass: 0.6, likes: ['berry', 'mushroom', 'coconut'], drops: [{ id: 'meat', n: [5, 6] }, { id: 'hideMoose', n: [3, 3] }, { id: 'bone', n: [3, 4] }] },
  bear: { name: '곰', hp: 380, speed: 6.2, dmg: 17, radius: 0.8, tall: 1.9, cap: 2, floor: 1, home: ['pine'], armor: 6, mass: 0.65, fierce: true, likes: ['meat'], drops: [{ id: 'meat', n: [6, 8] }, { id: 'hideBear', n: [3, 4] }, { id: 'bone', n: [4, 5] }] },
  golem: { name: '돌지기', hp: 1500, speed: 2.7, dmg: 20, radius: 1.35, tall: 3.6, cap: 0, floor: 0, home: [], armor: 14, mass: 1, fierce: true, boss: true, drops: [{ id: 'star', n: [3, 4] }, { id: 'crystal', n: [4, 6] }, { id: 'obsidian', n: [3, 5] }] },
  sprite: { name: '돌꼬마', hp: 44, speed: 5, dmg: 9, radius: 0.42, tall: 1, cap: 0, floor: 0, home: [], armor: 4, mass: 0.2, fierce: true, drops: [{ id: 'flint', n: [1, 2] }, { id: 'crystal', n: [0, 1] }] },
  runner: { name: '달음새', hp: 130, speed: 9, dmg: 13, radius: 0.55, tall: 2.3, cap: 7, floor: 3, land: 'red', home: ['steppe', 'dune', 'oasis'], mass: 0.4, likes: ['date', 'cactus', 'berry'], drops: [{ id: 'meat', n: [3, 4] }, { id: 'feather', n: [3, 5] }] },
  scorpion: { name: '붉은 전갈', hp: 150, speed: 5.2, dmg: 14, radius: 0.7, tall: 1.1, cap: 7, floor: 4, land: 'red', home: ['canyon', 'dune', 'steppe', 'mesa'], armor: 9, mass: 0.35, fierce: true, likes: ['meat'], drops: [{ id: 'hideScorp', n: [2, 3] }, { id: 'sting', n: [1, 1] }] },
  worm: { name: '모래왕', hp: 1700, speed: 5.4, dmg: 22, radius: 1.5, tall: 4, cap: 0, floor: 0, land: 'red', home: [], armor: 8, mass: 1, fierce: true, boss: true, drops: [{ id: 'wormTooth', n: [3, 4] }, { id: 'gold', n: [4, 7] }, { id: 'bone', n: [5, 8] }] },
  mammoth: { name: '털코끼리', hp: 520, speed: 5.6, dmg: 22, radius: 1.15, tall: 3.3, cap: 5, floor: 3, land: 'snow', home: ['snow', 'taiga'], armor: 5, mass: 0.85, likes: ['snowberry', 'barley', 'pumpkin'], drops: [{ id: 'meat', n: [8, 10] }, { id: 'hideMammoth', n: [4, 5] }, { id: 'ivory', n: [2, 2] }] },
  frostwolf: { name: '서리늑대', hp: 100, speed: 6.9, dmg: 15, radius: 0.48, tall: 1.15, cap: 7, floor: 4, land: 'snow', home: ['taiga', 'ice', 'snow'], fierce: true, likes: ['meat'], drops: [{ id: 'meat', n: [1, 2] }, { id: 'hideFrost', n: [2, 2] }, { id: 'bone', n: [1, 3] }] },
  seal: { name: '바다표범', hp: 70, speed: 3.4, dmg: 0, radius: 0.5, tall: 0.8, cap: 8, floor: 4, land: 'snow', home: ['beach'], drops: [{ id: 'meat', n: [2, 3] }, { id: 'hideSeal', n: [2, 2] }] },
  giant: { name: '흰거인', hp: 1900, speed: 3.6, dmg: 24, radius: 1.25, tall: 4.2, cap: 0, floor: 0, land: 'snow', home: [], armor: 12, mass: 1, fierce: true, boss: true, drops: [{ id: 'frostHeart', n: [2, 3] }, { id: 'frostIron', n: [4, 6] }, { id: 'crystal', n: [2, 4] }] },
  shark: { name: '상어', hp: 150, speed: 7.4, dmg: 17, radius: 0.75, tall: 0.9, cap: 0, floor: 0, land: 'sea', home: ['sea'], armor: 4, mass: 0.5, fierce: true, drops: [{ id: 'hideShark', n: [2, 3] }, { id: 'sharkTooth', n: [1, 3] }, { id: 'meat', n: [2, 4] }] },
  lurker: { name: '등걸아비', hp: 230, speed: 4.1, dmg: 18, radius: 0.95, tall: 1.7, cap: 6, floor: 6, land: 'mist', home: ['stumps', 'dusk'], armor: 8, mass: 0.85, fierce: true, drops: [{ id: 'heartwood', n: [1, 2] }, { id: 'duskwood', n: [3, 4] }, { id: 'glowcap', n: [1, 2] }] },
  fox: { name: '불꼬리', hp: 46, speed: 8.4, dmg: 0, radius: 0.35, tall: 0.95, cap: 3, floor: 3, land: 'mist', home: ['glow', 'dusk'], likes: ['nut', 'meat'], drops: [{ id: 'hideFox', n: [1, 2] }, { id: 'meat', n: [1, 1] }] },
  hart: { name: '해뿔', hp: 2100, speed: 7.4, dmg: 24, radius: 1.05, tall: 3.6, cap: 0, floor: 0, land: 'mist', home: [], armor: 9, mass: 1, boss: true, drops: [{ id: 'sunhorn', n: [3, 4] }, { id: 'meat', n: [5, 7] }] },
  horse: { name: '갈기말', hp: 170, speed: 9.4, dmg: 14, radius: 0.6, tall: 2.1, cap: 7, floor: 4, home: ['meadow', 'birch'], mass: 0.45, likes: ['berry', 'barley', 'pumpkin'], drops: [{ id: 'meat', n: [4, 5] }, { id: 'hideMoose', n: [2, 2] }, { id: 'bone', n: [2, 3] }] },
  hare: { name: '달토끼', hp: 14, speed: 6.8, dmg: 0, radius: 0.25, tall: 0.55, cap: 10, floor: 5, land: 'mist', home: ['glow', 'dusk', 'dawn'], likes: ['glowcap', 'nut'], drops: [{ id: 'meat', n: [1, 1] }, { id: 'hideRabbit', n: [1, 1] }] },
}

export interface Note {
  id: string
  title: string
  text: string
  x: number
  z: number
}
/** Nobody explains the rules. Those who came before only left these. */
export const NOTES: Note[] = [
  { id: 'n1', title: '젖은 쪽지', x: 8.5, z: 76, text: '눈을 떴다면 다행이다. 나도 빈손으로 이 모래 위에서 깨어났다.\n\n돌, 나뭇가지, 질긴 풀. 셋이면 도끼가 된다. 그다음은 도끼가 알려 줄 것이다.' },
  { id: 'n2', title: '빈집의 공책', x: 33, z: 47.6, text: '바닥을 깔고 벽을 세우니 비로소 내일이 생겼다.\n\n어디에 지어도 된다. 이 섬에는 땅 주인이 없다. 나는 북쪽으로 간다. 쓸 만한 것은 상자에 두었다.' },
  { id: 'n3', title: '자작나무에 묶인 천', x: -55.5, z: 21, text: '자작나무 자루는 가벼워서 손이 빠르고, 참나무 자루는 무거워서 깊이 박힌다.\n\n무엇으로 만드느냐가 무엇이 되느냐를 정한다. 사람도 그럴까.' },
  { id: 'n4', title: '호숫가의 쪽지', x: 4.5, z: 6, text: '커다란 것이 지나간 자리에서 꽃이 핀다. 우리는 그것을 섬지기라고 부르기로 했다.\n\n따라가도 화내지 않는다. 다만 앞을 막지는 말 것.' },
  { id: 'n5', title: '돌에 새긴 글', x: -50, z: -55, text: '섬은 가라앉고, 다시 떠오른다.\n\n물때가 바뀔 때마다 바다는 잃은 것을 돌려주고 새것을 데려온다. 우리도 그렇게 왔고, 그렇게 갈 것이다.' },
  { id: 'n6', title: '찢어진 일지', x: 16, z: -33, text: '늑대는 밤이면 대담해지고 불을 싫어한다.\n\n달려들기 전에 잠깐 몸을 낮춘다. 그때 옆으로 굴러라. 늦게 깨달은 사람은 이런 글을 남기지 못했다.' },
  { id: 'n7', title: '광부의 메모', x: 42, z: -54, text: '검은 유리 같은 돌은 무엇보다 날카롭다. 붉은 줄이 든 바위는 화덕에 녹이면 단단해진다.\n\n좋은 것은 늘 높은 곳에 있다.' },
  { id: 'n8', title: '모래에 묻힌 편지', x: -22, z: 74, text: '어젯밤 나는 분명히 죽었다. 그런데 해변에서 다시 눈을 떴다.\n\n손에 익은 기술도, 입고 있던 옷도 그대로였다. 가방만 없었다. 쓰러진 자리에 푸른 빛이 남아 있다. 되찾으러 간다.' },
]
/** What those left behind who have been on the island in the mist. Places count from its middle. */
export const MIST_NOTES: Note[] = [
  { id: 'm1', title: '선돌에 새긴 글', x: -13.5, z: -27.5, text: '사람들은 해가 바다에서 뜬다고 한다. 나는 보았다. 해는 뿔 사이에서 뜬다.\n\n보고 싶거든 해보다 먼저 와서, 손에 아무것도 쥐지 말고 가만히 서 있어라.' },
  { id: 'm2', title: '숫자가 적힌 껍질', x: -31, z: 31, text: '그루터기를 셌다. 어제는 열하나, 오늘은 열둘.\n\n등을 돌린 채 세지 말 것. 불을 끄고 세지 말 것. 한 번에 세지 못했으면 그냥 갈 것.' },
  { id: 'm3', title: '가지에 묶인 쪽지', x: 60, z: 33.5, text: '들어온 문으로 나가려 하지 마라. 나는 그 문을 아홉 번 지났고 아홉 번 다 이 숲이었다.\n\n아무도 걸어 나오지 않는 문이 하나 있다. 밤이면 거기서 솔바람 냄새가 난다.' },
  { id: 'm4', title: '못가의 편지', x: 17.5, z: 11, text: '낮에는 꽃이 없다. 밤에는 꽃밭이다.\n\n그 꽃으로 물들인 옷을 입고 돌아갔더니, 다들 문을 열고 나와 등불인 줄 알았다고 했다.' },
  { id: 'm5', title: '광부의 마지막 장', x: 45.5, z: -45, text: '안개가 바닥에 닿으면 돌이 된다. 그러니 이 골에서 오래 자지 마라.\n\n여우가 앞장서거든 뛰지 말고 따라가 볼 것. 그것은 사람이 무엇을 잃었는지 안다.' },
]
export const noteOf = (id: string): Note | undefined => NOTES.find((n) => n.id === id) ?? MIST_NOTES.find((n) => n.id === id)
/** Bottles that drift in with the dawn tide, from other islands. */
export const DRIFT_NOTES: string[] = [
  '우리 섬은 온통 눈이다. 거기는 따뜻한가?',
  '모래 위에 이름을 썼다. 아침이면 지워진다. 그래도 매일 쓴다.',
  '어제는 섬이 하나 더 보였다. 오늘은 없다.',
  '누군가 이 병을 줍는다면, 적어도 한 사람은 있다는 뜻이다.',
  '여기 섬지기는 날개가 있다. 믿지 않아도 좋다.',
  '붉은 꽃과 노란 꽃을 심었다. 다음에 올 사람이 좋아하면 좋겠다.',
  '우리는 넷이 되었다. 넷이면 마을이라 불러도 되지 않을까.',
]
