import { StoryMoreMenu } from './StoryMoreMenu'

interface Props {
  title: string
  siteName: string
  url: string
  followed: boolean
  liked: boolean
  saved: boolean
  autoNext: boolean
  onToggleFollow: () => void
  onToggleLike: () => void
  onComment: () => void
  onToggleSave: () => void
  onShare: () => void
  onToggleAutoNext: () => void
}

/** WeChat Channels-inspired bottom bar: identity on the left, actions on the right. */
export function StoryFeedMobileBar({
  title, siteName, url, followed, liked, saved, autoNext,
  onToggleFollow, onToggleLike, onComment, onToggleSave, onShare, onToggleAutoNext,
}: Props) {
  return (
    <div className="sf-mobile-bar">
      <div className="sf-mobile-info">
        <span className="sf-mobile-avatar" title="我的书架">我</span>
        <div className="sf-mobile-copy">
          <strong>{title}</strong>
          <div className="sf-mobile-meta">
            <button
              type="button"
              className={`sf-follow-btn${followed ? ' is-followed' : ''}`}
              aria-pressed={followed}
              onClick={onToggleFollow}
            >
              {followed ? '已关注' : '+ 关注'}
            </button>
            {siteName && <span>{siteName}</span>}
          </div>
        </div>
      </div>
      <div className="sf-mobile-actions">
        <button
          type="button"
          className={`sf-mobile-btn${liked ? ' is-liked' : ''}`}
          aria-label={liked ? '取消点赞' : '点赞'}
          onClick={onToggleLike}
        >
          <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true">
            <path d="M12 20.4 4.6 13.3a4.7 4.7 0 0 1 6.6-6.7l.8.8.8-.8a4.7 4.7 0 0 1 6.6 6.7L12 20.4Z"
              fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          </svg>
          <small>{liked ? '已赞' : '点赞'}</small>
        </button>
        <button
          type="button"
          className="sf-mobile-btn"
          aria-label="评论（即将开放）"
          onClick={onComment}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 20l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z" />
          </svg>
          <small>评论</small>
        </button>
        <button
          type="button"
          className={`sf-mobile-btn${saved ? ' is-saved' : ''}`}
          aria-label={saved ? '取消收藏' : '收藏'}
          onClick={onToggleSave}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="m12 3 2.7 5.7 6.3.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.3-.9L12 3Z"
              fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          </svg>
          <small>{saved ? '已藏' : '收藏'}</small>
        </button>
        <div className="sf-mobile-more">
          <StoryMoreMenu
            url={url}
            autoNext={autoNext}
            onToggleAutoNext={onToggleAutoNext}
            onShare={onShare}
          />
        </div>
      </div>
    </div>
  )
}
