import type { LLMProvider } from '@llm'

export interface NarrationSegment {
  text: string
  /** Short Chinese delivery cue: emotion, pace and pause. */
  cue: string
}

const SENTENCE = /[^。！？!?；;…\n]+[。！？!?；;…]*/g

/** Group sentences into longer, context-rich chunks, preserving punctuation. */
export function splitNarrationSegments(text: string, target = 220): string[] {
  const clean = text.replace(/\r/g, '').trim()
  if (!clean) return []
  const sentences = (clean.match(SENTENCE) ?? [clean.trim()])
    .map((item) => item.trim())
    .filter(Boolean)
    .flatMap((sentence) => sentence.length > target * 1.4
      ? sentence.match(/[^，,、]+[，,、]*/g)?.map((part) => part.trim()).filter(Boolean)
        ?? [sentence]
      : [sentence])
  const chunks: string[] = []
  let current = ''
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > target) {
      chunks.push(current)
      current = sentence
    } else {
      current += sentence
    }
  }
  if (current) chunks.push(current)
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1]
    const prev = chunks.length - 2
    if (last.length < 60 && chunks[prev].length + last.length <= target * 1.3) {
      chunks[prev] += last
      chunks.pop()
    }
  }
  return chunks
}

const CUE_RULES: Array<{ match: RegExp; cue: string }> = [
  {
    match: /开心|高兴|喜悦|笑|喜欢|幸福|美好|惊喜|温暖|恭喜|美好|轻松/i,
    cue: '语气轻快上扬，带一点笑意，明亮有活力',
  },
  {
    match: /坠亡|离世|去世|死亡|悼念|怀念|悲伤|难过|遗憾|惋惜|失去|痛苦|孤独|沉默/i,
    cue: '语速放缓，声音低沉克制，带着惋惜与留白',
  },
  {
    match: /愤怒|可恶|霸凌|不公|抗议|质问|痛斥|荒唐|批评/i,
    cue: '语气加重，节奏有力，带着严肃与克制的不满',
  },
  {
    match: /紧张|危险|突然|意外|惊恐|悬念|崩溃|恐惧/i,
    cue: '语速略快，声音压低收紧，制造紧凑的张力',
  },
  {
    match: /希望|勇气|坚持|鼓励|相信|允许|停下|休息|温柔|陪伴|治愈/i,
    cue: '语气温柔平和，像面对面轻声劝慰，句尾自然下沉',
  },
]

/** Keyword + punctuation fallback when the LLM is unavailable for cue drafting. */
export function heuristicCue(text: string): string {
  const rule = CUE_RULES.find((item) => item.match.test(text))
  const parts = [rule?.cue ?? '自然叙述，语速适中，随句意有轻重起伏']
  if (/[！!]/.test(text)) parts.push('感叹处略加重并上扬')
  if (/[？?]/.test(text)) parts.push('疑问处轻轻上扬并留停顿')
  if (/…/.test(text)) parts.push('省略号处稍作停顿')
  return parts.join('；').slice(0, 80)
}

const CUE_SYSTEM = `你是有声书导演。用户会给你一段中文旁白拆成的若干连续片段。
请为每个片段写一句 10～24 字的中文朗读提示，描述这一句应有的情绪、语气、语速与停顿，让同一个声音像真人一样随内容抑扬顿挫：
- 开心的句子更轻快明亮，惋惜/沉重的句子放慢放低，提问句尾轻轻上扬，转折或悬念处留一点停顿；
- 只描述朗读方式，不要复述内容，不要加引号或编号；
- 片段之间保持同一个人的声音基调，不要改变年龄、性别或音色；
只输出合法 JSON：{"cues": ["提示1", "提示2", ...]}，数组长度必须与输入片段数量完全一致。`

/** LLM drafts one delivery cue per segment, falling back to heuristics on error. */
export async function annotateNarrationSegments(
  chunks: string[], provider: LLMProvider, model: string, signal?: AbortSignal,
): Promise<NarrationSegment[]> {
  const fallback = () => chunks.map((text) => ({ text, cue: heuristicCue(text) }))
  if (!chunks.length || !model.trim()) return fallback()
  try {
    const result = await provider.chat(
      [
        { role: 'system', content: CUE_SYSTEM },
        { role: 'user', content: JSON.stringify({ segments: chunks }) },
      ],
      { model, temperature: 0.35, maxTokens: 1536, jsonMode: true, signal },
    )
    const cleaned = result.text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
    const data = JSON.parse(slice) as Record<string, unknown>
    const cues = Array.isArray(data.cues) ? data.cues : []
    if (cues.length !== chunks.length) return fallback()
    return chunks.map((text, index) => {
      const cue = typeof cues[index] === 'string' ? String(cues[index]).trim() : ''
      return { text, cue: cue ? cue.slice(0, 80) : heuristicCue(text) }
    })
  } catch {
    return fallback()
  }
}
