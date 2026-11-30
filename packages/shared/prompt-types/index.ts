/** Shared contracts for the Prompt Engine, its providers and the Studio UI. */

export type ArtisticStyle =
  // 漫画流派
  | 'american-modern'
  | 'american-1950'
  | 'anime'          // 日式漫画 / 动漫（合并原 Japanese 与 anime）
  | 'nihonga'
  | 'franco-belgian'
  | 'haddock'
  | 'humanoid'
  | 'flying-saucer'
  | 'armorican'
  | 'photonovel'
  // 绘画与影像
  | 'cinematic'
  | 'photorealistic' // 合并原写实摄影与 Stock photo
  | 'watercolor'
  | 'klimt'
  | 'medieval'
  | 'egyptian'
  | 'pixel-art'
  | '3d-render'
  // 数字与幻想
  | 'illustration'
  | 'cyberpunk'

export type DetailLevel = 'standard' | 'detailed'

export interface StylePreset {
  id: ArtisticStyle
  label: string
  /** Short English style tag inserted into the LLM request. */
  english: string
  /** Targeted visual rules for this style, inserted into the LLM request. */
  guidance: string
  /** Conflicting styles that must be explicitly excluded for this style. */
  avoid: string
  /** Dropdown grouping in the UI. */
  group: '漫画流派' | '绘画与影像' | '数字与幻想'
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
