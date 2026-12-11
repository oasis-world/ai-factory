import { useCallback, useEffect, useState } from 'react'
import { checkStatus, listWorkflows, loadWorkflow } from './comfyClient'
import type { ComfySystemStats, WorkflowGraph, WorkflowRef } from './comfyTypes'
import { pickNegativeSlot, pickPositiveSlot, slotKey } from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'

export { slotKey } from './comfyWorkflowLibrary'

/** ComfyUI connection, its saved workflows and the prompt-slot mapping. */
export function useComfyWorkflows() {
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // No workflow is auto-selected: generation uses exactly the workflow the
  // user picks in card 05, and a manual pick lasts only for this session.
  const [selectedPath, setSelectedPath] = useState('')
  const [graph, setGraph] = useState<WorkflowGraph | null>(null)
  const [promptSlot, setPromptSlot] = useState('')
  const [negativeSlot, setNegativeSlot] = useState('')

  const applySlots = useCallback((converted: WorkflowGraph) => {
    const positive = pickPositiveSlot(converted.slots, converted.graph)
    const negative = pickNegativeSlot(converted.slots, positive, converted.graph)
    setPromptSlot(positive ? slotKey(positive) : '')
    setNegativeSlot(negative && positive && slotKey(negative) !== slotKey(positive)
      ? slotKey(negative) : '')
  }, [])

  const loadByPath = useCallback(async (path: string) => {
    // An empty path only clears the selection. Loading it would hit
    // ComfyUI's /userdata route with "workflows/" and get a 403.
    if (!path) {
      setSelectedPath('')
      setGraph(null)
      setPromptSlot('')
      setNegativeSlot('')
      setError('')
      return
    }
    try {
      const converted = convertWorkflow(await loadWorkflow(path))
      setGraph(converted)
      setSelectedPath(path)
      setError('')
      // Mapping is hidden in the UI, so always apply the default slots.
      applySlots(converted)
    } catch (cause) {
      setGraph(null)
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }, [applySlots])

  const refresh = useCallback(async () => {
    setLoading(true)
    const stats = await checkStatus()
    setStatus(stats)
    try {
      const list = await listWorkflows()
      setWorkflows(list)
      setError('')
      // Drop a persisted selection whose workflow is no longer listed (e.g. hidden).
      if (selectedPath && !list.some((item) => item.path === selectedPath)) {
        setSelectedPath('')
        setGraph(null)
        setPromptSlot('')
        setNegativeSlot('')
      }
    } catch (cause) {
      setWorkflows([])
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }, [selectedPath])

  useEffect(() => {
    void Promise.resolve().then(() => { void refresh() })
  }, [refresh])

  return {
    status, workflows, loading, error, setError, selectedPath, graph,
    promptSlot, negativeSlot, setPromptSlot, setNegativeSlot,
    refresh, selectWorkflow: loadByPath,
  }
}

export type ComfyWorkflows = ReturnType<typeof useComfyWorkflows>
