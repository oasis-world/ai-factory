import {
  newId, novelText, type ComicPage, type ComicProject,
} from './comicStore'

/**
 * TEMP: card 04 (manual pagination) is hidden, and every page is one panel.
 * Approving the story builds one pre-approved single-panel page locally so the
 * later cards still unlock. Delete this helper and restore <ComicPages> when
 * manual layouts return.
 */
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
