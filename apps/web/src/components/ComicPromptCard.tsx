import { useState } from 'react'
import { hasPromptText } from '../lib/comicPagePrompt'
import type { ComicPanelPrompt } from '../lib/comicStore'
import type { PromptProgress } from '../lib/useComicS3'
import { GenerationProgress } from './GenerationProgress'

interface Props {
  prompt: ComicPanelPrompt
  /** Card 05 already has renders from this prompt: regenerating clears them,
   *  so ask first. Without downstream images, regenerate immediately. */
  hasGeneratedImages: boolean
  busy: boolean
  error: string
  progress: PromptProgress | null
  runId: number
  estimateMs: number
  operationLabel: string
  onStop: () => void
  onApprove: () => void
  onRegenerate: () => void
  onTranslate: () => void
  onEdit: (patch: Partial<ComicPanelPrompt>) => void
}

/** One panel's prompt: always expanded — language tabs, the editable
 *  English/Chinese textarea, then copy / regenerate / approve actions. */
export function ComicPromptCard({
  prompt, hasGeneratedImages, busy, error, progress, runId, estimateMs, operationLabel,
  onStop, onApprove, onRegenerate, onTranslate, onEdit,
}: Props) {
  const [lang, setLang] = useState<'en' | 'zh'>('en')
  const [confirmRegen, setConfirmRegen] = useState(false)
  const approved = prompt.status === 'approved'
  const showProgress = progress?.panelId === prompt.panelId
  const chinese = prompt.chinesePrompt ?? ''
  // English stays the source of truth for image generation; Chinese is a
  // reviewable/editable counterpart that can rebuild the English on demand.
  const value = lang === 'en' ? prompt.englishPrompt : chinese

  return (
    <li className="prompt-item">
      <div className="prompt-input-wrap">
        <div className="prompt-lang-row">
          <div className="prompt-lang-switch" role="group" aria-label="提示词语言">
            <button
              type="button"
              className={lang === 'en' ? 'selected' : ''}
              onClick={() => setLang('en')}
            >
              英文
            </button>
            <button
              type="button"
              className={lang === 'zh' ? 'selected' : ''}
              onClick={() => setLang('zh')}
            >
              中文
            </button>
          </div>
        </div>
        <textarea
          aria-label={`${lang === 'en' ? '英文' : '中文'}提示词`}
          value={value}
          rows={6}
          disabled={busy}
          placeholder={lang === 'zh'
            ? '在这里手动输入中文提示词，然后点「根据中文重新生成英文」。'
            : !prompt.englishPrompt
              ? '在这里手动输入英文提示词，或切换到「中文」输入后翻译生成。'
              : undefined}
          onChange={(event) => {
            if (lang === 'en') onEdit({ englishPrompt: event.target.value })
            else onEdit({ chinesePrompt: event.target.value })
          }}
        />
      </div>

      <div className="prompt-actions">
        {lang === 'zh' && (
          <button
            type="button"
            className="btn small ghost"
            disabled={busy || !chinese.trim()}
            onClick={onTranslate}
          >
            根据中文重新生成英文
          </button>
        )}
        <button
          type="button" className="btn small ghost prompt-action-equal" disabled={busy}
          onClick={() => (hasGeneratedImages ? setConfirmRegen(true) : onRegenerate())}
        >
          重新生成
        </button>
        <button
          type="button" className="btn small prompt-action-equal"
          disabled={busy || approved || !hasPromptText(prompt)}
          onClick={onApprove}
        >
          下一步
        </button>
      </div>

      {confirmRegen && (
        <div className="regen-confirm" role="alert">
          <span>重新生成将清空 05 卡按旧提示词生成的成图，确定继续吗？</span>
          <button type="button" className="btn small ghost" disabled={busy} onClick={() => setConfirmRegen(false)}>
            取消
          </button>
          <button
            type="button" className="btn small danger" disabled={busy}
            onClick={() => { setConfirmRegen(false); onRegenerate() }}
          >
            确认
          </button>
        </div>
      )}

      {error && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </li>
  )
}
