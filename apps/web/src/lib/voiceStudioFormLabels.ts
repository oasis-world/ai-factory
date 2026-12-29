import type { VoiceMode } from './voiceStudio'

export const EMPTY_HINTS: Record<VoiceMode, string> = {
  design: '未找到描述造声工作流。请在 ComfyUI 中保存 MLXVoiceClone（VoxCPM2 / Qwen3-TTS）描述造声工作流（如 07_音频/tts_voxcpm2_design.json）。',
  clone: '未找到参考克隆工作流。请在 ComfyUI 中保存带 LoadAudio 的 MLXVoiceClone 克隆工作流（如 07_音频/tts_qwen3_base_clone.json、07_音频/tts_voxcpm2_clone.json）。',
  preset: '未找到预设音色工作流。请在 ComfyUI 中保存 Caramel-2 / Kokoro-82M / Qwen3-TTS 预设音色工作流（如 07_音频/tts_caramel2_preset.json）。',
}

export const GENERATE_LABELS: Record<VoiceMode, string> = {
  design: '生成这个音色',
  clone: '克隆并试听',
  preset: '合成试听',
}

export const RUN_LABELS: Record<VoiceMode, string> = {
  design: '正在调制新音色…',
  clone: '正在克隆这个声音…',
  preset: '正在合成试听声音…',
}
