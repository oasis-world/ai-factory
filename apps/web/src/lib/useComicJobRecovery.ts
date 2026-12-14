import { useCallback, useEffect, useRef, useState } from 'react'
import { extractImages, findHistoryError, getHistory } from './comfyClient'
import { cacheImages } from './imageCache'
import { loadJobs, removeJob, type ComicJob } from './comicJobs'
import {
  appendPageCandidate, newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'

/** Stop auto-recovering a ComfyUI job after this long; offer a manual retry. */
const RECOVERY_WINDOW = 12 * 60 * 1000

interface Props {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
}

function adoptImage(
  job: ComicJob, images: ComicRenderImageRef[], projects: ComicProject[],
  update: Props['update'],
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

/**
 * Reconcile generations interrupted by a reload. A submitted ComfyUI job keeps
 * running on the server and can be adopted from its history; text jobs have no
 * server record, so they are only reported here for a manual retry.
 */
export function useComicJobRecovery({ projects, update }: Props) {
  const [pendingJobs, setPendingJobs] = useState<ComicJob[]>(loadJobs)
  const [recovering, setRecovering] = useState(false)
  const projectsRef = useRef(projects)
  useEffect(() => { projectsRef.current = projects }, [projects])

  useEffect(() => {
    let cancelled = false
    const refresh = () => { if (!cancelled) setPendingJobs(loadJobs()) }
    const poll = async () => {
      const pending = loadJobs().filter((job) => job.kind === 'comfy' && job.promptId
        && Date.now() - job.startedAt < RECOVERY_WINDOW)
      if (!cancelled) setRecovering(pending.length > 0)
      for (const job of pending) {
        try {
          const history = await getHistory(job.promptId as string)
          if (cancelled) return
          if (findHistoryError(history)) { removeJob(job.id); refresh(); continue }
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
  }, [update])

  const dismissJob = useCallback((id: string) => {
    removeJob(id)
    setPendingJobs(loadJobs())
  }, [])

  return { pendingJobs, recovering, dismissJob }
}
