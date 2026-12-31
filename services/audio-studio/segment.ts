/** One segment's synthesis: candidates, quality gate (pace + ASR), retries. */

import { downloadAudio, stopPrompt, submitGraph, waitForAudio } from './comfy.ts'
import { buildSegmentGraph } from './graph.ts'
import { spokenChars } from './pace.ts'
import { evaluateTake } from './quality.ts'
import { transcribeAndCompare } from './asr.ts'
import type { ApiGraph } from './workflow.ts'
import type { SegmentMeta, VoiceIdentity } from './types.ts'

const MAX_ATTEMPTS = 3
const RETRY_TEMPERATURE = 0.65
const MAX_CHARS_PER_SEC = 10

export interface SegmentStore {
  saveAudio(jobId: string, filename: string, bytes: Uint8Array): Promise<void>
  audioAbsPath(jobId: string, filename: string): string
}

export interface SegmentFfmpeg {
  probeDuration(file: string): Promise<number>
  speechDuration(file: string): Promise<number>
}

export interface SegmentQuality {
  /** Listening pace target; gate rejects takes that would need extreme atempo. */
  targetPace?: number
  /** Run local ASR on every accepted candidate and record the CER. */
  verifyText: boolean
}

/** Qwen3 ICL can terminate early with garbled / wrong-language audio. */
export function isDegenerate(text: string, durationSec: number): boolean {
  const chars = spokenChars(text)
  return chars > 20 && durationSec < Math.max(1.5, chars / MAX_CHARS_PER_SEC)
}

interface Candidate {
  bytes: Uint8Array
  durationSec: number
  speechDuration: number
  asrCer: number | null
  asrRatio: number | null
  score: number
  gate: string
  candidates: number
}

export async function synthesizeSegment(args: {
  jobId: string
  seg: SegmentMeta
  template: ApiGraph
  identity: VoiceIdentity
  clientId: string
  timeoutMs: number
  signal: AbortSignal
  store: SegmentStore
  ffmpeg: SegmentFfmpeg
  quality?: SegmentQuality
}): Promise<void> {
  const { jobId, seg, template, identity, clientId, timeoutMs, signal, store, ffmpeg } = args
  const quality = args.quality ?? { verifyText: false }
  const file = `seg-${String(seg.index).padStart(3, '0')}.wav`
  const path = () => store.audioAbsPath(jobId, file)
  let lastError: unknown = null
  let best: Candidate | null = null
  let candidates = 0

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (signal.aborted) throw new Error('已取消')
    let promptId = ''
    try {
      const built = buildSegmentGraph(
        template, identity,
        { ...seg, seed: seg.seed + attempt * 1009 },
        identity.workflowPath,
        attempt > 0 ? RETRY_TEMPERATURE : undefined,
      )
      seg.sampling = built.sampling
      promptId = await submitGraph(built.graph, clientId)
      seg.promptId = promptId
      const ref = await waitForAudio(promptId, signal, timeoutMs)
      const bytes = await downloadAudio(ref)
      await store.saveAudio(jobId, file, bytes)
      const durationSec = await ffmpeg.probeDuration(path())
      if (isDegenerate(seg.text, durationSec)) {
        throw new Error(`第 ${seg.index + 1} 段音频过短（${durationSec.toFixed(1)} 秒），疑似合成失败，已换 seed 重试`)
      }
      candidates = attempt + 1
      const speechDuration = await ffmpeg.speechDuration(path()).catch(() => durationSec)
      let asrCer: number | null = null
      let asrRatio: number | null = null
      if (quality.verifyText) {
        const asr = await transcribeAndCompare(path(), seg.text, identity.language, signal).catch(() => null)
        if (signal.aborted) throw new Error('已取消')
        if (asr) {
          asrCer = Number(asr.cer.toFixed(3))
          asrRatio = Number(asr.ratio.toFixed(3))
        }
      }
      const check = evaluateTake({
        text: seg.text, speechDuration, targetPace: quality.targetPace, asrCer, asrRatio,
      })
      const candidate: Candidate = {
        bytes, durationSec, speechDuration, asrCer, asrRatio, score: check.score,
        gate: check.ok ? 'pass' : check.reasons.join('+'), candidates,
      }
      if (check.ok) { best = candidate; break }
      if (!best || candidate.score < best.score) best = candidate
    } catch (cause) {
      lastError = cause
      if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
      if (signal.aborted) throw cause
    }
  }
  if (!best) throw lastError instanceof Error ? lastError : new Error('分段合成失败')

  // Persist the selected take under the canonical segment filename.
  await store.saveAudio(jobId, file, best.bytes)
  const chars = spokenChars(seg.text)
  seg.audioFile = file
  seg.durationSec = Number(best.durationSec.toFixed(2))
  seg.pace = Number((chars / Math.max(0.1, best.durationSec)).toFixed(2))
  seg.speechPace = Number((chars / Math.max(0.1, best.speechDuration)).toFixed(2))
  seg.asrCer = best.asrCer ?? undefined
  seg.asrRatio = best.asrRatio ?? undefined
  seg.candidates = best.candidates
  seg.gate = best.gate
  seg.retries = Math.max(0, candidates - 1)
}
