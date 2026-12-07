import { useCallback } from 'react'
import { isComposedFresh } from './comicDeliver'
import { currentPageIndex, approvedPageRender, type ComicPageSnapshot, type ComicProject } from './comicStore'

type Update = (next: ComicProject[]) => void

function pageSnapshot(project: ComicProject, index: number): ComicPageSnapshot {
  return {
    index,
    pageIdea: project.pageIdea,
    segments: project.segments,
    pages: project.pages,
    prompts: project.prompts,
    images: project.images,
    composed: project.composed,
  }
}

function nextPageIndex(project: ComicProject): number {
  const indices = [
    ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : []),
  ].map((item) => item.index)
  return Math.max(project.pageSeq ?? 0, 0, ...indices) + 1
}

function hasPageContent(project: ComicProject): boolean {
  return project.segments.length > 0 || project.pages.length > 0
    || project.prompts.length > 0 || project.images.length > 0 || project.composed.length > 0
}

function pageIsComplete(project: ComicProject): boolean {
  const page = project.pages[project.pages.length - 1]
  if (page && approvedPageRender(project, page)) return true
  return project.composed.some((entry) =>
    entry.status === 'approved' && isComposedFresh(project, entry))
}

/** Restore a snapshot into the active stages, keeping the project outline intact. */
function restoreSnapshot(project: ComicProject, snapshot: ComicPageSnapshot): ComicProject {
  return {
    ...project,
    pageIndex: snapshot.index,
    pageIdea: snapshot.pageIdea ?? '',
    segments: snapshot.segments,
    pages: snapshot.pages,
    prompts: snapshot.prompts,
    images: snapshot.images,
    composed: snapshot.composed,
  }
}

/** Archive / reopen / resume one page at a time, without losing work in progress. */
export function useComicPageSwitch(projects: ComicProject[], update: Update) {
  /** Archive the finished page intact, then start a fresh S1-S5 run. */
  const startNewPage = useCallback((projectId: string) => {
    update(projects.map((p) => {
      if (p.id !== projectId) return p
      const hasContent = hasPageContent(p)
      const currentIndex = currentPageIndex(p)
      // An empty page has not really been made yet. Starting it again (for
      // example after a refresh) must reuse its number instead of consuming a
      // new one and showing "正在创建第二页".
      const index = hasContent ? nextPageIndex(p) : currentIndex
      const archived = p.archivedPages ?? []
      return {
        ...p,
        // The snapshot belongs to the page being left, not to the new one.
        archivedPages: hasContent ? [...archived, pageSnapshot(p, currentIndex)] : archived,
        pageSeq: Math.max(p.pageSeq ?? 0, index),
        pageIndex: index,
        pageIdea: '',
        segments: [], pages: [], prompts: [], images: [], composed: [],
      }
    }))
  }, [projects, update])

  /**
   * Bring a finished page back as the active one so its passed stages (and
   * therefore cards 03-07) are available for re-editing. An unfinished current
   * page is kept as a draft instead of being archived, so its placeholder stays
   * visible in card 02.
   */
  const reopenPage = useCallback((projectId: string, index: number) => {
    update(projects.map((p) => {
      if (p.id !== projectId) return p
      const archived = p.archivedPages ?? []
      const target = archived.find((item) => item.index === index)
      if (!target) return p
      const currentIndex = p.pageIndex ?? nextPageIndex(p)
      const rest = archived.filter((item) => item.index !== index)
      let draftPage = p.draftPage
      if (pageIsComplete(p)) {
        if (hasPageContent(p)) rest.push(pageSnapshot(p, currentIndex))
      } else if (hasPageContent(p) || p.pageIndex != null) {
        // An empty page that was just started still needs its placeholder kept.
        draftPage = pageSnapshot(p, currentIndex)
      }
      return restoreSnapshot({
        ...p,
        archivedPages: rest.sort((a, b) => a.index - b.index),
        draftPage,
      }, target)
    }))
  }, [projects, update])

  /** Switch back to the unfinished page set aside by reopenPage. */
  const resumeDraft = useCallback((projectId: string) => {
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
  }, [projects, update])

  return { startNewPage, reopenPage, resumeDraft }
}
