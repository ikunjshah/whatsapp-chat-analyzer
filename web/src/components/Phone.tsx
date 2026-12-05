import { useRef, type ReactNode } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'
import { ArrowLeft, Camera, Mic, MoreVertical, Paperclip, Phone as PhoneIcon, Smile, Video } from 'lucide-react'

/** Subtle doodle wallpaper, drawn as one static SVG tile. */
const WALLPAPER = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' fill='none' stroke='%23000' stroke-opacity='.06' stroke-width='1.6'%3E%3Ccircle cx='20' cy='22' r='7'/%3E%3Cpath d='M70 14l8 8-8 8-8-8z'/%3E%3Cpath d='M100 60c6-8 16-2 10 6l-10 10-10-10c-6-8 4-14 10-6z'/%3E%3Cpath d='M18 80h22v14H26l-6 6v-6h-2z'/%3E%3Cpath d='M64 96a10 10 0 1 0 20 0'/%3E%3Cpath d='M48 52l6-10 6 10z'/%3E%3C/svg%3E")`

/**
 * A 3D phone running a familiar messaging app (drawn from scratch, no logos).
 * Real depth: the body is several stacked layers, so the metal sides show as it turns.
 */
export function Phone({
  title,
  subtitle,
  avatar,
  avatarColor = '#25a18e',
  children,
  footer,
  tilt = true,
  rest = true,
  className = '',
  highlight = false,
}: {
  title: string
  subtitle?: string
  avatar?: string
  avatarColor?: string
  children: ReactNode
  footer?: ReactNode
  tilt?: boolean
  /** Rest at a product-shot angle instead of facing the viewer straight on. */
  rest?: boolean
  className?: string
  highlight?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const baseY = rest ? -16 : 0
  const baseX = rest ? 7 : 0
  const rotY = useSpring(useTransform(mx, [-1, 1], [baseY - 10, baseY + 10]), { stiffness: 90, damping: 20, mass: 0.6 })
  const rotX = useSpring(useTransform(my, [-1, 1], [baseX + 8, baseX - 8]), { stiffness: 90, damping: 20, mass: 0.6 })
  const active = tilt && !reduce

  const layers = [-4, -8, -12, -16]
  return (
    <div
      className={`relative [perspective:1600px] ${className}`}
      onPointerMove={(e) => {
        if (!active || !ref.current) return
        const r = ref.current.getBoundingClientRect()
        mx.set(((e.clientX - r.left) / r.width) * 2 - 1)
        my.set(((e.clientY - r.top) / r.height) * 2 - 1)
      }}
      onPointerLeave={() => {
        mx.set(0)
        my.set(0)
      }}
    >
      {/* soft contact shadow */}
      <div aria-hidden className="absolute -bottom-6 left-1/2 h-10 w-[70%] -translate-x-1/2 rounded-[50%] bg-black/25 blur-2xl dark:bg-black/60" />
      <motion.div
        ref={ref}
        style={{ rotateX: active ? rotX : baseX, rotateY: active ? rotY : baseY, transformStyle: 'preserve-3d' }}
        className="relative mx-auto aspect-[9/19] w-full max-w-[330px] will-change-transform"
      >
        {/* body thickness: stacked layers read as the metal sides */}
        {layers.map((z, i) => (
          <div
            key={z}
            aria-hidden
            className="absolute inset-0 rounded-[52px]"
            style={{ transform: `translateZ(${z}px)`, background: i === layers.length - 1 ? '#1b1c20' : `linear-gradient(135deg, #5b5e66, #2a2c31 45%, #6b6e76)` }}
          />
        ))}
        {/* side buttons */}
        <div aria-hidden className="absolute top-[22%] -right-[3px] h-16 w-[4px] rounded-r bg-[#4a4d55]" style={{ transform: 'translateZ(-8px)' }} />
        <div aria-hidden className="absolute top-[18%] -left-[3px] h-9 w-[4px] rounded-l bg-[#4a4d55]" style={{ transform: 'translateZ(-8px)' }} />
        <div aria-hidden className="absolute top-[27%] -left-[3px] h-14 w-[4px] rounded-l bg-[#4a4d55]" style={{ transform: 'translateZ(-8px)' }} />

        {/* front: bezel + screen */}
        <div className={`absolute inset-0 rounded-[52px] bg-[#0c0d10] p-[10px] ${highlight ? 'ring-cobalt ring-4' : ''}`} style={{ transform: 'translateZ(0px)' }}>
          {/* @container: the app's chrome adapts to the phone's own width, so small phones drop icons instead of squashing the name. */}
          <div className="@container relative flex h-full flex-col overflow-hidden rounded-[43px]" style={{ background: 'var(--color-wa-wall)' }}>
            {/* status bar + chat header share the app's bar colour */}
            <div style={{ background: 'var(--color-wa-bar)', color: 'var(--color-wa-bar-ink)' }}>
              <div className="relative flex items-center justify-between px-8 pt-3.5 pb-1.5 text-[12px] font-semibold">
                <span className="numeral">9:41</span>
                <span aria-hidden className="absolute top-2 left-1/2 h-[24px] w-[92px] -translate-x-1/2 rounded-full bg-[#0c0d10]" />
                <span aria-hidden className="flex items-center gap-1">
                  <span className="flex items-end gap-[2px]">
                    {[4, 6, 8, 10].map((h) => (
                      <span key={h} className="w-[3px] rounded-sm bg-current" style={{ height: h }} />
                    ))}
                  </span>
                  <span className="ml-1 h-[10px] w-[20px] rounded-[3px] border border-current p-[1px]">
                    <span className="block h-full w-3/4 rounded-[1px] bg-current" />
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 px-2.5 pt-1 pb-2.5">
                <ArrowLeft size={19} aria-hidden className="shrink-0" />
                <span className="grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-bold text-white" style={{ background: avatarColor }} aria-hidden>
                  {avatar ?? title.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[15.5px] font-semibold">{title}</div>
                  {subtitle && <div className="truncate text-[12px] opacity-80">{subtitle}</div>}
                </div>
                <Video size={19} aria-hidden className="shrink-0" />
                <PhoneIcon size={17} aria-hidden className="ml-3 shrink-0 @max-[250px]:hidden" />
                <MoreVertical size={18} aria-hidden className="ml-2 shrink-0" />
              </div>
            </div>
            <div className="relative min-h-0 flex-1 overflow-hidden" style={{ backgroundImage: WALLPAPER }}>
              {children}
            </div>
            {footer}
            {/* home indicator: keeps the input row clear of the rounded screen corners */}
            <div aria-hidden className="grid h-6 shrink-0 place-items-center" style={{ background: 'var(--color-wa-wall)' }}>
              <span className="h-[4px] w-[34%] rounded-full opacity-70" style={{ background: 'var(--color-wa-ink)' }} />
            </div>
          </div>
          {/* glass reflection */}
          <div aria-hidden className="pointer-events-none absolute inset-[10px] rounded-[43px] bg-[linear-gradient(125deg,rgba(255,255,255,.22)_0%,rgba(255,255,255,0)_32%,rgba(255,255,255,0)_70%,rgba(255,255,255,.08)_100%)]" />
        </div>
      </motion.div>
    </div>
  )
}

/** The input row at the bottom of the chat, with a working text field. */
export function ChatInput({ value, onChange, onSend, placeholder = 'Message' }: { value: string; onChange: (v: string) => void; onSend: () => void; placeholder?: string }) {
  return (
    <form
      className="flex items-end gap-1.5 px-3 pt-1.5 pb-2"
      style={{ background: 'var(--color-wa-wall)' }}
      onSubmit={(e) => {
        e.preventDefault()
        onSend()
      }}
    >
      <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full px-3 py-2" style={{ background: 'var(--color-wa-in)', color: 'var(--color-wa-meta)' }}>
        <Smile size={19} aria-hidden />
        <span className="sr-only">Type a message to see it tagged</span>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none" style={{ color: 'var(--color-wa-ink)' }} />
        <Paperclip size={17} aria-hidden className="shrink-0" />
        <Camera size={17} aria-hidden className="shrink-0 @max-[250px]:hidden" />
      </label>
      <button type="submit" aria-label="Send" className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ background: 'var(--color-wa-accent)' }}>
        {value.trim() ? <span className="text-[16px] font-bold">➤</span> : <Mic size={18} />}
      </button>
    </form>
  )
}

/** One chat bubble. `out` = sent by "You". `tail` draws the little corner of the first bubble in a run. */
export function Bubble({
  out,
  children,
  time,
  author,
  authorColor,
  onClick,
  selected,
  tail = true,
}: {
  out?: boolean
  children: ReactNode
  time?: string
  author?: string
  authorColor?: string
  onClick?: () => void
  selected?: boolean
  tail?: boolean
}) {
  const Tag = onClick ? 'button' : 'div'
  const bg = out ? 'var(--color-wa-out)' : 'var(--color-wa-in)'
  return (
    <div className={`flex ${out ? 'justify-end' : 'justify-start'} ${tail ? 'mt-1.5' : ''}`}>
      <Tag
        onClick={onClick}
        className={`relative max-w-[84%] rounded-[9px] px-2.5 pt-1.5 pb-1 text-left text-[14.2px] leading-snug shadow-[0_1px_0.5px_rgba(11,20,26,.13)] transition-transform duration-150 ${
          tail ? (out ? 'rounded-tr-none' : 'rounded-tl-none') : ''
        } ${onClick ? 'cursor-pointer active:scale-[0.98]' : ''} ${selected ? 'ring-cobalt ring-2' : ''}`}
        style={{ background: bg, color: 'var(--color-wa-ink)' }}
      >
        {tail && (
          <svg aria-hidden viewBox="0 0 8 13" className={`absolute top-0 h-[13px] w-[8px] ${out ? '-right-[7px]' : '-left-[7px] -scale-x-100'}`}>
            <path d="M0 0h8L1.5 9.5C.9 10.3 0 9.9 0 9z" fill={bg} />
          </svg>
        )}
        {author && (
          <span className="block text-[12.5px] font-semibold" style={{ color: authorColor }}>
            {author}
          </span>
        )}
        <span>{children}</span>
        {time && (
          <span className="float-right mt-2 ml-2.5 flex items-center gap-0.5 text-[11px] leading-none" style={{ color: out ? 'var(--color-wa-meta-out)' : 'var(--color-wa-meta)' }}>
            {time}
            {out && (
              <svg aria-label="Read" viewBox="0 0 16 11" className="ml-0.5 h-[11px] w-[16px]" style={{ color: 'var(--color-wa-tick)' }}>
                <path d="M11.07.65 4.9 8.3 2.2 5.73l-.9.95 3.7 3.5 7-8.6zM15.07.65 8.9 8.3l-.8-.76-.88.94 1.78 1.7 7-8.6z" fill="currentColor" />
              </svg>
            )}
          </span>
        )}
      </Tag>
    </div>
  )
}

/** Animated "typing…" bubble. */
export function TypingBubble({ out }: { out?: boolean }) {
  return (
    <div className={`mt-1.5 flex ${out ? 'justify-end' : 'justify-start'}`} aria-hidden>
      <div className="flex gap-1 rounded-[9px] px-3.5 py-3 shadow-[0_1px_0.5px_rgba(11,20,26,.13)]" style={{ background: out ? 'var(--color-wa-out)' : 'var(--color-wa-in)' }}>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-1.5 rounded-full"
            style={{ background: 'var(--color-wa-meta)' }}
            animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.13 }}
          />
        ))}
      </div>
    </div>
  )
}
