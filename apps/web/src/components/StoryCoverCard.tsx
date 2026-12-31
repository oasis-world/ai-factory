import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LLMProvider } from '@llm'
import { pickRandomCoverTheme, type CoverThemeCategory } from '../lib/coverThemes'
import { buildStoryCoverPrompt, STORY_COVER_STYLES } from '../lib/storyCoverPrompt'
import {
  buildSummaryCoverScene, loadCoverConcept, saveCoverConcept, type CoverConceptCache,
  type CoverConceptMode,
} from '../lib/storyCoverSummary'
import type { StoryCoverState } from '../lib/useStoryCover'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import { StoryCoverConceptPanel } from './StoryCoverConceptPanel'
import { StoryCoverResult } from './StoryCoverResult'

interface Props {
  t2i: ComfyWorkflows
  cover: StoryCoverState
  title: string
  summary: string
  keywords: string[]
  llm: { getProvider: () => LLMProvider; model: string }
  onRefresh: () => void
}

/** 图文版 step 02: random real-world theme or central idea → mobile + desktop covers. */
export function StoryCoverCard({
  t2i, cover, title, summary, keywords, llm, onRefresh,
}: Props) {
  const [styleId, setStyleId] = useState(STORY_COVER_STYLES[0].id)
  const [category, setCategory] = useState<CoverThemeCategory | 'all'>('all')
  const [theme, setTheme] = useState(() => pickRandomCoverTheme('all'))
  const recent = useRef<string[]>([theme.id])
  const [custom, setCustom] = useState({ key: '', text: '' })
  const [editing, setEditing] = useState(false)
  const [concept, setConcept] = useState<CoverConceptCache>(() => loadCoverConcept(summary))
  const [sceneLoading, setSceneLoading] = useState(false); const [sceneError, setSceneError] = useState('')
  const variantRef = useRef(0)
  const requestedRef = useRef('')

  const roll = (nextCategory: CoverThemeCategory | 'all' = category) => {
    setCategory(nextCategory)
    const next = pickRandomCoverTheme(nextCategory, recent.current)
    recent.current = [next.id, ...recent.current].slice(0, 12)
    setTheme(next)
  }

  const buildScene = useCallback(async (variant: number) => {
    if (!summary.trim()) return
    setSceneLoading(true); setSceneError('')
    try {
      const scene = await buildSummaryCoverScene(
        { title, summary, keywords, variant }, llm.getProvider(), llm.model,
      )
      const next: CoverConceptCache = { mode: 'summary', summary, scene }
      setConcept(next)
      saveCoverConcept(next)
    } catch (cause) {
      setSceneError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSceneLoading(false)
    }
  }, [title, summary, keywords, llm])

  const validScene = concept.summary === summary ? concept.scene : ''
  useEffect(() => {
    if (concept.mode !== 'summary' || validScene || !summary.trim()) return
    const key = `${summary}|${variantRef.current}`
    if (requestedRef.current === key) return
    requestedRef.current = key
    void buildScene(variantRef.current)
  }, [concept.mode, validScene, summary, buildScene])

  const setMode = (mode: CoverConceptMode) => {
    const next = { ...concept, mode }
    setConcept(next)
    saveCoverConcept(next)
  }

  const activeScene = concept.mode === 'summary' ? (validScene || theme.scene) : theme.scene
  const promptKey = `${concept.mode}|${activeScene}|${styleId}`
  const override = custom.key === promptKey ? custom.text : ''
  const prompt = useMemo(
    () => buildStoryCoverPrompt(activeScene, styleId, override),
    [activeScene, styleId, override],
  )
  const online = !!t2i.status
  const effectivePath = t2i.selectedPath || t2i.workflows[0]?.path || ''
  const canGenerate = Boolean(online && effectivePath && !cover.busy
    && (concept.mode === 'theme' || (!!validScene && !sceneLoading)))

  const handleGenerate = () => {
    if (!canGenerate) return
    if (!t2i.selectedPath && effectivePath) void t2i.selectWorkflow(effectivePath)
    void cover.generate({
      prompt, styleId,
      idea: concept.mode === 'summary'
        ? `中心思想：${summary.trim().slice(0, 36)}${summary.trim().length > 36 ? '…' : ''}`
        : `随机主题：${theme.label}`,
      workflowPath: effectivePath,
    })
  }

  return (
    <StoryCard
      cardId="cover"
      step="02"
      title="封面配图"
      hint="可选随机真实场景，或按文章中心思想构思画面；自动画手机 720×1280 与电脑 1920×1080 两张，显示时按屏幕自动切换。"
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

      <StoryCoverConceptPanel
        mode={concept.mode} onMode={setMode} hasSummary={!!summary.trim()}
        theme={theme} category={category} onCategory={roll} onRoll={() => roll()}
        title={title} summary={summary} keywords={keywords}
        scene={validScene}
        sceneLoading={sceneLoading} sceneError={sceneError}
        onBuildScene={() => { variantRef.current += 1; void buildScene(variantRef.current) }}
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
            placeholder="留空则自动使用主题或中心思想画面与所选风格…"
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
        <StoryCoverResult cover={cover.cover} candidates={cover.candidates} onSelect={cover.select} />
      )}
    </StoryCard>
  )
}
