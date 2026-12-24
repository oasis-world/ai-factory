import { useCallback, useEffect, useRef, useState } from 'react'
import { checkStatus } from './comfyClient'
import { listImageEditWorkflows } from './comfyImageEdit'
import type { ComfySystemStats, WorkflowRef } from './comfyTypes'

/** Local ComfyUI connection + saved image-to-image (edit) workflows. */
export function useImageEditWorkflows() {
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const autoSelected = useRef(false)
  const [selectedPath, setSelectedPath] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    const stats = await checkStatus()
    setStatus(stats)
    if (!stats) {
      setWorkflows([])
      setLoading(false)
      return
    }
    try {
      const list = await listImageEditWorkflows()
      setWorkflows(list)
      setError('')
      if (!autoSelected.current && !selectedPath && list.length) {
        const safe = list.filter((item) => !/uncensored/i.test(item.name))
        const pool = safe.length ? safe : list
        const target = pool.find((item) => /flux2.?klein.*mlx.*edit/i.test(item.name))
          ?? pool.find((item) => /flux2.?klein/i.test(item.name) && /edit/i.test(item.name))
          ?? pool.find((item) => /edit/i.test(item.name))
          ?? pool.find((item) => /img2img/i.test(item.name))
          ?? pool[0]
        autoSelected.current = true
        setSelectedPath(target.path)
        return
      }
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

export type ImageEditWorkflows = ReturnType<typeof useImageEditWorkflows>
