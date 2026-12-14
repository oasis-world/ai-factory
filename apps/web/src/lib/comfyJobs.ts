import type { ComfyApiGraph } from './comfyTypes'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured, SUPABASE_URL } from './supabaseConfig'

/**
 * Data layer for the local ComfyUI connector queue (see the comfy_jobs /
 * comfy_workflows / comfy_connectors tables in supabase/schema.sql).
 * The web app never talks to the local ComfyUI in this mode: the connector
 * process on that machine claims jobs, renders locally and uploads results
 * to the comfy-renders bucket.
 */
export const RENDER_BUCKET = 'comfy-renders'

export type ComfyJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export interface ComfyJob {
  id: string
  workflow_name: string
  prompt_text: string
  status: ComfyJobStatus
  progress: number
  error: string | null
  result_path: string | null
  result_filename: string | null
  prompt_id: string | null
  connector_id: string | null
  cancel_requested: boolean
  created_at: string
  started_at: string | null
  finished_at: string | null
}

export interface ConnectorHeartbeat {
  id: string
  comfyOnline: boolean
  comfyVersion?: string
  currentJobId?: string | null
  workflowsSynced?: number
  lastSeenAt: string
}

/** Heartbeats arrive every few seconds; older than this reads as offline. */
export const CONNECTOR_ONLINE_WINDOW_MS = 15_000

export function isConnectorOnline(row: ConnectorHeartbeat | null): boolean {
  if (!row) return false
  return Date.now() - new Date(row.lastSeenAt).getTime() < CONNECTOR_ONLINE_WINDOW_MS
}

function toUserError(cause: unknown): Error {
  const message = cause instanceof Error ? cause.message
    : cause && typeof cause === 'object' && 'message' in cause
      ? String((cause as { message: unknown }).message)
      : String(cause)
  if (/comfy_jobs|comfy_workflows|comfy_connectors|schema cache|PGRST205|Could not find the table/i.test(message)) {
    return new Error('连接器表还没创建：请在共享 Supabase 项目的 SQL Editor 运行本仓库 supabase/schema.sql 后重试。')
  }
  return new Error(message)
}

async function client() {
  if (!isSupabaseConfigured()) {
    throw new Error('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY），本地连接器模式不可用。')
  }
  return getSupabaseClient()
}

/** Public URL of a finished render in the comfy-renders bucket. */
export function renderResultUrl(resultPath: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${RENDER_BUCKET}/${resultPath}`
}

/** Workflow paths synced by the connector, newest sync first. */
export async function listConnectorWorkflowPaths(): Promise<{ path: string; updatedAt: string }[]> {
  try {
    const supabase = await client()
    const { data, error } = await supabase
      .from('comfy_workflows').select('path, updated_at').order('path')
    if (error) throw error
    return (data ?? []).map((row) => ({
      path: String(row.path), updatedAt: String(row.updated_at ?? ''),
    }))
  } catch (cause) {
    throw toUserError(cause)
  }
}

/** One synced workflow's raw saved JSON (UI or API format, as synced). */
export async function fetchConnectorWorkflowRaw(path: string): Promise<unknown> {
  try {
    const supabase = await client()
    const { data, error } = await supabase
      .from('comfy_workflows').select('raw').eq('path', path).maybeSingle()
    if (error) throw error
    if (!data) throw new Error(`同步的工作流已不存在：${path}（请刷新连接器工作流）`)
    return data.raw
  } catch (cause) {
    throw toUserError(cause)
  }
}

/** Most recent connector heartbeat, or null when none has ever reported. */
export async function fetchLatestConnector(): Promise<ConnectorHeartbeat | null> {
  try {
    const supabase = await client()
    const { data, error } = await supabase
      .from('comfy_connectors').select('id, status, last_seen_at')
      .order('last_seen_at', { ascending: false }).limit(1).maybeSingle()
    if (error) throw error
    if (!data) return null
    const status = (data.status ?? {}) as Record<string, unknown>
    return {
      id: String(data.id),
      comfyOnline: status.comfyOnline === true,
      comfyVersion: typeof status.comfyVersion === 'string' ? status.comfyVersion : undefined,
      currentJobId: typeof status.currentJobId === 'string' ? status.currentJobId : null,
      workflowsSynced: typeof status.workflowsSynced === 'number' ? status.workflowsSynced : undefined,
      lastSeenAt: String(data.last_seen_at),
    }
  } catch (cause) {
    throw toUserError(cause)
  }
}

export interface SubmitJobInput {
  graph: ComfyApiGraph
  workflowName: string
  promptText: string
  ownerId?: string | null
}

/** Queue one render; the connector claims it when its turn comes. */
export async function submitComfyJob(input: SubmitJobInput): Promise<string> {
  try {
    const supabase = await client()
    const { data, error } = await supabase.from('comfy_jobs').insert({
      graph: input.graph,
      workflow_name: input.workflowName,
      prompt_text: input.promptText,
      owner_id: input.ownerId ?? null,
    }).select('id').single()
    if (error) throw error
    return String(data.id)
  } catch (cause) {
    throw toUserError(cause)
  }
}

const JOB_COLUMNS = 'id, workflow_name, prompt_text, status, progress, error, '
  + 'result_path, result_filename, prompt_id, connector_id, cancel_requested, '
  + 'created_at, started_at, finished_at'

export async function fetchComfyJob(jobId: string): Promise<ComfyJob> {
  try {
    const supabase = await client()
    const { data, error } = await supabase
      .from('comfy_jobs').select(JOB_COLUMNS).eq('id', jobId).maybeSingle()
    if (error) throw error
    if (!data) throw new Error('任务记录已不存在（可能已被清理）。')
    return data as unknown as ComfyJob
  } catch (cause) {
    throw toUserError(cause)
  }
}

/** Ask the connector to stop: queued jobs die at once, running ones get interrupted. */
export async function cancelComfyJob(jobId: string): Promise<void> {
  try {
    const supabase = await client()
    const { data } = await supabase
      .from('comfy_jobs').select('status').eq('id', jobId).maybeSingle()
    const patch = data?.status === 'queued'
      ? { cancel_requested: true, status: 'cancelled', finished_at: new Date().toISOString() }
      : { cancel_requested: true }
    const { error } = await supabase
      .from('comfy_jobs').update(patch).eq('id', jobId)
    if (error) throw error
  } catch (cause) {
    throw toUserError(cause)
  }
}
