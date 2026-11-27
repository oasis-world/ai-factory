import type { ArtisticStyle, PromptRequest, StylePreset } from '@prompt-types'

export const STYLE_PRESETS: StylePreset[] = [
  { id: 'cinematic', label: '电影感', english: 'cinematic still, dramatic lighting, shallow depth of field, film grain' },
  { id: 'anime', label: '动漫', english: 'anime illustration, clean line art, cel shading, vibrant colors' },
  { id: 'pixel-art', label: '像素风', english: 'pixel art, crisp pixels, retro 16-bit game sprite, limited palette' },
  { id: 'watercolor', label: '水彩', english: 'watercolor painting, soft washes, paper texture, gentle edges' },
  { id: 'photorealistic', label: '写实摄影', english: 'photorealistic, high detail, natural light, 85mm lens' },
  { id: '3d-render', label: '3D 渲染', english: '3D render, octane render, soft global illumination, clean materials' },
  { id: 'illustration', label: '插画', english: 'editorial illustration, flat shapes, thoughtful composition' },
  { id: 'cyberpunk', label: '赛博朋克', english: 'cyberpunk, neon lighting, rain-soaked streets, high contrast' },
]

export const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

export function styleEnglish(id: ArtisticStyle): string {
  return STYLE_PRESETS.find((preset) => preset.id === id)?.english ?? STYLE_PRESETS[0].english
}

/** Render the structured user request into a single model prompt. */
export function buildUserPrompt(request: PromptRequest): string {
  const negative = request.negativePrompt.trim()
  const detail = request.detailLevel === 'detailed'
    ? 'Go deep: 8 detail phrases, specific textures and camera language.'
    : 'Balanced: 4-6 detail phrases, concise and imageable.'

  return [
    `User idea (Chinese): ${request.idea.trim()}`,
    `Target style: ${styleEnglish(request.style)}`,
    `Aspect ratio: ${request.aspectRatio}`,
    `Detail level: ${detail}`,
    negative ? `User negative terms (translate to English): ${negative}` : '',
    '',
    'Expand the idea into the required JSON object. Output JSON only.',
  ].filter(Boolean).join('\n')
}
