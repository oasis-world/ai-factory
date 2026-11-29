import { TOKEN_BUDGET, type LLMProvider, type LLMUsage } from '@llm'
import type { GenerateOptions, PromptProvider } from '@prompt-types'

/**
 * Bridge Comic Factory's LLMProvider into the hidden Prompt Engine's
 * PromptProvider contract, so S3 can reuse its expansion and composition
 * without duplicating prompts or schema handling.
 */
export function asPromptProvider(llm: LLMProvider, signal?: AbortSignal): {
  provider: PromptProvider
  usage: LLMUsage
} {
  const usage: LLMUsage = {}
  const sum = (a?: number, b?: number): number | undefined =>
    a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0)

  const provider: PromptProvider = {
    id: llm.id,
    label: llm.label,
    listModels: () => llm.listModels(),
    async generate(options: GenerateOptions): Promise<string> {
      const result = await llm.chat(
        [
          { role: 'system', content: options.system },
          { role: 'user', content: options.prompt },
        ],
        {
          model: options.model,
          temperature: options.temperature,
          maxTokens: options.maxTokens ?? TOKEN_BUDGET.s3Prompt,
          jsonSchema: options.jsonSchema,
          jsonMode: Boolean(options.jsonSchema),
          signal: options.signal ?? signal,
        },
      )
      usage.promptTokens = sum(usage.promptTokens, result.usage.promptTokens)
      usage.completionTokens = sum(usage.completionTokens, result.usage.completionTokens)
      usage.totalTokens = sum(usage.totalTokens, result.usage.totalTokens)
      return result.text
    },
  }
  return { provider, usage }
}
