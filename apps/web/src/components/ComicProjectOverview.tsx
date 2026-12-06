import { isComposedFresh } from '../lib/comicDeliver'
import type { ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { PagePreview, PendingPageThumb } from './PagePreview'

interface Props {
  project: ComicProject
  onOpenEditor: () => void
  onStartNewPage: () => void
}

/** Second card: project details, page thumbnails and page creation. */
export function ComicProjectOverview({ project, onOpenEditor, onStartNewPage }: Props) {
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
  const currentIndex = displayedArchived.length + 1
  const hasActiveContent = project.segments.length > 0 || pages > 0
    || project.prompts.length > 0 || project.images.length > 0 || project.composed.length > 0
  const hasStarted = displayedArchived.length > 0 || hasActiveContent
  const pageComplete = project.composed.some((entry) =>
    entry.status === 'approved' && isComposedFresh(project, entry))
  const editorOpen = cardFocus.visibleIds.includes('story')
  // While a page is being created the create button stays hidden; it only
  // appears before the first page starts or after the current page completes.
  const showCreateButton = pageComplete || (!hasActiveContent && !editorOpen)
  // A page counts as started once it has any story/page/image data, so a reload
  // (which resets the editor flag) still shows its thumbnail.
  const showPreview = editorOpen || archived.length > 0 || hasActiveContent
  // Opening the editor reveals the later cards and glides into the story card.
  const startEditing = () => {
    onOpenEditor()
    if (cardFocus.focusedId === 'overview') cardFocus.advanceTo('story')
  }
  // A new page clears the active stages; finished pages stay in the archive.
  const startNewPage = () => {
    onStartNewPage()
    if (cardFocus.focusedId === 'overview') cardFocus.advanceTo('story')
    else cardFocus.focus('story')
  }
  return (
    <div className="project-overview">
      <div className="overview-row">
        <span className="overview-key">漫画名字</span>
        <strong className="overview-value strong">{project.title}</strong>
      </div>
      <div className="overview-row">
        <span className="overview-key">漫画故事</span>
        <p className="overview-value">{project.outline}</p>
      </div>
      {showPreview && (
      <div className="overview-page-preview">
        {displayedArchived.map((snapshot) => {
          const page = snapshot.pages[snapshot.pages.length - 1]
          if (!page) return null
          // Compose from the archived page's own images, not the active page's.
          const snapshotProject: ComicProject = {
            ...project,
            segments: snapshot.segments,
            pages: snapshot.pages,
            prompts: snapshot.prompts,
            images: snapshot.images,
            composed: snapshot.composed,
          }
          return (
            <PagePreview
              key={`page-${snapshot.index}`}
              project={snapshotProject}
              page={page}
              composed={snapshot.composed.find((item) => item.pageId === page.id)}
              pageBadge={snapshot.index}
            />
          )
        })}
        {lastPage && (
          <PagePreview
            project={project}
            page={lastPage}
            composed={composed}
            pageBadge={currentIndex}
            pendingText={`正在创建第 ${currentIndex} 页`}
            onEdit={startEditing}
          />
        )}
        {!lastPage && showPreview && (
          <PendingPageThumb
            index={currentIndex}
            text={`正在创建第 ${currentIndex} 页`}
            onContinue={startEditing}
          />
        )}
      </div>
      )}
      {showCreateButton && (
        <div className="overview-action">
          <button type="button" className="btn" onClick={startNewPage}>
            {hasStarted ? '创建下一页' : '创建第一页'}
          </button>
        </div>
      )}
    </div>
  )
}
