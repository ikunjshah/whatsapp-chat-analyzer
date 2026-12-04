import { useMemo } from 'react'
import type { Analysis, LangShare } from '../../lib/analysis/types'
import { LANG_DESCRIPTION, LANG_LABEL, type LangCode } from '../../lib/nlp/lexicon'
import { displayName, fmt, LANG_COLOR, LANG_ORDER, pct } from '../../ui/theme'
import { axisStyle, EChart } from '../EChart'
import { TaggedText } from '../TaggedText'
import { Panel, Section, Term } from '../ui'

function ShareBar({ share, height = 14, label }: { share: LangShare; height?: number; label: string }) {
  const parts = LANG_ORDER.filter((l) => (share[l] ?? 0) >= 0.005)
  return (
    <div className="flex gap-[2px]" style={{ height }} role="img" aria-label={`${label}: ${parts.map((l) => `${LANG_LABEL[l]} ${pct(share[l] ?? 0)}`).join(', ')}`}>
      {parts.map((l, i) => (
        <div
          key={l}
          title={`${LANG_LABEL[l]}: ${pct(share[l] ?? 0, 1)}`}
          className={`${i === 0 ? 'rounded-l-full' : ''} ${i === parts.length - 1 ? 'rounded-r-full' : ''}`}
          style={{ width: `${(share[l] ?? 0) * 100}%`, background: LANG_COLOR[l] }}
        />
      ))}
    </div>
  )
}

export function Language({ a }: { a: Analysis }) {
  const name = (n: string) => displayName(n, a.meta.selfName)
  const langs = LANG_ORDER.filter((l) => (a.language.share[l] ?? 0) >= 0.005)
  const lead = langs.slice().sort((x, y) => (a.language.share[y] ?? 0) - (a.language.share[x] ?? 0))[0]

  const monthly = useMemo(
    () => ({
      grid: { left: 40, right: 12, top: 36, bottom: 30 },
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 4 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v.toFixed(0)}%` },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle, splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: '{value}%' } },
      series: langs.map((l) => ({
        name: LANG_LABEL[l],
        type: 'bar',
        stack: 'lang',
        barMaxWidth: 28,
        itemStyle: { color: LANG_COLOR[l], borderColor: '#fff', borderWidth: 1 },
        data: a.monthly.map((m) => ((m.lang[l] ?? 0) * 100).toFixed(1)),
      })),
    }),
    [a],
  )

  return (
    <Section
      id="language"
      title="Language"
      lede={
        <>
          Every word is tagged as English, Gujarati or Hindi, whether it is typed in English letters or its own script. Most of this chat is in{' '}
          <span style={{ color: LANG_COLOR[lead] }} className="font-semibold">
            {LANG_LABEL[lead]}
          </span>
          {LANG_DESCRIPTION[lead] !== LANG_LABEL[lead] ? ` (${LANG_DESCRIPTION[lead].charAt(0).toLowerCase()}${LANG_DESCRIPTION[lead].slice(1)})` : ''}.
        </>
      }
    >
      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <ul className="flex flex-wrap gap-x-8 gap-y-4">
            {langs.map((l) => (
              <li key={l}>
                <div className="numeral text-[2.4rem] leading-none font-semibold">{pct(a.language.share[l] ?? 0)}</div>
                <div className="mt-1 flex items-center gap-2 text-[15px]">
                  <span className="inline-block h-[3px] w-5 rounded-full" style={{ background: LANG_COLOR[l] }} />
                  {LANG_LABEL[l]}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 space-y-5">
            {a.people.map((p) => (
              <div key={p.name}>
                <div className="mb-1.5 flex justify-between text-[15px]">
                  <span className="font-medium">{name(p.name)}</span>
                  <span className="text-ink-2">
                    mixes <span className="numeral text-ink font-semibold">{p.cmi.toFixed(0)}</span>
                  </span>
                </div>
                <ShareBar share={p.lang} label={name(p.name)} />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-8">
          <div>
            <div className="numeral text-[3.4rem] leading-none font-semibold">{pct(a.language.mixedShare)}</div>
            <p className="text-ink-2 mt-2 text-[16px]">of messages with three or more words switch language partway through.</p>
            <p className="text-ink-2 mt-3 text-[15px]">
              Average <Term k="cmi" />: <span className="numeral text-ink font-semibold">{a.language.cmi.toFixed(1)}</span>
            </p>
          </div>
          {a.language.examples.length > 0 && (
            <div>
              <h3 className="text-[15px] font-semibold">Straight from the chat</h3>
              <ul className="mt-3 space-y-3 text-[18px] leading-snug">
                {a.language.mixedExample && (
                  <li>
                    <TaggedText text={a.language.mixedExample} />
                  </li>
                )}
                {a.language.examples.slice(0, 3).map((e) => (
                  <li key={e.lang}>
                    <TaggedText text={e.text} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {a.monthly.length > 1 && (
        <Panel className="mt-10" title="Language mix by month">
          <EChart option={monthly} height={260} label="Language share per month" />
        </Panel>
      )}

      <details className="text-ink-2 mt-8 max-w-[48rem] text-[15px]">
        <summary className="text-ink cursor-pointer font-medium">How words were filtered</summary>
        <p className="mt-3">
          <Term k="stop" /> for {a.language.stopwords.languages.map((l: LangCode) => LANG_LABEL[l]).join(', ')} were removed ({fmt(a.language.stopwords.curated)} words), so the word lists below show what people actually talk about.
          {a.language.stopwords.adaptive.length > 0 ? ' This chat also uses these words so often and so evenly that they were treated as filler:' : ''}
        </p>
        {a.language.stopwords.adaptive.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.language.stopwords.adaptive.map((w) => (
              <li key={w.word} className="bg-wash rounded-full px-3 py-1 text-[14px]">
                {w.word} <span className="text-ink-3 numeral">{w.count}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-ink-3 mt-3 text-[14px]">Language model: {a.meta.languageModel}.</p>
      </details>
    </Section>
  )
}
