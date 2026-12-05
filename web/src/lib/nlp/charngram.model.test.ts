import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CharNgramModel, type CharNgramMeta } from './charngram'

/**
 * Checks the browser runtime against PyTorch on an exported model. Runs only when
 * LID_MODEL_DIR points at a folder written by training/scripts/train_lid.py:
 *   LID_MODEL_DIR=public/models LID_MODEL_NAME=lid-v1 npx vitest run charngram.model
 */
const dir = process.env.LID_MODEL_DIR
const name = process.env.LID_MODEL_NAME ?? 'lid-v1'

describe.skipIf(!dir)('exported model matches PyTorch', () => {
  it('reproduces the reference probabilities (int8 quantisation tolerance)', () => {
    const meta = JSON.parse(readFileSync(join(dir!, `${name}.json`), 'utf8')) as CharNgramMeta
    const bin = readFileSync(join(dir!, meta.binary))
    const model = new CharNgramModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength))
    const parity = JSON.parse(readFileSync(join(dir!, `${name}.parity.json`), 'utf8')) as { tokens: string[]; probs: number[][] }[]
    for (const p of parity) {
      const scores = model.scoreSequence(p.tokens)
      scores.forEach((s, i) => {
        expect(s).not.toBeNull()
        const got = meta.classes.map((c) => s![c as 'en' | 'hi' | 'gu'])
        got.forEach((v, k) => expect(Math.abs(v - p.probs[i][k])).toBeLessThan(0.02))
      })
    }
  })
})
