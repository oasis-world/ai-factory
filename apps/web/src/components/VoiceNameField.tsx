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
}

/** Memorable, language-matched name picker with one-tap reroll. */
export function VoiceNameField({
  language, name, onName, onShuffle, disabled, onEnter,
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
      </div>
    </div>
  )
}
