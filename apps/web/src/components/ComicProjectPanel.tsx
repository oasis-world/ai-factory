import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { useImeEnter } from '../lib/ime'
import { Icon } from './Icon'
import type { ComicProject } from '../lib/comicStore'

interface Props {
  projects: ComicProject[]
  selectedId: string | null
  onSelect: (id: string) => void
  onCreate: (title: string, outline: string) => void
  onDelete: (id: string) => void
}

export function ComicProjectPanel({ projects, selectedId, onSelect, onCreate, onDelete }: Props) {
  const [title, setTitle] = useState('')
  const [outline, setOutline] = useState('')
  const [showCreate, setShowCreate] = useState(projects.length === 0)
  const ime = useImeEnter()
  const guardEnter = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (ime.imeConsumesEnter(event)) event.preventDefault()
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || !outline.trim()) return
    onCreate(title.trim(), outline.trim())
    setTitle(''); setOutline(''); setShowCreate(false)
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
            <input
              {...ime.imeProps}
              onKeyDown={guardEnter}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：雨夜的机械猫"
            />
          </label>
          <label className="field-label">这一页讲什么
            <textarea
              {...ime.imeProps}
              onKeyDown={guardEnter}
              rows={4}
              value={outline}
              onChange={(e) => setOutline(e.target.value)}
              placeholder="一两句话写下这一页：谁、在哪里、遇到什么、结果如何。"
            />
          </label>
          <button type="submit" className="btn" disabled={!title.trim() || !outline.trim()}>
            创建项目
          </button>
        </form>
      )}

      <div className="list-scroll comic-project-list">
        {projects.length === 0 && <p className="empty">还没有项目，先写这一页的想法吧。</p>}
        {projects.map((project) => (
          <div
            key={project.id}
            className={`task-row${project.id === selectedId ? ' selected' : ''}`}
          >
            <button type="button" className="task-select" onClick={() => onSelect(project.id)}>
              <span className="task-row-top"><strong>{project.title}</strong></span>
              <span className="task-meta">
                一页漫画 · {project.segments.length ? '故事已创作' : '待创作故事'}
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
