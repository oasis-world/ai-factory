/** Turn an approved timbre into a fixed Voice Identity for long-form Story narration. */

import { audioUrl } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import { uploadPokkaVoice } from './audioStudioApi'
import type { StudioVoice, StudioWorkflow } from './voiceStudio'
import type { VoiceIdentity } from './audioStudioTypes'

export const POKKA_WORKFLOW_PATH = 'pokka:full'
export const POKKA_ENGINE_LABEL = 'Pokka 1.1'

/** Local Pokka 1.1 engine: clones the selected saved voice's reference clip. */
export const POKKA_WORKFLOW: StudioWorkflow = {
  path: POKKA_WORKFLOW_PATH,
  name: '完整版 421M · 本地 Metal',
  folder: '本地引擎',
  source: 'installed',
  mode: 'clone',
  engine: 'pokka',
  engineLabel: POKKA_ENGINE_LABEL,
}

/** Engineering-grade narration engines offered for long narration, recommended first. */
export function longFormWorkflows(workflows: StudioWorkflow[]): StudioWorkflow[] {
  const order = ['pokka', 'qwen3', 'voxcpm2']
  const clones = workflows.filter((item) => item.mode === 'clone' && order.includes(item.engine))
  return [POKKA_WORKFLOW, ...clones]
    .sort((a, b) => order.indexOf(a.engine) - order.indexOf(b.engine))
}

/** Lock one reference clip + transcript + seed for every segment of a long story. */
export async function identityFromStudioVoice(
  voice: StudioVoice, workflow: StudioWorkflow, languageOverride?: string,
): Promise<VoiceIdentity> {
  const language = languageOverride ?? voice.language ?? 'mandarin'
  // Prefer the approved article-prose anchor take; fall back to the raw reference
  // clip or the approved audition clip for voices created before anchors existed.
  const ref = voice.anchorRef ?? voice.referenceRef ?? voice.audio
  const response = await fetch(audioUrl(ref))
  if (!response.ok) throw new Error('读取音色参考音频失败，请确认 ComfyUI 仍在运行。')
  const blob = await response.blob()
  const ext = ref.filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'wav'
  if (workflow.engine === 'pokka') {
    return {
      id: `story-id-${Date.now()}`,
      title: voice.title,
      language,
      engine: 'pokka',
      engineLabel: workflow.engineLabel,
      workflowPath: workflow.path,
      referenceFile: '',
      referenceText: '',
      seed: voice.seed ?? 42,
      pokkaVoiceRef: await uploadPokkaVoice(blob, ext),
    }
  }
  const referenceFile = await uploadMediaFile(blob, `ai-factory-story-identity-${Date.now()}.${ext}`)
  const referenceText = (voice.anchorRef && voice.anchorText
    ? voice.anchorText : voice.referenceText || voice.text).trim()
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
