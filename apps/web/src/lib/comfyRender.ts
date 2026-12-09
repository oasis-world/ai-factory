import type { ComfyApiGraph } from './comfyTypes'

/** Abortable delay used while polling ComfyUI history. */
export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** Vary seed-like widgets so every generation produces a new image. */
export function randomizeSeeds(graph: ComfyApiGraph): void {
  for (const node of Object.values(graph)) {
    for (const key of ['seed', 'noise_seed']) {
      if (typeof node.inputs[key] === 'number') {
        node.inputs[key] = Math.floor(Math.random() * 2_000_000_000)
      }
    }
  }
}

/**
 * TEMP: image_anima_base_v1 keeps turbo mode in a PrimitiveBoolean node that
 * drives the LoRA / steps / CFG switches. Saved copies can drift to false, so
 * force it on for Anima workflows; other workflows are left untouched.
 */
export function forceAnimaTurbo(graph: ComfyApiGraph): void {
  for (const node of Object.values(graph)) {
    if (node.class_type === 'PrimitiveBoolean') node.inputs.value = true
  }
}

/**
 * Whole-page render resolution. 2048 was tried for sharper multi-panel pages,
 * but MPSGraph rejects that shape ("tensor dims larger than INT_MAX") on this
 * setup, so pages stay at the model's native 1024 until a backend supports it.
 */
export const PAGE_RENDER_SIZE = 1024

/** Pin every generation dimension to a fixed size (overrides linked inputs). */
export function forceImageSize(graph: ComfyApiGraph, size = 1024): void {
  for (const node of Object.values(graph)) {
    if ('width' in node.inputs) node.inputs.width = size
    if ('height' in node.inputs) node.inputs.height = size
  }
}
