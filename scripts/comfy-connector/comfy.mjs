/** Minimal ComfyUI HTTP client for the connector (same routes the web app uses). */

export function createComfyClient(baseUrl) {
  const base = baseUrl.replace(/\/$/, '')

  async function getJson(path) {
    const response = await fetch(`${base}${path}`)
    if (!response.ok) throw new Error(`ComfyUI ${path} 返回 ${response.status}：${(await response.text()).slice(0, 180)}`)
    return response.json()
  }

  async function systemStats() {
    try {
      const raw = await getJson('/system_stats')
      return { version: raw.system?.comfyui_version ?? '未知版本' }
    } catch {
      return null
    }
  }

  /** Saved workflow paths (UI format JSON files under workflows/). */
  async function listWorkflowPaths() {
    const files = await getJson('/userdata?dir=workflows&recurse=true')
    return files.filter((path) => path.toLowerCase().endsWith('.json') && !isHiddenWorkflow(path))
  }

  async function loadWorkflow(path) {
    return getJson(`/userdata/${encodeURIComponent(`workflows/${path}`)}`)
  }

  /** Mirrors the web app: a returned prompt_id means the job really runs. */
  async function submitPrompt(graph, clientId) {
    const response = await fetch(`${base}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: graph, client_id: clientId }),
    })
    if (!response.ok) {
      throw new Error(`提交到 ComfyUI 失败 (${response.status})：${(await response.text()).slice(0, 300)}`)
    }
    const data = await response.json()
    if (data.error?.message) throw new Error(data.error.message)
    if (data.prompt_id) return data.prompt_id
    const errors = Object.keys(data.node_errors ?? {})
    if (errors.length) throw new Error(`工作流节点报错：${errors.join('、')}`)
    throw new Error('ComfyUI 未返回任务 ID')
  }

  async function getHistory(promptId) {
    const all = await getJson(`/history/${encodeURIComponent(promptId)}`)
    return all[promptId] ?? null
  }

  /** Really stop one prompt; mirrors stopPrompt in comfyClient.ts. */
  async function stopPrompt(promptId) {
    try {
      const cancel = await fetch(`${base}/api/jobs/${encodeURIComponent(promptId)}/cancel`, { method: 'POST' })
      if (cancel.ok) {
        const data = await cancel.json().catch(() => null)
        if (data?.cancelled) return
      }
    } catch { /* older servers: interrupt + queue delete below */ }
    await fetch(`${base}/interrupt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt_id: promptId }),
    }).catch(() => {})
    await fetch(`${base}/queue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delete: [promptId] }),
    }).catch(() => {})
  }

  function viewUrl(image) {
    const query = new URLSearchParams({
      filename: image.filename,
      subfolder: image.subfolder ?? '',
      type: image.type ?? 'output',
    })
    return `${base}/view?${query.toString()}`
  }

  async function downloadImage(image) {
    const response = await fetch(viewUrl(image))
    if (!response.ok) throw new Error(`下载结果图失败 (${response.status})：${image.filename}`)
    return Buffer.from(await response.arrayBuffer())
  }

  /** Fail fast when a checkpoint-based workflow's model is not installed here. */
  async function validateCheckpoint(graph) {
    const name = Object.values(graph)
      .find((node) => node.class_type === 'CheckpointLoaderSimple')?.inputs?.ckpt_name
    if (typeof name !== 'string' || !name.trim()) return
    const info = await getJson('/object_info/CheckpointLoaderSimple')
    const field = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name
    const available = Array.isArray(field) && Array.isArray(field[0]) ? field[0] : []
    if (available.length && !available.includes(name)) {
      throw new Error(
        `工作流需要的 checkpoint 未安装：${name}。请放进 models/checkpoints，或换一个工作流。`
        + `当前可用：${available.slice(0, 5).join('、')}`,
      )
    }
  }

  return {
    base, systemStats, listWorkflowPaths, loadWorkflow,
    submitPrompt, getHistory, stopPrompt, downloadImage, validateCheckpoint,
  }
}

function isHiddenWorkflow(path) {
  const lower = path.toLowerCase()
  const name = lower.split('/').pop() ?? ''
  return lower.includes('spritekiln') || name.startsWith('05_')
}

/** Pull every image output out of a finished history record. */
export function extractImages(entry) {
  if (!entry) return []
  return Object.values(entry.outputs ?? {}).flatMap((output) => output.images ?? [])
}

export function findHistoryError(entry) {
  const message = entry?.status?.messages?.find(([kind]) => kind === 'execution_error')
  return message?.[1]?.error ?? (entry?.status?.status_str === 'error' ? 'ComfyUI 执行失败' : null)
}

/** Content type for an uploaded result, from the ComfyUI filename suffix. */
export function contentTypeOf(filename) {
  if (/\.jpe?g$/i.test(filename)) return 'image/jpeg'
  if (/\.webp$/i.test(filename)) return 'image/webp'
  return 'image/png'
}
