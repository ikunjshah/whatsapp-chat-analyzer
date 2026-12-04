/**
 * Minimal Gemini REST client for the browser (no SDK, nothing bundled but fetch).
 * The user's own API key is sent only to Google, in a header, never in the URL.
 */

const BASE = 'https://generativelanguage.googleapis.com/v1beta'

export interface GeminiModel {
  id: string
  displayName: string
  inputTokenLimit: number
  outputTokenLimit: number
}

export interface Turn {
  role: 'user' | 'model'
  text: string
}

export class GeminiError extends Error {
  readonly status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

// Fast, low-cost models first. The list comes from the user's key, so new
// releases show up in the picker without a code change.
const PREFERRED = [/^gemini-flash-lite-latest$/, /flash-lite$/, /^gemini-flash-latest$/, /flash$/, /hydrogen$/]

function friendly(status: number, body: string): string {
  const msg = (() => {
    try {
      return (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? ''
    } catch {
      return ''
    }
  })()
  if (status === 400 && /api key/i.test(msg)) return 'Google rejected this API key. Check it was copied completely.'
  if (status === 401 || status === 403) return 'This API key is not allowed to use the Gemini API. Make sure it was created in Google AI Studio.'
  if (status === 404) return 'That model is not available for this key. Pick another model.'
  if (status === 429) return 'Gemini rate limit reached. Wait a minute and try again, or pick a lighter model.'
  if (status >= 500) return 'Gemini is having trouble right now. Try again in a moment.'
  return msg || `Gemini returned an error (${status}).`
}

async function call(path: string, key: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new GeminiError('Could not reach Gemini. Check your internet connection.')
  }
  if (!res.ok) throw new GeminiError(friendly(res.status, await res.text()), res.status)
  return res
}

/** Models this key can use for text generation, best default first. */
export async function listModels(key: string): Promise<GeminiModel[]> {
  const out: GeminiModel[] = []
  let page = ''
  do {
    const res = await call(`/models?pageSize=200${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, key)
    const json = (await res.json()) as {
      models?: { name: string; displayName?: string; inputTokenLimit?: number; outputTokenLimit?: number; supportedGenerationMethods?: string[] }[]
      nextPageToken?: string
    }
    for (const m of json.models ?? []) {
      const id = m.name.replace(/^models\//, '')
      if (!m.supportedGenerationMethods?.includes('generateContent')) continue
      if (!/^gemini/.test(id) || /(tts|image|live|embedding|audio|translate|transcribe|banana|robotics|computer|customtools)/i.test(id)) continue
      out.push({ id, displayName: m.displayName ?? id, inputTokenLimit: m.inputTokenLimit ?? 32_000, outputTokenLimit: m.outputTokenLimit ?? 8_192 })
    }
    page = json.nextPageToken ?? ''
  } while (page)
  const rank = (id: string) => {
    const i = PREFERRED.findIndex((re) => re.test(id))
    return (i === -1 ? PREFERRED.length : i) + (/preview|exp/.test(id) ? 0.5 : 0)
  }
  return out.sort((a, b) => rank(a.id) - rank(b.id) || b.inputTokenLimit - a.inputTokenLimit)
}

export interface GenerateOptions {
  key: string
  model: string
  system: string
  turns: Turn[]
  maxOutputTokens?: number
  signal?: AbortSignal
}

/** Streams the answer text as it arrives (server-sent events). */
export async function* streamGenerate(o: GenerateOptions): AsyncGenerator<string, { finishReason: string; tokens: number }> {
  const res = await call(`/models/${encodeURIComponent(o.model)}:streamGenerateContent?alt=sse`, o.key, {
    method: 'POST',
    signal: o.signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: o.system }] },
      contents: o.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: { maxOutputTokens: o.maxOutputTokens ?? 4096 },
    }),
  })
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  let finishReason = ''
  let tokens = 0
  let produced = false

  type Chunk = {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
    usageMetadata?: { totalTokenCount?: number }
    promptFeedback?: { blockReason?: string }
  }
  const parse = (event: string): string[] => {
    const out: string[] = []
    for (const line of event.split('\n')) {
      if (!line.startsWith('data:')) continue
      const chunk = JSON.parse(line.slice(5)) as Chunk
      if (chunk.promptFeedback?.blockReason) throw new GeminiError('Gemini declined to answer this request for safety reasons.')
      const cand = chunk.candidates?.[0]
      for (const p of cand?.content?.parts ?? []) if (p.text && !p.thought) out.push(p.text)
      if (cand?.finishReason) finishReason = cand.finishReason
      if (chunk.usageMetadata?.totalTokenCount) tokens = chunk.usageMetadata.totalTokenCount
    }
    return out
  }

  for (;;) {
    const { done, value } = await reader.read()
    // Server-sent events may separate lines with CRLF; normalise before splitting on blank lines.
    buf = (buf + (done ? decoder.decode() : decoder.decode(value, { stream: true }))).replace(/\r\n?/g, '\n')
    let idx: number
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const event = buf.slice(0, idx)
      buf = buf.slice(idx + 2)
      for (const text of parse(event)) {
        produced = true
        yield text
      }
    }
    if (done) {
      // A final event without a trailing blank line.
      for (const text of parse(buf)) {
        produced = true
        yield text
      }
      break
    }
  }
  if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(finishReason)) {
    throw new GeminiError('Gemini stopped this answer for safety or privacy reasons. Try rephrasing the question.')
  }
  if (!produced) {
    throw new GeminiError(
      finishReason === 'MAX_TOKENS'
        ? 'The model spent its whole output budget thinking and returned no text. Try again, or pick a lighter model.'
        : `Gemini returned an empty answer${finishReason ? ` (${finishReason})` : ''}. Try again or pick another model.`,
    )
  }
  return { finishReason, tokens }
}

/** Collects a whole streamed answer. */
export async function generate(o: GenerateOptions): Promise<string> {
  let text = ''
  for await (const part of streamGenerate(o)) text += part
  return text
}
