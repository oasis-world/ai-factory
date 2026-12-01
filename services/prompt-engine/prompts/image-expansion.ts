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
  const current = preset(request.style)
  const negative = request.negativePrompt.trim()
  const workflowStyle = !!current.triggerWord
  const detail = request.detailLevel === 'detailed'
    ? 'Go deep: 8 detail phrases, specific textures and camera language.'
    : 'Balanced: 4-6 detail phrases, concise and imageable.'

  return [
    `User idea (Chinese): ${request.idea.trim()}`,
    `Target style (locked): ${current.english}`,
    ...(workflowStyle ? [
      'The style comes from a LoRA in the image workflow. Describe ONLY the visible scene:',
      'characters, actions, setting, composition, lighting and colors as they appear.',
      'Do NOT name any art style, school, medium or render technique; do NOT add stylistic adjectives.',
      'Set the "style" field and the "negativePrompt" field to empty strings.',
    ] : [
      `Style rules (must follow exactly): ${current.guidance}`,
      `Conflicting styles (must exclude): ${current.avoid}`,
    ]),
    `Aspect ratio: ${request.aspectRatio}`,
    `Detail level: ${detail}`,
    negative && !workflowStyle ? `User negative terms (translate to English): ${negative}` : '',
    '',
    'Do not add dialogue, speech balloons or any lettering of any kind.',
    'Expand the idea into the required JSON object. Output JSON only.',
  ].filter(Boolean).join('\n')
}
