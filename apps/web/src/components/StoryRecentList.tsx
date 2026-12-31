import { useEffect, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StorySpinner } from './StoryLoader'
import { storyActivityOf } from '../lib/storyActivity'
import { STORY_JOBS_UPDATED_EVENT } from '../lib/storyStageJobs'
import type { StoryProjectRecord } from '../lib/storyStore'

interface Props {
  projects: StoryProjectRecord[]
  activeId: string | null
  onOpen: (record: StoryProjectRecord) => void
  onDelete: (id: string) => void
  onNew: () => void
}

interface ConfirmState {
  id: string
  left: number
  top: number
  above: boolean
}

const CONFIRM_WIDTH = 158
const CONFIRM_HEIGHT = 92

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function formatWhen(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const time = date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (date.toDateString() === now.toDateString()) return `今天 ${time}`
  return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`
}

/** Locally saved analyzed pages; click one to resume editing. */
export function StoryRecentList({ projects, activeId, onOpen, onDelete, onNew }: Props) {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [, setJobVersion] = useState(0)

  useEffect(() => {
    const bump = () => setJobVersion((value) => value + 1)
    window.addEventListener(STORY_JOBS_UPDATED_EVENT, bump)
    return () => window.removeEventListener(STORY_JOBS_UPDATED_EVENT, bump)
  }, [])

  useEffect(() => {
    if (!confirm) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.story-recent-confirm') || target?.closest('.story-recent-del')) return
      setConfirm(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirm(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [confirm])

  if (!projects.length) return null

  const toggleConfirm = (event: MouseEvent<HTMLButtonElement>, id: string) => {
    if (confirm?.id === id) {
      setConfirm(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const left = Math.max(8, Math.min(window.innerWidth - CONFIRM_WIDTH - 8, rect.right - CONFIRM_WIDTH))
    const below = rect.bottom + 6
    const above = below + CONFIRM_HEIGHT > window.innerHeight - 8
    const top = above ? Math.max(8, rect.top - CONFIRM_HEIGHT - 6) : below
    setConfirm({ id, left, top, above })
  }

  return (
    <>
      <StoryCard
        cardId="recent"
        domId="story-recent"
        icon="assets"
        title="本地已分析网页"
        hint="已保存在本机浏览器，点击任意一条可继续编辑、生成风格图、配音或合成成品。"
        className="story-recent-card"
      >
        <div className="story-recent-toolbar">
          <button type="button" className="story-btn ghost small" onClick={onNew}>
            + 新建故事
          </button>
        </div>
        <div className="story-recent-list">
          {projects.map((item) => {
            const title = item.analysis.title || item.page.title
            const active = item.id === activeId
            const confirming = confirm?.id === item.id
            const activity = storyActivityOf(item.id)
            return (
              <div key={item.id} className={`story-recent-item${active ? ' is-active' : ''}`}>
                <button
                  type="button"
                  className="story-recent-open"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onOpen(item)}
                >
                  <span className="story-recent-title">{title}</span>
                  <span className="story-recent-meta">
                    {hostOf(item.url) && <span>{hostOf(item.url)}</span>}
                    <span>{formatWhen(item.createdAt)}</span>
                    <span>图片 {item.page.images.length}</span>
                    {item.mode === 'book' && <span className="story-recent-tag">故事书</span>}
                    {item.finalClip && <span className="story-recent-tag">已成片</span>}
                  </span>
                </button>
                {activity && (
                  <span className="story-recent-status" title={activity.label}>
                    <StorySpinner size={11} />
                    <span>进行中 · {activity.label}{activity.count > 1 ? ` 等${activity.count}项` : ''}</span>
                  </span>
                )}
                <div className="story-recent-del-wrap">
                  <button
                    type="button"
                    className={`story-recent-del${confirming ? ' is-open' : ''}`}
                    aria-label={`删除记录 ${title}`}
                    title="删除这条记录"
                    aria-haspopup="dialog"
                    aria-expanded={confirming}
                    onClick={(event) => toggleConfirm(event, item.id)}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </StoryCard>
      {confirm && createPortal(
        <div
          className={`story-recent-confirm${confirm.above ? ' is-above' : ''}`}
          style={{ left: confirm.left, top: confirm.top }}
          role="dialog"
          aria-label="确认删除记录"
        >
          <span>删除这条记录？</span>
          <div className="story-recent-confirm-actions">
            <button
              type="button"
              className="story-confirm-btn cancel"
              onClick={() => setConfirm(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="story-confirm-btn danger"
              onClick={() => {
                const id = confirm.id
                setConfirm(null)
                onDelete(id)
              }}
            >
              删除
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
