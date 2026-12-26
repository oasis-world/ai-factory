import { loadWorkflow } from './comfyClient'
import type { ComfyApiGraph, PromptSlot, WorkflowRef } from './comfyTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import { convertWorkflow } from './workflowConvert'

/** All calls go through the Vite `/comfy` proxy, same as comfyClient. */
const BASE = '/comfy'

export const AUDIO_FILE = /\.(wav|mp3|flac|ogg|m4a)$/i

/** TTS engine nodes (ComfyUI-MLX-Audio, IndexTTS-2.5, F5-TTS, CosyVoice, Qwen3-TTS…). */
export const TTS_NODE = /tts|indextts|f5tts|cosyvoice|chatterbox|vibevoice|higgsaudio|qwen.*tts|voxcpm|mlxvoiceclone|caramel2/i
const AUDIO_OUTPUT = /SaveAudio|PreviewAudio|SaveAudioAdvanced|AudioSave/i

/**
 * A text-to-speech workflow needs a text slot to receive the narration and
 * an audio output node (SaveAudio / PreviewAudio) to write the clip.
 * Music-generation graphs (ACE-Step etc.) also save audio, so a known TTS
 * engine node — or tts/配音/语音 in the file name — is required as well.
 */
export function isTtsGraph(graph: ComfyApiGraph): boolean {
  const types = Object.values(graph).map((node) => node.class_type)
  // VoxCPM2 nodes carry their own PreviewAudio UI output, so no separate
  // SaveAudio node is required for them.
  const hasOutput = types.some((type) => AUDIO_OUTPUT.test(type) || /VoxCPM2_(TTS|Clone)/i.test(type))
  return hasOutput && types.some((type) => TTS_NODE.test(type))
}

function namedTts(path: string): boolean {
  return /tts|配音|语音|voice.?over|dub(bing)?/i.test(path)
}

function isHiddenWorkflow(path: string): boolean {
  const lower = path.toLowerCase()
  const name = lower.split('/').pop() ?? ''
  return lower.includes('spritekiln') || name.startsWith('05_')
}

/** Runs at most `limit` tasks at once; ComfyUI serves files one at a time. */
async function mapLimit<T, R>(
  items: T[], limit: number, task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await task(items[index])
    }
  }))
  return results
}

function toRef(path: string): WorkflowRef {
  const parts = path.split('/')
  const name = parts[parts.length - 1].replace(/\.json$/i, '')
  return {
    path, name,
    folder: parts.length > 1 ? parts.slice(0, -1).join(' / ') : '根目录',
    source: 'installed',
  }
}

/** Lists only saved workflows that can speak text aloud (card 07). */
export async function listTtsWorkflows(): Promise<WorkflowRef[]> {
  const response = await fetch(`${BASE}/userdata?dir=workflows&recurse=true`)
  if (!response.ok) throw new Error(`ComfyUI 返回 ${response.status}：无法读取工作流列表。`)
  const files = await response.json() as string[]
  const jsonFiles = files.filter((path) =>
    path.toLowerCase().endsWith('.json') && !isHiddenWorkflow(path))
  const results = await mapLimit(jsonFiles, 4, async (path) => {
    try {
      const converted = convertWorkflow(await loadWorkflow(path))
      return isTtsGraph(converted.graph) ? toRef(path) : null
    } catch {
      return namedTts(path) ? toRef(path) : null
    }
  })
  return results
    .filter((item): item is WorkflowRef => item !== null)
    .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
}

/**
 * The slot that receives the narration text: prefer a text/prompt input on a
 * TTS engine node, then any `text` slot, then the first non-negative slot.
 */
export function pickTtsSlot(slots: PromptSlot[]): PromptSlot | null {
  const onTts = slots.filter((slot) => TTS_NODE.test(slot.label)
    && !/negative/i.test(slot.inputName))
  const named = onTts.find((slot) => /^(text|prompt|script|caption|target_text)$/i.test(slot.inputName))
    ?? onTts[0]
  if (named) return named
  return slots.find((slot) => /^(text|target_text)$/i.test(slot.inputName)
    && !/negative/i.test(slot.inputName))
    ?? slots.find((slot) => !/negative/i.test(slot.inputName)) ?? null
}

/** The first audio-loading node receives the voice reference clip, if any. */
export function findLoadAudioNodeId(graph: ComfyApiGraph): string | null {
  for (const [nodeId, node] of Object.entries(graph)) {
    if (/LoadAudio/i.test(node.class_type)) return nodeId
  }
  return null
}

/** Write a reference-audio filename into a LoadAudio node's file input. */
export function setReferenceAudio(graph: ComfyApiGraph, nodeId: string, filename: string): boolean {
  const inputs = graph[nodeId]?.inputs
  if (!inputs) return false
  for (const name of ['audio', 'file', 'path', 'audio_path']) {
    if (name in inputs && typeof inputs[name] === 'string') {
      inputs[name] = filename
      return true
    }
  }
  const key = Object.keys(inputs).find((name) =>
    typeof inputs[name] === 'string' && /audio|file/i.test(name))
  if (!key) return false
  inputs[key] = filename
  return true
}


/** Browser URL for a ComfyUI audio output (same `/comfy/view` route as images). */
export function audioUrl(ref: ComicAudioRef): string {
  if (ref.dataUrl) return ref.dataUrl
  const query = new URLSearchParams({
    filename: ref.filename,
    subfolder: ref.subfolder ?? '',
    type: ref.type ?? 'output',
  })
  return `${BASE}/view?${query.toString()}`
}

interface AudioHistoryEntry {
  outputs?: Record<string, {
    audio?: ComicAudioRef[]
    images?: ComicAudioRef[]
  }>
}

/**
 * Pull every audio output out of a finished history record. SaveAudio-style
 * nodes report under `audio`; a few preview nodes report files as `images`.
 */
export function extractAudios(entry: AudioHistoryEntry | null): ComicAudioRef[] {
  if (!entry) return []
  const seen = new Set<string>()
  const found: ComicAudioRef[] = []
  for (const output of Object.values(entry.outputs ?? {})) {
    const candidates = [
      ...(output.audio ?? []),
      ...(output.images ?? []).filter((item) => AUDIO_FILE.test(item.filename)),
    ]
    for (const candidate of candidates) {
      const key = `${candidate.type}/${candidate.subfolder ?? ''}/${candidate.filename}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({
        filename: candidate.filename,
        subfolder: candidate.subfolder ?? '',
        type: candidate.type ?? 'output',
      })
    }
  }
  // Some TTS nodes also emit a temp preview audio (type "temp"); the saved
  // SaveAudio output (type "output") must come first so the record keeps a
  // durable file, not ComfyUI's transient preview.
  return found.sort((a, b) =>
    Number(b.type === 'output') - Number(a.type === 'output'))
}

