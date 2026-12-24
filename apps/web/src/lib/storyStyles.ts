import type { StoryStylePreset } from './storyTypes'

/** Style presets for the Story Studio image-to-image step. */
export const STORY_STYLES: StoryStylePreset[] = [
  {
    id: 'anime',
    label: '日式动漫',
    prompt: '日式动漫风格，干净线稿、赛璐璐上色、明亮通透的光影，电影感构图。',
  },
  {
    id: 'watercolor',
    label: '水彩插画',
    prompt: '水彩手绘插画风格，柔和晕染的色块、纸张纹理、清新的留白与光感。',
  },
  {
    id: 'cyberpunk',
    label: '赛博朋克',
    prompt: '赛博朋克风格，霓虹蓝紫与粉色灯光、未来都市氛围、雨夜反光与电影级对比。',
  },
  {
    id: 'oil',
    label: '古典油画',
    prompt: '古典油画风格，厚重的笔触、伦勃朗式明暗对比、浓郁温暖的博物馆色彩。',
  },
  {
    id: 'pixar',
    label: '3D 皮克斯',
    prompt: '3D 动画电影风格，皮克斯式圆润造型、柔和全局光照、细腻材质与生动表情。',
  },
  {
    id: 'ink',
    label: '国风水墨',
    prompt: '中国水墨画风格，宣纸质感、浓淡墨色与大面积留白，意境悠远的东方美学。',
  },
  {
    id: 'pixel',
    label: '像素艺术',
    prompt: '精致像素艺术风格，清晰像素块、复古游戏配色、16-bit 画面质感。',
  },
  {
    id: 'film',
    label: '电影写实',
    prompt: '电影级写实摄影风格，35mm 胶片质感、自然景深、戏剧性布光与高级色调。',
  },
  {
    id: 'clay',
    label: '粘土定格',
    prompt: '粘土定格动画风格，手工捏制质感、柔和影棚灯光、可爱而有温度的造型。',
  },
  {
    id: 'pop',
    label: '波普海报',
    prompt: '波普艺术复古海报风格，高饱和撞色、粗轮廓线、半调网点和强烈图形感。',
  },
  {
    id: 'storybook',
    label: '绘本童话',
    prompt: '儿童绘本童话风格，温暖柔和的粉彩色调、手绘笔触、梦幻而富有想象力。',
  },
  {
    id: 'retro',
    label: '复古胶片',
    prompt: '复古胶片摄影风格，温暖褪色的色调、细腻颗粒、柔和光晕与怀旧氛围。',
  },
]

export function storyStyleOf(id: string): StoryStylePreset | undefined {
  return STORY_STYLES.find((item) => item.id === id)
}

export function buildStoryStylePrompt(style: StoryStylePreset, caption?: string): string {
  const context = caption?.trim() ? `画面内容：${caption.trim()}。` : ''
  return `以参考图为基准，保持主体、构图与视角一致，将画面整体改绘为${style.label}风格。${context}${style.prompt}画面完整，细节丰富，高质量。`
}
