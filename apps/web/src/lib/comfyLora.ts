import { listLoraNames } from './comfyClient'
import type { ComfyApiGraph } from './comfyTypes'

export interface LoraSpec {
  name: string
  strengthModel: number
}

/** Qwen-Image-2.1 route: layout LoRA plus typography LoRA. */
export function qwenLoras(fontLora: string, mangaLora: string): LoraSpec[] {
  return [
    { name: mangaLora, strengthModel: 0.4 },
    { name: fontLora, strengthModel: 0.35 },
  ]
}

type Link = [string, number]

function isLink(value: unknown): value is Link {
  return Array.isArray(value) && value.length === 2
    && typeof value[0] === 'string' && typeof value[1] === 'number'
}

const isLoraNode = (type: string) => /^LoraLoader/i.test(type)

function nextIds(graph: ComfyApiGraph, count: number): string[] {
  const used = new Set(Object.keys(graph))
  let cursor = Math.max(0, ...[...used]
    .filter((key) => /^\d+$/.test(key)).map(Number)) + 1
  const result: string[] = []
  while (result.length < count) {
    const id = String(cursor++)
    if (!used.has(id)) result.push(id)
  }
  return result
}

/**
 * Chain model-only LoRAs onto the graph's terminal MODEL edge. Mutates a graph
 * the caller has already cloned, so stored workflows are never changed.
 */
export function injectLoras(graph: ComfyApiGraph, specs: LoraSpec[]): string[] {
  const usable = specs.filter((spec) => spec.name.trim())
  if (!usable.length) return []
  let modelEdge: Link | null = null
  for (const node of Object.values(graph)) {
    if (isLoraNode(node.class_type)) continue
    const model = node.inputs.model
    if (isLink(model)) { modelEdge = model; break }
  }
  if (!modelEdge) throw new Error('工作流里没有 MODEL 连线，无法套用 Qwen LoRA')

  const ids = nextIds(graph, usable.length)
  usable.forEach((spec, index) => {
    graph[ids[index]] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: {
        model: index === 0 ? modelEdge : [ids[index - 1], 0],
        lora_name: spec.name.trim(),
        strength_model: spec.strengthModel,
      },
    }
  })
  const last = ids[ids.length - 1]
  for (const [id, node] of Object.entries(graph)) {
    if (ids.includes(id)) continue
    for (const [name, value] of Object.entries(node.inputs)) {
      if (isLink(value) && value[0] === modelEdge![0] && value[1] === modelEdge![1]) {
        node.inputs[name] = [last, 0]
      }
    }
  }
  return ids
}

/** Fail early with a useful message when the LoRA files are not installed. */
export async function validateLoras(names: string[], signal?: AbortSignal): Promise<void> {
  const targets = names.map((name) => name.trim()).filter(Boolean)
  if (!targets.length) return
  let available: string[]
  try {
    available = await listLoraNames(signal)
  } catch {
    return // object_info unavailable: let ComfyUI report node errors itself
  }
  if (!available.length) return
  const missing = targets.filter((name) => !available.includes(name))
  if (missing.length) {
    throw new Error(
      `Qwen 路线缺少 LoRA 文件：${missing.join('、')}。`
      + `可用：${available.slice(0, 5).join('、')}`,
    )
  }
}
