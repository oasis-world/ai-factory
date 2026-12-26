import {
  audioUrl, findLoadAudioNodeId, pickTtsSlot, setReferenceAudio,
} from './comfyAudio'
import { loadWorkflow } from './comfyClient'
import { findDescriptionSlot, findSpeakerSlot, findStyleSlot } from './comfyVoiceInputs'
import { uploadMediaFile } from './comfyMux'
import { qwenSpeakerOf } from './comicVoiceTypes'
import { applyGraphSeed, randomizeSeeds } from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'
import type { ComfyApiGraph } from './comfyTypes'
import type { StoryVoiceSource } from './storyVoiceSource'
import { speakerAccentHint, voiceLanguageOf, withLanguageHint } from './voiceLanguages'
import { fileExtOf } from './comfyJob'

export interface VoiceGraphResult {
  graph: ComfyApiGraph
  voiceLabel: string
  workflowFile: string
}

/** Load a saved TTS workflow and inject this run's text + voice parameters. */
export async function buildStoryVoiceGraph(request: {
  workflowPath: string
  text: string
  source: StoryVoiceSource
  seedOverride?: number
}, signal: AbortSignal): Promise<VoiceGraphResult> {
  const converted = convertWorkflow(await loadWorkflow(request.workflowPath))
  const graph = structuredClone(converted.graph) as ComfyApiGraph
  const textSlot = pickTtsSlot(converted.slots)
  if (!textSlot) throw new Error('这个 TTS 工作流找不到文本输入。')
  graph[textSlot.nodeId].inputs[textSlot.inputName] = request.text.trim()

  const source = request.source
  let voiceLabel: string
  if (source.kind === 'preset') {
    const slot = findSpeakerSlot(graph)
    if (!slot) throw new Error('当前工作流不支持预设音色，请换用 Qwen3-TTS MLX CustomVoice 或选择「描述造声」/「我的音色」。')
    graph[slot.nodeId].inputs[slot.inputName] = source.speaker
    const styleSlot = findStyleSlot(graph, null)
    const accent = speakerAccentHint(source.speaker)
    const instruct = [source.instruct.trim(), accent].filter(Boolean).join('；')
    if (styleSlot && instruct) {
      graph[styleSlot.nodeId].inputs[styleSlot.inputName] = instruct
    }
    voiceLabel = qwenSpeakerOf(source.speaker)?.label ?? source.speaker
  } else if (source.kind === 'design') {
    if (!source.description.trim()) throw new Error('请先填写音色描述。')
    const slot = findDescriptionSlot(graph)
    if (!slot) throw new Error('当前工作流不支持描述造声，请换一个 Voice Design 工作流或选择预设音色。')
    graph[slot.nodeId].inputs[slot.inputName] = source.description.trim()
    voiceLabel = `描述造声 · ${source.description.trim().slice(0, 16)}`
  } else {
    const voice = source.voice
    let applied = false
    const speakerSlot = voice.speaker ? findSpeakerSlot(graph) : null
    if (speakerSlot && voice.speaker) {
      graph[speakerSlot.nodeId].inputs[speakerSlot.inputName] = voice.speaker
      applied = true
    }
    const hint = withLanguageHint(voice.description, voiceLanguageOf(voice.language))
    const descSlot = hint ? findDescriptionSlot(graph) : null
    if (descSlot && hint) {
      graph[descSlot.nodeId].inputs[descSlot.inputName] = hint
      applied = true
    }
    const ref = voice.referenceRef ?? voice.audio
    const loadAudioId = findLoadAudioNodeId(graph)
    if (loadAudioId) {
      const response = await fetch(audioUrl(ref), { signal })
      if (!response.ok) throw new Error('我的音色音频读取失败，请确认 ComfyUI 仍在运行。')
      const blob = await response.blob()
      const stored = await uploadMediaFile(
        blob, `story-voice-ref-${Date.now()}.${fileExtOf(ref.filename, 'wav')}`,
        signal,
      )
      if (!setReferenceAudio(graph, loadAudioId, stored)) throw new Error('无法写入参考音频。')
      applied = true
      if (voice.referenceText) {
        for (const [nodeId, node] of Object.entries(graph)) {
          for (const name of ['reference_text', 'prompt_text', 'ref_text']) {
            if (typeof node.inputs?.[name] === 'string') {
              graph[nodeId].inputs[name] = voice.referenceText.trim()
            }
          }
        }
      }
    }
    if (!applied) throw new Error('当前工作流与这个音色不匹配，请换一个 TTS 工作流。')
    voiceLabel = `我的音色 · ${voice.title}`
  }
  if (typeof request.seedOverride === 'number') {
    applyGraphSeed(graph, request.seedOverride)
  } else if (source.kind === 'studio' && typeof source.voice.seed === 'number') {
    applyGraphSeed(graph, source.voice.seed)
  } else {
    randomizeSeeds(graph)
  }
  return {
    graph,
    voiceLabel: voiceLabel || '工作流默认声音',
    workflowFile: request.workflowPath.split('/').pop() ?? request.workflowPath,
  }
}
