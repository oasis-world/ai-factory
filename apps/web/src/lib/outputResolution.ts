/**
 * Output resolution presets shared by the 05 card and the ComfyUI injector.
 * The aspect-ratio labels and math mirror ComfyUI's built-in ResolutionSelector
 * node so the preview on screen matches what the workflow computes.
 */

export const RESOLUTION_MULTIPLE = 8
export const MIN_MEGAPIXELS = 0.1
export const MAX_MEGAPIXELS = 16
const MIN_EDGE = 128
const MAX_EDGE = 8192
const AREA_PER_MP = 1024 * 1024

export const ASPECT_RATIOS = [
  { label: '1:1 (Square)', ratio: '1:1', zh: '正方形', name: 'Square', w: 1, h: 1 },
  { label: '2:3 (Portrait Photo)', ratio: '2:3', zh: '竖版照片', name: 'Portrait Photo', w: 2, h: 3 },
  { label: '3:2 (Photo)', ratio: '3:2', zh: '横版照片', name: 'Photo', w: 3, h: 2 },
  { label: '3:4 (Portrait Standard)', ratio: '3:4', zh: '竖版标准', name: 'Portrait Standard', w: 3, h: 4 },
  { label: '4:3 (Standard)', ratio: '4:3', zh: '标准横版', name: 'Standard', w: 4, h: 3 },
  { label: '9:16 (Portrait Widescreen)', ratio: '9:16', zh: '竖屏宽幅', name: 'Portrait Widescreen', w: 9, h: 16 },
  { label: '16:9 (Widescreen)', ratio: '16:9', zh: '宽屏', name: 'Widescreen', w: 16, h: 9 },
  { label: '21:9 (Ultrawide)', ratio: '21:9', zh: '超宽屏', name: 'Ultrawide', w: 21, h: 9 },
] as const

export type AspectRatioOption = (typeof ASPECT_RATIOS)[number]
export type AspectRatioId = AspectRatioOption['label']

export interface OutputResolution {
  aspectRatio: AspectRatioId
  width: number
  height: number
}

export const DEFAULT_ASPECT_RATIO: AspectRatioId = '1:1 (Square)'

export function isAspectRatioId(value: unknown): value is AspectRatioId {
  return typeof value === 'string' && ASPECT_RATIOS.some((item) => item.label === value)
}

export function aspectRatioOf(id: AspectRatioId): AspectRatioOption {
  return ASPECT_RATIOS.find((item) => item.label === id) ?? ASPECT_RATIOS[0]
}

function roundEdge(value: number): number {
  return Math.round(value / RESOLUTION_MULTIPLE) * RESOLUTION_MULTIPLE
}

function clampEdge(value: number): number {
  return Math.min(MAX_EDGE, Math.max(MIN_EDGE, roundEdge(value)))
}

export function clampMegapixels(value: number): number {
  const safe = Number.isFinite(value) ? value : 1
  return Math.min(MAX_MEGAPIXELS, Math.max(MIN_MEGAPIXELS, Math.round(safe * 100) / 100))
}

export function megapixelsOf(width: number, height: number): number {
  return Math.max(0.01, Math.round((width * height / AREA_PER_MP) * 100) / 100)
}

function minWidth(option: AspectRatioOption): number {
  return Math.max(MIN_EDGE, roundEdge(MIN_EDGE * option.w / option.h))
}

function minHeight(option: AspectRatioOption): number {
  return Math.max(MIN_EDGE, roundEdge(MIN_EDGE * option.h / option.w))
}

function maxWidth(option: AspectRatioOption): number {
  const raw = Math.sqrt(MAX_MEGAPIXELS * AREA_PER_MP * option.w / option.h)
  return Math.min(MAX_EDGE, roundEdge(raw))
}

function maxHeight(option: AspectRatioOption): number {
  const raw = Math.sqrt(MAX_MEGAPIXELS * AREA_PER_MP * option.h / option.w)
  return Math.min(MAX_EDGE, roundEdge(raw))
}

/** ComfyUI's ResolutionSelector formula: area -> scale -> rounded multiples of 8. */
export function sizeFromMegapixels(option: AspectRatioOption, megapixels: number) {
  const target = clampMegapixels(megapixels)
  const scale = Math.sqrt((target * AREA_PER_MP) / (option.w * option.h))
  return {
    width: Math.min(maxWidth(option), clampEdge(option.w * scale)),
    height: Math.min(maxHeight(option), clampEdge(option.h * scale)),
  }
}

export function sizeFromWidth(option: AspectRatioOption, rawWidth: number) {
  const width = Math.min(maxWidth(option), Math.max(minWidth(option), roundEdge(rawWidth)))
  return { width, height: clampEdge(width * option.h / option.w) }
}

export function sizeFromHeight(option: AspectRatioOption, rawHeight: number) {
  const height = Math.min(maxHeight(option), Math.max(minHeight(option), roundEdge(rawHeight)))
  return { width: clampEdge(height * option.w / option.h), height }
}

export function changeAspectRatio(current: OutputResolution, id: AspectRatioId): OutputResolution {
  const option = aspectRatioOf(id)
  const megapixels = clampMegapixels(megapixelsOf(current.width, current.height))
  return { aspectRatio: id, ...sizeFromMegapixels(option, megapixels) }
}

export function changeMegapixels(current: OutputResolution, value: number): OutputResolution {
  return {
    aspectRatio: current.aspectRatio,
    ...sizeFromMegapixels(aspectRatioOf(current.aspectRatio), value),
  }
}

export function stepResolutionMegapixels(current: OutputResolution, delta: number): OutputResolution {
  return changeMegapixels(current, megapixelsOf(current.width, current.height) + delta)
}

export function changeWidth(current: OutputResolution, value: number): OutputResolution {
  if (!Number.isFinite(value)) return current
  return {
    aspectRatio: current.aspectRatio,
    ...sizeFromWidth(aspectRatioOf(current.aspectRatio), value),
  }
}

export function changeHeight(current: OutputResolution, value: number): OutputResolution {
  if (!Number.isFinite(value)) return current
  return {
    aspectRatio: current.aspectRatio,
    ...sizeFromHeight(aspectRatioOf(current.aspectRatio), value),
  }
}

export function normalizeOutputResolution(raw: unknown): OutputResolution {
  const fallback: OutputResolution = {
    aspectRatio: DEFAULT_ASPECT_RATIO,
    ...sizeFromMegapixels(ASPECT_RATIOS[0], 1),
  }
  if (!raw || typeof raw !== 'object') return fallback
  const saved = raw as Partial<Record<keyof OutputResolution, unknown>>
  const aspectRatio = isAspectRatioId(saved.aspectRatio)
    ? saved.aspectRatio : DEFAULT_ASPECT_RATIO
  const width = Number(saved.width)
  const height = Number(saved.height)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return fallback
  }
  const option = aspectRatioOf(aspectRatio)
  return {
    aspectRatio,
    width: Math.min(maxWidth(option), Math.max(minWidth(option), roundEdge(width))),
    height: Math.min(maxHeight(option), Math.max(minHeight(option), roundEdge(height))),
  }
}

export const DEFAULT_OUTPUT_RESOLUTION = normalizeOutputResolution(null)
