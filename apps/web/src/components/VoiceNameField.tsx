import { languageOption } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { Icon } from './Icon'
import { ClearableInput } from './VoiceTextInputs'

interface Props {
  language: VoiceLanguage
  name: string
  onName: (value: string) => void
  onShuffle: () => void
  disabled: boolean
  onEnter?: () => void
  generateLabel: string
  generating: boolean
  canGenerate: boolean
  onGenerate: () => void
  onStop: () => void
}

/** Memorable, language-matched name picker with reroll and inline generate button. */
export function VoiceNameField({
  language, name, onName, onShuffle, disabled, onEnter,
  generateLabel, generating, canGenerate, onGenerate, onStop,
}: Props) {
  return (
    <div className="vs-field vs-name-field">
      <div className="vs-field-head">
        <span className="vs-label">音色名字</span>
        <span className="vs-count">{languageOption(language).label} · 短一点，更好记</span>
      </div>
      <div className="vs-name-row">
        <ClearableInput
          ariaLabel="音色名字"
          value={name}
          onChange={onName}
          onEnter={onEnter}
          disabled={disabled}
          maxLength={24}
          placeholder="留空会自动起一个"
        />
        <button
          type="button"
          className="vs-name-shuffle"
          disabled={disabled}
          title="换一个名字"
          aria-label="换一个音色名字"
          onClick={onShuffle}
        >
          <Icon name="refresh" size={14} /> 换一个
        </button>
        <button
          type="button"
          className="vs-generate-btn"
          disabled={!canGenerate || generating}
          onClick={onGenerate}
        >
          <Icon name={generating ? 'wave' : 'spark'} size={15} />
          {generateLabel}
        </button>
        {generating && (
          <button
            type="button"
            className="vs-stop-btn"
            aria-label="停止生成"
            title="停止生成"
            onClick={onStop}
          >
            <Icon name="stop" size={15} />
          </button>
        )}
      </div>
    </div>
  )
}
