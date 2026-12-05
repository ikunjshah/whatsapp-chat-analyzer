/**
 * Unicode-aware tokenisation for chat text.
 * Emojis are extracted as full grapheme clusters so ZWJ sequences
 * (🤦\u200d♂️), skin tones (👍🏽) and flags (🇮🇳) count as one emoji.
 */

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const URL_RE = /\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi
const MENTION_RE = /@[\u2068]?(\+?\d[\d ]{6,16}\d|[\p{L}\p{N}][\p{L}\p{N}._-]*(?: [\p{Lu}][\p{L}._-]*){0,2})[\u2069]?/gu
// A word must start with a letter: emoji variation selectors (U+FE0F) are combining marks too.
const WORD_RE = /\p{L}[\p{L}\p{M}\p{N}'’]*/gu

export function extractUrls(text: string): string[] {
  return text.match(URL_RE) ?? []
}

export function domainOf(url: string): string {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname.replace(/^www\./, '')
  } catch {
    return 'unknown'
  }
}

export function extractEmojis(text: string): string[] {
  const out: string[] = []
  if (!PICTO.test(text)) return out
  for (const { segment } of segmenter.segment(text)) {
    if (PICTO.test(segment)) out.push(segment.replace(/️/g, ''))
  }
  return out
}

export function extractMentions(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(MENTION_RE)) out.push(m[1].trim())
  return out
}

/** Collapse elongations: "sooo" -> "so", "hmmmm" -> "hm", "yesss" -> "yes". */
export function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .normalize('NFC')
    .replace(/’/g, "'")
    .replace(/(\p{L})\1{2,}/gu, '$1')
    .replace(/^'+|'+$/g, '')
}

/** Lower-cased, elongation-collapsed word tokens (URLs and mentions removed). */
export function tokenize(text: string): string[] {
  const cleaned = text.replace(URL_RE, ' ').replace(MENTION_RE, ' ')
  const out: string[] = []
  for (const m of cleaned.matchAll(WORD_RE)) {
    const w = normalizeWord(m[0])
    if (w) out.push(w)
  }
  return out
}

/** Pasted documents, code or LaTeX: counted as messages but kept out of word statistics. */
export function looksPasted(text: string, tokenCount: number): boolean {
  if (tokenCount > 80) return true
  if (/\\[a-zA-Z]+\{|\{[^}]*\}\{|BEGIN:VCARD|^\s*[{<]/m.test(text)) return true
  return false
}

export type Script = 'latin' | 'gujarati' | 'devanagari' | 'other'

export function scriptOf(word: string): Script {
  const c = word.codePointAt(0) ?? 0
  if (c >= 0x0a80 && c <= 0x0aff) return 'gujarati'
  if (c >= 0x0900 && c <= 0x097f) return 'devanagari'
  if ((c >= 0x41 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f)) return 'latin'
  return 'other'
}

const LAUGH = /^(a?ha(ha)+h?|he(he)+|hi(hi)+|lol+|lmao+|lmfao|rofl)$/i
export function isLaugh(word: string): boolean {
  return LAUGH.test(word)
}
