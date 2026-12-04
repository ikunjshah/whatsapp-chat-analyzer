import { describe, expect, it } from 'vitest'
import { citedDays, splitInline } from './Markdown'

const cites = (text: string) => splitInline(text).filter((p) => p.cite).map((p) => citedDays(p.text))

describe('citation detection in model answers', () => {
  it.each([
    ['They planned it on Tuesday [2026-03-05].', [['2026-03-05']]],
    ['Riya said so [2026-03-05 14:20].', [['2026-03-05']]],
    ['Several times [2026-03-05, 2026-03-07].', [['2026-03-05', '2026-03-07']]],
    ['First [2026-03-05] then [2026-04-01]', [['2026-03-05'], ['2026-04-01']]],
    ['From (2026-03-05 to 2026-03-09) they argued.', [['2026-03-05', '2026-03-09']]],
    ['On 2026-03-05 they met.', [['2026-03-05']]],
    ['At 2026-03-05 09:15 someone wrote.', [['2026-03-05']]],
    ['Written out [18 February 2026].', [['2026-02-18']]],
    ['US style (Feb 3, 2026) too.', [['2026-02-03']]],
    ['Two days [12 March 2026 and 14 March 2026].', [['2026-03-12', '2026-03-14']]],
    ['With a time [5th Jan 2026, 9:15].', [['2026-01-05']]],
  ])('%s', (text, expected) => {
    expect(cites(text)).toEqual(expected)
  })

  it('leaves other brackets and formatting alone', () => {
    expect(cites('See [link: example.com] and (this) with **bold** text')).toEqual([])
    expect(cites('Back in 18 February 2026 nothing happened.')).toEqual([])
    expect(splitInline('**bold** and `code`').map((p) => p.text)).toEqual(['**bold**', ' and ', '`code`'])
  })
})
