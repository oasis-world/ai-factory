import { Icon } from './Icon'
import { StoryMoreMenu } from './StoryMoreMenu'

interface Props {
  url: string
  liked: boolean
  saved: boolean
  autoNext: boolean
  onToggleAutoNext: () => void
  onToggleLike: () => void
  onComment: () => void
  onToggleSave: () => void
  onShare: () => void
  onPrev: () => void
  onNext: () => void
}

/** Desktop right-hand rail: prev/next arrows, avatar and social actions. */
export function StoryFeedRail({
  url, liked, saved, autoNext, onToggleAutoNext, onToggleLike, onComment,
  onToggleSave, onShare, onPrev, onNext,
}: Props) {
  return (
    <div className="sf-rail">
      <button type="button" className="sf-arrow-btn" aria-label="上一本" title="上一本" onClick={onPrev}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 15l6-6 6 6" />
        </svg>
      </button>
      <button type="button" className="sf-arrow-btn" aria-label="下一本" title="下一本" onClick={onNext}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <span className="sf-avatar" title="我的书架">我</span>
      <button
        type="button"
        className={`sf-rail-btn${liked ? ' is-liked' : ''}`}
        aria-label={liked ? '取消点赞' : '点赞'}
        onClick={onToggleLike}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <path d="M12 20.4 4.6 13.3a4.7 4.7 0 0 1 6.6-6.7l.8.8.8-.8a4.7 4.7 0 0 1 6.6 6.7L12 20.4Z"
            fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
        <small>{liked ? '已赞' : '点赞'}</small>
      </button>
      <button type="button" className="sf-rail-btn" aria-label="评论（即将开放）" onClick={onComment}>
        <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 20l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z" />
        </svg>
        <small>评论</small>
      </button>
      <button
        type="button"
        className={`sf-rail-btn${saved ? ' is-saved' : ''}`}
        aria-label={saved ? '取消收藏' : '收藏'}
        onClick={onToggleSave}
      >
        <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true">
          <path d="m12 3 2.7 5.7 6.3.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.3-.9L12 3Z"
            fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
        <small>{saved ? '已藏' : '收藏'}</small>
      </button>
      <button type="button" className="sf-rail-btn" aria-label="分享（即将开放）" onClick={onShare}>
        <Icon name="share" size={23} />
        <small>分享</small>
      </button>
      <StoryMoreMenu url={url} autoNext={autoNext} onToggleAutoNext={onToggleAutoNext} />
    </div>
  )
}
