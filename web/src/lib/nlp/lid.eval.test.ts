import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CharNgramModel, type CharNgramMeta } from './charngram'
import { hybridModel, identify, lexiconModel, type LanguageModel } from './langid'

/**
 * Head-to-head evaluation of the lexicon baseline and the trained model on the
 * held-out test set, through the same identify() path the app uses.
 * Runs only when LID_TEST_SET points at training/data/processed/test.jsonl:
 *   LID_TEST_SET=../training/data/processed/test.jsonl LID_MODEL_DIR=public/models npx vitest run lid.eval
 */
const testSet = process.env.LID_TEST_SET
const modelDir = process.env.LID_MODEL_DIR ?? 'public/models'
const modelName = process.env.LID_MODEL_NAME ?? 'lid-v1'

const CODE: Record<string, string> = { en: 'en', 'hi-Latn': 'hi', 'gu-Latn': 'gu' }
const CLASSES = ['en', 'hi', 'gu']

interface Row {
  tokens: string[]
  labels: (string | null)[]
  source: string
}

function evaluate(rows: Row[], model: LanguageModel) {
  const bySource: Record<string, { gold: string[]; pred: string[] }> = {}
  for (const r of rows) {
    const out = identify(r.tokens, model)
    r.labels.forEach((gold, i) => {
      if (!gold) return
      const pred = CODE[out.tokens[i] ?? ''] ?? 'none'
      for (const key of ['all', r.source]) {
        bySource[key] ??= { gold: [], pred: [] }
        bySource[key].gold.push(gold)
        bySource[key].pred.push(pred)
      }
    })
  }
  const result: Record<string, { tokens: number; accuracy: number; macroF1: number; f1: Record<string, number> }> = {}
  for (const [src, { gold, pred }] of Object.entries(bySource)) {
    const f1: Record<string, number> = {}
    for (const c of CLASSES) {
      let tp = 0
      let fp = 0
      let fn = 0
      gold.forEach((g, i) => {
        if (pred[i] === c && g === c) tp++
        else if (pred[i] === c) fp++
        else if (g === c) fn++
      })
      f1[c] = tp === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn)
    }
    result[src] = {
      tokens: gold.length,
      accuracy: gold.filter((g, i) => g === pred[i]).length / gold.length,
      macroF1: CLASSES.reduce((s, c) => s + f1[c], 0) / CLASSES.length,
      f1,
    }
  }
  return result
}

describe.skipIf(!testSet)('language ID evaluation', () => {
  it('compares the lexicon baseline with the trained model', () => {
    const rows = readFileSync(testSet!, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Row)
    const meta = JSON.parse(readFileSync(join(modelDir, `${modelName}.json`), 'utf8')) as CharNgramMeta
    const bin = readFileSync(join(modelDir, meta.binary))
    const trained = new CharNgramModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength))

    const report: Record<string, ReturnType<typeof evaluate>> = { baseline: evaluate(rows, lexiconModel), trained: evaluate(rows, trained) }
    for (const w of [0.3, 0.5, 0.7]) report[`hybrid-${w}`] = evaluate(rows, hybridModel(trained, w))
    writeFileSync(join(modelDir, `${modelName}.eval.json`), JSON.stringify(report, null, 2))
    for (const src of Object.keys(report.trained)) {
      const b = report.baseline[src]
      const t = report.trained[src]
      console.log(
        `${src.padEnd(10)} tokens ${String(t.tokens).padStart(6)}  baseline acc ${b.accuracy.toFixed(3)} F1 ${b.macroF1.toFixed(3)}  ->  trained acc ${t.accuracy.toFixed(3)} F1 ${t.macroF1.toFixed(3)}`,
      )
    }
    expect(report.trained.all.tokens).toBeGreaterThan(0)
  })
})
