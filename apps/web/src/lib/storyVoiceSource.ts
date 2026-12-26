import type { StudioVoice } from './voiceStudio'

export type VoiceKind = 'preset' | 'design' | 'studio'

export type StoryVoiceSource =
  | { kind: 'preset'; speaker: string; instruct: string }
  | { kind: 'design'; description: string }
  | { kind: 'studio'; voice: StudioVoice }

export function studioVoiceSource(
  kind: VoiceKind,
  speaker: string,
  instruct: string,
  description: string,
  selectedStudio: StudioVoice | undefined,
): StoryVoiceSource | null {
  if (kind === 'preset') return speaker ? { kind: 'preset', speaker, instruct } : null
  if (kind === 'design') {
    return description.trim() ? { kind: 'design', description } : null
  }
  return selectedStudio ? { kind: 'studio', voice: selectedStudio } : null
}
