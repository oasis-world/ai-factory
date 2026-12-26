import { audioUrl } from '../lib/comfyAudio'
import {
  VOICE_LANGUAGES, languageOption, voiceLanguageOf,
} from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { modeLabel } from '../lib/voiceStudio'
import type { StudioVoice } from '../lib/voiceStudio'
import { Icon } from './Icon'

interface Props {
  language: VoiceLanguage
  onLanguage: (language: VoiceLanguage) => void
  voices: StudioVoice[]
  selectedVoiceId: string
  onSelectVoice: (id: string) => void
  disabled: boolean
  onGoVoiceStudio?: () => void
}

/** Card 03: pick a narration language and one of that language's crafted voices. */
export function StoryBookLanguagePicker({
  language, onLanguage, voices, selectedVoiceId, onSelectVoice, disabled, onGoVoiceStudio,
}: Props) {
  const counts = voices.reduce<Partial<Record<VoiceLanguage, number>>>((acc, voice) => {
    const id = voiceLanguageOf(voice.language)
    acc[id] = (acc[id] ?? 0) + 1
    return acc
  }, {})
  const available = voices.filter((voice) => voiceLanguageOf(voice.language) === language)
  const selected = available.find((item) => item.id === selectedVoiceId) ?? available[0]

  return (
    <>
      <div className="story-lang-pills" role="radiogroup" aria-label="故事书语种">
        {VOICE_LANGUAGES.map((item) => (
          <button
            type="button"
            key={item.id}
            role="radio"
            aria-checked={language === item.id}
            className={`story-lang-pill${language === item.id ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => onLanguage(item.id)}
          >
            {item.short}
            {!!counts[item.id] && <em>{counts[item.id]}</em>}
          </button>
        ))}
      </div>
      {available.length ? (
        <>
          <label className="story-field">
            <span>{languageOption(language).label} · 选择音色</span>
            <select
              className="story-select"
              aria-label="选择这个语种的音色"
              value={selected?.id ?? ''}
              disabled={disabled}
              onChange={(event) => onSelectVoice(event.target.value)}
            >
              {available.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {modeLabel(item.mode)}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <audio
              className="story-audio-preview"
              controls
              preload="metadata"
              src={audioUrl(selected.audio)}
            />
          )}
        </>
      ) : (
        <div className="story-lang-empty">
          <p className="story-notice">
            还没有{languageOption(language).label}的音色。去「创作音色」做并保存一个，回来即可生成这个语种的有声故事书。
          </p>
          {onGoVoiceStudio && (
            <button type="button" className="story-text-btn" onClick={onGoVoiceStudio}>
              去创作音色 <Icon name="arrow" size={12} />
            </button>
          )}
        </div>
      )}
    </>
  )
}
