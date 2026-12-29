import { Icon } from './Icon'
import type { StoryMode } from '../lib/storyTypes'

interface Props {
  mode: StoryMode
  onChange: (mode: StoryMode) => void
  disabled?: boolean
}

const MODES: Array<{
  id: StoryMode
  label: string
  desc: string
  icon: 'clapper' | 'book'
  steps: string[]
}> = [
  {
    id: 'book',
    label: '图文版',
    desc: '封面 + 柔焦 + 文字上滚，像刷故事书',
    icon: 'book',
    steps: ['AI 提炼全文', '画面构思与封面', '我的音色配音', '上下滑动刷书'],
  },
  {
    id: 'video',
    label: '视频版',
    desc: '把网页做成会动的短片',
    icon: 'clapper',
    steps: ['AI 提炼', '图片风格化', '图生视频', '文字配音', '合成成片'],
  },
]

/** Segmented mode switch for card 01, with a live flow preview underneath. */
export function StoryModeTabs({ mode, onChange, disabled = false }: Props) {
  const active = MODES.find((item) => item.id === mode) ?? MODES[0]
  return (
    <div className="story-mode-switch">
      <div className="story-mode-tabs" role="tablist" aria-label="创作版本">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={`story-mode-tab${mode === item.id ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => onChange(item.id)}
          >
            <span className="story-mode-icon"><Icon name={item.icon} size={17} /></span>
            <span className="story-mode-copy">
              <strong>{item.label}</strong>
              <small>{item.desc}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="story-mode-flow" aria-label="当前流程">
        {active.steps.map((step, index) => (
          <span className="story-mode-flow-item" key={step}>
            {index > 0 && <i aria-hidden="true">→</i>}
            <span>{step}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
