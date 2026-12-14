/**
 * Series art-style lock for CAT IN THE SHELL, distilled from the approved
 * master images (Anima_00128 mechanical cat, 00180 face close-up, 00172
 * leaping cat, 00194 patrol dog, 00198 crouching cat, 00201 prosthetic man,
 * 00216 operating table, plus the tower and billboard setting shots and
 * 00224, the three-story billboard with the skeletal robot and the crouching
 * figure below it).
 *
 * The lock is element-agnostic on purpose: it fixes only rendering,
 * materials, palette and lighting, so it can ride on every panel of the
 * series — people, animals, buildings, machines or props — while the scene
 * prompt itself supplies the subject and anatomy. Matching is by project
 * title; unregistered titles keep the generic Anima recipe untouched.
 * The positive core is polished into S3-generated prompts at generation
 * time; the negative core rides along in S3-generated negatives. Render
 * sends the approved prompt verbatim (see comicPagePrompt.ts) — the
 * strip/replace migration below must never rewrite a finished prompt at
 * render time: on the 00224 hand-pasted prompt it deleted the closing
 * biomechanical paragraph as a "legacy core" and spliced the generic core
 * mid-prompt, and the result no longer matched the ComfyUI-direct render.
 * The core is inserted right after the prompt's first sentence, not appended at
 * the end: a trailing style block loses to contradictory scene text (off-
 * palette lighting, concealing clothing) written earlier in the prompt.
 */
export interface SeriesStyle {
  positiveCore: string
  negativeCore: string
}

const CAT_IN_THE_SHELL_STYLE: SeriesStyle = {
  positiveCore: 'monochrome black white and grey, saturated orange only in glowing eyes, small energy cores and tiny indicator lights, glowing pale-gold circuit seams and knuckle circuitry on mechanical hands, matte weathered bone-white and scratched titanium hard-surface construction, segmented armor plates, ribbed structural framing, panel seams, bolts, screws, vents and circular joint pivots, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane and branching neural cables on mechanical and prosthetic bodies, exposed ribcage, spinal column and segmented dorsal plates where anatomy is visible, mechanical and prosthetic anatomy fully exposed and clearly visible, never hidden under coats or long clothing, faces and eyes clearly visible, bundled cables, pipes, antennae, gantries and skybridges on buildings and machines, cold white-silver billboard and screen glow as the primary light source with bright monochrome screen interiors against dark surroundings, low-angle monumental scale with towering structures looming over small figures, cracked wet asphalt and puddles reflecting the cold key light, bare grey building facades, shuttered storefronts and blank walls, rough matte battle-worn surfaces with heavy scratches, dirt and grime along edges and joints, bold black ink outlines, intricate ink brushwork, high-contrast chiaroscuro lighting, strong rim light, dark foggy desaturated backgrounds, futuristic dystopian mood',
  negativeCore: 'rainbow multicolor palette, teal color wash, teal tint, cyan tint, blue tint, grey-blue tones, blue sky, vivid cyan glow, bright blue glow, cyan glowing eyes, blue glowing eyes, teal glowing eyes, blue rim light, warm shop window glow, amber window glow, orange ambient glow, sunset lighting, golden hour lighting, pink skin, saturated flesh tones, pastel colors, colorful neon signs, colorful signage, colorful billboards, saturated signboards, colorful storefront signs, multicolor screen imagery, gibberish text, fake lettering, text, letters, trench coat, long coat covering the body, hidden prosthetic limbs, concealed mechanical joints, face obscured by shadow, hidden eyes, carbon fiber limbs, smooth black prosthetics, cute, chibi, mascot proportions, plush toy, costume animal ears, catgirl, fluffy organic fur, glossy plastic, toy-like finish, shiny chrome plating, glossy silver armor, polished smooth metal, brand-new armor, smooth rounded organic armor, smooth organic shell, thin fragile armor plates, soft flexible armor, clean pristine surfaces, flat featureless grey wash, blurry, low detail',
}

/** Previous universal cores (teal-shadow / lit-window wording), kept verbatim so stored prompts can be migrated. */
const LEGACY_SERIES_POSITIVE_CORE = 'monochrome black white and grey with muted dark teal-grey shadows, saturated orange only in glowing eyes, energy cores, indicator lights, screen graphics and lit windows, matte weathered bone-white and scratched titanium hard-surface construction, segmented armor plates, ribbed structural framing, panel seams, bolts, screws, vents and circular joint pivots, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane and branching neural cables on mechanical and prosthetic bodies, exposed ribcage, spinal column and segmented dorsal plates where anatomy is visible, bundled cables, pipes, antennae, screens, gantries and skybridges on buildings and machines, worn grimy scratched surfaces, bold black ink outlines, intricate ink brushwork, high-contrast chiaroscuro lighting, strong rim light, dark foggy desaturated backgrounds, futuristic dystopian mood'
const LEGACY_SERIES_NEGATIVE_CORE = 'rainbow multicolor palette, vivid cyan glow, bright blue glow, cyan glowing eyes, blue glowing eyes, teal glowing eyes, blue rim light, pink skin, saturated flesh tones, pastel colors, colorful neon signs, cute, chibi, mascot proportions, plush toy, costume animal ears, catgirl, fluffy organic fur, glossy plastic, toy-like finish, shiny chrome plating, smooth rounded organic armor, thin fragile armor plates, soft flexible armor, clean pristine surfaces, blurry, low detail'

/** Previous universal negative (before the signage/text bans), kept verbatim so stored prompts can be migrated. */
const LEGACY_SERIES_NEGATIVE_CORE_2 = 'rainbow multicolor palette, teal color wash, teal tint, cyan tint, blue tint, grey-blue tones, blue sky, vivid cyan glow, bright blue glow, cyan glowing eyes, blue glowing eyes, teal glowing eyes, blue rim light, warm shop window glow, amber window glow, orange ambient glow, sunset lighting, golden hour lighting, pink skin, saturated flesh tones, pastel colors, colorful neon signs, trench coat, long coat covering the body, hidden prosthetic limbs, concealed mechanical joints, face obscured by shadow, hidden eyes, carbon fiber limbs, smooth black prosthetics, cute, chibi, mascot proportions, plush toy, costume animal ears, catgirl, fluffy organic fur, glossy plastic, toy-like finish, shiny chrome plating, smooth rounded organic armor, thin fragile armor plates, soft flexible armor, clean pristine surfaces, blurry, low detail'

/** Previous universal cores (before signboard / battle-worn wording), kept verbatim so stored prompts can be migrated. */
const LEGACY_SERIES_POSITIVE_CORE_2 = 'monochrome black white and grey, saturated orange only in glowing eyes, small energy cores and tiny indicator lights, matte weathered bone-white and scratched titanium hard-surface construction, segmented armor plates, ribbed structural framing, panel seams, bolts, screws, vents and circular joint pivots, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane and branching neural cables on mechanical and prosthetic bodies, exposed ribcage, spinal column and segmented dorsal plates where anatomy is visible, mechanical and prosthetic anatomy fully exposed and clearly visible, never hidden under coats or long clothing, faces and eyes clearly visible, bundled cables, pipes, antennae, gantries and skybridges on buildings and machines, worn grimy scratched surfaces, bold black ink outlines, intricate ink brushwork, high-contrast chiaroscuro lighting, strong rim light, dark foggy desaturated backgrounds, futuristic dystopian mood'
const LEGACY_SERIES_NEGATIVE_CORE_3 = 'rainbow multicolor palette, teal color wash, teal tint, cyan tint, blue tint, grey-blue tones, blue sky, vivid cyan glow, bright blue glow, cyan glowing eyes, blue glowing eyes, teal glowing eyes, blue rim light, warm shop window glow, amber window glow, orange ambient glow, sunset lighting, golden hour lighting, pink skin, saturated flesh tones, pastel colors, colorful neon signs, colorful signage, colorful billboards, saturated signboards, gibberish text, fake lettering, text, letters, trench coat, long coat covering the body, hidden prosthetic limbs, concealed mechanical joints, face obscured by shadow, hidden eyes, carbon fiber limbs, smooth black prosthetics, cute, chibi, mascot proportions, plush toy, costume animal ears, catgirl, fluffy organic fur, glossy plastic, toy-like finish, shiny chrome plating, smooth rounded organic armor, thin fragile armor plates, soft flexible armor, clean pristine surfaces, blurry, low detail'

/** Previous universal positive (signboard wording primed signage), kept verbatim so stored prompts can be migrated. */
const LEGACY_SERIES_POSITIVE_CORE_3 = 'monochrome black white and grey, saturated orange only in glowing eyes, small energy cores and tiny indicator lights, matte weathered bone-white and scratched titanium hard-surface construction, segmented armor plates, ribbed structural framing, panel seams, bolts, screws, vents and circular joint pivots, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane and branching neural cables on mechanical and prosthetic bodies, exposed ribcage, spinal column and segmented dorsal plates where anatomy is visible, mechanical and prosthetic anatomy fully exposed and clearly visible, never hidden under coats or long clothing, faces and eyes clearly visible, bundled cables, pipes, antennae, gantries and skybridges on buildings and machines, plain blank monochrome signboards and screens without lettering or logos, rough matte battle-worn surfaces with heavy scratches, dirt and grime along edges and joints, bold black ink outlines, intricate ink brushwork, high-contrast chiaroscuro lighting, strong rim light, dark foggy desaturated backgrounds, futuristic dystopian mood'

/** Previous universal cores (before the 00224 billboard/screen wording). */
const LEGACY_SERIES_POSITIVE_CORE_4 = 'monochrome black white and grey, saturated orange only in glowing eyes, small energy cores and tiny indicator lights, matte weathered bone-white and scratched titanium hard-surface construction, segmented armor plates, ribbed structural framing, panel seams, bolts, screws, vents and circular joint pivots, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane and branching neural cables on mechanical and prosthetic bodies, exposed ribcage, spinal column and segmented dorsal plates where anatomy is visible, mechanical and prosthetic anatomy fully exposed and clearly visible, never hidden under coats or long clothing, faces and eyes clearly visible, bundled cables, pipes, antennae, gantries and skybridges on buildings and machines, bare grey building facades, shuttered storefronts and blank walls, rough matte battle-worn surfaces with heavy scratches, dirt and grime along edges and joints, bold black ink outlines, intricate ink brushwork, high-contrast chiaroscuro lighting, strong rim light, dark foggy desaturated backgrounds, futuristic dystopian mood'
const LEGACY_SERIES_NEGATIVE_CORE_4 = 'rainbow multicolor palette, teal color wash, teal tint, cyan tint, blue tint, grey-blue tones, blue sky, vivid cyan glow, bright blue glow, cyan glowing eyes, blue glowing eyes, teal glowing eyes, blue rim light, warm shop window glow, amber window glow, orange ambient glow, sunset lighting, golden hour lighting, pink skin, saturated flesh tones, pastel colors, colorful neon signs, colorful signage, colorful billboards, saturated signboards, colorful storefront signs, gibberish text, fake lettering, text, letters, trench coat, long coat covering the body, hidden prosthetic limbs, concealed mechanical joints, face obscured by shadow, hidden eyes, carbon fiber limbs, smooth black prosthetics, cute, chibi, mascot proportions, plush toy, costume animal ears, catgirl, fluffy organic fur, glossy plastic, toy-like finish, shiny chrome plating, glossy silver armor, polished smooth metal, brand-new armor, smooth rounded organic armor, thin fragile armor plates, soft flexible armor, clean pristine surfaces, blurry, low detail'

/** Previous cat-only cores, kept verbatim so stored prompts can be migrated. */
const LEGACY_CAT_POSITIVE_CORE = 'mechanical cat, biomechanical feline creature, elongated bone-like titanium exoskeleton, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane, branching neural cables, exposed rib cage, fragmented weathered armor plates and short bone spines along the spine, small orange energy core glowing between the ribs, two narrow glowing orange slit eyes, stiff metallic sensor whiskers, matte weathered bone and scratched titanium, monochrome black and white with saturated orange only in the eyes and energy core, dramatic chiaroscuro lighting, dark minimal background, intricate ink brushwork'
const LEGACY_CAT_NEGATIVE_CORE = 'catgirl, human body, costume ears, cute, chibi, kitten, plush toy, mascot, fluffy fur, organic fur, fluffy tail, furry head, fur on the head, organic furry face, fluffy neck fur, fully armored neck, neck completely covered in thick armor plates, pink nose, flesh tones, long legs, deer-like legs, long toes, finger-like toes, talon feet, cyan glowing eye, blue glowing eye, teal glowing eye, large dorsal fin, shark fin, sail-like fin plate, soft rounded armor, smooth organic shell, thin fragile armor plates, flexible soft armor, glossy plastic, toy-like, chrome plating, cyan tint, blue rim light'

const SERIES_STYLES: { match: string[]; style: SeriesStyle }[] = [
  { match: ['cat in the shell', '壳中猫'], style: CAT_IN_THE_SHELL_STYLE },
]

export function seriesStyleForTitle(title: string): SeriesStyle | undefined {
  const lower = title.toLowerCase()
  return SERIES_STYLES.find((entry) => entry.match.some((match) => lower.includes(match)))?.style
}

function hasPositiveCore(text: string): boolean {
  return /saturated orange only in glowing/i.test(text)
}

function hasNegativeCore(text: string): boolean {
  return /rainbow multicolor/i.test(text)
}

/** Remove any legacy core (exact match) left in a stored prompt. */
function stripLegacyCores(text: string): string {
  return text
    .split(LEGACY_SERIES_POSITIVE_CORE).join('')
    .split(LEGACY_SERIES_NEGATIVE_CORE).join('')
    .split(LEGACY_SERIES_NEGATIVE_CORE_2).join('')
    .split(LEGACY_SERIES_POSITIVE_CORE_2).join('')
    .split(LEGACY_SERIES_NEGATIVE_CORE_3).join('')
    .split(LEGACY_SERIES_POSITIVE_CORE_3).join('')
    .split(LEGACY_SERIES_POSITIVE_CORE_4).join('')
    .split(LEGACY_SERIES_NEGATIVE_CORE_4).join('')
    .split(LEGACY_CAT_POSITIVE_CORE).join('')
    .split(LEGACY_CAT_NEGATIVE_CORE).join('')
    .replace(/[ \t]+([.,])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\.\s*\./g, '.')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/**
 * Insert the core right after the first sentence (the tag line in composed
 * prompts, the header in multi-panel page prompts) so scene text written
 * later cannot outvote it; single-sentence prompts take it at the end.
 */
function insertPositiveCore(base: string, core: string): string {
  const end = base.indexOf('. ')
  if (end < 0) {
    const separator = /[.!?]$/.test(base) ? ' ' : '. '
    return `${base}${separator}${core}.`
  }
  const head = base.slice(0, end + 1)
  const rest = base.slice(end + 2).trim()
  return rest ? `${head} ${core}. ${rest}` : `${head} ${core}.`
}

/** Insert the series positive core unless the prompt already carries it. */
export function withSeriesStyle(promptText: string, title: string): string {
  const style = seriesStyleForTitle(title)
  if (!style) return promptText
  const base = stripLegacyCores(promptText)
  if (!base || hasPositiveCore(base)) return base || promptText
  return insertPositiveCore(base, style.positiveCore)
}

/** Append the series negative core unless the negative already carries it. */
export function withSeriesNegative(negativeText: string, title: string): string {
  const style = seriesStyleForTitle(title)
  if (!style) return negativeText
  const base = stripLegacyCores(negativeText)
  if (!base) return style.negativeCore
  if (hasNegativeCore(base)) return base
  return `${base.replace(/[,.\s]+$/, '')}, ${style.negativeCore}`
}
