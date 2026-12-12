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
  set(key: string, value: string): void
  remove(key: string): void
}

const localAdapter: StorageAdapter = {
  get(key) {
    try { return localStorage.getItem(key) } catch { return null }
  },
  set(key, value) {
    try { localStorage.setItem(key, value) } catch { /* quota exceeded or disabled */ }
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
  novelDrafts: 'ai-factory-novel-drafts-v1',
  managerTasks: 'ai-factory-tasks-v1',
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

export function writeJson(key: string, value: unknown): void {
  try {
    storage.set(key, JSON.stringify(value))
  } catch {
    /* callers treat persistence as best effort */
  }
}
