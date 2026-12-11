import type { ArtisticStyle } from '@prompt-types'
import { isComposedFresh, pageReadiness } from './comicDeliver'
import {
  approvedPageRender, currentPageIndex,
  type ComicPage, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'

/** One finished page shown in the plaza reader. */
export interface PlazaPage {
  /** Stable per project + page number, so reading progress survives regenerates. */
  id: string
  projectId: string
  /** Page number inside its comic, 1-based. */
  index: number
  createdAt: number
  /** Whole-page model render, when the page has one approved. */
  image?: ComicRenderImageRef
  /** Cloud copy in Supabase Storage (public pages); preferred over `image`. */
  url?: string
  /** 720px cloud thumbnail for shelves. */
  thumbUrl?: string
  /** Legacy finished page: compose it from its approved panel images. */
  legacy?: { page: ComicPage; images: ComicRenderImage[] }
}

/** A comic series in the plaza: one project and all of its finished pages. */
export interface PlazaComic {
  id: string
  title: string
  outline: string
  style?: ArtisticStyle
  pages: PlazaPage[]
  updatedAt: number
}

/**
 * `ComicPage.index` is 1-based *inside one pipeline run*, not the number of the
 * comic page in the series. Since S2 always emits a single page, it is 1 for
 * every page ever made. The archive snapshot / active-page index passed in as
 * `fallback` is the real series page number; a legacy run with several pages
 * keeps their relative positions by adding `page.index - 1` to it.
 */
function pageNumber(page: ComicPage, fallback: number, position: number): number {
  const local = page.index > 0 ? page.index : position + 1
  return fallback + local - 1
}

/**
 * Read every finished page from one page set (archive snapshot, draft or the
 * active pages). A page counts as finished when it has an approved whole-page
 * render, a fresh approved composition, or all panels approved (legacy S4/S5).
 */
function collectPages(
  project: ComicProject, fallbackIndex: number,
  pages: ComicPage[], images: ComicRenderImage[],
): PlazaPage[] {
  const view: ComicProject = { ...project, pages, images }
  const result: PlazaPage[] = []
  const used = new Set<number>()
  pages.forEach((page, position) => {
    let index = pageNumber(page, fallbackIndex, position)
    while (used.has(index)) index += 1
    used.add(index)

    const render = page.status === 'approved' ? approvedPageRender(view, page) : undefined
    const image = render?.images[0]
    if (image) {
      result.push({
        id: `${project.id}:${index}`, projectId: project.id, index,
        createdAt: render.createdAt, image,
      })
      return
    }
    const composed = (project.composed ?? []).find((entry) =>
      entry.pageId === page.id && entry.status === 'approved' && isComposedFresh(view, entry))
    const ready = pageReadiness(view, page).ready
    if (!composed && !ready) return
    result.push({
      id: `${project.id}:${index}`, projectId: project.id, index,
      createdAt: composed?.createdAt ?? page.createdAt,
      legacy: { page, images },
    })
  })
  return result
}

/** Every finished page, in page order, across archive / draft / active pages. */
export function plazaPages(project: ComicProject): PlazaPage[] {
  const byIndex = new Map<number, PlazaPage>()
  const keep = (page: PlazaPage) => {
    const existing = byIndex.get(page.index)
    if (!existing || existing.createdAt <= page.createdAt) byIndex.set(page.index, page)
  }
  for (const snapshot of project.archivedPages ?? []) {
    collectPages(project, snapshot.index, snapshot.pages, snapshot.images).forEach(keep)
  }
  if (project.draftPage) {
    const draft = project.draftPage
    collectPages(project, draft.index, draft.pages, draft.images).forEach(keep)
  }
  collectPages(project, currentPageIndex(project), project.pages, project.images).forEach(keep)
  return [...byIndex.values()].sort((a, b) => a.index - b.index)
}

/**
 * Derive the plaza from comic projects. Nothing is duplicated: approving a
 * render in card 06 updates the project, which appends it here automatically.
 * A future Supabase version can expose the same shape from a view over
 * comic_projects + comic_pages.
 */
export function buildPlaza(projects: ComicProject[]): PlazaComic[] {
  return projects
    .map((project) => {
      const pages = plazaPages(project)
      return {
        id: project.id,
        title: project.title,
        outline: project.outline,
        style: project.style,
        pages,
        updatedAt: pages.length ? pages[pages.length - 1].createdAt : project.createdAt,
      }
    })
    .filter((comic) => comic.pages.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}
