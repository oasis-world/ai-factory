import { findHistoryError, getHistory, stopPrompt, submitPrompt, watchProgress } from './comfyClient'
import { wait } from './comfyRender'
import type { ComfyApiGraph } from './comfyTypes'

export interface ComfyJobOptions<T> {
  graph: ComfyApiGraph
  clientId: string
  signal: AbortSignal
  extract: (entry: Awaited<ReturnType<typeof getHistory>>) => T[]
  timeoutMs: number
  timeoutMessage: string
  onProgress?: (step: number, max: number, node?: string) => void
  onSubmitted?: (promptId: string) => void
  /** False keeps the ComfyUI job running when the browser disconnects (for resume). */
  cancelOnAbort?: boolean
}

/** Submit one API graph, watch sampling progress and poll until `extract` finds output. */
export async function runComfyJob<T>(options: ComfyJobOptions<T>): Promise<T[]> {
  const { graph, clientId, signal, extract, timeoutMs, timeoutMessage } = options
  let activeId = ''
  const closeWatch = watchProgress(clientId, (event) => {
    if (event.promptId !== activeId) return
    options.onProgress?.(event.value, event.max, event.node)
  })
  try {
    const promptId = await submitPrompt(graph, clientId, signal)
    activeId = promptId
    options.onSubmitted?.(promptId)
    if (signal.aborted) {
      if (options.cancelOnAbort !== false) {
        await stopPrompt(promptId).catch(() => { /* best effort */ })
      }
      return []
    }
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline && !signal.aborted) {
      await wait(1200, signal)
      const history = await getHistory(promptId, signal)
      const error = findHistoryError(history)
      if (error) throw new Error(error)
      const found = extract(history)
      if (found.length) return found
    }
    if (signal.aborted) return []
    throw new Error(timeoutMessage)
  } finally {
    closeWatch()
  }
}

export function storyClientId(prefix: string): string {
  return `ai-factory-story-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function fileExtOf(filename: string, fallback: string): string {
  const ext = filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext.length <= 5 ? ext : fallback
}

export function extFromBlob(blob: Blob, fallback = 'png'): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/flac': 'flac',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
  }
  return map[blob.type.split(';')[0].trim().toLowerCase()] ?? fallback
}
