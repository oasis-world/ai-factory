import { useCallback, useEffect, useMemo, useState } from 'react'
import { coverImageFor, coverUrl, useDesktopScreen } from '../lib/storyCoverVariant'
import {
  buildStoryCoverPrompt, FALLBACK_SCENE, generateCoverConcept,
  STORY_COVER_STYLES, type CoverConcept,
} from '../lib/storyCoverPrompt'
import type { StoryCoverState } from '../lib/useStoryCover'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import type { StoryAnalysis } from '../lib/storyTypes'
import type { ProviderState } from '../lib/useComicProvider'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'

interface Props {
  analysis: StoryAnalysis | null
  provider: ProviderState
  modelLabel: string
  t2i: ComfyWorkflows
  cover: StoryCoverState
  onRefresh: () => void
}

/** 图文版 step 02: AI drafts a concrete visual metaphor, then t2i draws the cover. */
export function StoryCoverCard({ analysis, provider, modelLabel, t2i, cover, onRefresh }: Props) {
  const [styleId, setStyleId] = useState(STORY_COVER_STYLES[0].id)
  const [concept, setConcept] = useState<CoverConcept | null>(null)
  const [conceptBusy, setConceptBusy] = useState(false)
  const [conceptError, setConceptError] = useState('')
  const [custom, setCustom] = useState({ key: '', text: '' })
  const [editing, setEditing] = useState(false)
  const preview = coverImageFor(cover.cover, useDesktopScreen())

  const draftConcept = useCallback(async () => {
    if (!analysis) return
    await Promise.resolve()
    setConceptBusy(true)
    setConceptError('')
    try {
      const next = await generateCoverConcept(analysis, provider.provider(), provider.model)
      setConcept(next)
      setCustom({ key: '', text: '' })
    } catch {
      setConcept({ scene: FALLBACK_SCENE, idea: '以安静书桌与暖光呼应文章的家庭与处世氛围。' })
      setConceptError(`画面构思改用通用方案（${modelLabel} 暂不可用），也可自行编辑英文提示词。`)
    } finally {
      setConceptBusy(false)
    }
  }, [analysis, modelLabel, provider])

  useEffect(() => {
    if (!analysis) return
    const timer = window.setTimeout(() => { void draftConcept() }, 0)
    return () => window.clearTimeout(timer)
    // Only re-draft when the refined article changes, not on provider rerenders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis?.title, analysis?.summary])

  const promptKey = `${analysis?.title ?? ''}|${styleId}|${concept?.scene ?? ''}`
  const override = custom.key === promptKey ? custom.text : ''
  const scene = concept?.scene ?? FALLBACK_SCENE
  const prompt = useMemo(
    () => analysis ? buildStoryCoverPrompt(scene, styleId, override) : '',
    [analysis, scene, styleId, override],
  )
  const online = !!t2i.status
  const effectivePath = t2i.selectedPath || t2i.workflows[0]?.path || ''
  const canGenerate = Boolean(online && effectivePath && analysis && !cover.busy && !conceptBusy)

  const handleGenerate = () => {
    if (!canGenerate) return
    if (!t2i.selectedPath && effectivePath) void t2i.selectWorkflow(effectivePath)
    void cover.generate({ prompt, styleId, idea: concept?.idea ?? '', workflowPath: effectivePath })
  }

  return (
    <StoryCard
      cardId="cover"
      step="02"
      title="封面配图"
      hint="先用 AI 把抽象文章转成具体的画面构思，再自动画两张：手机 720×1280 与电脑 1920×1080，显示时按屏幕尺寸自动切换。"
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

      <div className="story-cover-concept">
        <div className="story-cover-concept-head">
          <span className="story-tile-label"><Icon name="spark" size={13} /> AI 画面构思</span>
          <button type="button" className="story-text-btn" disabled={conceptBusy || !analysis} onClick={() => void draftConcept()}>
            {conceptBusy ? '构思中…' : '换一个构思'}
          </button>
        </div>
        {conceptBusy ? <p className="story-cover-idea">正在把文章转成具体的视觉场景…</p>
          : concept?.idea && <p className="story-cover-idea">{concept.idea}</p>}
        {conceptError && <p className="story-notice">{conceptError}</p>}
      </div>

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
            placeholder="留空则自动使用 AI 构思的场景与风格…"
          />
        ) : (
          <p>{prompt || '完成 01 网页提炼后自动生成画面提示词。'}</p>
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
            {preview && <img src={coverUrl(preview)} alt={`封面 · ${analysis?.title ?? '故事'}`} />}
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
