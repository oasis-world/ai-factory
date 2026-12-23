import {
  approvedPages, type ComicPanelPrompt, type ComicProject,
} from '../lib/comicStore'
import type { ArtisticStyle } from '@prompt-types'
import { hasPromptText } from '../lib/comicPagePrompt'
import type { PromptProgress } from '../lib/useComicS3'
import { ComicStyleField } from './ComicStyleField'
import { useCardFocus } from './CardFocus'
import { ComicPromptCard } from './ComicPromptCard'
import { GenerationProgress } from './GenerationProgress'
import '../styles/comic-prompts.css'

interface Props {
  project: ComicProject
  /** Selected Anima output style; baked into generated prompts. */
  style?: ArtisticStyle
  busy: boolean
  error: string
  progress: PromptProgress | null
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  onStyleChange: (style: ArtisticStyle) => void
  onStop: () => void
  onGenerate: (project: ComicProject) => void
  onRegenerate: (project: ComicProject, panelId: string) => void
  onApprove: (promptId: string) => void
  onTranslate: (promptId: string) => void
  onEdit: (promptId: string, patch: Partial<ComicPanelPrompt>) => void
}

/** S3 body: batch generation and a reviewable prompt list. */
export function ComicPrompts({
  project, style, busy, error, progress, runId, estimateMs, operationLabel, showProgress,
  onStyleChange, onStop, onGenerate, onRegenerate, onApprove, onTranslate, onEdit,
}: Props) {
  // The selected style is baked into generated prompts; card 05 uses the same
  // project style and shows the same picker when the Anima workflow is active.
  const cardFocus = useCardFocus()
  // Card 05 downstream exists only once renders (or composed pages) exist;
  // prompt regeneration only needs confirmation in that case.
  const hasGeneratedImages = project.images.some((image) => image.images[0])
    || project.composed.length > 0
  const approvedPagesCount = approvedPages(project).length
  const approved = project.prompts.filter((prompt) => prompt.status === 'approved').length
  // Advancing happens only after the last pending prompt is approved, so the
  // incoming card already has its input ready when the slide starts.
  const approve = (id: string) => {
    onApprove(id)
    const target = project.prompts.find((prompt) => prompt.id === id)
    if (target && hasPromptText(target)
      && cardFocus.focusedId === 'prompts' && approved + 1 === project.prompts.length) {
      cardFocus.advanceTo('images')
    }
  }
  const order = new Map<string, number>()
  let cursor = 0
  project.pages.forEach((page) => page.panels.forEach((panel) => {
    order.set(panel.id, (cursor += 1))
  }))
  // Always render by page/panel position, never by prompt creation order.
  const ordered = [...project.prompts].sort(
    (a, b) => (order.get(a.panelId) ?? Number.MAX_SAFE_INTEGER)
      - (order.get(b.panelId) ?? Number.MAX_SAFE_INTEGER),
  )

  return (
    <div className="comic-prompts-body">
      <ComicStyleField
        value={style}
        disabled={busy}
        label="出图风格"
        onChange={onStyleChange}
      />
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
      {project.prompts.length === 0 ? (
        <div className="detail-empty prompts-empty">
          <p>创建AI模型提示词</p>
          <span>点「生成提示词」自动生成。</span>
          <button
            type="button"
            className="btn small prompts-empty-btn"
            disabled={busy}
            onClick={() => onGenerate(project)}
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
              hasGeneratedImages={hasGeneratedImages}
              busy={busy}
              error={progress?.panelId === prompt.panelId ? error : ''}
              progress={progress}
              runId={runId}
              estimateMs={estimateMs}
              operationLabel={operationLabel}
              onStop={onStop}
              onApprove={() => approve(prompt.id)}
              onTranslate={() => onTranslate(prompt.id)}
              onRegenerate={() => onRegenerate(project, prompt.panelId)}
              onEdit={(patch) => onEdit(prompt.id, patch)}
            />
          ))}
        </ol>
      )}
    </div>
  )
}
