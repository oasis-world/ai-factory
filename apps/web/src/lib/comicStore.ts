import type { ArtisticStyle } from '@prompt-types'
import { currentPageIndex, normalizeProject } from './comicPageNumbers'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

export { currentPageIndex, normalizeProject }

/**
 * One pipeline run produces exactly one comic page. TEMP: a page holds one
 * panel by default (manual pagination card is hidden), so the whole page text
 * goes into that single frame.
 */
export const COMIC_PAGE_TARGET_CHARS = 240

/** Hard cap for the card-03 page-idea input ("本页故事大纲"): generous for a
 *  one-page outline, and pasted overflow is truncated at entry. */
export const COMIC_PAGE_IDEA_MAX_CHARS = 500

export interface ComicSegment {
  id: string
  text: string
  status: 'review' | 'approved'
  version: number
  createdAt: number
  model: string
  provider: string
}

export type PanelShape = 'wide' | 'tall' | 'square'

export interface ComicPanel {
  id: string
  text: string
  note: string
  shape: PanelShape
}

export interface ComicPage {
  id: string
  index: number
  layout: string
  panels: ComicPanel[]
  status: 'review' | 'approved'
  version: number
  createdAt: number
  model: string
  provider: string
}

export interface ComicPanelPrompt {
  id: string
  panelId: string
  subject: string
  composition: string
  style: string
  lighting: string
  colorPalette: string
  details: string[]
  negativePrompt: string
  englishPrompt: string
  /** Chinese counterpart of englishPrompt; absent on prompts saved before bilingual support. */
  chinesePrompt?: string
  status: 'review' | 'approved'
  version: number
  createdAt: number
  model: string
  provider: string
}

export interface ComicRenderImageRef {
  filename: string
  subfolder: string
  type: string
  /** Locally uploaded replacement page: the image itself as a data URL.
   *  When present it takes the place of the ComfyUI file everywhere
   *  (preview, export, plaza publish) — see imageUrl() in comfyClient. */
  dataUrl?: string
}

/** One S4 output for a panel (legacy) or for a whole page: images still served by ComfyUI. */
export interface ComicRenderImage {
  id: string
  /** Panel id for per-panel images; the page id for whole-page renders. */
  panelId: string
  /** 'page' = one whole-page comic render; absent or 'panel' = legacy per-panel. */
  scope?: 'panel' | 'page'
  promptId: string
  workflowName: string
  prompt: string
  negativePrompt: string
  images: ComicRenderImageRef[]
  status: 'review' | 'approved'
  version: number
  createdAt: number
  durationMs: number
}

/** S5 output: one assembled page built from approved S4 panel images. */
export interface ComicComposedPage {
  id: string
  pageId: string
  index: number
  imageIds: string[]
  status: 'review' | 'approved'
  version: number
  createdAt: number
}

/** A finished page kept intact when the creator starts the next one. */
export interface ComicPageSnapshot {
  index: number
  /** This page's own story idea; distinct from the project-wide outline. */
  pageIdea?: string
  segments: ComicSegment[]
  pages: ComicPage[]
  prompts: ComicPanelPrompt[]
  images: ComicRenderImage[]
  composed: ComicComposedPage[]
}

export interface ComicExportRecord {
  id: string
  format: 'pdf' | 'cbz' | 'png'
  pages: number
  size: number
  createdAt: number
}

export interface ComicProject {
  id: string
  title: string
  /** Project-wide story and worldview, set in card 01 and editable in card 02. */
  outline: string
  /** Story idea of the page currently in progress, edited in card 03. */
  pageIdea?: string
  createdAt: number
  /** Legacy S3 style choice carried on old saves; nothing defaults or applies it now. */
  style?: ArtisticStyle
  segments: ComicSegment[]
  pages: ComicPage[]
  prompts: ComicPanelPrompt[]
  images: ComicRenderImage[]
  composed: ComicComposedPage[]
  exports: ComicExportRecord[]
  /** Completed pages, preserved when a new page is started. */
  archivedPages?: ComicPageSnapshot[]
  /** An unfinished page set aside while a finished one is being re-edited. */
  draftPage?: ComicPageSnapshot
  /** Number of the page currently being worked on. */
  pageIndex?: number
  /** Highest page number ever started; never decreases when pages are reopened. */
  pageSeq?: number
  /** Community-contribution workspace: the target comic's project id when this
   *  local project exists only to create one new page for someone else's comic.
   *  The 05 card submits to the community instead of publishing directly. */
  contributionFor?: string
}

export interface S2Layout {
  id: string
  label: string
  slots: number
}

/** Self-owned layout presets; S2 output must pick one of these ids. */
export const S2_LAYOUTS: S2Layout[] = [
  { id: 'single', label: '整页 1 格', slots: 1 },
  { id: 'stack2', label: '上下 2 格', slots: 2 },
  { id: 'stack3', label: '三段式', slots: 3 },
  { id: 'grid4', label: '四格 2×2', slots: 4 },
]

export function layoutSlots(layout: string): number {
  return S2_LAYOUTS.find((item) => item.id === layout)?.slots ?? 1
}

export function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function loadProjects(): ComicProject[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.projects, [])
  if (!Array.isArray(parsed)) return []
  return (parsed as ComicProject[]).map((project) => normalizeProject({
    ...project,
    pages: Array.isArray(project.pages) ? project.pages : [],
    prompts: Array.isArray(project.prompts) ? project.prompts : [],
    images: Array.isArray(project.images) ? project.images : [],
    composed: Array.isArray(project.composed) ? project.composed : [],
    exports: Array.isArray(project.exports) ? project.exports : [],
  }))
}

export function saveProjects(projects: ComicProject[]): void {
  writeJson(STORAGE_KEYS.projects, projects)
}

export function novelText(project: ComicProject): string {
  return project.segments
    .filter((segment) => segment.status === 'approved')
    .map((segment) => segment.text)
    .join('\n\n')
}

export function tailText(project: ComicProject, max = 900): string {
  const text = novelText(project)
  return text.length > max ? text.slice(-max) : text
}

export function approvedPages(project: ComicProject): ComicPage[] {
  return project.pages.filter((page) => page.status === 'approved')
}

/** Drop prompts whose panel was removed by an S2 regeneration or layout change. */
export function prunePrompts(pages: ComicPage[], prompts: ComicPanelPrompt[]): ComicPanelPrompt[] {
  const ids = new Set(pages.flatMap((page) => page.panels.map((panel) => panel.id)))
  return prompts.filter((prompt) => ids.has(prompt.panelId))
}

/** Whole-page renders produced by S4; legacy per-panel images have no scope. */
export function pageRenders(project: ComicProject): ComicRenderImage[] {
  return project.images.filter((image) => image.scope === 'page')
}

/** The approved whole-page render of one page, if there is one. */
export function approvedPageRender(
  project: ComicProject, page: ComicPage,
): ComicRenderImage | undefined {
  // A page sent back to review by an S2 edit makes its old render stale.
  if (page.status !== 'approved') return undefined
  return project.images.find((image) => image.scope === 'page'
    && image.panelId === page.id && image.status === 'approved' && image.images[0])
}
