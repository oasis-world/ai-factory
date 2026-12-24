import type { IconName } from '../components/Icon'
import { listTtsWorkflows } from './comfyAudio'
import { loadWorkflow } from './comfyClient'
import type { ComfyApiGraph, WorkflowRef } from './comfyTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import { convertWorkflow } from './workflowConvert'

export type VoiceMode = 'design' | 'clone' | 'preset'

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
  mode: VoiceMode
  engineLabel: string
  workflowName: string
  /** Voice description / clone style / preset style actually used. */
  description: string
  text: string
  speaker?: string
  speakerLabel?: string
  referenceName?: string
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

export const VOICE_IDEAS = [
  { id: 'gentle', label: '温柔女声', text: '温柔甜美的年轻女声，语气亲切自然，带一点笑意' },
  { id: 'bright', label: '清亮少女', text: '清亮元气的少女声线，音调偏高，语速轻快活泼' },
  { id: 'magnetic', label: '磁性男声', text: '低沉有磁性的成年男声，语速从容，像深夜电台主播' },
  { id: 'uncle', label: '醇厚大叔', text: '醇厚稳重的四十岁男声，声音宽厚，说话不紧不慢' },
  { id: 'elder', label: '沧桑老者', text: '苍老沙哑的老年男声，语速缓慢，带着岁月的故事感' },
  { id: 'child', label: '稚嫩童声', text: '五六岁孩童的声音，稚嫩清脆，语气好奇又活泼' },
  { id: 'narrator', label: '纪录片旁白', text: '纪录片旁白声线，沉稳清晰，节奏克制而有感染力' },
  { id: 'storyteller', label: '说书先生', text: '江湖说书人，声线洪亮有韵味，抑扬顿挫，充满画面感' },
  { id: 'villain', label: '冷酷反派', text: '低沉冷冽的反派声线，语速偏慢，带着危险的压迫感' },
  { id: 'robot', label: '机械语音', text: '冷静克制的机械合成音，音色干净平直，停顿规律' },
] as const

export const SAMPLE_TEXTS = [
  { label: '日常问候', text: '你好，很高兴认识你。希望今天的声音，能给你带来一点好心情。' },
  { label: '夜间电台', text: '夜深了，城市慢慢安静下来，只剩下窗外偶尔驶过的车声。' },
  { label: '故事旁白', text: '很久很久以前，在一座被群山环绕的小城里，住着一个爱听故事的少年。' },
  { label: 'English', text: 'Hello, welcome to AI Factory. Let’s create something wonderful together.' },
] as const

export const PRESET_INSTRUCTIONS = [
  '用温柔亲切的语气说',
  '语速轻快，带一点笑意',
  '低沉缓慢，沉稳有力',
  '压低声音，神秘一点',
] as const

const MODE_ORDER: Record<VoiceMode, number> = { design: 0, clone: 1, preset: 2 }
const ENGINE_ORDER: Record<VoiceMode, string[]> = {
  design: ['voxcpm2', 'qwen3'],
  clone: ['voxcpm2', 'qwen3'],
  preset: ['qwen3'],
}

export function modeLabel(mode: VoiceMode): string {
  return VOICE_MODES.find((item) => item.id === mode)?.label ?? mode
}

export function modeIcon(mode: VoiceMode): IconName {
  return VOICE_MODES.find((item) => item.id === mode)?.icon ?? 'wave'
}

/** Map a saved ComfyUI TTS graph to the Voice Studio mode it can serve. */
export function classifyStudioGraph(graph: ComfyApiGraph): Pick<StudioWorkflow, 'mode' | 'engine' | 'engineLabel'> | null {
  const entries = Object.entries(graph)
  const has = (pattern: RegExp) => entries.some(([, node]) => pattern.test(node.class_type))
  // ComfyUI-MLX-Audio MLXVoiceClone: mode comes from model/custom_model + ref_audio.
  const mlx = entries.find(([, node]) => /MLXVoiceClone/i.test(node.class_type))?.[1]
  if (mlx) {
    const info = `${String(mlx.inputs?.model ?? '')} ${String(mlx.inputs?.custom_model ?? '')}`.toLowerCase()
    const isVox = /voxcpm/.test(info)
    const clone = Array.isArray(mlx.inputs?.ref_audio) || has(/LoadAudio/i)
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

function engineRank(item: StudioWorkflow): number {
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

function clip(text: string, max = 24): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

export function buildVoiceTitle(input: {
  mode: VoiceMode
  description: string
  speakerLabel: string
  referenceName: string
}): string {
  if (input.mode === 'preset') {
    const parts = input.speakerLabel.split(' · ')
    const tone = (parts[1] ?? input.speakerLabel).replace(/（.*?）/g, '')
    const style = input.description.trim() ? ` · ${clip(input.description, 10)}` : ''
    return `${tone || '预设音色'}${style}`
  }
  if (input.mode === 'clone') {
    const base = input.referenceName.replace(/\.[^.]+$/, '')
    return clip(base ? `克隆 · ${base}` : '克隆音色')
  }
  return clip(input.description) || '未命名音色'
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
