import { composeEnglishPrompt, composeScene } from '@prompt-engine'
import type { ImagePrompt } from '@prompt-types'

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

/** S2 panel shape → a hint that keeps the drawn panels close to the layout. */
const SHAPE_HINTS: Record<string, string> = {
  wide: 'a wide horizontal panel',
  tall: 'a tall vertical panel',
  square: 'a squarish panel',
}

/**
 * Assemble one whole-page comic prompt from the approved per-panel prompts.
 * No style preset is applied: each panel keeps only its own prompt text, in
 * S2 panel order, so generation follows the approved prompts exactly.
 */
type PagePromptInput = ImagePrompt & { englishPrompt?: string }

/**
 * Scene text for one panel. Hand-edited English (it no longer matches the
 * structured fields it was composed from) is used verbatim, so what the user
 * typed in card 04 is exactly what reaches the image workflow; untouched
 * prompts keep the structured scene.
 */
function sceneOf(prompt: PagePromptInput): string {
  const english = prompt.englishPrompt?.trim()
  if (english && english !== composeEnglishPrompt(prompt)) return english
  return composeScene(prompt)
}

export function composePagePrompt(
  prompts: PagePromptInput[], layout: string, shapes: string[] = [],
): string {
  // TEMP: fallback to one panel while manual pagination is hidden.
  const spec = LAYOUTS[layout] ?? LAYOUTS.single
  if (spec.count === 1) {
    // Send the approved prompt exactly as written, including its Anima prefix
    // and selected style block. Composing a scene-only fallback here would
    // silently drop the style that card 04/05 selected.
    const [first] = prompts
    if (!first) return ''
    const english = first.englishPrompt?.trim()
    return english || composeEnglishPrompt(first)
  }
  const panels = prompts.slice(0, spec.count).map((prompt, index) => {
    // Shapes only guide the full-width rows of stacked layouts; in a 2x2 grid
    // every cell is roughly square, whatever S2 said about the panel.
    const shaped = layout === 'stack2' || layout === 'stack3'
    const shape = shaped ? SHAPE_HINTS[shapes[index]] ?? '' : ''
    const where = shape ? `${spec.positions[index]}, ${shape}` : spec.positions[index]
    return `Panel ${index + 1} (${where}): ${sceneOf(prompt)}, filling its panel to the edges.`
  })

  const header = [
    `A multi-panel comic book page divided into ${spec.description}.`,
    `The page must contain exactly ${spec.count} distinct panels filling the page edge to edge, separated only by thin clean white gutters, with no black outer border.`,
    'Each panel is its own scene with its own background and framing; the panels do not have to be '
      + 'perfectly equal squares - vary their proportions like a hand-drawn comic layout, but never '
      + 'merge them into one single illustration.',
  ].join(' ')

  return [
    header,
    ...panels,
    'Every panel shows a different moment of the story.',
    NO_TEXT,
    `Remember: one comic page with ${spec.count} separate panels, not a single illustration.`,
  ].filter(Boolean).join('\n')
}
