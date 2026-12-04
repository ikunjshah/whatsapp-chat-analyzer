import { STOP_BY_LANG, type LangCode } from './lexicon'

export interface StopwordReport {
  /** Final set used for filtering. */
  set: Set<string>
  /** Languages whose curated lists were applied. */
  languages: LangCode[]
  /** Extra words discovered from this chat's own statistics. */
  adaptive: { word: string; count: number; coverage: number }[]
}

export interface WordStat {
  count: number
  /** Number of time buckets the word appears in. */
  buckets: number
  /** Number of distinct authors who used it. */
  authors: number
}

/**
 * Curated lists for every language that makes up a meaningful share of the
 * chat, plus "adaptive" stop words: short, very frequent words that are spread
 * evenly over time and across every person. Function words behave like that;
 * topical words (names, plans, inside jokes) come in bursts and survive.
 */
export function buildStopwords(
  languageShare: Partial<Record<LangCode, number>>,
  stats: Map<string, WordStat>,
  totalBuckets: number,
  totalAuthors: number,
): StopwordReport {
  const languages = (Object.keys(languageShare) as LangCode[]).filter((l) => (languageShare[l] ?? 0) >= 0.03)
  if (!languages.includes('en')) languages.push('en')
  // Romanized Gujarati and Hindi borrow each other's function words constantly.
  if (languages.includes('gu-Latn') && !languages.includes('hi-Latn') && (languageShare['hi-Latn'] ?? 0) > 0.01) languages.push('hi-Latn')

  const set = new Set<string>()
  for (const l of languages) for (const s of STOP_BY_LANG[l]) set.add(s)

  const ranked = [...stats.entries()].filter(([wd]) => !set.has(wd)).sort((a, b) => b[1].count - a[1].count)
  const topN = Math.max(25, Math.round(ranked.length * 0.01))
  const adaptive: StopwordReport['adaptive'] = []
  for (const [word, s] of ranked.slice(0, topN)) {
    const coverage = totalBuckets > 0 ? s.buckets / totalBuckets : 0
    const everyone = s.authors >= Math.max(2, Math.ceil(totalAuthors * 0.8))
    if (word.length <= 3 && coverage >= 0.7 && everyone && s.count >= 8) {
      adaptive.push({ word, count: s.count, coverage })
      set.add(word)
    }
  }
  return { set, languages, adaptive }
}
