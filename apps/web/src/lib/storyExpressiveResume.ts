import { extractAudios } from './comfyAudio'
import { runComfyJob } from './comfyJob'
import { joinAudioRefs } from './storyAudioJoin'
import { compactAudioRef } from './storyAudioCompact'
import { heuristicCue, splitNarrationSegments } from './storyExpressiveCues'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { StoryProgress } from './storyTypes'
import { clearVoiceJob, updateVoiceJobState, type StoryVoiceJobRecord } from './storyVoiceJob'
import { buildStoryVoiceGraph } from './storyVoiceGraph'
import type { ResumeVoiceJobContext } from './storyVoiceResume'

type WaitJob = (
  job: StoryVoiceJobRecord,
  options: {
    signal: AbortSignal
    onProgress?: (progress: StoryProgress) => void
    onPromptId?: (id: string) => void
  },
) => Promise<{ ref: ComicAudioRef; promptId: string } | null>

/** Continue a persisted segmented TTS job after a refresh or tab switch. */
export async function resumeExpressiveVoice(
  job: StoryVoiceJobRecord, ctx: ResumeVoiceJobContext, waitForJob: WaitJob,
): Promise<void> {
  const { signal } = ctx
  let cues = job.cues ?? []
  let seed = job.seed
  // Left during the LLM/translation prep phase: rebuild cues locally and continue.
  if (!cues.length) {
    cues = splitNarrationSegments(job.text).map((text) => ({ text, cue: heuristicCue(text) }))
    seed = seed ?? Math.floor(Math.random() * 1_000_000_000)
    updateVoiceJobState(job.clientId, { cues, seed, phase: 'tts' })
  }
  const refs: ComicAudioRef[] = [...(job.refs ?? [])]
  let index = job.segmentIndex ?? refs.length
  let voiceLabel = job.voiceLabel
  let workflowName = job.workflowName
  let cueApplied = !!job.cueApplied
  ctx.onPhase?.('tts')
  ctx.onProgress({ done: index, total: cues.length })
  while (index < cues.length && !signal.aborted) {
    const segment = cues[index]
    let ref: ComicAudioRef | undefined
    // The in-flight ComfyUI job may have finished while the user was away.
    if (index === (job.segmentIndex ?? refs.length) && job.promptId) {
      const recovered = await waitForJob(job, {
        signal,
        onProgress: (p) => ctx.onProgress({
          done: index, total: cues.length, step: p.step, stepMax: p.stepMax,
        }),
      }).catch(() => null)
      if (recovered) ref = recovered.ref
    }
    if (!ref && !signal.aborted) {
      if (!job.workflowPath || !job.source) {
        ctx.onError('恢复分段配音失败：缺少工作流或音色信息，请重新生成。')
        clearVoiceJob(job.clientId)
        return
      }
      const built = await buildStoryVoiceGraph({
        workflowPath: job.workflowPath,
        text: segment.text,
        source: job.source,
        cue: segment.cue,
        seed,
      }, signal)
      const audios = await runComfyJob({
        graph: built.graph,
        clientId: job.clientId,
        signal,
        extract: extractAudios,
        timeoutMs: 10 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 生成配音超时（10 分钟）。',
        cancelOnAbort: false,
        onSubmitted: (promptId) => {
          ctx.activePromptIdRef.current = promptId
          updateVoiceJobState(job.clientId, { promptId })
        },
        onProgress: (step, max) => ctx.onProgress({
          done: index, total: cues.length, step, stepMax: max,
        }),
      })
      if (signal.aborted || !audios[0]) return
      ref = audios[0]
      voiceLabel = built.voiceLabel
      workflowName = built.workflowFile
      cueApplied = cueApplied || built.cueApplied
      updateVoiceJobState(job.clientId, {
        promptId: '', segmentIndex: index + 1, refs: [...refs, ref],
        voiceLabel, workflowName, cueApplied,
      })
    }
    if (!ref) return
    refs.push(ref)
    index += 1
    ctx.onProgress({ done: index, total: cues.length })
  }
  if (signal.aborted) return
  const joined = await joinAudioRefs(refs, signal)
  let finalRef = joined
  let audioFormat: string | undefined
  if (job.compact) {
    try {
      const compacted = await compactAudioRef(joined, signal)
      if (compacted) { finalRef = compacted.ref; audioFormat = compacted.codec }
    } catch { /* keep the original ComfyUI audio */ }
  }
  ctx.onClip({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ref: finalRef,
    text: job.text,
    voiceLabel: cueApplied ? `${voiceLabel} · 情感朗读` : voiceLabel,
    workflowName,
    language: job.language,
    originalText: job.originalText || undefined,
    audioFormat,
    createdAt: Date.now(),
    durationMs: Math.max(0, Date.now() - job.startedAt),
  })
  clearVoiceJob(job.clientId)
}
