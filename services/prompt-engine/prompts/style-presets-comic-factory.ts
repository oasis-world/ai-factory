import type { StylePreset } from '@prompt-types'

/**
 * Comic Factory styles: each maps 1:1 to a saved ComfyUI workflow and its LoRA.
 * The whole-page composer wraps each scene with the style block below;
 * the prompt-card composer uses the fixed Anima recipe instead. Negative
 * prompts stay in the workflow.
 */
export const COMIC_FACTORY_PRESETS: StylePreset[] = [
  {
    id: 'manga-bw', label: '日式黑白漫画', group: '漫画流派',
    english: 'Japanese black and white manga',
    guidance: '', avoid: '',
    triggerWord: 'm4ng41nk', workflow: '01_japanese_manga.json',
    promptPrefix: `m4ng41nk, Japanese manga illustration,
monochrome black and white manga,
traditional ink drawing,
expressive clean line art,
detailed screentone shading,
crosshatching, dramatic manga composition,`,
    promptSuffix: `detailed environment,
professional printed manga artwork`,
  },
  {
    id: 'western-comic', label: '传统美漫', group: '漫画流派',
    english: 'anime monochrome cyberpunk illustration',
    guidance: '', avoid: '',
    // TEMP: default style is hidden; map it to the main Anima workflow.
    triggerWord: '', workflow: 'image_anima_base_v1.json',
    promptPrefix: `masterpiece, best quality, score_7, safe, Anime monochrome illustration,
textured anime brushwork,
high contrast chiaroscuro lighting,
immersive cinematic shadows,`,
    promptSuffix: `ultra fine details,
8K high-def render,
futuristic dystopian mood`,
  },
  {
    id: 'vintage-comic', label: '复古漫画', group: '漫画流派',
    english: 'vintage comic book',
    guidance: '', avoid: '',
    triggerWord: 'c0m1cink', workflow: '03_vintage_comic.json',
    promptPrefix: `c0m1cink, vintage comic book illustration,
retro printed comic art,
1950s comic-book aesthetic,
visible Ben-Day halftone dots,
vintage ink texture,
limited nostalgic color palette,
slightly aged print appearance,`,
    promptSuffix: `detailed environment,
professional vintage comic book cover illustration`,
  },
  {
    id: 'classic-color-comic', label: '经典彩色漫画', group: '漫画流派',
    english: 'classic colorful comic book',
    guidance: '', avoid: '',
    triggerWord: 'Comic Style, Comic Art', workflow: '04_comic_sdxl.json',
    promptPrefix: `Comic Style, Comic Art,
classic colorful comic book illustration,
bold clean ink outlines,
flat saturated comic-book colors,
dynamic graphic shading and strong shadows,
expressive hand-drawn characters,
classic printed comic book aesthetic,`,
    promptSuffix: `detailed environment,
professional classic comic book cover illustration`,
  },
  {
    id: 'indie-2000s', label: '2000 年代独立漫画', group: '漫画流派',
    english: '2000s indie comic art',
    guidance: '', avoid: '',
    triggerWord: '2000s indie comic art style', workflow: '06_2000s_Indie_Comic.json',
    promptPrefix: `2000s indie comic art style,
independent graphic novel illustration from the early 2000s,
expressive hand-drawn ink lines,
slightly rough organic linework,
stylized anatomy,
muted contemporary comic-book palette,
subtle paper texture,
indie graphic novel atmosphere,`,
    promptSuffix: `detailed environment,
professional indie graphic novel illustration`,
  },
]
