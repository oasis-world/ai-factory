import { useCallback, useRef, useState } from 'react'
import {
  appendPageCandidate, latestPageRender, newId, type ComicProject, type ComicRenderImage,
} from './comicStore'
import { pageNegativeOf, pagePromptOf } from './comicPagePrompt'
import { pickNegativeSlot, pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'
import { applyResolutionToGraph, RESOLUTION_UNSUPPORTED_MESSAGE } from './comfyResolution'
import type { OutputResolution } from './outputResolution'
import { wait } from './comfyRender'
import { patchJob } from './comicJobs'
import { cacheRemoteImage } from './imageCache'
import { ensureCloudUserId } from './cloudComic'
import { isSupabaseConfigured } from './supabaseConfig'
import {
  cancelComfyJob, fetchComfyJob, fetchConnectorWorkflowRaw, renderResultUrl, submitComfyJob,
} from './comfyJobs'
import type { ConnectorWorkflows } from './useConnectorWorkflows'
import type { RenderProgress, S4Base } from './comicRenderTypes'
import type { ComfyApiGraph } from './comfyTypes'

const DEADLINE_MS = 10 * 60 * 1000

/**
 * Connector render path for the 05 card: the prompt is injected into the
 * synced workflow here (same conversion/slots as local mode), the finished
 * API graph is queued in comfy_jobs, and the connector process on the
 * ComfyUI machine renders it and uploads the result to cloud storage.
 */
export function useComicConnectorRender(base: S4Base, connector: ConnectorWorkflows) {
  const [rendering, setRendering] = useState(false)
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const jobIdRef = useRef('')

  const render = useCallback(async (project: ComicProject, resolution: OutputResolution) => {
    if (!isSupabaseConfigured()) {
      base.setError('未配置云端 Supabase，本地连接器模式不可用（本地模式直连本机 ComfyUI 即可）。', 'images')
      return
    }
    const workflowPath = connector.selectedPath
    if (!workflowPath) {
      base.setError('请先选择出图工作流（由连接器同步到云端）。若列表为空，请先在本地运行 npm run connector。', 'images')
      return
    }
    const pagePrompt = pagePromptOf(base, project)
    if (!pagePrompt) return
    const pageNegative = pageNegativeOf(project)
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    const workflowName = workflowPath.split('/').pop()?.replace(/\.json$/i, '') || workflowPath

    let graph: ComfyApiGraph
    let negativeUsed = false
    const previous = latestPageRender(project, page)
    try {
      const converted = convertWorkflow(await fetchConnectorWorkflowRaw(workflowPath))
      const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
      if (!positiveSlot) throw new Error('工作流里没有找到可写入的正向提示词输入。')
      graph = structuredClone(converted.graph) as ComfyApiGraph
      graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = pagePrompt
      // Same seed rule as local mode: first render keeps the saved seed.
      if (previous) randomizeSeeds(graph)
      const negativeSlot = pickNegativeSlot(converted.slots, positiveSlot, converted.graph)
      if (negativeSlot && pageNegative) {
        graph[negativeSlot.nodeId].inputs[negativeSlot.inputName] = pageNegative
        negativeUsed = true
      }
      if (!applyResolutionToGraph(graph, resolution).applied) {
        throw new Error(RESOLUTION_UNSUPPORTED_MESSAGE)
      }
    } catch (cause: unknown) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'images')
      return
    }

    const operation = previous ? 's4-regenerate' : 's4-render'
    let failure = ''
    const started = Date.now()
    const signal = base.beginRun(operation, 'comfy-connector', '生成中…', 'images', {
      projectId: project.id, kind: 'comfy', imageScope: 'page',
      detail: JSON.stringify({
        pageId: page.id, width: resolution.width, height: resolution.height,
      }),
      workflowName, promptText: pagePrompt,
    })
    setRendering(true)
    setProgress({ done: 0, total: 1 })
    try {
      const ownerId = await ensureCloudUserId().catch(() => null)
      const jobId = await submitComfyJob({ graph, workflowName, promptText: pagePrompt, ownerId })
      jobIdRef.current = jobId
      if (base.activeJobId.current) {
        patchJob(base.activeJobId.current, {
          promptId: jobId, panelId: page.id, promptText: pagePrompt, workflowName,
        })
      }
      let resultPath = ''
      let resultFilename = ''
      while (Date.now() - started < DEADLINE_MS && !signal.aborted) {
        const job = await fetchComfyJob(jobId)
        setProgress({ done: 0, total: 1, step: job.progress, stepMax: 100 })
        if (job.status === 'succeeded') {
          resultPath = job.result_path ?? ''
          resultFilename = job.result_filename ?? ''
          break
        }
        if (job.status === 'failed') throw new Error(job.error || '连接器出图失败。')
        if (job.status === 'cancelled') throw new Error('任务已停止（连接器侧取消）。')
        await wait(2000, signal)
      }
      if (signal.aborted) return
      if (!resultPath) {
        void cancelComfyJob(jobId).catch(() => { /* best effort */ })
        throw new Error('等待连接器出图超时（10 分钟），请确认本地连接器（npm run connector）正在运行。')
      }
      const url = renderResultUrl(resultPath)
      const ref = {
        filename: resultFilename || `connector-${jobId.slice(0, 8)}.png`,
        subfolder: 'connector', type: 'output', dataUrl: url,
      }
      try { await cacheRemoteImage(ref, url) } catch { /* the cloud URL still works */ }
      const created: ComicRenderImage = {
        id: newId(), panelId: page.id, scope: 'page', promptId: jobId,
        workflowName, prompt: pagePrompt,
        negativePrompt: negativeUsed ? pageNegative : '',
        images: [ref], status: 'review',
        version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: Date.now() - started,
      }
      base.update(base.projects.map((item) => item.id === project.id
        ? appendPageCandidate(item, created)
        : item))
      setProgress({ done: 1, total: 1 })
    } catch (cause: unknown) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        base.setError(failure, 'images')
      }
    } finally {
      jobIdRef.current = ''
      base.addLog({
        operation, provider: 'comfy-connector', model: workflowName,
        durationMs: Date.now() - started, inputChars: pagePrompt.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setRendering(false)
      setProgress(null)
    }
  }, [base, connector.selectedPath])

  const stop = useCallback(() => {
    const jobId = jobIdRef.current
    if (jobId) void cancelComfyJob(jobId).catch(() => { /* best effort */ })
    base.stop()
  }, [base])

  return { connectorRendering: rendering, connectorProgress: progress, renderViaConnector: render, stopConnector: stop }
}
