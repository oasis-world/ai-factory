import type { ArtisticStyle } from '@prompt-types'
import {
  approvedPages, type ComicPanelPrompt, type ComicProject,
} from '../lib/comicStore'
import type { PromptProgress } from '../lib/useComicS3'
import { useCardFocus } from './CardFocus'
import { ComicPromptCard } from './ComicPromptCard'
import { GenerationProgress } from './GenerationProgress'
import '../styles/comic-prompts.css'

interface Props {
  project: ComicProject
  busy: boolean
  error: string
  progress: PromptProgress | null
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  onStop: () => void
  onGenerate: (project: ComicProject, style: ArtisticStyle) => void
  onRegenerate: (project: ComicProject, panelId: string, style: ArtisticStyle) => void
  onApprove: (promptId: string) => void
  onTranslate: (promptId: string) => void
  onEdit: (promptId: string, patch: Partial<ComicPanelPrompt>) => void
}

/** S3 body: batch generation and a reviewable prompt list. */
export function ComicPrompts({
  project, busy, error, progress, runId, estimateMs, operationLabel, showProgress,
  onStop, onGenerate, onRegenerate, onApprove, onTranslate, onEdit,
}: Props) {
  // TEMP: the "画面风格" selector is hidden. Keep the fixed default so S4 can
  // still pick its matching ComfyUI workflow from project.style.
  const style: ArtisticStyle = 'western-comic'
  const cardFocus = useCardFocus()
  const approvedPagesCount = approvedPages(project).length
  const approved = project.prompts.filter((prompt) => prompt.status === 'approved').length
  // Advancing happens only after the last pending prompt is approved, so the
  // incoming card already has its input ready when the slide starts.
  const approve = (id: string) => {
    onApprove(id)
    if (cardFocus.focusedId === 'prompts' && approved + 1 === project.prompts.length) {
      cardFocus.advanceTo('images')
    }
  }
  const labels = new Map<string, string>()
  const order = new Map<string, number>()
  let cursor = 0
  project.pages.forEach((page) => page.panels.forEach((panel) => {
    // TEMP: one panel per page, so label it by the page, not by panel index.
    labels.set(panel.id, '本页提示词')
    order.set(panel.id, (cursor += 1))
  }))
  // Always render by page/panel position, never by prompt creation order.
  const ordered = [...project.prompts].sort(
    (a, b) => (order.get(a.panelId) ?? Number.MAX_SAFE_INTEGER)
      - (order.get(b.panelId) ?? Number.MAX_SAFE_INTEGER),
  )

  return (
    <div className="comic-prompts-body">
      {/* TEMP: 画面风格 selector hidden; fixed to 'western-comic' above. */}
      {project.prompts.length > 0 && (
        <div className="prompts-controls">
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => onGenerate(project, style)}
          >
            {showProgress && !progress?.panelId ? '生成中…' : '重新生成'}
          </button>
        </div>
      )}

      {project.pages.length > approvedPagesCount && (
        <p className="comic-warning">
          还有 {project.pages.length - approvedPagesCount} 页未通过审核，生成提示词前请先通过 S2 页面审核。
        </p>
      )}
      {error && !busy && !progress?.panelId && <p className="comic-error-inline">{error}</p>}
      {showProgress && !progress?.panelId && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
      {progress && !progress.panelId && (
        <p className="prompt-progress-text">已完成 {progress.done}/{progress.total} 格</p>
      )}

      {project.prompts.length === 0 ? (
        <div className="detail-empty prompts-empty">
          <p>还没有提示词</p>
          <span>为本页画面生成完整、准确的提示词。</span>
          <button
            type="button"
            className="btn small prompts-empty-btn"
            disabled={busy}
            onClick={() => onGenerate(project, style)}
          >
            {showProgress && !progress?.panelId ? '生成中…' : '生成提示词'}
          </button>
        </div>
      ) : (
        <ol className="prompt-list">
          {ordered.map((prompt) => (
            <ComicPromptCard
              key={`${prompt.id}:${prompt.version}`}
              prompt={prompt}
              label={labels.get(prompt.panelId) ?? '未知分格'}
              busy={busy}
              error={progress?.panelId === prompt.panelId ? error : ''}
              progress={progress}
              runId={runId}
              estimateMs={estimateMs}
              operationLabel={operationLabel}
              onStop={onStop}
              onApprove={() => approve(prompt.id)}
              onTranslate={() => onTranslate(prompt.id)}
              onRegenerate={() => onRegenerate(project, prompt.panelId, style)}
              onEdit={(patch) => onEdit(prompt.id, patch)}
            />
          ))}
        </ol>
      )}
    </div>
  )
}
