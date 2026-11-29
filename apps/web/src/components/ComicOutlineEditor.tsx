import { useState } from 'react'
import type { ComicProject } from '../lib/comicStore'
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
  onStop: () => void
  onUpdate: (id: string, patch: Partial<ComicProject>) => void
  onPolish: (project: ComicProject) => void
  onGenerate: (project: ComicProject, mode: 'start' | 'continue') => void
}

export function ComicOutlineEditor({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onUpdate, onPolish, onGenerate,
}: Props) {
  const [title, setTitle] = useState(project.title)
  const [outline, setOutline] = useState(project.outline)
  const [target, setTarget] = useState(project.targetChars)
  const [copied, setCopied] = useState(false)
  const [warning, setWarning] = useState('')

  const approved = project.segments.filter((s) => s.status === 'approved').length
  const pendingNumbers = project.segments
    .map((segment, index) => segment.status === 'approved' ? null : index + 1)
    .filter((value): value is number => value !== null)
  const mode = approved > 0 ? 'continue' : 'start'

  const handleGenerate = () => {
    if (pendingNumbers.length) {
      setWarning(`请先审核通过第 ${pendingNumbers.join('、')} 段正文，再续写下一段。`)
      return
    }
    setWarning('')
    save()
    onGenerate({ ...project, title, outline, targetChars: target }, mode)
  }

  const save = () => {
    if (!title.trim() || !outline.trim()) return
    onUpdate(project.id, { title: title.trim(), outline: outline.trim(), targetChars: target })
  }

  const copyOutline = async () => {
    try {
      await navigator.clipboard.writeText(outline)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="comic-outline-body">
      <label className="field-label">标题
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>

      <div className="outline-label-row">
        <span className="field-label-text">大纲</span>
        <button type="button" className="copy-btn" disabled={!outline} onClick={copyOutline}>
          <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? '已复制' : '复制大纲'}
        </button>
      </div>
      <div className="textarea-wrap">
        <textarea
          rows={7}
          value={outline}
          onChange={(event) => { setOutline(event.target.value); setCopied(false) }}
        />
      </div>

      <label className="field-label">目标字数
        <input
          type="number"
          min={200}
          max={20000}
          step={100}
          value={target}
          onChange={(event) => setTarget(Number(event.target.value))}
        />
      </label>

      <div className="comic-actions">
        <button type="button" className="btn ghost" disabled={busy} onClick={save}>保存</button>
        <button
          type="button"
          className="btn ghost"
          disabled={busy || !outline.trim()}
          onClick={() => { save(); onPolish({ ...project, title, outline, targetChars: target }) }}
        >
          润色大纲
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !outline.trim()}
          onClick={handleGenerate}
        >
          {showProgress ? '生成中…' : mode === 'start' ? '生成开篇正文' : '续写下一段'}
        </button>
      </div>

      {warning && <p className="comic-warning">{warning}</p>}
      {error && !busy && <p className="comic-error-inline">{error}</p>}

      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </div>
  )
}
