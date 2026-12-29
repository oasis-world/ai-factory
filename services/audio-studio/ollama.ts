/** Local Ollama chat adapter (no API keys, no cloud calls). */

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface LLMOptions {
  model: string
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
  signal?: AbortSignal
}
export interface LLMProvider {
  id: string
  label: string
  listModels(): Promise<string[]>
  chat(messages: ChatMessage[], opts: LLMOptions): Promise<{ text: string }>
}

const OLLAMA_CONTEXT_TOKENS = 16384
let OLLAMA = 'http://127.0.0.1:11434'

export function setOllamaBase(url: string): void {
  OLLAMA = url.replace(/\/$/, '')
}

export async function listOllamaModels(): Promise<string[]> {
  try {
    const res = await fetch(`${OLLAMA}/api/tags`)
    if (!res.ok) return []
    const data = await res.json() as { models?: { name: string }[] }
    return (data.models ?? []).map((m) => m.name).filter(Boolean)
  } catch {
    return []
  }
}

function stripReasoningBlocks(text: string): string {
  return text.replace(/<(thinking|thought|reasoning)>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:thinking|thought|reasoning)>/gi, '')
    .replace(/<(?:thinking|thought|reasoning)>/gi, '').trim()
}

export function ollamaProvider(): LLMProvider {
  return {
    id: 'ollama',
    label: '本地 Ollama',
    async listModels() { return listOllamaModels() },
    async chat(messages, opts) {
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n')
      const prompt = messages.filter((m) => m.role !== 'system')
        .map((m) => `${m.role === 'assistant' ? '前文' : '用户'}：${m.content}`).join('\n\n')
      const res = await fetch(`${OLLAMA}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: opts.signal,
        body: JSON.stringify({
          model: opts.model, system, prompt, stream: false, think: false,
          ...(opts.jsonMode ? { format: 'json' } : {}),
          options: {
            temperature: opts.temperature ?? 0.5,
            num_predict: opts.maxTokens ?? 2048,
            num_ctx: OLLAMA_CONTEXT_TOKENS,
          },
        }),
      })
      if (!res.ok) throw new Error(`Ollama ${res.status}: ${(await res.text()).slice(0, 160)}`)
      const data = await res.json() as {
        response?: string; prompt_eval_count?: number; eval_count?: number
      }
      return {
        text: stripReasoningBlocks(data.response ?? ''),
        usage: {
          promptTokens: data.prompt_eval_count,
          completionTokens: data.eval_count,
          totalTokens: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
        },
      }
    },
  }
}
