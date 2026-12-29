import { clearImageCache } from './imageCache'
import { idbGetProjects, idbPutProjects } from './storyIdb'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import type { StoryCoverImage } from './storyCoverPrompt'
import type {
  StoryAnalysis, StoryAnalyzeMode, StoryAudioClip, StoryFinalClip, StoryMode,
  StoryPageData, StoryStyleImage, StoryVideoClip,
} from './storyTypes'

const MAX_PROJECTS = 24
const MIGRATED_KEY = 'ai-factory-story-idb-migrated-v1'

/** Everything needed to resume one analyzed page after a reload. */
export interface StoryProjectRecord {
  id: string
  url: string
  page: StoryPageData
  analysis: StoryAnalysis
  mode: StoryMode
  analyzeMode: StoryAnalyzeMode
  narration: string
  coverImage: StoryCoverImage | null
  styleResults: Record<string, StoryStyleImage[]>
  activeStyleId: string
  videoClips: StoryVideoClip[]
  activeVideoId: string
  voiceClips: StoryAudioClip[]
  activeVoiceId: string
  finalClip: StoryFinalClip | null
  createdAt: number
  updatedAt: number
}

export type StoryWorkspaceSnapshot = Pick<StoryProjectRecord,
  'page' | 'analysis' | 'mode' | 'analyzeMode' | 'narration' | 'coverImage'
  | 'styleResults' | 'activeStyleId' | 'videoClips' | 'activeVideoId'
  | 'voiceClips' | 'activeVoiceId' | 'finalClip'>

export const STORY_PROJECTS_UPDATED_EVENT = 'ai-factory:story-projects-updated'
export const STORY_PROJECTS_SAVE_ERROR_EVENT = 'ai-factory:story-projects-save-error'

function isRecord(value: unknown): value is StoryProjectRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<StoryProjectRecord>
  return typeof record.id === 'string'
    && !!record.page && typeof record.page.url === 'string'
    && !!record.analysis && typeof record.analysis.narration === 'string'
}

function normalize(record: StoryProjectRecord): StoryProjectRecord {
  const images = Array.isArray(record.page.images) ? record.page.images : []
  return {
    ...record,
    page: {
      ...record.page,
      images: images.map((image, index) => ({
        id: image.id || `img-${index}`,
        src: image.src,
        alt: image.alt ?? '',
        originalIndex: typeof image.originalIndex === 'number' ? image.originalIndex : index,
      })),
    },
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : (record.updatedAt || Date.now()),
    mode: record.mode === 'book' ? 'book' : 'video',
    analyzeMode: record.analyzeMode === 'original' || record.analysis?.analyzeMode === 'original'
      ? 'original' : 'verbatim',
    narration: typeof record.narration === 'string' ? record.narration : record.analysis.narration,
    coverImage: record.coverImage ?? null,
    styleResults: record.styleResults && typeof record.styleResults === 'object'
      ? record.styleResults : {},
    activeStyleId: record.activeStyleId ?? '',
    videoClips: Array.isArray(record.videoClips) ? record.videoClips : [],
    activeVideoId: record.activeVideoId ?? '',
    voiceClips: Array.isArray(record.voiceClips) ? record.voiceClips : [],
    activeVoiceId: record.activeVoiceId ?? '',
    finalClip: record.finalClip ?? null,
  }
}

function normalizeRecords(raw: unknown[]): StoryProjectRecord[] {
  return raw.filter(isRecord).map(normalize)
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_PROJECTS)
}

function readLegacyProjects(): StoryProjectRecord[] {
  const raw = readJson<unknown>(STORAGE_KEYS.storyProjects, [])
  return Array.isArray(raw) ? normalizeRecords(raw) : []
}

function trimText(item: StoryProjectRecord): StoryProjectRecord {
  return item.page.text.length > 9000
    ? { ...item, page: { ...item.page, text: item.page.text.slice(0, 9000) } }
    : item
}

let cache: StoryProjectRecord[] = readLegacyProjects()
let idbReady = false

/** Load from IndexedDB once at startup, migrating legacy localStorage without deleting it. */
export async function hydrateStoryStore(): Promise<void> {
  try {
    const stored = await idbGetProjects()
    let merged = normalizeRecords(stored)
    const migrated = readJson<boolean>(MIGRATED_KEY, false)
    if (!migrated || (!merged.length && cache.length)) {
      const byId = new Map(merged.map((item) => [item.id, item]))
      for (const item of cache) {
        const current = byId.get(item.id)
        if (!current || item.updatedAt > current.updatedAt) byId.set(item.id, item)
      }
      merged = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_PROJECTS)
      await idbPutProjects(merged)
      writeJson(MIGRATED_KEY, true)
    }
    cache = merged
    idbReady = true
  } catch {
    // IndexedDB unavailable: keep localStorage as read/write fallback.
    cache = readLegacyProjects()
    idbReady = false
  }
  window.dispatchEvent(new CustomEvent(STORY_PROJECTS_UPDATED_EVENT))
}

/** Synchronous in-memory view, hydrated from IndexedDB at app startup. */
export function loadStoryProjects(): StoryProjectRecord[] {
  return cache
}

export function saveStoryProjects(projects: StoryProjectRecord[]): void {
  const list = projects.slice(0, MAX_PROJECTS).map(trimText)
  cache = list
  window.dispatchEvent(new CustomEvent(STORY_PROJECTS_UPDATED_EVENT))
  if (idbReady) {
    void idbPutProjects(list).catch(() => {
      window.dispatchEvent(new CustomEvent(STORY_PROJECTS_SAVE_ERROR_EVENT))
    })
    return
  }
  if (!writeJson(STORAGE_KEYS.storyProjects, list)) {
    clearImageCache()
    if (!writeJson(STORAGE_KEYS.storyProjects, list)) {
      window.dispatchEvent(new CustomEvent(STORY_PROJECTS_SAVE_ERROR_EVENT))
    }
  }
}

export function saveActiveStoryId(id: string): void {
  writeJson(STORAGE_KEYS.storyActiveId, id || null)
}

export function loadActiveStoryId(): string | null {
  const id = readJson<string | null>(STORAGE_KEYS.storyActiveId, null)
  return typeof id === 'string' && id ? id : null
}

/** Pure insert/update; caller persists with saveStoryProjects(). */
export function upsertStoryProject(
  projects: StoryProjectRecord[],
  snapshot: StoryWorkspaceSnapshot,
): StoryProjectRecord[] {
  const now = Date.now()
  const id = snapshot.page.url
  const existing = projects.find((item) => item.id === id)
  const record: StoryProjectRecord = {
    ...snapshot,
    id,
    url: snapshot.page.url,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  const next = existing
    ? projects.map((item) => item.id === id ? record : item)
    : [record, ...projects]
  return next.slice(0, MAX_PROJECTS)
}

/** Persist the refined article immediately, keeping any cover / audio already saved. */
export function saveAnalyzedPage(
  page: StoryPageData,
  analysis: StoryAnalysis,
  mode: StoryMode,
  analyzeMode: StoryAnalyzeMode,
): void {
  const projects = loadStoryProjects()
  const existing = projects.find((item) => item.id === page.url)
  const next = upsertStoryProject(projects, {
    page, analysis, mode, analyzeMode, narration: analysis.narration,
    coverImage: existing?.coverImage ?? null,
    styleResults: existing?.styleResults ?? {},
    activeStyleId: existing?.activeStyleId ?? '',
    videoClips: existing?.videoClips ?? [],
    activeVideoId: existing?.activeVideoId ?? '',
    voiceClips: existing?.voiceClips ?? [],
    activeVoiceId: existing?.activeVoiceId ?? '',
    finalClip: existing?.finalClip ?? null,
  })
  saveStoryProjects(next)
}
