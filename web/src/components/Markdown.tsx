import type { ReactNode } from 'react'
import { fmtDate } from '../ui/theme'

/**
 * Tiny Markdown renderer for model answers: headings, bullet and numbered lists,
 * paragraphs, **bold**, *italic* and `code`. Everything is rendered as React text,
 * never as HTML, so nothing in an answer can inject markup. Day citations like
 * [2026-03-05] become buttons that open that day's messages.
 */
// Citations come in many shapes: [2026-03-05], [2026-03-05 14:20] (copied from the
// transcript), [2026-03-05, 2026-03-07], (2026-03-05) or a bare 2026-03-05.
// Models sometimes write the day out instead: [18 February 2026], (Feb 18, 2026).
const MONTH = String.raw`Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?`
const WRITTEN = String.raw`\d{1,2}(?:st|nd|rd|th)? (?:${MONTH}),? \d{4}|(?:${MONTH}) \d{1,2}(?:st|nd|rd|th)?,? \d{4}`
const CITATION = String.raw`[\[(][^\[\]()\n]{0,60}?\d{4}-\d{2}-\d{2}[^\[\]()\n]{0,60}?[\])]|[\[(](?:${WRITTEN})(?:(?:,| and| &| to) (?:${WRITTEN}))*(?:,? \d{1,2}:\d{2})?[\])]|\b\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2})?\b`
const INLINE = new RegExp(String.raw`(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|` + '`[^`]+`' + `|${CITATION})`, 'g')
const IS_CITATION = new RegExp(`^(?:${CITATION})$`)

/** Days cited in a piece of text, in order, without duplicates. */
export function citedDays(text: string): string[] {
  const found: [number, string][] = [...text.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => [m.index, m[0]])
  for (const m of text.matchAll(WRITTEN_DAY)) {
    const day = Number(m[1] ?? m[5])
    const month = MONTHS.indexOf((m[2] ?? m[4]).slice(0, 3).toLowerCase()) + 1
    const year = m[3] ?? m[6]
    if (month && day >= 1 && day <= 31) found.push([m.index, `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`])
  }
  return [...new Set(found.sort((x, y) => x[0] - y[0]).map(([, d]) => d))]
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WRITTEN_DAY = new RegExp(String.raw`(\d{1,2})(?:st|nd|rd|th)? (${MONTH}),? (\d{4})|(${MONTH}) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})`, 'gi')

/** Splits text into plain parts and citation parts (exported for tests). */
export function splitInline(text: string): { text: string; cite: boolean }[] {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((p) => ({ text: p, cite: IS_CITATION.test(p) }))
}

function inline(text: string, onCite?: (day: string) => void): ReactNode[] {
  return splitInline(text).map(({ text: part, cite }, i) => {
    if (cite) {
      const days = citedDays(part)
      return (
        <span key={i} className="whitespace-nowrap">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onCite?.(d)}
              className="bg-wash hover:bg-line text-ink-2 mx-0.5 rounded-full px-2 py-0.5 align-[1px] text-[0.78em] font-medium"
              title="Show the messages from this day"
            >
              {fmtDate(d, { day: 'numeric', month: 'short', year: '2-digit' })}
            </button>
          ))}
        </span>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i} className="bg-wash rounded px-1 text-[0.92em]">{part.slice(1, -1)}</code>
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>
    return part
  })
}

export function Markdown({ text, onCite }: { text: string; onCite?: (day: string) => void }) {
  const blocks: ReactNode[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const flush = () => {
    if (!list) return
    const Tag = list.ordered ? 'ol' : 'ul'
    blocks.push(
      <Tag key={blocks.length} className={`my-2 space-y-1.5 pl-5 ${list.ordered ? 'list-decimal' : 'list-disc'}`}>
        {list.items.map((it, i) => (
          <li key={i}>{inline(it, onCite)}</li>
        ))}
      </Tag>,
    )
    list = null
  }
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line)
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      const ordered = !!numbered
      if (!list || list.ordered !== ordered) {
        flush()
        list = { ordered, items: [] }
      }
      list.items.push((bullet ?? numbered)![1])
      continue
    }
    flush()
    if (heading) {
      blocks.push(
        <h4 key={blocks.length} className="display mt-5 mb-1 text-[19px] font-semibold first:mt-0">
          {inline(heading[2], onCite)}
        </h4>,
      )
    } else if (line.trim()) {
      blocks.push(
        <p key={blocks.length} className="my-2">
          {inline(line, onCite)}
        </p>,
      )
    }
  }
  flush()
  return <div className="text-[16px] leading-relaxed">{blocks}</div>
}
