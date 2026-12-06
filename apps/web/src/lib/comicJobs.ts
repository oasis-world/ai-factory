import { newId } from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope } from './useComicRun'

const KEY = 'ai-factory-comic-jobs-v1'

/** A generation that was started but has not recorded its result yet. */
export interface ComicJob {
  id: string
  projectId: string
  operation: ComicLogEntry['operation']
  scope: ComicScope
  label: string
  kind: 'comfy' | 'llm'
  startedAt: number
  estimateMs: number
  /** JSON-encoded resume inputs (layout, panel id, etc.). */
  detail?: string
  promptId?: string
  panelId?: string
  workflowName?: string
  promptText?: string
}

export type NewJob = Omit<ComicJob, 'id' | 'startedAt'>

export function loadJobs(): ComicJob[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as ComicJob[]) : []
  } catch {
    return []
  }
}

function save(jobs: ComicJob[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(jobs)) } catch { /* storage unavailable */ }
}

export function addJob(newJob: NewJob): ComicJob {
  const job: ComicJob = { ...newJob, id: newId(), startedAt: Date.now() }
  save([job, ...loadJobs()])
  return job
}

export function patchJob(id: string, patch: Partial<ComicJob>): void {
  save(loadJobs().map((job) => job.id === id ? { ...job, ...patch } : job))
}

export function removeJob(id: string): void {
  save(loadJobs().filter((job) => job.id !== id))
}

export function clearJobs(projectId?: string): void {
  save(projectId ? loadJobs().filter((job) => job.projectId !== projectId) : [])
}
