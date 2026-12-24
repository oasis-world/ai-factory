import { useCallback, useMemo, useRef, useState } from 'react'
import { extractVideos } from './comfyVideo'
import { findLoadImageNodeId, uploadReferenceImage } from './comfyVideo'
import { imageUrl, loadWorkflow, stopPrompt } from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { applyVideoSettings, type VideoSettings } from './comfyVideoSettings'
import { runComfyJob, storyClientId, extFromBlob } from './comfyJob'
import { convertWorkflow } from './workflowConvert'
import { useComfyVideoWorkflows } from './useComfyVideoWorkflows'
import type { ComfyApiGraph } from './comfyTypes'
import type { StoryProgress, StoryStyleImage, StoryVideoClip } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Story Studio step 3: animate a generated style image with the i2v workflow. */
export function useStoryVideo(initial?: { clips: StoryVideoClip[]; activeId: string }) {
  const workflows = useComfyVideoWorkflows()
  const [clips, setClips] = useState<StoryVideoClip[]>(() => initial?.clips ?? [])
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const activeClip = useMemo(
    () => clips.find((item) => item.id === activeId) ?? null,
    [clips, activeId],
  )

  const stop = useCallback(() => {
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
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
    const workflowFile = workflowPath.split('/').pop() ?? workflowPath
    if (!clientId.current) clientId.current = storyClientId('video')
    const abort = new AbortController()
    abortRef.current = abort
    setBusy(true)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      const converted = convertWorkflow(await loadWorkflow(workflowPath))
      const graph = structuredClone(converted.graph) as ComfyApiGraph
      const loadImageId = findLoadImageNodeId(graph)
      if (!loadImageId) throw new Error('这个视频工作流没有 LoadImage 节点，无法注入参考图。')
      const prompt = motionPrompt.trim()
      const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
      if (positiveSlot && prompt) graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = prompt
      applyVideoSettings(graph, settings)
      randomizeSeeds(graph)
      const response = await fetch(imageUrl(image.image), { signal: abort.signal })
      if (!response.ok) throw new Error(`参考图读取失败 (${response.status})。`)
      const blob = await response.blob()
      const uploadedName = await uploadReferenceImage(
        blob, `story-video-ref-${Date.now()}.${extFromBlob(blob, 'png')}`, abort.signal,
      )
      graph[loadImageId].inputs.image = uploadedName
      await validateCheckpoint(graph, abort.signal)
      const videos = await runComfyJob({
        graph,
        clientId: clientId.current,
        signal: abort.signal,
        extract: extractVideos,
        timeoutMs: 20 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 生成视频超时（20 分钟）。',
        onSubmitted: (promptId) => { activePromptId.current = promptId },
        onProgress: (step, max) => setProgress({ done: 0, total: 1, step, stepMax: max }),
      })
      if (abort.signal.aborted || !videos[0]) return
      const clip: StoryVideoClip = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ref: videos[0],
        label: `${image.styleLabel} · ${image.sourceLabel}`,
        prompt,
        workflowName: workflowFile,
        width: settings.width,
        height: settings.height,
        durationSec: settings.durationSec,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      setClips((prev) => [clip, ...prev])
      setActiveId(clip.id)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [busy, workflows])

  return {
    ...workflows,
    clips, activeClip, activeId, selectClip: setActiveId,
    generate, stop, busy, progress, error,
  }
}

export type StoryVideoState = ReturnType<typeof useStoryVideo>
