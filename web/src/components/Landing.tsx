import { useEffect, useRef, useState } from 'react'
import { FileUp, ShieldCheck } from 'lucide-react'
import { LANG_DESCRIPTION, LANG_LABEL } from '../lib/nlp/lexicon'
import { LANG_COLOR, LANG_ORDER } from '../ui/theme'
import { TaggedText } from './TaggedText'

const EXAMPLES = [
  'Kale movie jovanu che, are you free after 7?',
  'Yaar kal ka plan cancel mat karna, I will book the tickets',
  'Mummy kahe che dinner ma pizza che, jaldi aavje',
  'आज बहुत मज़ा आया, thank you for coming',
  'ઘરે પહોંચી ગયા, call you in five',
  'Tension na le yaar, sab theek ho jayega',
]

export function Landing({ onFile, onSample, error }: { onFile: (f: File) => void; onSample: (kind: 'personal' | 'group') => void; error: string | null }) {
  const [i, setI] = useState(0)
  const [revealed, setRevealed] = useState(0)
  const [custom, setCustom] = useState('')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const sentence = custom.trim() ? custom : EXAMPLES[i]

  // The one orchestrated motion: words get tagged left to right, then the next example.
  useEffect(() => {
    if (custom.trim()) {
      setRevealed(Infinity)
      return
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setRevealed(Infinity)
      const t = setTimeout(() => setI((x) => (x + 1) % EXAMPLES.length), 5000)
      return () => clearTimeout(t)
    }
    setRevealed(0)
    const words = EXAMPLES[i].split(/\s+/).length
    let n = 0
    const tick = setInterval(() => {
      n++
      setRevealed(n)
      if (n > words) clearInterval(tick)
    }, 140)
    const next = setTimeout(() => setI((x) => (x + 1) % EXAMPLES.length), words * 140 + 3200)
    return () => {
      clearInterval(tick)
      clearTimeout(next)
    }
  }, [i, custom])

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1240px] flex-col px-5 sm:px-8">
      <header className="flex items-baseline justify-between py-6">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="display-wide text-[28px] font-bold">vaato</span>
          <span className="text-ink-2 text-[15px]">WhatsApp chat analyzer</span>
        </div>
        <a className="text-ink-2 hover:text-ink text-[15px] underline-offset-4 hover:underline" href="https://github.com/ikunjshah/whatsapp-chat-analyzer" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </header>

      {/* Phones: intro, drop zone, demo. Desktop: intro and demo on the left, drop zone on the right. */}
      <main className="grid flex-1 items-start gap-x-16 gap-y-12 pt-6 pb-16 [grid-template-areas:'intro'_'drop'_'demo'] lg:grid-cols-[1.25fr_1fr] lg:grid-rows-[auto_1fr] lg:pt-14 lg:[grid-template-areas:'intro_drop'_'demo_drop']">
        <section aria-labelledby="hero-title" className="[grid-area:intro]">
          <h1 id="hero-title" className="display text-[clamp(2.6rem,6.2vw,5.1rem)] font-semibold text-balance">
            See what your WhatsApp chats say, in every language you type.
          </h1>
          <p className="text-ink-2 mt-6 max-w-[34rem] text-[19px] leading-relaxed">
            Drop in an exported chat to see its rhythm, its mix of English, Gujarati and Hindi, and how the people in it talk to each other. Everything runs in your browser.
          </p>
        </section>

        <section aria-label="Language tagging demo" className="[grid-area:demo]">
          <figure className="max-w-[40rem]">
            <div className="text-ink-3 mb-3 text-[14px]">{custom.trim() ? 'Your line, tagged word by word' : 'Each word, tagged by language'}</div>
            <p className="display min-h-[2.3em] text-[clamp(1.6rem,3vw,2.3rem)] leading-[1.15] font-medium" aria-live="polite">
              <TaggedText key={sentence} text={sentence} revealed={revealed} />
            </p>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
              {LANG_ORDER.map((l) => (
                <li key={l} className="text-ink-2 flex items-center gap-2" title={LANG_DESCRIPTION[l]}>
                  <span className="inline-block h-[3px] w-5 rounded-full" style={{ background: LANG_COLOR[l] }} />
                  {LANG_LABEL[l]}
                </li>
              ))}
            </ul>
            <label className="mt-6 block">
              <span className="sr-only">Type a sentence to tag</span>
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="Type your own mixed sentence…"
                className="border-line placeholder:text-ink-3 focus:border-ink w-full border-b bg-transparent py-2 text-[17px] outline-none"
              />
            </label>
          </figure>
        </section>

        <section aria-label="Analyze a chat" className="[grid-area:drop] lg:sticky lg:top-10">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              const f = e.dataTransfer.files[0]
              if (f) onFile(f)
            }}
            className={`rounded-[28px] border-2 border-dashed p-8 transition-colors sm:p-10 ${drag ? 'border-en bg-[#eef2ff]' : 'border-[#c9cddc] bg-surface'}`}
          >
            <FileUp aria-hidden className="text-ink mb-5" size={30} strokeWidth={1.6} />
            <h2 className="display text-[30px] font-semibold">Drop your exported chat</h2>
            <p className="text-ink-2 mt-2 text-[16px]">A .txt or .zip file from WhatsApp’s Export chat.</p>
            <button
              onClick={() => input.current?.click()}
              className="bg-ink mt-7 rounded-full px-6 py-3 text-[16px] font-medium text-white transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Choose a file
            </button>
            <input ref={input} type="file" accept=".txt,.zip,text/plain,application/zip" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            {error && (
              <p role="alert" className="mt-5 rounded-xl bg-[#fdecf2] px-4 py-3 text-[15px] text-[#8e1f52]">
                {error}
              </p>
            )}
            <div className="border-line mt-8 border-t pt-6 text-[15px]">
              <span className="text-ink-2">No chat handy? Open a made-up sample: </span>
              <button className="text-en font-medium underline-offset-4 hover:underline" onClick={() => onSample('personal')}>
                two friends
              </button>
              <span className="text-ink-2"> or </span>
              <button className="text-en font-medium underline-offset-4 hover:underline" onClick={() => onSample('group')}>
                a group of five
              </button>
            </div>
          </div>

          <h3 className="mt-10 text-[17px] font-semibold">How to export a chat</h3>
          <ol className="text-ink-2 mt-3 space-y-2 text-[16px]">
            {['Open the chat in WhatsApp.', 'Tap the name at the top, then Export chat (on Android: ⋮ › More › Export chat).', 'Pick Without media, then save the file or share it to this page.'].map((s, n) => (
              <li key={n} className="flex gap-3">
                <span className="numeral text-ink w-4 shrink-0 font-semibold">{n + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <p className="text-ink-2 mt-8 flex items-start gap-3 text-[15px]">
            <ShieldCheck aria-hidden size={20} className="text-ink mt-0.5 shrink-0" strokeWidth={1.7} />
            Your chat is read and analyzed on this device. Nothing is uploaded, stored or sent anywhere.
          </p>
        </section>
      </main>
    </div>
  )
}
