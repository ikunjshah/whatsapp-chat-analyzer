import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { FileUp, ShieldCheck, Sparkles } from 'lucide-react'
import { LANG_DESCRIPTION, LANG_LABEL } from '../lib/nlp/lexicon'
import { LANG_ORDER } from '../ui/theme'
import { usePalette } from '../ui/ThemeProvider'
import { ThemeSwitch, ThemeToggle } from './chapter'
import { ClayBubble, ClayPill, ClayRing, ClaySphere } from './Clay'
import { LiveChat, type LiveStats } from './LiveChat'

type Platform = 'ios' | 'android'
const TINTS = ['var(--color-tint-sky)', 'var(--color-tint-lime)', 'var(--color-tint-blush)']
/** How to export a chat, step by step, for each phone. */
const STEPS: Record<Platform, { title: string; body: string; path: string[] }[]> = {
  ios: [
    { title: 'Open the chat', body: 'Open the personal or group chat in WhatsApp, then tap its name at the top.', path: ['Chats', 'Your chat', 'Name at the top'] },
    { title: 'Export it', body: 'Scroll down and tap Export Chat, then choose Without Media. WhatsApp makes a small .zip file.', path: ['Export Chat', 'Without Media'] },
    { title: 'Bring it here', body: 'In the share sheet tap Save to Files. Then open this page, tap Choose your chat file and pick it from Files (or AirDrop it to your computer).', path: ['Save to Files', 'Choose your chat file'] },
  ],
  android: [
    { title: 'Open the chat', body: 'Open the personal or group chat in WhatsApp.', path: ['Chats', 'Your chat'] },
    { title: 'Export it', body: 'Tap ⋮ at the top right, then More, then Export chat, and choose Without media.', path: ['⋮', 'More', 'Export chat', 'Without media'] },
    { title: 'Bring it here', body: 'Share it straight to Vaato if you installed it, or save it to Files or Drive and choose it on this page.', path: ['Share to Vaato', 'or Choose your chat file'] },
  ],
}
const guessPlatform = (): Platform => (typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? 'ios' : 'android')

export function Landing({ onFile, onSample, error }: { onFile: (f: File) => void; onSample: (kind: 'personal' | 'group') => void; error: string | null }) {
  const reduce = useReducedMotion()
  const [drag, setDrag] = useState(false)
  const [stats, setStats] = useState<LiveStats>({ share: [], emojis: 0, messages: 0, reply: null })
  const input = useRef<HTMLInputElement>(null)
  const depth = useRef(0)
  const scene = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const [platform, setPlatform] = useState<Platform>(guessPlatform)

  // The whole page is a drop target; the phone lights up while a file is held over it.
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      depth.current++
      setDrag(true)
    }
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setDrag(false)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      depth.current = 0
      setDrag(false)
      const f = e.dataTransfer?.files[0]
      if (f) onFile(f)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [onFile])

  // Parallax for the clay objects: CSS variables updated once per frame, no React re-render.
  const onMove = useCallback(
    (e: RPointerEvent) => {
      if (reduce || !scene.current) return
      const r = scene.current.getBoundingClientRect()
      const x = ((e.clientX - r.left) / r.width) * 2 - 1
      const y = ((e.clientY - r.top) / r.height) * 2 - 1
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => {
        scene.current?.style.setProperty('--px', x.toFixed(3))
        scene.current?.style.setProperty('--py', y.toFixed(3))
      })
    },
    [reduce],
  )

  const rise = (d: number) => (reduce ? {} : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay: d, ease: [0.16, 1, 0.3, 1] as const } })

  return (
    <div className="min-h-dvh overflow-x-clip pb-10">
      <header className="sticky top-0 z-40 mx-auto max-w-[1320px] px-3 pt-3 pb-2 sm:px-5" style={{ background: 'linear-gradient(var(--color-paper) 65%, transparent)' }}>
        <div className="card flex items-center justify-between gap-4 !rounded-[18px] px-4 py-2.5">
          <a href="/" className="flex items-center gap-2.5" aria-label="Vaato home">
            <img src="/favicon.svg" alt="" width={32} height={32} className="size-8" />
            <span className="display-wide text-[24px]">vaato</span>
            <span className="text-ink-3 hidden text-[14px] md:inline">WhatsApp chat analyzer</span>
          </a>
          <nav className="text-ink-2 hidden items-center gap-6 text-[15px] font-medium lg:flex" aria-label="Page">
            <a href="#how" className="hover:text-ink">
              How it works
            </a>
            <a href="#privacy" className="hover:text-ink">
              Privacy
            </a>
            <a href="https://github.com/ikunjshah/whatsapp-chat-analyzer" target="_blank" rel="noreferrer" className="hover:text-ink">
              Source
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <ThemeSwitch className="sm:hidden" />
            <button onClick={() => input.current?.click()} className="btn btn-ink hidden !py-2 sm:inline-flex">
              Analyze a chat
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-3 pt-4 sm:px-5">
        <section aria-labelledby="hero-title" className="stage grain px-6 pt-14 pb-10 sm:px-12 lg:pt-16" style={{ background: 'var(--color-tint-sky)' }}>
          <div className="grid items-center gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {/* Text column: nothing from the scene can reach in here. */}
            <div className="relative z-10 max-w-[600px]">
              <motion.span {...rise(0)} className="tag">
                <span className="tag-dot">
                  <Sparkles size={11} />
                </span>
                Now with “Ask the chat”, powered by Gemini
              </motion.span>
              <motion.h1 id="hero-title" {...rise(0.06)} className="display-tall mt-6 text-[clamp(3rem,7.2vw,5.8rem)]">
                Every chat has a story.
                <span className="text-cobalt-ink block">Vaato reads it to you.</span>
              </motion.h1>
              <motion.p {...rise(0.14)} className="text-ink-2 mt-6 max-w-[34rem] text-[clamp(1.05rem,1.5vw,1.2rem)] leading-relaxed">
                Drop in a WhatsApp export and see who starts the conversations, when you talk, how you mix English, Gujarati and Hindi, and the moments worth remembering.
              </motion.p>
              <motion.div {...rise(0.22)} className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={() => input.current?.click()} className="btn btn-ink !px-5 !py-3.5 text-[16px]">
                  <FileUp size={18} /> Choose your chat file
                </button>
                <button onClick={() => onSample('personal')} className="btn btn-soft !bg-surface !py-3.5">
                  Try two friends
                </button>
                <button onClick={() => onSample('group')} className="btn btn-soft !bg-surface !py-3.5">
                  Try a group
                </button>
                <input ref={input} type="file" accept=".txt,.zip,text/plain,application/zip" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              </motion.div>
              <motion.p {...rise(0.28)} className="text-ink-3 mt-4 text-[14px]">
                Or drop the file anywhere on this page. The samples are made up.
              </motion.p>
              {error && (
                <p role="alert" className="bg-alert text-alert-ink mt-5 rounded-xl px-4 py-3 text-[15px]">
                  {error}
                </p>
              )}
              <motion.div {...rise(0.34)} className="card mt-9 flex max-w-[30rem] items-start gap-3 !rounded-2xl p-4 text-[14px]">
                <ShieldCheck size={20} className="text-cobalt-ink mt-0.5 shrink-0" aria-hidden />
                <span className="text-ink-2">
                  <span className="text-ink font-semibold">Read on your device.</span> Your chat never leaves this browser unless you turn on “Ask the chat”.
                </span>
              </motion.div>
            </div>

            {/* Scene column: phone, clay objects and live readouts, all contained here. */}
            <div ref={scene} onPointerMove={onMove} className="relative" style={{ '--px': 0, '--py': 0 } as CSSProperties}>
              <div className="relative mx-auto h-[640px] max-w-[660px] sm:h-[650px]">
                {/* On phones the shapes shrink into a row above and a row below the phone, never on its screen. */}
                <Floating className="top-0 left-0 sm:top-[1%] sm:left-[4%]" origin="origin-top-left" depth={18} anim="float-a">
                  <ClayBubble color="#2f5bea" w={92}>
                    <span className="text-[26px]">😂</span>
                  </ClayBubble>
                </Floating>
                <Floating className="top-3 right-1.5 sm:top-[8%] sm:right-[4%]" origin="origin-top-right" depth={-14} anim="float-b">
                  <ClaySphere color="#e39b00" size={64} />
                </Floating>
                <Floating className="bottom-1 left-0 sm:bottom-[16%] sm:left-[0%]" origin="origin-bottom-left" depth={-20} anim="float-c">
                  <ClayPill color="#d2336f" w={110} h={42} rotate={-24} />
                </Floating>
                <Floating className="right-[26%] bottom-2 sm:right-[2%] sm:bottom-[20%]" origin="origin-bottom-right" depth={22} anim="float-a">
                  <ClayBubble color="#00a884" w={84} flip>
                    <span className="flex gap-1">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="size-2 rounded-full bg-white/90" />
                      ))}
                    </span>
                  </ClayBubble>
                </Floating>
                <Floating className="top-3 right-[24%] sm:top-[50%] sm:right-auto sm:left-[7%]" origin="origin-top-right" depth={10} anim="float-b">
                  <ClayRing color="#d4ef3f" size={54} thickness={13} />
                </Floating>
                <Floating className="right-3 bottom-3 sm:right-[10%] sm:bottom-[2%]" origin="origin-bottom-right" depth={-10} anim="float-c">
                  <ClaySphere color="#8d63e6" size={40} />
                </Floating>

                <motion.div
                  initial={reduce ? false : { opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute top-1/2 left-1/2 w-[min(62vw,240px)] -translate-x-1/2 -translate-y-1/2 sm:w-[300px]"
                >
                  <div className={reduce ? '' : 'float-c'} style={{ animationDuration: '10s' }}>
                    <LiveChat highlight={drag} onStats={setStats} />
                  </div>
                  {drag && (
                    <div className="bg-ink/80 text-on-ink pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-[52px] text-center">
                      <div>
                        <FileUp size={34} className="mx-auto" />
                        <p className="display mt-3 text-[22px]">Drop to read it</p>
                      </div>
                    </div>
                  )}
                </motion.div>

                {/* Live readouts flank the phone on wide screens only. */}
                <Readout className="top-[19%] left-0 hidden xl:block" title="Language mix">
                  <LangMix stats={stats} />
                </Readout>
                <Readout className="right-0 bottom-[40%] hidden xl:block" title="Typical reply">
                  <span className="numeral text-[24px]">{stats.reply === null ? '–' : `${stats.reply}s`}</span>
                </Readout>
              </div>
              {/* Below xl: the readouts sit in a row under the phone. */}
              <div className="mx-auto mt-6 grid max-w-[560px] grid-cols-2 gap-3 xl:hidden">
                <div className="card !rounded-2xl p-3.5">
                  <div className="text-ink-3 text-[12px]">Language mix</div>
                  <LangMix stats={stats} />
                </div>
                <div className="card !rounded-2xl p-3.5">
                  <div className="text-ink-3 text-[12px]">Messages read</div>
                  <div className="numeral text-[24px]">{stats.messages}</div>
                  <div className="text-ink-3 text-[12px]">typical reply {stats.reply === null ? '–' : `${stats.reply}s`}</div>
                </div>
              </div>
              <p className="text-ink-3 mt-4 text-center text-[13px]">Every word is tagged live by Vaato’s own language model. Tap a message, or type your own.</p>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-h" className="scroll-mt-24 px-2 pt-24 pb-6 sm:px-6">
          <div className="grid items-end gap-6 lg:grid-cols-2">
            <h2 id="how-h" className="display-tall text-[clamp(2.4rem,5vw,4rem)]">
              Three taps to your story
            </h2>
            <div className="lg:justify-self-end">
              <p className="text-ink-2 max-w-[34rem] text-[17px]">Export any chat from WhatsApp without media. It takes about ten seconds, and the file stays on your phone until you bring it here.</p>
              <div role="tablist" aria-label="Your phone" className="bg-wash mt-5 inline-flex rounded-[12px] p-1">
                {(
                  [
                    ['ios', 'iPhone'],
                    ['android', 'Android'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={platform === k}
                    onClick={() => setPlatform(k)}
                    className={`rounded-[9px] px-4 py-1.5 text-[14px] font-semibold transition-colors ${platform === k ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <ol className="mt-10 grid gap-5 md:grid-cols-3" aria-live="polite">
            {STEPS[platform].map((s, i) => (
              <motion.li
                key={`${platform}-${i}`}
                initial={reduce ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-10% 0px' }}
                transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="stage grain flex flex-col p-7"
                style={{ background: TINTS[i] }}
              >
                <span className="numeral text-[56px] leading-none">{i + 1}</span>
                <h3 className="display mt-8 text-[24px]">{s.title}</h3>
                <p className="text-ink-2 mt-2 text-[15px]">{s.body}</p>
                <ol className="mt-auto flex flex-wrap items-center gap-1.5 pt-5 text-[13px] font-semibold" aria-label="Taps">
                  {s.path.map((t, j) => (
                    <li key={t} className="flex items-center gap-1.5">
                      {j > 0 && <span className="text-ink-3" aria-hidden>›</span>}
                      <span className="bg-surface border-line rounded-lg border px-2 py-0.5">{t}</span>
                    </li>
                  ))}
                </ol>
              </motion.li>
            ))}
          </ol>
        </section>

        <section id="privacy" aria-labelledby="privacy-h" className="stage grain mt-16 grid gap-10 px-6 py-14 sm:px-12 lg:grid-cols-[1fr_1fr]" style={{ background: 'var(--color-tint-lime)' }}>
          <div>
            <h2 id="privacy-h" className="display-tall text-[clamp(2.2rem,4.5vw,3.6rem)]">
              Private by design
            </h2>
            <p className="text-ink-2 mt-4 max-w-[30rem] text-[17px]">Vaato parses and analyzes your chat inside this browser tab. The site is locked so it can only talk to itself, and to Google’s Gemini when you choose to ask questions.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              ['On-device analysis', 'Parsing, stats and the language model all run locally.'],
              ['Nothing stored', 'Close the tab and it’s gone.'],
              ['Opt-in AI', 'Questions use your own Gemini key, after you agree.'],
              ['Secrets removed', 'Emails, numbers and passwords are stripped before any AI request.'],
            ].map(([t, b]) => (
              <li key={t} className="card !rounded-2xl p-5">
                <div className="text-[16px] font-semibold">{t}</div>
                <p className="text-ink-2 mt-1 text-[14px]">{b}</p>
              </li>
            ))}
          </ul>
        </section>

        <LangLegend />
      </main>
    </div>
  )
}

function Floating({ children, className, depth, anim, origin }: { children: ReactNode; className: string; depth: number; anim: string; origin: string }) {
  const reduce = useReducedMotion()
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`} style={{ transform: `translate3d(calc(var(--px) * ${depth}px), calc(var(--py) * ${depth}px), 0)`, transition: 'transform 400ms cubic-bezier(.16,1,.3,1)' }}>
      <div className={reduce ? '' : anim}>
        {/* Half size on phones, scaled from the corner the shape is anchored to. */}
        <div className={`max-sm:scale-[.52] ${origin}`}>{children}</div>
      </div>
    </div>
  )
}

function Readout({ title, children, className }: { title: string; children: ReactNode; className: string }) {
  return (
    <div className={`card absolute z-10 w-[min(176px,calc(50%-172px))] !rounded-2xl p-3.5 ${className}`}>
      <div className="text-ink-3 text-[12px]">{title}</div>
      <div className="mt-0.5">{children}</div>
    </div>
  )
}

function LangMix({ stats }: { stats: LiveStats }) {
  const p = usePalette()
  return (
    <div>
      <div className="bg-wash mt-1.5 flex h-1.5 overflow-hidden rounded-full">
        {stats.share.map(({ l, v }) => (
          <span key={l} className="h-full transition-[flex-grow] duration-500" style={{ flexGrow: v, background: p.lang[l] }} />
        ))}
      </div>
      <div className="mt-1.5 space-y-0.5">
        {stats.share.slice(0, 3).map(({ l, v }) => (
          <div key={l} className="flex justify-between gap-3 text-[12.5px]">
            <span className="text-ink-2 flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: p.lang[l] }} />
              {LANG_LABEL[l]}
            </span>
            <span className="numeral">{Math.round(v * 100)}%</span>
          </div>
        ))}
        {stats.share.length === 0 && <span className="text-ink-3 text-[12px]">Listening…</span>}
      </div>
    </div>
  )
}

function LangLegend() {
  const p = usePalette()
  return (
    <ul className="text-ink-3 mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px]" aria-label="Language colours">
      {LANG_ORDER.map((l) => (
        <li key={l} className="flex items-center gap-2" title={LANG_DESCRIPTION[l]}>
          <span className="inline-block h-[3px] w-5 rounded-full" style={{ background: p.lang[l] }} />
          {LANG_LABEL[l]}
        </li>
      ))}
    </ul>
  )
}
