import { ANIMA_NEGATIVE, composeEnglishPrompt, composeNegativePrompt, composeScene } from './composer/prompt-composer'
import { createOllamaProvider } from './providers/ollama'
import {
  ANIMA_STYLE_PRESETS, DEFAULT_ANIMA_STYLE, animaStylePreset, resolveAnimaStyleId,
  STYLE_PRESETS, ASPECT_RATIOS, buildUserPrompt,
} from './prompts/image-expansion'
import { COMIC_FACTORY_STYLES, findPreset } from './prompts/style-presets'
import {
  SYSTEM_PROMPT, TRANSLATE_SYSTEM_PROMPT, buildSystemPrompt, buildTranslateSystemPrompt,
} from './prompts/system'
import { IMAGE_PROMPT_SCHEMA, parseImagePrompt } from './schemas/image-prompt'
import type { ArtisticStyle, ExpandedPrompt, PromptProvider, PromptRequest } from '@prompt-types'

export interface PromptEngine {
  provider: PromptProvider
  listModels(): Promise<string[]>
  expand(request: PromptRequest, model: string): Promise<ExpandedPrompt>
  /** Rebuild the English prompt from an edited Chinese description. */
  toEnglish(chinesePrompt: string, style: ArtisticStyle | undefined, model: string): Promise<ExpandedPrompt>
}

/** Provider-agnostic facade. Swap in a cloud provider without touching the UI. */
export function createPromptEngine(provider: PromptProvider): PromptEngine {
  return {
    provider,
    listModels: () => provider.listModels(),
    async expand(request, model) {
      const styleId = resolveAnimaStyleId(request.style)
      const raw = await provider.generate({
        model,
        system: buildSystemPrompt(styleId),
        prompt: buildUserPrompt({ ...request, style: styleId }),
        jsonSchema: IMAGE_PROMPT_SCHEMA,
        temperature: 0.6,
      })
      const structured = parseImagePrompt(raw, request.idea, styleId)
      return {
        ...structured,
        negativePrompt: composeNegativePrompt(structured),
        englishPrompt: composeEnglishPrompt(structured),
        model,
        provider: provider.id,
      }
    },
    async toEnglish(chinesePrompt, style, model) {
      const styleId = resolveAnimaStyleId(style)
      const raw = await provider.generate({
        model,
        system: buildTranslateSystemPrompt(styleId),
        prompt: [
          `Fixed output style: ${animaStylePreset(styleId).label} (${animaStylePreset(styleId).english}).`,
          'Faithfully translate this Chinese scene description into English image fields:',
          chinesePrompt,
          '',
          'Return the JSON object. Set "style" to an empty string. Keep "chinesePrompt" exactly as given above.',
        ].join('\n'),
        jsonSchema: IMAGE_PROMPT_SCHEMA,
        temperature: 0.3,
      })
      const structured = parseImagePrompt(raw, chinesePrompt, styleId)
      return {
        ...structured,
        chinesePrompt,
        negativePrompt: composeNegativePrompt(structured),
        englishPrompt: composeEnglishPrompt(structured),
        model,
        provider: provider.id,
      }
    },
  }
}

export {
  createOllamaProvider,
  ANIMA_NEGATIVE,
  ANIMA_STYLE_PRESETS,
  DEFAULT_ANIMA_STYLE,
  animaStylePreset,
  resolveAnimaStyleId,
  composeEnglishPrompt,
  composeNegativePrompt,
  composeScene,
  STYLE_PRESETS,
  COMIC_FACTORY_STYLES,
  findPreset,
  ASPECT_RATIOS,
  IMAGE_PROMPT_SCHEMA,
  buildUserPrompt,
  buildSystemPrompt,
  buildTranslateSystemPrompt,
  SYSTEM_PROMPT,
  TRANSLATE_SYSTEM_PROMPT,
}

export type {
  ArtisticStyle,
  DetailLevel,
  ExpandedPrompt,
  GenerateOptions,
  ImagePrompt,
  PromptProvider,
  PromptRequest,
  StylePreset,
} from '@prompt-types'
