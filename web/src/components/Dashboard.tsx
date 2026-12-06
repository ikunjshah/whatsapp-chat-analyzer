import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, MessagesSquare, Play, RotateCcw } from 'lucide-react'
import type { ChatLine } from '../lib/ai/transcript'
import type { Analysis } from '../lib/analysis/types'
import { displayName, fmtDate } from '../ui/theme'
import { ThemeSwitch, ThemeToggle } from './chapter'
import { Overview } from './sections/Overview'
import { AskAI } from './sections/AskAI'
import { Rhythm } from './sections/Rhythm'
import { Language } from './sections/Language'
import { Words } from './sections/Words'
import { Relationship } from './sections/Relationship'
import { Group } from './sections/Group'
import { Conversations } from './sections/Conversations'

const Story = lazy(() => import('./Story').then((m) => ({ default: m.Story })))
type Tab = 'story' | 'ask'

export function Dashboard({ a, lines, warnings, onReset }: { a: Analysis; lines: ChatLine[]; warnings: string[]; onReset: () => void }) {
  const [tab, setTabState] = useState<Tab>(() => (location.hash === '#ask' ? 'ask' : 'story'))
  const [story, setStory] = useState(false)
  const [active, setActive] = useState('overview')
  const people = a.meta.participants
  const title = a.meta.title ?? (people.length === 2 ? `${displayName(people[0], a.meta.selfName)} & ${displayName(people[1], a.meta.selfName)}` : `${people.length} people`)

  // A view stays mounted once opened and is only hidden on the other tab, so questions,
  // answers, summaries (and an answer still streaming) survive switching back and forth.
  // Ask is only created when first opened, so it never contacts Google unless visited.
  const [visited, setVisited] = useState<Record<Tab, boolean>>(() => ({ story: tab === 'story', ask: tab === 'ask' }))
  const scrollPos = useRef<Record<Tab, number>>({ story: 0, ask: 0 })
  const restore = useRef<number | null>(null)

  const setTab = (t: Tab) => {
    if (t === tab) return
    scrollPos.current[tab] = window.scrollY
    restore.current = scrollPos.current[t]
    setVisited((v) => (v[t] ? v : { ...v, [t]: true }))
    setTabState(t)
    history.replaceState(null, '', t === 'ask' ? '#ask' : '#')
  }
  // Each tab comes back where you left it.
  useLayoutEffect(() => {
    if (restore.current === null) return
    window.scrollTo({ top: restore.current })
    restore.current = null
  }, [tab])

  const chapters = [
    ['overview', 'At a glance'],
    ['rhythm', 'Rhythm'],
    ['language', 'Language'],
    ['words', 'Words & emoji'],
    ['dynamics', a.personal ? 'Between you' : 'The group'],
    ['conversations', 'Conversations'],
  ] as const

  useEffect(() => {
    if (tab !== 'story') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id)
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    chapters.forEach(([id]) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, tab])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 mx-auto max-w-[1320px] px-3 pt-3 pb-2 sm:px-5" style={{ background: 'linear-gradient(var(--color-paper) 65%, transparent)' }}>
        <div className="card flex items-center gap-2 !rounded-[18px] px-2.5 py-2 sm:gap-4 sm:px-4">
          <button onClick={onReset} className="flex items-center gap-2" aria-label="Vaato home, analyze another chat">
            <img src="/favicon.svg" alt="" width={30} height={30} className="size-[30px]" />
            <span className="display-wide hidden text-[22px] sm:inline">vaato</span>
          </button>
          <div className="hidden min-w-0 flex-1 sm:block">
            <div className="truncate text-[16px] font-semibold">{title}</div>
            <div className="text-ink-3 truncate text-[13px]">
              {a.meta.chatType === 'group' ? 'Group chat' : 'Personal chat'}, {fmtDate(a.meta.firstTs, { month: 'short', year: 'numeric' })} to {fmtDate(a.meta.lastTs, { month: 'short', year: 'numeric' })}
            </div>
          </div>
          <div role="tablist" aria-label="View" className="bg-wash mx-auto flex rounded-[12px] p-0.5 sm:mx-0 sm:p-1">
            {(
              [
                ['story', 'Story', BookOpen, 'Story'],
                ['ask', 'Ask the chat', MessagesSquare, 'Ask'],
              ] as const
            ).map(([t, label, Icon, short]) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                aria-label={label}
                className={`flex items-center gap-1 rounded-[9px] px-2.5 py-1.5 text-[13.5px] font-semibold transition-colors sm:gap-1.5 sm:px-3.5 sm:text-[14px] ${tab === t ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
              >
                <Icon size={15} />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button onClick={() => setStory(true)} className="btn btn-ink !px-3 !py-2 !text-[14px] sm:!px-4" title="Play your chat Wrap, with music">
              <Play size={14} fill="currentColor" /> <span>Wrap</span>
            </button>
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <ThemeSwitch className="sm:hidden" />
            <button onClick={onReset} className="text-ink-2 hover:text-ink hidden items-center gap-1.5 text-[14px] xl:flex">
              <RotateCcw size={14} /> Another chat
            </button>
          </div>
        </div>
      </header>

      {visited.story && (
        <div hidden={tab !== 'story'} className="mx-auto grid max-w-[1320px] gap-6 px-3 pt-2 sm:px-5 lg:grid-cols-[150px_1fr]">
          <nav aria-label="Chapters" className="hidden lg:block">
            <ol className="sticky top-28 space-y-0.5 pt-8 text-[14px]">
              {chapters.map(([id, label], i) => (
                <li key={id}>
                  <a href={`#${id}`} aria-current={active === id ? 'true' : undefined} className={`group flex items-center gap-3 py-1.5 transition-colors ${active === id ? 'text-ink font-semibold' : 'text-ink-3 hover:text-ink'}`}>
                    <span className={`numeral grid size-6 place-items-center rounded-full text-[12px] transition-colors ${active === id ? 'bg-ink text-on-ink' : 'bg-wash'}`}>{i + 1}</span>
                    {label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <main className="min-w-0 pb-24">
            {warnings.length > 0 && (
              <div role="status" className="bg-warn text-warn-ink mt-6 rounded-2xl px-5 py-3 text-[15px]">
                {warnings.join(' ')}
              </div>
            )}
            <Overview a={a} />
            <Rhythm a={a} lines={lines} />
            <Language a={a} lines={lines} />
            <Words a={a} lines={lines} />
            {a.personal ? <Relationship a={a} /> : a.group ? <Group a={a} lines={lines} /> : null}
            <Conversations a={a} lines={lines} />
            <footer className="text-ink-3 px-2 pt-10 text-[14px]">
              Analyzed on this device in your browser. Nothing leaves it unless you connect Gemini in “Ask the chat”. Closing this tab clears everything. Language model: {a.meta.languageModel}. Mood model: {a.meta.moodModel}.
            </footer>
          </main>
        </div>
      )}
      {visited.ask && (
        <main hidden={tab !== 'ask'} className="mx-auto max-w-[1320px] px-3 pb-24 sm:px-5">
          <AskAI a={a} lines={lines} />
        </main>
      )}
      {story && (
        <Suspense fallback={null}>
          <Story a={a} onClose={() => setStory(false)} />
        </Suspense>
      )}
    </div>
  )
}
