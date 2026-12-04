/**
 * Synthetic sample chats for the public demo. Every name and message here is
 * invented; real chats never ship with the app.
 * Output uses the iOS export format so the demo exercises the real parser.
 */

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GUJLISH = [
  'Kale su plan che?', 'Hu ghare pohchi gai', 'Aaje bov kaam hatu yaar', 'Saru saru, maja aavi', 'Tu kyare aavse?',
  'Mummy kahe che jamvanu taiyar che', 'Ha chal, sanje malie', 'Kem cho? Badhu barabar?', 'Ekdum mast jagya che aa',
  'Mane khabar j nathi', 'Thodi var ma call karu', 'Pachi vaat kariye', 'Have suvanu che, kale vaat', 'Aa joyu ke nai?',
  'Navratri ma kya javanu che?', 'Garba nu pass lai lidhu', 'Chal ne kyak fari aaviye', 'Jordar photo che!',
  'Haju office ma j chu', 'Traffic ma fasai gayo', 'Kevu rahyu interview?', 'Tu chinta na kar, thai jase',
  'Dhokla banavya che aaje', 'Biju kai navu?', 'Bas aaram',
]
const HINGLISH = [
  'Yaar kal ka plan pakka hai na?', 'Main abhi nikal raha hoon', 'Kya scene hai aaj?', 'Bhai ye dekh 😂',
  'Mujhe nahi pata yaar', 'Thoda late ho jayega', 'Chal theek hai, milte hain', 'Kitna mast tha yaar',
  'Abhi free hai kya?', 'Kuch nahi bas timepass', 'Arey wah, congrats!', 'Sab log aa rahe hain?',
]
const ENGLISH = [
  'Good morning!', 'Did you reach home?', 'Sounds good', 'Haha that was hilarious', 'Can you send the photos?',
  'Happy birthday!! 🎉', 'Let me check and tell you', 'On my way', 'That movie was amazing', 'Call me when free',
  'All the best for tomorrow', 'Miss you guys', 'Sending the location', 'Is everyone coming on Saturday?',
  'I got the job!!', 'Congratulations 🥳', 'Feeling sick today 😞', 'Take care, rest well', 'Long day',
  'Weekend plans?', 'Booked the tickets', 'See you soon', 'Thank you so much ❤️', 'What time works?',
]
const MIXED = [
  'Kale movie jovanu che, are you free after 7?', 'Yaar meeting lambi chali, will call you later',
  'Done! Pachi tickets mokli dau chu', 'Weekend ma trip plan kariye? Need a break', 'Sorry late reply, kaam ma hato',
  'Happy wala news che, I got selected!', 'Tension na le, it will work out', 'Chal ne Saturday ma brunch kariye',
  'Office thi nikli, reaching in 20', 'Aa song sambhal, on repeat since morning',
]
const NATIVE = ['ઘરે પહોંચી ગયા, call you later', 'आज बहुत मज़ा आया', 'જય શ્રી કૃષ્ણ 🙏', 'बधाई हो! 🎉']
const SHORT = ['Ok', 'Haa', 'Hmm', 'Yess', 'Done', '😂😂', '❤️', 'Okk', 'Sure', 'Lol', '🥹', 'Nice!', 'Achha', 'Same']
const MEDIA = ['<image omitted>', '<image omitted>', '<video omitted>', '<sticker omitted>', '<voice message omitted>', '<GIF omitted>']

function fmtTs(d: Date) {
  const h = d.getHours()
  const hh = h % 12 === 0 ? 12 : h % 12
  const p = (n: number) => String(n).padStart(2, '0')
  return `[${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}, ${hh}:${p(d.getMinutes())}:${p(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}]`
}

interface Persona {
  name: string
  weight: number
  mix: { gu: number; hi: number; en: number; mixed: number; native: number; short: number; media: number }
  night: number
}

function generate(personas: Persona[], seed: number, days: number, activity: number, group: string | null): string {
  const r = rng(seed)
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - days)
  const lines: string[] = ['Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.']
  if (group) {
    const t = new Date(start.getTime() + 9 * 3600e3)
    lines.push(`${fmtTs(t)} ${group}: \u200e${personas[1].name} created group “${group}”`)
    for (const p of personas.slice(2)) lines.push(`${fmtTs(t)} ${group}: \u200e${personas[1].name} added ${p.name}`)
  }
  const totalW = personas.reduce((s, p) => s + p.weight, 0)
  const pickPerson = (exclude?: string) => {
    let x = r() * totalW
    for (const p of personas) {
      x -= p.weight
      if (x <= 0 && p.name !== exclude) return p
    }
    return personas.find((p) => p.name !== exclude)!
  }
  const message = (p: Persona) => {
    const m = p.mix
    const x = r() * (m.gu + m.hi + m.en + m.mixed + m.native + m.short + m.media)
    let acc = m.gu
    if (x < acc) return pick(GUJLISH)
    if (x < (acc += m.hi)) return pick(HINGLISH)
    if (x < (acc += m.en)) return pick(ENGLISH)
    if (x < (acc += m.mixed)) return pick(MIXED)
    if (x < (acc += m.native)) return pick(NATIVE)
    if (x < (acc += m.short)) return pick(SHORT)
    return pick(MEDIA)
  }

  for (let d = 0; d < days; d++) {
    // Seasonal swell plus quiet weeks, so timelines have shape.
    const season = 0.55 + 0.45 * Math.sin((d / days) * Math.PI * 3)
    if (r() > activity * season) continue
    const sessions = 1 + Math.floor(r() * 3)
    // Sessions are spread through the day in order so the export stays chronological.
    const hours = Array.from({ length: sessions }, () => r())
      .sort((x, y) => x - y)
    for (let s = 0; s < sessions; s++) {
      const starter = pickPerson()
      const nightOwl = s === 0 && r() < starter.night
      const hour = nightOwl ? Math.floor(r() * 3) : 8 + Math.floor(hours[s] * 14)
      let t = new Date(start.getTime() + d * 86400e3 + hour * 3600e3 + Math.floor(r() * 3600e3))
      let speaker = starter
      const len = 3 + Math.floor(r() * (group ? 30 : 16))
      for (let i = 0; i < len; i++) {
        lines.push(`${fmtTs(t)} ${speaker.name}: ${message(speaker)}`)
        if (r() < 0.25) {
          t = new Date(t.getTime() + 5000 + r() * 40000)
          lines.push(`${fmtTs(t)} ${speaker.name}: ${message(speaker)}`)
        }
        t = new Date(t.getTime() + 15000 + Math.pow(r(), 3) * 1800e3)
        speaker = r() < 0.15 ? speaker : pickPerson(speaker.name)
      }
      if (!group && r() < 0.08) lines.push(`${fmtTs(t)} - [Call]`)
    }
  }
  return lines.join('\n')
}

export function samplePersonal(): string {
  return generate(
    [
      { name: 'You', weight: 1, mix: { gu: 3, hi: 1, en: 4, mixed: 3, native: 0.3, short: 3, media: 1 }, night: 0.15 },
      { name: 'Riya', weight: 1.2, mix: { gu: 5, hi: 0.5, en: 2, mixed: 3, native: 0.5, short: 2, media: 2 }, night: 0.05 },
    ],
    7,
    300,
    0.45,
    null,
  )
}

export function sampleGroup(): string {
  return generate(
    [
      { name: 'You', weight: 1, mix: { gu: 3, hi: 1, en: 3, mixed: 2, native: 0.2, short: 3, media: 1 }, night: 0.1 },
      { name: 'Aarav', weight: 1.6, mix: { gu: 5, hi: 1, en: 1, mixed: 2, native: 0.2, short: 2, media: 3 }, night: 0.2 },
      { name: 'Mira', weight: 1.3, mix: { gu: 2, hi: 3, en: 3, mixed: 2, native: 0.3, short: 3, media: 1 }, night: 0.05 },
      { name: 'Dev', weight: 0.7, mix: { gu: 1, hi: 4, en: 2, mixed: 1, native: 0.5, short: 4, media: 1 }, night: 0.3 },
      { name: 'Tanvi', weight: 1, mix: { gu: 4, hi: 0.5, en: 4, mixed: 3, native: 0.2, short: 2, media: 2 }, night: 0.02 },
    ],
    42,
    330,
    0.5,
    'Weekend Gang',
  )
}
