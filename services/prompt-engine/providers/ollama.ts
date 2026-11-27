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
      const data = await response.json() as { models?: { name: string }[] }
      return (data.models ?? []).map((model) => model.name).filter(Boolean)
    },

    async generate(opts: GenerateOptions): Promise<string> {
      const response = await request('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: opts.model,
          system: opts.system,
          prompt: opts.prompt,
          stream: false,
          think: false,
          format: opts.jsonSchema ?? 'json',
          options: {
            temperature: opts.temperature ?? 0.6,
            num_predict: opts.maxTokens ?? 1024,
          },
        }),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`Ollama 生成失败（HTTP ${response.status}）：${detail.slice(0, 160)}`)
      }
      const data = await response.json() as { response?: string }
      if (!data.response?.trim()) throw new Error('Ollama 返回了空结果，请重试或换一个模型')
      return data.response
    },
  }
}
