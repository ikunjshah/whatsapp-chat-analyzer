import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react'
import { ChevronLeft, ChevronRight, Download, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { toPng } from 'html-to-image'
import type { Analysis } from '../lib/analysis/types'
import { startWrapMusic, type WrapMusic } from '../lib/wrapMusic'
import { LANG_LABEL } from '../lib/nlp/lexicon'
import { displayName, fmt, fmtDate, fmtDuration, hourLabel, LANG_ON_DARK, LANG_ORDER, pct } from '../ui/theme'
import { ClayPill, ClayRing, ClaySphere } from './Clay'
import { CountUp } from './chapter'
import { TaggedText } from './TaggedText'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SLIDE_MS = 6500

interface Theme {
  bg: string
  ink: string
  soft: string
  shapes: [string, string, string]
}
const THEMES: Theme[] = [
  { bg: '#2f5bea', ink: '#ffffff', soft: 'rgba(255,255,255,.75)', shapes: ['#d4ef3f', '#ff7a3d', '#ff5fa2'] },
  { bg: '#d4ef3f', ink: '#121212', soft: 'rgba(18,18,18,.68)', shapes: ['#2f5bea', '#ff5fa2', '#121212'] },
  { bg: '#121212', ink: '#ffffff', soft: 'rgba(255,255,255,.68)', shapes: ['#ff7a3d', '#2f5bea', '#d4ef3f'] },
  { bg: '#ff5fa2', ink: '#121212', soft: 'rgba(18,18,18,.68)', shapes: ['#ffd23f', '#2f5bea', '#ffffff'] },
  { bg: '#ffc83d', ink: '#121212', soft: 'rgba(18,18,18,.68)', shapes: ['#ff5fa2', '#2f5bea', '#00a884'] },
  { bg: '#6c4ee0', ink: '#ffffff', soft: 'rgba(255,255,255,.75)', shapes: ['#d4ef3f', '#ff5fa2', '#ffc83d'] },
  { bg: '#0b6e5a', ink: '#ffffff', soft: 'rgba(255,255,255,.75)', shapes: ['#d4ef3f', '#ffc83d', '#ff7a3d'] },
  { bg: '#ff7a3d', ink: '#121212', soft: 'rgba(18,18,18,.68)', shapes: ['#121212', '#ffc83d', '#2f5bea'] },
  { bg: '#121212', ink: '#ffffff', soft: 'rgba(255,255,255,.68)', shapes: ['#6c4ee0', '#00a884', '#ff5fa2'] },
  { bg: '#2f5bea', ink: '#ffffff', soft: 'rgba(255,255,255,.75)', shapes: ['#ffc83d', '#d4ef3f', '#ff5fa2'] },
]

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 0.18 } } }
const item: Variants = { hidden: { opacity: 0, y: 26 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } } }

/** One recap card: its own palette, big type, clay shapes and grain. */
function Card({ theme, kicker, children, i }: { theme: Theme; kicker: string; children: ReactNode; i: number }) {
  // Shapes move to different corners on each card so the deck never feels repetitive.
  // Positions were measured against every card's text so no shape sits behind words, and
  // sizes are in cqw (share of the card's width) so that holds on phones as well as desktops.
  const turn = i % 3
  const sphere = [
    { left: '66%', top: '82%' },
    { left: '-8%', top: '82%' },
    { left: '65%', top: '9%' },
  ][turn]
  const ring = [
    { left: '74%', top: '11%' },
    { left: '74%', top: '12%' },
    { left: '72%', top: '82%' },
  ][turn]
  return (
    <div className="grain relative isolate flex h-full flex-col overflow-hidden p-[7cqw]" style={{ background: theme.bg, color: theme.ink }}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="float-a absolute" style={sphere}>
          <ClaySphere color={theme.shapes[0]} size={170} style={{ width: '38.6cqw', height: '38.6cqw' }} />
        </div>
        <div className="float-b absolute" style={turn === 1 ? { bottom: '-5%', right: '-10%' } : { bottom: '-5%', left: '-10%' }}>
          <ClayPill color={theme.shapes[1]} w={190} h={70} rotate={-28 + turn * 22} className="!h-[15.9cqw] !w-[43.2cqw]" />
        </div>
        <div className="float-c absolute" style={ring}>
          <ClayRing color={theme.shapes[2]} size={70} thickness={16} className="!h-[15.9cqw] !w-[15.9cqw]" />
        </div>
      </div>
      <div className="relative z-10 flex items-center justify-between text-[3.6cqw] font-semibold" style={{ color: theme.soft }}>
        <span className="display-wide text-[5.2cqw]" style={{ color: theme.ink }}>
          vaato
        </span>
        <span>{kicker}</span>
      </div>
      <motion.div className="relative z-10 flex flex-1 flex-col justify-center" variants={list} initial="hidden" animate="show">
        {children}
      </motion.div>
    </div>
  )
}

function Big({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <motion.div variants={item} className="numeral leading-[0.9]" style={{ fontSize: `${size}cqw` }}>
      {children}
    </motion.div>
  )
}
function Line({ children, soft, size = 6 }: { children: ReactNode; soft?: string; size?: number }) {
  return (
    <motion.p variants={item} className="mt-[3cqw] leading-snug font-medium" style={{ fontSize: `${size}cqw`, color: soft }}>
      {children}
    </motion.p>
  )
}
function Head({ children, size = 11 }: { children: ReactNode; size?: number }) {
  return (
    <motion.h2 variants={item} className="display-tall" style={{ fontSize: `${size}cqw` }}>
      {children}
    </motion.h2>
  )
}

export function Story({ a, onClose }: { a: Analysis; onClose: () => void }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  // The card on which the deck ran out; reaching the end is not a pause, so the music plays on.
  const [endedAt, setEndedAt] = useState(-1)
  const ended = endedAt === i
  // Music starts with Wrap (the click that opened it counts as the user's go-ahead) and fades out on close.
  const [muted, setMuted] = useState(() => localStorage.getItem('vaato.wrapMuted') === '1')
  const music = useRef<WrapMusic | null>(null)
  const startMuted = useRef(muted)
  useEffect(() => {
    music.current = startWrapMusic(startMuted.current)
    return () => music.current?.stop()
  }, [])
  // Pausing Wrap (button, Space, or holding a card) pauses the music too.
  useEffect(() => {
    music.current?.setPaused(paused)
  }, [paused])
  useEffect(() => {
    music.current?.setMuted(muted)
    localStorage.setItem('vaato.wrapMuted', muted ? '1' : '0')
  }, [muted])
  const card = useRef<HTMLDivElement>(null)
  const bars = useRef<(HTMLDivElement | null)[]>([])
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const title = a.meta.title ?? (people.length === 2 ? `${name(people[0])} & ${name(people[1])}` : 'Your group')
  const year = new Date(a.meta.lastTs).getFullYear()

  const hours = useMemo(() => {
    const h = new Array(24).fill(0) as number[]
    for (const arr of Object.values(a.hourly)) arr.forEach((v, k) => (h[k] += v))
    return h
  }, [a])
  const peakHour = hours.indexOf(Math.max(...hours))
  let peakDay = { d: 0, v: -1 }
  a.heatmap.forEach((row, d) => {
    const v = row.reduce((x, y) => x + y, 0)
    if (v > peakDay.v) peakDay = { d, v }
  })
  const langs = LANG_ORDER.filter((l) => (a.language.share[l] ?? 0) > 0.01).sort((x, y) => (a.language.share[y] ?? 0) - (a.language.share[x] ?? 0))
  const example = a.language.mixedExample ?? a.language.examples.find((e) => e.text.split(/\s+/).length >= 4)?.text ?? null
  const longest = a.conversations.top[0]

  const slides: { kicker: string; body: (t: Theme) => ReactNode }[] = [
    {
      kicker: `${year} recap`,
      body: (t) => (
        <>
          <Line soft={t.soft}>The story of</Line>
          <Head size={12.5}>{title}</Head>
          <motion.div variants={item} className="mt-[8cqw]">
            <div className="numeral text-[24cqw] leading-[0.85]">
              <CountUp value={a.totals.messages} />
            </div>
            <div className="mt-[2cqw] text-[6cqw] font-medium" style={{ color: t.soft }}>
              messages between {fmtDate(a.meta.firstTs, { month: 'short', year: 'numeric' })} and {fmtDate(a.meta.lastTs, { month: 'short', year: 'numeric' })}
            </div>
          </motion.div>
        </>
      ),
    },
    {
      kicker: 'Your chat type',
      body: (t) => (
        <>
          <Line soft={t.soft}>{a.meta.chatType === 'group' ? 'This group is' : 'This chat is'}</Line>
          <Head size={14}>{a.archetype.name}</Head>
          <Line soft={t.soft} size={6.2}>
            {a.archetype.analogy}
          </Line>
        </>
      ),
    },
    {
      kicker: 'Prime time',
      body: (t) => (
        <>
          <Line soft={t.soft}>You talk most on</Line>
          <Head size={13}>
            {DAYS[peakDay.d]}s
            <span className="block" style={{ color: t.shapes[0] }}>
              around {hourLabel(peakHour)}
            </span>
          </Head>
          <motion.div variants={item} className="mt-[8cqw] flex h-[26cqw] items-end gap-[0.9cqw]" aria-hidden>
            {hours.map((v, h) => (
              <motion.span
                key={h}
                className="flex-1 origin-bottom rounded-full"
                style={{ height: `${Math.max(4, (v / Math.max(1, hours[peakHour])) * 100)}%`, background: h === peakHour ? t.shapes[0] : t.soft, opacity: h === peakHour ? 1 : 0.45 }}
                initial={reduce ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.6, delay: 0.5 + h * 0.025, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
          </motion.div>
          <div className="mt-[2cqw] flex justify-between text-[3.4cqw] font-semibold" style={{ color: t.soft }}>
            <span>12 AM</span>
            <span>12 PM</span>
            <span>11 PM</span>
          </div>
        </>
      ),
    },
    {
      kicker: 'Spoken here',
      body: (t) => (
        <>
          <Line soft={t.soft}>Your chat speaks</Line>
          <Big size={30}>
            <CountUp value={(a.language.share[langs[0]] ?? 0) * 100} format={(z) => `${Math.round(z)}%`} />
          </Big>
          <Head size={11}>{langs[0] ? LANG_LABEL[langs[0]] : ''}</Head>
          <motion.ul variants={item} className="mt-[6cqw] space-y-[2.2cqw]">
            {langs.slice(1, 4).map((l) => (
              <li key={l} className="flex items-center gap-[3cqw] text-[6cqw] font-semibold">
                <span className="numeral w-[18cqw]">{pct(a.language.share[l] ?? 0)}</span>
                {LANG_LABEL[l]}
              </li>
            ))}
          </motion.ul>
          <Line soft={t.soft} size={5}>
            {pct(a.language.mixedShare)} of longer messages switch language midway.
          </Line>
        </>
      ),
    },
    {
      kicker: 'Emoji of the year',
      body: (t) => (
        <>
          <motion.div variants={item} className="text-[40cqw] leading-none">
            {a.emojis.top[0]?.key ?? '💬'}
          </motion.div>
          <Head size={11}>
            Sent <CountUp value={a.emojis.top[0]?.count ?? 0} /> times
          </Head>
          <motion.div variants={item} className="mt-[7cqw] flex gap-[3cqw]">
            {a.emojis.top.slice(1, 5).map((e) => (
              <span key={e.key} className="grid flex-1 place-items-center rounded-[4cqw] py-[2.5cqw] text-[9cqw]" style={{ background: 'rgba(255,255,255,.4)' }}>
                {e.key}
                <span className="numeral text-[3.6cqw]" style={{ color: t.soft }}>
                  {fmt(e.count)}
                </span>
              </span>
            ))}
          </motion.div>
        </>
      ),
    },
    {
      kicker: 'Catchphrases',
      body: (t) => (
        <>
          <Line soft={t.soft}>{people.length === 2 ? 'Only you two say it like this' : 'Everyone has a word'}</Line>
          <motion.ul variants={list} className="mt-[5cqw] space-y-[5cqw]">
            {a.people.slice(0, 4).map((p) => {
              const w = (p.distinctive.length ? p.distinctive.map((d) => d.word) : p.topWords.map((x) => x.key)).slice(0, 3)
              return (
                <motion.li key={p.name} variants={item}>
                  <div className="text-[4.6cqw] font-semibold" style={{ color: t.soft }}>
                    {name(p.name)}
                  </div>
                  <div className="display-tall text-[11cqw]">“{w[0] ?? '…'}”</div>
                  {w.length > 1 && <div className="text-[5cqw] font-medium">also {w.slice(1).join(', ')}</div>}
                </motion.li>
              )
            })}
          </motion.ul>
        </>
      ),
    },
    a.personal
      ? {
          kicker: 'Who reaches out',
          body: (t) => {
            const r = a.personal!
            const [x, y] = r.pair
            const starter = r.initiatorShare[x] >= 0.5 ? x : y
            return (
              <>
                <Head size={12}>{name(starter)} starts</Head>
                <Big size={34}>
                  <CountUp value={r.initiatorShare[starter] * 100} format={(z) => `${Math.round(z)}%`} />
                </Big>
                <Line soft={t.soft}>of your conversations.</Line>
                <motion.div variants={item} className="mt-[7cqw] space-y-[2cqw] text-[5.4cqw] font-semibold">
                  {a.people.map((p) => (
                    <div key={p.name} className="flex justify-between rounded-[3.5cqw] px-[4cqw] py-[2.4cqw]" style={{ background: 'rgba(255,255,255,.16)' }}>
                      <span>{name(p.name)} replies in</span>
                      <span className="numeral">{fmtDuration(p.replyMedianMs)}</span>
                    </div>
                  ))}
                </motion.div>
              </>
            )
          },
        }
      : {
          kicker: 'Starring',
          body: (t) => (
            <>
              <Line soft={t.soft}>The cast of {title}</Line>
              <motion.ul variants={list} className="mt-[5cqw] space-y-[4cqw]">
                {a.group?.roles.slice(0, 4).map((r) => (
                  <motion.li key={r.id} variants={item}>
                    <div className="text-[4.8cqw] font-semibold" style={{ color: t.soft }}>
                      {r.title}
                    </div>
                    <div className="display-tall text-[11cqw]">{name(r.person)}</div>
                  </motion.li>
                ))}
              </motion.ul>
            </>
          ),
        },
    {
      kicker: 'The big day',
      body: (t) => (
        <>
          <Line soft={t.soft}>Your busiest day was</Line>
          <Head size={11}>{fmtDate(a.busiestDay.date, { day: 'numeric', month: 'long', year: 'numeric' })}</Head>
          <Big size={28}>
            <CountUp value={a.busiestDay.count} />
          </Big>
          <Line soft={t.soft}>messages in one day.</Line>
          {longest && (
            <Line soft={t.soft} size={5}>
              The longest conversation ran {fmt(longest.messages)} messages{longest.keywords.length ? `, mostly about ${longest.keywords.slice(0, 2).join(' and ')}` : ''}.
            </Line>
          )}
        </>
      ),
    },
    {
      kicker: 'In your own words',
      body: (t) => (
        <>
          <Line soft={t.soft}>This is how you talk</Line>
          <motion.p variants={item} className="display mt-[5cqw] text-[10cqw] leading-[1.08]">
            {example ? <TaggedText text={example} palette={LANG_ON_DARK} /> : `${fmt(a.totals.words)} words and counting.`}
          </motion.p>
          <Line soft={t.soft} size={4.6}>
            Every word tagged by Vaato’s own language model.
          </Line>
        </>
      ),
    },
    {
      kicker: 'The end, for now',
      body: (t) => (
        <>
          <Head size={15}>That’s a wrap.</Head>
          <Line soft={t.soft}>
            {fmt(a.meta.activeDays)} days of talking, {fmt(a.totals.words)} words and {fmt(a.totals.emojis)} emojis.
          </Line>
          <Line soft={t.soft} size={5}>
            Save any card to share it. The chat itself never left this device.
          </Line>
        </>
      ),
    },
  ]
  const n = slides.length

  const next = useCallback(() => setI((x) => (x < n - 1 ? x + 1 : x)), [n])
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), [])

  // Auto-advance, drawn straight onto the progress bar: no re-render per frame.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let elapsed = ended ? SLIDE_MS : 0
    const tick = (now: number) => {
      if (!paused && !ended && !document.hidden) elapsed += now - last
      last = now
      const bar = bars.current[i]
      if (bar) bar.style.transform = `scaleX(${Math.min(1, elapsed / SLIDE_MS)})`
      if (elapsed >= SLIDE_MS) {
        if (i < n - 1) setI(i + 1)
        else setEndedAt(i)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [i, paused, ended, n])

  useEffect(() => {
    bars.current.forEach((b, k) => {
      if (b && k !== i) b.style.transform = `scaleX(${k < i ? 1 : 0})`
    })
  }, [i])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'Escape') onClose()
      else if (e.key === 'm' || e.key === 'M') setMuted((m) => !m)
      else if (e.key === ' ') {
        e.preventDefault()
        setPaused((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    const html = document.documentElement
    const before = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      html.style.overflow = before
    }
  }, [next, prev, onClose])

  const save = async () => {
    if (!card.current) return
    setPaused(true)
    const url = await toPng(card.current, { pixelRatio: 3, cacheBust: true })
    const link = document.createElement('a')
    link.download = `vaato-${i + 1}.png`
    link.href = url
    link.click()
  }

  const theme = THEMES[i % THEMES.length]

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Your chat Wrap" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0b0c]/95 px-3 py-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex w-[min(calc(80dvh*9/16),calc(100vw-24px),440px)] flex-col">
        <div className="mb-3 flex gap-1.5" aria-hidden>
          {slides.map((_, k) => (
            <div key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
              <div
                ref={(el) => {
                  bars.current[k] = el
                }}
                className="h-full origin-left bg-white"
                style={{ transform: `scaleX(${k < i ? 1 : 0})` }}
              />
            </div>
          ))}
        </div>

        <div
          ref={card}
          className="relative aspect-[9/16] w-full overflow-hidden rounded-[28px] shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] [container-type:inline-size] select-none"
          onPointerDown={() => setPaused(true)}
          onPointerUp={(e) => {
            setPaused(false)
            const r = e.currentTarget.getBoundingClientRect()
            if (e.clientX - r.left < r.width * 0.3) prev()
            else next()
          }}
          onPointerLeave={() => setPaused(false)}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={i}
              className="absolute inset-0"
              initial={reduce ? false : { opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              <Card theme={theme} kicker={slides[i].kicker} i={i}>
                {slides[i].body(theme)}
              </Card>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-4 flex items-center justify-between text-white">
          <button onClick={prev} disabled={i === 0} className="rounded-full p-2.5 hover:bg-white/10 disabled:opacity-30" aria-label="Previous card">
            <ChevronLeft />
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => setPaused((p) => !p)} className="rounded-full p-2.5 hover:bg-white/10" aria-label={paused ? 'Play' : 'Pause'}>
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            <button onClick={() => setMuted((m) => !m)} className="rounded-full p-2.5 hover:bg-white/10" aria-label={muted ? 'Play music' : 'Mute music'} aria-pressed={!muted} title={muted ? 'Music off (M)' : 'Music on (M)'}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button onClick={save} className="btn !bg-white !py-2 !text-[14px] !text-[#121212]">
              <Download size={16} /> Save this card
            </button>
          </div>
          <button onClick={next} disabled={i === n - 1} className="rounded-full p-2.5 hover:bg-white/10 disabled:opacity-30" aria-label="Next card">
            <ChevronRight />
          </button>
        </div>
        <p className="mt-1 text-center text-[12px] text-white/50">
          {i + 1} of {n}. Hold to pause, tap the sides to move, M for music.
        </p>
      </div>
      <button onClick={onClose} className="absolute top-4 right-4 rounded-full bg-white p-2 text-[#121212]" aria-label="Close Wrap">
        <X size={20} />
      </button>
    </motion.div>
  )
}
