import { useCallback, useEffect, useRef, useState } from 'react'
import { stopPrompt } from './comfyClient'
import { cacheImages } from './imageCache'
import { storyClientId } from './comfyJob'
import { coverJobProgress, loadCoverJob, saveCoverJob, watchCoverPrompt, type StoryCoverJobCache } from './storyCoverJob'
import { makeCoverItem, runDesktopCoverStage, runMobileCoverStage } from './storyCoverStages'
import type { StoryCoverImage } from './storyCoverPrompt'
import type { ComfyWorkflows } from './useComfyWorkflows'
import type { StoryProgress } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

const newJobId = () => `cover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

/** 图文版 step 02: one prompt → mobile + desktop covers, with resumable local progress. */
export function useStoryCover(
  t2i: ComfyWorkflows,
  articleId: string,
  epoch: number,
  initial?: StoryCoverImage | null,
) {
  const [resumed] = useState<StoryCoverJobCache | null>(() => {
    const job = loadCoverJob(articleId)
    return job && job.epoch === epoch && job.promptId ? job : null
  })
  const [cover, setCover] = useState<StoryCoverImage | null>(() => initial ?? null)
  const [candidates, setCandidates] = useState<StoryCoverImage[]>([])
  const [busy, setBusy] = useState(() => !!resumed)
  const [phase, setPhase] = useState<'idle' | 'mobile' | 'desktop'>(() => resumed?.phase ?? 'idle')
  const [progress, setProgress] = useState<StoryProgress | null>(() => resumed ? coverJobProgress(resumed) : null)
  const [error, setError] = useState('')
  const [seenEpoch, setSeenEpoch] = useState(epoch)
  const jobRef = useRef<StoryCoverJobCache | null>(null)
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const epochRef = useRef(epoch)
  const previousEpochRef = useRef(epoch)
  const articleRef = useRef(articleId)

  useEffect(() => { articleRef.current = articleId }, [articleId])
  useEffect(() => { epochRef.current = epoch }, [epoch])
  // Abort polling on unmount, but keep the ComfyUI job and its cached progress.
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, [])

  useEffect(() => {
    if (previousEpochRef.current === epoch) return
    previousEpochRef.current = epoch
    const tracked = jobRef.current
    abortRef.current?.abort()
    abortRef.current = null
    jobRef.current = null
    if (tracked) saveCoverJob(tracked.articleId, null)
  }, [epoch])

  if (seenEpoch !== epoch) {
    setSeenEpoch(epoch); setCover(null); setCandidates([]); setError('')
    setBusy(false); setPhase('idle'); setProgress(null)
  }

  const persistJob = useCallback((job: StoryCoverJobCache) => {
    jobRef.current = job
    saveCoverJob(job.articleId, job)
    setPhase(job.phase)
    setProgress(coverJobProgress(job))
    setBusy(true)
    return job
  }, [])

  const updateJob = useCallback((patch: Partial<StoryCoverJobCache>) => {
    return jobRef.current ? persistJob({ ...jobRef.current, ...patch }) : null
  }, [persistJob])

  const finish = useCallback(() => {
    const tracked = jobRef.current
    if (tracked) saveCoverJob(tracked.articleId, null)
    abortRef.current = null
    activePromptId.current = ''
    jobRef.current = null
    setBusy(false)
    setPhase('idle')
    setProgress(null)
  }, [])

  const stop = useCallback(() => {
    const promptId = jobRef.current?.promptId || activePromptId.current
    abortRef.current?.abort()
    if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
    finish()
  }, [finish])

  const select = useCallback((item: StoryCoverImage) => setCover(item), [])

  const runDesktop = useCallback(async (job: StoryCoverJobCache, signal: AbortSignal) => {
    updateJob({ phase: 'desktop', done: 1, total: 2, step: 0, stepMax: 0, promptId: undefined })
    try {
      const desktop = await runDesktopCoverStage(job, signal, {
        onSubmitted: (promptId) => { activePromptId.current = promptId; updateJob({ promptId }) },
        onProgress: (step, max) => updateJob({ step, stepMax: max }),
      })
      if (signal.aborted || epochRef.current !== job.epoch || !desktop[0] || !job.mobileItem) return
      const item: StoryCoverImage = { ...job.mobileItem, desktopImage: desktop[0] }
      setCandidates((prev) => prev.map((entry) => entry.id === item.id ? item : entry))
      setCover(item)
      void cacheImages([desktop[0]])
      updateJob({ done: 2, total: 2, step: 0, stepMax: 0, promptId: undefined })
    } catch (cause) {
      if (!signal.aborted) setError(`电脑版封面生成失败，已先用手机版：${toMessage(cause)}`)
    } finally {
      if (abortRef.current?.signal === signal) finish()
    }
  }, [finish, updateJob])

  // Resume after reload: cached progress is already shown, now keep polling ComfyUI.
  useEffect(() => {
    const cached = loadCoverJob(articleId)
    if (!cached || cached.epoch !== epoch || !cached.promptId) {
      if (cached) saveCoverJob(articleId, null)
      return
    }
    const abort = new AbortController()
    abortRef.current = abort
    jobRef.current = cached
    activePromptId.current = cached.promptId
    void (async () => {
      try {
        const images = await watchCoverPrompt(
          cached.clientId, cached.promptId!, cached.startedAt, abort.signal,
          (step, max) => updateJob({ step, stepMax: max }),
        )
        if (abort.signal.aborted || !images[0]) return
        if (cached.phase === 'desktop') {
          if (cached.mobileItem) {
            const item: StoryCoverImage = { ...cached.mobileItem, desktopImage: images[0] }
            setCandidates((prev) => prev.map((entry) => entry.id === item.id ? item : entry))
            setCover(item)
            void cacheImages([images[0]])
          }
          finish()
          return
        }
        const item = makeCoverItem(images[0], cached)
        setCandidates((prev) => [item, ...prev].slice(0, 6))
        setCover(item)
        void cacheImages([item.image])
        updateJob({ mobileItem: item, promptId: undefined })
        await runDesktop(jobRef.current!, abort.signal)
      } catch (cause) {
        if (!abort.signal.aborted) { setError(toMessage(cause)); finish() }
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const generate = useCallback(async (request: {
    prompt: string
    styleId: string
    idea: string
    workflowPath?: string
  }) => {
    if (busy) return
    if (!t2i.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const path = request.workflowPath || t2i.selectedPath
    if (!path || !t2i.workflows.some((item) => item.path === path)) {
      setError('请选择一个文生图工作流（带提示词输入、无 LoadImage 节点）。')
      return
    }
    const owner = articleRef.current
    if (!owner) {
      setError('文章尚未加载完成，无法生成封面。')
      return
    }
    const abort = new AbortController()
    abortRef.current = abort
    const job = persistJob({
      id: newJobId(), articleId: owner, epoch: epochRef.current, clientId: storyClientId('cover'),
      phase: 'mobile', done: 0, total: 2, step: 0, stepMax: 0,
      startedAt: Date.now(), prompt: request.prompt, styleId: request.styleId,
      idea: request.idea, workflowPath: path,
      seed: Math.floor(Math.random() * 2 ** 31),
    })
    setError('')
    try {
      const mobile = await runMobileCoverStage(job, job.seed, abort.signal, {
        onSubmitted: (promptId) => { activePromptId.current = promptId; updateJob({ promptId }) },
        onProgress: (step, max) => updateJob({ step, stepMax: max }),
      })
      if (abort.signal.aborted || epochRef.current !== job.epoch || !mobile[0]) return
      const item = makeCoverItem(mobile[0], job)
      setCandidates((prev) => [item, ...prev].slice(0, 6))
      setCover(item)
      void cacheImages([item.image])
      updateJob({ mobileItem: item, done: 1, step: 0, stepMax: 0, promptId: undefined })
      await runDesktop(jobRef.current!, abort.signal)
    } catch (cause) {
      if (!abort.signal.aborted) { setError(toMessage(cause)); finish() }
    }
  }, [busy, finish, persistJob, runDesktop, updateJob, t2i])

  return { cover, candidates, busy, phase, progress, error, generate, stop, select, setError }
}

export type StoryCoverState = ReturnType<typeof useStoryCover>
