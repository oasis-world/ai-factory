import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import '../styles/publish-celebration.css'

interface Props {
  contribution?: boolean
  onStartNewPage: () => void
  onClose: () => void
}

/** Shown after a successful publish: continue with a new page, or stay here. */
export function PublishCelebration({ contribution = false, onStartNewPage, onClose }: Props) {
  return createPortal(
    <div
      className="publish-celebration-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="发布成功"
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="publish-celebration-card">
        <span className="publish-celebration-icon"><Icon name="spark" size={26} /></span>
        <h3>发布成功，恭喜！</h3>
        <p>{contribution
          ? '这一页已投稿到社区。要不要继续创建新的一页？'
          : '这一页已经出现在漫画广场。要不要继续创建新的一页？'}</p>
        <div className="publish-celebration-actions">
          <button type="button" className="btn small publish-continue" onClick={onStartNewPage}>
            创建新一页
          </button>
          <button type="button" className="btn small ghost" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
