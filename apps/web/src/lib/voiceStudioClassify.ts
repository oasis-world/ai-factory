import type { ComfyApiGraph } from './comfyTypes'
import type { StudioWorkflow, VoiceMode } from './voiceStudio'

type Result = Pick<StudioWorkflow, 'mode' | 'engine' | 'engineLabel'>

/** Map a saved ComfyUI TTS graph to the Voice Studio mode it can serve. */
export function classifyStudioGraph(graph: ComfyApiGraph): Result | null {
  const entries = Object.entries(graph)
  const has = (pattern: RegExp) => entries.some(([, node]) => pattern.test(node.class_type))
  // AI Factory Caramel-2 node (Apple Silicon MLX, 2 voices + 6 tones).
  if (has(/AIFactoryCaramel2/i)) {
    return { mode: 'preset', engine: 'caramel2', engineLabel: 'Caramel-2 拟真人声' }
  }
  // ComfyUI-MLX-Audio MLXVoiceClone: mode comes from model/custom_model + ref_audio.
  const mlx = entries.find(([, node]) => /MLXVoiceClone/i.test(node.class_type))?.[1]
  if (mlx) {
    const info = `${String(mlx.inputs?.model ?? '')} ${String(mlx.inputs?.custom_model ?? '')}`.toLowerCase()
    const custom = String(mlx.inputs?.custom_model ?? '').toLowerCase()
    const isVox = /voxcpm/.test(info)
    const clone = Array.isArray(mlx.inputs?.ref_audio) || has(/LoadAudio/i)
    if (/kokoro/.test(custom)) {
      return { mode: 'preset', engine: 'kokoro', engineLabel: 'Kokoro-82M' }
    }
    if (/ming[-_.]?3|ming-omni/.test(custom)) {
      if (clone) return { mode: 'clone', engine: 'ming3', engineLabel: 'Ming-3.0 克隆' }
      if (typeof mlx.inputs?.voice === 'string' && mlx.inputs.voice.trim()
        && !String(mlx.inputs?.instruct ?? '').trim()) {
        return { mode: 'preset', engine: 'ming3', engineLabel: 'Ming-3.0 预设' }
      }
      return { mode: 'design', engine: 'ming3', engineLabel: 'Ming-3.0 描述造声' }
    }
    if (clone) {
      return isVox
        ? { mode: 'clone', engine: 'voxcpm2', engineLabel: 'VoxCPM2 MLX Clone' }
        : { mode: 'clone', engine: 'qwen3', engineLabel: 'Qwen3-TTS MLX Clone' }
    }
    if (/customvoice/.test(info)) {
      return { mode: 'preset', engine: 'qwen3', engineLabel: 'Qwen3-TTS MLX CustomVoice' }
    }
    if (/voicedesign/.test(info)) {
      return { mode: 'design', engine: 'qwen3', engineLabel: 'Qwen3-TTS MLX VoiceDesign' }
    }
    if (isVox) return { mode: 'design', engine: 'voxcpm2', engineLabel: 'VoxCPM2 MLX' }
    if (typeof mlx.inputs?.voice === 'string' && mlx.inputs.voice.trim()) {
      return { mode: 'preset', engine: 'qwen3', engineLabel: 'Qwen3-TTS MLX CustomVoice' }
    }
    return { mode: 'design', engine: 'custom', engineLabel: 'MLX 描述造声' }
  }
  const hasLoadAudio = has(/LoadAudio/i)
  if (has(/VoxCPM2_Clone/i)) return { mode: 'clone', engine: 'voxcpm2', engineLabel: 'VoxCPM2 Clone' }
  if (has(/Qwen3TTSVoiceClone/i)) return { mode: 'clone', engine: 'qwen3', engineLabel: 'Qwen3-TTS Clone' }
  if (has(/VoxCPM2_TTS/i)) return { mode: 'design', engine: 'voxcpm2', engineLabel: 'VoxCPM2' }
  if (has(/Qwen3TTSVoiceDesign/i)) return { mode: 'design', engine: 'qwen3', engineLabel: 'Qwen3-TTS VoiceDesign' }
  if (has(/Qwen3TTSCustomVoice/i)) return { mode: 'preset', engine: 'qwen3', engineLabel: 'Qwen3-TTS CustomVoice' }
  if (hasLoadAudio) return { mode: 'clone', engine: 'custom', engineLabel: '参考克隆' }
  if (has(/VoiceDesign|VoxCPM/i)) return { mode: 'design', engine: 'custom', engineLabel: '描述造声' }
  return null
}

export type { VoiceMode }
