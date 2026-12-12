import { useEffect, useRef, useState } from 'react'
import { COMIC_PAGE_TARGET_CHARS, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { ComicSegmentCard } from './ComicSegmentCard'
import { CopyIconButton } from './CopyIconButton'
import { GenerationProgress } from './GenerationProgress'
import { Icon } from './Icon'
import '../styles/comic-story-skip.css'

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
  /** Jump straight to card 04 to type the prompt by hand (no model generation). */
  onManualPrompt: (idea: string) => void
  onEdit: (segmentId: string, text: string) => void
  onRemove: (segmentId: string) => void
}

/** Merged S1 card: one multiline input, one button, one page of story to review. */
export function ComicStoryEditor({
  project, busy, error, runId, estimateMs, operationLabel, showProgress,
  activeSegmentId, onStop, onUpdate, onGenerate, onRegenerate,
  onApprove, onManualPrompt, onEdit, onRemove,
}: Props) {
  const [idea, setIdea] = useState(project.pageIdea ?? '')
  const [warning, setWarning] = useState('')
  const cardFocus = useCardFocus()
  const pendingAdvance = useRef(false)
  const segment = project.segments[0]
  const busyThis = showProgress && (!segment || segment.id === activeSegmentId)

  const save = () => {
    if (!idea.trim()) return
    onUpdate(project.id, { pageIdea: idea.trim() })
  }

  // TEMP: the manual pagination card is hidden, so approving the story unlocks
  // the prompts card. Wait until it is in visibleIds, then slide straight there
  // when the story card is enlarged.
  useEffect(() => {
    if (!pendingAdvance.current || !cardFocus.visibleIds.includes('prompts')) return
    pendingAdvance.current = false
    cardFocus.advanceTo('prompts')
  }, [cardFocus])

  const approve = (id: string) => {
    onApprove(id)
    pendingAdvance.current = true
  }

  // Same advance-on-unlock as story approval, but the data layer prepares a
  // blank prompt for hand typing instead of requiring LLM generation first.
  // The idea/story may stay completely empty: skipping the story is the
  // community玩法 — the published page leaves its story blank in the novel.
  const enterManualPrompt = () => {
    setWarning('')
    onManualPrompt(idea.trim())
    pendingAdvance.current = true
  }

  const handleGenerate = () => {
    if (!idea.trim()) {
      setWarning('请先写下这一页的故事想法。')
      return
    }
    setWarning('')
    const next = { ...project, pageIdea: idea.trim() }
    save()
    if (segment) onRegenerate(next, segment.id)
    else onGenerate(next)
  }

  return (
    <div className="comic-outline-body comic-segments-body story-editor">
      <div className="outline-label-row">
        <span className="field-label-text">本页故事大纲</span>
        <CopyIconButton getText={() => idea} label="复制想法" disabled={!idea} />
      </div>
      <div className="textarea-wrap">
        <textarea
          rows={3}
          value={idea}
          onChange={(event) => setIdea(event.target.value)}
          onBlur={save}
          placeholder="写下这一页想讲的事：谁、在哪里、遇到什么、结果如何。"
        />
      </div>
      <p className="deliver-note">
        一页约 {COMIC_PAGE_TARGET_CHARS} 字 · 1 格 · 起承转合完整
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
          <span>填好上面的想法点「创建本页故事」生成故事；也可以完全留空，跳过故事直接自己写提示词。</span>
        </div>
      )}

      <div className="comic-actions is-centered">
        {!segment && (
          <button
            type="button"
            className="btn"
            disabled={busy || !idea.trim()}
            onClick={handleGenerate}
          >
            {busyThis ? '生成中…' : '创建本页故事'}
          </button>
        )}
      </div>
      <div className="story-skip-row">
        <button
          type="button"
          className="btn small ghost"
          disabled={busy}
          onClick={enterManualPrompt}
        >
          跳过故事 · 自己写提示词
        </button>
        <p className="story-skip-hint">
          {segment
            ? '已生成的故事会随这一页保存，提示词由你自己写。'
            : '不写故事也能直接出图：这一页发出后，在广场「小说」里会空出一章，等社区玩家来补写。'}
        </p>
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
