import type { ArtisticStyle, PromptRequest } from '@prompt-types'
import { STYLE_PRESETS } from './style-presets'

export { STYLE_PRESETS, COMIC_FACTORY_STYLES, findPreset } from './style-presets'

export const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

function preset(id: ArtisticStyle) {
  return STYLE_PRESETS.find((item) => item.id === id) ?? STYLE_PRESETS[0]
}

export function styleEnglish(id: ArtisticStyle): string {
  return preset(id).english
}

/** Render the structured user request into a single model prompt. */
export function buildUserPrompt(request: PromptRequest): string {
  const negative = request.negativePrompt.trim()
  const detail = request.detailLevel === 'detailed'
    ? 'Go deep: 8 detail phrases, specific textures and camera language.'
    : 'Balanced: 4-6 detail phrases, concise and imageable.'

  return [
    `User idea (Chinese): ${request.idea.trim()}`,
    // TEMP: the style selector is hidden, so no style enters the prompt at all.
    'Style: none. Set the "style" field to an empty string.',
    'Anima prompt rules: lowercase Danbooru-style tags with spaces (except score_*);',
    'put a character-count tag (1girl / 1boy / 1other) and basic appearance first, then general tags.',
    'Describe ONLY the visible scene in detail: characters, actions, setting, composition, lighting and colors.',
    'Composition must fill the whole square frame edge to edge; no empty margins, no inset panel or border.',
    'For towering structures, machines or screens: low-angle scale contrast, bright screen interior against dark surroundings, cracked wet ground with puddle reflections; name one cold primary light source and keep saturated color to small glowing accents.',
    'Do NOT name any art style, school, medium, artist or render technique; do NOT add stylistic adjectives.',
    `Aspect ratio: ${request.aspectRatio}`,
    `Detail level: ${detail}`,
    negative ? `User negative terms (translate to English): ${negative}` : '',
    '',
    'Do not add dialogue, speech balloons or any lettering of any kind.',
    'Expand the idea into the required JSON object. Output JSON only.',
  ].filter(Boolean).join('\n')
}
