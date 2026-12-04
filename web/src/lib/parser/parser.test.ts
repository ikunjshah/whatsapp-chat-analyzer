import { describe, expect, it } from 'vitest'
import { classifyBody, parseChat } from './parser'

const LRM = '\u200e'
const NNBSP = '\u202f'

describe('parseChat – formats', () => {
  it('parses iOS 12h exports with seconds (M/D/Y)', () => {
    const chat = [
      'Messages and calls are end-to-end encrypted. No one outside of this chat can read them.',
      '[12/4/25, 11:59:02 AM] You: Had a good day!',
      '[12/4/25, 12:11:21 PM] Asha: Same here 🥹',
      '[12/13/25, 1:05:00 AM] Asha: late night',
    ].join('\n')
    const r = parseChat(chat)
    expect(r.messages).toHaveLength(3)
    expect(r.platform).toBe('ios')
    expect(r.dateOrder).toBe('MDY')
    expect(r.clock).toBe('12h')
    expect(r.selfName).toBe('You')
    expect(r.chatType).toBe('personal')
    expect(r.warnings).toEqual([])
    const d = new Date(r.messages[1].ts)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2025, 11, 4, 12, 11])
    expect(new Date(r.messages[2].ts).getHours()).toBe(1)
  })

  it('parses Android 24h exports (D/M/Y)', () => {
    const chat = ['25/01/2024, 21:04 - Ravi: hello', '26/01/2024, 07:30 - Meera: good morning'].join('\n')
    const r = parseChat(chat)
    expect(r.platform).toBe('android')
    expect(r.dateOrder).toBe('DMY')
    expect(r.clock).toBe('24h')
    const d = new Date(r.messages[0].ts)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2024, 0, 25, 21])
  })

  it('parses Android 12h with lowercase am/pm and narrow no-break spaces', () => {
    const chat = `03/02/23, 9:15${NNBSP}pm - Ravi: hey\n03/02/23, 12:01${NNBSP}am - Meera: hi`
    const r = parseChat(chat)
    expect(r.messages).toHaveLength(2)
    expect(new Date(r.messages[0].ts).getHours()).toBe(21)
    expect(new Date(r.messages[1].ts).getHours()).toBe(0)
  })

  it('parses German-style dotted dates and Y-M-D dates', () => {
    const de = parseChat('24.12.23, 18:30 - Anna: Frohe Weihnachten\n25.12.23, 10:00 - Ben: Danke')
    expect(de.dateOrder).toBe('DMY')
    expect(new Date(de.messages[0].ts).getMonth()).toBe(11)
    const ymd = parseChat('[2024-03-05, 14:22:10] Ana: hola\n[2024-03-06, 09:00:00] Luis: buenas')
    expect(ymd.dateOrder).toBe('YMD')
    expect(new Date(ymd.messages[0].ts).getDate()).toBe(5)
  })

  it('handles Spanish "p. m." markers', () => {
    const r = parseChat('5/3/24, 2:30 p. m. - Ana: hola\n5/3/24, 2:31 p. m. - Luis: qué tal')
    expect(r.messages).toHaveLength(2)
    expect(new Date(r.messages[0].ts).getHours()).toBe(14)
  })

  it('infers ambiguous day/month order from chronology', () => {
    // Every value <= 12; only M/D/Y keeps the timeline monotonic.
    const chat = ['1/2/24, 10:00 - A: x', '1/9/24, 10:00 - B: y', '2/1/24, 10:00 - A: z', '2/5/24, 10:00 - B: w'].join('\n')
    expect(parseChat(chat).dateOrder).toBe('MDY')
  })

  it('joins multi-line messages', () => {
    const chat = '[1/1/24, 10:00:00 AM] A: line one\nline two\n\nline four\n[1/1/24, 10:01:00 AM] B: ok'
    const r = parseChat(chat)
    expect(r.messages).toHaveLength(2)
    expect(r.messages[0].text).toBe('line one\nline two\n\nline four')
  })

  it('keeps colons inside message bodies', () => {
    const r = parseChat('[1/1/24, 10:00:00 AM] A: time is 10:30: be there\n[1/1/24, 10:00:01 AM] B: ok')
    expect(r.messages[0].author).toBe('A')
    expect(r.messages[0].text).toBe('time is 10:30: be there')
  })

  it('returns a helpful warning for non-WhatsApp text', () => {
    const r = parseChat('hello world\nthis is not a chat')
    expect(r.messages).toHaveLength(0)
    expect(r.warnings[0]).toMatch(/No WhatsApp messages/)
  })
})

describe('parseChat – groups and system lines', () => {
  it('detects iOS group system messages and the group title', () => {
    const chat = [
      `[1/1/24, 10:00:00 AM] Trip Squad: ${LRM}Messages and calls are end-to-end encrypted.`,
      `[1/1/24, 10:00:00 AM] Trip Squad: ${LRM}Ravi created group “Trip Squad”`,
      `[1/1/24, 10:00:05 AM] Trip Squad: ${LRM}Ravi added Meera`,
      '[1/1/24, 10:01:00 AM] Ravi: welcome!',
      '[1/1/24, 10:02:00 AM] Meera: thanks',
    ].join('\n')
    const r = parseChat(chat)
    expect(r.chatType).toBe('group')
    expect(r.title).toBe('Trip Squad')
    expect(r.participants.sort()).toEqual(['Meera', 'Ravi'])
    expect(r.messages.filter((m) => m.kind === 'system')).toHaveLength(3)
  })

  it('uses the invisible iOS marker even when the group name posts many notices', () => {
    const lines = [`[1/1/24, 10:00:00 AM] Squad: ${LRM}Ravi created group “Squad”`]
    for (const n of ['A', 'B', 'C', 'D', 'E']) lines.push(`[1/1/24, 10:00:01 AM] Squad: ${LRM}Ravi added ${n}`)
    lines.push('[1/1/24, 10:01:00 AM] Ravi: hi all', '[1/1/24, 10:02:00 AM] A: hey')
    const r = parseChat(lines.join('\n'))
    expect(r.participants.sort()).toEqual(['A', 'Ravi'])
    expect(r.title).toBe('Squad')
  })

  it('treats Android header-only lines as system notices', () => {
    const chat = ['01/01/24, 10:00 - Ravi created group "Squad"', '01/01/24, 10:00 - Ravi added Meera', '01/01/24, 10:01 - Meera: hi'].join('\n')
    const r = parseChat(chat)
    expect(r.chatType).toBe('group')
    expect(r.participants).toEqual(['Meera'])
  })

  it('does not mistake a normal message with "added" for a system line', () => {
    const lines = ['[1/1/24, 10:00:00 AM] A: I added you to the doc']
    for (let i = 0; i < 5; i++) lines.push(`[1/1/24, 10:0${i}:00 AM] A: msg ${i}`, `[1/1/24, 10:0${i}:30 AM] B: re ${i}`)
    const r = parseChat(lines.join('\n'))
    expect(r.messages[0].kind).toBe('text')
    expect(r.chatType).toBe('personal')
  })

  it('reads call lines without an author', () => {
    const r = parseChat('[6/27/26, 9:21:43 AM] - [Call]\n[6/27/26, 9:22:00 AM] A: hi')
    expect(r.messages[0].kind).toBe('call')
    expect(r.messages[0].author).toBeNull()
  })
})

describe('classifyBody', () => {
  it.each([
    ['<image omitted>', 'media', 'image'],
    [`${LRM}image omitted`, 'media', 'image'],
    ['<video omitted>', 'media', 'video'],
    ['<sticker omitted>', 'media', 'sticker'],
    ['<voice message omitted>', 'media', 'voice'],
    ['audio omitted', 'media', 'audio'],
    ['GIF omitted', 'media', 'gif'],
    ['<Media omitted>', 'media', 'media'],
    ['<Medien ausgeschlossen>', 'media', 'media'],
    ['IMG-20230101-WA0001.jpg (file attached)', 'media', 'image'],
    ['PTT-20230101-WA0002.opus (file attached)', 'media', 'voice'],
    ['<attached: 00000012-PHOTO-2023-01-01-12-00-00.jpg>', 'media', 'image'],
    ['<album message>', 'media', 'album'],
    ['null', 'media', 'viewonce'],
  ])('%s -> %s/%s', (body, kind, media) => {
    const c = classifyBody(body)
    expect(c.kind).toBe(kind)
    expect(c.media).toBe(media)
  })

  it('keeps captions and file names', () => {
    expect(classifyBody('<image omitted> Guest appearance').caption).toBe('Guest appearance')
    expect(classifyBody('<document omitted> Resume (9).pdf')).toMatchObject({ media: 'document', caption: 'Resume (9).pdf' })
    expect(classifyBody(`Report.pdf • 3 pages ${LRM}document omitted`)).toMatchObject({ media: 'document', caption: 'Report.pdf • 3 pages' })
  })

  it('flags deleted, edited, forwarded, calls, contacts, locations and polls', () => {
    expect(classifyBody('This message was deleted').kind).toBe('deleted')
    expect(classifyBody('You deleted this message').kind).toBe('deleted')
    expect(classifyBody(`see you soon ${LRM}<This message was edited>`)).toMatchObject({ kind: 'text', text: 'see you soon', edited: true })
    expect(classifyBody('[Forwarded] <video omitted>')).toMatchObject({ kind: 'media', forwarded: true })
    expect(classifyBody('[Forwarded many times] <image omitted>')).toMatchObject({ media: 'image', forwarded: true })
    expect(classifyBody('Missed voice call').kind).toBe('call')
    expect(classifyBody('Contact: BEGIN:VCARD\nVERSION:3.0').kind).toBe('contact')
    expect(classifyBody('Contact card omitted').kind).toBe('contact')
    expect(classifyBody('location: https://maps.google.com/?q=1,2').kind).toBe('location')
    expect(classifyBody('POLL:\nWhere to?\nOPTION: Goa (2 votes)')).toMatchObject({ kind: 'poll', text: 'Where to?' })
  })
})

describe('performance', () => {
  it('parses 100k messages quickly', () => {
    const lines: string[] = []
    for (let i = 0; i < 100_000; i++) lines.push(`[1/${(i % 28) + 1}/24, 10:${String(i % 60).padStart(2, '0')}:00 AM] P${i % 7}: message number ${i} 😂`)
    const t0 = performance.now()
    const r = parseChat(lines.join('\n'))
    const ms = performance.now() - t0
    expect(r.messages).toHaveLength(100_000)
    expect(ms).toBeLessThan(3000)
  })
})
