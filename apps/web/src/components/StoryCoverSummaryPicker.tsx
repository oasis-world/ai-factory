import { Icon } from './Icon'
import { StorySpinner } from './StoryLoader'

interface Props {
  title: string
  summary: string
  keywords: string[]
  scene: string
  loading: boolean
  error: string
  disabled: boolean
  onBuildScene: () => void
}

/** Show the extracted central idea and its English visual interpretation. */
export function StoryCoverSummaryPicker({
  title, summary, keywords, scene, loading, error, disabled, onBuildScene,
}: Props) {
  return (
    <div className="story-cover-concept">
      <div className="story-cover-concept-head">
        <span className="story-tile-label">
          <Icon name="spark" size={13} /> 按文章中心思想构思封面
        </span>
        <button
          type="button"
          className="story-text-btn"
          disabled={disabled || loading || !summary.trim() || !title.trim()}
          onClick={onBuildScene}
        >
          <Icon name="refresh" size={12} /> {scene ? '换一个画面' : '构思画面'}
        </button>
      </div>
      <p className="story-cover-summary">
        中心思想：{summary.trim() || '网页提炼尚未生成中心思想，请先提炼文章。'}
      </p>
      {keywords.length > 0 && (
        <p className="story-cover-keywords">关键词：{keywords.slice(0, 6).join(' · ')}</p>
      )}
      {loading && (
        <p className="story-cover-idea"><StorySpinner size={12} /> 正在把中心思想转成英文画面…</p>
      )}
      {!loading && error && <p className="story-error" role="alert">{error}</p>}
      {!loading && !error && scene && (
        <p className="story-cover-idea is-theme">画面构思：{scene}</p>
      )}
      {!loading && !error && !scene && summary.trim() && (
        <p className="story-cover-idea">点「构思画面」，根据中心思想生成英文封面描述。</p>
      )}
    </div>
  )
}
