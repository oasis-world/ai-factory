import { useCallback, useEffect, useRef, useState } from 'react'
import { checkStatus } from './comfyClient'
import { listImageToVideoWorkflows } from './comfyVideo'
import type { ComfySystemStats, WorkflowRef } from './comfyTypes'

/** Local ComfyUI connection + its saved image-to-video workflows (card 06). */
export function useComfyVideoWorkflows() {
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Auto-pick once (prefer an *i2v* name); after that respect the user's pick.
  const autoSelected = useRef(false)
  const [selectedPath, setSelectedPath] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    const stats = await checkStatus()
    setStatus(stats)
    try {
      const list = await listImageToVideoWorkflows()
      setWorkflows(list)
      setError('')
      if (!autoSelected.current && !selectedPath && list.length) {
        const target = list.find((item) => /i2v/i.test(item.name))
          ?? list.find((item) => /image.?to.?video/i.test(item.name))
          ?? list[0]
        autoSelected.current = true
        setSelectedPath(target.path)
        return
      }
      // Drop a selection whose workflow is no longer listed.
      if (selectedPath && !list.some((item) => item.path === selectedPath)) {
        setSelectedPath('')
      }
    } catch (cause) {
      setWorkflows([])
      setError(import.meta.env.DEV ? (cause instanceof Error ? cause.message : String(cause)) : '')
    } finally {
      setLoading(false)
    }
  }, [selectedPath])

  useEffect(() => {
    void Promise.resolve().then(() => { void refresh() })
  }, [refresh])

  const selectWorkflow = useCallback((path: string) => {
    setSelectedPath(path)
  }, [])

  return { status, workflows, loading, error, selectedPath, refresh, selectWorkflow }
}

export type ComfyVideoWorkflows = ReturnType<typeof useComfyVideoWorkflows>
