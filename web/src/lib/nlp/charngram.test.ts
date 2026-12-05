import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/lid-parity.json'
import { features, fnv1a } from './charngram'
import { tokenize } from './tokenize'

// The fixture is written by training/scripts/export_fixtures.py from the Python
// implementation. If either side changes how text is tokenised or hashed, this fails.
describe('Python/TypeScript parity for the language model features', () => {
  for (const c of fixture.cases) {
    it(`matches for "${c.text}"`, () => {
      const toks = tokenize(c.text)
      expect(toks).toEqual(c.tokens)
      toks.forEach((_, i) => {
        expect(features(toks, i)).toEqual(c.features[i])
        expect(features(toks, i).map((f) => fnv1a(f) % fixture.buckets)).toEqual(c.ids[i])
      })
    })
  }
})
