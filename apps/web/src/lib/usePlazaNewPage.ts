import { useCallback, useState } from 'react'
import { identityFor, type AnonymousIdentity } from './anonymousIdentity'
import { getExistingCloudUserId } from './cloudPlazaList'
import type { PlazaComic } from './comicPlaza'
import { newId, type ComicProject } from './comicStore'
import { isSupabaseConfigured } from './supabaseConfig'
import type { useComicS1 } from './useComicS1'

type Comic = ReturnType<typeof useComicS1>

export interface PageJumpRequest {
  projectId: string
  nonce: number
}

/** Pre-filled "这一页讲什么" for a community contribution: the original
 *  outline plus the latest story pages, so S1 writes a coherent next page. */
function continuationIdea(comic: PlazaComic): string {
  const stories = comic.pages
    .filter((page) => page.story)
    .slice(-3)
    .map((page) => `第${page.index}页：${page.story}`)
    .join('\n')
  return [
    `续写《${comic.title}》的新一页。`,
    comic.outline ? `原作大纲：${comic.outline}` : '',
    stories ? `前情：\n${stories}` : '前情：前页暂无故事。',
    '请承接前情，写出下一页的故事。',
  ].filter(Boolean).join('\n')
}

/**
 * Plaza 「创作/投稿新一页」 jump into the creator flow.
 * Mine: reopen my local project (seeded from the cloud comic when this
 * device has none) and start its next page. Someone else's: open a
 * contribution workspace seeded with the comic's context — its 05 card
 * submits to the community instead of publishing.
 */
export function usePlazaNewPage(
  comic: Comic,
  currentAuthor: AnonymousIdentity | null,
  setCurrentAuthor: (author: AnonymousIdentity) => void,
) {
  const [focusRequest, setFocusRequest] = useState<PageJumpRequest | null>(null)

  const startPageFor = useCallback(async (target: PlazaComic) => {
    // 身份未解析时先拿现有会话确认归属（不为了浏览建号；投稿/投票时才会建）
    let myUid = currentAuthor?.uid
    if (!myUid && isSupabaseConfigured()) {
      myUid = (await getExistingCloudUserId().catch(() => null)) ?? undefined
      if (myUid) setCurrentAuthor(identityFor(myUid))
    }
    const mine = !target.author || Boolean(myUid && target.author.uid === myUid)
    let projectId: string
    if (mine) {
      const existing = comic.projects.find((item) => item.id === target.id)
      if (existing) {
        projectId = existing.id
        comic.startNewPage(projectId)
      } else {
        // Cloud copy only (drawn on another device): seed under the same id
        // with placeholder snapshots so page numbering follows the cloud
        // comic; publishing later upserts just the new page row.
        const maxIndex = target.pages.reduce((max, page) => Math.max(max, page.index), 0)
        const seeded: ComicProject = {
          id: target.id, title: target.title, outline: target.outline, style: target.style,
          createdAt: target.updatedAt || Date.now(),
          segments: [], pages: [], prompts: [], images: [], composed: [], videos: [], exports: [],
          archivedPages: target.pages.map((page) => ({
            index: page.index, segments: [], pages: [], prompts: [], images: [], composed: [], videos: [],
          })),
          pageIndex: maxIndex + 1, pageSeq: maxIndex,
        }
        comic.update([seeded, ...comic.projects])
        projectId = seeded.id
      }
    } else {
      const prev = comic.projects.find((item) => item.contributionFor === target.id)
      if (prev) {
        projectId = prev.id
      } else {
        const seeded: ComicProject = {
          id: newId(), title: target.title, outline: target.outline, style: target.style,
          createdAt: Date.now(), pageIdea: continuationIdea(target),
          contributionFor: target.id,
          segments: [], pages: [], prompts: [], images: [], composed: [], videos: [], exports: [],
        }
        comic.update([seeded, ...comic.projects])
        projectId = seeded.id
      }
    }
    comic.setSelectedId(projectId)
    setFocusRequest({ projectId, nonce: Date.now() })
  }, [comic, currentAuthor, setCurrentAuthor])

  return { focusRequest, startPageFor }
}
