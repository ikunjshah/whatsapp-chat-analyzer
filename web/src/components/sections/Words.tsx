import type { Analysis } from '../../lib/analysis/types'
import { displayName, fmt, personColor } from '../../ui/theme'
import { Dot, Section, Term } from '../ui'

export function Words({ a }: { a: Analysis }) {
  const people = a.meta.participants
  const name = (n: string) => displayName(n, a.meta.selfName)
  const cloud = a.words.cloud.slice(0, 60)
  const max = cloud[0]?.count ?? 1
  const min = cloud[cloud.length - 1]?.count ?? 1
  const size = (c: number) => 15 + (Math.sqrt(c - min) / Math.sqrt(Math.max(1, max - min))) * 34

  return (
    <Section id="words" title="Words & emoji" lede="What gets said most, after filler words are filtered out, and the words that are unmistakably someone’s.">
      <h3 className="text-[17px] font-semibold">
        <Term k="catchphrase" />
      </h3>
      <div className={`mt-5 grid gap-8 ${a.people.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {a.people.map((p) => {
          const words = (p.distinctive.length >= 3 ? p.distinctive.map((d) => ({ key: d.word, count: d.count })) : p.topWords).slice(0, 6)
          return (
            <div key={p.name}>
              <div className="flex items-center gap-2 text-[15px] font-medium">
                <Dot color={personColor(people, p.name)} />
                {name(p.name)}
              </div>
              <ol className="mt-3 space-y-1">
                {words.map((w) => (
                  <li key={w.key} className="flex items-baseline justify-between gap-4">
                    <span className="display text-[26px] font-medium">{w.key}</span>
                    <span className="text-ink-3 numeral text-[14px]">{fmt(w.count)}×</span>
                  </li>
                ))}
                {words.length === 0 && <li className="text-ink-3 text-[15px]">Not enough words yet.</li>}
              </ol>
              {p.topEmojis.length > 0 && <p className="mt-3 text-[24px] tracking-wide">{p.topEmojis.slice(0, 5).map((e) => e.key).join(' ')}</p>}
            </div>
          )
        })}
      </div>

      <div className="mt-14 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <h3 className="text-[17px] font-semibold">Most used words</h3>
          <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 leading-tight" aria-label="Most used words, larger means more frequent">
            {cloud.map((w, i) => (
              <span key={w.key} title={`${fmt(w.count)} times`} className="display font-medium" style={{ fontSize: size(w.count), color: i < 8 ? '#161a33' : '#4a4f6a' }}>
                {w.key}
              </span>
            ))}
          </p>
          {a.words.bigrams.length > 0 && (
            <>
              <h3 className="mt-10 text-[17px] font-semibold">Phrases on repeat</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {a.words.bigrams.slice(0, 12).map((b) => (
                  <li key={b.key} className="bg-surface rounded-full px-4 py-1.5 text-[15px]">
                    {b.key} <span className="text-ink-3 numeral">{b.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <h3 className="text-[17px] font-semibold">Top emojis</h3>
          {a.emojis.top.length === 0 ? (
            <p className="text-ink-2 mt-3">No emojis in this chat.</p>
          ) : (
            <ol className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
              {a.emojis.top.slice(0, 10).map((e, i) => (
                <li key={e.key} className="flex items-center gap-3">
                  <span className="numeral text-ink-3 w-5 text-right text-[14px]">{i + 1}</span>
                  <span className={i === 0 ? 'text-[44px] leading-none' : 'text-[30px] leading-none'}>{e.key}</span>
                  <span className="numeral text-ink-2 text-[15px]">{fmt(e.count)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-ink-3 mt-6 text-[14px]">
            {fmt(a.totals.emojis)} emojis in total, {fmt(a.totals.uniqueEmojis)} different ones. {a.links.domains.length > 0 && `${fmt(a.totals.links)} links shared, mostly from ${a.links.domains[0].key}.`}
          </p>
        </div>
      </div>
    </Section>
  )
}
