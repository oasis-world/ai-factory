import { useEffect, useRef, useState } from 'react'
import { COMIC_PAGE_IDEA_MAX_CHARS, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { ComicSegmentCard } from './ComicSegmentCard'
import { GenerationProgress } from './GenerationProgress'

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
  onApprove: (segmentId: string, text: string) => void
}

/** Merged S1 card: one multiline input, one button, one page of story to review. */
export function ComicStoryEditor({
  project, busy, error, runId, estimateMs, operationLabel, showProgress,
  activeSegmentId, onStop, onUpdate, onGenerate, onRegenerate,
  onApprove,
}: Props) {
  const [idea, setIdea] = useState(project.pageIdea ?? '')
  const [warning, setWarning] = useState('')
  const cardFocus = useCardFocus()
  const pendingAdvance = useRef(false)
  const segment = project.segments[0]
  const busyThis = showProgress && (!segment || segment.id === activeSegmentId)
  // Regenerating the story only wipes work when 04 (prompts) or 05 (images)
  // already has content; otherwise just go ahead without the confirm prompt.
  const hasDownstream = project.prompts.length > 0 || project.images.length > 0

  const trimmedIdea = () => idea.trim().slice(0, COMIC_PAGE_IDEA_MAX_CHARS)

  const save = () => {
    if (!trimmedIdea()) return
    onUpdate(project.id, { pageIdea: trimmedIdea() })
  }

  // TEMP: the manual pagination card is hidden, so approving the story unlocks
  // the prompts card. Wait until it is in visibleIds, then move on to it:
  // slide straight there when a card is enlarged; in the shrunk all-cards
  // layout, scroll the page to the bottom so the freshly revealed prompts
  // card is fully in view.
  useEffect(() => {
    if (!pendingAdvance.current || !cardFocus.visibleIds.includes('prompts')) return
    pendingAdvance.current = false
    if (cardFocus.focusedId) {
      cardFocus.advanceTo('prompts')
      return
    }
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("[data-card-id='prompts']")
        ?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    })
  }, [cardFocus])

  const approve = (id: string, text: string) => {
    onApprove(id, text)
    pendingAdvance.current = true
  }

  const handleGenerate = () => {
    if (!trimmedIdea()) {
      setWarning('请先写下这一页的故事想法。')
      return
    }
    setWarning('')
    const next = { ...project, pageIdea: trimmedIdea() }
    save()
    if (segment) onRegenerate(next, segment.id)
    else onGenerate(next)
  }

  return (
    <div className="comic-outline-body comic-segments-body story-editor">
      <div className="outline-label-row">
        <span className="field-label-text">本页故事大纲</span>
      </div>
      <div className="textarea-wrap">
        <textarea
          rows={3}
          maxLength={COMIC_PAGE_IDEA_MAX_CHARS}
          value={idea}
          onChange={(event) => setIdea(event.target.value.slice(0, COMIC_PAGE_IDEA_MAX_CHARS))}
          onBlur={save}
          placeholder="写下这一页想讲的事：谁、在哪里、遇到什么、结果如何。"
        />
      </div>
      {idea.length >= COMIC_PAGE_IDEA_MAX_CHARS - 100 && (
        <p className="deliver-note" role="status">
          已输入 {idea.length}/{COMIC_PAGE_IDEA_MAX_CHARS} 字，最多还能输入{' '}
          {Math.max(0, COMIC_PAGE_IDEA_MAX_CHARS - idea.length)} 字
        </p>
      )}

      {segment && (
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
            needsRegenConfirm={hasDownstream}
            onStop={onStop}
            onApprove={approve}
            onRegenerate={() => handleGenerate()}
          />
        </ol>
      )}

      <div className="comic-actions is-centered">
        {!segment && (
          <button
            type="button"
            className="btn"
            disabled={busy || !idea.trim()}
            onClick={handleGenerate}
          >
            {busyThis ? '生成中…' : '用AI创建本页故事'}
          </button>
        )}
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
