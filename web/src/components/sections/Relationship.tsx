import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { RotateCcw } from 'lucide-react'
import type { Analysis } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate, fmtDuration, inkOn, pct } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { axisStyle, EChart } from '../EChart'
import { Chapter, CountUp, Reveal } from '../chapter'
import { Term } from '../ui'

export function Relationship({ a }: { a: Analysis }) {
  const p = usePalette()
  const r = a.personal!
  const [x, y] = r.pair
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const cx = colorOf(p, people, x)
  const cy = colorOf(p, people, y)
  const px = a.people.find((q) => q.name === x)!
  const py = a.people.find((q) => q.name === y)!
  const starter = r.initiatorShare[x] >= 0.5 ? x : y
  const fast = (px.replyMedianMs ?? Infinity) <= (py.replyMedianMs ?? Infinity) ? px : py
  const slow = fast === px ? py : px
  const sync = Math.round(r.styleSync * 100)
  const syncTrend = a.monthly.filter((m) => m.styleSync !== null)

  const syncOption = useMemo(
    () => ({
      grid: { left: 30, right: 8, top: 10, bottom: 24 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: syncTrend.map((m) => m.month), ...axisStyle(p), splitLine: { show: false } },
      yAxis: { type: 'value', min: 40, max: 100, ...axisStyle(p) },
      series: [{ name: 'Style sync', type: 'line', smooth: 0.3, symbolSize: 7, lineStyle: { width: 2, color: p.ink }, itemStyle: { color: p.ink }, data: syncTrend.map((m) => Math.round((m.styleSync ?? 0) * 100)) }],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a, p],
  )

  return (
    <Chapter
      id="dynamics"
      n={5}
      title={`${name(x)} & ${name(y)}`}
      kicker="Who reaches out, who replies"
      tint="blush"
      narration={
        <>
          <strong>{name(starter)}</strong> starts {pct(r.initiatorShare[starter])} of your conversations, and <strong>{name(fast.name)}</strong> usually replies first: {fmtDuration(fast.replyMedianMs)} against{' '}
          {fmtDuration(slow.replyMedianMs)}.
        </>
      }
    >
      <div className="flex items-center justify-between text-[15px] font-semibold">
        <span className="flex items-center gap-2">
          <Avatar n={name(x)} c={cx} /> {name(x)}
        </span>
        <span className="text-ink-3 text-[13px] font-normal">
          <Term k="effort">Effort tug-of-war</Term>
        </span>
        <span className="flex items-center gap-2">
          {name(y)} <Avatar n={name(y)} c={cy} />
        </span>
      </div>
      <div className="mt-5 space-y-6">
        {r.effort.map((e, i) => (
          <Rope key={e.metric} label={e.metric} left={e.values[x]} cl={cx} cr={cy} delay={i * 0.1} />
        ))}
      </div>

      <div className="mt-14 grid gap-5 lg:grid-cols-2">
        <ReplyRace a={a} />
        <div className="card p-6">
          <h3 className="text-[17px] font-semibold">
            <Term k="sync" />
          </h3>
          <Dial value={sync} />
          <p className="text-ink-2 -mt-2 text-center text-[15px]">{sync >= 85 ? 'You write remarkably alike.' : sync >= 75 ? 'Your styles are closely in step.' : 'You each have a distinct way of writing.'}</p>
          {syncTrend.length >= 3 && <EChart option={syncOption} height={120} label="Style sync by month" />}
        </div>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { k: 'echo' as const, vx: r.echoRate[x], vy: r.echoRate[y] },
          { k: 'follow' as const, vx: r.languageFollow[x], vy: r.languageFollow[y] },
          { k: 'double' as const, vx: r.doubleTextRate[x], vy: r.doubleTextRate[y] },
          { k: null, label: 'Night messages', vx: px.nightShare, vy: py.nightShare },
        ].map((m, i) => (
          <Reveal key={i} delay={i * 0.06} className="card p-5">
            <div className="text-[15px] font-semibold">{m.k ? <Term k={m.k} /> : m.label}</div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[
                [x, m.vx, cx],
                [y, m.vy, cy],
              ].map(([n, v, c]) => (
                <div key={n as string}>
                  <div className="numeral text-[1.9rem] leading-none font-semibold">
                    <CountUp value={(v as number) * 100} format={(z) => `${Math.round(z)}%`} />
                  </div>
                  <div className="text-ink-2 mt-1 flex items-center gap-1.5 text-[13px]">
                    <span className="size-2 rounded-full" style={{ background: c as string }} />
                    {name(n as string)}
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Reveal className="card p-6">
          <h3 className="text-[17px] font-semibold">
            <Term k="support" />
          </h3>
          {r.support.moments === 0 ? (
            <p className="text-ink-2 mt-3 text-[15px]">No clearly low moments found in this chat.</p>
          ) : (
            <>
              <div className="numeral mt-3 text-[2.6rem] leading-none font-semibold">
                <CountUp value={r.support.moments} />
              </div>
              <p className="text-ink-2 mt-2 text-[15px]">
                times one of you sounded low. The other replied in a typical {fmtDuration(r.support.medianResponseMs)}, and {pct(r.support.warmShare)} of those replies were warm or upbeat.
              </p>
            </>
          )}
        </Reveal>
        <Reveal delay={0.06} className="card p-6">
          <h3 className="text-[17px] font-semibold">
            <Term k="wait" />
          </h3>
          {r.ghostGap ? (
            <>
              <div className="numeral mt-3 text-[2.6rem] leading-none font-semibold">{fmtDuration(r.ghostGap.ms)}</div>
              <p className="text-ink-2 mt-2 text-[15px]">
                {name(r.ghostGap.waiter)} waited for {name(r.ghostGap.replier)}, starting {fmtDate(r.ghostGap.from)}.
              </p>
            </>
          ) : (
            <p className="text-ink-2 mt-3">Nobody was kept waiting.</p>
          )}
        </Reveal>
        <Reveal delay={0.12} className="card p-6">
          <h3 className="text-[17px] font-semibold">The longest conversation</h3>
          {r.longestConversation && (
            <>
              <div className="numeral mt-3 text-[2.6rem] leading-none font-semibold">
                <CountUp value={r.longestConversation.messages} /> msgs
              </div>
              <p className="text-ink-2 mt-2 text-[15px]">
                on {fmtDate(r.longestConversation.start)}, over {fmtDuration(r.longestConversation.end - r.longestConversation.start)}
                {r.longestConversation.keywords.length > 0 && <>, mostly about {r.longestConversation.keywords.slice(0, 3).join(', ')}</>}.
              </p>
            </>
          )}
          {r.calls > 0 && <p className="text-ink-3 mt-3 text-[14px]">Plus {fmt(r.calls)} calls logged in the chat.</p>}
        </Reveal>
      </div>
    </Chapter>
  )
}

function Avatar({ n, c }: { n: string; c: string }) {
  return (
    <span className="display-wide grid size-8 place-items-center rounded-full text-[13px] font-bold" style={{ background: c, color: inkOn(c) }} aria-hidden>
      {n.slice(0, 1)}
    </span>
  )
}

/** A rope between the two people; the knot slides towards whoever puts in more. */
function Rope({ label, left, cl, cr, delay }: { label: string; left: number; cl: string; cr: string; delay: number }) {
  const reduce = useReducedMotion()
  const l = Math.round(left * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between text-[14px]">
        <span className="numeral font-semibold">{l}%</span>
        <span className="text-ink-2">{label}</span>
        <span className="numeral font-semibold">{100 - l}%</span>
      </div>
      <div className="relative mt-2 h-4" role="img" aria-label={`${label}: ${l}% versus ${100 - l}%`}>
        <div className="absolute inset-y-[6px] right-0 left-0 overflow-hidden rounded-full" style={{ background: cr }}>
          <motion.div
            className="h-full w-full origin-left"
            style={{ background: cl }}
            initial={reduce ? false : { scaleX: 0.5 }}
            whileInView={{ scaleX: l / 100 }}
            viewport={{ once: true }}
            transition={{ type: 'spring', stiffness: 60, damping: 14, delay }}
          />
        </div>
        <div className="bg-line absolute top-0 left-1/2 h-full w-px" aria-hidden />
        {/* The knot rides on a full-width layer, so moving it is a pure transform. */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          initial={reduce ? false : { x: '0%' }}
          whileInView={{ x: `${l - 50}%` }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 60, damping: 14, delay }}
        >
          <span className="border-surface bg-ink absolute top-1/2 left-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]" />
        </motion.div>
      </div>
    </div>
  )
}

/** Two runners; each crosses the line in proportion to their typical reply time. */
function ReplyRace({ a }: { a: Analysis }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const [run, setRun] = useState(0)
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const racers = a.people.filter((q) => q.replyMedianMs !== null)
  const slowest = Math.max(1, ...racers.map((q) => q.replyMedianMs!))
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-semibold">
          <Term k="rhythm">Reply race</Term>
        </h3>
        <button onClick={() => setRun((x) => x + 1)} className="text-ink-2 hover:text-ink flex items-center gap-1.5 text-[13px]">
          <RotateCcw size={13} /> Race again
        </button>
      </div>
      <p className="text-ink-3 text-[13px]">Typical time to answer inside a conversation</p>
      <div className="mt-6 space-y-6">
        {racers.map((q) => {
          const t = q.replyMedianMs! / slowest
          return (
            <div key={`${q.name}-${run}`}>
              <div className="flex justify-between text-[14px]">
                <span className="font-medium">{name(q.name)}</span>
                <span className="numeral font-semibold">{fmtDuration(q.replyMedianMs)}</span>
              </div>
              <div className="border-line relative mt-2 h-9 overflow-hidden border-b-2 border-dashed">
                <motion.div
                  className="absolute inset-0"
                  initial={reduce ? false : { x: '-92%' }}
                  whileInView={{ x: '0%' }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 + t * 2.4, ease: 'easeInOut' }}
                >
                  <span className="display-wide absolute right-0 bottom-1 grid size-8 place-items-center rounded-full text-[13px] font-bold" style={{ background: colorOf(p, people, q.name), color: inkOn(colorOf(p, people, q.name)) }}>
                    {name(q.name).slice(0, 1)}
                  </span>
                </motion.div>
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-ink-3 mt-4 text-[13px]">Slow days, 90th percentile: {racers.map((q) => `${name(q.name)} ${fmtDuration(q.replyP90Ms)}`).join(', ')}</p>
    </div>
  )
}

/** Semicircle gauge that sweeps to the value. */
function Dial({ value }: { value: number }) {
  const reduce = useReducedMotion()
  const r = 80
  const len = Math.PI * r
  return (
    <svg viewBox="-100 -95 200 110" className="mx-auto mt-2 w-full max-w-[260px]" role="img" aria-label={`Style sync ${value} out of 100`}>
      <path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`} fill="none" stroke="var(--color-wash)" strokeWidth={14} strokeLinecap="round" />
      <motion.path
        d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`}
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth={14}
        strokeLinecap="round"
        strokeDasharray={len}
        initial={reduce ? false : { strokeDashoffset: len }}
        whileInView={{ strokeDashoffset: len * (1 - value / 100) }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
      />
      <text y={-12} textAnchor="middle" fontSize="38" fontWeight="700" fill="var(--color-ink)" style={{ fontFamily: 'var(--font-display)' }}>
        {value}
      </text>
      <text y={8} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">
        out of 100
      </text>
    </svg>
  )
}
