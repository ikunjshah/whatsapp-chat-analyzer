import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { ChatLine } from './lib/ai/transcript'
import type { Analysis } from './lib/analysis/types'
import { Landing } from './components/Landing'
import { runAnalysis, type WorkerRequest } from './workers/protocol'

type State =
  | { kind: 'idle'; error: string | null }
  | { kind: 'working'; stage: string; p: number }
  | { kind: 'ready'; analysis: Analysis; warnings: string[]; lines: ChatLine[] }

const MIN_PROCESSING_MS = 900
const Dashboard = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.Dashboard })))

export default function App() {
  const [state, setState] = useState<State>({ kind: 'idle', error: null })

  const start = useCallback(async (req: WorkerRequest) => {
    setState({ kind: 'working', stage: 'Opening the export', p: 0 })
    const t0 = performance.now()
    try {
      const res = await runAnalysis(req, (stage, p) => setState({ kind: 'working', stage, p }))
      const wait = MIN_PROCESSING_MS - (performance.now() - t0)
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      setState({ kind: 'ready', ...res })
      window.scrollTo({ top: 0 })
    } catch (e) {
      setState({ kind: 'idle', error: e instanceof Error ? e.message : String(e) })
    }
  }, [])

  const onFile = useCallback(
    async (f: File) => {
      if (f.size > 200 * 1024 * 1024) {
        setState({ kind: 'idle', error: 'That file is over 200 MB. Export the chat again with "Without media".' })
        return
      }
      start({ type: 'bytes', bytes: await f.arrayBuffer(), name: f.name })
    },
    [start],
  )

  const onSample = useCallback(
    async (kind: 'personal' | 'group') => {
      const { samplePersonal, sampleGroup } = await import('./samples/generate')
      start({ type: 'text', text: kind === 'personal' ? samplePersonal() : sampleGroup() })
    },
    [start],
  )

  // Files shared from WhatsApp to the installed app arrive through the service worker
  // (public/sw.js), which leaves them in a cache and opens /?shared=…
  useEffect(() => {
    const flag = new URLSearchParams(location.search).get('shared')
    if (flag === null) return
    history.replaceState(null, '', '/')
    const fail = (error: string) => setState({ kind: 'idle', error })
    const retry = 'Export the chat from WhatsApp again (Without media) and share it to Vaato, or tap Choose your chat file on this page.'
    // "missing": the share reached the server instead of the app, which happens if the
    // app had not finished installing. Opening it once fixes that.
    if (flag === 'missing') return fail(`The shared chat didn’t reach Vaato because the app was still setting up. Close and reopen Vaato once, then share again. ${retry}`)
    setState({ kind: 'working', stage: 'Opening the shared chat', p: 0 })
    ;(async () => {
      try {
        const c = await caches.open('vaato-share')
        const [file, meta, err] = await Promise.all([c.match('/shared-file'), c.match('/shared-meta'), c.match('/shared-error')])
        await Promise.all(['/shared-file', '/shared-meta', '/shared-error'].map((k) => c.delete(k)))
        if (!file) {
          const reason = err ? ((await err.json()) as { reason?: string }).reason : undefined
          return fail(reason === 'empty' ? `WhatsApp didn’t include a chat file in the share. ${retry}` : `The shared chat couldn’t be opened. ${retry}`)
        }
        const info = meta ? ((await meta.json()) as { name?: string }) : {}
        const bytes = await file.arrayBuffer()
        if (bytes.byteLength > 200 * 1024 * 1024) return fail('That file is over 200 MB. Export the chat again with "Without media".')
        start({ type: 'bytes', bytes, name: info.name ?? 'WhatsApp chat' })
      } catch {
        fail(`The shared chat couldn’t be opened. ${retry}`)
      }
    })()
  }, [start])

  if (state.kind === 'ready')
    return (
      <Suspense fallback={<Processing stage="Drawing the charts" p={1} />}>
        <Dashboard a={state.analysis} lines={state.lines} warnings={state.warnings} onReset={() => setState({ kind: 'idle', error: null })} />
      </Suspense>
    )
  if (state.kind === 'working') return <Processing stage={state.stage} p={state.p} />
  return <Landing onFile={onFile} onSample={onSample} error={state.error} />
}

function Processing({ stage, p }: { stage: string; p: number }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col justify-center px-6" role="status" aria-live="polite">
      <span className="display-wide text-[26px] font-bold">vaato</span>
      <p className="display mt-10 text-[clamp(2rem,5vw,3rem)] font-semibold">{stage}…</p>
      <div className="bg-wash mt-6 h-2 overflow-hidden rounded-full">
        <div className="bg-ink h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(4, p * 100)}%` }} />
      </div>
      <p className="text-ink-2 mt-5 text-[15px]">Running on this device. Nothing is uploaded.</p>
    </div>
  )
}
