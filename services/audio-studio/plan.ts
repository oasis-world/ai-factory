/** Narration segmentation + LLM audiobook director cues. */

import { ollamaProvider } from './ollama.ts'

export interface NarrationSegment { text: string; cue: string }

const SENTENCE = /[^。！？!?；;…\n]+[。！？!?；;…]*/g

/** Group sentences into context-rich chunks, preserving punctuation. */
export function splitNarrationSegments(text: string, target = 180): string[] {
  const clean = text.replace(/\r/g, '').trim()
  if (!clean) return []
  const sentences = (clean.match(SENTENCE) ?? [clean.trim()])
    .map((s) => s.trim()).filter(Boolean)
    .flatMap((s) => s.length > target * 1.4
      ? s.match(/[^，,、]+[，,、]*/g)?.map((p) => p.trim()).filter(Boolean) ?? [s] : [s])
  const chunks: string[] = []
  let current = ''
  for (const s of sentences) {
    if (current && current.length + s.length > target) { chunks.push(current); current = s } else current += s
  }
  if (current) chunks.push(current)
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1], prev = chunks.length - 2
    if (last.length < 60 && chunks[prev].length + last.length <= target * 1.3) {
      chunks[prev] += last; chunks.pop()
    }
  }
  return chunks
}

const CUE_RULES: Array<{ match: RegExp; cue: string }> = [
  { match: /开心|高兴|喜悦|笑|喜欢|幸福|美好|惊喜|温暖|恭喜|轻松/i, cue: '语气轻快上扬，带一点笑意，明亮有活力' },
  { match: /坠亡|离世|去世|死亡|悼念|怀念|悲伤|难过|遗憾|惋惜|失去|痛苦|孤独|沉默/i, cue: '语速放缓，声音低沉克制，带着惋惜与留白' },
  { match: /愤怒|可恶|霸凌|不公|抗议|质问|痛斥|荒唐|批评/i, cue: '语气加重，节奏有力，带着严肃与克制的不满' },
  { match: /紧张|危险|突然|意外|惊恐|悬念|崩溃|恐惧/i, cue: '语速略快，声音压低收紧，制造紧凑的张力' },
  { match: /希望|勇气|坚持|鼓励|相信|温柔|陪伴|治愈|总结|结尾/i, cue: '语气温柔平和，句尾自然下沉，留下余韵' },
  { match: /历史|古代|年代|讲述|记载|传说/i, cue: '沉稳清晰，有叙述的权威感与分寸' },
]

export function heuristicCue(text: string): string {
  const rule = CUE_RULES.find((item) => item.match.test(text))
  const parts = [rule?.cue ?? '自然叙述，语速适中，随句意有轻重起伏']
  if (/[！!]/.test(text)) parts.push('感叹处略加重并上扬')
  if (/[？?]/.test(text)) parts.push('疑问处轻轻上扬并留停顿')
  if (/…/.test(text)) parts.push('省略号处稍作停顿')
  return parts.join('；').slice(0, 80)
}

const CUE_SYSTEM = `你是有声书导演。用户会给你一段中文长文拆成的若干连续片段。
请为每个片段写一句 10～24 字的中文朗读提示，描述这一句应有的情绪、语气、语速与停顿：
- 开心轻快，惋惜放慢放低，提问句尾上扬，悬念处留停顿；
- 片段之间保持同一个人的声音基调，不要改变年龄、性别或音色；
- 只描述朗读方式，不要复述内容；
只输出合法 JSON：{"cues": ["提示1", "提示2", ...]}，数组长度必须与输入片段数量完全一致。`

/** Split text and let the local LLM write one delivery cue per paragraph. */
export async function planNarration(
  text: string, model: string, chunkTarget: number, expressive: boolean,
): Promise<NarrationSegment[]> {
  const chunks = splitNarrationSegments(text, chunkTarget)
  if (!expressive) return chunks.map((t) => ({ text: t, cue: '自然平稳朗读，语速适中' }))
  const fallback = () => chunks.map((t) => ({ text: t, cue: heuristicCue(t) }))
  try {
    const result = await ollamaProvider().chat(
      [
        { role: 'system', content: CUE_SYSTEM },
        { role: 'user', content: JSON.stringify({ segments: chunks }) },
      ],
      { model, temperature: 0.35, maxTokens: Math.min(4096, chunks.length * 96 + 512), jsonMode: true },
    )
    const cleaned = result.text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
    const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}')
    const data = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned) as { cues?: unknown }
    const cues = Array.isArray(data.cues) ? data.cues : []
    if (cues.length !== chunks.length) return fallback()
    return chunks.map((t, i) => ({
      text: t,
      cue: typeof cues[i] === 'string' ? String(cues[i]).trim().slice(0, 80) : heuristicCue(t),
    }))
  } catch {
    return fallback()
  }
}
