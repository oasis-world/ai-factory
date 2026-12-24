import { TTS_NODE } from './comfyAudio'
import { loadWorkflow } from './comfyClient'
import { pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { findLoadImageNodeId } from './comfyVideo'
import type { ComfyApiGraph, WorkflowGraph, WorkflowRef } from './comfyTypes'
import { convertWorkflow } from './workflowConvert'

/** All calls go through the Vite `/comfy` proxy, same as comfyClient. */
const BASE = '/comfy'

/** SpriteKiln and the unused 05 workflow stay hidden, same as the other lists. */
function isHiddenWorkflow(path: string): boolean {
  const lower = path.toLowerCase()
  const name = lower.split('/').pop() ?? ''
  return lower.includes('spritekiln') || name.startsWith('05_')
}

/**
 * An image-to-image (edit) workflow takes a reference image via LoadImage,
 * writes a prompt, and saves a still image. Video, audio and TTS graphs are
 * excluded; upscalers without a prompt slot are excluded as well.
 */
export function isImageEditGraph(converted: WorkflowGraph): boolean {
  const types = Object.values(converted.graph).map((node) => node.class_type)
  if (!types.some((type) => /^LoadImage/i.test(type))) return false
  if (!types.some((type) => /^(SaveImage|PreviewImage)/i.test(type))) return false
  if (types.some((type) =>
    /SaveVideo|SaveAnimated|SaveWEBM|VideoCombine|PreviewVideo|LTX2MLXGenerate/i.test(type))) {
    return false
  }
  if (types.some((type) =>
    /SaveAudio|PreviewAudio|SaveAudioAdvanced|AudioSave/i.test(type) || TTS_NODE.test(type))) {
    return false
  }
  return !!pickPositiveSlot(converted.slots, converted.graph)
}

function namedImageEdit(path: string): boolean {
  return /(?:^|[_\-\s])(?:edit|img2img|image.?to.?image)(?:[_\-\s.]|$)/i.test(path)
}

async function mapLimit<T, R>(
  items: T[], limit: number, task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await task(items[index])
    }
  }))
  return results
}

function toRef(path: string): WorkflowRef {
  const parts = path.split('/')
  const name = parts[parts.length - 1].replace(/\.json$/i, '')
  return {
    path, name,
    folder: parts.length > 1 ? parts.slice(0, -1).join(' / ') : '根目录',
    source: 'installed',
  }
}

/** Lists saved ComfyUI workflows that can restyle a reference image. */
export async function listImageEditWorkflows(): Promise<WorkflowRef[]> {
  const files = await fetch(`${BASE}/userdata?dir=workflows&recurse=true`).then(async (response) => {
    if (!response.ok) throw new Error(`ComfyUI 返回 ${response.status}：无法读取工作流列表。`)
    return await response.json() as string[]
  })
  const jsonFiles = files.filter((path) =>
    path.toLowerCase().endsWith('.json') && !isHiddenWorkflow(path))
  const results = await mapLimit(jsonFiles, 4, async (path) => {
    try {
      const converted = convertWorkflow(await loadWorkflow(path))
      return isImageEditGraph(converted) ? toRef(path) : null
    } catch {
      return namedImageEdit(path) ? toRef(path) : null
    }
  })
  return results
    .filter((item): item is WorkflowRef => item !== null)
    .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
}

/** Load an edit workflow and inject the uploaded reference + style prompt. */
export async function buildImageEditGraph(
  workflowPath: string, imageName: string, prompt: string,
): Promise<ComfyApiGraph> {
  const converted = convertWorkflow(await loadWorkflow(workflowPath))
  const graph = structuredClone(converted.graph) as ComfyApiGraph
  const loadImageId = findLoadImageNodeId(graph)
  if (!loadImageId) throw new Error('这个图生图工作流没有 LoadImage 节点，无法接收参考图。')
  const slot = pickPositiveSlot(converted.slots, converted.graph)
  if (slot) {
    graph[slot.nodeId].inputs[slot.inputName] = prompt
  } else {
    const sampler = Object.values(graph).find((node) => /MfluxModelSampler/i.test(node.class_type))
    if (!sampler) throw new Error('这个图生图工作流里没有找到可写入的提示词输入。')
    sampler.inputs.prompt = prompt
  }
  graph[loadImageId].inputs.image = imageName
  randomizeSeeds(graph)
  return graph
}
