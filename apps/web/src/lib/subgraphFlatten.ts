/** Flattens ComfyUI UI-format subgraph instances into a single executable node graph. */

export interface FlatInput {
  name: string
  type?: string
  link: number | null
  widget?: { name?: string }
  widgetValue?: unknown
}

export interface FlatNode {
  id: string
  type: string
  title?: string
  mode?: number
  inputs: FlatInput[]
  widgets_values?: unknown[]
  widgets_values_named?: Record<string, unknown>
}

interface FlatLink {
  id: number
  from: string
  slot: number
  to: string
  targetSlot: number
}

/** `linkIdMap` maps this level's raw link ids to globally unique flattened ids. */
export interface FlatGraph {
  nodes: FlatNode[]
  links: FlatLink[]
  linkIdMap: Map<number, number>
}

type RawInput = {
  name: string
  type?: string
  link?: number | null
  widget?: { name?: string }
}
type RawNode = {
  id: number | string
  type: string
  title?: string
  mode?: number
  inputs?: RawInput[]
  widgets_values?: unknown[]
  widgets_values_named?: Record<string, unknown>
}
type RawLink = number[] | {
  id: number
  origin_id: number | string
  origin_slot: number
  target_id: number | string
  target_slot: number
}
type SubgraphDef = {
  id: string
  inputNode?: { id: number | string }
  outputNode?: { id: number | string }
  inputs?: Array<{ name: string }>
  nodes?: RawNode[]
  links?: RawLink[]
}
type RawWorkflow = {
  nodes?: RawNode[]
  links?: RawLink[]
  definitions?: { subgraphs?: SubgraphDef[] }
}

function normalizeNode(raw: RawNode, prefix: string): FlatNode {
  return {
    id: `${prefix}${raw.id}`,
    type: raw.type,
    title: raw.title,
    mode: raw.mode,
    inputs: (raw.inputs ?? []).map((input) => ({
      name: input.name,
      type: input.type,
      link: typeof input.link === 'number' ? input.link : null,
      widget: input.widget,
    })),
    widgets_values: raw.widgets_values,
    widgets_values_named: raw.widgets_values_named,
  }
}

function normalizeLink(raw: RawLink, id: number, prefix: string): FlatLink {
  return Array.isArray(raw)
    ? {
        id, from: `${prefix}${raw[1]}`, slot: raw[2],
        to: `${prefix}${raw[3]}`, targetSlot: raw[4],
      }
    : {
        id, from: `${prefix}${raw.origin_id}`, slot: raw.origin_slot,
        to: `${prefix}${raw.target_id}`, targetSlot: raw.target_slot,
      }
}

function rawLinkId(raw: RawLink): number {
  return Array.isArray(raw) ? raw[0] : raw.id
}

/** Replaces subgraph instances with inner nodes; refs use `<instance>:<inner>` ids. */
export function flattenSubgraphs(raw: RawWorkflow): FlatGraph {
  const subgraphs = new Map((raw.definitions?.subgraphs ?? []).map((item) => [item.id, item]))
  let nextLinkId = 1

  const build = (nodes: RawNode[], links: RawLink[], prefix: string): FlatGraph => {
    const flatNodes: FlatNode[] = []
    const flatLinks: FlatLink[] = []
    // Main graphs and subgraphs reuse link ids; remap them to unique ids here.
    const linkIdMap = new Map<number, number>()
    const sourceLinks = links.map((link) => {
      const id = nextLinkId++
      linkIdMap.set(rawLinkId(link), id)
      return normalizeLink(link, id, prefix)
    })
    const outputs = new Map<string, Map<number, { from: string; slot: number }>>()

    for (const node of nodes) {
      const subgraph = subgraphs.get(node.type)
      if (!subgraph) {
        const flat = normalizeNode(node, prefix)
        for (const input of flat.inputs) {
          if (input.link != null) input.link = linkIdMap.get(input.link) ?? null
        }
        flatNodes.push(flat)
        continue
      }
      const instanceId = `${prefix}${node.id}`
      const innerPrefix = `${instanceId}:`
      const inputNode = `${innerPrefix}${subgraph.inputNode?.id ?? -10}`
      const outputNode = `${innerPrefix}${subgraph.outputNode?.id ?? -20}`
      const innerNodes = (subgraph.nodes ?? []).filter((item) =>
        String(item.id) !== String(subgraph.inputNode?.id ?? -10)
        && String(item.id) !== String(subgraph.outputNode?.id ?? -20))
      const inner = build(innerNodes, subgraph.links ?? [], innerPrefix)

      for (const innerNode of inner.nodes) {
        for (const input of innerNode.inputs) {
          if (input.link == null) continue
          const link = inner.links.find((item) => item.id === input.link)
          if (!link) { input.link = null; continue }
          if (link.from !== inputNode) continue
          const name = node.inputs?.[link.slot]?.name ?? subgraph.inputs?.[link.slot]?.name ?? ''
          const outer = sourceLinks.find((item) =>
            item.to === `${prefix}${node.id}` && item.targetSlot === link.slot)
          if (outer) {
            const merged: FlatLink = {
              id: nextLinkId++, from: outer.from, slot: outer.slot,
              to: innerNode.id, targetSlot: 0,
            }
            inner.links.push(merged)
            input.link = merged.id
          } else {
            // Named widgets are authoritative when present: a subgraph input
            // with no named value is link-only (e.g. MiniMax's last_frame),
            // and falling back to the positional list fills it with an
            // unrelated widget's value. Positional fallback is only for
            // workflows that carry no named values at all.
            input.widgetValue = node.widgets_values_named
              ? node.widgets_values_named[name]
              : node.widgets_values?.[link.slot]
            input.link = null
          }
        }
      }
      const exposed = new Map<number, { from: string; slot: number }>()
      for (const link of inner.links) {
        if (link.to === outputNode) {
          exposed.set(link.targetSlot, { from: link.from, slot: link.slot })
        }
      }
      outputs.set(instanceId, exposed)
      flatNodes.push(...inner.nodes)
      flatLinks.push(...inner.links.filter((link) => link.to !== outputNode && link.from !== inputNode))
    }

    for (const link of sourceLinks) {
      const target = outputs.get(link.from)?.get(link.slot)
      flatLinks.push(target ? { ...link, from: target.from, slot: target.slot } : link)
    }
    return { nodes: flatNodes, links: flatLinks, linkIdMap }
  }

  return build(raw.nodes ?? [], raw.links ?? [], '')
}
