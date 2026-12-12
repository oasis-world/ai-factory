import { readJson, STORAGE_KEYS, writeJson } from './storage'

/** Local-only community补写 drafts for novel pages whose author skipped the story. */
export type NovelDrafts = Record<string, string>

export function novelDraftKey(projectId: string, pageIndex: number): string {
  return `${projectId}:${pageIndex}`
}

export function loadNovelDrafts(): NovelDrafts {
  const parsed = readJson<unknown>(STORAGE_KEYS.novelDrafts, {})
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as NovelDrafts
    : {}
}

function saveAll(drafts: NovelDrafts): void {
  writeJson(STORAGE_KEYS.novelDrafts, drafts)
}

/** Save (or, with blank text, clear) one补写 draft. Cloud投稿 is a later phase. */
export function saveNovelDraft(key: string, text: string): void {
  const drafts = loadNovelDrafts()
  const trimmed = text.trim()
  if (trimmed) drafts[key] = trimmed
  else delete drafts[key]
  saveAll(drafts)
}
