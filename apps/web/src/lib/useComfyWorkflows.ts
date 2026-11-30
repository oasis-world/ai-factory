import { useCallback, useEffect, useState } from 'react'
import { checkStatus, listWorkflows, loadWorkflow } from './comfyClient'
import type {
  ComfyApiGraph, ComfySystemStats, PromptSlot, WorkflowGraph, WorkflowRef,
} from './comfyTypes'
import { convertWorkflow } from './workflowConvert'

// v3: adds the Qwen-Image route and its two LoRA filenames.
const CONFIG_KEY = 'ai-factory-comic-s4-config-v3'
const IMPORT_KEY = 'ai-factory-comic-s4-imports-v1'

export type ComfyRoute = 'default' | 'qwen'

interface ImportedWorkflow { id: string; name: string; raw: unknown }
interface Config {
  path: string
  promptSlot: string
  negativeSlot: string
  route: ComfyRoute
  fontLora: string
  mangaLora: string
}
const EMPTY_CONFIG: Config = {
  path: '', promptSlot: '', negativeSlot: '',
  route: 'qwen',
  fontLora: 'Qwen-Image-2.1-Font.safetensors',
  mangaLora: 'qwen-image-2.1-turbo-manga-lora-v2.safetensors',
}

function loadConfig(): Config {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    return raw ? { ...EMPTY_CONFIG, ...JSON.parse(raw) } : EMPTY_CONFIG
  } catch { return EMPTY_CONFIG }
}

function loadImported(): ImportedWorkflow[] {
  try {
    const raw = localStorage.getItem(IMPORT_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed as ImportedWorkflow[] : []
  } catch { return [] }
}

export function slotKey(slot: PromptSlot): string {
  return `${slot.nodeId}::${slot.inputName}`
}

export function pickPositiveSlot(slots: PromptSlot[], graph?: ComfyApiGraph): PromptSlot | null {
  // A connected text input is almost always the active positive branch;
  // empty widget inputs tend to be the negative placeholder.
  const score = (slot: PromptSlot): number => {
    const value = graph?.[slot.nodeId]?.inputs?.[slot.inputName]
    if (Array.isArray(value)) return 3
    if (typeof value === 'string' && value.trim()) return 2
    return 1
  }
  const named = slots.filter((slot) => /CLIPTextEncode/i.test(slot.label) && slot.inputName === 'prompt')
  const pool = named.length ? named
    : slots.filter((slot) => slot.inputName === 'prompt')
  const candidates = pool.length ? pool : slots.filter((slot) => slot.inputName === 'text')
  return [...(candidates.length ? candidates : slots)]
    .sort((a, b) => score(b) - score(a))[0] ?? null
}

export function pickNegativeSlot(slots: PromptSlot[], positive: PromptSlot | null): PromptSlot | null {
  return slots.find((slot) => /negative/i.test(slot.inputName) && slot !== positive) ?? null
}

/** ComfyUI connection, installed workflow library and prompt-slot mapping. */
export function useComfyWorkflows() {
  const initial = loadConfig()
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowRef[]>([])
  const [imported, setImported] = useState<ImportedWorkflow[]>(loadImported)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedPath, setSelectedPath] = useState(initial.path)
  const [graph, setGraph] = useState<WorkflowGraph | null>(null)
  const [promptSlot, setPromptSlot] = useState(initial.promptSlot)
  const [negativeSlot, setNegativeSlot] = useState(initial.negativeSlot)
  const [route, setRoute] = useState<ComfyRoute>(initial.route)
  const [fontLora, setFontLora] = useState(initial.fontLora)
  const [mangaLora, setMangaLora] = useState(initial.mangaLora)

  useEffect(() => {
    const config = { path: selectedPath, promptSlot, negativeSlot, route, fontLora, mangaLora }
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)) } catch { /* ignore */ }
  }, [selectedPath, promptSlot, negativeSlot, route, fontLora, mangaLora])
  useEffect(() => {
    try { localStorage.setItem(IMPORT_KEY, JSON.stringify(imported)) } catch { /* ignore */ }
  }, [imported])

  const allWorkflows = [
    ...imported.map((item): WorkflowRef => ({
      path: item.id, name: item.name, folder: '我导入的', source: 'imported',
    })),
    ...workflows,
  ]

  const loadByPath = useCallback(async (path: string) => {
    const local = imported.find((item) => item.id === path)
    try {
      const raw = local ? local.raw : await loadWorkflow(path)
      const converted = convertWorkflow(raw)
      setGraph(converted)
      setSelectedPath(path)
      setError('')
      // Mapping is hidden in the UI, so always apply the default slots.
      const positive = pickPositiveSlot(converted.slots, converted.graph)
      const negative = pickNegativeSlot(converted.slots, positive ?? null)
      setPromptSlot(positive ? slotKey(positive) : '')
      setNegativeSlot(negative && positive && slotKey(negative) !== slotKey(positive)
        ? slotKey(negative) : '')
    } catch (cause) {
      setGraph(null)
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }, [imported])

  const refresh = useCallback(async () => {
    setLoading(true)
    const stats = await checkStatus()
    setStatus(stats)
    try {
      setWorkflows(await listWorkflows())
      setError('')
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
  useEffect(() => {
    if (selectedPath && !graph) {
      void Promise.resolve().then(() => { void loadByPath(selectedPath) })
    }
    // Run once on mount; later loads are explicit user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const importWorkflow = useCallback((name: string, raw: unknown) => {
    const converted = convertWorkflow(raw)
    const item: ImportedWorkflow = {
      id: `imported:${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: name.trim() || '未命名工作流', raw,
    }
    setImported((prev) => [item, ...prev])
    setGraph(converted)
    setSelectedPath(item.id)
    const positive = pickPositiveSlot(converted.slots, converted.graph)
    setPromptSlot(positive ? slotKey(positive) : '')
    const negative = pickNegativeSlot(converted.slots, positive)
    setNegativeSlot(negative ? slotKey(negative) : '')
    return converted
  }, [])

  const removeImported = useCallback((id: string) => {
    setImported((prev) => prev.filter((item) => item.id !== id))
    if (selectedPath === id) {
      setSelectedPath('')
      setGraph(null)
    }
  }, [selectedPath])

  return {
    status, workflows: allWorkflows, loading, error, selectedPath, graph,
    promptSlot, negativeSlot, setPromptSlot, setNegativeSlot,
    route, setRoute, fontLora, setFontLora, mangaLora, setMangaLora,
    refresh, selectWorkflow: loadByPath, importWorkflow, removeImported,
  }
}

export type ComfyWorkflows = ReturnType<typeof useComfyWorkflows>
