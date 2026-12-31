/** Sentence/paragraph-aware planning: min-length segments, boundary kinds, pause table. */

import {
  CHAPTER_TAKE_CHUNK, FULL_NARRATION_CHUNK,
  type BoundaryKind, type PauseStyle,
} from './types.ts'

export interface PlannedPart { text: string; boundaryAfter: BoundaryKind | null }

/** Segments shorter than this are merged into a neighbour instead of standing alone. */
export const MIN_SEGMENT_CHARS = 60

/** Seconds of silence inserted before the next part, by boundary kind and pause style. */
export const PAUSE_TABLE: Record<PauseStyle, Record<BoundaryKind, number>> = {
  natural: { sentence: 0.2, paragraph: 0.5, chapter: 1.0 },
  calm: { sentence: 0.28, paragraph: 0.7, chapter: 1.25 },
  brisk: { sentence: 0.14, paragraph: 0.36, chapter: 0.75 },
}

const ENDERS = new Set('。！？!?；;…'.split(''))
const CLOSERS = new Set('”’」』）)》】"'.split(''))

/** Split one paragraph into sentences, keeping closing quotes with the sentence. */
export function splitSentences(para: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < para.length; i += 1) {
    if (!ENDERS.has(para[i])) continue
    let j = i + 1
    while (j < para.length && (ENDERS.has(para[j]) || CLOSERS.has(para[j]))) j += 1
    const piece = para.slice(start, j).trim()
    if (piece) out.push(piece)
    start = j
    i = j - 1
  }
  const tail = para.slice(start).trim()
  if (tail) out.push(tail)
  return out
}

/** Accumulate short paragraphs (titles, one-liners) into a neighbouring block. */
function mergeShortParagraphs(paras: string[], min = MIN_SEGMENT_CHARS): string[] {
  const blocks: string[] = []
  let carry = ''
  for (const para of paras) {
    const current = carry ? `${carry}\n${para}` : para
    if (current.length < min) carry = current
    else { blocks.push(current); carry = '' }
  }
  if (carry) {
    if (blocks.length) blocks[blocks.length - 1] += `\n${carry}`
    else blocks.push(carry)
  }
  return blocks
}

/** Rare fallback for very long sentences: split at commas, keeping punctuation. */
function splitAtCommas(sentence: string, target: number): string[] {
  const pieces = sentence.match(/[^，,、]+[，,、]*/g)?.map((p) => p.trim()).filter(Boolean) ?? [sentence]
  const out: string[] = []
  let current = ''
  for (const piece of pieces) {
    if (current && current.length + piece.length > target) { out.push(current); current = piece }
    else current += piece
  }
  if (current) out.push(current)
  return out
}

/** Split a block into ~target chunks without ever creating an isolated short chunk. */
function chunkBlock(block: string, target: number): string[] {
  const hardMax = Math.max(target * 2.2, 280)
  const units: string[] = []
  for (const sentence of splitSentences(block)) {
    if (sentence.length > hardMax) units.push(...splitAtCommas(sentence, target))
    else units.push(sentence)
  }
  const chunks: string[] = []
  let current = ''
  for (const unit of units) {
    if (current && current.length + unit.length > target) {
      // Never close a chunk that is still shorter than the minimum: absorb the unit.
      if (current.length < MIN_SEGMENT_CHARS) { current += unit; continue }
      chunks.push(current)
      current = unit
    } else {
      current += unit
    }
  }
  if (current) chunks.push(current)
  while (chunks.length > 1 && chunks[chunks.length - 1].length < MIN_SEGMENT_CHARS) {
    const last = chunks.pop()!
    chunks[chunks.length - 1] += last
  }
  return chunks
}

/**
 * Split into chapter-level long takes at paragraph boundaries, balancing chars
 * (DP minimises squared deviation from the average chapter size). Each take is
 * synthesized in one pass, so intra-chapter prosody stays continuous.
 */
export function splitChapterTakes(text: string, target = CHAPTER_TAKE_CHUNK): string[] {
  const paras = text.replace(/\r/g, '').split(/\n+/).map((p) => p.trim()).filter(Boolean)
  if (!paras.length) return []
  const total = paras.reduce((sum, p) => sum + p.length, 0)
  const parts = Math.max(1, Math.min(paras.length, Math.round(total / target)))
  if (parts === 1) return [paras.join('\n\n')]
  const n = paras.length
  const prefix = [0]
  for (const para of paras) prefix.push(prefix[prefix.length - 1] + para.length)
  const avg = prefix[n] / parts
  const dp: number[][] = Array.from({ length: parts + 1 }, () => new Array<number>(n + 1).fill(Infinity))
  const cut: number[][] = Array.from({ length: parts + 1 }, () => new Array<number>(n + 1).fill(-1))
  dp[0][0] = 0
  for (let c = 1; c <= parts; c += 1) {
    for (let j = c; j <= n - (parts - c); j += 1) {
      for (let i = c - 1; i < j; i += 1) {
        if (!Number.isFinite(dp[c - 1][i])) continue
        const cost = ((prefix[j] - prefix[i]) - avg) ** 2
        if (dp[c - 1][i] + cost < dp[c][j]) { dp[c][j] = dp[c - 1][i] + cost; cut[c][j] = i }
      }
    }
  }
  const bounds = [n]
  let end = n
  for (let c = parts; c >= 1; c -= 1) { end = cut[c][end]; bounds.unshift(end) }
  return Array.from({ length: parts }, (_, c) => paras.slice(bounds[c], bounds[c + 1]).join('\n\n'))
}

/** Plan narration parts with boundary kinds for pause design. */
export function splitNarrationParts(text: string, chunkTarget: number): PlannedPart[] {
  const clean = text.replace(/\r/g, '').trim()
  if (!clean) return []
  if (chunkTarget <= FULL_NARRATION_CHUNK) return [{ text: clean, boundaryAfter: null }]
  if (chunkTarget === CHAPTER_TAKE_CHUNK) {
    const chapters = splitChapterTakes(clean, chunkTarget)
    return chapters.map((t, i) => ({
      text: t,
      boundaryAfter: i < chapters.length - 1 ? 'chapter' : null,
    }))
  }
  const target = Math.max(MIN_SEGMENT_CHARS, chunkTarget)
  const paras = clean.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const blocks = mergeShortParagraphs(paras)
  const tagged: Array<{ text: string; block: number }> = []
  blocks.forEach((block, blockIndex) => {
    for (const chunk of chunkBlock(block, target)) tagged.push({ text: chunk, block: blockIndex })
  })
  return tagged.map((item, i) => {
    const next = tagged[i + 1]
    return {
      text: item.text,
      boundaryAfter: !next ? null : next.block === item.block ? 'sentence' : 'paragraph',
    }
  })
}

/** Plain text wrapper kept for callers that only need segment strings. */
export function splitNarrationSegments(text: string, target = 180): string[] {
  return splitNarrationParts(text, target).map((part) => part.text)
}

/** Gap (seconds) before each part, derived from the previous part's boundary kind. */
export function gapsForParts(parts: Array<{ boundaryAfter: BoundaryKind | null }>, style: PauseStyle): number[] {
  return parts.map((_, i) => {
    if (i === 0) return 0
    const kind = parts[i - 1].boundaryAfter ?? 'paragraph'
    return PAUSE_TABLE[style][kind]
  })
}
