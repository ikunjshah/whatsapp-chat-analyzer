import { useMemo } from 'react'
import { identify } from '../lib/nlp/langid'
import { LANG_LABEL } from '../lib/nlp/lexicon'
import { normalizeWord } from '../lib/nlp/tokenize'
import { LANG_COLOR } from '../ui/theme'

const WORD = /\p{L}[\p{L}\p{M}\p{N}'’]*/gu

/** Renders text with every word underlined in the colour of its detected language. */
export function TaggedText({ text, revealed = Infinity, className = '', palette = LANG_COLOR }: { text: string; revealed?: number; className?: string; palette?: Record<string, string> }) {
  const parts = useMemo(() => {
    const matches = [...text.matchAll(WORD)]
    const tokens = matches.map((m) => normalizeWord(m[0]))
    const { tokens: langs } = identify(tokens)
    const out: { text: string; lang: string | null; word: boolean }[] = []
    let last = 0
    matches.forEach((m, i) => {
      if (m.index! > last) out.push({ text: text.slice(last, m.index), lang: null, word: false })
      out.push({ text: m[0], lang: langs[i], word: true })
      last = m.index! + m[0].length
    })
    if (last < text.length) out.push({ text: text.slice(last), lang: null, word: false })
    return out
  }, [text])

  let wordIndex = -1
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (!p.word) return <span key={i}>{p.text}</span>
        wordIndex++
        const color = p.lang ? palette[p.lang] : undefined
        return (
          <span
            key={i}
            className="tok"
            data-pending={wordIndex >= revealed}
            style={{ color: color ?? 'inherit', backgroundSize: color ? undefined : '0 0' }}
            title={p.lang ? LANG_LABEL[p.lang as keyof typeof LANG_LABEL] : 'No language signal'}
          >
            {p.text}
          </span>
        )
      })}
    </span>
  )
}
