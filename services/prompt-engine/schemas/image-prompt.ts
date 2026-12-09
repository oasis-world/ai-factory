import type { ArtisticStyle, ImagePrompt } from '@prompt-types'

/** Passed to Ollama's `format` parameter so the model returns this shape. */
export const IMAGE_PROMPT_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string' },
    composition: { type: 'string' },
    style: { type: 'string' },
    lighting: { type: 'string' },
    colorPalette: { type: 'string' },
    details: { type: 'array', items: { type: 'string' } },
    chinesePrompt: { type: 'string' },
    negativePrompt: { type: 'string' },
  },
  required: [
    'subject', 'composition', 'style', 'lighting',
    'colorPalette', 'details', 'chinesePrompt', 'negativePrompt',
  ],
  additionalProperties: false,
} as const

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function phrases(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 10)
}

/** Strip fences / stray prose around a JSON object before parsing. */
function extractJson(raw: string): string {
  const cleaned = raw.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 对象')
  return cleaned.slice(start, end + 1)
}

export function parseImagePrompt(
  raw: string, fallbackIdea = '', styleId?: ArtisticStyle,
): ImagePrompt {
  const data: unknown = JSON.parse(extractJson(raw))
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON 结构不是对象')
  }
  const record = data as Record<string, unknown>
  const subject = text(record.subject) || fallbackIdea.trim()
  if (!subject) throw new Error('结果缺少主体描述（subject）')

  return {
    subject,
    composition: text(record.composition),
    // TEMP: the style selector is hidden; never carry style words into prompts.
    style: '',
    lighting: text(record.lighting),
    colorPalette: text(record.colorPalette),
    details: phrases(record.details),
    chinesePrompt: text(record.chinesePrompt),
    negativePrompt: text(record.negativePrompt) || 'low quality, blurry, distorted, watermark',
    styleId,
  }
}
