import type { ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { PagePreview } from './PagePreview'

interface Props {
  project: ComicProject
  onCreatePage: () => void
}

/** Second card: project details, the current page thumbnail and page creation. */
export function ComicProjectOverview({ project, onCreatePage }: Props) {
  const cardFocus = useCardFocus()
  const pages = project.pages.length
  const lastPage = project.pages[pages - 1]
  const composed = lastPage
    ? project.composed.find((item) => item.pageId === lastPage.id)
    : undefined
  // Starting a page while enlarged glides into the story card so the flow
  // keeps moving instead of stalling on a centred overview card.
  const createPage = () => {
    onCreatePage()
    if (cardFocus.focusedId === 'overview') cardFocus.advanceTo('story')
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
      {lastPage && (
        <div className="overview-page-preview">
          <PagePreview
            project={project}
            page={lastPage}
            composed={composed}
            pageBadge={lastPage.index}
          />
        </div>
      )}
      <div className="overview-action">
        <button type="button" className="btn" onClick={createPage}>
          {pages === 0 ? '创建第一页' : '创建下一页'}
        </button>
      </div>
    </div>
  )
}
