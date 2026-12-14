import type {
  ComfyApiGraph, ComfyOutputImage, ComfyRunEvent, ComfySystemStats, WorkflowRef,
} from './comfyTypes'
import { convertWorkflow } from './workflowConvert'

/** All calls go through the Vite `/comfy` proxy to 127.0.0.1:8188. */
const BASE = '/comfy'

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${BASE}${path}`, { signal })
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 180)
    throw new Error(`ComfyUI 返回 ${response.status}：${detail}`)
  }
  try {
    return await response.json() as T
  } catch {
    // A static host answers /comfy/* with index.html, not JSON.
    throw new Error('无法连接本机 ComfyUI（服务器没有返回 JSON）。')
  }
}

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Available checkpoint filenames, reported by ComfyUI's node introspection. */
export async function listCheckpoints(signal?: AbortSignal): Promise<string[]> {
  const info = await getJson<Record<string, {
    input?: { required?: Record<string, unknown> }
  }>>('/object_info/CheckpointLoaderSimple', signal)
  const field = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name
  const names = Array.isArray(field) && Array.isArray(field[0]) ? field[0] : []
  return names.filter((name): name is string => typeof name === 'string')
}

/** Returns null when ComfyUI is not reachable. */
export async function checkStatus(): Promise<ComfySystemStats | null> {
  try {
    const raw = await getJson<{
      system?: { comfyui_version?: string }
      Devices?: Array<{ name?: string; type?: string }>
      devices?: Array<{ name?: string; type?: string }>
    }>('/system_stats')
    const device = raw.devices?.[0] ?? raw.Devices?.[0]
    return {
      version: raw.system?.comfyui_version ?? '未知版本',
      device: device?.name ?? device?.type ?? '未知设备',
    }
  } catch {
    return null
  }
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

/** S4 has no image input: only pure text-to-image workflows can be used. */
function isTextToImage(raw: unknown): boolean {
  const graph = convertWorkflow(raw)
  const types = Object.values(graph.graph).map((node) => node.class_type)
  if (types.some((type) => /^Load(Image|Video)|ImageLoad/i.test(type))) return false
  if (types.some((type) => /SaveAnimated|SaveWEBM|SaveGIF/i.test(type))) return false
  if (!graph.slots.length) return false
  return types.some((type) => /^(SaveImage|PreviewImage)/i.test(type))
}

/** Names alone are a safe fallback when a workflow cannot be loaded or parsed. */
function namedTextToImage(path: string): boolean {
  return /t2i|text.?to.?image|text_to_|from_text/i.test(path)
}

/** Runs at most `limit` tasks at once; ComfyUI serves files one request at a time. */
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

/** SpriteKiln and the unused 05 workflow stay hidden for now. */
function isHiddenWorkflow(path: string): boolean {
  const lower = path.toLowerCase()
  const name = lower.split('/').pop() ?? ''
  return lower.includes('spritekiln') || name.startsWith('05_')
}

/** Lists only saved workflows that can generate an image from text alone. */
export async function listWorkflows(): Promise<WorkflowRef[]> {
  const files = await getJson<string[]>('/userdata?dir=workflows&recurse=true')
  const jsonFiles = files.filter((path) =>
    path.toLowerCase().endsWith('.json') && !isHiddenWorkflow(path))
  const results = await mapLimit(jsonFiles, 4, async (path) => {
    try {
      // A successful structural check is authoritative — don't override it by name.
      return isTextToImage(await loadWorkflow(path)) ? toRef(path) : null
    } catch {
      return namedTextToImage(path) ? toRef(path) : null
    }
  })
  return results
    .filter((item): item is WorkflowRef => item !== null)
    .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
}

/** Loads one saved workflow (UI format JSON). */
export async function loadWorkflow(path: string): Promise<unknown> {
  // ComfyUI's /userdata/{file} route takes one segment; slashes must be encoded.
  return getJson<unknown>(`/userdata/${encodeURIComponent(`workflows/${path}`)}`)
}

export async function submitPrompt(
  graph: ComfyApiGraph, clientId: string, signal?: AbortSignal,
): Promise<string> {
  const response = await fetch(`${BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: graph, client_id: clientId }),
    signal,
  })
  if (!response.ok) throw new Error(`提交任务失败 (${response.status})：${(await response.text()).slice(0, 180)}`)
  const data = await response.json() as {
    prompt_id?: string
    node_errors?: Record<string, unknown>
    error?: { message?: string }
  }
  if (data.error?.message) throw new Error(data.error.message)
  // ComfyUI validates each output branch separately: a UI-only node (e.g.
  // CreateBoundingBoxes' canvas state) can be reported in node_errors while
  // the prompt is still queued because another output validated. A prompt_id
  // means the job is really running, so only fail when none was returned.
  if (data.prompt_id) return data.prompt_id
  const errors = Object.keys(data.node_errors ?? {})
  if (errors.length) throw new Error(`工作流节点报错：${errors.join('、')}`)
  throw new Error('ComfyUI 未返回任务 ID')
}

interface HistoryEntry {
  outputs?: Record<string, { images?: ComfyOutputImage[] }>
  status?: { status_str?: string; messages?: Array<[string, { error?: string }]> }
}

export async function getHistory(promptId: string, signal?: AbortSignal): Promise<HistoryEntry | null> {
  const all = await getJson<Record<string, HistoryEntry>>(`/history/${encodeURIComponent(promptId)}`, signal)
  return all[promptId] ?? null
}

/** Pulls every image output out of a finished ComfyUI history record. */
export function extractImages(entry: HistoryEntry | null): ComfyOutputImage[] {
  if (!entry) return []
  return Object.values(entry.outputs ?? {}).flatMap((output) => output.images ?? [])
}

export function findHistoryError(entry: HistoryEntry | null): string | null {
  const message = entry?.status?.messages?.find(([kind]) => kind === 'execution_error')
  return message?.[1]?.error ?? (entry?.status?.status_str === 'error' ? 'ComfyUI 执行失败' : null)
}

export function imageUrl(image: ComfyOutputImage): string {
  // A locally uploaded replacement carries its own data URL; every caller
  // (preview, export, plaza publish) then uses it exactly like a render.
  if (image.dataUrl) return image.dataUrl
  const query = new URLSearchParams({
    filename: image.filename,
    subfolder: image.subfolder ?? '',
    type: image.type ?? 'output',
  })
  return `${BASE}/view?${query.toString()}`
}

/**
 * Really stop one submitted prompt in ComfyUI. Newer servers expose an atomic
 * `POST /api/jobs/{id}/cancel`; older ones are covered by a targeted
 * `POST /interrupt { prompt_id }` plus `POST /queue { delete: [id] }`, which
 * removes a still-pending prompt. The local abort alone only stops polling.
 */
export async function stopPrompt(promptId: string): Promise<void> {
  const cancel = await fetch(
    `${BASE}/api/jobs/${encodeURIComponent(promptId)}/cancel`, { method: 'POST' },
  ).catch(() => null)
  if (cancel?.ok) {
    const data = await cancel.json().catch(() => null) as { cancelled?: boolean } | null
    if (data?.cancelled) return
  }
  // Targeted interrupt: only stops this prompt if it is still the running one.
  await fetch(`${BASE}/interrupt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt_id: promptId }),
  }).catch(() => { /* best effort */ })
  // Always drop it from the queue as well (pending items disappear here).
  await fetch(`${BASE}/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delete: [promptId] }),
  }).catch(() => { /* best effort */ })
}

/** Websocket gives real sampling progress; callers still poll history for completion. */
export function watchProgress(
  clientId: string, onEvent: (event: ComfyRunEvent) => void,
): () => void {
  let socket: WebSocket | null = null
  try {
    const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    socket = new WebSocket(`${scheme}//${window.location.host}${BASE}/ws?clientId=${encodeURIComponent(clientId)}`)
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') return
      try {
        const data = JSON.parse(event.data) as {
          type?: string
          data?: { prompt_id?: string; value?: number; max?: number; node?: string }
        }
        if (data.type !== 'progress' || !data.data?.prompt_id) return
        onEvent({
          promptId: data.data.prompt_id,
          value: data.data.value ?? 0,
          max: data.data.max ?? 1,
          node: data.data.node,
        })
      } catch {
        /* ignore malformed frames */
      }
    }
    socket.onerror = () => { /* polling still works without websocket */ }
  } catch {
    socket = null
  }
  return () => { try { socket?.close() } catch { /* ignore */ } }
}

export { toMessage }
