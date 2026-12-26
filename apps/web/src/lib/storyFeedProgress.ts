import { readJson, STORAGE_KEYS, writeJson } from './storage'

type ProgressMap = Record<string, number>

function readAll(): ProgressMap {
  const raw = readJson<unknown>(STORAGE_KEYS.storyFeedProgress, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: ProgressMap = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) result[id] = value
  }
  return result
}

/** Remembered playback position in seconds for one storybook. */
export function getStoryFeedProgress(bookId: string): number {
  return readAll()[bookId] ?? 0
}

export function saveStoryFeedProgress(bookId: string, seconds: number): void {
  if (!bookId || !Number.isFinite(seconds) || seconds <= 0) return
  const all = readAll()
  all[bookId] = seconds
  writeJson(STORAGE_KEYS.storyFeedProgress, all)
}

export function clearStoryFeedProgress(bookId: string): void {
  const all = readAll()
  if (!(bookId in all)) return
  delete all[bookId]
  writeJson(STORAGE_KEYS.storyFeedProgress, all)
}
