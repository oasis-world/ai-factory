import {
  OLLAMA_CONTEXT_TOKENS, TOKEN_BUDGET, stripReasoningBlocks,
  type ChatMessage, type LLMOptions, type LLMProvider, type LLMResult,
} from '@llm'
import type { GenerateOptions, PromptProvider } from '@prompt-types'

const DEFAULT_BASE = '/ollama'

export interface OllamaOptions {
  /** Dev: '/ollama' via the Vite proxy. Production: your server-side proxy URL. */
  baseUrl?: string
}

function resolveBase(explicit?: string): string {
  const env = (import.meta.env as Record<string, string | undefined> | undefined)
    ?.VITE_OLLAMA_BASE_URL
  return (explicit || env || DEFAULT_BASE).replace(/\/$/, '')
}

/**
 * Parse a JSON reply, translating the raw SyntaxError a static host produces
 * (it answers /ollama/* with index.html) into a connection message.
 */
async function jsonOrThrow<T>(response: Response): Promise<T> {
  try {
    return await response.json() as T
  } catch {
    throw new Error('无法连接本地 Ollama：服务器没有返回 JSON（当前环境可能没有本地模型服务）。')
  }
}

export function createOllamaProvider(options: OllamaOptions = {}): PromptProvider {
  const base = resolveBase(options.baseUrl)

  async function request(path: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(`${base}${path}`, init)
    } catch {
      throw new Error('无法连接本地 Ollama。请确认已运行 ollama serve，且开发服务器代理正常。')
    }
  }

  return {
    id: 'ollama',
    label: 'Ollama (local)',

    async listModels(): Promise<string[]> {
      const response = await request('/api/tags')
      if (!response.ok) throw new Error(`读取模型列表失败（HTTP ${response.status}）`)
      const data = await jsonOrThrow<{ models?: { name: string }[] }>(response)
      return (data.models ?? []).map((model) => model.name).filter(Boolean)
    },

    async generate(opts: GenerateOptions): Promise<string> {
      const response = await request('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: opts.signal,
        body: JSON.stringify({
          model: opts.model,
          system: opts.system,
          prompt: opts.prompt,
          stream: false,
          think: false,
          format: opts.jsonSchema ?? 'json',
          options: {
            temperature: opts.temperature ?? 0.6,
            num_predict: opts.maxTokens ?? TOKEN_BUDGET.default,
            num_ctx: OLLAMA_CONTEXT_TOKENS,
          },
        }),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`Ollama 生成失败（HTTP ${response.status}）：${detail.slice(0, 160)}`)
      }
      const data = await jsonOrThrow<{ response?: string }>(response)
      const text = stripReasoningBlocks(data.response ?? '')
      if (!text) throw new Error('Ollama 返回了空结果，请重试或换一个模型')
      return text
    },
  }
}

/**
 * Plain text provider for Comic Factory S1. Uses the same local Ollama proxy
 * but disables thinking, so long Chinese prose is not swallowed by reasoning.
 */
export function createOllamaChatProvider(options: OllamaOptions = {}): LLMProvider {
  const base = resolveBase(options.baseUrl)

  async function request(path: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(`${base}${path}`, init)
    } catch {
      throw new Error('无法连接本地 Ollama。请确认 ollama serve 正在运行。')
    }
  }

  return {
    id: 'ollama',
    label: '本地 Ollama',

    async listModels(): Promise<string[]> {
      const response = await request('/api/tags')
      if (!response.ok) throw new Error(`读取模型列表失败（HTTP ${response.status}）`)
      const data = await jsonOrThrow<{ models?: { name: string }[] }>(response)
      return (data.models ?? []).map((model) => model.name).filter(Boolean)
    },

    async chat(messages: ChatMessage[], opts: LLMOptions): Promise<LLMResult> {
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n')
      const prompt = messages
        .filter((m) => m.role !== 'system')
        .map((m) => `${m.role === 'assistant' ? '前文' : '用户'}：${m.content}`)
        .join('\n\n')
      const response = await request('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: opts.signal,
        body: JSON.stringify({
          model: opts.model,
          system,
          prompt,
          stream: false,
          think: false,
          ...(opts.images?.length ? { images: opts.images } : {}),
          ...(opts.jsonSchema ? { format: opts.jsonSchema } : opts.jsonMode ? { format: 'json' } : {}),
          options: {
            temperature: opts.temperature ?? 0.85,
            num_predict: opts.maxTokens ?? TOKEN_BUDGET.default,
            num_ctx: OLLAMA_CONTEXT_TOKENS,
          },
        }),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`Ollama 生成失败（HTTP ${response.status}）：${detail.slice(0, 160)}`)
      }
      const data = await jsonOrThrow<{
        response?: string
        prompt_eval_count?: number
        eval_count?: number
      }>(response)
      const content = stripReasoningBlocks(data.response ?? '')
      if (!content) throw new Error('模型返回空内容，请重试或换一个模型')
      return {
        text: content,
        usage: {
          promptTokens: data.prompt_eval_count,
          completionTokens: data.eval_count,
          totalTokens: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
        },
      }
    },
  }
}
