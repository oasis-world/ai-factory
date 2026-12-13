import type { ComicPageSnapshot, ComicProject } from './comicStore'

/** Which page the active S1–S5 stages belong to. */
export function currentPageIndex(project: ComicProject): number {
  const indices = [
    ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : []),
  ].map((item) => item.index)
  return project.pageIndex ?? Math.max(project.pageSeq ?? 0, 0, ...indices) + 1
}

/** Whether an archived snapshot holds a finished page image (approved
 *  whole-page render, or an approved composition of approved panel images).
 *  Mirrors approvedPageRender/isComposedFresh without importing them here. */
function snapshotFinished(snapshot: ComicPageSnapshot): boolean {
  const hasRender = snapshot.pages.some((page) => page.status === 'approved'
    && snapshot.images.some((image) => image.scope === 'page'
      && image.panelId === page.id && image.status === 'approved' && image.images[0]))
  if (hasRender) return true
  return snapshot.composed.some((entry) => {
    if (entry.status !== 'approved') return false
    const page = snapshot.pages.find((candidate) => candidate.id === entry.pageId)
    if (!page || entry.imageIds.length !== page.panels.length) return false
    return entry.imageIds.every((id) => {
      const image = snapshot.images.find((candidate) => candidate.id === id)
      return Boolean(image && image.status === 'approved'
        && page.panels.some((panel) => panel.id === image.panelId))
    })
  })
}

function promptIsBlank(prompt: ComicPageSnapshot['prompts'][number]): boolean {
  return !prompt.englishPrompt?.trim() && !prompt.subject?.trim()
    && !prompt.composition?.trim() && !prompt.details?.some((detail) => detail.trim())
}

/**
 * Repair a mistaken mint: the active page has no story (segments) and no
 * finished output (images/composed), its number is at or after the last
 * archived snapshot, and that snapshot never finished (no approved
 * render/composition). The mint archived the in-progress page and opened
 * the next number, so the card reads "creating page N+1" for what is still
 * page N (with a gap where N's thumbnail should be).
 *
 * Merge instead of discarding either side: the snapshot leaves the archive
 * and its story (segments) becomes active again; the active page's own
 * pagination/prompts — typically hand-written manual prompts — win over the
 * snapshot's, except blank scaffold prompts adopt the snapshot's filled
 * prompt for the same panel position. The caller then runs the normal
 * renumbering, which derives the correct number from the remaining archive.
 * Returns null when the state is not that shape.
 */
function rollbackMistakenMint(project: ComicProject): ComicProject | null {
  const archived = [...(project.archivedPages ?? [])].sort((a, b) => a.index - b.index)
  const last = archived[archived.length - 1]
  if (!last) return null
  const noStoryNoImage = project.segments.length === 0
    && project.images.length === 0 && project.composed.length === 0
  if (!noStoryNoImage) return null
  if (currentPageIndex(project) < last.index) return null
  if (snapshotFinished(last)) return null

  const activePanels = project.pages.flatMap((page) => page.panels)
  const lastPanels = last.pages.flatMap((page) => page.panels)
  let prompts = project.prompts
  if (project.pages.length === 0) {
    prompts = last.prompts
  } else if (activePanels.length && lastPanels.length) {
    prompts = project.prompts.map((prompt) => {
      if (!activePanels.some((panel) => panel.id === prompt.panelId) || !promptIsBlank(prompt)) {
        return prompt
      }
      const panelPos = activePanels.findIndex((panel) => panel.id === prompt.panelId)
      const fromSnapshot = last.prompts.find((item) => item.panelId === lastPanels[panelPos]?.id)
        ?? last.prompts[panelPos]
      return fromSnapshot && !promptIsBlank(fromSnapshot)
        ? { ...fromSnapshot, id: prompt.id, panelId: prompt.panelId }
        : prompt
    })
  }
  return {
    ...project,
    archivedPages: archived.slice(0, -1),
    pageIndex: last.index,
    pageSeq: last.index,
    pageIdea: project.pageIdea?.trim() ? project.pageIdea : last.pageIdea ?? '',
    segments: last.segments,
    pages: project.pages.length ? project.pages : last.pages,
    prompts,
    images: project.images,
    composed: project.composed,
  }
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
  const effective = rollbackMistakenMint(project) ?? project
  const archived = [...(effective.archivedPages ?? [])].sort((a, b) => a.index - b.index)
  const draft = effective.draftPage
  const hasContent = effective.segments.length > 0 || effective.pages.length > 0
    || effective.prompts.length > 0 || effective.images.length > 0 || effective.composed.length > 0
  // A project that never started a page must stay untouched, otherwise the
  // create button would disappear from a brand-new project.
  if (!archived.length && !draft && !hasContent && !(effective.pageSeq ?? 0)) return effective

  const count = archived.length
  const raw = effective.pageIndex ?? count + 1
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
    ...effective,
    archivedPages: pages,
    draftPage: fixedDraft,
    pageIndex: active,
    pageSeq: Math.max(0, ...used),
  }
}
