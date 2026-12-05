import type {
  ChatType,
  DateOrder,
  MediaType,
  Message,
  MessageKind,
  ParseResult,
  Platform,
} from './types'

/**
 * WhatsApp export parser.
 *
 * Handles iOS ("[d/m/y, h:mm:ss AM] Name: text") and Android
 * ("d/m/y, h:mm am - Name: text") exports, 12h/24h clocks, optional seconds,
 * dotted/dashed dates, locale AM/PM variants ("a. m."), invisible direction
 * marks, multi-line messages, system notices and media placeholders.
 * Day/month order is inferred from the whole file, not guessed per line.
 */

const INVISIBLE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g
const SPACES = /[\u202f\u00a0\u2009]/g

const DATE = String.raw`(\d{1,4})[./\-](\d{1,2})[./\-](\d{1,4})`
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([AaPp])\.?\s?[Mm]\.?)?`

const IOS_HEADER = new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s*(?:[-–]\s*)?(.*)$`)
const ANDROID_HEADER = new RegExp(String.raw`^${DATE},?\s+${TIME}\s*[-–]\s(.*)$`)

interface RawHeader {
  a: number
  b: number
  c: number
  aLen: number
  h: number
  min: number
  sec: number
  ampm: 'a' | 'p' | null
  rest: string
  lrm: boolean
  /** iOS marks system notices with an invisible LRM right after "Name: ". */
  bodyLrm: boolean
}

interface RawMessage {
  header: RawHeader
  lines: string[]
}

const SYSTEM_PATTERNS: RegExp[] = [
  /^messages (and calls )?are end-to-end encrypted/i,
  /^messages to this (group|chat) are now secured/i,
  /^(.+?) created (the )?group/i,
  /^(.+?) (added|removed) (.+)$/i,
  /^(.+?) left$/i,
  /^(.+?) joined using (this group's )?invite link/i,
  /^(.+?) changed (the|this) group('s)? (subject|description|icon|settings)/i,
  /^(.+?) changed the subject (from .+ )?to /i,
  /^(.+?) changed their phone number/i,
  /^(.+?) changed to \+?\d/i,
  /^your security code with .+ changed/i,
  /^(.+?)'s security code changed/i,
  /^(you're|you are) now an admin/i,
  /^(.+?) (is|are) no longer an admin/i,
  /^(.+?) (deleted|changed) this group's icon/i,
  /^(.+?) pinned a message/i,
  /^(.+?) turned (on|off) disappearing messages/i,
  /^disappearing messages (were|are) turned/i,
  /^(.+?) (blocked|unblocked) this contact/i,
  /^this (business|chat) is/i,
  /^waiting for this message/i,
  /^(.+?) is a contact/i,
  /^(.+?) started a (video|voice) call/i,
]

const GROUP_SYSTEM = /(created (the )?group|\b(added|removed)\b|\bleft$|joined using|changed (the|this) group|changed the subject|now an admin|no longer an admin|this group's icon|messages to this group)/i

const MEDIA_WORDS: Record<string, MediaType> = {
  image: 'image',
  photo: 'image',
  video: 'video',
  'video note': 'video',
  audio: 'audio',
  'voice message': 'voice',
  voice: 'voice',
  sticker: 'sticker',
  gif: 'gif',
  document: 'document',
  'contact card': 'document',
  'view once': 'viewonce',
}

// "<image omitted>", "image omitted", "<video omitted> caption"
const OMITTED = /^<?\s*(image|photo|video note|video|audio|voice message|sticker|gif|document|contact card|view once (?:photo|video|message)?)\s+omitted\s*>?\s*(.*)$/is
// "file.pdf • 3 pages document omitted"
const TRAILING_OMITTED = /^(.*?)\s*(document|image|video|audio|sticker|gif) omitted$/is
// Android with media: "IMG-20230101-WA0001.jpg (file attached)"
const FILE_ATTACHED = /^(.+?\.(\w{2,5}))\s+\(file attached\)\s*(.*)$/is
// iOS with media: "<attached: 00000012-PHOTO-2023-01-01-12-00-00.jpg>"
const IOS_ATTACHED = /^<attached:\s*([^>]+)>\s*(.*)$/is
// Localised "<Media omitted>" placeholders
const MEDIA_OMITTED_LOCALES =
  /^<\s*(media omitted|medien ausgeschlossen|multimedia omitido|archivo omitido|médias omis|media weggelaten|mídia oculta|mídia omitida|media omessi|media dihilangkan|медиа отсутствует|ميديا محذوفة|मीडिया हटाया गया|મીડિયા છોડી દેવાયું)\s*>$/i
const DELETED = /^(this message was deleted|you deleted this message|this message was deleted by admin.*|mensaje eliminado|se eliminó este mensaje|diese nachricht wurde gelöscht|ce message a été supprimé)\.?$/i
const EDITED = /\s*<this message was edited>\s*$/i
const FORWARDED = /^\[forwarded( many times)?\]\s*/i
const CALL = /^(\[call\]|missed (group )?(voice|video) call|(group )?(voice|video) call(,.*)?|silenced (voice|video) call.*|missed call)$/i
const ALBUM = /^<album message>$/i
const LOCATION = /^(location: https?:\/\/\S+|live location shared|live location)/i
const POLL = /^POLL:/
const CONTACT = /^(contact: begin:vcard|.+\.vcf \(file attached\)|begin:vcard)/i

function extFromName(name: string): MediaType {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (/^(jpe?g|png|webp|heic|bmp)$/.test(ext)) return /sticker/i.test(name) ? 'sticker' : 'image'
  if (/^(mp4|mov|3gp|mkv|avi)$/.test(ext)) return 'video'
  if (/^(opus|ogg)$/.test(ext)) return 'voice'
  if (/^(mp3|m4a|aac|wav|amr)$/.test(ext)) return 'audio'
  if (ext === 'gif') return 'gif'
  if (ext === 'webp') return 'sticker'
  return 'document'
}

function matchHeader(line: string): { header: RawHeader; platform: Platform } | null {
  const lrm = /^[\u200e\u200f]/.test(line)
  const clean = line.replace(INVISIBLE, '').replace(SPACES, ' ')
  let m = IOS_HEADER.exec(clean)
  let platform: Platform = 'ios'
  if (!m) {
    m = ANDROID_HEADER.exec(clean)
    platform = 'android'
  }
  if (!m) return null
  const [, a, b, c, h, min, sec, ap, rest] = m
  const hour = Number(h)
  if (hour > 24 || Number(min) > 59) return null
  return {
    platform,
    header: {
      a: Number(a),
      b: Number(b),
      c: Number(c),
      aLen: a.length,
      h: hour,
      min: Number(min),
      sec: sec ? Number(sec) : 0,
      ampm: ap ? (ap.toLowerCase() as 'a' | 'p') : null,
      rest: rest ?? '',
      lrm,
      bodyLrm: /:\s[\u200e\u200f]/.test(line),
    },
  }
}

/** Day/month order inferred across the whole file. */
export function inferDateOrder(headers: RawHeader[]): DateOrder {
  if (headers.length === 0) return 'DMY'
  if (headers.some((h) => h.aLen === 4)) return 'YMD'
  let maxA = 0
  let maxB = 0
  for (const h of headers) {
    if (h.a > maxA) maxA = h.a
    if (h.b > maxB) maxB = h.b
  }
  if (maxA > 12 && maxB <= 12) return 'DMY'
  if (maxB > 12 && maxA <= 12) return 'MDY'
  // Ambiguous: pick the order that keeps time moving forward most often.
  const inv = (order: DateOrder) => {
    let count = 0
    let prev = -Infinity
    for (const h of headers) {
      const t = toDate(h, order)
      if (t < prev) count++
      prev = t
    }
    return count
  }
  return inv('MDY') < inv('DMY') ? 'MDY' : 'DMY'
}

function toDate(h: RawHeader, order: DateOrder): number {
  let day: number, month: number, year: number
  if (order === 'YMD') [year, month, day] = [h.a, h.b, h.c]
  else if (order === 'MDY') [month, day, year] = [h.a, h.b, h.c]
  else [day, month, year] = [h.a, h.b, h.c]
  if (year < 100) year += 2000
  let hour = h.h
  if (h.ampm === 'p' && hour < 12) hour += 12
  if (h.ampm === 'a' && hour === 12) hour = 0
  if (hour === 24) hour = 0
  return new Date(year, month - 1, day, hour, h.min, h.sec).getTime()
}

function isSystemBody(body: string): boolean {
  return SYSTEM_PATTERNS.some((p) => p.test(body))
}

interface Classified {
  kind: MessageKind
  text: string
  media?: MediaType
  caption?: string
  edited: boolean
  forwarded: boolean
}

export function classifyBody(rawBody: string): Classified {
  let text = rawBody.replace(INVISIBLE, '').replace(SPACES, ' ').trim()
  let edited = false
  let forwarded = false
  if (EDITED.test(text)) {
    edited = true
    text = text.replace(EDITED, '').trim()
  }
  if (FORWARDED.test(text)) {
    forwarded = true
    text = text.replace(FORWARDED, '').trim()
  }
  const base = { edited, forwarded }

  if (DELETED.test(text)) return { ...base, kind: 'deleted', text: '' }
  if (CALL.test(text)) return { ...base, kind: 'call', text: '' }
  if (CONTACT.test(text)) return { ...base, kind: 'contact', text: '' }
  if (LOCATION.test(text)) return { ...base, kind: 'location', text: '' }
  if (POLL.test(text)) return { ...base, kind: 'poll', text: text.replace(POLL, '').split('\n').map((l) => l.trim()).find((l) => l && !/^OPTION:/i.test(l)) ?? '' }
  if (ALBUM.test(text)) return { ...base, kind: 'media', media: 'album', text: '' }
  if (MEDIA_OMITTED_LOCALES.test(text)) return { ...base, kind: 'media', media: 'media', text: '' }
  if (/^null$/.test(text)) return { ...base, kind: 'media', media: 'viewonce', text: '' }

  let m = OMITTED.exec(text)
  if (m) {
    const word = m[1].toLowerCase()
    const caption = m[2].trim()
    if (word === 'contact card') return { ...base, kind: 'contact', text: '' }
    const media: MediaType = word.startsWith('view once') ? 'viewonce' : (MEDIA_WORDS[word] ?? 'media')
    return { ...base, kind: 'media', media, text: '', caption: caption || undefined }
  }
  m = TRAILING_OMITTED.exec(text)
  if (m && m[1].length < 200) {
    return { ...base, kind: 'media', media: MEDIA_WORDS[m[2].toLowerCase()] ?? 'media', text: '', caption: m[1].trim() || undefined }
  }
  m = IOS_ATTACHED.exec(text)
  if (m) return { ...base, kind: 'media', media: extFromName(m[1]), text: '', caption: m[2].trim() || undefined }
  m = FILE_ATTACHED.exec(text)
  if (m) return { ...base, kind: 'media', media: extFromName(m[1]), text: '', caption: m[3].trim() || undefined }

  return { ...base, kind: 'text', text }
}

function splitAuthor(rest: string): { author: string | null; body: string } {
  // Author names never contain ": " in practice; message bodies often do.
  const idx = rest.indexOf(': ')
  if (idx > 0 && idx <= 80) return { author: rest.slice(0, idx).trim(), body: rest.slice(idx + 2) }
  if (rest.endsWith(':') && rest.length <= 81) return { author: rest.slice(0, -1).trim(), body: '' }
  return { author: null, body: rest }
}

export function parseChat(input: string): ParseResult {
  const warnings: string[] = []
  const text = input.replace(/\r\n?/g, '\n')
  const lines = text.split('\n')

  const raws: RawMessage[] = []
  const platformVotes = { ios: 0, android: 0 }
  let orphanLines = 0

  for (const line of lines) {
    const hit = matchHeader(line)
    if (hit) {
      platformVotes[hit.platform]++
      raws.push({ header: hit.header, lines: [hit.header.rest] })
    } else if (raws.length > 0) {
      raws[raws.length - 1].lines.push(line.replace(INVISIBLE, ''))
    } else if (line.trim() && !/end-to-end encrypted/i.test(line)) {
      orphanLines++
    }
  }

  if (raws.length === 0) {
    return {
      messages: [],
      participants: [],
      platform: 'android',
      dateOrder: 'DMY',
      clock: '24h',
      chatType: 'personal',
      selfName: null,
      title: null,
      warnings: ['No WhatsApp messages were recognised. Make sure this is a chat exported from WhatsApp ("Export chat").'],
      orphanLines,
    }
  }

  const platform: Platform = platformVotes.ios >= platformVotes.android ? 'ios' : 'android'
  const headers = raws.map((r) => r.header)
  const dateOrder = inferDateOrder(headers)
  const clock = headers.some((h) => h.ampm) ? '12h' : '24h'

  // First pass: split author/body and count authors.
  const staged = raws.map((r) => {
    const rest = r.lines.join('\n').replace(/\s+$/, '')
    const { author, body } = splitAuthor(rest)
    return { r, author, body, bodyLrm: r.header.bodyLrm }
  })
  const authorCounts = new Map<string, number>()
  for (const s of staged) if (s.author) authorCounts.set(s.author, (authorCounts.get(s.author) ?? 0) + 1)

  let title: string | null = null
  let groupSignals = 0
  const systemOnlyAuthors = new Set<string>()

  const messages: Message[] = []
  for (const s of staged) {
    const ts = toDate(s.r.header, dateOrder)
    let author = s.author
    let body = s.body
    let kind: MessageKind | null = null

    if (author === null) {
      // No "Name: " prefix -> system notice or call log line.
      const cleaned = body.replace(INVISIBLE, '').trim()
      if (CALL.test(cleaned)) kind = 'call'
      else kind = 'system'
    } else {
      const cleanedBody = body.replace(INVISIBLE, '').trim()
      const looksSystem = isSystemBody(cleanedBody)
      const rareAuthor = (authorCounts.get(author) ?? 0) <= 3
      if (looksSystem && (s.bodyLrm || rareAuthor)) {
        kind = 'system'
        systemOnlyAuthors.add(author)
        author = null
        body = cleanedBody
      }
    }

    if (kind === 'system') {
      const b = body.replace(INVISIBLE, '').trim()
      if (GROUP_SYSTEM.test(b)) groupSignals++
      const subj = /changed the subject (?:from .+ )?to [“"](.+)[”"]/i.exec(b) ?? /created (?:the )?group [“"](.+)[”"]/i.exec(b)
      if (subj) title = subj[1]
      messages.push({ id: messages.length, ts, author: null, text: b, kind: 'system', edited: false, forwarded: false })
      continue
    }
    if (kind === 'call') {
      messages.push({ id: messages.length, ts, author, text: '', kind: 'call', edited: false, forwarded: false })
      continue
    }
    const c = classifyBody(body)
    messages.push({ id: messages.length, ts, author, ...c })
  }

  // Authors who only ever posted system lines (e.g. the group name on iOS) are not people.
  const counts = new Map<string, number>()
  for (const m of messages) if (m.author) counts.set(m.author, (counts.get(m.author) ?? 0) + 1)
  for (const a of systemOnlyAuthors) {
    if (!counts.has(a) && !title) title = a
  }
  const participants = [...counts.entries()].sort((x, y) => y[1] - x[1]).map(([a]) => a)

  const selfName = participants.find((p) => /^you$/i.test(p)) ?? null
  const chatType: ChatType = participants.length > 2 || groupSignals > 0 ? 'group' : 'personal'

  // Sanity checks
  let backwards = 0
  for (let i = 1; i < messages.length; i++) if (messages[i].ts < messages[i - 1].ts - 60_000) backwards++
  if (backwards > messages.length * 0.02) warnings.push(`Timestamps go backwards ${backwards} times; date format may be ambiguous.`)
  if (orphanLines > 0) warnings.push(`${orphanLines} line(s) before the first message were ignored.`)
  if (participants.length === 0) warnings.push('No senders found.')

  return { messages, participants, platform, dateOrder, clock, chatType, selfName, title, warnings, orphanLines }
}
