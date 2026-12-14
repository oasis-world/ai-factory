import { useCallback, useEffect, useRef, useState } from 'react'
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
  // Default to the "image_anima_base_v1" workflow once it is listed; after
  // that the user's pick (including clearing it) is respected for the session.
  const autoSelected = useRef(false)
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
      // Production builds have no localhost ComfyUI proxy; stay silent there.
      setError(import.meta.env.DEV ? (cause instanceof Error ? cause.message : String(cause)) : '')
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
      if (!autoSelected.current && !selectedPath) {
        const target = list.find((item) => item.name.toLowerCase() === 'image_anima_base_v1')
          ?? list.find((item) => item.name.toLowerCase().includes('image_anima_base_v1'))
        if (target) {
          autoSelected.current = true
          await loadByPath(target.path)
          return
        }
      }
      // Drop a persisted selection whose workflow is no longer listed (e.g. hidden).
      if (selectedPath && !list.some((item) => item.path === selectedPath)) {
        setSelectedPath('')
        setGraph(null)
        setPromptSlot('')
        setNegativeSlot('')
      }
    } catch (cause) {
      setWorkflows([])
      setError(import.meta.env.DEV ? (cause instanceof Error ? cause.message : String(cause)) : '')
    } finally {
      setLoading(false)
    }
  }, [selectedPath, loadByPath])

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
