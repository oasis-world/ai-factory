/** Local cache for an in-flight cover job so progress survives reloads. */

import { extractImages, findHistoryError, getHistory, watchProgress } from './comfyClient'
import type { ComfyOutputImage } from './comfyTypes'
import { wait } from './comfyRender'
import { STORY_JOBS_UPDATED_EVENT } from './storyStageJobs'
import { storage, readJson, STORAGE_KEYS, writeJson } from './storage'
import type { StoryCoverImage } from './storyCoverPrompt'
import type { StoryProgress } from './storyTypes'

export interface StoryCoverJobCache {
  id: string
  /** Stable article id (page URL); jobs are stored and resumed per article. */
  articleId: string
  epoch: number
  clientId: string
  promptId?: string
  phase: 'mobile' | 'desktop'
  done: number
  total: number
  step: number
  stepMax: number
  startedAt: number
  prompt: string
  styleId: string
  idea: string
  workflowPath: string
  seed?: number
  mobileItem?: StoryCoverImage
}

const MAX_AGE_MS = 30 * 60 * 1000

function normalizeJob(raw: Partial<StoryCoverJobCache> | undefined): StoryCoverJobCache | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.startedAt !== 'number'
    || typeof raw.articleId !== 'string' || !raw.articleId
    || (raw.phase !== 'mobile' && raw.phase !== 'desktop')
    || Date.now() - raw.startedAt > MAX_AGE_MS) return null
  return {
    id: raw.id,
    articleId: raw.articleId,
    epoch: typeof raw.epoch === 'number' ? raw.epoch : 0,
    clientId: typeof raw.clientId === 'string' ? raw.clientId : '',
    promptId: typeof raw.promptId === 'string' ? raw.promptId : undefined,
    phase: raw.phase,
    done: typeof raw.done === 'number' ? raw.done : 0,
    total: typeof raw.total === 'number' ? raw.total : 2,
    step: typeof raw.step === 'number' ? raw.step : 0,
    stepMax: typeof raw.stepMax === 'number' ? raw.stepMax : 0,
    startedAt: raw.startedAt,
    prompt: typeof raw.prompt === 'string' ? raw.prompt : '',
    styleId: typeof raw.styleId === 'string' ? raw.styleId : '',
    idea: typeof raw.idea === 'string' ? raw.idea : '',
    workflowPath: typeof raw.workflowPath === 'string' ? raw.workflowPath : '',
    seed: typeof raw.seed === 'number' ? raw.seed : undefined,
    mobileItem: raw.mobileItem ?? undefined,
  }
}

/** Jobs are keyed by article id so in-flight progress never leaks across articles. */
function readJobMap(): Record<string, StoryCoverJobCache> {
  const raw = readJson<Record<string, unknown>>(STORAGE_KEYS.storyCoverJob, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  if (typeof raw.phase === 'string') return {} // legacy single-job cache has no article id
  const map: Record<string, StoryCoverJobCache> = {}
  for (const [key, value] of Object.entries(raw)) {
    const job = normalizeJob(value as Partial<StoryCoverJobCache>)
    if (job && job.articleId === key) map[key] = job
  }
  return map
}

export function loadCoverJob(articleId: string): StoryCoverJobCache | null {
  if (!articleId) return null
  return readJobMap()[articleId] ?? null
}

export function saveCoverJob(articleId: string, job: StoryCoverJobCache | null): void {
  if (!articleId) return
  const map = readJobMap()
  if (job) map[articleId] = { ...job, articleId }
  else delete map[articleId]
  if (Object.keys(map).length === 0) storage.remove(STORAGE_KEYS.storyCoverJob)
  else writeJson(STORAGE_KEYS.storyCoverJob, map)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORY_JOBS_UPDATED_EVENT))
  }
}

export function coverJobProgress(job: StoryCoverJobCache): StoryProgress {
  return {
    done: job.done, total: job.total,
    step: job.step, stepMax: job.stepMax,
    stage: job.phase,
  }
}

/** Resume polling one already-submitted ComfyUI prompt after a refresh. */
export async function watchCoverPrompt(
  clientId: string, promptId: string, startedAt: number,
  signal: AbortSignal, onProgress: (step: number, max: number) => void,
): Promise<ComfyOutputImage[]> {
  const close = watchProgress(clientId, (event) => {
    if (event.promptId === promptId) onProgress(event.value, event.max)
  })
  try {
    const deadline = startedAt + MAX_AGE_MS
    while (Date.now() < deadline && !signal.aborted) {
      await wait(1200, signal)
      const history = await getHistory(promptId, signal)
      const error = findHistoryError(history)
      if (error) throw new Error(error)
      const found = extractImages(history)
      if (found.length) return found
    }
    if (!signal.aborted) throw new Error('等待 ComfyUI 生成封面超时，请重试。')
    return []
  } finally {
    close()
  }
}
