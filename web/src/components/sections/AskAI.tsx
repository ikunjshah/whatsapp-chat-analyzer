import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUp, CalendarDays, CircleAlert, Hash, KeyRound, RotateCcw, ScrollText, Send, ShieldCheck, Sparkles, Square, Star, Users } from 'lucide-react'
import type { Analysis } from '../../lib/analysis/types'
import { ask, fitsWhole, prepareContext, summarize, type AiEvent } from '../../lib/ai/assistant'
import { GeminiError, listModels, type GeminiModel, type Turn } from '../../lib/ai/gemini'
import { clearKey, loadKey, loadModelChoice, saveKey, saveModelChoice } from '../../lib/ai/keyStore'
import { dayOf, type ChatLine } from '../../lib/ai/transcript'
import { fmt, fmtDate } from '../../ui/theme'
import { Markdown } from '../Markdown'
import { MessageSheet } from '../MessageSheet'
import { TypingBubble } from '../Phone'

interface Exchange {
  question: string
  answer: string
  scope?: string
  status?: string
  error?: string
  done: boolean
}

const REDACTION_LABEL: Record<string, string> = { email: 'email addresses', number: 'phone or account numbers', secret: 'passwords or keys', link: 'link paths' }

function suggestions(a: Analysis): string[] {
  const month = new Date(`${a.busiestDay.date}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  return a.meta.chatType === 'group'
    ? ['Who usually organises plans in this group?', 'What were the biggest discussions about?', `What happened on the busiest day, ${fmtDate(a.busiestDay.date)}?`, 'What did the group decide about the last trip or event?']
    : ['What do we talk about most?', 'When did we last make plans to meet, and what happened?', `What was going on in ${month}?`, 'What are the happiest moments in this chat?']
}

export function AskAI({ a, lines }: { a: Analysis; lines: ChatLine[] }) {
  const reduce = useReducedMotion()
  const people = a.meta.participants
  const ctx = useMemo(() => prepareContext(a, lines), [a, lines])
  const [key, setKey] = useState<string | null>(() => loadKey())
  const [models, setModels] = useState<GeminiModel[]>([])
  const [model, setModel] = useState<GeminiModel | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [summary, setSummary] = useState<Exchange | null>(null)
  const [thread, setThread] = useState<Exchange[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [day, setDay] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  // Re-validate a remembered key and load the models it can use.
  useEffect(() => {
    if (!key || models.length) return
    let cancelled = false
    setConnecting(true)
    listModels(key)
      .then((ms) => {
        if (cancelled) return
        if (!ms.length) throw new GeminiError('This key has no text models available.')
        setModels(ms)
        setModel(ms.find((m) => m.id === loadModelChoice()) ?? ms[0])
      })
      .catch((e: Error) => {
        if (cancelled) return
        setConnectError(e.message)
        clearKey()
        setKey(null)
      })
      .finally(() => !cancelled && setConnecting(false))
    return () => {
      cancelled = true
    }
  }, [key, models.length])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
  }, [thread, reduce])

  const run = async (q: string | null, target: 'summary' | 'thread') => {
    if (!key || !model || busy) return
    const controller = new AbortController()
    abort.current = controller
    setBusy(true)
    const update = (fn: (e: Exchange) => Exchange) => {
      if (target === 'summary') setSummary((s) => (s ? fn(s) : s))
      else setThread((t) => t.map((e, i) => (i === t.length - 1 ? fn(e) : e)))
    }
    const fresh: Exchange = { question: q ?? 'Summary', answer: '', done: false, status: 'Starting' }
    if (target === 'summary') setSummary(fresh)
    else setThread((t) => [...t, fresh])
    const history: Turn[] = thread
      .filter((e) => e.done && !e.error)
      .slice(-4)
      .flatMap((e) => [
        { role: 'user' as const, text: e.question },
        { role: 'model' as const, text: e.answer },
      ])
    try {
      const events: AsyncGenerator<AiEvent> = q ? ask(ctx, { key, model }, q, history, controller.signal) : summarize(ctx, { key, model }, controller.signal)
      for await (const ev of events) {
        if (ev.type === 'text') update((e) => ({ ...e, answer: e.answer + ev.text, status: undefined }))
        else if (ev.type === 'status') update((e) => ({ ...e, status: ev.text }))
        else update((e) => ({ ...e, scope: ev.detail }))
      }
      update((e) => ({ ...e, done: true, status: undefined }))
    } catch (err) {
      const aborted = (err as Error).name === 'AbortError'
      update((e) => ({ ...e, done: true, status: undefined, error: aborted ? 'Stopped.' : (err as Error).message }))
    } finally {
      setBusy(false)
      abort.current = null
    }
  }

  const dayLines = day ? lines.filter((l) => dayOf(l.ts) === day) : []
  const connected = !!key && !!model
  const forget = () => {
    abort.current?.abort()
    clearKey()
    setKey(null)
    setModels([])
    setModel(null)
  }

  return (
    <div className="pt-5">
      <section aria-labelledby="ask-h" className="stage grain px-5 py-10 sm:px-10 sm:py-12" style={{ background: 'var(--color-tint-lilac)' }}>
        <span className="tag">
          <span className="tag-dot">
            <Sparkles size={11} />
          </span>
          Powered by Gemini, with your own key
        </span>
        <h1 id="ask-h" className="display-tall mt-5 text-[clamp(2.6rem,6vw,4.8rem)]">
          Ask the chat
          <span className="text-cobalt-ink block">Answers with receipts</span>
        </h1>
        <p className="text-ink-2 mt-4 max-w-[42rem] text-[17px]">
          Get a summary, or ask anything about what was said, in English, Gujarati or Hindi. Every cited day opens the real messages, read from your device.
        </p>

        {connected && (
          <div className="card mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 !rounded-2xl px-4 py-3 text-[14px]">
            <span className="flex items-center gap-2 font-semibold">
              <span className="size-2 rounded-full bg-[#1aa860] shadow-[0_0_0_3px_rgb(26_168_96/0.18)]" aria-hidden />
              Connected
            </span>
            <label className="text-ink-2 flex items-center gap-2">
              Model
              <select
                value={model.id}
                onChange={(e) => {
                  const m = models.find((x) => x.id === e.target.value)!
                  setModel(m)
                  saveModelChoice(m.id)
                }}
                className="border-line bg-surface text-ink max-w-[14rem] rounded-lg border px-2 py-1"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-ink-3 order-last basis-full sm:order-none sm:min-w-0 sm:flex-1 sm:basis-0">{fitsWhole(ctx, model) ? 'The whole chat fits in one request.' : 'Long chat: each question uses the most relevant conversations.'}</span>
            <button onClick={forget} className="btn btn-soft !px-3 !py-1.5 !text-[13px]">
              <KeyRound size={14} /> Forget my key
            </button>
          </div>
        )}
      </section>

      {!connected ? (
        <Connect
          ctx={{ redactions: ctx.redactions, messages: ctx.lines.length, whole: ctx.transcriptTokens < 120_000 }}
          connecting={connecting}
          error={connectError}
          onConnect={async (k, remember) => {
            setConnectError(null)
            setConnecting(true)
            try {
              const ms = await listModels(k)
              if (!ms.length) throw new GeminiError('This key has no text models available.')
              saveKey(k, remember)
              setModels(ms)
              setModel(ms.find((m) => m.id === loadModelChoice()) ?? ms[0])
              setKey(k)
            } catch (e) {
              setConnectError((e as Error).message)
            } finally {
              setConnecting(false)
            }
          }}
        />
      ) : (
        <div className="mt-5 grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          {/* Questions: the main thing you do here, so it gets the wide column. */}
          <section aria-label="Questions" className="card flex h-[min(78dvh,740px)] min-h-[520px] flex-col overflow-hidden !rounded-[28px]">
            <header className="border-line flex items-center gap-3 border-b px-5 py-3.5">
              <img src="/favicon.svg" alt="" width={36} height={36} className="size-9" />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[15px] font-semibold">Vaato</div>
                <div className="text-ink-3 truncate text-[12.5px]">{busy ? 'reading the chat…' : `knows all ${fmt(ctx.lines.length)} messages`}</div>
              </div>
              {thread.length > 0 && (
                <button onClick={() => !busy && setThread([])} disabled={busy} className="btn btn-soft !px-3 !py-1.5 !text-[13px]">
                  <RotateCcw size={13} /> New chat
                </button>
              )}
            </header>

            <div ref={scroller} className="bg-wash/60 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6" aria-live="polite">
              <div className="mx-auto max-w-[720px] space-y-3">
                <ChatBubble from="vaato">Hi! Ask me anything about this chat. I cite the days I draw from, so you can tap a date and read the messages yourself.</ChatBubble>
                {thread.length === 0 && (
                  <div className="pt-3">
                    <p className="text-ink-3 mb-2.5 text-[12.5px] font-semibold tracking-wide uppercase">Try asking</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {suggestions(a).map((s) => (
                        <button
                          key={s}
                          onClick={() => run(s, 'thread')}
                          disabled={busy}
                          className="border-line bg-surface hover:border-ink/30 rounded-2xl border px-4 py-3 text-left text-[14px] leading-snug transition-[border-color,transform] duration-150 hover:-translate-y-0.5 disabled:opacity-40"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {thread.map((ex, i) => (
                  <div key={i} className="space-y-3">
                    <ChatBubble from="you">{ex.question}</ChatBubble>
                    {!ex.answer && !ex.error ? (
                      <div className="space-y-1">
                        <TypingBubble />
                        {ex.status && <p className="text-ink-3 pl-2 text-[12px]">{ex.status}…</p>}
                      </div>
                    ) : (
                      <ChatBubble from="vaato">
                        <Answer ex={ex} onCite={setDay} compact />
                      </ChatBubble>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form
              className="border-line border-t px-3 py-3 sm:px-5"
              onSubmit={(e) => {
                e.preventDefault()
                const q = input.trim()
                if (!q) return
                setInput('')
                run(q, 'thread')
              }}
            >
              <div className="bg-wash focus-within:border-ink/25 mx-auto flex max-w-[720px] items-end gap-2 rounded-[18px] border border-transparent p-1.5 pl-4 transition-colors">
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Your question</span>
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        e.currentTarget.form?.requestSubmit()
                      }
                    }}
                    rows={1}
                    placeholder="Ask about this chat… e.g. “Kyare trip plan kari hati?”"
                    className="placeholder:text-ink-3 block max-h-32 w-full resize-none bg-transparent py-2 text-[15px] outline-none [field-sizing:content]"
                  />
                </label>
                {busy ? (
                  <button type="button" onClick={() => abort.current?.abort()} className="bg-surface grid size-10 shrink-0 place-items-center rounded-xl" aria-label="Stop">
                    <Square size={15} fill="currentColor" />
                  </button>
                ) : (
                  <button type="submit" disabled={!input.trim()} className="bg-ink text-on-ink grid size-10 shrink-0 place-items-center rounded-xl transition-opacity disabled:opacity-30" aria-label="Ask">
                    <ArrowUp size={18} />
                  </button>
                )}
              </div>
              <p className="text-ink-3 mt-2 text-center text-[11.5px]">Enter to send, Shift + Enter for a new line. Answers can be wrong; check the cited days.</p>
            </form>
          </section>

          {/* Summary: same height as the chat on wide screens, scrolling inside its card. */}
          <section aria-labelledby="summary-h" className="card flex flex-col overflow-hidden !rounded-[28px] lg:h-[min(78dvh,740px)] lg:min-h-[520px]">
            <header className="border-line flex items-center justify-between gap-3 border-b px-5 py-3.5">
              <h2 id="summary-h" className="flex items-center gap-2 text-[17px] font-semibold">
                <ScrollText size={18} aria-hidden /> Summary
              </h2>
              <button onClick={() => run(null, 'summary')} disabled={busy} className="btn btn-ink !px-3.5 !py-2 !text-[13.5px]">
                <Sparkles size={14} /> {summary?.done && !summary.error ? 'Summarize again' : summary ? 'Summarizing…' : 'Summarize'}
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              {summary ? (
                !summary.answer && !summary.error ? (
                  <div className="space-y-3" aria-busy>
                    {[92, 78, 85, 60, 88, 70].map((w, i) => (
                      <div key={i} className="bg-wash h-3.5 animate-pulse rounded-full" style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }} />
                    ))}
                    {summary.status && <p className="text-ink-3 pt-1 text-[13px]">{summary.status}…</p>}
                  </div>
                ) : (
                  <Answer ex={summary} onCite={setDay} compact />
                )
              ) : (
                <div className="flex h-full flex-col justify-center">
                  <p className="text-ink-2 text-[15px]">One read of the whole chat, written up for you:</p>
                  <ul className="mt-4 space-y-2.5">
                    {[
                      [CalendarDays, 'A timeline of what happened'],
                      [Hash, 'The topics that keep coming back'],
                      [Users, 'A line on each person'],
                      [Star, 'The moments worth remembering'],
                    ].map(([Icon, t]) => {
                      const I = Icon as typeof Star
                      return (
                        <li key={t as string} className="flex items-center gap-3 text-[15px]">
                          <span className="bg-wash grid size-8 shrink-0 place-items-center rounded-xl">
                            <I size={15} aria-hidden />
                          </span>
                          {t as string}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <MessageSheet
        open={!!day}
        onClose={() => setDay(null)}
        title={day ? fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : ''}
        note={day ? (dayLines.length ? `${fmt(dayLines.length)} messages, shown from your device` : 'No messages on this day. The model may have cited the wrong date.') : undefined}
        lines={dayLines}
        people={people}
        selfName={a.meta.selfName}
      />
    </div>
  )
}

function ChatBubble({ from, children }: { from: 'you' | 'vaato'; children: ReactNode }) {
  const reduce = useReducedMotion()
  const you = from === 'you'
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`flex ${you ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[88%] rounded-[20px] px-4 py-2.5 text-[15px] leading-relaxed shadow-[0_1px_1px_rgb(0_0_0/0.06)] ${you ? 'rounded-br-md' : 'border-line rounded-bl-md border'}`}
        style={{ background: you ? 'var(--color-bubble-out)' : 'var(--color-surface)' }}
      >
        {children}
      </div>
    </motion.div>
  )
}

function Answer({ ex, onCite, compact = false }: { ex: Exchange; onCite: (d: string) => void; compact?: boolean }) {
  return (
    <div className={compact ? '' : 'mt-4'}>
      {ex.answer && <Markdown text={ex.answer} onCite={onCite} />}
      {ex.status && <p className="text-ink-3 mt-2 animate-pulse text-[14px]">{ex.status}…</p>}
      {ex.error && (
        <p role="alert" className="bg-alert text-alert-ink mt-2 rounded-xl px-4 py-2.5 text-[14px]">
          {ex.error}
        </p>
      )}
      {ex.scope && ex.done && <p className="text-ink-3 mt-2 text-[12px]">{ex.scope}. Tap a date to read those messages.</p>}
    </div>
  )
}

function Connect({
  ctx,
  connecting,
  error,
  onConnect,
}: {
  ctx: { redactions: Record<string, number>; messages: number; whole: boolean }
  connecting: boolean
  error: string | null
  onConnect: (key: string, remember: boolean) => void
}) {
  const [value, setValue] = useState('')
  const [remember, setRemember] = useState(false)
  const [consent, setConsent] = useState(false)
  const removed = Object.entries(ctx.redactions).filter(([, n]) => n > 0)
  const points: [typeof Star, string, string][] = [
    [Send, 'What is sent', ctx.whole ? `The chat text (${fmt(ctx.messages)} messages) and Vaato’s statistics, straight from this browser to Google.` : 'Vaato’s statistics and, for each question, the conversations most relevant to it.'],
    [ShieldCheck, 'What is removed first', `${removed.length ? removed.map(([k, n]) => `${fmt(n)} ${REDACTION_LABEL[k] ?? k}`).join(', ') : 'Nothing sensitive-looking was found'}. Names stay, so answers can say who said what.`],
    [KeyRound, 'Where your key lives', 'Only in this browser. Vaato has no server in between.'],
    [CircleAlert, 'Free keys', 'With a free Gemini key, Google may use what you send to improve its products. For private chats, use a key from a billed project, or skip this feature.'],
  ]
  return (
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section aria-label="What happens to your chat" className="card p-6 sm:p-7">
        <h2 className="text-[17px] font-semibold">The one feature that leaves your device</h2>
        <ul className="mt-5 space-y-5">
          {points.map(([Icon, t, b]) => (
            <li key={t} className="flex gap-3.5">
              <span className="bg-wash grid size-9 shrink-0 place-items-center rounded-xl">
                <Icon size={16} aria-hidden />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">{t}</span>
                <span className="text-ink-2 block text-[14.5px] leading-relaxed">{b}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <form
        className="card p-6 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim() && consent) onConnect(value.trim(), remember)
        }}
      >
        <h2 className="text-[17px] font-semibold">Connect Gemini</h2>
        <label className="mt-4 block">
          <span className="text-ink-2 text-[14px] font-medium">Gemini API key</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste your key"
            className="border-line focus:border-ink bg-surface mt-1.5 w-full rounded-xl border px-3.5 py-3 text-[15px] transition-colors outline-none"
          />
        </label>
        <p className="text-ink-3 mt-2 text-[13.5px]">
          No key yet? Create one for free in{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-cobalt-ink font-medium underline-offset-4 hover:underline">
            Google AI Studio
          </a>
          . It takes about a minute.
        </p>
        <div className="border-line mt-5 space-y-3 border-t pt-5">
          <label className="flex items-start gap-3 text-[14.5px]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="accent-ink mt-1 size-4 shrink-0" />I understand this chat’s text will be sent to Google to answer my questions.
          </label>
          <label className="text-ink-2 flex items-start gap-3 text-[14.5px]">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-ink mt-1 size-4 shrink-0" />
            Remember my key on this device (otherwise it is forgotten when you close the tab)
          </label>
        </div>
        {error && (
          <p role="alert" className="bg-alert text-alert-ink mt-4 rounded-xl px-4 py-2.5 text-[14.5px]">
            {error}
          </p>
        )}
        <button type="submit" disabled={!value.trim() || !consent || connecting} className="btn btn-ink mt-6 w-full justify-center">
          {connecting ? 'Checking the key…' : 'Connect Gemini'}
        </button>
      </form>
    </div>
  )
}
