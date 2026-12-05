import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import type { ChatLine } from '../lib/ai/transcript'
import { stamp } from '../lib/ai/transcript'
import { colorOf, displayName } from '../ui/theme'
import { usePalette } from '../ui/ThemeProvider'
import { Bubble } from './Phone'
import { TaggedText } from './TaggedText'

/**
 * A sheet that slides up with real messages from the chat, laid out like the
 * chat itself. Used wherever a number or a word can be traced back to its messages.
 */
export function MessageSheet({
  open,
  onClose,
  title,
  note,
  lines,
  people,
  selfName,
  highlight,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  note?: ReactNode
  lines: ChatLine[]
  people: string[]
  selfName: string | null
  highlight?: string
}) {
  const p = usePalette()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    // Keep the page still behind the sheet; only the messages scroll.
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = overflow
    }
  }, [open, onClose])
  const group = people.length > 2
  // Rendered on <body>: chapters are isolated stacking contexts, so a sheet inside
  // one could never sit above the sticky header.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-6"
          style={{ background: 'var(--color-scrim)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Messages'}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-paper flex max-h-[85dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
          >
            <div className="bg-surface border-line flex items-start justify-between gap-4 border-b px-5 py-4">
              <div>
                <h3 className="display text-[22px] font-semibold">{title}</h3>
                {note && <p className="text-ink-3 mt-0.5 text-[13px]">{note}</p>}
              </div>
              <button onClick={onClose} aria-label="Close" className="hover:bg-wash rounded-full p-1.5">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-1.5 overflow-y-auto overscroll-contain px-4 py-4" style={{ backgroundImage: 'radial-gradient(var(--color-line) 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
              {lines.length === 0 && <p className="text-ink-2 py-6 text-center text-[15px]">No messages to show.</p>}
              {lines.map((l, i) => {
                const out = !!selfName && l.author === selfName
                const showDay = i === 0 || stamp(l.ts).slice(0, 10) !== stamp(lines[i - 1].ts).slice(0, 10)
                return (
                  <div key={`${l.ts}-${i}`}>
                    {showDay && <div className="bg-surface/80 text-ink-3 mx-auto my-2 w-fit rounded-lg px-2.5 py-0.5 text-[11px]">{new Date(l.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>}
                    <Bubble out={out} time={stamp(l.ts).slice(11)} author={!out && group ? displayName(l.author, selfName) : undefined} authorColor={colorOf(p, people, l.author)}>
                      {highlight ? <Highlight text={l.text} word={highlight} /> : <TaggedText text={l.text} />}
                    </Bubble>
                  </div>
                )
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function Highlight({ text, word }: { text: string; word: string }) {
  const re = new RegExp(`(\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b)`, 'gi')
  return (
    <>
      {text.split(re).map((part, i) =>
        part.toLowerCase() === word.toLowerCase() ? (
          <mark key={i} className="rounded px-0.5 text-inherit" style={{ background: 'color-mix(in srgb, var(--color-gu-latn) 35%, transparent)' }}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}
