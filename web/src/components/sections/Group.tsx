import { useMemo } from 'react'
import { BookOpen, CircleHelp, DoorClosed, Flame, HeartPulse, Image, Moon, Network, PartyPopper, Sunrise, Zap, type LucideIcon } from 'lucide-react'
import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, fmtDate, INK3, personColor } from '../../ui/theme'
import { axisStyle, EChart } from '../EChart'
import { Dot, Panel, Section, Term } from '../ui'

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

export function Group({ a }: { a: Analysis }) {
  const g = a.group!
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)

  const graph = useMemo(() => {
    const maxMsgs = Math.max(...a.people.map((p) => p.messages))
    const pairW = new Map<string, number>()
    for (const e of g.edges) {
      const k = [e.from, e.to].sort().join('\u0000')
      pairW.set(k, (pairW.get(k) ?? 0) + e.weight)
    }
    const maxW = Math.max(1, ...pairW.values())
    return {
      tooltip: {
        formatter: (p: { dataType: string; data: { name?: string; value: number; source?: string; target?: string } }) =>
          p.dataType === 'edge' ? `${p.data.source} ↔ ${p.data.target}<br/><b>${fmt(p.data.value)}</b> back-and-forths` : `${p.data.name}<br/><b>${fmt(p.data.value)}</b> messages`,
      },
      series: [
        {
          type: 'graph',
          layout: 'circular',
          circular: { rotateLabel: false },
          roam: false,
          label: { show: true, position: 'bottom', color: '#161a33', fontSize: 14, fontFamily: 'Mukta Vaani' },
          lineStyle: { color: INK3, curveness: 0.12 },
          emphasis: { focus: 'adjacency', lineStyle: { color: '#161a33' } },
          data: a.people.map((p) => ({
            name: name(p.name),
            value: p.messages,
            symbolSize: 22 + 38 * Math.sqrt(p.messages / maxMsgs),
            itemStyle: { color: personColor(people, p.name), borderColor: '#fff', borderWidth: 2 },
          })),
          links: [...pairW.entries()].map(([k, w]) => {
            const [s, t] = k.split('\u0000')
            return { source: name(s), target: name(t), value: w, lineStyle: { width: 1 + 9 * (w / maxW), opacity: 0.25 + 0.6 * (w / maxW) } }
          }),
        },
      ],
    }
  }, [a])

  const spread = useMemo(
    () => ({
      grid: { left: 34, right: 8, top: 10, bottom: 26 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle, splitLine: { show: false } },
      yAxis: { type: 'value', min: 0, max: 100, ...axisStyle },
      series: [{ name: 'Participation spread', type: 'line', smooth: 0.3, symbolSize: 7, lineStyle: { width: 2, color: '#161a33' }, itemStyle: { color: '#161a33' }, data: a.monthly.map((m) => Math.round((m.gini ?? 0) * 100)) }],
    }),
    [a],
  )

  const pairs = g.pairs.filter((p) => p.interactions >= 10).slice(0, 3)
  const spreadNow = Math.round(g.gini * 100)

  return (
    <Section id="dynamics" title="The group" lede="Everyone has a part to play. Roles are given to whoever stands out most on each habit.">
      <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {g.roles.map((r) => {
          const Icon = ICONS[r.icon] ?? Flame
          return (
            <li key={r.id} className="flex gap-4">
              <Icon aria-hidden size={26} strokeWidth={1.6} className="mt-1 shrink-0" style={{ color: personColor(people, r.person) }} />
              <div>
                <div className="display text-[22px] font-semibold">{r.title}</div>
                <div className="mt-0.5 flex items-center gap-2 text-[16px]">
                  <Dot color={personColor(people, r.person)} size={8} />
                  <span className="font-medium">{name(r.person)}</span>
                  <span className="text-ink-2">{r.value}</span>
                </div>
                <p className="text-ink-3 mt-1 text-[14px]">{r.description}</p>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="mt-12 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Who talks to whom" note="Line thickness is how often two people reply to each other">
          <EChart option={graph} height={360} label="Network of who replies to whom" />
        </Panel>
        <div className="space-y-5">
          <Panel title={<>Closest pairs by <Term k="affinity" /></>}>
            <ol className="space-y-4">
              {pairs.map((p) => (
                <li key={`${p.a}-${p.b}`} className="flex items-center justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2 text-[16px] font-medium">
                    <Dot color={personColor(people, p.a)} /> {name(p.a)} <span className="text-ink-3">&</span> <Dot color={personColor(people, p.b)} /> {name(p.b)}
                  </span>
                  <span className="text-right">
                    <span className="numeral text-[1.6rem] font-semibold">{p.affinity.toFixed(2)}×</span>
                    <span className="text-ink-3 block text-[13px]">{fmt(p.interactions)} replies</span>
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title={<Term k="spread" />}>
            <div className="numeral text-[2.6rem] leading-none font-semibold">
              {spreadNow}
              <span className="text-ink-3 text-[1.2rem]">/100</span>
            </div>
            <p className="text-ink-2 mt-2 text-[15px]">{spreadNow < 20 ? 'Talking is shared almost evenly.' : spreadNow < 40 ? 'A few voices lead, but everyone chips in.' : 'A small number of people carry the chat.'}</p>
            {a.monthly.length >= 3 && <EChart option={spread} height={110} label="Participation spread by month" />}
          </Panel>
        </div>
      </div>

      {g.bursts.length > 0 && (
        <div className="mt-12">
          <h3 className="text-[17px] font-semibold">When everyone talked at once</h3>
          <p className="text-ink-3 text-[14px]">The busiest 10-minute stretches</p>
          <ol className="mt-5 grid gap-5 md:grid-cols-3">
            {g.bursts.slice(0, 3).map((b) => (
              <li key={b.start} className="bg-surface rounded-[20px] p-5">
                <div className="numeral text-[2rem] leading-none font-semibold">{b.count} msgs</div>
                <div className="text-ink-2 mt-1 text-[14px]">
                  {fmtDate(b.start, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                </div>
                <ul className="mt-4 space-y-1.5 text-[15px]">
                  {b.preview.map((m, i) => (
                    <li key={i} className="flex gap-2">
                      <Dot color={personColor(people, m.author)} size={7} />
                      <span className="-mt-1.5 line-clamp-2">{m.text}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Section>
  )
}
