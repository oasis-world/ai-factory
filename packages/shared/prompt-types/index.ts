/** Shared contracts for the Prompt Engine, its providers and the Studio UI. */

export type ArtisticStyle =
  // 漫画流派
  | 'american-modern'
  | 'american-1970'  // 1970s 美式超英漫画（已验证的生图风格锚点）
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
  // Comic Factory · 与本机工作流一一对应（风格下拉只显示这 5 项）
  | 'manga-bw'
  | 'western-comic'
  | 'vintage-comic'
  | 'classic-color-comic'
  | 'indie-2000s'
  // Anima 出图风格（image_anima_base_v1 工作流，写进提示词的风格块）
  | 'anima-anime'
  | 'anima-manga-bw'
  | 'anima-watercolor'
  | 'anima-sketch'
  | 'anima-american-comic'
  | 'anima-retro-comic'
  | 'anima-ink'
  | 'anima-painterly'
  | 'anima-cyberpunk'
  | 'anima-chibi'
  | 'anima-gothic'
  | 'anima-pixel'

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
  /** Front-loaded sentence in the final image prompt (the strongest style signal). */
  anchor?: string
  /** Capitalized keyword block appended to the final image prompt. */
  emphasis?: string
  /** Explicit "NOT ..." clause appended after the keyword block. */
  reject?: string
  /** Style-specific negative terms merged into the final negative prompt. */
  negative?: string
  /** LoRA trigger word prepended to every panel prompt for this style. */
  triggerWord?: string
  /** Optional full style block prepended (defaults to the trigger word alone). */
  promptPrefix?: string
  /** Optional style block appended after the scene description. */
  promptSuffix?: string
  /** Anima style block appended by the composer (for Anima workflows). */
  animaPrompt?: string
  /** Anima dataset tag placed first on its own line for non-anime caption styles. */
  datasetTag?: 'ye-pop' | 'deviantart'
  /** Optional title line under the dataset tag (DeviantArt work title style). */
  datasetTitle?: string
  /** Quality/safety prefix for Anima; an empty string omits it. */
  animaQuality?: string
  /** Monochrome styles strip colour words from scene fields before composing. */
  colorPolicy?: 'monochrome'
  /** ComfyUI workflow filename bound to this style. */
  workflow?: string
}

export interface PromptRequest {
  idea: string
  /** Optional preset the caller wants carried as styleId; no preset is ever defaulted. */
  style?: ArtisticStyle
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
  /** Faithful Chinese description of the same scene, for bilingual review. */
  chinesePrompt?: string
  negativePrompt: string
  /** Selected preset id, carried through so the composer can apply style anchors. */
  styleId?: ArtisticStyle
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
