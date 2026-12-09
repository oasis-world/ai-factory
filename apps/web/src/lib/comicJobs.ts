import { newId } from './comicStore'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope } from './useComicRun'

/** A generation that was started but has not recorded its result yet. */
export interface ComicJob {
  id: string
  projectId: string
  operation: ComicLogEntry['operation']
  scope: ComicScope
  label: string
  kind: 'comfy' | 'llm' | 'router'
  startedAt: number
  estimateMs: number
  /** JSON-encoded resume inputs (layout, panel id, etc.). */
  detail?: string
  promptId?: string
  panelId?: string
  /** 'page' for whole-page S4 renders; absent means the legacy per-panel image. */
  imageScope?: 'panel' | 'page'
  workflowName?: string
  promptText?: string
}

export type NewJob = Omit<ComicJob, 'id' | 'startedAt'>

export function loadJobs(): ComicJob[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.jobs, [])
  return Array.isArray(parsed) ? (parsed as ComicJob[]) : []
}

function save(jobs: ComicJob[]): void {
  writeJson(STORAGE_KEYS.jobs, jobs)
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
