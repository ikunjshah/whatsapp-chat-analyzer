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

export type ThemeName = 'light' | 'dark'

/** Everything that needs a concrete colour value (charts draw SVG attributes, which can't read CSS variables). */
export interface Palette {
  name: ThemeName
  paper: string
  surface: string
  ink: string
  ink2: string
  ink3: string
  line: string
  wash: string
  lang: Record<LangCode, string>
  people: string[]
  other: string
  seq: string[]
}

export const LIGHT: Palette = {
  name: 'light',
  paper: '#fdfcf9',
  surface: '#ffffff',
  ink: '#121212',
  ink2: '#4b4a46',
  ink3: '#6b6962',
  line: '#e9e6df',
  wash: '#f3f2ed',
  lang: LANG_COLOR,
  people: PERSON_COLORS,
  other: OTHER_COLOR,
  seq: SEQ,
}

// Dark steps validated against the dark surface (#171b33): OKLCH L 0.48-0.67,
// adjacent CVD ΔE ≥ 9.7 for languages and ≥ 11.8 for people.
export const DARK: Palette = {
  name: 'dark',
  paper: '#0f0f11',
  surface: '#19191d',
  ink: '#f3f2ee',
  ink2: '#bbb9b2',
  ink3: '#8a8881',
  line: '#2b2b31',
  wash: '#232328',
  lang: { en: '#5a77f2', 'gu-Latn': '#c08410', 'hi-Latn': '#d8467e', gu: '#8f8a1c', hi: '#8d63e6' },
  people: ['#1aa896', '#8f7af5', '#d46a35', '#4a90e2', '#6c9c33', '#d4609c', '#a98a24'],
  other: '#6b7090',
  seq: ['#1d2140', '#262d5e', '#323d84', '#4555a8', '#5d72c8', '#8296e0', '#b3c0f2'],
}

export function colorOf(p: Palette, people: string[], name: string): string {
  const i = people.indexOf(name)
  return i >= 0 && i < p.people.length ? p.people[i] : p.other
}

/** White or near-black, whichever reads better on a solid hex background. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
  // Contrast with white is 1.05/(L+.05); with #121212 it is (L+.05)/0.056.
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.056 ? '#ffffff' : '#121212'
}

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
