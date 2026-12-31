import type { CoverThemeCategory } from '../lib/coverThemes'
import type { CoverTheme } from '../lib/coverThemes'
import type { CoverConceptMode } from '../lib/storyCoverSummary'
import { StoryCoverSummaryPicker } from './StoryCoverSummaryPicker'
import { StoryCoverThemePicker } from './StoryCoverThemePicker'

interface Props {
  mode: CoverConceptMode
  onMode: (mode: CoverConceptMode) => void
  hasSummary: boolean
  theme: CoverTheme
  category: CoverThemeCategory | 'all'
  onCategory: (category: CoverThemeCategory | 'all') => void
  onRoll: () => void
  title: string
  summary: string
  keywords: string[]
  scene: string
  sceneLoading: boolean
  sceneError: string
  onBuildScene: () => void
  disabled: boolean
}

/** Choose between a random real-world scene and the article's central idea. */
export function StoryCoverConceptPanel({
  mode, onMode, hasSummary, theme, category, onCategory, onRoll,
  title, summary, keywords, scene, sceneLoading, sceneError, onBuildScene, disabled,
}: Props) {
  return (
    <>
      <div className="story-cover-source" role="group" aria-label="封面构思来源">
        <button
          type="button"
          className={`story-source-pill${mode === 'theme' ? ' is-active' : ''}`}
          aria-pressed={mode === 'theme'}
          disabled={disabled}
          onClick={() => onMode('theme')}
        >
          随机真实场景
        </button>
        <button
          type="button"
          className={`story-source-pill${mode === 'summary' ? ' is-active' : ''}`}
          aria-pressed={mode === 'summary'}
          disabled={disabled || !hasSummary}
          onClick={() => onMode('summary')}
        >
          文章中心思想
        </button>
      </div>
      {mode === 'theme' ? (
        <StoryCoverThemePicker
          theme={theme} category={category} onCategory={onCategory} onRoll={onRoll} disabled={disabled}
        />
      ) : (
        <StoryCoverSummaryPicker
          title={title} summary={summary} keywords={keywords} scene={scene}
          loading={sceneLoading} error={sceneError} disabled={disabled} onBuildScene={onBuildScene}
        />
      )}
    </>
  )
}
