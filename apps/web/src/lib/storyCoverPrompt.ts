import type { ComfyOutputImage } from './comfyTypes'
import type { OutputResolution } from './outputResolution'

/** Portrait 9:16 covers: lighter on phones, sharper on desktop monitors. */
export const STORY_COVER_MOBILE_RESOLUTION: OutputResolution = {
  aspectRatio: '9:16 (Portrait Widescreen)',
  width: 720,
  height: 1280,
}
export const STORY_COVER_DESKTOP_RESOLUTION: OutputResolution = {
  aspectRatio: '16:9 (Widescreen)',
  width: 1920,
  height: 1080,
}
/** Default kept for callers that generate a single cover. */
export const STORY_COVER_RESOLUTION = STORY_COVER_MOBILE_RESOLUTION

export interface StoryCoverStyle {
  id: string
  label: string
  mood: string
  suffix: string
}

/** Short, compatible art-direction suffixes — never stack conflicting styles. */
export const STORY_COVER_STYLES: StoryCoverStyle[] = [
  {
    id: 'picture-book',
    label: '暖色绘本',
    mood: '温柔 · 治愈',
    suffix: 'warm gouache storybook illustration, soft textured paper, gentle golden light, muted earthy palette',
  },
  {
    id: 'watercolor',
    label: '轻盈水彩',
    mood: '诗意 · 通透',
    suffix: 'delicate watercolor painting, subtle paper grain, airy washes of color, quiet poetic mood',
  },
  {
    id: 'cinematic',
    label: '电影光影',
    mood: '氛围 · 叙事',
    suffix: 'cinematic photography, soft directional light, shallow depth of field, refined film grain',
  },
  {
    id: 'paper-craft',
    label: '纸艺浮雕',
    mood: '手工 · 留白',
    suffix: 'layered paper-cut art, soft studio lighting, delicate cast shadows, handcrafted minimal composition',
  },
]

export interface StoryCoverImage {
  id: string
  /** 720×1280 mobile variant, also the fallback for older covers. */
  image: ComfyOutputImage
  /** 1080×1920 desktop variant. */
  desktopImage?: ComfyOutputImage | null
  styleId: string
  styleLabel: string
  prompt: string
  idea: string
  createdAt: number
  durationMs: number
}

export function coverStyleOf(styleId: string): StoryCoverStyle {
  return STORY_COVER_STYLES.find((item) => item.id === styleId) ?? STORY_COVER_STYLES[0]
}

/** Combine a random real-world scene, one art style, and strict guardrails. */
export function buildStoryCoverPrompt(
  scene: string, styleId: string, override?: string,
): string {
  const trimmed = override?.trim()
  if (trimmed) return trimmed
  const style = coverStyleOf(styleId)
  return [
    scene.replace(/[.。]+$/, '') + '.',
    style.suffix + '.',
    'Single cohesive illustration, centered composition with breathing room, generous negative space, natural lighting, refined detail.',
    'Strictly no text, no letters, no numbers, no typography, no logo, no watermark, no border, no frame, no collage, no multiple panels.',
  ].join(' ')
}
