import type { ImagePrompt } from '@prompt-types'
import { findPreset } from '../prompts/style-presets'

const MAX_SCENE = 820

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

function splitTerms(value: string): string[] {
  return value.split(/[,，、]/).map(tidy).filter(Boolean)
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
 * Build the final image prompt in four blocks: style anchor, scene, style
 * keywords, exclusions. The style blocks come from the selected preset, not
 * from the LLM, so switching presets always changes what the image model sees.
 */
export function composeEnglishPrompt(prompt: ImagePrompt): string {
  const preset = findPreset(prompt.styleId, prompt.style)
  const scene = composeScene(prompt)

  // Comic Factory styles are driven entirely by their workflow + LoRA: only
  // prepend the trigger word, never add style adjectives or exclusions here.
  if (preset?.triggerWord) {
    const prefix = (preset.promptPrefix || preset.triggerWord).trim()
    const suffix = (preset.promptSuffix || '').trim()
    // Keep the exact line breaks of a full style block; other styles stay inline.
    return [prefix, scene, suffix].filter(Boolean).join(prefix.includes('\n') ? '\n' : ', ')
  }

  const anchor = tidy(preset?.anchor || prompt.style) || 'A detailed illustration.'
  const comic = preset?.group === '漫画流派'
  const blocks = [
    scene ? `${anchor}. ${scene}.` : `${anchor}.`,
    tidy(preset?.emphasis || ''),
    tidy(preset?.reject || ''),
    comic
      ? 'Single comic panel, full characters visible, no speech bubbles, no text, no watermark.'
      : 'Single image, no text, no speech bubbles, no watermark.',
  ].filter(Boolean)
  return blocks.join('\n\n')
}

/** Style-specific exclusions plus universal quality / lettering suppressors. */
export function composeNegativePrompt(prompt: ImagePrompt): string {
  const preset = findPreset(prompt.styleId, prompt.style)
  if (preset?.triggerWord) return ''
  return unique([
    ...splitTerms(preset?.negative || ''),
    ...splitTerms(prompt.negativePrompt),
    'text', 'speech bubble', 'watermark', 'logo',
    'low quality', 'blurry', 'distorted',
  ]).join(', ')
}
