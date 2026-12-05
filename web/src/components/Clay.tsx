import { useId, type CSSProperties, type ReactNode } from 'react'

/**
 * Soft "clay" objects. Each is a single SVG shape with a lit radial gradient,
 * a gloss highlight and a contact shadow, so the silhouettes stay crisp and
 * the objects are cheap to move (only their wrapper is ever transformed).
 */

const light = (c: string, pct = 55) => `color-mix(in srgb, ${c} ${pct}%, white)`
const dark = (c: string, pct = 62) => `color-mix(in srgb, ${c} ${pct}%, black)`
const SHADOW: CSSProperties = { filter: 'drop-shadow(0 16px 18px rgb(0 0 0 / 0.22)) drop-shadow(0 3px 4px rgb(0 0 0 / 0.12))' }

/** Shared gradient defs: body shading plus a soft gloss. */
function Lit({ id, color, cx = '32%', cy = '26%' }: { id: string; color: string; cx?: string; cy?: string }) {
  return (
    <defs>
      <radialGradient id={`${id}-b`} cx={cx} cy={cy} r="82%">
        <stop offset="0" stopColor={light(color, 45)} />
        <stop offset="0.42" stopColor={color} />
        <stop offset="1" stopColor={dark(color)} />
      </radialGradient>
      <radialGradient id={`${id}-g`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="white" stopOpacity="0.75" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

export function ClaySphere({ color, size, children, className = '', style }: { color: string; size: number; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const id = useId()
  return (
    <div className={`relative grid shrink-0 place-items-center ${className}`} style={{ width: size, height: size, ...style }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" style={size > 40 ? SHADOW : undefined} aria-hidden>
        <Lit id={id} color={color} />
        <circle cx="50" cy="50" r="49" fill={`url(#${id}-b)`} />
        <ellipse cx="35" cy="28" rx="20" ry="13" fill={`url(#${id}-g)`} transform="rotate(-28 35 28)" />
      </svg>
      {children && <span className="relative">{children}</span>}
    </div>
  )
}

/** A capsule, shaded across its width so it reads as a tube. */
export function ClayPill({ color, w, h, rotate = 0, className = '' }: { color: string; w: number; h: number; rotate?: number; className?: string }) {
  const id = useId()
  const r = h / 2
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={`overflow-visible ${className}`} style={{ transform: `rotate(${rotate}deg)`, ...SHADOW }} aria-hidden>
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={light(color, 50)} />
          <stop offset="0.35" stopColor={color} />
          <stop offset="1" stopColor={dark(color, 58)} />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.3" stopColor="white" stopOpacity="0.55" />
          <stop offset="0.75" stopColor="white" stopOpacity="0.1" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} rx={r} fill={`url(#${id}-b)`} />
      <rect x={r * 0.7} y={h * 0.16} width={w - r * 1.4} height={h * 0.2} rx={h * 0.1} fill={`url(#${id}-g)`} />
    </svg>
  )
}

/**
 * A puffy speech bubble: one continuous outline (rounded body + curved tail),
 * so it reads as a real chat bubble. Holds an emoji, dots or a short word.
 */
export function ClayBubble({ color, w, children, flip = false, className = '' }: { color: string; w: number; h?: number; children?: ReactNode; flip?: boolean; className?: string }) {
  const id = useId()
  const height = (w * 96) / 120
  return (
    <div className={`relative ${className}`} style={{ width: w, height }}>
      <svg viewBox="0 0 120 96" className="absolute inset-0 size-full overflow-visible" style={{ ...SHADOW, transform: flip ? 'scaleX(-1)' : undefined }} aria-hidden>
        <Lit id={id} color={color} cx="34%" cy="20%" />
        <path d="M38 6H82A32 32 0 0 1 82 70H52C48 79 37 88 21 91C27 84 30.5 77 31 69.3A32 32 0 0 1 38 6Z" fill={`url(#${id}-b)`} />
        <ellipse cx="44" cy="20" rx="26" ry="9" fill={`url(#${id}-g)`} />
      </svg>
      <div className="absolute inset-x-0 top-0 grid place-items-center text-white" style={{ height: (height * 76) / 96 }}>
        {children}
      </div>
    </div>
  )
}

/** A clay donut: the stroke is shaded across its thickness so it reads as a tube. */
export function ClayRing({ color, size, thickness, className = '' }: { color: string; size: number; thickness: number; className?: string }) {
  const id = useId()
  const t = (thickness / size) * 100
  const r = 50 - t / 2 - 1
  const inner = (r - t / 2) / 50
  const outer = (r + t / 2) / 50
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={`overflow-visible ${className}`} style={SHADOW} aria-hidden>
      <defs>
        <radialGradient id={`${id}-b`} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="50">
          <stop offset={inner} stopColor={dark(color, 70)} />
          <stop offset={(inner + outer) / 2 - 0.04} stopColor={light(color, 60)} />
          <stop offset={outer} stopColor={dark(color, 66)} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" stroke={`url(#${id}-b)`} strokeWidth={t} />
      <path d={`M ${50 - r * 0.92} ${50 - r * 0.38} A ${r} ${r} 0 0 1 ${50 - r * 0.2} ${50 - r * 0.98}`} fill="none" stroke="white" strokeOpacity="0.55" strokeWidth={t * 0.22} strokeLinecap="round" />
    </svg>
  )
}
