import type { ComfyApiGraph } from './comfyTypes'

/** User-chosen output size + clip length for card 06. */
export interface VideoSettings {
  width: number
  height: number
  durationSec: number
}

export interface AppliedVideoSettings {
  resolution: boolean
  duration: boolean
}

function isLink(value: unknown): value is [string, number] {
  return Array.isArray(value) && value.length === 2
    && typeof value[0] === 'string' && typeof value[1] === 'number'
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/** Snap to a multiple of `step` (video VAEs prefer 8-aligned sizes). */
export function snapDimension(value: number, step = 8): number {
  return Math.max(step, Math.round(value / step) * step)
}

/**
 * Resolution: write the size into every node that carries width+height
 * inputs (literal or linked — e.g. LTX2MLXGenerate's widgets, or the
 * MiniMax subgraph's inputs fed by a ResolutionSelector). Link inputs are
 * replaced with literals. A ResolutionSelector also gets its megapixels
 * synced so any other consumer of its output stays consistent.
 */
function applyResolution(graph: ComfyApiGraph, width: number, height: number): boolean {
  let applied = false
  for (const node of Object.values(graph)) {
    if (/ResolutionSelector/i.test(node.class_type)) {
      if (isPositiveNumber(node.inputs.megapixels)) {
        node.inputs.megapixels = Math.round((width * height) / 1e6 * 100) / 100
        applied = true
      }
      continue
    }
    if (/Mask/i.test(node.class_type)) continue
    if ('width' in node.inputs && 'height' in node.inputs) {
      node.inputs.width = width
      node.inputs.height = height
      applied = true
    }
  }
  return applied
}

/** The workflow's own frame rate (CreateVideo fps, else a frame_rate/fps widget). */
function findFrameRate(graph: ComfyApiGraph): number {
  for (const node of Object.values(graph)) {
    if (node.class_type === 'CreateVideo' && isPositiveNumber(node.inputs.fps)) {
      return node.inputs.fps
    }
  }
  for (const node of Object.values(graph)) {
    for (const name of ['frame_rate', 'fps']) {
      if (isPositiveNumber(node.inputs[name])) return node.inputs[name]
    }
  }
  return 24
}

/**
 * Duration, in the workflow's own terms, best-effort by shape:
 * 1. A PrimitiveFloat feeding a MathExpression that feeds a `length` input
 *    (MiniMax H3): set the primitive to seconds so the workflow's own
 *    frame-snapping math stays authoritative.
 * 2. Literal `seconds`/`duration` widgets: set seconds directly.
 * 3. Literal frame counts (`num_frames`, `length`, `frame_count`): convert
 *    seconds × fps (nodes like LTX2MLXGenerate snap server-side).
 */
function applyDuration(graph: ComfyApiGraph, durationSec: number): boolean {
  const frames = Math.max(1, Math.round(findFrameRate(graph) * durationSec))
  let applied = false

  for (const node of Object.values(graph)) {
    const length = node.inputs.length
    if (!isLink(length)) continue
    const math = graph[length[0]]
    if (!math || !/MathExpression/i.test(math.class_type)) continue
    for (const [name, value] of Object.entries(math.inputs)) {
      if (!name.startsWith('values.') || !isLink(value)) continue
      const source = graph[value[0]]
      if (source && /Primitive(Float|Int)/i.test(source.class_type)
        && typeof source.inputs.value === 'number') {
        source.inputs.value = durationSec
        applied = true
      }
    }
    // Untouched math (no primitive found): keep workflow behaviour.
  }
  if (applied) return true

  for (const node of Object.values(graph)) {
    for (const name of ['seconds', 'duration']) {
      if (isPositiveNumber(node.inputs[name])) {
        node.inputs[name] = durationSec
        applied = true
      }
    }
    for (const name of ['num_frames', 'length', 'frame_count']) {
      if (isPositiveNumber(node.inputs[name])) {
        node.inputs[name] = frames
        applied = true
      }
    }
  }
  return applied
}

/** Write the card-06 size/duration settings into a cloned API graph. */
export function applyVideoSettings(
  graph: ComfyApiGraph, settings: VideoSettings,
): AppliedVideoSettings {
  return {
    resolution: applyResolution(graph, settings.width, settings.height),
    duration: applyDuration(graph, settings.durationSec),
  }
}
