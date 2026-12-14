import type {
  ComicPage, ComicPageSnapshot, ComicProject, ComicRenderImage,
} from './comicStore'

/** The newest candidate wins; ties fall to the later-appended record. */
function latestOf(images: ComicRenderImage[]): ComicRenderImage | undefined {
  return images.reduce<ComicRenderImage | undefined>((best, image) =>
    !best || image.createdAt > best.createdAt
    || (image.createdAt === best.createdAt && image.version >= best.version)
      ? image
      : best, undefined)
}

/** Whole-page renders produced by S4; legacy per-panel images have no scope. */
export function pageRenders(project: ComicProject): ComicRenderImage[] {
  return project.images.filter((image) => image.scope === 'page')
}

/**
 * Latest whole-page candidate for one page, approved or still in review.
 * Regenerating appends a review candidate instead of replacing the approved
 * render, so the candidate on display can be newer than the formal page.
 */
export function latestPageRender(
  project: ComicProject, page: ComicPage,
): ComicRenderImage | undefined {
  return latestOf(project.images.filter((image) => image.scope === 'page'
    && image.panelId === page.id && image.images[0]))
}

/**
 * Apply an image-list transform to every slot (active, archived snapshots,
 * set-aside draft) that holds this page. Snapshots are separate copies made
 * when a page was archived/set aside; updating only the active copy left a
 * stale archived copy that reopening later restored over the new image.
 */
function mapSlotImages(
  project: ComicProject, panelId: string,
  transform: (images: ComicRenderImage[]) => ComicRenderImage[],
): ComicProject {
  const apply = (pages: ComicPage[], images: ComicRenderImage[]) =>
    (pages.some((page) => page.id === panelId) ? transform(images) : images)
  const images = apply(project.pages, project.images)
  const draftPage = project.draftPage
    ? (() => {
        const next = apply(project.draftPage.pages, project.draftPage.images)
        return next === project.draftPage.images
          ? project.draftPage
          : { ...project.draftPage, images: next }
      })()
    : undefined
  const archivedPages = project.archivedPages?.map((snapshot: ComicPageSnapshot) => {
    const next = apply(snapshot.pages, snapshot.images)
    return next === snapshot.images ? snapshot : { ...snapshot, images: next }
  })
  const untouched = images === project.images && draftPage === project.draftPage
    && (!archivedPages
      || archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index]))
  if (untouched) return project
  return {
    ...project,
    images,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}

/** Append a new candidate to every copy of its page (see mapSlotImages). */
export function appendPageCandidate(
  project: ComicProject, created: ComicRenderImage,
): ComicProject {
  return mapSlotImages(project, created.panelId, (images) => [...images, created])
}

/**
 * Approve one candidate and demote the page's previous formal render, in
 * every copy of the page, keeping one approved whole-page image per page.
 */
export function approvePageImage(project: ComicProject, imageId: string): ComicProject {
  const slots = [project, ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : [])]
  const target = slots.flatMap((slot) => slot.images)
    .find((image) => image.id === imageId)
  if (!target) return project
  return mapSlotImages(project, target.panelId, (images) => images.map((image) => {
    if (image.id === imageId) return { ...image, status: 'approved' as const }
    if (image.scope === 'page' && image.panelId === target.panelId
      && image.status === 'approved') return { ...image, status: 'review' as const }
    return image
  }))
}

/** Every slot that can hold page images: active, archived, set-aside draft. */
function allSlots(project: ComicProject) {
  return [project, ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : [])]
}

/** Unapproved whole-page candidates across all slots (regenerated or uploaded). */
export function reviewPageCandidates(project: ComicProject): ComicRenderImage[] {
  return allSlots(project).flatMap((slot) => (slot.images ?? [])
    .filter((image) => image.scope === 'page' && image.status === 'review'))
}

/**
 * Drop every unapproved whole-page candidate from all slots. Called on
 * load: a candidate that was regenerated/uploaded in card 05 but never
 * passed （下一步） does not survive a reload — the approved formal render
 * remains the page image. Approved records are never touched, so passing
 * an image and reloading before publishing keeps it.
 */
export function discardReviewCandidates(project: ComicProject): ComicProject {
  const strip = (images: ComicRenderImage[]) => {
    const next = images.filter((image) =>
      !(image.scope === 'page' && image.status === 'review'))
    return next.length === images.length ? images : next
  }
  const images = strip(project.images ?? [])
  const draftPage = project.draftPage
    ? (() => {
        const next = strip(project.draftPage.images ?? [])
        return next === project.draftPage.images
          ? project.draftPage
          : { ...project.draftPage, images: next }
      })()
    : undefined
  const archivedPages = project.archivedPages?.map((snapshot: ComicPageSnapshot) => {
    const next = strip(snapshot.images ?? [])
    return next === snapshot.images ? snapshot : { ...snapshot, images: next }
  })
  const untouched = images === project.images && draftPage === project.draftPage
    && (!archivedPages
      || archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index]))
  if (untouched) return project
  return {
    ...project,
    images,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}

/** The approved whole-page render of one page, if there is one. */
export function approvedPageRender(
  project: ComicProject, page: ComicPage,
): ComicRenderImage | undefined {
  // A page sent back to review by an S2 edit makes its old render stale.
  if (page.status !== 'approved') return undefined
  return latestOf(project.images.filter((image) => image.scope === 'page'
    && image.panelId === page.id && image.status === 'approved' && image.images[0]))
}
