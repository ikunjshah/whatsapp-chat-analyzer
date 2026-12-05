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

  // Files shared from WhatsApp to the installed app arrive through the service worker.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('shared')) return
    history.replaceState(null, '', '/')
    caches
      .open('vaato-share')
      .then(async (c) => {
        const res = await c.match('/shared-file')
        if (!res) return
        await c.delete('/shared-file')
        const name = res.headers.get('x-file-name') ?? 'chat.zip'
        start({ type: 'bytes', bytes: await res.arrayBuffer(), name })
      })
      .catch(() => {})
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
