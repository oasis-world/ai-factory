import { currentPageIndex } from './comicPageNumbers'
import type { PlazaPage } from './comicPlaza'
import {
  newId, type ComicPageSnapshot, type ComicProject, type ComicRenderImage,
} from './comicStore'

/**
 * Repair local projects damaged by the old regenerate path, which deleted
 * the approved formal render and left only the unapproved candidate. The
 * published cloud copy survives in the plaza, so when a page slot has no
 * approved render — candidates all discarded on reload, or never generated
 * on this device — its cloud image at the same page index is restored as
 * the approved formal render. Seeded placeholders (no page record) and
 * slots this project never published are left alone.
 */
function restoredImages(
  index: number, pages: ComicProject['pages'], images: ComicRenderImage[],
  cloudPages: PlazaPage[],
): ComicRenderImage[] {
  if (pages.length !== 1) return images
  const page = pages[0]
  if (page.status !== 'approved') return images
  const candidates = images.filter((image) => image.scope === 'page'
    && image.panelId === page.id && image.images[0])
  if (candidates.some((image) => image.status === 'approved')) return images
  const cloud = cloudPages.find((entry) => entry.index === index && entry.url)
  if (!cloud?.url) return images
  const restored: ComicRenderImage = {
    id: newId(), panelId: page.id, scope: 'page', promptId: 'cloud-restore',
    workflowName: cloud.workflowName ?? '', prompt: cloud.prompt ?? '',
    negativePrompt: cloud.negativePrompt ?? '',
    // The public cloud URL rides in dataUrl (imageUrl returns it as-is);
    // canvas export paths must fetch-decode it (see loadImage in
    // comicDeliver) — drawing it as a cross-origin <img> would taint.
    images: [{
      filename: `cloud-page-${index}.jpg`, subfolder: 'cloud', type: 'output',
      dataUrl: cloud.url,
    }],
    status: 'approved', version: 1, createdAt: cloud.createdAt || 1, durationMs: 0,
  }
  return [...images, restored]
}

function restoreSnapshot(
  snapshot: ComicPageSnapshot, cloudPages: PlazaPage[],
): ComicPageSnapshot {
  const images = restoredImages(snapshot.index, snapshot.pages, snapshot.images, cloudPages)
  return images === snapshot.images ? snapshot : { ...snapshot, images }
}

/** Restore cloud formal renders into damaged slots; identity when intact. */
export function restoreCloudFormalPages(
  project: ComicProject, cloudPages: PlazaPage[],
): ComicProject {
  const images = restoredImages(
    currentPageIndex(project), project.pages, project.images, cloudPages)
  const draftPage = project.draftPage
    ? restoreSnapshot(project.draftPage, cloudPages)
    : undefined
  const archivedPages = (project.archivedPages ?? [])
    .map((snapshot) => restoreSnapshot(snapshot, cloudPages))
  const untouched = images === project.images
    && draftPage === project.draftPage
    && archivedPages.every((snapshot, index) => snapshot === project.archivedPages?.[index])
  if (untouched) return project
  return {
    ...project,
    images,
    draftPage,
    archivedPages: project.archivedPages ? archivedPages : undefined,
  }
}
