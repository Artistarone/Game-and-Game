// Who lives on the islands besides you, what they wear and what they say.
// All their names and lines live here, so they can be edited or translated in one place.

import type { GearSlot, ItemId, SkillId, Tag } from './data.ts'

/** Settlers and raiders on the first island, the harbour, the wanderers of the red and the white island, and those who live off ships. */
export type Band = 'free' | 'settler' | 'raider' | 'port' | 'nomad' | 'pirate'
export type Job =
  | 'bandit' | 'chief' | 'guard' | 'cook' | 'smith' | 'tailor' | 'farmer' | 'fisher' | 'woodman' | 'hunter' | 'healer'
  | 'boss' | 'fence' | 'keeper' | 'fighter' | 'gambler' | 'shipwright' | 'sailor' | 'caravan' | 'tamer' | 'escort' | 'drummer' | 'whaler' | 'captain'
export const JOBS: Record<Job, string> = {
  bandit: '약탈자', chief: '약탈자 두령', guard: '경비', cook: '요리사', smith: '대장장이', tailor: '옷장이', farmer: '농부', fisher: '낚시꾼', woodman: '나무꾼', hunter: '사냥꾼', healer: '치료사',
  boss: '항구 주인', fence: '암거래상', keeper: '등대지기', fighter: '싸움꾼', gambler: '노름꾼', shipwright: '배목수', sailor: '뱃사람', caravan: '대상 우두머리', tamer: '조련사', escort: '호위', drummer: '북재비', whaler: '고래잡이', captain: '해적 선장',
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
  /** The first thing they ever say to somebody, and what they say after that. */
  hello?: string[]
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

/** The harbour that answers to nobody. Places are counted from the middle of its island. */
export const HARBOUR: Person[] = [
  {
    id: 'p-seorin', name: '까마귀 서린', band: 'port', job: 'boss', look: [1, 2, 0, 0, 0], max: 280, skill: 48, nerve: 0.85, post: [17, -5], purse: 420, brave: true,
    gear: { hand: ['sword', ['gold', 'oak', 'fiber'], 3], body: ['leather', ['hideShark', 'fiber'], 2, 0x343944], head: ['hat', ['fiber'], 2, 0x343944], back: ['cape', ['feather', 'fiber'], 2, 0x343944] },
    wants: ['gold', 'pearl', 'star', 'ambergris', 'ivory', 'frostHeart', 'wormTooth'], likes: ['ambergris', 'pearl'],
    hello: ['배는 묶었나? 여기선 묶어 둔 것만 네 거야. 나는 서린. 이 부두가 내 손바닥이지.', '또 왔네. 통행료 얘기라면 들을 귀가 있어.', '까마귀들이 네 얘기를 하더군.'],
    tales: ['여기엔 법이 없어. 나만 있지.', '돈을 뺏겨도, 얼굴을 맞아도, 나한테 오지 마. 그건 네 일이야.', '바다에서 붉은 돛을 보거든 둘 중 하나야. 통행세를 냈거나, 헤엄을 잘 치거나.', '섬고래가 지나간 자리를 뒤져 봐. 용연향 한 덩이면 이 부두 절반을 산다.', '비연한테 배를 준 건 나야. 돌려받을 생각은 없고.', '나도 처음엔 맨몸으로 떠밀려 왔어. 주운 건 까마귀 한 마리뿐이었지. 그놈이 첫 손님을 물어다 줬고.'],
  },
  {
    id: 'p-dambi', name: '담비', band: 'port', job: 'fence', look: [0, 1, 4, 0, 0], max: 110, skill: 20, nerve: 0.55, post: [9, -9], purse: 520,
    gear: { hand: ['twin', ['sting', 'birch', 'fiber'], 1], body: ['leather', ['hideFrost', 'fiber'], 1, 0x4a2a30], head: ['hood', ['hideScorp', 'fiber'], 1] },
    keeps: [['chart', 2], ['obsidian', 3], ['crystal', 2], ['dyeInk', 2], ['dyeJade', 2], ['dyeWhite', 2], ['sulfur', 6], ['gold', 2]], wants: ['gem', 'metal', 'hide', 'fish', 'gold', 'ivory', 'pearl', 'coral', 'feather'], likes: ['crystal', 'chart'],
    makes: [['cape', ['feather', 'fiber'], 1, 0xd64a3c], ['twin', ['obsidian', 'birch', 'fiber'], 2], ['hood', ['hideScorp', 'fiber'], 1, 0x343944], ['bow', ['spruce', 'sharkTooth', 'fiber']], ['staff', ['coral', 'birch', 'fiber']]],
    hello: ['쉿. 뭘 팔러 왔든 어디서 났는지는 말하지 마. 담비라고 불러.', '오늘은 눈이 반짝이는 걸 가져왔네?', '손부터 보여 줘. …좋아, 빈손은 아니네.'],
    tales: ['어디서 났냐고? 바다에서. 여기 물건은 다 바다에서 났어.', '지도는 진짜야. 반은.', '붉은 섬에선 금을, 눈섬에선 상아를 사 와. 거꾸로 팔면 바보고.', '주머니 조심해. 나도 조심하고 있어. 네 손.', '등대지기는 표시 없는 섬도 안대. 술 말고 달고기를 갖다줘 봐.', '팔지 않는 게 하나 있어. 이름이야. 담비는 빌린 거고.'],
  },
  {
    id: 'p-oksim', name: '솥뚜껑 옥심', band: 'port', job: 'cook', look: [2, 1, 1, 1, 0], max: 160, skill: 22, nerve: 0.5, post: [8, -18], purse: 160, also: { cook: 55 },
    gear: { hand: ['hammer', ['copper', 'oak', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 1, 0xd64a3c] },
    keeps: [['bread', 6], ['tuna', 3], ['crab', 5], ['bandage', 4], ['coconut', 5]], wants: ['food', 'fish', 'barley'], likes: ['swordfish', 'pumpkin'],
    hello: ['첫 그릇은 반값이야. 거짓말이고, 앉아. 옥심이야.', '배에서 나는 소리가 여기까지 들려.', '솥은 늘 끓고 있어. 뭐가 들었는지는 묻지 말고.'],
    tales: ['싸우려면 나가서 싸워. 솥 엎으면 내가 끝낸다.', '게는 물이 빠질 때 잡아. 껍데기째 구워야 하고.', '다랑어랑 청새치는 배 위에서만 물어. 뭍에서 던져 봐야 헛손질이야.', '추운 데 갈 거면 스튜를 싸 가. 뱃속부터 데워야 안 얼어.', '외상은 안 돼. 죽은 놈들 외상이 저 벽만큼이야.'],
  },
  {
    id: 'p-dogyeom', name: '박치기 도겸', band: 'port', job: 'fighter', look: [3, 4, 0, 1, 2], max: 330, skill: 50, nerve: 0.9, post: [-21, 23], purse: 200, brave: true,
    gear: { hand: ['hammer', ['iron', 'oak', 'hideBoar'], 2], body: ['fur', ['hideMammoth', 'bone', 'fiber'], 1] },
    likes: ['meat', 'ivory'], wants: ['meat', 'bandage', 'iron'],
    hello: ['어깨를 보니 알겠다. 때려 본 적은 있는데 맞아 본 적은 적군. 도겸이다.', '왔냐. 몸은 풀었고?', '터는 비어 있다. 채우는 건 네 몫이고.'],
    tales: ['돈 걸 거야? 안 걸 거면 비켜, 그림자 진다.', '땅에 뜬 붉은 자국은 거짓말을 안 해. 거짓말은 사람이 하지.', '한 번 맞고 한 번 구르고 한 번 때려. 그게 다야.', '눈섬 거인이랑 붙어 보는 게 꿈이야. 심장이 얼음이라며?', '진 사람한테 술 사는 게 여기 유일한 법이야.'],
  },
  {
    id: 'p-hongi', name: '여섯눈 홍이', band: 'port', job: 'gambler', look: [1, 3, 6, 0, 0], max: 90, skill: 14, nerve: 0.6, post: [20, 5], purse: 260,
    gear: { hand: ['sword', ['copper', 'birch', 'fiber'], 1], body: ['leather', ['feather', 'fiber'], 1, 0xe9b22e], back: ['cape', ['hideSeal', 'fiber'], 1, 0x2fa58c] },
    likes: ['coin', 'gold', 'dyeYellow'], wants: ['gold', 'pearl'],
    hello: ['앉아, 앉아! 주사위는 사람을 안 가려. 여섯눈 홍이야.', '오늘 네 얼굴에 여섯이 보이는데?', '딴 돈은 들고 가는 게 아니라 다시 거는 거야.'],
    tales: ['주사위는 정직해. 던지는 손이 문제지.', '비기면 내가 이겨. 그게 자릿세야.', '손재주가 있으면 눈 하나쯤 바꿔도 돼. 안 들키면.', '여섯이 두 번 나온 날 섬이 하나 떠올랐대. 난 그 말 믿어.', '딴 돈은 배에 싣지 마. 붉은 돛이 냄새를 맡아.'],
  },
  {
    id: 'p-mireu', name: '톱밥 미르', band: 'port', job: 'shipwright', look: [4, 0, 3, 1, 1], max: 140, skill: 12, nerve: 0.35, post: [14, 18], purse: 240, also: { build: 70, wood: 40 },
    gear: { hand: ['axe', ['iron', 'spruce', 'fiber'], 2], body: ['leather', ['hideDeer', 'fiber'], 1, 0x5f86a0] },
    keeps: [['oak', 30], ['fiber', 24], ['palm', 14], ['firepot', 4]], wants: ['wood', 'hide', 'fiber', 'sulfur', 'iron'], likes: ['spruce', 'hideMammoth'],
    hello: ['발밑 조심, 못 떨어졌어. 미르야. 배라면 뭐든 말해.', '네 배, 이물이 긁혔던데.', '나무 냄새 좋지? 이게 배가 될 냄새야.'],
    tales: ['배는 셋만 알면 돼. 나무, 가죽, 겁.', '바람을 등지면 빠르고 안으면 느려. 돛이 부푸는 쪽을 봐.', '바위에 빨리 박으면 깨지고 천천히 박으면 긁혀. 그러니까 뭍 가까이선 천천히.', '나무 셋이면 구멍 하나는 막아. 배 안에 늘 싣고 다녀.', '뗏목으로 먼바다에 나가지 마. 상어가 널빤지째 물어뜯어.', '언젠가 섬고래 등에 집을 짓고 싶어. 움직이는 부두라니, 세금도 못 걷지.'],
  },
  {
    id: 'p-chohui', name: '붉은 바늘 초희', band: 'port', job: 'healer', look: [0, 1, 5, 0, 0], max: 100, skill: 26, nerve: 0.55, post: [8, 9], purse: 120, also: { forage: 40 },
    gear: { hand: ['staff', ['coral', 'birch', 'fiber'], 2], body: ['leather', ['hideDeer', 'fiber'], 1, 0xd64a3c], head: ['hood', ['hideDeer', 'fiber'], 1, 0xd64a3c] },
    keeps: [['bandage', 10], ['snowberry', 5], ['coral', 3], ['dyeRed', 3]], wants: ['sting', 'coral', 'flower', 'snowberry', 'bone'], likes: ['sting', 'flowerRed'],
    hello: ['어디 찢어졌어? 인사까지는 공짜, 그다음은 아니야. 초희.', '살아 있네. 다행이야.', '그 자리, 또 벌어졌지?'],
    tales: ['어디 찢어졌어? 값은 먼저.', '전갈 독은 약이 되기도 해. 독침 있으면 가져와.', '산호는 얕은 바다 밑에 있어. 지팡이에 물리면 빼앗은 숨이 돌아오지.', '링에서 진 사람 셋 중 둘은 이리로 와. 하나는 바다로 가고.', '눈딸기는 얼어 죽기 직전에 먹어도 산다는데, 해 본 사람은 말이 없더라.'],
  },
  {
    id: 'p-morae', name: '등지기 모래', band: 'port', job: 'keeper', look: [1, 3, 7, 0, 1], max: 85, skill: 10, nerve: 0.4, post: [-29, -29], purse: 60,
    gear: { hand: ['torch', ['branch', 'fiber'], 1], body: ['leather', ['hideMoose', 'fiber'], 1], head: ['hood', ['hideSeal', 'fiber'], 1] },
    keeps: [['chart', 1], ['bandage', 2]], likes: ['moonfish', 'bread', 'stew'], wants: ['food', 'fuel'],
    hello: ['불을 보고 왔구먼. 그럼 됐네. 모래라고 하네.', '오늘 밤도 불은 켜져 있을 걸세.', '바람이 서쪽에서 오는군. 안개 냄새가 나.'],
    tales: ['불은 한 번도 꺼뜨린 적 없네. 꺼지면 어느 섬이 먼저 길을 잃을지 모르거든.', '동쪽으로 끝까지 가면 붉은 섬, 거기서 북서로 한참이면 눈섬이야. 눈섬에서 서쪽은… 안개뿐이지.', '안개 속에서 보랏빛이 비치는 밤이 있어. 갔다 온 배는 없네.', '섬고래는 해 도는 반대로 돈다네. 물을 뿜을 때 곁에 있으면 무언가 두고 가지.', '이 섬들은 뿌리가 없어. 다 떠 있는 거야. 가끔 하나씩 가라앉고, 하나씩 떠오르고.', '나는 여기서 누굴 기다리냐고? 가라앉은 섬에서 올 배를.'],
  },
  {
    id: 'p-manseok', name: '술통 만석', band: 'port', job: 'sailor', look: [2, 0, 3, 1, 2], max: 120, skill: 10, nerve: 0.2, post: [27, 17], purse: 15,
    gear: { body: ['leather', ['hideDeer', 'fiber'], 0, 0x7c8a3e] },
    likes: ['stew', 'crab', 'coconut'], tales: ['으흐… 배가 두 척으로 보이네. 하나는 내 거였는데.', '바위섬에 묻었지. 뭘? …그걸 잊었어.', '가라앉은 궤짝은 물 위에서 빛이 어른거려. 갈고리로 걸면 돼. 근데 상어가 먼저 와.', '하얀 거인이 숨을 들이쉬면 옆으로 뛰어. 앞에 있으면 고드름이 된다고.', '모래 위에선 살금살금. 뛰면 모래왕이 듣는다. 내 친구는 뛰었어.'],
    hello: ['으허, 둘이나 왔네! …하나야? 만석이야, 만석.', '너 어제도 왔지? 내일이었나?', '한 모금만… 아니, 반 모금만.'],
  },
]
/** The caravan that rests under the palms of the red island. */
export const CARAVAN: Person[] = [
  {
    id: 'n-sara', name: '해무늬 사라', band: 'nomad', job: 'caravan', look: [3, 2, 0, 0, 0], max: 170, skill: 30, nerve: 0.65, post: [-3, -1], purse: 260, brave: true,
    gear: { hand: ['spear', ['gold', 'oak', 'fiber'], 2], body: ['leather', ['feather', 'fiber'], 2, 0xe9b22e], head: ['hood', ['hideDeer', 'fiber'], 1, 0xf3f0e6], back: ['cape', ['feather', 'fiber'], 1, 0xd64a3c] },
    keeps: [['date', 14], ['cactus', 8], ['gold', 3], ['sulfur', 8]], wants: ['coconut', 'ice', 'snowberry', 'iron', 'frostIron', 'fish', 'hideMammoth'], likes: ['ice', 'snowberry', 'pearl'],
    hello: ['물을 건너온 사람은 먼저 그늘에 앉아요. 사라예요. 이 대상을 이끌죠.', '그림자가 길어질 때 잘 왔어요.', '당신 자리는 늘 비워 둬요.'],
    tales: ['그늘에 앉아요. 여기서는 그늘이 인사예요.', '한낮에는 걷지 말고, 걷더라도 모자를 써요. 밀짚이 쇠보다 나아요.', '모래에서 뛰지 마요. 발소리를 듣는 것이 있어요. 갈비뼈가 솟은 곳은 그것이 먹고 남긴 자리고요.', '얼음을 본 적이 있어요. 딱 한 번. 손에서 사라지는 돌이라니, 값을 매길 수가 없었죠.', '우리는 가라앉은 섬에서 왔어요. 그래서 물보다 모래를 믿어요.', '모래왕은 왕이 아니에요. 이 섬의 심장을 감고 자는 거예요. 놓으면 섬도 놓이니까.'],
  },
  {
    id: 'n-nuri', name: '바람귀 누리', band: 'nomad', job: 'tamer', look: [2, 1, 2, 0, 0], max: 105, skill: 18, nerve: 0.5, post: [-6, 4], purse: 90, also: { tame: 66 },
    gear: { hand: ['bow', ['palm', 'flint', 'fiber'], 1], body: ['leather', ['feather', 'fiber'], 1, 0x2fa58c], head: ['hat', ['fiber'], 1] },
    keeps: [['feather', 8], ['date', 6], ['meat', 4]], wants: ['date', 'cactus', 'berry', 'fiber'], likes: ['berry', 'feather'],
    makes: [['cape', ['feather', 'fiber'], 1, 0x2fa58c], ['pack', ['feather', 'fiber']], ['leather', ['feather', 'fiber'], 1, 0xe9b22e]],
    hello: ['움직이지 마요! …됐어요, 이제 안 도망가요. 누리예요.', '얘가 당신 냄새를 기억하네요.', '오늘은 바람이 빨라요. 타기 좋은 날이에요.'],
    tales: ['달음새는 대추야자를 좋아해요. 선인장도. 쫓아가면 못 잡고, 내밀면 와요.', '등에 타면 바람이 귀를 막아요. 그래서 제 별명이 이거예요.', '큰뿔은 힘, 달음새는 발. 털코끼리는… 집이 걸어가는 거죠.', '달음새는 뒷발질을 해요. 놀라게 했으면 옆으로 비켜서요.', '새끼 때 제 이름을 불러 준 새가 있었어요. 진짜예요.'],
  },
  {
    id: 'n-harang', name: '저울 하랑', band: 'nomad', job: 'smith', look: [4, 0, 0, 1, 2], max: 130, skill: 16, nerve: 0.4, post: [-7.2, -5], purse: 220, also: { craft: 66, mine: 50 },
    gear: { hand: ['pick', ['iron', 'oak', 'fiber'], 1], body: ['leather', ['hideScorp', 'fiber'], 1] },
    keeps: [['sandstone', 14], ['goldOre', 4], ['copper', 5]], wants: ['goldOre', 'gold', 'crystal', 'coral', 'frostIron', 'sulfur'], likes: ['crystal', 'frostHeart', 'coral'],
    makes: [['sword', ['gold', 'palm', 'fiber'], 2], ['helm', ['gold', 'hideDeer', 'fiber']], ['plate', ['gold', 'hideDeer', 'fiber']], ['spear', ['sting', 'palm', 'fiber']], ['staff', ['copper', 'palm', 'fiber'], 2]],
    hello: ['저울 앞에서는 다 같은 무게야. 하랑이다.', '무겁게 왔군. 가볍게 해 주지.', '쇳물이 식기 전에 말해.'],
    tales: ['금은 무르지만 사람은 더 무르지. 그래서 금을 두르는 거야.', '노란 줄 박힌 바위는 협곡 안쪽이랑 상 위에 있어. 두 개 녹여 하나 나오고.', '유황에 끈이랑 그릇이면 불항아리가 돼. 물 위에서도 타니까 배에 두면 든든하지.', '전갈 껍질은 쇠보다 가볍고 가죽보다 질겨. 문제는 전갈이 안 벗어 준다는 거야.', '저울은 거짓말을 못 해. 그래서 다들 내 저울을 싫어하지.'],
  },
  {
    id: 'n-iseul', name: '두건 이슬', band: 'nomad', job: 'escort', look: [2, 1, 0, 1, 0], max: 210, skill: 36, nerve: 0.75, post: [-13, -7], purse: 60, brave: true,
    gear: { hand: ['twin', ['iron', 'oak', 'fiber'], 2], body: ['leather', ['hideScorp', 'fiber'], 2, 0xf3f0e6], head: ['hood', ['hideDeer', 'fiber'], 1, 0xf3f0e6], back: ['cape', ['hideDeer', 'fiber'], 1, 0xf3f0e6] },
    likes: ['stew', 'coconut'], wants: ['bandage', 'meat'],
    hello: ['손은 보이는 데 두고. …좋아. 이슬이야.', '오는 길에 발자국은 몇이었어?', '뒤는 내가 볼게. 앉아.'],
    tales: ['협곡 벽에 등을 붙이고 다녀. 전갈은 앞에서 집게로 잡고 위에서 찔러.', '꼬리가 뒤로 젖혀지면 비켜. 찔리면 힘이 빠져.', '낮엔 협곡이 서늘하고 밤엔 바위가 따뜻해. 거꾸로 다니는 놈이 죽어.', '모래왕이 고개를 숙이면 물러나. 고개를 들면 더 멀리.'],
  },
  {
    id: 'n-maru', name: '북치는 마루', band: 'nomad', job: 'drummer', look: [3, 3, 1, 0, 1], max: 95, skill: 8, nerve: 0.3, post: [-6, -5], purse: 40,
    gear: { body: ['leather', ['hideDeer', 'fiber'], 1, 0xe07a3e], head: ['hat', ['fiber'], 1, 0xd64a3c] },
    keeps: [['date', 5], ['bone', 6]], likes: ['bread', 'flowerYellow', 'crab'], wants: ['bone', 'hide'],
    hello: ['둥! 놀랐어요? 마루예요. 인사는 북으로 해요.', '발이 먼저 박자를 타네요!', '오늘 밤 노래에 당신 이름을 넣을까 하는데요.'],
    tales: ['북은 전갈 껍질로 메워요. 소리가 붉거든요.', '밤이 되면 불가로 와요. 여기선 추는 사람이 손님이에요.', '모래왕은 북소리를 좋아해요. 그래서 갈비뼈 근처에선 절대 안 쳐요.', '이 노래는 끝이 없어요. 끝나면 섬이 가라앉는대요. 그래서 다음 사람이 이어 부르죠.'],
  },
]
/** Two who have stayed where nobody stays. */
export const WHALERS: Person[] = [
  {
    id: 'w-mureu', name: '고래뼈 무르', band: 'nomad', job: 'whaler', look: [1, 3, 7, 1, 2], max: 220, skill: 38, nerve: 0.7, post: [4, 4], purse: 110, brave: true, also: { craft: 50 },
    gear: { hand: ['spear', ['ivory', 'spruce', 'fiber'], 2], body: ['fur', ['hideMammoth', 'bone', 'fiber'], 2], head: ['hood', ['hideSeal', 'fiber'], 1] },
    keeps: [['hideSeal', 5], ['hideFrost', 3], ['meat', 6], ['ivory', 2], ['spruce', 14]], wants: ['bread', 'barley', 'pumpkin', 'date', 'fiber', 'sulfur', 'gold'], likes: ['bread', 'date', 'stew'],
    makes: [['fur', ['hideFrost', 'bone', 'fiber']], ['cape', ['hideFrost', 'fiber'], 1, 0xf3f0e6], ['hood', ['hideSeal', 'fiber']], ['fur', ['hideMammoth', 'bone', 'fiber']], ['leather', ['hideSeal', 'fiber']], ['spear', ['ivory', 'spruce', 'fiber']]],
    hello: ['산 사람이 걸어오다니. 눈 털고 앉게. 무르라고 하네.', '발가락은 아직 다 있나? 잘했네.', '불은 자네 몫도 있네.'],
    tales: ['그 차림으로? …불 옆에 앉게. 말은 그다음이야.', '가죽옷은 바람을 막고 털옷은 겨울을 막지. 털코끼리 털이면 눈보라도 잔소리로 들려.', '털코끼리는 하나를 건드리면 다 온다네. 눈딸기를 내밀면 얘기가 다르고.', '고래는 이제 안 잡아. 등에 나무가 자라는 걸 본 뒤로는. 누군가의 섬일지도 모르잖나.', '언덕 꼭대기에 흰거인이 앉아 있어. 숨을 들이쉬면 옆으로 뛰어. 구덩이에 박힌 놈들을 여럿 봤네.', '그 거인 말이야, 눈물이 얼어서 심장이 됐다더군. 누굴 기다리다 그리된 거래.'],
  },
  {
    id: 'w-seha', name: '눈먼 세하', band: 'nomad', job: 'fisher', look: [0, 2, 7, 0, 0], max: 95, skill: 12, nerve: 0.4, post: [-48.4, -33.4], purse: 50, also: { fish: 80 },
    gear: { hand: ['rod', ['spruce', 'fiber'], 2], body: ['fur', ['hideFrost', 'bone', 'fiber'], 1], head: ['hood', ['hideMammoth', 'fiber'], 1, 0x3f6fc4] },
    keeps: [['sweetfish', 6], ['snowberry', 6], ['moonfish', 1]], wants: ['bread', 'berry', 'fiber'], likes: ['berry', 'coconut'],
    hello: ['발소리가 가볍네. 바다에서 왔구나. 세하야.', '너구나. 걸음으로 알아.', '쉿, 찌가 움직였어. …아니네. 말해.'],
    tales: ['쉿. 얼음이 말하는 중이야.', '눈은 안 보여도 찌는 보여. 손끝으로.', '구멍은 내가 열어 둬. 닫히면 호수가 숨을 못 쉬거든.', '동쪽 웅덩이에서 김이 나. 거기 들어가면 뼈까지 녹아. 좋은 쪽으로.', '밤하늘이 초록으로 흔들리면 달고기가 올라와. 색은 몰라도 소리는 알아.'],
  },
]
/** The red sail that is seen off the harbour. */
export const PIRATES: Person[] = [
  {
    id: 'x-biyeon', name: '붉은 돛 비연', band: 'pirate', job: 'captain', look: [2, 2, 5, 0, 0], max: 260, skill: 44, nerve: 0.8, post: [0, 0], purse: 180,
    gear: { hand: ['sword', ['iron', 'oak', 'fiber'], 2], body: ['leather', ['hideShark', 'fiber'], 2, 0xd64a3c], head: ['hat', ['fiber'], 1, 0x343944], back: ['cape', ['hideSeal', 'fiber'], 1, 0xd64a3c] },
    likes: ['pearl', 'gold'],
  },
  {
    id: 'x-duchi', name: '갈고리 두치', band: 'pirate', job: 'bandit', look: [3, 4, 0, 1, 2], max: 110, skill: 16, nerve: 0.4, post: [0, 0], purse: 40,
    gear: { hand: ['spear', ['sharkTooth', 'oak', 'fiber'], 1], body: ['leather', ['hideBoar', 'fiber'], 1] },
  },
  {
    id: 'x-semo', name: '불똥 세모', band: 'pirate', job: 'bandit', look: [1, 1, 4, 0, 0], max: 85, skill: 20, nerve: 0.55, post: [0, 0], purse: 40,
    gear: { hand: ['bow', ['pine', 'iron', 'fiber'], 1], body: ['leather', ['hideDeer', 'fiber'], 1, 0x343944], head: ['hood', ['hideDeer', 'fiber'], 1, 0xd64a3c] },
  },
  {
    id: 'x-nodan', name: '노단', band: 'pirate', job: 'bandit', look: [2, 0, 2, 0, 1], max: 85, skill: 18, nerve: 0.5, post: [0, 0], purse: 30,
    gear: { hand: ['bow', ['birch', 'flint', 'fiber'], 1], body: ['leather', ['hideSeal', 'fiber'], 1] },
  },
]
export const FOLK = [...RAIDERS, ...SETTLERS, ...HARBOUR, ...CARAVAN, ...WHALERS, ...PIRATES]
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
  port: {
    hurt: ['오호, 해보자고?', '여기가 어딘지 모르나?', '좋아, 말릴 사람도 없겠다.'],
    help: ['오, 싸움이다!', '어느 쪽에 걸까?'],
    win: ['바다로 돌아가.', '주머니는 내가 맡아 두지.', '다음엔 돈을 걸고 해.'],
    fall: ['이 외상은… 달아 둬….', '하필… 오늘….'],
    lost: ['도망은 잘 치네.', '물고기한테나 가라.'],
    hello: ['새 얼굴이네.', '돈 냄새가 나는데.', '배는 어디 댔어?'],
    dear: ['단골 왔네!', '오늘은 뭘 갖고 왔어?', '앉아, 앉아!'],
    wary: ['뒤를 조심해.', '눈 마주치지 마.'],
    thief: ['내 주머니에 손이 두 개네? 하나는 네 거고?', '잡았다, 이 손!'],
    wake: ['해가 중천이면 깨워….', '뭐야, 배 떠나?'],
    cheer: ['피! 피! 피!', '왼쪽! 왼쪽!', '열 개 걸었다, 지지 마!', '누가 솥뚜껑 좀 쳐 봐!'],
    thanks: ['빚은 갚는다. 늦어도.', '너 이름이 뭐랬지?'],
    deal: ['본 적 없는 거다, 우리.', '환불은 바다에서 해.', '좋은 거래였어. 나한테.'],
    dusk: ['한 곡 뽑아 봐!', '붉은 돛이 돌아왔대.', '오늘 등대 불빛이 붉던데.', '여섯! 여섯 나와라!'],
    idle: ['물때가 바뀌면 배가 하나 들어온대.', '까마귀가 지켜본다. 허튼짓 마.', '부두 널빤지가 또 하나 없어졌어.', '고래 노래 들었어? 어젯밤에.', '금은 붉은 섬에, 상아는 눈섬에.', '저 배, 어제는 이름이 달랐는데.'],
  },
  nomad: {
    hurt: ['무슨 짓이에요!', '피를 부르는군.', '손님인 줄 알았는데!'],
    help: ['둘러서!', '불에서 떨어지지 마!'],
    win: ['묻어 주는 이도 없겠군.', '바람이 지워 줄 거요.'],
    fall: ['노래를… 이어 줘….', '별이… 가깝네….'],
    lost: ['가게 둬.', '이 땅이 알아서 할 거요.'],
    hello: ['먼 길 왔네요.', '앉아서 숨부터 돌려요.', '바다를 건너왔다고요?'],
    dear: ['벗이 왔다!', '당신 몫을 남겨 뒀어요.'],
    wary: ['저 사람 눈을 봐.', '짐을 묶어.'],
    thief: ['손님의 손이 짐 속에 있네?', '도둑질은 물보다 비싸다!'],
    wake: ['벌써 떠날 시간이에요?', '바람이 바뀌었나?'],
    cheer: ['발을 봐, 발을!', '좋다!'],
    thanks: ['길에서 진 빚은 길에서 갚아요.', '이 얘기는 노래가 될 거요.'],
    deal: ['공평한 저울이었어요.', '다음 섬에서 또 봐요.'],
    dawn: ['그림자가 길 때 움직여요.', '물주머니부터 채워요.'],
    dusk: ['불가로 와요.', '북 좀 쳐 봐, 마루!', '오늘은 별이 시끄럽네.', '이 노래, 다음은 당신이 불러요.'],
    idle: ['모래 밑에서 소리가 났어.', '그늘이 한 뼘 옮겨 갔네.', '달음새가 잠을 설쳤어.', '바람 냄새가 바뀌었어.', '얼음 이야기 또 해 줘.'],
  },
  pirate: {
    see: ['돛 내려!', '짐칸이 묵직해 보이는데!', '붉은 돛이다! 겁나지?', '작살 준비!', '바람을 등졌다, 붙어!'],
    hurt: ['갑판에 피 묻었잖아!', '이게 어디서!'],
    help: ['옆으로 붙여!', '불항아리 가져와!', '돛부터 태워!'],
    win: ['잘 떠다녀라!', '배는 두고 가라!'],
    fall: ['물은… 싫은데….', '선장…!'],
    lost: ['뭍으로 튀었군.', '다음 물때에 보자.'],
    idle: ['바람 좋다!', '저기 섬고래다. 건드리지 마.', '럼이 떨어졌어.', '까마귀가 셈하래.'],
    truce: ['통행세 냈네. 지나가.', '말이 통하네. 가라!'],
    halt: ['돛 내려!', '거기 배, 멈춰!'],
  },
}
