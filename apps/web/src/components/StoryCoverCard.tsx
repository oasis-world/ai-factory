import { useMemo, useRef, useState } from 'react'
import { pickRandomCoverTheme, type CoverThemeCategory } from '../lib/coverThemes'
import { buildStoryCoverPrompt, STORY_COVER_STYLES } from '../lib/storyCoverPrompt'
import { coverImageFor, coverUrl, useDesktopScreen } from '../lib/storyCoverVariant'
import type { StoryCoverState } from '../lib/useStoryCover'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import { StoryCoverThemePicker } from './StoryCoverThemePicker'

interface Props {
  t2i: ComfyWorkflows
  cover: StoryCoverState
  onRefresh: () => void
}

/** 图文版 step 02: random real-world theme → mobile + desktop covers with one seed. */
export function StoryCoverCard({ t2i, cover, onRefresh }: Props) {
  const [styleId, setStyleId] = useState(STORY_COVER_STYLES[0].id)
  const [category, setCategory] = useState<CoverThemeCategory | 'all'>('all')
  const [theme, setTheme] = useState(() => pickRandomCoverTheme('all'))
  const recent = useRef<string[]>([theme.id])
  const [custom, setCustom] = useState({ key: '', text: '' })
  const [editing, setEditing] = useState(false)
  const preview = coverImageFor(cover.cover, useDesktopScreen())

  const roll = (nextCategory: CoverThemeCategory | 'all' = category) => {
    setCategory(nextCategory)
    const next = pickRandomCoverTheme(nextCategory, recent.current)
    recent.current = [next.id, ...recent.current].slice(0, 12)
    setTheme(next)
  }

  const promptKey = `${theme.id}|${styleId}`
  const override = custom.key === promptKey ? custom.text : ''
  const prompt = useMemo(
    () => buildStoryCoverPrompt(theme.scene, styleId, override),
    [theme.scene, styleId, override],
  )
  const online = !!t2i.status
  const effectivePath = t2i.selectedPath || t2i.workflows[0]?.path || ''
  const canGenerate = Boolean(online && effectivePath && !cover.busy)

  const handleGenerate = () => {
    if (!canGenerate) return
    if (!t2i.selectedPath && effectivePath) void t2i.selectWorkflow(effectivePath)
    void cover.generate({
      prompt, styleId, idea: `随机主题：${theme.label}`,
      workflowPath: effectivePath,
    })
  }

  return (
    <StoryCard
      cardId="cover"
      step="02"
      title="封面配图"
      hint="从自然风景、天气天象、城市社会、花草动物等真实场景里随机抽一个主题画封面；自动画手机 720×1280 与电脑 1920×1080 两张，显示时按屏幕自动切换。"
      className="story-cover-card"
    >
      <div className="story-cover-styles" role="group" aria-label="封面风格">
        {STORY_COVER_STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            className={`story-style-chip${styleId === style.id ? ' is-active' : ''}`}
            aria-pressed={styleId === style.id}
            onClick={() => setStyleId(style.id)}
          >
            <strong>{style.label}</strong>
            <small>{style.mood}</small>
          </button>
        ))}
      </div>

      <StoryCoverThemePicker
        theme={theme}
        category={category}
        onCategory={roll}
        onRoll={() => roll()}
        disabled={cover.busy}
      />

      <div className="story-toolbar">
        <label className="story-field story-field-grow">
          <span>文生图工作流</span>
          <select
            className="story-select"
            aria-label="文生图工作流"
            value={effectivePath}
            disabled={!online || t2i.loading || cover.busy}
            onChange={(event) => void t2i.selectWorkflow(event.target.value)}
          >
            <option value="">{online ? '请选择文生图工作流' : 'ComfyUI 未连接'}</option>
            {t2i.workflows.map((item) => (
              <option key={item.path} value={item.path}>{item.name}</option>
            ))}
          </select>
        </label>
        <button type="button" className="story-btn ghost" disabled={t2i.loading} onClick={onRefresh}>
          <Icon name="refresh" size={13} /> 刷新
        </button>
      </div>
      {!online && !t2i.loading && <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>}

      <div className="story-cover-prompt">
        <button type="button" className="story-text-btn" aria-expanded={editing} onClick={() => setEditing((value) => !value)}>
          <Icon name="edit" size={13} /> {editing ? '收起提示词' : '查看 / 微调英文提示词'}
        </button>
        {editing ? (
          <StoryClearableTextarea
            ariaLabel="封面提示词"
            rows={4}
            value={override}
            onChange={(value) => setCustom({ key: promptKey, text: value })}
            disabled={cover.busy}
            placeholder="留空则自动使用随机主题与所选风格…"
          />
        ) : (
          <p>{prompt}</p>
        )}
      </div>

      <div className="story-action-row">
        <button type="button" className="story-btn primary" disabled={!canGenerate} onClick={handleGenerate}>
          {cover.busy ? <StorySpinner size={14} light /> : <Icon name="spark" size={15} />}
          {cover.busy ? '正在绘制双尺寸封面…' : cover.cover ? '换一张封面' : '生成封面'}
        </button>
      </div>
      {cover.error && <p className="story-error" role="alert">{cover.error}</p>}
      {cover.busy && cover.progress && (
        <StoryProgressBar
          label={cover.phase === 'desktop' ? '正在绘制电脑版封面（1920×1080）…' : '正在绘制手机版封面（720×1280）…'}
          progress={cover.progress}
          onStop={cover.stop}
        />
      )}

      {cover.cover && (
        <div className="story-cover-result">
          <figure className="story-cover-frame">
            {preview && <img src={coverUrl(preview)} alt={`封面 · ${cover.cover.idea}`} />}
          </figure>
          <div className="story-cover-meta">
            <span className="story-cover-badge"><Icon name="check" size={12} /> 已选封面</span>
            <span>手机 720×1280 · 电脑 1920×1080 · {cover.cover.styleLabel} · 按屏幕自动切换</span>
          </div>
          {cover.candidates.length > 1 && (
            <div className="story-cover-candidates" role="group" aria-label="切换候选封面">
              {cover.candidates.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={`story-cover-thumb${cover.cover?.id === item.id ? ' is-active' : ''}`}
                  aria-label={`使用第 ${cover.candidates.length - index} 张封面`}
                  onClick={() => cover.select(item)}
                >
                  <img src={coverUrl(item.image)} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </StoryCard>
  )
}
