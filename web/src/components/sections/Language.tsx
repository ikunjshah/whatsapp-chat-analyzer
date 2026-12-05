import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { Play } from 'lucide-react'
import type { ChatLine } from '../../lib/ai/transcript'
import { wordsByLanguage, wordStream } from '../../lib/analysis/explore'
import type { Analysis, LangShare } from '../../lib/analysis/types'
import { LANG_DESCRIPTION, LANG_LABEL, type LangCode } from '../../lib/nlp/lexicon'
import { displayName, fmt, LANG_ORDER, pct } from '../../ui/theme'
import { usePalette } from '../../ui/ThemeProvider'
import { axisStyle, EChart } from '../EChart'
import { Chapter } from '../chapter'
import { TaggedText } from '../TaggedText'
import { Term } from '../ui'

export function Language({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const p = usePalette()
  const name = (n: string) => displayName(n, a.meta.selfName)
  const langs = LANG_ORDER.filter((l) => (a.language.share[l] ?? 0) >= 0.005)
  const lead = [...langs].sort((x, y) => (a.language.share[y] ?? 0) - (a.language.share[x] ?? 0))[0]
  const [openJar, setOpenJar] = useState<LangCode | null>(null)
  const topWords = useMemo(() => wordsByLanguage(lines), [lines])

  const monthly = useMemo(
    () => ({
      grid: { left: 40, right: 12, top: 36, bottom: 30 },
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 4 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${Number(v).toFixed(0)}%` },
      xAxis: { type: 'category', data: a.monthly.map((m) => m.month), ...axisStyle(p), splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...axisStyle(p), axisLabel: { ...axisStyle(p).axisLabel, formatter: '{value}%' } },
      series: langs.map((l) => ({
        name: LANG_LABEL[l],
        type: 'bar',
        stack: 'lang',
        barMaxWidth: 28,
        color: p.lang[l],
        itemStyle: { color: p.lang[l], borderColor: p.surface, borderWidth: 1 },
        data: a.monthly.map((m) => ((m.lang[l] ?? 0) * 100).toFixed(1)),
      })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a, p],
  )

  return (
    <Chapter
      id="language"
      n={3}
      title="Language"
      kicker="Every word, tagged"
      tint="sky"
      narration={
        <>
          <strong>{pct(a.language.share[lead] ?? 0)}</strong> of the words here are <strong style={{ color: `color-mix(in srgb, ${p.lang[lead]} 65%, var(--color-ink))` }}>{LANG_LABEL[lead]}</strong>
          {LANG_DESCRIPTION[lead] !== LANG_LABEL[lead] ? ` (${LANG_DESCRIPTION[lead].toLowerCase()})` : ''}, and {pct(a.language.mixedShare)} of longer messages switch language partway through.
        </>
      }
    >
      <Sorter a={a} lines={lines} langs={langs} onJar={(l) => setOpenJar(openJar === l ? null : l)} open={openJar} />

      <AnimatePresence>
        {openJar && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="card mt-5 p-6" style={{ borderTop: `4px solid ${p.lang[openJar]}` }}>
              <h3 className="text-[17px] font-semibold">Most used {LANG_LABEL[openJar]} words</h3>
              <p className="text-ink-3 text-[13px]">Filler words removed. Bigger means more often.</p>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                {(topWords[openJar] ?? []).map((w, i, arr) => (
                  <span key={w.word} className="display font-medium" style={{ fontSize: 15 + (w.count / (arr[0]?.count || 1)) * 22, color: i < 3 ? p.lang[openJar] : undefined }}>
                    {w.word}
                  </span>
                ))}
                {!(topWords[openJar] ?? []).length && <span className="text-ink-3">Too few words in this language to list.</span>}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <h3 className="text-[17px] font-semibold">How each person mixes</h3>
          {a.people.map((x) => (
            <div key={x.name}>
              <div className="mb-1.5 flex justify-between text-[15px]">
                <span className="font-medium">{name(x.name)}</span>
                <span className="text-ink-2">
                  <Term k="cmi">mixing index</Term> <span className="numeral text-ink font-semibold">{x.cmi.toFixed(0)}</span>
                </span>
              </div>
              <ShareBar share={x.lang} label={name(x.name)} />
            </div>
          ))}
        </div>
        <div>
          <h3 className="text-[17px] font-semibold">Straight from the chat</h3>
          <ul className="mt-3 space-y-3 text-[18px] leading-snug">
            {a.language.mixedExample && (
              <li className="card !rounded-[18px] !rounded-bl-md px-4 py-3">
                <TaggedText text={a.language.mixedExample} />
              </li>
            )}
            {a.language.examples.slice(0, 3).map((e) => (
              <li key={e.lang} className="card !rounded-[18px] !rounded-bl-md px-4 py-3">
                <TaggedText text={e.text} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {a.monthly.length > 1 && (
        <div className="card mt-10 p-5">
          <h3 className="text-[16px] font-semibold">Language mix by month</h3>
          <EChart option={monthly} height={240} label="Language share per month" />
        </div>
      )}

      <details className="text-ink-2 mt-8 max-w-[48rem] text-[15px]">
        <summary className="text-ink cursor-pointer font-medium">How filler words were filtered</summary>
        <p className="mt-3">
          <Term k="stop" /> for {a.language.stopwords.languages.map((l) => LANG_LABEL[l]).join(', ')} were removed ({fmt(a.language.stopwords.curated)} words), so the word lists show what people actually talk about.
          {a.language.stopwords.adaptive.length > 0 ? ' This chat also uses these words so often and so evenly that they count as filler:' : ''}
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
    </Chapter>
  )
}

function ShareBar({ share, label }: { share: LangShare; label: string }) {
  const p = usePalette()
  const parts = LANG_ORDER.filter((l) => (share[l] ?? 0) >= 0.005)
  return (
    <motion.div
      className="flex h-3.5 origin-left gap-[2px]"
      role="img"
      aria-label={`${label}: ${parts.map((l) => `${LANG_LABEL[l]} ${pct(share[l] ?? 0)}`).join(', ')}`}
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
    >
      {parts.map((l, i) => (
        <div
          key={l}
          title={`${LANG_LABEL[l]}: ${pct(share[l] ?? 0, 1)}`}
          className={`${i === 0 ? 'rounded-l-full' : ''} ${i === parts.length - 1 ? 'rounded-r-full' : ''}`}
          style={{ width: `${(share[l] ?? 0) * 100}%`, background: p.lang[l] }}
        />
      ))}
    </motion.div>
  )
}

/** Real words from the chat drop one by one into a jar per language; jars fill to the true shares. */
function Sorter({ a, lines, langs, onJar, open }: { a: Analysis; lines: ChatLine[]; langs: LangCode[]; onJar: (l: LangCode) => void; open: LangCode | null }) {
  const p = usePalette()
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-20% 0px' })
  const stream = useMemo(() => wordStream(lines, 28), [lines])
  const [i, setI] = useState(-1)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (!inView || reduce) {
      if (reduce) setI(stream.length)
      return
    }
    setI(0)
    const t = setInterval(() => setI((x) => (x >= stream.length ? x : x + 1)), 170)
    return () => clearInterval(t)
  }, [inView, run, stream.length, reduce])

  const done = i >= stream.length
  const current = !done && i >= 0 ? stream[i] : null
  const col = (l: LangCode) => langs.indexOf(l)
  const progress = Math.max(0, Math.min(1, i / Math.max(1, stream.length)))

  return (
    <div ref={ref} className="card relative overflow-hidden px-4 pt-4 pb-6 sm:px-8">
      <div className="flex items-center justify-between">
        <span className="text-ink-3 text-[13px]">{done ? 'Every word sorted. Tap a jar to see its words.' : 'Sorting real words from this chat…'}</span>
        <button onClick={() => setRun((r) => r + 1)} className="text-ink-2 hover:text-ink flex items-center gap-1.5 text-[13px]" aria-label="Replay the sorting">
          <Play size={13} /> Replay
        </button>
      </div>
      <div className="relative h-[110px]">
        <AnimatePresence>
          {current && (
            <motion.div
              key={`${run}-${i}`}
              className="pointer-events-none absolute inset-x-0 top-2"
              initial={{ x: '0%', y: 0, opacity: 0 }}
              animate={{ x: `${((col(current.lang) + 0.5) / langs.length) * 100 - 50}%`, y: 78, opacity: 1 }}
              exit={{ opacity: 0, y: 100 }}
              transition={{ duration: 0.32, ease: 'easeIn' }}
            >
              <span className="display absolute left-1/2 -translate-x-1/2 text-[22px] whitespace-nowrap" style={{ color: `color-mix(in srgb, ${p.lang[current.lang]} 65%, var(--color-ink))` }}>
                {current.word}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="grid gap-1.5 sm:gap-3" style={{ gridTemplateColumns: `repeat(${langs.length}, minmax(0, 1fr))` }}>
        {langs.map((l) => {
          const share = a.language.share[l] ?? 0
          // Scale so the leading language's jar ends nearly full.
          const maxShare = Math.max(...langs.map((x) => a.language.share[x] ?? 0), 0.01)
          const fill = (done || reduce ? 1 : progress) * Math.max(0.04, (share / maxShare) * 0.92)
          return (
            <button key={l} onClick={() => onJar(l)} aria-pressed={open === l} className="group text-left">
              <div className={`border-line relative h-[150px] overflow-hidden rounded-b-[22px] rounded-t-md border-2 border-t-0 transition-transform group-hover:-translate-y-1 ${open === l ? 'ring-2' : ''}`} style={{ ['--tw-ring-color' as string]: p.lang[l] }}>
                <motion.div className="absolute inset-0 origin-bottom" style={{ background: p.lang[l] }} initial={false} animate={{ scaleY: fill }} transition={{ duration: 0.35, ease: 'easeOut' }} />
              </div>
              <div className="numeral mt-2 text-[clamp(1.15rem,3vw,2.4rem)] leading-none font-semibold">{pct(share)}</div>
              <div className="text-ink-2 truncate text-[12px] sm:text-[14px]" title={LANG_LABEL[l]}>{LANG_LABEL[l]}</div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
