/** ComfyUI mobile/desktop cover stages shared by fresh runs and reload resume. */

import { extractImages } from './comfyClient'
import type { ComfyOutputImage } from './comfyTypes'
import { runComfyJob } from './comfyJob'
import { buildTextToImageGraph } from './comfyTextToImage'
import { validateCheckpoint } from './comfyValidate'
import {
  coverStyleOf, STORY_COVER_DESKTOP_RESOLUTION, STORY_COVER_MOBILE_RESOLUTION,
  type StoryCoverImage,
} from './storyCoverPrompt'
import type { StoryCoverJobCache } from './storyCoverJob'

export function makeCoverItem(image: ComfyOutputImage, job: StoryCoverJobCache): StoryCoverImage {
  const style = coverStyleOf(job.styleId)
  return {
    id: job.mobileItem?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    image, styleId: style.id, styleLabel: style.label,
    prompt: job.prompt, idea: job.idea,
    createdAt: Date.now(), durationMs: Date.now() - job.startedAt,
  }
}

export async function runMobileCoverStage(
  job: StoryCoverJobCache, seed: number | undefined, signal: AbortSignal,
  hooks: {
    onSubmitted: (promptId: string) => void
    onProgress: (step: number, max: number) => void
  },
): Promise<ComfyOutputImage[]> {
  const graph = await buildTextToImageGraph(
    job.workflowPath, job.prompt, STORY_COVER_MOBILE_RESOLUTION, seed,
  )
  if (signal.aborted) return []
  await validateCheckpoint(graph, signal)
  return runComfyJob({
    graph, clientId: job.clientId, signal, extract: extractImages,
    timeoutMs: 15 * 60 * 1000,
    timeoutMessage: '等待 ComfyUI 生成封面超时（15 分钟）。',
    cancelOnAbort: false,
    onSubmitted: hooks.onSubmitted,
    onProgress: hooks.onProgress,
  })
}

export async function runDesktopCoverStage(
  job: StoryCoverJobCache, signal: AbortSignal,
  hooks: {
    onSubmitted: (promptId: string) => void
    onProgress: (step: number, max: number) => void
  },
): Promise<ComfyOutputImage[]> {
  const graph = await buildTextToImageGraph(
    job.workflowPath, job.prompt, STORY_COVER_DESKTOP_RESOLUTION, job.seed,
  )
  if (signal.aborted || !job.mobileItem) return []
  await validateCheckpoint(graph, signal)
  return runComfyJob({
    graph, clientId: job.clientId, signal, extract: extractImages,
    timeoutMs: 15 * 60 * 1000,
    timeoutMessage: '等待 ComfyUI 生成封面超时（15 分钟）。',
    cancelOnAbort: false,
    onSubmitted: hooks.onSubmitted,
    onProgress: hooks.onProgress,
  })
}
