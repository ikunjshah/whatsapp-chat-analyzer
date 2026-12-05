/**
 * Lexicon + emoji polarity baseline for mood scoring.
 * The fine-tuned emotion classifier (see /training) replaces this when loaded;
 * the baseline stays as the comparison point in the evaluation report.
 */

const words = (s: string) => s.trim().split(/\s+/)

const POSITIVE = new Set(
  words(`
  good great nice awesome amazing love loved lovely beautiful best happy glad congrats congratulations thanks thank welcome
  cool perfect wonderful fantastic excellent super sweet cute fun enjoy enjoyed enjoying yay yayy wow proud blessed lucky
  haha lol lmao hehe excited brilliant superb fab fabulous incredible delicious tasty well done
  mast majama maja jordar saras saru sachu badhiya mazza maza mazaa accha achha acha sahi khush khushi pyaar pyar shukriya dhanyavad
  nicee nicesss gajab zabardast kamaal kamal waah wah vah
`),
)

const NEGATIVE = new Set(
  words(`
  bad sad worst hate hated angry upset sorry tired sick ill pain hurt cry crying lonely bored boring annoying annoyed fail failed
  rejected problem issue worried worry stress stressed terrible horrible awful disappointed miss missing scared afraid fear
  ugh damn shit fuck fucked hell sucks lost wrong broke broken death died dead
  kharab bekar bakwas dukh dukhi gussa tension chinta takleef taklif bimar bura galat pareshan udaas udas thaki thakyo
`),
)

const NEGATORS = new Set(words('not no never nai nahi nahin nathi na mat dont didnt cant wont isnt'))

const EMOJI_POLARITY: Record<string, number> = {
  '😂': 0.6, '🤣': 0.7, '😆': 0.6, '😁': 0.7, '😀': 0.7, '😃': 0.7, '😄': 0.8, '😊': 0.8, '☺': 0.7, '🙂': 0.4,
  '😍': 0.9, '🥰': 0.9, '😘': 0.8, '❤': 0.9, '💙': 0.9, '💚': 0.8, '💛': 0.8, '💜': 0.8, '🧡': 0.8, '🤍': 0.7, '💕': 0.9,
  '💖': 0.9, '💗': 0.9, '😻': 0.8, '🥳': 0.9, '🎉': 0.8, '🎊': 0.8, '✨': 0.6, '🙌': 0.7, '👏': 0.7, '👍': 0.5, '💯': 0.6,
  '🔥': 0.5, '😎': 0.6, '🤩': 0.9, '🥹': 0.5, '🫶': 0.9, '🤗': 0.8, '🙏': 0.4, '😇': 0.7, '🌸': 0.5, '🫡': 0.3, '😋': 0.6,
  '😅': 0.2, '🙃': 0.0, '😐': -0.2, '😑': -0.3, '🫠': -0.1, '🤔': 0.0, '😶': -0.2, '🙄': -0.4, '😒': -0.6, '😏': 0.1,
  '😢': -0.7, '😭': -0.3, '😞': -0.7, '😔': -0.6, '☹': -0.7, '🙁': -0.6, '😟': -0.6, '😩': -0.6, '😫': -0.6, '🥲': -0.1,
  '😡': -0.9, '😠': -0.8, '🤬': -0.9, '💔': -0.8, '😤': -0.5, '😰': -0.6, '😨': -0.6, '😱': -0.3, '🤦': -0.4, '😵': -0.4,
  '😵\u200d💫': -0.3, '🥺': 0.1, '😬': -0.3, '🤢': -0.7, '🤮': -0.7, '👎': -0.6, '😪': -0.4, '😴': -0.1,
}

export function emojiPolarity(e: string): number | undefined {
  return EMOJI_POLARITY[e] ?? EMOJI_POLARITY[e.replace(/[\u{1F3FB}-\u{1F3FF}]|\u200d[♀♂]/gu, '')]
}

/** Returns a score in [-1, 1]; 0 when nothing in the message carries polarity. */
export function scoreMood(tokens: string[], emojis: string[]): number {
  let sum = 0
  let n = 0
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    let p = POSITIVE.has(t) ? 1 : NEGATIVE.has(t) ? -1 : 0
    if (p !== 0) {
      if (i > 0 && NEGATORS.has(tokens[i - 1])) p = -p
      if (i + 1 < tokens.length && NEGATORS.has(tokens[i + 1]) && /^(nai|nahi|nathi|na)$/.test(tokens[i + 1])) p = -p
      sum += p
      n++
    }
  }
  for (const e of emojis) {
    const p = emojiPolarity(e)
    if (p !== undefined) {
      sum += p
      n++
    }
  }
  if (n === 0) return 0
  return Math.max(-1, Math.min(1, sum / n))
}
