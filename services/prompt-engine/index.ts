import { ANIMA_NEGATIVE, composeEnglishPrompt, composeNegativePrompt, composeScene } from './composer/prompt-composer'
import { createOllamaProvider } from './providers/ollama'
import { STYLE_PRESETS, ASPECT_RATIOS, buildUserPrompt } from './prompts/image-expansion'
import { COMIC_FACTORY_STYLES, findPreset } from './prompts/style-presets'
import { SYSTEM_PROMPT, TRANSLATE_SYSTEM_PROMPT } from './prompts/system'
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
      const raw = await provider.generate({
        model,
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt(request),
        jsonSchema: IMAGE_PROMPT_SCHEMA,
        temperature: 0.6,
      })
      const structured = parseImagePrompt(raw, request.idea, request.style)
      return {
        ...structured,
        negativePrompt: composeNegativePrompt(structured),
        englishPrompt: composeEnglishPrompt(structured),
        model,
        provider: provider.id,
      }
    },
    async toEnglish(chinesePrompt, style, model) {
      const raw = await provider.generate({
        model,
        system: TRANSLATE_SYSTEM_PROMPT,
        prompt: [
          // TEMP: no art style is selected; translation stays scene-only.
          'Faithfully translate this Chinese scene description into English image fields:',
          chinesePrompt,
          '',
          'Return the JSON object. Keep "chinesePrompt" exactly as given above.',
        ].join('\n'),
        jsonSchema: IMAGE_PROMPT_SCHEMA,
        temperature: 0.3,
      })
      const structured = parseImagePrompt(raw, chinesePrompt, style)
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
  composeEnglishPrompt,
  composeNegativePrompt,
  composeScene,
  STYLE_PRESETS,
  COMIC_FACTORY_STYLES,
  findPreset,
  ASPECT_RATIOS,
  IMAGE_PROMPT_SCHEMA,
  buildUserPrompt,
  SYSTEM_PROMPT,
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
