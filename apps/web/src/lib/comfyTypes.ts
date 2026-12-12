/** Shared contracts for the local ComfyUI bridge (S4). */

export type WorkflowSource = 'installed'

export interface WorkflowRef {
  /** Path relative to ComfyUI's workflows folder (installed) or a local id. */
  path: string
  name: string
  folder: string
  source: WorkflowSource
}

/** A node in ComfyUI's API-format prompt graph. */
export interface ComfyApiNode {
  class_type: string
  inputs: Record<string, unknown>
}

export type ComfyApiGraph = Record<string, ComfyApiNode>

export interface PromptSlot {
  nodeId: string
  inputName: string
  label: string
  /** UI-format node title, e.g. "Negative Prompt", used to tell CLIPTextEncode nodes apart. */
  nodeTitle?: string
}

export interface WorkflowGraph {
  graph: ComfyApiGraph
  slots: PromptSlot[]
  nodeCount: number
  classes: string[]
}

export interface ComfyOutputImage {
  filename: string
  subfolder: string
  type: string
  /** Locally uploaded page image carried inline; wins over the ComfyUI file. */
  dataUrl?: string
}

export interface ComfyRunEvent {
  promptId: string
  value: number
  max: number
  node?: string
}

export interface ComfySystemStats {
  version: string
  device: string
}
