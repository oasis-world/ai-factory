/** Minimal ComfyUI REST client for the local Audio Studio pipeline. */

import { convertWorkflow, type ApiGraph } from './workflow.ts'

export interface ComfyAudioRef {
  filename: string
  subfolder: string
  type: string
}

let BASE = 'http://127.0.0.1:8188'
export function setComfyBase(url: string): void {
  BASE = url.replace(/\/$/, '')
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, init)
  if (!response.ok) {
    throw new Error(`ComfyUI ${response.status}: ${(await response.text()).slice(0, 180)}`)
  }
  return await response.json() as T
}

/** Upload one reference clip into ComfyUI's input folder, reused by all chunks. */
export async function uploadAudio(bytes: Uint8Array, filename: string): Promise<string> {
  const form = new FormData()
  form.append('image', new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/wav' }), filename)
  form.append('overwrite', 'true')
  const data = await json<{ name?: string; subfolder?: string }>('/upload/image', {
    method: 'POST', body: form,
  })
  if (!data.name) throw new Error('ComfyUI 未返回上传后的参考音频文件名。')
  return data.subfolder ? `${data.subfolder}/${data.name}` : data.name
}

export async function loadWorkflowGraph(path: string): Promise<ApiGraph> {
  const raw = await json<unknown>(`/userdata/${encodeURIComponent(`workflows/${path}`)}`)
  return convertWorkflow(raw)
}

export async function submitGraph(graph: ApiGraph, clientId: string): Promise<string> {
  const data = await json<{ prompt_id?: string; error?: { message?: string }; node_errors?: Record<string, unknown> }>(
    '/prompt',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: graph, client_id: clientId }),
    },
  )
  if (data.error?.message) throw new Error(data.error.message)
  if (data.prompt_id) return data.prompt_id
  throw new Error(`工作流节点报错：${Object.keys(data.node_errors ?? {}).join('、') || '未知错误'}`)
}

interface HistoryEntry {
  outputs?: Record<string, { audio?: ComfyAudioRef[]; images?: ComfyAudioRef[] }>
  status?: { status_str?: string; messages?: Array<[string, { error?: string }]> }
}

function extractAudios(entry: HistoryEntry | null): ComfyAudioRef[] {
  const found: ComfyAudioRef[] = []
  const seen = new Set<string>()
  for (const output of Object.values(entry?.outputs ?? {})) {
    for (const item of [...(output.audio ?? []), ...(output.images ?? [])]) {
      if (!/\.(wav|mp3|flac|ogg|m4a|opus)$/i.test(item.filename)) continue
      const key = `${item.type}/${item.subfolder ?? ''}/${item.filename}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({ filename: item.filename, subfolder: item.subfolder ?? '', type: item.type ?? 'output' })
    }
  }
  return found.sort((a, b) => Number(b.type === 'output') - Number(a.type === 'output'))
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('已取消'))
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(timer); reject(new Error('已取消')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** ComfyUI wraps a single prompt's history under its prompt_id key. */
async function getHistory(promptId: string, signal?: AbortSignal): Promise<HistoryEntry | null> {
  const all = await json<Record<string, HistoryEntry>>(
    `/history/${encodeURIComponent(promptId)}`, { signal },
  )
  return all[promptId] ?? null
}

/** One-shot history lookup, used before retrying a segment so finished audio is not regenerated. */
export async function checkAudio(promptId: string): Promise<ComfyAudioRef | null> {
  const audios = extractAudios(await getHistory(promptId))
  return audios[0] ?? null
}

/** Best-effort cancel of a running ComfyUI prompt. */
export async function stopPrompt(promptId: string): Promise<void> {
  await fetch(`${BASE}/interrupt`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt_id: promptId }),
  }).catch(() => { /* best effort */ })
  await fetch(`${BASE}/queue`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delete: [promptId] }),
  }).catch(() => { /* best effort */ })
}

/** Poll one ComfyUI prompt until its saved audio appears (or an error is raised). */
export async function waitForAudio(
  promptId: string, signal?: AbortSignal, timeoutMs = 60 * 60 * 1000,
): Promise<ComfyAudioRef> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await sleep(1000, signal)
    const entry = await getHistory(promptId, signal)
    const err = entry?.status?.messages?.find(([kind]) => kind === 'execution_error')?.[1]
    if (err && typeof err === 'object') {
      const detail = 'exception_message' in err ? String(err.exception_message) : 'error' in err ? String(err.error) : ''
      throw new Error(`ComfyUI 执行失败：${detail.slice(0, 300) || '未知错误'}`)
    }
    if (entry?.status?.status_str === 'error') throw new Error('ComfyUI 执行失败')
    const audios = extractAudios(entry)
    if (audios.length) return audios[0]
  }
  throw new Error(`等待 ComfyUI 生成超时（${Math.round(timeoutMs / 60000)} 分钟）。`)
}

export async function downloadAudio(ref: ComfyAudioRef): Promise<Uint8Array> {
  const query = new URLSearchParams({
    filename: ref.filename, subfolder: ref.subfolder ?? '', type: ref.type ?? 'output',
  })
  const response = await fetch(`${BASE}/view?${query.toString()}`)
  if (!response.ok) throw new Error(`读取分段音频失败 (${response.status})`)
  return new Uint8Array(await response.arrayBuffer())
}
