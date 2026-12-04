import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeminiError, listModels, streamGenerate } from './gemini'
import { redactLines, redactText } from './redact'
import { ChunkIndex } from './retrieve'
import { chunkLines, formatLines, type ChatLine } from './transcript'

describe('redaction', () => {
  it('removes emails, phone numbers, link paths, keys and password-like strings', () => {
    const counts: Record<string, number> = {}
    const out = redactText(
      'mail me at riya.p@example.com or call +91 98765 43210, key AIzaFAKE0123456789abcdefghijKLMN, pass Tr1cky#Pass and see https://docs.example.org/d/abc123?token=xyz',
      counts,
    )
    expect(out).toBe('mail me at [email] or call [number], key [secret], pass [secret] and see [link: docs.example.org]')
    expect(counts).toEqual({ email: 1, number: 1, secret: 2, link: 1 })
  })

  it('keeps ordinary text, short numbers and names', () => {
    expect(redactText('Riya: kale 7 vage malie? 2 tickets for Rs 1500')).toBe('Riya: kale 7 vage malie? 2 tickets for Rs 1500')
  })

  it('replaces whole contact cards', () => {
    const { lines } = redactLines([{ ts: 0, author: 'A', text: 'Contact: BEGIN:VCARD\nTEL:+1 555 0100\nEND:VCARD' }])
    expect(lines[0].text).toBe('<contact card>')
  })
})

describe('chunking and retrieval', () => {
  const H = 3_600_000
  const lines: ChatLine[] = [
    { ts: 0, author: 'Riya', text: 'Goa trip plan final karie?' },
    { ts: 0.1 * H, author: 'You', text: 'haa, flight book kari daie' },
    { ts: 10 * H, author: 'Riya', text: 'exam kevi gai?' },
    { ts: 10.2 * H, author: 'You', text: 'saras, result next week' },
    { ts: 30 * H, author: 'Riya', text: 'birthday party saturday ma che' },
  ]

  it('starts a new chunk after a long silence', () => {
    const chunks = chunkLines(lines)
    expect(chunks.map((c) => c.lines.length)).toEqual([2, 2, 1])
    expect(chunks[0].text).toContain('] Riya: Goa trip plan final karie?')
  })

  it('finds the conversation that answers a question, given keywords in the chat’s language', () => {
    const index = new ChunkIndex(chunkLines(lines))
    const hits = index.search('when did we plan the trip? trip plan goa flight')
    expect(hits[0].chunk.lines[0].text).toContain('Goa')
    const picked = index.select('exam result kevi', 10_000)
    expect(picked[0].lines[0].text).toBe('exam kevi gai?')
  })

  it('formats one message per line with newlines flattened', () => {
    expect(formatLines([{ ts: new Date(2026, 0, 2, 9, 5).getTime(), author: 'A', text: 'one\ntwo' }])).toBe('[2026-01-02 09:05] A: one / two')
  })
})

describe('Gemini client', () => {
  afterEach(() => vi.unstubAllGlobals())

  const sse = (events: object[]) =>
    new Response(
      new ReadableStream({
        start(c) {
          // Split mid-event to exercise buffering across network chunks.
          const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('')
          c.enqueue(new TextEncoder().encode(body.slice(0, 30)))
          c.enqueue(new TextEncoder().encode(body.slice(30)))
          c.close()
        },
      }),
      { status: 200 },
    )

  it('streams text, skips thought parts, and sends the key in a header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sse([
        { candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }] } }] },
        { candidates: [{ content: { parts: [{ text: 'Hello ' }] } }] },
        { candidates: [{ content: { parts: [{ text: 'there' }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 42 } },
      ]),
    )
    vi.stubGlobal('fetch', fetchMock)
    let text = ''
    for await (const t of streamGenerate({ key: 'k-123', model: 'gemini-x', system: 's', turns: [{ role: 'user', text: 'hi' }] })) text += t
    expect(text).toBe('Hello there')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-x:streamGenerateContent?alt=sse')
    expect(url).not.toContain('k-123')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('k-123')
    expect(JSON.parse(init.body).systemInstruction.parts[0].text).toBe('s')
  })

  it('handles CRLF-separated events and a final event without a blank line', async () => {
    const body = 'data: {"candidates":[{"content":{"parts":[{"text":"Hi "}]}}]}\r\n\r\ndata: {"candidates":[{"content":{"parts":[{"text":"you"}]},"finishReason":"STOP"}]}'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })))
    let text = ''
    for await (const t of streamGenerate({ key: 'k', model: 'm', system: 's', turns: [] })) text += t
    expect(text).toBe('Hi you')
  })

  it('reports an empty answer instead of finishing silently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse([{ candidates: [{ content: { parts: [{ text: 'hmm', thought: true }] }, finishReason: 'MAX_TOKENS' }] }])))
    await expect(streamGenerate({ key: 'k', model: 'm', system: 's', turns: [] }).next()).rejects.toThrow(/output budget/)
  })

  it('turns safety stops and HTTP errors into readable errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse([{ candidates: [{ finishReason: 'SAFETY' }] }])))
    const gen = streamGenerate({ key: 'k', model: 'm', system: 's', turns: [] })
    await expect(gen.next()).rejects.toThrow(/safety/)

    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('{"error":{"message":"API key not valid"}}', { status: 400 })))
    await expect(listModels('bad')).rejects.toThrow(GeminiError)
    await expect(listModels('bad')).rejects.toThrow(/rejected this API key/)
  })

  it('lists text models, preferring fast ones and hiding non-text models', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            models: [
              { name: 'models/gemini-4-carbon', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 1_000_000 },
              { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 1_000_000 },
              { name: 'models/gemini-3.1-flash-tts-preview', supportedGenerationMethods: ['generateContent'] },
              { name: 'models/text-embedding-005', supportedGenerationMethods: ['embedContent'] },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    const ms = await listModels('k')
    expect(ms.map((m) => m.id)).toEqual(['gemini-3.5-flash-lite', 'gemini-4-carbon'])
  })
})
