/** Build one deterministic ComfyUI graph per narration segment. */

import {
  findLoadAudioId, findStringSlot, pickTextSlot, pinSeeds, setReferenceAudio, type ApiGraph,
} from './workflow.ts'
import type { SegmentMeta, VoiceIdentity } from './types.ts'

const LANGUAGE_CODES: Record<string, Record<string, string>> = {
  // Qwen3-TTS codec language ids; 'auto' can drift into another language.
  qwen3: {
    mandarin: 'chinese', cantonese: 'chinese',
    'en-us': 'english', 'en-gb': 'english',
    ja: 'japanese', ko: 'korean',
  },
}

function write(graph: ApiGraph, slot: { nodeId: string; inputName: string } | null, value: string): boolean {
  if (!slot || !value) return false
  graph[slot.nodeId].inputs[slot.inputName] = value
  return true
}

export interface BuiltSegmentGraph {
  graph: ApiGraph
  sampling: Record<string, unknown>
}

/**
 * Every segment receives the SAME reference clip, fixed seed base + index,
 * language and sampling settings; only text, cue and seed change.
 */
export function buildSegmentGraph(
  template: ApiGraph,
  identity: VoiceIdentity,
  segment: Pick<SegmentMeta, 'text' | 'cue' | 'index' | 'seed' | 'speed'>,
  workflowPath: string,
  temperature?: number,
): BuiltSegmentGraph {
  const graph = structuredClone(template)
  const textSlot = pickTextSlot(graph)
  if (!textSlot) throw new Error(`工作流 ${workflowPath} 没有文本输入。`)
  write(graph, textSlot, segment.text.trim())

  const loadAudioId = findLoadAudioId(graph)
  if (loadAudioId) setReferenceAudio(graph, loadAudioId, identity.referenceFile)
  write(graph, findStringSlot(graph, ['reference_text', 'prompt_text', 'ref_text']), identity.referenceText)

  const engine = identity.engine
  const lang = LANGUAGE_CODES[engine]?.[identity.language] ?? 'auto'
  const sampling: Record<string, unknown> = { language: lang, seed: segment.seed, speed: segment.speed }

  if (write(graph, findStringSlot(graph, ['language', 'lang_code']), lang)) sampling.language = lang
  // Qwen3-TTS Base clone ignores instruct; VoxCPM2 takes the
  // per-paragraph director cue as a style instruction.
  if (engine !== 'qwen3' && segment.cue) {
    if (write(graph, findStringSlot(graph, ['instruction', 'instruct', 'voice_description']), segment.cue)) {
      sampling.cue = segment.cue
    }
  }
  if (typeof temperature === 'number') {
    for (const node of Object.values(graph)) {
      if (typeof node.inputs.temperature === 'number') node.inputs.temperature = temperature
    }
    sampling.temperature = temperature
  }
  pinSeeds(graph, segment.seed)
  return { graph, sampling }
}
