import type {
  ComicPage, ComicPageSnapshot, ComicProject,
} from './comicStore'
import type { ComicVoiceover } from './comicVoiceTypes'

/** Voiceovers are optional: saves from before card 07 have none. */
export function projectVoiceovers(project: ComicProject): ComicVoiceover[] {
  return project.voiceovers ?? []
}

/** Latest voiceover for one page; a regenerate appends instead of replacing. */
export function latestVoiceover(
  project: ComicProject, pageId: string,
): ComicVoiceover | undefined {
  return projectVoiceovers(project)
    .filter((item) => item.pageId === pageId && item.audios[0])
    .reduce<ComicVoiceover | undefined>((best, item) =>
      !best || item.createdAt > best.createdAt
      || (item.createdAt === best.createdAt && item.version >= best.version)
        ? item
        : best, undefined)
}

/** Apply a voiceover-list transform to every slot holding this page. */
function mapSlotVoiceovers(
  project: ComicProject, pageId: string,
  transform: (items: ComicVoiceover[]) => ComicVoiceover[],
): ComicProject {
  const apply = (pages: ComicPage[], items: ComicVoiceover[]) =>
    (pages.some((page) => page.id === pageId) ? transform(items) : items)
  const voiceovers = apply(project.pages, projectVoiceovers(project))
  const draftPage = project.draftPage
    ? (() => {
        const current = project.draftPage?.voiceovers ?? []
        const next = apply(project.draftPage?.pages ?? [], current)
        return next === current
          ? project.draftPage
          : { ...project.draftPage, voiceovers: next }
      })()
    : undefined
  const archivedPages = project.archivedPages?.map((snapshot: ComicPageSnapshot) => {
    const current = snapshot.voiceovers ?? []
    const next = apply(snapshot.pages, current)
    return next === current ? snapshot : { ...snapshot, voiceovers: next }
  })
  const untouched = voiceovers === projectVoiceovers(project) && draftPage === project.draftPage
    && (!archivedPages
      || archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index]))
  if (untouched) return project
  return {
    ...project,
    voiceovers,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}

/** Append a new voiceover to every copy of its page (see mapSlotVoiceovers). */
export function appendVoiceover(project: ComicProject, created: ComicVoiceover): ComicProject {
  return mapSlotVoiceovers(project, created.pageId, (items) => [...items, created])
}

/**
 * Default narration for card 07: the approved story text of this page.
 * Falls back to any segment text, so the field is rarely empty.
 */
export function defaultVoiceText(project: ComicProject, page: ComicPage): string {
  // One panel per page today, and the panel carries the approved story text.
  const panelText = page.panels.map((panel) => panel.text?.trim()).filter(Boolean).join('\n')
  if (panelText) return panelText
  const segment = project.segments.find((item) => item.status === 'approved')
    ?? project.segments[0]
  return segment?.text?.trim() ?? ''
}
