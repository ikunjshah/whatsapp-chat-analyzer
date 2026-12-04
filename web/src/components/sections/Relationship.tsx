import { useMemo, type ReactNode } from 'react'
import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, fmtDate, fmtDuration, pct, personColor } from '../../ui/theme'
import { axisStyle, EChart } from '../EChart'
import { Dot, Panel, Section, SplitBar, Term } from '../ui'

export function Relationship({ a }: { a: Analysis }) {
  const r = a.personal!
  const [x, y] = r.pair
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const cx = personColor(people, x)
  const cy = personColor(people, y)
  const px = a.people.find((p) => p.name === x)!
  const py = a.people.find((p) => p.name === y)!
  const sync = Math.round(r.styleSync * 100)
  const syncTrend = a.monthly.filter((m) => m.styleSync !== null)

  const syncOption = useMemo(
    () => ({
      grid: { left: 34, right: 8, top: 10, bottom: 26 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v}` },
      xAxis: { type: 'category', data: syncTrend.map((m) => m.month), ...axisStyle, splitLine: { show: false } },
      yAxis: { type: 'value', min: 40, max: 100, ...axisStyle },
      series: [{ name: 'Style sync', type: 'line', smooth: 0.3, symbolSize: 8, lineStyle: { width: 2, color: '#161a33' }, itemStyle: { color: '#161a33' }, data: syncTrend.map((m) => Math.round((m.styleSync ?? 0) * 100)) }],
    }),
    [a],
  )

  const pairStat = (label: ReactNode, vx: string, vy: string) => (
    <div className="bg-surface rounded-[20px] p-5">
      <div className="text-[15px] font-semibold">{label}</div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {[
          [x, vx, cx],
          [y, vy, cy],
        ].map(([n, v, c]) => (
          <div key={n}>
            <div className="numeral text-[1.9rem] leading-none font-semibold">{v}</div>
            <div className="text-ink-2 mt-1 flex items-center gap-1.5 text-[14px]">
              <Dot color={c} size={8} />
              {name(n)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <Section id="dynamics" title={`Between ${name(x)} and ${name(y)}`} lede="Who reaches out, who replies fast, and how alike you sound.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title={<Term k="spark" />}>
          <div className="numeral text-[3rem] leading-none font-semibold">{pct(r.initiatorShare[x])}</div>
          <p className="text-ink-2 mt-2 text-[15px]">
            of conversations are started by {name(x)}; {name(y)} starts the other {pct(r.initiatorShare[y])}.
          </p>
          <div className="mt-4">
            <SplitBar left={r.initiatorShare[x]} right={r.initiatorShare[y]} leftColor={cx} rightColor={cy} label="conversations started" />
          </div>
        </Panel>
        <Panel title={<Term k="rhythm" />}>
          <div className="space-y-4">
            {[px, py].map((p) => (
              <div key={p.name} className="flex items-baseline justify-between">
                <span className="flex items-center gap-2 text-[15px]">
                  <Dot color={personColor(people, p.name)} />
                  {name(p.name)}
                </span>
                <span>
                  <span className="numeral text-[2rem] leading-none font-semibold">{fmtDuration(p.replyMedianMs)}</span>
                  <span className="text-ink-3 ml-2 text-[13px]">slow days {fmtDuration(p.replyP90Ms)}</span>
                </span>
              </div>
            ))}
          </div>
          <p className="text-ink-3 mt-4 text-[14px]">Typical reply time inside a conversation. “Slow days” is the 90th percentile.</p>
        </Panel>
        <Panel title={<Term k="sync" />}>
          <div className="numeral text-[3rem] leading-none font-semibold">
            {sync}
            <span className="text-ink-3 text-[1.4rem]">/100</span>
          </div>
          <p className="text-ink-2 mt-2 text-[15px]">{sync >= 85 ? 'You write remarkably alike.' : sync >= 75 ? 'Your styles are closely in step.' : 'You each have a distinct way of writing.'}</p>
          {syncTrend.length >= 3 && <EChart option={syncOption} height={120} label="Style sync by month" />}
        </Panel>
      </div>

      <Panel className="mt-5" title={<Term k="effort" />} note={`${name(x)} on the left, ${name(y)} on the right`}>
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
          {r.effort.map((e) => (
            <SplitBar key={e.metric} left={e.values[x]} right={e.values[y]} leftColor={cx} rightColor={cy} label={e.metric} />
          ))}
        </div>
      </Panel>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {pairStat(<Term k="echo" />, pct(r.echoRate[x]), pct(r.echoRate[y]))}
        {pairStat(<Term k="follow" />, pct(r.languageFollow[x]), pct(r.languageFollow[y]))}
        {pairStat(<Term k="double" />, pct(r.doubleTextRate[x]), pct(r.doubleTextRate[y]))}
        {pairStat('Night messages', pct(px.nightShare), pct(py.nightShare))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Panel title={<Term k="support" />}>
          {r.support.moments === 0 ? (
            <p className="text-ink-2 text-[15px]">No clearly low moments found in this chat.</p>
          ) : (
            <>
              <div className="numeral text-[2.6rem] leading-none font-semibold">{r.support.moments}</div>
              <p className="text-ink-2 mt-2 text-[15px]">
                times one of you sounded low. The other replied in a typical {fmtDuration(r.support.medianResponseMs)}, and {pct(r.support.warmShare)} of those replies were warm or upbeat.
              </p>
            </>
          )}
        </Panel>
        <Panel title={<Term k="wait" />}>
          {r.ghostGap ? (
            <>
              <div className="numeral text-[2.6rem] leading-none font-semibold">{fmtDuration(r.ghostGap.ms)}</div>
              <p className="text-ink-2 mt-2 text-[15px]">
                {name(r.ghostGap.waiter)} waited for {name(r.ghostGap.replier)}, starting {fmtDate(r.ghostGap.from)}.
              </p>
            </>
          ) : (
            <p className="text-ink-2">Nobody was kept waiting.</p>
          )}
        </Panel>
        <Panel title="The longest conversation">
          {r.longestConversation && (
            <>
              <div className="numeral text-[2.6rem] leading-none font-semibold">{fmt(r.longestConversation.messages)} msgs</div>
              <p className="text-ink-2 mt-2 text-[15px]">
                on {fmtDate(r.longestConversation.start)}, over {fmtDuration(r.longestConversation.end - r.longestConversation.start)}
                {r.longestConversation.keywords.length > 0 && <>, mostly about {r.longestConversation.keywords.slice(0, 3).join(', ')}</>}.
              </p>
            </>
          )}
          {r.calls > 0 && <p className="text-ink-3 mt-3 text-[14px]">Plus {fmt(r.calls)} WhatsApp calls logged in the chat.</p>}
        </Panel>
      </div>
    </Section>
  )
}
