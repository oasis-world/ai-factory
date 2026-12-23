import {
  composeEnglishPrompt, composeNegativePrompt,
} from '@prompt-engine'
import type { ArtisticStyle } from '@prompt-types'
import type { ComicPanelPrompt } from './comicStore'
import { withSeriesNegative, withSeriesStyle } from './seriesStyle'

/** Old fixed recipe and the first generation of style descriptors, kept only
 *  so prompts generated before this revision can still be restyled cleanly. */
const LEGACY_STYLE_MARKERS = [
  'Rendered full-bleed to every edge of the frame with textured anime brushwork',
  'A polished Japanese anime illustration with crisp clean lineart',
  'A black-and-white Japanese manga illustration with expressive ink linework',
  'A hand-painted watercolor illustration with soft translucent layered washes',
  'A detailed monochrome line art sketch with pencil and ink lines',
  'A modern American comic book illustration with bold black ink outlines, confident varied line weight',
  'A vintage mid-century American comic book print with heavy black ink outlines',
  'A traditional Chinese ink wash painting with flowing expressive brushstrokes',
  'A painterly fantasy illustration with rich visible oil brushwork',
  'A cyberpunk anime illustration in a neon-lit rain-soaked futuristic city',
  'A cyberpunk night scene in a neon-drenched futuristic city',
  'A cute chibi illustration with super-deformed proportions',
  'A dark gothic fantasy illustration with ornate intricate linework, moody dim lighting',
  'A crisp hand-placed pixel art illustration with clear hard pixel edges',
]

/** Structured prompt data needed to deterministically rebuild its English text. */
function hasSceneFields(prompt: ComicPanelPrompt): boolean {
  return Boolean(
    prompt.englishPrompt.trim() || prompt.subject.trim() || prompt.composition.trim()
    || prompt.lighting.trim() || prompt.colorPalette.trim()
    || prompt.details.some((detail) => detail.trim()),
  )
}

/**
 * A prompt is safe to restyle without the LLM when its English text is still
 * exactly what the composer produced (including the old fixed Anima recipe).
 * Hand-edited English would be lost, so callers must keep it untouched.
 */
function isComposedPrompt(prompt: ComicPanelPrompt, title: string): boolean {
  const expected = withSeriesStyle(composeEnglishPrompt(prompt), title)
  if (prompt.englishPrompt.trim() === expected.trim()) return true
  return LEGACY_STYLE_MARKERS.some((marker) => prompt.englishPrompt.includes(marker))
}

export interface RestyleResult {
  prompts: ComicPanelPrompt[]
  /** At least one prompt was hand-edited and could not be restyled. */
  stale: boolean
  /** At least one prompt's text or negative changed. */
  changed: boolean
}

/**
 * Rebuild untouched prompt text/negatives for a newly selected Anima style.
 * Scene fields (subject, composition, lighting, colors, details, Chinese text)
 * stay intact; only the deterministic style block and style negatives change.
 */
export function restylePrompts(
  prompts: ComicPanelPrompt[], title: string, styleId: ArtisticStyle,
): RestyleResult {
  let stale = false
  let changed = false
  const next = prompts.map((prompt) => {
    if (!hasSceneFields(prompt) || !isComposedPrompt(prompt, title)) {
      if (hasSceneFields(prompt)) stale = true
      return prompt
    }
    const styled = { ...prompt, styleId }
    const englishPrompt = withSeriesStyle(composeEnglishPrompt(styled), title)
    const negativePrompt = withSeriesNegative(composeNegativePrompt(styled), title)
    if (englishPrompt === prompt.englishPrompt && negativePrompt === prompt.negativePrompt) {
      return { ...styled }
    }
    changed = true
    return {
      ...styled,
      englishPrompt,
      negativePrompt,
      version: prompt.version + 1,
    }
  })
  return { prompts: next, stale, changed }
}
