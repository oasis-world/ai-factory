import { useCallback, useState } from 'react'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

export type RenderProvider = 'local' | 'router' | 'connector'

/** Registry-driven: adding another cloud model only needs an entry here. */
export const ROUTER_IMAGE_MODELS = [
  { id: 'kling/kling-image-4.0', label: 'Kling Image 4.0' },
] as const

export const DEFAULT_ROUTER_IMAGE_MODEL: string = ROUTER_IMAGE_MODELS[0].id

/** Kling Image 4.0 request body: one square page, one image. */
export function klingPageBody(prompt: string): unknown {
  return {
    contents: [{ type: 'prompt', text: prompt }],
    settings: { aspect_ratio: '1:1', n: 1, resolution: '2k', result_type: 'single' },
  }
}

/** Pull image URLs out of Kling's native result payload. */
export function extractKlingImageUrls(data: unknown): string[] {
  const root = data as {
    code?: number
    data?: Array<{ status?: string; outputs?: Array<{ type?: string; url?: string }> }>
  } | null
  if (!root || root.code !== 0 || !Array.isArray(root.data)) return []
  return root.data.flatMap((task) => task.outputs ?? [])
    .filter((output) => output.type === 'image' && typeof output.url === 'string')
    .map((output) => output.url as string)
}

/** Persisted choice between local ComfyUI, Comfy Router and the local connector queue. */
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
