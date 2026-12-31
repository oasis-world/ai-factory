import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractVideos } from './comfyVideo'
import { findLoadImageNodeId, uploadReferenceImage } from './comfyVideo'
import { imageUrl, loadWorkflow, stopPrompt } from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { applyVideoSettings, type VideoSettings } from './comfyVideoSettings'
import { runComfyJob, storyClientId, extFromBlob } from './comfyJob'
import { watchStoryPrompt } from './storyComfyJob'
import {
  clearStageJob, loadStageJob, patchStageJob, saveStageJob,
} from './storyStageJobs'
import { convertWorkflow } from './workflowConvert'
import { useComfyVideoWorkflows } from './useComfyVideoWorkflows'
import type { ComfyApiGraph } from './comfyTypes'
import type { StoryProgress, StoryStyleImage, StoryVideoClip } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

interface VideoJobPayload {
  image: StoryStyleImage
  motionPrompt: string
  settings: VideoSettings
  workflowPath: string
  workflowFile: string
}

interface VideoResume {
  promptId?: string
  clientId?: string
  startedAt?: number
}

const VIDEO_TIMEOUT_MS = 20 * 60 * 1000
const VIDEO_TIMEOUT_MESSAGE = '等待 ComfyUI 生成视频超时（20 分钟）。'

/** Story Studio step 3: animate a generated style image with the i2v workflow. */
export function useStoryVideo(
  articleId: string,
  initial?: { clips: StoryVideoClip[]; activeId: string },
) {
  const workflows = useComfyVideoWorkflows()
  const [initialJob] = useState(() => loadStageJob(articleId, 'video'))
  const [clips, setClips] = useState<StoryVideoClip[]>(() => initial?.clips ?? [])
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [busy, setBusy] = useState(() => !!initialJob)
  const [progress, setProgress] = useState<StoryProgress | null>(
    () => (initialJob ? (initialJob.progress ?? { done: 0, total: 1 }) : null),
  )
  const [error, setError] = useState('')
  const clientId = useRef(initialJob?.clientId ?? '')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const articleRef = useRef(articleId)
  const jobArticleRef = useRef('')
  const activeClip = useMemo(
    () => clips.find((item) => item.id === activeId) ?? null,
    [clips, activeId],
  )

  useEffect(() => { articleRef.current = articleId }, [articleId])
  // Abort polling on unmount, but keep the ComfyUI prompt and cached progress.
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, [])

  const stop = useCallback(() => {
    if (jobArticleRef.current) clearStageJob(jobArticleRef.current, 'video')
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
  }, [])

  const runJob = useCallback(async (payload: VideoJobPayload, resume?: VideoResume) => {
    const jobArticle = articleRef.current
    if (!jobArticle) return
    const startedAt = resume?.startedAt ?? Date.now()
    if (resume?.clientId) clientId.current = resume.clientId
    if (!clientId.current) clientId.current = storyClientId('video')
    const abort = new AbortController()
    abortRef.current = abort
    jobArticleRef.current = jobArticle
    setError('')
    setBusy(true)
    if (!resume?.promptId) {
      setProgress({ done: 0, total: 1 })
      saveStageJob({
        id: `video-${startedAt}`, articleId: jobArticle, kind: 'video', startedAt,
        phase: 'generating', label: '生成视频中',
        progress: { done: 0, total: 1 }, clientId: clientId.current, payload,
      })
    } else {
      patchStageJob(jobArticle, 'video', { phase: 'generating', label: '生成视频中' })
    }
    const saveProgress = (next: StoryProgress) => {
      setProgress(next)
      patchStageJob(jobArticle, 'video', { progress: next })
    }
    try {
      let videos
      if (resume?.promptId) {
        videos = await watchStoryPrompt(
          clientId.current, resume.promptId, startedAt, VIDEO_TIMEOUT_MS, VIDEO_TIMEOUT_MESSAGE,
          abort.signal, (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
          extractVideos,
        )
      } else {
        const converted = convertWorkflow(await loadWorkflow(payload.workflowPath))
        const graph = structuredClone(converted.graph) as ComfyApiGraph
        const loadImageId = findLoadImageNodeId(graph)
        if (!loadImageId) throw new Error('这个视频工作流没有 LoadImage 节点，无法注入参考图。')
        const prompt = payload.motionPrompt.trim()
        const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
        if (positiveSlot && prompt) graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = prompt
        applyVideoSettings(graph, payload.settings)
        randomizeSeeds(graph)
        const response = await fetch(imageUrl(payload.image.image), { signal: abort.signal })
        if (!response.ok) throw new Error(`参考图读取失败 (${response.status})。`)
        const blob = await response.blob()
        const uploadedName = await uploadReferenceImage(
          blob, `story-video-ref-${Date.now()}.${extFromBlob(blob, 'png')}`, abort.signal,
        )
        graph[loadImageId].inputs.image = uploadedName
        await validateCheckpoint(graph, abort.signal)
        videos = await runComfyJob({
          graph,
          clientId: clientId.current,
          signal: abort.signal,
          extract: extractVideos,
          timeoutMs: VIDEO_TIMEOUT_MS,
          timeoutMessage: VIDEO_TIMEOUT_MESSAGE,
          onSubmitted: (promptId) => {
            activePromptId.current = promptId
            patchStageJob(jobArticle, 'video', { promptId, clientId: clientId.current })
          },
          onProgress: (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
        })
      }
      if (abort.signal.aborted || !videos?.[0]) return
      const clip: StoryVideoClip = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ref: videos[0],
        label: `${payload.image.styleLabel} · ${payload.image.sourceLabel}`,
        prompt: payload.motionPrompt.trim(),
        workflowName: payload.workflowFile,
        width: payload.settings.width,
        height: payload.settings.height,
        durationSec: payload.settings.durationSec,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      clearStageJob(jobArticle, 'video')
      setClips((prev) => [clip, ...prev])
      setActiveId(clip.id)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(jobArticle, 'video')
        setError(toMessage(cause))
      }
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [])

  useEffect(() => {
    if (!initialJob) return
    const payload = initialJob.payload as VideoJobPayload | undefined
    if (!payload?.image?.image || !payload.workflowPath || !payload.settings) {
      clearStageJob(articleId, 'video')
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runJob(payload, {
      promptId: initialJob.promptId,
      clientId: initialJob.clientId, startedAt: initialJob.startedAt,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const generate = useCallback(async (
    image: StoryStyleImage,
    motionPrompt: string,
    settings: VideoSettings,
  ) => {
    if (busy) return
    setError('')
    if (![settings.width, settings.height, settings.durationSec]
      .every((value) => Number.isFinite(value) && value > 0)) {
      setError('分辨率宽、高与时长必须是大于 0 的数值。')
      return
    }
    if (!workflows.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const workflowPath = workflows.selectedPath
    if (!workflowPath || !workflows.workflows.some((item) => item.path === workflowPath)) {
      setError('请先选择图生视频工作流（带 LoadImage 与视频输出节点）。')
      return
    }
    const article = articleRef.current
    if (!article) {
      setError('文章尚未加载完成，无法生成视频。')
      return
    }
    const workflowFile = workflowPath.split('/').pop() ?? workflowPath
    await runJob({
      image, motionPrompt, settings: { ...settings }, workflowPath, workflowFile,
    })
  }, [busy, runJob, workflows])

  return {
    ...workflows,
    clips, activeClip, activeId, selectClip: setActiveId,
    generate, stop, busy, progress, error,
  }
}

export type StoryVideoState = ReturnType<typeof useStoryVideo>
