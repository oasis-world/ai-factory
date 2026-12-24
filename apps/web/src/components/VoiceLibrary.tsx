import { audioUrl } from '../lib/comfyAudio'
import { Icon } from './Icon'
import {
  formatVoiceTime, modeIcon, modeLabel, VOICE_MODES, voiceDownloadName,
} from '../lib/voiceStudio'
import type { StudioVoice, VoiceMode } from '../lib/voiceStudio'

interface VoiceLibraryProps {
  voices: StudioVoice[]
  onDelete: (id: string) => void
  onReuse: (voice: StudioVoice) => void
  reusingId?: string
}

/** Saved voice timbres: replay, download, delete, or reuse as a clone reference. */
export function VoiceLibrary({ voices, onDelete, onReuse, reusingId }: VoiceLibraryProps) {
  return (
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
            return (
              <li key={voice.id} className="vs-voice-card">
                <div className="vs-voice-top">
                  <span className={`vs-voice-avatar mode-${voice.mode}`}>
                    <Icon name={modeIcon(voice.mode)} size={15} />
                  </span>
                  <div className="vs-voice-title">
                    <strong>{voice.title}</strong>
                    <span>
                      {modeLabel(voice.mode)} · {voice.engineLabel} · {formatVoiceTime(voice.createdAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="vs-icon-btn"
                    aria-label={`删除音色 ${voice.title}`}
                    title="删除"
                    onClick={() => onDelete(voice.id)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
                {voice.description && <p className="vs-voice-desc">「{voice.description}」</p>}
                <p className="vs-voice-text">{voice.text}</p>
                <audio controls preload="metadata" src={src} />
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
  )
}
