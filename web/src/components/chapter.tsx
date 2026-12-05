import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../ui/ThemeProvider'

export type Tint = 'sky' | 'lime' | 'sand' | 'blush' | 'mint' | 'lilac' | 'night'

/**
 * A chapter of the chat's story, set on its own pastel stage: a chapter tag,
 * a two-tone headline, and a narrator bubble that "types" the key finding
 * when it scrolls into view.
 */
export function Chapter({
  id,
  n,
  title,
  kicker,
  narration,
  tint = 'sand',
  children,
}: {
  id: string
  n: number
  title: string
  kicker?: string
  narration: ReactNode
  tint?: Tint
  children: ReactNode
}) {
  const night = tint === 'night'
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className={`stage grain mt-5 scroll-mt-24 px-4 py-10 sm:px-10 sm:py-16 ${night ? 'text-on-night' : ''}`}
      style={{ background: night ? 'var(--color-night)' : `var(--color-tint-${tint})` }}
    >
      <span className={`tag ${night ? '!border-white/15 !bg-white/10 !text-white' : ''}`}>
        <span className="tag-dot">{n}</span>
        Chapter {n}
      </span>
      <h2 id={`${id}-h`} className="display-tall mt-5 text-[clamp(2.1rem,9.5vw,4.8rem)] break-words">
        {title}
        {kicker && <span className={`block ${night ? 'text-[#9fb4ff]' : 'text-cobalt-ink'}`}>{kicker}</span>}
      </h2>
      <Narrator night={night}>{narration}</Narrator>
      <div className="mt-10">{children}</div>
    </section>
  )
}

/** Vaato speaking as a chat message: typing dots first, then the line. */
export function Narrator({ children, night = false }: { children: ReactNode; night?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const reduce = useReducedMotion()
  const [typing, setTyping] = useState(!reduce)
  useEffect(() => {
    if (!inView || reduce) return
    const t = setTimeout(() => setTyping(false), 750)
    return () => clearTimeout(t)
  }, [inView, reduce])
  return (
    <div ref={ref} className="mt-7 flex max-w-[46rem] items-end gap-3">
      <img src="/favicon.svg" alt="" width={38} height={38} className="size-[38px] shrink-0 drop-shadow-[0_6px_10px_rgb(0_0_0/0.18)]" />
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }}
        animate={inView ? { opacity: 1, y: 0, scale: 1 } : undefined}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformOrigin: '0% 100%' }}
        className={`rounded-[22px] rounded-bl-md px-5 py-3.5 text-[clamp(1.05rem,1.7vw,1.25rem)] leading-snug ${night ? 'border border-white/10 bg-white/10' : 'card !rounded-[22px] !rounded-bl-md'}`}
      >
        {typing ? (
          <span className="flex gap-1.5 py-2" aria-label="Vaato is typing">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className={`size-2 rounded-full ${night ? 'bg-white/60' : 'bg-ink-3'}`} animate={{ y: [0, -4, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.12 }} />
            ))}
          </span>
        ) : (
          <span>{children}</span>
        )}
      </motion.div>
    </div>
  )
}

/** Counts up from 0 the first time it scrolls into view. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = 1.4 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.5 })
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? value : 0)
  useEffect(() => {
    if (!inView) return
    if (reduce) {
      setShown(value)
      return
    }
    const ctl = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: setShown })
    return () => ctl.stop()
  }, [inView, value, reduce, duration])
  return (
    <span ref={ref} aria-label={format(value)}>
      {format(shown)}
    </span>
  )
}

/** Fades and lifts its children in once, when they enter the viewport. */
export function Reveal({ children, delay = 0, className = '', style }: { children: ReactNode; delay?: number; className?: string; style?: CSSProperties }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      style={style}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10% 0px' }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Phones: one button that flips between light and dark. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const { resolved, setMode } = useTheme()
  const dark = resolved === 'dark'
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button onClick={() => setMode(dark ? 'light' : 'dark')} aria-label={label} title={label} className={`bg-wash text-ink grid size-9 shrink-0 place-items-center rounded-full transition-colors ${className}`}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  )
}

export function ThemeToggle() {
  const { mode, setMode } = useTheme()
  const opts = [
    { m: 'light' as const, Icon: Sun, label: 'Light' },
    { m: 'system' as const, Icon: Monitor, label: 'Match device' },
    { m: 'dark' as const, Icon: Moon, label: 'Dark' },
  ]
  return (
    <div role="radiogroup" aria-label="Colour theme" className="bg-wash flex rounded-full p-0.5">
      {opts.map(({ m, Icon, label }) => (
        <button
          key={m}
          role="radio"
          aria-checked={mode === m}
          title={label}
          aria-label={label}
          onClick={() => setMode(m)}
          className={`rounded-full p-1.5 transition-colors ${mode === m ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink'}`}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  )
}
