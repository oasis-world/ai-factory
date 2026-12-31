/** Shared contracts for the local long-form TTS engine used by Story Studio. */

/** chunkTarget sentinel: render the entire narration as one unsplit segment. */
export const FULL_NARRATION_CHUNK = 0

/** chunkTarget sentinel: split at paragraph boundaries into ~1200-char chapter takes. */
export const CHAPTER_TAKE_CHUNK = 1200

/** What kind of text boundary follows a segment; drives the designed pause length. */
export type BoundaryKind = 'sentence' | 'paragraph' | 'chapter'

/** Pause personality: natural (default), calm (longer breaths), brisk (tighter). */
export type PauseStyle = 'natural' | 'calm' | 'brisk'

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
  /** Uploaded reference clip key under data/audio-studio/pokka-voices (engine === 'pokka'). */
  pokkaVoiceRef?: string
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
  boundaryAfter?: BoundaryKind | null
  /** Silence inserted before this segment by the master (seconds). */
  gapBeforeSec?: number
  /** Per-segment atempo applied by the master to reach the listening target pace. */
  tempo?: number
  /** ASR character error rate of the accepted take (0–1), when ASR ran. */
  asrCer?: number
  /** ASR transcript length / source length, when ASR ran. */
  asrRatio?: number
  /** How many synthesis candidates were generated before picking this take. */
  candidates?: number
  /** Quality gate verdict on the accepted take: 'pass' or failing reason codes. */
  gate?: string
  audioFile?: string
  durationSec?: number
  /** Measured spoken characters per second of raw TTS audio. */
  pace?: number
  /** Measured spoken characters per second after trimming leading/trailing silence. */
  speechPace?: number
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
  outputFormat: 'wav' | 'mp3' | 'm4a' | 'opus'
  chunkTarget: number
  expressive: boolean
  /** Legacy global atempo multiplier; ignored when `targetPace` is set. */
  speed: number
  /** Target listening pace (spoken chars/second); master tempo-aligns every segment to it. */
  targetPace?: number
  /** Pause personality used when planning gaps between segments. */
  pauseStyle?: PauseStyle
  segments: SegmentMeta[]
  audioFile?: string
  /** Measured duration of the final master in seconds. */
  audioDurationSec?: number
  /** Measured listening pace of the final master (spoken chars per second). */
  listenPace?: number
  error?: string
  createdAt: number
  updatedAt: number
}

export interface CreateJobRequest {
  identity: VoiceIdentity
  text: string
  llmModel?: string
  outputFormat?: 'wav' | 'mp3' | 'm4a' | 'opus'
  chunkTarget?: number
  expressive?: boolean
  speed?: number
  targetPace?: number
  pauseStyle?: PauseStyle
}

/** One synthesized segment handed to ffmpeg for trimming, tempo alignment and concat. */
export interface MasterClip {
  file: string
  spokenChars: number
  gapBeforeSec: number
}

export interface MasterOptions {
  /** Listening target (spoken chars/second): each clip gets its own atempo to reach it. */
  targetPace?: number
  /** Legacy global atempo multiplier, used when `targetPace` is absent. */
  speed?: number
}

export interface MasterResult {
  durationSec: number
  appliedTempos: number[]
}

export interface FfmpegTools {
  /** Trim, loudness-align, tempo-align and concatenate segments into the final master. */
  master(clips: MasterClip[], output: string, options: MasterOptions): Promise<MasterResult>
  probeDuration(file: string): Promise<number>
  /** Speech duration after trimming leading/trailing silence (for pace quality gates). */
  speechDuration(file: string): Promise<number>
}
