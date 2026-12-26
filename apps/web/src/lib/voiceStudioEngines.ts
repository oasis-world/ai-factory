import type { VoiceLanguage } from './voiceLanguages'
import type { VoiceMode } from './voiceStudio'

/** TTS engines the Voice Studio can drive through local ComfyUI workflows. */
export type StudioEngine = 'qwen3' | 'voxcpm2' | 'kokoro' | 'ming3' | 'caramel2' | 'custom'

export interface EngineVoice {
  id: string
  label: string
  detail: string
}

export const ENGINE_LABELS: Record<StudioEngine, string> = {
  qwen3: 'Qwen3-TTS',
  voxcpm2: 'VoxCPM2',
  kokoro: 'Kokoro-82M',
  ming3: 'Ming-3.0 TTS',
  caramel2: 'Caramel-2',
  custom: '自定义 MLX',
}

export const ENGINE_MODES: Record<StudioEngine, VoiceMode[]> = {
  qwen3: ['design', 'clone', 'preset'],
  voxcpm2: ['design', 'clone'],
  kokoro: ['preset'],
  ming3: ['design', 'clone', 'preset'],
  caramel2: ['preset'],
  custom: ['design', 'clone'],
}

/** Widget value passed to the TTS node's `language` / `lang_code` input. */
export const ENGINE_LANGUAGE_CODES: Record<StudioEngine, Partial<Record<VoiceLanguage, string>>> = {
  qwen3: {},
  voxcpm2: {},
  kokoro: { mandarin: 'z', 'en-us': 'a', 'en-gb': 'b', ja: 'j' },
  ming3: { mandarin: 'zh', 'en-us': 'en', 'en-gb': 'en', ja: 'ja', ko: 'ko' },
  caramel2: {},
  custom: {},
}

export const CARAMEL_TONES = [
  { id: 'normal', label: '自然' },
  { id: 'thinking', label: '沉思' },
  { id: 'happy', label: '开心' },
  { id: 'excited', label: '兴奋' },
  { id: 'serious', label: '严肃' },
  { id: 'shout', label: '呼喊' },
] as const

const CARAMEL_VOICES: EngineVoice[] = [
  { id: 'caramel-2-female', label: '女声 · 自然拟真', detail: 'caramel-2-female' },
  { id: 'caramel-2-male', label: '男声 · 自然拟真', detail: 'caramel-2-male' },
]

/** Kokoro's 54 presets, grouped by G2P language code (a/b/z/j…). */
const KOKORO_VOICES: Record<string, EngineVoice[]> = {
  a: [
    { id: 'af_heart', label: 'Heart · 温柔女声', detail: 'af_heart' },
    { id: 'af_bella', label: 'Bella · 清亮女声', detail: 'af_bella' },
    { id: 'af_nova', label: 'Nova · 沉稳女声', detail: 'af_nova' },
    { id: 'af_sky', label: 'Sky · 轻柔女声', detail: 'af_sky' },
    { id: 'am_adam', label: 'Adam · 清晰男声', detail: 'am_adam' },
    { id: 'am_echo', label: 'Echo · 磁性男声', detail: 'am_echo' },
  ],
  b: [
    { id: 'bf_alice', label: 'Alice · 英式女声', detail: 'bf_alice' },
    { id: 'bf_emma', label: 'Emma · 优雅女声', detail: 'bf_emma' },
    { id: 'bm_daniel', label: 'Daniel · 英式男声', detail: 'bm_daniel' },
    { id: 'bm_george', label: 'George · BBC 男声', detail: 'bm_george' },
  ],
  z: [
    { id: 'zf_xiaobei', label: '晓北 · 普通话女声', detail: 'zf_xiaobei' },
    { id: 'zf_xiaoni', label: '晓妮 · 甜美女声', detail: 'zf_xiaoni' },
    { id: 'zf_yunyang', label: '云扬 · 普通话女声', detail: 'zf_yunyang' },
    { id: 'zm_yunxi', label: '云希 · 普通话男声', detail: 'zm_yunxi' },
    { id: 'zm_yunjian', label: '云健 · 沉稳男声', detail: 'zm_yunjian' },
  ],
  j: [
    { id: 'jf_alpha', label: 'Alpha · 日语女声', detail: 'jf_alpha' },
    { id: 'jm_kumo', label: 'Kumo · 日语男声', detail: 'jm_kumo' },
  ],
}

const MING3_VOICES: Record<string, EngineVoice[]> = {
  mandarin: [
    { id: '灵小柔', label: '灵小柔 · 温柔女声', detail: '内置中文音色' },
    { id: 'US_James', label: 'James · 美式男声', detail: '内置英文音色' },
    { id: 'US_Emma', label: 'Emma · 美式女声', detail: '内置英文音色' },
  ],
  'en-us': [
    { id: 'US_Emma', label: 'Emma · 美式女声', detail: 'US_Emma' },
    { id: 'US_James', label: 'James · 美式男声', detail: 'US_James' },
    { id: 'US_Stella', label: 'Stella · 明亮女声', detail: 'US_Stella' },
  ],
  'en-gb': [
    { id: 'UK_Charlotte', label: 'Charlotte · 英式女声', detail: 'UK_Charlotte' },
    { id: 'UK_George', label: 'George · 英式男声', detail: 'UK_George' },
  ],
  ja: [{ id: 'US_Emma', label: 'Emma · 日语朗读', detail: '配合 ja 语种提示' }],
  ko: [{ id: 'US_Emma', label: 'Emma · 韩语朗读', detail: '配合 ko 语种提示' }],
  cantonese: [{ id: '灵小柔', label: '灵小柔 · 粤语朗读', detail: '配合粤语文字提示' }],
}

export function engineVoicesFor(engine: StudioEngine, language: VoiceLanguage): EngineVoice[] {
  if (engine === 'caramel2') return CARAMEL_VOICES
  if (engine === 'kokoro') return KOKORO_VOICES[ENGINE_LANGUAGE_CODES.kokoro[language] ?? ''] ?? []
  if (engine === 'ming3') return MING3_VOICES[language] ?? MING3_VOICES.mandarin
  return []
}

export function defaultSpeakerFor(engine: StudioEngine, language: VoiceLanguage): string {
  return engineVoicesFor(engine, language)[0]?.id ?? ''
}

export function engineSupportsLanguage(engine: StudioEngine, language: VoiceLanguage): boolean {
  if (engine === 'caramel2') return language === 'en-us' || language === 'en-gb'
  if (engine === 'kokoro') return !!ENGINE_LANGUAGE_CODES.kokoro[language]
  return true
}
