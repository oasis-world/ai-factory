import {
  newId, novelText, type ComicPage, type ComicProject, type ComicSegment,
} from './comicStore'

/**
 * TEMP: card 04 (manual pagination) is hidden, and every page is one panel.
 * Approving the story builds one pre-approved single-panel page locally so the
 * later cards still unlock. Delete this helper and restore <ComicPages> when
 * manual layouts return.
 */
/**
 * Apply a story approval, optionally carrying the textarea's edited text.
 * First approval builds the single-panel page. Re-approving an already
 * approved story with edited text (card 03 re-edit) must move the new text
 * into that panel — prompt generation in card 04 reads panel.text — and
 * return the now-stale prompts to review, so card 05 stays hidden until a
 * prompt regenerated from the new story is approved in card 04. Images are
 * left untouched here; regenerating the prompt clears them with its own
 * confirm, exactly as before.
 */
export function applyApprovedStory(
  project: ComicProject, segmentId: string, textOverride?: string,
): ComicProject {
  const text = textOverride?.trim()
  const target = project.segments.find((item) => item.id === segmentId)
  const changed = Boolean(text && target && text !== target.text)
  const segments = project.segments.map((item) => item.id === segmentId
    ? {
        ...item,
        ...(changed ? { text, version: item.version + 1 } : {}),
        status: 'approved' as const,
      }
    : item)
  if (!project.pages.length) {
    return {
      ...project, segments, pages: [singlePageFromStory({ ...project, segments }, segmentId)],
    }
  }
  const storyText = novelText({ ...project, segments })
  const pages = project.pages.map((page) => {
    const base = page.status === 'approved' ? page : { ...page, status: 'approved' as const }
    if (!changed || segments.length !== 1 || base.panels.length !== 1) return base
    const panel = base.panels[0]
    return panel.text === storyText
      ? base
      : { ...base, version: base.version + 1, panels: [{ ...panel, text: storyText }] }
  })
  const prompts = changed
    ? project.prompts.map((prompt) => prompt.status === 'approved'
      ? { ...prompt, status: 'review' as const }
      : prompt)
    : project.prompts
  return { ...project, segments, pages, prompts }
}

/**
 * Page-local invalidation for a story regenerate (card 03): only the page
 * that owns the segment loses its downstream (pages/prompts/images/
 * composed). The owner is whichever slot currently holds the segment —
 * the active page, the set-aside draft, or an archived snapshot — so
 * regenerating page 3 can never touch pages 1, 2, 4, 5, 6 or an
 * in-progress draft belonging to another page.
 */
export function invalidateSegmentDownstream(
  project: ComicProject, segmentId: string,
): ComicProject {
  const cleared = {
    pages: [], prompts: [], images: [], composed: [], videos: [], voiceovers: [],
    videoReference: undefined,
  }
  if (project.segments.some((item) => item.id === segmentId)) {
    return { ...project, ...cleared }
  }
  const draft = project.draftPage
  if (draft?.segments.some((item) => item.id === segmentId)) {
    return { ...project, draftPage: { ...draft, ...cleared } }
  }
  return {
    ...project,
    archivedPages: (project.archivedPages ?? []).map((snapshot) =>
      snapshot.segments.some((item) => item.id === segmentId)
        ? { ...snapshot, ...cleared }
        : snapshot),
  }
}

/**
 * Apply a regenerated story onto the latest project state, again scoped
 * to the owning page only: the segment gets its new text (back to review)
 * and that page's downstream is cleared; every other slot — active page,
 * draft, archived pages — is returned untouched.
 */
export function applyRegeneratedSegment(
  project: ComicProject, segmentId: string, text: string, model: string, provider: string,
): ComicProject {
  const patch = (segment: ComicSegment) => ({
    ...segment, text, version: segment.version + 1,
    status: 'review' as const, model, provider,
  })
  const cleared = {
    pages: [], prompts: [], images: [], composed: [], videos: [], voiceovers: [],
    videoReference: undefined,
  }
  if (project.segments.some((item) => item.id === segmentId)) {
    return {
      ...project,
      segments: project.segments.map((item) => item.id === segmentId ? patch(item) : item),
      ...cleared,
    }
  }
  const draft = project.draftPage
  if (draft?.segments.some((item) => item.id === segmentId)) {
    return {
      ...project,
      draftPage: {
        ...draft,
        segments: draft.segments.map((item) => item.id === segmentId ? patch(item) : item),
        ...cleared,
      },
    }
  }
  return {
    ...project,
    archivedPages: (project.archivedPages ?? []).map((snapshot) =>
      snapshot.segments.some((item) => item.id === segmentId)
        ? {
            ...snapshot,
            segments: snapshot.segments.map((item) => item.id === segmentId ? patch(item) : item),
            ...cleared,
          }
        : snapshot),
  }
}

export function singlePageFromStory(project: ComicProject, segmentId: string): ComicPage {
  const segments = project.segments.map((item) =>
    item.id === segmentId ? { ...item, status: 'approved' as const } : item)
  const text = novelText({ ...project, segments })
  return {
    id: newId(), index: 1, layout: 'single',
    panels: [{ id: newId(), text, note: '', shape: 'wide' }],
    status: 'approved', version: 1, createdAt: Date.now(),
    model: 'built-in', provider: 'local',
  }
}
