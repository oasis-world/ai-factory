import { useCallback } from 'react'
import { currentPageIndex, type ComicPageSnapshot, type ComicProject } from './comicStore'
import {
  hasPageContent, nextPageIndex, pageIsComplete, pageSnapshot, pickReopenTarget, restoreSnapshot,
} from './comicPageSnapshot'

type Update = (next: ComicProject[]) => void

/**
 * “创建下一页” transition for one project. It archives the finished active
 * page and mints the next number — including when the active page was
 * entered via 再次编辑 and a later page already sits in the archive: the
 * re-edited page goes back into the archive at its own number and the next
 * number is minted directly, no detour back to the mainline page first.
 * The exception is an unfinished re-edited page: it is set aside as the
 * draft and the mainline page (draft first, otherwise the latest archived
 * page) becomes active again, so half-done work is never archived as done.
 */
export function startNextPage(p: ComicProject): ComicProject {
  const archived = p.archivedPages ?? []
  const currentIndex = currentPageIndex(p)
  const hasContent = hasPageContent(p)
  if (p.draftPage && p.draftPage.index > currentIndex) {
    const draft = p.draftPage
    const nextArchived = [...archived]
    let draftPage: ComicPageSnapshot | undefined
    if (pageIsComplete(p)) {
      if (hasContent) nextArchived.push(pageSnapshot(p, currentIndex))
    } else if (hasContent || p.pageIndex != null) {
      draftPage = pageSnapshot(p, currentIndex)
    }
    return restoreSnapshot({
      ...p,
      archivedPages: nextArchived.sort((a, b) => a.index - b.index),
      draftPage,
    }, draft)
  }
  const mainline = archived
    .filter((item) => item.index > currentIndex)
    .sort((a, b) => b.index - a.index)[0]
  if (mainline && !pageIsComplete(p)) {
    // Unfinished re-edited page: set it aside as the draft and return to the
    // mainline page instead of minting over it. Never overwrite an existing
    // draft (another in-progress page) to do so — refuse the transition.
    if (p.draftPage) return p
    const rest = archived.filter((item) => item.index !== mainline.index)
    let draftPage: ComicPageSnapshot | undefined = p.draftPage
    if (hasContent || p.pageIndex != null) {
      draftPage = pageSnapshot(p, currentIndex)
    }
    return restoreSnapshot({
      ...p,
      archivedPages: rest.sort((a, b) => a.index - b.index),
      draftPage,
    }, mainline)
  }
  // Minting a new number must never archive an unfinished page as if it
  // were done: that stranded the in-progress page as a thumbnail-less
  // snapshot and made the next empty page read as N+1. An unfinished page
  // with content stays active (the create button is hidden in this state,
  // so this is only a defensive guard).
  if (hasContent && !pageIsComplete(p)) return p
  // An empty page has not really been made yet. Starting it again (for
  // example after a refresh) must reuse its number instead of consuming a
  // new one and showing "正在创建第二页".
  const index = hasContent ? nextPageIndex(p) : currentIndex
  return {
    ...p,
    // The snapshot belongs to the page being left, not to the new one.
    // Sorted: a re-edited page archived back sits below the mainline pages.
    archivedPages: hasContent
      ? [...archived, pageSnapshot(p, currentIndex)].sort((a, b) => a.index - b.index)
      : archived,
    pageSeq: Math.max(p.pageSeq ?? 0, index),
    pageIndex: index,
    pageIdea: '',
    segments: [], pages: [], prompts: [], images: [], composed: [], videos: [],
    videoReference: undefined,
  }
}

/**
 * Archive / reopen / resume one page at a time, without losing work in progress.
 * `isBusy` blocks every switch while a generation is running: an async
 * completion must never land on a page slot the user has since left, and a
 * switch must never strand the page being generated into the draft slot.
 */
export function useComicPageSwitch(
  projects: ComicProject[], update: Update, isBusy?: () => boolean,
) {
  /** Archive the finished page intact, then start a fresh S1-S5 run. */
  const startNewPage = useCallback((projectId: string) => {
    if (isBusy?.()) return
    update(projects.map((p) => p.id === projectId ? startNextPage(p) : p))
  }, [projects, update, isBusy])

  /**
   * Bring a finished page back as the active one so its passed stages (and
   * therefore cards 03-07) are available for re-editing. An unfinished current
   * page is kept as a draft instead of being archived, so its placeholder stays
   * visible in card 02.
   */
  const reopenPage = useCallback((projectId: string, index: number) => {
    if (isBusy?.()) return
    update(projects.map((p) => {
      if (p.id !== projectId) return p
      const archived = p.archivedPages ?? []
      const target = pickReopenTarget(archived, index)
      if (!target) return p
      const currentIndex = p.pageIndex ?? nextPageIndex(p)
      const rest = archived.filter((item) => item.index !== index)
      let draftPage = p.draftPage
      if (pageIsComplete(p)) {
        if (hasPageContent(p)) rest.push(pageSnapshot(p, currentIndex))
      } else if (hasPageContent(p) || p.pageIndex != null) {
        // Setting the current page aside must never overwrite an existing
        // draft: that draft is another in-progress page (e.g. page 7 being
        // created while page 3 is re-edited). Refuse the switch instead —
        // the user finishes or resumes one of them first.
        if (p.draftPage) return p
        // An empty page that was just started still needs its placeholder kept.
        draftPage = pageSnapshot(p, currentIndex)
      }
      return restoreSnapshot({
        ...p,
        archivedPages: rest.sort((a, b) => a.index - b.index),
        draftPage,
      }, target)
    }))
  }, [projects, update, isBusy])

  /** Switch back to the unfinished page set aside by reopenPage. */
  const resumeDraft = useCallback((projectId: string) => {
    if (isBusy?.()) return
    update(projects.map((p) => {
      if (p.id !== projectId || !p.draftPage) return p
      const draft = p.draftPage
      const archived = [...(p.archivedPages ?? [])]
      const currentIndex = p.pageIndex ?? nextPageIndex(p)
      let draftPage: ComicPageSnapshot | undefined
      if (pageIsComplete(p)) {
        if (hasPageContent(p)) archived.push(pageSnapshot(p, currentIndex))
      } else if (hasPageContent(p) || p.pageIndex != null) {
        draftPage = pageSnapshot(p, currentIndex)
      }
      return restoreSnapshot({
        ...p,
        archivedPages: archived.sort((a, b) => a.index - b.index),
        draftPage,
      }, draft)
    }))
  }, [projects, update, isBusy])

  return { startNewPage, reopenPage, resumeDraft }
}
