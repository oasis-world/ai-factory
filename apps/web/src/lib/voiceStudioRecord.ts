import { QWEN_SPEAKERS } from './comicVoiceTypes'
import { persistReferenceClip } from './voiceStudio'
import type { StudioVoice, VoiceMode } from './voiceStudio'
import type { StudioRunResult } from './voiceStudioRun'
import type { VoiceLanguage } from './voiceLanguages'

export interface BuildVoiceArgs {
  title: string
  language: VoiceLanguage
  mode: VoiceMode
  engineLabel: string
  workflowName: string
  description: string
  text: string
  speaker: string
  instruction: string
  cloneStyle: string
  referenceName?: string
  referenceFile?: File
  referenceText?: string
  result: StudioRunResult
}

/** Build the saved Voice Studio record from one synthesis run. */
export async function buildStudioVoice(args: BuildVoiceArgs): Promise<StudioVoice> {
  const { language, mode, speaker, referenceName, referenceFile, referenceText, result } = args
  const referenceRef = mode === 'clone' && referenceFile
    ? await persistReferenceClip(referenceFile) : undefined
  const speakerInfo = QWEN_SPEAKERS.find((item) => item.id === speaker)
  const descUsed = mode === 'design' ? args.description.trim()
    : mode === 'clone' ? args.cloneStyle.trim()
      : args.instruction.trim()

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: args.title,
    language, mode,
    engineLabel: args.engineLabel,
    workflowName: args.workflowName,
    description: descUsed, text: args.text.trim(),
    speaker: mode === 'preset' ? speaker : undefined,
    speakerLabel: mode === 'preset'
      ? (speakerInfo?.label ?? (args.instruction.trim() || undefined))
      : undefined,
    referenceName: mode === 'clone' ? referenceName : undefined,
    referenceRef: mode === 'clone' ? referenceRef : undefined,
    referenceText: mode === 'clone' ? referenceText?.trim() || undefined : undefined,
    audio: result.audio, seed: result.seed,
    createdAt: Date.now(),
    durationMs: result.durationMs,
  }
}
