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
}

export function ComicOutlineEditor({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onUpdate, onPolish,
}: Props) {
  const [title, setTitle] = useState(project.title)
  const [outline, setOutline] = useState(project.outline)
  const [target, setTarget] = useState(project.targetChars)
  const [copied, setCopied] = useState(false)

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
        <input value={title} onChange={(event) => setTitle(event.target.value)} onBlur={save} />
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
          onBlur={save}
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
          onBlur={save}
        />
      </label>

      <div className="comic-actions">
        <button type="button" className="btn ghost" disabled={busy} onClick={save}>保存</button>
        <button
          type="button"
          className="btn"
          disabled={busy || !outline.trim()}
          onClick={() => { save(); onPolish({ ...project, title, outline, targetChars: target }) }}
        >
          润色大纲
        </button>
      </div>

      {error && !busy && <p className="comic-error-inline">{error}</p>}

      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </div>
  )
}
