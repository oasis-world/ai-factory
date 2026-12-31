/** Self-contained ComfyUI workflow helpers for the Node-side Audio Studio. */

export type ApiGraph = Record<string, { class_type: string; inputs: Record<string, unknown> }>

interface UiNode {
  id: string | number
  type: string
  mode?: number
  inputs?: Array<{ name: string; widget?: { name?: string }; link?: number | null; widgetValue?: unknown }>
  widgets_values?: unknown[]
  widgets_values_named?: Record<string, unknown>
}
interface UiWorkflow { nodes?: UiNode[]; links?: Array<[number, string | number, number, string | number, number, string]> }

const WIDGET_NAMES: Record<string, string[]> = {
  LoadAudio: ['audio'],
  SaveAudio: ['filename_prefix'],
  MLXVoiceClone: [
    'model', 'text', 'seed', 'control_after_generate', 'steps', 'cfg',
    'temperature', 'unload_after', 'ref_text', 'instruct', 'voice', 'language', 'custom_model',
  ],
  LTX2MLXModelLoader: ['model_dir', 'pipeline_type', 'low_ram', 'custom_model_dir'],
  LTX2MLXGenerate: ['prompt', 'height', 'width', 'num_frames', 'seed', 'control_after_generate', 'cfg_scale', 'frame_rate', 'filename_prefix', 'seconds'],
}

export function isApiGraph(raw: unknown): raw is ApiGraph {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const values = Object.values(raw as Record<string, unknown>)
  return values.length > 0 && values.every((v) =>
    !!v && typeof v === 'object' && typeof (v as { class_type?: unknown }).class_type === 'string')
}

/** Convert ComfyUI's saved UI workflow into an API graph (mirrors web workflowConvert). */
export function convertWorkflow(raw: unknown): ApiGraph {
  if (isApiGraph(raw)) return structuredClone(raw)
  const ui = raw as UiWorkflow
  if (!Array.isArray(ui.nodes)) throw new Error('无法识别 ComfyUI 工作流格式')
  const links = new Map<number, { from: string; slot: number }>(
    (ui.links ?? []).map(([id, from, slot]) => [id, { from: String(from), slot: Number(slot) }]),
  )
  const graph: ApiGraph = {}
  for (const node of ui.nodes) {
    if (node.mode === 4) continue
    const id = String(node.id)
    const inputs: Record<string, unknown> = {}
    const declared = node.inputs ?? []
    for (const input of declared) {
      if (input.link != null && links.has(input.link)) {
        const origin = links.get(input.link)!
        inputs[input.name] = [origin.from, origin.slot]
        continue
      }
      if (input.widgetValue !== undefined) inputs[input.name] = input.widgetValue
    }
    if (node.widgets_values_named) {
      for (const [name, value] of Object.entries(node.widgets_values_named)) {
        if (!(name in inputs)) inputs[name] = value
      }
    }
    const widgetDeclared = (node.inputs ?? []).flatMap((input) => input.widget?.name ? [input.widget.name] : [])
    const use = widgetDeclared.length >= (node.widgets_values?.length ?? 0)
      ? widgetDeclared : (WIDGET_NAMES[node.type] ?? widgetDeclared)
    ;(node.widgets_values ?? []).forEach((value, index) => {
      const name = use[index]
      if (!name) return
      if (!(name in inputs) || (inputs[name] === '' && typeof value === 'string' && value !== '')) {
        inputs[name] = value
      }
    })
    graph[id] = { class_type: node.type, inputs }
  }
  return graph
}

const TTS_NODE = /tts|qwen.*tts|voxcpm|mlxvoiceclone/i

export interface TextSlot { nodeId: string; inputName: string }

/** Prefer a `text` widget on a TTS engine node. */
export function pickTextSlot(graph: ApiGraph): TextSlot | null {
  const entries = Object.entries(graph)
  const onTts = entries.filter(([, n]) => TTS_NODE.test(n.class_type))
  for (const [nodeId, node] of [...onTts, ...entries]) {
    for (const name of ['text', 'prompt', 'target_text', 'script']) {
      if (typeof node.inputs[name] === 'string') return { nodeId, inputName: name }
    }
  }
  return null
}

export function findStringSlot(graph: ApiGraph, names: string[]): TextSlot | null {
  const entries = Object.entries(graph)
  for (const [nodeId, node] of entries) {
    for (const name of names) {
      if (typeof node.inputs[name] === 'string') return { nodeId, inputName: name }
    }
  }
  return null
}

export function findLoadAudioId(graph: ApiGraph): string | null {
  return Object.entries(graph).find(([, n]) => /LoadAudio/i.test(n.class_type))?.[0] ?? null
}

export function setReferenceAudio(graph: ApiGraph, nodeId: string, filename: string): void {
  const inputs = graph[nodeId]?.inputs
  if (!inputs) return
  for (const name of ['audio', 'file', 'path', 'audio_path']) {
    if (typeof inputs[name] === 'string') { inputs[name] = filename; return }
  }
  const key = Object.keys(inputs).find((k) => typeof inputs[k] === 'string' && /audio|file/i.test(k))
  if (key) inputs[key] = filename
}

export function pinSeeds(graph: ApiGraph, seed: number): void {
  for (const node of Object.values(graph)) {
    for (const key of ['seed', 'noise_seed']) {
      if (typeof node.inputs[key] === 'number') node.inputs[key] = seed
    }
  }
}
