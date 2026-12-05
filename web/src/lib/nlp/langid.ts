import { EN_WORDS, GU_MARKERS, HI_MARKERS, type LangCode } from './lexicon'
import { scriptOf } from './tokenize'

/**
 * Token-level language identification for code-mixed chat.
 *
 * `LanguageModel` is the contract shared by the lexicon baseline below and the
 * trained character n-gram model (see /training). The app prefers the trained
 * model when its weights are available and falls back to the baseline.
 */

export interface TokenScores {
  en: number
  hi: number
  gu: number
}

export interface LanguageModel {
  readonly name: string
  /** Probability-like scores over the three romanized classes, or null when the token carries no signal. */
  scoreLatin(token: string): TokenScores | null
  /** Context-aware scoring of a whole message; entries for non-Latin tokens are ignored. */
  scoreSequence?(tokens: string[]): (TokenScores | null)[]
}

export interface MessageLanguage {
  /** Language per token, aligned with the input tokens; null = language-independent (names, numbers, laughs). */
  tokens: (LangCode | null)[]
  /** Dominant language of the message, null when there is no signal at all. */
  dominant: LangCode | null
  /** Code-Mixing Index (Das & Gambäck, 2014), 0 = monolingual, higher = more mixed. */
  cmi: number
}

const SUFFIX_HINTS: [RegExp, Partial<TokenScores>][] = [
  [/(vanu|vano|vani|vu|yu|yo|ine|se|she|je)$/, { gu: 0.6 }],
  [/(chhe|che|chu|chhu|nathi)$/, { gu: 0.9 }],
  [/(enge|ega|egi|iye|iyo|kar|na|ne|ta|ti|te)$/, { hi: 0.4 }],
  [/(ing|tion|ness|ment|able|ful|less|ed|ly|ous|est|er)$/, { en: 0.7 }],
  [/(th|wh|sh|ck|ght|qu|w)/, { en: 0.3 }],
]

export const lexiconModel: LanguageModel = {
  name: 'lexicon-baseline',
  scoreLatin(token: string): TokenScores | null {
    if (/^\d+$/.test(token) || token.length === 0) return null
    const s: TokenScores = { en: 0, hi: 0, gu: 0 }
    if (EN_WORDS.has(token)) s.en += 1
    if (HI_MARKERS.has(token)) s.hi += 1
    if (GU_MARKERS.has(token)) s.gu += 1
    if (s.en + s.hi + s.gu === 0) {
      for (const [re, hint] of SUFFIX_HINTS) {
        if (re.test(token)) {
          s.en += hint.en ?? 0
          s.hi += hint.hi ?? 0
          s.gu += hint.gu ?? 0
        }
      }
      // Weak hints only: unknown tokens are mostly resolved by message context.
      s.en *= 0.4
      s.hi *= 0.4
      s.gu *= 0.4
    }
    const total = s.en + s.hi + s.gu
    if (total === 0) return null
    return { en: s.en / total, hi: s.hi / total, gu: s.gu / total }
  },
}

/**
 * Trained model plus curated word lists. For a word that appears in the lists, the
 * lexicon's evidence is blended in with weight `w`. Every other word, and the tie-breaking
 * between Hindi and Gujarati for shared words, comes from the model.
 */
export function hybridModel(trained: LanguageModel, w = 0.5): LanguageModel {
  const blend = (p: TokenScores, t: string): TokenScores => {
    if (!(EN_WORDS.has(t) || HI_MARKERS.has(t) || GU_MARKERS.has(t))) return p
    const l = lexiconModel.scoreLatin(t)!
    return { en: (1 - w) * p.en + w * l.en, hi: (1 - w) * p.hi + w * l.hi, gu: (1 - w) * p.gu + w * l.gu }
  }
  return {
    name: `${trained.name} + lexicon`,
    scoreLatin: (t) => {
      const p = trained.scoreLatin(t)
      return p && blend(p, t)
    },
    scoreSequence: (tokens) => {
      const seq = trained.scoreSequence ? trained.scoreSequence(tokens) : tokens.map((t) => trained.scoreLatin(t))
      return seq.map((p, i) => p && blend(p, tokens[i]))
    },
  }
}

let activeModel: LanguageModel = lexiconModel
export function setLanguageModel(m: LanguageModel) {
  activeModel = m
}
export function getLanguageModel(): LanguageModel {
  return activeModel
}

const ROMAN: Record<keyof TokenScores, LangCode> = { en: 'en', hi: 'hi-Latn', gu: 'gu-Latn' }

export function identify(tokens: string[], model: LanguageModel = activeModel): MessageLanguage {
  const labels: (LangCode | null)[] = new Array(tokens.length).fill(null)
  const scores: (TokenScores | null)[] = new Array(tokens.length).fill(null)
  const sum: Record<LangCode, number> = { en: 0, 'hi-Latn': 0, 'gu-Latn': 0, hi: 0, gu: 0 }
  const seq = model.scoreSequence?.(tokens)

  tokens.forEach((t, i) => {
    const script = scriptOf(t)
    if (script === 'gujarati') {
      labels[i] = 'gu'
      sum.gu += 1
    } else if (script === 'devanagari') {
      labels[i] = 'hi'
      sum.hi += 1
    } else if (script === 'latin') {
      const sc = seq ? seq[i] : model.scoreLatin(t)
      scores[i] = sc
      if (sc) {
        sum.en += sc.en
        sum['hi-Latn'] += sc.hi
        sum['gu-Latn'] += sc.gu
      }
    }
  })

  // Romanized Hindi and Gujarati share many words; once one of them clearly
  // leads in a message, ambiguous tokens lean towards it.
  let dominant: LangCode | null = null
  let best = 0
  for (const k of Object.keys(sum) as LangCode[]) {
    if (sum[k] > best) {
      best = sum[k]
      dominant = k
    }
  }

  tokens.forEach((_, i) => {
    const sc = scores[i]
    if (!sc) return
    const ranked = (Object.keys(sc) as (keyof TokenScores)[]).sort((a, b) => sc[b] - sc[a])
    const top = ranked[0]
    const isTie = sc[ranked[0]] - sc[ranked[1]] < 0.15
    if (isTie && dominant && dominant in { en: 1, 'hi-Latn': 1, 'gu-Latn': 1 }) {
      const domKey = (Object.keys(ROMAN) as (keyof TokenScores)[]).find((k) => ROMAN[k] === dominant)!
      labels[i] = sc[domKey] > 0 ? dominant : ROMAN[top]
    } else {
      labels[i] = ROMAN[top]
    }
  })

  // Code-Mixing Index over language-tagged tokens.
  const counts = new Map<LangCode, number>()
  let tagged = 0
  for (const l of labels) {
    if (!l) continue
    tagged++
    counts.set(l, (counts.get(l) ?? 0) + 1)
  }
  let cmi = 0
  if (tagged > 0) {
    const maxCount = Math.max(...counts.values())
    cmi = 100 * (1 - maxCount / tagged)
    // Dominant by actual token counts is more stable than by soft scores.
    dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }

  return { tokens: labels, dominant, cmi }
}
