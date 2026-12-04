import { describe, expect, it } from 'vitest'
import { identify } from './langid'
import { extractEmojis, tokenize } from './tokenize'

const tag = (s: string) => identify(tokenize(s))

describe('identify (lexicon baseline)', () => {
  it('tags a romanized Gujarati sentence as Gujlish', () => {
    const r = tag('Navratri ma kya javanu che?')
    expect(r.dominant).toBe('gu-Latn')
    // "kya" is shared with Hindi; context should pull it to Gujarati.
    expect(r.tokens[2]).toBe('gu-Latn')
  })

  it('tags a romanized Hindi sentence as Hinglish', () => {
    const r = tag('Main abhi nikal raha hoon')
    expect(r.dominant).toBe('hi-Latn')
    expect(r.tokens[0]).toBe('hi-Latn')
  })

  it('tags English and measures code-mixing', () => {
    expect(tag('Is everyone coming on Saturday?').dominant).toBe('en')
    const mixed = tag('Kale movie jovanu che, are you free after 7?')
    expect(mixed.cmi).toBeGreaterThan(20)
    expect(mixed.tokens).toContain('gu-Latn')
    expect(mixed.tokens).toContain('en')
  })

  it('tags native scripts by Unicode block', () => {
    expect(tag('ઘરે પહોંચી ગયા').dominant).toBe('gu')
    expect(tag('आज बहुत मज़ा आया').dominant).toBe('hi')
  })
})

describe('tokenize', () => {
  it('collapses elongations, keeps apostrophes and drops URLs', () => {
    expect(tokenize('Heyyyy I’ll see youuu at https://x.com/a')).toEqual(['hey', "i'll", 'see', 'you', 'at'])
  })

  it('counts multi-codepoint emojis once', () => {
    // Variation selectors (U+FE0F) are dropped so "❤" and "❤️" count as the same emoji.
    expect(extractEmojis('ok 🤦\u200d♂️👍🏽🇮🇳❤️❤')).toEqual(['🤦\u200d♂', '👍🏽', '🇮🇳', '❤', '❤'])
  })
})
