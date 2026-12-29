import type { ReactNode } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { QWEN_SPEAKERS, VOICE_DESCRIPTIONS } from '../lib/comicVoiceTypes'
import { modeLabel } from '../lib/voiceStudio'
import { languageShort } from '../lib/voiceLanguages'
import type { StudioVoice } from '../lib/voiceStudio'
import { StoryClearableInput } from './StoryField'
import { StoryExpressiveToggle } from './StoryExpressiveToggle'
import type { VoiceKind } from '../lib/storyVoiceSource'

const KINDS: Array<{ id: VoiceKind; label: string; hint: string }> = [
  { id: 'preset', label: '预设音色', hint: 'Qwen3-TTS MLX 内置真人音色' },
  { id: 'design', label: '描述造声', hint: '用一句话描述想要的声音' },
  { id: 'studio', label: '我的音色', hint: '用保存的音频复刻同一音色' },
]

export interface VoiceFieldsState {
  kind: VoiceKind
  onKind: (kind: VoiceKind) => void
  speaker: string
  onSpeaker: (value: string) => void
  instruct: string
  onInstruct: (value: string) => void
  description: string
  onDescription: (value: string) => void
  studioVoices: StudioVoice[]
  studioVoiceId: string
  onStudioVoice: (value: string) => void
  selectedStudio: StudioVoice | undefined
  expressive: boolean
  onExpressive: (value: boolean) => void
  /** Workflow picker (if any) rendered right under the three source tabs. */
  workflowSlot?: ReactNode
}

/** Voice source tabs + the mode-specific controls (preset / design / my voices). */
export function StoryVoiceFields({
  kind, onKind, speaker, onSpeaker, instruct, onInstruct, description, onDescription,
  studioVoices, studioVoiceId, onStudioVoice, selectedStudio,
  expressive, onExpressive, workflowSlot, hideExpressive, disabled,
}: VoiceFieldsState & { disabled: boolean; hideExpressive?: boolean }) {
  return (
    <>
      <div className="story-voice-tabs" role="group" aria-label="音色来源">
        {KINDS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`story-voice-tab${kind === item.id ? ' is-active' : ''}`}
            aria-pressed={kind === item.id}
            disabled={disabled}
            onClick={() => onKind(item.id)}
          >
            <strong>{item.label}</strong>
            <span>{item.hint}</span>
          </button>
        ))}
      </div>

      {workflowSlot}

      {kind === 'preset' && (
        <div className="story-voice-panel">
          <label className="story-field">
            <span>预设音色（Qwen3-TTS MLX CustomVoice）</span>
            <select
              className="story-select"
              aria-label="预设音色"
              value={speaker}
              disabled={disabled}
              onChange={(event) => onSpeaker(event.target.value)}
            >
              {QWEN_SPEAKERS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="story-field">
            <span>语气指令<span className="story-optional">可选</span></span>
            <StoryClearableInput
              ariaLabel="语气指令"
              value={instruct}
              onChange={onInstruct}
              disabled={disabled}
              placeholder="例如：温柔亲切，语速稍慢（仅 Qwen3-TTS MLX CustomVoice 生效）"
            />
          </label>
        </div>
      )}

      {kind === 'design' && (
        <div className="story-voice-panel">
          <label className="story-field">
            <span>声音灵感</span>
            <select
              className="story-select"
              aria-label="声音灵感"
              value={VOICE_DESCRIPTIONS.find((item) => item.description === description)?.id ?? ''}
              disabled={disabled}
              onChange={(event) => {
                const preset = VOICE_DESCRIPTIONS.find((item) => item.id === event.target.value)
                if (preset) onDescription(preset.description)
              }}
            >
              <option value="">自定义（写在下方）</option>
              {VOICE_DESCRIPTIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="story-field">
            <span>音色描述</span>
            <StoryClearableInput
              ariaLabel="音色描述"
              value={description}
              onChange={onDescription}
              disabled={disabled}
              placeholder="例如：三十岁左右的磁性男声，语速偏慢，像深夜电台主播"
            />
          </label>
        </div>
      )}

      {kind === 'studio' && (
        <div className="story-voice-panel">
          {studioVoices.length === 0 ? (
            <p className="story-notice">
              还没有自己的音色。可以去顶部「创作音色」标签页制作，生成后的音色会自动出现在这里。
            </p>
          ) : (
            <>
              <label className="story-field">
                <span>选择我的音色</span>
                <select
                  className="story-select"
                  aria-label="我的音色"
                  value={selectedStudio?.id ?? studioVoiceId}
                  disabled={disabled}
                  onChange={(event) => onStudioVoice(event.target.value)}
                >
                  {studioVoices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}{languageShort(item.language) ? ` · ${languageShort(item.language)}` : ''} · {modeLabel(item.mode)} · {item.engineLabel}
                    </option>
                  ))}
                </select>
              </label>
              {selectedStudio && (
                <audio
                  className="story-audio-preview"
                  controls
                  preload="metadata"
                  src={audioUrl(selectedStudio.audio)}
                />
              )}
            </>
          )}
        </div>
      )}

      {!hideExpressive && (
        <StoryExpressiveToggle
          checked={expressive}
          onChange={onExpressive}
          disabled={disabled}
        />
      )}
    </>
  )
}
