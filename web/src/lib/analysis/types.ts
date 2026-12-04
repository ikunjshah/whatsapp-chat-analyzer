import type { LangCode } from '../nlp/lexicon'
import type { ChatType, DateOrder, MediaType, Platform } from '../parser/types'

export type LangShare = Partial<Record<LangCode, number>>

export interface Count<T = string> {
  key: T
  count: number
}

export interface PersonStats {
  name: string
  messages: number
  words: number
  avgWords: number
  media: number
  emojis: number
  links: number
  questions: number
  deleted: number
  edited: number
  laughs: number
  oneWordShare: number
  nightShare: number
  morningShare: number
  initiations: number
  endings: number
  revivals: number
  turns: number
  doubleTexts: number
  replyMedianMs: number | null
  replyP90Ms: number | null
  peakHour: number
  topEmojis: Count[]
  topWords: Count[]
  distinctive: { word: string; z: number; count: number }[]
  lang: LangShare
  cmi: number
  mood: number
  firstMessageTs: number
}

export interface DayPoint {
  date: string
  total: number
  counts: Record<string, number>
}

export interface MonthPoint {
  month: string
  total: number
  counts: Record<string, number>
  mood: number
  cmi: number
  lang: LangShare
  styleSync: number | null
  gini: number | null
}

export interface Conversation {
  start: number
  end: number
  messages: number
  participants: string[]
  starter: string
  keywords: string[]
}

export interface Burst {
  start: number
  end: number
  count: number
  participants: string[]
  preview: { author: string; text: string }[]
}

export interface Role {
  id: string
  title: string
  icon: string
  person: string
  value: string
  description: string
}

export interface PairInsight {
  a: string
  b: string
  /** Turn-taking interactions in both directions. */
  interactions: number
  /** Observed / expected interactions; > 1 means they reply to each other more than chance. */
  affinity: number
  styleSync: number
}

export interface PersonalInsights {
  pair: [string, string]
  initiatorShare: Record<string, number>
  effort: { metric: string; values: Record<string, number> }[]
  styleSync: number
  echoRate: Record<string, number>
  languageFollow: Record<string, number>
  doubleTextRate: Record<string, number>
  ghostGap: { waiter: string; replier: string; ms: number; from: number } | null
  support: { moments: number; medianResponseMs: number | null; warmShare: number; byResponder: Record<string, number> }
  calls: number
  longestConversation: Conversation | null
}

export interface GroupInsights {
  edges: { from: string; to: string; weight: number }[]
  mentions: { from: string; to: string; weight: number }[]
  pairs: PairInsight[]
  roles: Role[]
  gini: number
  bursts: Burst[]
  silentMembers: string[]
}

export interface Archetype {
  id: string
  name: string
  tagline: string
  analogy: string
  traits: string[]
  runnerUp: string | null
}

export interface Analysis {
  meta: {
    chatType: ChatType
    participants: string[]
    selfName: string | null
    title: string | null
    platform: Platform
    dateOrder: DateOrder
    firstTs: number
    lastTs: number
    spanDays: number
    activeDays: number
    languageModel: string
    moodModel: string
    sessionGapHours: number
  }
  totals: {
    messages: number
    words: number
    media: number
    mediaByType: Partial<Record<MediaType, number>>
    emojis: number
    uniqueEmojis: number
    links: number
    deleted: number
    edited: number
    forwarded: number
    calls: number
    questions: number
    conversations: number
    polls: number
    locations: number
    contacts: number
  }
  people: PersonStats[]
  daily: DayPoint[]
  monthly: MonthPoint[]
  heatmap: number[][]
  hourly: Record<string, number[]>
  streak: { days: number; from: string; to: string }
  silences: { from: number; to: number; ms: number; brokenBy: string }[]
  busiestDay: { date: string; count: number }
  words: { top: Count[]; bigrams: Count[]; cloud: Count[] }
  emojis: { top: Count[]; byPerson: Record<string, Count[]> }
  links: { domains: Count[] }
  language: {
    share: LangShare
    cmi: number
    mixedShare: number
    stopwords: { languages: LangCode[]; curated: number; adaptive: { word: string; count: number }[] }
    examples: { lang: LangCode; text: string }[]
    /** A real message that switches language midway, for showing off the tagger. */
    mixedExample: string | null
  }
  mood: { overall: number; positiveShare: number; negativeShare: number; byPerson: Record<string, number> }
  conversations: { count: number; medianMessages: number; medianMinutes: number; top: Conversation[] }
  firstMessage: { author: string; text: string; ts: number } | null
  personal: PersonalInsights | null
  group: GroupInsights | null
  archetype: Archetype
}
