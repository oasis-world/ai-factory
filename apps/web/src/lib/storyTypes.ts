import type { ComicVideoRef } from './comicVideoTypes'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { ComfyOutputImage } from './comfyTypes'

/** 01 card mode: animated video pipeline or illustrated audio storybook. */
export type StoryMode = 'video' | 'book'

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

export interface StoryAudioClip {
  id: string
  ref: ComicAudioRef
  text: string
  voiceLabel: string
  workflowName: string
  createdAt: number
  durationMs: number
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
}

export interface StoryStyleResult {
  image: StoryStyleImage
}
