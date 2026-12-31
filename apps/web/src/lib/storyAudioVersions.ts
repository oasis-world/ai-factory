import { languageShort, voiceLanguageOf } from './voiceLanguages'
import type { StoryAudioClip, StoryAudioVersion } from './storyTypes'

export function toAudioVersion(clip: StoryAudioClip): StoryAudioVersion {
  return {
    id: clip.id,
    language: clip.language,
    audio: clip.ref,
    text: clip.text,
    voiceLabel: clip.voiceLabel,
    audioFormat: clip.audioFormat,
    narrationOptions: clip.narrationOptions,
    rating: clip.rating,
  }
}

/** Short label for a language switcher pill. */
export function versionShortLabel(version: StoryAudioVersion): string {
  if (version.language) return languageShort(version.language) || '普通话'
  const label = version.voiceLabel
  return label.length > 8 ? `${label.slice(0, 8)}…` : label || '默认'
}

export function languageOfVersion(version: StoryAudioVersion) {
  return voiceLanguageOf(version.language)
}

/** Display the crafted voice's memorable name (e.g. 「清禾」) on version buttons. */
export function versionVoiceName(version: StoryAudioVersion): string {
  const label = version.voiceLabel.trim()
  const studio = label.replace(/^我的音色\s*·\s*/, '').trim()
  return studio !== label ? studio : (label || '默认音色')
}
