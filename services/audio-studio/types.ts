/** Shared contracts for the local long-form TTS engine used by Story Studio. */

export interface VoiceIdentity {
  id: string
  title: string
  language: string
  engine: string
  engineLabel: string
  workflowPath: string
  /** ComfyUI input filename of one fixed reference clip reused by every segment. */
  referenceFile: string
  referenceText: string
  seed: number
}

export interface SegmentMeta {
  index: number
  text: string
  cue: string
  language: string
  modelVersion: string
  workflowPath: string
  referenceFile: string
  referenceText: string
  seed: number
  speed: number
  sampling: Record<string, unknown>
  contextBefore: string
  contextAfter: string
  audioFile?: string
  durationSec?: number
  retries?: number
  promptId?: string
}

export type JobStatus =
  | 'queued' | 'planning' | 'synthesizing' | 'postprocessing'
  | 'done' | 'error' | 'cancelled'

export interface AudioStudioJob {
  id: string
  status: JobStatus
  stage: string
  progress: { done: number; total: number }
  identity: VoiceIdentity
  text: string
  llmModel: string
  outputFormat: 'wav' | 'mp3' | 'm4a'
  chunkTarget: number
  expressive: boolean
  speed: number
  segments: SegmentMeta[]
  audioFile?: string
  error?: string
  createdAt: number
  updatedAt: number
}

export interface CreateJobRequest {
  identity: VoiceIdentity
  text: string
  llmModel?: string
  outputFormat?: 'wav' | 'mp3' | 'm4a'
  chunkTarget?: number
  expressive?: boolean
  speed?: number
}

export interface FfmpegTools {
  /** Concatenate segment WAVs with fades / pause trim / loudness master. */
  master(inputs: string[], output: string, speed: number): Promise<void>
  probeDuration(file: string): Promise<number>
}
