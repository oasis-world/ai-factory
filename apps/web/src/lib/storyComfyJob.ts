/** Resume polling one already-submitted ComfyUI prompt from any Story stage. */

import { findHistoryError, getHistory, watchProgress } from './comfyClient'
import { wait } from './comfyRender'

type History = Awaited<ReturnType<typeof getHistory>>

export async function watchStoryPrompt<T>(
  clientId: string,
  promptId: string,
  startedAt: number,
  timeoutMs: number,
  timeoutMessage: string,
  signal: AbortSignal,
  onProgress: (step: number, max: number) => void,
  extract: (history: History) => T[],
): Promise<T[]> {
  const close = watchProgress(clientId, (event) => {
    if (event.promptId === promptId) onProgress(event.value, event.max)
  })
  try {
    const deadline = startedAt + timeoutMs
    while (Date.now() < deadline && !signal.aborted) {
      await wait(1200, signal)
      const history = await getHistory(promptId, signal)
      const error = findHistoryError(history)
      if (error) throw new Error(error)
      const found = extract(history)
      if (found.length) return found
    }
    if (!signal.aborted) throw new Error(timeoutMessage)
    return []
  } finally {
    close()
  }
}
