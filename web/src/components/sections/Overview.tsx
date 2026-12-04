import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { RefreshCw } from 'lucide-react'
import type { Analysis } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate, fmtDuration, hourLabel, inkOn, pct } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { Chapter, CountUp, Reveal } from '../chapter'

export function Overview({ a }: { a: Analysis }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const [flipped, setFlipped] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const t = a.totals
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const focused = a.people.find((x) => x.name === focus)

  const facts: [number, string][] = [
    [t.messages, 'messages'],
    [t.words, 'words'],
    [a.meta.activeDays, `days with messages, out of ${fmt(a.meta.spanDays)}`],
    [t.media, 'photos, videos and stickers'],
    [t.emojis, 'emojis'],
    [t.conversations, 'separate conversations'],
    ...(t.calls ? ([[t.calls, t.calls === 1 ? 'call' : 'calls']] as [number, string][]) : []),
  ]

  return (
    <Chapter
      id="overview"
      n={1}
      title="At a glance"
      kicker="The whole chat in one look"
      tint="sand"
      narration={
        <>
          From {fmtDate(a.meta.firstTs)} to {fmtDate(a.meta.lastTs)}, {a.meta.chatType === 'group' ? `${people.length} of you` : 'the two of you'} sent{' '}
          <strong>{fmt(t.messages)} messages</strong>. I’d call this chat <strong>{a.archetype.name}</strong>.
        </>
      }
    >
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.15fr]">
        {/* Archetype card: tap to flip between the label and what it means. */}
        <button
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? 'Show the archetype name' : 'Show what this archetype means'}
          className="group relative block h-[330px] w-full text-left [perspective:1200px]"
        >
          <motion.div
            className="relative h-full w-full [transform-style:preserve-3d]"
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 16 }}
          >
            <div className="text-on-night absolute inset-0 flex flex-col justify-between rounded-[28px] p-7 [backface-visibility:hidden]" style={{ background: 'var(--color-night)' }}>
              <span className="text-on-night/60 text-[14px]">{a.meta.chatType === 'group' ? 'This group is' : 'This chat is'}</span>
              <div>
                <div className="display-tall text-[clamp(2.6rem,5vw,4rem)]">{a.archetype.name}</div>
                <p className="mt-3 text-[17px] opacity-85">{a.archetype.tagline}</p>
              </div>
              <span className="text-on-night/60 flex items-center gap-2 text-[13px]">
                <RefreshCw size={13} className="transition-transform group-hover:rotate-90" /> Tap to see why
              </span>
            </div>
            <div className="card absolute inset-0 flex flex-col justify-between p-7 [backface-visibility:hidden] [transform:rotateY(180deg)]">
              <p className="display text-[clamp(1.3rem,2.2vw,1.6rem)] leading-snug font-medium">{a.archetype.analogy}</p>
              <ul className="text-ink-2 space-y-1 text-[15px]">
                {a.archetype.traits.map((tr) => (
                  <li key={tr}>{tr}</li>
                ))}
              </ul>
              {a.archetype.runnerUp && <span className="text-ink-3 text-[13px]">Also shows traces of {a.archetype.runnerUp}.</span>}
            </div>
          </motion.div>
        </button>

        <div className="grid grid-cols-2 gap-x-8 gap-y-7 sm:grid-cols-3">
          {facts.map(([v, l], i) => (
            <Reveal key={l} delay={i * 0.05} className={i === 0 ? 'col-span-2 sm:col-span-3' : ''}>
              <div className={`numeral leading-none font-semibold ${i === 0 ? 'text-[clamp(3.6rem,8vw,6rem)]' : 'text-[clamp(2rem,3.6vw,2.8rem)]'}`}>
                <CountUp value={v} />
              </div>
              <div className="text-ink-2 mt-1.5 text-[15px]">{l}</div>
            </Reveal>
          ))}
        </div>
      </div>

      <div className="mt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[17px] font-semibold">Who talks how much</h3>
          <span className="text-ink-3 text-[13px]">Pick a person to see their profile</span>
        </div>
        <div className="mt-4 flex h-12 gap-[3px]" role="group" aria-label="Share of messages per person">
          {a.people.map((x, i) => {
            const share = x.messages / Math.max(1, t.messages)
            const dim = focus && focus !== x.name
            return (
              <motion.button
                key={x.name}
                onClick={() => setFocus(focus === x.name ? null : x.name)}
                aria-pressed={focus === x.name}
                aria-label={`${name(x.name)}: ${fmt(x.messages)} messages, ${pct(share)}`}
                initial={reduce ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.9, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                style={{ width: `${share * 100}%`, background: colorOf(p, people, x.name), originX: 0, opacity: dim ? 0.3 : 1 }}
                className={`relative min-w-[6px] overflow-hidden text-left transition-opacity ${i === 0 ? 'rounded-l-2xl' : ''} ${i === a.people.length - 1 ? 'rounded-r-2xl' : ''}`}
              >
                {share > 0.12 && <span className="absolute inset-y-0 left-3 flex items-center text-[14px] font-semibold" style={{ color: inkOn(colorOf(p, people, x.name)) }}>{name(x.name)}</span>}
              </motion.button>
            )
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          {a.people.map((x) => (
            <li key={x.name}>
              <button onClick={() => setFocus(focus === x.name ? null : x.name)} className={`flex items-center gap-2 ${focus && focus !== x.name ? 'opacity-50' : ''}`}>
                <span className="size-2.5 rounded-full" style={{ background: colorOf(p, people, x.name) }} />
                <span className="font-medium">{name(x.name)}</span>
                <span className="text-ink-3 numeral">{pct(x.messages / Math.max(1, t.messages))}</span>
              </button>
            </li>
          ))}
        </ul>
        {focused && (
          <motion.div
            key={focused.name}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="card mt-5 grid gap-6 p-6 sm:grid-cols-4"
            style={{ borderTop: `4px solid ${colorOf(p, people, focused.name)}` }}
          >
            {[
              [fmt(focused.messages), 'messages'],
              [focused.avgWords.toFixed(1), 'words per message'],
              [fmtDuration(focused.replyMedianMs), 'typical reply'],
              [hourLabel(focused.peakHour), 'busiest hour'],
              [fmt(focused.initiations), 'conversations started'],
              [fmt(focused.media), 'media shared'],
              [focused.topEmojis.slice(0, 3).map((e) => e.key).join(' ') || '–', 'favourite emojis'],
              [focused.distinctive[0]?.word ?? focused.topWords[0]?.key ?? '–', 'signature word'],
            ].map(([v, l]) => (
              <div key={l}>
                <div className="numeral text-[26px] leading-none font-semibold">{v}</div>
                <div className="text-ink-3 mt-1 text-[13px]">{l}</div>
              </div>
            ))}
          </motion.div>
        )}
      </div>
    </Chapter>
  )
}
