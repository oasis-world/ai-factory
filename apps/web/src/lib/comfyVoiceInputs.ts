import type { ComfyApiGraph } from './comfyTypes'
import { TTS_NODE } from './comfyAudio'

export interface VoiceInputRef { nodeId: string; inputName: string }
/** First string-valued input with one of `names` (optionally on a matching node class). */
function findStringInput(
  graph: ComfyApiGraph, names: string[], nodeTest?: RegExp,
): VoiceInputRef | null {
  const entries = Object.entries(graph)
  const ordered = nodeTest
    ? [...entries.filter(([, node]) => nodeTest.test(node.class_type)),
      ...entries.filter(([, node]) => !nodeTest.test(node.class_type))]
    : entries
  for (const [nodeId, node] of ordered) {
    for (const name of names) {
      if (typeof node.inputs?.[name] === 'string') return { nodeId, inputName: name }
    }
  }
  return null
}

/** Qwen3-TTS CustomVoice preset-speaker input (`speaker`), when present. */
export function findSpeakerSlot(graph: ComfyApiGraph): VoiceInputRef | null {
  return findStringInput(graph, ['speaker', 'speaker_name', 'voice_name'], TTS_NODE)
}

/**
 * Voice-design description input: VoxCPM2's `voice_description`, else the
 * `instruct` input of a Qwen3-TTS VoiceDesign node. Linked inputs (arrays)
 * are left alone — only plain string widgets are injectable.
 */
export function findDescriptionSlot(graph: ComfyApiGraph): VoiceInputRef | null {
  return findStringInput(graph, ['voice_description'], TTS_NODE)
    ?? findStringInput(graph, ['instruct'], /VoiceDesign/i)
}

/** Style-instruction input (`instruct` on a CustomVoice/speaker node). */
export function findStyleSlot(
  graph: ComfyApiGraph, descriptionSlot: VoiceInputRef | null,
): VoiceInputRef | null {
  const slot = findStringInput(graph, ['instruct'], /CustomVoice|speaker/i)
  if (!slot) return null
  if (descriptionSlot && slot.nodeId === descriptionSlot.nodeId
    && slot.inputName === descriptionSlot.inputName) return null
  return slot
}
