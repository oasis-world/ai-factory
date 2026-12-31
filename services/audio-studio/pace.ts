/** Narration pace helpers (Chinese characters per second of raw TTS audio). */

const PUNCT_AND_SPACE = /[\s，。！？、；：,.!?;:…"'“”‘’（）()《》【】—-]/g

/** Count spoken characters, ignoring punctuation and whitespace. */
export function spokenChars(text: string): number {
  return text.replace(PUNCT_AND_SPACE, '').length
}

/** Characters per second for one synthesized segment. */
export function segmentPace(text: string, durationSec: number): number {
  if (!(durationSec > 0)) return 0
  return spokenChars(text) / durationSec
}

/** Duration-weighted average of measured segment paces. */
export function averagePace(segments: Array<{ text: string; durationSec?: number; pace?: number }>): number {
  const weighed = segments.filter((s) => (s.durationSec ?? 0) > 0)
  if (!weighed.length) return 0
  const chars = weighed.reduce((sum, s) => sum + spokenChars(s.text), 0)
  const seconds = weighed.reduce((sum, s) => sum + (s.durationSec ?? 0), 0)
  return seconds > 0 ? chars / seconds : 0
}

/** Above this raw pace a take is noticeably rushed for essay / article narration. */
export const FAST_PACE_CHARS_PER_SEC = 5.0
