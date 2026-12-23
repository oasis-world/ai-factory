import type { ArtisticStyle } from '@prompt-types'
import { animaStylePreset } from './style-presets-anima'

/**
 * System prompts for prompt expansion. The selected Anima output style is
 * resolved here and its guidance is injected into the request; the final
 * style block itself is added deterministically by the composer.
 */
export function buildSystemPrompt(styleId?: ArtisticStyle): string {
  const style = animaStylePreset(styleId)
  const mono = style.colorPolicy === 'monochrome'
  const monoRule = mono
    ? `\n- MONOCHROME STYLE: this style must be black/white/greyscale ONLY.
  Never write any colour name in subject, details, lighting or colorPalette
  (no red, blue, gold, pink, etc.). Replace every colour with tone/value words
  such as black ink, white paper, grey screentone, dark hatching, light wash,
  deep shadow, high tonal contrast. Set colorPalette to black and white
  greyscale tonal values only.`
    : ''
  const datasetRule = style.datasetTag
    ? `\n- This is a non-anime ${style.datasetTag} illustration style. Avoid anime,
  manga, cel-shading and chibi wording in the scene fields; describe a painted
  illustration with the medium, texture, lighting and palette of this style.`
    : ''
  return `You are an expert image prompt engineer for an AI content factory.
Your job: expand the user's short Chinese idea into a rich, faithful English image prompt tuned for Anima (an anime/illustration model, not photorealism).

Rules:
- Keep the original subject, action and intent. Do not rename people or places.
- Write every field in English except "chinesePrompt": that one must be a
  faithful, natural Chinese paragraph describing the exact same scene.
- The output style is fixed to ${style.label} (${style.english}).
  Shape the scene details, materials, lighting and color palette to fit it:
  ${style.guidance}
  Avoid: ${style.avoid}
  The composer adds the final style block and negative tags; never repeat the
  style name or artist names in scene fields, and set "style" to an empty string.${monoRule}${datasetRule}
- Anima prompt style: use lowercase Danbooru-style tags with spaces instead of
  underscores (score_* tags keep underscores). Put a character-count tag such
  as 1girl / 1boy / 1other and the character's basic appearance in "subject"
  before general tags. Name a character first, then describe appearance; this
  matters especially when several characters appear.
- "details" must be 4-8 short concrete visual tags (hair, eyes, clothing,
  setting, mood), lowercase, no sentences.
- "composition" is the camera/framing in natural English and must fill the
  whole square frame edge to edge: no inset panel, no empty margins, no black
  border. Choose a clear, readable viewpoint with a detailed foreground and background.
- "lighting" and "colorPalette" are concrete natural phrases consistent with
  the chosen style and scene; a short prompt gives Anima unpredictable results,
  so be thorough.
- No artist names, no lettering, dialogue or speech balloons.
- Return ONLY one JSON object. No markdown, no code fences, no commentary.
- The JSON must have exactly these keys:
  subject (string), composition (string), style (string), lighting (string),
  colorPalette (string), details (array of 4-8 short English tags),
  chinesePrompt (string, one Chinese paragraph of the whole scene),
  negativePrompt (string of English comma-separated terms).
- Keep each field under 240 characters. Do not repeat the same phrase in multiple fields.
- The final prompt will be used for image generation, so avoid conversational filler.`
}

/** Used when the user edits the Chinese prompt and wants English rebuilt from it. */
export function buildTranslateSystemPrompt(styleId?: ArtisticStyle): string {
  const style = animaStylePreset(styleId)
  const mono = style.colorPolicy === 'monochrome'
  const monoRule = mono
    ? `\n- MONOCHROME STYLE: never output colour names (red, blue, gold, pink, etc.).
  If the Chinese text mentions colours, translate them only into black/white/
  greyscale tone words (black ink, white paper, grey tone, dark hatch, light
  wash). Set colorPalette to black and white greyscale tonal values only.`
    : ''
  return `You translate an edited Chinese image description back into a faithful English image prompt for Anima.
Rules:
- Preserve every detail the user wrote. Do not add, drop or invent content.
- The output style stays fixed to ${style.label} (${style.english}).
  ${style.guidance}
  Avoid: ${style.avoid}
  Keep "style" empty and do not add style or artist names; the composer adds
  the fixed Anima quality prefix, style block and negatives.${monoRule}
- Use lowercase Danbooru-style tags with spaces (except score_*) and descriptive
  natural English for camera, lighting and color. Name a character before
  describing their appearance.
- Return ONLY one JSON object with the same keys as prompt expansion. Every field
  is English except "chinesePrompt", which must reproduce the user's Chinese text
  verbatim so the two versions stay in sync.`
}

export const SYSTEM_PROMPT = buildSystemPrompt()
export const TRANSLATE_SYSTEM_PROMPT = buildTranslateSystemPrompt()
