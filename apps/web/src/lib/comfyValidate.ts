import { listCheckpoints } from './comfyClient'
import type { ComfyApiGraph } from './comfyTypes'

/** Check that a checkpoint-based workflow's model exists in the local ComfyUI. */
export async function validateCheckpoint(graph: ComfyApiGraph, signal?: AbortSignal): Promise<void> {
  const name = Object.values(graph)
    .find((node) => node.class_type === 'CheckpointLoaderSimple')
    ?.inputs?.ckpt_name
  if (typeof name !== 'string' || !name.trim()) return
  let available: string[]
  try {
    available = await listCheckpoints(signal)
  } catch {
    return
  }
  if (!available.length || available.includes(name)) return
  throw new Error(
    `工作流需要的 checkpoint 未安装：${name}。请把它放进 ComfyUI 的 models/checkpoints 目录，`
    + `或换一个工作流。当前可用：${available.slice(0, 5).join('、')}`,
  )
}
