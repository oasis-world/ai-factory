import type { StudioVoice, StudioWorkflow } from './voiceStudio'

function engineFromLabel(label: string): string {
  const info = label.toLowerCase()
  if (info.includes('voxcpm')) return 'voxcpm2'
  if (info.includes('qwen')) return 'qwen3'
  return ''
}

/**
 * Pick the workflow for a saved "my voice" in Story Studio. Reference-capable
 * clone workflows win so the saved clip drives the timbre; when none are
 * installed, fall back to the original mode workflow.
 */
export function workflowForStudioVoice(
  workflows: StudioWorkflow[], voice: StudioVoice | undefined,
): string {
  if (!voice) return ''
  const sameName = (item: StudioWorkflow) =>
    item.name === voice.workflowName || item.path.split('/').pop() === voice.workflowName
  const saved = workflows.find(sameName)
  const engine = saved?.engine || engineFromLabel(voice.engineLabel)
  // A saved preset voice (e.g. Eric 成都腔) must keep its speaker slot;
  // cloning its sample tends to flatten the regional accent back to Mandarin.
  if (voice.mode === 'preset' && voice.speaker) {
    const presets = workflows.filter((item) => item.mode === 'preset')
    const preset = (engine ? presets.find((item) => item.engine === engine) : undefined) ?? presets[0]
    if (preset) return preset.path
  }
  const clones = workflows.filter((item) => item.mode === 'clone')
  const clone = clones.find(sameName)
    ?? (engine ? clones.find((item) => item.engine === engine) : undefined)
    ?? clones[0]
  if (clone) return clone.path
  const modeWorkflows = workflows.filter((item) => item.mode === voice.mode)
  return (modeWorkflows.find(sameName) ?? modeWorkflows[0])?.path ?? ''
}
