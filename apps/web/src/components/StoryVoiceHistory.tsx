import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { audioUrl } from '../lib/comfyAudio'
import { Icon } from './Icon'
import type { StoryAudioClip } from '../lib/storyTypes'

interface Props {
  clips: StoryAudioClip[]
  activeId?: string
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

interface ConfirmState {
  id: string
  left: number
  top: number
  above: boolean
}

const CONFIRM_WIDTH = 158
const CONFIRM_HEIGHT = 82

/** Generated voice history: every take is playable and deletable after confirmation. */
export function StoryVoiceHistory({ clips, activeId, onSelect, onDelete }: Props) {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const audioRefs = useRef(new Map<string, HTMLAudioElement>())

  const pauseOtherAudios = (currentId: string) => {
    for (const [id, audio] of audioRefs.current) {
      if (id !== currentId && !audio.paused) audio.pause()
    }
  }

  useEffect(() => {
    if (!confirm) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.story-voice-confirm') || target?.closest('.story-voice-del')) return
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
      <div className="story-voice-history-head">
        <span>配音记录</span>
        <em>{clips.length} 条</em>
      </div>
      <div className="story-voice-history">
        {clips.map((item, index) => {
          const activeItem = item.id === activeId
          const confirming = confirm?.id === item.id
          return (
            <div
              key={item.id}
              className={`story-voice-item${activeItem ? ' is-active' : ''}${confirming ? ' is-confirming' : ''}`}
            >
              <div className="story-voice-item-head">
                <button
                  type="button"
                  className="story-voice-pick"
                  aria-pressed={activeItem}
                  onClick={() => onSelect(activeItem ? '' : item.id)}
                >
                  <span className="story-voice-num">{clips.length - index}</span>
                  <span className="story-voice-meta">
                    <strong>{item.voiceLabel}</strong>
                  </span>
                  {activeItem && <i>当前使用</i>}
                </button>
                <div className="story-voice-actions">
                  <button
                    type="button"
                    className={`story-voice-check${activeItem ? ' is-checked' : ''}`}
                    aria-label={activeItem ? '取消使用这条配音' : '使用这条配音'}
                    aria-pressed={activeItem}
                    title={activeItem ? '取消当前使用' : '设为当前使用'}
                    onClick={() => onSelect(activeItem ? '' : item.id)}
                  >
                    {activeItem && <Icon name="check" size={11} />}
                  </button>
                  <button
                    type="button"
                    className={`story-voice-del${confirming ? ' is-open' : ''}`}
                    aria-label={`删除配音 ${clips.length - index}`}
                    title="删除这条配音"
                    aria-haspopup="dialog"
                    aria-expanded={confirming}
                    onClick={(event) => toggleConfirm(event, item.id)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
              <audio
                key={item.id}
                ref={(el) => {
                  if (el) audioRefs.current.set(item.id, el)
                  else audioRefs.current.delete(item.id)
                }}
                className="story-voice-audio"
                controls
                preload="metadata"
                src={audioUrl(item.ref)}
                onPlay={() => pauseOtherAudios(item.id)}
              />
            </div>
          )
        })}
      </div>
      {confirm && createPortal(
        <div
          className={`story-voice-confirm${confirm.above ? ' is-above' : ''}`}
          style={{ left: confirm.left, top: confirm.top }}
          role="dialog"
          aria-label="确认删除配音"
        >
          <span>删除这条配音？</span>
          <div className="story-voice-confirm-actions">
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
