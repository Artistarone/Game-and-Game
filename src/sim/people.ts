// Who lives on the island besides you, what they wear and what they say.
// All their names and lines live here, so they can be edited or translated in one place.

import type { GearSlot, ItemId, SkillId, Tag } from './data.ts'

export type Band = 'free' | 'settler' | 'raider'
export type Job = 'bandit' | 'chief' | 'guard' | 'cook' | 'smith' | 'tailor' | 'farmer' | 'fisher' | 'woodman' | 'hunter' | 'healer'
export const JOBS: Record<Job, string> = {
  bandit: '약탈자', chief: '약탈자 두령', guard: '경비', cook: '요리사', smith: '대장장이', tailor: '옷장이', farmer: '농부', fisher: '낚시꾼', woodman: '나무꾼', hunter: '사냥꾼', healer: '치료사',
}

/** A thing with what it is made of, how well, and its colour. */
export type Piece = [id: ItemId, parts: ItemId[], q?: number, dye?: number]
export interface Person {
  id: string
  name: string
  band: Band
  job: Job
  /** Skin, hair, hair colour, build, beard. */
  look: [number, number, number, number, number]
  gear: Partial<Record<GearSlot, Piece>>
  /** Life of the bare body. */
  max: number
  /** How good they are at what they do. */
  skill: number
  /** How quickly they read a fight, 0 to 1. */
  nerve: number
  /** Where they stay, counted from the middle of their camp or village. */
  post: [number, number]
  also?: Partial<Record<SkillId, number>>
  /** House and bed, for those who have one. */
  bed?: [house: number, bed: number]
  /** On their feet at night instead of by day. */
  owl?: boolean
  /** Stands up for others when it comes to blows. */
  brave?: boolean
  /** Shells they usually carry. */
  purse?: number
  /** What they have to sell, and how much of it on a good day. */
  keeps?: [ItemId, number][]
  /** What they make with their hands and sell. */
  makes?: Piece[]
  /** What they pay well for. */
  wants?: (ItemId | Tag)[]
  /** What makes their eyes light up. */
  likes?: ItemId[]
  /** What they have to tell. The later ones only to a friend: from the fourth on at 20, from the sixth on at 50. */
  tales?: string[]
}

export const RAIDERS: Person[] = [
  {
    id: 'r-mugyeom', name: '검은 갈퀴 무겸', band: 'raider', job: 'chief', look: [2, 2, 0, 1, 2], max: 290, skill: 42, nerve: 0.75, post: [3.5, -4],
    gear: { hand: ['axe', ['iron', 'oak', 'hideWolf'], 2], body: ['fur', ['hideBear', 'bone', 'fiber'], 2], head: ['skull', ['hideWolf', 'bone', 'fiber'], 2], back: ['cape', ['hideWolf', 'fiber'], 1] },
    purse: 160, likes: ['star', 'crystal'], tales: ['형이 보냈나? …아니면 됐다.', '빼앗는 게 나쁘다고? 바다는 묻지도 않고 빼앗는다.', '별돌을 모으고 있다. 다 모으면 이 섬은 다시는 가라앉지 않아.', '마을 것들은 착해서 살아 있는 게 아니야. 우리가 봐줘서 살아 있는 거다.', '한 번 가라앉아 본 사람은 안다. 물속은 조용하더군.', '무진에게 전할 말은 없다. …망치는 아직 쓰고 있나?'],
  },
  {
    id: 'r-jopil', name: '외눈 조필', band: 'raider', job: 'bandit', look: [1, 0, 1, 1, 1], max: 95, skill: 14, nerve: 0.45, post: [-4, 1],
    gear: { hand: ['sword', ['copper', 'oak', 'fiber'], 1], body: ['leather', ['hideBoar', 'fiber'], 1], head: ['hood', ['hideBoar', 'fiber'], 1] },
    purse: 120, keeps: [['iron', 4], ['obsidian', 2], ['dyeInk', 1], ['dyeWhite', 1], ['bandage', 3]], likes: ['pearl'], tales: ['어디서 났는지는 묻지 않는다. 그게 내 장사다.', '한쪽 눈은 곰이 먹었다. 맛있었으면 좋겠군.', '값은 반만 믿고, 사람은 그 반만 믿어라.', '마을 상자는 밤에 여는 거다. 낮에는 눈이 너무 많아.'],
  },
  {
    id: 'r-dalgu', name: '쇠주먹 달구', band: 'raider', job: 'bandit', look: [3, 4, 0, 1, 2], max: 125, skill: 14, nerve: 0.3, post: [1, 4],
    gear: { hand: ['hammer', ['stone', 'oak', 'fiber'], 1], body: ['fur', ['hideBoar', 'bone', 'fiber'], 1] },
    purse: 40, likes: ['stew', 'meat'], tales: ['…때릴 땐 허리로 때려.', '쇠주먹? 그냥 별명이야.', '배고프면 말이 없어져. 지금 말이 없지.'],
  },
  {
    id: 'r-yeondu', name: '살쾡이 연두', band: 'raider', job: 'bandit', look: [1, 1, 4, 0, 0], max: 80, skill: 18, nerve: 0.65, post: [5, 2],
    gear: { hand: ['twin', ['bone', 'pine', 'fiber'], 1], body: ['leather', ['hideWolf', 'fiber'], 1], head: ['hood', ['hideWolf', 'fiber'], 1] },
    purse: 50, likes: ['berry', 'flowerRed'], tales: ['뒤에서 다가가. 잠든 놈은 더 쉽고.', '눈이 없는 곳에서는 아무 일도 일어나지 않은 거야.', '낮엔 한결, 밤엔 다온. 둘이 바뀔 때가 제일 허술해.', '마을 빵 냄새는 여기까지 나. 짜증 나게.'],
  },
  {
    id: 'r-sayul', name: '매눈 사율', band: 'raider', job: 'bandit', look: [2, 1, 0, 0, 0], max: 75, skill: 16, nerve: 0.55, post: [-2, -5],
    gear: { hand: ['bow', ['pine', 'flint', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 1], head: ['hood', ['hideDeer', 'fiber'], 1], back: ['cape', ['hideBoar', 'fiber'], 1] },
    purse: 45, likes: ['obsidian', 'flint'], tales: ['활은 먼저 맞히는 게 아니라 먼저 보는 거야.', '나무 뒤로 숨는 놈은 쏘지 않아. 나올 때까지 기다리지.', '온유한테 활을 배웠어. 옛날얘기야.'],
  },
  {
    id: 'r-myoun', name: '재투성이 묘운', band: 'raider', job: 'bandit', look: [0, 2, 5, 0, 0], max: 75, skill: 18, nerve: 0.55, post: [6, -2],
    gear: { hand: ['staff', ['obsidian', 'oak', 'fiber'], 1], body: ['leather', ['hideBoar', 'fiber'], 1, 0x4a2a30], back: ['cape', ['hideWolf', 'fiber'], 1] },
    purse: 45, likes: ['obsidian', 'dyeRed'], tales: ['불은 거짓말을 안 해. 다 똑같이 태우거든.', '돌지기를 깨우고 싶으면 폐허로 가. 깨우기만 하는 건 쉬워.', '두령은 섬을 붙잡겠대. 나는 그냥 따뜻하면 돼.'],
  },
  {
    id: 'r-gomchi', name: '길목의 곰치', band: 'raider', job: 'bandit', look: [2, 3, 1, 1, 1], max: 90, skill: 8, nerve: 0.35, post: [-29, 1],
    gear: { hand: ['spear', ['flint', 'pine', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 0], head: ['hat', ['fiber'], 1] },
    purse: 25, likes: ['bread', 'skewer'], tales: ['나는 그냥 길목에 서 있으래서 서 있는 거야….', '사실 마을에 들어가고 싶었는데, 말을 못 걸었어.', '밥은 저쪽이 낫지? 그렇지?'],
  },
]

/** The village. They work by day, sit by the fire in the evening and sleep at night. */
export const SETTLERS: Person[] = [
  {
    id: 's-hangyeol', name: '한결', band: 'settler', job: 'guard', look: [2, 0, 0, 1, 1], max: 230, skill: 40, nerve: 0.8, post: [8, 0], bed: [3, 0], brave: true, purse: 40,
    gear: { hand: ['spear', ['iron', 'oak', 'fiber'], 2], body: ['plate', ['iron', 'hideDeer', 'fiber'], 1, 0x3f6fc4], back: ['cape', ['hideDeer', 'fiber'], 1, 0x3f6fc4] },
    wants: ['bandage', 'bread'], likes: ['stew', 'skewer', 'bread'],
    tales: ['해가 지면 불빛 안에 계십시오. 늑대보다 사람이 더 무섭습니다.', '동쪽 길 끝에 천막이 보이면 돌아서십시오. 약탈자들입니다.', '밤에는 다온이 섭니다. 저는 해가 떠 있는 동안 걷습니다.', '이 창은 무진이 벼려 준 겁니다. 값을 물으니 오래 살아 있으라더군요.', '벌금은 벌이 아닙니다. 다시 함께 살자는 약속입니다.', '사실 저도 한때는 저 천막에서 잤습니다. 무진은 알면서도 창을 줬고요.'],
  },
  {
    id: 's-daon', name: '다온', band: 'settler', job: 'guard', look: [1, 1, 2, 0, 0], max: 220, skill: 44, nerve: 0.85, post: [7, 3], bed: [3, 1], owl: true, brave: true, purse: 40,
    gear: { hand: ['sword', ['iron', 'oak', 'fiber'], 2], body: ['plate', ['copper', 'hideDeer', 'fiber'], 1, 0x3f6fc4], back: ['cape', ['hideDeer', 'fiber'], 1, 0xd64a3c] },
    wants: ['bandage', 'bread'], likes: ['berry', 'pumpkin', 'stew'],
    tales: ['낮엔 자. 깨우지만 마.', '땅에 붉은 빛이 번지면 그 자리에 있지 마. 굴러.', '활이나 지팡이 든 놈부터 잡아. 뒤에 둔 채로는 못 이겨.', '밤에 서 있으면 섬이 숨 쉬는 소리가 들려. 농담 아니야.', '심심하면 겨뤄 줄게. 봐주진 않아. 죽이지도 않고.', '무겸이랑 한 번 붙었어. 졌지. 그런데 그자가 그냥 보내 주더라. 왜 그랬을까.'],
  },
  {
    id: 's-bomi', name: '보미', band: 'settler', job: 'cook', look: [1, 1, 1, 0, 0], max: 90, skill: 6, nerve: 0.3, post: [-3, -2], bed: [1, 0], purse: 90, also: { cook: 62 },
    gear: { body: ['leather', ['hideDeer', 'fiber'], 1, 0xe9b22e] },
    keeps: [['bread', 6], ['barley', 6], ['pumpkin', 2], ['coconut', 3]], wants: ['food', 'fish', 'barley'], likes: ['moonfish', 'flowerYellow', 'pumpkin'],
    tales: ['배고프면 말해요. 공짜는 아니고, 버섯 한 줌이면 돼요.', '셋을 한 솥에 넣어 봐요. 둘을 꽂는 것과는 달라요.', '보리 세 줌이면 빵이 두 개예요. 이든네 밭 보리가 제일이에요.', '저녁에 불가로 와요. 누가 춤을 추기 시작하면 다 같이 춰요.', '한 번은 별돌을 솥에 넣어 봤어요. 사흘 동안 국이 식지 않았어요.', '여기 올 때 종이 한 장을 쥐고 있었어요. 빵 굽는 법인데 제 글씨예요. 쓴 기억은 없고요.'],
  },
  {
    id: 's-mujin', name: '무진', band: 'settler', job: 'smith', look: [3, 0, 5, 1, 2], max: 150, skill: 26, nerve: 0.4, post: [6, -2], bed: [0, 0], brave: true, purse: 180, also: { craft: 78, mine: 40 },
    gear: { hand: ['hammer', ['iron', 'oak', 'fiber'], 2], body: ['leather', ['hideBoar', 'fiber'], 2] },
    keeps: [['iron', 5], ['copper', 6], ['stone', 14], ['flint', 5]], wants: ['ore', 'ironOre', 'iron', 'copper', 'crystal', 'obsidian', 'star', 'oak'], likes: ['star', 'iron', 'stew'],
    makes: [['sword', ['iron', 'oak', 'fiber']], ['axe', ['iron', 'birch', 'fiber']], ['pick', ['copper', 'oak', 'fiber']], ['hammer', ['iron', 'oak', 'fiber']], ['spear', ['copper', 'birch', 'fiber']], ['twin', ['copper', 'birch', 'fiber']], ['helm', ['iron', 'hideDeer', 'fiber']], ['plate', ['copper', 'hideBoar', 'fiber']], ['pick', ['iron', 'oak', 'fiber']]],
    tales: ['무기는 재료가 반이야. 날은 날카롭게, 자루는 손에 맞게.', '쇠 광석은 북쪽 고원에 있어. 검푸르고 묵직하지. 두 개 녹이면 쇠 하나다.', '푸른 수정은 제일 높은 데 있어. 그만큼 잘 들지.', '쇠가 모자라. 갖고 오면 값은 섭섭지 않게 쳐주지.', '내 망치는 부러진 적이 없어. 부러질 뻔한 건 나였지.', '야영지의 무겸… 내 동생이야. 별돌을 모으면 섬을 영영 붙잡아 둘 수 있다고 믿어. 말렸어야 했는데.'],
  },
  {
    id: 's-saebyeok', name: '새벽', band: 'settler', job: 'tailor', look: [0, 2, 7, 0, 0], max: 85, skill: 5, nerve: 0.35, post: [-7, 1], bed: [2, 0], purse: 130, also: { craft: 70 },
    gear: { body: ['leather', ['hideDeer', 'fiber'], 2, 0x2fa58c], back: ['cape', ['hideDeer', 'fiber'], 1, 0xf3f0e6] },
    keeps: [['dyeRed', 2], ['dyeBlue', 2], ['dyeYellow', 2], ['fiber', 14]], wants: ['hide', 'flower', 'fiber', 'dyeWhite', 'dyeInk', 'dyeJade'], likes: ['flowerBlue', 'dyeJade', 'pearl'],
    makes: [['leather', ['hideDeer', 'fiber'], 1, 0x3f6fc4], ['hood', ['hideDeer', 'fiber'], 1, 0x2fa58c], ['cape', ['hideWolf', 'fiber'], 1, 0xd64a3c], ['pack', ['hideBoar', 'fiber']], ['leather', ['hideWolf', 'fiber'], 1, 0x343944], ['fur', ['hideWolf', 'bone', 'fiber']], ['cape', ['hideDeer', 'fiber'], 1, 0xe9b22e], ['hat', ['fiber']]],
    tales: ['빛깔은 꽃에서 와요. 흰색, 먹색, 비취색만은 바다가 줘야 하고요.', '옷마다 힘이 달라요. 털가죽은 상처를 버티고, 망토는 바람을 타요.', '자작나무 숲에 묶어 둔 천, 봤어요? 제가 쓴 거예요.', '푸른 꽃을 좋아해요. 지도에 없는 하늘 같아서.', '사람들은 입은 대로 싸워요. 그래서 저는 부드러운 옷을 더 많이 지어요.', '제 이름은 제가 지었어요. 눈뜬 때가 새벽이었거든요. 그 전 이름은 바다에 있고요.'],
  },
  {
    id: 's-ideun', name: '이든', band: 'settler', job: 'farmer', look: [2, 3, 2, 1, 0], max: 105, skill: 8, nerve: 0.3, post: [5, 9], bed: [4, 0], purse: 80, also: { farm: 66, forage: 40 },
    gear: { body: ['leather', ['hideDeer', 'fiber'], 1, 0x7c8a3e], head: ['hat', ['fiber'], 1] },
    keeps: [['barley', 20], ['pumpkin', 5], ['berry', 8], ['mushroom', 5], ['flowerRed', 3], ['flowerYellow', 3]], wants: ['bone', 'fiber', 'branch', 'flower'], likes: ['sweetfish', 'flowerRed', 'bread'],
    tales: ['땅은 빚을 안 져요. 심은 만큼 돌아오죠.', '보리, 호박, 딸기, 버섯, 꽃, 풀. 심으면 다 나요. 울타리는 꼭 치고요. 사슴이 기다린답니다.', '새벽에 밭에 와 봐요. 가끔 이랑에 조개가 떨어져 있어요. 바다가 지나갔다는 얘기죠.', '밤에 누가 호박을 가져가요. 발자국은 사람 것이던데.', '붉은 꽃과 노란 꽃을 심는 건 다음에 올 사람 때문이에요.', '섬이 가라앉은 적이 있대요. 그래도 씨앗은 떠오르더라고요. 저도 그렇게 왔어요.'],
  },
  {
    id: 's-garam', name: '가람', band: 'settler', job: 'fisher', look: [3, 4, 0, 0, 1], max: 95, skill: 8, nerve: 0.35, post: [-9, 6], bed: [4, 1], purse: 70, also: { fish: 72 },
    gear: { hand: ['rod', ['birch', 'fiber'], 2], body: ['leather', ['hideDeer', 'fiber'], 1, 0x5f86a0], head: ['hat', ['fiber'], 1] },
    keeps: [['carp', 4], ['sweetfish', 3], ['bream', 3], ['squid', 2]], wants: ['fiber', 'mushroom', 'berry', 'meat', 'pearl'], likes: ['bread', 'moonfish', 'pearl'],
    makes: [['rod', ['birch', 'fiber']], ['rod', ['oak', 'fiber']]],
    tales: ['찌가 쑥 들어가면 당겨. 그 전엔 참고.', '붕어는 낮, 은어는 동틀 녘과 해 질 녘. 도미는 물이 들 때 바다에서.', '달 뜬 밤엔 빛나는 놈이 있어. 난 두 번 봤어.', '가끔 조개 속에 진주가 있어. 그날은 아무 말 안 하고 집에 가.', '동쪽 빈집 주인을 기다려. 북쪽으로 간다고 했거든. 벌써 오래됐어.', '병에 편지를 넣어 띄워. 답장은 안 와. 그런데 어제 온 병에 내 글씨가 있었어.'],
  },
  {
    id: 's-sol', name: '솔', band: 'settler', job: 'woodman', look: [4, 3, 0, 1, 2], max: 140, skill: 20, nerve: 0.4, post: [-1, 4], bed: [0, 1], brave: true, purse: 70, also: { wood: 70, build: 50 },
    gear: { hand: ['axe', ['iron', 'oak', 'fiber'], 1], body: ['fur', ['hideBoar', 'bone', 'fiber'], 1] },
    keeps: [['oak', 24], ['birch', 16], ['pine', 14], ['branch', 10]], wants: ['bread', 'skewer', 'stew', 'bandage'], likes: ['skewer', 'stew', 'coconut'],
    makes: [['axe', ['copper', 'oak', 'fiber']], ['axe', ['flint', 'birch', 'fiber']]],
    tales: ['참나무는 묵직, 자작나무는 가뿐! 자루는 마음대로 골라.', '나무는 하루면 다시 서. 이 섬이 그래. 그래서 미안하단 말은 아침에 해.', '가운데 저 큰 나무는 건드리지 마. 다들 저 아래서 정신을 차렸거든.', '동쪽 빈집, 내가 지붕을 얹어 줬지. 비가 샌다고 어찌나 뭐라던지.', '힘쓸 일 있으면 불러. 대신 꼬치 하나.', '도끼를 놓고 싶을 때가 있어. 놓으면 뭘 하지? 이 섬은 묻질 않으니까 내가 물어야 해.'],
  },
  {
    id: 's-onyu', name: '온유', band: 'settler', job: 'hunter', look: [1, 2, 1, 0, 0], max: 110, skill: 30, nerve: 0.55, post: [-8, -3], bed: [2, 1], brave: true, purse: 80, also: { bow: 48, tame: 60 },
    gear: { hand: ['bow', ['birch', 'iron', 'fiber'], 2], body: ['leather', ['hideDeer', 'fiber'], 1, 0x66753c], head: ['hood', ['hideDeer', 'fiber'], 1, 0x66753c], back: ['cape', ['hideWolf', 'fiber'], 1] },
    keeps: [['meat', 6], ['hideDeer', 4], ['hideRabbit', 3], ['hideBoar', 2], ['bone', 6]], wants: ['flint', 'iron', 'fiber', 'berry'], likes: ['berry', 'hideMoose', 'mushroom'],
    makes: [['bow', ['birch', 'iron', 'fiber']], ['bow', ['oak', 'obsidian', 'fiber']], ['spear', ['bone', 'pine', 'fiber']]],
    tales: ['천천히 걸으면 사슴이 덜 놀라요. 뛰면 끝이에요.', '큰뿔은 딸기를 좋아해요. 몇 번 먹여 보세요. 등을 내줄지도 몰라요.', '늑대도 곰도 고기로 달래요. 길들이면 함께 싸워요. 목숨 걸고 먹여야 하지만.', '새끼는 쏘지 않아요. 내일도 사냥해야 하니까요.', '곰은 북쪽 소나무 숲에 있어요. 발소리가 나면 이미 늦어요.', '한 번은 섬지기 등에 올라갔어요. 위에서 보니 섬도 걷고 있더라고요.'],
  },
  {
    id: 's-noeul', name: '노을', band: 'settler', job: 'healer', look: [1, 2, 6, 0, 0], max: 85, skill: 24, nerve: 0.5, post: [-6, -4], bed: [1, 1], purse: 90, also: { forage: 60 },
    gear: { hand: ['staff', ['bone', 'birch', 'fiber'], 2], body: ['leather', ['hideDeer', 'fiber'], 1, 0xf3f0e6], head: ['hood', ['hideDeer', 'fiber'], 1, 0xf3f0e6] },
    keeps: [['bandage', 8], ['mushroom', 5], ['berry', 6], ['flowerBlue', 3]], wants: ['flower', 'mushroom', 'fiber', 'bone', 'crystal'], likes: ['flowerRed', 'crystal', 'moonfish'],
    makes: [['staff', ['bone', 'birch', 'fiber']], ['staff', ['crystal', 'oak', 'fiber']], ['staff', ['copper', 'pine', 'fiber']]],
    tales: ['다쳤으면 앉아서 쉬게나. 앉아만 있어도 피는 멎는다네.', '지팡이에 무얼 물리느냐가 무얼 부르느냐를 정하지. 뼈는 넋, 수정은 서리, 구리는 벼락.', '나는 이 해변에서 열두 번 눈을 떴네. 번번이 가방만 없더군.', '죽는 건 두렵지 않네. 잊는 게 두렵지. 그래서 이름을 자꾸 부른다네.', '폐허의 돌은 밤에 열이 오르네. 누군가 안에서 뒤척이는 게지.', '돌지기는 지키는 게 아니라 갇힌 걸세. 별돌이 심장이거든. 꺼내면 잠들고, 또 깨어나고.'],
  },
]
export const FOLK = [...RAIDERS, ...SETTLERS]
export const personOf = (id: string): Person | undefined => FOLK.find((p) => p.id === id)

export type Mood = 'see' | 'hurt' | 'help' | 'win' | 'fall' | 'idle' | 'lost' | 'chief' | 'dawn' | 'dusk' | 'hello' | 'dear' | 'wary' | 'thief' | 'halt' | 'wake' | 'flee' | 'cheer' | 'yield' | 'truce' | 'bye' | 'thanks' | 'deal' | 'bell'
/** What they call out. One is picked by chance. */
export const LINES: Record<Band, Partial<Record<Mood, string[]>>> = {
  free: {},
  settler: {
    see: ['약탈자다!', '무기를 들어!', '저쪽이다!'],
    hurt: ['아야! 왜 이래!', '미쳤어?', '사람 살려!'],
    help: ['경비! 이쪽이야!', '막아!', '혼자 두지 마!'],
    win: ['섬이 알아서 데려가겠지.', '해변에서 머리 좀 식혀.'],
    fall: ['왜… 나한테….', '해변에서… 보자….'],
    lost: ['가 버렸군.', '다시 오기만 해 봐.'],
    idle: ['오늘 물때가 좋네.', '저 나무 그늘이 제일 시원해.', '섬지기가 지나간 자리에 꽃이 폈더라.', '빵 냄새 좋다.', '어제 병이 하나 떠내려왔대.', '지붕을 한 번 손봐야겠어.'],
    dawn: ['좋은 아침!', '바다가 뭘 두고 갔을까?', '오늘도 섬이 떠 있네.'],
    dusk: ['불가로 와서 앉아.', '오늘 하루도 갔네.', '별이 가깝다.', '누가 노래 좀 해 봐.', '늑대 우는 소리, 들었어?'],
    hello: ['안녕!', '왔어?', '어서 와.'],
    dear: ['반갑다, 친구!', '기다렸어!', '밥은 먹었어?'],
    wary: ['저 사람이야….', '가까이 오지 마.', '문을 닫아.'],
    thief: ['도둑이야!', '거기, 손 떼!', '내 물건이야!'],
    halt: ['거기 서라!', '무기를 내려라!'],
    wake: ['으음… 누구야?', '한밤중이잖아….', '무슨 일이야?'],
    flee: ['사람 살려!', '경비! 경비!', '도망쳐!'],
    cheer: ['거기다!', '잘한다!', '한 방 먹여!', '봐주지 마!'],
    thanks: ['고마워. 잊지 않을게.', '이 은혜는 꼭 갚지.'],
    deal: ['좋은 거래였어.', '또 와.', '잘 쓰게나.'],
    bell: ['약탈자다! 종을 쳐!', '다들 일어나! 약탈자다!'],
  },
  raider: {
    see: ['가진 것 다 내려놔!', '길을 잘못 들었군.', '저기 하나 온다!', '바다가 또 선물을 보냈네.', '거기 서!'],
    hurt: ['제법인데?', '윽, 이놈이!', '피를 봤으니 그냥은 못 보낸다.'],
    help: ['둘러싸!', '놓치지 마!', '도망갈 길을 막아!'],
    win: ['맨몸으로 왔다 맨몸으로 가는군.', '다음엔 더 좋은 걸 들고 와라.', '오늘 저녁은 고기다.'],
    fall: ['이 섬은… 다시… 깨어나게 하지…', '두고… 보자…', '두령이… 가만있지 않을…'],
    lost: ['쳇, 놓쳤군.', '발은 빠르네.'],
    hello: ['어, 너냐.', '빈손으로 왔냐?', '앉아라.'],
    dear: ['우리 식구 왔네!', '한탕 하러 갈까?'],
    truce: ['말이 통하는군. 오늘은 보내 주지.', '좋아, 이걸로 셈은 끝났다.'],
    yield: ['현명하군. 꺼져라.', '목숨값으로 받아 두지.'],
    thief: ['우리 걸 훔쳐? 간이 부었군!', '손모가지를 내놔라!'],
    wake: ['누구냐!', '죽고 싶냐?'],
    cheer: ['죽여라!', '그래, 그거야!', '허리를 써!'],
    thanks: ['쓸 만한 놈이군.', '기억해 두지.'],
    deal: ['어디서 났는지는 안 묻는다.', '좋은 물건이군.'],
    chief: ['쓸모없는 것들. 비켜라, 내가 한다.', '여기까지 온 건 네가 처음이다.'],
    idle: ['오늘은 바다가 뭘 토해 냈을까.', '돌지기가 밤마다 움직인다던데.', '두령이 고기 태우면 가만 안 둔댔어.', '별돌 하나면 배도 살 수 있다더라.', '마을 놈들 장작 쌓아 둔 것 봤나?', '무기는 손에 익은 게 최고지.'],
  },
}
