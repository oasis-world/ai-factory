import type { ComfyApiGraph, ComfyApiNode } from './comfyTypes'
import { TTS_NODE } from './comfyAudio'

export interface VoiceInputRef { nodeId: string; inputName: string }

function isMlxVoiceNode(node: ComfyApiNode): boolean {
  return /MLXVoiceClone/i.test(node.class_type)
}

function legacyGraph(graph: ComfyApiGraph): ComfyApiGraph {
  return Object.fromEntries(Object.entries(graph).filter(([, node]) => !isMlxVoiceNode(node)))
}

function mlxModelInfo(node: ComfyApiNode): string {
  const model = typeof node.inputs?.model === 'string' ? node.inputs.model : ''
  const custom = typeof node.inputs?.custom_model === 'string' ? node.inputs.custom_model : ''
  return `${model} ${custom}`.toLowerCase()
}

function mlxMode(node: ComfyApiNode): 'preset' | 'design' | 'clone' | null {
  if (!isMlxVoiceNode(node)) return null
  if (Array.isArray(node.inputs?.ref_audio)) return 'clone'
  const info = mlxModelInfo(node)
  if (/customvoice/.test(info)) return 'preset'
  if (/voicedesign/.test(info)) return 'design'
  if (/voxcpm/.test(info)) return 'design'
  return null
}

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

/**
 * Preset-speaker input: Qwen3-TTS CustomVoice `speaker` (legacy node packs),
 * else the MLX VoiceClone `voice` input (only when the node is CustomVoice).
 */
export function findSpeakerSlot(graph: ComfyApiGraph): VoiceInputRef | null {
  const legacy = legacyGraph(graph)
  const classic = findStringInput(legacy, ['speaker', 'speaker_name', 'voice_name'], TTS_NODE)
  if (classic) return classic
  for (const [nodeId, node] of Object.entries(graph)) {
    if (mlxMode(node) !== 'preset') continue
    if (typeof node.inputs?.voice === 'string') return { nodeId, inputName: 'voice' }
  }
  return findStringInput(legacy, ['voice'], TTS_NODE)
}

/**
 * Voice-design description input: MLXVoiceClone `instruct` in design mode
 * (Qwen3-TTS VoiceDesign / VoxCPM2), VoxCPM2's `voice_description`, else the
 * `instruct` input of a Qwen3-TTS VoiceDesign node. Linked inputs (arrays)
 * are left alone — only plain string widgets are injectable.
 */
export function findDescriptionSlot(graph: ComfyApiGraph): VoiceInputRef | null {
  for (const [nodeId, node] of Object.entries(graph)) {
    if (mlxMode(node) === 'design' && typeof node.inputs?.instruct === 'string') {
      return { nodeId, inputName: 'instruct' }
    }
  }
  const legacy = legacyGraph(graph)
  return findStringInput(legacy, ['voice_description'], TTS_NODE)
    ?? findStringInput(legacy, ['instruct'], /VoiceDesign/i)
}

/** Style-instruction input (`instruct` on a CustomVoice/speaker node). */
export function findStyleSlot(
  graph: ComfyApiGraph, descriptionSlot: VoiceInputRef | null,
): VoiceInputRef | null {
  for (const [nodeId, node] of Object.entries(graph)) {
    if (mlxMode(node) !== 'preset' || typeof node.inputs?.instruct !== 'string') continue
    const slot = { nodeId, inputName: 'instruct' }
    if (descriptionSlot && slot.nodeId === descriptionSlot.nodeId
      && slot.inputName === descriptionSlot.inputName) return null
    return slot
  }
  const slot = findStringInput(legacyGraph(graph), ['instruct'], /CustomVoice|speaker/i)
  if (!slot) return null
  if (descriptionSlot && slot.nodeId === descriptionSlot.nodeId
    && slot.inputName === descriptionSlot.inputName) return null
  return slot
}
