import { useState } from 'react'
import type { ComicPanelPrompt } from '../lib/comicStore'
import type { PromptProgress } from '../lib/useComicS3'
import { GenerationProgress } from './GenerationProgress'
import { Icon } from './Icon'

interface Props {
  prompt: ComicPanelPrompt
  label: string
  busy: boolean
  error: string
  progress: PromptProgress | null
  runId: number
  estimateMs: number
  operationLabel: string
  onStop: () => void
  onApprove: () => void
  onRegenerate: () => void
  onEdit: (patch: Partial<ComicPanelPrompt>) => void
}

/** One panel's prompt: collapsible, editable English output + structured fields. */
export function ComicPromptCard({
  prompt, label, busy, error, progress, runId, estimateMs, operationLabel,
  onStop, onApprove, onRegenerate, onEdit,
}: Props) {
  const [expanded, setExpanded] = useState(true)
  const [copied, setCopied] = useState(false)
  const approved = prompt.status === 'approved'
  const showProgress = progress?.panelId === prompt.panelId

  const copy = () => {
    if (!navigator.clipboard?.writeText) return
    void navigator.clipboard.writeText(prompt.englishPrompt).then(() => setCopied(true))
  }

  return (
    <li className={`prompt-item${expanded ? '' : ' is-collapsed'}`}>
      <div className="prompt-item-head">
        <button
          type="button"
          className="prompt-collapse"
          aria-expanded={expanded}
          aria-label={expanded ? `收起${label}` : `展开${label}`}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className={`collapse-arrow${expanded ? '' : ' collapsed'}`}>
            <Icon name="arrow" size={16} />
          </span>
        </button>
        <strong>{label}</strong>
        <span className="segment-meta">v{prompt.version} · {prompt.model}</span>
        <span className={`pill status-${approved ? 'done' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
      </div>

      {expanded ? (
        <>
          <div className="prompt-input-wrap">
            <textarea
              aria-label={`${label} 的英文提示词`}
              value={prompt.englishPrompt}
              rows={4}
              disabled={busy}
              onChange={(event) => {
                setCopied(false)
                onEdit({ englishPrompt: event.target.value })
              }}
            />
          </div>

          <div className="prompt-actions">
            <button type="button" className="btn small ghost" disabled={busy} onClick={copy}>
              {copied ? '已复制' : '复制'}
            </button>
            <button type="button" className="btn small ghost" disabled={busy} onClick={onRegenerate}>
              重新生成
            </button>
            <button type="button" className="btn small" disabled={busy || approved} onClick={onApprove}>
              通过
            </button>
          </div>

          {error && <p className="comic-error-inline">{error}</p>}
          {showProgress && (
            <GenerationProgress
              key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
            />
          )}

          <details className="prompt-structure">
            <summary>查看结构化字段</summary>
            <dl>
              <div><dt>主体</dt><dd>{prompt.subject || '—'}</dd></div>
              <div><dt>构图</dt><dd>{prompt.composition || '—'}</dd></div>
              <div><dt>风格</dt><dd>{prompt.style || '—'}</dd></div>
              <div><dt>光线</dt><dd>{prompt.lighting || '—'}</dd></div>
              <div><dt>色调</dt><dd>{prompt.colorPalette || '—'}</dd></div>
              <div><dt>细节</dt><dd>{prompt.details.join('；') || '—'}</dd></div>
              <div><dt>对白气泡</dt><dd>{prompt.dialogue || '（本格无对白）'}</dd></div>
              <div><dt>负面词</dt><dd>{prompt.negativePrompt || '—'}</dd></div>
            </dl>
          </details>
        </>
      ) : (
        <p className="prompt-preview">{prompt.englishPrompt || '（暂无提示词）'}</p>
      )}
    </li>
  )
}
