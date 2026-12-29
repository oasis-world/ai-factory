/** Turn an approved timbre into a fixed Voice Identity for long-form Story narration. */

import { audioUrl } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import type { StudioVoice, StudioWorkflow } from './voiceStudio'
import type { VoiceIdentity } from './audioStudioTypes'

/** Engineering-grade clone workflows offered for long narration, fastest first. */
export function longFormWorkflows(workflows: StudioWorkflow[]): StudioWorkflow[] {
  const order = ['qwen3', 'voxcpm2']
  return workflows
    .filter((item) => item.mode === 'clone' && order.includes(item.engine))
    .sort((a, b) => order.indexOf(a.engine) - order.indexOf(b.engine))
}

/** Lock one reference clip + transcript + seed for every segment of a long story. */
export async function identityFromStudioVoice(
  voice: StudioVoice, workflow: StudioWorkflow, languageOverride?: string,
): Promise<VoiceIdentity> {
  const ref = voice.referenceRef ?? voice.audio
  const response = await fetch(audioUrl(ref))
  if (!response.ok) throw new Error('读取音色参考音频失败，请确认 ComfyUI 仍在运行。')
  const ext = ref.filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'wav'
  const referenceFile = await uploadMediaFile(await response.blob(), `ai-factory-story-identity-${Date.now()}.${ext}`)
  const referenceText = (voice.referenceText || voice.text).trim()
  const language = languageOverride ?? voice.language ?? 'mandarin'
  return {
    id: `story-id-${Date.now()}`,
    title: voice.title,
    language,
    engine: workflow.engine,
    engineLabel: workflow.engineLabel,
    workflowPath: workflow.path,
    referenceFile, referenceText,
    seed: voice.seed ?? 42,
  }
}
