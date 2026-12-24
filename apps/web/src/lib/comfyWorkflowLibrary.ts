import type { ComfyApiGraph, PromptSlot } from './comfyTypes'

export function slotKey(slot: PromptSlot): string {
  return `${slot.nodeId}::${slot.inputName}`
}

/**
 * Replace every numeric seed input with a fresh random value so a regenerate
 * run produces a different image. First-time renders keep the workflow's saved
 * seed untouched; callers decide when to apply this.
 */
export function randomizeSeeds(graph: ComfyApiGraph): void {
  for (const node of Object.values(graph)) {
    for (const name of ['seed', 'noise_seed']) {
      if (typeof node.inputs?.[name] === 'number') {
        node.inputs[name] = Math.floor(Math.random() * 0xffffffff)
      }
    }
  }
}

/** First numeric seed in a graph (after randomization, to persist for reuse). */
export function readGraphSeed(graph: ComfyApiGraph): number | undefined {
  for (const node of Object.values(graph)) {
    for (const name of ['seed', 'noise_seed']) {
      const value = node.inputs?.[name]
      if (typeof value === 'number') return value
    }
  }
  return undefined
}

/** Pin every numeric seed input to a specific value for reproducible takes. */
export function applyGraphSeed(graph: ComfyApiGraph, seed: number): void {
  for (const node of Object.values(graph)) {
    for (const name of ['seed', 'noise_seed']) {
      if (typeof node.inputs?.[name] === 'number') node.inputs[name] = seed
    }
  }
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
