import { languageOption } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'

/** Small language tag for saved and freshly generated voices. */
export function VoiceLanguageBadge({ language }: { language?: VoiceLanguage }) {
  if (!language) return null
  return (
    <span className={`vs-lang-badge lang-${language}`}>
      {languageOption(language).short}
    </span>
  )
}
