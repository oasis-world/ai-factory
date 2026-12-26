import type { ComfyApiGraph, ComfyApiNode } from './comfyTypes'
import { CARAMEL_TONES, ENGINE_LANGUAGE_CODES, defaultSpeakerFor, type StudioEngine } from './voiceStudioEngines'
import type { StudioRunRequest } from './voiceStudioRun'
import { withLanguageHint } from './voiceLanguages'

function findNode(graph: ComfyApiGraph, pattern: RegExp): ComfyApiNode | null {
  return Object.values(graph).find((node) => pattern.test(node.class_type)) ?? null
}

function setString(node: ComfyApiNode, name: string, value: string): void {
  if (name in (node.inputs ?? {})) node.inputs[name] = value
}

/** Caramel-2 has its own node, voices and 6 delivery tones (no voice design/clone). */
export function applyCaramelParams(graph: ComfyApiGraph, request: StudioRunRequest): boolean {
  const node = findNode(graph, /AIFactoryCaramel2/i)
  if (!node) return false
  const tone = CARAMEL_TONES.some((item) => item.id === request.instruction)
    ? request.instruction : 'normal'
  setString(node, 'text', request.text.trim())
  setString(node, 'voice', request.speaker || 'caramel-2-female')
  setString(node, 'tone', tone)
  return true
}

/**
 * Engine-specific widget overrides after the generic mode injection.
 * Kokoro uses G2P language codes and fixed voice presets; Ming-3.0 rejects
 * `voice` and `instruct` together, so exactly one of them is kept.
 */
export function applyEngineOverrides(
  graph: ComfyApiGraph, request: StudioRunRequest, engine: StudioEngine,
): void {
  const node = findNode(graph, /MLXVoiceClone/i)
  if (!node) return
  if (engine === 'kokoro') {
    setString(node, 'language', ENGINE_LANGUAGE_CODES.kokoro[request.language] ?? 'a')
    setString(node, 'voice', request.speaker || defaultSpeakerFor('kokoro', request.language))
    setString(node, 'instruct', '')
    setString(node, 'ref_text', '')
    return
  }
  if (engine === 'ming3') {
    setString(node, 'language', ENGINE_LANGUAGE_CODES.ming3[request.language] ?? 'zh')
    if (request.mode === 'design') {
      setString(node, 'instruct', withLanguageHint(request.description, request.language))
      setString(node, 'voice', '')
      setString(node, 'ref_text', '')
    } else if (request.mode === 'preset') {
      const style = withLanguageHint(request.instruction, request.language)
      if (style.trim()) {
        setString(node, 'instruct', style)
        setString(node, 'voice', '')
      } else {
        setString(node, 'voice', request.speaker || defaultSpeakerFor('ming3', request.language))
        setString(node, 'instruct', '')
      }
      setString(node, 'ref_text', '')
    } else {
      setString(node, 'voice', '')
      setString(node, 'ref_text', request.referenceText)
      setString(node, 'instruct', request.description.trim()
        ? withLanguageHint(request.description, request.language) : '')
    }
  }
}
