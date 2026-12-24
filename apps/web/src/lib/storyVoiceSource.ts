import type { StudioVoice } from './voiceStudio'
import type { StoryVoiceSource } from './useStoryVoice'

export type VoiceKind = 'preset' | 'design' | 'studio'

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
