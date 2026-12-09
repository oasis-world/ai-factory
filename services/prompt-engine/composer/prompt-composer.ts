import type { ImagePrompt } from '@prompt-types'

const MAX_SCENE = 820

/**
 * TEMP: the style selector is hidden and the app uses image_anima_base_v1.
 * These follow the Anima model card: recommended positive prefix, tag-first
 * order, a full descriptive sentence, and the look from the workflow sample.
 */
const ANIMA_PREFIX = 'masterpiece, best quality, score_7, safe'
const ANIMA_DESCRIPTORS = 'Rendered full-bleed to every edge of the frame with textured anime brushwork, high contrast chiaroscuro lighting, immersive cinematic shadows, ultra fine details and 8K high-def render, in a futuristic dystopian mood.'
export const ANIMA_NEGATIVE = 'worst quality, low quality, score_1, score_2, score_3, artist name, blurry, jpeg artifacts, chromatic aberration, sepia, black border, thick frame, letterbox, empty margins, blank background'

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
 * TEMP: Anima prompt format - recommended quality/safety prefix, lowercase
 * character + general tags first, then descriptive sentences about camera,
 * lighting and color, then the fixed Anima look from the workflow sample.
 */
export function composeEnglishPrompt(prompt: ImagePrompt): string {
  const tags = unique([prompt.subject, ...prompt.details].map(tidy).filter(Boolean)).join(', ')
  const description = unique(
    [prompt.composition, prompt.lighting, prompt.colorPalette].map(tidy).filter(Boolean),
  ).join(', ')
  const tagLine = `${tags ? `${ANIMA_PREFIX}, ${tags}` : ANIMA_PREFIX}.`
  const sentence = description
    ? `${description.charAt(0).toUpperCase()}${description.slice(1)}.`
    : ''
  return [tagLine, sentence, ANIMA_DESCRIPTORS].filter(Boolean).join(' ')
}

/** Model-card recommended negative plus the workflow's sepia exclusion. */
export function composeNegativePrompt(prompt: ImagePrompt): string {
  void prompt // keep the signature; the list is fixed for the Anima workflow
  return ANIMA_NEGATIVE
}
