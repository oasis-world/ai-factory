import type { ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'

interface Props {
  project: ComicProject
  onCreatePage: () => void
}

/** Second card: confirms the project and starts the first page when none exists. */
export function ComicProjectOverview({ project, onCreatePage }: Props) {
  const cardFocus = useCardFocus()
  const pages = project.pages.length
  // When this card is enlarged, jump straight to the story card after starting
  // a page. Future "create next page" buttons can reuse this handler.
  const createPage = () => {
    onCreatePage()
    if (cardFocus.focusedId === 'overview') cardFocus.focus('story')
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
      <div className="overview-row">
        <span className="overview-key">已创建页数</span>
        <strong className="overview-value strong">{pages} 页</strong>
      </div>
      {pages === 0 ? (
        <div className="overview-action">
          <button type="button" className="btn" onClick={createPage}>创建第一页</button>
        </div>
      ) : (
        <p className="deliver-note">已创建 {pages} 页，继续完善本页故事即可。</p>
      )}
    </div>
  )
}
