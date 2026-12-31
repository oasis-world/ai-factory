import { loadWorkflow } from './comfyClient'
import {
  findLoadAudioNodeId, pickTtsSlot, setReferenceAudio, TTS_NODE,
} from './comfyAudio'
import {
  findDescriptionSlot, findSpeakerSlot, findStyleSlot,
} from './comfyVoiceInputs'
import type { VoiceInputRef } from './comfyVoiceInputs'
import { uploadMediaFile } from './comfyMux'
import type { ComfyApiGraph } from './comfyTypes'
import { randomizeSeeds } from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'
import type { VoiceMode } from './voiceStudio'
import type { StudioEngine } from './voiceStudioEngines'
import { applyEngineOverrides } from './voiceStudioEngineParams'
import type { VoiceLanguage } from './voiceLanguages'
import { speakerAccentHint, withLanguageHint } from './voiceLanguages'

/** Everything one Voice Studio synthesis run needs. */
export interface StudioRunRequest {
  mode: VoiceMode
  engine?: StudioEngine
  language: VoiceLanguage
  workflowPath: string
  text: string
  /** Design description, or optional clone style/emotion. */
  description: string
  /** Optional Qwen3 CustomVoice style instruction. */
  instruction: string
  speaker: string
  referenceFile: File | null
  /** Optional transcript of the reference clip. */
  referenceText: string
}

function extOf(filename: string, fallback: string): string {
  const ext = filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext.length <= 5 ? ext : fallback
}

function findStringSlot(graph: ComfyApiGraph, names: string[]): VoiceInputRef | null {
  for (const [nodeId, node] of Object.entries(graph)) {
    if (!TTS_NODE.test(node.class_type)) continue
    for (const name of names) {
      if (typeof node.inputs?.[name] === 'string') return { nodeId, inputName: name }
    }
  }
  return null
}

function write(graph: ComfyApiGraph, slot: VoiceInputRef | null, value: string): boolean {
  if (!slot || !value.trim()) return false
  graph[slot.nodeId].inputs[slot.inputName] = value.trim()
  return true
}

/** Qwen3-TTS Base reference cloning rejects any `instruct` input. */
function isQwenClone(graph: ComfyApiGraph, engine?: StudioEngine): boolean {
  if (engine === 'qwen3') return true
  const info = Object.values(graph)
    .map((node) => `${node.class_type} ${String(node.inputs?.model ?? '')} ${String(node.inputs?.custom_model ?? '')}`)
    .join(' ').toLowerCase()
  return /qwen3/.test(info) && /ref_audio|voiceclone|loadaudio/.test(info)
}

/** Load a saved TTS workflow and inject this run's voice parameters. */
export async function buildStudioGraph(request: StudioRunRequest): Promise<ComfyApiGraph> {
  const converted = convertWorkflow(await loadWorkflow(request.workflowPath))
  const graph = structuredClone(converted.graph) as ComfyApiGraph
  const textSlot = pickTtsSlot(converted.slots)
  if (!textSlot) {
    throw new Error('这个工作流找不到文本输入，无法合成试听台词。')
  }
  graph[textSlot.nodeId].inputs[textSlot.inputName] = request.text.trim()

  if (request.mode === 'design') {
    const description = request.description.trim()
    if (!description) throw new Error('请先输入一段音色描述。')
    const slot = findDescriptionSlot(graph)
      ?? findStringSlot(graph, ['voice_description', 'instruct'])
    if (!write(graph, slot, withLanguageHint(description, request.language))) {
      throw new Error('这个工作流不支持描述造声，请换一个 Voice Design 工作流。')
    }
  } else if (request.mode === 'preset') {
    const speakerSlot = findSpeakerSlot(graph)
    if (request.speaker) write(graph, speakerSlot, request.speaker)
    const styleSlot = findStyleSlot(graph, null)
      ?? findStringSlot(graph, ['instruct'])
    const accent = speakerAccentHint(request.speaker)
    const style = withLanguageHint(request.instruction, request.language)
    write(graph, styleSlot, accent && !style.includes(accent) ? `${style}；${accent}` : style)
  } else {
    if (!request.referenceFile) throw new Error('请先上传一段参考音频。')
    const loadAudioId = findLoadAudioNodeId(graph)
    if (!loadAudioId) throw new Error('这个工作流里没有 LoadAudio 节点，无法接收参考音频。')
    const filename = `ai-factory-voice-ref-${Date.now()}.${extOf(request.referenceFile.name, 'wav')}`
    const stored = await uploadMediaFile(request.referenceFile, filename)
    if (!setReferenceAudio(graph, loadAudioId, stored)) {
      throw new Error('找不到参考音频输入，无法写入参考音频。')
    }
    const textSlotRef = findStringSlot(graph, ['reference_text', 'prompt_text', 'ref_text'])
    const cloneStyle = request.description.trim()
    const qwenClone = isQwenClone(graph, request.engine)
    if (qwenClone && !request.referenceText.trim()) {
      throw new Error('Qwen3-TTS 克隆需要填写「参考音频文字」（音频里说的原话），否则无法复制原音色和语种。')
    }
    write(graph, textSlotRef, request.referenceText)
    if (qwenClone) {
      // The MLX node turns '' into None; any non-empty instruct raises ValueError.
      for (const node of Object.values(graph)) {
        if (TTS_NODE.test(node.class_type) && typeof node.inputs?.instruct === 'string') {
          node.inputs.instruct = ''
        }
      }
    } else if (cloneStyle) {
      const styleSlot = findStringSlot(graph, ['voice_description', 'instruct'])
      write(graph, styleSlot, withLanguageHint(cloneStyle, request.language))
    }
  }

  if (request.engine) applyEngineOverrides(graph, request, request.engine)

  // A fresh seed every run unlocks new timbres instead of repeating a saved take.
  randomizeSeeds(graph)
  return graph
}

export interface StudioRunResult {
  audio: {
    filename: string
    subfolder: string
    type: string
  }
  promptId: string
  seed?: number
  durationMs: number
}
