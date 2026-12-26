import { useState } from 'react'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryClearableInput } from './StoryField'
import { StoryAiThinking, StoryFetching, StorySpinner } from './StoryLoader'
import type { StorySourceState } from '../lib/useStorySource'
import type { StoryMode } from '../lib/storyTypes'
import { StoryModeTabs } from './StoryModeTabs'

interface Props {
  source: StorySourceState
  modelLabel: string
  mode: StoryMode
  onMode: (mode: StoryMode) => void
  autoFocusUrl?: boolean
  hideSourceControls?: boolean
}

/** Step 01: fetch the page, extract images + text, then AI-refine the copy. */
export function StorySourceCard({
  source, modelLabel, mode, onMode, autoFocusUrl = false, hideSourceControls = false,
}: Props) {
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const { page, analysis, loading, analyzing } = source

  const handleExtract = async () => {
    const value = url.trim()
    if (!value || loading) return
    const loaded = await source.extract(value)
    if (loaded) void source.analyze(loaded)
  }

  const copyNarration = async () => {
    if (!analysis?.narration) return
    try {
      await navigator.clipboard.writeText(analysis.narration)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard unavailable */ }
  }

  return (
    <StoryCard
      cardId="source"
      step="01"
      title="网页提炼"
      hint={source.analyzeMode === 'original'
        ? `粘贴文章链接，用 ${modelLabel} 提取 3～5 个核心观点并注明出处，生成完全原创的讲解稿。`
        : `粘贴文章链接，用 ${modelLabel} 保留全文并轻度顺句，生成适合朗读的旁白与封面。`}
      className="story-source-card"
    >
      <StoryModeTabs mode={mode} onChange={onMode} disabled={loading || analyzing} />
      <div className="story-analyze-modes" role="group" aria-label="AI 解析方式">
        {(['verbatim', 'original'] as const).map((id) => (
          <button type="button" key={id}
            className={`story-analyze-mode${source.analyzeMode === id ? ' is-active' : ''}`}
            aria-pressed={source.analyzeMode === id} disabled={loading || analyzing}
            onClick={() => source.setAnalyzeMode(id)}>
            <strong>{id === 'verbatim' ? '保留原文' : '原创讲解'}</strong>
            <small>{id === 'verbatim' ? '完整保留正文，仅轻度顺句' : '3～5 个核心观点 + 自己的评述，注明出处'}</small>
          </button>
        ))}
      </div>

      {!hideSourceControls && (
        <>
          <div className="story-url-row">
            <StoryClearableInput
              ariaLabel="网页链接"
              value={url}
              onChange={setUrl}
              disabled={loading}
              autoFocus={autoFocusUrl}
              placeholder="粘贴网页链接，例如 https://example.com/article"
              onEnter={() => void handleExtract()}
            />
            <button
              type="button"
              className="story-btn primary"
              disabled={loading || !url.trim()}
              onClick={() => void handleExtract()}
            >
              {loading && <StorySpinner size={13} light />}
              {loading ? '正在读取网页…' : page ? '重新提炼' : '开始提炼'}
            </button>
            {loading && (
              <button
                type="button"
                className="story-icon-btn danger"
                aria-label="停止读取"
                title="停止读取"
                onClick={source.stopFetch}
              >
                <Icon name="stop" size={14} />
              </button>
            )}
          </div>
          {source.error && <p className="story-error" role="alert">{source.error}</p>}
          {loading && <StoryFetching label="正在读取网页并提取图片与正文…" />}
        </>
      )}

      {!page && !loading && (
        <div className="story-empty">
          {mode === 'book'
            ? '支持大多数公开网页：提炼标题、摘要与旁白，长文会自动截断到适合模型处理的范围。'
            : '支持大多数公开网页：提取图片、标题与正文，长文会自动截断到适合模型处理的范围。'}
        </div>
      )}

      {page && (
        <div className="story-page">
          <div className="story-page-meta">
            <div className="story-page-titles">
              <h3>{page.title}</h3>
              <a href={page.url} target="_blank" rel="noreferrer">{page.url}</a>
            </div>
            <div className="story-badges">
              {page.siteName && <span className="story-badge">{page.siteName}</span>}
              {mode === 'video' && <span className="story-badge">图片 {page.images.length}</span>}
              <span className="story-badge">正文 {page.text.length} 字</span>
            </div>
          </div>

          <div className="story-analyze-bar">
            <button
              type="button"
              className="story-btn soft"
              disabled={analyzing || loading}
              onClick={() => void source.analyze()}
            >
              {analyzing ? <StorySpinner size={13} /> : <Icon name="spark" size={14} />}
              {analyzing ? '正在用 AI 提炼…' : analysis ? '重新用 AI 提炼' : '用 AI 提炼文字'}
            </button>
            <span className="story-analyze-hint">
              {analyzing ? `${modelLabel} 正在理解网页内容，请稍候…`
                : analysis && analysis.analyzeMode !== source.analyzeMode ? '已切换解析方式，点「重新用 AI 提炼」生效。'
                  : analysis ? (source.analyzeMode === 'original'
                    ? '原创讲解稿已同步到配音流程，注明出处且不复刻原文。'
                    : '提炼完成，完整旁白已同步到配音流程，可在下方滚动查看。')
                    : '也可以先看看提取出的原文，再决定是否提炼。'}
            </span>
            {analyzing && (
              <button
                type="button"
                className="story-icon-btn danger"
                aria-label="停止提炼"
                title="停止提炼"
                onClick={source.stopAnalyze}
              >
                <Icon name="stop" size={14} />
              </button>
            )}
          </div>
          {source.analyzeError && <p className="story-error" role="alert">{source.analyzeError}</p>}
          {analyzing && (
            <StoryAiThinking label="正在用 AI 提炼网页内容…" modelLabel={modelLabel} />
          )}

          {analysis && (
            <section className="story-analysis" aria-label="AI 提炼结果">
              <div className="story-analysis-head">
                <h3>{analysis.title}</h3>
                <button type="button" className="story-text-btn" onClick={() => void copyNarration()}>
                  <Icon name={copied ? 'check' : 'copy'} size={13} /> {copied ? '已复制' : '复制旁白'}
                </button>
              </div>
              {analysis.summary && <p className="story-summary">{analysis.summary}</p>}
              {analysis.keywords.length > 0 && (
                <div className="story-keywords">
                  {analysis.keywords.map((keyword) => (
                    <span key={keyword} className="story-chip static">{keyword}</span>
                  ))}
                </div>
              )}
              <div className="story-narration">
                <span className="story-label">
                  <span>{source.analyzeMode === 'original'
                    ? '原创讲解稿 · 用于配音'
                    : mode === 'book' ? '完整旁白 · 用于配音' : '提炼旁白 · 用于配音'}</span>
                  <em>{analysis.narration.trim().length} 字 · 可滚动查看</em>
                </span>
                <p>{analysis.narration}</p>
              </div>
            </section>
          )}

          {page.text && (
            <details className="story-raw">
              <summary>查看网页原文（{page.text.length} 字）</summary>
              {page.description && <p className="story-raw-desc">{page.description}</p>}
              <pre className="story-raw-body">{page.text}</pre>
            </details>
          )}
        </div>
      )}
    </StoryCard>
  )
}
