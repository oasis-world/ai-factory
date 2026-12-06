import { useState } from 'react'
import { COMIC_PAGE_TARGET_CHARS, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { ComicSegmentCard } from './ComicSegmentCard'
import { GenerationProgress } from './GenerationProgress'
import { Icon } from './Icon'

interface Props {
  project: ComicProject
  busy: boolean
  error: string
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  activeSegmentId: string | null
  onStop: () => void
  onUpdate: (id: string, patch: Partial<ComicProject>) => void
  onGenerate: (project: ComicProject) => void
  onRegenerate: (project: ComicProject, segmentId: string) => void
  onApprove: (segmentId: string) => void
  onEdit: (segmentId: string, text: string) => void
  onRemove: (segmentId: string) => void
}

/** Merged S1 card: one multiline input, one button, one page of story to review. */
export function ComicStoryEditor({
  project, busy, error, runId, estimateMs, operationLabel, showProgress,
  activeSegmentId, onStop, onUpdate, onGenerate, onRegenerate,
  onApprove, onEdit, onRemove,
}: Props) {
  const [idea, setIdea] = useState(project.outline)
  const [copied, setCopied] = useState(false)
  const [warning, setWarning] = useState('')
  const cardFocus = useCardFocus()
  const segment = project.segments[0]
  const busyThis = showProgress && (!segment || segment.id === activeSegmentId)

  const save = () => {
    if (!idea.trim()) return
    onUpdate(project.id, { outline: idea.trim() })
  }

  // Approving the last review gate opens the next stage when this card is
  // enlarged, so the flow keeps moving instead of stalling on a centred card.
  const approve = (id: string) => {
    onApprove(id)
    if (cardFocus.focusedId === 'story') cardFocus.advanceTo('pages')
  }

  const copyIdea = async () => {
    try {
      await navigator.clipboard.writeText(idea)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const handleGenerate = () => {
    if (!idea.trim()) {
      setWarning('请先写下这一页的故事想法。')
      return
    }
    setWarning('')
    const next = { ...project, outline: idea.trim() }
    save()
    if (segment) onRegenerate(next, segment.id)
    else onGenerate(next)
  }

  return (
    <div className="comic-outline-body comic-segments-body story-editor">
      <div className="outline-label-row">
        <span className="field-label-text">这一页的故事</span>
        <button type="button" className="copy-btn" disabled={!idea} onClick={copyIdea}>
          <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? '已复制' : '复制想法'}
        </button>
      </div>
      <div className="textarea-wrap">
        <textarea
          rows={5}
          value={idea}
          onChange={(event) => { setIdea(event.target.value); setCopied(false) }}
          onBlur={save}
          placeholder="写下这一页想讲的事：谁、在哪里、遇到什么、结果如何。"
        />
      </div>
      <p className="deliver-note">
        一页约 {COMIC_PAGE_TARGET_CHARS} 字 · 3～4 格 · 起承转合完整
      </p>

      {segment ? (
        <ol className="segments">
          <ComicSegmentCard
            key={`${segment.id}:${segment.version}`}
            segment={segment}
            index={0}
            label="本页故事"
            busy={busy}
            error={busyThis ? error : ''}
            runId={runId}
            estimateMs={estimateMs}
            operationLabel={operationLabel}
            showProgress={busyThis}
            onStop={onStop}
            onApprove={approve}
            onEdit={onEdit}
            onRegenerate={() => handleGenerate()}
            onRemove={onRemove}
          />
        </ol>
      ) : (
        <div className="detail-empty">
          <span className="empty-icon"><Icon name="comic" size={30} /></span>
          <p>还没有本页故事</p>
          <span>填好上面的想法，点「创建本页故事」一次写完这一页。</span>
        </div>
      )}

      <div className="comic-actions is-centered">
        <button
          type="button"
          className="btn"
          disabled={busy || !idea.trim()}
          onClick={handleGenerate}
        >
          {busyThis ? '生成中…' : segment ? '重写本页故事' : '创建本页故事'}
        </button>
      </div>
      {warning && <p className="comic-warning">{warning}</p>}
      {error && !busyThis && <p className="comic-error-inline">{error}</p>}
      {busyThis && !segment && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </div>
  )
}
