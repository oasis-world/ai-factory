import type { ComfyApiGraph, PromptSlot, WorkflowGraph } from './comfyTypes'
import { flattenSubgraphs, type FlatGraph, type FlatNode } from './subgraphFlatten'

interface UiWorkflow { nodes?: unknown[] }

function isNote(type: string): boolean {
  return /note|markdown|reroute/i.test(type)
}

/**
 * Only text-like inputs are injectable. Names such as `positive`/`negative`
 * on CFGGuider/KSampler carry CONDITIONING — writing a string into them makes
 * ComfyUI fail with `string index out of range` in convert_cond.
 */
function looksLikePrompt(name: string, type?: string): boolean {
  if (/^(prompt|text|caption)$/i.test(name)) return true
  if (/negative.?prompt/i.test(name)) return true
  return type === 'STRING' && /prompt|text|caption|negative/i.test(name)
}

function collectSlots(
  nodeId: string, nodeType: string, names: string[], types: Map<string, string>,
): PromptSlot[] {
  return names
    .filter((name) => looksLikePrompt(name, types.get(name)))
    .map((name) => ({ nodeId, inputName: name, label: `${nodeType} · ${name}` }))
}

function isApiGraph(raw: unknown): raw is ComfyApiGraph {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const values = Object.values(raw as Record<string, unknown>)
  return values.length > 0 && values.every((value) =>
    !!value && typeof value === 'object'
    && typeof (value as { class_type?: unknown }).class_type === 'string')
}

function fromApiGraph(graph: ComfyApiGraph): WorkflowGraph {
  const slots: PromptSlot[] = []
  const classes = new Set<string>()
  for (const [nodeId, node] of Object.entries(graph)) {
    classes.add(node.class_type)
    slots.push(...collectSlots(nodeId, node.class_type, Object.keys(node.inputs ?? {}), new Map()))
  }
  return { graph, slots, nodeCount: Object.keys(graph).length, classes: [...classes] }
}

/** Follows bypassed (mode 2) nodes so their upstream link is preserved. */
function resolveLink(
  linkId: number, links: Map<number, { from: string; slot: number }>,
  nodes: Map<string, FlatNode>, seen = new Set<number>(),
): [string, number] | null {
  if (seen.has(linkId)) return null
  seen.add(linkId)
  const link = links.get(linkId)
  if (!link) return null
  const origin = nodes.get(link.from)
  if (origin?.mode === 2) {
    const passthrough = origin.inputs?.find((input) => input.link !== null)
    if (passthrough?.link != null) return resolveLink(passthrough.link, links, nodes, seen)
  }
  if (origin?.mode === 4) return null
  return [link.from, link.slot]
}

function fromFlatGraph(flat: FlatGraph): WorkflowGraph {
  const nodeMap = new Map(flat.nodes.map((node) => [node.id, node]))
  const links = new Map<number, { from: string; slot: number }>()
  for (const link of flat.links) {
    links.set(link.id, { from: link.from, slot: link.slot })
  }

  const graph: ComfyApiGraph = {}
  const slots: PromptSlot[] = []
  const classes = new Set<string>()
  for (const node of flat.nodes) {
    const id = node.id
    if (isNote(node.type) || node.mode === 4) continue
    const inputs: Record<string, unknown> = {}
    const types = new Map<string, string>()
    for (const input of node.inputs) {
      types.set(input.name, input.type ?? '')
      if (input.link != null) {
        const resolved = resolveLink(input.link, links, nodeMap)
        if (resolved) { inputs[input.name] = resolved; continue }
      }
      if (input.widgetValue !== undefined) inputs[input.name] = input.widgetValue
    }
    if (node.widgets_values_named) {
      for (const [name, value] of Object.entries(node.widgets_values_named)) {
        if (!(name in inputs)) inputs[name] = value
      }
    } else {
      const widgets = node.inputs.filter((input) => input.widget) ?? []
      node.widgets_values?.forEach((value, index) => {
        const name = widgets[index]?.widget?.name ?? widgets[index]?.name
        if (name && !(name in inputs)) inputs[name] = value
      })
    }
    graph[id] = { class_type: node.type, inputs }
    classes.add(node.type)
    slots.push(...collectSlots(id, node.type, Object.keys(inputs), types))
  }
  return { graph, slots, nodeCount: Object.keys(graph).length, classes: [...classes] }
}

/** Accepts both API-format graphs and ComfyUI's saved UI-format workflows. */
export function convertWorkflow(raw: unknown): WorkflowGraph {
  if (isApiGraph(raw)) return fromApiGraph(raw)
  if (raw && typeof raw === 'object' && Array.isArray((raw as UiWorkflow).nodes)) {
    return fromFlatGraph(flattenSubgraphs(raw as Parameters<typeof flattenSubgraphs>[0]))
  }
  throw new Error('无法识别工作流格式：请粘贴 ComfyUI 的 API 格式或工作流 JSON')
}
