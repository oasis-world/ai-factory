/** Shared contracts for the Prompt Engine, its providers and the Studio UI. */

export type ArtisticStyle =
  | 'cinematic'
  | 'anime'
  | 'pixel-art'
  | 'watercolor'
  | 'photorealistic'
  | '3d-render'
  | 'illustration'
  | 'cyberpunk'

export type DetailLevel = 'standard' | 'detailed'

export interface StylePreset {
  id: ArtisticStyle
  label: string
  english: string
}

export interface PromptRequest {
  idea: string
  style: ArtisticStyle
  aspectRatio: string
  detailLevel: DetailLevel
  negativePrompt: string
}

/** Structured middle representation — model-independent. */
export interface ImagePrompt {
  subject: string
  composition: string
  style: string
  lighting: string
  colorPalette: string
  details: string[]
  /** Exact line to render inside a speech bubble; empty when the panel has none. */
  dialogue: string
  negativePrompt: string
}

/** Final deliverable shown in Prompt Studio and later sent to ComfyUI. */
export interface ExpandedPrompt extends ImagePrompt {
  englishPrompt: string
  model: string
  provider: string
}

export interface GenerateOptions {
  model: string
  system: string
  prompt: string
  jsonSchema?: object
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
}

/** Add a cloud LLM provider later by implementing this interface only. */
export interface PromptProvider {
  id: string
  label: string
  listModels(): Promise<string[]>
  generate(options: GenerateOptions): Promise<string>
}
