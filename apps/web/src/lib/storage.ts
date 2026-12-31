/**
 * One storage boundary for all comic data.
 *
 * Today every adapter writes to localStorage, and drafts stay local.
 * Published comics are copied to the shared Supabase project via
 * cloudComic.ts (see comic_projects / comic_pages in supabase/schema.sql);
 * swapping this adapter later can promote the cloud copy to the source.
 *
 * The keys are stable and map 1:1 to future tables:
 *   projects        -> comic_projects
 *   imageCache      -> storage bucket (comic thumbnails)
 *   logs            -> comic_generation_logs
 *   jobs            -> comic_generation_jobs
 *   readingProgress -> comic_reading_progress
 */
export interface StorageAdapter {
  get(key: string): string | null
  /** False when the write failed (quota exceeded or disabled) — callers
   *  holding irreplaceable data must not treat the save as done. */
  set(key: string, value: string): boolean
  remove(key: string): void
}

const localAdapter: StorageAdapter = {
  get(key) {
    try { return localStorage.getItem(key) } catch { return null }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true } catch { return false }
  },
  remove(key) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  },
}

export const storage: StorageAdapter = localAdapter

export const STORAGE_KEYS = {
  projects: 'ai-factory-comic-v1',
  imageCache: 'ai-factory-comic-image-cache-v1',
  logs: 'ai-factory-comic-log-v1',
  jobs: 'ai-factory-comic-jobs-v1',
  readingProgress: 'ai-factory-comic-reading-v1',
  cloudConfig: 'ai-factory-comic-cloud-v1',
  renderProvider: 'ai-factory-render-provider-v1',
  renderResolution: 'ai-factory-render-resolution-v1',
  connectorWorkflow: 'ai-factory-connector-workflow-v1',
  novelDrafts: 'ai-factory-novel-drafts-v1',
  managerTasks: 'ai-factory-tasks-v1',
  voiceLibrary: 'ai-factory-voice-library-v1',
  voiceDescriptionDraft: 'ai-factory-voice-description-draft-v1',
  voiceDescriptionDrafts: 'ai-factory-voice-description-drafts-v1',
  voiceAuditionDrafts: 'ai-factory-voice-audition-drafts-v1',
  storyProjects: 'ai-factory-story-projects-v1',
  storyActiveId: 'ai-factory-story-active-id-v1',
  storyNarrationOptions: 'ai-factory-story-narration-options-v1',
  storyCoverJob: 'ai-factory-story-cover-job-v1',
  storyStageJobs: 'ai-factory-story-stage-jobs-v1',
  storyCoverConcept: 'ai-factory-story-cover-concept-v1',
  storyFeedAutoNext: 'ai-factory-story-feed-auto-next-v1',
  storyFeedProgress: 'ai-factory-story-feed-progress-v1',
  storyFeedActiveIndex: 'ai-factory-story-feed-active-index-v1',
} as const

/** Parse JSON defensively: corrupt or missing entries fall back silently. */
export function readJson<T>(key: string, fallback: T): T {
  const raw = storage.get(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    return storage.set(key, JSON.stringify(value))
  } catch {
    return false
  }
}
