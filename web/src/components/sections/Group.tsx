import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { BookOpen, CircleHelp, DoorClosed, Flame, HeartPulse, Image, Moon, Network, PartyPopper, Sunrise, Zap, type LucideIcon } from 'lucide-react'
import type { ChatLine } from '../../lib/ai/transcript'
import { linesBetween } from '../../lib/analysis/explore'
import type { Analysis, Burst } from '../../lib/analysis/types'
import { colorOf, displayName, fmt, fmtDate, inkOn } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { axisStyle, EChart } from '../EChart'
import { Chapter, CountUp, Reveal } from '../chapter'
import { MessageSheet } from '../MessageSheet'
import { Term } from '../ui'

const ICONS: Record<string, LucideIcon> = {
  flame: Flame,
  'heart-pulse': HeartPulse,
  moon: Moon,
  sunrise: Sunrise,
  image: Image,
  'party-popper': PartyPopper,
  'circle-help': CircleHelp,
  'book-open': BookOpen,
  zap: Zap,
  'door-closed': DoorClosed,
  network: Network,
}

export function Group({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const g = a.group!
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const [burst, setBurst] = useState<Burst | null>(null)
  const spark = g.roles.find((r) => r.id === 'spark')
  const glue = g.roles.find((r) => r.id === 'glue')

  const graph = useMemo(() => {
    const maxMsgs = Math.max(...a.people.map((x) => x.messages))
    const pairW = new Map<string, number>()
    for (const e of g.edges) {
      const k = [e.from, e.to].sort().join('\u0000')
      pairW.set(k, (pairW.get(k) ?? 0) + e.weight)
    }
    const maxW = Math.max(1, ...pairW.values())
    // Crowded groups get smaller nodes and labels cut short with an ellipsis (the tooltip has the full name).
    const crowded = a.people.length > 6
    return {
      tooltip: {
        confine: true,
        formatter: (x: { dataType: string; data: { name?: string; value: number; source?: string; target?: string } }) =>
          x.dataType === 'edge' ? `${x.data.source} ↔ ${x.data.target}<br/><b>${fmt(x.data.value)}</b> back-and-forths` : `${x.data.name}<br/><b>${fmt(x.data.value)}</b> messages`,
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          // Fill the card: small margins, more push between nodes, weaker pull to the centre.
          left: 24,
          right: 24,
          top: 20,
          bottom: 36,
          force: { repulsion: crowded ? 1300 : 2200, edgeLength: crowded ? [90, 210] : [160, 290], gravity: 0.03, layoutAnimation: true },
          draggable: true,
          roam: false,
          label: {
            show: true,
            position: 'bottom',
            distance: 6,
            color: p.ink,
            fontSize: crowded ? 12 : 14,
            fontWeight: 600,
            fontFamily: 'Figtree Variable, Mukta Vaani, system-ui, sans-serif',
            width: crowded ? 70 : 120,
            overflow: 'truncate',
            ellipsis: '…',
          },
          labelLayout: { hideOverlap: false, moveOverlap: 'shiftY' },
          lineStyle: { color: p.ink3, curveness: 0.15 },
          emphasis: { focus: 'adjacency', lineStyle: { color: p.ink, width: 4 } },
          data: a.people.map((x) => ({
            name: name(x.name),
            value: x.messages,
            symbolSize: (crowded ? 22 : 30) + (crowded ? 34 : 48) * Math.sqrt(x.messages / maxMsgs),
            itemStyle: { color: colorOf(p, people, x.name), borderColor: p.surface, borderWidth: 3 },
          })),
          links: [...pairW.entries()].map(([k, w]) => {
            const [s, t] = k.split('\u0000')
            return { source: name(s), target: name(t), value: w, lineStyle: { width: 1 + 10 * (w / maxW), opacity: 0.2 + 0.6 * (w / maxW) } }
          }),
        },
      ],
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, p])

  const spread = useMemo(
    () => ({
      grid: { left: 30, right: 8, top: 10, bottom: 24 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle(p), splitLine: { show: false } },
      yAxis: { type: 'value', min: 0, max: 100, ...axisStyle(p) },
      series: [{ name: 'Participation spread', type: 'line', smooth: 0.3, symbolSize: 7, lineStyle: { width: 2, color: p.ink }, itemStyle: { color: p.ink }, data: a.monthly.map((m) => Math.round((m.gini ?? 0) * 100)) }],
    }),
    [a, p],
  )

  const pairs = g.pairs.filter((x) => x.interactions >= 10).slice(0, 3)
  const spreadNow = Math.round(g.gini * 100)
  const allShown = revealed.size === g.roles.length

  return (
    <Chapter
      id="dynamics"
      n={5}
      title="The group"
      kicker="Who plays which part"
      tint="blush"
      narration={
        <>
          {spark ? (
            <>
              <strong>{name(spark.person)}</strong> gets the conversation going
            </>
          ) : (
            'Everyone gets conversations going'
          )}
          {glue ? (
            <>
              {' '}
              and <strong>{name(glue.person)}</strong> keeps everyone talking
            </>
          ) : null}
          . Can you guess who earned the other roles? Tap a card to find out.
        </>
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-ink-3 text-[14px]">
          {revealed.size} of {g.roles.length} revealed
        </span>
        <button onClick={() => setRevealed(allShown ? new Set() : new Set(g.roles.map((r) => r.id)))} className="text-en text-[14px] font-medium underline-offset-4 hover:underline">
          {allShown ? 'Hide all' : 'Reveal all'}
        </button>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {g.roles.map((r, i) => {
          const Icon = ICONS[r.icon] ?? Flame
          const open = revealed.has(r.id)
          const c = colorOf(p, people, r.person)
          return (
            <li key={r.id}>
              <motion.button
                onClick={() => setRevealed((s) => new Set(s.has(r.id) ? [...s].filter((x) => x !== r.id) : [...s, r.id]))}
                className="relative block h-[176px] w-full text-left [perspective:1000px]"
                initial={reduce ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                aria-label={open ? `${r.title}: ${name(r.person)}, ${r.value}` : `${r.title}. Tap to reveal who`}
              >
                <motion.div className="relative h-full w-full [transform-style:preserve-3d]" animate={{ rotateY: open ? 180 : 0 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 16 }}>
                  <div className="card absolute inset-0 flex flex-col justify-between p-4 [backface-visibility:hidden]">
                    <Icon size={26} strokeWidth={1.6} className="text-ink-2" />
                    <div>
                      <div className="display text-[21px] font-semibold">{r.title}</div>
                      <p className="text-ink-3 mt-1 text-[12.5px] leading-snug">{r.description}</p>
                    </div>
                  </div>
                  <div className="absolute inset-0 flex flex-col justify-between rounded-[22px] p-4 [backface-visibility:hidden] [transform:rotateY(180deg)]" style={{ background: c, color: inkOn(c) }}>
                    <span className="text-[13px] opacity-85">{r.title}</span>
                    <div>
                      <div className="display-tall text-[34px]">{name(r.person)}</div>
                      <div className="text-[14px] opacity-90">{r.value}</div>
                    </div>
                  </div>
                </motion.div>
              </motion.button>
            </li>
          )
        })}
      </ul>

      <div className="mt-12 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="card flex flex-col p-5">
          <h3 className="text-[17px] font-semibold">Who talks to whom</h3>
          <p className="text-ink-3 text-[13px]">Thicker lines, more back-and-forth. Drag the people around; hover to isolate.</p>
          {/* The chart takes all the height the card has, so the network gets as much room as possible. */}
          <div className="-mx-3 -mb-3 mt-2 min-h-[400px] flex-1">
            <EChart option={graph} height="100%" label="Network of who replies to whom" />
          </div>
        </div>
        <div className="space-y-5">
          <div className="card p-5">
            <h3 className="text-[17px] font-semibold">
              Closest pairs by <Term k="affinity" />
            </h3>
            <ol className="mt-4 space-y-4">
              {pairs.map((x, i) => (
                <Reveal key={`${x.a}-${x.b}`} delay={i * 0.08}>
                  <li className="flex items-center justify-between gap-3">
                    <span className="flex items-center">
                      {[x.a, x.b].map((n, j) => (
                        <span key={n} className={`display-wide border-surface grid size-9 place-items-center rounded-full border-2 text-[13px] font-bold ${j ? '-ml-2' : ''}`} style={{ background: colorOf(p, people, n), color: inkOn(colorOf(p, people, n)) }}>
                          {name(n).slice(0, 1)}
                        </span>
                      ))}
                      <span className="ml-3 text-[15px] font-medium">
                        {name(x.a)} & {name(x.b)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="numeral text-[1.6rem] font-semibold">{x.affinity.toFixed(2)}×</span>
                      <span className="text-ink-3 block text-[12px]">{fmt(x.interactions)} replies</span>
                    </span>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
          <div className="card p-5">
            <h3 className="text-[17px] font-semibold">
              <Term k="spread" />
            </h3>
            <div className="numeral mt-2 text-[2.6rem] leading-none font-semibold">
              <CountUp value={spreadNow} />
              <span className="text-ink-3 text-[1.2rem]">/100</span>
            </div>
            <p className="text-ink-2 mt-2 text-[15px]">{spreadNow < 20 ? 'Talking is shared almost evenly.' : spreadNow < 40 ? 'A few voices lead, but everyone chips in.' : 'A small number of people carry the chat.'}</p>
            {a.monthly.length >= 3 && <EChart option={spread} height={110} label="Participation spread by month" />}
          </div>
        </div>
      </div>

      {g.bursts.length > 0 && (
        <div className="mt-12">
          <h3 className="text-[17px] font-semibold">When everyone talked at once</h3>
          <p className="text-ink-3 text-[13px]">The busiest 10-minute stretches. Open one to read it.</p>
          <ol className="mt-5 grid gap-5 md:grid-cols-3">
            {g.bursts.slice(0, 3).map((b, i) => (
              <Reveal key={b.start} delay={i * 0.08}>
                <button onClick={() => setBurst(b)} className="card block w-full p-5 text-left transition-transform duration-200 hover:-translate-y-1">
                  <div className="numeral text-[2.2rem] leading-none font-semibold">
                    <CountUp value={b.count} /> msgs
                  </div>
                  <div className="text-ink-2 mt-1 text-[14px]">{fmtDate(b.start, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>
                  <div className="mt-3 flex -space-x-2">
                    {b.participants.map((n) => (
                      <span key={n} className="border-surface size-6 rounded-full border-2" style={{ background: colorOf(p, people, n) }} title={name(n)} />
                    ))}
                  </div>
                  <p className="text-ink-2 mt-3 line-clamp-2 text-[14px]">“{b.preview[0]?.text ?? '…'}”</p>
                  <span className="text-en mt-3 block text-[14px] font-medium">Read the burst</span>
                </button>
              </Reveal>
            ))}
          </ol>
        </div>
      )}

      <MessageSheet
        open={!!burst}
        onClose={() => setBurst(null)}
        title={burst ? `${fmt(burst.count)} messages in 10 minutes` : ''}
        note={burst ? fmtDate(burst.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : undefined}
        lines={burst ? linesBetween(lines, burst.start, burst.end) : []}
        people={people}
        selfName={a.meta.selfName}
      />
    </Chapter>
  )
}
