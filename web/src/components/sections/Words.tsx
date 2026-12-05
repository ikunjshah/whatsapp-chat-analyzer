import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import type { ChatLine } from '../../lib/ai/transcript'
import { emojiRace, messagesWithWord } from '../../lib/analysis/explore'
import type { Analysis } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { Chapter } from '../chapter'
import { MessageSheet } from '../MessageSheet'
import { Term } from '../ui'

export function Words({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const p = usePalette()
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const [word, setWord] = useState<string | null>(null)
  const found = useMemo(() => (word ? messagesWithWord(lines, word).reverse() : []), [word, lines])

  const signature = (x: Analysis['people'][number]) => (x.distinctive.length >= 3 ? x.distinctive.map((d) => ({ key: d.word, count: d.count })) : x.topWords).slice(0, 5)
  const lead = a.people.slice(0, 2).map((x) => ({ name: name(x.name), w: signature(x)[0]?.key })).filter((x) => x.w)
  const cloud = a.words.cloud.slice(0, 60)
  const max = cloud[0]?.count ?? 1
  const min = cloud[cloud.length - 1]?.count ?? 1
  const size = (c: number) => 15 + (Math.sqrt(c - min) / Math.sqrt(Math.max(1, max - min))) * 36

  return (
    <Chapter
      id="words"
      n={4}
      title="Words & emoji"
      kicker="What you say, and how"
      tint="lime"
      narration={
        <>
          {lead.map((x, i) => (
            <span key={x.name}>
              {i > 0 ? '; ' : ''}
              {x.name}’s word is <strong>“{x.w}”</strong>
            </span>
          ))}
          {lead.length ? '. ' : ''}
          {a.emojis.top[0] ? (
            <>
              And the emoji of this chat is <span className="text-[1.3em]">{a.emojis.top[0].key}</span>, sent {fmt(a.emojis.top[0].count)} times.
            </>
          ) : null}{' '}
          Tap any word to read the messages behind it.
        </>
      }
    >
      <h3 className="text-[17px] font-semibold">
        <Term k="catchphrase" />
      </h3>
      <div className={`mt-5 grid gap-5 ${a.people.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {a.people.map((x, i) => (
          <motion.div
            key={x.name}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            className="card p-5"
            style={{ borderTop: `4px solid ${colorOf(p, people, x.name)}` }}
          >
            <div className="text-[15px] font-semibold">{name(x.name)}</div>
            <ol className="mt-2">
              {signature(x).map((w, j) => (
                <li key={w.key}>
                  <button onClick={() => setWord(w.key)} className="group flex w-full items-baseline justify-between gap-4 py-0.5 text-left">
                    <span className={`display font-medium decoration-2 underline-offset-4 group-hover:underline ${j === 0 ? 'text-[34px]' : 'text-[22px]'}`} style={{ textDecorationColor: colorOf(p, people, x.name) }}>
                      {w.key}
                    </span>
                    <span className="text-ink-3 numeral text-[13px]">{fmt(w.count)}×</span>
                  </button>
                </li>
              ))}
              {signature(x).length === 0 && <li className="text-ink-3 text-[15px]">Not enough words yet.</li>}
            </ol>
            {x.topEmojis.length > 0 && <p className="mt-3 text-[24px] tracking-wide">{x.topEmojis.slice(0, 5).map((e) => e.key).join(' ')}</p>}
          </motion.div>
        ))}
      </div>

      <div className="mt-14 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <h3 className="text-[17px] font-semibold">Most used words</h3>
          <p className="text-ink-3 text-[13px]">Filler words removed. Tap one to read it in context.</p>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 leading-tight">
            {cloud.map((w, i) => (
              <motion.button
                key={w.key}
                onClick={() => setWord(w.key)}
                title={`${fmt(w.count)} times`}
                initial={{ opacity: 0, scale: 0.6 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: Math.min(i * 0.015, 0.6), type: 'spring', stiffness: 260, damping: 20 }}
                whileHover={{ scale: 1.08 }}
                className={`display font-medium ${i < 8 ? 'text-ink' : 'text-ink-2'} hover:text-en`}
                style={{ fontSize: size(w.count) }}
              >
                {w.key}
              </motion.button>
            ))}
          </div>
          {a.words.bigrams.length > 0 && (
            <>
              <h3 className="mt-10 text-[17px] font-semibold">Phrases on repeat</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {a.words.bigrams.slice(0, 12).map((b) => (
                  <li key={b.key} className="border-line bg-surface rounded-full border px-4 py-1.5 text-[15px]">
                    {b.key} <span className="text-ink-3 numeral">{b.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <EmojiRace lines={lines} />
      </div>

      <MessageSheet
        open={!!word}
        onClose={() => setWord(null)}
        title={`“${word ?? ''}”`}
        note={found.length ? `${found.length === 25 ? 'The latest 25' : found.length} messages using it` : undefined}
        lines={found}
        people={people}
        selfName={a.meta.selfName}
        highlight={word ?? undefined}
      />
    </Chapter>
  )
}

/** Running emoji totals month by month: bars overtake each other as the chat goes on. */
function EmojiRace({ lines }: { lines: ChatLine[] }) {
  const race = useMemo(() => emojiRace(lines), [lines])
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-20% 0px' })
  const last = Math.max(0, race.months.length - 1)
  const [m, setM] = useState(reduce ? last : 0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (inView && !reduce && race.months.length > 1) setPlaying(true)
  }, [inView, reduce, race.months.length])
  useEffect(() => {
    if (!playing) return
    if (m >= last) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setM(m + 1), Math.max(220, 2400 / Math.max(1, last)))
    return () => clearTimeout(t)
  }, [playing, m, last])

  const frame = race.frames[m] ?? []
  const top = frame[0]?.count || 1
  if (!race.months.length) return null
  return (
    <div ref={ref} className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-semibold">Emoji race</h3>
        <button
          onClick={() => {
            if (m >= last) setM(0)
            setPlaying((x) => !x)
          }}
          className="bg-wash flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px]"
        >
          {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? 'Pause' : m >= last ? 'Replay' : 'Play'}
        </button>
      </div>
      <div className="text-ink-3 numeral mt-1 text-[13px]">Totals by {fmtDate(`${race.months[m]}-01`, { month: 'long', year: 'numeric' })}</div>
      <ol className="mt-4 space-y-2">
        {frame.map((e) => (
          <motion.li key={e.emoji} layout transition={{ type: 'spring', stiffness: 300, damping: 30 }} className="flex items-center gap-3">
            <span className="w-8 text-center text-[24px] leading-none">{e.emoji}</span>
            <span className="h-6 flex-1">
              <motion.span className="bg-ink/80 block h-full origin-left rounded-r-full" initial={false} animate={{ scaleX: e.count / top }} transition={{ duration: 0.3 }} />
            </span>
            <span className="numeral w-12 text-right text-[14px]">{fmt(e.count)}</span>
          </motion.li>
        ))}
      </ol>
      <input
        type="range"
        min={0}
        max={last}
        value={m}
        onChange={(e) => {
          setPlaying(false)
          setM(Number(e.target.value))
        }}
        aria-label="Month"
        className="accent-en mt-5 w-full"
      />
    </div>
  )
}
