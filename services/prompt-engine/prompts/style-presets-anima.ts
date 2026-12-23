import type { ArtisticStyle, StylePreset } from '@prompt-types'

/**
 * Output styles for image_anima_base_v1.
 *
 * Anima's default look is already clean anime/cel shading, so generic tags like
 * "cel shading" or "animation" barely change it. These presets instead use the
 * anchors that actually steer Anima (per the model card and community tests):
 * - colour-dropping tags: shounen manga style, golden age comic style,
 *   monochrome/greyscale/screentone/hatching;
 * - media tags with escaped brackets: watercolor \(medium\), graphite \(medium\);
 * - dataset caption doors: deviantart / ye-pop at the very start on its own
 *   line for truly non-anime looks;
 * - stronger weighting, since Anima needs more than SDXL-era prompts;
 * - no quality/score prefix on non-default looks, because those tags pull back
 *   toward glossy modern anime.
 */
export const ANIMA_STYLE_PRESETS: StylePreset[] = [
  {
    id: 'anima-anime', label: '日式动漫（官方插画）', group: '绘画与影像',
    english: 'official art, anime coloring, clean lineart, vivid colors, detailed background',
    guidance: 'Polished official-art anime illustration: crisp clean lineart, vivid cel-shaded colors, expressive luminous eyes, layered shading, detailed illustrated background.',
    avoid: 'photo, 3d, western comic, oil painting, rough sketch, monochrome, blurry',
    negative: 'photorealistic, 3d, western comic, oil painting, rough sketch, monochrome, blurry, deformed hands',
    animaPrompt: 'A polished official-art anime illustration with crisp clean lineart, vivid cel-shaded colors, expressive detailed eyes, layered luminous lighting, and a detailed illustrated background.',
    animaQuality: 'masterpiece, best quality, score_7, safe',
  },
  {
    id: 'anima-manga-bw', label: '日式黑白漫画', group: '漫画流派',
    english: '(shounen manga style:1.3), (monochrome:1.5), greyscale, black and white, screentone, ink, lineart, hatching \\(texture\\), comic panel',
    guidance: 'Black-and-white Japanese manga panel ONLY: monochrome greyscale, dramatic inked lineart, screentone shading, hatching, speed lines, strong black-and-white contrast, zero color.',
    avoid: 'color, colorful, cel shading, anime coloring, glossy paint, watercolor, 3d, photo',
    negative: 'color, colorful, colored, chromatic, anime coloring, cel shading, glossy, watercolor, oil painting, 3d, photorealistic, blurry',
    animaPrompt: 'A black-and-white Japanese manga panel with dramatic inked linework, detailed screentone shading, fine hatching, speed lines, strong black-and-white contrast, and hand-inked comic energy.',
    animaQuality: 'safe', colorPolicy: 'monochrome',
  },
  {
    id: 'anima-watercolor', label: '水彩插画', group: '绘画与影像',
    datasetTag: 'deviantart', datasetTitle: 'Watercolor Illustration',
    english: 'watercolor \\(medium\\), traditional media, wet-on-wet wash, paper texture, soft colors, delicate ink lines',
    guidance: 'Hand-painted watercolor illustration on textured paper: translucent wet washes, soft bleeding edges, visible paper grain, airy light colors, loose brushwork; not anime cel shading.',
    avoid: 'anime, manga, cel shading, glossy digital painting, heavy black outlines, 3d, photo, neon',
    negative: 'anime, manga, cel shading, glossy digital painting, heavy black outlines, 3d, photorealistic, neon colors',
    animaPrompt: 'A hand-painted watercolor illustration on textured paper with translucent wet washes, soft bleeding edges, visible paper grain, delicate ink lines, airy light colors, and loose expressive brushwork.',
    animaQuality: '',
  },
  {
    id: 'anima-sketch', label: '铅笔素描', group: '绘画与影像',
    english: 'sketch, graphite \\(medium\\), traditional media, pencil style, (monochrome:1.4), greyscale, hatching \\(texture\\), construction lines',
    guidance: 'Monochrome graphite pencil drawing on paper: rough pencil outlines, loose hatching and cross-hatching, soft shaded tones, visible construction lines, unfinished hand-drawn study; no color or ink wash.',
    avoid: 'color, ink wash, glossy digital painting, cel shading, clean vector, 3d, photo',
    negative: 'color, colorful, ink wash, glossy digital painting, cel shading, 3d, photorealistic, clean vector, blurry',
    animaPrompt: 'A monochrome graphite pencil sketch on textured paper with rough pencil outlines, loose hatching and cross-hatching, soft shaded tones, visible construction lines, and an unfinished hand-drawn study feel.',
    animaQuality: 'safe', colorPolicy: 'monochrome',
  },
  {
    id: 'anima-american-comic', label: '美式现代漫画', group: '漫画流派',
    english: '(western comic:1.4), american comic style, comic book, bold ink outlines, flat color, halftone, dynamic foreshortening, action pose, (saturated colors:1.2)',
    guidance: 'Modern American superhero comic book: bold black ink outlines, dynamic foreshortening, heroic anatomy, flat saturated primary colors, crisp halftone shading, dramatic action poses, strong graphic shadows.',
    avoid: 'anime, manga, chibi, thin delicate lines, watercolor, pastel, 3d, photo, monotone',
    negative: 'anime, manga, chibi, thin delicate lines, watercolor, pastel, 3d, photorealistic, blurry, monochrome',
    animaPrompt: 'A modern American superhero comic book illustration with bold black ink outlines, dynamic foreshortening, heroic comic-book anatomy, flat saturated colors, crisp halftone shading, and dramatic graphic shadows.',
    animaQuality: 'safe',
  },
  {
    id: 'anima-retro-comic', label: '复古美漫（黄金时代半调）', group: '漫画流派',
    english: '(golden age comic style:1.4), vintage comic book, halftone, ink, black and white, greyscale, (monochrome:1.4), bold outlines, aged newsprint',
    guidance: 'Vintage golden-age American comic print ONLY: black-and-white halftone dots, heavy ink outlines, aged newsprint paper texture, bold pulp staging, stark tonal contrast, no color.',
    avoid: 'color, colorful, anime, manga, modern digital painting, glossy gradients, 3d, photo',
    negative: 'color, colorful, chromatic, anime, manga, modern digital painting, glossy gradients, 3d, photorealistic, clean white paper, blurry',
    animaPrompt: 'A vintage golden-age American comic book print rendered in black-and-white halftone dots, heavy black ink outlines, aged newsprint paper texture, bold pulp composition, and stark light-and-shadow staging.',
    animaQuality: 'safe', colorPolicy: 'monochrome',
  },
  {
    id: 'anima-ink', label: '国风水墨', group: '漫画流派',
    datasetTag: 'deviantart', datasetTitle: 'Ink Wash Painting',
    english: 'sumi-e, ink wash, (monochrome:1.5), greyscale, black and white, flowing brushstrokes, ink splatter, rice paper, negative space',
    guidance: 'Traditional Chinese ink wash painting on rice paper: flowing black ink brushstrokes, wet ink bleeding, dry-brush texture, greyscale ink gradations, generous negative space, no color or anime styling.',
    avoid: 'color, colorful, anime, manga, cel shading, thick comic outlines, glossy, saturated colors, 3d, photo',
    negative: 'color, colorful, colored, anime, manga, cel shading, thick comic outlines, 3d, photorealistic, glossy, saturated colors, blurry',
    animaPrompt: 'A traditional Chinese ink wash painting on rice paper with flowing black ink brushstrokes, wet ink bleeding, dry-brush texture, rich greyscale ink gradations, generous negative space, and a quiet poetic atmosphere.',
    animaQuality: '', colorPolicy: 'monochrome',
  },
  {
    id: 'anima-painterly', label: '厚涂奇幻插画（油画）', group: '绘画与影像',
    datasetTag: 'ye-pop', datasetTitle: 'Oil Painting',
    english: 'oil painting, painterly, impasto, thick brushstrokes, canvas texture, dramatic chiaroscuro, rich colors',
    guidance: 'Painterly oil fantasy illustration: thick impasto brushwork, visible canvas texture, dramatic chiaroscuro lighting, layered rich colors, glowing atmospheric depth, epic scale; not anime or flat comic.',
    avoid: 'anime, manga, cel shading, flat color, lineart, comic, 3d, photo',
    negative: 'anime, manga, cel shading, flat color, lineart, comic, 3d render, photorealistic, blurry',
    animaPrompt: 'A painterly oil fantasy illustration with thick impasto brushstrokes, visible canvas texture, dramatic chiaroscuro lighting, layered rich colors, glowing atmospheric depth, and an epic sense of scale.',
    animaQuality: '',
  },
  {
    id: 'anima-cyberpunk', label: '赛博朋克 / 暗黑都市', group: '数字与幻想',
    english: '(cyberpunk style:1.3), neon trim, neon accents, glowing lights, dark, sci-fi, moody, sleek, dramatic lighting',
    guidance: 'Cyberpunk visual treatment applied to whatever scene the user describes: glowing neon accents, cyan and magenta rim lighting, dark moody contrast, sleek futuristic finish, crisp glowing highlights. Do NOT invent a city, street, rain, signage or mechanical props; keep the subject, action and setting from the user idea.',
    avoid: 'daylight, bright cheerful, pastel, watercolor, medieval, sepia, 3d, photo, low detail; do not add a city, street, puddle or neon signs unless the idea asks for them',
    negative: 'daylight, bright cheerful, pastel, watercolor, medieval, sepia, 3d, photorealistic, blurry, low detail',
    animaPrompt: 'A cyberpunk-styled illustration with glowing neon accents, cyan and magenta rim lighting, dark moody contrast, sleek futuristic finish, crisp glowing highlights, and dramatic cinematic lighting, applied to the described subject and setting.',
    animaQuality: 'safe',
  },
  {
    id: 'anima-chibi', label: 'Q版萌系', group: '绘画与影像',
    english: '(chibi:2), chibi only, super deformed, big head, small body, oversized eyes, simple background, pastel colors, sticker',
    guidance: 'Cute super-deformed chibi illustration: huge head and tiny body, oversized sparkling eyes, rounded soft shapes, simple clean background, bright pastel palette, playful sticker-like composition, no realistic proportions.',
    avoid: 'realistic proportions, tall adult figure, detailed anatomy, dark horror, gritty texture, 3d, photo',
    negative: 'realistic proportions, tall adult figure, detailed anatomy, dark horror, gritty texture, 3d, photorealistic, blurry',
    animaPrompt: 'A cute super-deformed chibi illustration with a huge head and tiny body, oversized sparkling eyes, rounded soft shapes, simple clean background, bright pastel colors, and playful sticker-like charm.',
    animaQuality: 'safe',
  },
  {
    id: 'anima-gothic', label: '暗黑幻想 / 哥特', group: '数字与幻想',
    english: '(gothic style:1.4), dark fantasy, ornate linework, intricate detail, black and crimson, candlelight, fog, gothic architecture, dramatic shadows',
    guidance: 'Dark gothic fantasy illustration: ornate intricate linework, moody candlelit shadows, desaturated blacks with deep crimson accents, drifting fog, elaborate gothic architecture and costume detail, eerie atmosphere.',
    avoid: 'bright cheerful, pastel, chibi, cute mascot, watercolor, 3d, photo, low detail',
    negative: 'bright cheerful, pastel, chibi, cute mascot, watercolor, 3d, photorealistic, blurry, low detail',
    animaPrompt: 'A dark gothic fantasy illustration with ornate intricate linework, moody candlelit shadows, desaturated blacks and deep crimson accents, drifting fog, elaborate gothic architecture and costume detail, and an eerie haunting atmosphere.',
    animaQuality: 'safe',
  },
  {
    id: 'anima-pixel', label: '像素风', group: '数字与幻想',
    english: '(pixel art:1.6), 16-bit, limited palette, dithering, crisp pixels, sprite, retro game',
    guidance: 'Hand-placed pixel art: crisp hard pixel edges, limited retro palette, deliberate dithering, clear readable silhouettes, 16-bit game key art; no smooth gradients or painterly blending.',
    avoid: 'smooth gradients, anti-aliasing, painterly brushwork, vector art, 3d, photo',
    negative: 'smooth gradients, anti-aliasing, painterly brushwork, vector art, 3d, photorealistic, blurry',
    animaPrompt: 'A crisp hand-placed pixel art illustration with hard pixel edges, limited retro palette, deliberate dithering, strong readable silhouettes, and 16-bit game key art charm.',
    animaQuality: 'safe',
  },
]

export const DEFAULT_ANIMA_STYLE: ArtisticStyle = 'anima-anime'

const LEGACY_STYLE_MAP: Partial<Record<ArtisticStyle, ArtisticStyle>> = {
  anime: 'anima-anime', 'manga-bw': 'anima-manga-bw', watercolor: 'anima-watercolor',
  cyberpunk: 'anima-cyberpunk', 'pixel-art': 'anima-pixel',
  'american-modern': 'anima-american-comic', 'american-1970': 'anima-retro-comic',
  'american-1950': 'anima-retro-comic', 'flying-saucer': 'anima-retro-comic',
  'franco-belgian': 'anima-american-comic', haddock: 'anima-sketch',
  humanoid: 'anima-cyberpunk', nihonga: 'anima-ink', 'vintage-comic': 'anima-retro-comic',
  'western-comic': 'anima-american-comic', 'classic-color-comic': 'anima-american-comic',
  'indie-2000s': 'anima-american-comic', cinematic: 'anima-painterly', '3d-render': 'anima-anime',
  illustration: 'anima-anime',
}

export function resolveAnimaStyleId(style?: ArtisticStyle): ArtisticStyle {
  if (style && ANIMA_STYLE_PRESETS.some((preset) => preset.id === style)) return style
  if (style && LEGACY_STYLE_MAP[style]) return LEGACY_STYLE_MAP[style] as ArtisticStyle
  return DEFAULT_ANIMA_STYLE
}

export function animaStylePreset(style?: ArtisticStyle): StylePreset {
  const id = resolveAnimaStyleId(style)
  return ANIMA_STYLE_PRESETS.find((preset) => preset.id === id) ?? ANIMA_STYLE_PRESETS[0]
}
