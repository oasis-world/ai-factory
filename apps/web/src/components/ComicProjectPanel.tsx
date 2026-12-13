import { Fragment, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { useImeEnter } from '../lib/ime'
import { useCardFocus } from './CardFocus'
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
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const cardFocus = useCardFocus()
  const ime = useImeEnter()

  // In the enlarged project card, selecting a project jumps straight to its
  // overview card instead of leaving the user on a centred, now-irrelevant card.
  const selectProject = (id: string) => {
    setConfirmId(null)
    onSelect(id)
    if (cardFocus.focusedId === 'project') cardFocus.advanceTo('overview')
  }
  const guardEnter = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (ime.imeConsumesEnter(event)) event.preventDefault()
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || !outline.trim()) return
    onCreate(title.trim(), outline.trim())
    setTitle(''); setOutline(''); setShowCreate(false); setConfirmId(null)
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
          <label className="field-label">漫画名字
            <input
              {...ime.imeProps}
              onKeyDown={guardEnter}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：雨夜的机械猫"
            />
          </label>
          <label className="field-label">漫画故事
            <textarea
              {...ime.imeProps}
              onKeyDown={guardEnter}
              rows={4}
              value={outline}
              onChange={(e) => setOutline(e.target.value)}
              placeholder="用几句话写下这个故事：主角是谁、发生了什么、结局如何。"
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
          <Fragment key={project.id}>
            <div className={`task-row${project.id === selectedId ? ' selected' : ''}`}>
              <button
                type="button"
                className="task-select"
                onClick={() => selectProject(project.id)}
              >
                <span className="task-row-top">
                  <strong>{project.title}</strong>
                  {project.contributionFor && (
                    <span className="contribution-project-badge">投稿临时项目</span>
                  )}
                </span>
                <span className="task-meta story-line">{project.outline}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`删除项目：${project.title}`}
                onClick={() => setConfirmId(project.id)}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
            {confirmId === project.id && (
              <div className="project-delete-confirm">
                <span>确认删除项目「{project.title}」？删除后不可恢复，已发布的云端副本将一并删除。</span>
                <button type="button" className="btn small ghost" onClick={() => setConfirmId(null)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => { onDelete(project.id); setConfirmId(null) }}
                >
                  确认删除
                </button>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  )
}
