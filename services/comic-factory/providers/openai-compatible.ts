import {
  TOKEN_BUDGET, stripReasoningBlocks,
  type ChatMessage, type LLMOptions, type LLMProvider, type LLMResult,
} from '@llm'
import { extractJsonObject, parseChatResponse, type ParsedResponse } from './chat-response'

/**
 * OpenCode Go (subscription) OpenAI-compatible endpoint. The paid Hy4 flash
 * model (`hy4-flash`) is only served under the Go base URL; the Console
 * pay-as-you-go base only lists the free `hy4-flash-free`, which OpenCode
 * restricts to its own client (other clients get HTTP 403).
 */
export const OPENCODE_GO_BASE = 'https://opencode.ai/inference/go/openai/v1'

export const OPENCODE_PRESETS = [
  { id: 'hy4-flash', label: 'Hy4 flash', model: 'hy4-flash' },
]

export interface OpenAICompatibleOptions {
  id: string
  label: string
  baseUrl: string
  /** Empty when our server proxy (/api/opencode) injects the key itself. */
  apiKey: string
  /** Fixed model list; when empty, GET /models is used instead. */
  models?: string[]
  /** Stable session id sent as `x-opencode-session` (Go routing/cache). */
  sessionId?: string
  /** Extra headers, e.g. the public Supabase `apikey` for Edge gateway. */
  extraHeaders?: Record<string, string>
  /**
   * `reasoning_effort` value that switches reasoning off (OpenCode Go's
   * Hy4 flash supports "none"/"high"). JSON calls send it upfront, other
   * calls only on the empty-content retry. Omit for endpoints that reject
   * the parameter; the budget-boosted retry still applies.
   */
  retryReasoningEffort?: string
}

let cachedSessionId = ''
/** One stable session id per browser session, reused across all LLM calls. */
function browserSessionId(): string {
  if (cachedSessionId) return cachedSessionId
  try {
    const saved = sessionStorage.getItem('ai-factory-opencode-session')
    if (saved) { cachedSessionId = saved; return saved }
  } catch { /* sessionStorage unavailable */ }
  cachedSessionId = `ses_${crypto.randomUUID().replace(/-/g, '')}`
  try { sessionStorage.setItem('ai-factory-opencode-session', cachedSessionId) } catch { /* ignore */ }
  return cachedSessionId
}

/**
 * Reasoning models often wrap their thinking in tags (or leak a stray closing
 * tag); some also return it in a separate `reasoning_content` field, which we
 * simply never read. Strip the markers after the response.
 */
export function stripThoughtBlocks(text: string): string {
  return stripReasoningBlocks(text)
}

/** Any OpenAI-compatible chat endpoint, including OpenCode Go / Hy4 flash. */
export function createOpenAICompatibleProvider(options: OpenAICompatibleOptions): LLMProvider {
  const base = options.baseUrl.replace(/\/$/, '')
  const headers = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    'x-opencode-session': options.sessionId ?? browserSessionId(),
    ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
    ...(options.extraHeaders ?? {}),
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
      const jsonMode = opts.jsonMode === true || opts.jsonSchema !== undefined
      const baseTokens = opts.maxTokens ?? TOKEN_BUDGET.default
      const boostedTokens = Math.min(Math.max(baseTokens * 3, 24576), 32768)

      const attempt = async (maxTokens: number, reasoningOff: boolean): Promise<ParsedResponse> => {
        const response = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(),
          signal: opts.signal,
          body: JSON.stringify({
            model: opts.model,
            messages: wireMessages,
            temperature: opts.temperature ?? 0.85,
            max_tokens: maxTokens,
            stream: false,
            // Structured-output calls (S3): force a JSON object in content
            // instead of free-form text the parser then has to salvage.
            ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
            ...(reasoningOff && options.retryReasoningEffort
              ? { reasoning_effort: options.retryReasoningEffort }
              : {}),
          }),
        })
        if (!response.ok) {
          const detail = await response.text().catch(() => '')
          throw new Error(`云端模型生成失败（HTTP ${response.status}）：${detail.slice(0, 400)}`)
        }
        return parseChatResponse(await response.json())
      }

      const finish = (parsed: ParsedResponse): LLMResult => ({ text: parsed.content, usage: parsed.usage })

      // Hy4 flash reasons by default and max_tokens bounds reasoning +
      // answer together: on long prompts (S3) high-effort reasoning can
      // eat the whole budget and return empty content (finish_reason
      // "length") — and merely raising the budget just buys a longer,
      // slower reasoning trace (observed: a 21k-token reasoning call).
      // Structured JSON work is mechanical once the format is forced, so
      // JSON calls go straight to reasoning-off; prose keeps the model's
      // default reasoning. Any empty result retries boosted + off.
      let last: ParsedResponse | undefined
      let firstError = ''
      if (jsonMode && options.retryReasoningEffort) {
        try {
          last = await attempt(baseTokens, true)
          if (last.content) return finish(last)
        } catch (cause: unknown) {
          if (opts.signal?.aborted) throw cause
          // Endpoint may reject reasoning_effort; fall through to plain.
          firstError = cause instanceof Error ? cause.message : String(cause)
        }
      }
      if (!last) last = await attempt(baseTokens, false)
      if (last.content) return finish(last)

      let retryError = firstError
      if (!opts.signal?.aborted) {
        try {
          last = await attempt(boostedTokens, !!options.retryReasoningEffort)
          if (last.content) return finish(last)
          retryError = ''
        } catch (cause: unknown) {
          retryError = cause instanceof Error ? cause.message : String(cause)
        }
      }
      if (opts.signal?.aborted) throw new Error('生成已取消')

      // Last resort for JSON calls: the answer may exist inside the
      // reasoning text even when content stayed empty.
      if (jsonMode) {
        const rescued = extractJsonObject(last.reasoning)
        if (rescued) return { text: rescued, usage: last.usage }
      }
      const detail = [
        `finish_reason=${last.finishReason ?? '未知'}`,
        ...(last.usage.completionTokens !== undefined
          ? [`completion_tokens=${last.usage.completionTokens}`] : []),
        ...(last.reasoning ? [`reasoning=${last.reasoning.length} 字`] : []),
      ].join('，')
      throw new Error(retryError
        ? `云端模型返回空内容（${detail}），且加大额度的重试失败：${retryError}`
        : `云端模型返回空内容（${detail}；已自动加大额度重试仍为空）`)
    },
  }
}
