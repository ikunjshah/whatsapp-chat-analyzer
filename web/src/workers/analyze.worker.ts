/// <reference lib="webworker" />
import { toChatLines } from '../lib/ai/transcript'
import { analyze } from '../lib/analysis/engine'
import { loadTrainedLanguageModel } from '../lib/nlp/charngram'
import { decodeExport } from '../lib/parser/ingest'
import { parseChat } from '../lib/parser/parser'
import type { WorkerRequest, WorkerResponse } from './protocol'

const post = (msg: WorkerResponse) => (self as unknown as Worker).postMessage(msg)

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  try {
    post({ type: 'progress', stage: 'Loading the language model', p: 0 })
    // Falls back to the lexicon baseline when no trained model is deployed.
    await loadTrainedLanguageModel()
    post({ type: 'progress', stage: 'Opening the export', p: 0.01 })
    const { text } = req.type === 'bytes' ? decodeExport(new Uint8Array(req.bytes), req.name) : { text: req.text }
    post({ type: 'progress', stage: 'Parsing messages', p: 0.03 })
    const parsed = parseChat(text)
    if (parsed.messages.length === 0) {
      post({ type: 'error', message: parsed.warnings[0] ?? 'No messages found.' })
      return
    }
    const analysis = analyze(parsed, {
      onProgress: (stage, p) => post({ type: 'progress', stage, p }),
    })
    post({ type: 'done', analysis, warnings: parsed.warnings, lines: toChatLines(parsed.messages) })
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
