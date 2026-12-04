import { lazy, Suspense, useEffect, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import type { Analysis } from '../lib/analysis/types'
import { displayName, fmtDate } from '../ui/theme'
import { Overview } from './sections/Overview'
import { Rhythm } from './sections/Rhythm'
import { Language } from './sections/Language'
import { Words } from './sections/Words'
import { Relationship } from './sections/Relationship'
import { Group } from './sections/Group'
import { Conversations } from './sections/Conversations'

const Story = lazy(() => import('./Story').then((m) => ({ default: m.Story })))

export function Dashboard({ a, warnings, onReset }: { a: Analysis; warnings: string[]; onReset: () => void }) {
  const [story, setStory] = useState(false)
  const [active, setActive] = useState('overview')
  const people = a.meta.participants
  const title = a.meta.title ?? (people.length === 2 ? `${displayName(people[0], a.meta.selfName)} & ${displayName(people[1], a.meta.selfName)}` : `${people.length} people`)

  const nav = [
    ['overview', 'Overview'],
    ['rhythm', 'Rhythm'],
    ['language', 'Language'],
    ['words', 'Words & emoji'],
    ['dynamics', a.personal ? 'Between you' : 'The group'],
    ['conversations', 'Conversations'],
  ] as const

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id)
      },
      { rootMargin: '-30% 0px -60% 0px' },
    )
    nav.forEach(([id]) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [a])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-[#e1e3eb] bg-[#f3f4f7]/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-5 py-3 sm:px-8">
          <button onClick={onReset} className="display-wide text-[22px] font-bold" aria-label="Vaato home, analyze another chat">
            vaato
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] font-semibold">{title}</div>
            <div className="text-ink-3 truncate text-[13px]">
              {a.meta.chatType === 'group' ? 'Group chat' : 'Personal chat'}, {fmtDate(a.meta.firstTs, { month: 'short', year: 'numeric' })} to {fmtDate(a.meta.lastTs, { month: 'short', year: 'numeric' })}
            </div>
          </div>
          <button onClick={() => setStory(true)} className="bg-ink flex items-center gap-2 rounded-full px-4 py-2 text-[15px] font-medium text-white">
            <Play size={15} fill="currentColor" /> <span className="hidden sm:inline">Play story</span><span className="sm:hidden">Story</span>
          </button>
          <button onClick={onReset} className="text-ink-2 hover:text-ink hidden items-center gap-2 text-[15px] md:flex">
            <RotateCcw size={15} /> Another chat
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 sm:px-8 lg:grid-cols-[170px_1fr]">
        <nav aria-label="Sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 pt-8 text-[15px]">
            {nav.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={active === id ? 'true' : undefined} className={`block border-l-2 py-1 pl-3 transition-colors ${active === id ? 'border-ink text-ink font-semibold' : 'text-ink-2 hover:text-ink border-transparent'}`}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 pb-24">
          {warnings.length > 0 && (
            <div role="status" className="mt-6 rounded-2xl bg-[#fff6e0] px-5 py-3 text-[15px] text-[#6b4500]">
              {warnings.join(' ')}
            </div>
          )}
          <Overview a={a} />
          <Rhythm a={a} />
          <Language a={a} />
          <Words a={a} />
          {a.personal ? <Relationship a={a} /> : a.group ? <Group a={a} /> : null}
          <Conversations a={a} />
          <footer className="text-ink-3 border-t border-[#e1e3eb] pt-8 text-[14px]">
            Analyzed on this device in your browser. Closing this tab clears everything. Language model: {a.meta.languageModel}. Mood model: {a.meta.moodModel}.
          </footer>
        </main>
      </div>
      {story && (
        <Suspense fallback={null}>
          <Story a={a} onClose={() => setStory(false)} />
        </Suspense>
      )}
    </div>
  )
}
