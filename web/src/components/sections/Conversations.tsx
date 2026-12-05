import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ChatLine } from '../../lib/ai/transcript'
import { linesBetween } from '../../lib/analysis/explore'
import type { Analysis, Conversation } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate, fmtDuration, pct } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { useIsPhone } from '../../ui/useMedia'
import { axisStyle, EChart } from '../EChart'
import { Chapter, Reveal } from '../chapter'
import { MessageSheet } from '../MessageSheet'

export function Conversations({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const [open, setOpen] = useState<Conversation | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const { scrollXProgress } = useScroll({ container: track })
  const [ends, setEnds] = useState({ start: true, end: false })
  useMotionValueEvent(scrollXProgress, 'change', (v) => setEnds({ start: v < 0.01, end: v > 0.99 }))
  // The bar under the track works like a scrollbar thumb: its length is the visible share.
  const [visible, setVisible] = useState(1)
  useEffect(() => {
    const el = track.current
    if (!el) return
    const measure = () => setVisible(el.clientWidth / Math.max(1, el.scrollWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const thumb = useTransform(scrollXProgress, (v) => visible + v * (1 - visible))
  // Biggest conversations, told in the order they happened.
  const top = useMemo(() => [...a.conversations.top].sort((x, y) => x.start - y.start), [a])
  const longest = a.conversations.top[0]

  const phone = useIsPhone()
  const mood = useMemo(() => {
    const values = a.monthly.map((m) => Math.round(m.mood * 100))
    // Phones: fit the axis to the data (with headroom, always showing 0) so the line uses the whole height.
    const lo = Math.max(-100, Math.floor((Math.min(0, ...values) - 10) / 25) * 25)
    const hi = Math.min(100, Math.ceil((Math.max(0, ...values) + 10) / 25) * 25)
    return {
      grid: phone ? { left: 32, right: 6, top: 10, bottom: 24 } : { left: 40, right: 12, top: 12, bottom: 28 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v > 0 ? '+' : ''}${v}` },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle(p), splitLine: { show: false }, axisLabel: { ...axisStyle(p).axisLabel, hideOverlap: true, formatter: (v: string) => fmtDate(`${v}-01`, { month: 'short' }) } },
      yAxis: phone ? { type: 'value', min: lo, max: hi, interval: 25, ...axisStyle(p), axisLabel: { ...axisStyle(p).axisLabel, fontSize: 11 } } : { type: 'value', min: -100, max: 100, ...axisStyle(p) },
      series: [
        {
          name: 'Mood',
          type: 'line',
          smooth: 0.3,
          symbolSize: phone ? 5 : 7,
          lineStyle: { width: phone ? 2.5 : 2, color: p.ink },
          itemStyle: { color: p.ink },
          areaStyle: { color: p.name === 'dark' ? 'rgba(236,238,248,.08)' : 'rgba(22,26,51,.06)' },
          markLine: { silent: true, symbol: 'none', lineStyle: { color: p.ink3, type: 'solid' }, label: { show: false }, data: [{ yAxis: 0 }] },
          data: values,
        },
      ],
    }
  }, [a, p, phone])

  const scrollBy = (dir: number) => track.current?.scrollBy({ left: dir * 340, behavior: reduce ? 'auto' : 'smooth' })

  return (
    <Chapter
      id="conversations"
      n={6}
      title="Conversations"
      kicker="The biggest ones, in order"
      tint="mint"
      narration={
        longest ? (
          <>
            The chat breaks into <strong>{fmt(a.conversations.count)} conversations</strong>. The longest ran <strong>{fmt(longest.messages)} messages</strong> on {fmtDate(longest.start)}
            {longest.keywords.length ? `, mostly about ${longest.keywords.slice(0, 3).join(', ')}` : ''}. Swipe through the biggest ones and open any to read it.
          </>
        ) : (
          'Not enough conversations to tell apart yet.'
        )
      }
    >
      <div>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-ink-3 text-[13px]">Oldest to newest · {top.length} conversations</span>
          <div className="flex gap-2">
            <button onClick={() => scrollBy(-1)} disabled={ends.start} aria-label="Earlier conversations" className="bg-surface border-line hover:bg-wash grid size-9 place-items-center rounded-full border transition-opacity disabled:opacity-35">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => scrollBy(1)} disabled={ends.end} aria-label="Later conversations" className="bg-surface border-line hover:bg-wash grid size-9 place-items-center rounded-full border transition-opacity disabled:opacity-35">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        {/* The track scrolls sideways (swipe, drag the bar, arrows or shift + wheel); its own scrollbar is hidden so nothing covers the cards. */}
        <div
          ref={track}
          className="-mx-1 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden px-1 pt-2 pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ maskImage: ends.end ? undefined : 'linear-gradient(to right, black calc(100% - 64px), transparent)' }}
        >
          {top.map((c, i) => (
            <motion.article
              key={c.start}
              initial={reduce ? false : { opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06 }}
              className="w-[min(300px,80vw)] shrink-0 snap-start pr-4 last:w-[calc(min(300px,80vw)+48px)] last:pr-16"
            >
              <div className="text-ink-3 text-[13px]">{fmtDate(c.start, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
              <div className="numeral text-[2rem] leading-tight font-semibold">{fmt(c.messages)} msgs</div>
              {/* A piece of the thread: runs through this card's dot and joins the next one. */}
              <div className="relative mt-3 flex h-4 items-center" aria-hidden>
                {top.length > 1 && <span className={`bg-ink/20 absolute top-1/2 h-[3px] -translate-y-1/2 ${i === 0 ? 'right-0 left-2' : i === top.length - 1 ? '-left-4 w-6' : '-left-4 right-0'}`} />}
                <span className="bg-ink border-tint-mint relative size-4 rounded-full border-4" />
              </div>
              <button onClick={() => setOpen(c)} className="card mt-3 block w-full p-5 text-left transition-transform duration-200 hover:-translate-y-1">
                <div className="flex -space-x-2">
                  {c.participants.map((n) => (
                    <span key={n} className="border-surface size-6 rounded-full border-2" style={{ background: colorOf(p, people, n) }} title={name(n)} />
                  ))}
                </div>
                <p className="display mt-3 line-clamp-2 min-h-[2.5em] text-[21px] leading-tight font-medium">{c.keywords.length ? c.keywords.slice(0, 4).join(', ') : 'Mostly photos and short replies'}</p>
                <p className="text-ink-3 mt-2 text-[13px]">
                  Lasted {fmtDuration(c.end - c.start)}, started by {name(c.starter)}
                </p>
                <span className="text-cobalt-ink mt-3 block text-[14px] font-medium">Open the conversation →</span>
              </button>
            </motion.article>
          ))}
        </div>
        {/* Progress along the thread, in place of the native scrollbar. */}
        <div hidden={visible >= 0.99} className="bg-ink/10 mt-1 h-1 overflow-hidden rounded-full" aria-hidden>
          <motion.div className="bg-ink h-full origin-left rounded-full" style={{ scaleX: thumb }} />
        </div>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Reveal className="card p-4 sm:p-5">
          <h3 className="text-[16px] font-semibold">Mood by month</h3>
          <p className="text-ink-3 text-[13px]">Average tone of messages that carry emotion, from −100 to +100</p>
          <div className="-mx-1 mt-2 sm:mx-0 sm:mt-0">
            <EChart option={mood} height={phone ? 220 : 230} label="Average mood per month" />
          </div>
          <p className="text-ink-3 mt-2 text-[13px]">
            {pct(a.mood.positiveShare)} of messages read as upbeat and {pct(a.mood.negativeShare)} as low. Mood model: {a.meta.moodModel}.
          </p>
        </Reveal>
        {a.firstMessage && (
          <Reveal delay={0.08} className="text-on-night flex flex-col justify-between rounded-[24px] p-6" style={{ background: 'var(--color-night)' }}>
            <div>
              <span className="text-on-night/60 text-[14px]">Where it all began</span>
              <blockquote className="display mt-4 text-[clamp(1.5rem,2.6vw,2rem)] leading-snug font-medium">“{a.firstMessage.text}”</blockquote>
              <p className="text-on-night/70 mt-4 flex items-center gap-2 text-[14px]">
                <span className="size-2.5 rounded-full" style={{ background: colorOf(p, people, a.firstMessage.author) }} /> {name(a.firstMessage.author)}, {fmtDate(a.firstMessage.ts, { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
            <p className="text-on-night/50 mt-2 text-[12px]">The first message in this export. Older history may not be included.</p>
          </Reveal>
        )}
      </div>

      <MessageSheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? `${fmt(open.messages)} messages` : ''}
        note={open ? `${fmtDate(open.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, over ${fmtDuration(open.end - open.start)}` : undefined}
        lines={open ? linesBetween(lines, open.start, open.end) : []}
        people={people}
        selfName={a.meta.selfName}
      />
    </Chapter>
  )
}
