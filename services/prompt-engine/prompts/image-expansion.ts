import type { ArtisticStyle, PromptRequest, StylePreset } from '@prompt-types'

/**
 * Merged style library.
 * - Our original eight presets are kept (anime absorbs "Japanese", 3d-render
 *   absorbs "3D Render", photorealistic absorbs "Stock photo").
 * - The comic-school styles come from the public preset concepts of AI Comic
 *   Factory (labels/ideas only); all wording here is our own, not copied code.
 */
export const STYLE_PRESETS: StylePreset[] = [
  // ── 漫画流派 ──────────────────────────────────────────────
  {
    id: 'american-modern', label: '美式现代漫画', group: '漫画流派',
    english: 'modern American comic book, digital color comicbook style',
    guidance: 'Bold confident black inks, varied line weight with thick outer contours, dynamic anatomy and dramatic foreshortening, saturated primary colors with clean digital flat coloring, Ben-Day halftone shading, low-angle hero compositions, expressive faces, hand-lettered speech balloons.',
    avoid: 'manga, anime, ligne claire, watercolor, oil painting, photo, 3D render',
  },
  {
    id: 'american-1950', label: '美式黄金时代（1950s）', group: '漫画流派',
    english: 'vintage 1950s American golden-age comic book',
    guidance: 'Golden Age superhero comic look, heavy black ink outlines, flat limited four-color printing with visible registration and halftone dots, square-jawed heroes, dramatic but static staging, period newspaper print texture.',
    avoid: 'manga, anime, modern digital coloring, photo, 3D render, oil painting',
  },
  {
    id: 'anime', label: '日式漫画 / 动漫', group: '漫画流派',
    english: 'Japanese manga and anime illustration',
    guidance: 'Detailed expressive linework, large expressive eyes, clean cel shading or grayscale screentone, dynamic speed lines and dramatic panel composition, stylized backgrounds, delicate character expressions.',
    avoid: 'American comic, ligne claire, oil painting, photo, 3D render',
  },
  {
    id: 'nihonga', label: '日本画（传统）', group: '漫画流派',
    english: 'Japanese Nihonga traditional painting',
    guidance: 'Traditional Japanese painting on paper or silk, mineral pigments, fine delicate outlines, gold or silver leaf backgrounds, flat decorative space, nature motifs, quiet elegant composition.',
    avoid: 'manga, anime, American comic, photo, 3D render, oil painting',
  },
  {
    id: 'franco-belgian', label: '法比漫画（BD）', group: '漫画流派',
    english: 'Franco-Belgian bande dessinée comic album',
    guidance: 'Clear colorful European comic album style, detailed decorative line drawing, flat vibrant colors with subtle modeling, architectural backgrounds, sequential panel storytelling, elegant lettering.',
    avoid: 'manga, anime, American superhero comic, grayscale, photo, 3D render',
  },
  {
    id: 'haddock', label: '清线派（埃尔热 / 丁丁）', group: '漫画流派',
    english: 'Hergé ligne claire Tintin style',
    guidance: 'Ligne claire: uniform fine ink lines with no heavy shadows, flat bright colors, clean simplified shapes, meticulous architecture and vehicles, expressive but restrained faces, clear readable panel staging.',
    avoid: 'manga, anime, American comic, crosshatching, photo, 3D render',
  },
  {
    id: 'humanoid', label: '科幻漫画（莫比乌斯 / 重金属）', group: '漫画流派',
    english: 'Moebius and Heavy Metal science fiction comic',
    guidance: 'French science fiction bande dessinée, fluid elegant linework, vast imaginary worlds, giant robots and cyborgs, surreal architecture, airy pastel-to-vivid color palettes, spacious cinematic panels.',
    avoid: 'manga, anime, American superhero comic, photo, 3D render',
  },
  {
    id: 'flying-saucer', label: '复古科幻（飞碟 / Pulp）', group: '漫画流派',
    english: '1940s vintage science fiction pulp comic',
    guidance: 'Retro pulp sci-fi cover art, flying saucers, rocket ships and retro-future cities, bold flat colors, aged paper and print grain, dramatic rays and spotlights, lurid poster-like composition.',
    avoid: 'manga, anime, modern digital comic, photo, 3D render',
  },
  {
    id: 'armorican', label: '布列塔尼黑白漫画', group: '漫画流派',
    english: 'Armorican monochrome French historical comic',
    guidance: 'Black-and-white European historical comic about Romans and Gauls, strong contour lines, dense hatching, poster-like 1900s composition, stone architecture and period costumes, high contrast.',
    avoid: 'manga, anime, American comic, color, photo, 3D render',
  },
  {
    id: 'photonovel', label: '复古照相小说', group: '漫画流派',
    english: 'vintage 1960s photonovel photo comic',
    guidance: 'Faded 1950s–60s color movie stills arranged as photo comic panels, grainy analog film look, soft faded palette, staged actors, caption boxes and simple speech balloons.',
    avoid: 'manga, anime, drawn illustration, 3D render, digital painting',
  },

  // ── 绘画与影像 ────────────────────────────────────────────
  {
    id: 'cinematic', label: '电影感', group: '绘画与影像',
    english: 'cinematic still, dramatic lighting, shallow depth of field, film grain',
    guidance: 'Film-frame composition, anamorphic lighting, strong contrast, selective focus with shallow depth of field, subtle film grain and letterbox mood.',
    avoid: 'flat vector art, pixel art, comic halftone',
  },
  {
    id: 'photorealistic', label: '写实摄影', group: '绘画与影像',
    english: 'photorealistic high-detail photograph, 85mm lens, natural light',
    guidance: 'Photographic realism, accurate anatomy and materials, natural light, realistic lens perspective, fine surface detail, believable shadows and reflections.',
    avoid: 'manga, anime, comic book, painting, 3D render, illustration',
  },
  {
    id: 'watercolor', label: '水彩', group: '绘画与影像',
    english: 'watercolor painting, soft washes, paper texture, gentle edges',
    guidance: 'Transparent layered watercolor washes, visible paper grain, soft bleeding edges, limited pigment palette, light-filled loose brushwork.',
    avoid: 'hard vector edges, heavy black ink, 3D render, pixel art',
  },
  {
    id: 'klimt', label: '克里姆特金饰风', group: '绘画与影像',
    english: 'Gustav Klimt golden decorative painting',
    guidance: 'Gold leaf and shimmering patchwork patterns, ornamental flat decoration, elegant elongated figures, intricate mosaics and floral motifs, rich warm golds.',
    avoid: 'manga, anime, American comic, photo, 3D render',
  },
  {
    id: 'medieval', label: '中世纪手抄本', group: '绘画与影像',
    english: 'medieval illuminated manuscript illustration',
    guidance: 'Illuminated manuscript page, flat gold backgrounds, intricate border ornaments, stylized medieval figures, tempera colors, decorative initials and heraldic detail.',
    avoid: 'manga, anime, modern comic, photo, 3D render',
  },
  {
    id: 'egyptian', label: '古埃及壁画', group: '绘画与影像',
    english: 'ancient Egyptian wall painting',
    guidance: 'Ancient Egyptian tomb painting, figures in profile with frontal eyes, flat earthy ochre and lapis palette, hieroglyphic borders, sandstone wall texture, ceremonial composition.',
    avoid: 'manga, anime, American comic, photo, 3D render',
  },
  {
    id: 'pixel-art', label: '像素风', group: '绘画与影像',
    english: 'pixel art, crisp pixels, retro 16-bit game sprite, limited palette',
    guidance: 'Hand-placed crisp pixels, limited retro palette, hard-edged dithering and clear pixel silhouettes, 16-bit game sprite aesthetic.',
    avoid: 'smooth gradients, photo, painterly brushwork, 3D render',
  },
  {
    id: '3d-render', label: '3D 渲染', group: '绘画与影像',
    english: '3D render, octane render, soft global illumination, clean materials',
    guidance: 'Polished three-dimensional rendered animation look, soft global illumination, clean PBR materials, crisp sharp edges, friendly stylized characters, depth of field.',
    avoid: 'manga, anime, hand-drawn ink, watercolor, flat comic',
  },

  // ── 数字与幻想 ────────────────────────────────────────────
  {
    id: 'illustration', label: '插画', group: '数字与幻想',
    english: 'editorial illustration, flat shapes, thoughtful composition',
    guidance: 'Editorial illustration, simplified flat color shapes, thoughtful graphic composition, strong silhouettes, restrained palette and clean negative space.',
    avoid: 'photorealism, 3D render, heavy comic hatching',
  },
  {
    id: 'cyberpunk', label: '赛博朋克', group: '数字与幻想',
    english: 'cyberpunk, neon lighting, rain-soaked streets, high contrast',
    guidance: 'Neon-drenched futuristic city, wet reflective streets, holographic signage, high-contrast magenta and cyan lighting, techwear details, moody atmospheric haze.',
    avoid: 'medieval, watercolor, Nihonga, ancient Egyptian art',
  },
]

export const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

function preset(id: ArtisticStyle): StylePreset {
  return STYLE_PRESETS.find((item) => item.id === id) ?? STYLE_PRESETS[0]
}

export function styleEnglish(id: ArtisticStyle): string {
  return preset(id).english
}

/** Render the structured user request into a single model prompt. */
export function buildUserPrompt(request: PromptRequest): string {
  const current = preset(request.style)
  const negative = request.negativePrompt.trim()
  const detail = request.detailLevel === 'detailed'
    ? 'Go deep: 8 detail phrases, specific textures and camera language.'
    : 'Balanced: 4-6 detail phrases, concise and imageable.'

  return [
    `User idea (Chinese): ${request.idea.trim()}`,
    `Target style: ${current.english}`,
    `Style rules (must follow): ${current.guidance}`,
    `Avoid for this style: ${current.avoid}`,
    `Aspect ratio: ${request.aspectRatio}`,
    `Detail level: ${detail}`,
    negative ? `User negative terms (translate to English): ${negative}` : '',
    '',
    'Expand the idea into the required JSON object. Output JSON only.',
  ].filter(Boolean).join('\n')
}
