import { useCallback, useEffect, useRef, useState } from 'react'
import { audioUrl } from './comfyAudio'
import { checkStatus, imageUrl, stopPrompt } from './comfyClient'
import { buildMuxGraph, uploadMediaFile } from './comfyMux'
import { extractVideos } from './comfyVideo'
import { runComfyJob, storyClientId, fileExtOf } from './comfyJob'
import { watchStoryPrompt } from './storyComfyJob'
import {
  clearStageJob, loadStageJob, patchStageJob, saveStageJob,
} from './storyStageJobs'
import type { StoryAudioClip, StoryFinalClip, StoryProgress, StoryVideoClip } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

interface MuxJobPayload {
  video: StoryVideoClip
  audio: StoryAudioClip
  loopVideo: boolean
}

interface MuxResume {
  promptId?: string
  clientId?: string
  startedAt?: number
}

const MUX_TIMEOUT_MS = 10 * 60 * 1000
const MUX_TIMEOUT_MESSAGE = '等待 ComfyUI 合并音视频超时（10 分钟）。'

/** Story Studio step 5: mux the narration audio into the generated clip. */
export function useStoryMux(
  articleId: string,
  initial?: { finalClip: StoryFinalClip | null },
) {
  const [initialJob] = useState(() => loadStageJob(articleId, 'mux'))
  const [finalClip, setFinalClip] = useState<StoryFinalClip | null>(
    () => initial?.finalClip ?? null,
  )
  const [busy, setBusy] = useState(() => !!initialJob)
  const [progress, setProgress] = useState<StoryProgress | null>(
    () => (initialJob ? (initialJob.progress ?? { done: 0, total: 1 }) : null),
  )
  const [error, setError] = useState('')
  const clientId = useRef(initialJob?.clientId ?? '')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const articleRef = useRef(articleId)
  const jobArticleRef = useRef('')

  useEffect(() => { articleRef.current = articleId }, [articleId])
  // Abort polling on unmount, but keep the ComfyUI prompt and cached progress.
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, [])

  const stop = useCallback(() => {
    if (jobArticleRef.current) clearStageJob(jobArticleRef.current, 'mux')
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
  }, [])

  const runJob = useCallback(async (payload: MuxJobPayload, resume?: MuxResume) => {
    const jobArticle = articleRef.current
    if (!jobArticle) return
    const startedAt = resume?.startedAt ?? Date.now()
    if (resume?.clientId) clientId.current = resume.clientId
    if (!clientId.current) clientId.current = storyClientId('mux')
    const abort = new AbortController()
    abortRef.current = abort
    jobArticleRef.current = jobArticle
    setError('')
    setBusy(true)
    if (!resume?.promptId) {
      setProgress({ done: 0, total: 1 })
      saveStageJob({
        id: `mux-${startedAt}`, articleId: jobArticle, kind: 'mux', startedAt,
        phase: 'merging', label: '合成成片中',
        progress: { done: 0, total: 1 }, clientId: clientId.current, payload,
      })
    } else {
      patchStageJob(jobArticle, 'mux', { phase: 'merging', label: '合成成片中' })
    }
    const saveProgress = (next: StoryProgress) => {
      setProgress(next)
      patchStageJob(jobArticle, 'mux', { progress: next })
    }
    try {
      let videos
      if (resume?.promptId) {
        videos = await watchStoryPrompt(
          clientId.current, resume.promptId, startedAt, MUX_TIMEOUT_MS, MUX_TIMEOUT_MESSAGE,
          abort.signal, (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
          extractVideos,
        )
      } else {
        if (!(await checkStatus())) {
          throw new Error('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
        }
        const videoResponse = await fetch(imageUrl(payload.video.ref), { signal: abort.signal })
        if (!videoResponse.ok) throw new Error(`视频文件读取失败 (${videoResponse.status})。`)
        const audioResponse = await fetch(audioUrl(payload.audio.ref), { signal: abort.signal })
        if (!audioResponse.ok) throw new Error(`音频文件读取失败 (${audioResponse.status})。`)
        const videoName = await uploadMediaFile(
          await videoResponse.blob(),
          `story-final-video-${Date.now()}.${fileExtOf(payload.video.ref.filename, 'mp4')}`,
          abort.signal,
        )
        const audioName = await uploadMediaFile(
          await audioResponse.blob(),
          `story-final-audio-${Date.now()}.${fileExtOf(payload.audio.ref.filename, 'wav')}`,
          abort.signal,
        )
        const graph = buildMuxGraph(videoName, audioName, payload.loopVideo)
        videos = await runComfyJob({
          graph,
          clientId: clientId.current,
          signal: abort.signal,
          extract: extractVideos,
          timeoutMs: MUX_TIMEOUT_MS,
          timeoutMessage: MUX_TIMEOUT_MESSAGE,
          onSubmitted: (promptId) => {
            activePromptId.current = promptId
            patchStageJob(jobArticle, 'mux', { promptId, clientId: clientId.current })
          },
          onProgress: (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
        })
      }
      if (abort.signal.aborted || !videos?.[0]) return
      clearStageJob(jobArticle, 'mux')
      setFinalClip({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ref: videos[0],
        videoLabel: payload.video.label,
        audioLabel: payload.audio.voiceLabel,
        loopVideo: payload.loopVideo,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      })
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(jobArticle, 'mux')
        setError(toMessage(cause))
      }
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [])

  useEffect(() => {
    if (!initialJob) return
    const payload = initialJob.payload as MuxJobPayload | undefined
    if (!payload?.video?.ref || !payload.audio?.ref) {
      clearStageJob(articleId, 'mux')
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runJob(payload, {
      promptId: initialJob.promptId,
      clientId: initialJob.clientId, startedAt: initialJob.startedAt,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const article = articleRef.current
    if (!article) {
      setError('文章尚未加载完成，无法合成成片。')
      return
    }
    await runJob({ video, audio, loopVideo })
  }, [busy, runJob])

  return { finalClip, busy, progress, error, merge, stop }
}

export type StoryMuxState = ReturnType<typeof useStoryMux>
