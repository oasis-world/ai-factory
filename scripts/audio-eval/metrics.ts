/** Per-job and per-group narration quality metrics for the eval report. */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { spokenChars } from '../../services/audio-studio/pace.ts'
import type { AudioStudioJob } from '../../services/audio-studio/types.ts'
import { detectSilences, loudness, probeDuration, speechBounds } from './probe.ts'
import type { SilenceInterval } from './probe.ts'

export interface PaceStats { median: number; cv: number | null; ratio: number | null; p10: number; p90: number }
export interface PauseStats { count: number; perMin: number; median: number; p90: number; max: number; long: number }
export type EvalGroup = 'A' | 'B' | 'context'

export interface RowMeta {
  key: string
  label: string
  group: EvalGroup
  source: 'new' | 'history'
  ref: string
  engine: string
  chunkTarget: number
  speed: number
  note?: string
}

export interface EvalRow extends RowMeta {
  status: string
  chars: number
  spoken: number
  takes: number
  segChars: { min: number; median: number; max: number }
  shortSegments: number
  audioSec: number
  listeningPace: number
  elapsedSec: number
  rtf: number
  rawPace: PaceStats
  speechPace: PaceStats
  outliers: number
  loudnessSpread: number
  finalLufs: number | null
  finalPeak: number | null
  pauses: PauseStats
  textIntact: boolean
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

function paceStats(values: number[]): PaceStats {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
  if (!clean.length) return { median: 0, cv: null, ratio: null, p10: 0, p90: 0 }
  const avg = mean(clean)
  const variance = mean(clean.map((v) => (v - avg) ** 2))
  return {
    median: quantile(clean, 0.5),
    cv: clean.length > 1 && avg > 0 ? Math.sqrt(variance) / avg : null,
    ratio: clean.length > 1 && clean[0] > 0 ? clean[clean.length - 1] / clean[0] : null,
    p10: quantile(clean, 0.1),
    p90: quantile(clean, 0.9),
  }
}

/** Share of segments whose pace differs from the median by more than 15%. */
function outliers(paces: number[]): number {
  if (paces.length < 2) return 0
  const sorted = [...paces].sort((a, b) => a - b)
  const mid = quantile(sorted, 0.5)
  if (!(mid > 0)) return 0
  return paces.filter((p) => Math.abs(p - mid) / mid > 0.15).length / paces.length
}

function pauseStats(intervals: SilenceInterval[], audioSec: number): PauseStats {
  const durs = intervals.map((i) => i.duration).sort((a, b) => a - b)
  return {
    count: durs.length,
    perMin: audioSec > 0 ? durs.length / (audioSec / 60) : 0,
    median: quantile(durs, 0.5),
    p90: quantile(durs, 0.9),
    max: durs.at(-1) ?? 0,
    long: durs.filter((d) => d >= 0.6).length,
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      out[index] = await fn(items[index], index)
    }
  })
  await Promise.all(workers)
  return out
}

function stripSpace(text: string): string {
  return text.replace(/\s+/g, '')
}

/** Analyze one completed AudioStudioJob directory. */
export async function analyzeJob(jobDir: string, meta: RowMeta): Promise<EvalRow> {
  const job = JSON.parse(await readFile(join(jobDir, 'job.json'), 'utf8')) as AudioStudioJob
  const segs = job.segments.filter((s) => s.audioFile)
  const details = await mapLimit(segs, 4, async (seg) => {
    const file = join(jobDir, seg.audioFile!)
    const [bounds, loud] = await Promise.all([speechBounds(file), loudness(file)])
    const spoken = spokenChars(seg.text)
    return {
      chars: seg.text.length,
      spoken,
      rawPace: spoken / Math.max(0.1, seg.durationSec ?? bounds.duration),
      speechPace: spoken / bounds.speech,
      lufs: loud.lufs,
    }
  })
  const audioFile = job.audioFile ? join(jobDir, job.audioFile) : ''
  const audioSec = audioFile ? await probeDuration(audioFile) : 0
  const [finalLoud, silences] = audioFile
    ? await Promise.all([loudness(audioFile), detectSilences(audioFile, -35, 0.2)])
    : [{ lufs: null, peak: null }, { duration: 0, intervals: [] }]
  const rawPaces = details.map((d) => d.rawPace)
  const speechPaces = details.map((d) => d.speechPace)
  const lufsList = details.map((d) => d.lufs).filter((v): v is number => v !== null)
  const charList = details.map((d) => d.chars).sort((a, b) => a - b)
  const spokenTotal = details.reduce((sum, d) => sum + d.spoken, 0)
  const elapsedSec = Math.max(0, (job.updatedAt - job.createdAt) / 1000)
  return {
    ...meta,
    status: job.status,
    chars: job.text.length,
    spoken: spokenTotal,
    takes: segs.length,
    segChars: {
      min: charList[0] ?? 0,
      median: quantile(charList, 0.5),
      max: charList.at(-1) ?? 0,
    },
    shortSegments: charList.filter((c) => c < 30).length,
    audioSec,
    listeningPace: audioSec > 0 ? spokenTotal / audioSec : 0,
    elapsedSec,
    rtf: audioSec > 0 ? elapsedSec / audioSec : 0,
    rawPace: paceStats(rawPaces),
    speechPace: paceStats(speechPaces),
    outliers: outliers(speechPaces),
    loudnessSpread: lufsList.length > 1 ? Math.max(...lufsList) - Math.min(...lufsList) : 0,
    finalLufs: finalLoud.lufs,
    finalPeak: finalLoud.peak,
    pauses: pauseStats(silences.intervals, audioSec),
    textIntact: stripSpace(segs.map((s) => s.text).join('')) === stripSpace(job.text),
  }
}

/** Combine chapter-take jobs (each a single full take) into one group row. */
export function combineTakes(parts: EvalRow[], meta: RowMeta, note: string): EvalRow {
  const spoken = parts.reduce((sum, p) => sum + p.spoken, 0)
  const audioSec = parts.reduce((sum, p) => sum + p.audioSec, 0)
  const elapsedSec = parts.reduce((sum, p) => sum + p.elapsedSec, 0)
  const speechPaces = parts.map((p) => p.speechPace.median)
  const rawPaces = parts.map((p) => p.rawPace.median)
  const takeChars = parts.map((p) => p.segChars.median).sort((a, b) => a - b)
  const masterLufs = parts.map((p) => p.finalLufs).filter((v): v is number => v !== null)
  const pauseMedians = parts.map((p) => p.pauses.median).filter((v) => v > 0)
  const totalPauses = parts.reduce((sum, p) => sum + p.pauses.count, 0)
  return {
    ...meta,
    note,
    status: parts.every((p) => p.status === 'done') ? 'done' : 'error',
    chars: parts.reduce((sum, p) => sum + p.chars, 0),
    spoken,
    takes: parts.length,
    segChars: {
      min: takeChars[0] ?? 0,
      median: quantile(takeChars, 0.5),
      max: takeChars.at(-1) ?? 0,
    },
    shortSegments: takeChars.filter((c) => c < 30).length,
    audioSec,
    listeningPace: audioSec > 0 ? spoken / audioSec : 0,
    elapsedSec,
    rtf: audioSec > 0 ? elapsedSec / audioSec : 0,
    rawPace: paceStats(rawPaces),
    speechPace: paceStats(speechPaces),
    outliers: outliers(speechPaces),
    loudnessSpread: masterLufs.length > 1 ? Math.max(...masterLufs) - Math.min(...masterLufs) : 0,
    finalLufs: null,
    finalPeak: parts.reduce<number | null>((max, p) => (p.finalPeak === null ? max : Math.max(max ?? -Infinity, p.finalPeak)), null),
    pauses: {
      count: totalPauses,
      perMin: audioSec > 0 ? totalPauses / (audioSec / 60) : 0,
      median: pauseMedians.length ? mean(pauseMedians) : 0,
      p90: Math.max(0, ...parts.map((p) => p.pauses.p90)),
      max: Math.max(0, ...parts.map((p) => p.pauses.max)),
      long: parts.reduce((sum, p) => sum + p.pauses.long, 0),
    },
    textIntact: parts.every((p) => p.textIntact),
  }
}
