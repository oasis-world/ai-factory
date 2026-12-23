import { isComposedFresh } from './comicDeliver'
import { approvedPageRender, type ComicPageSnapshot, type ComicProject } from './comicStore'

export function pageSnapshot(project: ComicProject, index: number): ComicPageSnapshot {
  return {
    index,
    style: project.style,
    pageIdea: project.pageIdea,
    segments: project.segments,
    pages: project.pages,
    prompts: project.prompts,
    images: project.images,
    composed: project.composed,
    videos: project.videos ?? [],
    videoReference: project.videoReference,
    voiceovers: project.voiceovers ?? [],
  }
}

export function nextPageIndex(project: ComicProject): number {
  const indices = [
    ...(project.archivedPages ?? []),
    ...(project.draftPage ? [project.draftPage] : []),
  ].map((item) => item.index)
  return Math.max(project.pageSeq ?? 0, 0, ...indices) + 1
}

export function hasPageContent(project: ComicProject): boolean {
  return project.segments.length > 0 || project.pages.length > 0
    || project.prompts.length > 0 || project.images.length > 0 || project.composed.length > 0
    || (project.videos?.length ?? 0) > 0
    || (project.voiceovers?.length ?? 0) > 0
}

export function pageIsComplete(project: ComicProject): boolean {
  const page = project.pages[project.pages.length - 1]
  if (page && approvedPageRender(project, page)) return true
  return project.composed.some((entry) =>
    entry.status === 'approved' && isComposedFresh(project, entry))
}

/**
 * The snapshot to reopen for a page number. Corrupted saves can hold two
 * snapshots under one number (renumbered duplicates); restoring the first
 * would resurrect its older images over newer work in the other copy, so
 * the copy with the newest image candidate wins.
 */
export function pickReopenTarget(
  archived: ComicPageSnapshot[], index: number,
): ComicPageSnapshot | undefined {
  const freshest = (snapshot: ComicPageSnapshot) =>
    Math.max(0, ...snapshot.images.map((image) => image.createdAt))
  return archived
    .filter((item) => item.index === index)
    .sort((a, b) => freshest(b) - freshest(a))[0]
}

/** Restore a snapshot into the active stages, keeping the project outline intact. */
export function restoreSnapshot(project: ComicProject, snapshot: ComicPageSnapshot): ComicProject {
  return {
    ...project,
    style: snapshot.style ?? project.style,
    pageIndex: snapshot.index,
    pageIdea: snapshot.pageIdea ?? '',
    segments: snapshot.segments,
    pages: snapshot.pages,
    prompts: snapshot.prompts,
    images: snapshot.images,
    composed: snapshot.composed,
    videos: snapshot.videos ?? [],
    videoReference: snapshot.videoReference,
    voiceovers: snapshot.voiceovers ?? [],
  }
}
