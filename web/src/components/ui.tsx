import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY, type GlossaryKey } from '../ui/glossary'

export function Section({ id, title, lede, children }: { id: string; title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 py-14 first:pt-6">
      <h2 id={`${id}-h`} className="display text-[clamp(1.9rem,3.4vw,2.7rem)] font-semibold">
        {title}
      </h2>
      {lede && <p className="text-ink-2 mt-3 max-w-[42rem] text-[17px]">{lede}</p>}
      <div className="mt-8">{children}</div>
    </section>
  )
}

export function Panel({ children, className = '', title, note }: { children: ReactNode; className?: string; title?: ReactNode; note?: ReactNode }) {
  return (
    <div className={`bg-surface rounded-[20px] p-5 sm:p-6 ${className}`}>
      {title && <h3 className="text-[17px] font-semibold">{title}</h3>}
      {note && <p className="text-ink-3 mt-0.5 text-[14px]">{note}</p>}
      <div className={title ? 'mt-4' : ''}>{children}</div>
    </div>
  )
}

/** A named metric with its definition available on hover, focus or tap. */
export function Term({ k, children }: { k: GlossaryKey; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; above: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const id = useId()
  const g = GLOSSARY[k]

  // Place the tooltip on <body> with fixed coordinates, kept 8px inside the screen;
  // it opens above the word when there is no room below.
  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    const vw = document.documentElement.clientWidth
    const width = Math.min(288, vw - 16)
    const left = Math.min(Math.max(8, b.left), vw - width - 8)
    const h = tip.current?.offsetHeight ?? 96
    const above = b.bottom + 8 + h > window.innerHeight - 8 && b.top - 8 - h > 8
    setPos({ left, width, top: above ? b.top - 8 - h : b.bottom + 8, above })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    place()
    // Re-measure once the tooltip has its real height.
    const raf = requestAnimationFrame(place)
    const close = (e: Event) => {
      if (!btn.current?.contains(e.target as Node) && !tip.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    document.addEventListener('pointerdown', close)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      document.removeEventListener('pointerdown', close)
    }
  }, [open, place])

  return (
    <span className="relative inline-block">
      <button
        ref={btn}
        type="button"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        className="decoration-ink-3 cursor-help underline decoration-dotted underline-offset-4"
      >
        {children ?? g.term}
      </button>
      {open &&
        createPortal(
          <span
            ref={tip}
            role="tooltip"
            id={id}
            className="bg-ink text-on-ink fixed z-[80] block rounded-xl px-4 py-3 text-left text-[14px] leading-snug font-normal shadow-xl"
            style={pos ? { left: pos.left, top: pos.top, width: pos.width } : { left: 8, top: -9999, width: 288 }}
          >
            {g.def}
          </span>,
          document.body,
        )}
    </span>
  )
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ background: color, width: size, height: size }} />
}

export function Big({ value, label, sub }: { value: ReactNode; label: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="numeral text-[clamp(2.2rem,4vw,3.2rem)] leading-none font-semibold">{value}</div>
      <div className="text-ink-2 mt-2 text-[15px]">{label}</div>
      {sub && <div className="text-ink-3 text-[13px]">{sub}</div>}
    </div>
  )
}

/** Two-sided bar: left person's share vs right person's share. */
export function SplitBar({ left, right, leftColor, rightColor, label }: { left: number; right: number; leftColor: string; rightColor: string; label: string }) {
  const l = Math.round(left * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between text-[14px]">
        <span className="numeral text-ink font-semibold">{l}%</span>
        <span className="text-ink-2">{label}</span>
        <span className="numeral text-ink font-semibold">{100 - l}%</span>
      </div>
      <div className="mt-1.5 flex h-3 gap-[2px]" role="img" aria-label={`${label}: ${l}% versus ${100 - l}%`}>
        <div className="rounded-l-full" style={{ width: `${left * 100}%`, background: leftColor }} />
        <div className="rounded-r-full" style={{ width: `${right * 100}%`, background: rightColor }} />
      </div>
    </div>
  )
}
