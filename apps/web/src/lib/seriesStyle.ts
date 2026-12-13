/**
 * Series art-style locks distilled from each comic's approved master image.
 * Matching is by project title, so a series opts in by name (CAT IN THE
 * SHELL); unregistered titles keep the generic Anima recipe untouched.
 * The positive core is polished into S3-generated prompts and re-checked at
 * render time; the negative core rides along in every negative prompt.
 */
export interface SeriesStyle {
  positiveCore: string
  negativeCore: string
}

const MECHANICAL_CAT_STYLE: SeriesStyle = {
  positiveCore: 'mechanical cat, biomechanical feline creature, elongated bone-like titanium exoskeleton, exposed metallic tendons, dark artificial muscle fibers under layered translucent membrane, branching neural cables, exposed rib cage, fragmented weathered armor plates and short bone spines along the spine, small orange energy core glowing between the ribs, two narrow glowing orange slit eyes, stiff metallic sensor whiskers, matte weathered bone and scratched titanium, monochrome black and white with saturated orange only in the eyes and energy core, dramatic chiaroscuro lighting, dark minimal background, intricate ink brushwork',
  negativeCore: 'catgirl, human body, costume ears, cute, chibi, kitten, plush toy, mascot, fluffy fur, organic fur, fluffy tail, furry head, fur on the head, organic furry face, fluffy neck fur, fully armored neck, neck completely covered in thick armor plates, pink nose, flesh tones, long legs, deer-like legs, long toes, finger-like toes, talon feet, cyan glowing eye, blue glowing eye, teal glowing eye, large dorsal fin, shark fin, sail-like fin plate, soft rounded armor, smooth organic shell, thin fragile armor plates, flexible soft armor, glossy plastic, toy-like, chrome plating, cyan tint, blue rim light',
}

const SERIES_STYLES: { match: string[]; style: SeriesStyle }[] = [
  { match: ['cat in the shell', '壳中猫'], style: MECHANICAL_CAT_STYLE },
]

export function seriesStyleForTitle(title: string): SeriesStyle | undefined {
  const lower = title.toLowerCase()
  return SERIES_STYLES.find((entry) => entry.match.some((match) => lower.includes(match)))?.style
}

function hasPositiveCore(text: string): boolean {
  return /biomechanical feline creature/i.test(text)
}

/** Append the series positive core unless the prompt already carries it. */
export function withSeriesStyle(promptText: string, title: string): string {
  const style = seriesStyleForTitle(title)
  const base = promptText.trim()
  if (!style || !base || hasPositiveCore(base)) return promptText
  const separator = /[.!?]$/.test(base) ? ' ' : '. '
  return `${base}${separator}${style.positiveCore}.`
}

/** Append the series negative core unless the negative already carries it. */
export function withSeriesNegative(negativeText: string, title: string): string {
  const style = seriesStyleForTitle(title)
  const base = negativeText.trim()
  if (!style) return negativeText
  if (!base) return style.negativeCore
  if (/catgirl/i.test(base)) return negativeText
  return `${base.replace(/[,.\s]+$/, '')}, ${style.negativeCore}`
}
