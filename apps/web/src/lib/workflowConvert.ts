import type { ComfyApiGraph, PromptSlot, WorkflowGraph } from './comfyTypes'
import { flattenSubgraphs, type FlatGraph, type FlatNode } from './subgraphFlatten'

interface UiWorkflow { nodes?: unknown[] }

/**
 * Older UI-format workflows keep widget values only in `widgets_values`, while
 * `inputs` lists linked sockets alone. Without this table those values (prompt
 * text, checkpoint, sampler settings) never reach the API graph.
 */
const WIDGET_NAMES: Record<string, string[]> = {
  CheckpointLoaderSimple: ['ckpt_name'],
  CLIPTextEncode: ['text'],
  EmptyLatentImage: ['width', 'height', 'batch_size'],
  EmptySD3LatentImage: ['width', 'height', 'batch_size'],
  KSampler: ['seed', 'control_after_generate', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise'],
  SaveImage: ['filename_prefix'],
  PreviewImage: [],
  SaveAudio: ['filename_prefix'],
  SaveAudioMP3: ['filename_prefix', 'quality'],
  PreviewAudio: [],
  LoadAudio: ['audio'],
  VAEDecode: [],
  LoraLoaderModelOnly: ['lora_name', 'strength_model'],
  LoraLoader: ['lora_name', 'strength_model', 'strength_clip'],
  VAELoader: ['vae_name'],
  CLIPLoader: ['clip_name', 'type'],
  UNETLoader: ['unet_name', 'weight_dtype'],
  KSamplerSelect: ['sampler_name'],
  BasicScheduler: ['scheduler', 'steps', 'denoise'],
  // ComfyUI-MLX-Audio MLXVoiceClone (Qwen3-TTS / VoxCPM2): UI workflows serialize
  // required widgets first, then optional widgets; seed's control_after_generate
  // sits right after seed.
  MLXVoiceClone: ['model', 'text', 'seed', 'control_after_generate', 'steps', 'cfg', 'temperature', 'unload_after', 'ref_text', 'instruct', 'voice', 'language', 'custom_model'],
  // Qwen3-TTS node pack (1038lab/ComfyUI-QwenTTS): widget-only inputs
  // (text/speaker/instruct) live solely in widgets_values, in this order.
  AILab_Qwen3TTSCustomVoice: ['text', 'speaker', 'model_size', 'language', 'instruct', 'unload_models', 'seed', 'control_after_generate'],
  AILab_Qwen3TTSCustomVoice_Advanced: ['text', 'speaker', 'model_size', 'device', 'precision', 'language', 'instruct', 'max_new_tokens', 'do_sample', 'top_p', 'top_k', 'temperature', 'repetition_penalty', 'attention', 'unload_models', 'seed', 'control_after_generate'],
  AILab_Qwen3TTSVoiceDesign: ['text', 'instruct', 'model_size', 'language', 'unload_models', 'seed', 'control_after_generate'],
  AILab_Qwen3TTSVoiceDesign_Advanced: ['text', 'instruct', 'model_size', 'device', 'precision', 'language', 'max_new_tokens', 'do_sample', 'top_p', 'top_k', 'temperature', 'repetition_penalty', 'attention', 'unload_models', 'seed', 'control_after_generate'],
  AILab_Qwen3TTSVoiceClone: ['target_text', 'model_size', 'language', 'reference_text', 'x_vector_only', 'unload_models', 'seed', 'control_after_generate'],
  AILab_Qwen3TTSVoiceClone_Advanced: ['target_text', 'model_size', 'device', 'precision', 'language', 'reference_text', 'x_vector_only', 'max_new_tokens', 'do_sample', 'top_p', 'top_k', 'temperature', 'repetition_penalty', 'attention', 'unload_models', 'seed', 'control_after_generate'],
  // VoxCPM2 nodes (Saganaki22/ComfyUI-VoxCPM2). The Clone node's
  // reference_audio is an AUDIO socket, not a widget, so it is absent here.
  VoxCPM2_TTS: ['model_name', 'lora_name', 'voice_description', 'text', 'cfg_value', 'inference_timesteps', 'max_tokens', 'normalize_text', 'seed', 'control_after_generate', 'force_offload', 'dtype', 'device', 'torch_compile'],
  VoxCPM2_Clone: ['model_name', 'lora_name', 'voice_description', 'text', 'prompt_text', 'cfg_value', 'inference_timesteps', 'max_tokens', 'normalize_text', 'enable_denoiser', 'seed', 'control_after_generate', 'force_offload', 'dtype', 'device', 'enable_asr', 'retry_max_attempts', 'retry_threshold', 'torch_compile'],
  // MLX image-edit workflow (mflux): legacy UI nodes with widget-only values.
  MfluxModelLoader: ['model', 'quantize', 'base_model', 'model_path', 'lora', 'controlnet_path', 'controlnet_strength', 'keep_loaded', 'free_comfy_first', 'bake_lora'],
  MfluxModelSampler: ['prompt', 'params_mode', 'negative_prompt', 'seed', 'control_after_generate', 'steps', 'guidance', 'width', 'height', 'scheduler', 'preset', 'strict_caption_validation', 'image_strength', 'mask_mode', 'mask_feather', 'live_preview', 'preview_stride', 'control_type', 'pid_decode', 'pid_degrade_sigma', 'shift', 'sigma_schedule', 'mcf_max_change'],
  MfluxImage: ['strength'],
  LTX2MLXModelLoader: ['model_dir', 'pipeline_type', 'low_ram', 'custom_model_dir'],
  LTX2MLXGenerate: ['prompt', 'height', 'width', 'num_frames', 'seed', 'control_after_generate', 'cfg_scale', 'frame_rate', 'filename_prefix', 'seconds'],
}

function isNote(type: string): boolean {
  return /note|markdown|reroute/i.test(type)
}

/**
 * Only text-like inputs are injectable. Names such as `positive`/`negative`
 * on CFGGuider/KSampler carry CONDITIONING — writing a string into them makes
 * ComfyUI fail with `string index out of range` in convert_cond.
 */
function looksLikePrompt(name: string, type?: string): boolean {
  if (/^(prompt|text|caption|target_text)$/i.test(name)) return true
  if (/negative.?prompt/i.test(name)) return true
  return type === 'STRING' && /prompt|text|caption|negative/i.test(name)
}

function collectSlots(
  node: FlatNode | { id: string; class_type?: string; title?: string },
  names: string[], types: Map<string, string>,
): PromptSlot[] {
  const nodeType = 'type' in node ? node.type : node.class_type ?? ''
  return names
    .filter((name) => looksLikePrompt(name, types.get(name)))
    .map((name) => ({
      nodeId: node.id, inputName: name,
      label: `${nodeType} · ${name}`,
      nodeTitle: node.title,
    }))
}

function isApiGraph(raw: unknown): raw is ComfyApiGraph {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const values = Object.values(raw as Record<string, unknown>)
  return values.length > 0 && values.every((value) =>
    !!value && typeof value === 'object'
    && typeof (value as { class_type?: unknown }).class_type === 'string')
}

function fromApiGraph(graph: ComfyApiGraph): WorkflowGraph {
  const slots: PromptSlot[] = []
  const classes = new Set<string>()
  for (const [nodeId, node] of Object.entries(graph)) {
    classes.add(node.class_type)
    slots.push(...collectSlots({ id: nodeId, class_type: node.class_type },
      Object.keys(node.inputs ?? {}), new Map()))
  }
  return { graph, slots, nodeCount: Object.keys(graph).length, classes: [...classes] }
}

/** Follows bypassed (mode 2) nodes so their upstream link is preserved. */
function resolveLink(
  linkId: number, links: Map<number, { from: string; slot: number }>,
  nodes: Map<string, FlatNode>, seen = new Set<number>(),
): [string, number] | null {
  if (seen.has(linkId)) return null
  seen.add(linkId)
  const link = links.get(linkId)
  if (!link) return null
  const origin = nodes.get(link.from)
  if (origin?.mode === 2) {
    const passthrough = origin.inputs?.find((input) => input.link !== null)
    if (passthrough?.link != null) return resolveLink(passthrough.link, links, nodes, seen)
  }
  if (origin?.mode === 4) return null
  return [link.from, link.slot]
}

/**
 * Modern UI nodes expose widget names in `inputs`, but a few widgets (notably
 * KSampler's `control_after_generate`) live only in `widgets_values`. Align the
 * declared names against the per-type order instead of appending the extras at
 * the end, which would shift every following value.
 */
function widgetNames(node: FlatNode): string[] {
  const declared = node.inputs.flatMap((input) => input.widget?.name ? [input.widget.name] : [])
  const fallback = WIDGET_NAMES[node.type] ?? []
  const valueCount = node.widgets_values?.length ?? 0
  if (!declared.length || !fallback.length || declared.length >= valueCount) {
    return declared.length ? declared : fallback
  }

  const names: string[] = []
  let cursor = 0
  for (const name of fallback) {
    if (!declared.includes(name)) {
      names.push(name)
      continue
    }
    const index = declared.indexOf(name, cursor)
    if (index < 0) continue
    while (cursor < index) names.push(declared[cursor++])
    names.push(name)
    cursor += 1
  }
  while (cursor < declared.length) names.push(declared[cursor++])
  return names
}

function fromFlatGraph(flat: FlatGraph): WorkflowGraph {
  const nodeMap = new Map(flat.nodes.map((node) => [node.id, node]))
  const links = new Map<number, { from: string; slot: number }>()
  for (const link of flat.links) {
    links.set(link.id, { from: link.from, slot: link.slot })
  }

  const graph: ComfyApiGraph = {}
  const slots: PromptSlot[] = []
  const classes = new Set<string>()
  for (const node of flat.nodes) {
    const id = node.id
    if (isNote(node.type) || node.mode === 4) continue
    const inputs: Record<string, unknown> = {}
    const types = new Map<string, string>()
    for (const input of node.inputs) {
      types.set(input.name, input.type ?? '')
      if (input.link != null) {
        const resolved = resolveLink(input.link, links, nodeMap)
        if (resolved) { inputs[input.name] = resolved; continue }
      }
      if (input.widgetValue !== undefined) inputs[input.name] = input.widgetValue
    }
    const positional = new Map<string, unknown>()
    const names = widgetNames(node)
    node.widgets_values?.forEach((value, index) => {
      const name = names[index]
      if (name) positional.set(name, value)
    })
    if (node.widgets_values_named) {
      for (const [name, value] of Object.entries(node.widgets_values_named)) {
        if (!(name in inputs)) inputs[name] = value
      }
    }
    // Newer frontends also serialize `widgets_values_named`, which can be stale
    // for optional widgets (e.g. LTX2MLXModelLoader.custom_model_dir = "" while
    // the positional widgets_values has the local model path). Fill missing
    // inputs from positional values and repair empty strings with them.
    for (const [name, value] of positional) {
      if (!(name in inputs)) { inputs[name] = value; continue }
      if (inputs[name] === '' && typeof value === 'string' && value !== '') inputs[name] = value
    }
    graph[id] = { class_type: node.type, inputs }
    classes.add(node.type)
    slots.push(...collectSlots(node, Object.keys(inputs), types))
  }
  return { graph, slots, nodeCount: Object.keys(graph).length, classes: [...classes] }
}

/** Accepts both API-format graphs and ComfyUI's saved UI-format workflows. */
export function convertWorkflow(raw: unknown): WorkflowGraph {
  if (isApiGraph(raw)) return fromApiGraph(raw)
  if (raw && typeof raw === 'object' && Array.isArray((raw as UiWorkflow).nodes)) {
    return fromFlatGraph(flattenSubgraphs(raw as Parameters<typeof flattenSubgraphs>[0]))
  }
  throw new Error('无法识别工作流格式：请粘贴 ComfyUI 的 API 格式或工作流 JSON')
}
