import type { ComicVideoRef } from './comicVideoTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { ComfyOutputImage } from './comfyTypes'
import type { VoiceLanguage } from './voiceLanguages'

/** 01 card mode: animated video pipeline or illustrated audio storybook. */
export type StoryMode = 'video' | 'book'

/** AI narration strategy: keep the full article or write an original commentary. */
export type StoryAnalyzeMode = 'verbatim' | 'original'

export interface StoryPageImage {
  /** Stable id for this page extraction; stays valid when other images are removed. */
  id: string
  src: string
  alt: string
  /** Position in the original extraction, used to match AI image captions. */
  originalIndex: number
}

export interface StoryPageData {
  url: string
  title: string
  description: string
  text: string
  images: StoryPageImage[]
  siteName: string
}

export interface StoryAnalysis {
  title: string
  summary: string
  narration: string
  keywords: string[]
  imageCaptions: string[]
  analyzeMode?: StoryAnalyzeMode
}

export interface StoryStylePreset {
  id: string
  label: string
  prompt: string
}

export interface StoryStyleImage {
  id: string
  sourceKey: string
  sourceIndex: number
  sourceLabel: string
  styleId: string
  styleLabel: string
  prompt: string
  image: ComfyOutputImage
  createdAt: number
  durationMs: number
}

export interface StoryVideoClip {
  id: string
  ref: ComicVideoRef
  label: string
  prompt: string
  workflowName: string
  width: number
  height: number
  durationSec: number
  createdAt: number
  durationMs: number
}

/** The three long-form engine controls captured on each generated narration. */
export interface StoryNarrationOptions {
  engineLabel?: string
  chunkLabel?: string
  speedLabel?: string
}

export interface StoryAudioClip {
  id: string
  ref: ComicAudioRef
  /** Narration actually spoken (translated when a non-Chinese version). */
  text: string
  voiceLabel: string
  workflowName: string
  language?: VoiceLanguage
  /** Original Chinese narration when `text` was translated. */
  originalText?: string
  /** Compact codec label when the raw WAV was transcoded. */
  audioFormat?: string
  /** Effective listening pace in spoken characters per second. */
  pace?: number
  /** Selected long-form engine / chunk size / tempo for this take. */
  narrationOptions?: StoryNarrationOptions
  /** User's 1–5 score for this take. */
  rating?: number
  createdAt: number
  durationMs: number
}

/** One playable language version of a storybook's narration. */
export interface StoryAudioVersion {
  id: string
  language?: VoiceLanguage
  audio: ComicAudioRef
  text: string
  voiceLabel: string
  audioFormat?: string
  narrationOptions?: StoryNarrationOptions
  rating?: number
}

export interface StoryFinalClip {
  id: string
  ref: ComicVideoRef
  videoLabel: string
  audioLabel: string
  loopVideo: boolean
  createdAt: number
  durationMs: number
}

export interface StoryProgress {
  done: number
  total: number
  step?: number
  stepMax?: number
  /** Live stage text from the long-form job engine. */
  stage?: string
}

export interface StoryStyleResult {
  image: StoryStyleImage
}
