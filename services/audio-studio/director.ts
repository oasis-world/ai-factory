/** Article-level narration director: one style brief + section-level cues (VoxCPM2 only). */

import { ollamaProvider } from './ollama.ts'
import type { PlannedPart } from './segment-text.ts'
import { CHAPTER_TAKE_CHUNK } from './types.ts'

export const CALM_CUE = '自然平稳朗读，语速从容，句末留停顿'

const CUE_RULES: Array<{ match: RegExp; cue: string }> = [
  { match: /开心|高兴|喜悦|笑|喜欢|幸福|美好|惊喜|温暖|恭喜|轻松/i, cue: '语气轻快上扬，带一点笑意，明亮有活力' },
  { match: /坠亡|离世|去世|死亡|悼念|怀念|悲伤|难过|遗憾|惋惜|失去|痛苦|孤独|沉默/i, cue: '语速明显放缓，声音低沉克制，带着惋惜与留白' },
  { match: /愤怒|可恶|霸凌|不公|抗议|质问|痛斥|荒唐|批评/i, cue: '语气加重，节奏有力，带着严肃与克制的不满' },
  { match: /紧张|危险|突然|意外|惊恐|悬念|崩溃|恐惧/i, cue: '略提速仍咬字清晰，压低收紧，制造紧凑张力' },
  { match: /希望|勇气|坚持|鼓励|相信|温柔|陪伴|治愈|总结|结尾/i, cue: '语气温柔平和，节奏从容，句尾自然下沉留余韵' },
  { match: /历史|古代|年代|讲述|记载|传说/i, cue: '沉稳清晰，语速从容，有叙述的权威感与分寸' },
]

export function heuristicCue(text: string): string {
  const rule = CUE_RULES.find((item) => item.match.test(text))
  const parts = [rule?.cue ?? '自然叙述，语速从容，句末留停顿，随句意有轻重起伏']
  if (/[！!]/.test(text)) parts.push('感叹处略加重并上扬')
  if (/[？?]/.test(text)) parts.push('疑问处轻轻上扬并留停顿')
  if (/…/.test(text)) parts.push('省略号处稍作停顿')
  return parts.join('；').slice(0, 80)
}

const DIRECTOR_SYSTEM = `你是有声书导演。用户会给你一篇文章旁白（可能截取）和按顺序排列的片段开头。
请先给出一句全篇总基调（style，20～40 字，描述朗读这篇文章应有的语气、情绪与节奏，保持同一音色），
再只在语气需要明显变化的段落转折处给出最多 4 条分段提示（sections，cue 10～24 字）：
- part 为片段序号（从 1 开始），表示从该片段开始换用这条提示；前后基调要自然过渡，不要每段都换；
- 开心轻快，惋惜放慢放低，提问句尾上扬，悬念处留停顿；整体像一个人从容读完整篇文章；
- 只描述朗读方式，不要复述内容；
只输出合法 JSON：{"style":"…","sections":[{"part":1,"cue":"…"}]}。`

function fallbackCues(article: string, parts: PlannedPart[]): string[] {
  const chapterMode = parts.length > 1 && parts.some((p) => p.boundaryAfter === 'chapter')
  // Chapter takes are large enough to carry their own tone; small segments share
  // one article-level tone instead of switching mood every 140 characters.
  if (chapterMode) return parts.map((part) => heuristicCue(part.text))
  const global = heuristicCue(article.slice(0, 600))
  return parts.map(() => global)
}

function parseShifts(
  raw: unknown, parts: PlannedPart[],
): Array<{ start: number; cue: string }> | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as { style?: unknown; sections?: unknown }
  const style = typeof data.style === 'string' ? data.style.trim().slice(0, 80) : ''
  if (!style) return null
  const shifts: Array<{ start: number; cue: string }> = [{ start: 0, cue: style }]
  if (Array.isArray(data.sections)) {
    for (const entry of data.sections) {
      if (!entry || typeof entry !== 'object') continue
      const item = entry as { part?: unknown; cue?: unknown }
      const part = Number(item.part)
      const cue = typeof item.cue === 'string' ? item.cue.trim().slice(0, 80) : ''
      if (!cue || !Number.isInteger(part) || part < 1 || part > parts.length) continue
      if (part === 1) shifts[0].cue = cue
      else if (shifts.length < 6) shifts.push({ start: part - 1, cue })
    }
  }
  return shifts.sort((a, b) => a.start - b.start)
}

/**
 * Return one cue per planned part. Qwen3 Base clone ignores `instruct`, so it
 * always gets the calm cue and never pays for an LLM call.
 */
export async function directNarration(args: {
  article: string
  parts: PlannedPart[]
  model: string
  expressive: boolean
  engine: string
  chunkTarget: number
}): Promise<string[]> {
  const { article, parts, model, expressive, engine, chunkTarget } = args
  if (!parts.length) return []
  // Qwen3 Base clones and Pokka have no style-instruction input; skip the LLM call.
  if (!expressive || engine === 'qwen3' || engine === 'pokka') return parts.map(() => CALM_CUE)
  const fallback = () => fallbackCues(article, parts)
  try {
    const openings = parts.map((part, i) => `${i + 1}. ${part.text.slice(0, 28)}`)
    const summary = article.length > 6000
      ? `${article.slice(0, 4000)}\n……（中略）……\n${article.slice(-1500)}` : article
    const result = await ollamaProvider().chat(
      [
        { role: 'system', content: DIRECTOR_SYSTEM },
        { role: 'user', content: `文章：\n${summary}\n\n片段开头（共 ${parts.length} 段，${chunkTarget === CHAPTER_TAKE_CHUNK ? '每段是一整章' : '按顺序排列'}）：\n${openings.join('\n')}` },
      ],
      { model, temperature: 0.3, maxTokens: 900, jsonMode: true },
    )
    const cleaned = result.text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
    const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}')
    const parsed = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned) as unknown
    const shifts = parseShifts(parsed, parts)
    if (!shifts) return fallback()
    const cues: string[] = []
    let cursor = 0
    for (let i = 0; i < parts.length; i += 1) {
      while (cursor + 1 < shifts.length && shifts[cursor + 1].start <= i) cursor += 1
      cues.push(shifts[cursor].cue)
    }
    return cues
  } catch {
    return fallback()
  }
}
