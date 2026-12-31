/** Long-form narration job runner: fixed identity → segments → ffmpeg master. */

import { cancelActiveSegment } from './cancel.ts'
import { loadWorkflowGraph } from './comfy.ts'
import { FAST_PACE_CHARS_PER_SEC, spokenChars } from './pace.ts'
import { planNarration } from './plan.ts'
import { synthesizeSegment } from './segment.ts'
import { synthesizePokkaSegment } from './pokka-segment.ts'
import { asrAvailable } from './asr.ts'
import {
  CHAPTER_TAKE_CHUNK, FULL_NARRATION_CHUNK,
  type AudioStudioJob, type CreateJobRequest, type FfmpegTools, type PauseStyle,
  type SegmentMeta, type VoiceIdentity,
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

  constructor(store: StudioStore, ffmpeg: FfmpegTools, segmentTimeoutMs = 150 * 1000) {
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
    cancelActiveSegment(job, this.store, this.ffmpeg)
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
    const isPokka = req.identity?.engine === 'pokka'
    if (isPokka && !req.identity?.pokkaVoiceRef) throw new Error('缺少 Pokka 克隆参考音频，请先选择「我的音色」。')
    if (!isPokka && !req.identity?.referenceFile) throw new Error('缺少固定声音参考音频，无法进行长文合成。')
    const pauseStyle: PauseStyle = req.pauseStyle === 'calm' || req.pauseStyle === 'brisk'
      ? req.pauseStyle : 'natural'
    const id = `as-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const job: AudioStudioJob = {
      id, status: 'queued', stage: '排队中',
      progress: { done: 0, total: 0 },
      identity: req.identity, text,
      llmModel: req.llmModel || 'qwen4:35b-a3b-nvfp4',
      outputFormat: req.outputFormat ?? 'opus',
      chunkTarget: req.chunkTarget === FULL_NARRATION_CHUNK || req.chunkTarget === CHAPTER_TAKE_CHUNK
        ? req.chunkTarget
        : Math.min(400, Math.max(80, req.chunkTarget ?? 180)),
      expressive: req.expressive !== false,
      // Legacy global tempo (anchor takes / old callers); targetPace overrides it.
      speed: Number.isFinite(req.speed) ? Math.min(1.5, Math.max(0.6, req.speed!)) : 0.9,
      targetPace: Number.isFinite(req.targetPace)
        ? Math.min(6, Math.max(2.5, req.targetPace!)) : undefined,
      pauseStyle,
      segments: [], createdAt: Date.now(), updatedAt: Date.now(),
    }
    this.jobs.set(id, job)
    void this.store.saveJob(job)
    void this.run(job)
    return job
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
      const fullTake = job.chunkTarget === FULL_NARRATION_CHUNK
      const chapterTake = job.chunkTarget === CHAPTER_TAKE_CHUNK
      this.update(job, 'planning', fullTake
        ? '正在准备整篇旁白并规划朗读节奏…'
        : chapterTake
          ? '正在按章节切分长段并规划朗读节奏…'
          : '正在按段落拆分并规划朗读节奏…')
      const planned = await planNarration(
        job.text, job.llmModel, job.chunkTarget, job.expressive,
        job.identity.engine, job.pauseStyle ?? 'natural',
      )
      const isPokka = job.identity.engine === 'pokka'
      const template = isPokka ? null : await loadWorkflowGraph(job.identity.workflowPath)
      const identity: VoiceIdentity = job.identity
      job.segments = planned.map((part, index): SegmentMeta => {
        const pos = job.text.indexOf(part.text)
        return {
          index, text: part.text, cue: part.cue, language: identity.language,
          modelVersion: identity.engineLabel, workflowPath: identity.workflowPath,
          referenceFile: identity.referenceFile, referenceText: identity.referenceText,
          seed: identity.seed + index * 7,
          speed: job.targetPace ?? job.speed, sampling: {},
          boundaryAfter: part.boundaryAfter, gapBeforeSec: part.gapBeforeSec,
          contextBefore: pos >= 0 ? job.text.slice(Math.max(0, pos - 80), pos) : '',
          contextAfter: pos >= 0 ? job.text.slice(pos + part.text.length, pos + part.text.length + 80) : '',
        }
      })
      const verifyText = await asrAvailable()
      job.progress = { done: 0, total: job.segments.length }
      const synthStage = (done: number) => fullTake
        ? '正在一次性合成整篇旁白…'
        : chapterTake
          ? `正在按章长段合成 ${done}/${job.segments.length}…`
          : `正在分段合成 ${done}/${job.segments.length}…`
      // Long takes (whole text / chapter) can run far longer than a short segment.
      const timeoutMs = fullTake || chapterTake
        ? Math.max(this.segmentTimeoutMs, 20 * 60 * 1000)
        : this.segmentTimeoutMs
      this.update(job, 'synthesizing', synthStage(0))
      for (const seg of job.segments) {
        if (abort.signal.aborted) throw new Error('已取消')
        if (isPokka) {
          await synthesizePokkaSegment({
            jobId: job.id, seg, identity, timeoutMs,
            signal: abort.signal, store: this.store, ffmpeg: this.ffmpeg,
            quality: { targetPace: job.targetPace, verifyText },
          })
        } else {
          await synthesizeSegment({
            jobId: job.id, seg, template: template!, identity,
            clientId: this.clientId, timeoutMs,
            signal: abort.signal, store: this.store, ffmpeg: this.ffmpeg,
            quality: { targetPace: job.targetPace, verifyText },
          })
        }
        job.progress.done += 1
        void this.store.saveJob(job)
        this.update(job, 'synthesizing', synthStage(job.progress.done))
      }
      this.update(job, 'postprocessing', '正在逐段裁剪、响度对齐、语速校准与拼接母带…')
      const finalName = `${job.id}.${job.outputFormat}`
      const clips = job.segments.map((seg, index) => ({
        file: this.store.audioAbsPath(job.id, seg.audioFile!),
        spokenChars: spokenChars(seg.text),
        gapBeforeSec: index === 0 ? 0 : (seg.gapBeforeSec ?? 0.3),
      }))
      const outputPath = this.store.audioAbsPath(job.id, finalName)
      const mastered = await this.ffmpeg.master(clips, outputPath, {
        targetPace: job.targetPace, speed: job.speed,
      })
      mastered.appliedTempos.forEach((tempo, index) => {
        if (job.segments[index]) job.segments[index].tempo = tempo
      })
      job.audioFile = finalName
      // Report the measured pace of the final master (not a formula over raw segments).
      const durationSec = mastered.durationSec || await this.ffmpeg.probeDuration(outputPath)
      const spokenTotal = job.segments.reduce((sum, s) => sum + spokenChars(s.text), 0)
      const listenPace = durationSec > 0 ? spokenTotal / durationSec : 0
      job.audioDurationSec = Number(durationSec.toFixed(2))
      job.listenPace = Number(listenPace.toFixed(2))
      const fastSegments = job.segments.filter((s) => (s.pace ?? 0) * job.speed > FAST_PACE_CHARS_PER_SEC).length
      const note = listenPace > 0 ? ` · 约 ${listenPace.toFixed(1)} 字/秒（≈${Math.round(listenPace * 60)} 字/分）` : ''
      const hint = !job.targetPace && fastSegments > 0 ? `（${fastSegments} 段偏快，可降低朗读节奏）` : ''
      this.update(job, 'done', `完成${note}${hint}`)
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
