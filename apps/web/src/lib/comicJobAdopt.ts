import {
  appendPageCandidate, newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import { appendVideo, projectVideos } from './comicVideos'
import { appendVoiceover, projectVoiceovers } from './comicVoiceovers'
import type { ComicVideoRef } from './comicVideoTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { ComicJob } from './comicJobs'

export function isVideoJob(job: ComicJob): boolean {
  return job.operation === 's6-video' || job.operation === 's6-regenerate'
    || job.operation === 's7-mux'
}

export function isVoiceJob(job: ComicJob): boolean {
  return job.operation === 's7-voice'
}

export type AdoptUpdate = (next: ComicProject[]) => void

export function adoptImage(
  job: ComicJob, images: ComicRenderImageRef[], projects: ComicProject[],
  update: AdoptUpdate,
): void {
  const project = projects.find((item) => item.id === job.projectId)
  if (!project || !job.panelId || !job.promptId) return
  const scope = job.imageScope ?? 'panel'
  const previous = [...project.images].reverse().find((item) =>
    (item.scope ?? 'panel') === scope && item.panelId === job.panelId)
  const image: ComicRenderImage = {
    id: newId(), panelId: job.panelId, scope, promptId: job.promptId,
    workflowName: job.workflowName ?? '', prompt: job.promptText ?? '',
    negativePrompt: '', images, status: 'review',
    version: (previous?.version ?? 0) + 1,
    createdAt: Date.now(), durationMs: Date.now() - job.startedAt,
  }
  // Appended in review: an interrupted regenerate must not delete the
  // previously approved render before the recovered candidate is approved.
  update(projects.map((item) => item.id === project.id
    ? appendPageCandidate(item, image)
    : item))
}

/** Adopt a finished card-06 video job (its history carries .mp4/.webm files). */
export function adoptVideo(
  job: ComicJob, videos: ComicVideoRef[], projects: ComicProject[],
  update: AdoptUpdate,
): void {
  const project = projects.find((item) => item.id === job.projectId)
  if (!project || !job.panelId || !job.promptId) return
  let sourceImageId = ''
  let size: { width?: number; height?: number; durationSec?: number; voiceoverId?: string } = {}
  try {
    const parsed = JSON.parse(job.detail ?? '{}') as {
      sourceImageId?: string; width?: number; height?: number; durationSec?: number
      voiceoverId?: string
    }
    sourceImageId = parsed.sourceImageId ?? ''
    size = parsed
  } catch { /* keep the empty fallbacks below */ }
  const previous = projectVideos(project)
    .filter((video) => video.pageId === job.panelId)
    .reduce((best, video) => Math.max(best, video.version), 0)
  update(projects.map((item) => item.id === project.id
    ? appendVideo(item, {
        id: newId(), pageId: job.panelId as string, sourceImageId,
        promptId: job.promptId as string, workflowName: job.workflowName ?? '',
        prompt: job.promptText ?? '',
        width: size.width, height: size.height, durationSec: size.durationSec,
        voiceoverId: size.voiceoverId,
        videos,
        version: previous + 1, createdAt: Date.now(),
        durationMs: Date.now() - job.startedAt,
      })
    : item))
}

/** Adopt a finished card-07 voiceover job (its history carries audio files). */
export function adoptVoiceover(
  job: ComicJob, audios: ComicAudioRef[], projects: ComicProject[],
  update: AdoptUpdate,
): void {
  const project = projects.find((item) => item.id === job.projectId)
  if (!project || !job.panelId || !job.promptId) return
  let detail: {
    voiceId?: string; voiceLabel?: string; referenceAudio?: string
    speaker?: string; voiceDescription?: string; instruct?: string
  } = {}
  try { detail = JSON.parse(job.detail ?? '{}') } catch { /* keep fallbacks */ }
  const previous = projectVoiceovers(project)
    .filter((item) => item.pageId === job.panelId)
    .reduce((best, item) => Math.max(best, item.version), 0)
  update(projects.map((item) => item.id === project.id
    ? appendVoiceover(item, {
        id: newId(), pageId: job.panelId as string, text: job.promptText ?? '',
        voiceId: detail.voiceId ?? '',
        voiceLabel: detail.voiceLabel ?? '工作流默认声音',
        referenceAudio: detail.referenceAudio ?? '',
        speaker: detail.speaker || undefined,
        voiceDescription: detail.voiceDescription || undefined,
        instruct: detail.instruct || undefined,
        promptId: job.promptId as string, workflowName: job.workflowName ?? '',
        audios, version: previous + 1, createdAt: Date.now(),
        durationMs: Date.now() - job.startedAt,
      })
    : item))
}
