import {
  newId, novelText, type ComicPage, type ComicPanelPrompt, type ComicProject,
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

/** Blank reviewable prompt so card 04 can be filled by hand without any model call. */
export function blankPromptForPanel(panelId: string): ComicPanelPrompt {
  return {
    id: newId(), panelId,
    subject: '', composition: '', style: '', lighting: '', colorPalette: '',
    details: [], negativePrompt: '', englishPrompt: '', chinesePrompt: '',
    status: 'review', version: 1, createdAt: Date.now(),
    model: 'manual', provider: 'manual',
  }
}

/**
 * Prepare everything card 04 needs without calling a model: approve the story
 * segment if present, ensure an approved single-panel page exists (falling
 * back to the idea text), and ensure each panel has a prompt record. Existing
 * prompts — auto-generated or hand-written — are kept untouched.
 */
export function manualPromptScaffold(project: ComicProject, ideaText?: string): ComicProject {
  const segments = project.segments.map((item, index) =>
    index === 0 ? { ...item, status: 'approved' as const } : item)
  const idea = ideaText?.trim() || project.pageIdea || ''
  const text = novelText({ ...project, segments }) || idea
  const pages = project.pages.length
    ? project.pages.map((item) =>
        item.status === 'approved' ? item : { ...item, status: 'approved' as const })
    : [{
        id: newId(), index: 1, layout: 'single',
        panels: [{ id: newId(), text, note: '', shape: 'wide' as const }],
        status: 'approved' as const, version: 1, createdAt: Date.now(),
        model: 'manual', provider: 'local',
      }]
  const known = new Set(project.prompts.map((prompt) => prompt.panelId))
  const prompts = [...project.prompts]
  pages.forEach((page) => page.panels.forEach((panel) => {
    if (!known.has(panel.id)) prompts.push(blankPromptForPanel(panel.id))
  }))
  // No style is defaulted here: generation follows the prompts as approved.
  return {
    ...project,
    pageIdea: ideaText?.trim() || project.pageIdea,
    segments, pages, prompts,
  }
}
