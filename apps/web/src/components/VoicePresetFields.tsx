import { PRESET_INSTRUCTIONS } from '../lib/voiceStudio'
import type { StudioEngine } from '../lib/voiceStudioEngines'
import { languageOption, speakersForLanguage } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { EnginePresetFields } from './EnginePresetFields'
import { ClearableInput } from './VoiceTextInputs'

interface Props {
  engine?: StudioEngine
  language: VoiceLanguage
  speaker: string
  onSpeaker: (value: string) => void
  instruction: string
  onInstruction: (value: string) => void
  disabled: boolean
}

function speakerTone(label: string): { tone: string; lang: string } {
  const [, ...rest] = label.split(' · ')
  const raw = rest.join(' · ')
  return { tone: raw.replace(/（.*?）/g, ''), lang: raw.match(/（(.*?)）/)?.[1] ?? '' }
}

/** Qwen3-TTS CustomVoice: built-in speakers filtered to the chosen language. */
export function VoicePresetFields({
  engine, language, speaker, onSpeaker, instruction, onInstruction, disabled,
}: Props) {
  if (engine === 'caramel2' || engine === 'kokoro' || engine === 'ming3') {
    return (
      <EnginePresetFields
        engine={engine}
        language={language}
        speaker={speaker}
        onSpeaker={onSpeaker}
        instruction={instruction}
        onInstruction={onInstruction}
        disabled={disabled}
      />
    )
  }
  const speakers = speakersForLanguage(language).map((item) => ({
    id: item.id, ...speakerTone(item.label),
  }))

  return (
    <>
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">选择音色</span>
          <span className="vs-count">{languageOption(language).label} · 内置真人音色</span>
        </div>
        {speakers.length ? (
          <div className="vs-speakers" role="radiogroup" aria-label="预设音色">
            {speakers.map((item) => (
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
        ) : (
          <p className="vs-notice">
            {languageOption(language).label}暂无内置预设音色，请切到「描述造声」或「参考克隆」来创作这个语种的音色。
          </p>
        )}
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
