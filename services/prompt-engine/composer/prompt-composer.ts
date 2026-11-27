import type { ImagePrompt } from '@prompt-types'

function tidy(value: string): string {
  return value.trim().replace(/[;,.\s]+$/, '')
}

/** Compose the final English prompt sent to an image workflow later. */
export function composeEnglishPrompt(prompt: ImagePrompt): string {
  const parts = [
    prompt.subject,
    prompt.composition,
    prompt.style,
    prompt.lighting,
    prompt.colorPalette,
    ...prompt.details,
  ]
    .map(tidy)
    .filter(Boolean)

  const seen = new Set<string>()
  const unique = parts.filter((part) => {
    const key = part.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const joined = `${unique.join(', ')}.`
  return joined.length > 1600 ? `${joined.slice(0, 1597)}...` : joined
}

export function composeNegativePrompt(prompt: ImagePrompt): string {
  return tidy(prompt.negativePrompt) || 'low quality, blurry, distorted, watermark, text'
}
