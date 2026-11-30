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
    prompt.dialogue.trim()
      ? `speech balloon with the exact text "${prompt.dialogue.trim()}", hand-lettered comic font, tail pointing to the speaking character`
      : '',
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
  const hasDialogue = !!prompt.dialogue.trim()
  const terms = tidy(prompt.negativePrompt)
    .split(',')
    .map((term) => term.trim())
    .filter(Boolean)
    // "text" in the negative prompt directly suppresses speech balloons.
    .filter((term) => !hasDialogue
      || !/^(text|letters|words|no text|avoid text|any text|text free)$/i.test(term))
  if (terms.length) return terms.join(', ')
  return hasDialogue
    ? 'low quality, blurry, distorted, watermark, garbled letters'
    : 'low quality, blurry, distorted, watermark, text'
}
