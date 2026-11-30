import { useCallback } from 'react'
import { createS4Enhancer } from '@comic'
import type { LLMProvider } from '@llm'
import type { ComicLogEntry } from './useComicLog'

interface Props {
  getProvider: () => LLMProvider
  model: string
  providerKind: 'local' | 'cloud'
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
}

/**
 * PE-T2I style rewrite for the Qwen-Image route. Failures fall back to the
 * original prompt so one LLM hiccup never blocks image generation.
 */
export function useS4Enhancer({ getProvider, model, providerKind, addLog }: Props) {
  const providerId = providerKind === 'cloud' ? 'google' : 'ollama'
  return useCallback(async (prompt: string, signal: AbortSignal): Promise<string> => {
    let engine: ReturnType<typeof createS4Enhancer>
    try {
      engine = createS4Enhancer(getProvider())
    } catch {
      return prompt
    }
    const started = Date.now()
    try {
      const result = await engine.enhance(prompt, model, signal)
      addLog({
        operation: 's4-enhance', provider: providerId, model,
        durationMs: result.durationMs,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars: prompt.length, outputChars: result.text.length, status: 'ok',
      })
      return result.text
    } catch (cause) {
      if (signal.aborted) return prompt
      const message = cause instanceof Error ? cause.message : String(cause)
      addLog({
        operation: 's4-enhance', provider: providerId, model,
        durationMs: Date.now() - started,
        inputChars: prompt.length, outputChars: 0, status: 'error', error: message,
      })
      return prompt
    }
  }, [getProvider, model, providerId, addLog])
}
