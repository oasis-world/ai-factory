import type { ComicProject } from './comicStore'

/** Which page the active S1–S5 stages belong to. */
export function currentPageIndex(project: ComicProject): number {
  const indices = [
    ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : []),
  ].map((item) => item.index)
  return project.pageIndex ?? Math.max(project.pageSeq ?? 0, 0, ...indices) + 1
}

/**
 * Rebuild page numbers from the pages actually kept. Older saves reused a
 * number after a page was reopened, which made the active page look like a
 * later one and made its thumbnail jump when a draft was set aside/restored.
 *
 * The archive is kept in creation order, so its array position is the reliable
 * source of truth; a reopened page keeps its own number, everything else gets
 * the next free one.
 */
export function normalizeProject(project: ComicProject): ComicProject {
  const archived = [...(project.archivedPages ?? [])].sort((a, b) => a.index - b.index)
  const draft = project.draftPage
  const hasContent = project.segments.length > 0 || project.pages.length > 0
    || project.prompts.length > 0 || project.images.length > 0 || project.composed.length > 0
  // A project that never started a page must stay untouched, otherwise the
  // create button would disappear from a brand-new project.
  if (!archived.length && !draft && !hasContent && !(project.pageSeq ?? 0)) return project

  const count = archived.length
  const raw = project.pageIndex ?? count + 1
  // A higher number is a stale counter, not a real page: the active page is
  // either one of the kept pages (reopened) or the next one after them.
  const active = raw >= 1 && raw <= count ? raw : count + 1
  let next = 1
  const pages = archived.map((snapshot) => {
    while (next === active) next++
    return { ...snapshot, index: next++ }
  })
  const used = new Set([active, ...pages.map((item) => item.index)])
  const fixedDraft = draft
    ? { ...draft, index: Math.max(0, ...used) + 1 }
    : undefined
  if (fixedDraft) used.add(fixedDraft.index)
  return {
    ...project,
    archivedPages: pages,
    draftPage: fixedDraft,
    pageIndex: active,
    pageSeq: Math.max(0, ...used),
  }
}
