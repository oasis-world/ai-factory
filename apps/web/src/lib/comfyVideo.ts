import { loadWorkflow } from './comfyClient'
import type { ComfyApiGraph, WorkflowRef } from './comfyTypes'
import type { ComicVideoRef } from './comicVideoTypes'
import { convertWorkflow } from './workflowConvert'

/** All calls go through the Vite `/comfy` proxy, same as comfyClient. */
const BASE = '/comfy'

const VIDEO_FILE = /\.(mp4|webm|mov|m4v|mkv|avi|gif|webp)$/i
const PLAYABLE_VIDEO = /\.(mp4|webm|mov|m4v)$/i

export function isVideoFilename(filename: string): boolean {
  return VIDEO_FILE.test(filename)
}

/** True for mp4/webm files a <video> element can play directly. */
export function isPlayableVideo(filename: string): boolean {
  return PLAYABLE_VIDEO.test(filename)
}

/** SpriteKiln and the unused 05 workflow stay hidden, same as card 05. */
function isHiddenWorkflow(path: string): boolean {
  const lower = path.toLowerCase()
  const name = lower.split('/').pop() ?? ''
  return lower.includes('spritekiln') || name.startsWith('05_')
}

/**
 * An image-to-video workflow needs both ends of the pipe: a LoadImage node
 * to receive the card-05 reference frame, and a video output node (SaveVideo,
 * animated savers, VHS combine, or a self-saving generate node like
 * LTX2MLXGenerate). Pure text-to-video and image-edit workflows are excluded.
 */
export function isImageToVideoGraph(graph: ComfyApiGraph): boolean {
  const types = Object.values(graph).map((node) => node.class_type)
  const hasLoadImage = types.some((type) => /^LoadImage/i.test(type))
  const hasVideoOutput = types.some((type) =>
    /SaveVideo|SaveAnimated|SaveWEBM|VideoCombine|PreviewVideo|LTX2MLXGenerate/i.test(type))
  return hasLoadImage && hasVideoOutput
}

function namedImageToVideo(path: string): boolean {
  return /i2v|image.?to.?video|img2vid/i.test(path) && !/t2v|text.?to.?video/i.test(path)
}

/** Runs at most `limit` tasks at once; ComfyUI serves files one at a time. */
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

/** Lists only saved workflows that can animate a still image into video. */
export async function listImageToVideoWorkflows(): Promise<WorkflowRef[]> {
  const response = await fetch(`${BASE}/userdata?dir=workflows&recurse=true`)
  if (!response.ok) throw new Error(`ComfyUI 返回 ${response.status}：无法读取工作流列表。`)
  const files = await response.json() as string[]
  const jsonFiles = files.filter((path) =>
    path.toLowerCase().endsWith('.json') && !isHiddenWorkflow(path))
  const results = await mapLimit(jsonFiles, 4, async (path) => {
    try {
      const converted = convertWorkflow(await loadWorkflow(path))
      return isImageToVideoGraph(converted.graph) ? toRef(path) : null
    } catch {
      return namedImageToVideo(path) ? toRef(path) : null
    }
  })
  return results
    .filter((item): item is WorkflowRef => item !== null)
    .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
}

/** The first LoadImage node receives the reference frame (start frame). */
export function findLoadImageNodeId(graph: ComfyApiGraph): string | null {
  for (const [nodeId, node] of Object.entries(graph)) {
    if (/^LoadImage/i.test(node.class_type)) return nodeId
  }
  return null
}

/**
 * Upload the card-05 reference image into ComfyUI's input folder so a
 * LoadImage widget can point at it. Returns the name to write into the
 * LoadImage `image` input (including subfolder when present).
 */
export async function uploadReferenceImage(
  blob: Blob, filename: string, signal?: AbortSignal,
): Promise<string> {
  const form = new FormData()
  form.append('image', blob, filename)
  form.append('overwrite', 'true')
  const response = await fetch(`${BASE}/upload/image`, { method: 'POST', body: form, signal })
  if (!response.ok) {
    throw new Error(`参考图上传到 ComfyUI 失败 (${response.status})：${(await response.text()).slice(0, 180)}`)
  }
  const data = await response.json() as { name?: string; subfolder?: string }
  if (!data.name) throw new Error('ComfyUI 未返回上传文件的名称。')
  return data.subfolder ? `${data.subfolder}/${data.name}` : data.name
}

interface VideoHistoryEntry {
  outputs?: Record<string, {
    images?: ComicVideoRef[]
    gifs?: ComicVideoRef[]
    videos?: ComicVideoRef[]
    animated?: boolean | [boolean]
  }>
}

/**
 * Pull every video output out of a finished history record. Stock nodes
 * report through PreviewVideo as `images` entries carrying .mp4/.webm
 * filenames (plus an `animated` flag); VideoHelper-style nodes use `gifs`.
 */
export function extractVideos(entry: VideoHistoryEntry | null): ComicVideoRef[] {
  if (!entry) return []
  const seen = new Set<string>()
  const found: ComicVideoRef[] = []
  for (const output of Object.values(entry.outputs ?? {})) {
    const animated = output.animated === true
      || (Array.isArray(output.animated) && output.animated[0] === true)
    const candidates = [
      ...(output.gifs ?? []),
      ...(output.videos ?? []),
      ...(output.images ?? []).filter((image) =>
        isVideoFilename(image.filename) || animated),
    ]
    for (const candidate of candidates) {
      const key = `${candidate.type}/${candidate.subfolder ?? ''}/${candidate.filename}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({
        filename: candidate.filename,
        subfolder: candidate.subfolder ?? '',
        type: candidate.type ?? 'output',
      })
    }
  }
  // LoadVideo / preview nodes echo the source clip back into history
  // (type "input") and encoded outputs land as "output". Only real outputs
  // belong in the record — returning the source clip made card 06 play the
  // original video instead of the freshly merged (or generated) one.
  return found
    .filter((item) => item.type !== 'input')
    .sort((a, b) => Number(b.type === 'output') - Number(a.type === 'output'))
}
