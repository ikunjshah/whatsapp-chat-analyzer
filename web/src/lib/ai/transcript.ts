import type { Message } from '../parser/types'

/** One line of the chat as the AI sees it. */
export interface ChatLine {
  ts: number
  author: string
  text: string
}

/** A run of consecutive lines, cut at long silences or a size cap. */
export interface Chunk {
  id: number
  start: number
  end: number
  lines: ChatLine[]
  text: string
  tokens: number
}

const MEDIA_LABEL: Record<string, string> = {
  image: 'photo',
  video: 'video',
  audio: 'audio',
  voice: 'voice note',
  sticker: 'sticker',
  gif: 'GIF',
  document: 'document',
  album: 'album',
  viewonce: 'view-once media',
  media: 'media',
}

/** Compact, model-friendly lines from parsed messages (system notices dropped). */
export function toChatLines(messages: Message[]): ChatLine[] {
  const out: ChatLine[] = []
  for (const m of messages) {
    if (m.kind === 'system') continue
    const author = m.author ?? 'WhatsApp'
    let text: string
    switch (m.kind) {
      case 'text':
        text = m.text
        break
      case 'media':
        text = `<${MEDIA_LABEL[m.media ?? 'media']}>${m.caption ? ` ${m.caption}` : ''}`
        break
      case 'deleted':
        text = '<deleted message>'
        break
      case 'call':
        text = '<call>'
        break
      case 'contact':
        text = '<contact card>'
        break
      case 'location':
        text = '<location>'
        break
      case 'poll':
        text = `<poll> ${m.text}`
        break
      default:
        text = m.text
    }
    if (m.forwarded) text = `(forwarded) ${text}`
    if (m.edited) text = `${text} (edited)`
    out.push({ ts: m.ts, author, text })
  }
  return out
}

const pad = (n: number) => String(n).padStart(2, '0')
export function stamp(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export function dayOf(ts: number): string {
  return stamp(ts).slice(0, 10)
}

export function formatLines(lines: ChatLine[]): string {
  return lines.map((l) => `[${stamp(l.ts)}] ${l.author}: ${l.text.replace(/\n+/g, ' / ')}`).join('\n')
}

/**
 * Rough token estimate. Romanized Gujarati/Hindi tokenises worse than English,
 * so this errs on the high side (about 3.2 characters per token).
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.2)
}

/** Split into conversation-sized chunks: a new chunk after `gapHours` of silence or past `maxTokens`. */
export function chunkLines(lines: ChatLine[], gapHours = 4, maxTokens = 1500): Chunk[] {
  const chunks: Chunk[] = []
  let cur: ChatLine[] = []
  let curTokens = 0
  const flush = () => {
    if (!cur.length) return
    const text = formatLines(cur)
    chunks.push({ id: chunks.length, start: cur[0].ts, end: cur[cur.length - 1].ts, lines: cur, text, tokens: estimateTokens(text) })
    cur = []
    curTokens = 0
  }
  for (const l of lines) {
    const t = estimateTokens(l.text) + 8
    const gap = cur.length ? l.ts - cur[cur.length - 1].ts : 0
    if (cur.length && (gap > gapHours * 3_600_000 || curTokens + t > maxTokens)) flush()
    cur.push(l)
    curTokens += t
  }
  flush()
  return chunks
}
