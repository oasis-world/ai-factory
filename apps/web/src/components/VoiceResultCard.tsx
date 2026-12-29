import { audioUrl } from '../lib/comfyAudio'
import { claimAudioPlayback } from '../lib/audioPlayback'
import { Icon } from './Icon'
import { VoiceLanguageBadge } from './VoiceLanguageBadge'
import { modeLabel, voiceDownloadName } from '../lib/voiceStudio'
import type { StudioVoice } from '../lib/voiceStudio'

interface Props {
  voice: StudioVoice
  pending?: boolean
  onApprove?: () => void
  onReject?: () => void
  cloudUploading?: boolean
  cloudNote?: string
  cloudError?: string
  onRetryCloud?: () => void
}

/** Freshly generated clip: immediate audition plus approve / download actions. */
export function VoiceResultCard({
  voice, pending, onApprove, onReject, cloudUploading, cloudNote, cloudError, onRetryCloud,
}: Props) {
  const src = audioUrl(voice.audio)
  return (
    <article className="vs-latest" aria-label="最新生成的音色">
      <div className="vs-latest-head">
        <span className="vs-latest-badge">
          <Icon name="wave" size={13} /> {pending ? '待确认音色' : '最新作品'}
        </span>
        <span className="vs-latest-meta">
          <VoiceLanguageBadge language={voice.language} />
          {modeLabel(voice.mode)} · {voice.engineLabel}
        </span>
      </div>
      <div className="vs-latest-main">
        <span className={`vs-voice-avatar mode-${voice.mode}`}>
          <Icon name="voice" size={16} />
        </span>
        <div className="vs-latest-info">
          <strong>{voice.title}</strong>
          <span>{voice.text}</span>
        </div>
      </div>
      <audio
        key={voice.id}
        controls
        autoPlay
        preload="metadata"
        src={src}
        onPlay={(event) => claimAudioPlayback(event.currentTarget)}
      />
      <div className="vs-latest-foot">
        {pending ? (
          <>
            <span>试听满意后点「通过」保存到本地并同步云端</span>
            <div className="vs-latest-actions">
              <button type="button" className="vs-text-btn" onClick={onReject}>放弃</button>
              <button type="button" className="vs-approve-btn" onClick={onApprove}>
                <Icon name="check" size={14} /> 通过
              </button>
            </div>
          </>
        ) : (
          <span>已保存到我的音色库</span>
        )}
        <a className="vs-text-btn" href={src} download={voiceDownloadName(voice)}>
          <Icon name="download" size={14} /> 下载音频
        </a>
      </div>
      {!pending && (cloudUploading || cloudNote || cloudError) && (
        <div className={`vs-cloud-status${cloudError ? ' is-error' : ''}`}
          role={cloudError ? 'alert' : 'status'}>
          <Icon name={cloudUploading ? 'upload' : cloudError ? 'info' : 'check'} size={13} />
          <span>{cloudUploading ? '正在同步到云端…' : cloudError || cloudNote}</span>
          {cloudError && onRetryCloud && (
            <button type="button" className="vs-text-btn vs-cloud-retry" onClick={onRetryCloud}>
              <Icon name="refresh" size={13} /> 重试上传云端
            </button>
          )}
        </div>
      )}
    </article>
  )
}
