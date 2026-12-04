import { useMemo } from 'react'
import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, fmtDate, fmtDuration, pct, personColor } from '../../ui/theme'
import { axisStyle, EChart } from '../EChart'
import { Dot, Panel, Section } from '../ui'

export function Conversations({ a }: { a: Analysis }) {
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)

  const mood = useMemo(
    () => ({
      grid: { left: 40, right: 12, top: 12, bottom: 28 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v > 0 ? '+' : ''}${v}` },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle, splitLine: { show: false } },
      yAxis: { type: 'value', min: -100, max: 100, ...axisStyle },
      series: [
        {
          name: 'Mood',
          type: 'line',
          smooth: 0.3,
          symbolSize: 7,
          lineStyle: { width: 2, color: '#161a33' },
          itemStyle: { color: '#161a33' },
          markLine: { silent: true, symbol: 'none', lineStyle: { color: '#9a9fb5', type: 'solid' }, label: { show: false }, data: [{ yAxis: 0 }] },
          data: a.monthly.map((m) => Math.round(m.mood * 100)),
        },
      ],
    }),
    [a],
  )

  return (
    <Section id="conversations" title="Conversations" lede={`The chat splits into ${fmt(a.conversations.count)} separate conversations. A typical one is ${fmt(a.conversations.medianMessages)} messages long and lasts about ${fmtDuration(a.conversations.medianMinutes * 60000)}.`}>
      <h3 className="text-[17px] font-semibold">The biggest ones</h3>
      <ol className="mt-4 divide-y divide-[#e1e3eb]">
        {a.conversations.top.map((c) => (
          <li key={c.start} className="grid gap-2 py-4 sm:grid-cols-[11rem_7rem_1fr] sm:items-baseline">
            <span className="text-[15px] font-medium">{fmtDate(c.start, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <span className="numeral text-ink-2 text-[15px]">
              {fmt(c.messages)} msgs, {fmtDuration(c.end - c.start)}
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1" aria-label={`Participants: ${c.participants.map(name).join(', ')}`}>
                {c.participants.map((p) => (
                  <Dot key={p} color={personColor(people, p)} size={9} />
                ))}
              </span>
              {c.keywords.length > 0 ? (
                <span className="display text-[19px]">{c.keywords.slice(0, 4).join(', ')}</span>
              ) : (
                <span className="text-ink-3 text-[15px]">mostly photos and short replies</span>
              )}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-12 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Mood by month" note="Average tone of messages that carry emotion, from −100 to +100">
          <EChart option={mood} height={240} label="Average mood per month" />
          <p className="text-ink-3 mt-2 text-[13px]">
            {pct(a.mood.positiveShare)} of messages read as upbeat and {pct(a.mood.negativeShare)} as low. Mood model: {a.meta.moodModel}.
          </p>
        </Panel>
        {a.firstMessage && (
          <Panel title="Where it all began">
            <blockquote className="display text-[clamp(1.4rem,2.4vw,1.9rem)] leading-snug font-medium">“{a.firstMessage.text}”</blockquote>
            <p className="text-ink-2 mt-4 flex items-center gap-2 text-[15px]">
              <Dot color={personColor(people, a.firstMessage.author)} /> {name(a.firstMessage.author)}, {fmtDate(a.firstMessage.ts, { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <p className="text-ink-3 mt-3 text-[13px]">The first message in this export. Older history may not be included.</p>
          </Panel>
        )}
      </div>
    </Section>
  )
}
