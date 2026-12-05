import { identify, getLanguageModel } from '../nlp/langid'
import { LANG_LABEL, type LangCode } from '../nlp/lexicon'
import { scoreMood } from '../nlp/sentiment'
import { buildStopwords, type WordStat } from '../nlp/stopwords'
import { domainOf, extractEmojis, extractMentions, extractUrls, isLaugh, looksPasted, tokenize } from '../nlp/tokenize'
import type { MediaType, Message, ParseResult } from '../parser/types'
import { pickArchetype } from './archetypes'
import { STYLE_CATEGORIES } from './style'
import type {
  Analysis,
  Burst,
  Conversation,
  Count,
  DayPoint,
  GroupInsights,
  LangShare,
  MonthPoint,
  PairInsight,
  PersonStats,
  PersonalInsights,
  Role,
} from './types'

export interface AnalyzeOptions {
  /** A silence longer than this starts a new conversation. */
  sessionGapHours?: number
  /** Gap after which a reply counts as a "double text" if the same person writes again. */
  doubleTextMinutes?: number
  /** Turns further apart than this are not treated as replying to each other (group graph). */
  replyWindowMinutes?: number
  /** Called with 0..1 progress. */
  onProgress?: (stage: string, p: number) => void
}

const HOUR = 3_600_000
const MIN = 60_000
const DAY = 24 * HOUR

/** Per-message derived features. */
interface Feat {
  m: Message
  author: string
  tokens: string[]
  emojis: string[]
  urls: string[]
  mentions: string[]
  lang: LangCode | null
  tokenLangs: (LangCode | null)[]
  cmi: number
  mood: number
  hasPolarity: boolean
  question: boolean
}

interface Turn {
  author: string
  start: number
  end: number
  feats: Feat[]
  emojis: Set<string>
  lang: LangCode | null
  mood: number
  session: number
}

const pad = (n: number) => String(n).padStart(2, '0')
const dayKey = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const monthKey = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
function quantile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
function topN<T>(m: Map<T, number>, n: number): Count<T>[] {
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([key, count]) => ({ key, count }))
}
function inc<K>(m: Map<K, number>, k: K, by = 1) {
  m.set(k, (m.get(k) ?? 0) + by)
}
export function gini(values: number[]): number {
  const xs = values.filter((v) => v >= 0).sort((a, b) => a - b)
  const n = xs.length
  const sum = xs.reduce((a, b) => a + b, 0)
  if (n < 2 || sum === 0) return 0
  let cum = 0
  xs.forEach((x, i) => (cum += (i + 1) * x))
  return (2 * cum) / (n * sum) - (n + 1) / n
}
function normShare(m: Map<LangCode, number>): LangShare {
  const total = [...m.values()].reduce((a, b) => a + b, 0)
  const out: LangShare = {}
  if (total === 0) return out
  for (const [k, v] of m) out[k] = v / total
  return out
}

/** Linguistic Style Matching (Ireland & Pennebaker), adapted to code-mixed function words. */
function styleProfile(tokens: Iterable<string>): number[] {
  const counts = new Array(STYLE_CATEGORIES.length).fill(0)
  let total = 0
  for (const t of tokens) {
    total++
    STYLE_CATEGORIES.forEach((c, i) => {
      if (c.words.has(t)) counts[i]++
    })
  }
  return counts.map((c) => (total ? c / total : 0))
}
function styleSync(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += 1 - Math.abs(a[i] - b[i]) / (a[i] + b[i] + 0.0001)
  return s / a.length
}

export function analyze(parsed: ParseResult, opts: AnalyzeOptions = {}): Analysis {
  const sessionGap = (opts.sessionGapHours ?? 4) * HOUR
  const doubleGap = (opts.doubleTextMinutes ?? 20) * MIN
  const replyWindow = (opts.replyWindowMinutes ?? 15) * MIN
  const progress = opts.onProgress ?? (() => {})
  const people = parsed.participants
  const isGroup = parsed.chatType === 'group'

  // ---------- 1. per-message features ----------
  progress('Reading messages', 0.05)
  // Exports are chronological, but edited or merged files may not be; Array.sort is stable.
  const authored = parsed.messages.filter((m) => m.author !== null && m.kind !== 'system').sort((x, y) => x.ts - y.ts)
  const feats: Feat[] = []
  const totals: Analysis['totals'] = {
    messages: 0, words: 0, media: 0, mediaByType: {}, emojis: 0, uniqueEmojis: 0, links: 0, deleted: 0, edited: 0,
    forwarded: 0, calls: 0, questions: 0, conversations: 0, polls: 0, locations: 0, contacts: 0,
  }
  for (const m of parsed.messages) if (m.kind === 'call') totals.calls++

  authored.forEach((m, idx) => {
    if (idx % 2000 === 0) progress('Detecting languages', 0.05 + 0.35 * (idx / Math.max(1, authored.length)))
    if (m.kind === 'call') return
    totals.messages++
    if (m.edited) totals.edited++
    if (m.forwarded) totals.forwarded++
    if (m.kind === 'deleted') totals.deleted++
    if (m.kind === 'poll') totals.polls++
    if (m.kind === 'location') totals.locations++
    if (m.kind === 'contact') totals.contacts++
    if (m.kind === 'media') {
      totals.media++
      const t = m.media ?? 'media'
      totals.mediaByType[t] = (totals.mediaByType[t] ?? 0) + 1
    }
    const body = m.kind === 'text' || m.kind === 'poll' ? m.text : m.kind === 'media' && m.media !== 'document' ? (m.caption ?? '') : ''
    // Forwarded messages and pasted documents are not the sender's own words.
    const rawTokens = tokenize(body)
    const tokens = m.forwarded || looksPasted(body, rawTokens.length) ? [] : rawTokens
    const emojis = extractEmojis(body)
    const urls = extractUrls(body)
    const mentions = extractMentions(body)
    const li = identify(tokens)
    const mood = scoreMood(tokens, emojis)
    feats.push({
      m,
      author: m.author!,
      tokens,
      emojis,
      urls,
      mentions,
      lang: li.dominant,
      tokenLangs: li.tokens,
      cmi: li.cmi,
      mood,
      hasPolarity: mood !== 0,
      question: /\?\s*$|\?\s/.test(body),
    })
  })

  // ---------- 2. word statistics & stop words ----------
  progress('Learning this chat’s stop words', 0.42)
  const firstTs = authored[0]?.ts ?? Date.now()
  const lastTs = authored[authored.length - 1]?.ts ?? firstTs
  const BUCKETS = 20
  const bucketOf = (ts: number) => Math.min(BUCKETS - 1, Math.floor(((ts - firstTs) / Math.max(1, lastTs - firstTs)) * BUCKETS))
  const wordStats = new Map<string, WordStat & { b: Set<number>; a: Set<string> }>()
  const langCounts = new Map<LangCode, number>()
  for (const f of feats) {
    totals.words += f.tokens.length
    for (const l of f.tokenLangs) if (l) inc(langCounts, l)
    const b = bucketOf(f.m.ts)
    for (const t of f.tokens) {
      let s = wordStats.get(t)
      if (!s) wordStats.set(t, (s = { count: 0, buckets: 0, authors: 0, b: new Set(), a: new Set() }))
      s.count++
      s.b.add(b)
      s.a.add(f.author)
    }
  }
  for (const s of wordStats.values()) {
    s.buckets = s.b.size
    s.authors = s.a.size
  }
  const langShare = normShare(langCounts)
  const usedBuckets = new Set(feats.map((f) => bucketOf(f.m.ts))).size
  const stop = buildStopwords(langShare, wordStats, usedBuckets, people.length)
  // People's own names would otherwise dominate every word list in a group.
  const mentioned = feats.flatMap((f) => f.mentions)
  const nameTokens = new Set([...people, ...mentioned].flatMap((p) => p.toLowerCase().split(/\s+/)).filter((t) => t !== 'you'))
  const isContent = (t: string) => t.length > 1 && !stop.set.has(t) && !nameTokens.has(t) && !/^\d+$/.test(t) && !isLaugh(t)

  // ---------- 3. per-person accumulators ----------
  progress('Profiling everyone', 0.5)
  interface Acc {
    messages: number; words: number; media: number; emojis: Map<string, number>; emojiCount: number; links: number
    questions: number; deleted: number; edited: number; laughs: number; oneWord: number; textMsgs: number
    night: number; morning: number; hours: number[]; words_: Map<string, number>; lang: Map<LangCode, number>
    cmiSum: number; cmiN: number; moodSum: number; moodN: number; first: number; tokens: string[]
  }
  const acc = new Map<string, Acc>()
  for (const p of people) {
    acc.set(p, {
      messages: 0, words: 0, media: 0, emojis: new Map(), emojiCount: 0, links: 0, questions: 0, deleted: 0, edited: 0,
      laughs: 0, oneWord: 0, textMsgs: 0, night: 0, morning: 0, hours: new Array(24).fill(0), words_: new Map(),
      lang: new Map(), cmiSum: 0, cmiN: 0, moodSum: 0, moodN: 0, first: Infinity, tokens: [],
    })
  }
  const heatmap = Array.from({ length: 7 }, () => new Array(24).fill(0))
  const dailyMap = new Map<string, DayPoint>()
  const monthAcc = new Map<string, { counts: Record<string, number>; total: number; moodSum: number; moodN: number; cmiSum: number; cmiN: number; lang: Map<LangCode, number>; tokens: Map<string, string[]> }>()
  const emojiAll = new Map<string, number>()
  const wordAll = new Map<string, number>()
  const bigrams = new Map<string, number>()
  const domains = new Map<string, number>()
  const examples = new Map<LangCode, string>()

  for (const f of feats) {
    const a = acc.get(f.author)
    if (!a) continue
    const d = new Date(f.m.ts)
    const hour = d.getHours()
    const wd = (d.getDay() + 6) % 7
    a.messages++
    a.first = Math.min(a.first, f.m.ts)
    a.hours[hour]++
    heatmap[wd][hour]++
    if (hour < 5) a.night++
    else if (hour < 9) a.morning++
    if (f.m.kind === 'media') a.media++
    if (f.m.kind === 'deleted') a.deleted++
    if (f.m.edited) a.edited++
    if (f.question) a.questions++
    a.words += f.tokens.length
    if (f.m.kind === 'text') {
      a.textMsgs++
      if (f.tokens.length === 1) a.oneWord++
    }
    a.links += f.urls.length
    totals.links += f.urls.length
    totals.questions += f.question ? 1 : 0
    for (const u of f.urls) inc(domains, domainOf(u))
    for (const e of f.emojis) {
      inc(a.emojis, e)
      inc(emojiAll, e)
      a.emojiCount++
    }
    for (const t of f.tokens) {
      a.tokens.push(t)
      if (isLaugh(t)) a.laughs++
      if (isContent(t)) {
        inc(a.words_, t)
        inc(wordAll, t)
      }
    }
    for (let i = 0; i + 1 < f.tokens.length; i++) {
      const x = f.tokens[i]
      const y = f.tokens[i + 1]
      if (x !== y && (isContent(x) || isContent(y)) && x.length > 1 && y.length > 1 && !isLaugh(x) && !isLaugh(y)) inc(bigrams, `${x} ${y}`)
    }
    f.tokenLangs.forEach((l) => l && inc(a.lang, l))
    if (f.tokens.length >= 3) {
      a.cmiSum += f.cmi
      a.cmiN++
    }
    if (f.hasPolarity) {
      a.moodSum += f.mood
      a.moodN++
    }
    if (f.lang && f.tokens.length >= 5 && f.cmi === 0 && !examples.has(f.lang)) examples.set(f.lang, f.m.text.slice(0, 120))

    const dk = dayKey(f.m.ts)
    let dp = dailyMap.get(dk)
    if (!dp) dailyMap.set(dk, (dp = { date: dk, total: 0, counts: {} }))
    dp.total++
    dp.counts[f.author] = (dp.counts[f.author] ?? 0) + 1

    const mk = monthKey(f.m.ts)
    let mp = monthAcc.get(mk)
    if (!mp) monthAcc.set(mk, (mp = { counts: {}, total: 0, moodSum: 0, moodN: 0, cmiSum: 0, cmiN: 0, lang: new Map(), tokens: new Map() }))
    mp.total++
    mp.counts[f.author] = (mp.counts[f.author] ?? 0) + 1
    if (f.hasPolarity) {
      mp.moodSum += f.mood
      mp.moodN++
    }
    if (f.tokens.length >= 3) {
      mp.cmiSum += f.cmi
      mp.cmiN++
    }
    f.tokenLangs.forEach((l) => l && inc(mp!.lang, l))
    const arr = mp.tokens.get(f.author) ?? []
    for (const t of f.tokens) arr.push(t)
    mp.tokens.set(f.author, arr)
  }

  // ---------- 4. turns, conversations, replies ----------
  progress('Reconstructing conversations', 0.62)
  const timeline = feats.filter((f) => f.m.kind !== 'call')
  const turns: Turn[] = []
  let session = 0
  for (let i = 0; i < timeline.length; i++) {
    const f = timeline[i]
    const prev = turns[turns.length - 1]
    if (prev && f.m.ts - prev.end > sessionGap) session++
    if (prev && prev.author === f.author && prev.session === session && f.m.ts - prev.end < doubleGap) {
      prev.end = f.m.ts
      prev.feats.push(f)
      f.emojis.forEach((e) => prev.emojis.add(e))
    } else {
      turns.push({ author: f.author, start: f.m.ts, end: f.m.ts, feats: [f], emojis: new Set(f.emojis), lang: null, mood: 0, session })
    }
  }
  for (const t of turns) {
    const lc = new Map<LangCode, number>()
    let ms = 0
    let mn = 0
    for (const f of t.feats) {
      f.tokenLangs.forEach((l) => l && inc(lc, l))
      if (f.hasPolarity) {
        ms += f.mood
        mn++
      }
    }
    t.lang = [...lc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    t.mood = mn ? ms / mn : 0
  }

  const sessions: Turn[][] = []
  for (const t of turns) (sessions[t.session] ??= []).push(t)
  const sessionsList = sessions.filter(Boolean)

  const initiations = new Map<string, number>()
  const endings = new Map<string, number>()
  const revivals = new Map<string, number>()
  const turnCounts = new Map<string, number>()
  const doubleTexts = new Map<string, number>()
  const replyTimes = new Map<string, number[]>()
  for (const t of turns) inc(turnCounts, t.author)

  let prevEnd = -Infinity
  for (const s of sessionsList) {
    const first = s[0]
    const last = s[s.length - 1]
    if (s.length > 1 || first.feats.length > 1) {
      inc(initiations, first.author)
      inc(endings, last.author)
    }
    if (first.start - prevEnd > DAY) inc(revivals, first.author)
    prevEnd = last.end
  }
  // Double texts: same person writes again after a pause, with no reply in between.
  for (let i = 1; i < timeline.length; i++) {
    const a = timeline[i - 1]
    const b = timeline[i]
    if (a.author === b.author && b.m.ts - a.m.ts >= doubleGap && b.m.ts - a.m.ts < 3 * DAY) inc(doubleTexts, b.author)
  }
  for (let i = 1; i < turns.length; i++) {
    const p = turns[i - 1]
    const t = turns[i]
    if (t.session !== p.session || t.author === p.author) continue
    const arr = replyTimes.get(t.author) ?? []
    arr.push(t.start - p.end)
    replyTimes.set(t.author, arr)
  }

  // Conversation summaries with TF-IDF keywords.
  const sessDocs = sessionsList.map((s) => {
    const tf = new Map<string, number>()
    for (const t of s) for (const f of t.feats) for (const tok of f.tokens) if (isContent(tok) && tok.length > 2) inc(tf, tok)
    return tf
  })
  const df = new Map<string, number>()
  for (const d of sessDocs) for (const k of d.keys()) inc(df, k)
  const conversations: Conversation[] = sessionsList.map((s, i) => {
    const tf = sessDocs[i]
    const N = sessionsList.length
    const scored = [...tf.entries()]
      .filter(([, c]) => c >= 2 || tf.size < 8)
      .map(([k, c]) => [k, c * Math.log((N + 1) / ((df.get(k) ?? 0) + 1))] as const)
      .sort((a, b) => b[1] - a[1])
    return {
      start: s[0].start,
      end: s[s.length - 1].end,
      messages: s.reduce((n, t) => n + t.feats.length, 0),
      participants: [...new Set(s.map((t) => t.author))],
      starter: s[0].author,
      keywords: scored.slice(0, 5).map(([k]) => k),
    }
  })
  totals.conversations = conversations.length

  // ---------- 5. people ----------
  progress('Finding catchphrases', 0.72)
  const totalContent = [...wordAll.values()].reduce((a, b) => a + b, 0)
  const A0 = 500
  const peopleStats: PersonStats[] = people.map((p) => {
    const a = acc.get(p)!
    // Log-odds ratio with informative Dirichlet prior (Monroe et al., 2008).
    const nI = [...a.words_.values()].reduce((x, y) => x + y, 0)
    const nJ = totalContent - nI
    const distinctive: PersonStats['distinctive'] = []
    if (people.length > 1 && nI > 0 && nJ > 0) {
      for (const [word, yi] of a.words_) {
        if (yi < 3) continue
        const yAll = wordAll.get(word) ?? 0
        const yj = yAll - yi
        const aw = (A0 * yAll) / totalContent
        const d =
          Math.log((yi + aw) / (nI + A0 - yi - aw)) - Math.log((yj + aw) / (nJ + A0 - yj - aw))
        const v = 1 / (yi + aw) + 1 / (yj + aw)
        distinctive.push({ word, z: d / Math.sqrt(v), count: yi })
      }
      distinctive.sort((x, y) => y.z - x.z)
    }
    const rt = replyTimes.get(p) ?? []
    return {
      name: p,
      messages: a.messages,
      words: a.words,
      avgWords: a.textMsgs ? a.words / a.textMsgs : 0,
      media: a.media,
      emojis: a.emojiCount,
      links: a.links,
      questions: a.questions,
      deleted: a.deleted,
      edited: a.edited,
      laughs: a.laughs,
      oneWordShare: a.textMsgs ? a.oneWord / a.textMsgs : 0,
      nightShare: a.messages ? a.night / a.messages : 0,
      morningShare: a.messages ? a.morning / a.messages : 0,
      initiations: initiations.get(p) ?? 0,
      endings: endings.get(p) ?? 0,
      revivals: revivals.get(p) ?? 0,
      turns: turnCounts.get(p) ?? 0,
      doubleTexts: doubleTexts.get(p) ?? 0,
      replyMedianMs: median(rt),
      replyP90Ms: quantile(rt, 0.9),
      peakHour: a.hours.indexOf(Math.max(...a.hours)),
      topEmojis: topN(a.emojis, 8),
      topWords: topN(a.words_, 12),
      distinctive: distinctive.filter((d) => d.z > 1.96).slice(0, 10),
      lang: normShare(a.lang),
      cmi: a.cmiN ? a.cmiSum / a.cmiN : 0,
      mood: a.moodN ? a.moodSum / a.moodN : 0,
      firstMessageTs: a.first,
    }
  })
  totals.emojis = [...emojiAll.values()].reduce((x, y) => x + y, 0)
  totals.uniqueEmojis = emojiAll.size

  // ---------- 6. time series ----------
  progress('Charting time', 0.8)
  const daily = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date))
  const profiles = new Map(people.map((p) => [p, styleProfile(acc.get(p)!.tokens)]))
  const monthly: MonthPoint[] = [...monthAcc.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => {
      let sync: number | null = null
      if (people.length === 2) {
        const ta = v.tokens.get(people[0]) ?? []
        const tb = v.tokens.get(people[1]) ?? []
        if (ta.length >= 30 && tb.length >= 30) sync = styleSync(styleProfile(ta), styleProfile(tb))
      }
      return {
        month,
        total: v.total,
        counts: v.counts,
        mood: v.moodN ? v.moodSum / v.moodN : 0,
        cmi: v.cmiN ? v.cmiSum / v.cmiN : 0,
        lang: normShare(v.lang),
        styleSync: sync,
        gini: isGroup ? gini(people.map((p) => v.counts[p] ?? 0)) : null,
      }
    })

  // Streak & silences
  let streak = { days: 0, from: '', to: '' }
  {
    let run = 0
    let runStart = ''
    let prevDay = -Infinity
    for (const dp of daily) {
      const [y, mo, d] = dp.date.split('-').map(Number)
      const dayNum = Math.round(new Date(y, mo - 1, d).getTime() / DAY)
      if (dayNum - prevDay === 1) run++
      else {
        run = 1
        runStart = dp.date
      }
      prevDay = dayNum
      if (run > streak.days) streak = { days: run, from: runStart, to: dp.date }
    }
  }
  const gaps: Analysis['silences'] = []
  for (let i = 1; i < timeline.length; i++) {
    const ms = timeline[i].m.ts - timeline[i - 1].m.ts
    if (ms > 2 * DAY) gaps.push({ from: timeline[i - 1].m.ts, to: timeline[i].m.ts, ms, brokenBy: timeline[i].author })
  }
  gaps.sort((a, b) => b.ms - a.ms)
  const busiest = daily.reduce((best, d) => (d.total > best.count ? { date: d.date, count: d.total } : best), { date: '', count: 0 })

  const hourly: Record<string, number[]> = {}
  for (const p of people) hourly[p] = acc.get(p)!.hours

  // Mood
  const polar = feats.filter((f) => f.hasPolarity)
  const textFeats = feats.filter((f) => f.tokens.length > 0 || f.emojis.length > 0)
  const mood = {
    overall: polar.length ? polar.reduce((s, f) => s + f.mood, 0) / polar.length : 0,
    positiveShare: textFeats.length ? feats.filter((f) => f.mood > 0.2).length / textFeats.length : 0,
    negativeShare: textFeats.length ? feats.filter((f) => f.mood < -0.2).length / textFeats.length : 0,
    byPerson: Object.fromEntries(peopleStats.map((p) => [p.name, p.mood])),
  }

  const mixedEligible = feats.filter((f) => f.tokens.length >= 3)
  const language: Analysis['language'] = {
    share: langShare,
    cmi: mixedEligible.length ? mixedEligible.reduce((s, f) => s + f.cmi, 0) / mixedEligible.length : 0,
    mixedShare: mixedEligible.length ? mixedEligible.filter((f) => f.cmi > 0).length / mixedEligible.length : 0,
    stopwords: {
      languages: stop.languages,
      curated: stop.set.size - stop.adaptive.length,
      adaptive: stop.adaptive.map(({ word, count }) => ({ word, count })),
    },
    examples: [...examples.entries()].map(([lang, text]) => ({ lang, text })),
    mixedExample: feats.find((f) => f.m.kind === 'text' && f.tokens.length >= 6 && f.tokens.length <= 16 && f.cmi >= 25 && !f.m.text.includes('\n'))?.m.text ?? null,
  }

  // ---------- 7. personal or group insights ----------
  progress('Reading between the lines', 0.88)
  const pairSync = (a: string, b: string) => styleSync(profiles.get(a)!, profiles.get(b)!)

  let personal: PersonalInsights | null = null
  let group: GroupInsights | null = null

  if (!isGroup && people.length === 2) {
    const [a, b] = people as [string, string]
    const echo = { [a]: [0, 0], [b]: [0, 0] } as Record<string, [number, number]>
    const follow = { [a]: [0, 0], [b]: [0, 0] } as Record<string, [number, number]>
    const supportTimes: number[] = []
    let warm = 0
    const supportBy: Record<string, number> = { [a]: 0, [b]: 0 }
    for (let i = 1; i < turns.length; i++) {
      const p = turns[i - 1]
      const t = turns[i]
      if (t.session !== p.session || t.author === p.author) continue
      if (p.emojis.size > 0) {
        echo[t.author][1]++
        if ([...t.emojis].some((e) => p.emojis.has(e))) echo[t.author][0]++
      }
      if (p.lang && t.lang) {
        follow[t.author][1]++
        if (p.lang === t.lang) follow[t.author][0]++
      }
      if (p.mood <= -0.3) {
        supportTimes.push(t.start - p.end)
        supportBy[t.author]++
        if (t.mood >= 0) warm++
      }
    }
    let ghost: PersonalInsights['ghostGap'] = null
    for (let i = 1; i < timeline.length; i++) {
      const x = timeline[i - 1]
      const y = timeline[i]
      if (x.author === y.author) continue
      const ms = y.m.ts - x.m.ts
      if (!ghost || ms > ghost.ms) ghost = { waiter: x.author, replier: y.author, ms, from: x.m.ts }
    }
    const pa = peopleStats[0]
    const pb = peopleStats[1]
    const share = (x: number, y: number) => (x + y === 0 ? 0.5 : x / (x + y))
    const totalInit = pa.initiations + pb.initiations
    personal = {
      pair: [a, b],
      initiatorShare: { [a]: totalInit ? pa.initiations / totalInit : 0.5, [b]: totalInit ? pb.initiations / totalInit : 0.5 },
      effort: [
        { metric: 'Messages', values: { [a]: share(pa.messages, pb.messages), [b]: share(pb.messages, pa.messages) } },
        { metric: 'Words', values: { [a]: share(pa.words, pb.words), [b]: share(pb.words, pa.words) } },
        { metric: 'Questions asked', values: { [a]: share(pa.questions, pb.questions), [b]: share(pb.questions, pa.questions) } },
        { metric: 'Media shared', values: { [a]: share(pa.media, pb.media), [b]: share(pb.media, pa.media) } },
        { metric: 'Emojis', values: { [a]: share(pa.emojis, pb.emojis), [b]: share(pb.emojis, pa.emojis) } },
        { metric: 'Conversations started', values: { [a]: share(pa.initiations, pb.initiations), [b]: share(pb.initiations, pa.initiations) } },
      ],
      styleSync: pairSync(a, b),
      echoRate: { [a]: echo[a][1] ? echo[a][0] / echo[a][1] : 0, [b]: echo[b][1] ? echo[b][0] / echo[b][1] : 0 },
      languageFollow: { [a]: follow[a][1] ? follow[a][0] / follow[a][1] : 0, [b]: follow[b][1] ? follow[b][0] / follow[b][1] : 0 },
      doubleTextRate: { [a]: pa.turns ? pa.doubleTexts / pa.turns : 0, [b]: pb.turns ? pb.doubleTexts / pb.turns : 0 },
      ghostGap: ghost,
      support: {
        moments: supportTimes.length,
        medianResponseMs: median(supportTimes),
        warmShare: supportTimes.length ? warm / supportTimes.length : 0,
        byResponder: supportBy,
      },
      calls: totals.calls,
      longestConversation: [...conversations].sort((x, y) => y.messages - x.messages)[0] ?? null,
    }
  } else if (people.length > 1) {
    group = buildGroup()
  }

  function buildGroup(): GroupInsights {
    const edgeMap = new Map<string, number>()
    const mentionMap = new Map<string, number>()
    for (let i = 1; i < turns.length; i++) {
      const p = turns[i - 1]
      const t = turns[i]
      if (t.author === p.author || t.start - p.end > replyWindow) continue
      inc(edgeMap, `${p.author}\u0000${t.author}`)
    }
    const resolve = (raw: string): string | null => {
      const r = raw.toLowerCase()
      const exact = people.find((p) => p.toLowerCase() === r)
      if (exact) return exact
      const first = people.find((p) => p.toLowerCase().split(/\s+/)[0] === r.split(/\s+/)[0])
      return first ?? null
    }
    for (const f of feats) {
      for (const raw of f.mentions) {
        const to = resolve(raw)
        if (to && to !== f.author) inc(mentionMap, `${f.author}\u0000${to}`)
      }
    }
    const split = (m: Map<string, number>) =>
      [...m.entries()].map(([k, weight]) => {
        const [from, to] = k.split('\u0000')
        return { from, to, weight }
      })
    const edges = split(edgeMap)
    const totalTurns = turns.length
    const pairs: PairInsight[] = []
    const partners = new Map<string, Map<string, number>>()
    for (const e of edges) {
      const m = partners.get(e.from) ?? new Map()
      inc(m, e.to, e.weight)
      partners.set(e.from, m)
      const m2 = partners.get(e.to) ?? new Map()
      inc(m2, e.from, e.weight)
      partners.set(e.to, m2)
    }
    // Null model: each reply goes to someone else in proportion to how much they talk.
    const outW = new Map<string, number>()
    for (const e of edges) inc(outW, e.from, e.weight)
    for (let i = 0; i < people.length; i++) {
      for (let j = i + 1; j < people.length; j++) {
        const a = people[i]
        const b = people[j]
        const inter = (edgeMap.get(`${a}\u0000${b}`) ?? 0) + (edgeMap.get(`${b}\u0000${a}`) ?? 0)
        const ta = turnCounts.get(a) ?? 0
        const tb = turnCounts.get(b) ?? 0
        const expAB = totalTurns - ta > 0 ? ((outW.get(a) ?? 0) * tb) / (totalTurns - ta) : 0
        const expBA = totalTurns - tb > 0 ? ((outW.get(b) ?? 0) * ta) / (totalTurns - tb) : 0
        const exp = expAB + expBA
        pairs.push({ a, b, interactions: inter, affinity: exp > 0 ? inter / exp : 0, styleSync: pairSync(a, b) })
      }
    }
    pairs.sort((x, y) => y.affinity - x.affinity)

    // Partner diversity (normalised entropy) × engagement = "glue".
    const glue = new Map<string, number>()
    for (const p of people) {
      const m = partners.get(p)
      if (!m || people.length < 3) continue
      const total = [...m.values()].reduce((a, b) => a + b, 0)
      let h = 0
      for (const v of m.values()) {
        const q = v / total
        h -= q * Math.log(q)
      }
      glue.set(p, (h / Math.log(people.length - 1)) * Math.log1p(total))
    }

    // Bursts: densest 10-minute windows.
    const ts = timeline.map((f) => f.m.ts)
    const W = 10 * MIN
    const windows: { i: number; j: number; count: number }[] = []
    let j = 0
    for (let i = 0; i < ts.length; i++) {
      while (j < ts.length && ts[j] - ts[i] <= W) j++
      windows.push({ i, j, count: j - i })
    }
    windows.sort((a, b) => b.count - a.count)
    const bursts: Burst[] = []
    const used: [number, number][] = []
    for (const w of windows) {
      if (bursts.length >= 5 || w.count < 8) break
      if (used.some(([a, b]) => w.i < b && w.j > a)) continue
      used.push([w.i, w.j])
      const slice = timeline.slice(w.i, w.j)
      bursts.push({
        start: ts[w.i],
        end: ts[w.j - 1],
        count: w.count,
        participants: [...new Set(slice.map((f) => f.author))],
        preview: slice.filter((f) => f.m.kind === 'text' && f.m.text).slice(0, 4).map((f) => ({ author: f.author, text: f.m.text.slice(0, 90) })),
      })
    }

    const roles = assignRoles(peopleStats, glue)
    const mean = totals.messages / people.length
    return {
      edges,
      mentions: split(mentionMap),
      pairs,
      roles,
      gini: gini(peopleStats.map((p) => p.messages)),
      bursts,
      silentMembers: peopleStats.filter((p) => p.messages < mean * 0.15).map((p) => p.name),
    }
  }

  const firstText = feats.find((f) => f.m.kind === 'text' && f.m.text)
  const convSorted = [...conversations].sort((a, b) => b.messages - a.messages)

  progress('Finishing up', 0.96)
  const result: Omit<Analysis, 'archetype'> = {
    meta: {
      chatType: isGroup ? 'group' : 'personal',
      participants: people,
      selfName: parsed.selfName,
      title: parsed.title,
      platform: parsed.platform,
      dateOrder: parsed.dateOrder,
      firstTs,
      lastTs,
      spanDays: Math.max(1, Math.round((lastTs - firstTs) / DAY) + 1),
      activeDays: daily.length,
      languageModel: getLanguageModel().name,
      moodModel: 'lexicon-baseline',
      sessionGapHours: sessionGap / HOUR,
    },
    totals,
    people: peopleStats,
    daily,
    monthly,
    heatmap,
    hourly,
    streak,
    silences: gaps.slice(0, 3),
    busiestDay: busiest,
    words: {
      top: topN(wordAll, 25),
      bigrams: topN(bigrams, 15).filter((b) => b.count >= 3),
      cloud: topN(wordAll, 120),
    },
    emojis: { top: topN(emojiAll, 20), byPerson: Object.fromEntries(peopleStats.map((p) => [p.name, p.topEmojis])) },
    links: { domains: topN(domains, 10) },
    language,
    mood,
    conversations: {
      count: conversations.length,
      medianMessages: median(conversations.map((c) => c.messages)) ?? 0,
      medianMinutes: (median(conversations.map((c) => c.end - c.start)) ?? 0) / MIN,
      top: convSorted.slice(0, 6),
    },
    firstMessage: firstText ? { author: firstText.author, text: firstText.m.text.slice(0, 200), ts: firstText.m.ts } : null,
    personal,
    group,
  }
  const archetype = pickArchetype(result)
  progress('Done', 1)
  return { ...result, archetype }
}

function assignRoles(people: PersonStats[], glue: Map<string, number>): Role[] {
  const roles: Role[] = []
  const pct = (x: number) => `${Math.round(x * 100)}%`
  const best = (score: (p: PersonStats) => number, min = 0) => {
    let top: PersonStats | null = null
    for (const p of people) if (p.messages >= 20 && score(p) > min && (!top || score(p) > score(top))) top = p
    return top
  }
  const add = (id: string, title: string, icon: string, p: PersonStats | null, value: string, description: string) => {
    if (p) roles.push({ id, title, icon, person: p.name, value, description })
  }
  let p = best((x) => x.initiations)
  add('spark', 'The Spark', 'flame', p, p ? `${p.initiations} conversations started` : '', 'Starts the most conversations after a quiet spell.')
  p = best((x) => x.revivals)
  add('reviver', 'The Reviver', 'heart-pulse', p, p ? `${p.revivals} revivals` : '', 'Brings the chat back after a day or more of silence.')
  p = best((x) => x.nightShare, 0.05)
  add('owl', 'Night Owl', 'moon', p, p ? `${pct(p.nightShare)} after midnight` : '', 'Most active between midnight and 5 AM.')
  p = best((x) => x.morningShare, 0.05)
  add('lark', 'Early Bird', 'sunrise', p, p ? `${pct(p.morningShare)} before 9 AM` : '', 'Says good morning before anyone else is awake.')
  p = best((x) => x.media / Math.max(1, x.messages), 0.05)
  add('curator', 'The Curator', 'image', p, p ? `${p.media} media shared` : '', 'Highest share of photos, videos, stickers and voice notes.')
  p = best((x) => (x.emojis + x.laughs) / Math.max(1, x.messages), 0.1)
  add('hype', 'Hype Person', 'party-popper', p, p ? `${((p.emojis + p.laughs) / p.messages).toFixed(2)} reactions / msg` : '', 'Emojis and laughs per message, the group’s energy source.')
  p = best((x) => x.questions / Math.max(1, x.messages), 0.03)
  add('curious', 'The Inquirer', 'circle-help', p, p ? `${p.questions} questions` : '', 'Asks the most questions, keeps plans moving.')
  p = best((x) => x.avgWords, 0)
  add('novelist', 'The Novelist', 'book-open', p, p ? `${p.avgWords.toFixed(1)} words / msg` : '', 'Longest messages on average.')
  p = best((x) => (x.replyMedianMs !== null && x.turns >= 20 ? 1 / (1 + x.replyMedianMs / MIN) : 0))
  add('flash', 'The Flash', 'zap', p, p && p.replyMedianMs !== null ? `replies in ~${fmtDur(p.replyMedianMs)}` : '', 'Fastest typical reply time.')
  p = best((x) => x.endings / Math.max(1, x.initiations + x.endings), 0)
  add('closer', 'The Closer', 'door-closed', p, p ? `${p.endings} last words` : '', 'Most often has the final word before the chat goes quiet.')
  let gp: PersonStats | null = null
  for (const x of people) if ((glue.get(x.name) ?? 0) > (gp ? (glue.get(gp.name) ?? 0) : 0)) gp = x
  add('glue', 'The Glue', 'network', gp, gp ? `talks with everyone` : '', 'Replies to the widest range of people, holding the group together.')
  return roles
}

export function fmtDur(ms: number): string {
  if (ms < MIN) return `${Math.max(1, Math.round(ms / 1000))}s`
  if (ms < HOUR) return `${Math.round(ms / MIN)}m`
  if (ms < DAY) return `${(ms / HOUR).toFixed(ms < 10 * HOUR ? 1 : 0)}h`
  return `${(ms / DAY).toFixed(ms < 10 * DAY ? 1 : 0)}d`
}

export { LANG_LABEL }
export type { MediaType }
