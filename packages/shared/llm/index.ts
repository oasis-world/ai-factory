/** Provider contract shared by the hidden Prompt Engine and Comic Factory. */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LLMOptions {
  model: string
  temperature?: number
  maxTokens?: number
  /** Ask the provider to constrain output to valid JSON (Ollama supports this). */
  jsonMode?: boolean
  /** Structured-output schema, forwarded by the Prompt Engine bridge. */
  jsonSchema?: object
  /** Allows the UI to cancel an in-flight model call. */
  signal?: AbortSignal
  /** Optional base64 images (no data: prefix) for vision-capable models. */
  images?: string[]
}

/**
 * Generous output budgets shared by every provider. Reasoning models can spend
 * a large part of their output on hidden thinking, which we strip afterwards.
 */
/**
 * Reasoning models sometimes leak their thinking markers into the visible
 * content (Qwen, for example, can start prose with a stray `</thinking>`).
 * Strip complete blocks and stray tags so generated text never begins with
 * markup. Safe to call repeatedly.
 */
export function stripReasoningBlocks(text: string): string {
  return text
    .replace(/<(thinking|thought|reasoning)>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:thinking|thought|reasoning)>/gi, '')
    .replace(/<(?:thinking|thought|reasoning)>/gi, '')
    .trim()
}

export const TOKEN_BUDGET = {
  outlinePolish: 8192,
  proseExpand: 8192,
  paginate: 8192,
  s3Prompt: 8192,
  promptEnhance: 8192,
  default: 8192,
} as const

/** Ollama context window; must comfortably fit prompt + the output budget. */
export const OLLAMA_CONTEXT_TOKENS = 16384

export interface LLMUsage {
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
}

export interface LLMResult {
  text: string
  usage: LLMUsage
}

/**
 * Minimal text-generation contract. Local Ollama, Google Gemini and any other
 * OpenAI-compatible endpoint implement this the same way.
 */
export interface LLMProvider {
  id: string
  label: string
  listModels(): Promise<string[]>
  chat(messages: ChatMessage[], options: LLMOptions): Promise<LLMResult>
}
