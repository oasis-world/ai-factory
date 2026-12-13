import type { ArtisticStyle } from '@prompt-types'
import type { AnonymousIdentity } from './anonymousIdentity'
import { isComposedFresh, pageReadiness } from './comicDeliver'
import {
  approvedPageRender, currentPageIndex,
  type ComicPage, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
  type ComicSegment,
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
  /** Approved 本页故事 for this page, assembled into the novel in page order.
   *  Absent when the author skipped the story (manual prompts): the novel
   *  leaves that chapter blank for the community to补写. */
  story?: string
  /** Who wrote the official story: the author, or a community fill-in that
   *  reached the vote threshold and was adopted. */
  storySource?: 'author' | 'community'
  /** Generation provenance of this page's image, shown in the plaza reader.
   *  Local renders carry these from ComicRenderImage; cloud pages from
   *  comic_pages.prompt_text / negative_prompt / workflow_name. */
  prompt?: string
  negativePrompt?: string
  workflowName?: string
}

/** Approved story text of one page set; only approved正文 counts as小说全文. */
function approvedStoryOf(segments: ComicSegment[]): string | undefined {
  const text = segments
    .filter((segment) => segment.status === 'approved')
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join('\n\n')
  return text || undefined
}

/** A comic series in the plaza: one project and all of its finished pages. */
export interface PlazaComic {
  id: string
  title: string
  outline: string
  style?: ArtisticStyle
  pages: PlazaPage[]
  updatedAt: number
  /** Creator identity derived from the cloud owner uid (see anonymousIdentity).
   *  Absent for local-only comics, whose author the shelf resolves from the
   *  current visitor instead. */
  author?: AnonymousIdentity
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
  pages: ComicPage[], images: ComicRenderImage[], segments: ComicSegment[],
): PlazaPage[] {
  const view: ComicProject = { ...project, pages, images, segments }
  const story = approvedStoryOf(segments)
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
        createdAt: render.createdAt, image, story,
        storySource: story ? 'author' as const : undefined,
        prompt: render.prompt || undefined,
        negativePrompt: render.negativePrompt || undefined,
        workflowName: render.workflowName || undefined,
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
      legacy: { page, images }, story,
      storySource: story ? 'author' as const : undefined,
      prompt: images.find((entry) => entry.prompt)?.prompt,
      negativePrompt: images.find((entry) => entry.negativePrompt)?.negativePrompt,
      workflowName: images.find((entry) => entry.workflowName)?.workflowName,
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
    collectPages(project, snapshot.index, snapshot.pages, snapshot.images, snapshot.segments).forEach(keep)
  }
  if (project.draftPage) {
    const draft = project.draftPage
    collectPages(project, draft.index, draft.pages, draft.images, draft.segments).forEach(keep)
  }
  collectPages(project, currentPageIndex(project), project.pages, project.images, project.segments).forEach(keep)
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
