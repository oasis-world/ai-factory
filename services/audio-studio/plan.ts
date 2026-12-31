/** Narration planning: boundary-aware segmentation + article-level director cues. */

import { directNarration } from './director.ts'
import { gapsForParts, splitNarrationParts } from './segment-text.ts'
import type { BoundaryKind, PauseStyle } from './types.ts'

export {
  MIN_SEGMENT_CHARS, PAUSE_TABLE, gapsForParts, splitChapterTakes, splitNarrationParts,
  splitNarrationSegments, splitSentences,
} from './segment-text.ts'
export { CALM_CUE, heuristicCue } from './director.ts'

export interface NarrationSegment {
  text: string
  cue: string
  /** Boundary kind after this segment; drives the pause inserted before the next one. */
  boundaryAfter: BoundaryKind | null
  /** Pause inserted by the master before this segment (0 for the first one). */
  gapBeforeSec: number
}

/**
 * Split text into segments with designed pauses, then let the director write
 * ONE article-level style plus (at most a few) section-level tone shifts.
 */
export async function planNarration(
  text: string, model: string, chunkTarget: number, expressive: boolean,
  engine = '', pauseStyle: PauseStyle = 'natural',
): Promise<NarrationSegment[]> {
  const parts = splitNarrationParts(text, chunkTarget)
  const cues = await directNarration({ article: text, parts, model, expressive, engine, chunkTarget })
  const gaps = gapsForParts(parts, pauseStyle)
  return parts.map((part, i) => ({
    text: part.text,
    cue: cues[i] ?? '',
    boundaryAfter: part.boundaryAfter,
    gapBeforeSec: gaps[i],
  }))
}
