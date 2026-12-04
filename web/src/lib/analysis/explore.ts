import type { ChatLine } from '../ai/transcript'
import { identify } from '../nlp/langid'
import type { LangCode } from '../nlp/lexicon'
import { STOP_BY_LANG } from '../nlp/lexicon'
import { extractEmojis, tokenize } from '../nlp/tokenize'

/**
 * On-demand lookups over the chat's own messages for the interactive chapters.
 * Everything here runs on the device, on the transcript the worker returned.
 */

const isText = (l: ChatLine) => !l.text.startsWith('<') && !l.text.startsWith('(forwarded)')

export interface HourSlot {
  total: number
  byPerson: Record<string, number>
  samples: ChatLine[]
}

/** Messages per hour of day, with a few real messages from each hour to show. */
export function byHour(lines: ChatLine[]): HourSlot[] {
  const slots: HourSlot[] = Array.from({ length: 24 }, () => ({ total: 0, byPerson: {}, samples: [] }))
  for (const l of lines) {
    const h = new Date(l.ts).getHours()
    const s = slots[h]
    s.total++
    s.byPerson[l.author] = (s.byPerson[l.author] ?? 0) + 1
  }
  // Spread samples across the chat rather than taking the first few.
  const step = Math.max(1, Math.floor(lines.length / 4000))
  for (let i = 0; i < lines.length; i += step) {
    const l = lines[i]
    if (!isText(l) || l.text.split(/\s+/).length < 3 || l.text.length > 120) continue
    const s = slots[new Date(l.ts).getHours()]
    if (s.samples.length < 6) s.samples.push(l)
  }
  return slots
}

/** Real messages that use a word (as a whole word), newest first. */
export function messagesWithWord(lines: ChatLine[], word: string, limit = 25): ChatLine[] {
  const w = word.toLowerCase()
  const out: ChatLine[] = []
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    const l = lines[i]
    if (isText(l) && tokenize(l.text).includes(w)) out.push(l)
  }
  return out
}

/** Running emoji totals at the end of each month, for the emoji race. */
export function emojiRace(lines: ChatLine[], top = 8): { months: string[]; frames: { emoji: string; count: number }[][] } {
  const totals = new Map<string, number>()
  const months: string[] = []
  const snapshots: Map<string, number>[] = []
  let current = ''
  for (const l of lines) {
    const d = new Date(l.ts)
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (m !== current) {
      if (current) snapshots.push(new Map(totals))
      months.push(m)
      current = m
    }
    for (const e of extractEmojis(l.text)) totals.set(e, (totals.get(e) ?? 0) + 1)
  }
  if (current) snapshots.push(new Map(totals))
  return {
    months,
    frames: snapshots.map((snap) =>
      [...snap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, top)
        .map(([emoji, count]) => ({ emoji, count })),
    ),
  }
}

/** Most frequent non-filler words the model tagged as each language (sampled for long chats). */
export function wordsByLanguage(lines: ChatLine[], perLang = 14, maxMessages = 5000): Partial<Record<LangCode, { word: string; count: number }[]>> {
  const counts = new Map<LangCode, Map<string, number>>()
  const text = lines.filter(isText)
  const step = Math.max(1, Math.ceil(text.length / maxMessages))
  for (let i = 0; i < text.length; i += step) {
    const toks = tokenize(text[i].text)
    const langs = identify(toks).tokens
    toks.forEach((t, j) => {
      const l = langs[j]
      if (!l || t.length < 3 || STOP_BY_LANG[l].has(t)) return
      const m = counts.get(l) ?? new Map<string, number>()
      m.set(t, (m.get(t) ?? 0) + 1)
      counts.set(l, m)
    })
  }
  const out: Partial<Record<LangCode, { word: string; count: number }[]>> = {}
  for (const [l, m] of counts) {
    out[l] = [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, perLang)
      .map(([word, count]) => ({ word, count }))
  }
  return out
}

/** A stream of real tagged words for the language sorter animation. */
export function wordStream(lines: ChatLine[], n = 60): { word: string; lang: LangCode }[] {
  const text = lines.filter((l) => isText(l) && l.text.split(/\s+/).length >= 4)
  const out: { word: string; lang: LangCode }[] = []
  const step = Math.max(1, Math.floor(text.length / 40))
  for (let i = 0; i < text.length && out.length < n; i += step) {
    const toks = tokenize(text[i].text)
    const langs = identify(toks).tokens
    toks.forEach((t, j) => {
      if (out.length < n && langs[j] && t.length > 2) out.push({ word: t, lang: langs[j]! })
    })
  }
  return out
}

export function linesBetween(lines: ChatLine[], start: number, end: number): ChatLine[] {
  return lines.filter((l) => l.ts >= start && l.ts <= end)
}
