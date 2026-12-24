import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { imageUrl } from '../lib/comfyClient'
import { isPlayableVideo } from '../lib/comfyVideo'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import type { StoryVoiceState } from '../lib/useStoryVoice'
import type { StoryMuxState } from '../lib/useStoryMux'
import type { StoryVideoState } from '../lib/useStoryVideo'

interface Props {
  video: StoryVideoState
  voice: StoryVoiceState
  mux: StoryMuxState
  online: boolean
}

/** Step 05: merge the chosen clip and narration into the final deliverable. */
export function StoryFinalSection({ video, voice, mux, online }: Props) {
  const [loopVideo, setLoopVideo] = useState(true)
  const clip = video.activeClip
  const audio = voice.activeClip
  const finalClip = mux.finalClip
  const ready = !!clip && !!audio && online && !mux.busy

  return (
    <StoryCard
      cardId="final"
      domId="story-final"
      step="05"
      title="合成成品"
      hint="把风格图生成的视频与文字配音合并在一起，就得到最终的成品短片，可直接预览和下载。"
      className="story-final-card"
    >
      <div className="story-final-inputs">
        <div className="story-final-tile">
          <span className="story-tile-label"><Icon name="clapper" size={14} /> 视频素材</span>
          {clip ? (
            <>
              {isPlayableVideo(clip.ref.filename) ? (
                <video src={imageUrl(clip.ref)} controls playsInline muted preload="metadata" />
              ) : (
                <img src={imageUrl(clip.ref)} alt="视频素材" />
              )}
              <strong>{clip.label}</strong>
              <span>{clip.width}×{clip.height} · {clip.durationSec}s</span>
            </>
          ) : (
            <div className="story-tile-empty">还没有视频，请先完成第 03 步。</div>
          )}
        </div>
        <div className="story-final-tile">
          <span className="story-tile-label"><Icon name="voice" size={14} /> 旁白音频</span>
          {audio ? (
            <>
              <audio controls preload="metadata" src={audioUrl(audio.ref)} />
              <strong>{audio.voiceLabel}</strong>
              <span>{audio.text.slice(0, 54)}{audio.text.length > 54 ? '…' : ''}</span>
            </>
          ) : (
            <div className="story-tile-empty">还没有配音，请先完成第 04 步。</div>
          )}
        </div>
      </div>

      <div className="story-merge-controls">
        <label className="story-check">
          <input
            type="checkbox"
            checked={loopVideo}
            disabled={mux.busy}
            onChange={(event) => setLoopVideo(event.target.checked)}
          />
          循环视频画面以匹配旁白长度（视频比音频短时自动循环）
        </label>
        <div className="story-action-row">
          <button
            type="button"
            className="story-btn primary wide"
            disabled={!ready}
            onClick={() => {
              if (!clip || !audio) return
              void mux.merge(clip, audio, loopVideo)
            }}
          >
            {mux.busy ? <StorySpinner size={14} light /> : <Icon name="spark" size={15} />}
            {mux.busy ? '正在合并音视频…' : finalClip ? '重新合并生成成品' : '合并音频与视频，生成成品'}
          </button>
          {mux.busy && (
            <button
              type="button"
              className="story-icon-btn danger"
              aria-label="停止合并"
              title="停止合并"
              onClick={mux.stop}
            >
              <Icon name="stop" size={14} />
            </button>
          )}
        </div>
        {!online && <p className="story-notice">连接不到本机 ComfyUI，暂时无法合并音视频。</p>}
        {mux.error && <p className="story-error" role="alert">{mux.error}</p>}
        {mux.busy && mux.progress && (
          <StoryProgressBar label="正在合并音视频…" progress={mux.progress} onStop={mux.stop} />
        )}
      </div>

      {finalClip && (
        <div className="story-final-result">
          <div className="story-final-badge"><Icon name="check" size={13} /> 最终成品</div>
          <div className="story-video-frame final">
            <video key={finalClip.id} src={imageUrl(finalClip.ref)} controls playsInline preload="metadata" />
          </div>
          <div className="story-final-meta">
            <div>
              <strong>{finalClip.videoLabel}</strong>
              <span>配音：{finalClip.audioLabel} · {finalClip.loopVideo ? '画面循环匹配旁白' : '原始时长'}</span>
            </div>
            <a
              className="story-btn soft"
              href={imageUrl(finalClip.ref)}
              download={finalClip.ref.filename}
            >
              <Icon name="download" size={14} /> 下载成品视频
            </a>
          </div>
        </div>
      )}
    </StoryCard>
  )
}
