import { TOKEN_BUDGET, type ChatMessage, type LLMProvider, type LLMUsage } from '@llm'
import s1Doc from '../prompts/s1.md?raw'

/** One pipeline run = one page. Keep the prose to 3–4 panel-sized beats. */
const PAGE_TARGET_CHARS = 240

export interface S1Request {
  title: string
  outline: string
  signal?: AbortSignal
}

export interface S1Result {
  text: string
  model: string
  provider: string
  usage: LLMUsage
  durationMs: number
}

function blocks(doc: string): string[] {
  return [...doc.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1].trim())
}

const S1_SYSTEM = blocks(s1Doc)[0] ?? ''
const S1_USER = blocks(s1Doc)[1] ?? ''

function render(template: string, mapping: Record<string, string>): string {
  let out = template
  for (const [key, value] of Object.entries(mapping)) {
    out = out.replaceAll(`{{${key}}}`, value)
  }
  return out
}

function clean(text: string): string {
  return text
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:markdown|text)?\n?/i, '')
    .replace(/\n?```$/, '')
    .replace(/^(正文|故事正文|小说正文)[:：]\s*/, '')
    .trim()
}

function messagesFor(req: S1Request): ChatMessage[] {
  const user = render(S1_USER, {
    TITLE: req.title.trim() || '（未填写）',
    OUTLINE: req.outline.trim() || '（未填写）',
    TARGET_CHARS: String(PAGE_TARGET_CHARS),
  })
  return [
    { role: 'system', content: S1_SYSTEM },
    { role: 'user', content: user },
  ]
}

/** S1 engine: idea → one complete page of Chinese prose, provider-agnostic. */
export function createS1Engine(provider: LLMProvider) {
  return {
    async expand(req: S1Request, model: string, temperature = 0.85): Promise<S1Result> {
      const started = Date.now()
      const result = await provider.chat(messagesFor(req), {
        model,
        temperature,
        maxTokens: TOKEN_BUDGET.proseExpand,
        signal: req.signal,
      })
      const text = clean(result.text)
      if (text.length < 80) throw new Error('本页故事太短，请重试或换一个模型')
      return {
        text, model, provider: provider.id,
        usage: result.usage, durationMs: Date.now() - started,
      }
    },
  }
}
