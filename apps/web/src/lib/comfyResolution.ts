import type { ComfyApiGraph } from './comfyTypes'
import {
  RESOLUTION_MULTIPLE, aspectRatioOf, clampMegapixels, megapixelsOf,
  type OutputResolution,
} from './outputResolution'

export const RESOLUTION_UNSUPPORTED_MESSAGE =
  '当前工作流没有可写入分辨率的节点（需要 Resolution Selector，或带 width / height 的画布节点，如 EmptyLatentImage）。请换一个文生图工作流。'

export interface ResolutionPatchResult {
  /** Built-in ResolutionSelector nodes whose parameters were updated. */
  selectors: number
  /** Other nodes whose width/height inputs were pinned to the chosen size. */
  nodes: number
  applied: boolean
}

function isLink(value: unknown): value is [string, number] {
  return Array.isArray(value) && value.length === 2
    && typeof value[0] === 'string' && typeof value[1] === 'number'
}

/**
 * Writes the user's chosen output size into a ComfyUI API graph.
 *
 * - ResolutionSelector nodes get matching aspect_ratio / megapixels / multiple
 *   so any untouched consumer still sees a consistent resolution.
 * - Every link coming out of ResolutionSelector's width/height outputs is
 *   replaced with the exact pixel number, because a preset ratio + two-decimal
 *   megapixels cannot express every hand-edited width/height.
 * - Any sizing node that exposes both `width` and `height` (EmptyLatentImage,
 *   EmptySD3LatentImage, EmptyFlux2LatentImage, ImageScale, ...) is pinned to
 *   the exact size as well, covering workflows without a ResolutionSelector.
 */
export function applyResolutionToGraph(
  graph: ComfyApiGraph, resolution: OutputResolution,
): ResolutionPatchResult {
  const selectorIds = new Set<string>()
  let selectors = 0
  for (const [nodeId, node] of Object.entries(graph)) {
    if (node.class_type !== 'ResolutionSelector') continue
    selectorIds.add(nodeId)
    selectors += 1
    node.inputs.aspect_ratio = aspectRatioOf(resolution.aspectRatio).label
    node.inputs.megapixels = clampMegapixels(megapixelsOf(resolution.width, resolution.height))
    node.inputs.multiple = RESOLUTION_MULTIPLE
  }

  let nodes = 0
  for (const node of Object.values(graph)) {
    if (node.class_type === 'ResolutionSelector' || !node.inputs) continue
    let touched = false
    for (const [name, value] of Object.entries(node.inputs)) {
      if (!isLink(value) || !selectorIds.has(value[0])) continue
      // ResolutionSelector outputs: slot 0 = width, slot 1 = height.
      node.inputs[name] = name === 'height' || value[1] === 1
        ? resolution.height : resolution.width
      touched = true
    }
    if ('width' in node.inputs && 'height' in node.inputs) {
      node.inputs.width = resolution.width
      node.inputs.height = resolution.height
      touched = true
    }
    if (touched) nodes += 1
  }

  return { selectors, nodes, applied: selectors > 0 || nodes > 0 }
}
