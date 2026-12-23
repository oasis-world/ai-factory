import { useCallback, useRef, useState } from 'react'
import { createS1Engine } from '@comic'
import type { LLMProvider } from '@llm'
import { estimateDuration } from './comicEstimate'
import { addJob, removeJob } from './comicJobs'
import type { ComicLogEntry } from './useComicLog'

/** Which pipeline card owns a piece of status information. */
export type ComicScope = 'provider' | 'story' | 'pages' | 'prompts' | 'images' | 'export' | 'video' | 'voice'

/** Enough context to rebuild a generation after an interrupted reload. */
export interface RunMeta {
  projectId?: string
  kind?: 'comfy' | 'llm'
  detail?: string
  workflowName?: string
  promptId?: string
  panelId?: string
  /** 'page' marks a whole-page S4 render; absent means legacy per-panel. */
  imageScope?: 'panel' | 'page'
  promptText?: string
}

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
  const jobRef = useRef<string | null>(null)

  const beginRun = useCallback((
    operation: ComicLogEntry['operation'], providerId: string, label: string, scope: ComicScope,
    meta: RunMeta = {},
  ) => {
    abortRef.current?.abort()
    if (jobRef.current) removeJob(jobRef.current)
    const controller = new AbortController()
    abortRef.current = controller
    const estimate = estimateDuration(logs, operation, providerId, model)
    const job = addJob({
      projectId: meta.projectId ?? '', operation, scope, label,
      kind: meta.kind ?? 'llm', estimateMs: estimate, detail: meta.detail,
      workflowName: meta.workflowName, promptId: meta.promptId,
      panelId: meta.panelId, imageScope: meta.imageScope, promptText: meta.promptText,
    })
    jobRef.current = job.id
    setBusy(true)
    setError('', scope)
    setRunId((value) => value + 1)
    setOperationLabel(label)
    setOperation(operation)
    setEstimateMs(estimate)
    return controller.signal
  }, [logs, model, setBusy, setError])

  /** The job record stays on disk if the page is reloaded mid-generation. */
  const finishJob = useCallback(() => {
    if (jobRef.current) removeJob(jobRef.current)
    jobRef.current = null
  }, [])

  /** Cancel the in-flight call; callers treat an abort as a non-error stop. */
  const stop = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    finishJob()
    setBusy(false)
  }, [finishJob, setBusy])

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

  return {
    runId, estimateMs, operationLabel, operation,
    beginRun, stop, makeEngine, finishJob, activeJobId: jobRef,
  }
}
