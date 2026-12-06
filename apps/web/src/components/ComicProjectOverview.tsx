import type { ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { PagePreview } from './PagePreview'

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
  // Derive the page number from archived pages, not a stored counter that can
  // linger from an earlier session.
  const currentIndex = archived.length + 1
  const hasStarted = archived.length > 0
    || project.segments.length > 0 || pages > 0 || project.images.length > 0
  const editorOpen = cardFocus.visibleIds.includes('story')
  // A page counts as started once it has any story/page/image data, so a reload
  // (which resets the editor flag) still shows its thumbnail.
  const showPreview = editorOpen || archived.length > 0
    || project.segments.length > 0 || pages > 0 || project.images.length > 0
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
        {archived.map((snapshot) => {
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
          <div className="page-thumb-wrap">
            <div className="deliver-page-zoom page-thumb-pending">
              <span>＋ 正在创建第 {currentIndex} 页</span>
              <span className="page-thumb-badge">{currentIndex}</span>
            </div>
            <button type="button" className="page-thumb-edit" onClick={startEditing}>重新编辑</button>
          </div>
        )}
      </div>
      )}
      <div className="overview-action">
        <button type="button" className="btn" onClick={startNewPage}>
          {hasStarted ? '创建下一页' : '创建第一页'}
        </button>
      </div>
    </div>
  )
}
