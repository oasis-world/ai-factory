import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkflowRef } from './comfyTypes'
import {
  fetchConnectorWorkflowRaw, fetchLatestConnector,
  isConnectorOnline, listConnectorWorkflowPaths, type ConnectorHeartbeat,
} from './comfyJobs'
import { convertWorkflow } from './workflowConvert'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

export { fetchConnectorWorkflowRaw }

/**
 * Same text-to-image filter as the local list: structural check first (the
 * synced raw JSON converts with the shared converter), name heuristics after.
 */
function connectorWorkflowRef(path: string, raw: unknown): WorkflowRef | null {
  const parts = path.split('/')
  const name = parts[parts.length - 1].replace(/\.json$/i, '')
  try {
    const graph = convertWorkflow(raw)
    const types = Object.values(graph.graph).map((node) => node.class_type)
    const ok = !types.some((type) => /^Load(Image|Video)|ImageLoad/i.test(type))
      && !types.some((type) => /SaveAnimated|SaveWEBM|SaveGIF/i.test(type))
      && graph.slots.length > 0
      && types.some((type) => /^(SaveImage|PreviewImage)/i.test(type))
    if (!ok) return null
  } catch {
    if (!/t2i|text.?to.?image|text_to_|from_text/i.test(path)) return null
  }
  return {
    path, name,
    folder: parts.length > 1 ? parts.slice(0, -1).join(' / ') : '根目录',
    source: 'installed',
  }
}

/**
 * Connector-side counterpart of useComfyWorkflows: the workflow list comes
 * from the synced comfy_workflows table (the browser cannot reach the local
 * ComfyUI), and `online` follows the connector heartbeat.
 */
export function useConnectorWorkflows() {
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [heartbeat, setHeartbeat] = useState<ConnectorHeartbeat | null>(null)
  const [selectedPath, setSelectedPath] = useState(() =>
    readJson<string>(STORAGE_KEYS.connectorWorkflow, ''))
  const autoSelected = useRef(false)

  const selectWorkflow = useCallback((path: string) => {
    setSelectedPath(path)
    writeJson(STORAGE_KEYS.connectorWorkflow, path)
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [connector, paths] = await Promise.all([
        fetchLatestConnector().catch(() => null),
        listConnectorWorkflowPaths(),
      ])
      setHeartbeat(connector)
      const refs: WorkflowRef[] = []
      // Sequential on purpose: the synced raw JSONs can be large, and the
      // list is refreshed by hand rather than polled.
      for (const { path } of paths) {
        try {
          const ref = connectorWorkflowRef(path, await fetchConnectorWorkflowRaw(path))
          if (ref) refs.push(ref)
        } catch { /* one unreadable workflow must not hide the rest */ }
      }
      refs.sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
      setWorkflows(refs)
      setError('')
      setSelectedPath((current) => {
        if (current && refs.some((item) => item.path === current)) return current
        const target = refs.find((item) => item.name.toLowerCase() === 'image_anima_base_v1')
          ?? refs.find((item) => item.name.toLowerCase().includes('image_anima_base_v1'))
        const next = target?.path ?? ''
        if (!autoSelected.current) autoSelected.current = true
        if (next) writeJson(STORAGE_KEYS.connectorWorkflow, next)
        return next
      })
    } catch (cause) {
      setWorkflows([])
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => { void refresh() })
  }, [refresh])

  /**
   * Heartbeat-only re-check for polling while the 05 card is visible.
   * Returns the fresh online state (null when the read failed) so the caller
   * can spot an offline → online reconnect and re-pull the workflow list.
   */
  const refreshHeartbeat = useCallback(async (): Promise<boolean | null> => {
    try {
      const next = await fetchLatestConnector()
      setHeartbeat(next)
      return isConnectorOnline(next)
    } catch { return null } /* offline reads as offline; the card shows the hint */
  }, [])

  return {
    workflows, loading, error, heartbeat,
    online: isConnectorOnline(heartbeat),
    selectedPath, selectWorkflow, refresh, refreshHeartbeat,
  }
}

export type ConnectorWorkflows = ReturnType<typeof useConnectorWorkflows>
