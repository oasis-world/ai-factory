import { loadWorkflow } from './comfyClient'
import { pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import type { ComfyApiGraph } from './comfyTypes'
import { convertWorkflow } from './workflowConvert'

/** Load a saved text-to-image workflow and inject the cover prompt + fresh seed. */
export async function buildTextToImageGraph(
  workflowPath: string, prompt: string,
): Promise<ComfyApiGraph> {
  const converted = convertWorkflow(await loadWorkflow(workflowPath))
  const graph = structuredClone(converted.graph) as ComfyApiGraph
  const slot = pickPositiveSlot(converted.slots, converted.graph)
  if (!slot) throw new Error('这个文生图工作流里没有找到可写入的提示词输入。')
  graph[slot.nodeId].inputs[slot.inputName] = prompt
  randomizeSeeds(graph)
  return graph
}
