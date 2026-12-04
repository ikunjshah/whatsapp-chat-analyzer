import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { LANG_LABEL, type LangCode } from '../lib/nlp/lexicon'
import { extractEmojis } from '../lib/nlp/tokenize'
import { LANG_ORDER } from '../ui/theme'
import { usePalette } from '../ui/ThemeProvider'
import { Bubble, ChatInput, Phone, TypingBubble } from './Phone'
import { tagText, TaggedText } from './TaggedText'

/** An invented conversation, played on loop in the hero. */
const SCRIPT: { out: boolean; text: string; time: string }[] = [
  { out: false, text: 'Kale movie jovanu che?', time: '7:02 pm' },
  { out: true, text: 'Haa pakka! Which one?', time: '7:02 pm' },
  { out: false, text: 'Pela new Marvel vadu, reviews mast che', time: '7:03 pm' },
  { out: true, text: 'Done, tickets book karu chu 🎟️', time: '7:05 pm' },
  { out: false, text: 'Yaar popcorn tu lavje 😂', time: '7:05 pm' },
  { out: true, text: 'Bilkul, mera treat hai 😎', time: '7:06 pm' },
  { out: false, text: 'See you at 7 ❤️', time: '7:06 pm' },
]
const REPLY_SECONDS = [null, 34, 51, 112, 18, 40, 22]

interface Msg {
  id: number
  out: boolean
  text: string
  time: string
  vaato?: boolean
}

export interface LiveStats {
  share: { l: LangCode; v: number }[]
  emojis: number
  messages: number
  reply: number | null
}

export function LiveChat({ highlight = false, onStats }: { highlight?: boolean; onStats?: (s: LiveStats) => void }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [typing, setTyping] = useState<null | 'in' | 'out'>(null)
  const [revealed, setRevealed] = useState<Record<number, number>>({})
  const [selected, setSelected] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [userDriven, setUserDriven] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const nextId = useRef(0)

  // Autoplay the script, tagging each message word by word as it lands.
  useEffect(() => {
    if (userDriven) return
    if (reduce) {
      setMsgs(SCRIPT.map((m, i) => ({ id: i, ...m })))
      setRevealed(Object.fromEntries(SCRIPT.map((_, i) => [i, Infinity])))
      return
    }
    let cancelled = false
    const timers: number[] = []
    const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)))
    ;(async () => {
      for (;;) {
        setMsgs([])
        setRevealed({})
        await wait(400)
        for (let i = 0; i < SCRIPT.length; i++) {
          const m = SCRIPT[i]
          setTyping(m.out ? 'out' : 'in')
          await wait(700 + m.text.length * 16)
          if (cancelled) return
          setTyping(null)
          const id = nextId.current++
          setMsgs((x) => [...x, { id, ...m }])
          const words = m.text.split(/\s+/).length
          for (let w = 1; w <= words; w++) {
            await wait(95)
            if (cancelled) return
            setRevealed((r) => ({ ...r, [id]: w }))
          }
          setRevealed((r) => ({ ...r, [id]: Infinity }))
          await wait(450)
        }
        await wait(5000)
        if (cancelled) return
      }
    })()
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [userDriven, reduce])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
  }, [msgs, typing, reduce])

  const stats = useMemo<LiveStats>(() => {
    const counts = new Map<LangCode, number>()
    let emojis = 0
    for (const m of msgs) {
      if (m.vaato) continue
      for (const part of tagText(m.text)) if (part.word && part.lang) counts.set(part.lang, (counts.get(part.lang) ?? 0) + 1)
      emojis += extractEmojis(m.text).length
    }
    const total = [...counts.values()].reduce((a, b) => a + b, 0)
    const replies = msgs.filter((m) => !m.vaato).map((_, i) => REPLY_SECONDS[i]).filter((x): x is number => !!x)
    return {
      share: LANG_ORDER.map((l) => ({ l, v: total ? (counts.get(l) ?? 0) / total : 0 })).filter((x) => x.v > 0),
      emojis,
      messages: msgs.filter((m) => !m.vaato).length,
      reply: replies.length ? Math.round(replies.reduce((a, b) => a + b, 0) / replies.length) : null,
    }
  }, [msgs])
  useEffect(() => onStats?.(stats), [stats, onStats])

  const send = () => {
    const text = draft.trim()
    if (!text) return
    setUserDriven(true)
    setTyping(null)
    setDraft('')
    const id = nextId.current++
    const parts = tagText(text).filter((x) => x.word && x.lang)
    const byLang = new Map<LangCode, number>()
    for (const x of parts) byLang.set(x.lang!, (byLang.get(x.lang!) ?? 0) + 1)
    const summary = byLang.size
      ? `Tagged ${[...byLang.entries()].map(([l, n]) => `${n} ${LANG_LABEL[l]}`).join(', ')} ${parts.length === 1 ? 'word' : 'words'}. Tap your message to see which.`
      : 'No words I can tag there. Try a sentence in English, Gujarati or Hindi.'
    const now = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
    setMsgs((x) => [...x.slice(-8), { id, out: true, text, time: now }, { id: id + 0.5, out: false, text: summary, time: now, vaato: true }])
    setRevealed((r) => ({ ...r, [id]: Infinity }))
  }

  const sel = msgs.find((m) => m.id === selected && !m.vaato)

  return (
    <Phone title="Riya" subtitle={typing === 'in' ? 'typing…' : 'online'} avatarColor="#e0805a" highlight={highlight} footer={<ChatInput value={draft} onChange={setDraft} onSend={send} placeholder="Type in any language" />}>
      <div ref={scroller} className="absolute inset-0 overflow-y-auto px-3 pt-2 pb-3" aria-live="polite">
        <div className="mx-auto mb-2 w-fit rounded-md px-2.5 py-0.5 text-[11.5px] shadow-[0_1px_0.5px_rgba(11,20,26,.13)]" style={{ background: 'var(--color-wa-in)', color: 'var(--color-wa-meta)' }}>
          Today
        </div>
        <AnimatePresence initial={false}>
          {msgs.map((m, i) => (
            <motion.div key={m.id} initial={reduce ? false : { opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} style={{ transformOrigin: m.out ? '100% 100%' : '0% 100%' }}>
              {m.vaato ? (
                <div className="mx-auto my-2 w-fit max-w-[90%] rounded-lg px-3 py-1.5 text-center text-[12px] shadow-[0_1px_0.5px_rgba(11,20,26,.13)]" style={{ background: '#fff5c4', color: '#54656f' }}>
                  <span className="font-semibold">Vaato:</span> {m.text}
                </div>
              ) : (
                <Bubble out={m.out} time={m.time} tail={i === 0 || msgs[i - 1].out !== m.out || !!msgs[i - 1].vaato} onClick={() => setSelected(m.id === selected ? null : m.id)} selected={m.id === selected}>
                  <TaggedText text={m.text} revealed={revealed[m.id] ?? 0} />
                </Bubble>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {typing && <TypingBubble out={typing === 'out'} />}
      </div>
      <AnimatePresence>
        {sel && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="absolute inset-x-0 bottom-0 rounded-t-[22px] px-4 pt-3 pb-4 shadow-[0_-12px_30px_rgba(0,0,0,.15)]"
            style={{ background: 'var(--color-wa-in)', color: 'var(--color-wa-ink)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">Word by word</span>
              <button onClick={() => setSelected(null)} aria-label="Close breakdown" className="opacity-60 hover:opacity-100">
                <X size={16} />
              </button>
            </div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {tagText(sel.text)
                .filter((x) => x.word)
                .map((x, i) => (
                  <li key={i} className="rounded-lg px-2 py-1 text-[12px] leading-tight" style={{ background: 'var(--color-wa-input)' }}>
                    <span className="block font-semibold">{x.text}</span>
                    <span style={{ color: x.lang ? `color-mix(in srgb, ${p.lang[x.lang]} 65%, var(--color-ink))` : 'var(--color-wa-meta)' }}>{x.lang ? LANG_LABEL[x.lang] : 'no signal'}</span>
                  </li>
                ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </Phone>
  )
}
