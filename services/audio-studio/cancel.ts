/** Cancellation helper: abort ComfyUI work but keep a segment that just finished. */

import { checkAudio, downloadAudio, stopPrompt } from './comfy.ts'
import type { AudioStudioJob, FfmpegTools } from './types.ts'

export interface CancelStore {
  saveAudio(jobId: string, filename: string, bytes: Uint8Array): Promise<void>
  audioAbsPath(jobId: string, filename: string): string
  saveJob(job: AudioStudioJob): Promise<void>
}

/** Interrupt the in-flight prompt; adopt its audio if ComfyUI already finished it. */
export function cancelActiveSegment(
  job: AudioStudioJob, store: CancelStore, ffmpeg: FfmpegTools,
): void {
  const activeSeg = [...job.segments].reverse().find((s) => s.promptId && !s.audioFile)
  const promptId = activeSeg?.promptId
  if (!activeSeg || !promptId) return
  const seg = activeSeg
  // If ComfyUI already finished this segment, keep its audio instead of
  // discarding work that completed right as cancel arrived.
  void checkAudio(promptId).then(async (ref) => {
    if (!ref) return
    const file = `seg-${String(seg.index).padStart(3, '0')}.wav`
    await store.saveAudio(job.id, file, await downloadAudio(ref))
    seg.audioFile = file
    seg.durationSec = await ffmpeg.probeDuration(store.audioAbsPath(job.id, file))
    job.progress.done += 1
    await store.saveJob(job)
  }).catch(() => { /* best effort */ })
  void stopPrompt(promptId).catch(() => { /* best effort */ })
}
