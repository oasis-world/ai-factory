import type { ImagePrompt } from '@prompt-types'
import { animaStylePreset } from '../prompts/style-presets-anima'

const MAX_SCENE = 820

/**
 * Anima base prompt recipe, following the model card and tested community
 * rules: quality/safety prefix, lowercase Danbooru tags (spaces, escaped
 * parentheses, score_* keeps underscores), then descriptive sentences.
 * Non-default styles may omit the quality prefix or open with a dataset tag
 * (deviantart / ye-pop) on its own line, because those quality words pull the
 * image back toward glossy modern anime.
 */
const ANIMA_PREFIX = 'masterpiece, best quality, score_7, safe'
const ANIMA_BASE_NEGATIVE = [
  'worst quality', 'low quality', 'score_1', 'score_2', 'score_3',
  'artist name', 'blurry', 'jpeg artifacts', 'chromatic aberration',
  'text', 'watermark', 'signature', 'black border', 'thick frame',
  'letterbox', 'empty margins',
].join(', ')

/** Universal Anima negative (without any style-specific exclusions). */
export const ANIMA_NEGATIVE = ANIMA_BASE_NEGATIVE

const COLOR_WORDS = /\b(red|crimson|scarlet|orange|amber|yellow|gold|golden|green|emerald|teal|cyan|blue|azure|navy|indigo|purple|violet|magenta|pink|rose|brown|sepia|beige|ivory|cream|silver|maroon|olive|turquoise|colorful|multicolored|vibrant|saturated|chromatic)\b/gi

function tidy(value: string): string {
  return value.trim().replace(/[;,.\s]+$/, '')
}

function unique(values: string[]): string[] {
  const seen = new Set<string>()
  return values.filter((value) => {
    const key = value.toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Strip colour words so a monochrome style does not get coloured by scene text. */
function grayscaleText(value: string): string {
  return value
    .replace(COLOR_WORDS, '')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * Scene-only description shared by the single-panel prompt and the whole-page
 * comic prompt: no style anchor, trigger word or boilerplate.
 */
export function composeScene(prompt: ImagePrompt): string {
  const parts = unique(
    [prompt.subject, prompt.composition, ...prompt.details, prompt.lighting, prompt.colorPalette]
      .map(tidy).filter(Boolean),
  )
  let scene = parts.join(', ')
  if (scene.length > MAX_SCENE) scene = `${scene.slice(0, MAX_SCENE - 3)}...`
  return scene
}

/**
 * Compose the final Anima English prompt from the structured scene fields and
 * the selected output style (see prompts/style-presets-anima.ts).
 */
export function composeEnglishPrompt(prompt: ImagePrompt): string {
  const style = animaStylePreset(prompt.styleId)
  const mono = style.colorPolicy === 'monochrome'
  const clean = (value: string) => tidy(mono ? grayscaleText(value) : value)
  const tags = unique([prompt.subject, ...prompt.details].map(clean).filter(Boolean)).join(', ')
  const description = unique([
    clean(prompt.composition),
    clean(prompt.lighting),
    mono ? 'monochrome greyscale palette, black and white tonal values' : clean(prompt.colorPalette),
  ].filter(Boolean)).join(', ')
  const quality = tidy(style.animaQuality ?? ANIMA_PREFIX)
  const styleTag = tidy(style.english ?? '')
  const tagLine = [quality, styleTag, tags].filter(Boolean).join(', ')
  const sentence = description
    ? `${description.charAt(0).toUpperCase()}${description.slice(1)}.`
    : ''
  const styleLine = tidy(style.animaPrompt ?? '')
  const body = [tagLine ? `${tagLine}.` : '', sentence, styleLine ? `${styleLine}.` : '']
    .filter(Boolean).join(' ')
  if (!style.datasetTag) return body
  // Dataset caption mode: tag must be the very first line (model card rule).
  return [style.datasetTag, style.datasetTitle ?? '', body].filter(Boolean).join('\n')
}

/** Model-card base negative plus the selected style's exclusions. */
export function composeNegativePrompt(prompt: ImagePrompt): string {
  const style = animaStylePreset(prompt.styleId)
  const terms = [ANIMA_BASE_NEGATIVE, style.negative ?? '']
    .join(', ').split(',').map(tidy).filter(Boolean)
  return unique(terms).join(', ')
}
