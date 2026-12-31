import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { ensureVoiceAnchor } from '../lib/storyVoiceAnchor'
import type { StudioVoice, StudioWorkflow } from '../lib/voiceStudio'
import { Icon } from './Icon'
import { StorySpinner } from './StoryLoader'

interface Props {
  voice: StudioVoice
  workflow: StudioWorkflow
  disabled?: boolean
  onUpdated: (voice: StudioVoice) => void
}

/** One approved article-prose anchor take ("定妆音") reused as the fixed long-form reference. */
export function StoryAnchorField({ voice, workflow, disabled, onUpdated }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async () => {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      onUpdated(await ensureVoiceAnchor(voice, workflow))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="story-anchor-field">
      <div className="story-anchor-head">
        <span className="story-anchor-note">
          长文定妆音：{voice.anchorRef
            ? `已生成${voice.anchorEngine ? `（${voice.anchorEngine}）` : ''}，全文分段都以它为固定参考`
            : '未生成 · 先用当前音色读一段文章旁白，作为全文固定参考（约 15 秒）'}
        </span>
        <button
          type="button"
          className="story-btn ghost small story-anchor-btn"
          disabled={busy || disabled}
          onClick={() => void run()}
        >
          {busy ? <StorySpinner size={13} /> : <Icon name="wave" size={13} />}
          {busy ? '正在生成定妆音…' : voice.anchorRef ? '重新生成定妆音' : '生成定妆音'}
        </button>
      </div>
      {voice.anchorRef && (
        <audio className="story-audio-preview" controls preload="metadata" src={audioUrl(voice.anchorRef)} />
      )}
      {error && <p className="story-error" role="alert">{error}</p>}
    </div>
  )
}
