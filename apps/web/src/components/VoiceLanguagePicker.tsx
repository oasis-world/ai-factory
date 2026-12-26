import { VOICE_LANGUAGES } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'

interface Props {
  language: VoiceLanguage
  onLanguage: (language: VoiceLanguage) => void
  disabled: boolean
  counts?: Partial<Record<VoiceLanguage, number>>
}

/** Six language choices for creating separate timbres. */
export function VoiceLanguagePicker({ language, onLanguage, disabled, counts }: Props) {
  return (
    <div className="vs-field vs-lang-field">
      <div className="vs-field-head">
        <span className="vs-label">音色语种</span>
        <span className="vs-count">分别创作，各自起名</span>
      </div>
      <div className="vs-langs" role="radiogroup" aria-label="音色语种">
        {VOICE_LANGUAGES.map((item) => {
          const count = counts?.[item.id] ?? 0
          return (
            <button
              type="button"
              key={item.id}
              role="radio"
              aria-checked={language === item.id}
              className={`vs-lang${language === item.id ? ' is-active' : ''}`}
              disabled={disabled}
              onClick={() => onLanguage(item.id)}
            >
              <strong>{item.native}</strong>
              <span>{item.label}</span>
              {count > 0 && <em className="vs-lang-count">{count}</em>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
