import type { IconName } from '../components/Icon'
import { listTtsWorkflows } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import { loadWorkflow } from './comfyClient'
import type { WorkflowRef } from './comfyTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import { convertWorkflow } from './workflowConvert'
import { classifyStudioGraph } from './voiceStudioClassify'

export { classifyStudioGraph }
import { SAMPLE_TEXTS_BY_LANGUAGE, VOICE_IDEAS_BY_LANGUAGE } from './voiceLanguages'
import type { VoiceLanguage } from './voiceLanguages'

export type VoiceMode = 'design' | 'clone' | 'preset'
export type { VoiceLanguage }

export interface StudioWorkflow extends WorkflowRef {
  mode: VoiceMode
  engine: string
  engineLabel: string
}

export interface StudioReference {
  file: File
  url: string
}

export interface StudioVoice {
  id: string
  title: string
  /** Language this timbre was created for; absent in voices saved before languages. */
  language?: VoiceLanguage
  mode: VoiceMode
  engineLabel: string
  workflowName: string
  /** Voice description / clone style / preset style actually used. */
  description: string
  text: string
  speaker?: string
  speakerLabel?: string
  referenceName?: string
  /** Original uploaded reference clip, preserved for consistent long narration. */
  referenceRef?: ComicAudioRef
  /** Transcript of the reference clip, when provided in Voice Studio. */
  referenceText?: string
  /** Approved article-prose anchor ("定妆音") reused as the fixed reference for long narration. */
  anchorRef?: ComicAudioRef
  anchorText?: string
  anchorEngine?: string
  anchorCreatedAt?: number
  audio: ComicAudioRef
  /** Seed used when this voice was created; reused for consistent narration. */
  seed?: number
  createdAt: number
  durationMs: number
}

export const VOICE_MODES: Array<{
  id: VoiceMode
  label: string
  hint: string
  icon: IconName
}> = [
  { id: 'design', label: '描述造声', hint: '用一句话形容声音', icon: 'wave' },
  { id: 'clone', label: '参考克隆', hint: '上传音频复制音色', icon: 'copy' },
  { id: 'preset', label: '预设音色', hint: '9 个内置真人音色', icon: 'voice' },
]

/** Mandarin defaults, kept as aliases for existing callers. */
export const VOICE_IDEAS = VOICE_IDEAS_BY_LANGUAGE.mandarin
export const SAMPLE_TEXTS = SAMPLE_TEXTS_BY_LANGUAGE.mandarin

export const PRESET_INSTRUCTIONS = [
  '用温柔亲切的语气说',
  '语速轻快，带一点笑意',
  '低沉缓慢，沉稳有力',
  '压低声音，神秘一点',
  '用四川成都话朗读，保留地道成都腔',
] as const

const MODE_ORDER: Record<VoiceMode, number> = { design: 0, clone: 1, preset: 2 }
const ENGINE_ORDER: Record<VoiceMode, string[]> = {
  design: ['qwen3', 'voxcpm2', 'custom'],
  clone: ['qwen3', 'voxcpm2', 'custom'],
  preset: ['qwen3'],
}

export function modeLabel(mode: VoiceMode): string {
  return VOICE_MODES.find((item) => item.id === mode)?.label ?? mode
}

export function modeIcon(mode: VoiceMode): IconName {
  return VOICE_MODES.find((item) => item.id === mode)?.icon ?? 'wave'
}

/** Classify every installed TTS workflow and expose its Voice Studio mode. */
export async function listStudioWorkflows(): Promise<StudioWorkflow[]> {
  const refs = await listTtsWorkflows()
  const classified = await Promise.all(refs.map(async (ref): Promise<StudioWorkflow | null> => {
    try {
      const graph = convertWorkflow(await loadWorkflow(ref.path)).graph
      const meta = classifyStudioGraph(graph)
      return meta ? { ...ref, ...meta } : null
    } catch {
      return null
    }
  }))
  return classified
    .filter((item): item is StudioWorkflow => item !== null)
    .sort((a, b) => MODE_ORDER[a.mode] - MODE_ORDER[b.mode]
      || engineRank(a) - engineRank(b) || a.name.localeCompare(b.name, 'zh-CN'))
}

export function engineRank(item: StudioWorkflow): number {
  const order = ENGINE_ORDER[item.mode]
  const index = order.indexOf(item.engine)
  return index < 0 ? order.length : index
}

export function defaultWorkflowForMode(workflows: StudioWorkflow[], mode: VoiceMode): string {
  return workflows.find((item) => item.mode === mode)?.path ?? ''
}

export function loadStudioVoices(): StudioVoice[] {
  const raw = readJson<StudioVoice[]>(STORAGE_KEYS.voiceLibrary, [])
  if (!Array.isArray(raw)) return []
  return raw.filter((item) =>
    item && typeof item.id === 'string' && typeof item.title === 'string'
    && item.audio && typeof item.audio.filename === 'string')
}

export function saveStudioVoices(voices: StudioVoice[]): void {
  writeJson(STORAGE_KEYS.voiceLibrary, voices)
}

/** Persist the original reference clip so long narrations clone the exact voice. */
export async function persistReferenceClip(file: File): Promise<ComicAudioRef | undefined> {
  try {
    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'wav'
    const stored = await uploadMediaFile(file, `ai-factory-ref-${Date.now()}.${ext}`)
    const parts = stored.split('/')
    return { filename: parts.pop() || stored, subfolder: parts.join('/'), type: 'input' }
  } catch { return undefined }
}

export function formatVoiceTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const time = date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  const sameDay = date.toDateString() === now.toDateString()
  if (sameDay) return `今天 ${time}`
  return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`
}

export function voiceDownloadName(voice: StudioVoice): string {
  const ext = voice.audio.filename.split('.').pop()?.toLowerCase() || 'wav'
  const safe = voice.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'voice'
  return `${safe}.${ext}`
}
