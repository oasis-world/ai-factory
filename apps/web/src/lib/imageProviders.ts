import { useCallback, useState } from 'react'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

/**
 * Render channel for the 05 card. 'router' is a placeholder tab only —
 * the Comfy Router cloud path was removed and shows a coming-soon hint.
 */
export type RenderProvider = 'local' | 'router' | 'connector'

/** Persisted choice between local ComfyUI, the connector queue, and the cloud placeholder. */
export function useRenderProvider() {
  const [provider, setProvider] = useState<RenderProvider>(() => {
    const saved = readJson<RenderProvider>(STORAGE_KEYS.renderProvider, 'local')
    return saved === 'router' || saved === 'connector' ? saved : 'local'
  })
  const select = useCallback((next: RenderProvider) => {
    setProvider(next)
    writeJson(STORAGE_KEYS.renderProvider, next)
  }, [])
  return { provider, select }
}
