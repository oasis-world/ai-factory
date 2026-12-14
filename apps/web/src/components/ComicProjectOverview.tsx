import type { ReactNode } from 'react'
import { isComposedFresh } from '../lib/comicDeliver'
import { currentPageIndex, approvedPageRender, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { PagePreview, PendingPageThumb } from './PagePreview'
import { ProjectOutlineEditor } from './ProjectOutlineEditor'
import { ProjectTitleEditor } from './ProjectTitleEditor'

interface Props {
  project: ComicProject
  onOpenEditor: () => void
  onStartNewPage: () => void
  /** Restore an archived, finished page as the active one for re-editing. */
  onReopenPage: (index: number) => void
  /** Resume the unfinished page set aside while a finished one is re-edited. */
  onResumeDraft: () => void
  /** Edit the project-wide story; it never changes any page's own story. */
  onUpdateProject: (patch: Partial<ComicProject>) => void
}

/** Second card: project details, page thumbnails and page creation. */
export function ComicProjectOverview({
  project, onOpenEditor, onStartNewPage, onReopenPage, onResumeDraft, onUpdateProject,
}: Props) {
  const cardFocus = useCardFocus()
  const pages = project.pages.length
  const lastPage = project.pages[pages - 1]
  const composed = lastPage
    ? project.composed.find((item) => item.pageId === lastPage.id)
    : undefined
  const archived = project.archivedPages ?? []
  // Only archived snapshots that actually contain a paginated page count as
  // finished pages; a leftover incomplete snapshot must not inflate the number.
  const displayedArchived = archived.filter((snapshot) => snapshot.pages.length > 0)
  // An unfinished page kept aside while a finished page is being re-edited.
  const draft = project.draftPage
  const currentIndex = currentPageIndex(project)
  const isContribution = Boolean(project.contributionFor)
  const hasActiveContent = project.segments.length > 0 || pages > 0
    || project.prompts.length > 0 || project.images.length > 0 || project.composed.length > 0
  // pageSeq is persisted as soon as a page is created and survives a reload,
  // unlike pageIndex (also set for projects that never started a page).
  const pageStarted = (project.pageSeq ?? 0) > 0
  const hasStarted = displayedArchived.length > 0 || hasActiveContent || !!draft || pageStarted
  const pageComplete = (lastPage ? !!approvedPageRender(project, lastPage) : false)
    || project.composed.some((entry) =>
      entry.status === 'approved' && isComposedFresh(project, entry))
  // A page has only two states: still being created, or finished.
  const activeCreating = hasActiveContent && !pageComplete
  // A page is in progress when the active one is unfinished or an unfinished
  // page was set aside (draft) while a finished page is being re-edited.
  const pageInProgress = activeCreating || !!draft
  const editorOpen = cardFocus.visibleIds.includes('story')
  // The create button only appears once the current page is finished AND no
  // other page is still in progress; starting a new page while one is being
  // made would silently archive half-done work.
  // `hasStarted` also covers persisted pageSeq, so reloading an empty page that
  // was just created does not offer "创建第一页" a second time.
  const showCreateButton = (pageComplete && !pageInProgress) || (!hasStarted && !editorOpen)
  // A started page keeps its placeholder even before it has any story or image
  // data, so the thumbnail survives a reload that resets the editor flag.
  const showPreview = editorOpen || archived.length > 0 || hasActiveContent || !!draft || pageStarted
  // Opening the editor reveals the later cards and glides into the story card.
  const startEditing = () => {
    onOpenEditor()
    if (cardFocus.focusedId === 'overview') cardFocus.advanceTo('story')
  }
  // A finished page is reopened with its stages intact, so all cards 03-07
  // become available again instead of just the story card.
  const reopenEditing = (index: number) => {
    onReopenPage(index)
    startEditing()
  }
  const resumeEditing = () => {
    onResumeDraft()
    startEditing()
  }
  // A new page clears the active stages; finished pages stay in the archive.
  const startNewPage = () => {
    onStartNewPage()
    if (cardFocus.focusedId === 'overview') cardFocus.advanceTo('story')
    else cardFocus.focus('story')
  }
  // The advance button always creates the next page (startNextPage archives
  // a finished re-edited page back and mints the next number directly);
  // there is no separate "back to page N" state for it to announce.
  const createLabel = isContribution
    ? (hasStarted ? '投稿下一页' : '投稿')
    : (hasStarted ? '创建下一页' : '创建第一页')

  // Every thumbnail is one tile in page order. Reopening a finished page makes
  // it the active one, but it must not jump behind the other pages.
  type Thumb = { index: number; node: ReactNode }
  const thumbs: Thumb[] = []
  for (const snapshot of displayedArchived) {
    const page = snapshot.pages[snapshot.pages.length - 1]
    if (!page) continue
    // Compose from the archived page's own images, not the active page's.
    const snapshotProject: ComicProject = {
      ...project,
      segments: snapshot.segments,
      pages: snapshot.pages,
      prompts: snapshot.prompts,
      images: snapshot.images,
      composed: snapshot.composed,
    }
    // A snapshot with pagination but no finished image is leftover
    // in-progress work, not a finished page: skip its thumbnail instead of
    // showing a stray "尚未生成预览" placeholder next to the creating page.
    const composedEntry = snapshot.composed.find((item) => item.pageId === page.id)
    const finished = Boolean(approvedPageRender(snapshotProject, page))
      || Boolean(composedEntry && composedEntry.status === 'approved'
        && isComposedFresh(snapshotProject, composedEntry))
    if (!finished) continue
    thumbs.push({
      index: snapshot.index,
      node: (
        <PagePreview
          key={`page-${snapshot.index}`}
          project={snapshotProject}
          page={page}
          composed={composedEntry}
          pageBadge={snapshot.index}
          onEdit={() => reopenEditing(snapshot.index)}
          completed
        />
      ),
    })
  }
  if (lastPage) {
    thumbs.push({
      index: currentIndex,
      node: (
        <PagePreview
          key={`page-${currentIndex}`}
          project={project}
          page={lastPage}
          composed={composed}
          pageBadge={currentIndex}
          pendingText={`正在创建第 ${currentIndex} 页`}
          onEdit={startEditing}
          completed={pageComplete}
        />
      ),
    })
  }
  // The set-aside page keeps its placeholder whenever it exists. Gating it
  // on !activeCreating hid it exactly when the active page was mid-re-edit
  // (e.g. its story was just regenerated and pages were cleared), which —
  // together with the active placeholder below being gated on !draft —
  // made BOTH pages vanish from the overview after a reload even though
  // their data was intact. Each page gets its own numbered tile; clicking
  // the draft tile swaps it back in without losing the active page.
  if (draft && draft.index !== currentIndex) {
    thumbs.push({
      index: draft.index,
      node: (
        <PendingPageThumb
          key={`page-${draft.index}`}
          index={draft.index}
          text={`正在创建第 ${draft.index} 页`}
          onContinue={resumeEditing}
        />
      ),
    })
  }
  if (!lastPage && showPreview) {
    thumbs.push({
      index: currentIndex,
      node: (
        <PendingPageThumb
          key={`page-${currentIndex}`}
          index={currentIndex}
          text={`正在创建第 ${currentIndex} 页`}
          onContinue={startEditing}
        />
      ),
    })
  }
  thumbs.sort((a, b) => a.index - b.index)

  return (
    <div className="project-overview">
      {isContribution && <p className="contribution-project-badge">投稿临时项目</p>}
      <div className="overview-row">
        <span className="overview-key">漫画名字</span>
        <ProjectTitleEditor
          title={project.title}
          onSave={(title) => onUpdateProject({ title })}
        />
      </div>
      <div className="overview-row overview-row-outline">
        <span className="overview-key">漫画故事</span>
        <ProjectOutlineEditor
          outline={project.outline}
          onSave={(outline) => onUpdateProject({ outline })}
        />
      </div>
      {showPreview && (
      <div className="overview-page-preview">
        {thumbs.map((thumb) => thumb.node)}
      </div>
      )}
      {showCreateButton && (
        <div className="overview-action">
          <button type="button" className="btn" onClick={startNewPage}>
            {createLabel}
          </button>
        </div>
      )}
    </div>
  )
}
