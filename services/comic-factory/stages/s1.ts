import { TOKEN_BUDGET, type ChatMessage, type LLMProvider, type LLMUsage } from '@llm'
import outlineDoc from '../prompts/outline.md?raw'
import s1Doc from '../prompts/s1.md?raw'

export type S1Mode = 'start' | 'continue'

export interface S1Request {
  title: string
  outline: string
  instruction?: string
  mode: S1Mode
  contextTail?: string
  targetChars?: number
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
const OUTLINE_SYSTEM = blocks(outlineDoc)[0] ?? ''
const OUTLINE_USER = blocks(outlineDoc)[1] ?? ''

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
    .replace(/^```(?:markdown|text)?\n?/i, '')
    .replace(/\n?```$/, '')
    .replace(/^(正文|小说正文)[:：]\s*/, '')
    .trim()
}

function messagesFor(req: S1Request): ChatMessage[] {
  const tail = req.mode === 'continue' && req.contextTail?.trim()
    ? `【已通过前文结尾（仅供衔接，请接着写，不要重复）】\n${req.contextTail.trim()}`
    : ''
  const instruction = req.instruction?.trim()
    ? req.instruction.trim()
    : req.mode === 'continue'
      ? '请接着前文继续往下写，保持文风、人称与节奏一致。'
      : '请根据标题与大纲写出故事开篇，画面感强，对话精练。'
  const user = render(S1_USER, {
    TITLE: req.title.trim() || '（未填写）',
    OUTLINE: req.outline.trim() || '（未填写）',
    CONTEXT_TAIL: tail,
    INSTRUCTION: instruction,
    TARGET_CHARS: String(req.targetChars ?? 800),
  })
  return [
    { role: 'system', content: S1_SYSTEM },
    { role: 'user', content: user },
  ]
}

/** S1 engine: outline polish + prose expansion, provider-agnostic. */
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
      if (text.length < 40) throw new Error('正文太短，请重试或换一个模型')
      return {
        text, model, provider: provider.id,
        usage: result.usage, durationMs: Date.now() - started,
      }
    },

    async polishOutline(title: string, outline: string, model: string, signal?: AbortSignal): Promise<S1Result> {
      const started = Date.now()
      const user = render(OUTLINE_USER, {
        TITLE: title.trim() || '（未填写）',
        OUTLINE: outline.trim(),
      })
      const result = await provider.chat([
        { role: 'system', content: OUTLINE_SYSTEM },
        { role: 'user', content: user },
      ], { model, temperature: 0.7, maxTokens: TOKEN_BUDGET.outlinePolish, signal })
      const text = clean(result.text)
      if (text.length < 30) throw new Error('润色结果太短，请重试')
      return {
        text, model, provider: provider.id,
        usage: result.usage, durationMs: Date.now() - started,
      }
    },
  }
}
