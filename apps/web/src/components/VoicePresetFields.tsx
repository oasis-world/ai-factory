import { QWEN_SPEAKERS } from '../lib/comicVoiceTypes'
import { PRESET_INSTRUCTIONS } from '../lib/voiceStudio'
import { ClearableInput } from './VoiceTextInputs'

interface Props {
  speaker: string
  onSpeaker: (value: string) => void
  instruction: string
  onInstruction: (value: string) => void
  disabled: boolean
}

const SPEAKERS = QWEN_SPEAKERS.map((item) => {
  const [, ...rest] = item.label.split(' · ')
  const raw = rest.join(' · ')
  const lang = raw.match(/（(.*?)）/)?.[1] ?? ''
  return { id: item.id, tone: raw.replace(/（.*?）/g, ''), lang }
})

/** Qwen3-TTS CustomVoice: pick one of 9 built-in speakers plus a style hint. */
export function VoicePresetFields({
  speaker, onSpeaker, instruction, onInstruction, disabled,
}: Props) {
  return (
    <>
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">选择音色</span>
          <span className="vs-count">Qwen3-TTS MLX 内置真人音色</span>
        </div>
        <div className="vs-speakers" role="radiogroup" aria-label="预设音色">
          {SPEAKERS.map((item) => (
            <button
              type="button"
              key={item.id}
              role="radio"
              aria-checked={speaker === item.id}
              className={`vs-speaker${speaker === item.id ? ' is-active' : ''}`}
              disabled={disabled}
              onClick={() => onSpeaker(item.id)}
            >
              <strong>{item.tone}</strong>
              <span>{item.id}{item.lang ? ` · ${item.lang}` : ''}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">风格指令<span className="vs-optional">可选</span></span>
        </div>
        <ClearableInput
          ariaLabel="风格指令"
          value={instruction}
          onChange={onInstruction}
          disabled={disabled}
          placeholder="例如：语气轻快一点，带一点笑意"
        />
        <div className="vs-chips">
          {PRESET_INSTRUCTIONS.map((text) => (
            <button
              type="button"
              key={text}
              className={`vs-chip${instruction === text ? ' is-active' : ''}`}
              disabled={disabled}
              onClick={() => onInstruction(text)}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
