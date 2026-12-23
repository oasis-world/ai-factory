import { useCallback, useEffect, useRef, useState } from 'react'
import { extractImages, findHistoryError, getHistory, stopPrompt, watchProgress } from './comfyClient'
import { extractVideos } from './comfyVideo'
import { extractAudios } from './comfyAudio'
import { cacheImages } from './imageCache'
import {
  loadJobs, removeJob, VIDEO_RECOVERY_WINDOW, type ComicJob,
} from './comicJobs'
import { adoptImage, adoptVideo, adoptVoiceover, isVideoJob, isVoiceJob } from './comicJobAdopt'
import type { ComicProject } from './comicStore'

/** Stop auto-recovering a ComfyUI job after this long; offer a manual retry. */
const RECOVERY_WINDOW = 12 * 60 * 1000

export interface RecoveredJobProgress {
  step?: number
  stepMax?: number
  stepNode?: string
}

interface Props {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
}

/**
 * Reconcile generations interrupted by a reload. A submitted ComfyUI job keeps
 * running on the server and can be adopted from its history; text jobs have no
 * server record, so they are only reported here for a manual retry.
 */
export function useComicJobRecovery({ projects, update }: Props) {
  const [pendingJobs, setPendingJobs] = useState<ComicJob[]>(loadJobs)
  const [recovering, setRecovering] = useState(false)
  const [jobProgress, setJobProgress] = useState<Record<string, RecoveredJobProgress>>({})
  const projectsRef = useRef(projects)
  useEffect(() => { projectsRef.current = projects }, [projects])

  // A refreshed page is a new ComfyUI websocket client, so it no longer has
  // the local render loop's progress listener. Keep a recovery listener alive
  // and key its sampling progress by promptId; ComfyUI broadcasts progress
  // events to every connected client.
  useEffect(() => {
    const clientId = `ai-factory-recovery-${Date.now()}-${Math.random().toString(36).slice(2)}`
    return watchProgress(clientId, (event) => {
      setJobProgress((prev) => {
        const existing = prev[event.promptId]
        if (existing?.step === event.value && existing?.stepMax === event.max) return prev
        return {
          ...prev,
          [event.promptId]: { step: event.value, stepMax: event.max, stepNode: event.node },
        }
      })
    })
  }, [])

  const clearProgress = useCallback((promptId?: string) => {
    if (!promptId) return
    setJobProgress((prev) => {
      if (!(promptId in prev)) return prev
      const next = { ...prev }
      delete next[promptId]
      return next
    })
  }, [])

  const refresh = useCallback(() => {
    setPendingJobs(loadJobs())
  }, [])

  useEffect(() => {
    let cancelled = false
    const poll = async () => {
      const pending = loadJobs().filter((job) => job.kind === 'comfy' && job.promptId
        && Date.now() - job.startedAt
          < (isVideoJob(job) || isVoiceJob(job) ? VIDEO_RECOVERY_WINDOW : RECOVERY_WINDOW))
      if (!cancelled) setRecovering(pending.length > 0)
      for (const job of pending) {
        try {
          const history = await getHistory(job.promptId as string)
          if (cancelled) return
          if (findHistoryError(history)) {
            removeJob(job.id)
            clearProgress(job.promptId)
            refresh()
            continue
          }
          if (isVideoJob(job)) {
            const videos = extractVideos(history)
            if (videos.length) {
              adoptVideo(job, videos, projectsRef.current, update)
              removeJob(job.id)
              clearProgress(job.promptId)
              refresh()
            }
            continue
          }
          if (isVoiceJob(job)) {
            const audios = extractAudios(history)
            if (audios.length) {
              adoptVoiceover(job, audios, projectsRef.current, update)
              removeJob(job.id)
              refresh()
            }
            continue
          }
          const images = extractImages(history)
          if (images.length) {
            void cacheImages(images)
            adoptImage(job, images, projectsRef.current, update)
            removeJob(job.id)
            refresh()
          }
        } catch { /* ComfyUI not reachable yet; retry on the next tick */ }
      }
      refresh()
    }
    void poll()
    const timer = window.setInterval(poll, 2500)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [update, clearProgress, refresh])

  const dismissJob = useCallback((id: string) => {
    const job = loadJobs().find((item) => item.id === id)
    removeJob(id)
    clearProgress(job?.promptId)
    refresh()
  }, [clearProgress, refresh])

  /** Stop a recovered ComfyUI job (no in-tab AbortController exists). */
  const stopJob = useCallback((id: string) => {
    const job = loadJobs().find((item) => item.id === id)
    if (!job) return
    if (job.promptId) void stopPrompt(job.promptId).catch(() => { /* best effort */ })
    removeJob(id)
    clearProgress(job.promptId)
    refresh()
  }, [clearProgress, refresh])

  return { pendingJobs, recovering, dismissJob, jobProgress, stopJob }
}
