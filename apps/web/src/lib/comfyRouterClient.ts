/**
 * Browser client for our own server proxy. The Comfy API key never appears
 * here: all calls go to /api/comfy-router, which is backed by the Vite dev
 * middleware or the Supabase Edge Function.
 */
export interface RouterStatus {
  request_id: string
  status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED'
  queue_position?: number
  error_type?: string
}
export interface RouterSubmit {
  request_id: string
  status: string
  queue_position?: number
}

export class RouterError extends Error {
  status: number
  errorType?: string
  constructor(message: string, status: number, errorType?: string) {
    super(message)
    this.status = status
    this.errorType = errorType
  }
}

async function call(path: string, init?: RequestInit): Promise<{
  data: unknown
  status: number
  retryAfter: number
  errorType?: string
}> {
  let response: Response
  try {
    response = await fetch(`/api/comfy-router/${path}`, init)
  } catch {
    throw new RouterError('连接不到 Comfy Router 服务端代理。', 0)
  }
  const text = await response.text()
  let data: unknown = {}
  try { data = text ? JSON.parse(text) : {} } catch { /* non-JSON upstream */ }
  const retryAfter = Number(response.headers.get('Retry-After') ?? 0)
  const errorType = response.headers.get('X-Comfy-Error-Type') ?? undefined
  if (!response.ok) {
    const message = (data as { error?: string } | null)?.error
      ?? (data as { message?: string } | null)?.message
      ?? `Comfy Router 请求失败 (${response.status})`
    // TEMP: Kling Image 4.0 is $0 during the Dec 7-13 promo, but Router still
    // rejects an unfunded workspace before body validation (402).
    if (response.status === 402) throw new RouterError(
      'Comfy Router 工作空间余额为 0，请求在计费预检阶段被拒绝。'
      + 'Kling Image 4.0 在 12/7–13 的免费活动只把单价降为 0，不会跳过这个预检：'
      + '请到 platform.comfy.org/settings/billing 充值少量 credits 后重试。',
      402, errorType,
    )
    throw new RouterError(message, response.status, errorType)
  }
  return { data, status: response.status, retryAfter, errorType }
}

export async function routerConfigured(): Promise<boolean> {
  try {
    const { data } = await call('config')
    return !!(data as { configured?: boolean }).configured
  } catch {
    return false
  }
}

export async function routerSubmit(model: string, body: unknown): Promise<RouterSubmit> {
  const { data } = await call('submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, body }),
  })
  const result = data as Partial<RouterSubmit>
  if (!result.request_id) throw new RouterError('Comfy Router 没有返回 request_id。', 201)
  return result as RouterSubmit
}

export async function routerStatus(model: string, requestId: string): Promise<{
  status: RouterStatus
  retryAfter: number
}> {
  const params = new URLSearchParams({ model, requestId })
  const { data, retryAfter } = await call(`status?${params}`)
  return { status: data as RouterStatus, retryAfter }
}

export async function routerResult(model: string, requestId: string): Promise<{
  data: unknown
  pending: boolean
}> {
  const params = new URLSearchParams({ model, requestId })
  const { data, status } = await call(`result?${params}`)
  return { data, pending: status === 202 }
}

export async function routerCancel(model: string, requestId: string): Promise<void> {
  const params = new URLSearchParams({ model, requestId })
  await call(`cancel?${params}`, { method: 'PUT' })
}
