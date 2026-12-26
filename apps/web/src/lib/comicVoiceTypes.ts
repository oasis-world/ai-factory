/** S7 output contract: one voiceover clip generated from text (card 07). */

export interface ComicAudioRef {
  filename: string
  subfolder: string
  type: string
  /** Self-contained URL (data URL or cloud public URL); wins over ComfyUI view. */
  dataUrl?: string
}

/** Voice presets map to reference-audio files in ComfyUI's input folder.
 *  Drop 3–15s clean male/female samples there with these names, or upload
 *  any reference clip in card 07 («自定义（上传参考音频）») instead. */
export interface VoicePreset {
  id: string
  label: string
  referenceAudio: string
}

export const VOICE_PRESETS: VoicePreset[] = [
  { id: 'male-deep', label: '男声 · 低沉', referenceAudio: 'voice_male_deep.wav' },
  { id: 'male-clear', label: '男声 · 清朗', referenceAudio: 'voice_male_clear.wav' },
  { id: 'female-gentle', label: '女声 · 温柔', referenceAudio: 'voice_female_gentle.wav' },
  { id: 'female-lively', label: '女声 · 活泼', referenceAudio: 'voice_female_lively.wav' },
]

export function voicePresetOf(id: string): VoicePreset | undefined {
  return VOICE_PRESETS.find((item) => item.id === id)
}

/** Qwen3-TTS CustomVoice built-in speakers (no reference audio needed).
 *  Injected into a workflow's `speaker` input when one exists. */
export interface QwenSpeaker {
  id: string
  label: string
}

export const QWEN_SPEAKERS: QwenSpeaker[] = [
  { id: 'Vivian', label: 'Vivian · 明亮年轻女声（中文）' },
  { id: 'Serena', label: 'Serena · 温柔年轻女声（中文）' },
  { id: 'Uncle_Fu', label: 'Uncle_Fu · 低沉醇厚男声（中文）' },
  { id: 'Dylan', label: 'Dylan · 北京腔清朗男声（中文）' },
  { id: 'Eric', label: 'Eric · 成都腔活泼男声（中文）' },
  { id: 'Ryan', label: 'Ryan · 英文男声' },
  { id: 'Aiden', label: 'Aiden · 美式英文男声' },
  { id: 'Ono_Anna', label: 'Ono_Anna · 日语女声' },
  { id: 'Sohee', label: 'Sohee · 韩语女声' },
]

export function qwenSpeakerOf(id: string): QwenSpeaker | undefined {
  return QWEN_SPEAKERS.find((item) => item.id === id)
}

/** Voice-design description templates for Qwen3-TTS VoiceDesign and
 *  VoxCPM2 (`voice_description`). Picking one fills the description field,
 *  which stays editable for a fully custom voice. */
export interface VoiceDescriptionPreset {
  id: string
  label: string
  description: string
}

export const VOICE_DESCRIPTIONS: VoiceDescriptionPreset[] = [
  { id: 'gentle-female', label: '温柔女声', description: '温柔甜美的年轻女声，语气温和亲切' },
  { id: 'bright-female', label: '明亮活泼女声', description: '明亮活泼的年轻女声，音调偏高，语气轻快有活力' },
  { id: 'deep-male', label: '低沉男声', description: '低沉醇厚的成年男声，沉稳有磁性' },
  { id: 'clear-male', label: '清朗男声', description: '清朗自然的年轻男声，语气轻松放松' },
  { id: 'elder-male', label: '苍老男声', description: '苍老沙哑的老年男声，语速缓慢沧桑' },
  { id: 'childlike', label: '稚嫩童声', description: '稚嫩可爱的童声，音调高，语气活泼好奇' },
  { id: 'narration', label: '纪录片旁白', description: '专业纪录片旁白声线，沉稳清晰，节奏舒缓' },
  { id: 'whisper', label: '轻声低语', description: '轻声低语的女声，亲密柔和，像在耳边说话' },
]

export function voiceDescriptionOf(id: string): VoiceDescriptionPreset | undefined {
  return VOICE_DESCRIPTIONS.find((item) => item.id === id)
}

/** One S7 result: a local ComfyUI text-to-speech run. Latest per page wins. */
export interface ComicVoiceover {
  id: string
  /** ComicPage id this voiceover belongs to. */
  pageId: string
  /** Narration text actually synthesised. */
  text: string
  /** Preset id chosen in card 07; '' when a custom reference was uploaded. */
  voiceId: string
  /** Display label, e.g. 「男声 · 低沉」 or 「自定义：my-voice.wav」. */
  voiceLabel: string
  /** Reference-audio filename written into the workflow ('' = none). */
  referenceAudio: string
  /** Qwen3-TTS preset speaker actually injected ('' = none / not applicable). */
  speaker?: string
  /** Voice-design description injected ('' = none). */
  voiceDescription?: string
  /** Style instruction injected ('' = none). */
  instruct?: string
  promptId: string
  workflowName: string
  audios: ComicAudioRef[]
  version: number
  createdAt: number
  durationMs: number
}
