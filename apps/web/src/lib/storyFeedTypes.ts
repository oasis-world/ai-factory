import type { ComfyOutputImage } from './comfyTypes'
import type { StoryAudioVersion } from './storyTypes'

export interface StoryFeedBook {
  id: string
  title: string
  url: string
  siteName: string
  versions: StoryAudioVersion[]
  activeVersionId: string
  cover: ComfyOutputImage | null
  createdAt: number
}
