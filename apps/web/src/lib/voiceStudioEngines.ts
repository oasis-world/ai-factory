import type { VoiceLanguage } from './voiceLanguages'

/** TTS engines the Voice Studio can drive through local ComfyUI workflows. */
export type StudioEngine = 'qwen3' | 'voxcpm2' | 'custom'

/** Widget value passed to the TTS node's `language` / `lang_code` input. */
export const ENGINE_LANGUAGE_CODES: Record<StudioEngine, Partial<Record<VoiceLanguage, string>>> = {
  // Qwen3-TTS codec language ids (valid values from the Base model config).
  qwen3: {
    mandarin: 'chinese', cantonese: 'chinese',
    'en-us': 'english', 'en-gb': 'english',
    ja: 'japanese', ko: 'korean',
  },
  voxcpm2: {},
  custom: {},
}
