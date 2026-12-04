import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { toPng } from 'html-to-image'
import type { Analysis } from '../lib/analysis/types'
import { LANG_LABEL } from '../lib/nlp/lexicon'
import { displayName, fmt, fmtDate, fmtDuration, hourLabel, LANG_ON_DARK, LANG_ORDER, pct, personColor } from '../ui/theme'
import { TaggedText } from './TaggedText'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Slide({ kicker, children, foot }: { kicker: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-between p-8 sm:p-10">
      <p className="text-[16px] text-white/70">{kicker}</p>
      <div>{children}</div>
      <div className="text-[14px] text-white/60">{foot ?? <span className="display-wide text-[18px] font-bold text-white/80">vaato</span>}</div>
    </div>
  )
}

export function Story({ a, onClose }: { a: Analysis; onClose: () => void }) {
  const [i, setI] = useState(0)
  const card = useRef<HTMLDivElement>(null)
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const title = a.meta.title ?? (people.length === 2 ? `${name(people[0])} & ${name(people[1])}` : 'Your group')

  let peak = { d: 0, h: 0, v: -1 }
  a.heatmap.forEach((row, d) => row.forEach((v, h) => v > peak.v && (peak = { d, h, v })))
  const lead = LANG_ORDER.filter((l) => (a.language.share[l] ?? 0) > 0.01)
  const example = a.language.mixedExample ?? a.language.examples.find((e) => e.text.split(/\s+/).length >= 4)?.text ?? null

  const slides: ReactNode[] = [
    <Slide key="s0" kicker={`${fmtDate(a.meta.firstTs)} to ${fmtDate(a.meta.lastTs)}`}>
      <h2 className="display-wide text-[clamp(2.4rem,9vw,4.2rem)] font-bold">{title}</h2>
      <p className="mt-6 text-[22px]">
        <span className="numeral text-[3.4rem] font-semibold">{fmt(a.totals.messages)}</span> messages in {fmt(a.meta.spanDays)} days.
      </p>
    </Slide>,
    <Slide key="s1" kicker={a.meta.chatType === 'group' ? 'This group is' : 'This chat is'}>
      <h2 className="display-wide text-[clamp(2.2rem,8vw,3.8rem)] font-bold">{a.archetype.name}</h2>
      <p className="mt-6 text-[20px] text-white/85">{a.archetype.analogy}</p>
    </Slide>,
    <Slide key="s2" kicker="Peak hour">
      <h2 className="display text-[clamp(2.2rem,8vw,3.6rem)] font-semibold">
        {DAYS[peak.d]}s around {hourLabel(peak.h)}
      </h2>
      <p className="mt-5 text-[19px] text-white/85">
        That is when this chat is busiest. The single busiest day was {fmtDate(a.busiestDay.date, { day: 'numeric', month: 'long', year: 'numeric' })}, with {fmt(a.busiestDay.count)} messages.
      </p>
    </Slide>,
    <Slide key="s3" kicker="Spoken here">
      <ul className="space-y-3">
        {lead.map((l) => (
          <li key={l} className="flex items-baseline gap-4">
            <span className="numeral w-28 text-[2.8rem] leading-none font-semibold" style={{ color: LANG_ON_DARK[l] }}>
              {pct(a.language.share[l] ?? 0)}
            </span>
            <span className="text-[20px]">{LANG_LABEL[l]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-[18px] text-white/85">{pct(a.language.mixedShare)} of longer messages switch language midway.</p>
    </Slide>,
    <Slide key="s4" kicker="Favourite emoji">
      <div className="text-[clamp(6rem,24vw,9rem)] leading-none">{a.emojis.top[0]?.key ?? '💬'}</div>
      <p className="mt-6 text-[20px]">
        Sent {fmt(a.emojis.top[0]?.count ?? 0)} times. Runners-up: {a.emojis.top.slice(1, 5).map((e) => e.key).join(' ')}
      </p>
    </Slide>,
    <Slide key="s5" kicker="Catchphrases">
      <ul className="space-y-5">
        {a.people.slice(0, 4).map((p) => {
          const w = (p.distinctive.length ? p.distinctive.map((d) => d.word) : p.topWords.map((x) => x.key)).slice(0, 3)
          return (
            <li key={p.name}>
              <div className="flex items-center gap-2 text-[15px] text-white/75">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: personColor(people, p.name) }} />
                {name(p.name)}
              </div>
              <div className="display mt-1 text-[clamp(1.6rem,5vw,2.3rem)] font-semibold">{w.join(', ') || '…'}</div>
            </li>
          )
        })}
      </ul>
    </Slide>,
    a.personal ? (
      <Slide key="s6" kicker="Who reaches out">
        <h2 className="display text-[clamp(2rem,7vw,3.2rem)] font-semibold">
          {name(a.personal.initiatorShare[a.personal.pair[0]] >= 0.5 ? a.personal.pair[0] : a.personal.pair[1])} starts{' '}
          {pct(Math.max(a.personal.initiatorShare[a.personal.pair[0]], a.personal.initiatorShare[a.personal.pair[1]]))} of your conversations.
        </h2>
        <p className="mt-5 text-[19px] text-white/85">
          Typical replies: {a.people.map((p) => `${name(p.name)} ${fmtDuration(p.replyMedianMs)}`).join(', ')}. Style sync {Math.round(a.personal.styleSync * 100)}/100.
        </p>
      </Slide>
    ) : (
      <Slide key="s6" kicker="Roles">
        <ul className="space-y-4">
          {a.group?.roles.slice(0, 4).map((r) => (
            <li key={r.id}>
              <div className="display text-[clamp(1.5rem,5vw,2.1rem)] font-semibold">{r.title}</div>
              <div className="text-[17px] text-white/80">
                {name(r.person)}, {r.value}
              </div>
            </li>
          ))}
        </ul>
      </Slide>
    ),
    <Slide key="s7" kicker="In their own words">
      {example ? (
        <p className="display text-[clamp(1.8rem,6vw,2.8rem)] leading-tight font-medium">
          <TaggedText text={example} palette={LANG_ON_DARK} />
        </p>
      ) : (
        <p className="display text-[2.4rem]">{fmt(a.totals.words)} words, and counting.</p>
      )}
      <p className="mt-6 text-[17px] text-white/70">Every word in this chat was tagged by language, right in your browser.</p>
    </Slide>,
  ]

  const next = useCallback(() => setI((x) => Math.min(slides.length - 1, x + 1)), [slides.length])
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [next, prev, onClose])

  const save = async () => {
    if (!card.current) return
    const url = await toPng(card.current, { pixelRatio: 2, cacheBust: true })
    const link = document.createElement('a')
    link.download = `vaato-${i + 1}.png`
    link.href = url
    link.click()
  }

  const bg = ['#161a33', '#1d2678', '#161a33', '#2b1530', '#161a33', '#1d2678', '#161a33', '#2b1530'][i % 8]

  return (
    <div role="dialog" aria-modal="true" aria-label="Story mode" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1024]/85 p-4 backdrop-blur-sm">
      <div className="relative flex w-full max-w-[440px] flex-col items-center">
        <div className="mb-3 flex w-full gap-1.5" aria-hidden>
          {slides.map((_, n) => (
            <div key={n} className={`h-1 flex-1 rounded-full ${n <= i ? 'bg-white' : 'bg-white/25'}`} />
          ))}
        </div>
        <div ref={card} className="aspect-[9/14] w-full overflow-hidden rounded-[28px] text-white transition-colors duration-500" style={{ background: bg }}>
          {slides[i]}
        </div>
        <div className="mt-4 flex w-full items-center justify-between text-white">
          <button onClick={prev} disabled={i === 0} className="rounded-full p-3 hover:bg-white/10 disabled:opacity-30" aria-label="Previous card">
            <ChevronLeft />
          </button>
          <button onClick={save} className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[15px] font-medium text-[#161a33]">
            <Download size={18} /> Save this card
          </button>
          <button onClick={next} disabled={i === slides.length - 1} className="rounded-full p-3 hover:bg-white/10 disabled:opacity-30" aria-label="Next card">
            <ChevronRight />
          </button>
        </div>
        <button onClick={onClose} className="absolute -top-2 -right-2 rounded-full bg-white p-2 text-[#161a33] sm:-right-14" aria-label="Close story mode">
          <X size={20} />
        </button>
      </div>
    </div>
  )
}
