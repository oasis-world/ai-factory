import { useCallback, useRef, useState } from 'react'
import {
  findHistoryError, getHistory, imageUrl, loadWorkflow,
  stopPrompt, submitPrompt, watchProgress,
} from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { extractVideos, findLoadImageNodeId, uploadReferenceImage } from './comfyVideo'
import { applyVideoSettings, type VideoSettings } from './comfyVideoSettings'
import { wait } from './comfyRender'
import { patchJob } from './comicJobs'
import { approvedPageRender, newId, type ComicProject } from './comicStore'
import {
  appendVideo, defaultMotionPrompt, latestVideo, referenceKeyOf, videoReferenceOf,
} from './comicVideos'
import { useComicVideoUpload } from './useComicVideoUpload'
import type { ComicLogEntry } from './useComicLog'
import type { ComfyApiGraph } from './comfyTypes'
import type { RenderProgress, S4Base } from './comicRenderTypes'
import { useComfyVideoWorkflows } from './useComfyVideoWorkflows'
import { convertWorkflow } from './workflowConvert'

/** Indexed by blob type so the uploaded filename keeps a decodable suffix. */
const EXT_BY_TYPE: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
}

/** Local ComfyUI image-to-video path for the 06 card (card-05 image = first frame). */
export function useComicVideo(base: S4Base) {
  const videoWorkflows = useComfyVideoWorkflows()
  const localUpload = useComicVideoUpload(base)
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const [rendering, setRendering] = useState(false)
  const clientId = useRef('')
  const activePromptId = useRef('')
  // Set when the user stops before the submitted prompt id is known.
  const stopRequested = useRef(false)

  const renderVideo = useCallback(async (
    project: ComicProject, motionPrompt: string, settings: VideoSettings,
  ) => {
    stopRequested.current = false
    if (![settings.width, settings.height, settings.durationSec]
      .every((value) => Number.isFinite(value) && value > 0)) {
      base.setError('分辨率宽、高与时长必须是大于 0 的数值。', 'video')
      return
    }
    if (!videoWorkflows.status) {
      base.setError('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。', 'video')
      return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    // The reference frame is the card-06 uploaded override when set, else
    // the approved card-05 render (the formal page image, never a
    // still-in-review regenerate candidate).
    const overrideRef = videoReferenceOf(project, page.id)
    const source = approvedPageRender(project, page)
    const sourceRef = overrideRef ?? source?.images[0]
    if (!sourceRef) {
      base.setError('请先在第 05 卡生成图片并点「下一步」通过，再生成视频。', 'video')
      return
    }
    const refKey = referenceKeyOf(project, page) ?? ''
    const workflowPath = videoWorkflows.selectedPath
    if (!workflowPath) {
      base.setError('请先选择图生视频工作流（带 LoadImage 与视频输出节点），再生成视频。', 'video')
      return
    }
    if (!videoWorkflows.workflows.some((item) => item.path === workflowPath)) {
      base.setError('所选视频工作流已不在列表中，请刷新连接或重新选择。', 'video')
      return
    }
    const workflowFile = workflowPath.split('/').pop() || workflowPath
    let converted: ReturnType<typeof convertWorkflow>
    try {
      converted = convertWorkflow(await loadWorkflow(workflowPath))
    } catch (cause) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'video')
      return
    }
    const graph = structuredClone(converted.graph) as ComfyApiGraph
    const loadImageId = findLoadImageNodeId(graph)
    if (!loadImageId) {
      base.setError('这个工作流没有 LoadImage 节点，无法注入第 05 卡的参考图。请换一个图生视频工作流。', 'video')
      return
    }
    const previous = latestVideo(project, page.id)
    // Motion text: the user's edit wins; an emptied field falls back to the
    // approved panel prompt, exactly what card 05 rendered from.
    const promptText = motionPrompt.trim() || defaultMotionPrompt(project, page)
    const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
    if (positiveSlot && promptText) {
      graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = promptText
    }
    // First render keeps the workflow's saved seed; a regenerate differs.
    if (previous) randomizeSeeds(graph)
    // Card-06 size/duration written into the workflow's own size/length
    // inputs (best-effort by shape; workflows without them keep their own).
    applyVideoSettings(graph, settings)

    // Upload the reference frame, then point the first LoadImage at it.
    let uploadedName: string
    try {
      const response = await fetch(imageUrl(sourceRef))
      if (!response.ok) throw new Error(`参考图读取失败 (${response.status})，请确认本机 ComfyUI 仍在运行。`)
      const blob = await response.blob()
      const ext = EXT_BY_TYPE[blob.type] ?? 'png'
      const filename = `ai-factory-ref-${refKey.slice(0, 16).replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}.${ext}`
      uploadedName = await uploadReferenceImage(blob, filename)
    } catch (cause) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'video')
      return
    }
    graph[loadImageId].inputs.image = uploadedName

    const operation: ComicLogEntry['operation'] = previous ? 's6-regenerate' : 's6-video'
    if (!clientId.current) {
      clientId.current = `ai-factory-video-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const signal = base.beginRun(
      operation, 'comfyui', '生成视频中…', 'video',
      {
        projectId: project.id, kind: 'comfy',
        detail: JSON.stringify({
          pageId: page.id, sourceImageId: refKey,
          width: settings.width, height: settings.height,
          durationSec: settings.durationSec,
        }),
        workflowName: workflowFile, promptText,
      },
    )
    const closeWatch = watchProgress(clientId.current, (event) => {
      if (event.promptId !== activePromptId.current) return
      setProgress((prev) => prev ? {
        ...prev, step: event.value, stepMax: event.max, stepNode: event.node,
      } : prev)
    })
    let failure = ''
    const startedAt = Date.now()
    setProgress({ done: 0, total: 1 })
    setRendering(true)
    try {
      await validateCheckpoint(converted.graph, signal)
      const promptId = await submitPrompt(graph, clientId.current, signal)
      activePromptId.current = promptId
      // Stop clicked while submitting: cancel it now that its id is known.
      if (stopRequested.current) {
        await stopPrompt(promptId)
        return
      }
      if (base.activeJobId.current) {
        patchJob(base.activeJobId.current, {
          promptId, panelId: page.id, promptText,
        })
      }
      let videos: ReturnType<typeof extractVideos> = []
      // Video renders run far longer than stills; allow 20 minutes.
      const deadline = Date.now() + 20 * 60 * 1000
      while (Date.now() < deadline && !signal.aborted) {
        await wait(1500, signal)
        const history = await getHistory(promptId, signal)
        const error = findHistoryError(history)
        if (error) { failure = error; break }
        videos = extractVideos(history)
        if (videos.length) break
      }
      if (signal.aborted) return
      if (failure) throw new Error(failure)
      if (!videos.length) throw new Error('等待 ComfyUI 生成视频超时（20 分钟）')
      const created = {
        id: newId(), pageId: page.id, sourceImageId: refKey, promptId,
        workflowName: workflowFile, prompt: positiveSlot ? promptText : '',
        width: settings.width, height: settings.height,
        durationSec: settings.durationSec,
        videos, version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: Date.now() - startedAt,
      }
      base.update(base.projects.map((item) => item.id === project.id
        ? appendVideo(item, created)
        : item))
      setProgress((prev) => prev ? { ...prev, done: 1 } : prev)
    } catch (cause) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        base.setError(failure, 'video')
      }
    } finally {
      closeWatch()
      base.addLog({
        operation, provider: 'comfyui', model: workflowFile,
        durationMs: Date.now() - startedAt, inputChars: promptText.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setProgress(null)
      setRendering(false)
    }
  }, [base, videoWorkflows])

  /** Abort locally, then really stop the running prompt inside ComfyUI. */
  const stopVideo = useCallback(() => {
    stopRequested.current = true
    const promptId = activePromptId.current
    activePromptId.current = ''
    if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
    base.stop()
  }, [base])

  return {
    videoWorkflows,
    videoProgress: progress,
    videoRendering: rendering,
    renderVideo: (project: ComicProject, motionPrompt: string, settings: VideoSettings) =>
      void renderVideo(project, motionPrompt, settings),
    ...localUpload,
    stopVideo,
  }
}
