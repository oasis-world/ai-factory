import { useCallback, useRef, useState } from 'react'
import { createS1Engine } from '@comic'
import type { LLMProvider } from '@llm'
import { estimateDuration } from './comicEstimate'
import type { ComicLogEntry } from './useComicLog'

/** Which pipeline card owns a piece of status information. */
export type ComicScope = 'provider' | 'outline' | 'segments' | 'pages' | 'prompts'
  | 'images' | 'deliver'

interface Params {
  logs: ComicLogEntry[]
  getProvider: () => LLMProvider
  model: string
  setBusy: (value: boolean) => void
  setError: (message: string, scope: ComicScope) => void
}

/** Run state + config validation shared by all Comic S1 model calls. */
export function useComicRun({
  logs, getProvider, model, setBusy, setError,
}: Params) {
  const [runId, setRunId] = useState(0)
  const [estimateMs, setEstimateMs] = useState(30000)
  const [operationLabel, setOperationLabel] = useState('模型生成中…')
  const [operation, setOperation] = useState<ComicLogEntry['operation'] | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const beginRun = useCallback((
    operation: ComicLogEntry['operation'], providerId: string, label: string, scope: ComicScope,
  ) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setBusy(true)
    setError('', scope)
    setRunId((value) => value + 1)
    setOperationLabel(label)
    setOperation(operation)
    setEstimateMs(estimateDuration(logs, operation, providerId, model))
    return controller.signal
  }, [logs, model, setBusy, setError])

  /** Cancel the in-flight call; callers treat an abort as a non-error stop. */
  const stop = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setBusy(false)
  }, [setBusy])

  // Validate config before flipping `busy`, so a missing model/key does not
  // produce a progress bar that flashes and vanishes without a visible reason.
  const makeEngine = useCallback((scope: ComicScope) => {
    try {
      return createS1Engine(getProvider())
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : String(cause), scope)
      return null
    }
  }, [getProvider, setError])

  return { runId, estimateMs, operationLabel, operation, beginRun, stop, makeEngine }
}
