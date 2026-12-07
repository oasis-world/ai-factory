import { useCallback, useState } from 'react'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

/** One reading position; `at` keeps "continue reading" ordered by recency. */
export interface ReadingMark {
  pageId: string
  at: number
}

/** comic id -> last read page. */
export type ReadingProgress = Record<string, ReadingMark>

function load(): ReadingProgress {
  const parsed = readJson<unknown>(STORAGE_KEYS.readingProgress, {})
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const result: ReadingProgress = {}
  for (const [comicId, value] of Object.entries(parsed)) {
    // Older saves stored the page id directly; keep them readable.
    if (typeof value === 'string') result[comicId] = { pageId: value, at: 0 }
    else if (value && typeof value === 'object' && typeof (value as ReadingMark).pageId === 'string') {
      result[comicId] = { pageId: (value as ReadingMark).pageId, at: (value as ReadingMark).at ?? 0 }
    }
  }
  return result
}

/**
 * Local reading positions. The shape already matches a future
 * `comic_reading_progress` table (comic_id, page_id, updated_at), so syncing
 * to Supabase only needs a remote writer next to `writeJson`.
 */
export function usePlazaProgress() {
  const [progress, setProgress] = useState<ReadingProgress>(load)

  const mark = useCallback((comicId: string, pageId: string) => {
    setProgress((prev) => {
      if (prev[comicId]?.pageId === pageId) return prev
      const next = { ...prev, [comicId]: { pageId, at: Date.now() } }
      writeJson(STORAGE_KEYS.readingProgress, next)
      return next
    })
  }, [])

  return { progress, mark }
}
