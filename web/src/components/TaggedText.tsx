import { useMemo, type CSSProperties } from 'react'
import { identify } from '../lib/nlp/langid'
import { LANG_LABEL, type LangCode } from '../lib/nlp/lexicon'
import { normalizeWord } from '../lib/nlp/tokenize'
import { usePalette } from '../ui/ThemeProvider'

const WORD = /\p{L}[\p{L}\p{M}\p{N}'’]*/gu

export interface TaggedPart {
  text: string
  lang: LangCode | null
  word: boolean
}

/** Splits text into words (tagged with their detected language) and the text between them. */
export function tagText(text: string): TaggedPart[] {
  const matches = [...text.matchAll(WORD)]
  const tokens = matches.map((m) => normalizeWord(m[0]))
  const { tokens: langs } = identify(tokens)
  const out: TaggedPart[] = []
  let last = 0
  matches.forEach((m, i) => {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), lang: null, word: false })
    out.push({ text: m[0], lang: langs[i], word: true })
    last = m.index! + m[0].length
  })
  if (last < text.length) out.push({ text: text.slice(last), lang: null, word: false })
  return out
}

/** Renders text with every word underlined in the colour of its detected language. */
export function TaggedText({ text, revealed = Infinity, className = '', palette }: { text: string; revealed?: number; className?: string; palette?: Record<string, string> }) {
  const theme = usePalette()
  const colors = palette ?? theme.lang
  const parts = useMemo(() => tagText(text), [text])

  let wordIndex = -1
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (!p.word) return <span key={i}>{p.text}</span>
        wordIndex++
        const color = p.lang ? colors[p.lang] : undefined
        return (
          <span
            key={i}
            className="tok"
            data-pending={wordIndex >= revealed}
            style={color ? ({ '--tok': color } as CSSProperties) : { backgroundSize: '0 0' }}
            title={p.lang ? LANG_LABEL[p.lang] : 'No language signal'}
          >
            {p.text}
          </span>
        )
      })}
    </span>
  )
}
