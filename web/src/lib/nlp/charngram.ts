import { hybridModel, setLanguageModel, type LanguageModel, type TokenScores } from './langid'

/** Weight of the curated word lists when blended with the trained model. */
export const LEXICON_BLEND = 0.5
import { scriptOf } from './tokenize'

/**
 * Browser inference for the trained character n-gram language identifier
 * (training/vaato_lid). Feature extraction mirrors training/vaato_lid/text.py
 * exactly; the parity test in charngram.test.ts guards that.
 */

const utf8 = new TextEncoder()

export function fnv1a(s: string): number {
  let h = 0x811c9dc5
  for (const b of utf8.encode(s)) {
    h ^= b
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

export function features(tokens: string[], i: number, nMin = 1, nMax = 4): string[] {
  const w = tokens[i]
  // Iterate by code point so n-grams match Python's string slicing.
  const padded = [...`<${w}>`]
  const out = [`W:${w}`]
  for (let n = nMin; n <= nMax; n++) {
    for (let j = 0; j + n <= padded.length; j++) out.push(`C${n}:${padded.slice(j, j + n).join('')}`)
  }
  out.push(i > 0 ? `P:${tokens[i - 1]}` : 'P:<s>')
  out.push(i + 1 < tokens.length ? `N:${tokens[i + 1]}` : 'N:</s>')
  return out
}

export interface CharNgramMeta {
  name: string
  classes: string[]
  binary: string
  buckets: number
  dim: number
  hidden: number
  ngram: [number, number]
  metrics?: Record<string, Record<string, { accuracy: number; macro_f1: number; tokens: number }>>
}

export class CharNgramModel implements LanguageModel {
  readonly name: string
  private scale: Float32Array
  private emb: Int8Array
  private w1: Float32Array
  private b1: Float32Array
  private w2: Float32Array
  private b2: Float32Array
  private classIndex: Record<keyof TokenScores, number>

  readonly meta: CharNgramMeta

  constructor(meta: CharNgramMeta, buf: ArrayBuffer) {
    this.meta = meta
    const dv = new DataView(buf)
    const magic = String.fromCharCode(...new Uint8Array(buf, 0, 4))
    if (magic !== 'VLID') throw new Error('Not a Vaato language model file')
    const [, buckets, dim, hidden, classes] = [1, 2, 3, 4, 5].map((k) => dv.getUint32(k * 4, true))
    if (buckets !== meta.buckets || dim !== meta.dim || hidden !== meta.hidden) throw new Error('Model header does not match its metadata')
    let off = 24
    const f32 = (n: number) => {
      const a = new Float32Array(buf.slice(off, off + n * 4))
      off += n * 4
      return a
    }
    this.scale = f32(buckets)
    this.emb = new Int8Array(buf, off, buckets * dim)
    off += buckets * dim
    this.w1 = f32(dim * hidden)
    this.b1 = f32(hidden)
    this.w2 = f32(hidden * classes)
    this.b2 = f32(classes)
    this.name = `${meta.name} (trained char n-gram)`
    this.classIndex = { en: meta.classes.indexOf('en'), hi: meta.classes.indexOf('hi'), gu: meta.classes.indexOf('gu') }
  }

  private forward(ids: number[]): Float32Array {
    const { dim, hidden } = this.meta
    const classes = this.meta.classes.length
    const x = new Float32Array(dim)
    for (const id of ids) {
      const s = this.scale[id]
      const base = id * dim
      for (let d = 0; d < dim; d++) x[d] += this.emb[base + d] * s
    }
    for (let d = 0; d < dim; d++) x[d] /= ids.length
    const h = new Float32Array(hidden)
    for (let k = 0; k < hidden; k++) {
      let v = this.b1[k]
      for (let d = 0; d < dim; d++) v += x[d] * this.w1[d * hidden + k]
      h[k] = v > 0 ? v : 0
    }
    const logits = new Float32Array(classes)
    let max = -Infinity
    for (let c = 0; c < classes; c++) {
      let v = this.b2[c]
      for (let k = 0; k < hidden; k++) v += h[k] * this.w2[k * classes + c]
      logits[c] = v
      if (v > max) max = v
    }
    let sum = 0
    for (let c = 0; c < classes; c++) sum += logits[c] = Math.exp(logits[c] - max)
    for (let c = 0; c < classes; c++) logits[c] /= sum
    return logits
  }

  private toScores(p: Float32Array): TokenScores {
    return { en: p[this.classIndex.en], hi: p[this.classIndex.hi], gu: p[this.classIndex.gu] }
  }

  scoreLatin(token: string): TokenScores | null {
    return this.scoreSequence([token])[0]
  }

  scoreSequence(tokens: string[]): (TokenScores | null)[] {
    const [nMin, nMax] = this.meta.ngram
    return tokens.map((t, i) => {
      if (scriptOf(t) !== 'latin' || /^\d+$/.test(t)) return null
      const ids = features(tokens, i, nMin, nMax).map((f) => fnv1a(f) % this.meta.buckets)
      return this.toScores(this.forward(ids))
    })
  }
}

let loading: Promise<CharNgramModel | null> | null = null

/** Loads the trained model if it has been deployed; otherwise the lexicon baseline stays active. */
export function loadTrainedLanguageModel(base = '/models/', name = 'lid-v1'): Promise<CharNgramModel | null> {
  loading ??= (async () => {
    try {
      const metaRes = await fetch(`${base}${name}.json`)
      if (!metaRes.ok) return null
      const meta = (await metaRes.json()) as CharNgramMeta
      const binRes = await fetch(`${base}${meta.binary}`)
      if (!binRes.ok) return null
      const model = new CharNgramModel(meta, await binRes.arrayBuffer())
      // 0.5 was chosen on the dev split (training/README.md, "Results").
      setLanguageModel(hybridModel(model, LEXICON_BLEND))
      return model
    } catch {
      return null
    }
  })()
  return loading
}
