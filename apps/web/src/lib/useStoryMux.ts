import { useCallback, useRef, useState } from 'react'
import { audioUrl } from './comfyAudio'
import { checkStatus, imageUrl, stopPrompt } from './comfyClient'
import { buildMuxGraph, uploadMediaFile } from './comfyMux'
import { extractVideos } from './comfyVideo'
import { runComfyJob, storyClientId, fileExtOf } from './comfyJob'
import type { StoryAudioClip, StoryFinalClip, StoryProgress, StoryVideoClip } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Story Studio step 5: mux the narration audio into the generated clip. */
export function useStoryMux(initial?: { finalClip: StoryFinalClip | null }) {
  const [finalClip, setFinalClip] = useState<StoryFinalClip | null>(
    () => initial?.finalClip ?? null,
  )
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
  }, [])

  const merge = useCallback(async (
    video: StoryVideoClip, audio: StoryAudioClip, loopVideo: boolean,
  ) => {
    if (busy) return
    setError('')
    if (!(await checkStatus())) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    if (!clientId.current) clientId.current = storyClientId('mux')
    const abort = new AbortController()
    abortRef.current = abort
    setBusy(true)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      const videoResponse = await fetch(imageUrl(video.ref), { signal: abort.signal })
      if (!videoResponse.ok) throw new Error(`视频文件读取失败 (${videoResponse.status})。`)
      const audioResponse = await fetch(audioUrl(audio.ref), { signal: abort.signal })
      if (!audioResponse.ok) throw new Error(`音频文件读取失败 (${audioResponse.status})。`)
      const videoName = await uploadMediaFile(
        await videoResponse.blob(),
        `story-final-video-${Date.now()}.${fileExtOf(video.ref.filename, 'mp4')}`,
        abort.signal,
      )
      const audioName = await uploadMediaFile(
        await audioResponse.blob(),
        `story-final-audio-${Date.now()}.${fileExtOf(audio.ref.filename, 'wav')}`,
        abort.signal,
      )
      const graph = buildMuxGraph(videoName, audioName, loopVideo)
      const videos = await runComfyJob({
        graph,
        clientId: clientId.current,
        signal: abort.signal,
        extract: extractVideos,
        timeoutMs: 10 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 合并音视频超时（10 分钟）。',
        onSubmitted: (promptId) => { activePromptId.current = promptId },
        onProgress: (step, max) => setProgress({ done: 0, total: 1, step, stepMax: max }),
      })
      if (abort.signal.aborted || !videos[0]) return
      setFinalClip({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ref: videos[0],
        videoLabel: video.label,
        audioLabel: audio.voiceLabel,
        loopVideo,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      })
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [busy])

  return { finalClip, busy, progress, error, merge, stop }
}

export type StoryMuxState = ReturnType<typeof useStoryMux>
