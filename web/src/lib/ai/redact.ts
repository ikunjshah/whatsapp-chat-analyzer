import type { ChatLine } from './transcript'

/**
 * Removes things that should never leave the device even when the user opts in
 * to AI answers: email addresses, phone numbers, links' paths, API keys/tokens,
 * and password-looking strings. Names are kept so answers can say who said what.
 */

const RULES: { kind: string; re: RegExp; replace: (m: string) => string }[] = [
  { kind: 'email', re: /[\w.+-]+@[\w-]+\.[\w.-]+/g, replace: () => '[email]' },
  // URLs: keep the site, drop the path and query (they often carry tokens or IDs).
  {
    kind: 'link',
    re: /\bhttps?:\/\/[^\s<>"']+/gi,
    replace: (m) => {
      try {
        return `[link: ${new URL(m).hostname.replace(/^www\./, '')}]`
      } catch {
        return '[link]'
      }
    },
  },
  // API keys and tokens: long runs mixing letters and digits (AIza..., sk-..., ghp_...).
  { kind: 'secret', re: /\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{24,}\b/g, replace: () => '[secret]' },
  // Password-looking words: 8+ characters with upper, lower, digit and a symbol, no spaces.
  { kind: 'secret', re: /(?<!\S)(?=\S*[A-Z])(?=\S*[a-z])(?=\S*\d)(?=\S*[^\w\s])\S{8,}(?!\S)/g, replace: () => '[secret]' },
  // Phone numbers and other long digit strings (OTPs, account numbers): 8+ digits, spaces/dashes allowed.
  { kind: 'number', re: /\+?\d[\d\s-]{6,}\d/g, replace: (m) => (m.replace(/\D/g, '').length >= 8 ? '[number]' : m) },
]

export interface RedactionReport {
  lines: ChatLine[]
  counts: Record<string, number>
}

export function redactText(text: string, counts: Record<string, number> = {}): string {
  let out = text
  for (const r of RULES) {
    out = out.replace(r.re, (m) => {
      const rep = r.replace(m)
      if (rep !== m) counts[r.kind] = (counts[r.kind] ?? 0) + 1
      return rep
    })
  }
  return out
}

export function redactLines(lines: ChatLine[]): RedactionReport {
  const counts: Record<string, number> = {}
  // vCards carry names and numbers line by line; replace the whole card.
  const out = lines.map((l) => ({ ...l, text: /BEGIN:VCARD/i.test(l.text) ? '<contact card>' : redactText(l.text, counts) }))
  return { lines: out, counts }
}
