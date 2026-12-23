import type { ArtisticStyle, PromptRequest } from '@prompt-types'
import { animaStylePreset, resolveAnimaStyleId } from './style-presets-anima'

export { STYLE_PRESETS, COMIC_FACTORY_STYLES, findPreset } from './style-presets'
export {
  ANIMA_STYLE_PRESETS, DEFAULT_ANIMA_STYLE, animaStylePreset, resolveAnimaStyleId,
} from './style-presets-anima'

export const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

export function styleEnglish(id: ArtisticStyle): string {
  return animaStylePreset(id).english
}

/** Render the structured user request into a single model prompt. */
export function buildUserPrompt(request: PromptRequest): string {
  const style = animaStylePreset(resolveAnimaStyleId(request.style))
  const negative = request.negativePrompt.trim()
  const detail = request.detailLevel === 'detailed'
    ? 'Go deep: 8 detail phrases, specific textures and camera language.'
    : 'Balanced: 4-6 detail phrases, concise and imageable.'
  const monoRule = style.colorPolicy === 'monochrome'
    ? 'MONOCHROME STYLE: no colour words in any field; use only black/white/greyscale tone words.'
    : ''

  return [
    `User idea (Chinese): ${request.idea.trim()}`,
    `Fixed output style: ${style.label} (${style.english}).`,
    `Style guidance: ${style.guidance}`,
    `Avoid for this style: ${style.avoid}`,
    monoRule,
    style.datasetTag
      ? 'Non-anime painted illustration style: do not use anime, manga, cel-shading or chibi wording.'
      : '',
    'Set the "style" field to an empty string; the composer adds the style block and negative tags.',
    'Anima prompt rules: lowercase Danbooru-style tags with spaces (except score_*);',
    'put a character-count tag (1girl / 1boy / 1other) and basic appearance first, then general tags.',
    'Describe ONLY the visible scene in detail: characters, actions, setting, composition, lighting and colors, all consistent with the fixed style.',
    'Composition must fill the whole square frame edge to edge; no empty margins, no inset panel or border.',
    `Aspect ratio: ${request.aspectRatio}`,
    `Detail level: ${detail}`,
    negative ? `User negative terms (translate to English): ${negative}` : '',
    '',
    'Do not add dialogue, speech balloons or any lettering of any kind.',
    'Expand the idea into the required JSON object. Output JSON only.',
  ].filter(Boolean).join('\n')
}
