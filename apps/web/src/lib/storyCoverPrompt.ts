import type { LLMProvider } from '@llm'
import type { ComfyOutputImage } from './comfyTypes'
import type { OutputResolution } from './outputResolution'
import type { StoryAnalysis } from './storyTypes'

/** Portrait 9:16 covers: lighter on phones, sharper on desktop monitors. */
export const STORY_COVER_MOBILE_RESOLUTION: OutputResolution = {
  aspectRatio: '9:16 (Portrait Widescreen)',
  width: 720,
  height: 1280,
}
export const STORY_COVER_DESKTOP_RESOLUTION: OutputResolution = {
  aspectRatio: '16:9 (Widescreen)',
  width: 1920,
  height: 1080,
}
/** Default kept for callers that generate a single cover. */
export const STORY_COVER_RESOLUTION = STORY_COVER_MOBILE_RESOLUTION

export interface StoryCoverStyle {
  id: string
  label: string
  mood: string
  suffix: string
}

/** Short, compatible art-direction suffixes — never stack conflicting styles. */
export const STORY_COVER_STYLES: StoryCoverStyle[] = [
  {
    id: 'picture-book',
    label: '暖色绘本',
    mood: '温柔 · 治愈',
    suffix: 'warm gouache storybook illustration, soft textured paper, gentle golden light, muted earthy palette',
  },
  {
    id: 'watercolor',
    label: '水彩静物',
    mood: '轻盈 · 诗意',
    suffix: 'delicate watercolor painting, subtle paper grain, airy washes of color, quiet poetic mood',
  },
  {
    id: 'cinematic',
    label: '电影静物',
    mood: '氛围 · 叙事',
    suffix: 'cinematic still life photography, warm window light, shallow depth of field, refined film grain',
  },
  {
    id: 'paper-craft',
    label: '纸艺浮雕',
    mood: '手工 · 留白',
    suffix: 'layered paper-cut art, soft studio lighting, delicate cast shadows, handcrafted minimal composition',
  },
]

export interface StoryCoverImage {
  id: string
  /** 720×1280 mobile variant, also the fallback for older covers. */
  image: ComfyOutputImage
  /** 1080×1920 desktop variant. */
  desktopImage?: ComfyOutputImage | null
  styleId: string
  styleLabel: string
  prompt: string
  idea: string
  createdAt: number
  durationMs: number
}

export interface CoverConcept {
  scene: string
  idea: string
}

const CONCEPT_SYSTEM = `You are an art director for literary book covers. Turn a Chinese article into ONE concrete, visually grounded English scene for a single cover illustration.
Rules:
- Describe a real physical scene with a subject, a setting, specific objects, light and atmosphere. Use still life, a quiet interior, a landscape, or an everyday symbolic moment.
- Translate abstract themes (thrift, silence, dignity, patience) into tangible visual metaphors, e.g. a worn leather ledger beside a single candle, an empty chair by a rain-streaked window, a folded coat on a wooden bench.
- Write 40–70 words of plain positive English. No Chinese characters.
- NEVER mention or request text, letters, words, numbers, typography, titles, logos, signatures, watermarks, borders or frames.
- NEVER request collage, comic panels, split screen, multiple scenes, surreal floating symbols, or detailed faces/hands.
Output ONLY valid JSON: {"scene": "English scene description", "idea": "一句中文说明画面如何呼应文章"}`

/** Safe, coherent fallback when the LLM is unavailable for concept drafting. */
export const FALLBACK_SCENE = 'A quiet wooden desk by a window at dusk, an open worn leather notebook, a brass lamp and a single ceramic cup, soft golden light and long gentle shadows, calm contemplative atmosphere'

export function coverStyleOf(styleId: string): StoryCoverStyle {
  return STORY_COVER_STYLES.find((item) => item.id === styleId) ?? STORY_COVER_STYLES[0]
}

/** AI turns an abstract Chinese essay into a concrete English visual scene. */
export async function generateCoverConcept(
  analysis: StoryAnalysis, provider: LLMProvider, model: string, signal?: AbortSignal,
): Promise<CoverConcept> {
  if (!model.trim()) throw new Error('请先选择本地或云端模型。')
  const result = await provider.chat(
    [
      { role: 'system', content: CONCEPT_SYSTEM },
      {
        role: 'user',
        content: JSON.stringify({
          title: analysis.title,
          summary: analysis.summary || analysis.narration.slice(0, 240),
          keywords: analysis.keywords,
        }),
      },
    ],
    { model, temperature: 0.7, maxTokens: 768, jsonMode: true, signal },
  )
  const cleaned = result.text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  const data = JSON.parse(slice) as Record<string, unknown>
  const scene = typeof data.scene === 'string' ? data.scene.trim() : ''
  const idea = typeof data.idea === 'string' ? data.idea.trim() : ''
  if (!scene || /[\u4e00-\u9fff]/.test(scene)) throw new Error('画面构思不是有效英文描述。')
  return { scene, idea }
}

/** Combine the visual scene, one art style, and strict guardrails into a t2i prompt. */
export function buildStoryCoverPrompt(
  scene: string, styleId: string, override?: string,
): string {
  const trimmed = override?.trim()
  if (trimmed) return trimmed
  const style = coverStyleOf(styleId)
  return [
    scene.replace(/[.。]+$/, '') + '.',
    style.suffix + '.',
    'Single cohesive illustration, centered composition with breathing room, generous negative space, natural lighting, refined detail.',
    'Strictly no text, no letters, no numbers, no typography, no logo, no watermark, no border, no frame, no collage, no multiple panels.',
  ].join(' ')
}
