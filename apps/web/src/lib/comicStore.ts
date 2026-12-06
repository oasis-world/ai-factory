import type { ArtisticStyle } from '@prompt-types'
import { currentPageIndex, normalizeProject } from './comicPageNumbers'

export { currentPageIndex, normalizeProject }

const STORAGE_KEY = 'ai-factory-comic-v1'

/**
 * One pipeline run produces exactly one comic page. A page holds 3–4 panels,
 * so ~60 characters of narration/action per panel keeps the layout readable.
 */
export const COMIC_PAGE_TARGET_CHARS = 240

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
}

/** One S4 output for a panel: references images still served by ComfyUI. */
export interface ComicRenderImage {
  id: string
  panelId: string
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
  /** S3 style choice; also selects the matching ComfyUI workflow in S4. */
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
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return (parsed as ComicProject[]).map((project) => normalizeProject({
      ...project,
      pages: Array.isArray(project.pages) ? project.pages : [],
      prompts: Array.isArray(project.prompts) ? project.prompts : [],
      images: Array.isArray(project.images) ? project.images : [],
      composed: Array.isArray(project.composed) ? project.composed : [],
      exports: Array.isArray(project.exports) ? project.exports : [],
    }))
  } catch {
    return []
  }
}

export function saveProjects(projects: ComicProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects))
  } catch {
    /* storage unavailable or full */
  }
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
