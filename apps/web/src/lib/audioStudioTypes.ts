/** Frontend view of the local long-form TTS job and Voice Identity contracts. */

export interface VoiceIdentity {
  id: string
  title: string
  language: string
  engine: string
  engineLabel: string
  workflowPath: string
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
}

export type JobStatus = 'queued' | 'planning' | 'synthesizing' | 'postprocessing' | 'done' | 'error' | 'cancelled'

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

export function jobStageLabel(status: JobStatus): string {
  return {
    queued: '排队中', planning: '文本分析', synthesizing: '分段合成',
    postprocessing: '音频后期', done: '已完成', error: '失败', cancelled: '已取消',
  }[status] ?? status
}
