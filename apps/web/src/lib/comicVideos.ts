import {
  approvedPageRender,
  type ComicPage, type ComicPageSnapshot, type ComicProject,
  type ComicRenderImageRef, type ComicVideoReference,
} from './comicStore'
import type { ComicVideo } from './comicVideoTypes'

/** Videos are optional on the project: saves from before card 06 have none. */
export function projectVideos(project: ComicProject): ComicVideo[] {
  return project.videos ?? []
}

/** Latest video for one page; a regenerate appends instead of replacing. */
export function latestVideo(
  project: ComicProject, pageId: string,
): ComicVideo | undefined {
  return projectVideos(project)
    .filter((video) => video.pageId === pageId && video.videos[0])
    .reduce<ComicVideo | undefined>((best, video) =>
      !best || video.createdAt > best.createdAt
      || (video.createdAt === best.createdAt && video.version >= best.version)
        ? video
        : best, undefined)
}

/**
 * Apply a video-list transform to every slot (active, archived snapshots,
 * set-aside draft) that holds this page — mirrors mapSlotImages for images,
 * so reopening an archived page never resurrects a stale copy.
 */
function mapSlotVideos(
  project: ComicProject, pageId: string,
  transform: (videos: ComicVideo[]) => ComicVideo[],
): ComicProject {
  const apply = (pages: ComicPage[], videos: ComicVideo[]) =>
    (pages.some((page) => page.id === pageId) ? transform(videos) : videos)
  const videos = apply(project.pages, projectVideos(project))
  const draftPage = project.draftPage
    ? (() => {
        const current = project.draftPage?.videos ?? []
        const next = apply(project.draftPage?.pages ?? [], current)
        return next === current
          ? project.draftPage
          : { ...project.draftPage, videos: next }
      })()
    : undefined
  const archivedPages = project.archivedPages?.map((snapshot: ComicPageSnapshot) => {
    const current = snapshot.videos ?? []
    const next = apply(snapshot.pages, current)
    return next === current ? snapshot : { ...snapshot, videos: next }
  })
  const untouched = videos === projectVideos(project) && draftPage === project.draftPage
    && (!archivedPages
      || archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index]))
  if (untouched) return project
  return {
    ...project,
    videos,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}

/** Append a new video to every copy of its page (see mapSlotVideos). */
export function appendVideo(project: ComicProject, created: ComicVideo): ComicProject {
  return mapSlotVideos(project, created.pageId, (videos) => [...videos, created])
}

/** The uploaded first-frame override for a page, when one was set in card 06. */
export function videoReferenceOf(
  project: ComicProject, pageId: string,
): ComicRenderImageRef | undefined {
  const override = project.videoReference
  return override && override.pageId === pageId ? override.ref : undefined
}

/**
 * Identity of the reference a generation would use now: the override's
 * filename, else the approved card-05 render's id. Stored on each video as
 * sourceImageId so staleness is a plain string comparison.
 */
export function referenceKeyOf(project: ComicProject, page: ComicPage): string | undefined {
  const override = videoReferenceOf(project, page.id)
  if (override) return `local:${override.filename}`
  return approvedPageRender(project, page)?.id
}

/** Set the reference override on every slot copy of its page (like mapSlotVideos). */
export function setVideoReference(
  project: ComicProject, value: ComicVideoReference,
): ComicProject {
  const apply = (pages: ComicPage[], current?: ComicVideoReference) =>
    (pages.some((page) => page.id === value.pageId) ? value : current)
  const videoReference = apply(project.pages, project.videoReference)
  const draftPage = project.draftPage
    ? (() => {
        const next = apply(project.draftPage.pages, project.draftPage.videoReference)
        return next === project.draftPage.videoReference
          ? project.draftPage
          : { ...project.draftPage, videoReference: next }
      })()
    : undefined
  const archivedPages = project.archivedPages?.map((snapshot: ComicPageSnapshot) => {
    const next = apply(snapshot.pages, snapshot.videoReference)
    return next === snapshot.videoReference ? snapshot : { ...snapshot, videoReference: next }
  })
  const untouched = videoReference === project.videoReference && draftPage === project.draftPage
    && (!archivedPages
      || archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index]))
  if (untouched) return project
  return {
    ...project,
    videoReference,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}

/**
 * Default motion prompt for card 06: the approved panel prompt's finished
 * English (or its Chinese/structured fallbacks). The user edits it before
 * generating; an emptied field falls back to this again at submit time.
 */
export function defaultMotionPrompt(project: ComicProject, page: ComicPage): string {
  for (const panel of page.panels) {
    const prompt = project.prompts.find((item) =>
      item.panelId === panel.id && item.status === 'approved')
    if (!prompt) continue
    const text = [prompt.englishPrompt, prompt.chinesePrompt, prompt.subject,
      prompt.composition, ...prompt.details].find((value) => value?.trim())
    if (text?.trim()) return text.trim()
  }
  return ''
}
