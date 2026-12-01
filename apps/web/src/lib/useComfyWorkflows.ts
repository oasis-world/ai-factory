import { useCallback, useEffect, useState } from 'react'
import { checkStatus, listWorkflows, loadWorkflow } from './comfyClient'
import type { ComfySystemStats, WorkflowGraph, WorkflowRef } from './comfyTypes'
import {
  loadConfig, pickNegativeSlot, pickPositiveSlot, saveConfig, slotKey,
} from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'

export { slotKey } from './comfyWorkflowLibrary'

/** ComfyUI connection, its saved workflows and the prompt-slot mapping. */
export function useComfyWorkflows() {
  const initial = loadConfig()
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedPath, setSelectedPath] = useState(initial.path)
  const [graph, setGraph] = useState<WorkflowGraph | null>(null)
  const [promptSlot, setPromptSlot] = useState(initial.promptSlot)
  const [negativeSlot, setNegativeSlot] = useState(initial.negativeSlot)

  useEffect(() => {
    saveConfig({ path: selectedPath, promptSlot, negativeSlot })
  }, [selectedPath, promptSlot, negativeSlot])

  const applySlots = useCallback((converted: WorkflowGraph) => {
    const positive = pickPositiveSlot(converted.slots, converted.graph)
    const negative = pickNegativeSlot(converted.slots, positive, converted.graph)
    setPromptSlot(positive ? slotKey(positive) : '')
    setNegativeSlot(negative && positive && slotKey(negative) !== slotKey(positive)
      ? slotKey(negative) : '')
  }, [])

  const loadByPath = useCallback(async (path: string) => {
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
  useEffect(() => {
    if (selectedPath && !graph) {
      void Promise.resolve().then(() => { void loadByPath(selectedPath) })
    }
    // Run once on mount; later loads are explicit user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    status, workflows, loading, error, setError, selectedPath, graph,
    promptSlot, negativeSlot, setPromptSlot, setNegativeSlot,
    refresh, selectWorkflow: loadByPath,
  }
}

export type ComfyWorkflows = ReturnType<typeof useComfyWorkflows>
