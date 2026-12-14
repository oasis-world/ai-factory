import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'
import { cancelComfyJob, type ComfyJob, type ConnectorHeartbeat } from './comfyJobs'

const POLL_MS = 3000
const JOB_LIMIT = 40

function toUserError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message
    : cause && typeof cause === 'object' && 'message' in cause
      ? String((cause as { message: unknown }).message)
      : String(cause)
  if (/comfy_jobs|comfy_connectors|schema cache|PGRST205|Could not find the table/i.test(message)) {
    return '连接器表还没创建：请在共享 Supabase 项目的 SQL Editor 运行本仓库 supabase/schema.sql 后刷新。'
  }
  return message
}

/** Admin data for the localhost-only connector page: heartbeat + job queue, polled. */
export function useConnectorAdmin() {
  const [connectors, setConnectors] = useState<ConnectorHeartbeat[]>([])
  const [jobs, setJobs] = useState<ComfyJob[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。')
      setLoading(false)
      return
    }
    try {
      const supabase = await getSupabaseClient()
      const [connectorRes, jobRes] = await Promise.all([
        supabase.from('comfy_connectors')
          .select('id, status, last_seen_at').order('last_seen_at', { ascending: false }),
        supabase.from('comfy_jobs')
          .select('id, workflow_name, prompt_text, status, progress, error, result_path, '
            + 'result_filename, prompt_id, connector_id, cancel_requested, '
            + 'created_at, started_at, finished_at')
          .order('created_at', { ascending: false }).limit(JOB_LIMIT),
      ])
      if (connectorRes.error) throw connectorRes.error
      if (jobRes.error) throw jobRes.error
      setConnectors((connectorRes.data ?? []).map((row) => {
        const status = (row.status ?? {}) as Record<string, unknown>
        return {
          id: String(row.id),
          comfyOnline: status.comfyOnline === true,
          comfyVersion: typeof status.comfyVersion === 'string' ? status.comfyVersion : undefined,
          currentJobId: typeof status.currentJobId === 'string' ? status.currentJobId : null,
          workflowsSynced: typeof status.workflowsSynced === 'number' ? status.workflowsSynced : undefined,
          lastSeenAt: String(row.last_seen_at),
        }
      }))
      setJobs((jobRes.data ?? []) as unknown as ComfyJob[])
      setError('')
    } catch (cause: unknown) {
      setError(toUserError(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => { void refresh() })
    const timer = window.setInterval(() => { void refresh() }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const stopJob = useCallback(async (jobId: string) => {
    await cancelComfyJob(jobId).catch(() => { /* next poll shows the truth */ })
    void refresh()
  }, [refresh])

  const retryJob = useCallback(async (jobId: string) => {
    try {
      const supabase = await getSupabaseClient()
      const { error: updateError } = await supabase.from('comfy_jobs').update({
        status: 'queued', progress: 0, error: null, result_path: null,
        result_filename: null, prompt_id: null, connector_id: null,
        cancel_requested: false, started_at: null, finished_at: null,
        updated_at: new Date().toISOString(),
      }).eq('id', jobId)
      if (updateError) throw updateError
    } catch { /* poll surfaces the state */ }
    void refresh()
  }, [refresh])

  const deleteJob = useCallback(async (jobId: string) => {
    try {
      const supabase = await getSupabaseClient()
      await supabase.from('comfy_jobs').delete().eq('id', jobId)
    } catch { /* poll surfaces the state */ }
    void refresh()
  }, [refresh])

  return { connectors, jobs, loading, error, refresh, stopJob, retryJob, deleteJob }
}

export type ConnectorAdmin = ReturnType<typeof useConnectorAdmin>
