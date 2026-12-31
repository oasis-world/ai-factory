/** Take-level quality helpers: transcript normalisation, CER and gate scoring. */

import { spokenChars } from './pace.ts'

/** Strip punctuation, symbols and whitespace before comparing transcripts. */
const NOISE = /[\s\p{P}\p{S}]/gu

/**
 * Reject only clear failures (skipped/repeated text, wrong language); small
 * whisper models produce homophone errors of ~0.15–0.25 CER on clean speech.
 */
export const ASR_FAIL_CER = 0.35
/** Transcript length ratio outside this band means text was skipped or repeated. */
export const ASR_MIN_RATIO = 0.78
export const ASR_MAX_RATIO = 1.3
/** A take must be tempo-alignable into the target pace within these bounds. */
export const MIN_TEMPO = 0.66
export const MAX_TEMPO = 1.25

export function normalizeForAsr(text: string): string {
  return text.toLowerCase().replace(NOISE, '')
}

/** Character error rate between source text and ASR transcript (0..1+). */
export function charErrorRate(expected: string, actual: string): number {
  const a = normalizeForAsr(expected)
  const b = normalizeForAsr(actual)
  if (!a.length) return b.length ? 1 : 0
  if (!b.length) return 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const row = new Array<number>(b.length + 1)
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = row
  }
  return prev[b.length] / a.length
}

export interface TakeEvaluation {
  ok: boolean
  reasons: string[]
  /** atempo that would align this take to the target pace (null without a target). */
  tempoNeeded: number | null
  /** Lower is better; prefers takes close to the target pace and clean transcripts. */
  score: number
}

export function evaluateTake(args: {
  text: string
  speechDuration: number
  targetPace?: number
  asrCer: number | null
  asrRatio?: number | null
}): TakeEvaluation {
  const { text, speechDuration, targetPace, asrCer } = args
  const reasons: string[] = []
  const chars = spokenChars(text)
  const speechPace = chars / Math.max(0.1, speechDuration)
  const tempoNeeded = targetPace && targetPace > 0 && speechPace > 0 ? targetPace / speechPace : null
  if (tempoNeeded !== null && (tempoNeeded < MIN_TEMPO || tempoNeeded > MAX_TEMPO)) {
    reasons.push(tempoNeeded < MIN_TEMPO ? 'pace_fast' : 'pace_slow')
  }
  const ratio = args.asrRatio ?? null
  const asrBad = (asrCer !== null && asrCer > ASR_FAIL_CER)
    || (ratio !== null && (ratio < ASR_MIN_RATIO || ratio > ASR_MAX_RATIO))
  if (asrBad) reasons.push('asr')
  let score = 0
  if (tempoNeeded !== null) score += Math.abs(Math.log(tempoNeeded))
  if (asrCer !== null) score += asrCer * 2
  if (ratio !== null) score += Math.abs(Math.log(Math.max(0.1, ratio)))
  return { ok: reasons.length === 0, reasons, tempoNeeded, score }
}
