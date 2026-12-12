import { TOKEN_BUDGET, type ChatMessage, type LLMOptions, type LLMProvider, type LLMResult } from '@llm'

export const GOOGLE_OPENAI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai'

export const GEMMA_PRESETS = [
  { id: 'gemma-31b', label: 'Gemma 4 31B', model: 'gemma-4-31b-it' },
  { id: 'gemma-26b', label: 'Gemma 4 26B A4B', model: 'gemma-4-26b-a4b-it' },
]

export interface OpenAICompatibleOptions {
  id: string
  label: string
  baseUrl: string
  apiKey: string
  /** Fixed model list; when empty, GET /models is used instead. */
  models?: string[]
}

/**
 * Reasoning models often wrap their thinking in these tags. We do NOT send
 * `reasoning_effort`: Gemma 4 on Gemini's OpenAI-compatible endpoint rejects it
 * with HTTP 400. Strip the block after the response instead.
 */
export function stripThoughtBlocks(text: string): string {
  return text
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim()
}

/** Any OpenAI-compatible chat endpoint, including Google Gemini / Gemma 4. */
export function createOpenAICompatibleProvider(options: OpenAICompatibleOptions): LLMProvider {
  const base = options.baseUrl.replace(/\/$/, '')
  const headers = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
  })

  return {
    id: options.id,
    label: options.label,

    async listModels(): Promise<string[]> {
      if (options.models?.length) return options.models
      const response = await fetch(`${base}/models`, { headers: headers() })
      if (!response.ok) throw new Error(`读取云端模型失败（HTTP ${response.status}）`)
      const data = await response.json() as { data?: { id: string }[] }
      return (data.data ?? []).map((model) => model.id).filter(Boolean)
    },

    async chat(messages: ChatMessage[], opts: LLMOptions): Promise<LLMResult> {
      // Vision models take the last user turn as text + image_url parts.
      const wireMessages = opts.images?.length
        ? messages.map((message, index) => (
            index === messages.length - 1 && message.role === 'user'
              ? {
                  role: message.role,
                  content: [
                    { type: 'text', text: message.content },
                    ...opts.images!.map((image) => ({
                      type: 'image_url',
                      image_url: { url: `data:image/jpeg;base64,${image}` },
                    })),
                  ],
                }
              : message
          ))
        : messages
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: headers(),
        signal: opts.signal,
        body: JSON.stringify({
          model: opts.model,
          messages: wireMessages,
          temperature: opts.temperature ?? 0.85,
          max_tokens: opts.maxTokens ?? TOKEN_BUDGET.default,
          stream: false,
        }),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`云端模型生成失败（HTTP ${response.status}）：${detail.slice(0, 400)}`)
      }
      const data = await response.json() as {
        choices?: { message?: { content?: string | { text?: string }[] } }[]
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
      }
      const raw = data.choices?.[0]?.message?.content
      const joined = Array.isArray(raw)
        ? raw.map((part) => part.text ?? '').join('')
        : raw ?? ''
      const content = stripThoughtBlocks(joined)
      if (!content) throw new Error('云端模型返回空内容，请重试或检查 API Key')
      return {
        text: content,
        usage: {
          promptTokens: data.usage?.prompt_tokens,
          completionTokens: data.usage?.completion_tokens,
          totalTokens: data.usage?.total_tokens,
        },
      }
    },
  }
}
