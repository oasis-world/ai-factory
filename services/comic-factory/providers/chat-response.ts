import { stripReasoningBlocks, type LLMUsage } from '@llm'

/** Parsed view of one OpenAI-compatible chat completion response. */
export interface ParsedResponse {
  content: string
  finishReason?: string
  /** Separate reasoning text (`reasoning_content`), never part of content. */
  reasoning: string
  usage: LLMUsage
}

export type WireMessageContent = string | { text?: string; content?: string }[]

interface WireResponse {
  choices?: {
    finish_reason?: string
    message?: {
      content?: WireMessageContent
      reasoning_content?: string
    }
  }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
}

function joinContent(raw: WireMessageContent | undefined): string {
  if (!raw) return ''
  return Array.isArray(raw)
    ? raw.map((part) => (typeof part === 'string' ? part : part.text ?? part.content ?? '')).join('')
    : raw
}

/** Parse a response body once per attempt; unknown shapes degrade to empty. */
export function parseChatResponse(data: unknown): ParsedResponse {
  const wire = (data ?? {}) as WireResponse
  const choice = wire.choices?.[0]
  return {
    content: stripReasoningBlocks(joinContent(choice?.message?.content)),
    finishReason: choice?.finish_reason,
    reasoning: choice?.message?.reasoning_content ?? '',
    usage: {
      promptTokens: wire.usage?.prompt_tokens,
      completionTokens: wire.usage?.completion_tokens,
      totalTokens: wire.usage?.total_tokens,
    },
  }
}

/** Extract the first JSON object from reasoning text, if one is present. */
export function extractJsonObject(text: string): string {
  const cleaned = stripReasoningBlocks(text)
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : ''
}
