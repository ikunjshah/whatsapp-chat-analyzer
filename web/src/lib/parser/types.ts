export type MessageKind =
  | 'text'
  | 'media'
  | 'deleted'
  | 'system'
  | 'call'
  | 'contact'
  | 'location'
  | 'poll'

export type MediaType =
  | 'image'
  | 'video'
  | 'audio'
  | 'voice'
  | 'sticker'
  | 'gif'
  | 'document'
  | 'album'
  | 'viewonce'
  | 'media'

export interface Message {
  /** Sequential index in the chat. */
  id: number
  /** Unix epoch milliseconds, interpreted in the exporter's local time. */
  ts: number
  /** Sender display name; null for system notices. */
  author: string | null
  /** Message body with WhatsApp markers stripped. */
  text: string
  kind: MessageKind
  media?: MediaType
  /** Optional caption or file name that came with media. */
  caption?: string
  edited: boolean
  forwarded: boolean
}

export type Platform = 'ios' | 'android'
export type DateOrder = 'DMY' | 'MDY' | 'YMD'
export type ChatType = 'personal' | 'group'

export interface ParseResult {
  messages: Message[]
  /** Distinct senders, ordered by message count (desc). */
  participants: string[]
  platform: Platform
  dateOrder: DateOrder
  clock: '12h' | '24h'
  chatType: ChatType
  /** Name the exporter uses for themself, when the export reveals it ("You"). */
  selfName: string | null
  /** Group subject if a system line reveals it. */
  title: string | null
  warnings: string[]
  /** Lines that could not be attached to any message (should be ~0). */
  orphanLines: number
}
