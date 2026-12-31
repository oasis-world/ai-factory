import type { ComfyApiGraph, ComfyApiNode } from './comfyTypes'
import { ENGINE_LANGUAGE_CODES, type StudioEngine } from './voiceStudioEngines'
import type { StudioRunRequest } from './voiceStudioRun'

function findNode(graph: ComfyApiGraph, pattern: RegExp): ComfyApiNode | null {
  return Object.values(graph).find((node) => pattern.test(node.class_type)) ?? null
}

function setString(node: ComfyApiNode, name: string, value: string | boolean | number): void {
  if (name in (node.inputs ?? {})) node.inputs[name] = value
}

/** Qwen3-specific language override on the MLXVoiceClone node. */
export function applyEngineOverrides(
  graph: ComfyApiGraph, request: StudioRunRequest, engine: StudioEngine,
): void {
  if (engine !== 'qwen3') return
  const node = findNode(graph, /MLXVoiceClone/i)
  if (!node) return
  setString(node, 'language', ENGINE_LANGUAGE_CODES.qwen3[request.language] ?? 'auto')
}
