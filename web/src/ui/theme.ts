import type { LangCode } from '../lib/nlp/lexicon'

export const LANG_COLOR: Record<LangCode, string> = {
  en: '#2f5bea',
  'gu-Latn': '#e39b00',
  'hi-Latn': '#d2336f',
  gu: '#8a5800',
  hi: '#8e1f52',
}

/** Lighter steps of the same hues for text on the dark story cards. */
export const LANG_ON_DARK: Record<LangCode, string> = {
  en: '#8ea7ff',
  'gu-Latn': '#f5b83a',
  'hi-Latn': '#f06f9f',
  gu: '#d9a54a',
  hi: '#e989b3',
}

export const LANG_ORDER: LangCode[] = ['en', 'gu-Latn', 'hi-Latn', 'gu', 'hi']

/** Person identity colours, fixed order, validated (adjacent CVD ΔE ≥ 9.3). */
export const PERSON_COLORS = ['#00907f', '#6a4fd8', '#e06a2c', '#2a78d6', '#4f7a1f', '#b4407f', '#8a6a00']
export const OTHER_COLOR = '#9a9fb5'

export function personColor(people: string[], name: string): string {
  const i = people.indexOf(name)
  return i >= 0 && i < PERSON_COLORS.length ? PERSON_COLORS[i] : OTHER_COLOR
}

export const INK = '#161a33'
export const INK2 = '#4a4f6a'
export const INK3 = '#7c8199'
export const LINE = '#e1e3eb'

/** Sequential single-hue ramp (indigo) for magnitude. */
export const SEQ = ['#eef0fa', '#d3d8f3', '#aab3e9', '#7b88dc', '#4f5ecb', '#2f3ca8', '#1d2678']

const nf = new Intl.NumberFormat('en-IN')
export const fmt = (n: number) => nf.format(Math.round(n))
export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`

export function fmtDate(ts: number | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = typeof ts === 'string' ? new Date(`${ts}T00:00:00`) : new Date(ts)
  return d.toLocaleDateString('en-GB', opts)
}

export function fmtDuration(ms: number | null): string {
  if (ms === null) return '–'
  const s = ms / 1000
  if (s < 60) return `${Math.max(1, Math.round(s))} sec`
  const m = s / 60
  if (m < 60) return `${Math.round(m)} min`
  const h = m / 60
  if (h < 48) return `${h < 10 ? h.toFixed(1) : Math.round(h)} hr`
  return `${Math.round(h / 24)} days`
}

export function hourLabel(h: number) {
  const suffix = h < 12 ? 'AM' : 'PM'
  const hh = h % 12 === 0 ? 12 : h % 12
  return `${hh} ${suffix}`
}

export function displayName(name: string, selfName: string | null) {
  return selfName && name === selfName ? 'You' : name
}
