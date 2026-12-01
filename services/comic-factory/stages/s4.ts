import { TOKEN_BUDGET, type LLMProvider, type LLMUsage } from '@llm'
import s4Doc from '../prompts/s4.md?raw'
import { blocks } from './parse'

const ENHANCER_SYSTEM = blocks(s4Doc)[0] ?? ''

/** Strip reasoning tags and fences from a plain-text rewrite. */
function clean(raw: string): string {
  return raw
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:text|markdown)?\s*/i, '')
    .replace(/```$/, '')
    .trim()
}

export interface S4EnhanceResult {
  text: string
  usage: LLMUsage
  durationMs: number
}

/**
 * S4 engine: enrich an S3 English prompt while preserving its style anchor and
 * keyword block, in the long concrete form Qwen-Image-2.1 renders reliably.
 */
export function createS4Enhancer(llm: LLMProvider) {
  return {
    async enhance(
      prompt: string, model: string, signal?: AbortSignal, temperature = 0.6,
    ): Promise<S4EnhanceResult> {
      const started = Date.now()
      const result = await llm.chat([
        { role: 'system', content: ENHANCER_SYSTEM },
        { role: 'user', content: prompt },
      ], {
        model, temperature,
        maxTokens: TOKEN_BUDGET.promptEnhance,
        signal,
      })
      const text = clean(result.text)
      if (!text) throw new Error('提示词改写器返回了空内容')
      return { text, usage: result.usage, durationMs: Date.now() - started }
    },
  }
}
