import type { ChatLine } from '../lib/ai/transcript'
import type { Analysis } from '../lib/analysis/types'

export type WorkerRequest = { type: 'bytes'; bytes: ArrayBuffer; name: string } | { type: 'text'; text: string }

export type WorkerResponse =
  | { type: 'progress'; stage: string; p: number }
  | { type: 'done'; analysis: Analysis; warnings: string[]; lines: ChatLine[] }
  | { type: 'error'; message: string }

export function runAnalysis(req: WorkerRequest, onProgress: (stage: string, p: number) => void): Promise<{ analysis: Analysis; warnings: string[]; lines: ChatLine[] }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data
      if (msg.type === 'progress') onProgress(msg.stage, msg.p)
      else {
        worker.terminate()
        if (msg.type === 'done') resolve({ analysis: msg.analysis, warnings: msg.warnings, lines: msg.lines })
        else reject(new Error(msg.message))
      }
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'The analysis worker crashed.'))
    }
    if (req.type === 'bytes') worker.postMessage(req, [req.bytes])
    else worker.postMessage(req)
  })
}
