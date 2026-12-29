import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { claimAudioPlayback } from '../lib/audioPlayback'
import { Icon } from './Icon'
import { ConfirmPopover } from './ConfirmPopover'
import { VoiceLanguageBadge } from './VoiceLanguageBadge'
import { VoiceRenameInput } from './VoiceRenameInput'
import { VoiceLibraryFilter, type VoiceFilter } from './VoiceLibraryFilter'
export type { VoiceFilter } from './VoiceLibraryFilter'
import { voiceLanguageOf, type VoiceLanguage } from '../lib/voiceLanguages'
import { useConfirmPopover } from '../lib/useConfirmPopover'
import {
  formatVoiceTime, modeIcon, modeLabel, VOICE_MODES, voiceDownloadName,
  type StudioVoice, type VoiceMode,
} from '../lib/voiceStudio'

interface VoiceLibraryProps {
  voices: StudioVoice[]
  onDelete: (id: string) => void
  onDeleteAll: () => void
  onRename: (id: string, title: string) => void
  onShuffleTitle: (id: string) => void
  onReuse: (voice: StudioVoice) => void
  reusingId?: string
  filter: VoiceFilter
  onFilter: (filter: VoiceFilter) => void
}

/** Saved voice timbres: replay, download, rename, delete, or reuse as reference. */
export function VoiceLibrary({
  voices, onDelete, onDeleteAll, onRename, onShuffleTitle, onReuse, reusingId, filter, onFilter,
}: VoiceLibraryProps) {
  const { confirm, toggle, close } = useConfirmPopover()
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState('')

  const counts = voices.reduce<Partial<Record<VoiceLanguage, number>>>((acc, voice) => {
    const id = voiceLanguageOf(voice.language)
    acc[id] = (acc[id] ?? 0) + 1
    return acc
  }, {})
  const visible = filter === 'all'
    ? voices : voices.filter((voice) => voiceLanguageOf(voice.language) === filter)

  const startEdit = (voice: StudioVoice) => { setDraft(voice.title); setEditingId(voice.id) }

  const commitEdit = () => {
    const title = draft.trim()
    if (title) onRename(editingId, title)
    setEditingId('')
  }

  return (
    <>
      <aside className="vs-panel vs-library" aria-label="我的音色库">
        <div className="vs-lib-head">
          <div>
            <h2>我的音色</h2>
            <p>{voices.length ? `${voices.length} 个已保存的声音` : '试听通过后点「通过」收藏在这里'}</p>
          </div>
          <div className="vs-lib-head-actions">
            {voices.length > 0 && <span className="vs-count-badge">{voices.length}</span>}
            {voices.length > 0 && (
              <button type="button" className="vs-lib-clear-btn confirm-trigger" onClick={(e) => toggle(e, 'ALL')}>
                <Icon name="trash" size={13} /> 清空全部
              </button>
            )}
          </div>
        </div>

        {voices.length ? (
          <>
            <VoiceLibraryFilter
              filter={filter}
              onChange={onFilter}
              counts={counts}
              total={voices.length}
            />
            {visible.length === 0 ? (
              <p className="vs-lib-filter-empty">这个语种还没有音色，去左边创作一个吧。</p>
            ) : (
            <ul className="vs-voice-list">
              {visible.map((voice) => {
                const src = audioUrl(voice.audio)
                const editing = editingId === voice.id
                return (
                  <li key={voice.id} className="vs-voice-card">
                    <div className="vs-voice-top">
                      <span className={`vs-voice-avatar mode-${voice.mode}`}>
                        <Icon name={modeIcon(voice.mode)} size={15} />
                      </span>
                      <div className="vs-voice-title">
                        {editing ? (
                          <VoiceRenameInput
                            value={draft}
                            onChange={setDraft}
                            onCommit={commitEdit}
                            onCancel={() => setEditingId('')}
                          />
                        ) : (
                          <strong title={voice.title}>{voice.title}</strong>
                        )}
                        <span className="vs-voice-meta">
                          <VoiceLanguageBadge language={voiceLanguageOf(voice.language)} />
                          {modeLabel(voice.mode)} · {voice.engineLabel} · {formatVoiceTime(voice.createdAt)}
                        </span>
                      </div>
                      <div className="vs-voice-actions">
                        <button
                          type="button"
                          className="vs-icon-btn"
                          aria-label={`换一个音色名字 ${voice.title}`}
                          title="换一个名字"
                          disabled={editing}
                          onClick={() => onShuffleTitle(voice.id)}
                        >
                          <Icon name="refresh" size={14} />
                        </button>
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
                          className={`vs-icon-btn confirm-trigger${confirm?.id === voice.id ? ' is-open' : ''}`}
                          aria-label={`删除音色 ${voice.title}`}
                          title="删除"
                          aria-haspopup="dialog"
                          aria-expanded={confirm?.id === voice.id}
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
            )}
            <p className="vs-lib-note">音色记录保存在浏览器 IndexedDB，通过后同步到云端 Supabase，改名会同步云端表，删除时一并移除云端记录与音频；本机 ComfyUI 输出目录的原始文件不受影响。</p>
          </>
        ) : (
          <div className="vs-lib-empty">
            <span className="vs-lib-empty-icon"><Icon name="wave" size={28} /></span>
            <strong>还没有收藏的音色</strong>
            <p>在左侧描述一个声音、克隆一段参考音频，或挑一个内置真人音色，试听后点「通过」就会出现在这里。</p>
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
        message={confirm?.id === 'ALL' ? `删除全部 ${voices.length} 个音色？` : '删除这个音色？'}
        confirmLabel={confirm?.id === 'ALL' ? '全部删除' : '删除'}
        onCancel={close}
        onConfirm={(id) => {
          if (id === 'ALL') { setEditingId(''); onDeleteAll() }
          else { if (editingId === id) setEditingId(''); onDelete(id) }
          close()
        }}
      />
    </>
  )
}
