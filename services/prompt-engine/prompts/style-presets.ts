import type { ArtisticStyle, StylePreset } from '@prompt-types'
import { COMIC_PRESETS } from './style-presets-comic'
import { COMIC_FACTORY_PRESETS } from './style-presets-comic-factory'
import { VISUAL_PRESETS } from './style-presets-visual'

/** Preset order defines the dropdown order: comics first, then visual arts. */
export const STYLE_PRESETS: StylePreset[] = [
  ...COMIC_PRESETS, ...VISUAL_PRESETS, ...COMIC_FACTORY_PRESETS,
]

/** The only five styles offered in Comic Factory's S3 dropdown. */
export const COMIC_FACTORY_STYLES: StylePreset[] = COMIC_FACTORY_PRESETS

/** Resolve a preset from the selected id, or from an edited free-text style field. */
export function findPreset(id?: ArtisticStyle, styleText = ''): StylePreset | undefined {
  if (id) {
    const exact = STYLE_PRESETS.find((preset) => preset.id === id)
    if (exact) return exact
  }
  const text = styleText.toLowerCase()
  if (!text) return undefined
  return STYLE_PRESETS.find((preset) => {
    const tag = preset.english.split(',')[0].toLowerCase()
    return tag.length > 3 && text.includes(tag)
  })
}
