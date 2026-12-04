import { useMemo } from 'react'
import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, fmtDate, fmtDuration, hourLabel, INK3, personColor, SEQ } from '../../ui/theme'
import { axisStyle, EChart } from '../EChart'
import { Panel, Section } from '../ui'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Weekly buckets keep long chats readable; short chats stay daily. */
function bucketDaily(a: Analysis) {
  const weekly = a.meta.spanDays > 120
  const map = new Map<string, Record<string, number>>()
  for (const d of a.daily) {
    let key = d.date
    if (weekly) {
      const dt = new Date(`${d.date}T00:00:00`)
      dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7))
      key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    }
    const row = map.get(key) ?? {}
    for (const [p, c] of Object.entries(d.counts)) row[p] = (row[p] ?? 0) + c
    map.set(key, row)
  }
  // Fill empty buckets so silences show as gaps at zero, not as straight lines.
  const keys = [...map.keys()].sort()
  const out: { key: string; row: Record<string, number> }[] = []
  if (keys.length === 0) return { weekly, out }
  const step = weekly ? 7 : 1
  const cur = new Date(`${keys[0]}T00:00:00`)
  const end = new Date(`${keys[keys.length - 1]}T00:00:00`)
  while (cur <= end) {
    const k = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
    out.push({ key: k, row: map.get(k) ?? {} })
    cur.setDate(cur.getDate() + step)
  }
  return { weekly, out }
}

export function Rhythm({ a }: { a: Analysis }) {
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)

  const timeline = useMemo(() => {
    const { weekly, out } = bucketDaily(a)
    const shown = people.slice(0, 7)
    return {
      weekly,
      option: {
        grid: { left: 40, right: 12, top: 36, bottom: 30 },
        legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 4, textStyle: { color: '#4a4f6a' } },
        tooltip: { trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: INK3 } } },
        xAxis: { type: 'category', data: out.map((o) => o.key), boundaryGap: false, ...axisStyle, splitLine: { show: false }, axisLabel: { ...axisStyle.axisLabel, formatter: (v: string) => fmtDate(v, { month: 'short', year: '2-digit' }) } },
        yAxis: { type: 'value', ...axisStyle },
        series: shown.map((p) => ({
          name: name(p),
          type: 'line',
          stack: 'all',
          smooth: 0.3,
          symbol: 'none',
          lineStyle: { width: 0 },
          color: personColor(people, p),
          itemStyle: { color: personColor(people, p) },
          areaStyle: { color: personColor(people, p), opacity: 0.9 },
          emphasis: { focus: 'series' },
          data: out.map((o) => o.row[p] ?? 0),
        })),
      },
    }
  }, [a])

  const heat = useMemo(() => {
    const data: [number, number, number][] = []
    let max = 0
    a.heatmap.forEach((row, d) =>
      row.forEach((v, h) => {
        data.push([h, d, v])
        max = Math.max(max, v)
      }),
    )
    return {
      grid: { left: 44, right: 12, top: 8, bottom: 56 },
      tooltip: { formatter: (p: { value: [number, number, number] }) => `${DAYS[p.value[1]]}, ${hourLabel(p.value[0])}<br/><b>${fmt(p.value[2])}</b> messages` },
      xAxis: { type: 'category', data: Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? hourLabel(h) : '')), ...axisStyle, splitLine: { show: false }, axisLine: { show: false } },
      yAxis: { type: 'category', data: DAYS, inverse: true, ...axisStyle, splitLine: { show: false }, axisLine: { show: false } },
      visualMap: { min: 0, max: Math.max(1, max), orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 140, calculable: false, inRange: { color: SEQ }, textStyle: { color: INK3, fontSize: 12 }, text: ['More', 'Fewer'] },
      series: [{ type: 'heatmap', data, itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 }, emphasis: { itemStyle: { borderColor: '#161a33', borderWidth: 1 } } }],
    }
  }, [a])

  const hourly = useMemo(
    () => ({
      grid: { left: 40, right: 12, top: 36, bottom: 30 },
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 4 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v.toFixed(1)}%` },
      xAxis: { type: 'category', data: Array.from({ length: 24 }, (_, h) => hourLabel(h)), ...axisStyle, splitLine: { show: false } },
      yAxis: { type: 'value', ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: '{value}%' } },
      series: people.slice(0, 7).map((p) => {
        const hrs = a.hourly[p]
        const total = hrs.reduce((s, x) => s + x, 0) || 1
        return { name: name(p), type: 'line', smooth: 0.35, symbol: 'none', lineStyle: { width: 2, color: personColor(people, p) }, itemStyle: { color: personColor(people, p) }, data: hrs.map((x) => (x / total) * 100) }
      }),
    }),
    [a],
  )

  const top = a.silences[0]
  return (
    <Section id="rhythm" title="Rhythm" lede="When the chat comes alive, and when it goes quiet.">
      <Panel title={`Messages per ${timeline.weekly ? 'week' : 'day'}`} note="Stacked by person. Hover for exact counts.">
        <EChart option={timeline.option} height={300} label="Messages over time, stacked by person" />
      </Panel>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Week at a glance" note="Messages by weekday and hour">
          <EChart option={heat} height={300} label="Heatmap of messages by weekday and hour" />
        </Panel>
        <Panel title="Daily clock" note="Share of each person’s messages by hour">
          <EChart option={hourly} height={300} label="Share of messages by hour of day per person" />
        </Panel>
      </div>
      <dl className="mt-10 grid gap-8 sm:grid-cols-3">
        <div>
          <dt className="text-ink-2 text-[15px]">Longest daily streak</dt>
          <dd className="numeral mt-1 text-[2.4rem] leading-none font-semibold">{a.streak.days} days</dd>
          {a.streak.days > 1 && <dd className="text-ink-3 mt-1 text-[14px]">{fmtDate(a.streak.from)} to {fmtDate(a.streak.to)}</dd>}
        </div>
        <div>
          <dt className="text-ink-2 text-[15px]">Busiest day</dt>
          <dd className="numeral mt-1 text-[2.4rem] leading-none font-semibold">{fmt(a.busiestDay.count)} msgs</dd>
          <dd className="text-ink-3 mt-1 text-[14px]">{fmtDate(a.busiestDay.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</dd>
        </div>
        <div>
          <dt className="text-ink-2 text-[15px]">Longest silence</dt>
          <dd className="numeral mt-1 text-[2.4rem] leading-none font-semibold">{top ? fmtDuration(top.ms) : 'none'}</dd>
          {top && (
            <dd className="text-ink-3 mt-1 text-[14px]">
              Ended by {name(top.brokenBy)} on {fmtDate(top.to)}
            </dd>
          )}
        </div>
      </dl>
    </Section>
  )
}
