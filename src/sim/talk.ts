// What two people can say to each other, and what follows from it.

import { SPECIES, item, type Species } from './data.ts'
import { bound, maxHp } from './fight.ts'
import type { Errand } from './folk.ts'
import { accord, call, duel, feel, jail, pay, speak, stir, surrender, warm } from './law.ts'
import { JOBS, personOf } from './people.ts'
import { HUT, RUINS } from './terrain.ts'
import { aimAt, josa, type Player, type World } from './world.ts'

export type Topic = 'tale' | 'news' | 'trade' | 'ask' | 'promise' | 'give' | 'with' | 'part' | 'duel' | 'pocket' | 'fight' | 'wake' | 'pay' | 'jail' | 'resist' | 'pact' | 'raid'
export interface Choice {
  id: Topic
  label: string
  /** Why it cannot be done right now, or what it takes. */
  note?: string
  off?: boolean
  /** Not something one does to a friend. */
  bad?: boolean
}
export interface Answer {
  say?: string
  open?: 'trade' | 'pocket' | 'close'
}

const pick = <T>(w: World, list: readonly T[]): T => list[Math.floor(w.rng() * list.length)]
const and = (s: string) => `${s}${josa(s, '이', '가')}`

/** Whether this one would rather not talk. */
export function cold(w: World, p: Player, q: Player): string | null {
  if (q.band === 'raider') return accord(w, p) ? null : '할 말 없다. 꺼져.'
  if (feel(q, p) <= -40) return pick(w, ['…', '당신하고는 할 말이 없어.', '가까이 오지 마.'])
  return null
}
/** The first thing they say when one walks up. */
export function greet(w: World, p: Player, q: Player): string {
  const m = q.mind!
  const f = feel(q, p)
  if (q.act.k === 'sleep') return '…'
  const no = cold(w, p, q)
  if (no) return no
  if (p.deeds.bounty >= 12 && q.band === 'settler') return pick(w, ['사람들이 당신 얘기를 해. 좋은 얘기는 아니야.', '셈부터 치르고 오지 그래.', '경비가 찾던데.'])
  if (m.ask?.by === p.id) return m.ask.t === 'hunt' && m.ask.got >= m.ask.n ? '정말 해냈군!' : pick(w, ['부탁한 건 어떻게 됐어?', '서두를 건 없어. 잊지만 마.'])
  const day = m.met[p.id]
  m.met[p.id] = w.day
  if (day === undefined) {
    warm(w, q, p, 1)
    return q.band === 'raider' ? '처음 보는 얼굴인데. 뭘 원해?' : pick(w, [`못 보던 얼굴이네. 바다가 보냈구나. 나는 ${q.name}.`, `새로 온 사람이구나. ${q.name}${josa(q.name, '이라고', '라고')} 해.`, `또 한 사람이 눈을 떴네. ${q.name}${josa(q.name, '이야', '야')}.`])
  }
  if (day !== w.day) warm(w, q, p, 1)
  if (q.band === 'raider') return pick(w, ['또 왔냐.', '물건 있으면 꺼내 봐.', '두령 눈에 띄지 마라.'])
  if (p.hp < maxHp(p) * 0.45) return '피투성이잖아! 좀 앉아.'
  if (f >= 50) return pick(w, [`${p.name}! 기다렸어.`, '네가 오면 하루가 길어져. 좋은 뜻으로.', '밥은 먹었어?'])
  if (f >= 20) return pick(w, ['왔어?', '오늘은 뭐 하다 왔어?', '마침 네 얘기 하고 있었어.'])
  const h = w.hour
  return h < 9 ? pick(w, ['좋은 아침.', '바다가 뭘 두고 갔대?']) : h > 18 ? pick(w, ['불 좀 쬐다 가.', '늦었네. 늑대 조심하고.']) : pick(w, ['무슨 일이야?', '응, 듣고 있어.', '일하는 중인데, 말해.'])
}

/** What a guard says to someone with a price on their head. */
export function halted(p: Player, g: Player): string {
  const n = Math.round(p.deeds.bounty)
  return g.id === 's-daon' ? `거기 서. 네 앞으로 조개돈 ${n}개가 달렸어. 내든가, 초소에서 자고 가든가.` : `멈추십시오. 당신 앞으로 조개돈 ${n}개가 걸려 있습니다. 벌금을 내시겠습니까, 하룻밤 묵고 가시겠습니까?`
}

/** What can be done with somebody, here and now. */
export function choices(w: World, p: Player, q: Player, arrest = false): Choice[] {
  const m = q.mind
  if (!m) return []
  const out: Choice[] = []
  if (arrest) {
    const n = Math.round(p.deeds.bounty)
    const have = w.count(p, 'coin')
    return [
      { id: 'pay', label: `벌금 내기: 조개돈 ${n}`, off: have < n, note: have < n ? `${have}개뿐입니다` : undefined },
      { id: 'jail', label: '초소에서 하룻밤 보내기', note: '죄는 씻기고 아침이 옵니다' },
      { id: 'resist', label: '맞서기', bad: true },
    ]
  }
  if (q.act.k === 'sleep') return [{ id: 'wake', label: '깨우기' }, { id: 'pocket', label: '주머니 뒤지기', bad: true }, { id: 'fight', label: '덤비기', bad: true }]
  const f = feel(q, p)
  if (!cold(w, p, q)) {
    out.push({ id: 'tale', label: '이야기하기' })
    if (q.band === 'settler') out.push({ id: 'news', label: '소문 묻기' })
    const shut = q.band === 'settler' && p.deeds.bounty >= 30
    out.push({ id: 'trade', label: '거래하거나 선물하기', off: shut, note: shut ? '수배된 사람과는 거래하지 않습니다' : undefined })
    if (m.ask && m.ask.by === p.id) {
      const ok = m.ask.t === 'hunt' ? m.ask.got >= m.ask.n : w.count(p, m.ask.id!) >= m.ask.n
      out.push({ id: 'give', label: m.ask.t === 'hunt' ? '부탁받은 일을 마쳤다고 하기' : '부탁받은 것 건네기', off: !ok, note: ok ? undefined : m.ask.t === 'hunt' ? `${m.ask.got} / ${m.ask.n}` : `${w.count(p, m.ask.id!)} / ${m.ask.n}` })
    } else if (m.ask && !m.ask.by) out.push({ id: 'ask', label: '도울 일이 있는지 묻기' })
    if (m.with === p.id) out.push({ id: 'part', label: '이제 돌아가라고 하기' })
    else if (m.job !== 'chief') {
      const price = fee(q, p)
      const need = q.band === 'raider' ? p.deeds.raid < 40 : f < 8
      out.push({ id: 'with', label: price ? `같이 가자고 하기: 조개돈 ${price}` : '같이 가자고 하기', off: need || (!!price && w.count(p, 'coin') < price), note: need ? '아직 그럴 사이가 아닙니다' : price && w.count(p, 'coin') < price ? '조개돈이 모자랍니다' : undefined })
    }
    if (m.job === 'chief') {
      if (p.deeds.raid < 40) out.push({ id: 'pact', label: '한패가 되고 싶다고 하기: 조개돈 60', off: w.count(p, 'coin') < 60, note: w.count(p, 'coin') < 60 ? '조개돈이 모자랍니다' : undefined })
      else out.push({ id: 'raid', label: '오늘 밤 마을을 치자고 하기', bad: true, off: !!w.raid || w.plot > 0, note: w.plot > 0 ? '밤 열 시에 모입니다' : undefined })
    } else out.push({ id: 'duel', label: '겨루기 청하기' })
  }
  out.push({ id: 'pocket', label: '주머니 뒤지기', bad: true }, { id: 'fight', label: '덤비기', bad: true })
  return out
}
/** What someone wants for coming along. Friends come for nothing. */
const fee = (q: Player, p: Player) => (q.band === 'raider' ? 25 : feel(q, p) >= 40 ? 0 : q.mind!.job === 'guard' ? 30 : 15)

export function choose(w: World, p: Player, q: Player, id: Topic): Answer {
  const m = q.mind!
  switch (id) {
    case 'tale': return { say: tale(w, p, q) }
    case 'news': return { say: rumour(w, p, q) }
    case 'trade': return { open: 'trade' }
    case 'pocket': return { open: 'pocket' }
    case 'wake':
      q.act = { k: 'idle' }
      m.wait = 6
      warm(w, q, p, -3)
      return { say: pick(w, ['으음… 누구야?', '한밤중이잖아….', '불이라도 났어?']) }
    case 'ask': {
      const a = m.ask!
      return { say: a.t === 'hunt' ? `${errand(a)}만 처리해 줘. ${WHY[a.sp!] ?? ''} 조개돈 ${a.pay}개 줄게.` : `${item(a.id!).name}${josa(item(a.id!).name, '이', '가')} ${a.n}개 필요해. 구해 오면 조개돈 ${a.pay}개 줄게.` }
    }
    case 'promise': {
      m.ask!.by = p.id
      m.ask!.until = w.days + 4
      w.emit({ t: 'task', by: p.id, who: q.id, got: 0, n: m.ask!.n })
      return { say: pick(w, ['고마워. 기다릴게.', '그럴 줄 알았어.', '무리는 하지 말고.']) }
    }
    case 'give': {
      const a = m.ask!
      if (a.t === 'bring' && !w.take(p, a.id!, a.n)) return { say: '아직 모자라는데.' }
      if (a.t === 'hunt' && a.got < a.n) return { say: '아직 남았어.' }
      if (a.t === 'bring') w.give(q, { id: a.id!, n: a.n }, true)
      w.give(p, { id: 'coin', n: a.pay })
      w.gain(p, 'trade', 1.5)
      warm(w, q, p, 11)
      stir(p, { karma: q.band === 'raider' ? -1 : 5, fame: 2, raid: q.band === 'raider' ? 10 : 0 })
      w.emit({ t: 'done', by: p.id, who: q.id })
      m.ask = null
      return { say: pick(w, ['고마워. 잊지 않을게.', '정말 해 왔네! 여기, 약속한 거.', '덕분에 살았어.']) }
    }
    case 'with': {
      const n = fee(q, p)
      if (n && !w.take(p, 'coin', n)) return { say: '맨입으로?' }
      if (n) w.give(q, { id: 'coin', n }, true)
      m.with = p.id
      m.until = w.days + 1
      m.flee = m.hunt = null
      p.talking = null
      w.emit({ t: 'join', by: p.id, who: q.id, on: true })
      speak(w, q, 'dear', 2)
      return { open: 'close' }
    }
    case 'part':
      m.with = null
      w.emit({ t: 'join', by: p.id, who: q.id, on: false })
      return { say: pick(w, ['그래. 또 불러.', '몸조심하고.']) }
    case 'duel': {
      if (q.hp < maxHp(q) * 0.5 || bound(q)) return { say: '지금은 몸이 말이 아니야.' }
      if (feel(q, p) < -15) return { say: '너랑은 싫어.' }
      p.talking = null
      duel(w, p, q)
      return { open: 'close' }
    }
    case 'fight':
      w.use(p, aimAt(q))
      return { open: 'close' }
    case 'pay': {
      const why = pay(w, p)
      return why ? { say: why } : { say: '받았습니다. 이걸로 끝난 일입니다.' }
    }
    case 'jail':
      p.talking = null
      jail(w, p)
      return { open: 'close' }
    case 'resist':
      p.talking = null
      m.held = m.hunt = null
      p.deeds.bounty += 10
      call(w, p, q.x, q.z, true)
      w.emit({ t: 'fled', by: p.id })
      return { open: 'close' }
    case 'pact':
      if (!w.take(p, 'coin', 60)) return { say: '빈손으로?' }
      w.give(q, { id: 'coin', n: 60 }, true)
      stir(p, { raid: Math.max(0, 42 - p.deeds.raid), karma: -12 })
      w.tell(`${and(p.name)} 약탈자와 한패가 됐다.`)
      return { say: '좋다. 이제 우리 불을 쬐어도 된다. 마을 놈들이 알면 싫어하겠지만.' }
    case 'raid':
      w.plot = w.days
      return { say: '하! 마음에 든다. 밤 열 시에 내려간다. 늦지 마라.' }
  }
}
const NAMES: Partial<Record<string, string>> = { raider: '약탈자' }
const WHY: Partial<Record<string, string>> = { wolf: '밤마다 울타리를 긁어.', raider: '더는 참을 수 없어.', bear: '사람을 두 번이나 덮쳤어.', boar: '밭을 다 뒤집어 놔.', rabbit: '새싹이 남아나질 않아.' }

/** One of the things they have to tell. A friend hears more. */
function tale(w: World, p: Player, q: Player): string {
  const all = personOf(q.id)?.tales ?? []
  const f = q.band === 'raider' ? p.deeds.raid : feel(q, p)
  const deep = q.band === 'raider' ? all.length : f >= 50 ? all.length : f >= 20 ? 5 : 3
  const list = all.slice(0, deep)
  if (!list.length) return '별말 없어.'
  const m = q.mind!
  const k = (m.told[p.id] = (m.told[p.id] ?? -1) + 1)
  if (m.chat !== w.day) {
    m.chat = w.day
    warm(w, q, p, 1.5)
  }
  return list[k % list.length]
}

const EIGHT = ['남쪽', '남동쪽', '동쪽', '북동쪽', '북쪽', '북서쪽', '서쪽', '남서쪽']
export const whither = (dx: number, dz: number) => EIGHT[Math.round((Math.atan2(dx, dz) / (Math.PI / 4) + 8) % 8) % 8]
/** Something that is really so, right now, somewhere on the island. */
export function rumour(w: World, p: Player, q: Player): string {
  const at = (x: number, z: number) => whither(x - q.x, z - q.z)
  const out: string[] = []
  const bear = w.animals.find((a) => a.sp === 'bear' && !a.owner)
  if (bear) out.push(`${at(bear.x, bear.z)}에서 곰을 봤대. 혼자는 가지 마.`)
  const pack = w.animals.filter((a) => a.sp === 'wolf' && !a.owner)
  if (pack.length) out.push(`늑대는 요즘 ${at(pack[0].x, pack[0].z)}에 있어. ${pack.length > 3 ? '떼로 다녀.' : ''}`)
  const horn = w.animals.filter((a) => a.sp === 'moose' && !a.owner)
  if (horn.length) out.push(`큰뿔이 ${at(horn[0].x, horn[0].z)}에서 풀을 뜯고 있더라. 딸기 좀 들고 가 봐.`)
  out.push(`섬지기는 지금 ${at(w.keeper.x, w.keeper.z)}에 있을 거야. 발소리로 알 수 있어.`)
  for (const [kind, what] of [['ironRock', '쇠 바위'], ['crystalRock', '푸른 수정'], ['obsidianRock', '흑요석'], ['copperRock', '구리 바위']] as const) {
    let best: [number, number] | null = null
    let bd = Infinity
    for (const n of w.nodes.values()) if (n.kind === kind && !n.gone && Math.hypot(n.x - q.x, n.z - q.z) < bd) [best, bd] = [[n.x, n.z], Math.hypot(n.x - q.x, n.z - q.z)]
    if (best) out.push(`${what}${josa(what, '은', '는')} ${at(...best)}으로 ${Math.round(bd / 10) * 10}걸음쯤 가면 있어.`)
  }
  if (w.camp) out.push(`약탈자들은 ${at(...w.camp)}에 천막을 쳤어. ${w.players.filter((o) => o.band === 'raider' && !o.dead).length}명쯤 된대.`)
  out.push(`${at(RUINS.x, RUINS.z)} 폐허 한가운데 선 돌, 밤에 보면 가슴이 빛나. 건드리면 깨어나.`, `${at(HUT.x, HUT.z)}에 빈집이 있어. 주인이 돌아올지는 아무도 몰라.`)
  if (w.stoneBack > w.days) out.push('돌지기가 쓰러졌다며? 며칠이면 다시 일어날걸.')
  for (const o of w.players) {
    const t = personOf(o.id)
    if (o === q || o.band !== 'settler' || !t?.likes) continue
    const it = item(pick(w, t.likes)).name
    out.push(`${and(o.name)} ${it}${josa(it, '을', '를')} 좋아해.`)
    if (o.mind?.ask && !o.mind.ask.by) out.push(`${and(o.name)} 손이 필요하대. 가서 물어봐.`)
  }
  if (w.night && w.raidDay !== w.day && w.hour < 22) out.push('이런 밤이면 약탈자들이 내려오기도 해. 종소리가 나면 숨어.')
  if (p.deeds.bounty >= 1) out.push(`네 머리에 조개돈 ${Math.round(p.deeds.bounty)}개가 걸렸어. 알고는 있어?`)
  // Fresh news first.
  const last = w.tales.filter((t) => w.days - t.day < 1.5).at(-1)
  if (last && w.rng() < 0.35) return `들었어? ${last.text}`
  return pick(w, out)
}

/** What somebody needs, in short. */
export const errand = (a: Errand): string => (a.t === 'hunt' ? `${NAMES[a.sp!] ?? SPECIES[a.sp as Species].name} ${a.n}${a.sp === 'raider' ? '명' : '마리'}` : `${item(a.id!).name} ${a.n}개`)
/** What hangs on the board in the middle of the village. */
export function board(w: World, p: Player): string {
  const out: string[] = []
  if (p.deeds.bounty >= 1) out.push(`수배: ${p.name}. 조개돈 ${Math.round(p.deeds.bounty)}개.`)
  const asks = w.players.filter((q) => q.band === 'settler' && q.mind?.ask && !q.mind.ask.by)
  for (const q of asks) {
    const a = q.mind!.ask!
    out.push(`${q.name}(${JOBS[q.mind!.job]}): ${errand(a)}, 조개돈 ${a.pay}`)
  }
  if (!asks.length) out.push('오늘은 부탁이 없습니다.')
  const news = w.tales.slice(-5).reverse()
  if (news.length) out.push('', ...news.map((t) => `${Math.floor(t.day) + 1}일째. ${t.text}`))
  return out.join('\n')
}

// --------------------------------------------------------------------- spoken words

export type Mime = 'dance' | 'bow' | 'wave' | 'cheer' | 'clap' | 'cower' | 'yield' | 'lie' | 'laugh'
/** Shows something with the whole body, and those around take it as it is meant. */
export function mime(w: World, p: Player, what: Mime | 'sit') {
  if (p.dead || bound(p) || ['roll', 'cast', 'sleep', 'wake'].includes(p.act.k)) return
  w.dismount(p)
  p.goal = null
  p.path = null
  p.act = what === 'sit' ? { k: 'sit' } : { k: 'mime', what, t: 0, len: { dance: 60, lie: 9999, yield: 2.6, cower: 2 }[what as string] ?? 2.1 }
  const all = w.players.filter((q) => q.mind && !q.dead && q.act.k !== 'sleep' && Math.hypot(q.x - p.x, q.z - p.z) < 9)
  if (what === 'yield') surrender(w, p)
  if (what === 'bow' || what === 'wave') for (const q of all) {
    if (cold(w, p, q) || q.mind!.foe !== null || (q.act.k !== 'idle' && q.act.k !== 'sit')) continue
    if (q.path || q.goal) continue
    q.dir = Math.atan2(p.x - q.x, p.z - q.z)
    q.act = { k: 'mime', what: 'wave', t: -0.3 - w.rng() * 0.5, len: 1.8 }
    q.mind!.wait = 2
    if (q.mind!.waved !== w.day) {
      q.mind!.waved = w.day
      warm(w, q, p, 1.5)
    }
    speak(w, q, feel(q, p) >= 40 ? 'dear' : 'hello', 0.6)
  }
  if (what === 'dance') for (const q of all) if (feel(q, p) >= 8 && q.mind!.foe === null && !q.goal && w.rng() < 0.35 && (q.act.k === 'sit' || (q.act.k === 'idle' && !q.path))) q.act = { k: 'mime', what: 'clap', t: 0, len: 5 }
}
/** Someone has said something out loud. Those who stand near may do something about it. */
export function hear(w: World, p: Player, text: string): boolean {
  const t = text.replace(/\s/g, '')
  const near = w.players.filter((q) => q.mind && !q.dead && q.act.k !== 'sleep' && Math.hypot(q.x - p.x, q.z - p.z) < 9).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
  if (/항복|살려줘|살려주/.test(t)) return mime(w, p, 'yield'), true
  if (/춤/.test(t)) return mime(w, p, 'dance'), true
  if (/경비|도와|사람살려|도둑이야/.test(t)) {
    let any = false
    for (const g of w.players) if (g.mind?.job === 'guard' && !g.dead && feel(g, p) > -15 && Math.hypot(g.x - p.x, g.z - p.z) < 40) {
      const foe = w.players.find((q) => q.mind?.foe === p.id && q.band === 'raider') ?? w.animals.find((a) => a.foe === p.id)
      if (g.act.k === 'sleep') g.act = { k: 'idle' }
      if (foe && g.mind!.foe === null) {
        g.mind!.foe = foe.id
        g.mind!.angry = 18
        any = true
      } else if (!g.goal && !g.path) w.goTo(g, p.x, p.z)
    }
    return any
  }
  const q = near[0]
  if (!q || cold(w, p, q)) return false
  q.dir = Math.atan2(p.x - q.x, p.z - q.z)
  if (/안녕|반가|좋은아침|하이|hello|hi/i.test(t)) return speak(w, q, feel(q, p) >= 20 ? 'dear' : 'hello', 2), true
  if (/거래|사고|팔|살래|얼마/.test(t)) return w.emit({ t: 'talk', by: p.id, who: q.id, page: 'trade' }), true
  if (/따라|같이가|함께가/.test(t)) return w.emit({ t: 'talk', by: p.id, who: q.id }), true
  if (/고마|감사/.test(t)) return speak(w, q, 'dear', 2), true
  if (/겨루|덤벼|한판/.test(t)) return w.emit({ t: 'talk', by: p.id, who: q.id }), true
  return false
}

