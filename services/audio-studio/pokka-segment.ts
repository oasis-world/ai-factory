/** One Pokka 1.1 (local Metal) segment: synth → quality gate → canonical take. */

import { pokkaSynthesize, pokkaLang, pokkaVoiceFilePath, resetPokkaWorker } from './pokka.ts'
import { transcribeAndCompare } from './asr.ts'
import { spokenChars } from './pace.ts'
import { evaluateTake } from './quality.ts'
import { isDegenerate, type SegmentFfmpeg, type SegmentQuality, type SegmentStore } from './segment.ts'
import type { SegmentMeta, VoiceIdentity } from './types.ts'

const MAX_ATTEMPTS = 2
const TEMPS = [0.25, 0.45]

export async function synthesizePokkaSegment(args: {
  jobId: string
  seg: SegmentMeta
  identity: VoiceIdentity
  signal: AbortSignal
  timeoutMs: number
  store: SegmentStore
  ffmpeg: SegmentFfmpeg
  quality?: SegmentQuality
}): Promise<void> {
  const { jobId, seg, identity, signal, timeoutMs, store, ffmpeg } = args
  const quality = args.quality ?? { verifyText: false }
  const file = `seg-${String(seg.index).padStart(3, '0')}.wav`
  const path = () => store.audioAbsPath(jobId, file)
  if (!identity.pokkaVoiceRef) throw new Error('缺少 Pokka 克隆参考音频，请先选择「我的音色」。')
  const voiceFile = pokkaVoiceFilePath(identity.pokkaVoiceRef)
  const { lang } = pokkaLang(identity.language)
  let lastError: unknown = null
  let best: {
    durationSec: number; speechDuration: number; asrCer: number | null; asrRatio: number | null
    score: number; gate: string; candidates: number
  } | null = null
  let candidates = 0

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (signal.aborted) throw new Error('已取消')
    try {
      candidates = attempt + 1
      seg.sampling = {
        engine: 'pokka', mode: 'clone', language: lang, voiceRef: identity.pokkaVoiceRef,
        temp: TEMPS[attempt] ?? TEMPS[TEMPS.length - 1],
      }
      await pokkaSynthesize({
        text: seg.text.trim(), voiceFile, language: identity.language, out: path(),
        temp: TEMPS[attempt] ?? TEMPS[TEMPS.length - 1], maxPauseSec: 0.6,
        timeoutMs, signal,
      })
      const durationSec = await ffmpeg.probeDuration(path())
      if (isDegenerate(seg.text, durationSec)) {
        throw new Error(`第 ${seg.index + 1} 段音频过短（${durationSec.toFixed(1)} 秒），疑似合成失败`)
      }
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
      const candidate = {
        durationSec, speechDuration, asrCer, asrRatio, score: check.score,
        gate: check.ok ? 'pass' : check.reasons.join('+'), candidates,
      }
      if (check.ok) { best = candidate; break }
      if (!best || candidate.score < best.score) best = candidate
    } catch (cause) {
      lastError = cause
      if (signal.aborted) {
        resetPokkaWorker()
        throw cause
      }
    }
  }
  if (!best) throw lastError instanceof Error ? lastError : new Error('Pokka 分段合成失败')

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
