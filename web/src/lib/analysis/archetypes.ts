import type { Analysis, Archetype } from './types'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ramp = (x: number, lo: number, hi: number) => clamp((x - lo) / (hi - lo))

interface Def {
  id: string
  name: string
  tagline: string
  analogy: string
  score: (f: Features) => number
}

interface Features {
  balance: number
  intensity: number
  consistency: number
  replyMin: number
  night: number
  media: number
  emoji: number
  questions: number
  avgWords: number
  mood: number
  longestSilenceDays: number
  spanDays: number
  callsPerMonth: number
  wordImbalance: number
}

function features(a: Omit<Analysis, 'archetype'>): Features {
  const msgs = Math.max(1, a.totals.messages)
  const ppl = a.people
  const shares = ppl.map((p) => p.messages / msgs)
  const balance = ppl.length === 2 ? 1 - Math.abs(shares[0] - 0.5) * 2 : 1 - (a.group?.gini ?? 0)
  const replies = ppl.map((p) => p.replyMedianMs).filter((x): x is number => x !== null)
  const replyMin = replies.length ? replies.reduce((s, x) => s + x, 0) / replies.length / 60000 : 60
  const words = ppl.map((p) => p.words)
  const wordImbalance = ppl.length === 2 && words[0] + words[1] > 0 ? Math.abs(words[0] - words[1]) / (words[0] + words[1]) : 0
  return {
    balance,
    intensity: msgs / Math.max(1, a.meta.activeDays),
    consistency: a.meta.activeDays / a.meta.spanDays,
    replyMin,
    night: ppl.reduce((s, p) => s + p.nightShare * p.messages, 0) / msgs,
    media: a.totals.media / msgs,
    emoji: a.totals.emojis / msgs,
    questions: a.totals.questions / msgs,
    avgWords: ppl.reduce((s, p) => s + p.avgWords * p.messages, 0) / msgs,
    mood: a.mood.overall,
    longestSilenceDays: (a.silences[0]?.ms ?? 0) / 86_400_000,
    spanDays: a.meta.spanDays,
    callsPerMonth: a.totals.calls / Math.max(1, a.meta.spanDays / 30),
    wordImbalance,
  }
}

const PERSONAL: Def[] = [
  {
    id: 'twin-flames',
    name: 'Twin Flames',
    tagline: 'Always on, always in sync.',
    analogy: 'Like two instruments tuned to the same note: one starts, the other is already playing.',
    score: (f) => (ramp(f.intensity, 10, 60) + f.balance + ramp(10 - f.replyMin, 0, 9) + ramp(f.consistency, 0.3, 0.9)) / 4,
  },
  {
    id: 'lighthouse',
    name: 'The Lighthouse Pair',
    tagline: 'Steady, reliable, always there.',
    analogy: 'Like a lighthouse: not loud, but it never misses a night.',
    score: (f) => (ramp(f.consistency, 0.2, 0.8) + f.balance + (1 - ramp(f.intensity, 30, 120))) / 3,
  },
  {
    id: 'lifeline',
    name: 'Long-Distance Lifeline',
    tagline: 'Quiet for days, crystal clear when it connects.',
    analogy: 'Like a satellite link: long passes of silence, then a perfect signal the moment it lines up.',
    score: (f) =>
      ((1 - ramp(f.consistency, 0.15, 0.6)) + ramp(f.longestSilenceDays, 3, 20) + ramp(f.mood, -0.1, 0.4) + ramp(f.callsPerMonth + f.media * 5, 0.5, 3)) / 4,
  },
  {
    id: 'storyteller',
    name: 'The Storyteller & The Listener',
    tagline: 'One paints the picture, the other frames it.',
    analogy: 'Like a podcast host and their favourite guest: one talks in chapters, the other in perfectly timed reactions.',
    score: (f) => (ramp(f.wordImbalance, 0.15, 0.5) * 2 + ramp(f.avgWords, 4, 12)) / 3,
  },
  {
    id: 'midnight',
    name: 'Midnight Philosophers',
    tagline: 'The best talks happen after the world goes to sleep.',
    analogy: 'Like a late-night radio show with an audience of exactly one.',
    score: (f) => (ramp(f.night, 0.05, 0.3) * 2 + ramp(f.avgWords, 4, 10)) / 3,
  },
  {
    id: 'meme-exchange',
    name: 'Meme Exchange Program',
    tagline: 'Fluent in reels, stickers and 😂.',
    analogy: 'Like two curators running a museum that only exhibits memes.',
    score: (f) => (ramp(f.media, 0.05, 0.3) + ramp(f.emoji, 0.2, 1.2)) / 2,
  },
  {
    id: 'logistics',
    name: 'The Logistics Department',
    tagline: 'Plans, pickups, “where are you?”.',
    analogy: 'Like air-traffic control: short, precise, and everything lands on time.',
    score: (f) => (ramp(f.questions, 0.08, 0.25) + (1 - ramp(f.avgWords, 3, 8)) + (1 - ramp(f.emoji, 0.1, 0.6))) / 3,
  },
  {
    id: 'comfortable-silence',
    name: 'Comfortable Silence',
    tagline: 'No need to talk every day to stay close.',
    analogy: 'Like old friends on a long drive: hours of quiet, and neither finds it awkward.',
    score: (f) => ((1 - ramp(f.intensity, 3, 20)) + (1 - ramp(f.consistency, 0.1, 0.5)) + ramp(f.spanDays, 90, 365)) / 3,
  },
]

const GROUP: Def[] = [
  {
    id: 'well-oiled',
    name: 'The Well-Oiled Machine',
    tagline: 'Everyone pulls their weight.',
    analogy: 'Like a relay team: the baton never drops and everyone runs a leg.',
    score: (f) => (f.balance * 2 + ramp(f.consistency, 0.2, 0.8)) / 3,
  },
  {
    id: 'one-show',
    name: 'The Main-Character Show',
    tagline: 'A few voices carry the whole chat.',
    analogy: 'Like a talk show: a couple of hosts at the mic, a loyal audience in the seats.',
    score: (f) => ramp(1 - f.balance, 0.25, 0.6),
  },
  {
    id: 'night-market',
    name: 'The Night Market',
    tagline: 'Opens when the sun goes down.',
    analogy: 'Like a street market that only comes alive after midnight.',
    score: (f) => ramp(f.night, 0.05, 0.25),
  },
  {
    id: 'meme-factory',
    name: 'The Meme Factory',
    tagline: 'Running on stickers, reels and reactions.',
    analogy: 'Like a newsroom where every headline is a sticker.',
    score: (f) => (ramp(f.media, 0.05, 0.25) + ramp(f.emoji, 0.2, 1)) / 2,
  },
  {
    id: 'committee',
    name: 'The Planning Committee',
    tagline: 'Dates, venues, budgets, “who’s coming?”.',
    analogy: 'Like a wedding-planning war room, permanently in session.',
    score: (f) => (ramp(f.questions, 0.06, 0.2) * 2 + ramp(f.avgWords, 3, 8)) / 3,
  },
  {
    id: 'volcano',
    name: 'The Dormant Volcano',
    tagline: 'Silent for weeks, then a full eruption.',
    analogy: 'Like a volcano: long calm stretches, then everyone erupts at once.',
    score: (f) => ((1 - ramp(f.consistency, 0.15, 0.6)) + ramp(f.intensity, 15, 60) + ramp(f.longestSilenceDays, 5, 30)) / 3,
  },
  {
    id: 'dinner-table',
    name: 'The Family Dinner Table',
    tagline: 'Warm, loud, and always a seat for you.',
    analogy: 'Like a dinner table where someone always saves you a plate.',
    score: (f) => (ramp(f.mood, 0, 0.45) * 2 + f.balance) / 3,
  },
]

export function pickArchetype(a: Omit<Analysis, 'archetype'>): Archetype {
  const f = features(a)
  const defs = a.meta.chatType === 'group' ? GROUP : PERSONAL
  const ranked = defs.map((d) => ({ d, s: d.score(f) })).sort((x, y) => y.s - x.s)
  const top = ranked[0].d
  const traits: string[] = []
  traits.push(`${Math.round(f.consistency * 100)}% of days have at least one message`)
  if (f.replyMin < 60) traits.push(`Typical reply arrives in about ${Math.max(1, Math.round(f.replyMin))} min`)
  traits.push(`${f.intensity.toFixed(0)} messages on an average active day`)
  if (f.night > 0.08) traits.push(`${Math.round(f.night * 100)}% of messages land between midnight and 5 AM`)
  if (f.longestSilenceDays >= 3) traits.push(`Longest silence: ${Math.round(f.longestSilenceDays)} days`)
  return { id: top.id, name: top.name, tagline: top.tagline, analogy: top.analogy, traits: traits.slice(0, 4), runnerUp: ranked[1]?.d.name ?? null }
}
