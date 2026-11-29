import { useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from './Icon'
import type { ComicProject } from '../lib/comicStore'

interface Props {
  projects: ComicProject[]
  selectedId: string | null
  onSelect: (id: string) => void
  onCreate: (title: string, outline: string, targetChars: number) => void
  onDelete: (id: string) => void
}

export function ComicProjectPanel({ projects, selectedId, onSelect, onCreate, onDelete }: Props) {
  const [title, setTitle] = useState('')
  const [outline, setOutline] = useState('')
  const [target, setTarget] = useState(2000)
  const [showCreate, setShowCreate] = useState(projects.length === 0)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || !outline.trim()) return
    onCreate(title.trim(), outline.trim(), target)
    setTitle(''); setOutline(''); setTarget(2000); setShowCreate(false)
  }

  return (
    <div className="comic-projects-body">
      <div className="pipeline-inline-head">
        <button type="button" className="btn small ghost" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? '收起' : '＋ 新建'}
        </button>
      </div>

      {showCreate && (
        <form className="comic-create" onSubmit={submit}>
          <label className="field-label">标题
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：雨夜的机械猫" />
          </label>
          <label className="field-label">故事大纲
            <textarea
              rows={4}
              value={outline}
              onChange={(e) => setOutline(e.target.value)}
              placeholder="用几句话写下故事起因、发展和结局…"
            />
          </label>
          <label className="field-label">开篇目标字数
            <input
              type="number"
              min={200}
              max={20000}
              step={100}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
            />
          </label>
          <button type="submit" className="btn" disabled={!title.trim() || !outline.trim()}>
            创建项目
          </button>
        </form>
      )}

      <div className="list-scroll comic-project-list">
        {projects.length === 0 && <p className="empty">还没有项目，先写一个大纲吧。</p>}
        {projects.map((project) => (
          <div
            key={project.id}
            className={`task-row${project.id === selectedId ? ' selected' : ''}`}
          >
            <button type="button" className="task-select" onClick={() => onSelect(project.id)}>
              <span className="task-row-top"><strong>{project.title}</strong></span>
              <span className="task-meta">
                {project.segments.length} 段正文 · 目标 {project.targetChars} 字
              </span>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`删除项目：${project.title}`}
              onClick={() => onDelete(project.id)}
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
