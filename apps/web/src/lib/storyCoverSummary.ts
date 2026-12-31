/** Turn the extracted article's central idea into an English visual cover scene. */

import { stripReasoningBlocks, type LLMProvider } from '@llm'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

export type CoverConceptMode = 'theme' | 'summary'

export interface CoverConceptCache {
  mode: CoverConceptMode
  /** Summary this scene was derived from; a new article invalidates it. */
  summary: string
  scene: string
}

const SYSTEM = `You are an art director designing a wordless audiobook cover.
The user gives you a Chinese article title, its central idea (summary) and keywords.
Write ONE concrete, metaphorical real-world visual scene that expresses the central idea without any literal text:
- Describe a specific place, light, weather, objects and mood that a text-to-image model can render.
- Use natural English, 15–45 words, one or two sentences.
- No people's faces in close-up, no text, no letters, no numbers, no logos, no book covers, no frames.
- Output ONLY the English scene description, with no quotes, labels or explanation.`

export function loadCoverConcept(summary: string): CoverConceptCache {
  const raw = readJson<Partial<CoverConceptCache>>(STORAGE_KEYS.storyCoverConcept, {})
  const mode = raw.mode === 'summary' ? 'summary' : 'theme'
  return {
    mode,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    scene: typeof raw.scene === 'string' && raw.summary === summary ? raw.scene : '',
  }
}

export function saveCoverConcept(concept: CoverConceptCache): void {
  writeJson(STORAGE_KEYS.storyCoverConcept, concept)
}

/** Ask the configured LLM to visualise the central idea into one English scene. */
export async function buildSummaryCoverScene(input: {
  title: string
  summary: string
  keywords: string[]
  variant?: number
}, provider: LLMProvider, model: string, signal?: AbortSignal): Promise<string> {
  const idea = input.summary.trim()
  if (!idea) throw new Error('网页提炼尚未生成中心思想，请先提炼文章。')
  if (!model.trim()) throw new Error('请先选择本地或云端模型。')
  const result = await provider.chat(
    [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: JSON.stringify({
          title: input.title,
          centralIdea: idea.slice(0, 600),
          keywords: input.keywords.slice(0, 8),
          variation: input.variant ?? 0,
        }),
      },
    ],
    {
      model,
      temperature: input.variant ? 0.85 : 0.5,
      maxTokens: 256,
      signal,
    },
  )
  const scene = stripReasoningBlocks(result.text)
    .replace(/^```(?:text|plaintext)?\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/^["'“]|["'”]$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!scene) throw new Error('中心思想画面构思为空，请重试。')
  return scene
}
