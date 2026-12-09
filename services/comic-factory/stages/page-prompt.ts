import { composeScene, findPreset } from '@prompt-engine'
import type { ArtisticStyle, ImagePrompt } from '@prompt-types'

interface LayoutSpec {
  count: number
  /** Natural-language layout description inserted into the page prompt. */
  description: string
  /** Panel position in reading order, matching S2's panel order. */
  positions: string[]
}

/** How each S2 layout is described to the image model. */
const LAYOUTS: Record<string, LayoutSpec> = {
  single: {
    count: 1,
    description: 'one single large panel filling the whole page',
    positions: ['full page'],
  },
  stack2: {
    count: 2,
    description: 'exactly 2 separate wide panels stacked vertically, one above the other',
    positions: ['top panel', 'bottom panel'],
  },
  stack3: {
    count: 3,
    description: 'exactly 3 separate wide panels stacked vertically, from top to bottom',
    positions: ['top panel', 'middle panel', 'bottom panel'],
  },
  grid4: {
    count: 4,
    description: 'exactly 4 separate panels in a 2x2 arrangement: two panels on the top row and two on the bottom row',
    positions: ['top-left panel', 'top-right panel', 'bottom-left panel', 'bottom-right panel'],
  },
}

const NO_TEXT = 'No speech bubbles, no text, no letters, no watermark, no caption boxes.'

/**
 * TEMP: one-page comics must fill the whole square render. Never ask for a
 * framed/inset panel - earlier versions said "thick black panel border" and
 * the model drew a large black frame around a smaller image.
 */
const FULL_BLEED = 'Full-bleed square illustration: the artwork fills the entire canvas edge to edge, with no margins, no black border, no empty frame, no letterboxing. Extend the characters, scenery and background to all four edges of the image.'

/** S2 panel shape → a hint that keeps the drawn panels close to the layout. */
const SHAPE_HINTS: Record<string, string> = {
  wide: 'a wide horizontal panel',
  tall: 'a tall vertical panel',
  square: 'a squarish panel',
}

/**
 * Assemble one whole-page comic prompt from the approved per-panel prompts.
 * The style trigger appears once for the page; each panel keeps only its
 * scene description, in S2 panel order, so the layout and the art agree.
 */
export function composePagePrompt(
  prompts: ImagePrompt[], layout: string, style?: ArtisticStyle, shapes: string[] = [],
): string {
  // TEMP: fallback to one panel while manual pagination is hidden.
  const spec = LAYOUTS[layout] ?? LAYOUTS.single
  const preset = findPreset(style)
  const prefix = (preset?.promptPrefix || preset?.triggerWord || '').trim()
  const suffix = (preset?.promptSuffix || '').trim()
  const panels = prompts.slice(0, spec.count).map((prompt, index) => {
    // Shapes only guide the full-width rows of stacked layouts; in a 2x2 grid
    // every cell is roughly square, whatever S2 said about the panel.
    const shaped = layout === 'stack2' || layout === 'stack3'
    const shape = shaped ? SHAPE_HINTS[shapes[index]] ?? '' : ''
    const where = shape ? `${spec.positions[index]}, ${shape}` : spec.positions[index]
    return `Panel ${index + 1} (${where}): ${composeScene(prompt)}, filling its panel to the edges.`
  })

  if (spec.count === 1) {
    return [
      prefix,
      FULL_BLEED,
      'One continuous scene covering the whole page; do not draw a panel border or leave any blank area around the artwork.',
      ...panels,
      suffix,
      NO_TEXT,
    ].filter(Boolean).join('\n')
  }

  const header = [
    `A multi-panel comic book page divided into ${spec.description}.`,
    `The page must contain exactly ${spec.count} distinct panels filling the page edge to edge, separated only by thin clean white gutters, with no black outer border.`,
    'Each panel is its own scene with its own background and framing; the panels do not have to be '
      + 'perfectly equal squares - vary their proportions like a hand-drawn comic layout, but never '
      + 'merge them into one single illustration.',
  ].join(' ')

  return [
    prefix,
    header,
    ...panels,
    suffix,
    'Every panel shows a different moment of the story.',
    NO_TEXT,
    `Remember: one comic page with ${spec.count} separate panels, not a single illustration.`,
  ].filter(Boolean).join('\n')
}
