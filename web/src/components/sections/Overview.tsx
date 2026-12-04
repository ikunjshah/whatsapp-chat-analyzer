import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, fmtDate, pct, personColor } from '../../ui/theme'
import { Dot } from '../ui'

export function Overview({ a }: { a: Analysis }) {
  const t = a.totals
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const facts: [string, string][] = [
    [fmt(t.messages), 'messages'],
    [fmt(t.words), 'words'],
    [fmt(a.meta.activeDays), `active days out of ${fmt(a.meta.spanDays)}`],
    [fmt(t.media), 'photos, videos and stickers'],
    [fmt(t.emojis), 'emojis'],
    ...(t.calls ? [[fmt(t.calls), t.calls === 1 ? 'call' : 'calls'] as [string, string]] : []),
    [fmt(t.conversations), 'separate conversations'],
  ]
  return (
    <section id="overview" aria-labelledby="overview-h" className="scroll-mt-24 pt-6 pb-14">
      <p className="text-ink-2 text-[16px]">
        {a.meta.chatType === 'group' ? 'This group is' : 'This chat is'}
      </p>
      <h2 id="overview-h" className="display-wide mt-1 text-[clamp(2.8rem,7vw,5.6rem)] font-bold text-balance">
        {a.archetype.name}
      </h2>
      <p className="mt-4 text-[clamp(1.2rem,2vw,1.5rem)] font-medium">{a.archetype.tagline}</p>
      <p className="text-ink-2 mt-2 max-w-[38rem] text-[17px]">{a.archetype.analogy}</p>
      <ul className="text-ink-2 mt-6 grid max-w-[46rem] gap-x-8 gap-y-1 text-[15px] sm:grid-cols-2">
        {a.archetype.traits.map((tr) => (
          <li key={tr}>{tr}</li>
        ))}
      </ul>
      {a.archetype.runnerUp && <p className="text-ink-3 mt-4 text-[14px]">Also shows traces of {a.archetype.runnerUp}.</p>}

      <div className="mt-14 grid gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([v, l], i) => (
          <div key={l} className={i === 0 ? 'sm:col-span-2 lg:col-span-1' : ''}>
            <div className={`numeral leading-none font-semibold ${i === 0 ? 'text-[clamp(3rem,6vw,4.6rem)]' : 'text-[clamp(2rem,3.4vw,2.8rem)]'}`}>{v}</div>
            <div className="text-ink-2 mt-2 text-[15px]">{l}</div>
          </div>
        ))}
      </div>
      <p className="text-ink-3 mt-6 text-[14px]">
        From {fmtDate(a.meta.firstTs)} to {fmtDate(a.meta.lastTs)}.
      </p>

      <div className="mt-12">
        <h3 className="text-[17px] font-semibold">Who talks how much</h3>
        <div className="mt-4 flex h-4 gap-[2px]" role="img" aria-label={a.people.map((p) => `${name(p.name)} ${pct(p.messages / t.messages)}`).join(', ')}>
          {a.people.map((p, i) => (
            <div
              key={p.name}
              title={`${name(p.name)}: ${fmt(p.messages)} messages`}
              className={`${i === 0 ? 'rounded-l-full' : ''} ${i === a.people.length - 1 ? 'rounded-r-full' : ''}`}
              style={{ width: `${(p.messages / t.messages) * 100}%`, background: personColor(people, p.name) }}
            />
          ))}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
          {a.people.map((p) => (
            <li key={p.name} className="flex items-center gap-2">
              <Dot color={personColor(people, p.name)} />
              <span className="font-medium">{name(p.name)}</span>
              <span className="text-ink-2 numeral">
                {fmt(p.messages)} ({pct(p.messages / t.messages)})
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
