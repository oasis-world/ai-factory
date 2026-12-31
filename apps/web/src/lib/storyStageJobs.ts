/** Per-article cache for in-flight Story Studio stages (resume + status). */

import { readJson, STORAGE_KEYS, writeJson } from './storage'
import type { StoryProgress } from './storyTypes'

export type StoryStageKind = 'fetch' | 'analyze' | 'images' | 'video' | 'voice' | 'mux'

export interface StoryStageJob {
  id: string
  articleId: string
  kind: StoryStageKind
  startedAt: number
  updatedAt: number
  phase?: string
  label?: string
  progress?: StoryProgress | null
  promptId?: string
  clientId?: string
  studioJobId?: string
  payload?: unknown
}

export type StoryStageJobInput = Omit<StoryStageJob, 'updatedAt'>

export const STORY_JOBS_UPDATED_EVENT = 'ai-factory:story-jobs-updated'
export const STORY_STAGE_LABELS: Record<StoryStageKind | 'cover', string> = {
  fetch: '读取网页中',
  analyze: 'AI 分析中',
  cover: '绘制封面中',
  images: '生成风格图中',
  video: '生成视频中',
  voice: '合成配音中',
  mux: '合成成片中',
}
const MAX_AGE_MS = 3 * 60 * 60 * 1000
const keyOf = (kind: StoryStageKind, articleId: string) => `${kind}::${articleId}`

function emit(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORY_JOBS_UPDATED_EVENT))
  }
}

function readJobs(): Record<string, StoryStageJob> {
  const raw = readJson<Record<string, unknown>>(STORAGE_KEYS.storyStageJobs, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const now = Date.now()
  const map: Record<string, StoryStageJob> = {}
  for (const [key, value] of Object.entries(raw)) {
    const job = value as Partial<StoryStageJob>
    if (!job || typeof job.id !== 'string' || typeof job.articleId !== 'string'
      || typeof job.kind !== 'string' || typeof job.updatedAt !== 'number'
      || now - job.updatedAt > MAX_AGE_MS) continue
    map[key] = job as StoryStageJob
  }
  return map
}

function writeJobs(map: Record<string, StoryStageJob>): void {
  if (Object.keys(map).length === 0) {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEYS.storyStageJobs)
  } else {
    writeJson(STORAGE_KEYS.storyStageJobs, map)
  }
  emit()
}

export function loadStageJob(
  articleId: string, kind: StoryStageKind,
): StoryStageJob | null {
  if (!articleId) return null
  return readJobs()[keyOf(kind, articleId)] ?? null
}

export function saveStageJob(job: StoryStageJobInput): StoryStageJob {
  const next: StoryStageJob = { ...job, updatedAt: Date.now() }
  const map = readJobs()
  map[keyOf(next.kind, next.articleId)] = next
  writeJobs(map)
  return next
}

export function patchStageJob(
  articleId: string, kind: StoryStageKind, patch: Partial<StoryStageJob>,
): StoryStageJob | null {
  const current = loadStageJob(articleId, kind)
  if (!current) return null
  return saveStageJob({ ...current, ...patch })
}

export function clearStageJob(articleId: string, kind: StoryStageKind): void {
  if (!articleId) return
  const map = readJobs()
  const key = keyOf(kind, articleId)
  if (!(key in map)) return
  delete map[key]
  writeJobs(map)
}

export function listStageJobs(): StoryStageJob[] {
  return Object.values(readJobs()).sort((a, b) => b.updatedAt - a.updatedAt)
}
