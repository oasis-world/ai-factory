import type { ComfyApiGraph, PromptSlot } from './comfyTypes'

// v5: workflows now come only from ComfyUI's saved-workflow folder.
const CONFIG_KEY = 'ai-factory-comic-s4-config-v5'

export interface Config {
  path: string
  promptSlot: string
  negativeSlot: string
}

export const EMPTY_CONFIG: Config = { path: '', promptSlot: '', negativeSlot: '' }

export function loadConfig(): Config {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    return raw ? { ...EMPTY_CONFIG, ...JSON.parse(raw) as Config } : EMPTY_CONFIG
  } catch { return EMPTY_CONFIG }
}

export function saveConfig(config: Config): void {
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)) } catch { /* ignore */ }
}

export function slotKey(slot: PromptSlot): string {
  return `${slot.nodeId}::${slot.inputName}`
}

function isLink(value: unknown): value is [string, number] {
  return Array.isArray(value) && value.length === 2
    && typeof value[0] === 'string' && typeof value[1] === 'number'
}

/** The conditioning input on a sampler identifies the active text node. */
function conditioningNode(graph: ComfyApiGraph | undefined, kind: 'positive' | 'negative'): string | null {
  if (!graph) return null
  for (const node of Object.values(graph)) {
    if (!/KSampler|CFGGuider/i.test(node.class_type)) continue
    const link = node.inputs[kind]
    if (isLink(link)) return link[0]
  }
  return null
}

export function pickPositiveSlot(slots: PromptSlot[], graph?: ComfyApiGraph): PromptSlot | null {
  const negativeId = conditioningNode(graph, 'negative')
  const positiveId = conditioningNode(graph, 'positive')
  const connected = slots.find((slot) => slot.nodeId === positiveId)
  if (connected) return connected

  const score = (slot: PromptSlot): number => {
    const value = graph?.[slot.nodeId]?.inputs?.[slot.inputName]
    if (Array.isArray(value)) return 3
    if (typeof value === 'string' && value.trim()) return 2
    return 1
  }
  const named = slots.filter((slot) => /CLIPTextEncode/i.test(slot.label) && slot.inputName === 'prompt')
  const pool = named.length ? named
    : slots.filter((slot) => slot.inputName === 'prompt' && slot.nodeId !== negativeId)
  const textPool = pool.length ? pool
    : slots.filter((slot) => slot.inputName === 'text' && slot.nodeId !== negativeId)
  const candidates = textPool.length ? textPool : slots.filter((slot) => slot.nodeId !== negativeId)
  return [...candidates].sort((a, b) => score(b) - score(a))[0] ?? null
}

export function pickNegativeSlot(
  slots: PromptSlot[], positive: PromptSlot | null, graph?: ComfyApiGraph,
): PromptSlot | null {
  const connectedId = conditioningNode(graph, 'negative')
  const connected = slots.find((slot) => slot.nodeId === connectedId && slot !== positive)
  if (connected) return connected
  return slots.find((slot) => slot !== positive
    && (/negative/i.test(slot.inputName) || /negative/i.test(slot.nodeTitle ?? ''))) ?? null
}
