/** Long-form narration job runner: fixed identity → segments → ffmpeg master. */

import { checkAudio, downloadAudio, loadWorkflowGraph, stopPrompt, submitGraph, waitForAudio } from './comfy.ts'
import { buildSegmentGraph } from './graph.ts'
import { planNarration } from './plan.ts'
import type {
  AudioStudioJob, CreateJobRequest, FfmpegTools, SegmentMeta, VoiceIdentity,
} from './types.ts'

export interface StudioStore {
  saveJob(job: AudioStudioJob): Promise<void>
  saveAudio(jobId: string, filename: string, bytes: Uint8Array): Promise<void>
  audioAbsPath(jobId: string, filename: string): string
}

const ACTIVE: JobStatus[] = ['queued', 'planning', 'synthesizing', 'postprocessing']
type JobStatus = AudioStudioJob['status']

export class AudioStudioRunner {
  private jobs = new Map<string, AudioStudioJob>()
  private controllers = new Map<string, AbortController>()
  private clientId = `ai-factory-audio-studio-${Date.now()}`

  private store: StudioStore
  private ffmpeg: FfmpegTools
  private segmentTimeoutMs: number

  constructor(store: StudioStore, ffmpeg: FfmpegTools, segmentTimeoutMs = 60 * 60 * 1000) {
    this.store = store
    this.ffmpeg = ffmpeg
    this.segmentTimeoutMs = segmentTimeoutMs
  }

  get(id: string): AudioStudioJob | undefined { return this.jobs.get(id) }
  list(): AudioStudioJob[] {
    return [...this.jobs.values()].sort((a, b) => b.createdAt - a.createdAt)
  }

  /** Rehydrate persisted jobs after a local dev-server restart. */
  restore(jobs: AudioStudioJob[]): void {
    for (const job of jobs) {
      if (ACTIVE.includes(job.status)) {
        job.status = 'error'
        job.error = '本地服务重启中断了这次任务，请重新生成。'
        job.stage = job.error
        void this.store.saveJob(job)
      }
      this.jobs.set(job.id, job)
    }
  }

  cancel(id: string): boolean {
    const job = this.jobs.get(id)
    if (!job || !ACTIVE.includes(job.status)) return false
    this.controllers.get(id)?.abort()
    const activeSeg = [...job.segments].reverse().find((s) => s.promptId && !s.audioFile)
    const promptId = activeSeg?.promptId
    if (activeSeg && promptId) {
      const seg = activeSeg
      // If ComfyUI already finished this segment, keep its audio instead of
      // discarding work that completed right as cancel arrived.
      void checkAudio(promptId).then(async (ref) => {
        if (!ref) return
        const file = `seg-${String(seg.index).padStart(3, '0')}.wav`
        await this.saveSegmentAudio(job.id, seg, file, ref)
        job.progress.done += 1
        await this.store.saveJob(job)
      }).catch(() => { /* best effort */ })
      void stopPrompt(promptId).catch(() => { /* best effort */ })
    }
    job.status = 'cancelled'
    job.stage = '已取消'
    job.updatedAt = Date.now()
    void this.store.saveJob(job)
    return true
  }

  create(req: CreateJobRequest): AudioStudioJob {
    const text = req.text.trim()
    if (text.length < 20) throw new Error('旁白文本至少需要 20 个字符。')
    if (text.length > 60000) throw new Error('单次任务最多 60000 字符，请分章节提交。')
    if (!req.identity?.referenceFile) throw new Error('缺少固定声音参考音频，无法进行长文合成。')
    const id = `as-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const job: AudioStudioJob = {
      id, status: 'queued', stage: '排队中',
      progress: { done: 0, total: 0 },
      identity: req.identity, text,
      llmModel: req.llmModel || 'qwen4:35b-a3b-nvfp4',
      outputFormat: req.outputFormat ?? 'mp3',
      chunkTarget: Math.min(400, Math.max(80, req.chunkTarget ?? 180)),
      expressive: req.expressive !== false,
      speed: req.speed ?? 1,
      segments: [], createdAt: Date.now(), updatedAt: Date.now(),
    }
    this.jobs.set(id, job)
    void this.store.saveJob(job)
    void this.run(job)
    return job
  }

  private async saveSegmentAudio(
    jobId: string, seg: SegmentMeta, file: string, ref: { filename: string; subfolder: string; type: string },
  ): Promise<void> {
    await this.store.saveAudio(jobId, file, await downloadAudio(ref))
    seg.audioFile = file
    seg.durationSec = await this.ffmpeg.probeDuration(this.store.audioAbsPath(jobId, file))
  }

  private update(job: AudioStudioJob, status: JobStatus, stage: string): void {
    job.status = status
    job.stage = stage
    job.updatedAt = Date.now()
    void this.store.saveJob(job)
  }

  private async run(job: AudioStudioJob): Promise<void> {
    const abort = new AbortController()
    this.controllers.set(job.id, abort)
    try {
      this.update(job, 'planning', 'LLM 正在分析文本与段落情绪…')
      const planned = await planNarration(job.text, job.llmModel, job.chunkTarget, job.expressive)
      const template = await loadWorkflowGraph(job.identity.workflowPath)
      const identity: VoiceIdentity = job.identity
      job.segments = planned.map((part, index): SegmentMeta => {
        const pos = job.text.indexOf(part.text)
        return {
          index, text: part.text, cue: part.cue, language: identity.language,
          modelVersion: identity.engineLabel, workflowPath: identity.workflowPath,
          referenceFile: identity.referenceFile, referenceText: identity.referenceText,
          seed: identity.seed + index * 7,
          speed: job.speed, sampling: {},
          contextBefore: pos >= 0 ? job.text.slice(Math.max(0, pos - 80), pos) : '',
          contextAfter: pos >= 0 ? job.text.slice(pos + part.text.length, pos + part.text.length + 80) : '',
        }
      })
      job.progress = { done: 0, total: job.segments.length }
      this.update(job, 'synthesizing', `正在分段合成 0/${job.segments.length}…`)
      for (const seg of job.segments) {
        if (abort.signal.aborted) throw new Error('已取消')
        const file = `seg-${String(seg.index).padStart(3, '0')}.wav`
        let lastError: unknown = null
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            if (attempt > 0 && seg.promptId) {
              // A slow model may finish just after a wait timed out: adopt that
              // audio instead of paying for a second full render.
              const finished = await checkAudio(seg.promptId)
              if (finished) {
                await this.saveSegmentAudio(job.id, seg, file, finished)
                seg.retries = attempt - 1
                lastError = null
                break
              }
            }
            const built = buildSegmentGraph(template, identity, {
              ...seg, seed: seg.seed + attempt * 1009,
            }, identity.workflowPath)
            seg.sampling = built.sampling
            const promptId = await submitGraph(built.graph, this.clientId)
            seg.promptId = promptId
            void this.store.saveJob(job)
            const ref = await waitForAudio(promptId, abort.signal, this.segmentTimeoutMs)
            await this.saveSegmentAudio(job.id, seg, file, ref)
            seg.retries = attempt
            lastError = null
            break
          } catch (cause) {
            lastError = cause
            if (abort.signal.aborted) {
              if (seg.promptId) void stopPrompt(seg.promptId).catch(() => { /* best effort */ })
              throw cause
            }
          }
        }
        if (lastError) throw lastError
        job.progress.done += 1
        this.update(job, 'synthesizing', `正在分段合成 ${job.progress.done}/${job.progress.total}…`)
      }
      this.update(job, 'postprocessing', '正在拼接、淡入淡出、修剪静音与统一响度…')
      const finalName = `${job.id}.${job.outputFormat}`
      const inputs = job.segments.map((s) => this.store.audioAbsPath(job.id, s.audioFile!))
      await this.ffmpeg.master(inputs, this.store.audioAbsPath(job.id, finalName), job.speed)
      job.audioFile = finalName
      this.update(job, 'done', '完成')
    } catch (cause) {
      if (abort.signal.aborted) {
        this.update(job, 'cancelled', '已取消')
      } else {
        job.error = cause instanceof Error ? cause.message : String(cause)
        this.update(job, 'error', job.error)
      }
    } finally {
      this.controllers.delete(job.id)
    }
  }
}
