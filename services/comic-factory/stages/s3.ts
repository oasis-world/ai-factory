import { createPromptEngine } from '@prompt-engine'
import type { ArtisticStyle, ExpandedPrompt, PromptRequest } from '@prompt-types'
import type { LLMProvider, LLMUsage } from '@llm'
import { asPromptProvider } from '../providers/llm-as-prompt-provider'

export interface S3PanelInput {
  id: string
  pageIndex: number
  panelIndex: number
  text: string
  note: string
  shape: string
}

export interface S3Request {
  title: string
  outline: string
  panels: S3PanelInput[]
  /** Carried through as styleId only; no style preset is defaulted or applied. */
  style?: ArtisticStyle
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
}

export interface S3PanelPrompt {
  panelId: string
  prompt: ExpandedPrompt
}

export interface S3Result {
  prompts: S3PanelPrompt[]
  model: string
  provider: string
  usage: LLMUsage
  durationMs: number
}

const ASPECT_RATIO: Record<string, string> = {
  wide: '16:9', tall: '9:16', square: '1:1',
}
// Workflows carry their own negative prompt; we never inject one from S3.
const NEGATIVE_PROMPT = ''

function ideaFor(req: S3Request, panel: S3PanelInput): string {
  return [
    `【作品】${req.title.trim() || '（未填写）'}`,
    `【这一页的想法】${req.outline.trim().slice(0, 300) || '（未填写）'}`,
    `【位置】第 ${panel.pageIndex} 页第 ${panel.panelIndex} 格`,
    `【画面提示】${panel.note.trim() || '（无）'}`,
    `【正文片段】${panel.text.trim() || '（无）'}`,
  ].filter(Boolean).join('\n')
}

/** S3 engine: approved panels → structured image prompts via the Prompt Engine. */
export function createS3Engine(llm: LLMProvider) {
  return {
    async generate(req: S3Request, model: string): Promise<S3Result> {
      const started = Date.now()
      const { provider, usage } = asPromptProvider(llm, req.signal)
      const engine = createPromptEngine(provider)
      const prompts: S3PanelPrompt[] = []
      const total = req.panels.length
      for (const [index, panel] of req.panels.entries()) {
        if (req.signal?.aborted) throw new Error('生成已取消')
        const request: PromptRequest = {
          idea: ideaFor(req, panel),
          style: req.style,
          aspectRatio: ASPECT_RATIO[panel.shape] ?? '16:9',
          detailLevel: 'detailed',
          negativePrompt: NEGATIVE_PROMPT,
        }
        const expanded = await engine.expand(request, model)
        prompts.push({ panelId: panel.id, prompt: expanded })
        req.onProgress?.(index + 1, total)
      }
      return {
        prompts, model, provider: llm.id, usage, durationMs: Date.now() - started,
      }
    },
    /** Rebuild English fields from an edited Chinese description (one panel). */
    async translate(chinesePrompt: string, style: ArtisticStyle | undefined, model: string, signal?: AbortSignal) {
      const started = Date.now()
      const { provider, usage } = asPromptProvider(llm, signal)
      const engine = createPromptEngine(provider)
      const prompt = await engine.toEnglish(chinesePrompt, style, model)
      return { prompt, usage, durationMs: Date.now() - started }
    },
  }
}
