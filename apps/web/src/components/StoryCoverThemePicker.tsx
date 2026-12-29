import { COVER_THEME_GROUPS, COVER_THEMES } from '../lib/coverThemes'
import type { CoverTheme, CoverThemeCategory } from '../lib/coverThemes'
import { Icon } from './Icon'

interface Props {
  theme: CoverTheme
  category: CoverThemeCategory | 'all'
  onCategory: (category: CoverThemeCategory | 'all') => void
  onRoll: () => void
  disabled?: boolean
}

/** Randomly picks one real-world scene keyword from the built-in theme bank. */
export function StoryCoverThemePicker({ theme, category, onCategory, onRoll, disabled }: Props) {
  return (
    <div className="story-cover-concept">
      <div className="story-cover-concept-head">
        <span className="story-tile-label">
          <Icon name="spark" size={13} /> 随机封面主题 · {COVER_THEMES.length} 个
        </span>
        <button
          type="button"
          className="story-text-btn"
          disabled={disabled}
          onClick={onRoll}
        >
          <Icon name="refresh" size={12} /> 换一个主题
        </button>
      </div>
      <div className="story-cover-theme-groups" role="group" aria-label="主题范围">
        {COVER_THEME_GROUPS.map((group) => (
          <button
            key={group.id}
            type="button"
            className={`story-theme-pill${category === group.id ? ' is-active' : ''}`}
            aria-pressed={category === group.id}
            disabled={disabled}
            onClick={() => onCategory(group.id)}
          >
            {group.label}
          </button>
        ))}
      </div>
      <p className="story-cover-idea is-theme">
        中心词：{theme.label}
        <span className="story-cover-theme-origin">
          {COVER_THEME_GROUPS.find((item) => item.id === theme.category)?.label}
        </span>
      </p>
    </div>
  )
}
