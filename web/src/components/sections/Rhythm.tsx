import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ChatLine } from '../../lib/ai/transcript'
import { byHour } from '../../lib/analysis/explore'
import type { Analysis } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate, fmtDuration, hourLabel, pct } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { axisStyle, EChart } from '../EChart'
import { Chapter, CountUp, Reveal } from '../chapter'
import { TaggedText } from '../TaggedText'

/** YYYY-MM-DD in local time (toISOString would shift to UTC and break the keys). */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** A word for the part of the day, shown under the hour on the clock. */
function timeOfDay(h: number): string {
  if (h < 5) return 'late night'
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  if (h < 21) return 'evening'
  return 'night'
}

export function Rhythm({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const hours = useMemo(() => byHour(lines), [lines])
  const peakHour = hours.reduce((best, s, h) => (s.total > hours[best].total ? h : best), 0)
  const [hour, setHour] = useState(peakHour)
  // The knob's angle keeps counting past 360, so 11 PM to midnight turns forward one step, not back round the dial.
  const [handAngle, setHandAngle] = useState(peakHour * 15)
  const choose = (h: number) => {
    setHour(h)
    setHandAngle((a) => a + ((((h * 15 - a) % 360) + 540) % 360) - 180)
  }
  const clock = useRef<SVGSVGElement>(null)
  const max = Math.max(1, ...hours.map((s) => s.total))
  const totalMsgs = hours.reduce((s, x) => s + x.total, 0)

  let peak = { d: 0, v: -1 }
  a.heatmap.forEach((row, d) => {
    const v = row.reduce((x, y) => x + y, 0)
    if (v > peak.v) peak = { d, v }
  })
  const night = hours.slice(0, 5).reduce((s, x) => s + x.total, 0) / Math.max(1, totalMsgs)

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = clock.current!.getBoundingClientRect()
    const angle = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2))
    const h = Math.round((((angle * 180) / Math.PI + 90 + 360) % 360) / 15) % 24
    if (h !== hour) choose(h)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') choose((hour + 1) % 24)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') choose((hour + 23) % 24)
  }

  const R0 = 58
  const R1 = 128
  const slot = hours[hour]

  const timeline = useMemo(() => {
    const weekly = a.meta.spanDays > 120
    const map = new Map<string, Record<string, number>>()
    for (const d of a.daily) {
      let key = d.date
      if (weekly) {
        const dt = new Date(`${d.date}T00:00:00`)
        dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7))
        key = localDay(dt)
      }
      const row = map.get(key) ?? {}
      for (const [k, c] of Object.entries(d.counts)) row[k] = (row[k] ?? 0) + c
      map.set(key, row)
    }
    const keys = [...map.keys()].sort()
    const out: { key: string; row: Record<string, number> }[] = []
    if (keys.length) {
      const cur = new Date(`${keys[0]}T00:00:00`)
      const end = new Date(`${keys[keys.length - 1]}T00:00:00`)
      while (cur <= end) {
        const k = localDay(cur)
        out.push({ key: k, row: map.get(k) ?? {} })
        cur.setDate(cur.getDate() + (weekly ? 7 : 1))
      }
    }
    return {
      weekly,
      option: {
        grid: { left: 40, right: 12, top: 36, bottom: 30 },
        legend: {
          top: 0,
          left: 0,
          icon: 'roundRect',
          itemWidth: 12,
          itemHeight: 4,
        },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'line', lineStyle: { color: p.ink3 } },
        },
        xAxis: {
          type: 'category',
          data: out.map((o) => o.key),
          boundaryGap: false,
          ...axisStyle(p),
          splitLine: { show: false },
          axisLabel: {
            ...axisStyle(p).axisLabel,
            formatter: (v: string) => fmtDate(v, { month: 'short', year: '2-digit' }),
          },
        },
        yAxis: { type: 'value', ...axisStyle(p) },
        series: people.slice(0, 7).map((x) => ({
          name: name(x),
          type: 'line',
          stack: 'all',
          smooth: 0.3,
          symbol: 'none',
          color: colorOf(p, people, x),
          lineStyle: { width: 0 },
          areaStyle: { color: colorOf(p, people, x), opacity: 0.9 },
          emphasis: { focus: 'series' },
          data: out.map((o) => o.row[x] ?? 0),
        })),
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, p])

  const heat = useMemo(() => {
    const data: [number, number, number][] = []
    let m = 0
    a.heatmap.forEach((row, d) =>
      row.forEach((v, h) => {
        data.push([h, d, v])
        m = Math.max(m, v)
      }),
    )
    return {
      grid: { left: 44, right: 12, top: 8, bottom: 56 },
      tooltip: {
        formatter: (x: { value: [number, number, number] }) => `${DAYS[x.value[1]]}, ${hourLabel(x.value[0])}<br/><b>${fmt(x.value[2])}</b> messages`,
      },
      xAxis: {
        type: 'category',
        data: Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? hourLabel(h) : '')),
        ...axisStyle(p),
        splitLine: { show: false },
        axisLine: { show: false },
      },
      yAxis: {
        type: 'category',
        data: DAYS.map((d) => d.slice(0, 3)),
        inverse: true,
        ...axisStyle(p),
        splitLine: { show: false },
        axisLine: { show: false },
      },
      visualMap: {
        min: 0,
        max: Math.max(1, m),
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 140,
        inRange: { color: p.seq },
        textStyle: { color: p.ink3, fontSize: 12 },
        text: ['More', 'Fewer'],
      },
      series: [
        {
          type: 'heatmap',
          data,
          itemStyle: {
            borderColor: p.surface,
            borderWidth: 2,
            borderRadius: 4,
          },
        },
      ],
    }
  }, [a, p])

  const top = a.silences[0]

  return (
    <Chapter
      id="rhythm"
      n={2}
      tint="night"
      kicker="When the chat comes alive"
      title="Rhythm"
      narration={
        <>
          This chat comes alive on <strong>{DAYS[peak.d]}s</strong>, and the busiest hour is <strong>{hourLabel(peakHour)}</strong>.
          {night > 0.08 ? ` ${pct(night)} of messages arrive after midnight.` : ''} Drag the clock to walk through a day.
        </>
      }
    >
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="relative mx-auto aspect-square w-full max-w-[420px]">
          <svg
            ref={clock}
            viewBox="-200 -200 400 400"
            className="relative h-full w-full cursor-grab touch-none overflow-visible select-none focus-visible:outline-none active:cursor-grabbing"
            role="slider"
            tabIndex={0}
            aria-label="Hour of day"
            aria-valuemin={0}
            aria-valuemax={23}
            aria-valuenow={hour}
            aria-valuetext={`${hourLabel(hour)}, ${slot.total} messages`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              ;(e.target as Element).setPointerCapture?.(e.pointerId)
              pick(e)
            }}
            onPointerMove={(e) => e.buttons && pick(e)}
          >
            <defs>
              <radialGradient id="dial-face" cx="36%" cy="28%" r="80%">
                <stop offset="0" stopColor="#2c3c80" />
                <stop offset="0.55" stopColor="#1a2457" />
                <stop offset="1" stopColor="#0d1434" />
              </radialGradient>
              <radialGradient id="dial-bezel" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="186">
                <stop offset="0.9" stopColor="#0b1130" />
                <stop offset="0.95" stopColor="#3a4a8f" />
                <stop offset="1" stopColor="#0b1130" />
              </radialGradient>
              <radialGradient id="dial-knob" cx="35%" cy="28%" r="80%">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.6" stopColor="#f1f0f6" />
                <stop offset="1" stopColor="#c9c8d8" />
              </radialGradient>
              <filter id="dial-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#000" floodOpacity="0.45" />
              </filter>
            </defs>

            {/* Raised clay face with a bezel */}
            <circle r={180} fill="url(#dial-face)" filter="url(#dial-shadow)" />
            <circle r={180} fill="none" stroke="url(#dial-bezel)" strokeWidth={12} />
            <path d="M -150 -40 A 156 156 0 0 1 -40 -150" fill="none" stroke="white" strokeOpacity={0.14} strokeWidth={5} strokeLinecap="round" />

            {/* Day and night band: 6 AM to 6 PM warm, the rest cool */}
            <path d="M 162 0 A 162 162 0 0 1 -162 0" fill="none" stroke="#ffc83d" strokeOpacity={0.35} strokeWidth={3} />
            <path d="M -162 0 A 162 162 0 0 1 162 0" fill="none" stroke="#8ea7ff" strokeOpacity={0.3} strokeWidth={3} />

            {/* Selected hour: a soft wedge behind its bar */}
            <motion.g initial={false} animate={{ rotate: handAngle }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 180, damping: 22 }}>
              <circle r={172} fill="none" />
              <path
                d={`M 0 0 L ${Math.cos(-Math.PI / 2 - 0.13) * 136} ${Math.sin(-Math.PI / 2 - 0.13) * 136} A 136 136 0 0 1 ${Math.cos(-Math.PI / 2 + 0.13) * 136} ${Math.sin(-Math.PI / 2 + 0.13) * 136} Z`}
                fill="white"
                fillOpacity={0.07}
              />
            </motion.g>

            {/* Hour dots and labels */}
            {Array.from({ length: 24 }, (_, h) => {
              const ang = (h / 24) * Math.PI * 2 - Math.PI / 2
              const major = h % 6 === 0
              return (
                <g key={h}>
                  <circle cx={Math.cos(ang) * 168} cy={Math.sin(ang) * 168} r={major ? 2.6 : 1.4} fill="white" fillOpacity={h === hour ? 1 : major ? 0.7 : 0.35} />
                  {major && (
                    <text x={Math.cos(ang) * 150} y={Math.sin(ang) * 150} textAnchor="middle" dominantBaseline="central" fontSize="12" fontWeight="600" fill="white" fillOpacity={0.6}>
                      {h === 0 ? '12 AM' : h === 6 ? '6 AM' : h === 12 ? '12 PM' : '6 PM'}
                    </text>
                  )}
                </g>
              )
            })}

            {hours.map((s, h) => {
              const ang = (h / 24) * Math.PI * 2 - Math.PI / 2
              const len = (s.total / max) * (R1 - R0)
              let r = R0
              const segs = people.map((x) => {
                const l = ((s.byPerson[x] ?? 0) / Math.max(1, s.total)) * len
                const seg = { x, r0: r, r1: r + l }
                r += l
                return seg
              })
              return (
                <g key={h} opacity={h === hour ? 1 : 0.5} style={{ transition: 'opacity 250ms' }}>
                  {segs.map((g) =>
                    g.r1 - g.r0 > 0.5 ? (
                      <motion.line
                        key={g.x}
                        x1={Math.cos(ang) * g.r0}
                        y1={Math.sin(ang) * g.r0}
                        initial={
                          reduce
                            ? false
                            : {
                                x2: Math.cos(ang) * g.r0,
                                y2: Math.sin(ang) * g.r0,
                              }
                        }
                        whileInView={{
                          x2: Math.cos(ang) * g.r1,
                          y2: Math.sin(ang) * g.r1,
                        }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.8, delay: h * 0.02 }}
                        stroke={colorOf(p, people, g.x)}
                        strokeWidth={8}
                        strokeLinecap="round"
                      />
                    ) : null,
                  )}
                </g>
              )
            })}
            {/* Knob on the outer track: rotates the short way round to the chosen hour */}
            <motion.g initial={false} animate={{ rotate: handAngle }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 180, damping: 22 }}>
              {/* invisible circle centres the bounding box, so rotation pivots on the dial centre */}
              <circle r={172} fill="none" />
              <circle cy={-168} r={10} fill="#d4ef3f" stroke="white" strokeWidth={3} />
            </motion.g>
            {/* Centre: a white clay button with the hour */}
            <circle r={R0 - 6} fill="url(#dial-knob)" filter="url(#dial-shadow)" />
            <text y={-5} textAnchor="middle" fontSize="21" fontWeight="700" fill="#121212" style={{ fontFamily: 'var(--font-display)' }}>
              {hourLabel(hour)}
            </text>
            <text y={15} textAnchor="middle" fontSize="11.5" fontWeight="500" fill="#121212" fillOpacity={0.6}>
              {fmt(slot.total)} msgs · {timeOfDay(hour)}
            </text>
          </svg>
        </div>

        <div aria-live="polite">
          <div className="text-on-night/60 text-[14px]">Around {hourLabel(hour)}</div>
          <div className="display-tall mt-1 text-[clamp(2.4rem,5vw,3.6rem)]">{pct(slot.total / Math.max(1, totalMsgs), 1)} of all messages</div>
          <ul className="mt-5 space-y-2">
            {people.slice(0, 7).map((x) => {
              const v = slot.byPerson[x] ?? 0
              return (
                <li key={x} className="flex items-center gap-3 text-[14px]">
                  <span className="w-20 truncate">{name(x)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                    <motion.span
                      className="block h-full origin-left rounded-full"
                      style={{ background: colorOf(p, people, x) }}
                      initial={false}
                      animate={{ scaleX: v / Math.max(1, slot.total) }}
                      transition={{ duration: 0.35 }}
                    />
                  </span>
                  <span className="numeral w-10 text-right">{v}</span>
                </li>
              )
            })}
          </ul>
          <div className="mt-6 space-y-2">
            <AnimatePresence mode="popLayout">
              {slot.samples.slice(0, 3).map((l) => (
                <motion.div
                  key={`${hour}-${l.ts}`}
                  layout
                  initial={reduce ? false : { opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="max-w-[90%] rounded-[16px] rounded-bl-md bg-white/10 px-3.5 py-2 text-[14px]"
                >
                  <span className="mb-0.5 block text-[12px] font-semibold" style={{ color: colorOf(p, people, l.author) }}>
                    {name(l.author)} ·{' '}
                    {new Date(l.ts).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: '2-digit',
                    })}
                  </span>
                  <TaggedText text={l.text} />
                </motion.div>
              ))}
            </AnimatePresence>
            {slot.samples.length === 0 && <p className="text-on-night/60 text-[14px]">Hardly anyone writes at this hour.</p>}
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-8 sm:grid-cols-3">
        {[
          {
            v: a.streak.days,
            unit: 'days',
            label: 'Longest daily streak',
            sub: a.streak.days > 1 ? `${fmtDate(a.streak.from)} to ${fmtDate(a.streak.to)}` : '',
          },
          {
            v: a.busiestDay.count,
            unit: 'messages',
            label: 'On the busiest day',
            sub: fmtDate(a.busiestDay.date, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
          },
          {
            v: top ? Math.round(top.ms / 86_400_000) : 0,
            unit: 'days',
            label: 'Longest silence',
            sub: top ? `Broken by ${name(top.brokenBy)} on ${fmtDate(top.to)}` : 'Never more than a day apart',
          },
        ].map((f, i) => (
          <Reveal key={f.label} delay={i * 0.08}>
            <div className="text-on-night/60 text-[14px]">{f.label}</div>
            <div className="numeral mt-1 text-[3rem] leading-none font-semibold">
              <CountUp value={f.v} /> <span className="text-[1.2rem] font-normal opacity-70">{f.unit}</span>
            </div>
            <div className="text-on-night/60 mt-1 text-[13px]">{f.sub}</div>
          </Reveal>
        ))}
      </div>

      <div className="mt-12 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card text-ink p-5">
          <h3 className="text-[16px] font-semibold">Messages per {timeline.weekly ? 'week' : 'day'}</h3>
          <p className="text-ink-3 text-[13px]">Stacked by person. Hover for exact counts.</p>
          <EChart option={timeline.option} height={260} label="Messages over time, stacked by person" />
        </div>
        <div className="card text-ink p-5">
          <h3 className="text-[16px] font-semibold">The week at a glance</h3>
          <p className="text-ink-3 text-[13px]">Messages by weekday and hour</p>
          <EChart option={heat} height={260} label="Heatmap of messages by weekday and hour" />
        </div>
      </div>
      <p className="sr-only">Typical reply times: {a.people.map((x) => `${name(x.name)} ${fmtDuration(x.replyMedianMs)}`).join(', ')}</p>
    </Chapter>
  )
}
