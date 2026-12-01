import { composeEnglishPrompt, composeNegativePrompt } from './composer/prompt-composer'
import { createOllamaProvider } from './providers/ollama'
import { STYLE_PRESETS, ASPECT_RATIOS, buildUserPrompt } from './prompts/image-expansion'
import { COMIC_FACTORY_STYLES, findPreset } from './prompts/style-presets'
import { SYSTEM_PROMPT } from './prompts/system'
import { IMAGE_PROMPT_SCHEMA, parseImagePrompt } from './schemas/image-prompt'
import type { ExpandedPrompt, PromptProvider, PromptRequest } from '@prompt-types'

export interface PromptEngine {
  provider: PromptProvider
  listModels(): Promise<string[]>
  expand(request: PromptRequest, model: string): Promise<ExpandedPrompt>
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
  }
}

export {
  createOllamaProvider,
  composeEnglishPrompt,
  composeNegativePrompt,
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
