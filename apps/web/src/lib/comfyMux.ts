import type { ComfyApiGraph } from './comfyTypes'

/** All calls go through the Vite `/comfy` proxy, same as comfyClient. */
const BASE = '/comfy'

/**
 * Upload media (reference audio, or the card-06 clip for muxing) into
 * ComfyUI's input folder via /upload/image — the same endpoint the ComfyUI
 * frontend itself uses for audio/video files. Returns the stored name to
 * write into LoadAudio / LoadVideo.
 */
export async function uploadMediaFile(
  blob: Blob, filename: string, signal?: AbortSignal,
): Promise<string> {
  const form = new FormData()
  form.append('image', blob, filename)
  form.append('overwrite', 'true')
  const response = await fetch(`${BASE}/upload/image`, { method: 'POST', body: form, signal })
  if (!response.ok) {
    throw new Error(`音频/视频上传到 ComfyUI 失败 (${response.status})：${(await response.text()).slice(0, 180)}`)
  }
  const data = await response.json() as { name?: string; subfolder?: string }
  if (!data.name) throw new Error('ComfyUI 未返回上传文件的名称。')
  return data.subfolder ? `${data.subfolder}/${data.name}` : data.name
}

/**
 * Card-07 mux graph: the local AIFactoryDubVideo node (custom_nodes/
 * ai-factory-media) replaces the clip's soundtrack with the voiceover and
 * loops the video frames (-stream_loop) until the narration ends, so a 3s
 * clip + 2min voice produces a full-length dubbed clip instead of cutting
 * the voiceover at 3s.
 */
export function buildMuxGraph(
  videoName: string, audioName: string, loopVideo = true,
): ComfyApiGraph {
  return {
    '1': {
      class_type: 'AIFactoryDubVideo',
      inputs: {
        video: videoName,
        audio: audioName,
        loop_video: loopVideo,
        filename_prefix: 'video/ai-factory-dubbed',
      },
    },
  }
}
