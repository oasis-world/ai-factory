import { useEffect, useRef, useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { claimAudioPlayback } from '../lib/audioPlayback'
import { useImeEnter } from '../lib/ime'
import { Icon } from './Icon'
import { ConfirmPopover } from './ConfirmPopover'
import { useConfirmPopover } from '../lib/useConfirmPopover'
import {
  formatVoiceTime, modeIcon, modeLabel, VOICE_MODES, voiceDownloadName,
} from '../lib/voiceStudio'
import type { StudioVoice, VoiceMode } from '../lib/voiceStudio'

interface VoiceLibraryProps {
  voices: StudioVoice[]
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
  onReuse: (voice: StudioVoice) => void
  reusingId?: string
}

/** Saved voice timbres: replay, download, rename, delete, or reuse as reference. */
export function VoiceLibrary({ voices, onDelete, onRename, onReuse, reusingId }: VoiceLibraryProps) {
  const { confirm, toggle, close } = useConfirmPopover()
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(false)
  const ime = useImeEnter()

  useEffect(() => {
    if (!editingId) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editingId])

  const startEdit = (voice: StudioVoice) => {
    cancelRef.current = false
    setDraft(voice.title)
    setEditingId(voice.id)
  }

  const commitEdit = () => {
    if (!editingId || cancelRef.current) return
    const title = draft.trim()
    if (title) onRename(editingId, title)
    setEditingId('')
  }

  const cancelEdit = () => {
    cancelRef.current = true
    setEditingId('')
  }

  return (
    <>
      <aside className="vs-panel vs-library" aria-label="我的音色库">
        <div className="vs-lib-head">
          <div>
            <h2>我的音色</h2>
            <p>{voices.length ? `${voices.length} 个已保存的声音` : '生成的音色会自动收藏在这里'}</p>
          </div>
          {voices.length > 0 && <span className="vs-count-badge">{voices.length}</span>}
        </div>

        {voices.length ? (
          <>
            <ul className="vs-voice-list">
              {voices.map((voice) => {
                const src = audioUrl(voice.audio)
                const confirming = confirm?.id === voice.id
                const editing = editingId === voice.id
                return (
                  <li key={voice.id} className="vs-voice-card">
                    <div className="vs-voice-top">
                      <span className={`vs-voice-avatar mode-${voice.mode}`}>
                        <Icon name={modeIcon(voice.mode)} size={15} />
                      </span>
                      <div className="vs-voice-title">
                        {editing ? (
                          <input
                            ref={inputRef}
                            className="vs-voice-rename-input"
                            aria-label="音色名称"
                            maxLength={40}
                            value={draft}
                            {...ime.imeProps}
                            onChange={(event) => setDraft(event.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={(event) => {
                              if (ime.imeConsumesEnter(event)) return
                              if (event.key === 'Enter') {
                                event.preventDefault()
                                commitEdit()
                              } else if (event.key === 'Escape') {
                                event.preventDefault()
                                cancelEdit()
                              }
                            }}
                          />
                        ) : (
                          <strong title={voice.title}>{voice.title}</strong>
                        )}
                        <span>
                          {modeLabel(voice.mode)} · {voice.engineLabel} · {formatVoiceTime(voice.createdAt)}
                        </span>
                      </div>
                      <div className="vs-voice-actions">
                        <button
                          type="button"
                          className="vs-icon-btn"
                          aria-label={`重命名音色 ${voice.title}`}
                          title="改名"
                          disabled={editing}
                          onClick={() => startEdit(voice)}
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          className={`vs-icon-btn confirm-trigger${confirming ? ' is-open' : ''}`}
                          aria-label={`删除音色 ${voice.title}`}
                          title="删除"
                          aria-haspopup="dialog"
                          aria-expanded={confirming}
                          onClick={(event) => toggle(event, voice.id)}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                    {voice.description && <p className="vs-voice-desc">「{voice.description}」</p>}
                    <p className="vs-voice-text">{voice.text}</p>
                    <audio
                      controls
                      preload="metadata"
                      src={src}
                      onPlay={(event) => claimAudioPlayback(event.currentTarget)}
                    />
                    <div className="vs-voice-foot">
                      <button
                        type="button"
                        className="vs-text-btn"
                        disabled={reusingId === voice.id}
                        onClick={() => onReuse(voice)}
                      >
                        <Icon name="copy" size={13} />
                        {reusingId === voice.id ? '读取中…' : '用作克隆参考'}
                      </button>
                      <a className="vs-text-btn" href={src} download={voiceDownloadName(voice)}>
                        <Icon name="download" size={13} /> 下载
                      </a>
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="vs-lib-note">音色记录保存在浏览器，音频文件保存在本机 ComfyUI 输出目录。</p>
          </>
        ) : (
          <div className="vs-lib-empty">
            <span className="vs-lib-empty-icon"><Icon name="wave" size={28} /></span>
            <strong>还没有收藏的音色</strong>
            <p>在左侧描述一个声音、克隆一段参考音频，或挑一个内置真人音色，生成后会出现在这里。</p>
            <div className="vs-lib-modes" aria-hidden="true">
              {VOICE_MODES.map((mode: { id: VoiceMode; label: string }) => (
                <span key={mode.id}>{mode.label}</span>
              ))}
            </div>
          </div>
        )}
      </aside>
      <ConfirmPopover
        state={confirm}
        message="删除这个音色？"
        onCancel={close}
        onConfirm={(id) => {
          if (editingId === id) setEditingId('')
          close()
          onDelete(id)
        }}
      />
    </>
  )
}
