import { TOKEN_BUDGET, type ChatMessage, type LLMProvider, type LLMUsage } from '@llm'
import s2Doc from '../prompts/s2.md?raw'

function blocks(doc: string): string[] {
  return [...doc.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1].trim())
}

const S2_SYSTEM = blocks(s2Doc)[0] ?? ''
const S2_USER = blocks(s2Doc)[1] ?? ''

function render(template: string, mapping: Record<string, string>): string {
  let out = template
  for (const [key, value] of Object.entries(mapping)) {
    out = out.replaceAll(`{{${key}}}`, value)
  }
  return out
}

export interface S2Request {
  title: string
  outline: string
  novelText: string
  pageCount: number
  signal?: AbortSignal
}

export interface S2PanelDraft {
  text: string
  dialogue: string
  note: string
  shape: string
}

export interface S2PageDraft {
  layout: string
  panels: S2PanelDraft[]
}

export interface S2Result {
  pages: S2PageDraft[]
  model: string
  provider: string
  usage: LLMUsage
  durationMs: number
}

const LAYOUT_SLOTS: Record<string, number> = {
  single: 1, stack2: 2, stack3: 3, grid4: 4,
}
const SHAPES = new Set(['wide', 'tall', 'square'])

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** First balanced JSON object, ignoring any prose before/after it. */
function extractObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return text.slice(start, index + 1)
    }
  }
  return text.slice(start)
}

/** Repair a JSON object truncated before its closing braces. */
function closeObject(text: string): string {
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (const char of text) {
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{' || char === '[') stack.push(char)
    else if (char === '}' || char === ']') stack.pop()
  }
  const closers = stack.reverse().map((char) => char === '{' ? '}' : ']').join('')
  return (text + (inString ? '"' : '') + closers).replace(/,\s*([}\]])/g, '$1')
}

/** Extract and validate the JSON object from a model response. */
export function parsePages(raw: string): S2PageDraft[] {
  const cleaned = raw
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim()
  const candidate = extractObject(cleaned)
  if (!candidate) throw new Error('S2 未返回有效的 JSON 对象，请重试')
  let data: unknown
  try {
    data = JSON.parse(candidate)
  } catch {
    try {
      data = JSON.parse(closeObject(candidate))
    } catch {
      throw new Error(`S2 返回的 JSON 无法解析，请重试（原文：${cleaned.slice(0, 100)}…）`)
    }
  }
  const pages = (data as { pages?: unknown })?.pages
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('S2 没有返回任何分页，请重试')
  return pages.map((item, index) => {
    const layout = asString((item as { layout?: unknown }).layout)
    const slots = LAYOUT_SLOTS[layout]
    if (!slots) throw new Error(`第 ${index + 1} 页的版式无效，请重试`)
    const rawPanels = (item as { panels?: unknown }).panels
    if (!Array.isArray(rawPanels)) throw new Error(`第 ${index + 1} 页缺少分格，请重试`)
    const panels: S2PanelDraft[] = rawPanels.slice(0, slots).map((panel) => {
      const shape = asString((panel as { shape?: unknown }).shape)
      return {
        text: asString((panel as { text?: unknown }).text),
        dialogue: asString((panel as { dialogue?: unknown }).dialogue),
        note: asString((panel as { note?: unknown }).note),
        shape: SHAPES.has(shape) ? shape : 'wide',
      }
    })
    while (panels.length < slots) {
      panels.push({ text: '', dialogue: '', note: '（待补充画面）', shape: 'wide' })
    }
    return { layout, panels }
  })
}

/** S2 engine: novel text → paginated panels, provider-agnostic. */
export function createS2Engine(provider: LLMProvider) {
  return {
    async paginate(req: S2Request, model: string, temperature = 0.35): Promise<S2Result> {
      const started = Date.now()
      const user = render(S2_USER, {
        TITLE: req.title.trim() || '（未填写）',
        OUTLINE: req.outline.trim() || '（未填写）',
        NOVEL: req.novelText.trim() || '（暂无正文）',
        PAGE_COUNT: String(req.pageCount),
      })
      const messages: ChatMessage[] = [
        { role: 'system', content: S2_SYSTEM },
        { role: 'user', content: user },
      ]
      const result = await provider.chat(messages, {
        model, temperature, maxTokens: TOKEN_BUDGET.paginate,
        jsonMode: true, signal: req.signal,
      })
      return {
        pages: parsePages(result.text),
        model, provider: provider.id, usage: result.usage,
        durationMs: Date.now() - started,
      }
    },
  }
}
