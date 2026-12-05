import { tokenize } from '../nlp/tokenize'
import type { Chunk } from './transcript'

/**
 * BM25 search over conversation chunks, used when a chat is too long to send
 * whole. Queries are expanded by the model into English, Gujlish and Hinglish
 * spellings first, because people ask in one language and chat in another.
 */
export class ChunkIndex {
  private tf: Map<string, number>[]
  private df = new Map<string, number>()
  private lens: number[]
  private avg: number
  readonly chunks: Chunk[]

  constructor(chunks: Chunk[]) {
    this.chunks = chunks
    this.tf = chunks.map((c) => {
      const m = new Map<string, number>()
      for (const t of tokenize(c.lines.map((l) => `${l.author} ${l.text}`).join(' '))) m.set(t, (m.get(t) ?? 0) + 1)
      for (const t of m.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1)
      return m
    })
    this.lens = this.tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0))
    this.avg = this.lens.reduce((a, b) => a + b, 0) / Math.max(1, this.lens.length)
  }

  search(query: string, k1 = 1.4, b = 0.75): { chunk: Chunk; score: number }[] {
    const terms = [...new Set(tokenize(query))]
    const N = this.chunks.length
    return this.chunks
      .map((chunk, i) => {
        let score = 0
        for (const t of terms) {
          const f = this.tf[i].get(t)
          if (!f) continue
          const n = this.df.get(t) ?? 0
          const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5))
          score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * this.lens[i]) / this.avg)))
        }
        return { chunk, score }
      })
      .filter((r) => r.score > 0)
      .sort((x, y) => y.score - x.score)
  }

  /** Best chunks within a token budget, returned in chronological order. */
  select(query: string, budgetTokens: number): Chunk[] {
    const picked: Chunk[] = []
    let used = 0
    for (const { chunk } of this.search(query)) {
      if (used + chunk.tokens > budgetTokens) continue
      picked.push(chunk)
      used += chunk.tokens
    }
    return picked.sort((a, b) => a.start - b.start)
  }
}
