import { loadWorkflow } from './comfyClient'
import { applyResolutionToGraph, RESOLUTION_UNSUPPORTED_MESSAGE } from './comfyResolution'
import { applyGraphSeed, pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import type { ComfyApiGraph } from './comfyTypes'
import type { OutputResolution } from './outputResolution'
import { STORY_COVER_RESOLUTION } from './storyCoverPrompt'
import { convertWorkflow } from './workflowConvert'

/** Load a saved text-to-image workflow, inject the cover prompt, size and fresh seed. */
export async function buildTextToImageGraph(
  workflowPath: string,
  prompt: string,
  resolution: OutputResolution = STORY_COVER_RESOLUTION,
  seed?: number,
): Promise<ComfyApiGraph> {
  const converted = convertWorkflow(await loadWorkflow(workflowPath))
  const graph = structuredClone(converted.graph) as ComfyApiGraph
  const slot = pickPositiveSlot(converted.slots, converted.graph)
  if (!slot) throw new Error('这个文生图工作流里没有找到可写入的提示词输入。')
  graph[slot.nodeId].inputs[slot.inputName] = prompt
  if (!applyResolutionToGraph(graph, resolution).applied) {
    throw new Error(RESOLUTION_UNSUPPORTED_MESSAGE)
  }
  if (typeof seed === 'number') applyGraphSeed(graph, seed)
  else randomizeSeeds(graph)
  return graph
}
