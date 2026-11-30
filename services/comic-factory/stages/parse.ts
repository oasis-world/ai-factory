/** Shared helpers for self-owned stage prompts and resilient JSON output. */

export function blocks(doc: string): string[] {
  return [...doc.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((match) => match[1].trim())
}

export function render(template: string, mapping: Record<string, string>): string {
  let out = template
  for (const [key, value] of Object.entries(mapping)) {
    out = out.replaceAll(`{{${key}}}`, value)
  }
  return out
}

function stripThinking(raw: string): string {
  return raw
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim()
}

/** First balanced JSON object, ignoring prose before/after it. */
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

/** Parse a model response that may contain prose, fences or a truncated tail. */
export function parseLooseObject<T>(raw: string, label: string): T {
  const cleaned = stripThinking(raw)
  const candidate = extractObject(cleaned)
  if (!candidate) throw new Error(`${label} 未返回有效的 JSON 对象，请重试`)
  try {
    return JSON.parse(candidate) as T
  } catch {
    try {
      return JSON.parse(closeObject(candidate)) as T
    } catch {
      throw new Error(`${label} 返回的 JSON 无法解析，请重试（原文：${cleaned.slice(0, 100)}…）`)
    }
  }
}
