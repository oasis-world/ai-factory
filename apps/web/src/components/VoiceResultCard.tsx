import { audioUrl } from '../lib/comfyAudio'
import { claimAudioPlayback } from '../lib/audioPlayback'
import { Icon } from './Icon'
import { VoiceLanguageBadge } from './VoiceLanguageBadge'
import { modeLabel, voiceDownloadName } from '../lib/voiceStudio'
import type { StudioVoice } from '../lib/voiceStudio'

/** Freshly generated clip: immediate audition plus a download shortcut. */
export function VoiceResultCard({ voice }: { voice: StudioVoice }) {
  const src = audioUrl(voice.audio)
  return (
    <article className="vs-latest" aria-label="最新生成的音色">
      <div className="vs-latest-head">
        <span className="vs-latest-badge">
          <Icon name="wave" size={13} /> 最新作品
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
        <span>已自动保存到我的音色库</span>
        <a className="vs-text-btn" href={src} download={voiceDownloadName(voice)}>
          <Icon name="download" size={14} /> 下载音频
        </a>
      </div>
    </article>
  )
}
